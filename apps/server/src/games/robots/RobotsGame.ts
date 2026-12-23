import {
  ALB_CONTACT_MS,
  ROB_BOT_NAMES,
  ROB_KINDS,
  ROB_MIN,
  ROB_PART_LIST,
  ROB_POINTS,
  ROB_TWIST_LIST,
  ROB_TWISTS,
  ROB_WALLS,
  ROB,
  getGame,
  type AlbPlan,
  type RobAward,
  type RobBot,
  type RobFrame,
  type RobKind,
  type RobKo,
  type RobPart,
  type RobPhase,
  type RobPrivate,
  type RobPublic,
  type RobTwist,
} from "@vechirka/shared";
import type { GameContext, GameDefinition, GameInstance } from "../types.ts";
import { shuffle } from "../util.ts";
import { RobBrain } from "./bot.ts";
import { ROB_TUNE, RobWorld } from "./world.ts";

/** Тривалості, мс */
export const ROB_TIMING = {
  intro: 11_000,
  /** Перший гараж: вибір робота */
  garage: 20_000,
  /** Між раундами: запчастина й, за бажання, інша машина */
  pit: 13_000,
  ready: 3000,
  twist: 2300,
  round: 75_000,
  /** Переможець відомий — додивляємось вибух */
  last: 2200,
  roundEnd: 6500,
};
const speed = Number(process.env.GAME_SPEED) || 1;
if (speed !== 1) for (const k of Object.keys(ROB_TIMING) as (keyof typeof ROB_TIMING)[]) ROB_TIMING[k] /= speed;

export const ROB_TICK = 1000 / 60;
export const ROB_ROUNDS = { full: 5, short: 3, teams: 5 } as const;
/** Скільки машин щонайменше (тести можуть вимкнути ботів: min = 0) */
export const ROB_BOTS = { min: ROB_MIN };

interface Stats {
  damage: number;
  kos: number;
  outs: number;
  walls: number;
  bombs: number;
  slips: number;
  flips: number;
  burned: number;
  wins: number;
  taken: number;
}
const KEYS: (keyof Stats)[] = ["damage", "kos", "outs", "walls", "bombs", "slips", "flips", "burned", "wins", "taken"];

export class RobotsGame implements GameInstance {
  private phase: RobPhase = "intro";
  private timer: { endsAt: number; duration: number } | null = null;
  private cancelTimer: (() => void) | null = null;
  private stopLoop: (() => void) | null = null;

  private ids: string[] = [];
  /** Усі машини: гравці, потім боти гри */
  private order: string[] = [];
  private bots: RobBot[] = [];
  private brains: RobBrain[] = [];
  private kinds = new Map<string, RobKind>();
  private parts = new Map<string, RobPart[]>();
  private offers = new Map<string, RobPart[]>();
  private picked = new Map<string, RobPart>();
  private ready = new Set<string>();
  private teams: Map<string, number> | null = null;
  private round = 0;
  private rounds: number = ROB_ROUNDS.full;
  private twists: (RobTwist | null)[] = [];
  world: RobWorld | null = null;
  private live = false;
  private dropping = false;
  private kos: RobKo[] = [];
  private result: RobPublic["result"] = null;
  private wins = new Map<string, number>();
  private stats = new Map<string, Stats>();
  private gained = new Map<string, number>();
  /** Дробові бали за шкоду — віддаємо цілими наприкінці раунду */
  private dealt = new Map<string, number>();
  private awards: RobAward[] = [];
  private startedAt = 0;
  private lastTick = 0;
  private odd = false;
  private endAt: number | null = null;
  private sentPriv = new Map<string, string>();

  constructor(private ctx: GameContext<RobPublic, RobPrivate>) {}

  start() {
    const rnd = () => this.ctx.random();
    this.ids = this.ctx.players().map((p) => p.id);
    for (const id of this.ids) this.stats.set(id, Object.fromEntries(KEYS.map((k) => [k, 0])) as unknown as Stats);
    const teamed = this.ctx.mode === "teams";
    // У командному режимі машин має бути парно
    let extra = Math.max(0, ROB_BOTS.min - this.ids.length);
    if (teamed && (this.ids.length + extra) % 2) extra++;
    this.bots = shuffle(ROB_BOT_NAMES, rnd)
      .slice(0, extra)
      .map((name, i) => ({ id: `bot:${i}`, name }));
    this.brains = this.bots.map((b, i) => new RobBrain(b.id, rnd, [0.5, 0.7, 0.35][i % 3]));
    for (const p of this.ctx.players()) if (p.bot) this.brains.push(new RobBrain(p.id, rnd, 0.4 + rnd() * 0.35));
    this.order = [...this.ids, ...this.bots.map((b) => b.id)];
    const first = shuffle(ROB_KINDS, rnd);
    this.order.forEach((id, i) => {
      this.wins.set(id, 0);
      this.kinds.set(id, first[i % first.length]);
      this.parts.set(id, []);
    });
    if (teamed) {
      // Людей ділимо порівну, ботами добираємо
      const mix = [...shuffle(this.ids, rnd), ...this.bots.map((b) => b.id)];
      this.teams = new Map(mix.map((id, i) => [id, i % 2]));
    }
    const mode = this.ctx.mode as keyof typeof ROB_ROUNDS;
    this.rounds = ROB_ROUNDS[mode] ?? ROB_ROUNDS.full;
    // ROBOT_TWISTS=none — без умов, ROBOT_TWISTS=grill,oil — лише ці, з першого раунду (для перевірок)
    const env = process.env.ROBOT_TWISTS?.split(",").filter((t): t is RobTwist => t in ROB_TWISTS);
    const bag = env ?? shuffle(ROB_TWIST_LIST, rnd);
    this.twists = Array.from({ length: this.rounds }, (_, i) => (!bag.length ? null : env ? bag[i % bag.length] : i === 0 ? null : bag[(i - 1) % bag.length]));
    this.startedAt = this.lastTick = this.ctx.now();
    this.newWorld();
    this.enter("intro", ROB_TIMING.intro, () => this.garage());
    this.stopLoop = this.ctx.every(ROB_TICK, () => this.tick());
  }

  dispose() {
    this.cancelTimer?.();
    this.stopLoop?.();
  }

  // ---------- Гараж ----------

  private garage() {
    const rnd = () => this.ctx.random();
    this.ready.clear();
    this.picked.clear();
    this.offers.clear();
    const winners = new Set(this.result?.winners ?? []);
    this.result = null;
    if (this.round > 0)
      for (const id of this.order) {
        const own = this.parts.get(id)!;
        const pool = shuffle(ROB_PART_LIST.filter((p) => own.filter((x) => x === p).length < 2 && !((p === "gyro" || p === "turbo" || p === "spikes") && own.includes(p))), rnd);
        // Переможцеві — менший вибір: хай решта наздоганяє
        this.offers.set(id, pool.slice(0, winners.has(id) ? 2 : 3));
      }
    // Боти обирають самі
    for (const id of this.order) {
      if (!this.auto(id)) continue;
      if (this.round === 0 || rnd() < 0.35) this.kinds.set(id, this.freshKind(id));
      const offer = this.offers.get(id);
      if (offer?.length) this.picked.set(id, offer[Math.floor(rnd() * offer.length)]);
      this.ready.add(id);
    }
    // Арена вже стоїть за спинами: наступний раунд видно на тлі
    this.round++;
    this.newWorld();
    this.enter("garage", this.round === 1 ? ROB_TIMING.garage : ROB_TIMING.pit, () => this.startRound());
  }
  /** Бот бере те, чого на арені менше */
  private freshKind(id: string): RobKind {
    const count = (k: RobKind) => this.order.filter((o) => o !== id && this.kinds.get(o) === k).length;
    return shuffle(ROB_KINDS, () => this.ctx.random()).sort((a, b) => count(a) - count(b))[0];
  }
  private auto(id: string) {
    return this.isBot(id) || !!this.ctx.players().find((p) => p.id === id)?.bot;
  }

  private checkReady() {
    const need = this.ids.filter((id) => this.online(id) && !this.auto(id));
    if (this.phase !== "garage" || !need.length || need.some((id) => !this.ready.has(id))) return;
    // Мить, щоб побачити останню галочку
    this.cancelTimer?.();
    this.timer = { endsAt: this.ctx.now() + 700, duration: 700 };
    this.cancelTimer = this.ctx.schedule(700, () => this.startRound());
  }

  // ---------- Керування ----------

  onAction(playerId: string, raw: unknown) {
    if (!this.ids.includes(playerId) || !raw || typeof raw !== "object") return;
    const a = raw as { t?: unknown; x?: unknown; y?: unknown; kind?: unknown; part?: unknown };
    if (this.phase === "garage") {
      if (a.t === "kind" && ROB_KINDS.includes(a.kind as RobKind) && !this.ready.has(playerId)) {
        this.kinds.set(playerId, a.kind as RobKind);
        this.newWorld();
      } else if (a.t === "part" && !this.ready.has(playerId) && this.offers.get(playerId)?.includes(a.part as RobPart)) this.picked.set(playerId, a.part as RobPart);
      else if (a.t === "ready" && !this.ready.has(playerId)) {
        this.ready.add(playerId);
        this.checkReady();
      } else return;
      this.publish();
      this.sendPrivate(playerId);
      return;
    }
    const w = this.world;
    if (!w || this.phase !== "round") return;
    if (a.t === "joy") {
      const x = Number(a.x);
      const y = Number(a.y);
      if (!Number.isFinite(x) || !Number.isFinite(y)) return;
      const k = 1 / Math.max(1, Math.hypot(x, y));
      const who = w.drones.find((d) => d.id === playerId) ?? w.get(playerId);
      if (who) who.joy = { x: x * k, y: y * k };
    } else if (!this.live) return;
    else if (a.t === "hold") w.press(playerId);
    else if (a.t === "release") w.release(playerId);
    else if (a.t === "dash") w.dash(playerId);
  }

  onConnectionChange(playerId: string) {
    const r = this.world?.get(playerId);
    if (r) {
      r.joy = { x: 0, y: 0 };
      r.hold = false;
    }
    const d = this.world?.drones.find((q) => q.id === playerId);
    if (d) d.joy = { x: 0, y: 0 };
    this.checkReady();
  }

  /** Западліст довбає борт, поруч із яким хтось почувається безпечно */
  albatross(): AlbPlan | null {
    const w = this.world;
    if (this.phase !== "round" || !this.live || !w || this.endAt !== null) return null;
    const whole = w.walls.flatMap((h, i) => (h > 0 ? [i] : []));
    if (whole.length < 3) return null;
    const mid = (i: number) => ({ x: (ROB_WALLS[i].x1 + ROB_WALLS[i].x2) / 2, y: (ROB_WALLS[i].y1 + ROB_WALLS[i].y2) / 2 });
    const near = whole.filter((i) => w.alive.some((r) => Math.hypot(r.x - mid(i).x, r.y - mid(i).y) < 4.5));
    const pool = near.length ? near : whole;
    const i = pool[Math.floor(this.ctx.random() * pool.length)];
    const p = mid(i);
    this.ctx.schedule(ALB_CONTACT_MS, () => {
      if (this.world === w) w.hitWall(i, 99, p.x, p.y);
    });
    return { kind: "peck", phone: null, el: `rob-wall-${i}`, at: [0.5, 0.5], pecks: 3, say: "Западліст довбає борт! Каже, так арена виглядає просторішою." };
  }

  // ---------- Раунди ----------

  private get twist() {
    return this.twists[Math.max(0, this.round - 1)] ?? null;
  }
  private get mult() {
    return this.round >= this.rounds ? ROB_POINTS.finalMult : 1;
  }

  private newWorld() {
    this.world = new RobWorld(
      this.order.map((id) => ({ id, kind: this.kinds.get(id)!, team: this.teams?.get(id) ?? -1, parts: [...this.parts.get(id)!, ...(this.picked.has(id) && this.phase === "garage" ? [this.picked.get(id)!] : [])] })),
      this.round ? this.twist : null,
      () => this.ctx.random(),
    );
    for (const b of this.brains) b.reset();
  }

  private startRound() {
    if (this.phase !== "garage") return;
    for (const id of this.order) {
      const offer = this.offers.get(id);
      if (!offer?.length) continue;
      // Хто не встиг — отримує першу-ліпшу
      this.parts.get(id)!.push(this.picked.get(id) ?? offer[0]);
    }
    this.picked.clear();
    this.offers.clear();
    this.kos = [];
    this.gained = new Map();
    this.dealt = new Map();
    this.live = this.dropping = false;
    this.endAt = null;
    const ready = ROB_TIMING.ready + (this.twist ? ROB_TIMING.twist : 0);
    const round = this.round;
    this.phase = "round";
    this.newWorld();
    this.enter("round", ready + ROB_TIMING.round, () => this.endRound());
    this.timer = { endsAt: this.ctx.now() + ready + ROB_TIMING.round, duration: ROB_TIMING.round };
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
      if (this.endAt === null) for (const b of this.brains) b.update(w, dt);
      else for (const r of w.robots) r.hold = false;
      // Людей на арені нема — борти опускаються швидше, щоб не дивитися довго на ботів
      const human = w.alive.some((r) => this.ids.includes(r.id) && !this.auto(r.id) && this.online(r.id));
      w.hurry = this.endAt !== null ? 0 : human ? 1 : 2.4;
      const kos = w.step(dt);
      for (const d of w.damages.splice(0)) {
        const st = this.stats.get(d.by);
        if (this.endAt === null) this.dealt.set(d.by, (this.dealt.get(d.by) ?? 0) + d.n);
        const vs = this.stats.get(d.victim);
        if (vs) vs.taken += d.n;
        if (!st) continue;
        st.damage += d.n;
        if (d.how === "flip") st.flips++;
        if (d.how === "fire" || d.how === "burn") st.burned += d.n;
        if (d.how === "bomb") {
          st.bombs++;
          this.give(d.by, ROB_POINTS.bomb);
        }
      }
      for (const k of kos) this.onKo(k);
      if (w.dropping !== this.dropping) {
        this.dropping = w.dropping;
        this.publish();
      }
      if (this.endAt !== null && now >= this.endAt) this.endRound();
    }
    this.odd = !this.odd;
    if (this.odd) return;
    const frame: RobFrame = { t: Math.round(now - this.startedAt), r: this.round, ...w.frame() };
    this.ctx.stream(frame);
    for (const id of this.ids) this.sendPrivate(id);
  }

  private give(id: string, points: number) {
    if (!this.ids.includes(id)) return;
    const pts = Math.round(points * this.mult);
    if (!pts) return;
    this.ctx.addScore(id, pts);
    this.gained.set(id, (this.gained.get(id) ?? 0) + pts);
  }

  private onKo(k: Omit<RobKo, "id" | "at">) {
    const w = this.world!;
    this.kos.push({ ...k, id: this.kos.length, at: Math.round(w.time) });
    const vs = this.stats.get(k.victim);
    if (vs && !k.by) vs.slips++;
    if (this.endAt === null) {
      if (k.by) {
        this.give(k.by, k.out ? ROB_POINTS.out : ROB_POINTS.ko);
        const st = this.stats.get(k.by);
        if (st) {
          st.kos++;
          if (k.out) st.outs++;
        }
      }
      // Вибитий пересідає на дрон
      w.addDrone(k.victim);
      if (this.sides().length <= 1) this.endAt = this.ctx.now() + ROB_TIMING.last;
    }
    this.publish();
  }

  /** Хто ще в грі: окремі машини або команди */
  private sides() {
    const alive = this.world!.alive;
    return this.teams ? [...new Set(alive.map((r) => String(this.teams!.get(r.id))))] : alive.map((r) => r.id);
  }

  private endRound() {
    if (this.phase !== "round") return;
    this.live = false;
    const w = this.world!;
    // Час вийшов — перемога за тим, у кого вціліло більше
    const left = [...w.alive].sort((a, b) => b.hp / b.maxHp - a.hp / a.maxHp);
    const last = this.kos[this.kos.length - 1]?.victim ?? this.order[0];
    let winners: string[];
    let team: number | null = null;
    if (this.teams) {
      const sum = [0, 1].map((t) => left.filter((r) => r.team === t).reduce((n, r) => n + r.hp, 0));
      team = sum[0] === sum[1] ? this.teams.get(last)! : sum[0] > sum[1] ? 0 : 1;
      winners = this.order.filter((id) => this.teams!.get(id) === team);
    } else winners = [left[0]?.id ?? last];
    for (const id of winners) {
      this.wins.set(id, (this.wins.get(id) ?? 0) + 1);
      const st = this.stats.get(id);
      if (st) st.wins++;
      this.give(id, ROB_POINTS.win);
    }
    if (!this.teams) {
      const second = left.find((r) => !winners.includes(r.id))?.id ?? [...this.kos].reverse().find((k) => !winners.includes(k.victim))?.victim;
      if (second) this.give(second, ROB_POINTS.second);
    }
    for (const [id, n] of this.dealt) this.give(id, n * ROB_POINTS.damage);
    this.result = { winners, team, gained: Object.fromEntries(this.gained) };
    this.enter("roundEnd", ROB_TIMING.roundEnd, () => (this.round >= this.rounds ? this.finish() : this.garage()));
  }

  private finish() {
    this.awards = this.computeAwards();
    this.enter("final", null);
  }

  private computeAwards(): RobAward[] {
    const best = (key: keyof Stats, min: number): [string, number] | null => {
      let top: [string, number] | null = null;
      for (const [id, s] of this.stats) if (s[key] >= min && (!top || s[key] > top[1])) top = [id, Math.round(s[key])];
      return top;
    };
    const out: RobAward[] = [];
    const add = (id: string, emoji: string, title: string, b: [string, number] | null, text: (n: number) => string) => b && out.push({ id, emoji, title, playerId: b[0], text: text(b[1]) });
    add("scrap", "🔩", "Приймальник металобрухту", best("kos", 2), (n) => `вибито машин: ${n}`);
    add("out", "🕳️", "Диспетчер прірви", best("outs", 2), (n) => `скинуто за борт: ${n}`);
    add("fire", "🔥", "Шашличник року", best("burned", 120), (n) => `підсмажено на ${n} міцності`);
    add("flip", "🥞", "Млинці на арені", best("flips", 6), (n) => `перевернуто суперників: ${n}`);
    add("tank", "🧱", "Груша для биття", best("taken", 500), (n) => `прийнято шкоди: ${n}`);
    add("bomb", "🛸", "Помста з неба", best("bombs", 4), (n) => `влучань дроном: ${n}`);
    add("slip", "🍌", "Без сторонньої допомоги", best("slips", 1), (n) => `самостійних виїздів у прірву: ${n}`);
    return out.slice(0, 4);
  }

  // ---------- Службове ----------

  private enter(phase: RobPhase, ms: number | null, then?: () => void) {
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
      twist: this.round ? this.twist : null,
      live: this.live,
      dropping: this.dropping,
      teams: this.teams ? this.order.map((id) => this.teams!.get(id)!) : null,
      order: this.order,
      kinds: this.order.map((id) => this.kinds.get(id)!),
      parts: this.order.map((id) => this.parts.get(id)!),
      bots: this.bots,
      ready: [...this.ready],
      alive: w.alive.map((r) => r.id),
      kos: this.kos,
      result: this.result,
      wins: Object.fromEntries(this.wins),
      awards: this.awards,
    });
  }

  private sendPrivate(id: string) {
    const r = this.world?.get(id);
    if (!r) return;
    const drone = this.world!.drones.find((d) => d.id === id);
    const pct = (v: number) => Math.round(Math.max(0, Math.min(1, v)) * 20) * 5;
    const charge = drone
      ? 1 - drone.cool / ROB.droneCool
      : r.kind === "saw"
        ? r.rpm
        : r.kind === "fire"
          ? r.fuel / ROB.fireFuel
          : 1 - r.cool / ((r.kind === "flip" ? ROB_TUNE.flip.cool : ROB_TUNE.hammer.cool) / r.haste);
    const gone = r.state === "out" || r.state === "dead";
    const view: RobPrivate = {
      color: this.order.indexOf(id),
      kind: this.kinds.get(id)!,
      offer: this.offers.get(id) ?? [],
      picked: this.picked.get(id) ?? null,
      ready: this.ready.has(id),
      hp: Math.ceil(r.hp),
      maxHp: r.maxHp,
      state: gone ? "gone" : r.state === "back" ? "back" : r.state === "air" ? "air" : "on",
      charge: pct(charge),
      empty: r.empty,
      dash: r.dashCool <= 0,
      rage: r.rage > 0,
      right: r.state === "back" ? pct(r.right / ROB.rightTime) : 0,
      hits: r.hits,
      landed: r.landed,
    };
    const key = JSON.stringify(view);
    if (this.sentPriv.get(id) === key) return;
    this.sentPriv.set(id, key);
    this.ctx.setPrivate(id, view);
  }
}

export const robotsGame: GameDefinition = {
  info: getGame("robots")!,
  create: (ctx) => new RobotsGame(ctx),
};
