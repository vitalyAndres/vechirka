import {
  GM_CHIPS,
  GM_HIT,
  GM_MODES,
  GM_ROUNDS,
  GM_TEXT_MAX,
  getGame,
  gmBase,
  gmHasNumber,
  gmSnap,
  gmSure,
  hasInk,
  sanitizeDrawing,
  type AlbPlan,
  type GmAward,
  type GmGuess,
  type GmPhase,
  type GmPrivate,
  type GmPublic,
  type GmRound,
  type GmTask,
  type TelDrawing,
} from "@vechirka/shared";
import { albHasTime, albVictim, albWordSteal } from "../albatross.ts";
import { unseen } from "../seen.ts";
import type { GameContext, GameDefinition, GameInstance } from "../types.ts";
import { cleanText, shuffle, withAdult } from "../util.ts";
import { GM_DRAW, GM_DRAW_ADULT, GM_MIX, GM_MIX_ADULT, GM_TEXT, GM_TEXT_ADULT } from "./content.ts";

/** Тривалості, мс */
export const GM_TIMING = {
  intro: 14_000,
  roundIntro: 6500,
  draw: 75_000,
  text: 50_000,
  mixDraw: 85_000,
  mixText: 60_000,
  /** Після нуля ще чекаємо останні чернетки з телефонів */
  grace: 1500,
  guess: 24_000,
  /** Від шести гравців робіт багато, тож думаємо швидше */
  guessMany: 18_000,
  allDone: 1000,
  /** Мітки стають на шкалу, рідина піднімається до справжнього градуса */
  pour: 5200,
  result: 8000,
  scores: 8000,
};

const speed = Number(process.env.GAME_SPEED) || 1;
if (speed !== 1) for (const k of Object.keys(GM_TIMING) as (keyof typeof GM_TIMING)[]) GM_TIMING[k] /= speed;

/** Градуси, що їх роздаємо: у раунді всі різні, поки гравців не більше, ніж градусів */
const TARGETS: Record<GmRound["id"], number[]> = {
  draw: [10, 20, 30, 40, 50, 60, 70, 80, 90, 100],
  text: [5, 10, 20, 30, 40, 50, 60, 70, 80, 90, 95, 100],
  mixDraw: [10, 20, 30, 40, 50, 60, 70, 80, 90],
  mixText: [10, 20, 30, 40, 50, 60, 70, 80, 90],
};

interface Work {
  author: string;
  task: GmTask;
  target: number;
  drawing?: TelDrawing;
  text?: string;
}

interface Stat {
  hits: number;
  sureHits: number;
  sureMisses: number;
  offBy: number;
  guessed: number;
  /** Середня похибка залу на моїх роботах */
  read: number[];
}

type PoolId = "draw" | "text" | "mix";
const poolOf = (r: GmRound): PoolId => (r.mix ? "mix" : r.medium);
const POOLS: Record<PoolId, [GmTask[], GmTask[]]> = { draw: [GM_DRAW, GM_DRAW_ADULT], text: [GM_TEXT, GM_TEXT_ADULT], mix: [GM_MIX, GM_MIX_ADULT] };
const roundsOf = (mode: string | undefined) => (GM_MODES[mode ?? "main"] ?? GM_MODES.main).map((id) => GM_ROUNDS[id]);

export class GradusGame implements GameInstance {
  private phase: GmPhase = "intro";
  private timer: { endsAt: number; duration: number } | null = null;
  private cancelTimer: (() => void) | null = null;

  private ids: string[] = [];
  private rounds: GmRound[] = [];
  private round = 0;
  private queues: Record<PoolId, GmTask[]> = { draw: [], text: [], mix: [] };

  private tasks = new Map<string, GmTask & { target: number }>();
  private swapped = new Set<string>();
  private drafts = new Map<string, { text?: string; drawing?: TelDrawing }>();
  private submitted = new Set<string>();
  private errors = new Map<string, string>();

  private works: Work[] = [];
  private missing: string[] = [];
  private current = 0;
  private leans = new Map<string, { at: number; sure: boolean }>();
  private locked = new Set<string>();
  private guesses: GmGuess[] = [];
  private authorPoints = 0;
  private hunches = new Map<string, number>();

  private chips = new Map<string, number>();
  private stats = new Map<string, Stat>();
  private gained: Record<string, number> = {};
  private awards: GmAward[] = [];

  constructor(private ctx: GameContext<GmPublic, GmPrivate>) {}

  private rnd = () => this.ctx.random();

  start() {
    this.ids = this.ctx.players().map((p) => p.id);
    this.rounds = roundsOf(this.ctx.mode);
    for (const id of this.ids) {
      this.chips.set(id, GM_CHIPS);
      this.stats.set(id, { hits: 0, sureHits: 0, sureMisses: 0, offBy: 0, guessed: 0, read: [] });
    }
    for (const id of ["draw", "text", "mix"] as const) {
      // На раунд кожному завдання й одна заміна
      const need = this.rounds.filter((r) => poolOf(r) === id).length * this.ids.length * 2;
      if (!need) continue;
      const seen = this.ctx.usedContent;
      const pool = withAdult(POOLS[id][0], POOLS[id][1], this.ctx.adult, this.rnd, (t) => !seen.has(t.id));
      this.queues[id] = shuffle(unseen(seen, pool, need, this.rnd), this.rnd);
    }
    this.enter("intro", GM_TIMING.intro, () => this.beginRound());
  }

  dispose() {
    this.cancelTimer?.();
  }

  private get info() {
    return this.rounds[this.round - 1];
  }

  private work(): Work | undefined {
    return this.phase === "guess" || this.phase === "pour" || this.phase === "result" ? this.works[this.current] : undefined;
  }

  // ---------- Раунд ----------

  private beginRound() {
    this.round++;
    this.gained = {};
    this.works = [];
    this.missing = [];
    this.enter("roundIntro", GM_TIMING.roundIntro, () => this.beginMake());
  }

  private draw(): GmTask {
    const q = this.queues[poolOf(this.info)];
    const t = q.shift()!;
    q.push(t);
    return t;
  }

  private beginMake() {
    this.tasks.clear();
    this.drafts.clear();
    this.submitted.clear();
    this.swapped.clear();
    this.errors.clear();
    const targets = shuffle(TARGETS[this.info.id], this.rnd);
    this.ids.forEach((id, i) => this.tasks.set(id, { ...this.draw(), target: targets[i % targets.length] }));
    this.enter("make", GM_TIMING[this.info.id], () => this.endMake(), GM_TIMING.grace);
  }

  onAction(playerId: string, raw: unknown) {
    if (!raw || typeof raw !== "object" || !this.ids.includes(playerId)) return;
    const a = raw as Record<string, unknown>;
    if (this.phase === "make") return this.onMake(playerId, a);
    if (this.phase === "guess") return this.onGuess(playerId, a);
  }

  private onMake(id: string, a: Record<string, unknown>) {
    if (this.submitted.has(id)) return;
    if (a.type === "swap") {
      if (this.swapped.has(id)) return;
      this.swapped.add(id);
      this.drafts.delete(id);
      this.errors.delete(id);
      this.tasks.set(id, { ...this.draw(), target: this.tasks.get(id)!.target });
      return this.sendPrivate(id);
    }
    if (a.type !== "draft" && a.type !== "submit") return;
    const text = this.info.medium === "text";
    const work = text ? { text: cleanText(String(a.text ?? ""), GM_TEXT_MAX) } : { drawing: sanitizeDrawing(a.drawing) };
    this.drafts.set(id, work);
    if (a.type === "draft") return;
    const error = text
      ? !work.text
        ? "Напиши хоч слово"
        : gmHasNumber(work.text)
          ? "Без цифр і відсотків: хай здогадуються"
          : null
      : hasInk(work.drawing)
        ? null
        : "Аркуш порожній. Хоч риску!";
    if (error) {
      this.errors.set(id, error);
      return this.sendPrivate(id);
    }
    this.errors.delete(id);
    this.submitted.add(id);
    this.publish();
    this.sendPrivate(id);
    this.checkAllDone();
  }

  private endMake() {
    for (const id of this.ids) {
      const { target, ...task } = this.tasks.get(id)!;
      this.ctx.usedContent.add(task.id);
      const d = this.drafts.get(id);
      // Не встигли натиснути «Готово» — показуємо чернетку, якщо в ній щось є
      const ok = this.info.medium === "text" ? !!d?.text && !gmHasNumber(d.text) : hasInk(d?.drawing);
      if (ok) this.works.push({ author: id, task, target, ...d });
      else this.missing.push(id);
    }
    this.works = shuffle(this.works, this.rnd);
    this.current = 0;
    if (this.works.length) this.beginGuess();
    else this.showScores();
  }

  // ---------- Вгадування ----------

  private guessers() {
    const author = this.works[this.current].author;
    return this.ids.filter((id) => id !== author);
  }

  private beginGuess() {
    this.leans.clear();
    this.locked.clear();
    this.guesses = [];
    this.authorPoints = 0;
    this.hunches.clear();
    const { target } = this.works[this.current];
    // Боти не бачать малюнків. Щоб автор не лишався без балів, кожному шепочемо градус із чималою похибкою
    for (const p of this.ctx.players()) if (p.bot) this.hunches.set(p.id, Math.min(100, Math.max(0, target + (this.rnd() + this.rnd() - 1) * 55)));
    this.enter("guess", this.ids.length >= 6 ? GM_TIMING.guessMany : GM_TIMING.guess, () => this.endGuess(), GM_TIMING.grace / 2);
  }

  private onGuess(id: string, a: Record<string, unknown>) {
    const author = this.works[this.current].author;
    if (id === author || this.locked.has(id) || (a.type !== "lean" && a.type !== "guess")) return;
    const at = Number(a.at);
    if (!Number.isFinite(at)) return;
    const sure = a.type === "guess" && a.sure === true && this.chips.get(id)! > 0;
    this.leans.set(id, { at: gmSnap(at, this.info.scale), sure });
    if (a.type === "guess") {
      this.locked.add(id);
      this.publish();
      this.sendPrivate(id);
    }
    // Авторові видно, хто куди схиляється
    this.sendPrivate(author);
    this.checkAllDone();
  }

  private endGuess() {
    const w = this.works[this.current];
    const { mult } = this.info;
    this.guesses = [];
    const base: number[] = [];
    for (const id of this.guessers()) {
      const g = this.leans.get(id);
      if (!g) continue;
      const diff = g.at - w.target;
      const bonus = g.sure ? gmSure(diff) * mult : 0;
      if (g.sure) this.chips.set(id, this.chips.get(id)! - 1);
      base.push(gmBase(diff) * mult);
      // Згоріла ставка забирає рівно стільки, скільки обіцяно, без утішних балів за «майже»
      this.guesses.push({ id, at: g.at, sure: g.sure, points: bonus < 0 ? bonus : gmBase(diff) * mult + bonus, bonus });
      const s = this.stats.get(id)!;
      const off = Math.abs(diff);
      s.guessed++;
      s.offBy += off;
      if (off <= GM_HIT) s.hits++;
      if (g.sure && bonus > 0) s.sureHits++;
      if (g.sure && bonus < 0) s.sureMisses++;
    }
    // Автор отримує середнє того, що зал заробив влучністю: малювати навмання невигідно
    this.authorPoints = base.length ? Math.round(base.reduce((s, x) => s + x, 0) / base.length / 10) * 10 : 0;
    if (base.length) this.stats.get(w.author)!.read.push(this.guesses.reduce((s, g) => s + Math.abs(g.at - w.target), 0) / base.length);
    this.enter("pour", GM_TIMING.pour, () => this.showResult());
  }

  private showResult() {
    const w = this.works[this.current];
    for (const g of this.guesses) this.give(g.id, g.points);
    this.give(w.author, this.authorPoints);
    this.enter("result", GM_TIMING.result, () => this.nextWork());
  }

  private give(id: string, points: number) {
    if (!points) return;
    this.ctx.addScore(id, points);
    this.gained[id] = (this.gained[id] ?? 0) + points;
  }

  private nextWork() {
    if (this.current + 1 < this.works.length) {
      this.current++;
      return this.beginGuess();
    }
    this.showScores();
  }

  private showScores() {
    this.enter("scores", GM_TIMING.scores, () => {
      if (this.round < this.rounds.length) return this.beginRound();
      this.awards = this.computeAwards();
      this.enter("final", null);
    });
  }

  // ---------- Спільне ----------

  onConnectionChange() {
    this.checkAllDone();
  }

  private checkAllDone() {
    const online = new Set(this.ctx.players().filter((p) => p.connected).map((p) => p.id));
    const need = (this.phase === "make" ? this.ids : this.phase === "guess" ? this.guessers() : []).filter((id) => online.has(id));
    const done = this.phase === "make" ? this.submitted : this.locked;
    if (!need.length || !need.every((id) => done.has(id))) return;
    const then = this.phase === "make" ? () => this.endMake() : () => this.endGuess();
    if (this.timer && this.timer.endsAt - this.ctx.now() > GM_TIMING.allDone) this.enter(this.phase, GM_TIMING.allDone, then);
  }

  laughable() {
    const w = this.phase === "pour" || this.phase === "result" ? this.works[this.current] : null;
    return w ? { key: `${this.round}-${this.current}`, authors: [w.author] } : null;
  }

  /** Западліст: краде слово з речення або топчеться по малюнку */
  albatross(): AlbPlan | null {
    if (this.phase !== "make") return null;
    const busy = (id: string) => this.ids.includes(id) && !this.submitted.has(id);
    if (this.info.medium === "text") return albWordSteal(this.ctx, this.timer, busy);
    if (!albHasTime(this.ctx, this.timer, 8000)) return null;
    const v = albVictim(this.ctx, busy);
    if (!v) return null;
    return {
      kind: "peck",
      phone: v.id,
      el: "draw",
      fx: "scribble",
      at: [0.3 + this.rnd() * 0.4, 0.35 + this.rnd() * 0.3],
      pecks: 2,
      say: `${v.name}, Западліст топчеться по вашому малюнку! Градус маразму зріс сам.`,
    };
  }

  private computeAwards(): GmAward[] {
    const out: GmAward[] = [];
    const best = (score: (s: Stat) => number | null): [string, number] | null => {
      let top: [string, number] | null = null;
      for (const [id, s] of this.stats) {
        const v = score(s);
        if (v !== null && (!top || v > top[1])) top = [id, v];
      }
      return top;
    };
    const avg = (a: number[]) => a.reduce((s, x) => s + x, 0) / a.length;
    const eye = best((s) => (s.hits ? s.hits * 1000 - s.offBy / s.guessed : null));
    if (eye) out.push({ id: "eye", emoji: "🌡️", title: "Живий градусник", playerId: eye[0], text: `точних влучань: ${this.stats.get(eye[0])!.hits}` });
    const clear = best((s) => (s.read.length ? -avg(s.read) : null));
    if (clear && -clear[1] <= 25) out.push({ id: "clear", emoji: "🎨", title: "Усе зрозуміло без слів", playerId: clear[0], text: `зал помилявся в середньому на ${Math.round(-clear[1])}%` });
    const sure = best((s) => (s.sureHits ? s.sureHits : null));
    if (sure) out.push({ id: "sure", emoji: "🔮", title: "Чуйка року", playerId: sure[0], text: `ставок зіграло: ${sure[1]}` });
    const fail = best((s) => (s.sureMisses ? s.sureMisses : null));
    if (fail) out.push({ id: "fail", emoji: "🧯", title: "Впевнено повз", playerId: fail[0], text: `ставок згоріло: ${fail[1]}` });
    const own = best((s) => (s.read.length && avg(s.read) > 25 ? avg(s.read) : null));
    if (own && own[0] !== clear?.[0]) out.push({ id: "own", emoji: "🌀", title: "Власна система мір", playerId: own[0], text: `зал помилявся в середньому на ${Math.round(own[1])}%` });
    return out;
  }

  private enter(phase: GmPhase, ms: number | null, then?: () => void, grace = 0) {
    this.cancelTimer?.();
    this.cancelTimer = null;
    this.phase = phase;
    this.timer = ms === null ? null : { endsAt: this.ctx.now() + ms, duration: ms };
    if (ms !== null && then) this.cancelTimer = this.ctx.schedule(ms + grace, then);
    this.publish();
    for (const id of this.ids) this.sendPrivate(id);
  }

  private publish() {
    const w = this.work();
    const open = this.phase === "pour" || this.phase === "result";
    this.ctx.setPublic({
      phase: this.phase,
      serverNow: this.ctx.now(),
      timer: this.timer,
      round: this.round,
      rounds: this.rounds.length,
      info: this.info ?? null,
      done: this.phase === "make" ? [...this.submitted] : this.phase === "guess" ? [...this.locked] : [],
      work: w ? { index: this.current, total: this.works.length, author: w.author, task: w.task, drawing: w.drawing, text: w.text } : null,
      target: open && w ? w.target : null,
      guesses: open ? this.guesses : [],
      authorPoints: open ? this.authorPoints : 0,
      gained: this.phase === "scores" ? this.gained : {},
      missing: this.phase === "scores" ? this.missing : [],
      awards: this.awards,
    });
  }

  private sendPrivate(id: string) {
    const make = this.phase === "make";
    const w = this.work();
    const mine = w?.author === id;
    const lean = this.leans.get(id);
    this.ctx.setPrivate(id, {
      key: `${this.round}-${make ? this.tasks.get(id)?.id : this.current}`,
      task: make ? (this.tasks.get(id) ?? null) : mine ? { ...w!.task, target: w!.target } : null,
      canSwap: make && !this.swapped.has(id) && !this.submitted.has(id),
      submitted: this.submitted.has(id),
      draft: make ? (this.drafts.get(id) ?? null) : null,
      guess: w && !mine && lean ? { ...lean, locked: this.locked.has(id) || this.phase !== "guess" } : null,
      chips: this.chips.get(id) ?? 0,
      lean: this.phase === "guess" && mine ? [...this.leans].map(([who, g]) => ({ id: who, at: g.at, locked: this.locked.has(who) })) : null,
      error: make ? (this.errors.get(id) ?? null) : null,
      ...(this.phase === "guess" && !mine && this.hunches.has(id) && { hunch: this.hunches.get(id) }),
    });
  }
}

export const gradusGame: GameDefinition = {
  info: getGame("gradus")!,
  library: ({ mode, adult }) =>
    [...new Set(roundsOf(mode).map(poolOf))].flatMap((p) => [...POOLS[p][0], ...(adult ? POOLS[p][1] : [])].map((t) => t.id)),
  create: (ctx) => new GradusGame(ctx),
};
