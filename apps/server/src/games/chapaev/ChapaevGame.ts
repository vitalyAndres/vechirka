import { ALB_CONTACT_MS, BOARD_PAD, type AlbPlan } from "@vechirka/shared";
import { albHasTime } from "../albatross.ts";
import {
  BOARD,
  CHAPAEV_COMEBACK_GAP,
  CHAPAEV_POINTS,
  CHAPAEV_TWIST_FX,
  CHAPAEV_VOLLEY,
  CHAPAEV_TWISTS,
  getGame,
  type ChapaevTwist,
  type ChapaevTwistKind,
  type ChapaevAim,
  type ChapaevAward,
  type ChapaevDisc,
  type ChapaevPhase,
  type ChapaevPublic,
  type ChapaevSeat,
  type ChapaevShotResult,
  type ChapaevStats,
  type ChapaevTrack,
} from "@vechirka/shared";
import type { GameContext, GameDefinition, GameInstance } from "../types.ts";
import { simulateShot, TRACK_STEP, type ShotOptions } from "./physics.ts";

/** Тривалості, мс */
export const CHAPAEV_TIMING = {
  intro: 8000,
  roundIntro: 4500,
  /** Оголошення фішечки чи підлянки */
  twist: 5000,
  /** Час на приціл */
  aim: 25_000,
  /** «Залп»: усі цілять одночасно */
  volley: 16_000,
  /** Пауза після зупинки шашок */
  result: 1800,
  roundEnd: 5000,
  /** Хід гравця без зв'язку пропускаємо швидко */
  skipOffline: 1500,
};

const speed = Number(process.env.GAME_SPEED) || 1;
if (speed !== 1) for (const k of Object.keys(CHAPAEV_TIMING) as (keyof typeof CHAPAEV_TIMING)[]) CHAPAEV_TIMING[k] /= speed;

/**
 * План гри. Б'ють строго по черзі, тож шашок вистачає надовго:
 * двоє — по 8 (повний ряд), до двох перемог; 3–4 гравці — по 5; 5–6 — по 4; 7–8 — по 3.
 */
export function chapaevPlan(players: number) {
  if (players <= 2) return { mode: "duo" as const, discs: 8, rounds: 3, winsNeeded: 2, shots: 36 };
  return {
    mode: "ffa" as const,
    discs: players <= 4 ? 5 : players <= 6 ? 4 : 3,
    rounds: players <= 5 ? 3 : 2,
    winsNeeded: Infinity,
    shots: Math.min(48, Math.max(30, players * 7)),
  };
}

const TWIST_KINDS = Object.keys(CHAPAEV_TWISTS) as ChapaevTwistKind[];
/** Лише для лідера — підлянки, що заважають бити */
const FOR_LEADER: ChapaevTwistKind[] = ["mirror", "weak", "ice", "wind"];
/** Для решти — фішечки на користь і загальні підлянки */
const FOR_OTHERS: ChapaevTwistKind[] = ["bomb", "golden", "target", "ice", "wind"];

/**
 * На яких ударах раунду (скільки ударів уже зроблено) буде фішечка чи підлянка.
 * Звичайно — три на раунд, рівномірно, не на початку. CHAPAEV_TWISTS=bomb,mirror — примусово (для перевірок):
 * через удар, починаючи з другого; «none» пропускає місце.
 */
export function planChapaevTwists(shots: number, players: number, random: () => number, forced = process.env.CHAPAEV_TWISTS): number[] {
  if (forced) return Array.from({ length: Math.floor(shots / 2) }, (_, i) => 1 + i * 2);
  const q = Math.max(players, Math.floor(shots / 4));
  const out: number[] = [];
  for (let k = 1; k <= 3; k++) {
    const at = k * q + Math.floor(random() * 3) - 1;
    if (at >= players && at < shots - 1 && !out.includes(at)) out.push(at);
  }
  return out;
}

/** Мінімальна сила, щоб удар не був «нульовим» */
const MIN_POWER = 0.06;

export class ChapaevGame implements GameInstance {
  readonly publicOnly = true;
  private phase: ChapaevPhase = "intro";
  private timer: { endsAt: number; duration: number } | null = null;
  private cancelTimer: (() => void) | null = null;

  private plan = chapaevPlan(2);
  private order: string[] = [];
  private roundNo = 0;
  private seats: ChapaevSeat[] = [];
  private discs: ChapaevDisc[] = [];
  private turnIdx = 0;
  private turn: string | null = null;
  /** Хто почав попередній раунд (індекс місця) */
  private firstIdx = -1;
  /** Поточний удар — «Друге дихання» (додатковий удар поспіль) */
  private bonus = false;
  private shotNo = 0;
  private shotsLeft = 0;
  private aim: ChapaevAim | null = null;
  private last: ChapaevShotResult | null = null;
  private roundWinner: string | null = null;
  private roundByShots = false;
  private wins = new Map<string, number>();
  private stats = new Map<string, ChapaevStats>();
  private awards: ChapaevAward[] = [];
  /** Порядок вибування в раунді (для місць) */
  private outOrder: string[][] = [];
  /** Збито шашок у поточному раунді — для нічиєї за ударами */
  private roundKnocks = new Map<string, number>();
  /** Бали за гру — щоб знати лідера */
  private points = new Map<string, number>();
  /** «Залп»: скільки ударів має минути до наступного й хто вже зарядив */
  private volleyAt = Infinity;
  private volley: Map<string, { disc: number; dx: number; dy: number; power: number }> | null = null;
  private twist: ChapaevTwist | null = null;
  private twistAt = new Set<number>();
  private usedTwists = new Set<ChapaevTwistKind>();
  private forcedTwists = (process.env.CHAPAEV_TWISTS ?? "").split(",").map((x) => x.trim()).filter(Boolean);

  constructor(private ctx: GameContext<ChapaevPublic, Record<string, never>>) {}

  start() {
    const players = this.ctx.players();
    this.plan = chapaevPlan(players.length);
    this.order = players.map((p) => p.id);
    // Випадкова розсадка
    for (let i = this.order.length - 1; i > 0; i--) {
      const j = Math.floor(this.ctx.random() * (i + 1));
      [this.order[i], this.order[j]] = [this.order[j], this.order[i]];
    }
    for (const id of this.order) {
      this.wins.set(id, 0);
      this.stats.set(id, { knocked: 0, lost: 0, bestShot: 0, roundWins: 0 });
      this.points.set(id, 0);
    }
    this.enter("intro", CHAPAEV_TIMING.intro, () => this.nextRound());
  }

  dispose() {
    this.cancelTimer?.();
  }

  onAction(playerId: string, raw: unknown) {
    const volley = this.phase === "volley" && !!this.volley;
    if ((!volley && (this.phase !== "aim" || playerId !== this.turn)) || !raw || typeof raw !== "object") return;
    const a = raw as { t?: unknown; disc?: unknown; dx?: unknown; dy?: unknown; power?: unknown };
    const disc = Number(a.disc);
    const d = this.discs[disc];
    if (!Number.isInteger(disc) || !d || !d.alive || d.owner !== playerId) return;
    let dx = Number(a.dx);
    let dy = Number(a.dy);
    const len = Math.hypot(dx, dy);
    if (!Number.isFinite(len) || len === 0) return;
    dx /= len;
    dy /= len;
    // «Задом наперед»: шашка летить протилежно до того, куди цілиться гравець
    if (this.twist?.kind === "mirror") {
      dx = -dx;
      dy = -dy;
    }
    const cap = this.twist?.kind === "weak" ? CHAPAEV_TWIST_FX.weak : 1;
    const power = Math.min(cap, Math.max(0, Number(a.power) || 0));
    if (volley) {
      // У залпі приціли таємні: на ТВ видно лише, хто вже зарядив
      if (a.t !== "shoot" || power < MIN_POWER || this.volley!.has(playerId)) return;
      this.volley!.set(playerId, { disc, dx, dy, power });
      this.publish();
      return this.checkVolley();
    }
    if (a.t === "aim") {
      this.aim = { disc, dx: round3(dx), dy: round3(dy), power: round3(power) };
      this.publish();
    } else if (a.t === "shoot" && power >= MIN_POWER) {
      this.shoot(disc, dx, dy, power);
    }
  }

  onConnectionChange(playerId: string) {
    if (this.phase === "volley") return this.checkVolley();
    const p = this.ctx.players().find((pl) => pl.id === playerId);
    if (p && !p.connected && this.phase === "aim" && this.turn === playerId) {
      this.enter("aim", CHAPAEV_TIMING.skipOffline, () => this.skipTurn());
    }
  }

  // ---------- Раунд ----------

  private nextRound() {
    this.roundNo++;
    const ids = this.order;
    const first = this.pickFirst();
    this.firstIdx = first;
    this.seats = ids.map((id, i) => ({
      id,
      color: i,
      home: this.plan.mode === "duo" ? (i === 0 ? Math.PI / 2 : -Math.PI / 2) : Math.PI / 2 + (2 * Math.PI * i) / ids.length,
      discs: this.plan.discs,
      place: null,
    }));
    this.discs = this.layout();
    this.outOrder = [];
    this.roundKnocks = new Map();
    this.shotsLeft = this.plan.shots;
    this.roundWinner = null;
    this.roundByShots = false;
    this.last = null;
    this.aim = null;
    this.twist = null;
    this.bonus = false;
    this.volley = null;
    this.volleyAt = process.env.CHAPAEV_VOLLEY === "off" ? Infinity : this.volleyStep;
    this.twistAt = new Set(planChapaevTwists(this.plan.shots, ids.length, this.ctx.random, this.forcedTwists.join(",")));
    this.turnIdx = first;
    // На заставці раунду вже видно, хто починає
    this.turn = this.seats[first].id;
    this.enter("roundIntro", CHAPAEV_TIMING.roundIntro, () => this.beginTurn(this.seats[first].id));
  }

  /**
   * Хто починає раунд. Перший раунд — випадково (розсадка вже перемішана).
   * Далі починає той, хто програв попередній раунд (найгірше місце); за рівності — наступний після того, хто починав.
   */
  private pickFirst(): number {
    const n = this.order.length;
    if (this.firstIdx < 0 || !this.seats.length) return 0;
    const worst = Math.max(...this.seats.map((s) => s.place ?? 1));
    for (let k = 1; k <= n; k++) {
      const i = (this.firstIdx + k) % n;
      if ((this.seats[i]?.place ?? 1) === worst) return i;
    }
    return (this.firstIdx + 1) % n;
  }

  /** Розстановка шашок */
  private layout(): ChapaevDisc[] {
    const S = BOARD.size;
    const cell = S / BOARD.cells;
    const out: ChapaevDisc[] = [];
    if (this.plan.mode === "duo") {
      // Класика: шашки на крайніх рядах, по центру
      const from = Math.floor((BOARD.cells - this.plan.discs) / 2);
      const cols = Array.from({ length: this.plan.discs }, (_, k) => from + k);
      for (const seat of this.seats) {
        const row = seat.home > 0 ? BOARD.cells - 1 : 0;
        for (const c of cols) out.push({ id: out.length, owner: seat.id, x: (c + 0.5) * cell, y: (row + 0.5) * cell, alive: true });
      }
      return out;
    }
    // Усі проти всіх: «гнізда» по колу, шашки — дугою
    const ring = S * 0.36;
    const gap = BOARD.discR * 2.4;
    for (const seat of this.seats) {
      const cx = S / 2 + Math.cos(seat.home) * ring;
      const cy = S / 2 + Math.sin(seat.home) * ring;
      const tx = -Math.sin(seat.home);
      const ty = Math.cos(seat.home);
      for (let k = 0; k < this.plan.discs; k++) {
        const off = (k - (this.plan.discs - 1) / 2) * gap;
        out.push({ id: out.length, owner: seat.id, x: Math.round(cx + tx * off), y: Math.round(cy + ty * off), alive: true });
      }
    }
    return out;
  }

  // ---------- «Залп» ----------

  private get volleyStep() {
    return this.plan.mode === "duo" ? CHAPAEV_VOLLEY.duoShots : this.order.length * CHAPAEV_VOLLEY.laps;
  }

  private startVolley() {
    this.volleyAt = this.plan.shots - this.shotsLeft + this.volleyStep;
    this.volley = new Map();
    this.turn = null;
    this.aim = null;
    this.twist = null;
    this.bonus = false;
    this.enter("volley", CHAPAEV_TIMING.volley, () => this.fireVolley());
  }

  /** Усі, хто на зв'язку й ще з шашками, зарядили — вогонь */
  private checkVolley() {
    const online = new Set(this.ctx.players().filter((p) => p.connected).map((p) => p.id));
    const waiting = this.seats.filter((s) => s.discs > 0 && online.has(s.id) && !this.volley!.has(s.id));
    if (waiting.length || !this.volley!.size) return;
    this.cancelTimer?.();
    this.cancelTimer = this.ctx.schedule(CHAPAEV_TIMING.skipOffline / 2, () => this.fireVolley());
  }

  private fireVolley() {
    const shots = [...(this.volley ?? [])];
    this.volley = null;
    this.shotsLeft--;
    if (!shots.length) return this.beginTurn(this.nextAlive());
    const launch = shots.map(([, s]) => ({ disc: s.disc, vx: s.dx * s.power * BOARD.maxSpeed, vy: s.dy * s.power * BOARD.maxSpeed }));
    const [first, ...also] = launch;
    const res = simulateShot(this.discs, first.disc, first.vx, first.vy, { also });
    this.shotNo++;
    this.ctx.stream({ shot: this.shotNo, step: TRACK_STEP, frames: res.frames, out: res.out, hits: res.hits } satisfies ChapaevTrack);
    const tally = new Map(shots.map(([id]) => [id, { id, knocked: 0, lost: 0, points: 0 }]));
    for (const i of res.fell) {
      const d = this.discs[i];
      d.alive = false;
      this.seats.find((s) => s.id === d.owner)!.discs--;
      const by = res.mover[i] >= 0 ? this.discs[res.mover[i]].owner : d.owner;
      const row = tally.get(by);
      if (!row) continue;
      if (by === d.owner) row.lost++;
      else row.knocked++;
    }
    this.settle(res.bodies);
    for (const row of tally.values()) {
      const st = this.stats.get(row.id)!;
      st.knocked += row.knocked;
      st.lost += row.lost;
      st.bestShot = Math.max(st.bestShot, row.knocked);
      this.roundKnocks.set(row.id, (this.roundKnocks.get(row.id) ?? 0) + row.knocked);
      row.points = row.knocked * CHAPAEV_POINTS.knock;
      if (row.points) this.award(row.id, row.points);
    }
    const volley = [...tally.values()].sort((a, b) => b.knocked - a.knocked);
    this.last = { by: "", disc: first.disc, knocked: volley.reduce((n, r) => n + r.knocked, 0), lost: 0, twist: null, eliminated: this.findEliminated(), points: 0, volley };
    this.enter("rolling", res.duration + 150, () => this.afterShot());
  }

  /** Шашки лишаються там, де зупинились */
  private settle(bodies: { x: number; y: number }[]) {
    for (const d of this.discs) {
      if (!d.alive) continue;
      d.x = Math.round(bodies[d.id].x);
      d.y = Math.round(bodies[d.id].y);
    }
  }

  private findEliminated(): string[] {
    const gone = new Set(this.outOrder.flat());
    const eliminated = this.seats.filter((s) => s.discs === 0 && !gone.has(s.id)).map((s) => s.id);
    if (eliminated.length) this.outOrder.push(eliminated);
    return eliminated;
  }

  /** Ставка залу на кожен удар: скільки шашок злетить */
  wager() {
    const by = this.phase === "aim" ? this.turn : this.last && !this.last.volley && this.last.disc >= 0 ? this.last.by : null;
    if (!by || !["aim", "rolling", "result"].includes(this.phase)) return null;
    const n = this.last?.knocked ?? 0;
    return {
      key: `chapaev-${this.roundNo}-${this.phase === "aim" ? this.shotNo + 1 : this.shotNo}`,
      title: `${this.ctx.players().find((p) => p.id === by)?.name ?? "?"}: скільки зіб'є?`,
      options: [
        { id: "0", label: "Мимо", emoji: "💨" },
        { id: "1", label: "Одну", emoji: "🎯" },
        { id: "2", label: "Дві й більше", emoji: "🔥" },
      ],
      bettors: this.seats.map((s) => s.id).filter((id) => id !== by),
      points: CHAPAEV_POINTS.bet,
      open: this.phase === "aim",
      timer: null,
      result: this.phase === "result" ? [String(Math.min(2, n))] : null,
    };
  }

  private beginTurn(id: string) {
    if (!this.bonus && this.plan.shots - this.shotsLeft >= this.volleyAt) return this.startVolley();
    this.turn = id;
    this.turnIdx = this.seats.findIndex((s) => s.id === id);
    this.aim = null;
    this.twist = null;
    const online = this.ctx.players().find((p) => p.id === id)?.connected ?? false;
    const taken = this.plan.shots - this.shotsLeft;
    if (online && this.twistAt.has(taken)) {
      this.twist = this.makeTwist(id);
      if (this.twist) return this.enter("twist", CHAPAEV_TIMING.twist, () => this.beginAim());
    }
    this.beginAim();
  }

  private beginAim() {
    const online = this.ctx.players().find((p) => p.id === this.turn)?.connected ?? false;
    this.enter("aim", online ? CHAPAEV_TIMING.aim : CHAPAEV_TIMING.skipOffline, () => this.skipTurn());
  }

  /** Обирає фішечку чи підлянку для того, хто б'є: лідерові — підлянку, решті — частіше фішечку */
  private makeTwist(player: string): ChapaevTwist | null {
    let kind: ChapaevTwistKind | undefined;
    if (this.forcedTwists.length) {
      const next = this.forcedTwists.shift()!;
      if (!TWIST_KINDS.includes(next as ChapaevTwistKind)) return null;
      kind = next as ChapaevTwistKind;
    } else {
      const max = Math.max(...this.points.values());
      const leader = max > 0 && this.points.get(player) === max;
      const pool = leader ? FOR_LEADER : FOR_OTHERS;
      const fresh = pool.filter((k) => !this.usedTwists.has(k));
      const from = fresh.length ? fresh : pool;
      kind = from[Math.floor(this.ctx.random() * from.length)];
    }
    this.usedTwists.add(kind);
    const twist: ChapaevTwist = { kind, player };
    if (kind === "wind") {
      const a = this.ctx.random() * Math.PI * 2;
      twist.wind = { x: round3(Math.cos(a)), y: round3(Math.sin(a)) };
    }
    if (kind === "target") {
      const victim = this.placeTarget(player);
      if (!victim) return null;
      twist.victim = victim;
    }
    return twist;
  }

  /** «Мішень»: шашку лідера (крім того, хто б'є) ставимо якомога ближче до центру */
  /** Западліст дзьобає шашку — та відскакує на сусіднє вільне місце (з дошки не скидає) */
  albatross(): AlbPlan | null {
    if (this.phase !== "aim" || !albHasTime(this.ctx, this.timer, 5000)) return null;
    const alive = this.discs.filter((d) => d.alive);
    const disc = alive[Math.floor(this.ctx.random() * alive.length)];
    if (!disc) return null;
    const m = BOARD.discR * 1.5;
    const free = (x: number, y: number) =>
      x > m && y > m && x < BOARD.size - m && y < BOARD.size - m && alive.every((d) => d === disc || Math.hypot(d.x - x, d.y - y) >= BOARD.discR * 2.4);
    let to: [number, number] | null = null;
    for (let k = 0; k < 30 && !to; k++) {
      const a = this.ctx.random() * Math.PI * 2;
      const d = BOARD.discR * (2.5 + this.ctx.random() * 2);
      const x = Math.round(disc.x + Math.cos(a) * d);
      const y = Math.round(disc.y + Math.sin(a) * d);
      if (free(x, y)) to = [x, y];
    }
    if (!to) return null;
    const round = this.roundNo;
    this.ctx.schedule(ALB_CONTACT_MS, () => {
      if (this.phase !== "aim" || this.roundNo !== round || !disc.alive) return;
      [disc.x, disc.y] = to;
      this.publish();
    });
    const who = this.ctx.players().find((p) => p.id === disc.owner)?.name ?? "Гравці";
    const S = BOARD.size + 2 * BOARD_PAD;
    return {
      kind: "peck",
      phone: null,
      el: "chapaev-board",
      at: [(disc.x + BOARD_PAD) / S, (disc.y + BOARD_PAD) / S],
      pecks: 1,
      say: `${who}, Западліст штовхає вашу шашку! Дошка вже не та, що була.`,
    };
  }

  private placeTarget(player: string): string | null {
    const others = this.seats.filter((s) => s.id !== player && s.discs > 0);
    if (!others.length) return null;
    const best = Math.max(...others.map((s) => this.points.get(s.id) ?? 0));
    const top = others.filter((s) => (this.points.get(s.id) ?? 0) === best);
    const victim = top[Math.floor(this.ctx.random() * top.length)].id;
    const own = this.discs.filter((d) => d.alive && d.owner === victim);
    const disc = own[Math.floor(this.ctx.random() * own.length)];
    const free = (x: number, y: number) => this.discs.every((d) => d === disc || !d.alive || Math.hypot(d.x - x, d.y - y) >= BOARD.discR * 2.4);
    const c = BOARD.size / 2;
    for (let r = 0; r <= 400; r += 20) {
      const steps = r === 0 ? 1 : 16;
      for (let k = 0; k < steps; k++) {
        const a = (2 * Math.PI * k) / steps;
        const x = Math.round(c + Math.cos(a) * r);
        const y = Math.round(c + Math.sin(a) * r);
        if (free(x, y)) {
          disc.x = x;
          disc.y = y;
          return victim;
        }
      }
    }
    return null;
  }

  /** Час вийшов або гравця нема — хід переходить далі */
  private skipTurn() {
    this.last = { by: this.turn!, disc: -1, knocked: 0, lost: 0, twist: this.twist?.kind ?? null, eliminated: [], points: 0, volley: null };
    this.shotsLeft--;
    this.afterShot();
  }

  private shoot(disc: number, dx: number, dy: number, power: number) {
    const by = this.turn!;
    const v = BOARD.maxSpeed * power;
    const tw = this.twist?.kind;
    const opts: ShotOptions = {};
    if (tw === "ice") opts.friction = CHAPAEV_TWIST_FX.ice;
    if (tw === "wind" && this.twist?.wind) opts.wind = { x: this.twist.wind.x * CHAPAEV_TWIST_FX.wind, y: this.twist.wind.y * CHAPAEV_TWIST_FX.wind };
    if (tw === "bomb") opts.bomb = true;
    const res = simulateShot(this.discs, disc, dx * v, dy * v, opts);
    this.shotNo++;
    this.shotsLeft--;
    const track: ChapaevTrack = { shot: this.shotNo, step: TRACK_STEP, frames: res.frames, out: res.out, hits: res.hits };
    if (res.boom) track.boom = res.boom;
    this.ctx.stream(track);

    // Підсумок удару
    let knocked = 0;
    let lost = 0;
    for (const i of res.fell) {
      const d = this.discs[i];
      d.alive = false;
      if (d.owner === by) lost++;
      else knocked++;
      this.seats.find((s) => s.id === d.owner)!.discs--;
    }
    this.settle(res.bodies);
    const st = this.stats.get(by)!;
    st.knocked += knocked;
    st.lost += lost;
    st.bestShot = Math.max(st.bestShot, knocked);
    this.roundKnocks.set(by, (this.roundKnocks.get(by) ?? 0) + knocked);
    const points = knocked * CHAPAEV_POINTS.knock * (tw === "golden" ? CHAPAEV_TWIST_FX.golden : 1);
    if (points) this.award(by, points);

    const eliminated = this.findEliminated();
    this.last = { by, disc, knocked, lost, twist: tw ?? null, eliminated, points, volley: null };

    // Поки шашки котяться, на ТВ іде траєкторія; потім — підсумок. Хід завжди переходить далі.
    this.aim = null;
    this.enter("rolling", res.duration + 150, () => this.afterShot());
  }

  private award(id: string, pts: number) {
    this.points.set(id, (this.points.get(id) ?? 0) + pts);
    this.ctx.addScore(id, pts);
  }

  private afterShot() {
    const alive = this.seats.filter((s) => s.discs > 0);
    if (alive.length <= 1) return this.endRound(alive[0]?.id ?? null, false);
    if (this.shotsLeft <= 0) {
      // Удари скінчились: перемагає той, у кого більше шашок; за рівності — хто більше збив
      const score = (id: string) => this.seats.find((s) => s.id === id)!.discs * 1000 + (this.roundKnocks.get(id) ?? 0);
      const max = Math.max(...alive.map((s) => score(s.id)));
      const top = alive.filter((s) => score(s.id) === max);
      return this.endRound(top.length === 1 ? top[0].id : null, true);
    }
    // «Друге дихання»: хто після свого удару відстає від лідера на 2+ шашки, б'є ще раз (не більше одного зайвого поспіль)
    const by = this.last?.by;
    const shooter = this.seats.find((s) => s.id === by);
    const lead = Math.max(0, ...alive.filter((s) => s.id !== by).map((s) => s.discs));
    const comeback =
      !this.bonus && !!this.last && this.last.disc >= 0 && !!shooter && shooter.discs > 0 && lead - shooter.discs >= CHAPAEV_COMEBACK_GAP;
    this.bonus = comeback;
    const next = comeback ? shooter!.id : this.nextAlive();
    if (this.last && this.last.disc >= 0) {
      this.enter("result", CHAPAEV_TIMING.result, () => this.beginTurn(next));
    } else {
      this.beginTurn(next);
    }
  }

  private nextAlive() {
    const n = this.seats.length;
    for (let k = 1; k <= n; k++) {
      const s = this.seats[(this.turnIdx + k) % n];
      if (s.discs > 0) return s.id;
    }
    return this.seats[this.turnIdx].id;
  }

  private endRound(winner: string | null, byShots: boolean) {
    this.roundWinner = winner;
    this.roundByShots = byShots;
    this.turn = null;
    this.aim = null;
    this.twist = null;
    // Місця: переможець, далі — хто вибув пізніше
    const ranking: string[][] = [];
    const alive = this.seats.filter((s) => s.discs > 0).sort((a, b) => b.discs - a.discs);
    if (winner) ranking.push([winner]);
    const rest = alive.filter((s) => s.id !== winner);
    const groups = new Map<number, string[]>();
    for (const s of rest) groups.set(s.discs, [...(groups.get(s.discs) ?? []), s.id]);
    for (const k of [...groups.keys()].sort((a, b) => b - a)) ranking.push(groups.get(k)!);
    for (const g of [...this.outOrder].reverse()) ranking.push(g);
    let place = 1;
    for (const g of ranking) {
      for (const id of g) this.seats.find((s) => s.id === id)!.place = place;
      place += g.length;
    }
    if (winner) {
      this.wins.set(winner, (this.wins.get(winner) ?? 0) + 1);
      this.stats.get(winner)!.roundWins++;
      this.award(winner, CHAPAEV_POINTS.roundWin);
    }
    if (this.plan.mode === "ffa") {
      for (const s of this.seats) if (s.place === 2) this.award(s.id, CHAPAEV_POINTS.second);
    }
    const decided = [...this.wins.values()].some((w) => w >= this.plan.winsNeeded);
    const last = decided || this.roundNo >= this.plan.rounds;
    this.enter("roundEnd", CHAPAEV_TIMING.roundEnd, () => (last ? this.finish() : this.nextRound()));
  }

  private finish() {
    this.awards = this.computeAwards();
    this.turn = null;
    this.enter("final", null);
  }

  private computeAwards(): ChapaevAward[] {
    const best = (key: keyof ChapaevStats, min: number) => {
      let top: [string, number] | null = null;
      for (const [id, s] of this.stats) if (s[key] >= min && (!top || s[key] > top[1])) top = [id, s[key]];
      return top;
    };
    const out: ChapaevAward[] = [];
    const sniper = best("knocked", 2);
    if (sniper) out.push({ id: "sniper", emoji: "🎯", title: "Снайпер", playerId: sniper[0], text: `збито шашок: ${sniper[1]}` });
    const combo = best("bestShot", 2);
    if (combo) out.push({ id: "combo", emoji: "💥", title: "Дуплет", playerId: combo[0], text: `${combo[1]} шашки одним ударом` });
    const kamikaze = best("lost", 2);
    if (kamikaze) out.push({ id: "kamikaze", emoji: "🪂", title: "Камікадзе", playerId: kamikaze[0], text: `власних шашок за бортом: ${kamikaze[1]}` });
    return out;
  }

  // ---------- Службове ----------

  private enter(phase: ChapaevPhase, ms: number | null, then?: () => void) {
    this.cancelTimer?.();
    this.cancelTimer = null;
    this.phase = phase;
    const now = this.ctx.now();
    this.timer = ms === null ? null : { endsAt: now + ms, duration: ms };
    if (ms !== null && then) this.cancelTimer = this.ctx.schedule(ms, then);
    this.publish();
  }

  private publish() {
    this.ctx.setPublic({
      phase: this.phase,
      serverNow: this.ctx.now(),
      timer: this.timer,
      round: this.roundNo
        ? {
            number: this.roundNo,
            total: this.plan.rounds,
            mode: this.plan.mode,
            shotsLeft: this.shotsLeft,
          }
        : null,
      seats: this.seats.map((s) => ({ ...s })),
      discs: this.discs.map((d) => ({ ...d })),
      turn: this.turn,
      bonus: this.bonus && this.turn !== null,
      shot: this.shotNo,
      volley: this.phase === "volley" && this.volley ? [...this.volley.keys()] : null,
      aim: this.aim,
      last: this.last,
      twist: this.twist,
      roundWinner: this.roundWinner,
      roundByShots: this.roundByShots,
      wins: Object.fromEntries(this.wins),
      stats: Object.fromEntries(this.stats),
      awards: this.awards,
    });
  }
}

const round3 = (n: number) => Math.round(n * 1000) / 1000;

export const chapaevGame: GameDefinition = {
  info: getGame("chapaev")!,
  create: (ctx) => new ChapaevGame(ctx),
};
