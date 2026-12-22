import { GOLF, GOLF_TRICK_FX, GOLF_TWIST_FX, pointInPoly, spinnerAngles, type GolfCourse, type GolfSpinner, type GolfTrick } from "@vechirka/shared";

export interface StrokeBall {
  x: number;
  y: number;
  /** На полі й бере участь (не в лунці) */
  active: boolean;
  vx: number;
  vy: number;
  /** Прийом цього удару */
  trick?: GolfTrick;
}

export interface StrokeOptions {
  /** Множник тертя */
  friction?: number;
  /** Вітер — прискорення рухомих м'ячів, од/с² */
  wind?: { x: number; y: number };
  /** Множник радіуса лунки */
  holeScale?: number;
  magnet?: boolean;
  /** Годинник лунки на початку удару (с) — від нього кут млинів */
  clock?: number;
}

export interface StrokeOutcome {
  /** Кінцеві положення (для м'ячів у воді — де впали; вертає гра) */
  pos: { x: number; y: number }[];
  holed: number[];
  water: number[];
  frames: number[][];
  hits: [number, number, number][];
  /** Скільки разів м'яч, швидший за іншого, вдарив чужий м'яч */
  rams: number[];
  duration: number;
  /** Скільки секунд тривала симуляція (на стільки посувається годинник лунки) */
  time: number;
}

const SUB = 1 / 240;
export const GOLF_FRAME_T = SUB * 8;
const EVERY = 8;
export const GOLF_TRACK_STEP = Math.round(SUB * EVERY * 1000);
const MAX_TIME = 9;
const REST = 6;
const WALL_T = 7;

interface Seg {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  /** Товщина (половина) */
  t: number;
}

export function courseSegments(c: GolfCourse, withWalls = true): Seg[] {
  const segs: Seg[] = [];
  for (let i = 0; i < c.shape.length; i++) {
    const [x1, y1] = c.shape[i];
    const [x2, y2] = c.shape[(i + 1) % c.shape.length];
    segs.push({ x1, y1, x2, y2, t: 0 });
  }
  if (withWalls) for (const [x1, y1, x2, y2] of c.walls ?? []) segs.push({ x1, y1, x2, y2, t: WALL_T });
  return segs;
}

/** Чи може м'яч стояти в цій точці (на полі, не у воді, не в стіні чи бампері) */
export function freeSpot(c: GolfCourse, x: number, y: number): boolean {
  if (!pointInPoly(x, y, c.shape)) return false;
  if ((c.water ?? []).some((w) => pointInPoly(x, y, w))) return false;
  for (const s of courseSegments(c)) if (segDist(s, x, y).d < GOLF.ballR + s.t + 2) return false;
  for (const b of c.bumpers ?? []) if (Math.hypot(b.x - x, b.y - y) < b.r + GOLF.ballR + 2) return false;
  for (const s of c.spinners ?? []) if (Math.hypot(s.x - x, s.y - y) < s.len + GOLF.spinnerT + GOLF.ballR + 2) return false;
  return true;
}

/** Удар лопаті млина: відштовхує м'яч з урахуванням швидкості лопаті. Повертає силу удару або -1 */
function spinnerHit(b: { x: number; y: number; vx: number; vy: number }, sp: GolfSpinner, t: number): number {
  let hit = -1;
  const min = GOLF.ballR + GOLF.spinnerT;
  for (const a of spinnerAngles(sp, t)) {
    const seg = { x1: sp.x, y1: sp.y, x2: sp.x + Math.cos(a) * sp.len, y2: sp.y + Math.sin(a) * sp.len, t: GOLF.spinnerT };
    const { d, cx, cy } = segDist(seg, b.x, b.y);
    if (d >= min || d === 0) continue;
    const nx = (b.x - cx) / d;
    const ny = (b.y - cy) / d;
    b.x = cx + nx * min;
    b.y = cy + ny * min;
    // Швидкість точки лопаті: ω × r
    const vcx = -sp.speed * (cy - sp.y);
    const vcy = sp.speed * (cx - sp.x);
    const vn = (b.vx - vcx) * nx + (b.vy - vcy) * ny;
    if (vn < 0) {
      b.vx -= (1 + GOLF.wallBounce) * vn * nx;
      b.vy -= (1 + GOLF.wallBounce) * vn * ny;
      const sp2 = Math.hypot(b.vx, b.vy);
      if (sp2 > GOLF.maxSpeed) {
        b.vx *= GOLF.maxSpeed / sp2;
        b.vy *= GOLF.maxSpeed / sp2;
      }
      hit = Math.max(hit, Math.min(1, -vn / GOLF.maxSpeed + 0.15));
    }
  }
  return hit;
}

function segDist(s: Seg, x: number, y: number) {
  const dx = s.x2 - s.x1;
  const dy = s.y2 - s.y1;
  const len2 = dx * dx + dy * dy || 1;
  const k = Math.max(0, Math.min(1, ((x - s.x1) * dx + (y - s.y1) * dy) / len2));
  const cx = s.x1 + dx * k;
  const cy = s.y1 + dy * k;
  return { d: Math.hypot(x - cx, y - cy), cx, cy };
}

/** Рахує удар повністю: усі м'ячі рушають одночасно зі своїми швидкостями */
export function simulateStroke(course: GolfCourse, start: StrokeBall[], opts: StrokeOptions = {}): StrokeOutcome {
  const balls = start.map((b) => ({ ...b }));
  const n = balls.length;
  const segs = courseSegments(course);
  const border = courseSegments(course, false);
  const holed = balls.map(() => -1);
  const water = balls.map(() => -1);
  const rams = balls.map(() => 0);
  const hits: [number, number, number][] = [];
  const frames: number[][] = [snapshot(balls)];
  const portalCool = balls.map(() => false);
  const holeR = GOLF.holeR * (opts.holeScale ?? 1);
  const [hx, hy] = course.hole;
  const fr = opts.friction ?? 1;
  const R = GOLF.ballR;
  const spinners = course.spinners ?? [];
  const clock0 = opts.clock ?? 0;

  let step = 0;
  for (let t = 0; t < MAX_TIME; t += SUB) {
    step++;
    const frame = Math.ceil(step / EVERY);
    const now = clock0 + step * SUB;
    let moving = false;
    for (let i = 0; i < n; i++) {
      const b = balls[i];
      if (!b.active) continue;
      const ghost = b.trick === "ghost";
      let v = Math.hypot(b.vx, b.vy);
      if (v <= REST) {
        b.vx = b.vy = 0;
        // Лопать млина може штовхнути м'яч, що стоїть
        let pushed = -1;
        for (const sp of spinners) pushed = Math.max(pushed, spinnerHit(b, sp, now));
        if (pushed < 0) continue;
        hits.push([frame, pushed, 0]);
        v = Math.hypot(b.vx, b.vy);
      }
      // Схили, вітер, магніт — лише для того, що котиться
      let ax = 0;
      let ay = 0;
      for (const s of course.slopes ?? [])
        if (pointInPoly(b.x, b.y, s.poly)) {
          ax += s.ax;
          ay += s.ay;
        }
      if (opts.wind) {
        ax += opts.wind.x;
        ay += opts.wind.y;
      }
      if (opts.magnet || b.trick === "magnet") {
        const { magnetR, magnetA } = b.trick === "magnet" ? GOLF_TRICK_FX : GOLF_TWIST_FX;
        const d = Math.hypot(hx - b.x, hy - b.y);
        if (d < magnetR && d > 1) {
          const k = magnetA * (1 - d / magnetR) * 2;
          ax += ((hx - b.x) / d) * k;
          ay += ((hy - b.y) / d) * k;
        }
      }
      b.vx += ax * SUB;
      b.vy += ay * SUB;
      v = Math.hypot(b.vx, b.vy);
      const sand = (course.sand ?? []).some((p) => pointInPoly(b.x, b.y, p));
      const ice = !sand && (course.ice ?? []).some((p) => pointInPoly(b.x, b.y, p));
      const decel = (sand ? GOLF.sandFriction : GOLF.friction * fr * (ice ? GOLF.iceFriction : 1)) * SUB;
      const k = v <= decel ? 0 : (v - decel) / v;
      b.vx *= k;
      b.vy *= k;
      b.x += b.vx * SUB;
      b.y += b.vy * SUB;
      moving = true;

      // Лунка
      const dh = Math.hypot(b.x - hx, b.y - hy);
      if (dh < holeR) {
        if (dh < holeR * 0.85 && v < GOLF.captureSpeed * Math.max(1, (opts.holeScale ?? 1) * 0.8)) {
          b.active = false;
          b.x = hx;
          b.y = hy;
          b.vx = b.vy = 0;
          holed[i] = frame;
          continue;
        }
        // Пролітає над лункою — трохи гальмує
        b.vx *= 0.992;
        b.vy *= 0.992;
      }
      // Вода (і про всяк випадок — виліт за межі поля)
      if ((course.water ?? []).some((p) => pointInPoly(b.x, b.y, p)) || !pointInPoly(b.x, b.y, course.shape)) {
        b.active = false;
        b.vx = b.vy = 0;
        water[i] = frame;
        continue;
      }
      // Портали
      let near = false;
      for (const p of course.portals ?? [])
        for (const [from, to] of [
          [p.a, p.b],
          [p.b, p.a],
        ] as const) {
          const d = Math.hypot(b.x - from[0], b.y - from[1]);
          if (d < GOLF.portalR + R) near = true;
          if (!portalCool[i] && d < GOLF.portalR * 0.7) {
            const vv = Math.hypot(b.vx, b.vy) || 1;
            b.x = to[0] + (b.vx / vv) * (GOLF.portalR + R + 4);
            b.y = to[1] + (b.vy / vv) * (GOLF.portalR + R + 4);
            portalCool[i] = true;
            near = true;
          }
        }
      if (!near) portalCool[i] = false;
      // Стіни
      for (const s of ghost ? border : segs) {
        const { d, cx, cy } = segDist(s, b.x, b.y);
        const min = R + s.t;
        if (d >= min || d === 0) continue;
        const nx = (b.x - cx) / d;
        const ny = (b.y - cy) / d;
        b.x = cx + nx * min;
        b.y = cy + ny * min;
        const vn = b.vx * nx + b.vy * ny;
        if (vn < 0) {
          b.vx -= (1 + GOLF.wallBounce) * vn * nx;
          b.vy -= (1 + GOLF.wallBounce) * vn * ny;
          if (-vn > 60) hits.push([frame, Math.min(1, -vn / GOLF.maxSpeed), 0]);
        }
      }
      // Млини
      for (const sp of ghost ? [] : spinners) {
        const h = spinnerHit(b, sp, now);
        if (h >= 0) hits.push([frame, h, 0]);
      }
      // Бампери
      for (const bp of ghost ? [] : (course.bumpers ?? [])) {
        const dx = b.x - bp.x;
        const dy = b.y - bp.y;
        const d = Math.hypot(dx, dy);
        const min = bp.r + R;
        if (d >= min || d === 0) continue;
        const nx = dx / d;
        const ny = dy / d;
        b.x = bp.x + nx * min;
        b.y = bp.y + ny * min;
        const vn = b.vx * nx + b.vy * ny;
        if (vn < 0) {
          b.vx -= (1 + GOLF.bumperBounce) * vn * nx;
          b.vy -= (1 + GOLF.bumperBounce) * vn * ny;
          const sp = Math.hypot(b.vx, b.vy);
          if (sp > GOLF.maxSpeed) {
            b.vx *= GOLF.maxSpeed / sp;
            b.vy *= GOLF.maxSpeed / sp;
          }
          hits.push([frame, Math.min(1, -vn / GOLF.maxSpeed + 0.2), 0]);
        }
      }
    }
    // М'ячі між собою: пружно; маси рівні, лише «Чавун» важчий
    for (let i = 0; i < n; i++) {
      const a = balls[i];
      if (!a.active || a.trick === "ghost") continue;
      for (let j = i + 1; j < n; j++) {
        const b = balls[j];
        if (!b.active || b.trick === "ghost") continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d2 = dx * dx + dy * dy;
        if (d2 >= 4 * R * R || d2 === 0) continue;
        const d = Math.sqrt(d2);
        const nx = dx / d;
        const ny = dy / d;
        const ma = a.trick === "heavy" ? GOLF_TRICK_FX.heavyMass : 1;
        const mb = b.trick === "heavy" ? GOLF_TRICK_FX.heavyMass : 1;
        const ka = mb / (ma + mb);
        const kb = ma / (ma + mb);
        const push = 2 * R - d;
        a.x -= nx * push * ka;
        a.y -= ny * push * ka;
        b.x += nx * push * kb;
        b.y += ny * push * kb;
        const rel = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
        if (rel <= 0) continue;
        const jn = (1 + 0.92) * rel;
        if (Math.hypot(a.vx, a.vy) >= Math.hypot(b.vx, b.vy)) rams[i]++;
        else rams[j]++;
        a.vx -= jn * ka * nx;
        a.vy -= jn * ka * ny;
        b.vx += jn * kb * nx;
        b.vy += jn * kb * ny;
        hits.push([Math.ceil(step / EVERY), Math.min(1, rel / GOLF.maxSpeed), 1]);
        moving = true;
      }
    }
    if (step % EVERY === 0) frames.push(snapshot(balls));
    if (!moving) break;
  }
  if (step % EVERY !== 0) frames.push(snapshot(balls));
  return {
    pos: balls.map((b) => ({ x: Math.round(b.x), y: Math.round(b.y) })),
    holed,
    water,
    frames,
    hits,
    rams,
    duration: frames.length * GOLF_TRACK_STEP,
    time: step * SUB,
  };
}

function snapshot(balls: { x: number; y: number }[]) {
  const row: number[] = [];
  for (const b of balls) row.push(Math.round(b.x), Math.round(b.y));
  return row;
}
