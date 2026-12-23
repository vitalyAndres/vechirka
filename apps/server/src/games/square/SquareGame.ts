import {
  ALB_CONTACT_MS,
  SQ,
  SQ_CHARGES,
  SQ_KIDS,
  SQ_LAST,
  SQ_POINTS,
  SQ_RALLIES,
  SQ_SECTORS,
  SQ_TWISTS,
  SQ_TWIST_LIST,
  getGame,
  sqCenter,
  type AlbPlan,
  type SqAward,
  type SqCharge,
  type SqFrame,
  type SqKid,
  type SqMode,
  type SqPhase,
  type SqPoint,
  type SqPrivate,
  type SqPublic,
  type SqTwist,
} from "@vechirka/shared";
import type { GameContext, GameDefinition, GameInstance, HallWager } from "../types.ts";
import { shuffle } from "../util.ts";
import { SquareBrain } from "./bot.ts";
import { SquareWorld, type Fault } from "./world.ts";

/** Тривалості, мс */
export const SQ_TIMING = {
  intro: 15_000,
  /** Розходимось по нових місцях */
  ready: 2600,
  /** Додатково, щоб прочитати, що сталось у дворі */
  twist: 3000,
  point: 4200,
};
const speed = Number(process.env.GAME_SPEED) || 1;
if (speed !== 1) for (const k of Object.keys(SQ_TIMING) as (keyof typeof SQ_TIMING)[]) SQ_TIMING[k] /= speed;

export const SQ_TICK = 1000 / 60;

interface Stats {
  outs: number;
  falls: number;
  sharps: number;
  reign: number;
  best: number;
  lead: number;
  boos: number;
}

export class SquareGame implements GameInstance {
  private phase: SqPhase = "intro";
  private mode: SqMode;
  private timer: { endsAt: number; duration: number } | null = null;
  private cancelTimer: (() => void) | null = null;
  private stopLoop: (() => void) | null = null;
  private ids: string[] = [];
  private kids: SqKid[] = [];
  private brains = new Map<string, SquareBrain>();
  private seats: string[] = [];
  private bench: string[] = [];
  private rally = 0;
  private twists: (SqTwist | null)[] = [];
  world: SquareWorld;
  private point: SqPoint | null = null;
  private reign = 0;
  private booed = new Set<string>();
  private stats = new Map<string, Stats>();
  private awards: SqAward[] = [];
  private startedAt = 0;
  private lastTick = 0;
  private odd = false;
  private sent = new Map<string, string>();

  constructor(private ctx: GameContext<SqPublic, SqPrivate>) {
    this.mode = ctx.mode === "double" || ctx.mode === "secret" ? ctx.mode : "main";
    this.world = new SquareWorld(["", "", "", ""], null, () => 0.5);
  }

  start() {
    const rnd = () => this.ctx.random();
    this.ids = this.ctx.players().map((p) => p.id);
    for (const id of this.ids) this.stats.set(id, { outs: 0, falls: 0, sharps: 0, reign: 0, best: 0, lead: 0, boos: 0 });
    this.kids = shuffle(SQ_KIDS, rnd)
      .slice(0, Math.max(0, 4 - this.ids.length))
      .map((k, i) => ({ id: `bot:${i}`, ...k }));
    this.kids.forEach((k, i) => this.brains.set(k.id, new SquareBrain(k.id, rnd, [0.5, 0.62, 0.4][i % 3])));
    for (const p of this.ctx.players()) if (p.bot) this.brains.set(p.id, new SquareBrain(p.id, rnd, 0.42 + rnd() * 0.33));
    // Дітвора починає знизу: корону спершу роздаємо гостям
    const line = [...this.kids.map((k) => k.id), ...shuffle(this.ids, rnd)];
    this.seats = line.slice(0, 4);
    this.bench = line.slice(4);
    // SQUARE_TWISTS=none — без сюрпризів, SQUARE_TWISTS=night,rain — лише ці, з першого розіграшу (для перевірок)
    const env = process.env.SQUARE_TWISTS?.split(",").filter((t): t is SqTwist => t in SQ_TWISTS);
    const bag = env ?? shuffle(SQ_TWIST_LIST, rnd);
    const last = this.rallies - SQ_LAST;
    this.twists = Array.from({ length: this.rallies }, (_, i) => (!bag.length ? null : env ? bag[i % bag.length] : i < 3 || i >= last ? null : bag[Math.floor((i - 3) / 3) % bag.length]));
    this.startedAt = this.lastTick = this.ctx.now();
    this.newWorld();
    this.enter("intro", SQ_TIMING.intro, () => this.nextRally());
    this.stopLoop = this.ctx.every(SQ_TICK, () => this.tick());
  }

  dispose() {
    this.cancelTimer?.();
    this.stopLoop?.();
  }

  private get rallies() {
    return SQ_RALLIES[this.mode];
  }
  private get twist() {
    return this.twists[this.rally - 1] ?? null;
  }
  private get mult() {
    return this.rally > this.rallies - SQ_LAST ? 2 : 1;
  }

  onAction(id: string, raw: unknown) {
    if (!raw || typeof raw !== "object" || !this.ids.includes(id)) return;
    const a = raw as { t?: unknown; x?: unknown; y?: unknown; k?: unknown };
    if (a.t === "boo") return this.boo(id);
    const k = this.world.kicker(id);
    if (!k) return;
    if (a.t === "joy") {
      const x = Number(a.x);
      const y = Number(a.y);
      if (!Number.isFinite(x) || !Number.isFinite(y)) return;
      const m = 1 / Math.max(1, Math.hypot(x, y));
      k.joy = { x: x * m, y: y * m };
    } else if (this.phase !== "rally") return;
    else if (a.t === "hold" && SQ_CHARGES.includes(a.k as SqCharge)) this.world.press(k, a.k as SqCharge);
    else if (a.t === "release") this.world.release(k);
  }

  private boo(id: string) {
    if (this.phase !== "rally" || !this.bench.includes(id) || this.booed.has(id) || !this.world.boo()) return;
    this.booed.add(id);
    this.stats.get(id)!.boos++;
  }

  onConnectionChange(id: string) {
    const k = this.world.kicker(id);
    if (!k) return;
    k.joy = { x: 0, y: 0 };
    k.kind = null;
    k.charge = 0;
  }

  /** Западліст пролітає над двором і лишає по собі пляму */
  albatross(): AlbPlan | null {
    const w = this.world;
    if (this.phase !== "rally" || w.balls.some((b) => b.held)) return null;
    const seat = Math.floor(this.ctx.random() * 4);
    const c = sqCenter(seat);
    const x = c.x + (this.ctx.random() - 0.5) * 2;
    const y = c.y + (this.ctx.random() - 0.5) * 2;
    this.ctx.schedule(ALB_CONTACT_MS, () => {
      if (this.world === w && this.phase === "rally") w.puddles.push({ x, y, left: SQ.puddleTime });
    });
    return { kind: "peck", phone: null, el: `sq-sector-${seat}`, pecks: 2, say: "Западліст завітав у квадрат і лишив автограф. Не наступіть." };
  }

  hostSkip(): boolean {
    if (this.phase !== "rally") return false;
    this.endRally(null);
    return true;
  }

  /** Лавка вгадує, хто вилетить */
  wager(): HallWager | null {
    if (!this.bench.length || !this.rally || !["ready", "rally", "point"].includes(this.phase)) return null;
    const names = new Map([...this.ctx.players().map((p) => [p.id, p.name] as const), ...this.kids.map((k) => [k.id, k.name] as const)]);
    const seats = this.point ? this.pointSeats : this.seats;
    return {
      key: `square-${this.rally}`,
      title: "Хто вилетить?",
      options: seats.map((id) => ({ id, label: names.get(id) ?? "?", ...(id.startsWith("bot:") ? { emoji: this.kids.find((k) => k.id === id)?.emoji } : { playerId: id }) })),
      bettors: this.point ? this.pointBench : this.bench,
      points: SQ_POINTS.bet,
      open: this.phase === "ready" || (this.phase === "rally" && this.world.hits < 2),
      result: this.point ? (this.point.loser ? [this.point.loser] : []) : null,
    };
  }
  /** Хто де був у щойно зіграному розіграші: після нього місця вже інші */
  private pointSeats: string[] = [];
  private pointBench: string[] = [];

  // ---------- Розіграші ----------

  private newWorld() {
    this.world = new SquareWorld(this.seats, this.twist, () => this.ctx.random(), this.mode === "double");
    for (const b of this.brains.values()) b.reset();
  }

  private nextRally() {
    this.rally++;
    this.point = null;
    this.booed.clear();
    this.newWorld();
    const fresh = this.twist && this.twist !== this.twists[this.rally - 2];
    this.enter("ready", SQ_TIMING.ready + (fresh ? SQ_TIMING.twist : 0), () => this.enter("rally", null));
  }

  private tick() {
    const now = this.ctx.now();
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTick) / 1000));
    this.lastTick = now;
    if (this.phase === "final") return;
    const w = this.world;
    if (this.phase === "rally") {
      const online = new Set(this.ctx.players().filter((p) => p.connected).map((p) => p.id));
      for (const id of this.seats) if (!online.has(id) && !this.brains.has(id)) w.kicker(id)!.joy = { x: 0, y: 0 };
      for (const id of this.seats) this.brains.get(id)?.update(w);
      const fault = w.step(dt);
      if (fault) this.endRally(fault);
    }
    this.odd = !this.odd;
    if (this.odd) return;
    const r = Math.round;
    const frame: SqFrame = {
      t: r(now - this.startedAt),
      r: this.rally,
      p: w.frameKickers(),
      b: w.frameBalls(this.mode === "secret"),
      q: w.puddles.map((p) => [r(p.x * 100), r(p.y * 100), r((p.left / SQ.puddleTime) * 100)]),
      w: [r(w.wind.x * 100), r(w.wind.y * 100)],
      e: w.readEvents(),
    };
    this.ctx.stream(frame);
    for (const id of this.ids) this.sendPrivate(id);
  }

  private endRally(f: Fault | null) {
    const w = this.world;
    const loser = f ? this.seats[f.seat] : null;
    const by = f && f.by !== null ? this.seats[f.by] : null;
    const gained: Record<string, number> = {};
    const give = (id: string | null, n: number) => {
      if (id && n && this.ids.includes(id)) gained[id] = (gained[id] ?? 0) + n * this.mult;
    };
    if (f) {
      this.seats.forEach((id, s) => id !== loser && give(id, SQ_SECTORS[s].pay));
      give(by, SQ_POINTS.out);
      for (const k of w.kickers) give(k.id, Math.min(5, k.sharps) * SQ_POINTS.sharp);
    }
    for (const [id, n] of Object.entries(gained)) this.ctx.addScore(id, n);
    for (const k of w.kickers) {
      const st = this.stats.get(k.id);
      if (!st) continue;
      st.sharps += k.sharps;
      if (k.id === loser) st.falls++;
      if (k.id === by) {
        st.outs++;
        if (f!.kind === "lead") st.lead++;
      }
      st.reign = k.seat === 3 && k.id !== loser ? st.reign + 1 : 0;
      st.best = Math.max(st.best, st.reign);
    }
    this.point = f && { loser, by, kind: f.kind, leap: f.leap, smudge: f.booed, sector: f.seat, hits: w.hits, gained };
    this.point ??= { loser: null, by: null, kind: "plain", leap: false, smudge: false, sector: 0, hits: w.hits, gained };
    this.pointSeats = [...this.seats];
    this.pointBench = [...this.bench];
    this.reign = f?.seat === 3 ? 0 : this.reign + (f ? 1 : 0);
    this.enter("point", SQ_TIMING.point, () => {
      if (f) this.rotate(f.seat);
      if (this.rally >= this.rallies) this.finish();
      else this.nextRally();
    });
  }

  /** Хто не відбив, падає вниз (або на лавку), а всі, хто був нижче, піднімаються на сходинку */
  private rotate(seat: number) {
    const [out] = this.seats.splice(seat, 1);
    if (this.bench.length) {
      this.seats.unshift(this.bench.shift()!);
      this.bench.push(out);
    } else this.seats.unshift(out);
  }

  private finish() {
    this.awards = this.computeAwards();
    this.enter("final", null);
  }

  private computeAwards(): SqAward[] {
    const out: SqAward[] = [];
    const add = (key: keyof Stats, min: number, emoji: string, title: string, text: (n: number) => string) => {
      let top: [string, number] | null = null;
      for (const [id, s] of this.stats) if (s[key] >= min && (!top || s[key] > top[1])) top = [id, s[key]];
      if (top) out.push({ id: key, emoji, title, playerId: top[0], text: text(top[1]) });
    };
    add("best", 2, "👑", "Засиділа корона", (n) => `розіграшів на троні поспіль: ${n}`);
    add("outs", 2, "💥", "Гроза двору", (n) => `вибито: ${n}`);
    add("lead", 2, "🏋️", "Важка рука", (n) => `вибито свинцем: ${n}`);
    add("sharps", 3, "🎯", "Набите око", (n) => `точних ударів: ${n}`);
    add("falls", 3, "🚽", "Знавець низів", (n) => `падінь униз: ${n}`);
    add("boos", 2, "😗", "Голос із лавки", (n) => `підступних свистів: ${n}`);
    return out.slice(0, 4);
  }

  // ---------- Службове ----------

  private enter(phase: SqPhase, ms: number | null, then?: () => void) {
    this.cancelTimer?.();
    this.cancelTimer = null;
    this.phase = phase;
    this.timer = ms === null ? null : { endsAt: this.ctx.now() + ms, duration: ms };
    if (ms !== null && then) this.cancelTimer = this.ctx.schedule(ms, then);
    this.ctx.setPublic({
      phase,
      mode: this.mode,
      timer: this.timer,
      serverNow: this.ctx.now(),
      rally: this.rally,
      rallies: this.rallies,
      twist: this.twist,
      seats: this.seats,
      bench: this.bench,
      kids: this.kids,
      point: this.point,
      reign: this.reign,
      awards: this.awards,
    });
    for (const id of this.ids) this.sendPrivate(id);
  }

  private sendPrivate(id: string) {
    const k = this.world.kicker(id);
    const live = this.phase === "rally";
    const view: SqPrivate = {
      seat: k ? k.seat : null,
      queue: this.bench.indexOf(id) + 1,
      hot: live && !!k && this.world.balls.some((b) => b.seat === k.seat && !b.held),
      serve: live && !!k && this.world.balls.some((b) => b.seat === k.seat && b.held),
      boo: live && this.bench.includes(id) && !this.booed.has(id),
      hits: k?.hits ?? 0,
      miss: k?.misses ?? 0,
    };
    const key = JSON.stringify(view);
    if (this.sent.get(id) === key) return;
    this.sent.set(id, key);
    this.ctx.setPrivate(id, view);
  }
}

export const squareGame: GameDefinition = {
  info: getGame("square")!,
  create: (ctx) => new SquareGame(ctx),
};
