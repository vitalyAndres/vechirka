import {
  REVIEW_GOODS,
  REVIEW_MAX,
  REVIEW_OPTIONS,
  REVIEW_POINTS,
  REVIEW_REPLY_MAX,
  getGame,
  reviewLines,
  reviewProblem,
  type AlbPlan,
  type ReviewAction,
  type ReviewAward,
  type ReviewCard,
  type ReviewGoodsId,
  type ReviewPhase,
  type ReviewPrivate,
  type ReviewPublic,
} from "@vechirka/shared";
import type { GameContext, GameDefinition, GameInstance } from "../types.ts";
import { albOptionSteal, albWordSteal } from "../albatross.ts";
import { staleness } from "../seen.ts";
import { cleanText, shuffle } from "../util.ts";
import { REVIEW_NIGHTS, REVIEW_PHRASES, REVIEW_REPLIES, type ReviewNight } from "./content.ts";

/** Тривалості фаз, мс */
export const REVIEW_TIMING = {
  intro: 12_000,
  roundIntro: 6500,
  write: 100_000,
  reply: 60_000,
  guess: 28_000,
  reveal: 10_000,
  grace: 800,
  /** Читання: вступ, ~80 мс на літеру, пауза між рядками */
  lead: 2600,
  char: 80,
  gap: 900,
  tail: 1200,
};
const speed = Number(process.env.GAME_SPEED) || 1;
if (speed !== 1) for (const k of Object.keys(REVIEW_TIMING) as (keyof typeof REVIEW_TIMING)[]) REVIEW_TIMING[k] /= speed;

/** Раунди: чи відповідає магазин. Останній подвійний, якщо їх більше одного */
export const REVIEW_MODES: Record<string, boolean[]> = { full: [false, true], quick: [true] };

const GOODS = Object.keys(REVIEW_GOODS) as ReviewGoodsId[];

interface Order {
  id: string;
  goods: ReviewGoodsId;
  night: ReviewNight;
  phrases: string[];
  sent: { plus: string; minus: string; stars: number } | null;
  auto: boolean;
  /** Хто відповідає за магазин */
  clerk: string | null;
  reply: string | null;
}

interface Stats {
  right: number;
  stars: number;
  hits: number;
  subtle: number;
}

export class ReviewGame implements GameInstance {
  private phase: ReviewPhase = "intro";
  private round = 0;
  private timer: ReviewPublic["timer"] = null;
  private cancelTimer: (() => void) | null = null;
  private finishing = false;

  private orders: Order[] = [];
  private turn = 0;
  private lineAt: number[] = [];
  private options: string[] = [];
  private answers = new Map<string, { i: number; stars: number | null; worth: number }>();
  private reveal: ReviewPublic["reveal"] = null;
  private stats = new Map<string, Stats>();
  private replied = new Set<string>();
  private awards: ReviewAward[] = [];

  constructor(private ctx: GameContext<ReviewPublic, ReviewPrivate>) {}

  private get rounds() {
    return REVIEW_MODES[this.ctx.mode ?? ""] ?? REVIEW_MODES.full;
  }
  private get withReply() {
    return !!this.rounds[this.round - 1];
  }
  private get mult() {
    return this.rounds.length > 1 && this.round === this.rounds.length ? 2 : 1;
  }
  private get order(): Order | undefined {
    return this.orders[this.turn];
  }

  start() {
    this.enter("intro", REVIEW_TIMING.intro, () => this.startRound());
  }

  dispose() {
    this.cancelTimer?.();
    this.cancelTimer = null;
  }

  private enter(phase: ReviewPhase, duration: number | null, next?: () => void) {
    this.cancelTimer?.();
    this.cancelTimer = null;
    this.finishing = false;
    this.phase = phase;
    this.timer = null;
    if (duration !== null && next) {
      this.timer = { endsAt: this.ctx.now() + duration, duration };
      this.cancelTimer = this.ctx.schedule(duration, next);
    }
    this.publish();
  }

  // ---------- Раунд ----------

  private startRound() {
    this.round++;
    this.turn = 0;
    this.reveal = null;
    this.answers.clear();
    const ids = shuffle(
      this.ctx.players().map((p) => p.id),
      this.ctx.random,
    );
    const nights = this.fresh(REVIEW_NIGHTS, (n) => `night-${n.id}`, ids.length);
    const goods = this.fresh(GOODS, (g) => `goods-${g}`, ids.length);
    this.orders = ids.map((id, i) => ({
      id,
      goods: goods[i],
      night: nights[i],
      phrases: shuffle(REVIEW_PHRASES[goods[i]], this.ctx.random),
      sent: null,
      auto: false,
      clerk: this.withReply ? ids[(i + 1) % ids.length] : null,
      reply: null,
    }));
    this.enter("roundIntro", REVIEW_TIMING.roundIntro, () => this.enter("write", REVIEW_TIMING.write, () => this.endWrite()));
  }

  /** Спершу те, чого ще не було (або було найдавніше) */
  private fresh<T>(pool: T[], key: (x: T) => string, n: number): T[] {
    const old = staleness(this.ctx.usedContent, pool, key);
    const got = shuffle([...pool], this.ctx.random)
      .sort((a, b) => old(a) - old(b))
      .slice(0, n);
    for (const x of got) this.ctx.usedContent.add(key(x));
    return got;
  }

  private endWrite() {
    for (const o of this.orders) {
      if (o.sent) continue;
      o.sent = { plus: o.night.plus, minus: o.night.minus, stars: o.night.stars };
      o.auto = true;
    }
    if (this.withReply) return this.enter("reply", REVIEW_TIMING.reply, () => this.endReply());
    this.startRead();
  }

  private endReply() {
    const pool = this.fresh(REVIEW_REPLIES, (r) => `reply-${r}`, this.orders.length);
    this.orders.forEach((o, i) => (o.reply ??= pool[i % pool.length]));
    this.startRead();
  }

  private card(o: Order): ReviewCard {
    return { author: o.id, goods: o.goods, plus: o.sent!.plus, minus: o.sent!.minus, auto: o.auto, reply: o.clerk && o.reply ? { by: o.clerk, text: o.reply } : null };
  }

  // ---------- Відгук на екрані ----------

  private startRead() {
    this.answers.clear();
    this.reveal = null;
    const o = this.order!;
    const wrong = shuffle(
      REVIEW_NIGHTS.filter((n) => n.id !== o.night.id),
      this.ctx.random,
    ).slice(0, REVIEW_OPTIONS - 1);
    this.options = shuffle([o.night, ...wrong], this.ctx.random).map((n) => n.text);
    let at = REVIEW_TIMING.lead;
    this.lineAt = reviewLines(this.card(o)).map((l) => {
      const start = Math.round(at);
      at += (l.label.length + l.text.length) * REVIEW_TIMING.char + REVIEW_TIMING.gap;
      return start;
    });
    this.enter("read", Math.round(at + REVIEW_TIMING.tail), () => this.enter("guess", REVIEW_TIMING.guess, () => this.toReveal()));
  }

  private worth() {
    if (!this.timer) return REVIEW_POINTS.slow;
    const left = Math.max(0, Math.min(1, (this.timer.endsAt - this.ctx.now()) / this.timer.duration));
    return Math.round((REVIEW_POINTS.slow + (REVIEW_POINTS.fast - REVIEW_POINTS.slow) * left) / 10) * 10;
  }

  private guessers() {
    return this.ctx
      .players()
      .map((p) => p.id)
      .filter((id) => id !== this.order?.id);
  }

  private toReveal() {
    const o = this.order!;
    const right = this.options.indexOf(o.night.text);
    const stars = o.sent!.stars;
    const gained: Record<string, number> = {};
    const give = (id: string, pts: number) => {
      if (pts && this.ctx.players().some((p) => p.id === id)) gained[id] = (gained[id] ?? 0) + pts * this.mult;
    };
    let hits = 0;
    for (const [id, a] of this.answers) {
      const st = this.statsOf(id);
      if (a.i === right) {
        hits++;
        st.right++;
        give(id, a.worth);
      }
      if (a.stars === stars) {
        st.stars++;
        give(id, REVIEW_POINTS.stars);
      }
    }
    // Натяк тонкий, коли впізнали, але не всі
    const subtle = !o.auto && hits > 0 && hits < this.answers.size;
    if (!o.auto) {
      const st = this.statsOf(o.id);
      st.hits += hits;
      if (subtle) st.subtle++;
      give(o.id, hits * REVIEW_POINTS.hit + (subtle ? REVIEW_POINTS.subtle : 0));
    }
    for (const [id, pts] of Object.entries(gained)) this.ctx.addScore(id, pts);
    this.reveal = { right, stars, guesses: Object.fromEntries([...this.answers].map(([id, a]) => [id, { i: a.i, stars: a.stars }])), gained, subtle };
    this.enter("reveal", REVIEW_TIMING.reveal, () => this.next());
  }

  private next() {
    this.turn++;
    if (this.turn < this.orders.length) return this.startRead();
    if (this.round < this.rounds.length) return this.startRound();
    this.finish();
  }

  private statsOf(id: string) {
    let s = this.stats.get(id);
    if (!s) this.stats.set(id, (s = { right: 0, stars: 0, hits: 0, subtle: 0 }));
    return s;
  }

  private finish() {
    this.awards = [];
    const add = (id: string, emoji: string, title: string, key: keyof Stats, text: (n: number) => string) => {
      const best = this.ctx
        .players()
        .map((p) => ({ id: p.id, n: this.stats.get(p.id)?.[key] ?? 0 }))
        .sort((x, y) => y.n - x.n)[0];
      if (best?.n) this.awards.push({ id, emoji, title, playerId: best.id, text: text(best.n) });
    };
    add("right", "🔎", "Перевірений покупець", "right", (n) => `ночей упізнано: ${n}`);
    add("subtle", "🪶", "Тонкий натяк", "subtle", (n) => `відгуків, які зрозуміли не всі: ${n}`);
    add("hits", "📦", "Корисний відгук", "hits", (n) => `упізнали з опису: ${n}`);
    add("stars", "⭐", "Око на зірки", "stars", (n) => `оцінок угадано: ${n}`);
    this.enter("final", null);
  }

  // ---------- Дії ----------

  onAction(id: string, raw: unknown) {
    const a = raw as ReviewAction;
    if (!a || typeof a !== "object" || !this.ctx.players().some((p) => p.id === id)) return;
    const mine = this.orders.find((o) => o.id === id);
    if (a.t === "write" && this.phase === "write" && mine) {
      const plus = typeof a.plus === "string" ? cleanText(a.plus, REVIEW_MAX) : "";
      const minus = typeof a.minus === "string" ? cleanText(a.minus, REVIEW_MAX) : "";
      if (reviewProblem(plus, minus, a.stars, mine.night.ban)) return;
      mine.sent = { plus, minus, stars: a.stars };
    } else if (a.t === "edit" && this.phase === "write" && mine?.sent) {
      mine.sent = null;
      this.resume(() => this.endWrite());
    } else if (a.t === "reply" && this.phase === "reply") {
      const o = this.orders.find((x) => x.clerk === id);
      const text = typeof a.text === "string" ? cleanText(a.text, REVIEW_REPLY_MAX) : "";
      if (!o || text.length < 2) return;
      o.reply = text;
      this.replied.add(id);
    } else if (a.t === "answer" && this.phase === "guess") {
      const i = Number(a.i);
      if (this.answers.has(id) || !this.options[i] || !this.guessers().includes(id)) return;
      this.answers.set(id, { i, stars: null, worth: this.worth() });
    } else if (a.t === "stars" && this.phase === "guess") {
      const got = this.answers.get(id);
      if (!got || got.stars !== null || !Number.isInteger(a.n) || a.n < 1 || a.n > 5) return;
      got.stars = a.n;
    } else return;
    this.publish();
    this.checkDone();
  }

  /** Передумали в паузу перед кінцем фази — чекаємо далі */
  private resume(go: () => void) {
    if (!this.finishing) return;
    this.finishing = false;
    this.cancelTimer?.();
    this.cancelTimer = this.ctx.schedule(Math.max(0, this.timer!.endsAt - this.ctx.now()), go);
  }

  onConnectionChange() {
    this.publish();
    this.checkDone();
  }

  laughable() {
    if (this.phase !== "read" && this.phase !== "guess") return null;
    const o = this.order!;
    const authors = [...(o.auto ? [] : [o.id]), ...(o.clerk && this.replied.has(o.clerk) ? [o.clerk] : [])];
    return authors.length ? { key: `review-${this.round}-${this.turn}`, authors } : null;
  }

  albatross(): AlbPlan | null {
    if (this.finishing) return null;
    if (this.phase === "write") return albWordSteal(this.ctx, this.timer, (id) => this.orders.some((o) => o.id === id && !o.sent));
    if (this.phase !== "guess") return null;
    return albOptionSteal(
      this.ctx,
      this.timer,
      (id) => this.guessers().includes(id) && !this.answers.has(id),
      () => this.options,
    );
  }

  private progress(): { actors: string[]; done: string[] } {
    const here = this.ctx.players().map((p) => p.id);
    const by = (actors: string[], has: (id: string) => boolean) => ({ actors, done: actors.filter(has) });
    if (this.phase === "write") return by(here.filter((id) => this.orders.some((o) => o.id === id)), (id) => !!this.orders.find((o) => o.id === id)!.sent);
    if (this.phase === "reply") return by(here.filter((id) => this.orders.some((o) => o.clerk === id)), (id) => !!this.orders.find((o) => o.clerk === id)!.reply);
    if (this.phase === "guess") return by(this.guessers(), (id) => (this.answers.get(id)?.stars ?? null) !== null);
    return { actors: [], done: [] };
  }

  private checkDone() {
    if (this.finishing || !this.timer) return;
    const next: Partial<Record<ReviewPhase, () => void>> = { write: () => this.endWrite(), reply: () => this.endReply(), guess: () => this.toReveal() };
    const go = next[this.phase];
    if (!go) return;
    const { actors, done } = this.progress();
    const on = new Set(
      this.ctx
        .players()
        .filter((p) => p.connected)
        .map((p) => p.id),
    );
    const active = actors.filter((id) => on.has(id));
    if (!active.length || !active.every((id) => done.includes(id))) return;
    this.finishing = true;
    this.cancelTimer?.();
    this.cancelTimer = this.ctx.schedule(Math.min(REVIEW_TIMING.grace, Math.max(0, this.timer.endsAt - this.ctx.now())), go);
  }

  // ---------- Стан ----------

  private publish() {
    const { actors, done } = this.progress();
    const stage = ["read", "guess", "reveal"].includes(this.phase);
    const o = stage ? this.order! : null;
    this.ctx.setPublic({
      phase: this.phase,
      round: this.round,
      totalRounds: this.rounds.length,
      multiplier: this.mult,
      withReply: this.withReply,
      timer: this.timer,
      serverNow: this.ctx.now(),
      orders: this.orders.map(({ id, goods }) => ({ id, goods })),
      turn: this.turn,
      card: o && this.card(o),
      lineAt: this.phase === "read" ? this.lineAt : [],
      options: this.phase === "guess" || this.phase === "reveal" ? this.options : [],
      worth: this.worth(),
      actors,
      done,
      reveal: this.phase === "reveal" ? this.reveal : null,
      awards: this.awards,
    });
    for (const { id } of this.ctx.players()) {
      const mine = this.orders.find((x) => x.id === id);
      const ticket = this.phase === "reply" ? this.orders.find((x) => x.clerk === id) : undefined;
      const a = this.answers.get(id);
      this.ctx.setPrivate(id, {
        goods: mine?.goods ?? null,
        night: mine?.night.text ?? null,
        ban: mine?.night.ban ?? [],
        phrases: this.phase === "write" ? (mine?.phrases ?? []) : [],
        sent: mine && !mine.auto ? mine.sent : null,
        ticket: ticket ? { author: ticket.id, goods: ticket.goods, plus: ticket.sent!.plus, minus: ticket.sent!.minus } : null,
        reply: ticket?.reply ?? null,
        answer: a ? { i: a.i, stars: a.stars } : null,
      });
    }
  }
}

export const reviewGame: GameDefinition = {
  info: getGame("review")!,
  create: (ctx) => new ReviewGame(ctx),
};
