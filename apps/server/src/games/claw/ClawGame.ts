import {
  ALB_CONTACT_MS,
  CLAW,
  CLAW_BOT_NAMES,
  CLAW_MIN_TOYS,
  CLAW_POINTS,
  CLAW_TWISTS,
  CLAW_TWIST_LIST,
  clawScrews,
  getGame,
  type AlbPlan,
  type ClawAward,
  type ClawBot,
  type ClawLog,
  type ClawPhase,
  type ClawPrivate,
  type ClawPublic,
  type ClawToyState,
  type ClawTwist,
} from "@vechirka/shared";
import type { GameContext, GameDefinition, GameInstance } from "../types.ts";
import { shuffle } from "../util.ts";
import { OpBrain, ToyBrain } from "./bot.ts";
import { ClawWorld, type ClawHappening } from "./world.ts";

/** Тривалості, мс */
export const CLAW_TIMING = {
  intro: 13_000,
  /** Штору закрито: іграшки ховаються за мапою на телефоні */
  hide: 9000,
  twist: 2500,
  round: 62_000,
  /** Усе вирішено — ще мить дивимось */
  last: 1600,
  roundEnd: 9000,
};
const speed = Number(process.env.GAME_SPEED) || 1;
if (speed !== 1) for (const k of Object.keys(CLAW_TIMING) as (keyof typeof CLAW_TIMING)[]) CLAW_TIMING[k] /= speed;

export const CLAW_TICK = 1000 / 60;
/** Скільки живих іграшок щонайменше (тести можуть вимкнути ботів: min = 0) */
export const CLAW_BOTS = { min: CLAW_MIN_TOYS as number };

interface Stats {
  catches: number;
  screws: number;
  frees: number;
  escapes: number;
  hits: number;
  shoves: number;
  squeaks: number;
  /** Скільки секунд клешня висіла просто над головою */
  nerves: number;
}

export class ClawGame implements GameInstance {
  private phase: ClawPhase = "intro";
  private timer: { endsAt: number; duration: number } | null = null;
  private cancelTimer: (() => void) | null = null;
  private stopLoop: (() => void) | null = null;

  private ids: string[] = [];
  private order: string[] = [];
  private queue: string[] = [];
  private bots: ClawBot[] = [];
  private brains = new Map<string, ToyBrain>();
  private opBrain: OpBrain;
  private round = 0;
  private rounds = 0;
  private twists: (ClawTwist | null)[] = [];
  op: string | null = null;
  world: ClawWorld | null = null;
  private log: ClawLog[] = [];
  private misses = 0;
  private gained = new Map<string, number>();
  private result: ClawPublic["result"] = null;
  private stats = new Map<string, Stats>();
  private awards: ClawAward[] = [];
  private startedAt = 0;
  private lastTick = 0;
  private ticks = 0;
  private endAt: number | null = null;
  private sentPriv = new Map<string, string>();

  constructor(private ctx: GameContext<ClawPublic, ClawPrivate>) {
    this.opBrain = new OpBrain(() => this.ctx.random());
  }

  start() {
    const rnd = () => this.ctx.random();
    this.ids = this.ctx.players().map((p) => p.id);
    for (const id of this.ids) this.stats.set(id, { catches: 0, screws: 0, frees: 0, escapes: 0, hits: 0, shoves: 0, squeaks: 0, nerves: 0 });
    this.bots = shuffle(CLAW_BOT_NAMES, rnd)
      .slice(0, Math.max(0, CLAW_BOTS.min - (this.ids.length - 1)))
      .map((b, i) => ({ id: `bot:${i}`, ...b }));
    this.order = [...this.ids, ...this.bots.map((b) => b.id)];
    for (const id of this.order) this.brains.set(id, new ToyBrain(id, rnd, 0.4 + rnd() * 0.35));
    this.queue = shuffle(this.ids, rnd);
    const n = this.ids.length;
    this.rounds = this.ctx.mode === "short" ? Math.min(3, Math.max(2, n)) : n < 3 ? n * 2 : n;
    // CLAW_TWISTS=none — без напастей, CLAW_TWISTS=dark,fan — лише ці, з першого раунду (для перевірок)
    const env = process.env.CLAW_TWISTS?.split(",").filter((t): t is ClawTwist => t in CLAW_TWISTS);
    const bag = env ?? shuffle(CLAW_TWIST_LIST, rnd);
    this.twists = Array.from({ length: this.rounds }, (_, i) => (!bag.length ? null : env ? bag[i % bag.length] : i === 0 ? null : bag[(i - 1) % bag.length]));
    this.startedAt = this.lastTick = this.ctx.now();
    this.world = new ClawWorld(this.order.slice(0, Math.max(1, Math.min(7, this.order.length))), null, 9, rnd);
    this.enter("intro", CLAW_TIMING.intro, () => this.nextRound());
    this.stopLoop = this.ctx.every(CLAW_TICK, () => this.tick());
  }

  dispose() {
    this.cancelTimer?.();
    this.stopLoop?.();
  }

  onAction(playerId: string, raw: unknown) {
    const w = this.world;
    if (!w || !this.ids.includes(playerId) || !raw || typeof raw !== "object" || (this.phase !== "hide" && this.phase !== "round")) return;
    const a = raw as { t?: unknown; x?: unknown; y?: unknown };
    const op = playerId === this.op;
    const body = op ? w.claw : (w.finger(playerId) ?? w.get(playerId));
    if (!body) return;
    if (a.t === "joy") {
      const x = Number(a.x);
      const y = Number(a.y);
      if (!Number.isFinite(x) || !Number.isFinite(y)) return;
      const k = 1 / Math.max(1, Math.hypot(x, y));
      body.joy = { x: x * k, y: y * k };
      return;
    }
    if (this.endAt !== null) return;
    if (op) {
      if (this.phase !== "round") return;
      if (a.t === "press") w.drop();
      else if (a.t === "bang") w.bang();
      this.publish();
    } else if (a.t === "press") {
      const f = w.finger(playerId);
      const t = w.get(playerId);
      if (f) w.point(f);
      else if (t) w.press(t);
    }
  }

  onConnectionChange(playerId: string) {
    const w = this.world;
    const body = playerId === this.op ? w?.claw : (w?.finger(playerId) ?? w?.get(playerId));
    if (body) body.joy = { x: 0, y: 0 };
  }

  /** Западліст довбає скло: іграшки поруч розлітаються */
  albatross(): AlbPlan | null {
    const w = this.world;
    if (this.phase !== "round" || !w || this.endAt !== null) return null;
    const live = w.live.filter((t) => t.state === "in");
    const t = live[Math.floor(this.ctx.random() * live.length)];
    if (!t) return null;
    const [x, y] = [t.x + (this.ctx.random() - 0.5) * 160, t.y + (this.ctx.random() - 0.5) * 100];
    this.ctx.schedule(ALB_CONTACT_MS, () => {
      if (this.world === w) w.knock(x, y, 230, 620);
    });
    return { kind: "peck", phone: null, el: "claw-arena", at: [x / CLAW.w, y / CLAW.h], pecks: 3, say: "Западліст довбає скло автомата! Він теж хоче іграшку, але платити не звик." };
  }

  // ---------- Раунди ----------

  private get twist() {
    return this.twists[this.round - 1] ?? null;
  }
  private isBot(id: string) {
    return id.startsWith("bot:");
  }
  private online(id: string) {
    return this.ctx.players().some((p) => p.id === id && p.connected);
  }
  /** За кого грає сервер: боти гри, боти з лобі й ті, у кого зник зв'язок */
  private auto(id: string) {
    return this.isBot(id) || !this.online(id) || this.ctx.players().some((p) => p.id === id && p.bot);
  }

  private nextRound() {
    this.round++;
    const i = Math.max(0, this.queue.findIndex((id) => this.online(id)));
    this.op = this.queue.splice(i, 1)[0];
    if (!this.queue.length) this.queue = shuffle(this.ids, () => this.ctx.random());
    const toys = this.order.filter((id) => id !== this.op);
    this.world = new ClawWorld(toys, this.twist, clawScrews(toys.length), () => this.ctx.random());
    for (const b of this.brains.values()) b.reset();
    this.opBrain.reset();
    this.log = [];
    this.misses = 0;
    this.gained = new Map();
    this.result = null;
    this.endAt = null;
    this.enter("hide", CLAW_TIMING.hide + (this.twist ? CLAW_TIMING.twist : 0), () => {
      this.world!.time = 0;
      this.enter("round", CLAW_TIMING.round, () => this.endRound());
    });
  }

  private tick() {
    const now = this.ctx.now();
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTick) / 1000));
    this.lastTick = now;
    const w = this.world;
    if (!w || this.phase === "final") return;
    const hiding = this.phase === "hide";
    if ((this.phase === "round" && this.endAt === null) || hiding) {
      for (const [id, b] of this.brains) if (id !== this.op && this.auto(id)) b.update(w, hiding);
      if (!hiding && this.op && this.auto(this.op)) this.opBrain.update(w);
    }
    if (this.phase === "round" || hiding) {
      const { coins, bangs } = w;
      let dirty = false;
      for (const h of w.step(dt, hiding)) {
        this.onHappening(h);
        dirty = true;
      }
      if (!hiding) {
        const c = w.claw;
        for (const t of w.live) {
          const s = this.stats.get(t.id!);
          if (s && t.state === "in" && c.state === "free" && Math.hypot(t.x - c.x, (t.y - c.y) / CLAW.flat) < 95) s.nerves += dt;
        }
        this.checkEnd(now);
      }
      if (dirty || coins !== w.coins || bangs !== w.bangs) this.publish();
      if (this.endAt !== null && now >= this.endAt) this.endRound();
    }
    this.ticks++;
    if (this.ticks % 2) return;
    this.ctx.stream(w.frame(now - this.startedAt, this.round));
    for (const id of this.ids) this.sendPrivate(id);
  }

  private give(id: string, pts: number) {
    if (!this.ids.includes(id)) return;
    this.ctx.addScore(id, pts);
    this.gained.set(id, (this.gained.get(id) ?? 0) + pts);
  }

  private say(e: Omit<ClawLog, "id">) {
    this.log.push({ id: this.log.length, ...e });
  }

  private onHappening(h: ClawHappening) {
    const w = this.world!;
    const st = "toy" in h && h.toy.id ? this.stats.get(h.toy.id) : undefined;
    switch (h.kind) {
      case "catch": {
        this.misses = 0;
        const id = h.toy.id!;
        if (this.op) {
          this.give(this.op, CLAW_POINTS.catch);
          this.stats.get(this.op)!.catches++;
        }
        for (const by of h.by) {
          this.give(by, CLAW_POINTS.point);
          const s = this.stats.get(by);
          if (s) s.hits++;
        }
        w.addFinger(id, this.order.indexOf(id), "caught");
        this.say({ kind: "catch", who: id, look: h.toy.look, by: h.by[0] });
        break;
      }
      case "decoy":
        this.say({ kind: "decoy", look: h.toy.look, n: ++this.misses });
        break;
      case "empty":
        this.say({ kind: "empty", n: ++this.misses });
        break;
      case "bear":
      case "bearGone":
        this.say({ kind: h.kind });
        break;
      case "free":
        if (!h.toy.id) break;
        this.give(h.toy.id, CLAW_POINTS.free);
        if (st) st.frees++;
        this.say({ kind: "free", look: h.toy.look });
        break;
      case "screw":
        this.give(h.toy.id!, CLAW_POINTS.screw);
        if (st) st.screws++;
        break;
      case "door":
        this.say({ kind: "door" });
        break;
      case "shut":
        if (w.live.length) this.say({ kind: "shut" });
        break;
      case "escape":
        this.give(h.toy.id!, CLAW_POINTS.escape);
        if (st) st.escapes++;
        w.addFinger(h.toy.id!, this.order.indexOf(h.toy.id!), "out");
        this.say({ kind: "escape", who: h.toy.id! });
        break;
      case "shove":
        if (st) st.shoves++;
        break;
      case "bang":
        for (const t of w.toys) {
          const s = t.id ? this.stats.get(t.id) : undefined;
          if (s && t.squeak > 1.25) s.squeaks++;
        }
        this.say({ kind: "bang", n: h.n });
        break;
    }
  }

  private checkEnd(now: number) {
    const w = this.world!;
    if (this.endAt !== null) return;
    const busy = w.claw.state !== "free";
    if (!w.live.length) this.endAt = now + CLAW_TIMING.last;
    else if (w.coins <= 0 && !busy) {
      this.say({ kind: "coins" });
      this.endAt = now + CLAW_TIMING.last;
      this.publish();
    }
  }

  private endRound() {
    if (this.phase !== "round") return;
    const w = this.world!;
    const of = (s: string) => w.toys.filter((t) => t.id && (s === "in" ? t.state === "in" || t.state === "held" : t.state === s)).map((t) => t.id!);
    const [stayed, caught, escaped] = [of("in"), of("caught"), of("out")];
    for (const id of stayed) this.give(id, CLAW_POINTS.stay);
    if (this.op && !stayed.length && !escaped.length) this.give(this.op, CLAW_POINTS.sweep);
    this.result = { caught, stayed, escaped, gained: Object.fromEntries(this.gained) };
    this.enter("roundEnd", CLAW_TIMING.roundEnd, () => (this.round >= this.rounds ? this.finish() : this.nextRound()));
  }

  private finish() {
    this.op = null;
    this.awards = this.computeAwards();
    this.enter("final", null);
  }

  private computeAwards(): ClawAward[] {
    const out: ClawAward[] = [];
    const add = (key: keyof Stats, min: number, emoji: string, title: string, text: (n: number) => string) => {
      let top: [string, number] | null = null;
      for (const [id, s] of this.stats) if (s[key] >= min && (!top || s[key] > top[1])) top = [id, s[key]];
      if (top) out.push({ id: key, emoji, title, playerId: top[0], text: text(top[1]) });
    };
    add("catches", 2, "🪝", "Залізна хватка", (n) => `витягнуто живих іграшок: ${n}`);
    add("nerves", 4, "🧊", "Плюшеві нерви", (n) => `секунд просто під клешнею: ${Math.round(n)}`);
    add("screws", 4, "🔩", "Викрутка в животі", (n) => `вкрадено гвинтиків: ${n}`);
    add("hits", 1, "👉", "Он там, беріть!", (n) => `зданих друзів: ${n}`);
    add("frees", 1, "🧼", "Слизька персона", (n) => `вислизань із клешні: ${n}`);
    add("shoves", 3, "🫸", "Друг пізнається в штовханині", (n) => `сусідів виштовхано на видноту: ${n}`);
    add("squeaks", 2, "🐭", "Пищалка всередині", (n) => `писків від удару по автомату: ${n}`);
    return out.slice(0, 5);
  }

  // ---------- Службове ----------

  private enter(phase: ClawPhase, ms: number | null, then?: () => void) {
    this.cancelTimer?.();
    this.cancelTimer = null;
    this.phase = phase;
    this.timer = ms === null ? null : { endsAt: this.ctx.now() + ms, duration: ms };
    if (ms !== null && then) this.cancelTimer = this.ctx.schedule(ms, then);
    this.publish();
  }

  private publish() {
    const w = this.world!;
    const playing = this.phase !== "intro" && this.phase !== "final";
    this.ctx.setPublic({
      phase: this.phase,
      serverNow: this.ctx.now(),
      timer: this.timer,
      round: this.round,
      rounds: this.rounds,
      twist: this.twist,
      op: this.op,
      order: this.order,
      bots: this.bots,
      toys: playing ? this.order.filter((id) => id !== this.op).map((id) => ({ id, state: (({ in: "in", held: "in", caught: "caught", out: "out" }) as const)[w.get(id)!.state] as ClawToyState })) : [],
      coins: w.coins,
      coinsMax: Math.max(w.coins, (this.order.length - 1) * CLAW.coinsPerToy + CLAW.coinsExtra),
      bangs: w.bangs,
      screws: w.taken,
      screwsNeed: w.need,
      door: w.door,
      spots: w.spots,
      bears: w.bears.filter((b) => b.state === "in").map((b) => [Math.round(b.x), Math.round(b.y)]),
      log: this.log.slice(-4),
      reveal: this.phase === "roundEnd" ? w.toys.filter((t) => t.id && (t.state === "in" || t.state === "held")).map((t) => [t.n, t.id!]) : [],
      result: this.result,
      awards: this.awards,
    });
  }

  private sendPrivate(id: string) {
    const w = this.world!;
    let view: ClawPrivate;
    const f = w.finger(id);
    const t = w.get(id);
    if (id === this.op) view = { role: "op", state: w.claw.state, look: w.claw.toy?.look ?? null };
    else if (f) view = { role: "finger", how: f.how, color: f.color, ready: f.cd <= 0, hits: f.hits };
    else if (t) {
      const c = w.claw;
      const danger = this.phase === "round" && t.state === "in" && (c.state === "free" || c.state === "down") && Math.hypot(t.x - c.x, (t.y - c.y) / CLAW.flat) < CLAW.dangerR;
      const prev = this.sentPriv.get(id);
      // Точка на мапі — 10 разів на секунду, решта — одразу
      let { x, y } = t;
      if (this.ticks % 6 && prev) {
        const p = JSON.parse(prev) as ClawPrivate;
        if (p.role === "toy") ({ x, y } = p);
      }
      view = { role: "toy", look: t.look, x: Math.round(x / 6) * 6, y: Math.round(y / 6) * 6, danger, held: t.state === "held" ? [t.taps, t.need] : null, dashReady: t.dashCd <= 0, screws: this.stats.get(id)?.screws ?? 0, squeaks: t.squeaks };
    } else return;
    const key = JSON.stringify(view);
    if (this.sentPriv.get(id) === key) return;
    this.sentPriv.set(id, key);
    this.ctx.setPrivate(id, view);
  }
}

export const clawGame: GameDefinition = {
  info: getGame("claw")!,
  create: (ctx) => new ClawGame(ctx),
};
