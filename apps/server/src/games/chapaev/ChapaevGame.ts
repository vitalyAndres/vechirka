import {
  ALB_CONTACT_MS,
  BOARD,
  BOARD_PAD,
  CHAPAEV_ARENAS,
  CHAPAEV_BALL,
  CHAPAEV_COMEBACK_GAP,
  CHAPAEV_FX,
  CHAPAEV_LAST_SHOTS,
  CHAPAEV_MAX_RING,
  CHAPAEV_POINTS,
  CHAPAEV_TEAMS,
  boardBounds,
  chapaevCannon,
  chapaevSeatOf,
  chapaevTeam,
  discMass,
  discRadius,
  discSpeed,
  getChapaevArena,
  getGame,
  type AlbPlan,
  type ChapaevAim,
  type ChapaevArena,
  type ChapaevAward,
  type ChapaevDisc,
  type ChapaevDiscKind,
  type ChapaevMode,
  type ChapaevPhase,
  type ChapaevPickup,
  type ChapaevPickupKind,
  type ChapaevPublic,
  type ChapaevSeat,
  type ChapaevShotResult,
  type ChapaevShotRow,
  type ChapaevStats,
  type ChapaevTrack,
} from "@vechirka/shared";
import type { GameContext, GameDefinition, GameInstance } from "../types.ts";
import { albHasTime } from "../albatross.ts";
import { shuffle } from "../util.ts";
import { TRACK_STEP, simulateVolley, type Body, type Launch } from "./physics.ts";

export const CHAPAEV_TIMING = {
  intro: 9000,
  roundIntro: 5000,
  /** Спільний приціл; перший у раунді — довший, щоб роздивитись дошку */
  aim: 16000,
  firstAim: 22000,
  /** Удар у режимі «По черзі» */
  turn: 25000,
  /** Усі готові — ще мить, і вогонь */
  allReady: 700,
  /** Готові всі, хто на дошці, а канонір ще цілиться */
  gunners: 4000,
  result: 2200,
  crumble: 1900,
  roundEnd: 6000,
  skipOffline: 1500,
};

const speed = Number(process.env.GAME_SPEED) || 1;
if (speed !== 1) for (const k of Object.keys(CHAPAEV_TIMING) as (keyof typeof CHAPAEV_TIMING)[]) CHAPAEV_TIMING[k] /= speed;

/** Скільки кадрів крутиться карусель */
const SPIN_FRAMES = 26;
/** Мінімальна сила, щоб удар не був «нульовим» */
const MIN_POWER = 0.06;

/** Скільки шашок, раундів і коли сиплеться дошка */
export function chapaevPlan(players: number, mode: ChapaevMode = "all", short = false) {
  if (mode === "classic") {
    const duo = players !== 3;
    return {
      duo,
      discs: duo ? 8 : 6,
      /** Воюють до перемог, а не до раундів; стеля — на випадок нічиїх */
      rounds: duo ? 7 : 5,
      winsNeeded: duo ? 3 : 2,
      crackFirst: Infinity,
      crackEvery: Infinity,
      /** Стільки ударів на раунд — далі рахуємо, у кого більше шашок */
      limit: duo ? 40 : 45,
      /** Найбільше ударів поспіль. Без стелі влучна рука вибивала всіх, перш ніж суперник ударить хоч раз */
      series: duo ? 3 : 2,
    };
  }
  const duo = players <= 2;
  const turns = mode === "turns";
  return {
    duo,
    discs: duo ? 8 : players <= 4 ? 6 : players <= 6 ? 5 : 4,
    rounds: short ? (duo ? 3 : 2) : turns ? (players <= 5 ? 3 : 2) : duo || players <= 4 ? 5 : 4,
    winsNeeded: duo ? (short || turns ? 2 : 3) : Infinity,
    /** Після якого удару обсипається перший ряд і через скільки ударів — наступні */
    crackFirst: turns ? players * 3 + (duo ? 4 : 0) : 3,
    crackEvery: turns ? players * 2 + (duo ? 2 : 0) : 2,
    limit: Infinity,
    series: 1,
  };
}

/** Склад війська: командир — у задньому ряду (парні місця), кіннота — у передньому */
function army(n: number): ChapaevDiscKind[] {
  const kinds: ChapaevDiscKind[] = Array.from({ length: n }, () => "plain");
  kinds[n <= 4 ? 2 : Math.floor(n / 4) * 2] = "captain";
  kinds[1] = "rider";
  if (n >= 6) kinds[5] = "rider";
  return kinds;
}

const EASY = ["yard", "stumps", "fort"];

/** Дошки на гру: перша — проста, решта — без повторів. CHAPAEV_ARENAS=well,rink — примусово (для перевірок) */
export function pickArenas(rounds: number, random: () => number, forced = process.env.CHAPAEV_ARENAS): ChapaevArena[] {
  if (forced) {
    const ids = forced.split(",").map((x) => x.trim());
    return Array.from({ length: rounds }, (_, i) => getChapaevArena(ids[i % ids.length]));
  }
  const first = shuffle(CHAPAEV_ARENAS.filter((a) => EASY.includes(a.id)), random)[0];
  const rest = shuffle(CHAPAEV_ARENAS.filter((a) => a !== first), random);
  return [first, ...rest].slice(0, rounds);
}

export class ChapaevGame implements GameInstance {
  readonly publicOnly = true;
  private phase: ChapaevPhase = "intro";
  private timer: { endsAt: number; duration: number } | null = null;
  private cancelTimer: (() => void) | null = null;

  private mode: ChapaevMode = "all";
  private plan = chapaevPlan(2);
  private order: string[] = [];
  /** Війська: гравець сам за себе або команда («Класика», 4+) */
  private sides: { id: string; color: number; crew: string[] }[] = [];
  /** «Класика»: на скільки рядів просунулось військо й чия черга бити в команді */
  private ranks = new Map<string, number>();
  private crewIdx = new Map<string, number>();
  /** «Класика»: бали за гру без ставок — щоб переможець війни був першим */
  private earned = new Map<string, number>();
  private champion: ChapaevPublic["champion"] = null;
  private arenas: ChapaevArena[] = [];
  private roundNo = 0;
  private seats: ChapaevSeat[] = [];
  private discs: ChapaevDisc[] = [];
  private pickups: ChapaevPickup[] = [];
  private pickupId = 0;
  private ring = 0;
  private wind: { x: number; y: number } | null = null;
  private spin = 0;
  /** Скільки ударів минуло в раунді й після якого обсиплеться наступний ряд */
  private shotsInRound = 0;
  private crackAt = 0;
  private turnIdx = 0;
  private turn: string | null = null;
  /** Хто почав попередній раунд (індекс місця) */
  private firstIdx = -1;
  /** Поточний удар — «Друге дихання» (додатковий удар поспіль) */
  private bonus = false;
  private streak = 1;
  private shotNo = 0;
  private aims = new Map<string, ChapaevAim>();
  private ready = new Set<string>();
  private last: ChapaevShotResult | null = null;
  private crumbled: string[] = [];
  private roundWinner: string | null = null;
  private wins = new Map<string, number>();
  private stats = new Map<string, ChapaevStats>();
  private awards: ChapaevAward[] = [];
  /** Порядок вибування в раунді (для місць) */
  private outOrder: string[][] = [];
  /** Збито шашок за раунд — розсуджує, коли порівну */
  private roundKnocks = new Map<string, number>();

  constructor(private ctx: GameContext<ChapaevPublic, Record<string, never>>) {}

  start() {
    const players = this.ctx.players();
    this.mode = this.ctx.mode === "turns" || this.ctx.mode === "classic" ? this.ctx.mode : "all";
    this.plan = chapaevPlan(players.length, this.mode, this.ctx.mode === "short");
    this.arenas = this.classic ? Array.from({ length: this.plan.rounds }, () => getChapaevArena("yard")) : pickArenas(this.plan.rounds, this.ctx.random);
    this.order = shuffle(players.map((p) => p.id), this.ctx.random);
    this.sides =
      this.classic && this.order.length > 3
        ? CHAPAEV_TEAMS.map((t, k) => ({ id: t.id, color: t.color, crew: this.order.filter((_, i) => i % 2 === k) }))
        : this.order.map((id, i) => ({ id, color: i, crew: [id] }));
    for (const s of this.sides) this.wins.set(s.id, 0);
    if (this.classic) this.seats = this.makeSeats();
    for (const id of this.order) {
      this.stats.set(id, { knocked: 0, lost: 0, bestShot: 0, roundWins: 0, captains: 0, cannon: 0 });
    }
    this.enter("intro", CHAPAEV_TIMING.intro, () => this.nextRound());
  }

  dispose() {
    this.cancelTimer?.();
  }

  // ---------- Дії з телефонів ----------

  onAction(playerId: string, raw: unknown) {
    if (this.phase !== "aim" || !raw || typeof raw !== "object" || this.ready.has(playerId)) return;
    if (this.turn && playerId !== this.turn) return;
    const seat = chapaevSeatOf(this.seats, playerId);
    if (!seat) return;
    const a = raw as { t?: unknown; disc?: unknown; dx?: unknown; dy?: unknown; power?: unknown };
    if (a.t !== "aim" && a.t !== "shoot") return;
    const disc = Number(a.disc);
    if (seat.discs === 0) {
      if (disc !== -1) return;
    } else {
      const d = this.discs[disc];
      if (!Number.isInteger(disc) || !d?.alive || d.owner !== seat.id) return;
    }
    const x = Number(a.dx);
    const y = Number(a.dy);
    const len = Math.hypot(x, y);
    if (!Number.isFinite(len) || len === 0) return;
    const power = round3(Math.min(1, Math.max(0, Number(a.power) || 0)));
    if (a.t === "shoot" && power < MIN_POWER) return;
    this.aims.set(playerId, { disc, dx: round3(x / len), dy: round3(y / len), power });
    if (a.t === "aim") return this.publish();
    if (this.turn) return this.fire();
    this.ready.add(playerId);
    this.publish();
    this.checkReady();
  }

  onConnectionChange(playerId: string) {
    if (this.phase !== "aim") return;
    if (!this.turn) return this.checkReady();
    if (this.turn === playerId && !this.online(playerId)) this.startAim(CHAPAEV_TIMING.skipOffline);
  }

  /** Усі, хто на зв'язку, готові — вогонь, не чекаючи таймера; вибулим з гарматами лишаємо ще кілька секунд */
  private checkReady() {
    if (!this.ready.size) return;
    const waiting = this.seats.filter((s) => this.online(s.id) && !this.ready.has(s.id));
    if (waiting.some((s) => s.discs > 0)) return;
    const ms = waiting.length ? CHAPAEV_TIMING.gunners : CHAPAEV_TIMING.allReady;
    if (this.timer!.endsAt - this.ctx.now() > ms) this.startAim(ms);
  }

  private online(id: string) {
    return this.ctx.players().find((p) => p.id === id)?.connected ?? false;
  }

  private get classic() {
    return this.mode === "classic";
  }

  /** Війська б'ють по одному, а не залпом */
  private get byTurns() {
    return this.mode !== "all";
  }

  private seat(id: string) {
    return this.seats.find((s) => s.id === id);
  }

  private get arena() {
    return this.arenas[this.roundNo - 1] ?? CHAPAEV_ARENAS[0];
  }

  // ---------- Раунд ----------

  private nextRound() {
    this.roundNo++;
    this.firstIdx = this.pickFirst();
    this.turnIdx = this.firstIdx;
    this.seats = this.makeSeats();
    this.discs = this.layout();
    this.pickups = [];
    this.ring = 0;
    this.spin = 0;
    this.wind = null;
    this.shotsInRound = 0;
    this.crackAt = this.plan.crackFirst;
    this.outOrder = [];
    this.roundKnocks.clear();
    this.roundWinner = null;
    this.last = null;
    this.crumbled = [];
    this.bonus = false;
    this.streak = 1;
    this.aims.clear();
    this.ready.clear();
    // На заставці раунду «По черзі» вже видно, хто починає
    this.turn = this.byTurns ? this.shooter() : null;
    this.enter("roundIntro", CHAPAEV_TIMING.roundIntro, () => this.beginAim());
  }

  private makeSeats(): ChapaevSeat[] {
    const n = this.sides.length;
    return this.sides.map((s, i) => ({ ...s, rank: this.ranks.get(s.id) ?? 0, home: Math.PI / 2 + (2 * Math.PI * i) / n, discs: this.plan.discs, place: null }));
  }

  /** Хто б'є за військо, чия черга: у команді — по колу, без тих, хто не на зв'язку */
  private shooter(): string {
    const { id, crew } = this.seats[this.turnIdx];
    const from = this.crewIdx.get(id) ?? 0;
    for (let k = 0; k < crew.length; k++) if (this.online(crew[(from + k) % crew.length])) return crew[(from + k) % crew.length];
    return crew[from % crew.length];
  }

  /** «По черзі» й «Класика»: перший раунд починає жереб, далі — той, хто посів останнє місце; за рівності — наступний по колу */
  private pickFirst(): number {
    const n = this.sides.length;
    if (this.firstIdx < 0) return 0;
    const worst = Math.max(...this.seats.map((s) => s.place ?? 1));
    for (let k = 1; k <= n; k++) {
      const i = (this.firstIdx + k) % n;
      if ((this.seats[i].place ?? 1) === worst) return i;
    }
    return (this.firstIdx + 1) % n;
  }

  /** Розстановка шаховим порядком у два ряди: удвох — навпроти, компанією — дугами по колу */
  private layout(): ChapaevDisc[] {
    if (this.classic) return this.classicLayout();
    const c = BOARD.size / 2;
    const kinds = army(this.plan.discs);
    const out: ChapaevDisc[] = [];
    const step = Math.min(0.17, ((2 * Math.PI) / (this.seats.length * this.plan.discs)) * 0.985);
    for (const seat of this.seats) {
      kinds.forEach((kind, k) => {
        const off = k - (kinds.length - 1) / 2;
        const back = k % 2 === 0;
        const side = Math.sign(Math.sin(seat.home));
        const a = seat.home + off * step;
        const r = back ? 360 : 262;
        const [x, y] = this.plan.duo ? [c + off * 88 * side, c + side * (back ? 340 : 245)] : [c + Math.cos(a) * r, c + Math.sin(a) * r];
        out.push({ id: out.length, owner: seat.id, x: Math.round(x), y: Math.round(y), alive: true, kind, armor: false, bomb: false });
      });
    }
    return out;
  }

  /** «Класика»: рівний ряд по центрах клітинок; утрьох — ряд навпроти свого боку. Переможці минулих раундів стоять ближче */
  private classicLayout(): ChapaevDisc[] {
    const c = BOARD.size / 2;
    const cell = BOARD.size / BOARD.cells;
    const out: ChapaevDisc[] = [];
    for (const seat of this.seats)
      for (let k = 0; k < this.plan.discs; k++) {
        const off = (k - (this.plan.discs - 1) / 2) * (this.plan.duo ? cell : 88);
        const r = this.plan.duo ? c - cell * (seat.rank + 0.5) : 360 - 75 * seat.rank;
        const [cos, sin] = [Math.cos(seat.home), Math.sin(seat.home)];
        out.push({ id: out.length, owner: seat.id, x: Math.round(c + cos * r + sin * off), y: Math.round(c + sin * r - cos * off), alive: true, kind: "plain", armor: false, bomb: false });
      }
    return out;
  }

  // ---------- Приціл ----------

  private beginAim() {
    this.aims.clear();
    this.ready.clear();
    this.crumbled = [];
    // Хто влучив у «Класиці», б'є ще — навіть якщо в команді вже чекає наступний
    if (this.byTurns && !(this.classic && this.bonus)) this.turn = this.shooter();
    if (this.arena.wind) {
      const a = this.ctx.random() * Math.PI * 2;
      this.wind = { x: round3(Math.cos(a)), y: round3(Math.sin(a)) };
    }
    if (!this.classic) this.dropPickup();
    if (this.turn) this.startAim(this.online(this.turn) ? CHAPAEV_TIMING.turn : CHAPAEV_TIMING.skipOffline);
    else this.startAim(this.shotsInRound === 0 ? CHAPAEV_TIMING.firstAim : CHAPAEV_TIMING.aim);
  }

  private startAim(ms: number) {
    this.enter("aim", ms, () => this.fire());
  }

  /** Нова знахідка — час від часу, подалі від шашок і проваль */
  private dropPickup() {
    const limit = this.seats.length > 4 ? 3 : 2;
    if (this.shotsInRound === 0 || this.pickups.length >= limit || this.ctx.random() > (this.mode === "turns" ? 0.4 : 0.8)) return;
    const fallen = this.discs.some((d) => !d.alive);
    const kinds: ChapaevPickupKind[] = ["bomb", "bomb", "armor", "gold", ...(fallen ? (["medkit", "medkit"] as const) : [])];
    const kind = kinds[Math.floor(this.ctx.random() * kinds.length)];
    const at = this.freeSpot(115, () => {
      const { min, max } = boardBounds(this.ring);
      const m = 70;
      return { x: min + m + this.ctx.random() * (max - min - 2 * m), y: min + m + this.ctx.random() * (max - min - 2 * m) };
    });
    if (at) this.pickups.push({ id: this.pickupId++, kind, ...at });
  }

  /** Вільне місце: не ближче `gap` до шашок, знахідок, проваль і пеньків */
  private freeSpot(gap: number, next: (k: number) => { x: number; y: number }, except?: ChapaevDisc) {
    const { min, max } = boardBounds(this.ring);
    for (let k = 0; k < 60; k++) {
      const p = next(k);
      const x = Math.round(p.x);
      const y = Math.round(p.y);
      if (x < min + 50 || x > max - 50 || y < min + 50 || y > max - 50) continue;
      const far = (o: { x: number; y: number }, d: number) => Math.hypot(o.x - x, o.y - y) >= d;
      if (!this.discs.every((d) => d === except || !d.alive || far(d, gap))) continue;
      if (!this.pickups.every((o) => far(o, gap))) continue;
      if (![...this.arena.holes, ...this.arena.pegs].every((o) => far(o, o.r + 45))) continue;
      return { x, y };
    }
    return null;
  }

  /** Ставка залу на удар: скільки шашок злетить. У класичному двобої ставок немає — там кожен удар твій або по тобі */
  wager() {
    if (!this.byTurns || (this.classic && this.order.length < 3)) return null;
    const by = this.phase === "aim" ? this.turn : this.phase === "rolling" || this.phase === "result" ? this.last?.by : null;
    if (!by) return null;
    const n = this.last?.rows.find((r) => r.id === by)?.knocked ?? 0;
    return {
      key: `chapaev-${this.roundNo}-${this.phase === "aim" ? this.shotNo + 1 : this.shotNo}`,
      title: `${this.ctx.players().find((p) => p.id === by)?.name ?? "?"}: скільки зіб'є?`,
      options: [
        { id: "0", label: "Мимо", emoji: "💨" },
        { id: "1", label: "Одну", emoji: "🎯" },
        { id: "2", label: "Дві й більше", emoji: "🔥" },
      ],
      bettors: this.order.filter((id) => id !== by),
      points: this.classic ? CHAPAEV_POINTS.classicBet : CHAPAEV_POINTS.bet,
      open: this.phase === "aim",
      timer: null,
      result: this.phase === "result" ? [String(Math.min(2, n))] : null,
    };
  }

  /** Западліст дзьобає шашку — та відскакує на сусіднє вільне місце (з дошки не скидає) */
  albatross(): AlbPlan | null {
    if (this.phase !== "aim" || !albHasTime(this.ctx, this.timer, 5000)) return null;
    const alive = this.discs.filter((d) => d.alive);
    const disc = alive[Math.floor(this.ctx.random() * alive.length)];
    if (!disc) return null;
    const to = this.freeSpot(
      BOARD.discR * 2.4,
      () => {
        const a = this.ctx.random() * Math.PI * 2;
        const d = BOARD.discR * (2.5 + this.ctx.random() * 2);
        return { x: disc.x + Math.cos(a) * d, y: disc.y + Math.sin(a) * d };
      },
      disc,
    );
    if (!to) return null;
    const shot = this.shotNo;
    this.ctx.schedule(ALB_CONTACT_MS, () => {
      if (this.phase !== "aim" || this.shotNo !== shot || !disc.alive) return;
      disc.x = to.x;
      disc.y = to.y;
      this.publish();
    });
    const who = chapaevTeam(disc.owner)?.title ?? this.ctx.players().find((p) => p.id === disc.owner)?.name ?? "Гравці";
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

  // ---------- Удар ----------

  /** Б'ють усі, хто встиг прицілитись: і ті, хто натис «Готово», і ті, в кого просто вийшов час */
  private fire() {
    const shots = [...this.aims].filter(([id, a]) => a.power >= MIN_POWER && (a.disc < 0 ? chapaevSeatOf(this.seats, id)?.discs === 0 : this.discs[a.disc]?.alive));
    this.shotsInRound++;
    const by = this.turn;
    this.aims.clear();
    this.ready.clear();
    if (!shots.length) {
      this.last = null;
      return this.afterShot(false);
    }
    const n = this.discs.length;
    const bodies: Body[] = this.discs.map((d) => ({ x: d.x, y: d.y, r: discRadius(d), m: discMass(d), alive: d.alive, bomb: d.bomb }));
    const launches: Launch[] = [];
    const balls: string[] = [];
    for (const [id, a] of shots) {
      let speed: number = CHAPAEV_BALL.speed;
      let body = a.disc;
      if (body < 0) {
        body = n + balls.length;
        balls.push(id);
        bodies.push({ ...chapaevCannon(this.seat(id)!.home, this.ring), r: CHAPAEV_BALL.r, m: CHAPAEV_BALL.m, alive: true });
      } else speed = discSpeed(this.discs[body]);
      launches.push({ body, vx: a.dx * a.power * speed, vy: a.dy * a.power * speed });
    }
    const res = simulateVolley(bodies, launches, { arena: this.arena, ring: this.ring, wind: this.wind, pickups: this.pickups, ballsFrom: n });
    this.shotNo++;
    const track: ChapaevTrack = {
      shot: this.shotNo,
      step: TRACK_STEP,
      frames: res.frames,
      out: res.out,
      hits: res.hits,
      booms: res.booms,
      pickups: this.pickups,
      taken: res.taken.map((t) => [t.frame, t.id]),
      falls: [],
      balls,
    };

    // Хто кого збив
    const rows = new Map<string, ChapaevShotRow>(shots.map(([id, a]) => [id, { id, knocked: 0, lost: 0, captains: 0, points: 0, cannon: a.disc < 0 }]));
    /** Хто бив шашками цього війська */
    const shooterOf = new Map(shots.map(([id]) => [chapaevSeatOf(this.seats, id)!.id, id]));
    const ownerOf = (body: number) => (body < n ? (shooterOf.get(this.discs[body].owner) ?? "") : balls[body - n]);
    const seatsBefore = this.seats.map((s) => ({ ...s }));
    for (const i of res.fell) {
      if (i >= n) continue;
      const d = this.discs[i];
      d.alive = false;
      this.seat(d.owner)!.discs--;
      const row = rows.get(res.mover[i] >= 0 ? ownerOf(res.mover[i]) : (shooterOf.get(d.owner) ?? ""));
      if (!row || row.id === shooterOf.get(d.owner)) {
        if (row) row.lost++;
        track.falls.push([i, "", 0]);
        continue;
      }
      const points = (d.kind === "captain" ? CHAPAEV_POINTS.captain : CHAPAEV_POINTS.knock) + (row.cannon ? CHAPAEV_POINTS.cannon : 0);
      row.knocked++;
      row.points += points;
      if (d.kind === "captain") row.captains++;
      track.falls.push([i, row.id, points]);
    }
    for (const r of rows.values()) r.points += Math.max(0, r.knocked - 1) * CHAPAEV_POINTS.combo;
    for (const d of this.discs) {
      if (d.alive) {
        d.x = Math.round(res.bodies[d.id].x);
        d.y = Math.round(res.bodies[d.id].y);
      }
      if (res.exploded.includes(d.id)) d.bomb = false;
    }
    this.pickups = this.pickups.filter((p) => !res.taken.some((t) => t.id === p.id));
    if (this.arena.spin) this.turnCarousel(track);
    this.ctx.stream(track);

    this.last = { by, rows: [...rows.values()].sort((a, b) => b.points - a.points || b.knocked - a.knocked), knocked: 0, eliminated: [], taken: [] };
    this.last.knocked = this.last.rows.reduce((s, r) => s + r.knocked, 0);
    const taken = res.taken.map((t) => ({ disc: this.discs[t.body], kind: track.pickups.find((p) => p.id === t.id)!.kind }));

    // Поки шашки котяться, табло ще старе — щоб не видавати результат завчасно
    const after = this.seats;
    this.seats = seatsBefore;
    this.enter("rolling", track.frames.length * TRACK_STEP + 250, () => {
      this.seats = after;
      this.settle(taken);
    });
  }

  /** Удар докотився: бали, знахідки, вибулі */
  private settle(taken: { disc: ChapaevDisc; kind: ChapaevPickupKind }[]) {
    const last = this.last!;
    for (const r of last.rows) {
      const st = this.stats.get(r.id)!;
      st.knocked += r.knocked;
      st.lost += r.lost;
      const army = chapaevSeatOf(this.seats, r.id)!.id;
      this.roundKnocks.set(army, (this.roundKnocks.get(army) ?? 0) + r.knocked);
      st.captains += r.captains;
      if (r.cannon) st.cannon += r.knocked;
      st.bestShot = Math.max(st.bestShot, r.knocked);
      if (r.points) this.award(r.id, r.points);
    }
    for (const { disc, kind } of taken) {
      // Бомба й броня зникають разом із шашкою, що не втрималась
      if (!disc.alive && (kind === "bomb" || kind === "armor")) continue;
      last.taken.push({ id: disc.owner, kind });
      if (kind === "bomb") disc.bomb = true;
      else if (kind === "armor") disc.armor = true;
      else if (kind === "gold") this.ctx.addScore(disc.owner, CHAPAEV_POINTS.gold);
      else if (!this.reinforce(disc.owner)) this.ctx.addScore(disc.owner, CHAPAEV_POINTS.medkit);
    }
    last.eliminated = this.findEliminated();
    this.afterShot(true);
  }

  /** «Підкріплення»: збита шашка стає поближче до дому */
  private reinforce(owner: string): boolean {
    const disc = this.discs.find((d) => d.owner === owner && !d.alive);
    const seat = this.seat(owner)!;
    if (!disc) return false;
    const at = this.freeSpot(90, (k) => {
      const r = 330 - this.ring * 90 - Math.floor(k / 12) * 45;
      const a = seat.home + ((k % 12) - 5.5) * 0.12;
      return { x: BOARD.size / 2 + Math.cos(a) * r, y: BOARD.size / 2 + Math.sin(a) * r };
    });
    if (!at) return false;
    Object.assign(disc, at, { alive: true, armor: false, bomb: false });
    seat.discs++;
    return true;
  }

  /** «Карусель»: круг повертається з усім, що на ньому стоїть; рух дописуємо до траєкторії */
  private turnCarousel(track: ChapaevTrack) {
    const c = BOARD.size / 2;
    const on = (o: { x: number; y: number }) => Math.hypot(o.x - c, o.y - c) < this.arena.spin;
    const from = track.frames.at(-1)!;
    const riders = this.discs.filter((d) => d.alive && on(d));
    const start = riders.map((d) => ({ x: d.x, y: d.y }));
    const turned = (o: { x: number; y: number }, a: number) => ({
      x: c + (o.x - c) * Math.cos(a) - (o.y - c) * Math.sin(a),
      y: c + (o.x - c) * Math.sin(a) + (o.y - c) * Math.cos(a),
    });
    riders.forEach((d, i) => Object.assign(d, turned(start[i], CHAPAEV_FX.spin)));
    this.separate();
    track.spinFrom = track.frames.length - 1;
    for (let k = 1; k <= SPIN_FRAMES; k++) {
      const t = k / SPIN_FRAMES;
      const ease = t * t * (3 - 2 * t);
      const row = [...from];
      this.discs.forEach((d) => {
        if (!d.alive) return;
        const i = riders.indexOf(d);
        // Останнє розсування (щоб шашки не накладались) розмазуємо на весь поворот
        const end = i < 0 ? { x: from[d.id * 2], y: from[d.id * 2 + 1] } : turned(start[i], CHAPAEV_FX.spin);
        const now = i < 0 ? end : turned(start[i], CHAPAEV_FX.spin * ease);
        row[d.id * 2] = Math.round(now.x + (d.x - end.x) * ease);
        row[d.id * 2 + 1] = Math.round(now.y + (d.y - end.y) * ease);
      });
      track.frames.push(row);
    }
    for (const d of this.discs) {
      d.x = Math.round(d.x);
      d.y = Math.round(d.y);
    }
    this.pickups = this.pickups.map((p) => {
      if (!on(p)) return p;
      const q = turned(p, CHAPAEV_FX.spin);
      return { ...p, x: Math.round(q.x), y: Math.round(q.y) };
    });
    this.spin = round3(this.spin + CHAPAEV_FX.spin);
  }

  /** Розсуває шашки, що після повороту опинились одна на одній (за край не випихає) */
  private separate() {
    const { min, max } = boardBounds(this.ring);
    const live = this.discs.filter((d) => d.alive);
    for (let k = 0; k < 40; k++) {
      let clean = true;
      for (let i = 0; i < live.length; i++)
        for (let j = i + 1; j < live.length; j++) {
          const [a, b] = [live[i], live[j]];
          const d = Math.hypot(b.x - a.x, b.y - a.y) || 1;
          const need = discRadius(a) + discRadius(b) + 2;
          if (d >= need) continue;
          clean = false;
          const push = (need - d) / 2;
          const nx = (b.x - a.x) / d;
          const ny = (b.y - a.y) / d;
          for (const [o, s] of [[a, -1], [b, 1]] as const) {
            o.x = Math.max(min + 5, Math.min(max - 5, o.x + nx * push * s));
            o.y = Math.max(min + 5, Math.min(max - 5, o.y + ny * push * s));
          }
        }
      if (clean) return;
    }
  }

  private findEliminated(): string[] {
    const gone = new Set(this.outOrder.flat());
    const eliminated = this.seats.filter((s) => s.discs === 0 && !gone.has(s.id)).map((s) => s.id);
    if (eliminated.length) this.outOrder.push(eliminated);
    return eliminated;
  }

  // ---------- Після удару ----------

  private get alive() {
    return this.seats.filter((s) => s.discs > 0);
  }

  private afterShot(show: boolean) {
    const next = () => {
      if (this.alive.length <= 1) return this.endRound();
      if (this.shotsInRound >= this.plan.limit) return this.endRound();
      if (this.shotsInRound >= this.crackAt) return this.crumble();
      this.nextShot();
    };
    if (show) this.enter("result", CHAPAEV_TIMING.result, next);
    else next();
  }

  /** Крайній ряд клітинок падає разом з усіма, хто на ньому стоїть */
  private crumble() {
    // Далі обсипатись нікуди: раунд виграє той, у кого більше шашок
    if (this.ring >= CHAPAEV_MAX_RING) return this.endRound();
    this.ring++;
    this.crackAt += this.plan.crackEvery;
    const { min, max } = boardBounds(this.ring);
    const off = (o: { x: number; y: number }) => o.x < min || o.x > max || o.y < min || o.y > max;
    const lost = new Set<string>();
    for (const d of this.discs) {
      if (!d.alive || !off(d)) continue;
      d.alive = false;
      this.seat(d.owner)!.discs--;
      this.stats.get(d.owner)!.lost++;
      lost.add(d.owner);
    }
    this.pickups = this.pickups.filter((p) => !off(p));
    this.crumbled = [...lost];
    this.findEliminated();
    this.enter("crumble", CHAPAEV_TIMING.crumble, () => (this.alive.length <= 1 ? this.endRound() : this.nextShot()));
  }

  private award(id: string, points: number) {
    this.earned.set(id, (this.earned.get(id) ?? 0) + points);
    this.ctx.addScore(id, points);
  }

  /** «Класика»: влучив і нічого свого не втратив — б'є ще, поки не вичерпано серію */
  private keepsTurn() {
    const r = this.last?.rows[0];
    return !!r && this.streak < this.plan.series && r.knocked > 0 && r.lost === 0;
  }

  private nextTurn() {
    const n = this.seats.length;
    do this.turnIdx = (this.turnIdx + 1) % n;
    while (this.seats[this.turnIdx].discs === 0);
  }

  private nextShot() {
    if (this.classic) {
      this.bonus = this.keepsTurn();
      this.streak = this.bonus ? this.streak + 1 : 1;
      if (!this.bonus) {
        // У команді далі битиме наступний
        const { id, crew } = this.seats[this.turnIdx];
        this.crewIdx.set(id, (crew.indexOf(this.turn!) + 1) % crew.length);
        this.nextTurn();
      }
    }
    if (this.mode === "turns") {
      // «Друге дихання»: хто після свого удару відстає від лідера на 2+ шашки, б'є ще раз (не більше одного зайвого поспіль)
      const shooter = this.seats[this.turnIdx];
      const lead = Math.max(0, ...this.alive.filter((s) => s !== shooter).map((s) => s.discs));
      this.bonus = !this.bonus && !!this.last && shooter.discs > 0 && lead - shooter.discs >= CHAPAEV_COMEBACK_GAP;
      if (!this.bonus) this.nextTurn();
    }
    this.beginAim();
  }

  private endRound() {
    this.turn = null;
    this.bonus = false;
    this.wind = null;
    // Місця: спершу ті, хто на дошці (у кого більше шашок), далі — хто вибув пізніше.
    // Порівну (або вибули тим самим ударом) — вище той, хто за раунд більше збив
    const outAt = (id: string) => this.outOrder.findIndex((g) => g.includes(id));
    const rank = (s: ChapaevSeat) => (s.discs ? 10_000 + s.discs * 200 : outAt(s.id) * 200) + (this.roundKnocks.get(s.id) ?? 0);
    const groups = new Map<number, string[]>();
    for (const s of this.seats) groups.set(rank(s), [...(groups.get(rank(s)) ?? []), s.id]);
    const ranking = [...groups.keys()].sort((a, b) => b - a).map((k) => groups.get(k)!);
    let place = 1;
    for (const g of ranking) {
      for (const id of g) this.seat(id)!.place = place;
      place += g.length;
    }
    this.roundWinner = ranking[0].length === 1 ? ranking[0][0] : null;
    if (this.roundWinner) {
      this.wins.set(this.roundWinner, this.wins.get(this.roundWinner)! + 1);
      for (const id of this.seat(this.roundWinner)!.crew) {
        this.stats.get(id)!.roundWins++;
        this.award(id, CHAPAEV_POINTS.roundWin);
      }
      // Переможці наступають: наступного разу їхній ряд — ближче до ворога
      if (this.classic) this.ranks.set(this.roundWinner, (this.ranks.get(this.roundWinner) ?? 0) + 1);
    }
    if (!this.plan.duo) for (const s of this.seats) if (s.place === 2) this.award(s.id, CHAPAEV_POINTS.second);
    const last = this.roundNo >= this.plan.rounds || Math.max(...this.wins.values()) >= this.plan.winsNeeded;
    if (last && this.classic) this.crown();
    this.enter("roundEnd", CHAPAEV_TIMING.roundEnd, () => (last ? this.finish() : this.nextRound()));
  }

  /** «Класика»: хто виграв війну, той і перший — навіть якщо в переможених влучніша рука */
  private crown() {
    const top = Math.max(...this.wins.values());
    const best = this.seats.filter((s) => this.wins.get(s.id) === top);
    if (best.length !== 1) return;
    const { id, crew } = best[0];
    const got = (p: string) => this.earned.get(p) ?? 0;
    const rival = Math.max(0, ...this.order.filter((p) => !crew.includes(p)).map(got));
    const bonus = Math.max(CHAPAEV_POINTS.war, Math.ceil((rival - Math.min(...crew.map(got)) + 300) / 100) * 100);
    for (const p of crew) this.award(p, bonus);
    this.champion = { id, bonus };
  }

  private finish() {
    this.awards = this.computeAwards();
    this.enter("final", null);
  }

  private computeAwards(): ChapaevAward[] {
    const best = (key: keyof ChapaevStats, min: number) => {
      let top: [string, number] | null = null;
      for (const [id, s] of this.stats) if (s[key] >= min && (!top || s[key] > top[1])) top = [id, s[key]];
      return top;
    };
    const out: ChapaevAward[] = [];
    const add = (id: string, emoji: string, title: string, top: [string, number] | null, text: (n: number) => string) => {
      if (top) out.push({ id, emoji, title, playerId: top[0], text: text(top[1]) });
    };
    add("sniper", "🎯", "Снайпер", best("knocked", 2), (n) => `збито шашок: ${n}`);
    add("combo", "💥", "Одним махом", best("bestShot", 2), (n) => `найбільше за один удар: ${n}`);
    add("captains", "👑", "Гроза командирів", best("captains", 1), (n) => `збито командирів: ${n}`);
    add("cannon", "💣", "Канонір", best("cannon", 1), (n) => `збито з гармати: ${n}`);
    add("kamikaze", "🪂", "Камікадзе", best("lost", 3), (n) => `власних шашок за бортом: ${n}`);
    return out;
  }

  // ---------- Службове ----------

  private enter(phase: ChapaevPhase, ms: number | null, then?: () => void) {
    this.cancelTimer?.();
    this.cancelTimer = null;
    this.phase = phase;
    this.timer = ms === null ? null : { endsAt: this.ctx.now() + ms, duration: ms };
    if (ms !== null && then) this.cancelTimer = this.ctx.schedule(ms, then);
    this.publish();
  }

  private publish() {
    this.ctx.setPublic({
      phase: this.phase,
      serverNow: this.ctx.now(),
      timer: this.timer,
      mode: this.mode,
      round: this.roundNo ? { number: this.roundNo, total: this.plan.rounds, arena: this.arena.id, duo: this.plan.duo, goal: this.classic ? this.plan.winsNeeded : null, series: this.classic ? this.plan.series : null } : null,
      seats: this.seats.map((s) => ({ ...s })),
      discs: this.discs.map((d) => ({ ...d })),
      pickups: this.pickups,
      ring: this.ring,
      cracked: this.ring < CHAPAEV_MAX_RING && this.phase === "aim" && this.shotsInRound + 1 >= this.crackAt,
      wind: this.wind,
      spin: this.spin,
      turn: this.turn,
      bonus: this.bonus,
      streak: this.streak,
      shot: this.shotNo,
      aims: Object.fromEntries(this.aims),
      ready: [...this.ready],
      last: this.last,
      crumbled: this.crumbled,
      roundWinner: this.roundWinner,
      left: this.phase === "aim" && this.plan.limit - this.shotsInRound <= CHAPAEV_LAST_SHOTS ? this.plan.limit - this.shotsInRound : null,
      champion: this.champion,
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
