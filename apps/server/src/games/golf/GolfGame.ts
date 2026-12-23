import { ALB_CONTACT_MS, type AlbPlan } from "@vechirka/shared";
import {
  GOLF,
  GOLF_COIN,
  GOLF_COURSES,
  GOLF_BET_POINTS,
  GOLF_HAND,
  GOLF_HOLES_PER_GAME,
  GOLF_RULES,
  GOLF_SUMO,
  GOLF_TRICK_FX,
  GOLF_TRICK_LIST,
  GOLF_TWISTS_ANYWHERE,
  GOLF_TWISTS,
  GOLF_TWIST_FX,
  getGame,
  flipGolfCourse,
  golfArena,
  golfHolePoints,
  golfPinAt,
  golfRingPoints,
  pointInPoly,
  teeSpots,
  type GolfAim,
  type GolfAward,
  type GolfBall,
  type GolfCoin,
  type GolfCourse,
  type GolfMode,
  type GolfPhase,
  type GolfPublic,
  type GolfStrokeResult,
  type GolfTrack,
  type GolfTrick,
  type GolfTwist,
  type GolfTwistKind,
  type Pt,
} from "@vechirka/shared";
import type { GameContext, GameDefinition, GameInstance } from "../types.ts";
import { GOLF_FRAME_T, GOLF_TRACK_STEP, freeSpot, simulateStroke, type StrokeOptions } from "./physics.ts";
import { albHasTime } from "../albatross.ts";
import { unseen } from "../seen.ts";

/** Тривалості, мс */
export const GOLF_TIMING = {
  intro: 13000,
  holeIntro: 5500,
  /** Особливий раунд: ще й правила прочитати */
  ruleIntro: 9000,
  twist: 5000,
  /** У «Божевільні» фішечка щоудару — картка коротша */
  twistCrazy: 3400,
  /** Час на удар — усі цілиться одночасно */
  aim: 30_000,
  /** Пауза після останнього удару, перш ніж м'ячі полетять */
  allShot: 600,
  result: 2200,
  holeEnd: 7000,
};

const speed = Number(process.env.GAME_SPEED) || 1;
if (speed !== 1) for (const k of Object.keys(GOLF_TIMING) as (keyof typeof GOLF_TIMING)[]) GOLF_TIMING[k] /= speed;

const MIN_POWER = 0.04;
const TWIST_KINDS = Object.keys(GOLF_TWISTS) as GolfTwistKind[];

/**
 * На якому ударі кожної лунки буде фішечка чи підлянка (null — без неї).
 * Звичайно — на ¾ лунок, на 2-му чи 3-му ударі.
 */
export function planGolfTwists(holes: number, random: () => number): (number | null)[] {
  return Array.from({ length: holes }, () => (random() < 0.75 ? 2 + Math.floor(random() * 2) : null));
}

type Slot = 1 | 2 | 3 | "rule";
/** Черга полів для режиму: рівні складності й особливі раунди */
const SLOTS: Record<GolfMode, Slot[]> = {
  mix: [1, 2, "rule", 2, "rule", 3],
  classic: [1, ...Array<Slot>(GOLF_HOLES_PER_GAME - 2).fill(2), 3],
  crazy: [2, "rule", 2, "rule", 2, 3],
  sprint: [2, "rule", 2, 3],
};

/**
 * Поля на гру за чергою режиму. Спершу беремо ті, яких ще не грали (used — ключі golf:<id>), у випадковому порядку.
 * Особливі раунди однієї гри — з різними правилами.
 * GOLF_HOLES=windmill,maze — примусовий список (для перевірок).
 */
const golfKey = (c: GolfCourse) => `golf:${c.id}`;

export function pickGolfCourses(random: () => number, used: Set<string> = new Set(), forced = process.env.GOLF_HOLES ?? "", mode: GolfMode = "classic"): GolfCourse[] {
  const ids = forced.split(",").map((x) => x.trim()).filter(Boolean);
  if (ids.length) {
    const list = ids.map((id) => GOLF_COURSES.find((c) => c.id === id)).filter((c): c is GolfCourse => !!c);
    if (list.length) return list;
  }
  const out: GolfCourse[] = [];
  for (const slot of SLOTS[mode]) {
    const pool = GOLF_COURSES.filter((c) => !out.includes(c) && (slot === "rule" ? c.rule && !out.some((o) => o.rule === c.rule) : !c.rule && c.tier === slot));
    const from = unseen(used, pool, 1, random, golfKey);
    out.push(from[Math.floor(random() * from.length)]);
  }
  return out;
}

export class GolfGame implements GameInstance {
  readonly publicOnly = true;
  private phase: GolfPhase = "intro";
  private timer: { endsAt: number; duration: number } | null = null;
  private cancelTimer: (() => void) | null = null;
  private cancelPublish: (() => void) | null = null;

  private courses: GolfCourse[] = [];
  /** Годинник лунки, с (для млинів) */
  private clock = 0;
  private order: string[] = [];
  private holeIdx = -1;
  private balls: GolfBall[] = [];
  private stroke = 0;
  private shots = new Map<string, GolfAim>();
  private aims: Record<string, GolfAim> = {};
  private tricks = new Map<string, GolfTrick>();
  private tricksLeft = new Map<string, GolfTrick[]>();
  private shotNo = 0;
  private last: GolfStrokeResult | null = null;
  private twist: GolfTwist | null = null;
  private twistPlan: (number | null)[] = [];
  private forced = (process.env.GOLF_TWISTS ?? "").split(",").map((x) => x.trim()).filter(Boolean);
  private usedTwists = new Set<GolfTwistKind>();
  private card: Record<string, number[]> = {};
  private holePoints: Record<string, number> | null = null;
  private stats = new Map<string, { aces: number; water: number; rams: number; holed: number; coins: number; booms: number }>();
  private mode: GolfMode = "mix";
  private coins: GolfCoin[] = [];
  private gone = new Set<string>();
  private pin: Pt | null = null;
  private shrink = 1;
  /** «Сумо»: скільки ударів м'яч пережив; монети за поточне поле */
  private stayed = new Map<string, number>();
  private pushed = new Map<string, number>();
  private pocket = new Map<string, number>();
  private awards: GolfAward[] = [];

  constructor(private ctx: GameContext<GolfPublic, Record<string, never>>) {}

  start() {
    this.order = this.ctx.players().map((p) => p.id);
    this.mode = (["mix", "classic", "crazy", "sprint"] as const).find((m) => m === this.ctx.mode) ?? "mix";
    for (const id of this.order) {
      this.card[id] = [];
      this.tricksLeft.set(id, this.hand());
      this.stats.set(id, { aces: 0, water: 0, rams: 0, holed: 0, coins: 0, booms: 0 });
    }
    const plan = pickGolfCourses(this.ctx.random, this.ctx.usedContent, process.env.GOLF_HOLES, this.mode);
    // Те саме поле щоразу інше: навмання віддзеркалюємо (GOLF_FLIP=0 — не чіпати, для перевірок)
    const flip = process.env.GOLF_FLIP !== "0";
    this.courses = plan.map((c) => (flip && !c.open ? flipGolfCourse(c, this.ctx.random() < 0.5, this.ctx.random() < 0.5) : c));
    this.twistPlan = planGolfTwists(this.courses.length, this.ctx.random);
    this.enter("intro", GOLF_TIMING.intro, () => this.nextHole());
  }

  /** Чотири різні прийоми з сімох; GOLF_HAND=bomb,jump,… — для перевірок */
  private hand(): GolfTrick[] {
    const want = (process.env.GOLF_HAND ?? "").split(",").filter((t): t is GolfTrick => GOLF_TRICK_LIST.includes(t as GolfTrick));
    if (want.length) return want;
    const pool = [...GOLF_TRICK_LIST];
    while (pool.length > GOLF_HAND) pool.splice(Math.floor(this.ctx.random() * pool.length), 1);
    return pool;
  }

  dispose() {
    this.cancelTimer?.();
    this.cancelPublish?.();
  }

  private get course() {
    return this.courses[this.holeIdx];
  }

  /** Скільки ударів на це поле */
  private get limit() {
    return this.course?.rule ? GOLF_RULES[this.course.rule].strokes : GOLF.maxStrokes;
  }

  private online(id: string) {
    return this.ctx.players().find((p) => p.id === id)?.connected ?? false;
  }

  onAction(playerId: string, raw: unknown) {
    if (this.phase !== "aim" || !raw || typeof raw !== "object") return;
    const ball = this.balls.find((b) => b.id === playerId);
    if (!ball || ball.done || ball.shot) return;
    const a = raw as { t?: unknown; dx?: unknown; dy?: unknown; power?: unknown; trick?: unknown };
    let dx = Number(a.dx);
    let dy = Number(a.dy);
    const len = Math.hypot(dx, dy);
    if (!Number.isFinite(len) || len === 0) return;
    dx /= len;
    dy /= len;
    const mine = this.twist?.player === playerId;
    if (mine && this.twist?.kind === "mirror") {
      dx = -dx;
      dy = -dy;
    }
    const cap = mine && this.twist?.kind === "weak" ? GOLF_TWIST_FX.weak : 1;
    const power = Math.min(cap, Math.max(0, Number(a.power) || 0));
    const aim = { dx: round3(dx), dy: round3(dy), power: round3(power) };
    if (a.t === "aim") {
      this.aims[playerId] = aim;
      this.publishSoon();
    } else if (a.t === "shoot" && power >= MIN_POWER) {
      this.shots.set(playerId, aim);
      const left = this.tricksLeft.get(playerId) ?? [];
      if (typeof a.trick === "string" && left.includes(a.trick as GolfTrick)) {
        this.tricks.set(playerId, a.trick as GolfTrick);
        this.tricksLeft.set(playerId, left.filter((t) => t !== a.trick));
      }
      this.aims[playerId] = aim;
      ball.shot = true;
      this.publish();
      this.checkAllShot();
    }
  }

  onConnectionChange() {
    if (this.phase === "aim") this.checkAllShot();
  }

  /** Усі, хто на зв'язку й ще грає лунку, вдарили — летимо */
  private checkAllShot() {
    const waiting = this.balls.filter((b) => !b.done && !b.shot && this.online(b.id));
    if (waiting.length) return;
    this.cancelTimer?.();
    this.cancelTimer = this.ctx.schedule(GOLF_TIMING.allShot, () => this.resolveStroke());
  }

  // ---------- Лунка ----------

  private nextHole() {
    this.holeIdx++;
    if (this.holeIdx >= this.courses.length) return this.finish();
    this.ctx.usedContent.add(golfKey(this.course));
    const spots = teeSpots(this.course, this.order.length);
    this.balls = this.order.map((id, i) => ({ id, color: i, x: spots[i][0], y: spots[i][1], holed: false, strokes: 0, done: false, shot: false }));
    this.stroke = 0;
    this.clock = 0;
    this.last = null;
    this.twist = null;
    this.holePoints = null;
    this.aims = {};
    this.gone.clear();
    this.pin = null;
    this.shrink = 1;
    this.stayed.clear();
    this.pushed.clear();
    this.pocket.clear();
    this.coins = this.course.coins ?? this.scatterCoins();
    this.enter("holeIntro", this.course.rule ? GOLF_TIMING.ruleIntro : GOLF_TIMING.holeIntro, () => this.nextStroke());
  }

  /** На звичайних лунках (крім «Класики») — кілька монет у випадкових місцях, осторонь прямої дороги */
  private scatterCoins(): GolfCoin[] {
    if (this.course.rule || this.mode === "classic") return [];
    const c = this.course;
    const out: GolfCoin[] = [];
    const want = this.mode === "crazy" ? 6 : 3;
    for (let k = 0; k < 200 && out.length < want; k++) {
      const x = Math.round(130 + this.ctx.random() * (GOLF.width - 260));
      const y = Math.round(130 + this.ctx.random() * (GOLF.height - 260));
      if (!freeSpot(c, x, y) || Math.hypot(x - c.hole[0], y - c.hole[1]) < 130 || Math.hypot(x - c.tee[0], y - c.tee[1]) < 200) continue;
      if (out.some((o) => Math.hypot(o.x - x, o.y - y) < 170)) continue;
      out.push({ x, y, v: 1 });
    }
    return out;
  }

  /** «Сумо»: край обсипається; чий м'яч лишився за межею — падає */
  private crumble(): string[] {
    this.shrink = Math.round((1 - GOLF_SUMO.shrink * (this.stroke - 1)) * 100) / 100;
    const { shape } = golfArena(this.course, this.shrink);
    const fell = this.balls.filter((b) => !b.out && !pointInPoly(b.x, b.y, shape));
    for (const b of fell) b.out = b.done = true;
    return fell.map((b) => b.id);
  }

  private sumoOver() {
    return this.course.rule === "sumo" && this.balls.filter((b) => !b.out).length <= (this.balls.length > 1 ? 1 : 0);
  }

  private nextStroke() {
    if (!this.balls.some((b) => !b.done && this.online(b.id))) return this.endHole();
    this.stroke++;
    this.shots.clear();
    this.tricks.clear();
    this.aims = {};
    this.twist = null;
    for (const b of this.balls) b.shot = false;
    if (this.course.rule === "sumo" && this.stroke > 1) {
      this.crumble();
      if (this.sumoOver() || !this.balls.some((b) => !b.done && this.online(b.id))) return this.endHole();
    }
    const want = this.forced.length ? this.stroke >= 2 : this.mode === "crazy" || this.twistPlan[this.holeIdx] === this.stroke;
    if (want) {
      this.twist = this.makeTwist();
      if (this.twist) return this.enter("twist", this.mode === "crazy" ? GOLF_TIMING.twistCrazy : GOLF_TIMING.twist, () => this.beginAim());
    }
    this.beginAim();
  }

  /** Западліст дзьобає чийсь м'ячик — той відкочується на нове місце (лише на вільне) */
  albatross(): AlbPlan | null {
    if (this.phase !== "aim" || !albHasTime(this.ctx, this.timer, 5000)) return null;
    const pool = this.balls.filter((b) => !b.done && !b.holed);
    const b = pool[Math.floor(this.ctx.random() * pool.length)];
    if (!b) return null;
    const course = golfArena(this.course, this.shrink);
    let to: [number, number] | null = null;
    for (let k = 0; k < 30 && !to; k++) {
      const a = this.ctx.random() * Math.PI * 2;
      const d = 90 + this.ctx.random() * 110;
      const x = Math.round(b.x + Math.cos(a) * d);
      const y = Math.round(b.y + Math.sin(a) * d);
      if (freeSpot(course, x, y) && Math.hypot(x - course.hole[0], y - course.hole[1]) > 120) to = [x, y];
    }
    if (!to) return null;
    const hole = this.holeIdx;
    this.ctx.schedule(ALB_CONTACT_MS, () => {
      if (this.phase !== "aim" || this.holeIdx !== hole || b.done) return;
      [b.x, b.y] = to;
      this.publish();
    });
    const who = this.ctx.players().find((p) => p.id === b.id)?.name ?? "Гравці";
    return {
      kind: "peck",
      phone: null,
      el: `golf-ball-${b.id}`,
      pecks: 1,
      say: `${who}, Западліст штурхає ваш м'ячик дзьобом! Доведеться цілитися заново.`,
    };
  }

  /** Хто вже в лунці, ставить на решту: хто влучить цим ударом? */
  wager() {
    if (!["aim", "rolling", "result"].includes(this.phase) || this.course?.rule) return null;
    const holedNow = this.phase === "result" ? (this.last?.holed ?? []) : [];
    const playing = this.balls.filter((b) => !b.done || (this.phase !== "aim" && this.shots.has(b.id)));
    const bettors = this.balls.filter((b) => !playing.includes(b)).map((b) => b.id);
    if (!bettors.length || !playing.length) return null;
    return {
      key: `golf-${this.holeIdx}-${this.stroke}`,
      title: "Хто влучить цим ударом?",
      options: [
        ...playing.map((b) => ({ id: b.id, label: this.ctx.players().find((p) => p.id === b.id)?.name ?? "?", playerId: b.id })),
        { id: "none", label: "Ніхто", emoji: "🙈" },
      ],
      bettors,
      points: GOLF_BET_POINTS,
      open: this.phase === "aim",
      timer: null,
      result: this.phase === "result" ? (holedNow.length ? holedNow : ["none"]) : null,
    };
  }

  private beginAim() {
    this.enter("aim", GOLF_TIMING.aim, () => this.resolveStroke());
    this.checkAllShot();
  }

  /** Фішечка чи підлянка на цей удар. Особисті — для лідера лунки (найближчого до лунки) */
  private makeTwist(): GolfTwist | null {
    const inPlay = this.balls.filter((b) => !b.done && this.online(b.id));
    const [px, py] = golfPinAt(this.course, this.clock, this.pin);
    const dist = (b: GolfBall) => Math.hypot(b.x - px, b.y - py);
    const sorted = [...inPlay].sort((a, b) => dist(a) - dist(b));
    const personalOk = sorted.length >= 2;
    // «Лунка переїхала» — якщо є куди, і якщо вона не їздить сама
    const newPin = this.course.rule || this.course.holeTo ? null : this.findPin(px, py);
    const fits = (k: GolfTwistKind) =>
      (personalOk || !(GOLF_TWISTS[k].personal || k === "shuffle")) && (!this.course.rule || GOLF_TWISTS_ANYWHERE.includes(k)) && (k !== "moved" || !!newPin) && (k !== "bouncy" || !this.course.open) && (this.stroke > 1 || (k !== "shuffle" && k !== "swap"));
    let kind: GolfTwistKind;
    if (this.forced.length) {
      const next = this.forced.shift() as GolfTwistKind;
      if (!TWIST_KINDS.includes(next) || !fits(next)) return null;
      kind = next;
    } else {
      const pool = TWIST_KINDS.filter(fits);
      const fresh = pool.filter((k) => !this.usedTwists.has(k));
      const from = fresh.length ? fresh : pool;
      kind = from[Math.floor(this.ctx.random() * from.length)];
    }
    this.usedTwists.add(kind);
    const t: GolfTwist = { kind };
    if (GOLF_TWISTS[kind].personal) t.player = sorted[0].id;
    if (kind === "swap") {
      const a = sorted[0];
      const b = sorted[sorted.length - 1];
      t.other = b.id;
      [a.x, a.y, b.x, b.y] = [b.x, b.y, a.x, a.y];
    }
    if (kind === "shuffle") {
      const at = inPlay.map((b) => [b.x, b.y]);
      const by = 1 + Math.floor(this.ctx.random() * (at.length - 1));
      inPlay.forEach((b, i) => ([b.x, b.y] = at[(i + by) % at.length]));
    }
    if (kind === "moved") this.pin = newPin;
    if (kind === "wind") {
      const ang = this.ctx.random() * Math.PI * 2;
      t.wind = { x: round3(Math.cos(ang)), y: round3(Math.sin(ang)) };
    }
    return t;
  }

  /** Нове місце для лунки: неподалік, на вільному місці й без стін та води на шляху від старого */
  private findPin(px: number, py: number): Pt | null {
    const c = this.course;
    for (let k = 0; k < 60; k++) {
      const a = this.ctx.random() * Math.PI * 2;
      const d = 180 + this.ctx.random() * 260;
      const at = (q: number): Pt => [Math.round(px + Math.cos(a) * d * q), Math.round(py + Math.sin(a) * d * q)];
      const [x, y] = at(1);
      if (this.balls.some((b) => !b.done && Math.hypot(b.x - x, b.y - y) < 150)) continue;
      if ([0.25, 0.5, 0.75, 1].every((q) => freeSpot(c, ...at(q)))) return [x, y];
    }
    return null;
  }

  private resolveStroke() {
    this.cancelTimer?.();
    this.cancelTimer = null;
    const skipped: string[] = [];
    for (const b of this.balls) {
      if (b.done) continue;
      if (b.shot) b.strokes++;
      else if (this.online(b.id)) {
        // Не встиг ударити — удар згорає
        b.strokes++;
        skipped.push(b.id);
      }
    }
    const tw = this.twist?.kind;
    const opts: StrokeOptions = {};
    if (tw === "ice") opts.friction = GOLF_TWIST_FX.ice;
    if (tw === "wind" && this.twist?.wind) opts.wind = { x: this.twist.wind.x * GOLF_TWIST_FX.wind, y: this.twist.wind.y * GOLF_TWIST_FX.wind };
    if (tw === "bigHole") opts.holeScale = GOLF_TWIST_FX.bigHole;
    if (tw === "tinyHole") opts.holeScale = GOLF_TWIST_FX.tinyHole;
    if (tw === "magnet") opts.magnet = true;
    if (this.course.rule === "sumo") opts.friction = (opts.friction ?? 1) * GOLF_SUMO.friction;
    if (tw === "bouncy") opts.wallBounce = GOLF_TWIST_FX.bouncy;
    opts.clock = this.clock;
    opts.pin = this.pin;
    opts.coins = this.coins;
    opts.gone = this.gone;
    const rule = this.course.rule;

    const res: GolfStrokeResult = { holed: [], water: [], aces: [], skipped, out: [], fell: [], pushes: {}, coins: {} };
    let rollMs = 0;
    if (this.shots.size) {
      const start = this.balls.map((b) => {
        const s = this.shots.get(b.id);
        const trick = this.tricks.get(b.id);
        const v = (s?.power ?? 0) * GOLF.maxSpeed * (this.course.rule === "sumo" ? GOLF_SUMO.power : 1) * (trick === "turbo" ? GOLF_TRICK_FX.turbo : 1);
        return { x: b.x, y: b.y, active: !b.holed && !b.out, vx: (s?.dx ?? 0) * v, vy: (s?.dy ?? 0) * v, trick };
      });
      const out = simulateStroke(golfArena(this.course, this.shrink), start, opts);
      this.shotNo++;
      const track: GolfTrack = { shot: this.shotNo, step: GOLF_TRACK_STEP, frames: out.frames, holed: out.holed, water: out.water, hits: out.hits, clock: round3(this.clock), frameT: GOLF_FRAME_T, fx: out.fx };
      for (const e of out.fx) if (e.k === "gone") this.gone.add(e.id!);
      this.clock += out.time;
      this.ctx.stream(track);
      this.balls.forEach((b, i) => {
        if (b.holed || b.out) return;
        const st = this.stats.get(b.id)!;
        st.rams += out.rams[i];
        st.booms += out.booms[i];
        if (out.coins[i]) {
          res.coins[b.id] = out.coins[i];
          st.coins += out.coins[i];
          this.pocket.set(b.id, (this.pocket.get(b.id) ?? 0) + out.coins[i]);
        }
        if (out.holed[i] >= 0) {
          b.holed = true;
          b.done = true;
          [b.x, b.y] = golfPinAt(this.course, this.clock, this.pin);
          res.holed.push(b.id);
          st.holed++;
          if (b.strokes === 1) {
            res.aces.push(b.id);
            st.aces++;
          }
        } else if (out.water[i] >= 0 && rule === "sumo") {
          b.out = b.done = true;
          res.fell.push(b.id);
          const by = this.balls[out.hitBy[i]]?.id;
          if (by) {
            res.pushes[by] = (res.pushes[by] ?? 0) + 1;
            this.pushed.set(by, (this.pushed.get(by) ?? 0) + 1);
          }
          st.water++;
        } else if (out.water[i] >= 0 && rule) {
          // Особливі раунди: удар і так згорів — просто назад
          res.water.push(b.id);
          st.water++;
        } else if (out.water[i] >= 0) {
          // У воду: штрафний удар, м'яч повертається, звідки били
          b.strokes++;
          res.water.push(b.id);
          st.water++;
        } else {
          b.x = out.pos[i].x;
          b.y = out.pos[i].y;
        }
      });
      rollMs = out.duration + 250;
    }
    if (rule === "sumo") for (const b of this.balls) if (!b.out) this.stayed.set(b.id, (this.stayed.get(b.id) ?? 0) + 1);
    // Особливі раунди мають сталу кількість ударів на всіх — рахуємо кола, а не удари гравця
    for (const b of this.balls) {
      if (b.done || (rule ? this.stroke : b.strokes) < this.limit) continue;
      b.done = true;
      if (!rule) res.out.push(b.id);
    }
    this.last = res;
    const after = () => this.enter("result", GOLF_TIMING.result, () => this.afterStroke());
    if (rollMs) this.enter("rolling", rollMs, after);
    else after();
  }

  private afterStroke() {
    if (this.balls.every((b) => b.done) || this.sumoOver()) return this.endHole();
    this.nextStroke();
  }

  private endHole() {
    const final = this.holeIdx === this.courses.length - 1;
    this.holePoints = {};
    const rule = this.course.rule;
    for (const b of this.balls) {
      const strokes = b.holed ? b.strokes : GOLF.maxStrokes + 1;
      // Особливі раунди на рахунок ударів не впливають
      this.card[b.id].push(rule ? 0 : strokes);
      const pts = (rule ? this.rulePoints(b) : golfHolePoints(strokes, b.holed, final)) + (this.pocket.get(b.id) ?? 0) * GOLF_COIN;
      this.holePoints[b.id] = pts;
      if (pts) this.ctx.addScore(b.id, pts);
    }
    this.twist = null;
    this.aims = {};
    this.enter("holeEnd", GOLF_TIMING.holeEnd, () => this.nextHole());
  }

  private rulePoints(b: GolfBall): number {
    const c = this.course;
    if (c.rule === "target") return b.strokes ? golfRingPoints(Math.hypot(b.x - c.hole[0], b.y - c.hole[1])) : 0;
    if (c.rule !== "sumo") return 0;
    const left = this.balls.filter((x) => !x.out).length;
    // Лишився один — решту кіл йому зараховано
    const stayed = b.out ? (this.stayed.get(b.id) ?? 0) : this.limit;
    return stayed * GOLF_SUMO.stay + (this.pushed.get(b.id) ?? 0) * GOLF_SUMO.push + (b.out ? 0 : GOLF_SUMO.last + (left === 1 && this.balls.length > 1 ? GOLF_SUMO.alone : 0));
  }

  private finish() {
    this.awards = this.computeAwards();
    this.enter("final", null);
  }

  private computeAwards(): GolfAward[] {
    const best = (key: "aces" | "water" | "rams" | "coins" | "booms", min: number) => {
      let top: [string, number] | null = null;
      for (const [id, s] of this.stats) if (s[key] >= min && (!top || s[key] > top[1])) top = [id, s[key]];
      return top;
    };
    const out: GolfAward[] = [];
    const ace = best("aces", 1);
    if (ace) out.push({ id: "ace", emoji: "🏌️", title: "Ас", playerId: ace[0], text: `влучань з першого удару: ${ace[1]}` });
    const ram = best("rams", 3);
    if (ram) out.push({ id: "ram", emoji: "🎱", title: "Більярдист", playerId: ram[0], text: `чужих м'ячів зачеплено: ${ram[1]}` });
    const diver = best("water", 2);
    if (diver) out.push({ id: "diver", emoji: "🤿", title: "Водолаз", playerId: diver[0], text: `м'ячів у воді: ${diver[1]}` });
    const rich = best("coins", 4);
    if (rich) out.push({ id: "coins", emoji: "🪙", title: "Скарбничка", playerId: rich[0], text: `монет зібрано: ${rich[1]}` });
    const boom = best("booms", 2);
    if (boom) out.push({ id: "boom", emoji: "🧨", title: "Підривна справа", playerId: boom[0], text: `вибухів: ${boom[1]}` });
    return out;
  }

  // ---------- Службове ----------

  private enter(phase: GolfPhase, ms: number | null, then?: () => void) {
    this.cancelTimer?.();
    this.cancelTimer = null;
    this.phase = phase;
    const now = this.ctx.now();
    this.timer = ms === null ? null : { endsAt: now + ms, duration: ms };
    if (ms !== null && then) this.cancelTimer = this.ctx.schedule(ms, then);
    this.publish();
  }

  /** Приціли надходять часто — публікуємо не частіше ніж раз на 120 мс */
  private publishSoon() {
    if (this.cancelPublish) return;
    this.cancelPublish = this.ctx.schedule(120, () => {
      this.cancelPublish = null;
      this.publish();
    });
  }

  private publish() {
    this.cancelPublish?.();
    this.cancelPublish = null;
    this.ctx.setPublic({
      phase: this.phase,
      serverNow: this.ctx.now(),
      timer: this.timer,
      hole:
        this.holeIdx >= 0 && this.holeIdx < this.courses.length
          ? { index: this.holeIdx, number: this.holeIdx + 1, total: this.courses.length, course: this.course.id, final: this.holeIdx === this.courses.length - 1, rule: this.course.rule ?? null, limit: this.limit }
          : null,
      stroke: this.stroke,
      balls: this.balls.map((b) => ({ ...b })),
      aims: { ...this.aims },
      tricks: this.phase === "rolling" || this.phase === "result" ? Object.fromEntries(this.tricks) : {},
      tricksLeft: Object.fromEntries(this.tricksLeft),
      shotNo: this.shotNo,
      last: this.last,
      twist: this.twist,
      card: Object.fromEntries(Object.entries(this.card).map(([k, v]) => [k, [...v]])),
      holePoints: this.holePoints,
      awards: this.awards,
      clock: round3(this.clock),
      mode: this.mode,
      coins: this.coins,
      gone: [...this.gone],
      pin: this.pin,
      shrink: this.shrink,
      purse: Object.fromEntries(this.pocket),
    });
  }
}

const round3 = (n: number) => Math.round(n * 1000) / 1000;

export const golfGame: GameDefinition = {
  info: getGame("golf")!,
  create: (ctx) => new GolfGame(ctx),
  library: () => GOLF_COURSES.map(golfKey),
};
