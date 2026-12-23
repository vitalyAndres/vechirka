import {
  WHO_AUTHOR_POINTS,
  WHO_BASE_POINTS,
  WHO_BET_POINTS,
  WHO_CATCH_POINTS,
  WHO_HINT_COST,
  WHO_LIAR_POINTS,
  WHO_MIN_POINTS,
  WHO_NAME_MAX,
  WHO_QUESTION_COST,
  WHO_QUESTION_MAX,
  WHO_TEAM_POINTS,
  WHO_TELEPATH_BONUS,
  WHO_TWISTS,
  getGame,
  whoDeck,
  type WhoAward,
  type WhoLogItem,
  type WhoMode,
  type WhoPhase,
  type WhoReveal,
  type WhoTwist,
  type WhoVerdict,
  type WhoVote,
  type WhoamiAction,
  type WhoamiPrivate,
  type WhoamiPublic,
} from "@vechirka/shared";
import type { GameContext, GameDefinition, GameInstance } from "../types.ts";
import { cleanText, closeEnough, normalizeAnswer, shuffle } from "../util.ts";
import { WHO_PEOPLE, WHO_THINGS, type WhoCard } from "./content.ts";
import { unseen } from "../seen.ts";

/** Запам'ятовуємо ім'я: номер картки зсунеться, щойно список поповниться */
const whoKey = (c: WhoCard) => `who:${c.name}`;

/** Тривалості фаз, мс */
export const WHO_TIMING = {
  intro: 14_000,
  write: 50_000,
  turnIntro: 6000,
  /** На одне питання (або вгадування) */
  ask: 45_000,
  answer: 15_000,
  answered: 3000,
  judge: 12_000,
  reveal: 9000,
  scores: 8000,
  allDoneGrace: 600,
};

const speed = Number(process.env.GAME_SPEED) || 1;
if (speed !== 1) for (const k of Object.keys(WHO_TIMING) as (keyof typeof WHO_TIMING)[]) WHO_TIMING[k] /= speed;

export const WHO_MAX_QUESTIONS = 10;
export const WHO_BLITZ_QUESTIONS = 6;
export const WHO_HINTS = 2;
/** Імовірність фішечки на ході (крім першого) */
const TWIST_CHANCE = 0.45;
const MULT: Record<WhoTwist["id"], number> = { double: 2, blitz: 1.5, liar: 1 };

/** Хто «сидить у кріслі»: картка з бібліотеки або персонаж, якого написав друг */
interface Secret {
  card: WhoCard | null;
  name: string;
  emoji: string;
  author: string | null;
}

/** Зайві слова на початку здогадки: «я Гаррі Поттер», «мабуть, Шрек» */
const LEAD = /^(?:я|це|мабуть|може|можливо|напевно|я є|я —)\s+/u;

/** Чи вгадано персонажа: назва чи аліас з дрібними описками, або назва всередині здогадки */
export function whoMatches(names: string[], guess: string): boolean {
  let g = normalizeAnswer(guess);
  for (let i = 0; i < 2; i++) g = g.replace(LEAD, "");
  if (!g) return false;
  return names.some((n) => {
    const a = normalizeAnswer(n);
    if (!a) return false;
    if (closeEnough(g, a)) return true;
    // «Я — той самий Тарас Шевченко!» — назва всередині, якщо вона не коротка
    return a.length >= 4 && ` ${g} `.includes(` ${a} `);
  });
}

/** Підсумок залу: більшість серед «так/ні/частково», «так» і «ні» порівну — розділились */
export function whoVerdict(votes: WhoVote[]): WhoVerdict {
  const c = { yes: 0, no: 0, partly: 0 };
  for (const v of votes) if (v !== "unknown") c[v]++;
  const max = Math.max(c.yes, c.no, c.partly);
  if (max === 0) return "unknown";
  const top = (Object.keys(c) as (keyof typeof c)[]).filter((k) => c[k] === max);
  if (top.length === 1) return top[0];
  if (top.includes("yes") && top.includes("no")) return "split";
  return "partly";
}

export class WhoamiGame implements GameInstance {
  private phase: WhoPhase = "intro";
  private mode: WhoMode;
  private timer: { endsAt: number; duration: number } | null = null;
  private cancelTimer: (() => void) | null = null;

  private turns: string[] = [];
  private turn = 0;
  private secrets = new Map<string, Secret>();
  /** Режим «Від друзів»: хто кому загадує і що написав */
  private targets = new Map<string, string>();
  private writes = new Map<string, string>();

  // Поточний хід
  private guesser: string | null = null;
  private twist: WhoTwist | null = null;
  private liar: string | null = null;
  private liarCaught = false;
  private accused = false;
  private log: WhoLogItem[] = [];
  private used = 0;
  /** Скільки разів поспіль той, хто вгадує, промовчав */
  private silent = 0;
  private hints: string[] = [];
  private current: { text: string; deck: string | null } | null = null;
  private votes = new Map<string, WhoVote>();
  private judgeGuess: string | null = null;
  private judgeVotes = new Map<string, boolean>();
  private reveal: WhoReveal | null = null;
  private history: WhoamiPublic["history"] = [];

  private gained: Record<string, number> = {};
  private errors = new Map<string, string>();
  private stats = new Map<string, { best: number | null; honest: number; lies: number; asked: number }>();
  private awards: WhoAward[] = [];

  constructor(private ctx: GameContext<WhoamiPublic, WhoamiPrivate>) {
    const m = ctx.mode;
    this.mode = m === "things" || m === "friends" ? m : "stars";
  }

  start() {
    const ids = shuffle(this.ctx.players(), this.ctx.random).map((p) => p.id);
    // Малій компанії — по два заходи в крісло
    this.turns = ids.length <= 3 ? [...ids, ...ids] : ids;
    this.enter("intro", WHO_TIMING.intro, () => (this.mode === "friends" ? this.startWrite(ids) : this.dealLibrary()));
  }

  dispose() {
    this.cancelTimer?.();
    this.cancelTimer = null;
  }

  private enter(phase: WhoPhase, duration: number | null, onTimeout?: () => void) {
    this.cancelTimer?.();
    this.cancelTimer = null;
    this.phase = phase;
    if (duration !== null && onTimeout) {
      this.timer = { endsAt: this.ctx.now() + duration, duration };
      this.cancelTimer = this.ctx.schedule(duration, onTimeout);
    } else this.timer = null;
    this.publish();
  }

  private get library(): WhoCard[] {
    return this.mode === "things" ? WHO_THINGS : WHO_PEOPLE;
  }

  private get maxQuestions() {
    return this.twist?.id === "blitz" ? WHO_BLITZ_QUESTIONS : WHO_MAX_QUESTIONS;
  }

  private get multiplier() {
    return this.twist ? MULT[this.twist.id] : 1;
  }

  /** Картка з бібліотеки, якої ще не було */
  private takeCard(taken: Set<string>): WhoCard {
    const all = this.library;
    const fresh = unseen(this.ctx.usedContent, all.filter((c) => !taken.has(c.id)), 1, this.ctx.random, whoKey);
    const c = fresh[Math.floor(this.ctx.random() * fresh.length)];
    taken.add(c.id);
    return c;
  }

  /** Знаменитості чи звірі й речі: кожному заходу в крісло — своя картка */
  private dealLibrary() {
    const taken = new Set<string>();
    this.secrets.clear();
    for (let i = 0; i < this.turns.length; i++) {
      const c = this.takeCard(taken);
      this.secrets.set(`${i}`, { card: c, name: c.name, emoji: c.emoji, author: null });
    }
    this.startTurn(0);
  }

  // ---------- «Від друзів»: кожен загадує для сусіда ----------

  private startWrite(ids: string[]) {
    this.targets.clear();
    this.writes.clear();
    ids.forEach((id, i) => this.targets.set(id, ids[(i + 1) % ids.length]));
    this.enter("write", WHO_TIMING.write, () => this.endWrite());
  }

  private endWrite() {
    const taken = new Set<string>();
    const byTarget = new Map<string, Secret>();
    for (const [author, target] of this.targets) {
      const text = this.writes.get(author);
      if (!text) {
        // Не встиг — загадаємо самі з бібліотеки
        const c = this.takeCard(taken);
        byTarget.set(target, { card: c, name: c.name, emoji: c.emoji, author: null });
        continue;
      }
      // Відомий персонаж з бібліотеки — тоді боти й підказки знають про нього все
      const known = WHO_PEOPLE.find((c) => whoMatches([c.name, ...c.aliases], text) && normalizeAnswer(text).length >= normalizeAnswer(c.name).length - 2);
      byTarget.set(target, known ? { card: known, name: known.name, emoji: known.emoji, author } : { card: null, name: text, emoji: "🎭", author });
    }
    this.secrets.clear();
    this.turns.forEach((id, i) => {
      // Другий захід малої компанії — нова картка з бібліотеки
      const s = i < this.targets.size ? byTarget.get(id) : undefined;
      if (s) this.secrets.set(`${i}`, s);
      else {
        const c = this.takeCard(taken);
        this.secrets.set(`${i}`, { card: c, name: c.name, emoji: c.emoji, author: null });
      }
    });
    this.startTurn(0);
  }

  // ---------- Хід ----------

  private get secret(): Secret | null {
    return this.secrets.get(`${this.turn}`) ?? null;
  }

  private answerers(): string[] {
    return this.ctx
      .players()
      .filter((p) => p.id !== this.guesser)
      .map((p) => p.id);
  }

  private startTurn(t: number) {
    if (t >= this.turns.length) return this.showScores();
    this.turn = t;
    this.guesser = this.turns[t];
    const card = this.secret?.card;
    if (card) this.ctx.usedContent.add(whoKey(card));
    this.log = [];
    this.used = 0;
    this.silent = 0;
    this.hints = [];
    this.current = null;
    this.votes.clear();
    this.judgeGuess = null;
    this.judgeVotes.clear();
    this.reveal = null;
    this.liar = null;
    this.liarCaught = false;
    this.accused = false;
    this.errors.clear();
    this.twist = null;
    const answerers = this.answerers();
    if (t > 0 && this.ctx.random() < TWIST_CHANCE) {
      const pool = WHO_TWISTS.filter((x) => x.id !== "liar" || answerers.length >= 3);
      this.twist = pool[Math.floor(this.ctx.random() * pool.length)];
      if (this.twist.id === "liar") this.liar = answerers[Math.floor(this.ctx.random() * answerers.length)];
    }
    const g = this.ctx.players().find((p) => p.id === this.guesser);
    if (!g || !g.connected) return this.finishTurn(false, { skipped: true });
    this.enter("turnIntro", WHO_TIMING.turnIntro, () => this.toAsk());
  }

  private get questionsLeft() {
    return Math.max(0, this.maxQuestions - this.used);
  }

  private toAsk() {
    this.current = null;
    this.enter("ask", WHO_TIMING.ask, () => {
      // Мовчання теж коштує: питання згоріло. Двічі поспіль — гравця, видно, нема поруч: хід закінчено
      if (this.questionsLeft === 0) return this.finishTurn(false);
      this.log.push({ type: "timeout" });
      this.used++;
      if (++this.silent >= 2 || this.questionsLeft === 0) return this.finishTurn(false);
      this.toAsk();
    });
  }

  private ask(playerId: string, a: { text?: string; deck?: string }) {
    if (this.phase !== "ask" || playerId !== this.guesser) return;
    if (this.questionsLeft === 0) return this.fail(playerId, "Питання закінчились — тепер лише вгадувати!");
    let text: string;
    let deck: string | null = null;
    if (a.deck) {
      const q = whoDeck(this.mode).find((x) => x.id === a.deck);
      if (!q) return;
      text = q.text;
      deck = q.id;
    } else {
      text = cleanText(a.text ?? "", WHO_QUESTION_MAX);
      if (text.replace(/[^\p{L}]/gu, "").length < 3) return this.fail(playerId, "Спитай хоч щось 🙂");
      if (!/[?？]$/.test(text)) text += "?";
      text = text.charAt(0).toLocaleUpperCase("uk") + text.slice(1);
    }
    this.errors.delete(playerId);
    this.silent = 0;
    this.current = { text, deck };
    this.votes.clear();
    this.enter("answer", WHO_TIMING.answer, () => this.finishAnswer());
    this.checkAllDone();
  }

  private finishAnswer() {
    if (!this.current) return this.toAsk();
    const counted = [...this.votes].filter(([id]) => !(this.liarCaught && id === this.liar)).map(([, v]) => v);
    const verdict = whoVerdict(counted);
    const norm = normalizeAnswer(this.current.text);
    const repeat = this.log.some((l) => l.type === "q" && normalizeAnswer(l.text) === norm);
    this.used++;
    this.log.push({ type: "q", n: this.used, text: this.current.text, deck: this.current.deck, verdict, votes: Object.fromEntries(this.votes), repeat });
    this.statsOf(this.guesser!).asked++;
    for (const [id, v] of this.votes) {
      if (id === this.liar) {
        if (v !== "unknown") this.statsOf(id).lies++;
      } else if (v !== "unknown" && v === verdict) this.statsOf(id).honest++;
    }
    this.enter("answered", WHO_TIMING.answered, () => this.toAsk());
  }

  private guess(playerId: string, raw: string) {
    if (this.phase !== "ask" || playerId !== this.guesser) return;
    const text = cleanText(raw, WHO_NAME_MAX);
    if (!text) return this.fail(playerId, "Напиши, хто ти 🙂");
    this.errors.delete(playerId);
    this.silent = 0;
    const s = this.secret!;
    const names = s.card ? [s.card.name, ...s.card.aliases] : [s.name];
    if (whoMatches(names, text)) return this.guessResult(text, true);
    // Персонаж від друга вигаданий самим другом — вирішує зал
    if (!s.card) {
      this.judgeGuess = text;
      this.judgeVotes.clear();
      this.enter("judge", WHO_TIMING.judge, () => this.finishJudge());
      this.checkAllDone();
      return;
    }
    this.guessResult(text, false);
  }

  private finishJudge() {
    const text = this.judgeGuess ?? "";
    const yes = [...this.judgeVotes.values()].filter(Boolean).length;
    const no = this.judgeVotes.size - yes;
    this.judgeGuess = null;
    this.guessResult(text, yes > no);
  }

  private guessResult(text: string, ok: boolean) {
    this.log.push({ type: "guess", text, ok });
    if (ok) return this.finishTurn(true);
    // Хибна здогадка коштує питання
    this.used++;
    if (this.questionsLeft === 0) return this.finishTurn(false);
    this.toAsk();
  }

  private hint(playerId: string) {
    if (this.phase !== "ask" || playerId !== this.guesser || this.hints.length >= WHO_HINTS) return;
    const s = this.secret!;
    const words = s.name.split(/\s+/).filter(Boolean);
    const first = s.name.trim().charAt(0).toLocaleUpperCase("uk");
    const letters = s.name.replace(/[^\p{L}]/gu, "").length;
    let text: string;
    if (this.hints.length === 0) text = s.card ? s.card.area : `Слів: ${words.length}, літер: ${letters}`;
    else text = s.card ? `Перша літера «${first}», слів: ${words.length}` : `Перша літера «${first}»`;
    this.hints.push(text);
    this.log.push({ type: "hint", text });
    this.publish();
  }

  private accuse(playerId: string, target: string) {
    if (this.phase !== "ask" || playerId !== this.guesser || this.twist?.id !== "liar" || this.accused) return;
    if (!this.answerers().includes(target)) return;
    this.accused = true;
    const ok = target === this.liar;
    if (ok) this.liarCaught = true;
    this.log.push({ type: "accuse", target, ok });
    this.publish();
  }

  private finishTurn(ok: boolean, opts: { gaveUp?: boolean; skipped?: boolean } = {}) {
    const s = this.secret;
    const guesser = this.guesser!;
    const add = (id: string, pts: number) => {
      if (!pts) return;
      this.gained[id] = (this.gained[id] ?? 0) + pts;
      this.ctx.addScore(id, pts);
    };
    let points = 0;
    if (ok) {
      points = Math.max(WHO_MIN_POINTS, WHO_BASE_POINTS - WHO_QUESTION_COST * this.used - WHO_HINT_COST * this.hints.length);
      if (this.used <= 3) points += WHO_TELEPATH_BONUS;
      points = Math.round(points * this.multiplier);
      const st = this.statsOf(guesser);
      st.best = st.best === null ? this.used : Math.min(st.best, this.used);
      for (const id of this.answerers()) if (id !== this.liar || this.liarCaught) add(id, WHO_TEAM_POINTS);
      if (s?.author && s.author !== guesser) add(s.author, WHO_AUTHOR_POINTS);
    } else if (this.liar && !this.liarCaught && !opts.skipped) add(this.liar, WHO_LIAR_POINTS);
    if (this.liarCaught) points += WHO_CATCH_POINTS;
    add(guesser, points);
    this.reveal = {
      name: s?.name ?? "?",
      emoji: s?.emoji ?? "❔",
      author: s?.author ?? null,
      ok,
      gaveUp: !!opts.gaveUp,
      skipped: !!opts.skipped,
      questions: this.used,
      points,
      liar: this.liar,
      liarCaught: this.liarCaught,
    };
    if (!opts.skipped) this.history.push({ player: guesser, name: this.reveal.name, emoji: this.reveal.emoji, ok, questions: this.used });
    this.current = null;
    this.enter("reveal", WHO_TIMING.reveal, () => this.startTurn(this.turn + 1));
  }

  /** Ставка залу, поки не пролунало перше питання: впорається чи ні */
  wager() {
    if (!this.guesser || !["turnIntro", "ask", "answer", "answered", "judge", "reveal"].includes(this.phase)) return null;
    const r = this.phase === "reveal" ? this.reveal : null;
    if (r?.skipped) return null;
    const fast = Math.floor(this.maxQuestions / 2);
    return {
      key: `who-${this.turn}`,
      title: `${this.ctx.players().find((p) => p.id === this.guesser)?.name ?? "?"}: чи вгадає?`,
      options: [
        { id: "fast", label: `До ${fast} питань`, emoji: "⚡" },
        { id: "slow", label: "Довго, але вгадає", emoji: "🐌" },
        { id: "no", label: "Ні за що", emoji: "🙈" },
      ],
      bettors: this.answerers(),
      points: WHO_BET_POINTS,
      open: this.phase === "turnIntro" || (this.phase === "ask" && this.log.length === 0),
      timer: null,
      result: r ? [!r.ok ? "no" : r.questions <= fast ? "fast" : "slow"] : null,
    };
  }

  /** Своє питання, не з готових, може насмішити зал */
  laughable() {
    const q = this.phase === "answer" ? this.current : null;
    if (!q || q.deck || !this.guesser) return null;
    return { key: `who-${this.turn}-${this.used}`, authors: [this.guesser] };
  }

  private showScores() {
    this.guesser = null;
    this.twist = null;
    this.liar = null;
    this.enter("scores", WHO_TIMING.scores, () => this.finish());
  }

  private statsOf(id: string) {
    let st = this.stats.get(id);
    if (!st) this.stats.set(id, (st = { best: null, honest: 0, lies: 0, asked: 0 }));
    return st;
  }

  private finish() {
    const ps = this.ctx.players();
    this.awards = [];
    const best = ps
      .map((p) => [p.id, this.stats.get(p.id)?.best ?? null] as const)
      .filter(([, b]) => b !== null)
      .sort((a, b) => a[1]! - b[1]!)[0];
    if (best) this.awards.push({ id: "telepath", emoji: "🔮", title: "Телепат", playerId: best[0], text: `вгадано за ${best[1]} питань` });
    const top = (key: "honest" | "lies" | "asked") => {
      let w: [string, number] | null = null;
      for (const p of ps) {
        const v = this.stats.get(p.id)?.[key] ?? 0;
        if (v > 0 && (!w || v > w[1])) w = [p.id, v];
      }
      return w;
    };
    const honest = top("honest");
    if (honest) this.awards.push({ id: "honest", emoji: "🪞", title: "Чесне дзеркало", playerId: honest[0], text: `відповідей у тон залу: ${honest[1]}` });
    const lies = top("lies");
    if (lies) this.awards.push({ id: "liar", emoji: "🤥", title: "Майстер брехні", playerId: lies[0], text: `брехливих відповідей: ${lies[1]}` });
    const asked = top("asked");
    if (asked) this.awards.push({ id: "stubborn", emoji: "❓", title: "Головний допитувач", playerId: asked[0], text: `питань: ${asked[1]}` });
    this.enter("final", null);
  }

  // ---------- Дії ----------

  onAction(playerId: string, raw: unknown) {
    const a = raw as WhoamiAction;
    if (!a || typeof a !== "object" || !this.ctx.players().some((p) => p.id === playerId)) return;
    switch (a.type) {
      case "ask":
        return this.ask(playerId, { text: typeof a.text === "string" ? a.text : undefined, deck: typeof a.deck === "string" ? a.deck : undefined });
      case "answer":
        return this.answer(playerId, a.vote);
      case "guess":
        return typeof a.text === "string" ? this.guess(playerId, a.text) : undefined;
      case "hint":
        return this.hint(playerId);
      case "giveup":
        if (this.phase === "ask" && playerId === this.guesser) this.finishTurn(false, { gaveUp: true });
        return;
      case "accuse":
        return typeof a.target === "string" ? this.accuse(playerId, a.target) : undefined;
      case "write":
        return typeof a.text === "string" ? this.write(playerId, a.text) : undefined;
      case "judge":
        return typeof a.ok === "boolean" ? this.judge(playerId, a.ok) : undefined;
    }
  }

  private answer(playerId: string, vote: WhoVote) {
    if (this.phase !== "answer" || playerId === this.guesser || !["yes", "no", "partly", "unknown"].includes(vote)) return;
    this.votes.set(playerId, vote);
    this.publish();
    this.checkAllDone();
  }

  private judge(playerId: string, ok: boolean) {
    if (this.phase !== "judge" || playerId === this.guesser) return;
    this.judgeVotes.set(playerId, ok);
    this.publish();
    this.checkAllDone();
  }

  private write(playerId: string, raw: string) {
    if (this.phase !== "write" || !this.targets.has(playerId)) return;
    const text = cleanText(raw, WHO_NAME_MAX);
    if (text.replace(/[^\p{L}]/gu, "").length < 2) return this.fail(playerId, "Напиши, кого загадуєш 🙂");
    this.errors.delete(playerId);
    this.writes.set(playerId, text);
    this.publish();
    this.checkAllDone();
  }

  private fail(playerId: string, msg: string) {
    this.errors.set(playerId, msg);
    this.publish();
  }

  onConnectionChange() {
    // Той, хто вгадує, пішов — хід пропускаємо, а не чекаємо таймерів
    const g = this.ctx.players().find((p) => p.id === this.guesser);
    if ((this.phase === "ask" || this.phase === "turnIntro") && (!g || !g.connected)) return this.finishTurn(false, { skipped: true });
    this.checkAllDone();
    this.publish();
  }

  private actorsAndDone(): { actors: string[]; done: string[] } {
    if (this.phase === "write") {
      const actors = [...this.targets.keys()];
      return { actors, done: actors.filter((id) => this.writes.has(id)) };
    }
    if (this.phase === "answer") {
      const actors = this.answerers();
      return { actors, done: actors.filter((id) => this.votes.has(id)) };
    }
    if (this.phase === "judge") {
      const actors = this.answerers();
      return { actors, done: actors.filter((id) => this.judgeVotes.has(id)) };
    }
    return { actors: [], done: [] };
  }

  private checkAllDone() {
    const next: Partial<Record<WhoPhase, () => void>> = {
      write: () => this.endWrite(),
      answer: () => this.finishAnswer(),
      judge: () => this.finishJudge(),
    };
    const go = next[this.phase];
    if (!go) return;
    const { actors, done } = this.actorsAndDone();
    const connected = new Set(this.ctx.players().filter((p) => p.connected).map((p) => p.id));
    const active = actors.filter((id) => connected.has(id));
    if (active.length && !active.every((id) => done.includes(id))) return;
    this.cancelTimer?.();
    this.cancelTimer = this.ctx.schedule(WHO_TIMING.allDoneGrace, go);
  }

  // ---------- Стан ----------

  private publish() {
    const { actors, done } = this.actorsAndDone();
    const inTurn = ["turnIntro", "ask", "answer", "answered", "judge", "reveal"].includes(this.phase);
    this.ctx.setPublic({
      phase: this.phase,
      mode: this.mode,
      timer: this.timer,
      serverNow: this.ctx.now(),
      turn: this.turn,
      totalTurns: this.turns.length,
      guesser: inTurn ? this.guesser : null,
      twist: inTurn ? this.twist : null,
      multiplier: this.multiplier,
      maxQuestions: this.maxQuestions,
      questionsLeft: this.questionsLeft,
      log: inTurn ? this.log : [],
      current: this.phase === "answer" ? this.current : null,
      answerers: this.phase === "write" ? actors : inTurn ? this.answerers() : [],
      done,
      hints: inTurn ? this.hints : [],
      hintsLeft: WHO_HINTS - this.hints.length,
      accused: this.accused,
      judge: this.phase === "judge" && this.judgeGuess ? { guess: this.judgeGuess } : null,
      reveal: this.phase === "reveal" ? this.reveal : null,
      history: this.history,
      gained: this.phase === "scores" || this.phase === "final" ? this.gained : {},
      awards: this.phase === "final" ? this.awards : [],
    });
    const s = this.secret;
    for (const p of this.ctx.players()) {
      const guesser = inTurn && p.id === this.guesser;
      const answerer = inTurn && !guesser;
      this.ctx.setPrivate(p.id, {
        role: guesser ? "guesser" : answerer ? "answerer" : "idle",
        secret: answerer && s && this.phase !== "reveal" ? { id: s.card?.id ?? null, name: s.name, emoji: s.emoji } : null,
        liar: answerer && p.id === this.liar && this.phase !== "reveal",
        myVote: this.phase === "answer" ? (this.votes.get(p.id) ?? null) : null,
        myJudge: this.phase === "judge" ? (this.judgeVotes.get(p.id) ?? null) : null,
        write: this.phase === "write" && this.targets.has(p.id) ? { target: this.targets.get(p.id)!, text: this.writes.get(p.id) ?? null } : null,
        error: this.errors.get(p.id) ?? null,
      });
    }
  }
}

export const whoamiGame: GameDefinition = {
  info: getGame("whoami")!,
  create: (ctx) => new WhoamiGame(ctx),
  library: ({ mode }) => (mode === "friends" ? [] : (mode === "things" ? WHO_THINGS : WHO_PEOPLE).map(whoKey)),
};
