import {
  ALB_CONTACT_MS,
  ICE,
  ICE_BOT_NAMES,
  ICE_MIN,
  ICE_POINTS,
  ICE_POWER_LIST,
  ICE_TWISTS,
  ICE_TWIST_LIST,
  getGame,
  type AlbPlan,
  type IceAward,
  type IceBot,
  type IceFall,
  type IceFrame,
  type IcePhase,
  type IcePrivate,
  type IcePublic,
  type IceTwist,
} from "@vechirka/shared";
import type { GameContext, GameDefinition, GameInstance } from "../types.ts";
import { shuffle } from "../util.ts";
import { IceBrain } from "./bot.ts";
import { FISH_TIME, IceWorld } from "./world.ts";

/** Тривалості, мс */
export const ICE_TIMING = {
  intro: 10_000,
  ready: 3000,
  /** Додатково, щоб прочитати умови раунду */
  twist: 2500,
  round: 48_000,
  /** Переможець відомий — ще мить дивимось на сплеск */
  lastStand: 1300,
  roundEnd: 6500,
};
const speed = Number(process.env.GAME_SPEED) || 1;
if (speed !== 1) for (const k of Object.keys(ICE_TIMING) as (keyof typeof ICE_TIMING)[]) ICE_TIMING[k] /= speed;

export const ICE_TICK = 1000 / 60;
export const ICE_ROUNDS = { full: 6, short: 3 } as const;
/** Скільки фігур щонайменше (тести можуть вимкнути ботів: min = 0) */
export const ICE_BOTS = { min: ICE_MIN };

interface Stats {
  pushes: number;
  falls: number;
  slips: number;
  buttons: number;
  returns: number;
  balls: number;
  wins: number;
}

export class IceGame implements GameInstance {
  private phase: IcePhase = "intro";
  private timer: { endsAt: number; duration: number } | null = null;
  private cancelTimer: (() => void) | null = null;
  private stopLoop: (() => void) | null = null;

  private ids: string[] = [];
  /** Усі фігури: гравці, потім боти гри */
  private order: string[] = [];
  private bots: IceBot[] = [];
  private brains: IceBrain[] = [];
  private round = 0;
  private rounds: number = ICE_ROUNDS.full;
  private twists: (IceTwist | null)[] = [];
  world: IceWorld | null = null;
  private live = false;
  private falls: IceFall[] = [];
  private result: IcePublic["result"] = null;
  private winner: string | null = null;
  private wins = new Map<string, number>();
  private stats = new Map<string, Stats>();
  private gained = new Map<string, number>();
  private awards: IceAward[] = [];
  private startedAt = 0;
  private lastTick = 0;
  private odd = false;
  private endAt: number | null = null;
  private sentPriv = new Map<string, string>();

  constructor(private ctx: GameContext<IcePublic, IcePrivate>) {}

  start() {
    const rnd = () => this.ctx.random();
    this.ids = this.ctx.players().map((p) => p.id);
    for (const id of this.ids) this.stats.set(id, { pushes: 0, falls: 0, slips: 0, buttons: 0, returns: 0, balls: 0, wins: 0 });
    this.bots = shuffle(ICE_BOT_NAMES, rnd)
      .slice(0, Math.max(0, ICE_BOTS.min - this.ids.length))
      .map((b, i) => ({ id: `bot:${i}`, ...b }));
    this.brains = this.bots.map((b, i) => new IceBrain(b.id, rnd, [0.5, 0.75, 0.35][i % 3]));
    for (const p of this.ctx.players()) if (p.bot) this.brains.push(new IceBrain(p.id, rnd, 0.45 + rnd() * 0.35));
    this.order = [...this.ids, ...this.bots.map((b) => b.id)];
    for (const id of this.order) this.wins.set(id, 0);
    this.rounds = this.ctx.mode === "short" ? ICE_ROUNDS.short : ICE_ROUNDS.full;
    // ICE_TWISTS=none — без умов, ICE_TWISTS=wind,fish — лише ці, з першого раунду (для перевірок)
    const env = process.env.ICE_TWISTS?.split(",").filter((t): t is IceTwist => t in ICE_TWISTS);
    const bag = env ?? shuffle(ICE_TWIST_LIST, rnd);
    this.twists = Array.from({ length: this.rounds }, (_, i) => (!bag.length ? null : env ? bag[i % bag.length] : i === 0 ? null : bag[(i - 1) % bag.length]));
    this.startedAt = this.lastTick = this.ctx.now();
    this.newWorld(null);
    this.enter("intro", ICE_TIMING.intro, () => this.nextRound());
    this.stopLoop = this.ctx.every(ICE_TICK, () => this.tick());
  }

  dispose() {
    this.cancelTimer?.();
    this.stopLoop?.();
  }

  onAction(playerId: string, raw: unknown) {
    const s = this.ids.includes(playerId) ? this.world?.get(playerId) : null;
    if (!s || !raw || typeof raw !== "object") return;
    const a = raw as { t?: unknown; x?: unknown; y?: unknown };
    if (a.t === "joy") {
      const x = Number(a.x);
      const y = Number(a.y);
      if (!Number.isFinite(x) || !Number.isFinite(y)) return;
      const k = 1 / Math.max(1, Math.hypot(x, y));
      s.joy = { x: x * k, y: y * k };
    } else if (a.t === "hold" && this.live) this.world!.press(playerId);
    else if (a.t === "release" && this.live) this.world!.release(playerId);
  }

  onConnectionChange(playerId: string) {
    const s = this.world?.get(playerId);
    if (!s) return;
    s.joy = { x: 0, y: 0 };
    s.charging = false;
    s.charge = 0;
  }

  /** Западліст пробиває дірку в кризі поруч із кимось */
  albatross(): AlbPlan | null {
    const w = this.world;
    if (this.phase !== "round" || !this.live || !w || this.endAt !== null) return null;
    const solid = w.floe.plates.filter((p) => p.state === 0 && p.goneAt > w.time + 4);
    if (solid.length < 8) return null;
    const dry = w.skaters.filter((s) => s.dry);
    const near = solid.filter((p) => dry.some((s) => Math.hypot(s.x - p.x, s.y - p.y) < 170));
    const pool = near.length ? near : solid;
    const p = pool[Math.floor(this.ctx.random() * pool.length)];
    this.ctx.schedule(ALB_CONTACT_MS, () => {
      if (this.world === w) w.crackPlate(p, 0.7);
    });
    return { kind: "peck", phone: null, el: "ice-arena", at: [p.x / ICE.w, p.y / ICE.h], pecks: 3, say: "Западліст довбає кригу! Йому нудно, а вам зараз буде мокро." };
  }

  // ---------- Раунди ----------

  private get twist() {
    return this.twists[this.round - 1] ?? null;
  }
  private get mult() {
    return this.round >= this.rounds ? ICE_POINTS.finalMult : 1;
  }

  private newWorld(twist: IceTwist | null) {
    this.world = new IceWorld(this.order, twist, ICE_TIMING.round / 1000, () => this.ctx.random());
    for (const b of this.brains) b.reset();
  }

  private nextRound() {
    this.round++;
    this.newWorld(this.twist);
    this.falls = [];
    this.result = this.winner = null;
    this.gained = new Map();
    this.live = false;
    this.endAt = null;
    const ready = ICE_TIMING.ready + (this.twist ? ICE_TIMING.twist : 0);
    const round = this.round;
    this.enter("round", ready + ICE_TIMING.round, () => this.endRound());
    this.timer = { endsAt: this.ctx.now() + ready + ICE_TIMING.round, duration: ICE_TIMING.round };
    this.publish();
    this.ctx.schedule(ready, () => {
      if (this.phase !== "round" || this.round !== round) return;
      this.live = true;
      this.publish();
    });
  }

  private isBot(id: string) {
    return id.startsWith("bot:");
  }
  private online(id: string) {
    return this.isBot(id) || this.ctx.players().some((p) => p.id === id && p.connected);
  }

  private tick() {
    const now = this.ctx.now();
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTick) / 1000));
    this.lastTick = now;
    const w = this.world;
    if (!w || this.phase === "final") return;
    if (this.live) {
      for (const s of w.skaters)
        if (!this.online(s.id)) {
          s.joy = { x: 0, y: 0 };
          s.charging = false;
        }
      for (const b of this.brains) b.update(w, now);
      // Людей на льоду нема — лід тане швидше, щоб не дивитися довго на ботів
      const human = w.skaters.some((s) => s.dry && this.ids.includes(s.id) && this.online(s.id));
      // Переможець уже є — крига завмирає, щоб він лишився на ній
      w.hurry = this.endAt !== null ? 0 : human || w.skaters.some((s) => s.rescue > 0) ? 1 : 2.6;
      const grace = w.grace;
      const falls = w.step(dt);
      for (const h of w.hits.splice(0)) {
        const st = this.stats.get(h.by);
        if (st && h.button) st.buttons++;
      }
      for (const f of falls) this.onFall(f);
      if (grace !== w.grace) {
        this.checkEnd();
        this.publish();
      }
      if (this.endAt !== null && now >= this.endAt) this.endRound();
    }
    this.odd = !this.odd;
    if (this.odd) return;
    const r = Math.round;
    const frame: IceFrame = {
      t: r(now - this.startedAt),
      r: this.round,
      p: w.floe.plates.map((p) => p.state).join(""),
      k: w.frameSkaters(),
      b: w.balls.map((b) => [r(b.x), r(b.y), r(Math.sin((1 - b.left / b.life) * Math.PI) * 46)]),
      c: w.crates.map((c) => [r(c.x), r(c.y), ICE_POWER_LIST.indexOf(c.power)]),
      s: w.samovars.map((m) => [r(m.x), r(m.y), r((m.left / ICE.samovarFuse) * 100)]),
      w: [r(w.wind.x * 100), r(w.wind.y * 100)],
      l: [r(w.tilt.x * 100), r(w.tilt.y * 100)],
      f: w.fish ? [r(w.fish.x), r(w.fish.y), r((w.fish.left / FISH_TIME) * 100)] : [],
      e: w.readEvents(),
    };
    this.ctx.stream(frame);
    for (const id of this.ids) this.sendPrivate(id);
  }

  private give(id: string, points: number) {
    if (!this.ids.includes(id)) return;
    const pts = points * this.mult;
    this.ctx.addScore(id, pts);
    this.gained.set(id, (this.gained.get(id) ?? 0) + pts);
  }

  private onFall(f: Omit<IceFall, "id" | "at">) {
    const w = this.world!;
    this.falls.push({ ...f, id: this.falls.length, at: Math.round(w.time) });
    const vs = this.stats.get(f.victim);
    if (vs) {
      vs.falls++;
      if (!f.by && f.how !== "fish") vs.slips++;
    }
    // Після перемоги бали вже не рухаються
    if (this.endAt === null) {
      if (f.by) {
        this.give(f.by, ICE_POINTS.push);
        const st = this.stats.get(f.by);
        if (st) {
          st.pushes++;
          if (f.how === "ball") st.balls++;
          if (f.back) st.returns++;
        }
      }
      if (!w.grace) for (const s of w.skaters) if (s.dry && s.id !== f.back) this.give(s.id, ICE_POINTS.outlast);
      this.checkEnd();
    }
    this.publish();
  }

  private checkEnd() {
    // Кого зараз витягують, той іще в грі
    const dry = this.world!.skaters.filter((s) => s.dry || s.rescue > 0);
    if (this.endAt !== null || dry.length > 1) return;
    this.winner = dry[0]?.id ?? this.falls[this.falls.length - 1]?.victim ?? null;
    this.endAt = this.ctx.now() + ICE_TIMING.lastStand;
  }

  private endRound() {
    if (this.phase !== "round") return;
    this.live = false;
    const w = this.world!;
    // Пропустили раунд посеред бійки — виграє той, хто найближче до середини
    const dry = w.skaters.filter((s) => s.dry).sort((a, b) => Math.hypot(a.x - ICE.cx, a.y - ICE.cy) - Math.hypot(b.x - ICE.cx, b.y - ICE.cy));
    const winner = this.winner ?? dry[0]?.id ?? this.order[0];
    const second = dry.find((s) => s.id !== winner)?.id ?? [...this.falls].reverse().find((f) => f.victim !== winner)?.victim ?? null;
    this.wins.set(winner, (this.wins.get(winner) ?? 0) + 1);
    const st = this.stats.get(winner);
    if (st) st.wins++;
    this.give(winner, ICE_POINTS.win);
    if (second) this.give(second, ICE_POINTS.second);
    this.result = { winner, second, gained: Object.fromEntries(this.gained) };
    this.enter("roundEnd", ICE_TIMING.roundEnd, () => (this.round >= this.rounds ? this.finish() : this.nextRound()));
  }

  private finish() {
    this.awards = this.computeAwards();
    this.enter("final", null);
  }

  private computeAwards(): IceAward[] {
    const best = (key: keyof Stats, min: number): [string, number] | null => {
      let top: [string, number] | null = null;
      for (const [id, s] of this.stats) if (s[key] >= min && (!top || s[key] > top[1])) top = [id, s[key]];
      return top;
    };
    const out: IceAward[] = [];
    const add = (id: string, emoji: string, title: string, b: [string, number] | null, text: (n: number) => string) => b && out.push({ id, emoji, title, playerId: b[0], text: text(b[1]) });
    add("breaker", "🚢", "Криголам", best("pushes", 2), (n) => `відправлено у воду: ${n}`);
    add("tailor", "🪡", "Гроза ґудзиків", best("buttons", 3), (n) => `відірвано ґудзиків: ${n}`);
    add("walrus", "🦭", "Почесний морж", best("falls", 3), (n) => `купань за гру: ${n}`);
    add("dry", "🪜", "Сухим із води", best("returns", 1), (n) => `повернень на лід: ${n}`);
    add("slip", "🍌", "Обійдусь без вас", best("slips", 2), (n) => `падінь без сторонньої допомоги: ${n}`);
    return out.slice(0, 4);
  }

  // ---------- Службове ----------

  private enter(phase: IcePhase, ms: number | null, then?: () => void) {
    this.cancelTimer?.();
    this.cancelTimer = null;
    this.phase = phase;
    this.timer = ms === null ? null : { endsAt: this.ctx.now() + ms, duration: ms };
    if (ms !== null && then) this.cancelTimer = this.ctx.schedule(ms, then);
    this.publish();
  }

  private publish() {
    const w = this.world!;
    this.ctx.setPublic({
      phase: this.phase,
      serverNow: this.ctx.now(),
      timer: this.timer,
      round: this.round,
      rounds: this.rounds,
      twist: this.twist,
      live: this.live,
      grace: w.grace,
      plates: w.floe.plates.map((p) => p.poly.flatMap(([x, y]) => [Math.round(x), Math.round(y)])),
      order: this.order,
      bots: this.bots,
      dry: w.skaters.filter((s) => s.dry).map((s) => s.id),
      falls: this.falls,
      result: this.result,
      wins: Object.fromEntries(this.wins),
      awards: this.awards,
    });
  }

  private sendPrivate(id: string) {
    const s = this.world?.get(id);
    if (!s) return;
    const view: IcePrivate = { color: this.order.indexOf(id), dry: s.dry, buttons: s.buttons, power: s.power, balls: s.balls, canReturn: s.canReturn, rescue: s.rescue > 0, hits: s.hits };
    const key = JSON.stringify(view);
    if (this.sentPriv.get(id) === key) return;
    this.sentPriv.set(id, key);
    this.ctx.setPrivate(id, view);
  }
}

export const iceGame: GameDefinition = {
  info: getGame("ice")!,
  create: (ctx) => new IceGame(ctx),
};
