import { ROB, ROB_BLADE_R, ROB_GRILL_R, ROB_SPRING_R } from "@vechirka/shared";
import type { Robot, RobWorld } from "./world.ts";

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** ШІ бойової машини: думає 5–9 разів на секунду, у кожного виду своя тактика */
export class RobBrain {
  private nextAt = 0;
  private target: string | null = null;
  private retarget = 0;
  private pressAt = 0;
  private side = 1;
  private retreat = 0;
  private tapAt = 0;

  constructor(
    readonly id: string,
    private rnd: () => number,
    /** 0 — новачок, 1 — майстер */
    readonly skill = 0.6,
  ) {}

  reset() {
    this.nextAt = this.retarget = this.pressAt = this.retreat = this.tapAt = 0;
    this.target = null;
  }

  update(w: RobWorld, dt: number) {
    const drone = w.drones.find((d) => d.id === this.id);
    if (drone) return this.fly(w, drone);
    const r = w.get(this.id);
    if (!r || r.state === "out" || r.state === "dead") return;
    this.retreat = Math.max(0, this.retreat - dt);
    if (r.state === "back") {
      if (w.time > this.tapAt) {
        this.tapAt = w.time + 0.5 - this.skill * 0.25 + this.rnd() * 0.15;
        w.press(this.id);
        w.release(this.id);
      }
      return;
    }
    if (r.state !== "on") return;
    // Відкладене натискання — людська затримка реакції
    if (this.pressAt && w.time >= this.pressAt) {
      this.pressAt = 0;
      w.press(this.id);
      if (r.kind === "flip" || r.kind === "hammer") w.release(this.id);
    }
    if (w.time < this.nextAt) return;
    this.nextAt = w.time + 0.2 - this.skill * 0.09 + this.rnd() * 0.05;
    this.think(w, r);
  }

  private pick(w: RobWorld, r: Robot) {
    const foes = w.alive.filter((o) => o !== r && (r.team < 0 || o.team !== r.team));
    if (!foes.length) return null;
    const cur = foes.find((o) => o.id === this.target);
    if (cur && w.time < this.retarget) return cur;
    this.retarget = w.time + 2 + this.rnd() * 2;
    const score = (o: Robot) => Math.hypot(o.x - r.x, o.y - r.y) + (o.hp / o.maxHp) * 3 + (o.state === "back" ? -3 : 0) + this.rnd() * 4;
    let best = foes[0];
    let top = 1e9;
    for (const o of foes) {
      const s = score(o);
      if (s < top) [top, best] = [s, o];
    }
    this.target = best.id;
    this.side = this.rnd() < 0.5 ? -1 : 1;
    return best;
  }

  private think(w: RobWorld, r: Robot) {
    const o = this.pick(w, r);
    if (!o) {
      r.joy = { x: -r.x * 0.1, y: -r.y * 0.1 };
      w.release(r.id);
      return;
    }
    const lead = 0.18 + this.skill * 0.12;
    let tx = o.x + o.vx * lead;
    let ty = o.y + o.vy * lead;
    const d = Math.hypot(o.x - r.x, o.y - r.y);
    const { lx, ly } = w.local(r, o);
    const err = Math.abs(wrap(Math.atan2(o.y - r.y, o.x - r.x) - r.a));
    let mag = 1;

    // Поранений їде по ящик, якщо той близько
    const box = w.crates.find((c) => c.z < 5 && Math.hypot(c.x - r.x, c.y - r.y) < (c.kind === "repair" && r.hp < r.maxHp * 0.6 ? 9 : 4.5));
    const away = () => {
      const a = Math.atan2(r.y - o.y, r.x - o.x) + this.side * 0.75;
      // Тікаємо з думкою про середину: у кут не заганяємо себе самі
      tx = r.x + Math.cos(a) * 4 - r.x * 0.25;
      ty = r.y + Math.sin(a) * 4 - r.y * 0.35;
    };

    switch (r.kind) {
      case "flip":
        // Заходимо так, щоб суперник опинився між носом і бортом
        if (d > 3.4 && this.skill > 0.35) {
          tx -= Math.sign(o.x) * 1.6 * this.skill;
          ty -= Math.sign(o.y) * 1.6 * this.skill;
        }
        if (r.cool > 0.7) away();
        else if (lx > 0.4 && lx < ROB.flipReach - 0.1 && Math.abs(ly) < 0.9 && o.state !== "air" && o.flipSafe <= 0) this.shoot(w, 0.02, 0.16);
        break;
      case "saw":
        if (d < 9) w.press(r.id);
        else w.release(r.id);
        // Носом до суперника завжди: спиною пила не ріже. Без обертів — лише пригальмувати
        if (r.rpm < 0.55 && d > 2.6 && d < 4.5) mag = 0.25;
        break;
      case "fire": {
        const near = 2.1 + this.skill * 0.8;
        if (r.empty || r.fuel < 0.25) {
          w.release(r.id);
          this.retreat = 1 + this.rnd() * 0.6;
        }
        if (this.retreat > 0) away();
        else if (d < ROB.fireReach - 0.2 && err < 0.5) {
          w.press(r.id);
          if (d < near) mag = 0.25;
        } else w.release(r.id);
        break;
      }
      case "hammer": {
        // Б'ємо туди, де суперник буде за мить
        const px = lx - (r.vx * Math.cos(r.a) + r.vy * Math.sin(r.a) - (o.vx * Math.cos(r.a) + o.vy * Math.sin(r.a))) * ROB.hammerWind * this.skill;
        if (r.cool <= 0 && px > 0.4 && px < ROB.hammerReach + 0.1 && Math.abs(ly) < 1.05 && lx < 3.8) this.shoot(w, 0, 0.12);
        if (r.cool > 0.9 && d < 2.6) mag = 0.35;
        break;
      }
    }
    if (box && (r.kind !== "saw" || d > 4)) {
      tx = box.x;
      ty = box.y;
      mag = 1;
    }
    // Ривок: наздогнати, протаранити біля краю або вискочити
    if (r.dashCool <= 0 && err < 0.22 && this.rnd() < 0.25 + this.skill * 0.35) {
      const beyond = w.edge(r.x + Math.cos(r.a) * 4.2, r.y + Math.sin(r.a) * 4.2);
      const safe = beyond.d > 0.5 || w.walls[beyond.i] > 3;
      if (safe && this.retreat <= 0 && d > 2.4 && d < 5.4 && (r.kind !== "saw" || r.rpm > 0.7) && r.kind !== "fire") w.dash(r.id);
      // Штовхнути суперника в дірку в борті
      const oe = w.edge(o.x, o.y);
      if (safe && d < 3 && oe.d < 2.2 && w.walls[oe.i] <= 0) w.dash(r.id);
    }

    let a = Math.atan2(ty - r.y, tx - r.x) + (this.rnd() - 0.5) * (1 - this.skill) * 0.7;
    a = this.dodge(w, r, a);
    r.joy = { x: Math.cos(a) * mag, y: Math.sin(a) * mag };
  }

  /** Обійти пастку й не виїхати за край */
  private dodge(w: RobWorld, r: Robot, a: number) {
    const dive = 0.95 + Math.hypot(r.vx, r.vy) * 0.24 + this.skill * 0.35;
    const probe = (b: number, l: number) => ({ x: r.x + Math.cos(b) * l, y: r.y + Math.sin(b) * l });
    const bad = (b: number) => {
      const p = probe(b, dive);
      const e = w.edge(p.x, p.y);
      if (e.d < 0.7 && w.walls[e.i] <= 0) return true;
      if (this.skill > 0.3) {
        const rad = w.twist === "grill" ? ROB_GRILL_R : ROB_SPRING_R;
        for (const t of w.traps) if (t.state && Math.hypot(p.x - t.x, p.y - t.y) < rad + 0.5) return true;
        for (const s of w.blades) if (Math.hypot(p.x - s.x, p.y - s.y) < ROB_BLADE_R + 1.2) return true;
      }
      return false;
    };
    if (!bad(a)) {
      // Стоїмо на пастці, що прокидається — тікаємо прямо, як їдемо
      return a;
    }
    for (const off of [0.5, -0.5, 1, -1, 1.6, -1.6, 2.3, -2.3]) if (!bad(a + off * this.side)) return a + off * this.side;
    return Math.atan2(-r.y, -r.x);
  }

  private shoot(w: RobWorld, min: number, spread: number) {
    if (this.pressAt) return;
    this.pressAt = w.time + min + (1 - this.skill) * spread + this.rnd() * 0.06;
  }

  private fly(w: RobWorld, d: { x: number; y: number; joy: { x: number; y: number }; cool: number }) {
    if (w.time < this.nextAt) return;
    this.nextAt = w.time + 0.18;
    const team = w.get(this.id)!.team;
    const foes = w.alive.filter((o) => team < 0 || o.team !== team);
    let best: Robot | null = null;
    let top = 1e9;
    for (const o of foes) {
      const m = Math.hypot(o.x - d.x, o.y - d.y);
      if (m < top) [top, best] = [m, o];
    }
    if (!best) return;
    const dx = best.x + best.vx * 0.5 - d.x;
    const dy = best.y + best.vy * 0.5 - d.y;
    const m = Math.hypot(dx, dy) || 1;
    d.joy = { x: (dx / m) * Math.min(1, m), y: (dy / m) * Math.min(1, m) };
    if (m < 1.3 && this.rnd() < 0.2 + this.skill * 0.3) w.press(this.id);
  }
}

