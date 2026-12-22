import { ICE } from "@vechirka/shared";
import type { IceWorld, Skater } from "./world.ts";

/**
 * Бот на льоду: тримається надійних уламків, шукає, кого зіпхнути в бік води, іноді відскакує від тарана.
 * У воді плаває вздовж краю й кидає сніжки. Уміння 0…1 — реакція й точність.
 */
export class IceBrain {
  private thinkAt = 0;
  private releaseAt: number | null = null;
  private dir = { x: 0, y: 0 };
  private orbit: 1 | -1;
  private throwAt = 0;
  private restUntil = 0;

  constructor(
    readonly id: string,
    private random: () => number,
    private skill = 0.6,
  ) {
    this.orbit = random() < 0.5 ? 1 : -1;
  }

  reset() {
    this.thinkAt = this.throwAt = this.restUntil = 0;
    this.releaseAt = null;
  }

  update(w: IceWorld, now: number) {
    const me = w.get(this.id);
    if (!me) return;
    if (this.releaseAt !== null && (now >= this.releaseAt || !me.charging)) {
      if (me.charging) {
        me.joy = { ...this.dir };
        w.release(this.id);
      }
      this.releaseAt = null;
      this.restUntil = now + 500 + this.random() * 1700 * (1.3 - this.skill);
    }
    if (now < this.thinkAt) return;
    this.thinkAt = now + 90 + this.random() * 130 * (1.5 - this.skill);
    if (me.dry) this.skate(w, me, now);
    else this.swim(w, me, now);
  }

  /** Наскільки надійна точка: 0 — вода, 1 — міцний лід надовго */
  private safe(w: IceWorld, x: number, y: number) {
    const p = w.plateAt(x, y);
    if (!p) return 0;
    if (p.state === 1) return 0.15;
    return Math.min(1, 0.4 + (p.goneAt - w.time) / 12);
  }

  private skate(w: IceWorld, me: Skater, now: number) {
    const glide = w.twist === "glaze" ? 0.75 : 0.5;
    const ax = me.x + me.vx * glide;
    const ay = me.y + me.vy * glide;
    // Рятуємось: попереду вода, під ногами тріщина або тінь великої риби
    const scared = w.fish && Math.hypot(w.fish.tx - me.x, w.fish.ty - me.y) < 150;
    const steam = w.samovars.find((m) => Math.hypot(m.x - me.x, m.y - me.y) < ICE.samovarR + 40);
    const here = this.safe(w, me.x, me.y);
    if (this.safe(w, ax, ay) < 0.2 || here < 0.3 || scared || steam) {
      const from = scared ? { x: w.fish!.tx, y: w.fish!.ty } : steam;
      let best: { v: number; x: number; y: number } = { v: -Infinity, x: ICE.cx, y: ICE.cy };
      for (const p of w.floe.plates) {
        if (p.state !== 0) continue;
        const d = Math.hypot(p.x - me.x, p.y - me.y);
        const away = from ? Math.min(220, Math.hypot(p.x - from.x, p.y - from.y)) : 0;
        const v = Math.min(14, p.goneAt - w.time) * 22 - d + away * 2;
        if (v > best.v) best = { v, x: p.x, y: p.y };
      }
      const dx = best.x - me.x - me.vx * 0.35;
      const dy = best.y - me.y - me.vy * 0.35;
      const m = Math.hypot(dx, dy) || 1;
      me.joy = { x: dx / m, y: dy / m };
      // Дуже близько до краю — рятівний ривок
      if (this.safe(w, ax, ay) === 0 && !me.charging && me.cooldown <= 0 && this.random() < this.skill * 0.7 && !me.power) {
        this.dir = { x: dx / m, y: dy / m };
        w.press(this.id);
        this.releaseAt = now + 60;
      }
      return;
    }
    if (me.charging) {
      me.joy = { x: this.dir.x * 0.4, y: this.dir.y * 0.4 };
      return;
    }

    // Бонус поруч — беремо
    const crate = w.crates.filter((c) => Math.hypot(c.x - me.x, c.y - me.y) < 330).sort((a, b) => Math.hypot(a.x - me.x, a.y - me.y) - Math.hypot(b.x - me.x, b.y - me.y))[0];
    const foes = w.skaters.filter((s) => s !== me && s.dry);
    // Ласа жертва: близько, без ґудзиків і спиною до води
    const score = (f: Skater) => {
      const dx = f.x - me.x;
      const dy = f.y - me.y;
      const d = Math.hypot(dx, dy) || 1;
      const edge = this.safe(w, f.x + (dx / d) * 150, f.y + (dy / d) * 150) === 0 ? 190 : 0;
      return edge + (ICE.buttons - f.buttons) * 40 - d - (f.power === "pie" ? 260 : 0) - (f.fresh > 0 ? 300 : 0);
    };
    const foe = foes.sort((a, b) => score(b) - score(a))[0];
    if (crate && !me.power && (!foe || Math.hypot(foe.x - me.x, foe.y - me.y) > 130)) return this.steer(w, me, crate.x, crate.y);
    if (!foe) {
      me.joy = { x: 0, y: 0 };
      return;
    }
    const lead = 0.28;
    const dx = foe.x + foe.vx * lead - me.x;
    const dy = foe.y + foe.vy * lead - me.y;
    const d = Math.hypot(dx, dy) || 1;
    if (me.power === "samovar" && d < 150 && this.random() < 0.5) {
      w.press(this.id);
      return;
    }
    if (me.balls > 0) {
      if (d < 420 && this.random() < 0.35) {
        me.joy = { x: dx / d, y: dy / d };
        w.press(this.id);
        return;
      }
    } else if (now >= this.restUntil && me.cooldown <= 0 && d < 290 && d > 50) {
      // Чи не вилетимо самі слідом
      const over = this.safe(w, me.x + (dx / d) * (d + 40), me.y + (dy / d) * (d + 40));
      if (over > 0.2 || this.random() > this.skill + 0.45) {
        const miss = (this.random() - 0.5) * (1.1 - this.skill) * 0.9;
        const a = Math.atan2(dy, dx) + miss;
        this.dir = { x: Math.cos(a), y: Math.sin(a) };
        me.joy = { ...this.dir };
        w.press(this.id);
        this.releaseAt = now + 160 + this.random() * 750;
        return;
      }
    }
    this.steer(w, me, foe.x, foe.y);
  }

  /** Їдемо до точки, але не дуже розганяємось і тягнемося до надійної середини */
  private steer(w: IceWorld, me: Skater, x: number, y: number) {
    let dx = x - me.x - me.vx * 0.3;
    let dy = y - me.y - me.vy * 0.3;
    const m = Math.hypot(dx, dy) || 1;
    dx /= m;
    dy /= m;
    if (this.safe(w, me.x + dx * 110, me.y + dy * 110) < 0.2) {
      dx = dx * 0.2 + (ICE.cx - me.x) / 260;
      dy = dy * 0.2 + (ICE.cy - me.y) / 200;
    }
    const k = Math.max(1, Math.hypot(dx, dy));
    me.joy = { x: (dx / k) * 0.85, y: (dy / k) * 0.85 };
  }

  private swim(w: IceWorld, me: Skater, now: number) {
    const a = Math.atan2((me.y - ICE.cy) / w.floe.ry, (me.x - ICE.cx) / w.floe.rx) + this.orbit * 0.35;
    const x = ICE.cx + Math.cos(a) * w.floe.rx * 1.14;
    const y = ICE.cy + Math.sin(a) * w.floe.ry * 1.18;
    const m = Math.hypot(x - me.x, y - me.y) || 1;
    me.joy = { x: ((x - me.x) / m) * 0.7, y: ((y - me.y) / m) * 0.7 };
    if (this.random() < 0.02) this.orbit = this.orbit === 1 ? -1 : 1;
    if (this.throwAt === 0) this.throwAt = now + 1200 + this.random() * 1500;
    if (now < this.throwAt || me.cooldown > 0) return;
    me.joy = { x: 0, y: 0 };
    w.press(this.id);
    this.throwAt = now + 2200 + this.random() * 2600 * (1.4 - this.skill);
  }
}
