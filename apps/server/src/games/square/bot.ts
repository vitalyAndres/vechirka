import { SQ_CHARGES, SQ_SECTORS, sqCenter, type SqCharge } from "@vechirka/shared";
import type { Ball, Kicker, SquareWorld } from "./world.ts";

/** Дитина з двору або бот із лобі: біжить до позначки, заряджає дорогою, б'є туди, де суперник далі. Уміння 0…1 */
export class SquareBrain {
  private ball = "";
  private wakeAt = 0;
  private off = { x: 0, y: 0 };
  private late = 0;
  private kind: SqCharge = "spring";
  private chargeAt = 0;
  private serveAt = 0;
  private home = { x: 0, y: 0, at: 0 };

  constructor(
    readonly id: string,
    private random: () => number,
    readonly skill = 0.55,
  ) {}

  reset() {
    this.ball = "";
    this.serveAt = 0;
  }

  update(w: SquareWorld) {
    const me = w.kicker(this.id);
    if (!me || me.down) return;
    const mine = w.balls.filter((b) => b.seat === me.seat).sort((a, b) => a.f.T - a.t - (b.f.T - b.t))[0];
    if (!mine) return this.idle(w, me);
    if (mine.held) return this.serve(w, me);
    this.chase(w, me, mine);
  }

  private idle(w: SquareWorld, me: Kicker) {
    const c = sqCenter(me.seat);
    if (w.time > this.home.at) this.home = { x: c.x * (0.9 + this.random() * 0.4), y: c.y * (0.9 + this.random() * 0.4), at: w.time + 0.8 + this.random() * 1.6 };
    this.go(me, this.home.x, this.home.y, 0.6);
  }

  private serve(w: SquareWorld, me: Kicker) {
    if (!this.serveAt) this.serveAt = w.time + 1 + this.random() * 1.2;
    this.idle(w, me);
    if (w.time < this.serveAt) return;
    if (!me.kind) {
      this.kind = this.choose(me);
      w.press(me, this.kind);
    } else if (me.charge > 0.4 + this.random() * 0.4) {
      this.aim(w, me);
      w.release(me);
    }
  }

  private choose(me: Kicker): SqCharge {
    const fav = SQ_SECTORS[me.seat].fav;
    return fav && this.random() < 0.5 ? fav : SQ_CHARGES[Math.floor(this.random() * SQ_CHARGES.length)];
  }

  private chase(w: SquareWorld, me: Kicker, b: Ball) {
    const key = `${b.id}-${w.hits}-${b.seat}`;
    // Що довший розіграш, то дужче заплітаються ноги
    const clumsy = 1 - this.skill + w.hits * 0.045;
    if (key !== this.ball) {
      this.ball = key;
      this.wakeAt = w.time + 0.12 + this.random() * 0.55 * clumsy;
      // Інколи просто не туди дивиться
      const blind = this.random() < clumsy * 0.42 ? 2.7 : 1;
      const a = this.random() * Math.PI * 2;
      const r = this.random() * clumsy * 1.7 * blind;
      this.off = { x: Math.cos(a) * r, y: Math.sin(a) * r };
      this.late = this.random() * clumsy * (b.kind === "lead" ? 0.5 : 0.42) * blind;
      this.kind = this.choose(me);
      this.chargeAt = 0.35 + this.random() * 0.7;
    }
    if (w.time < this.wakeAt) return void (me.joy = { x: 0, y: 0 });
    const m = w.mark(b);
    const left = b.f.T - b.t;
    // До першого відскоку — до позначки; далі — до самого м'яча
    const to = b.bounced && b.z < 2.6 ? { x: b.x + (b.f.x1 - b.f.x0) * 0.12, y: b.y + (b.f.y1 - b.f.y0) * 0.12 } : m;
    this.go(me, to.x + this.off.x, to.y + this.off.y, 1);
    if (!me.kind && !me.swing && (b.bounced > 0 || left < this.chargeAt)) w.press(me, this.kind);
    if (me.kind && b.bounced > 0) this.late -= 1 / 60;
    if (me.kind && b.bounced > 0 && this.late <= 0 && w.canHit(me, b) && (me.charge > 0.25 || left < 0.25)) {
      this.aim(w, me);
      w.release(me);
    }
  }

  /** Туди, де суперник найдалі від середини свого сектора; спритніші б'ють по Королю */
  private aim(w: SquareWorld, me: Kicker) {
    const foes = w.kickers.filter((k) => k !== me);
    const score = (k: Kicker) => {
      const c = sqCenter(k.seat);
      return Math.hypot(k.x - c.x, k.y - c.y) * this.skill + k.seat * 0.2 * this.skill + this.random() * 1.6;
    };
    const foe = foes.sort((a, b) => score(b) - score(a))[0];
    const c = sqCenter(foe.seat);
    const x = c.x + (c.x - foe.x) * 0.5 - me.x;
    const y = c.y + (c.y - foe.y) * 0.5 - me.y;
    const d = Math.hypot(x, y) || 1;
    me.joy = { x: x / d, y: y / d };
  }

  private go(me: Kicker, x: number, y: number, k: number) {
    const dx = x - me.x - me.vx * 0.06;
    const dy = y - me.y - me.vy * 0.06;
    const d = Math.hypot(dx, dy);
    const v = d < 0.12 ? 0 : Math.min(1, d / 0.7) * k;
    me.joy = { x: (dx / (d || 1)) * v, y: (dy / (d || 1)) * v };
  }
}
