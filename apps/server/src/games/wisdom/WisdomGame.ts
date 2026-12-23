import { albOptionSteal, albWordSteal } from "../albatross.ts";
import type { AlbPlan } from "@vechirka/shared";
import {
  WISDOM_ANSWER_MAX,
  WISDOM_MOODS,
  WISDOM_POINTS,
  WISDOM_SAGES,
  getGame,
  trimSayingStart,
  wisdomMoodError,
  type WisdomAward,
  type WisdomCard,
  type WisdomPhase,
  type WisdomPrivate,
  type WisdomPublic,
  type WisdomRevealCard,
  type WisdomRevealView,
  type WisdomSayingData,
} from "@vechirka/shared";
import type { GameContext, GameDefinition, GameInstance, HallWager } from "../types.ts";
import { cleanText, normalizeAnswer, shuffle } from "../util.ts";
import { WISDOM_SAYINGS } from "./content.ts";
import { unseen } from "../seen.ts";

/** Тривалості, мс */
export const WISDOM_TIMING = {
  intro: 9000,
  roundIntro: 4000,
  write: 60_000,
  vote: 30_000,
  /** Усі написали / проголосували — коротка пауза */
  allDone: 1500,
  reveal: 11_000,
  scores: 6000,
};

const speed = Number(process.env.GAME_SPEED) || 1;
if (speed !== 1) for (const k of Object.keys(WISDOM_TIMING) as (keyof typeof WISDOM_TIMING)[]) WISDOM_TIMING[k] /= speed;

export const WISDOM_ROUNDS = 6;
/** Після яких раундів показуємо рахунок */
export const WISDOM_SCORES_AFTER = [3, 5];

/** Підсумок голосування: бали кожній відповіді, найкращі, одностайність */
export function tallyWisdom(
  answers: Map<string, { key: string; text: string }>,
  votes: Map<string, string>,
  multiplier: number,
): { cards: WisdomRevealCard[]; best: string[]; unanimous: boolean } {
  const cards: WisdomRevealCard[] = [...answers].map(([author, a]) => ({
    key: a.key,
    text: a.text,
    author,
    voters: [...votes].filter(([, k]) => k === a.key).map(([v]) => v),
    points: 0,
  }));
  const max = Math.max(0, ...cards.map((c) => c.voters.length));
  // Скільки людей могли проголосувати за найкращу: усі, хто голосував, крім самого автора
  const best = max > 0 ? cards.filter((c) => c.voters.length === max).map((c) => c.author) : [];
  const possible = (author: string) => [...votes.keys()].filter((v) => v !== author).length;
  const unanimous = best.length === 1 && max >= 2 && max === possible(best[0]);
  for (const c of cards) {
    c.points = c.voters.length * WISDOM_POINTS.vote * multiplier;
    if (best.includes(c.author)) c.points += WISDOM_POINTS.best * multiplier;
    if (unanimous && best[0] === c.author) c.points += WISDOM_POINTS.unanimous * multiplier;
  }
  cards.sort((a, b) => a.voters.length - b.voters.length || a.key.localeCompare(b.key));
  return { cards, best, unanimous };
}

interface Saying {
  id: string;
  data: WisdomSayingData;
}

interface Stats {
  votes: number;
  best: number;
  missed: number;
  /** Найбільше голосів за одну відповідь */
  topText: string;
  topVotes: number;
}

export class WisdomGame implements GameInstance {
  private phase: WisdomPhase = "intro";
  private timer: { endsAt: number; duration: number } | null = null;
  private cancelTimer: (() => void) | null = null;

  private roundNo = 0;
  private sage = 0;
  private saying: Saying | null = null;
  private answers = new Map<string, { key: string; text: string }>();
  private cards: WisdomCard[] = [];
  private votes = new Map<string, string>();
  private reveal: WisdomRevealView | null = null;
  private gained = new Map<string, number>();
  private stats = new Map<string, Stats>();
  private awards: WisdomAward[] = [];
  private used = new Set<string>();
  private sages: number[] = [];
  /** Настрій на кожен раунд (null — без нього) */
  private moods: (string | null)[] = [];
  private errors = new Map<string, string>();

  constructor(private ctx: GameContext<WisdomPublic, WisdomPrivate>) {}

  start() {
    for (const p of this.ctx.players()) this.stats.set(p.id, { votes: 0, best: 0, missed: 0, topText: "", topVotes: 0 });
    this.sages = shuffle(
      WISDOM_SAGES.map((_, i) => i),
      () => this.ctx.random(),
    );
    this.moods = this.pickMoods();
    this.enter("intro", WISDOM_TIMING.intro, () => this.nextRound());
  }

  dispose() {
    this.cancelTimer?.();
  }

  /** Перший раунд — розминка, далі щоразу інший настрій. Для перевірок: WISDOM_MOODS=three,question (none — без настрою) */
  private pickMoods(): (string | null)[] {
    const forced = process.env.WISDOM_MOODS?.split(",").map((m) => m.trim());
    const random = shuffle(WISDOM_MOODS.map((m) => m.id), () => this.ctx.random());
    return Array.from({ length: WISDOM_ROUNDS }, (_, i) => {
      if (i === 0) return null;
      const id = forced ? forced[(i - 1) % forced.length] : random[(i - 1) % random.length];
      return WISDOM_MOODS.some((m) => m.id === id) ? id : null;
    });
  }

  private get mood() {
    return this.moods[this.roundNo - 1] ?? null;
  }

  onAction(playerId: string, raw: unknown) {
    if (!raw || typeof raw !== "object" || !this.stats.has(playerId)) return;
    const a = raw as { t?: unknown; text?: unknown; key?: unknown };
    if (a.t === "answer" && this.phase === "write") {
      const text = cleanText(String(a.text ?? ""), WISDOM_ANSWER_MAX);
      if (!text) return;
      const error = wisdomMoodError(this.mood, text);
      if (error) {
        this.errors.set(playerId, error);
        return this.sendPrivate(playerId);
      }
      this.errors.delete(playerId);
      const prev = this.answers.get(playerId);
      this.answers.set(playerId, { key: prev?.key ?? "", text });
      this.publish();
      this.sendPrivate(playerId);
      this.checkAllDone();
      return;
    }
    if (a.t === "vote" && this.phase === "vote" && typeof a.key === "string") {
      if (!this.cards.some((c) => c.key === a.key)) return;
      if (this.answers.get(playerId)?.key === a.key) return; // за себе не можна
      this.votes.set(playerId, a.key);
      this.publish();
      this.sendPrivate(playerId);
      this.checkAllDone();
    }
  }

  onConnectionChange() {
    if (this.phase === "write" || this.phase === "vote") this.checkAllDone();
  }

  // ---------- Перебіг ----------

  private multiplier() {
    return this.roundNo === WISDOM_ROUNDS ? 2 : 1;
  }

  private nextRound() {
    this.roundNo++;
    this.sage = this.sages[(this.roundNo - 1) % this.sages.length];
    this.saying = this.draw();
    this.answers = new Map();
    this.votes = new Map();
    this.errors.clear();
    this.cards = [];
    this.reveal = null;
    this.enter("roundIntro", WISDOM_TIMING.roundIntro, () => this.enter("write", WISDOM_TIMING.write, () => this.startVote()));
  }

  private online() {
    return this.ctx.players().filter((p) => p.connected && this.stats.has(p.id));
  }

  /** Хто може голосувати: є хоч одна чужа відповідь */
  private canVote(id: string) {
    const mine = this.answers.get(id)?.key;
    return this.cards.some((c) => c.key !== mine);
  }

  /** Поки решта голосує — вгадай, чия мудрість переможе (картки анонімні) */
  wager(): HallWager | null {
    if ((this.phase !== "vote" && this.phase !== "reveal") || this.cards.length < 3) return null;
    // Результат віддаємо, коли ТВ уже відкрив усі картки
    const opened = !!this.reveal && !!this.timer && this.timer.endsAt - this.ctx.now() < this.timer.duration * 0.3;
    return {
      key: `wisdom-${this.roundNo}`,
      title: "Чия мудрість переможе?",
      options: this.ctx
        .players()
        .filter((p) => this.answers.has(p.id))
        .map((p) => ({ id: p.id, label: p.name, playerId: p.id })),
      bettors: [...this.votes.keys()],
      points: 100,
      open: this.phase === "vote",
      result: opened ? this.reveal!.best : null,
    };
  }

  /** Западліст: підміняє слово в мудрості, що пишеться, або ховає чужу відповідь на голосуванні */
  albatross(): AlbPlan | null {
    if (this.phase === "write") return albWordSteal(this.ctx, this.timer, (id) => this.stats.has(id) && !this.answers.has(id));
    if (this.phase === "vote")
      return albOptionSteal(
        this.ctx,
        this.timer,
        (id) => this.canVote(id) && !this.votes.has(id),
        () => this.cards.map((c) => `…${c.text}`),
        (id, i) => this.cards[i].key !== this.answers.get(id)?.key,
      );
    return null;
  }

  private checkAllDone() {
    const online = this.online();
    if (!online.length || !this.timer || this.timer.endsAt - this.ctx.now() <= WISDOM_TIMING.allDone) return;
    if (this.phase === "write" && online.every((p) => this.answers.has(p.id)))
      this.enter("write", WISDOM_TIMING.allDone, () => this.startVote());
    else if (this.phase === "vote" && online.filter((p) => this.canVote(p.id)).every((p) => this.votes.has(p.id)))
      this.enter("vote", WISDOM_TIMING.allDone, () => this.endVote());
  }

  private startVote() {
    // Ключі видаємо у випадковому порядку, щоб за ними не вгадати автора
    const authors = shuffle([...this.answers.keys()], () => this.ctx.random());
    authors.forEach((id, i) => (this.answers.get(id)!.key = String.fromCharCode(65 + i)));
    this.cards = authors.map((id) => ({ key: this.answers.get(id)!.key, text: this.answers.get(id)!.text }));
    for (const id of this.stats.keys()) if (!this.answers.has(id)) this.stats.get(id)!.missed++;
    // Голосувати немає за що — одразу розкриття
    if (this.cards.length < 2) return this.endVote();
    this.enter("vote", WISDOM_TIMING.vote, () => this.endVote());
  }

  private endVote() {
    const mult = this.multiplier();
    const res = tallyWisdom(this.answers, this.votes, mult);
    for (const c of res.cards) {
      if (c.points) {
        this.ctx.addScore(c.author, c.points);
        this.gained.set(c.author, (this.gained.get(c.author) ?? 0) + c.points);
      }
      const st = this.stats.get(c.author);
      if (!st) continue;
      st.votes += c.voters.length;
      if (res.best.includes(c.author)) st.best++;
      if (c.voters.length > st.topVotes) {
        st.topVotes = c.voters.length;
        st.topText = c.text;
      }
    }
    this.reveal = {
      cards: res.cards,
      ending: this.saying!.data.ending,
      note: this.saying!.data.note,
      best: res.best,
      unanimous: res.unanimous,
    };
    const last = this.roundNo >= WISDOM_ROUNDS;
    const reveal = WISDOM_TIMING.reveal + Math.max(0, res.cards.length - 4) * (1000 / speed);
    this.enter("reveal", reveal, () => {
      if (last) return this.finish();
      if (WISDOM_SCORES_AFTER.includes(this.roundNo))
        return this.enter("scores", WISDOM_TIMING.scores, () => {
          this.gained = new Map();
          this.nextRound();
        });
      this.nextRound();
    });
  }

  private finish() {
    this.awards = this.computeAwards();
    this.enter("final", null);
  }

  private computeAwards(): WisdomAward[] {
    const best = (pick: (s: Stats) => number, min: number) => {
      let top: [string, Stats] | null = null;
      for (const [id, s] of this.stats) if (pick(s) >= min && (!top || pick(s) > pick(top[1]))) top = [id, s];
      return top;
    };
    const out: WisdomAward[] = [];
    const votes = best((s) => s.votes, 1);
    if (votes) out.push({ id: "votes", emoji: "🦛", title: "Головний мудрець Водопоя", playerId: votes[0], text: `голосів: ${votes[1].votes}` });
    const top = best((s) => s.topVotes, 2);
    if (top) {
      const t = top[1].topText.length > 40 ? top[1].topText.slice(0, 39) + "…" : top[1].topText;
      out.push({ id: "top", emoji: "😂", title: "Цитата вечора", playerId: top[0], text: `«${t}»` });
    }
    const silent = best((s) => s.missed, 2);
    if (silent) out.push({ id: "silent", emoji: "🤐", title: "Мовчання — золото", playerId: silent[0], text: `без відповіді: ${silent[1].missed}` });
    return out;
  }

  /** Спершу схвалені з адмінки, потім вбудовані; без повторів */
  private draw(): Saying {
    const fromDb = this.ctx.content<WisdomSayingData>();
    const builtIn = WISDOM_SAYINGS.map(({ id, ...data }) => ({ id, data }));
    const seen = new Set<string>();
    const all = [...fromDb, ...builtIn].filter((c) => {
      const k = normalizeAnswer(trimSayingStart(c.data.start));
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
    let pool = unseen(this.ctx.usedContent, all.filter((c) => !this.used.has(c.id)), 1, this.ctx.random);
    if (!pool.length) pool = all;
    const dbIds = new Set(fromDb.map((c) => c.id));
    const db = pool.filter((c) => dbIds.has(c.id));
    if (db.length) pool = db;
    const pick = pool[Math.floor(this.ctx.random() * pool.length)];
    this.used.add(pick.id);
    this.ctx.usedContent.add(pick.id);
    return pick;
  }

  // ---------- Службове ----------

  private enter(phase: WisdomPhase, ms: number | null, then?: () => void) {
    this.cancelTimer?.();
    this.cancelTimer = null;
    this.phase = phase;
    const now = this.ctx.now();
    this.timer = ms === null ? null : { endsAt: now + ms, duration: ms };
    if (ms !== null && then) this.cancelTimer = this.ctx.schedule(ms, then);
    this.publish();
    for (const id of this.stats.keys()) this.sendPrivate(id);
  }

  private publish() {
    const playing = this.phase === "roundIntro" || this.phase === "write" || this.phase === "vote" || this.phase === "reveal";
    this.ctx.setPublic({
      phase: this.phase,
      serverNow: this.ctx.now(),
      timer: this.timer,
      round: this.roundNo
        ? { number: this.roundNo, total: WISDOM_ROUNDS, final: this.roundNo === WISDOM_ROUNDS, multiplier: this.multiplier(), sage: this.sage, mood: this.mood }
        : null,
      start: playing && this.saying ? trimSayingStart(this.saying.data.start) : null,
      done: this.phase === "write" ? [...this.answers.keys()] : this.phase === "vote" ? [...this.votes.keys()] : [],
      cards: this.phase === "vote" ? this.cards : null,
      reveal: this.phase === "reveal" ? this.reveal : null,
      gained: Object.fromEntries(this.gained),
      awards: this.awards,
    });
  }

  private sendPrivate(id: string) {
    const a = this.answers.get(id);
    this.ctx.setPrivate(id, {
      roundKey: this.roundNo ? `r${this.roundNo}` : null,
      myAnswer: a?.text ?? null,
      myKey: a?.key || null,
      myVote: this.votes.get(id) ?? null,
      error: this.errors.get(id) ?? null,
    });
  }
}

export const wisdomGame: GameDefinition = {
  info: getGame("wisdom")!,
  create: (ctx) => new WisdomGame(ctx),
  library: ({ stored }) => stored(),
};
