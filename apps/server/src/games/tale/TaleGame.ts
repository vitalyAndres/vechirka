import { albOptionSteal, albWordSteal } from "../albatross.ts";
import type { AlbPlan } from "@vechirka/shared";
import {
  TALE_HERO_MAX,
  TALE_ITEM_MAX,
  TALE_LINE_MAX,
  TALE_POINTS,
  TALE_SECRET_MAX,
  getGame,
  type TaleAction,
  type TaleAward,
  type TaleCard,
  type TaleGoalView,
  type TaleHero,
  type TaleKind,
  type TaleLineView,
  type TalePhase,
  type TalePrivate,
  type TalePublic,
  type TaleTask,
  type TaleToss,
} from "@vechirka/shared";
import type { GameContext, GameDefinition, GameInstance } from "../types.ts";
import { cleanText, shuffle, withAdult } from "../util.ts";
import {
  TALE_CLIFFS,
  TALE_CLIFFS_ADULT,
  TALE_ENDINGS,
  TALE_ENDINGS_ADULT,
  TALE_FILLERS,
  TALE_FILLERS_ADULT,
  TALE_FIRST,
  TALE_GOALS,
  TALE_GOALS_ADULT,
  TALE_HEROES,
  TALE_HEROES_ADULT,
  TALE_LAST,
  TALE_OPEN,
  TALE_OPEN_ADULT,
  TALE_STARTS,
  TALE_STARTS_ADULT,
  TALE_TWISTS,
} from "./content.ts";
import { MANUAL_WORDS, MANUAL_WORDS_ADULT } from "../manual/content.ts";
import { usesWord } from "../manual/ManualGame.ts";
import { unseen } from "../seen.ts";

/** Тривалості фаз, мс */
export const TALE_TIMING = {
  intro: 13_000,
  cast: 45_000,
  roundIntro: 7000,
  /** На одне речення */
  write: { blind: 50_000, ending: 55_000, open: 45_000 } as Record<TaleKind, number>,
  vote: { blind: 18_000, ending: 25_000, open: 22_000 } as Record<TaleKind, number>,
  result: { blind: 6500, ending: 10_000, open: 8000 } as Record<TaleKind, number>,
  judge: 35_000,
  verdict: 11_000,
  scores: 6000,
  allDoneGrace: 800,
  tossGrace: 6000,
  /** Читання: ~70 мс на літеру, пауза між реченнями */
  readLead: 1200,
  readGap: 900,
  readPerChar: 70,
  readTail: 1800,
};

const speed = Number(process.env.GAME_SPEED) || 1;
if (speed !== 1)
  for (const [k, v] of Object.entries(TALE_TIMING)) {
    if (typeof v === "number") (TALE_TIMING as Record<string, unknown>)[k] = v / speed;
    else for (const kind of Object.keys(v) as TaleKind[]) v[kind] /= speed;
  }

/** Скільки речень гравці дописують у кожну казку */
export const TALE_TURNS = Number(process.env.TALE_TURNS) || 4;

export const TALE_PLANS: Record<string, { plan: TaleKind[]; turns: number }> = {
  main: { plan: ["blind", "ending", "open"], turns: TALE_TURNS },
  blind: { plan: ["blind", "blind"], turns: TALE_TURNS },
  short: { plan: ["blind", "open"], turns: Math.min(3, TALE_TURNS) },
};

/** Скільки казок пишеться одночасно: до 4 гравців — кожен веде свою, далі — вдвічі менше казок */
export function taleCount(players: number) {
  return players <= 4 ? players : Math.min(4, Math.ceil(players / 2));
}

/**
 * Хто пише речення `turn` у казку `story`. Зсув (S+1) на кожному ході гарантує:
 * за хід кожен пише щонайбільше одну казку і ніхто не пише двічі поспіль одну й ту саму.
 */
export function taleWriter(story: number, turn: number, stories: number, players: number) {
  return (story + turn * (stories + 1)) % players;
}

interface Line {
  id: number;
  author: string | null;
  prompt: string;
  text: string | null;
  auto: boolean;
  item: { word: string; giver: string } | null;
}

interface Book {
  title: string;
  opener: string;
  heroes: string[];
  lines: Line[];
}

export class TaleGame implements GameInstance {
  private phase: TalePhase = "intro";
  private plan: TaleKind[];
  private turns: number;
  private round = 0;
  private turn = 0;
  private timer: { endsAt: number; duration: number } | null = null;
  private cancelTimer: (() => void) | null = null;
  private nextId = 0;

  private heroes = new Map<string, TaleHero>();
  /** Герої по черзі виходять у казки, щоб пригодилися всі */
  private castQueue: TaleHero[] = [];
  private books: Book[] = [];
  private bookIndex = 0;
  private lineAt: number[] = [];
  /** За що голосують зараз */
  private cards: TaleCard[] = [];
  /** Чернетки розв'язок і наступних речень: у кожного своя */
  private drafts = new Map<string, Line>();
  private votes = new Map<string, number[]>();
  private goals = new Map<string, string>();
  private judged = new Map<string, Record<string, boolean>>();
  private verdicts: TaleGoalView[] = [];
  private gained: Record<string, number> = {};
  /** Річ, яку гравець підкидає цього ходу: у яку казку і з яких варіантів */
  private tosses = new Map<string, { story: number; options: string[]; picked: string | null }>();
  private errors = new Map<string, string>();
  private stats = new Map<string, { votes: number; best: number; goal: number; item: number }>();
  private awards: TaleAward[] = [];

  constructor(private ctx: GameContext<TalePublic, TalePrivate>) {
    const p = TALE_PLANS[ctx.mode ?? ""] ?? TALE_PLANS.main;
    this.plan = p.plan;
    this.turns = p.turns;
  }

  start() {
    this.enter("intro", TALE_TIMING.intro, () => this.enter("cast", TALE_TIMING.cast, () => this.endCast()));
  }

  dispose() {
    this.cancelTimer?.();
    this.cancelTimer = null;
  }

  private enter(phase: TalePhase, duration: number | null, onTimeout?: () => void) {
    this.cancelTimer?.();
    this.cancelTimer = null;
    this.phase = phase;
    if (duration !== null && onTimeout) {
      this.timer = { endsAt: this.ctx.now() + duration, duration };
      this.cancelTimer = this.ctx.schedule(duration, onTimeout);
    } else this.timer = null;
    this.publish();
    // Бот або хтось спритний міг упоратись ще до початку фази
    this.checkAllDone();
  }

  private get kind(): TaleKind {
    return this.plan[Math.max(0, this.round - 1)];
  }

  private rnd<T>(list: readonly T[]): T {
    return list[Math.floor(this.ctx.random() * list.length)];
  }

  /** Вбудований матеріал, якого компанія ще не бачила */
  private take<T extends { id: string }>(regular: T[], grown: T[], n: number): T[] {
    const all = withAdult(regular, grown, this.ctx.adult, this.ctx.random, (t) => !this.ctx.usedContent.has(t.id));
    const picked: T[] = [];
    for (let i = 0; i < n; i++) {
      const fresh = unseen(this.ctx.usedContent, all.filter((t) => !picked.includes(t)), 1, this.ctx.random);
      const t = this.rnd(fresh);
      this.ctx.usedContent.add(t.id);
      picked.push(t);
    }
    return picked;
  }

  // ---------- Герої ----------

  private setHero(playerId: string, rawName: string, rawSecret: string) {
    if (this.phase !== "cast") return;
    const name = cleanText(rawName, TALE_HERO_MAX).replace(/[.!?…,;:]+$/u, "");
    const secret = cleanText(rawSecret, TALE_SECRET_MAX).replace(/[.!?…,;:]+$/u, "");
    if (name.length < 2) this.errors.set(playerId, "Героєві потрібне ім'я");
    else if (secret.length < 2) this.errors.set(playerId, "А яка в героя таємниця?");
    else {
      this.errors.delete(playerId);
      this.heroes.set(playerId, { name, secret });
    }
    this.publish();
    this.checkAllDone();
  }

  private endCast() {
    const taken = new Set([...this.heroes.values()].map((h) => h.name));
    const spare = shuffle(withAdult(TALE_HEROES, TALE_HEROES_ADULT, this.ctx.adult, this.ctx.random), this.ctx.random).filter((h) => !taken.has(h.name));
    this.castQueue = [
      ...shuffle([...this.heroes.values()], this.ctx.random),
      // Удвох у казці веселіше, ніж самому: якщо своїх героїв бракує, приходять чужі
      ...spare.slice(0, Math.max(0, Math.max(2, this.ctx.players().length) - this.heroes.size)),
    ];
    this.startRound(1);
  }

  private nextHero(): TaleHero {
    const h = this.castQueue.shift()!;
    this.castQueue.push(h);
    return h;
  }

  // ---------- Раунд ----------

  private line(author: string | null, prompt = "", text: string | null = null): Line {
    return { id: this.nextId++, author, prompt, text, auto: author === null, item: null };
  }

  private startRound(round: number) {
    this.round = round;
    this.turn = 0;
    this.gained = {};
    this.cards = [];
    this.votes.clear();
    this.errors.clear();
    this.goals.clear();
    this.judged.clear();
    this.verdicts = [];
    this.drafts.clear();
    this.tosses.clear();
    this.bookIndex = 0;
    this.nextId = 0;
    const kind = this.kind;
    if (kind === "blind") this.setupBlind();
    else {
      const [a, b] = [this.nextHero(), this.nextHero()];
      const src = kind === "ending" ? this.take(TALE_CLIFFS, TALE_CLIFFS_ADULT, 1)[0] : this.take(TALE_OPEN, TALE_OPEN_ADULT, 1)[0];
      const [opener, ...rest] = src.lines.map((l) => l.replace("{a}", a.name).replace("{b}", b.name)).map((l) => l.charAt(0).toLocaleUpperCase("uk") + l.slice(1));
      this.books = [{ title: src.title, opener, heroes: [a.name, b.name], lines: rest.map((t) => this.line(null, "", t)) }];
      if (kind === "open") {
        const goals = shuffle(withAdult(TALE_GOALS, TALE_GOALS_ADULT, this.ctx.adult, this.ctx.random), this.ctx.random);
        this.ctx.players().forEach((p, i) => this.goals.set(p.id, goals[i % goals.length].text));
      }
    }
    this.enter("roundIntro", TALE_TIMING.roundIntro, () => (kind === "ending" ? this.startRead(0) : this.startTurn(0)));
  }

  private setupBlind() {
    const players = shuffle(this.ctx.players(), this.ctx.random);
    const n = players.length;
    const count = taleCount(n);
    const twists = shuffle(TALE_TWISTS, this.ctx.random);
    let tw = 0;
    this.books = this.take(TALE_STARTS, TALE_STARTS_ADULT, count).map((start, story) => {
      const hero = this.nextHero();
      return {
        title: start.title,
        opener: `${start.opener} Аж ось і ще один герой: ${hero.name}. Таємниця героя: ${hero.secret}.`,
        heroes: [hero.name],
        lines: Array.from({ length: this.turns }, (_, turn) =>
          this.line(players[taleWriter(story, turn, count, n)].id, turn === 0 ? this.rnd(TALE_FIRST) : turn === this.turns - 1 ? this.rnd(TALE_LAST) : twists[tw++ % twists.length]),
        ),
      };
    });
  }

  private startTurn(turn: number) {
    this.turn = turn;
    this.errors.clear();
    this.votes.clear();
    this.cards = [];
    this.drafts.clear();
    if (this.kind === "blind") this.dealTosses();
    else {
      const prompt = this.kind === "ending" ? "" : turn === this.turns - 1 ? "Останнє речення: чим усе скінчилося?" : this.rnd(TALE_TWISTS);
      for (const p of this.ctx.players()) this.drafts.set(p.id, this.line(p.id, prompt));
    }
    this.enter("write", TALE_TIMING.write[this.kind], () => this.endTurn());
  }

  private endTurn() {
    if (this.kind === "blind") {
      const fillers = shuffle(withAdult(TALE_FILLERS, TALE_FILLERS_ADULT, this.ctx.adult, this.ctx.random), this.ctx.random);
      this.books.forEach((s, i) => {
        const l = s.lines[this.turn];
        if (!l.text) {
          l.text = fillers[i % fillers.length];
          l.auto = true;
        }
      });
      if (this.turn + 1 < this.turns) this.startTurn(this.turn + 1);
      else this.startRead(0);
      return;
    }
    let lines = [...this.drafts.values()].filter((l) => l.text);
    if (!lines.length) {
      const own = this.kind === "ending" ? withAdult(TALE_ENDINGS, TALE_ENDINGS_ADULT, this.ctx.adult, this.ctx.random) : TALE_FILLERS;
      lines = [this.line(null, "", this.rnd(own))];
    }
    this.cards = shuffle(lines, this.ctx.random).map((l) => this.card(l));
    if (this.kind === "ending") this.startShow();
    else this.startVote();
  }

  /** На кожне наступне речення — одна річ; підкидає хтось інший, спершу ті, хто цього ходу не пише */
  private dealTosses() {
    this.tosses.clear();
    if (this.turn + 1 >= this.turns) return;
    const busy = new Set(this.current().map((l) => l.author));
    const givers = shuffle(this.ctx.players().map((p) => p.id), this.ctx.random).sort((a, b) => Number(busy.has(a)) - Number(busy.has(b)));
    const words = shuffle(withAdult(MANUAL_WORDS, MANUAL_WORDS_ADULT, this.ctx.adult, this.ctx.random), this.ctx.random);
    this.books.forEach((s, story) => {
      const i = givers.findIndex((id) => id !== s.lines[this.turn + 1].author);
      if (i < 0) return;
      const [giver] = givers.splice(i, 1);
      this.tosses.set(giver, { story, options: words.splice(0, 3), picked: null });
    });
  }

  private toss(playerId: string, raw: string) {
    const t = this.tosses.get(playerId);
    // Спершу своє речення, потім — чужий клопіт
    if (this.phase !== "write" || !t || this.current().some((l) => l.author === playerId && !l.text)) return;
    const word = cleanText(raw, TALE_ITEM_MAX).toLocaleLowerCase("uk");
    if (!/^\p{L}[\p{L}'’ʼ-]{2,}$/u.test(word)) this.errors.set(playerId, "Одне слово, від трьох літер");
    else {
      this.errors.delete(playerId);
      t.picked = word;
      this.books[t.story].lines[this.turn + 1].item = { word, giver: playerId };
    }
    this.publish();
    this.checkAllDone();
  }

  /** Рядки, які пишуться зараз */
  private current(): Line[] {
    return this.kind === "blind" ? this.books.map((s) => s.lines[this.turn]) : [...this.drafts.values()];
  }

  /** Під час читання: речення, яке звучить зараз */
  laughable() {
    if ((this.phase !== "read" && this.phase !== "show") || !this.timer) return null;
    const elapsed = this.ctx.now() - (this.timer.endsAt - this.timer.duration);
    const i = this.lineAt.filter((t) => elapsed >= t).length;
    const line = this.phase === "show" ? this.cards[i - 1] : this.books[this.bookIndex].lines[i - 2];
    return line && !line.auto && line.author ? { key: `tale-${this.round}-${this.phase}-${line.id}`, authors: [line.author] } : null;
  }

  // ---------- Читання ----------

  private chars(t: string) {
    return (t.length + 8) * TALE_TIMING.readPerChar;
  }

  private startRead(index: number) {
    this.bookIndex = index;
    this.cards = [];
    const s = this.books[index];
    this.lineAt = [0];
    let t = TALE_TIMING.readLead + this.chars(s.title) + this.chars(s.opener);
    for (const l of s.lines) {
      this.lineAt.push(Math.round(t));
      t += TALE_TIMING.readGap + this.chars(l.text!);
    }
    const next = () => {
      if (this.kind === "ending") return this.startTurn(0);
      if (this.kind === "open") return this.startJudge();
      this.cards = s.lines.map((l) => this.card(l));
      this.startVote();
    };
    this.enter("read", Math.round(t + TALE_TIMING.readTail), next);
  }

  /** Кіт по черзі зачитує розв'язки */
  private startShow() {
    this.lineAt = [];
    let t = TALE_TIMING.readLead;
    for (const c of this.cards) {
      this.lineAt.push(Math.round(t));
      t += TALE_TIMING.readGap + this.chars(c.text);
    }
    this.enter("show", Math.round(t + TALE_TIMING.readTail), () => this.startVote());
  }

  // ---------- Голосування ----------

  private card(l: Line): TaleCard {
    return { id: l.id, text: l.text ?? "", author: l.author, auto: l.auto, item: this.itemOf(l), voters: [], points: 0, best: false };
  }

  private get votesEach() {
    return this.kind === "ending" && this.ctx.players().length >= 6 ? 2 : 1;
  }

  private votable(playerId: string) {
    return this.cards.filter((c) => c.author !== playerId && !c.auto).map((c) => c.id);
  }

  private votesFor(playerId: string) {
    return Math.min(this.votesEach, this.votable(playerId).length);
  }

  private startVote() {
    this.votes.clear();
    if (!this.ctx.players().some((p) => this.votesFor(p.id) > 0)) return this.showResults();
    this.enter("vote", TALE_TIMING.vote[this.kind], () => this.showResults());
  }

  private give(id: string, points: number) {
    if (points) this.gained[id] = (this.gained[id] ?? 0) + points;
  }

  private showResults() {
    const kind = this.kind;
    for (const [v, list] of this.votes) for (const i of list) this.cards.find((c) => c.id === i)?.voters.push(v);
    const max = Math.max(0, ...this.cards.map((c) => c.voters.length));
    let best = max > 0 ? this.cards.filter((c) => c.voters.length === max) : [];
    // У спільну казку йде рівно одне речення: якщо голоси порівну (або їх немає), кіт обирає сам
    if (kind === "open") {
      const pool = best.length ? best : this.cards.filter((c) => !c.auto);
      best = [this.rnd(pool.length ? pool : this.cards)];
    }
    for (const c of this.cards) {
      c.best = best.includes(c);
      if (c.auto || !c.author) continue;
      const used = !!c.item?.used;
      c.points = TALE_POINTS.line + c.voters.length * TALE_POINTS.vote[kind] + (c.best ? TALE_POINTS.best[kind] : 0) + (used ? TALE_POINTS.item : 0);
      this.give(c.author, c.points);
      if (used) {
        this.give(c.item!.giver, TALE_POINTS.item);
        this.statsOf(c.item!.giver).item++;
      }
      const st = this.statsOf(c.author);
      st.votes += c.voters.length;
      if (c.best) st.best++;
    }
    if (kind !== "blind" && best.length) {
      const c = best[0];
      this.books[0].lines.push({ id: c.id, author: c.author, prompt: "", text: c.text, auto: c.auto, item: null });
    }
    this.enter("result", TALE_TIMING.result[kind] + (kind === "open" ? this.chars(best[0]?.text ?? "") : 0), () => {
      if (kind === "blind") return this.bookIndex + 1 < this.books.length ? this.startRead(this.bookIndex + 1) : this.showScores();
      if (kind === "ending") return this.showScores();
      if (this.turn + 1 < this.turns) return this.startTurn(this.turn + 1);
      this.startRead(0);
    });
  }

  // ---------- Таємні бажання ----------

  private judges(playerId: string) {
    return [...this.goals.keys()].filter((id) => id !== playerId && this.ctx.players().some((p) => p.id === id));
  }

  private startJudge() {
    this.judged.clear();
    this.enter("judge", TALE_TIMING.judge, () => this.endJudge());
  }

  private judge(playerId: string, id: string, ok: boolean) {
    if (this.phase !== "judge" || !this.judges(playerId).includes(id)) return;
    this.judged.set(playerId, { ...this.judged.get(playerId), [id]: ok });
    this.publish();
    this.checkAllDone();
  }

  private endJudge() {
    this.verdicts = this.ctx.players().filter((p) => this.goals.has(p.id)).map((p) => {
      const by = (ok: boolean) => [...this.judged].filter(([, m]) => m[p.id] === ok).map(([id]) => id);
      const yes = by(true);
      const no = by(false);
      // Порівну — на користь мрійника; ніхто не розсудив — не рахується
      const ok = yes.length > 0 && yes.length >= no.length;
      if (ok) {
        this.give(p.id, TALE_POINTS.goal);
        this.statsOf(p.id).goal++;
      }
      return { playerId: p.id, text: this.goals.get(p.id)!, yes, no, ok };
    });
    this.enter("verdict", TALE_TIMING.verdict, () => this.showScores());
  }

  private showScores() {
    for (const [id, pts] of Object.entries(this.gained)) this.ctx.addScore(id, pts);
    this.enter("scores", TALE_TIMING.scores, () => {
      if (this.round < this.plan.length) this.startRound(this.round + 1);
      else this.finish();
    });
  }

  private statsOf(id: string) {
    let st = this.stats.get(id);
    if (!st) this.stats.set(id, (st = { votes: 0, best: 0, goal: 0, item: 0 }));
    return st;
  }

  private finish() {
    const top = (key: "votes" | "best" | "goal" | "item") => {
      let w: [string, number] | null = null;
      for (const p of this.ctx.players()) {
        const v = this.stats.get(p.id)?.[key] ?? 0;
        if (v > 0 && (!w || v > w[1])) w = [p.id, v];
      }
      return w;
    };
    this.awards = [];
    const votes = top("votes");
    if (votes) this.awards.push({ id: "votes", emoji: "📖", title: "Казкар вечора", playerId: votes[0], text: `голосів: ${votes[1]}` });
    const best = top("best");
    if (best) this.awards.push({ id: "best", emoji: "🪶", title: "Золоте перо", playerId: best[0], text: `найкращих рядків: ${best[1]}` });
    const goal = top("goal");
    if (goal) this.awards.push({ id: "goal", emoji: "🐟", title: "Золота рибка", playerId: goal[0], text: "таємне бажання справдилось" });
    const item = top("item");
    if (item) this.awards.push({ id: "item", emoji: "🎒", title: "Постачальник реквізиту", playerId: item[0], text: `речей у казках: ${item[1]}` });
    this.enter("final", null);
  }

  // ---------- Дії ----------

  onAction(playerId: string, raw: unknown) {
    const a = raw as TaleAction;
    if (!a || typeof a !== "object" || !this.ctx.players().some((p) => p.id === playerId)) return;
    if (a.type === "hero" && typeof a.name === "string" && typeof a.secret === "string") this.setHero(playerId, a.name, a.secret);
    else if (a.type === "line" && typeof a.text === "string") this.write(playerId, a.text);
    else if (a.type === "toss" && typeof a.word === "string") this.toss(playerId, a.word);
    else if (a.type === "vote" && typeof a.id === "number") this.vote(playerId, a.id);
    else if (a.type === "judge" && typeof a.id === "string" && typeof a.ok === "boolean") this.judge(playerId, a.id, a.ok);
  }

  private write(playerId: string, raw: string) {
    if (this.phase !== "write") return;
    const l = this.current().find((x) => x.author === playerId);
    if (!l) return;
    const text = cleanText(raw, TALE_LINE_MAX);
    if (!text) this.errors.set(playerId, "Напиши хоч щось");
    else {
      this.errors.delete(playerId);
      l.text = text;
    }
    this.publish();
    this.checkAllDone();
  }

  private vote(playerId: string, id: number) {
    if (this.phase !== "vote" || !this.votable(playerId).includes(id)) return;
    const mine = this.votes.get(playerId) ?? [];
    const limit = this.votesFor(playerId);
    if (mine.includes(id)) this.votes.set(playerId, mine.filter((i) => i !== id));
    else if (mine.length < limit) this.votes.set(playerId, [...mine, id]);
    else if (limit === 1) this.votes.set(playerId, [id]);
    else return;
    this.publish();
    this.checkAllDone();
  }

  onConnectionChange() {
    this.checkAllDone();
    this.publish();
  }

  /** Западліст: висмикує слово з речення, що пишеться, або ховає рядок на голосуванні */
  albatross(): AlbPlan | null {
    const { actors, done } = this.actorsAndDone();
    const busy = (id: string) => actors.includes(id) && !done.includes(id);
    if (this.phase === "write") return albWordSteal(this.ctx, this.timer, busy);
    if (this.phase === "vote")
      return albOptionSteal(
        this.ctx,
        this.timer,
        busy,
        () => this.cards.map((c) => c.text),
        (id, i) => this.votable(id).includes(this.cards[i].id) && !(this.votes.get(id) ?? []).includes(this.cards[i].id),
      );
    return null;
  }

  private actorsAndDone(): { actors: string[]; done: string[] } {
    const ids = this.ctx.players().map((p) => p.id);
    const some = (actors: string[], ok: (id: string) => boolean) => ({ actors, done: actors.filter(ok) });
    switch (this.phase) {
      case "cast":
        return some(ids, (id) => this.heroes.has(id));
      case "write": {
        const cur = this.current();
        return some(ids.filter((id) => cur.some((l) => l.author === id)), (id) => cur.every((l) => l.author !== id || !!l.text));
      }
      case "vote":
        return some(ids.filter((id) => this.votesFor(id) > 0), (id) => (this.votes.get(id)?.length ?? 0) >= this.votesFor(id));
      case "judge":
        return some(ids.filter((id) => this.judges(id).length > 0), (id) => this.judges(id).every((x) => this.judged.get(id)?.[x] !== undefined));
      default:
        return { actors: [], done: [] };
    }
  }

  private checkAllDone() {
    const next: Partial<Record<TalePhase, () => void>> = {
      cast: () => this.endCast(),
      write: () => this.endTurn(),
      vote: () => this.showResults(),
      judge: () => this.endJudge(),
    };
    const go = next[this.phase];
    if (!go || !this.timer) return;
    const { actors, done } = this.actorsAndDone();
    const connected = new Set(this.ctx.players().filter((p) => p.connected).map((p) => p.id));
    const active = actors.filter((id) => connected.has(id));
    if (!active.length || !active.every((id) => done.includes(id))) return;
    // Хтось іще обирає річ для наступного речення — трохи зачекаємо
    const tossing = this.phase === "write" && this.kind === "blind" && [...this.tosses].some(([id, t]) => !t.picked && connected.has(id));
    this.cancelTimer?.();
    this.cancelTimer = this.ctx.schedule(Math.min(tossing ? TALE_TIMING.tossGrace : TALE_TIMING.allDoneGrace, Math.max(0, this.timer.endsAt - this.ctx.now())), go);
  }

  // ---------- Стан ----------

  private itemOf(l: Line) {
    return l.item && { ...l.item, used: !l.auto && !!l.text && usesWord(l.text, l.item.word) };
  }

  private view(l: Line, open: boolean): TaleLineView {
    return { id: l.id, text: l.text ?? "", author: open && !l.auto ? l.author : null, auto: l.auto, item: open ? this.itemOf(l) : null };
  }

  /** Текст казки на ТВ: наосліп — лише коли дописано; автори — лише там, де їх уже розкрито */
  private linesOf(book: Book): TaleLineView[] {
    if (this.kind === "blind") {
      const index = this.books.indexOf(book);
      const told = this.phase === "scores" || index < this.bookIndex || (index === this.bookIndex && ["read", "vote", "result"].includes(this.phase));
      if (!told) return [];
      return book.lines.map((l) => this.view(l, index < this.bookIndex || this.phase === "result" || this.phase === "scores"));
    }
    // Фінал, який щойно обрали, стає в книжку лише після оголошення
    return book.lines.map((l) => this.view(l, true));
  }

  private taskOf(id: string): TaleTask | null {
    if (this.phase !== "write") return null;
    const l = this.current().find((x) => x.author === id);
    if (!l) return null;
    const book = this.kind === "blind" ? this.books.find((b) => b.lines.includes(l))! : this.books[0];
    const before = this.kind === "blind" ? book.lines.slice(0, this.turn) : book.lines;
    const prev = before.at(-1)?.text ?? null;
    return {
      kind: this.kind,
      title: book.title,
      heroes: book.heroes,
      prev: prev ?? book.opener,
      prevIsOpener: prev === null,
      prompt: l.prompt,
      last: this.kind === "ending" || this.turn === this.turns - 1,
      text: l.text,
      item: l.item?.word ?? null,
    };
  }

  private tossView(id: string): TaleToss | null {
    const t = this.phase === "write" && this.kind === "blind" ? this.tosses.get(id) : undefined;
    return t ? { title: this.books[t.story].title, options: t.options, picked: t.picked } : null;
  }

  private publish() {
    const { actors, done } = this.actorsAndDone();
    const reveal = this.phase === "result";
    const early = this.phase === "intro" || this.phase === "cast" || this.phase === "final";
    this.ctx.setPublic({
      phase: this.phase,
      kind: this.kind,
      plan: this.plan,
      round: this.round,
      totalRounds: this.plan.length,
      timer: this.timer,
      serverNow: this.ctx.now(),
      turn: this.turn,
      totalTurns: this.kind === "ending" ? 1 : this.turns,
      books: early ? [] : this.books.map((s, index) => ({ index, title: s.title, opener: s.opener, heroes: s.heroes, lines: this.linesOf(s) })),
      bookIndex: this.bookIndex,
      lineAt: this.phase === "read" || this.phase === "show" ? this.lineAt : [],
      // Автори, голоси й підкинуті речі — лише в результатах
      cards: ["show", "vote", "result"].includes(this.phase)
        ? this.cards.map((c) => (reveal ? { ...c, author: c.auto ? null : c.author } : { ...c, author: null, item: null, voters: [], points: 0, best: false }))
        : [],
      goals:
        this.phase === "verdict"
          ? this.verdicts
          : this.phase === "judge"
            ? this.ctx.players().filter((p) => this.goals.has(p.id)).map((p) => ({ playerId: p.id, text: this.goals.get(p.id)!, yes: [], no: [], ok: false }))
            : [],
      actors,
      done,
      votesEach: this.votesEach,
      gained: this.phase === "scores" ? this.gained : {},
      awards: this.phase === "final" ? this.awards : [],
    });
    for (const p of this.ctx.players())
      this.ctx.setPrivate(p.id, {
        hero: this.heroes.get(p.id) ?? null,
        task: this.taskOf(p.id),
        mine: this.cards.filter((c) => c.author === p.id).map((c) => c.id),
        myVotes: this.votes.get(p.id) ?? [],
        toss: this.tossView(p.id),
        goal: this.goals.get(p.id) ?? null,
        judged: this.judged.get(p.id) ?? {},
        error: this.errors.get(p.id) ?? null,
      });
  }
}

export const taleGame: GameDefinition = {
  info: getGame("tale")!,
  create: (ctx) => new TaleGame(ctx),
  library: ({ mode, adult }) => {
    const plan = (TALE_PLANS[mode] ?? TALE_PLANS.main).plan;
    return [
      ...TALE_STARTS,
      ...(adult ? TALE_STARTS_ADULT : []),
      ...(plan.includes("ending") ? [...TALE_CLIFFS, ...(adult ? TALE_CLIFFS_ADULT : [])] : []),
      ...(plan.includes("open") ? [...TALE_OPEN, ...(adult ? TALE_OPEN_ADULT : [])] : []),
    ].map((t) => t.id);
  },
};
