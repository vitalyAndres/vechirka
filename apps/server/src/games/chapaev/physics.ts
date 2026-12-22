import { BOARD, CHAPAEV_FX, boardBounds, type ChapaevArena } from "@vechirka/shared";

export interface Body {
  x: number;
  y: number;
  r: number;
  m: number;
  /** На дошці й бере участь у зіткненнях */
  alive: boolean;
  bomb?: boolean;
}

export interface Launch {
  body: number;
  vx: number;
  vy: number;
}

export interface VolleyOptions {
  arena?: ChapaevArena;
  /** Скільки рядів дошки вже обсипалось */
  ring?: number;
  /** Напрям вітру, одиничний вектор */
  wind?: { x: number; y: number } | null;
  pickups?: { id: number; x: number; y: number }[];
  /** З якого індексу йдуть ядра: вони не підбирають знахідок */
  ballsFrom?: number;
}

export interface VolleyOutcome {
  /** Кінцеві положення */
  bodies: { x: number; y: number; live: boolean }[];
  /** Індекси тіл, що злетіли */
  fell: number[];
  frames: number[][];
  out: number[];
  /** [кадр, сила 0…1, x, y] */
  hits: [number, number, number, number][];
  booms: [number, number, number][];
  /** Знахідки: хто й на якому кадрі підібрав */
  taken: { frame: number; id: number; body: number }[];
  /** Які бомби вибухнули */
  exploded: number[];
  /** Тривалість руху, мс */
  duration: number;
  /** Хто востаннє рухав тіло (індекс того, що запустили, або -1) — кому зарахувати збите */
  mover: number[];
}

const SUB = 1 / 240;
/** Кадр траєкторії кожні 8 підкроків (30 к/с) */
const EVERY = 8;
export const TRACK_STEP = Math.round(SUB * EVERY * 1000);
const MAX_TIME = 6;
const REST = 4;
/** Пружність зіткнення шашок, мурів і пеньків */
const BOUNCE = 0.93;
const WALL_BOUNCE = 0.8;
const PEG_BOUNCE = 1.18;
/** Швидше шашки не літають, навіть від пеньків */
const V_MAX = BOARD.maxSpeed * 1.35;
/** Скільки ще «падає» шашка за краєм (для анімації), с */
const FALL_TAIL = 0.35;

/**
 * Рахує залп повністю: кожне запущене тіло отримує свою швидкість тієї ж миті.
 * Шашка падає, коли її центр виходить за край дошки або в провалля.
 */
export function simulateVolley(start: Body[], launches: Launch[], opts: VolleyOptions = {}): VolleyOutcome {
  const { arena, wind } = opts;
  const { min, max } = boardBounds(opts.ring ?? 0);
  const bodies = start.map((d) => ({ ...d, vx: 0, vy: 0, live: d.alive, bomb: !!d.bomb }));
  const mover = start.map(() => -1);
  for (const l of launches) {
    bodies[l.body].vx = l.vx;
    bodies[l.body].vy = l.vy;
    mover[l.body] = l.body;
  }
  const inside = (b: { x: number; y: number }) => b.x >= min && b.x <= max && b.y >= min && b.y <= max;
  const inHole = (b: { x: number; y: number }) => !!arena?.holes.some((h) => Math.hypot(b.x - h.x, b.y - h.y) < h.r);
  /** Мури стоять лише на цілій дошці: з крайнім рядом падають і вони */
  const walls = opts.ring ? [] : (arena?.walls ?? []);
  const pegs = (arena?.pegs ?? []).filter(inside);
  const snow = arena?.snow ?? [];
  const pickups = [...(opts.pickups ?? [])];
  const balls = opts.ballsFrom ?? bodies.length;

  const fallingSince = new Map<number, number>();
  const out = start.map(() => -1);
  const hits: VolleyOutcome["hits"] = [];
  const booms: VolleyOutcome["booms"] = [];
  const taken: VolleyOutcome["taken"] = [];
  const exploded: number[] = [];
  const snapshot = () => bodies.flatMap((b) => [Math.round(b.x), Math.round(b.y)]);
  const frames: number[][] = [snapshot()];
  const baseDecel = BOARD.friction * (arena?.friction ?? 1) * SUB;
  const wx = (wind?.x ?? 0) * CHAPAEV_FX.wind * SUB;
  const wy = (wind?.y ?? 0) * CHAPAEV_FX.wind * SUB;
  let step = 0;
  const frame = () => Math.ceil(step / EVERY);
  const hit = (power: number, x: number, y: number) => {
    if (power > 0.02) hits.push([frame(), Math.round(Math.min(1, power) * 100) / 100, Math.round(x), Math.round(y)]);
  };

  function explode(i: number) {
    const c = bodies[i];
    c.bomb = false;
    c.vx = c.vy = 0;
    exploded.push(i);
    booms.push([frame(), Math.round(c.x), Math.round(c.y)]);
    for (let k = 0; k < bodies.length; k++) {
      const b = bodies[k];
      if (k === i || !b.live) continue;
      const dx = b.x - c.x;
      const dy = b.y - c.y;
      const d = Math.hypot(dx, dy) || 1;
      if (d > CHAPAEV_FX.blastR) continue;
      const v = (CHAPAEV_FX.blastV * (1 - (0.6 * d) / CHAPAEV_FX.blastR)) / Math.sqrt(b.m);
      b.vx += (dx / d) * v;
      b.vy += (dy / d) * v;
      if (mover[i] >= 0) mover[k] = mover[i];
    }
  }

  /** Відскок від нерухомого: n — нормаль від перешкоди до шашки */
  function bounceOff(b: (typeof bodies)[0], nx: number, ny: number, k: number) {
    const vn = b.vx * nx + b.vy * ny;
    if (vn >= 0) return;
    b.vx -= (1 + k) * vn * nx;
    b.vy -= (1 + k) * vn * ny;
    hit(-vn / BOARD.maxSpeed, b.x - nx * b.r, b.y - ny * b.r);
  }

  for (let t = 0; t < MAX_TIME; t += SUB) {
    step++;
    let moving = false;
    for (let i = 0; i < bodies.length; i++) {
      const b = bodies[i];
      if (!b.live && !fallingSince.has(i)) continue;
      let v = Math.hypot(b.vx, b.vy);
      // Вітер підхоплює лише те, що вже котиться; важке — менше
      if (v > REST && (wx || wy)) {
        b.vx += wx / b.m;
        b.vy += wy / b.m;
        v = Math.hypot(b.vx, b.vy);
      }
      if (v > 0) {
        const drift = snow.find((s) => Math.hypot(b.x - s.x, b.y - s.y) < s.r);
        const decel = baseDecel * (drift?.k ?? 1);
        const k = v <= decel ? 0 : Math.min(v - decel, V_MAX) / v;
        b.vx *= k;
        b.vy *= k;
        b.x += b.vx * SUB;
        b.y += b.vy * SUB;
      }
      if (b.live && v > 0) {
        for (const p of pegs) {
          const d = Math.hypot(b.x - p.x, b.y - p.y) || 1;
          if (d >= b.r + p.r) continue;
          const nx = (b.x - p.x) / d;
          const ny = (b.y - p.y) / d;
          b.x = p.x + nx * (b.r + p.r);
          b.y = p.y + ny * (b.r + p.r);
          bounceOff(b, nx, ny, PEG_BOUNCE);
        }
        for (const [x1, y1, x2, y2] of walls) {
          const len2 = (x2 - x1) ** 2 + (y2 - y1) ** 2;
          const u = Math.max(0, Math.min(1, ((b.x - x1) * (x2 - x1) + (b.y - y1) * (y2 - y1)) / len2));
          const px = x1 + u * (x2 - x1);
          const py = y1 + u * (y2 - y1);
          const d = Math.hypot(b.x - px, b.y - py) || 1;
          const need = b.r + CHAPAEV_FX.wall;
          if (d >= need) continue;
          const nx = (b.x - px) / d;
          const ny = (b.y - py) / d;
          b.x = px + nx * need;
          b.y = py + ny * need;
          bounceOff(b, nx, ny, WALL_BOUNCE);
        }
        if (i < balls)
          for (let k = pickups.length - 1; k >= 0; k--)
            if (Math.hypot(b.x - pickups[k].x, b.y - pickups[k].y) < b.r + CHAPAEV_FX.pickupR * 0.6) taken.push({ frame: frame(), id: pickups.splice(k, 1)[0].id, body: i });
      }
      if (b.live) {
        const hole = inHole(b);
        if (hole || !inside(b)) {
          b.live = false;
          fallingSince.set(i, t);
          out[i] = frame();
          // У проваллі шашка вже нікуди не їде
          if (hole) {
            b.vx *= 0.2;
            b.vy *= 0.2;
          }
        }
      }
      if (fallingSince.has(i)) {
        if (t - fallingSince.get(i)! > FALL_TAIL) {
          fallingSince.delete(i);
          b.vx = b.vy = 0;
        } else moving = true;
      }
      if (b.live && v > REST) moving = true;
    }
    // Зіткнення: пружний удар уздовж лінії центрів
    for (let i = 0; i < bodies.length; i++) {
      const a = bodies[i];
      if (!a.live) continue;
      for (let j = i + 1; j < bodies.length; j++) {
        const b = bodies[j];
        if (!b.live) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const reach = a.r + b.r;
        const d2 = dx * dx + dy * dy;
        if (d2 >= reach * reach || d2 === 0) continue;
        const d = Math.sqrt(d2);
        const nx = dx / d;
        const ny = dy / d;
        // Розсуваємо, щоб не злипались: легшу — далі
        const push = reach - d;
        const total = a.m + b.m;
        a.x -= nx * push * (b.m / total);
        a.y -= ny * push * (b.m / total);
        b.x += nx * push * (a.m / total);
        b.y += ny * push * (a.m / total);
        const rel = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
        if (rel <= 0) continue;
        // Швидша штовхає повільнішу — їй і рахуємо, що буде далі
        const [from, to] = Math.hypot(a.vx, a.vy) >= Math.hypot(b.vx, b.vy) ? [i, j] : [j, i];
        if (mover[from] >= 0) mover[to] = mover[from];
        const jn = ((1 + BOUNCE) * rel) / (1 / a.m + 1 / b.m);
        a.vx -= (jn / a.m) * nx;
        a.vy -= (jn / a.m) * ny;
        b.vx += (jn / b.m) * nx;
        b.vy += (jn / b.m) * ny;
        hit(rel / BOARD.maxSpeed, a.x + nx * a.r, a.y + ny * a.r);
        for (const k of [i, j]) if (bodies[k].bomb) explode(k);
        moving = true;
      }
    }
    if (step % EVERY === 0) frames.push(snapshot());
    if (!moving) break;
  }
  if (step % EVERY !== 0) frames.push(snapshot());
  return {
    bodies: bodies.map(({ x, y, live }) => ({ x, y, live })),
    fell: out.flatMap((f, i) => (f >= 0 ? [i] : [])),
    frames,
    out,
    hits,
    booms,
    taken,
    exploded,
    duration: frames.length * TRACK_STEP,
    mover,
  };
}
