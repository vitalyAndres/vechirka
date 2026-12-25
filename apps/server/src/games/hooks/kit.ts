import { HOOKS } from "@vechirka/shared";
import { box, rect, type Hand, type HooksWorld, type Thing } from "./world.ts";

/**
 * Спільне для замовлень «Рук-гаків». Кожне розставляє речі у світі й щокроку каже, скільки зроблено.
 * jobs — підказка ботам: що взяти, за яке місце і куди вести (людям її не показують).
 */
export interface Job {
  thing: Thing;
  /** За яку точку речі братися (місцеві координати) */
  at?: [number, number];
  /** Або за будь-яку з цих точок */
  grips?: [number, number][];
  /** Скільки рук тут зайві вже не потрібні */
  hands: number;
  /** Куди вести руку; "drop" — відпустити; "wait" — тримати на місці */
  to: (h: Hand) => [number, number] | "drop" | "wait";
}

export interface Level {
  /** Крок замовлення; повертає частку зробленого, 1 — готово */
  step(dt: number): number;
  /** Зроблено / треба */
  count?: () => [number, number];
  /** Скільки ще протримати, 0…1 (null — не час) */
  hold?: () => number | null;
  extra?: () => number[];
  jobs(): Job[];
}

export const G = 1; // верх підлоги
/** Скільки рук бере на себе важка річ */
export const crew = (n: number) => Math.max(2, Math.round(n * 0.55));

export const pos = (t: Thing) => t.body.getPosition();
export const speed = (t: Thing) => t.body.getLinearVelocity().length();
export const calm = (t: Thing) => speed(t) < 0.35 && Math.abs(t.body.getAngularVelocity()) < 0.35;
export const inside = (x: number, y: number, r: readonly number[]) => x > r[0] && x < r[2] && y > r[1] && y < r[3];

export const floor = (w: HooksWorld) => w.add({ look: "floor", x: 0, y: 0, shapes: [box(0, -1, HOOKS.w, G)], fixed: true, friction: 0.8 });
export const block = (w: HooksWorld, look: string, x0: number, y0: number, x1: number, y1: number, more: { friction?: number; label?: string; tint?: number } = {}) =>
  w.add({ look, x: (x0 + x1) / 2, y: (y0 + y1) / 2, shapes: [rect(x1 - x0, y1 - y0)], fixed: true, friction: 0.7, ...more });

/** Де має бути рука, щоб річ прийшла в точку (x, y), потроху вирівнюючись */
export const upright = (h: Hand, x: number, y: number): [number, number] => {
  const t = h.thing!;
  const now = t.body.getAngle();
  const snap = t.snap || Math.PI * 2;
  const a = now - (now - Math.round(now / snap) * snap) * 0.2;
  return [x + h.local.x * Math.cos(a) - h.local.y * Math.sin(a), y + h.local.x * Math.sin(a) + h.local.y * Math.cos(a)];
};

/** Піднести річ по висоті cruise і поставити в (gx, gy) */
export function carry(t: Thing, h: Hand, gx: number, gy: number, cruise: number, tol = 0.8, near = 0.5): [number, number] | "drop" {
  const p = pos(t);
  if (Math.abs(gx - p.x) > (p.y < cruise - 0.4 ? tol * 2.5 : tol)) {
    if (p.y < cruise - 0.9) return upright(h, p.x + Math.sign(gx - p.x) * 0.15, cruise + 0.6);
    return upright(h, gx, cruise);
  }
  // Уже на щось оперлось, а рука тисне вниз — досить
  if (h.strain > 0.8 && speed(t) < 0.3 && h.y < t.body.getWorldPoint(h.local).y - 0.5) return "drop";
  if (p.y > gy + near) return upright(h, gx, Math.max(gy, p.y - 1.6));
  return "drop";
}

/** Місця й речі, які взаємозамінні: кожному місцю — найближча вільна (верхня в купі — перша) */
export function assign(w: HooksWorld, slots: number[], things: Thing[]): Thing[] {
  const free = new Set(things);
  return slots.map((x) => {
    const cost = (t: Thing) => Math.abs(pos(t).x - x) - pos(t).y * 0.8 - (w.held(t) ? 4 : 0);
    const best = [...free].sort((a, b) => cost(a) - cost(b))[0];
    free.delete(best);
    return best;
  });
}

/** Таймер «протримай»: чужі дрижання не скидають одразу, а потроху з'їдають */
export class Keep {
  v = 0;
  constructor(private need: number) {}
  step(ok: boolean, dt: number) {
    this.v = Math.max(0, Math.min(this.need, this.v + (ok ? dt : -dt * 2)));
    return this.v >= this.need;
  }
  get left() {
    return this.v > 0 ? 1 - this.v / this.need : null;
  }
}

export type Build = (w: HooksWorld, n: number) => Level;

