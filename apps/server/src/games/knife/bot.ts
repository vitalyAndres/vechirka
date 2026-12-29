import { KNIFE } from "@vechirka/shared";
import type { KnifeWorld, Wave } from "./world.ts";

/** Бот-кубик: бачить хвилі як усі, але реагує з запізненням і часом ловить ґав */
export class KnifeBrain {
  private plan = new Map<number, { dodge: boolean; at: number; to: number }>();
  private wander = 0;
  private until = 0;
  private late = 0;

  constructor(
    readonly id: string,
    private rnd: () => number,
    /** 0…1 */
    readonly skill: number,
  ) {}

  reset() {
    this.plan.clear();
    this.until = 0;
  }

  update(w: KnifeWorld) {
    const r = w.get(this.id);
    if (!r) return;
    const half = KNIFE.w / 2;
    if (w.time > this.until) {
      this.until = w.time + 1 + this.rnd() * 1.8;
      this.wander = (this.rnd() * 2 - 1) * (half - 1);
    }
    if (!r.alive) {
      // Муха: летить до найцілішого й штовхає
      const prey = w.alive.filter((x) => !x.butt).sort((a, b) => b.vol - a.vol)[0];
      if (!prey) return void (r.joy = { x: 0, y: 0 });
      const dx = prey.x - r.x;
      const dz = prey.z - r.z;
      const d = Math.hypot(dx, dz) || 1;
      r.joy = { x: (dx / d) * 0.7, y: (-dz / d) * 0.7 };
      if (d < 1 && r.cool <= 0 && this.rnd() < 0.03) w.press(this.id);
      return;
    }
    let goal = this.wander;
    let hot = false;
    for (const v of w.waves) {
      if (v.done.has(this.id)) continue;
      const eta = v.warn > 0 ? v.warn + (v.z - r.z) / v.v : (v.z - r.z) / v.v;
      let p = this.plan.get(v.id);
      if (!p) this.plan.set(v.id, (p = { dodge: this.rnd() < 0.42 + this.skill * 0.55, at: w.time + 0.18 + this.rnd() * (0.5 - this.skill * 0.3), to: this.safeX(w, v) }));
      if (!p.dodge || w.time < p.at) continue;
      if (v.kind === "low") {
        if (eta < 0.3 && eta > 0.05 && !r.air && w.reach(r, v).cut) w.press(this.id);
      } else if (v.kind !== "high") {
        hot = true;
        goal = p.to;
      }
    }
    if (!hot) {
      const ahead = w.items.filter((i) => !i.taken && i.z > r.z && i.z < r.z + 5);
      const treat = ahead.find((i) => (i.kind === "rice" && r.cuts.length) || (i.kind === "lid" && !r.shield));
      if (treat) goal = treat.x;
      const wall = ahead.find((i) => (i.kind === "bottle" || i.kind === "bowl") && Math.abs(i.x - r.x) < 1.25);
      if (wall) goal = wall.x + (wall.x > 0 ? -1.7 : 1.7);
      const log = ahead.find((i) => i.kind === "cucumber" && Math.abs(i.x - r.x) < 1.9 && i.z - r.z < 1.35);
      const roll = w.rolls.find((o) => Math.abs(o.x - r.x) < 1.5 && o.z > r.z && o.z - r.z < 3.4);
      if ((log || roll) && !r.air && this.rnd() < 0.05 + this.skill * 0.2) w.press(this.id);
    }
    if (w.atEdge(r) && r.z > KNIFE.len - 2.5) {
      this.late += 1 / 60;
      if (this.late > 0.35 + (1 - this.skill) * 0.5) {
        w.press(this.id);
        this.late = 0;
      }
    }
    const dx = goal - r.x;
    r.joy = { x: Math.abs(dx) < 0.12 ? 0 : Math.max(-1, Math.min(1, dx * 1.6)), y: 0 };
  }

  /** Найближче місце, де хвиля не дістане */
  private safeX(w: KnifeWorld, v: Wave) {
    const r = w.get(this.id)!;
    const x = r.x;
    const half = KNIFE.w / 2 - 0.55;
    const others = w.waves.filter((o) => o.kind === "chop" || o.kind === "slant");
    let best = x;
    let cost = 1e9;
    for (let k = -half; k <= half; k += 0.25) {
      r.x = k;
      if (w.reach(r, v, 0.12).cut || others.some((o) => w.reach(r, o, 0.05).cut)) continue;
      const c = Math.abs(k - x);
      if (c < cost) (cost = c), (best = k);
    }
    r.x = x;
    return best;
  }
}
