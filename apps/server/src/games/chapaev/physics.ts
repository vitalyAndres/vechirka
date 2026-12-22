import { BOARD, CHAPAEV_TWIST_FX } from "@vechirka/shared";

export interface Body {
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** На дошці й бере участь у зіткненнях */
  live: boolean;
}

export interface ShotOutcome {
  /** Кінцеві положення (для тих, хто лишився) */
  bodies: Body[];
  /** Індекси шашок, що злетіли цим ударом */
  fell: number[];
  frames: number[][];
  out: number[];
  hits: [number, number][];
  /** Тривалість руху, мс */
  duration: number;
  /** Вибух бомби: [кадр, x, y] */
  boom?: [number, number, number];
  /** Чия шашка-снаряд останньою рухала цю (індекс шашки або -1) — кому зарахувати збиту */
  mover: number[];
}

export interface Launch {
  disc: number;
  vx: number;
  vy: number;
}

export interface ShotOptions {
  /** «Залп»: ще шашки, що стартують тієї ж миті */
  also?: Launch[];
  /** Множник тертя (лід < 1) */
  friction?: number;
  /** Вітер: прискорення рухомих шашок, од/с² */
  wind?: { x: number; y: number };
  /** Шашка, що б'є, вибухає від першого зіткнення */
  bomb?: boolean;
}

const SUB = 1 / 240;
/** Кадр траєкторії кожні 8 підкроків (30 к/с) */
const EVERY = 8;
export const TRACK_STEP = Math.round(SUB * EVERY * 1000);
const MAX_TIME = 7;
const REST = 4;
/** Пружність зіткнення шашок */
const BOUNCE = 0.93;
/** Скільки ще «падає» шашка за краєм (для анімації), с */
const FALL_TAIL = 0.35;

const onBoard = (b: Body) => b.x >= 0 && b.x <= BOARD.size && b.y >= 0 && b.y <= BOARD.size;

/**
 * Рахує удар повністю: шашка `disc` отримує швидкість (vx, vy).
 * Шашка падає, коли її центр виходить за край дошки.
 */
export function simulateShot(start: { x: number; y: number; alive: boolean }[], disc: number, vx: number, vy: number, opts: ShotOptions = {}): ShotOutcome {
  const bodies: Body[] = start.map((d) => ({ x: d.x, y: d.y, vx: 0, vy: 0, live: d.alive }));
  const mover = start.map(() => -1);
  for (const l of [{ disc, vx, vy }, ...(opts.also ?? [])]) {
    bodies[l.disc].vx = l.vx;
    bodies[l.disc].vy = l.vy;
    mover[l.disc] = l.disc;
  }
  const fallingSince = new Map<number, number>();
  const out = start.map(() => -1);
  const hits: [number, number][] = [];
  const frames: number[][] = [snapshot(bodies)];
  const R2 = BOARD.discR * 2;
  const decel = BOARD.friction * (opts.friction ?? 1) * SUB;
  const wx = (opts.wind?.x ?? 0) * SUB;
  const wy = (opts.wind?.y ?? 0) * SUB;
  let boom: [number, number, number] | undefined;

  let t = 0;
  let step = 0;
  for (; t < MAX_TIME; t += SUB) {
    step++;
    let moving = false;
    for (let i = 0; i < bodies.length; i++) {
      const b = bodies[i];
      if (!b.live && !fallingSince.has(i)) continue;
      let v = Math.hypot(b.vx, b.vy);
      // Вітер підхоплює лише те, що вже котиться
      if (v > REST && (wx || wy)) {
        b.vx += wx;
        b.vy += wy;
        v = Math.hypot(b.vx, b.vy);
      }
      if (v > 0) {
        const k = v <= decel ? 0 : (v - decel) / v;
        b.vx *= k;
        b.vy *= k;
        b.x += b.vx * SUB;
        b.y += b.vy * SUB;
      }
      if (b.live && !onBoard(b)) {
        b.live = false;
        fallingSince.set(i, t);
        out[i] = Math.ceil(step / EVERY);
      }
      if (fallingSince.has(i) && t - fallingSince.get(i)! > FALL_TAIL) {
        fallingSince.delete(i);
        b.vx = b.vy = 0;
      }
      if (b.live && v > REST) moving = true;
      if (fallingSince.has(i)) moving = true;
    }
    // Зіткнення: рівні маси, пружний удар уздовж лінії центрів
    for (let i = 0; i < bodies.length; i++) {
      const a = bodies[i];
      if (!a.live) continue;
      for (let j = i + 1; j < bodies.length; j++) {
        const b = bodies[j];
        if (!b.live) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d2 = dx * dx + dy * dy;
        if (d2 >= R2 * R2 || d2 === 0) continue;
        if (opts.bomb && !boom && (i === disc || j === disc)) {
          explode(bodies, disc);
          boom = [Math.ceil(step / EVERY), Math.round(bodies[disc].x), Math.round(bodies[disc].y)];
          hits.push([boom[0], 1]);
          moving = true;
          continue;
        }
        const d = Math.sqrt(d2);
        const nx = dx / d;
        const ny = dy / d;
        // Розсуваємо, щоб не злипались
        const push = (R2 - d) / 2;
        a.x -= nx * push;
        a.y -= ny * push;
        b.x += nx * push;
        b.y += ny * push;
        const rel = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
        if (rel <= 0) continue;
        // Швидша штовхає повільнішу — їй і рахуємо, що буде далі
        const [from, to] = Math.hypot(a.vx, a.vy) >= Math.hypot(b.vx, b.vy) ? [i, j] : [j, i];
        if (mover[from] >= 0) mover[to] = mover[from];
        const jn = ((1 + BOUNCE) / 2) * rel;
        a.vx -= jn * nx;
        a.vy -= jn * ny;
        b.vx += jn * nx;
        b.vy += jn * ny;
        hits.push([Math.ceil(step / EVERY), Math.min(1, rel / BOARD.maxSpeed)]);
        moving = true;
      }
    }
    if (step % EVERY === 0) frames.push(snapshot(bodies));
    if (!moving) break;
  }
  if (step % EVERY !== 0) frames.push(snapshot(bodies));
  for (const b of bodies) b.vx = b.vy = 0;
  const fell = out.flatMap((f, i) => (f >= 0 ? [i] : []));
  return { bodies, fell, frames, out, hits, duration: frames.length * TRACK_STEP, boom, mover };
}

/** Вибух: шашка зупиняється, сусідів розкидає від неї тим сильніше, чим ближче */
function explode(bodies: Body[], disc: number) {
  const c = bodies[disc];
  c.vx = c.vy = 0;
  for (let k = 0; k < bodies.length; k++) {
    const b = bodies[k];
    if (k === disc || !b.live) continue;
    const dx = b.x - c.x;
    const dy = b.y - c.y;
    const d = Math.hypot(dx, dy) || 1;
    if (d > CHAPAEV_TWIST_FX.blastR) continue;
    const v = CHAPAEV_TWIST_FX.blastV * (1 - (0.6 * d) / CHAPAEV_TWIST_FX.blastR);
    b.vx += (dx / d) * v;
    b.vy += (dy / d) * v;
  }
}

function snapshot(bodies: Body[]) {
  const row: number[] = [];
  for (const b of bodies) row.push(Math.round(b.x), Math.round(b.y));
  return row;
}
