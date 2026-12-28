import { TSYT } from "@vechirka/shared";
import { far, type Mouse, type TsytWorld } from "./world.ts";

/** Миша-бот: несе найближчий сир, біля посуду йде навшпиньки, завмирає під поглядом (не завжди вчасно) */
export class MouseBrain {
  private thinkAt = 0;
  private target: number | null = null;
  private aim = { x: 0, y: 0 };
  private stillAt = 0;
  private watched = false;
  private stuck = 0;
  private last = { x: 0, y: 0 };
  private detour = 0;

  constructor(
    readonly id: string,
    private random: () => number,
    private skill = 0.6,
  ) {}

  reset() {
    this.thinkAt = this.stillAt = this.stuck = this.detour = 0;
    this.target = null;
    this.watched = false;
  }

  update(w: TsytWorld, taken: Set<number>) {
    const m = w.get(this.id);
    if (!m) return;
    const alert = w.mood === "wake" || w.mood === "look";
    if (alert) {
      // Реакція: більшість завмирає одразу, інколи хтось робить зайвий крок
      if (!this.watched) this.stillAt = w.time + 0.25 + this.random() * (this.random() < 0.14 * (1.6 - this.skill) ? 2.2 : 0.8);
      this.watched = true;
      if (w.time >= this.stillAt) return void (m.joy = { x: 0, y: 0 });
    } else this.watched = false;
    // Кіт поруч і женеться саме сюди — завмерти
    if (w.cat && w.cat.angry === m.id && far(w.cat.x, w.cat.y, m.x, m.y) < 230 && this.random() < 0.9) return void (m.joy = { x: 0, y: 0 });
    if (w.time < this.thinkAt) return;
    this.thinkAt = w.time + 0.09 + this.random() * 0.08;
    const goal = this.goal(w, m, taken);
    if (!goal) return void (m.joy = { x: 0, y: 0 });
    if (Math.hypot(m.x - this.last.x, m.y - this.last.y) < 3) this.stuck++;
    else this.stuck = 0;
    this.last = { x: m.x, y: m.y };
    if (this.stuck > 6) {
      this.detour = w.time + 0.5;
      this.stuck = 0;
      this.aim = { x: this.random() - 0.5, y: this.random() < 0.5 ? -1 : 1 };
    }
    if (w.time < this.detour) return void (m.joy = { ...this.aim });
    let dx = goal.x - m.x;
    let dy = (goal.y - m.y) / TSYT.flat;
    const d = Math.hypot(dx, dy) || 1;
    dx /= d;
    dy /= d;
    let k = 1;
    for (const p of w.pans) {
      const q = far(p.x, p.y, m.x, m.y);
      if (q > 125) continue;
      const ax = (p.x - m.x) / q;
      const ay = (p.y - m.y) / TSYT.flat / q;
      const ahead = ax * dx + ay * dy;
      if (ahead < 0.35) continue;
      // Обходимо збоку й тихіше
      const side = ax * dy - ay * dx > 0 ? 1 : -1;
      dx += -ay * side * 1.4 * (1 - q / 170);
      dy += ax * side * 1.4 * (1 - q / 170);
      if (q < 78 && this.random() < 0.55 + this.skill * 0.45) k = 0.42;
    }
    const n = Math.hypot(dx, dy) || 1;
    if (w.opts.deaf) k = Math.min(k, 0.7);
    if (d < 40) k = Math.min(k, 0.6);
    m.joy = { x: (dx / n) * k, y: (dy / n) * k };
  }

  private goal(w: TsytWorld, m: Mouse, taken: Set<number>): { x: number; y: number } | null {
    const c = w.held(m);
    if (c) {
      this.target = null;
      const y = Math.max(TSYT.hole.y0 + 40, Math.min(TSYT.hole.y1 - 40, m.y));
      return { x: m.x > 460 ? 360 : 40, y: m.x > 460 ? y + (m.y - y) * 0.6 : y };
    }
    let t = w.cheese.find((q) => q.n === this.target && (q.kind === 1 ? q.by.length < 3 : !q.by.length));
    if (!t) {
      const cost = (q: (typeof w.cheese)[number]) => far(q.x, q.y, m.x, m.y) * (q.kind === 1 ? (q.by.length ? 0.45 : 1.15) : q.kind === 2 ? 0.7 : 1) + (q.kind !== 1 && taken.has(q.n) ? 900 : 0) + this.random() * 160;
      t = w.cheese
        .filter((q) => (q.kind === 1 ? q.by.length < 3 : !q.by.length))
        .map((q) => ({ q, v: cost(q) }))
        .sort((a, b) => a.v - b.v)[0]?.q;
      this.target = t?.n ?? null;
    }
    if (t) taken.add(t.n);
    return t ?? null;
  }
}
