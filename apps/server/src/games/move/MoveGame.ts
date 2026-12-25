import {
  ALB_CONTACT_MS,
  MOVE,
  MV_ITEMS,
  MV_POINTS,
  MV_ROUNDS,
  MV_TURN,
  MV_TWIST_LIST,
  MV_X,
  getGame,
  mvAir,
  mvEach,
  mvItem,
  type AlbPlan,
  type MvAward,
  type MvBill,
  type MvFrame,
  type MvPhase,
  type MvPublic,
  type MvTurn,
  type MvTwist,
} from "@vechirka/shared";
import { shuffle } from "../util.ts";
import type { GameContext, GameDefinition, GameInstance } from "../types.ts";
import { MoveBot } from "./bot.ts";
import { MV_PHYS, TruckWorld, type Loss, type Thing } from "./world.ts";

/** Тривалості, мс (сама фізика йде в реальному часі) */
export const MV_TIMING = { intro: 17_000, brief: 6500, twist: 2500, bill: 9500 };
const speed = Number(process.env.GAME_SPEED) || 1;
if (speed !== 1) for (const k of Object.keys(MV_TIMING) as (keyof typeof MV_TIMING)[]) MV_TIMING[k] /= speed;

const TICK = 1000 / 60;
/** Між двома викинутими речами, с */
const SPAWN_GAP = 1.5;
/** Скільки купа має постояти перед дорогою, с */
const SETTLE = 1.8;
const RIDE_MS = 13_000;

/** Для перевірок: MOVE_TWISTS=wind,pair — ці сюрпризи по черзі з першої ж ходки, none — без них */
const FORCED = process.env.MOVE_TWISTS?.split(",").filter((t): t is MvTwist => (MV_TWIST_LIST as string[]).includes(t));

interface Stat {
  carried: number;
  fines: number;
  whistles: number;
  geese: number;
  leans: number;
}

export class MoveGame implements GameInstance {
  readonly publicOnly = true;
  private phase: MvPhase = "intro";
  private timer: { endsAt: number; duration: number } | null = null;
  private cancelTimer: (() => void) | null = null;
  private stopLoop: (() => void) | null = null;

  private ids: string[] = [];
  private bots = new Map<string, MoveBot>();
  private round = 0;
  private twists: (MvTwist | null)[] = [];
  world: TruckWorld | null = null;
  private turns: MvTurn[] = [];
  private total = 0;
  private lastSpawn = -9;
  private bills: MvBill[] = [];
  private falls = new Map<string, number[]>();
  private collapsed = new Set<string>();
  private ride: MvPublic["ride"] = [];
  private fired = 0;
  private lean = new Map<string, number>();
  private leanScore = new Map<string, number>();
  private leanTotal = 0;
  private gained: Record<string, number> = {};
  private delivered: Record<string, string[]> = {};
  private leaned: string[] = [];
  private totals = new Map<string, number>();
  private stats = new Map<string, Stat>();
  private awards: MvAward[] = [];
  private startedAt = 0;
  private phaseAt = 0;
  private lastTick = 0;
  private odd = false;
  private seen = "";

  constructor(private ctx: GameContext<MvPublic, never>) {}

  private rnd = () => this.ctx.random();
  private get rounds() {
    return MV_ROUNDS[this.ctx.mode ?? ""] ?? MV_ROUNDS.main;
  }
  private get mult() {
    return this.round === this.rounds ? MV_POINTS.finalMult : 1;
  }
  private get twist() {
    return this.twists[this.round - 1] ?? null;
  }
  private get pair() {
    return this.twist === "pair";
  }
  private online(id: string) {
    return this.ctx.players().some((p) => p.id === id && p.connected);
  }

  start() {
    const players = this.ctx.players().slice(0, 8);
    this.ids = shuffle(players.map((p) => p.id), this.rnd);
    for (const p of players) {
      this.stats.set(p.id, { carried: 0, fines: 0, whistles: 0, geese: 0, leans: 0 });
      this.totals.set(p.id, 0);
      if (p.bot) this.bots.set(p.id, new MoveBot(p.id, this.rnd, 0.2 + this.rnd() * 0.35));
    }
    this.twists = this.makeTwists();
    this.startedAt = this.lastTick = this.ctx.now();
    this.enter("intro", MV_TIMING.intro, () => this.startRound());
    this.stopLoop = this.ctx.every(TICK, () => this.tick());
  }

  dispose() {
    this.cancelTimer?.();
    this.stopLoop?.();
  }

  onAction(playerId: string, raw: unknown) {
    if (!raw || typeof raw !== "object") return;
    const a = raw as Record<string, unknown>;
    if (a.t === "lean") {
      const v = Number(a.v);
      if (Number.isFinite(v)) this.lean.set(playerId, Math.max(-1, Math.min(1, v)));
      return;
    }
    if (this.phase !== "load" || !this.world) {
      if (a.t !== "pick") return;
    }
    if (a.t === "pick") {
      const t = this.turns.find((x) => x.n === a.n && x.by[0] === playerId);
      const i = Number(a.i);
      if (!t || !Number.isInteger(i) || i < 0 || i >= t.offers.length || t.pick === i) return;
      t.pick = i;
      this.publish();
      return;
    }
    const t = this.world!.things.find((x) => x.id === a.id && x.state === "fly");
    const role = t?.by.indexOf(playerId) ?? -1;
    if (!t || role < 0) return;
    const mover = role === 0;
    const turner = role === t.by.length - 1;
    if (a.t === "c") {
      const x = Number(a.x);
      const ang = Number(a.a);
      if (mover && a.x !== undefined && Number.isFinite(x)) t.tx = Math.max(MV_X[0], Math.min(MV_X[1], x));
      if (turner && a.a !== undefined && Number.isFinite(ang)) t.ta = Math.max(t.a0 - MV_TURN, Math.min(t.a0 + MV_TURN, ang));
    } else if (a.t === "cut" && mover) this.cut(t);
  }

  onConnectionChange() {
    // Відсутніх просто пропускаємо, коли доходить черга
    this.publish();
  }

  hostSkip() {
    if (this.phase !== "load" || !this.world) return false;
    this.turns = [];
    for (const t of this.world.things) this.world.release(t);
    this.publish();
    return true;
  }

  /** Западліст перекушує мотузки: скатертина летить собі, річ — собі */
  albatross(): AlbPlan | null {
    const w = this.world;
    if (this.phase !== "load" || !w) return null;
    const list = w.things.filter((t) => t.state === "fly" && t.body.getPosition().y < MOVE.h - 1.5 && t.body.getPosition().y > MOVE.floor + 7);
    const t = list[Math.floor(this.rnd() * list.length)];
    if (!t) return null;
    const p = t.body.getPosition();
    this.ctx.schedule(ALB_CONTACT_MS, () => {
      if (this.world === w) w.release(t);
    });
    const y = p.y - (MV_PHYS.fall * ALB_CONTACT_MS) / 1000 + 2;
    return {
      kind: "peck",
      phone: null,
      el: "move-arena",
      at: [Math.max(0.05, Math.min(0.95, p.x / MOVE.w)), Math.max(0.05, Math.min(0.95, 1 - y / MOVE.h))],
      pecks: 2,
      say: "Западліст перекусив мотузку! Ловіть, що летить!",
    };
  }

  // ---------- Ходка ----------

  /** Перша ходка спокійна, далі щоразу інший сюрприз; в останній — точно */
  private makeTwists(): (MvTwist | null)[] {
    const n = this.rounds;
    if (FORCED) return Array.from({ length: n }, (_, i) => (FORCED.length ? FORCED[i % FORCED.length] : null));
    if (this.ctx.mode === "geese") return Array<MvTwist>(n).fill("geese");
    const bag = shuffle(MV_TWIST_LIST, this.rnd);
    return Array.from({ length: n }, (_, i) => (i === 0 ? null : bag[(i - 1) % bag.length]));
  }

  private startRound() {
    this.round++;
    const order = [...this.ids.slice(this.round % this.ids.length), ...this.ids.slice(0, this.round % this.ids.length)];
    const online = order.filter((id) => this.online(id));
    const list = online.length ? online : order;
    this.turns = this.makeTurns(list);
    this.total = this.turns.length;
    const scale = Math.min(1, Math.sqrt(12 / Math.max(12, this.total)));
    const w = new TruckWorld(this.rnd, scale, this.twist === "slope" ? MV_PHYS.slope * (this.rnd() < 0.5 ? -1 : 1) : 0);
    // Мало речей — нижчий міст: інакше його й помітити нема чим
    w.line = MOVE.floor + Math.max(5, Math.min(8.2, 1.6 + this.total * 0.5)) * (this.twist === "low" ? 0.83 : 1);
    this.world = w;
    this.lastSpawn = -9;
    this.bills = [];
    this.falls.clear();
    this.collapsed.clear();
    this.ride = [];
    this.lean.clear();
    this.leanScore.clear();
    this.leanTotal = 0;
    this.gained = {};
    this.delivered = {};
    this.leaned = [];
    this.enter("brief", MV_TIMING.brief + (this.twist ? MV_TIMING.twist : 0), () => this.enter("load", null));
  }

  private makeTurns(ids: string[]): MvTurn[] {
    const n = ids.length;
    const pair = this.pair && n > 1;
    const total = pair ? Math.max(6, Math.round(n * 1.5)) : n * mvEach(n);
    // Сервант — не першим, щоб було на що ставити; гусак — ближче до кінця, щоб було кого лякати
    const special = new Map<number, string>();
    special.set(1 + Math.floor(this.rnd() * Math.max(1, total / 2 - 1)), "servant");
    const geese = this.twist === "geese" ? 3 : 1;
    for (let k = 0; k < geese; k++) {
      let at = Math.floor(total * (geese > 1 ? 0.25 : 0.45) + this.rnd() * total * (geese > 1 ? 0.7 : 0.45));
      while (special.has(at % total)) at++;
      special.set(at % total, "goose");
    }
    let bag: string[] = [];
    const draw = (not?: string) => {
      if (bag.length < 2) bag = [...bag, ...shuffle(MV_ITEMS.filter((i) => i.id !== "servant" && i.id !== "goose").map((i) => i.id), this.rnd)];
      const i = bag.findIndex((x) => x !== not);
      return bag.splice(i, 1)[0];
    };
    return Array.from({ length: total }, (_, j) => {
      const a = ids[j % n];
      const by = pair ? [a, ids[(j + 1 + (Math.floor(j / n) % (n - 1))) % n]] : [a];
      const s = special.get(j);
      const first = s ?? draw();
      return { n: j, by, offers: s ? [s] : [first, draw(first)], pick: 0 };
    });
  }

  private spawnNext() {
    const w = this.world!;
    if (w.time - this.lastSpawn < SPAWN_GAP) return;
    const flying = w.things.filter((t) => t.state === "fly");
    if (flying.length >= mvAir(this.ids.filter((id) => this.online(id)).length, this.pair)) return;
    const busy = new Set(flying.flatMap((t) => t.by));
    // Хто вийшов, того черга мине; хто ще зайнятий — почекає, наступні йдуть уперед
    this.turns = this.turns.filter((t) => t.by.some((id) => this.online(id)));
    const i = this.turns.findIndex((t) => !t.by.some((id) => busy.has(id)));
    if (i < 0) return;
    const [turn] = this.turns.splice(i, 1);
    const by = turn.by.filter((id) => this.online(id));
    const kind = turn.offers[turn.pick];
    const item = mvItem(kind);
    // З'являється там, де в повітрі найвільніше, і майже завжди повернута не так, як треба
    const xs = [0.12, 0.3, 0.5, 0.7, 0.88].map((k) => MV_X[0] + (MV_X[1] - MV_X[0]) * k);
    const room = (x: number) => Math.min(9, ...flying.map((t) => Math.abs(t.body.getPosition().x - x))) + this.rnd() * 3;
    const x = xs.map((x) => [x, room(x)] as const).sort((a, b) => b[1] - a[1])[0][0];
    const a = item.live ? 0 : ([-90, -60, -35, 35, 60, 90][Math.floor(this.rnd() * 6)] * Math.PI) / 180;
    const t = w.spawn(kind, by, x, a);
    this.lastSpawn = w.time;
    this.publish();
  }

  private cut(t: Thing) {
    this.world!.release(t, true);
    this.publish();
  }

  // ---------- Збитки ----------

  /** Хто штовхнув, той і платить: усе, що впало з його вини, і сервант — якщо завалилась ціла купа */
  private charge(l: Loss, why: "fell" | "broke") {
    const price = l.thing.item.price * this.mult;
    // Розбите вже оплачено — за те, що воно ще й випало, вдруге не беруть
    if (why === "fell" && l.thing.cracks >= (l.thing.item.fragile ?? 99)) return;
    this.bill(l.cause, l.thing.kind, why, price);
    if (why !== "fell" || !l.cause.length) return;
    const key = l.cause.join();
    const now = this.world!.time;
    const list = [...(this.falls.get(key) ?? []).filter((t) => now - t < 4), now];
    this.falls.set(key, list);
    if (list.length >= MV_POINTS.collapseAt && !this.collapsed.has(key)) {
      this.collapsed.add(key);
      this.bill(l.cause, "servant", "collapse", MV_POINTS.collapse * this.mult);
    }
  }

  private bill(who: string[], kind: string, why: MvBill["why"], sum: number) {
    this.bills = [...this.bills, { id: this.bills.length + 1, who, kind, why, sum }];
    for (const id of who) {
      this.gained[id] = (this.gained[id] ?? 0) - Math.round(sum / who.length);
      const s = this.stats.get(id);
      if (s) s.fines += Math.round(sum / who.length);
    }
  }

  // ---------- Дорога ----------

  private startDrive() {
    const w = this.world!;
    w.driving = true;
    const jitter = () => this.rnd() * 500;
    const two = this.rnd() < 0.5 ? (["gas", "brake"] as const) : (["brake", "gas"] as const);
    this.ride = [
      { cue: "gas", at: 1300, len: 1500 },
      { cue: "bump", at: 3700 + jitter(), len: 300 },
      { cue: two[0], at: 5200 + jitter(), len: 1500 },
      { cue: "bridge", at: 7300, len: 3000 },
      { cue: two[1], at: 10_300 + jitter() / 2, len: 1500 },
    ];
    this.fired = 0;
    this.enter("drive", RIDE_MS, () => this.finish());
  }

  private driveTick(ms: number, dt: number) {
    const w = this.world!;
    const now = this.ride.find((r) => ms >= r.at && ms < r.at + r.len && (r.cue === "gas" || r.cue === "brake"));
    for (; this.fired < this.ride.length && ms >= this.ride[this.fired].at; this.fired++) {
      const { cue } = this.ride[this.fired];
      if (cue === "bump") w.bump(4.2);
      if (cue === "bridge") w.startBridge();
    }
    const on = this.ids.filter((id) => this.online(id));
    for (const id of on) {
      if (!this.bots.has(id)) continue;
      const next = this.ride.find((r) => ms >= r.at - 250 && ms < r.at + r.len && (r.cue === "gas" || r.cue === "brake"));
      this.lean.set(id, next ? (next.cue === "gas" ? 0.85 : -0.85) : 0);
    }
    const lean = on.reduce((s, id) => s + (this.lean.get(id) ?? 0), 0) / Math.max(1, on.length);
    // Газ кидає речі назад (вліво), гальма — на кабіну. Нахил дужче діє тоді, коли є чому протидіяти
    const jerk = now ? (now.cue === "gas" ? -1 : 1) : 0;
    w.push = jerk * MV_PHYS.jerk + lean * MV_PHYS.lean * (now ? 1 : 0.35);
    if (now) {
      this.leanTotal += dt;
      for (const id of on) if ((this.lean.get(id) ?? 0) * -jerk > 0.35) this.leanScore.set(id, (this.leanScore.get(id) ?? 0) + dt);
    }
    return { lean, push: w.push };
  }

  private finish() {
    const w = this.world!;
    const lost = (t: Thing) => !w.inside(t) || t.cracks >= (t.item.fragile ?? 99);
    for (const id of this.ids) this.delivered[id] = [];
    for (const t of w.things) {
      if (lost(t)) continue;
      const share = Math.round(((t.item.price + (t.whistle ? MV_POINTS.whistle : 0)) * this.mult) / t.by.length);
      for (const id of t.by) {
        this.gained[id] = (this.gained[id] ?? 0) + share;
        this.delivered[id]?.push(t.kind);
        const s = this.stats.get(id);
        if (!s) continue;
        s.carried++;
        if (t.whistle) s.whistles++;
        if (t.item.live) s.geese++;
      }
    }
    this.leaned = this.ids.filter((id) => this.leanTotal > 1 && (this.leanScore.get(id) ?? 0) / this.leanTotal > 0.55);
    for (const id of this.leaned) {
      this.gained[id] = (this.gained[id] ?? 0) + MV_POINTS.lean;
      this.stats.get(id)!.leans++;
    }
    for (const id of this.ids) {
      // Глибше нуля не заганяємо: у борг меблі не возять
      const before = this.totals.get(id)!;
      const delta = Math.max(-before, this.gained[id] ?? 0);
      this.gained[id] = this.gained[id] ?? 0;
      this.totals.set(id, before + delta);
      if (delta) this.ctx.addScore(id, delta);
    }
    this.enter("bill", MV_TIMING.bill, () => {
      if (this.round < this.rounds) return this.startRound();
      this.world = null;
      this.awards = this.makeAwards();
      this.enter("final", null);
    });
  }

  private makeAwards(): MvAward[] {
    const out: MvAward[] = [];
    const give = (key: keyof Stat, min: number, a: Omit<MvAward, "playerId" | "text">, text: (n: number) => string) => {
      const best = [...this.stats].filter(([id, s]) => s[key] >= min && !out.some((x) => x.playerId === id)).sort((x, y) => y[1][key] - x[1][key])[0];
      if (best) out.push({ ...a, playerId: best[0], text: text(best[1][key]) });
    };
    give("fines", 300, { id: "fines", emoji: "🧾", title: "Меценат серванта" }, (n) => `сплачено за чужі меблі: ${n}`);
    give("geese", 1, { id: "goose", emoji: "🪿", title: "Друг гусака" }, (n) => (n > 1 ? `довезено гусаків: ${n}` : "довезено живого гусака"));
    give("carried", 3, { id: "carried", emoji: "💪", title: "Вантажник року" }, (n) => `речей доїхало: ${n}`);
    give("whistles", 2, { id: "whistle", emoji: "🪂", title: "Без парашута" }, (n) => `кинуто зі свистом і вціліло: ${n}`);
    give("leans", 2, { id: "lean", emoji: "⚖️", title: "Живий протиріг" }, (n) => `ходок із правильним нахилом: ${n}`);
    return out;
  }

  // ---------- Крок ----------

  private tick() {
    const now = this.ctx.now();
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTick) / 1000));
    this.lastTick = now;
    const w = this.world;
    if (!w || (this.phase !== "load" && this.phase !== "drive")) return;
    let ride: MvFrame["d"];
    if (this.phase === "load") {
      w.wind = this.twist === "wind" ? Math.sin(w.time * 0.55 + this.round) * MV_PHYS.wind : 0;
      for (const t of w.things) {
        if (t.state !== "fly") continue;
        t.by.forEach((id, i) => {
          const bot = this.bots.get(id);
          if (bot?.update(w, t, { move: i === 0, turn: i === t.by.length - 1 })) w.release(t, true);
        });
      }
      this.spawnNext();
    } else {
      const ms = now - this.phaseAt;
      const r = this.driveTick(ms, dt);
      const bx = w.bridgeX();
      ride = [Math.round(ms), Math.round(r.lean * 100), Math.round(r.push * 100), bx === null ? 99_900 : Math.round(bx * 100)];
    }
    w.step(dt);
    w.sweep();
    // Дорогою вже ніхто не платить: не довезли — просто не зараховано
    const [losses, breaks] = [w.losses.splice(0), w.breaks.splice(0)];
    if (this.phase === "load") {
      for (const l of breaks) this.charge(l, "broke");
      for (const l of losses) this.charge(l, "fell");
    }
    const key = w.things.map((t) => `${t.state}${t.cracks}`).join() + this.bills.length;
    if (key !== this.seen) {
      this.seen = key;
      this.publish();
    }
    this.odd = !this.odd;
    if (this.odd) {
      const frame: MvFrame = { t: Math.round(now - this.startedAt), r: this.round, o: w.frame(), e: w.takeEvents() };
      if (w.wind) frame.w = Math.round(w.wind * 100);
      if (ride) frame.d = ride;
      this.ctx.stream(frame);
    }
    if (this.phase === "load" && !this.turns.length && !w.things.some((t) => t.state === "fly")) {
      const last = Math.max(0, ...w.things.map((t) => t.releasedAt));
      if (w.time - last > SETTLE) this.startDrive();
    }
  }

  private enter(phase: MvPhase, ms: number | null, then?: () => void) {
    this.cancelTimer?.();
    this.cancelTimer = null;
    this.phase = phase;
    this.phaseAt = this.ctx.now();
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
      round: this.round,
      rounds: this.rounds,
      mult: this.mult,
      twist: this.twist,
      line: w?.line ?? MOVE.floor + 8.2,
      slope: w?.slope ?? 0,
      scale: w?.scale ?? 1,
      things: (w?.things ?? []).map((t) => ({ id: t.id, kind: t.kind, by: t.by, state: t.state, x0: t.x0, a0: t.a0, cracks: t.cracks, ...(t.whistle ? { whistle: true } : {}) })),
      turns: this.turns,
      total: this.total,
      bills: this.bills,
      ride: this.ride,
      gained: this.gained,
      delivered: this.delivered,
      leaned: this.leaned,
      awards: this.awards,
    });
  }
}

export const moveGame: GameDefinition = {
  info: getGame("move")!,
  create: (ctx) => new MoveGame(ctx),
};
