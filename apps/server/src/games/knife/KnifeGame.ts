import {
  getGame,
  KNIFE,
  KNIFE_BOT_NAMES,
  KNIFE_FOODS,
  KNIFE_MIN,
  KNIFE_POINTS,
  KNIFE_TWISTS,
  KNIFE_TWIST_LIST,
  knifePack,
  type KnifeAward,
  type KnifeBot,
  type KnifeFrame,
  type KnifeNews,
  type KnifePhase,
  type KnifePrivate,
  type KnifePublic,
  type KnifeResult,
  type KnifeTwist,
} from "@vechirka/shared";
import type { GameContext, GameDefinition, GameInstance } from "../types.ts";
import { shuffle } from "../util.ts";
import { KnifeBrain } from "./bot.ts";
import { KnifeWorld, type Happening } from "./world.ts";

/** Тривалості, мс */
export const KNIFE_TIMING = {
  intro: 11_000,
  ready: 3200,
  /** Додатково, щоб прочитати підлянку */
  twist: 2600,
  /** Найдовша подача: далі шеф кличе охорону */
  round: 95_000,
  /** Шеф падає (або милується порожнім столом) */
  fall: 3400,
  roundEnd: 9000,
};
const speed = Number(process.env.GAME_SPEED) || 1;
if (speed !== 1) for (const k of Object.keys(KNIFE_TIMING) as (keyof typeof KNIFE_TIMING)[]) if (k !== "round") KNIFE_TIMING[k] /= speed;

export const KNIFE_TICK = 1000 / 60;
export const KNIFE_ROUNDS: Record<string, number> = { full: 4, short: 2, wild: 3 };
/** Скільки фігур щонайменше (тести можуть вимкнути ботів: min = 0) */
export const KNIFE_BOTS = { min: KNIFE_MIN };

interface Stats {
  cuts: number;
  near: number;
  butts: number;
  stomps: number;
  whole: number;
  crumbs: number;
  swats: number;
  stole: number;
  falls: number;
}

export class KnifeGame implements GameInstance {
  private phase: KnifePhase = "intro";
  private timer: KnifePublic["timer"] = null;
  private cancelTimer: (() => void) | null = null;
  private stopLoop: (() => void) | null = null;

  private ids: string[] = [];
  private order: string[] = [];
  private foods: number[] = [];
  private bots: KnifeBot[] = [];
  private brains: KnifeBrain[] = [];
  private round = 0;
  private rounds = 4;
  private twists: (KnifeTwist | null)[] = [];
  world!: KnifeWorld;
  private live = false;
  private news: KnifeNews | null = null;
  private result: KnifeResult | null = null;
  private gained: Record<string, number> = {};
  private stats = new Map<string, Stats>();
  private awards: KnifeAward[] = [];
  /** Коли показати підсумок: шеф уже впав або їсти вже нікого */
  private endAt: number | null = null;
  private startedAt = 0;
  private lastTick = 0;
  private ticks = 0;
  private sent = new Map<string, string>();

  constructor(private ctx: GameContext<KnifePublic, KnifePrivate>) {}

  start() {
    const rnd = () => this.ctx.random();
    this.ids = this.ctx.players().slice(0, KNIFE.maxPlayers).map((p) => p.id);
    for (const id of this.ids) this.stats.set(id, { cuts: 0, near: 0, butts: 0, stomps: 0, whole: 0, crumbs: 0, swats: 0, stole: 0, falls: 0 });
    this.bots = shuffle(KNIFE_BOT_NAMES, rnd)
      .slice(0, Math.max(0, KNIFE_BOTS.min - this.ids.length))
      .map((name, i) => ({ id: `bot:${i}`, name }));
    this.brains = this.bots.map((b) => new KnifeBrain(b.id, rnd, 0.35 + rnd() * 0.3));
    for (const p of this.ctx.players()) if (p.bot && this.ids.includes(p.id)) this.brains.push(new KnifeBrain(p.id, rnd, 0.4 + rnd() * 0.4));
    this.order = [...this.ids, ...this.bots.map((b) => b.id)];
    this.foods = shuffle(KNIFE_FOODS.map((_, i) => i), rnd).slice(0, this.order.length);
    this.rounds = KNIFE_ROUNDS[this.ctx.mode ?? ""] ?? KNIFE_ROUNDS.full;
    // KNIFE_TWISTS=none — без підлянок, KNIFE_TWISTS=dark,soy — лише ці, з першої подачі (для перевірок)
    const env = process.env.KNIFE_TWISTS?.split(",").filter((t): t is KnifeTwist => t in KNIFE_TWISTS);
    const bag = env ?? shuffle(KNIFE_TWIST_LIST, rnd);
    this.twists = Array.from({ length: this.rounds }, (_, i) => (!bag.length ? null : env ? bag[i % bag.length] : i === 0 ? null : bag[(i - 1) % bag.length]));
    this.startedAt = this.lastTick = this.ctx.now();
    this.newWorld();
    this.enter("intro", KNIFE_TIMING.intro, () => this.nextRound());
    this.stopLoop = this.ctx.every(KNIFE_TICK, () => this.tick());
  }

  dispose() {
    this.cancelTimer?.();
    this.stopLoop?.();
  }

  onAction(id: string, raw: unknown) {
    const r = this.ids.includes(id) ? this.world?.get(id) : null;
    if (!r || !raw || typeof raw !== "object") return;
    const a = raw as { t?: unknown; x?: unknown; y?: unknown };
    if (a.t === "joy") {
      const [x, y] = [Number(a.x), Number(a.y)];
      if (!Number.isFinite(x) || !Number.isFinite(y)) return;
      const k = 1 / Math.max(1, Math.hypot(x, y));
      r.joy = { x: x * k, y: y * k };
    } else if (a.t === "jump" && this.live) this.world.press(id);
  }

  onConnectionChange(id: string) {
    const r = this.world?.get(id);
    if (r) r.joy = { x: 0, y: 0 };
  }

  // ---------- Подачі ----------

  private get twist() {
    return this.twists[this.round - 1] ?? null;
  }
  private get mult() {
    return this.round >= this.rounds ? KNIFE_POINTS.finalMult : 1;
  }

  private newWorld() {
    const level = this.rounds > 1 ? Math.round((Math.max(0, this.round - 1) / (this.rounds - 1)) * 3) : 0;
    this.world = new KnifeWorld(this.order, this.twist, level, () => this.ctx.random(), this.ctx.mode === "wild");
    for (const b of this.brains) b.reset();
  }

  private nextRound() {
    this.round++;
    this.newWorld();
    this.news = this.result = null;
    this.gained = {};
    this.live = false;
    this.endAt = null;
    const ready = KNIFE_TIMING.ready + (this.twist ? KNIFE_TIMING.twist : 0);
    const round = this.round;
    this.enter("round", ready + KNIFE_TIMING.round, () => this.endRound());
    this.timer = { endsAt: this.ctx.now() + ready + KNIFE_TIMING.round, duration: KNIFE_TIMING.round };
    this.publish();
    this.ctx.schedule(ready, () => {
      if (this.phase !== "round" || this.round !== round) return;
      this.live = true;
      this.publish();
    });
  }

  private tick() {
    const now = this.ctx.now();
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTick) / 1000));
    this.lastTick = now;
    const w = this.world;
    if (this.phase === "final") return;
    if (this.live) {
      for (const b of this.brains) b.update(w);
      for (const h of w.step(dt)) this.onHappening(h);
      if (this.endAt === null && !w.alive.length) this.over(1800 / speed);
      if (this.endAt !== null && now >= this.endAt) this.endRound();
    }
    this.ticks++;
    if (this.ticks % 2) return;
    const r = Math.round;
    const frame: KnifeFrame = {
      t: r(now - this.startedAt),
      r: this.round,
      k: w.frameRunners(),
      w: w.frameWaves(),
      o: w.rolls.map((o) => [r(o.x * 100), r(o.z * 100)]),
      i: w.frameItems(),
      h: [r((w.hp / w.hp0) * 100), r(w.anger * 100), r(w.aimX * 100), r(w.cx * 100)],
      c: w.frameChunks(),
      p: w.framePalm(),
      e: w.readEvents(),
    };
    if (w.dirty || this.ticks % 30 === 0) {
      w.dirty = false;
      frame.b = w.runners.map((x) => knifePack(x.cuts));
    }
    this.ctx.stream(frame);
    for (const id of this.ids) this.sendPrivate(id);
  }

  private over(ms: number) {
    this.endAt = this.ctx.now() + ms;
  }

  private give(id: string, points: number) {
    if (!this.ids.includes(id) || !points) return;
    const pts = Math.round(points * this.mult);
    this.ctx.addScore(id, pts);
    this.gained[id] = (this.gained[id] ?? 0) + pts;
  }

  private tell(kind: KnifeNews["kind"], who: string) {
    this.news = { id: (this.news?.id ?? 0) + 1, kind, who, left: Math.round(this.world.get(who)!.vol * 100) };
    this.publish();
  }

  private onHappening(h: Happening) {
    const st = this.stats.get(h.who);
    const w = this.world;
    switch (h.t) {
      case "cut": {
        if (st) st.cuts++;
        const by = h.by && w.get(h.by);
        if (by && !by.alive) {
          this.give(by.id, KNIFE_POINTS.fly);
          const s = this.stats.get(by.id);
          if (s) s.swats++;
        }
        if (h.lost > 0.27 && w.get(h.who)!.vol >= KNIFE.crumble) this.tell("half", h.who);
        break;
      }
      case "crumble":
        if (st) st.crumbs++;
        this.tell("crumble", h.who);
        break;
      case "near":
        if (st) st.near++;
        break;
      case "stomp":
        if (st) st.stomps++;
        break;
      case "regrow":
        if (st && h.from !== h.who) st.stole++;
        break;
      case "fall":
        if (st) st.falls++;
        break;
      case "ring":
        this.give(h.who, KNIFE_POINTS.first);
        this.tell("ring", h.who);
        break;
      case "butt":
        if (st) st.butts++;
        this.give(h.who, KNIFE_POINTS.butt);
        this.tell("butt", h.who);
        break;
      case "ko":
        this.give(h.who, KNIFE_POINTS.ko);
        this.over(KNIFE_TIMING.fall);
        this.publish();
    }
  }

  private endRound() {
    if (this.phase !== "round") return;
    this.live = false;
    const w = this.world;
    const win = w.ko !== null;
    const body: Record<string, number> = {};
    const cuts: Record<string, number[]> = {};
    for (const r of w.runners) {
      body[r.id] = Math.round(r.vol * 100);
      cuts[r.id] = knifePack(r.cuts);
      const st = this.stats.get(r.id);
      if (st && win && r.vol > 0.985) st.whole++;
      // Шеф переміг — платимо лише за пройдений шлях
      this.give(r.id, win ? r.vol * KNIFE_POINTS.body : Math.min(100, (r.far / KNIFE.len) * 100) * KNIFE_POINTS.way);
    }
    this.result = { win, ko: w.ko, body, gained: this.gained, cuts };
    this.enter("roundEnd", KNIFE_TIMING.roundEnd, () => (this.round >= this.rounds ? this.finish() : this.nextRound()));
  }

  private finish() {
    this.awards = this.makeAwards();
    this.enter("final", null);
  }

  private makeAwards(): KnifeAward[] {
    const out: KnifeAward[] = [];
    const add = (id: string, emoji: string, title: string, key: keyof Stats, least: number, text: (n: number) => string) => {
      const top = [...this.stats].sort((a, b) => b[1][key] - a[1][key])[0];
      if (top && top[1][key] >= least) out.push({ id, emoji, title, playerId: top[0], text: text(top[1][key]) });
    };
    add("whole", "🧊", "Продається цілим", "whole", 1, (n) => `подач без жодного зрізу: ${n}`);
    add("head", "🔨", "Лоб із бетону", "butts", 3, (n) => `ударів шефові в лоб: ${n}`);
    add("near", "💨", "Голився ножем", "near", 5, (n) => `хвиль пройшло впритул: ${n}`);
    add("salad", "🥗", "Нарізка дня", "cuts", 6, (n) => `отримано зрізів: ${n}`);
    add("stomp", "👟", "По головах", "stomps", 3, (n) => `приземлень на чужу маківку: ${n}`);
    add("steal", "🍴", "З чужої тарілки", "stole", 2, (n) => `підібрано чужих шматків: ${n}`);
    add("fall", "🕳️", "Знавець підлоги", "falls", 2, (n) => `падінь під стіл: ${n}`);
    add("fly", "🪰", "Муха року", "swats", 1, (n) => `зведено під ніж уже з того світу: ${n}`);
    add("crumb", "🍞", "Панірувальні сухарі", "crumbs", 2, (n) => `розсипань на крихти: ${n}`);
    const seen = new Set<string>();
    return [...out.filter((a) => !seen.has(a.playerId) && seen.add(a.playerId)), ...out.filter((a, i) => out.findIndex((b) => b.playerId === a.playerId) !== i)].slice(0, 5);
  }

  // ---------- Службове ----------

  private enter(phase: KnifePhase, ms: number | null, then?: () => void) {
    this.cancelTimer?.();
    this.cancelTimer = null;
    this.phase = phase;
    this.timer = ms === null ? null : { endsAt: this.ctx.now() + ms, duration: ms };
    if (ms !== null && then) this.cancelTimer = this.ctx.schedule(ms, then);
    this.publish();
  }

  private publish() {
    const w = this.world;
    this.ctx.setPublic({
      phase: this.phase,
      serverNow: this.ctx.now(),
      timer: this.timer,
      mode: this.ctx.mode ?? "",
      round: this.round,
      rounds: this.rounds,
      mult: this.mult,
      twist: this.twist,
      live: this.live,
      ring: w.ring,
      order: this.order,
      foods: this.foods,
      bots: this.bots,
      items: w.layout(),
      zones: w.paving(),
      alive: w.alive.map((r) => r.id),
      news: this.news,
      result: this.result,
      awards: this.awards,
    });
  }

  private sendPrivate(id: string) {
    const r = this.world.get(id)!;
    const view: KnifePrivate = {
      food: this.foods[this.order.indexOf(id)],
      alive: r.alive,
      body: Math.round(r.vol * 100),
      cuts: knifePack(r.cuts),
      shield: r.shield,
      edge: this.world.atEdge(r),
      hits: r.hits,
      buzz: !r.alive && r.cool <= 0,
    };
    const key = JSON.stringify(view);
    if (this.sent.get(id) === key) return;
    this.sent.set(id, key);
    this.ctx.setPrivate(id, view);
  }
}

export const knifeGame: GameDefinition = {
  info: getGame("knife")!,
  create: (ctx) => new KnifeGame(ctx),
};
