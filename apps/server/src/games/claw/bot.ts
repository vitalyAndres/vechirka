import { CLAW } from "@vechirka/shared";
import type { ClawWorld, Finger, Toy } from "./world.ts";

const dist = (ax: number, ay: number, bx: number, by: number) => Math.hypot(ax - bx, (ay - by) / CLAW.flat);

/** Бот-іграшка: ховається за ведмедями, краде гвинтики, завмирає під клешнею. Спіймано — тицяє в скло */
export class ToyBrain {
  private thinkAt = 0;
  private sitUntil = 0;
  private goal: { x: number; y: number } | null = null;
  private react = 0;
  private bangSeen = false;
  private bangStill = false;
  private tapAt = 0;

  constructor(
    readonly id: string,
    private random: () => number,
    private skill = 0.55,
  ) {}

  reset() {
    this.thinkAt = this.sitUntil = this.react = this.tapAt = 0;
    this.goal = null;
    this.bangSeen = this.bangStill = false;
  }

  update(w: ClawWorld, hiding: boolean) {
    const now = w.time;
    const f = w.finger(this.id);
    if (f) return this.pointAt(w, f, now);
    const me = w.get(this.id);
    if (!me) return;
    if (me.state === "held") {
      if (now >= this.tapAt) {
        this.tapAt = now + 0.15 + this.random() * 0.16 * (1.5 - this.skill);
        w.press(me);
      }
      return;
    }
    if (me.state !== "in") return;
    // Клешня падає просто сюди: хто швидкий — відскакує
    const c = w.claw;
    if (c.state === "down" && dist(c.x, c.y, me.x, me.y) < 75) {
      if (!this.react) this.react = now + 0.24 + this.random() * 0.5 * (1.4 - this.skill);
      if (now >= this.react) {
        const a = Math.atan2(me.y - c.y, me.x - c.x) + (this.random() - 0.5);
        me.joy = { x: Math.cos(a), y: Math.sin(a) };
        w.press(me);
        this.react = now + 9;
        this.sitUntil = now + 0.5;
      }
      return;
    }
    this.react = 0;
    if (w.bangIn !== null) {
      if (!this.bangSeen) this.bangStill = this.random() < 0.45 + this.skill * 0.5;
      this.bangSeen = true;
      if (this.bangStill && w.bangIn < 0.5) return void (me.joy = { x: 0, y: 0 });
    } else this.bangSeen = false;
    if (now < this.thinkAt) return;
    this.thinkAt = now + 0.1 + this.random() * 0.12;

    const near = !hiding && c.state === "free" && dist(c.x, c.y, me.x, me.y) < 210;
    if (near && !w.door) {
      me.joy = { x: 0, y: 0 };
      this.sitUntil = Math.max(this.sitUntil, now + 0.6);
      return;
    }
    if (w.door) this.goal = { x: CLAW.w + 50, y: (CLAW.door.y0 + CLAW.door.y1) / 2 };
    else if (now < this.sitUntil) return void (me.joy = { x: 0, y: 0 });
    if (!w.door && this.goal && this.goal.x > CLAW.w) this.goal = null;
    if (!this.goal) this.goal = this.pick(w, me, hiding);
    const g = this.goal;
    // До дверцят спершу рівняємося з отвором
    const ty = w.door && me.x < CLAW.w - 130 ? g.y + (me.y - g.y) * 0.3 : g.y;
    const dx = g.x - me.x;
    const dy = ty - me.y;
    const d = Math.hypot(dx, dy);
    if (d < 24 && !w.door) {
      this.goal = null;
      this.sitUntil = now + (hiding ? 1 : 1.1 + this.random() * 3.4);
      me.joy = { x: 0, y: 0 };
      return;
    }
    // Обхід ведмедів і сусідів: трохи блукання
    const a = Math.atan2(dy, dx) + (this.random() - 0.5) * 0.9;
    me.joy = { x: Math.cos(a), y: Math.sin(a) };
    if (this.random() < 0.012 * this.skill || (w.door && this.random() < 0.08)) w.press(me);
    if (this.random() < 0.015) this.goal = null;
  }

  private pick(w: ClawWorld, me: Toy, hiding: boolean) {
    const s = [...w.screws].sort((a, b) => dist(a.x, a.y, me.x, me.y) - dist(b.x, b.y, me.x, me.y))[0];
    if (!hiding && s && this.random() < 0.55) return { x: s.x, y: s.y };
    const bears = w.bears.filter((b) => b.state === "in");
    if (bears.length && this.random() < 0.6) {
      const b = bears[Math.floor(this.random() * bears.length)];
      return { x: b.x + (this.random() - 0.5) * 70, y: Math.max(45, b.y - 66) };
    }
    return { x: 80 + this.random() * (CLAW.w - 160), y: 60 + this.random() * (CLAW.h - 100) };
  }

  private aim: { x: number; y: number } | null = null;
  private pointAt(w: ClawWorld, f: Finger, now: number) {
    if (now < this.thinkAt) return;
    this.thinkAt = now + 0.12;
    if (!this.aim) {
      const live = w.live.filter((t) => t.state === "in");
      const t = live[Math.floor(this.random() * live.length)];
      const wrong = !t || this.random() < 0.35;
      this.aim = wrong ? { x: this.random() * CLAW.w, y: this.random() * CLAW.h } : { x: t.x + (this.random() - 0.5) * 130, y: t.y + (this.random() - 0.5) * 100 };
    }
    const dx = this.aim.x - f.x;
    const dy = this.aim.y - f.y;
    const d = Math.hypot(dx, dy);
    if (d > 40) return void (f.joy = { x: (dx / d) * 0.7, y: (dy / d) * 0.7 });
    f.joy = { x: 0, y: 0 };
    if (f.cd <= 0) {
      w.point(f);
      this.aim = null;
      this.thinkAt = now + 0.8 + this.random() * 1.5;
    }
  }
}

/** Бот за клешнею: бачить лише те, що видно на ТВ, — рух, писк, чужі пальці */
export class OpBrain {
  private thinkAt = 0;
  private restUntil = 0;
  private heat = new Map<number, number>();
  private target: { x: number; y: number; n: number | null } | null = null;
  private bored = 0;

  constructor(
    private random: () => number,
    private skill = 0.55,
  ) {}

  reset() {
    this.thinkAt = this.restUntil = this.bored = 0;
    this.heat.clear();
    this.target = null;
  }

  update(w: ClawWorld) {
    const now = w.time;
    const c = w.claw;
    if (c.state !== "free") {
      this.target = null;
      this.restUntil = now + 0.35 + this.random() * 0.8;
      return;
    }
    if (now < this.thinkAt) return;
    this.thinkAt = now + 0.1;
    const lit = (t: Toy) => w.twist !== "dark" || dist(c.x, c.y, t.x, t.y) < CLAW.lamp;
    for (const t of w.toys) {
      if (t.state !== "in") {
        this.heat.delete(t.n);
        continue;
      }
      let h = (this.heat.get(t.n) ?? 0) * 0.965;
      const seen = lit(t) && !w.covered(t.x, t.y);
      if (seen && !w.fan && Math.hypot(t.joy.x, t.joy.y) > 0.2 && this.random() < 0.1 + this.skill * 0.12) h += 1;
      // Заводні ходять рівно: спостережливий кран їх поступово відкидає
      if (t.wind && this.random() < this.skill * 0.05) h *= 0.3;
      if (t.squeak > 1.1) h += 2.5;
      if (t.dashing > 0 && seen) h += 0.8;
      this.heat.set(t.n, h);
    }
    for (const f of w.fingers) if (f.mark && f.mark.left > CLAW.markTime - 0.2) for (const t of w.toys) if (t.state === "in" && dist(f.mark.x, f.mark.y, t.x, t.y) < 70) this.heat.set(t.n, (this.heat.get(t.n) ?? 0) + 0.8);
    if (now < this.restUntil) return void (c.joy = { x: 0, y: 0 });

    let best: Toy | null = null;
    let score = 0.9;
    for (const t of w.toys) {
      const s = (this.heat.get(t.n) ?? 0) - dist(c.x, c.y, t.x, t.y) / 1500;
      if (t.state === "in" && s > score) ((best = t), (score = s));
    }
    if (best) {
      this.bored = 0;
      if (this.target?.n !== best.n) this.target = { x: best.x, y: best.y, n: best.n };
      // Сховалося за ведмедя — цілимося туди, де бачили востаннє
      if (lit(best) && !w.covered(best.x, best.y)) ((this.target!.x = best.x), (this.target!.y = best.y));
    } else if (!this.target) {
      this.bored += 0.1;
      if (w.bangs > 0 && now > 9 && this.random() < 0.012) w.bang();
      if (this.bored > 2.2) {
        this.bored = 0;
        const bears = w.bears.filter((b) => b.state === "in");
        const list = w.toys.filter((t) => t.state === "in" && !w.covered(t.x, t.y));
        const o = bears.length && this.random() < 0.3 ? bears[Math.floor(this.random() * bears.length)] : list[Math.floor(this.random() * list.length)];
        if (o) this.target = { x: o.x, y: o.y, n: null };
      }
    }
    const g = this.target;
    if (!g) return void (c.joy = { x: 0, y: 0 });
    const dx = g.x - c.x;
    const dy = g.y - c.y;
    const d = Math.hypot(dx, dy);
    if (d < 20 + (1 - this.skill) * 24) {
      c.joy = { x: 0, y: 0 };
      if (Math.hypot(c.vx, c.vy) < 60) {
        if (g.n !== null) this.heat.set(g.n, 0);
        w.drop();
        this.target = null;
      }
      return;
    }
    const k = Math.min(1, d / 150) * (0.65 + this.skill * 0.35);
    c.joy = { x: (dx / d) * k, y: (dy / d) * k };
  }
}
