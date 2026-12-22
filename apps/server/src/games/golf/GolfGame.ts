import { ALB_CONTACT_MS, type AlbPlan } from "@vechirka/shared";
import {
  GOLF,
  GOLF_COURSES,
  GOLF_BET_POINTS,
  GOLF_HOLES_PER_GAME,
  GOLF_TRICK_FX,
  GOLF_TRICK_LIST,
  GOLF_TWISTS,
  GOLF_TWIST_FX,
  getGame,
  golfHolePoints,
  teeSpots,
  type GolfAim,
  type GolfAward,
  type GolfBall,
  type GolfCourse,
  type GolfPhase,
  type GolfPublic,
  type GolfStrokeResult,
  type GolfTrack,
  type GolfTrick,
  type GolfTwist,
  type GolfTwistKind,
} from "@vechirka/shared";
import type { GameContext, GameDefinition, GameInstance } from "../types.ts";
import { GOLF_FRAME_T, GOLF_TRACK_STEP, freeSpot, simulateStroke, type StrokeOptions } from "./physics.ts";
import { albHasTime } from "../albatross.ts";

/** Тривалості, мс */
export const GOLF_TIMING = {
  intro: 9000,
  holeIntro: 4500,
  twist: 5000,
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

/**
 * Лунки на гру: перша — розминочна (tier 1), середні — tier 2, фінальна — tier 3.
 * Спершу беремо ті, яких ще не грали (used — ключі golf:<id>), у випадковому порядку.
 * GOLF_HOLES=windmill,maze — примусовий список (для перевірок).
 */
export function pickGolfCourses(random: () => number, used: Set<string> = new Set(), forced = process.env.GOLF_HOLES ?? ""): GolfCourse[] {
  const ids = forced.split(",").map((x) => x.trim()).filter(Boolean);
  if (ids.length) {
    const list = ids.map((id) => GOLF_COURSES.find((c) => c.id === id)).filter((c): c is GolfCourse => !!c);
    if (list.length) return list;
  }
  const shuffle = <T,>(a: T[]) => {
    const r = [...a];
    for (let i = r.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [r[i], r[j]] = [r[j], r[i]];
    }
    return r;
  };
  const take = (tier: number, n: number) => {
    const all = shuffle(GOLF_COURSES.filter((c) => c.tier === tier));
    const fresh = all.filter((c) => !used.has(`golf:${c.id}`));
    return [...fresh, ...all.filter((c) => !fresh.includes(c))].slice(0, n);
  };
  return [...take(1, 1), ...take(2, GOLF_HOLES_PER_GAME - 2), ...take(3, 1)];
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
  private stats = new Map<string, { aces: number; water: number; rams: number; holed: number }>();
  private awards: GolfAward[] = [];

  constructor(private ctx: GameContext<GolfPublic, Record<string, never>>) {}

  start() {
    this.order = this.ctx.players().map((p) => p.id);
    for (const id of this.order) {
      this.card[id] = [];
      this.tricksLeft.set(id, [...GOLF_TRICK_LIST]);
      this.stats.set(id, { aces: 0, water: 0, rams: 0, holed: 0 });
    }
    this.courses = pickGolfCourses(this.ctx.random, this.ctx.usedContent);
    for (const c of this.courses) this.ctx.usedContent.add(`golf:${c.id}`);
    this.twistPlan = planGolfTwists(this.courses.length, this.ctx.random);
    this.enter("intro", GOLF_TIMING.intro, () => this.nextHole());
  }

  dispose() {
    this.cancelTimer?.();
    this.cancelPublish?.();
  }

  private get course() {
    return this.courses[this.holeIdx];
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
    const spots = teeSpots(this.course, this.order.length);
    this.balls = this.order.map((id, i) => ({ id, color: i, x: spots[i][0], y: spots[i][1], holed: false, strokes: 0, done: false, shot: false }));
    this.stroke = 0;
    this.clock = 0;
    this.last = null;
    this.twist = null;
    this.holePoints = null;
    this.aims = {};
    this.enter("holeIntro", GOLF_TIMING.holeIntro, () => this.nextStroke());
  }

  private nextStroke() {
    if (!this.balls.some((b) => !b.done && this.online(b.id))) return this.endHole();
    this.stroke++;
    this.shots.clear();
    this.tricks.clear();
    this.aims = {};
    this.twist = null;
    for (const b of this.balls) b.shot = false;
    const want = this.forced.length ? this.stroke >= 2 : this.twistPlan[this.holeIdx] === this.stroke;
    if (want) {
      this.twist = this.makeTwist();
      if (this.twist) return this.enter("twist", GOLF_TIMING.twist, () => this.beginAim());
    }
    this.beginAim();
  }

  /** Западліст дзьобає чийсь м'ячик — той відкочується на нове місце (лише на вільне) */
  albatross(): AlbPlan | null {
    if (this.phase !== "aim" || !albHasTime(this.ctx, this.timer, 5000)) return null;
    const pool = this.balls.filter((b) => !b.done && !b.holed);
    const b = pool[Math.floor(this.ctx.random() * pool.length)];
    if (!b) return null;
    const course = this.course;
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
    if (!["aim", "rolling", "result"].includes(this.phase)) return null;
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
    const dist = (b: GolfBall) => Math.hypot(b.x - this.course.hole[0], b.y - this.course.hole[1]);
    const sorted = [...inPlay].sort((a, b) => dist(a) - dist(b));
    const personalOk = sorted.length >= 2;
    let kind: GolfTwistKind;
    if (this.forced.length) {
      const next = this.forced.shift() as GolfTwistKind;
      if (!TWIST_KINDS.includes(next) || (GOLF_TWISTS[next].personal && !personalOk)) return null;
      kind = next;
    } else {
      const pool = TWIST_KINDS.filter((k) => personalOk || !GOLF_TWISTS[k].personal);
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
    if (kind === "wind") {
      const ang = this.ctx.random() * Math.PI * 2;
      t.wind = { x: round3(Math.cos(ang)), y: round3(Math.sin(ang)) };
    }
    return t;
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
    opts.clock = this.clock;

    const res: GolfStrokeResult = { holed: [], water: [], aces: [], skipped, out: [] };
    let rollMs = 0;
    if (this.shots.size) {
      const start = this.balls.map((b) => {
        const s = this.shots.get(b.id);
        const trick = this.tricks.get(b.id);
        const v = (s?.power ?? 0) * GOLF.maxSpeed * (trick === "turbo" ? GOLF_TRICK_FX.turbo : 1);
        return { x: b.x, y: b.y, active: !b.holed, vx: (s?.dx ?? 0) * v, vy: (s?.dy ?? 0) * v, trick };
      });
      const out = simulateStroke(this.course, start, opts);
      this.shotNo++;
      const track: GolfTrack = { shot: this.shotNo, step: GOLF_TRACK_STEP, frames: out.frames, holed: out.holed, water: out.water, hits: out.hits, clock: round3(this.clock), frameT: GOLF_FRAME_T };
      this.clock += out.time;
      this.ctx.stream(track);
      this.balls.forEach((b, i) => {
        if (b.holed) return;
        const st = this.stats.get(b.id)!;
        st.rams += out.rams[i];
        if (out.holed[i] >= 0) {
          b.holed = true;
          b.done = true;
          [b.x, b.y] = this.course.hole;
          res.holed.push(b.id);
          st.holed++;
          if (b.strokes === 1) {
            res.aces.push(b.id);
            st.aces++;
          }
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
    for (const b of this.balls) {
      if (!b.done && b.strokes >= GOLF.maxStrokes) {
        b.done = true;
        res.out.push(b.id);
      }
    }
    this.last = res;
    const after = () => this.enter("result", GOLF_TIMING.result, () => this.afterStroke());
    if (rollMs) this.enter("rolling", rollMs, after);
    else after();
  }

  private afterStroke() {
    if (this.balls.every((b) => b.done)) return this.endHole();
    this.nextStroke();
  }

  private endHole() {
    const final = this.holeIdx === this.courses.length - 1;
    this.holePoints = {};
    for (const b of this.balls) {
      const strokes = b.holed ? b.strokes : GOLF.maxStrokes + 1;
      this.card[b.id].push(strokes);
      const pts = golfHolePoints(strokes, b.holed, final);
      this.holePoints[b.id] = pts;
      if (pts) this.ctx.addScore(b.id, pts);
    }
    this.twist = null;
    this.aims = {};
    this.enter("holeEnd", GOLF_TIMING.holeEnd, () => this.nextHole());
  }

  private finish() {
    this.awards = this.computeAwards();
    this.enter("final", null);
  }

  private computeAwards(): GolfAward[] {
    const best = (key: "aces" | "water" | "rams", min: number) => {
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
          ? { index: this.holeIdx, number: this.holeIdx + 1, total: this.courses.length, course: this.course.id, final: this.holeIdx === this.courses.length - 1 }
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
    });
  }
}

const round3 = (n: number) => Math.round(n * 1000) / 1000;

export const golfGame: GameDefinition = {
  info: getGame("golf")!,
  create: (ctx) => new GolfGame(ctx),
};
