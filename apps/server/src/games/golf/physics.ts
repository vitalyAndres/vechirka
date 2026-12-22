import {
  GOLF,
  GOLF_TRICK_FX,
  GOLF_TWIST_FX,
  golfCannonAngle,
  golfMoverAt,
  golfPinAt,
  pointInPoly,
  spinnerAngles,
  type GolfCoin,
  type GolfCourse,
  type GolfFx,
  type GolfSpinner,
  type GolfTrick,
  type Pt,
} from "@vechirka/shared";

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
  /** Пружність стін («Гумові борти») */
  wallBounce?: number;
  /** Куди переїхала лунка */
  pin?: Pt | null;
  /** Монети на полі й усе, чого вже немає (id — як у GolfPublic.gone) */
  coins?: GolfCoin[];
  gone?: ReadonlySet<string>;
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
  /** Події поля: монети, ящики, вибухи, постріли, політ */
  fx: GolfFx[];
  /** Монет зібрав кожен м'яч; бочок підірвав */
  coins: number[];
  booms: number[];
  /** Хто останнім штовхнув м'яч i (-1 — ніхто) */
  hitBy: number[];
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
  if (!c.open) for (let i = 0; i < c.shape.length; i++) {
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
  const near = (px: number, py: number, r: number) => Math.hypot(px - x, py - y) < r + GOLF.ballR + 2;
  for (const m of c.movers ?? []) if (segDist({ x1: m.a[0], y1: m.a[1], x2: m.b[0], y2: m.b[1], t: 0 }, x, y).d < m.r + GOLF.ballR + 2) return false;
  for (const b of c.blocks ?? []) if (rectNormal(b, x, y).d < GOLF.ballR + 2) return false;
  for (const g of c.gates ?? []) if (near(...g.button, GOLF.buttonR) || segDist({ x1: g.wall[0], y1: g.wall[1], x2: g.wall[2], y2: g.wall[3], t: 0 }, x, y).d < GOLF.ballR + WALL_T + 2) return false;
  if ((c.barrels ?? []).some((b) => near(...b, GOLF.barrelR)) || (c.burrows ?? []).some((b) => near(...b, GOLF.burrowR))) return false;
  if ((c.wells ?? []).some((w) => near(w.x, w.y, w.r)) || (c.cannons ?? []).some((k) => near(k.x, k.y, GOLF.cannonR))) return false;
  if ((c.portals ?? []).some((p) => near(...p.a, GOLF.portalR) || near(...p.b, GOLF.portalR))) return false;
  if ([...(c.ramps ?? []), ...(c.boosts ?? [])].some((q) => pointInPoly(x, y, q.poly))) return false;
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

/** Найближча точка прямокутника (центр і розміри): відстань і нормаль назовні; усередині d < 0 */
function rectNormal(b: { x: number; y: number; w: number; h: number }, x: number, y: number) {
  const px = x - b.x;
  const py = y - b.y;
  const ox = Math.abs(px) - b.w / 2;
  const oy = Math.abs(py) - b.h / 2;
  const sx = px < 0 ? -1 : 1;
  const sy = py < 0 ? -1 : 1;
  if (ox > 0 && oy > 0) {
    const d = Math.hypot(ox, oy) || 1;
    return { d, nx: (ox / d) * sx, ny: (oy / d) * sy };
  }
  return ox > oy ? { d: ox, nx: sx, ny: 0 } : { d: oy, nx: 0, ny: sy };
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

/** Скільки с летить м'яч, що злетів зі швидкістю v */
export const airTime = (v: number) => Math.min(1.1, (v / GOLF.maxSpeed) * GOLF.rampAir);

/** Рахує удар повністю: усі м'ячі рушають одночасно зі своїми швидкостями */
export function simulateStroke(course: GolfCourse, start: StrokeBall[], opts: StrokeOptions = {}): StrokeOutcome {
  /** air — скільки с ще летіти; armed — «Бомба» ще не вибухнула */
  const balls = start.map((b) => ({ ...b, air: 0, armed: b.trick === "bomb", cool: false }));
  type Ball = (typeof balls)[number];
  const n = balls.length;
  const segs = courseSegments(course);
  const border = courseSegments(course, false);
  const holed = balls.map(() => -1);
  const water = balls.map(() => -1);
  const rams = balls.map(() => 0);
  const coinsGot = balls.map(() => 0);
  const booms = balls.map(() => 0);
  const hitBy = balls.map(() => -1);
  const hits: [number, number, number][] = [];
  const fx: GolfFx[] = [];
  const frames: number[][] = [snapshot(balls)];
  const holeR = GOLF.holeR * (opts.holeScale ?? 1);
  const fr = opts.friction ?? 1;
  const wallK = opts.wallBounce ?? GOLF.wallBounce;
  const R = GOLF.ballR;
  const spinners = course.spinners ?? [];
  const movers = course.movers ?? [];
  const clock0 = opts.clock ?? 0;
  const gone = new Set(opts.gone);
  const blocks = (course.blocks ?? []).map((b, i) => ({ ...b, id: `k${i}` })).filter((b) => !gone.has(b.id));
  const barrels = (course.barrels ?? []).map(([x, y], i) => ({ x, y, id: `b${i}` })).filter((b) => !gone.has(b.id));
  const gates = (course.gates ?? []).map((g, i) => ({ ...g, id: `g${i}`, seg: { x1: g.wall[0], y1: g.wall[1], x2: g.wall[2], y2: g.wall[3], t: WALL_T } })).filter((g) => !gone.has(g.id));
  const coins = course.rule === "target" || course.rule === "sumo" ? [] : (opts.coins ?? []).map((c, i) => ({ ...c, id: `c${i}` })).filter((c) => !gone.has(c.id));
  let frame = 0;

  const cap = (b: Ball, max: number = GOLF.maxSpeed) => {
    const v = Math.hypot(b.vx, b.vy);
    if (v > max) {
      b.vx *= max / v;
      b.vy *= max / v;
    }
  };
  /** Відбити від нерухомого (або рухомого зі швидкістю vcx, vcy) тіла з нормаллю (nx, ny). Сила удару або 0 */
  const bounce = (b: Ball, nx: number, ny: number, k: number, vcx = 0, vcy = 0) => {
    const vn = (b.vx - vcx) * nx + (b.vy - vcy) * ny;
    if (vn >= 0) return 0;
    b.vx -= (1 + k) * vn * nx;
    b.vy -= (1 + k) * vn * ny;
    return -vn;
  };
  const drop = <T extends { id: string }>(list: T[], it: T, by: number) => {
    list.splice(list.indexOf(it), 1);
    gone.add(it.id);
    fx.push({ f: frame, k: "gone", id: it.id, b: by });
  };
  /** Підкинути: далі м'яч летить над перешкодами */
  const fly = (i: number, sec: number) => {
    balls[i].air = Math.max(balls[i].air, sec);
    fx.push({ f: frame, k: "air", b: i, to: frame + Math.ceil(sec / (SUB * EVERY)) });
  };
  /** Вибух розкидає всі м'ячі поруч (крім skip), трощить ящики й підриває сусідні бочки */
  const boom = (x: number, y: number, by: number, skip = -1) => {
    fx.push({ f: frame, k: "boom", x: Math.round(x), y: Math.round(y) });
    booms[by]++;
    balls.forEach((b, i) => {
      if (!b.active || i === skip) return;
      const d = Math.hypot(b.x - x, b.y - y);
      if (d > GOLF.boomR) return;
      const push = GOLF.boomPush * (1 - d / GOLF.boomR) + 180;
      const heavy = b.trick === "heavy" ? 0.35 : 1;
      b.vx += (d ? (b.x - x) / d : 1) * push * heavy;
      b.vy += (d ? (b.y - y) / d : 0) * push * heavy;
      cap(b);
    });
    for (const k of [...blocks]) if (Math.hypot(k.x - x, k.y - y) < GOLF.boomR * 0.6) drop(blocks, k, by);
    for (const k of [...barrels])
      if (gone.has(k.id) === false && Math.hypot(k.x - x, k.y - y) < GOLF.boomR * 0.75) {
        drop(barrels, k, by);
        boom(k.x, k.y, by);
      }
  };

  // «Стрибок»: у повітрі від самого удару
  balls.forEach((b, i) => {
    const v = Math.hypot(b.vx, b.vy);
    if (b.active && b.trick === "jump" && v > 0) fly(i, airTime(v) * 1.15);
  });

  let step = 0;
  for (let t = 0; t < MAX_TIME; t += SUB) {
    step++;
    frame = Math.ceil(step / EVERY);
    const now = clock0 + step * SUB;
    const [hx, hy] = golfPinAt(course, now, opts.pin);
    const mv = movers.map((m) => ({ r: m.r, ...golfMoverAt(m, now) }));
    let moving = false;
    /** Рухома перешкода відбиває й штовхає навіть м'яч, що стоїть */
    const moverHit = (b: Ball) => {
      let hit = -1;
      for (const m of mv) {
        const d = Math.hypot(b.x - m.x, b.y - m.y);
        if (d >= m.r + R || d === 0) continue;
        const nx = (b.x - m.x) / d;
        const ny = (b.y - m.y) / d;
        b.x = m.x + nx * (m.r + R);
        b.y = m.y + ny * (m.r + R);
        const p = bounce(b, nx, ny, 0.8, m.vx, m.vy);
        cap(b);
        if (p) hit = Math.max(hit, Math.min(1, p / GOLF.maxSpeed + 0.15));
      }
      return hit;
    };
    for (let i = 0; i < n; i++) {
      const b = balls[i];
      if (!b.active) continue;
      const ghost = b.trick === "ghost";
      let v = Math.hypot(b.vx, b.vy);
      if (v <= REST && b.air <= 0) {
        b.vx = b.vy = 0;
        if (b.armed) {
          b.armed = false;
          boom(b.x, b.y, i, i);
          moving = true;
        }
        // «Рятівник» тримає лише в русі
        if (b.trick === "ring" && (course.water ?? []).some((p) => pointInPoly(b.x, b.y, p))) {
          b.active = false;
          water[i] = frame;
          continue;
        }
        // Лопать млина чи вівця може штовхнути м'яч, що стоїть
        let pushed = ghost ? -1 : moverHit(b);
        for (const sp of ghost ? [] : spinners) pushed = Math.max(pushed, spinnerHit(b, sp, now));
        if (pushed < 0) continue;
        hits.push([frame, pushed, 0]);
        v = Math.hypot(b.vx, b.vy);
      }
      moving = true;
      if (b.air > 0) {
        // У повітрі: ні тертя, ні перешкод — лише зовнішній борт
        b.air -= SUB;
        b.x += b.vx * SUB;
        b.y += b.vy * SUB;
        for (const s of border) {
          const { d, cx, cy } = segDist(s, b.x, b.y);
          if (d >= R || d === 0) continue;
          b.x = cx + ((b.x - cx) / d) * R;
          b.y = cy + ((b.y - cy) / d) * R;
          bounce(b, (b.x - cx) / R, (b.y - cy) / R, wallK);
        }
        if (b.air > 0) continue;
        hits.push([frame, 0.25, 0]);
      }
      // Схили, вітер, магніт, планети — лише для того, що котиться
      let ax = 0;
      let ay = 0;
      for (const s of course.slopes ?? [])
        if (pointInPoly(b.x, b.y, s.poly)) {
          ax += s.ax;
          ay += s.ay;
        }
      for (const s of course.boosts ?? [])
        if (pointInPoly(b.x, b.y, s.poly)) {
          ax += s.dx * GOLF.boostA;
          ay += s.dy * GOLF.boostA;
        }
      for (const w of course.wells ?? []) {
        const d = Math.hypot(w.x - b.x, w.y - b.y);
        if (d >= w.R || d < 1) continue;
        const k = w.a * (1 - d / w.R) * 1.6;
        ax += ((w.x - b.x) / d) * k;
        ay += ((w.y - b.y) / d) * k;
      }
      if (opts.wind) {
        ax += opts.wind.x;
        ay += opts.wind.y;
      }
      if (!course.rule && (opts.magnet || b.trick === "magnet")) {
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

      // Монети
      for (const c of [...coins])
        if (Math.hypot(b.x - c.x, b.y - c.y) < GOLF.coinR + R) {
          coinsGot[i] += c.v;
          drop(coins, c, i);
        }
      // Лунка
      const dh = course.rule ? Infinity : Math.hypot(b.x - hx, b.y - hy);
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
      // Вода, чорна діра, край майданчика (і про всяк випадок — виліт за межі поля)
      if (
        (b.trick !== "ring" && (course.water ?? []).some((p) => pointInPoly(b.x, b.y, p))) ||
        (course.wells ?? []).some((w) => w.pit && Math.hypot(b.x - w.x, b.y - w.y) < w.r) ||
        !pointInPoly(b.x, b.y, course.shape)
      ) {
        b.active = false;
        b.vx = b.vy = 0;
        water[i] = frame;
        continue;
      }
      // Кнопка брами
      for (const g of [...gates]) if (Math.hypot(b.x - g.button[0], b.y - g.button[1]) < GOLF.buttonR + R * 0.4) drop(gates, g, i);
      // Трамплін
      for (const q of course.ramps ?? [])
        if (pointInPoly(b.x, b.y, q.poly)) {
          const along = b.vx * q.dx + b.vy * q.dy;
          if (along > GOLF.rampMin && along > 0.6 * Math.hypot(b.vx, b.vy) && nearExit(q, b.x, b.y)) fly(i, airTime(along));
        }
      // Портали, гармати, нори: поки м'яч не відкотився, вдруге не ловлять
      let near = false;
      const speed = Math.hypot(b.vx, b.vy) || 1;
      const exit = (x: number, y: number, off: number) => {
        b.x = x + (b.vx / speed) * off;
        b.y = y + (b.vy / speed) * off;
        b.cool = near = true;
      };
      for (const p of course.portals ?? [])
        for (const [from, to] of [
          [p.a, p.b],
          [p.b, p.a],
        ] as const) {
          const d = Math.hypot(b.x - from[0], b.y - from[1]);
          if (d < GOLF.portalR + R) near = true;
          if (!b.cool && d < GOLF.portalR * 0.7) exit(to[0], to[1], GOLF.portalR + R + 4);
        }
      const holes = course.burrows ?? [];
      for (let k = 0; k < holes.length; k++) {
        const d = Math.hypot(b.x - holes[k][0], b.y - holes[k][1]);
        if (d < GOLF.burrowR + R) near = true;
        if (b.cool || d > GOLF.burrowR * 0.75 || speed > 1100) continue;
        // Кріт сам вирішує, звідки викинути: вихід залежить від годинника
        const out = holes[(k + 1 + (Math.floor(now * 3) % (holes.length - 1))) % holes.length];
        const v2 = Math.max(260, speed * 0.7);
        b.vx *= v2 / speed;
        b.vy *= v2 / speed;
        exit(out[0], out[1], 0);
        b.x += (b.vx / v2) * (GOLF.burrowR + R + 4);
        b.y += (b.vy / v2) * (GOLF.burrowR + R + 4);
        break;
      }
      for (const c of course.cannons ?? []) {
        const d = Math.hypot(b.x - c.x, b.y - c.y);
        if (d < GOLF.cannonR + R) near = true;
        if (b.cool || d > GOLF.cannonR) continue;
        const a = golfCannonAngle(c, now);
        b.vx = Math.cos(a) * c.speed;
        b.vy = Math.sin(a) * c.speed;
        b.x = c.x + Math.cos(a) * GOLF.cannonR;
        b.y = c.y + Math.sin(a) * GOLF.cannonR;
        b.cool = near = true;
        fx.push({ f: frame, k: "fire", x: c.x, y: c.y });
        fly(i, c.fly / c.speed);
      }
      if (!near) b.cool = false;
      if (b.air > 0) continue;
      // Стіни й зачинені брами
      for (const s of ghost ? border : gates.length ? [...segs, ...gates.map((g) => g.seg)] : segs) {
        const { d, cx, cy } = segDist(s, b.x, b.y);
        const min = R + s.t;
        if (d >= min || d === 0) continue;
        const nx = (b.x - cx) / d;
        const ny = (b.y - cy) / d;
        b.x = cx + nx * min;
        b.y = cy + ny * min;
        const p = bounce(b, nx, ny, wallK);
        cap(b);
        if (p > 60) hits.push([frame, Math.min(1, p / GOLF.maxSpeed), 0]);
      }
      if (ghost) continue;
      // Млини й рухомі перешкоди
      for (const sp of spinners) {
        const h = spinnerHit(b, sp, now);
        if (h >= 0) hits.push([frame, h, 0]);
      }
      const mh = moverHit(b);
      if (mh >= 0) hits.push([frame, mh, 0]);
      // Ящики
      for (const k of [...blocks]) {
        const q = rectNormal(k, b.x, b.y);
        if (q.d >= R) continue;
        b.x += q.nx * (R - q.d);
        b.y += q.ny * (R - q.d);
        const vn = -(b.vx * q.nx + b.vy * q.ny);
        if (vn <= 0) continue;
        if (vn > GOLF.crateBreak) {
          // Ящик забирає частину розгону, але дорогу дає
          const keep = b.trick === "heavy" ? 0.95 : 0.72;
          b.vx *= keep;
          b.vy *= keep;
          drop(blocks, k, i);
        } else bounce(b, q.nx, q.ny, 0.4);
        hits.push([frame, Math.min(1, vn / GOLF.maxSpeed), 0]);
      }
      // Бочки
      for (const k of [...barrels]) {
        const d = Math.hypot(b.x - k.x, b.y - k.y);
        if (gone.has(k.id) || d >= GOLF.barrelR + R || d === 0) continue;
        const nx = (b.x - k.x) / d;
        const ny = (b.y - k.y) / d;
        b.x = k.x + nx * (GOLF.barrelR + R);
        b.y = k.y + ny * (GOLF.barrelR + R);
        if (bounce(b, nx, ny, 0.3) > 90) {
          drop(barrels, k, i);
          boom(k.x, k.y, i);
        }
      }
      // Бампери й планети
      for (const bp of [...(course.bumpers ?? []), ...(course.wells ?? []).filter((w) => !w.pit)]) {
        const d = Math.hypot(b.x - bp.x, b.y - bp.y);
        const min = bp.r + R;
        if (d >= min || d === 0) continue;
        const nx = (b.x - bp.x) / d;
        const ny = (b.y - bp.y) / d;
        b.x = bp.x + nx * min;
        b.y = bp.y + ny * min;
        const p = bounce(b, nx, ny, "a" in bp ? 0.5 : GOLF.bumperBounce);
        cap(b);
        if (p > ("a" in bp ? 60 : 0)) hits.push([frame, Math.min(1, p / GOLF.maxSpeed + 0.2), 0]);
      }
    }
    // М'ячі між собою: пружно; маси рівні, лише «Чавун» важчий
    for (let i = 0; i < n; i++) {
      const a = balls[i];
      if (!a.active || a.trick === "ghost" || a.air > 0) continue;
      for (let j = i + 1; j < n; j++) {
        const b = balls[j];
        if (!b.active || b.trick === "ghost" || b.air > 0) continue;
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
        hits.push([frame, Math.min(1, rel / GOLF.maxSpeed), 1]);
        moving = true;
        hitBy[i] = j;
        hitBy[j] = i;
        for (const [k, q] of [
          [i, a],
          [j, b],
        ] as const)
          if (q.armed) {
            q.armed = false;
            boom(q.x, q.y, k, k);
          }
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
    fx,
    coins: coinsGot,
    booms,
    hitBy,
    duration: frames.length * GOLF_TRACK_STEP,
    time: step * SUB,
  };
}

/** Чи м'яч уже на верхньому краї трампліна (остання третина за ходом) */
function nearExit(q: { poly: Pt[]; dx: number; dy: number }, x: number, y: number) {
  const along = q.poly.map(([px, py]) => px * q.dx + py * q.dy);
  const lo = Math.min(...along);
  const hi = Math.max(...along);
  return x * q.dx + y * q.dy > hi - (hi - lo) / 3;
}

function snapshot(balls: { x: number; y: number }[]) {
  const row: number[] = [];
  for (const b of balls) row.push(Math.round(b.x), Math.round(b.y));
  return row;
}
