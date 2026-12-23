import { SQ, SQ_CHARGES, SQ_EVENT, SQ_FLAG, SQ_KINDS, SQ_SECTORS, sqCenter, type SqCharge, type SqKind, type SqTwist } from "@vechirka/shared";

/** Політ від одного дотику до землі до наступного. Траєкторія відома наперед: м'яч завжди падає туди, де позначка */
interface Flight {
  shape: "arc" | "feather" | "lead";
  x0: number;
  y0: number;
  z0: number;
  /** Куди справді впаде */
  x1: number;
  y1: number;
  /** Куди летить на позір (перо зносить) */
  ax: number;
  ay: number;
  /** Скільки летить, с, і на яку висоту */
  T: number;
  H: number;
  phase: number;
}

export interface Ball {
  id: number;
  x: number;
  y: number;
  z: number;
  t: number;
  f: Flight;
  kind: SqKind;
  power: number;
  /** Сектор того, хто вдарив останнім (null — дітвора з вікна) */
  by: number | null;
  /** Чий він зараз */
  seat: number;
  bounced: number;
  /** Скільки відскоків ще можна пропустити */
  spare: number;
  leap: boolean;
  /** Лавка свиснула: вага змінилась посеред польоту */
  booed: boolean;
  /** Король тримає в руках */
  held: boolean;
  dead: boolean;
}

export interface Kicker {
  seat: number;
  id: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  face: number;
  joy: { x: number; y: number };
  kind: SqCharge | null;
  charge: number;
  /** Скільки вже тримає повний заряд */
  full: number;
  swing: { left: number; kind: SqCharge; power: number } | null;
  cool: number;
  /** Спалах після удару — для малюнка */
  flash: number;
  sharp: number;
  down: boolean;
  hits: number;
  sharps: number;
  misses: number;
}

export interface Fault {
  seat: number;
  by: number | null;
  kind: SqKind;
  leap: boolean;
  booed: boolean;
}

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const r100 = (n: number) => Math.round(n * 100);

/** Точка всередині сектора, не ближче m до ліній */
export function inside(seat: number, x: number, y: number, m = 0.6) {
  const s = SQ_SECTORS[seat];
  return { x: s.sx * clamp(x * s.sx, m, SQ.half - m), y: s.sy * clamp(y * s.sy, m, SQ.half - m) };
}

export class SquareWorld {
  time = 0;
  kickers: Kicker[];
  balls: Ball[] = [];
  puddles: { x: number; y: number; left: number }[] = [];
  wind = { x: 0, y: 0 };
  /** Ударів у розіграші */
  hits = 0;
  serveLeft: number = SQ.serve;
  private events: number[][] = [];
  private nextBall = 1;
  private spawned = false;

  constructor(
    ids: string[],
    readonly twist: SqTwist | null,
    private random: () => number,
    private double = false,
  ) {
    this.kickers = ids.map((id, seat) => {
      const c = sqCenter(seat);
      return { seat, id, x: c.x * 1.15, y: c.y * 1.15, vx: 0, vy: 0, face: Math.atan2(-c.y, -c.x), joy: { x: 0, y: 0 }, kind: null, charge: 0, full: 0, swing: null, cool: 0, flash: 0, sharp: 0, down: false, hits: 0, sharps: 0, misses: 0 };
    });
    if (twist === "wind") {
      const a = random() * Math.PI * 2;
      this.wind = { x: Math.cos(a), y: Math.sin(a) };
    }
    const king = this.kickers[3];
    this.balls.push(this.ball({ held: true, seat: 3, by: 3, x: king.x, y: king.y, z: 1.1 }));
  }

  /** У довгому розіграші руки втомлюються: дістають дедалі ближче */
  get reach() {
    const tired = Math.max(SQ.tiredMin, 1 - Math.max(0, this.hits - SQ.rushFrom) * SQ.tired);
    return (SQ.reach + (this.twist === "big" ? 0.4 : 0)) * tired;
  }
  get tempo() {
    return Math.min(SQ.tempoMax, 1 + this.hits * SQ.tempo);
  }
  /** Довгий розіграш: усі ваги летять дедалі швидше, тож колись не встигне хто завгодно */
  get rush() {
    return 1 + Math.min(SQ.rushMax, Math.max(0, this.hits - SQ.rushFrom) * SQ.rush);
  }
  kicker(id: string) {
    return this.kickers.find((k) => k.id === id);
  }
  readEvents() {
    return this.events.splice(0);
  }
  private say(type: number, x: number, y: number, v = 0, seat = -1) {
    this.events.push([type, r100(x), r100(y), r100(v), seat]);
  }

  private ball(b: Partial<Ball>): Ball {
    const f: Flight = { shape: "arc", x0: 0, y0: 0, z0: 0, x1: 0, y1: 0, ax: 0, ay: 0, T: 1, H: 1, phase: 0 };
    return { id: this.nextBall++, x: 0, y: 0, z: 1, t: 0, f, kind: "plain", power: 0, by: null, seat: 0, bounced: 0, spare: 0, leap: false, booed: false, held: false, dead: false, ...b };
  }

  // ---------- Кнопки ----------

  press(k: Kicker, kind: SqCharge) {
    if (k.cool > 0 || k.down) return;
    k.kind = kind;
    k.charge = k.full = 0;
    k.swing = null;
  }

  release(k: Kicker) {
    if (!k.kind) return;
    k.swing = { left: SQ.swing, kind: k.kind, power: Math.max(0.15, k.charge) };
    k.kind = null;
    k.charge = k.full = 0;
  }

  /** Свист із лавки: м'яч у повітрі раптом важить інакше */
  boo(): boolean {
    const b = this.balls.find((x) => !x.held && !x.booed && x.t < x.f.T * 0.8);
    if (!b) return false;
    const pool = SQ_CHARGES.filter((c) => c !== b.kind);
    b.kind = pool[Math.floor(this.random() * pool.length)];
    b.power = Math.max(b.power, 0.6);
    b.booed = true;
    this.say(SQ_EVENT.boo, b.x, b.y, b.z, b.seat);
    return true;
  }

  // ---------- Крок ----------

  step(dt: number): Fault | null {
    this.time += dt;
    for (const k of this.kickers) this.move(k, dt);
    this.puddles = this.puddles.filter((p) => (p.left -= dt) > 0);
    const held = this.balls.find((b) => b.held);
    if (held) {
      const king = this.kickers[3];
      held.x = king.x + Math.cos(king.face) * 0.5;
      held.y = king.y + Math.sin(king.face) * 0.5;
      this.serveLeft -= dt;
      if (this.serveLeft <= 0) this.strike(king, held, "plain", 0.2);
    }
    for (const k of this.kickers) this.trySwing(k, dt);
    if (this.double && !this.spawned && this.hits >= SQ.second) this.second();
    for (const b of this.balls) {
      if (b.held) continue;
      b.t += dt;
      this.place(b);
      if (b.t < b.f.T) continue;
      const fault = this.land(b);
      if (fault) return fault;
    }
    return null;
  }

  private move(k: Kicker, dt: number) {
    k.cool = Math.max(0, k.cool - dt);
    k.flash = Math.max(0, k.flash - dt);
    k.sharp = Math.max(0, k.sharp - dt);
    if (k.kind) {
      const fav = SQ_SECTORS[k.seat].fav === k.kind ? SQ.favMul : 1;
      k.charge = Math.min(1, k.charge + (dt / SQ.charge) * fav);
      if (k.charge >= 1 && (k.full += dt) > SQ.hold) {
        k.kind = null;
        k.charge = k.full = 0;
        k.cool = 0.5;
        k.misses++;
        this.say(SQ_EVENT.fizz, k.x, k.y, 1, k.seat);
      }
    }
    const stuck = this.puddles.some((p) => Math.hypot(p.x - k.x, p.y - k.y) < SQ.puddle);
    const v = SQ.speed * (k.kind ? 0.74 : 1) * (stuck ? 0.45 : 1);
    const a = (this.twist === "rain" ? SQ.slick : SQ.accel) * dt;
    const dx = k.joy.x * v - k.vx;
    const dy = k.joy.y * v - k.vy;
    const d = Math.hypot(dx, dy);
    const s = d > a ? a / d : 1;
    k.vx += dx * s;
    k.vy += dy * s;
    const sec = SQ_SECTORS[k.seat];
    const nx = sec.sx * clamp((k.x + k.vx * dt) * sec.sx, SQ.gap, SQ.half + SQ.out);
    const ny = sec.sy * clamp((k.y + k.vy * dt) * sec.sy, SQ.gap, SQ.half + SQ.out);
    if (nx !== k.x + k.vx * dt) k.vx = 0;
    if (ny !== k.y + k.vy * dt) k.vy = 0;
    k.x = nx;
    k.y = ny;
    if (Math.hypot(k.joy.x, k.joy.y) > 0.25) k.face = Math.atan2(k.joy.y, k.joy.x);
  }

  /** Чи дістає зараз до м'яча */
  canHit(k: Kicker, b: Ball) {
    if (b.dead || b.seat !== k.seat) return false;
    return b.held || (Math.hypot(b.x - k.x, b.y - k.y) < this.reach && b.z < SQ.high);
  }

  private trySwing(k: Kicker, dt: number) {
    if (!k.swing) return;
    const near = this.balls.filter((b) => this.canHit(k, b)).sort((a, b) => a.f.T - a.t - (b.f.T - b.t))[0];
    if (near) {
      const { kind, power } = k.swing;
      k.swing = null;
      this.strike(k, near, kind, power);
      return;
    }
    if ((k.swing.left -= dt) > 0) return;
    k.swing = null;
    k.cool = SQ.cooldown;
    k.misses++;
    this.say(SQ_EVENT.miss, k.x, k.y, 1, k.seat);
  }

  /** Куди бити: сектор, на який показує джойстик, а в секторі — точка на цьому промені */
  aim(k: Kicker): { seat: number; x: number; y: number } {
    const j = Math.hypot(k.joy.x, k.joy.y);
    const dir = j > 0.25 ? { x: k.joy.x / j, y: k.joy.y / j } : { x: Math.cos(k.face), y: Math.sin(k.face) };
    let best = { seat: (k.seat + 2) % 4, dot: -2, d: 1 };
    for (let s = 0; s < 4; s++) {
      if (s === k.seat) continue;
      const c = sqCenter(s);
      const d = Math.hypot(c.x - k.x, c.y - k.y);
      const dot = ((c.x - k.x) * dir.x + (c.y - k.y) * dir.y) / d;
      if (dot > best.dot) best = { seat: s, dot, d };
    }
    return { seat: best.seat, ...inside(best.seat, k.x + dir.x * best.d, k.y + dir.y * best.d) };
  }

  strike(k: Kicker, b: Ball, kind: SqKind, power: number) {
    const serve = b.held;
    const sharp = !serve && Math.hypot(b.x - k.x, b.y - k.y) < SQ.sweet && b.z > 0.3;
    const to = this.aim(k);
    const foe = this.kickers[to.seat];
    let { x, y } = to;
    if (sharp) {
      // Точний удар летить у куток, далі від суперника
      const d = Math.hypot(x - foe.x, y - foe.y) || 1;
      ({ x, y } = inside(to.seat, x + ((x - foe.x) / d) * 1.3, y + ((y - foe.y) / d) * 1.3, 0.45));
      k.sharp = 0.5;
      k.sharps++;
      this.say(SQ_EVENT.sharp, k.x, k.y, 1, k.seat);
    } else ({ x, y } = inside(to.seat, x + (this.random() - 0.5) * 0.8, y + (this.random() - 0.5) * 0.8));
    // З подачі до сусіда не перестрибнути: дайте людям прокинутись
    if (serve) power = Math.min(power, SQ.leap - 0.05);
    this.hits++;
    k.hits++;
    k.flash = 0.25;
    k.cool = 0.12;
    Object.assign(b, { kind, power, by: k.seat, seat: to.seat, bounced: 0, spare: kind === "spring" ? 1 : 0, leap: false, booed: false, held: false });
    this.launch(b, x, y);
    this.say(SQ_EVENT.hit, b.x, b.y, power, k.seat);
  }

  private launch(b: Ball, x: number, y: number) {
    const p = b.power;
    const big = this.twist === "big" ? 1.12 : 1;
    const q = this.tempo * this.rush;
    const soft = Math.sqrt(this.tempo) * this.rush;
    const blow = this.twist === "wind" ? (b.kind === "feather" ? 1.8 : b.kind === "lead" ? 0.2 : 0.9) : 0;
    let to = { x: x + this.wind.x * blow, y: y + this.wind.y * blow };
    if (b.kind === "feather") {
      const a = this.random() * Math.PI * 2;
      const drift = 0.7 + p * 1.1;
      to = { x: to.x + Math.cos(a) * drift, y: to.y + Math.sin(a) * drift };
    }
    to = inside(b.seat, to.x, to.y, 0.35);
    const base = { x0: b.x, y0: b.y, z0: b.z, x1: to.x, y1: to.y, ax: x, ay: y, phase: this.random() * 6 };
    if (b.kind === "feather") b.f = { ...base, shape: "feather", T: (2.2 + p * 0.7) / soft, H: 4.4 + p };
    else if (b.kind === "lead") b.f = { ...base, shape: "lead", T: ((1.5 - p * 0.25) / q) * big, H: 3.5 };
    else b.f = { ...base, shape: "arc", T: ((b.kind === "spring" ? 1.3 : 1.5) / q) * big, H: 2.1 * big };
    b.t = 0;
  }

  /** Стрибок після удару об землю */
  private hop(b: Ball, T: number, H: number, x: number, y: number) {
    const big = this.twist === "big";
    b.f = { shape: "arc", x0: b.x, y0: b.y, z0: 0, x1: x, y1: y, ax: x, ay: y, T: T * (big ? 1.2 : 1), H: H * (big ? 1.7 : 1), phase: 0 };
    b.t = 0;
  }

  private place(b: Ball) {
    const { f } = b;
    const k = Math.min(1, b.t / f.T);
    if (f.shape === "feather") {
      const e = 1 - (1 - k) ** 2.2;
      const sway = Math.sin(k * 11 + f.phase) * 0.6 * (1 - k) * Math.min(1, k * 4);
      const a = Math.atan2(f.y1 - f.y0, f.x1 - f.x0) + Math.PI / 2;
      b.x = lerp(f.x0, f.x1, e) + Math.cos(a) * sway;
      b.y = lerp(f.y0, f.y1, e) + Math.sin(a) * sway;
      b.z = k < 0.25 ? lerp(f.z0, f.H, 1 - (1 - k / 0.25) ** 2) : f.H * (1 - (k - 0.25) / 0.75) + Math.sin(k * 22) * 0.14 * (1 - k);
    } else if (f.shape === "lead") {
      const e = Math.min(1, k / 0.5);
      b.x = lerp(f.x0, f.x1, 1 - (1 - e) ** 1.6);
      b.y = lerp(f.y0, f.y1, 1 - (1 - e) ** 1.6);
      b.z = k < 0.72 ? lerp(f.z0, f.H, Math.sin((e * Math.PI) / 2)) : f.H * (1 - ((k - 0.72) / 0.28) ** 2);
    } else {
      b.x = lerp(f.x0, f.x1, k);
      b.y = lerp(f.y0, f.y1, k);
      b.z = f.z0 * (1 - k) + 4 * f.H * k * (1 - k);
    }
    b.z = Math.max(0, b.z);
  }

  /** Позначка на землі: перо спершу обманює, а далі позначка сповзає до справжнього місця */
  mark(b: Ball) {
    const k = clamp((b.t / b.f.T - 0.2) / 0.5, 0, 1);
    return { x: lerp(b.f.ax, b.f.x1, k), y: lerp(b.f.ay, b.f.y1, k) };
  }

  private land(b: Ball): Fault | null {
    b.bounced++;
    const { x, y } = b;
    const first = b.bounced === 1;
    if (!first && b.spare <= 0) {
      b.dead = true;
      b.z = 0;
      const k = this.kickers[b.seat];
      k.down = true;
      this.say(SQ_EVENT.dead, x, y, b.power, b.seat);
      return { seat: b.seat, by: b.by === b.seat ? null : b.by, kind: b.kind, leap: b.leap, booed: b.booed };
    }
    this.say(SQ_EVENT.bounce, x, y, SQ_KINDS.indexOf(b.kind), b.seat);
    if (first && b.by === 0) {
      this.puddles.push({ x, y, left: SQ.puddleTime });
      if (this.puddles.length > 4) this.puddles.shift();
      this.say(SQ_EVENT.puddle, x, y, 1, b.seat);
    }
    const soft = Math.sqrt(this.tempo) * this.rush;
    const a = Math.atan2(b.f.y1 - b.f.y0, b.f.x1 - b.f.x0);
    const on = (seat: number, d: number, m = 0.3) => {
      const p = inside(seat, x + Math.cos(a) * d, y + Math.sin(a) * d, m);
      return [p.x, p.y] as const;
    };
    if (first && b.kind === "spring") {
      if (b.power >= SQ.leap) {
        // До сусіда по колу, але не назад до того, хто вдарив
        const near = [(b.seat + 1) % 4, (b.seat + 3) % 4].filter((s) => s !== b.by);
        const c = sqCenter(b.seat);
        const side = (s: number) => (sqCenter(s).x - c.x) * Math.cos(a) + (sqCenter(s).y - c.y) * Math.sin(a);
        const to = near.sort((p, r) => side(r) - side(p))[0];
        const t = sqCenter(to);
        b.seat = to;
        b.leap = true;
        const p = inside(to, t.x + (this.random() - 0.5) * 2, t.y + (this.random() - 0.5) * 2);
        this.hop(b, 1.25 / soft, 2.9, p.x, p.y);
        this.say(SQ_EVENT.leap, x, y, 1, to);
      } else {
        // Скаче в той бік, де в секторі більше місця
        const s = SQ_SECTORS[b.seat];
        const p = inside(b.seat, x + (Math.abs(x) > 2.5 ? -s.sx : s.sx) * 2.4, y + (Math.abs(y) > 2.5 ? -s.sy : s.sy) * (this.random() * 2.4), 0.5);
        this.hop(b, 1.1 / soft, 2.4, p.x, p.y);
      }
      return null;
    }
    if (!first) {
      b.spare--;
      this.hop(b, 0.85 / soft, 1.1, ...on(b.seat, 0.8));
      return null;
    }
    if (b.kind === "feather") this.hop(b, 0.75 / this.rush, 0.3, ...on(b.seat, 0.2));
    else if (b.kind === "lead") this.hop(b, 0.62 - b.power * 0.12, 0.26, ...on(b.seat, 0.12));
    else this.hop(b, 1 / soft, 1.5, ...on(b.seat, 1.4));
    return null;
  }

  private second() {
    this.spawned = true;
    const busy = new Set(this.balls.map((b) => b.seat));
    const free = [0, 1, 2, 3].filter((s) => !busy.has(s));
    const seat = free[Math.floor(this.random() * free.length)];
    const b = this.ball({ seat, x: 0, y: -11, z: 4.5 });
    const c = sqCenter(seat);
    b.f = { shape: "arc", x0: b.x, y0: b.y, z0: b.z, x1: c.x, y1: c.y, ax: c.x, ay: c.y, T: 2.2, H: 1.6, phase: 0 };
    this.balls.push(b);
    this.say(SQ_EVENT.second, c.x, c.y, 1, seat);
  }

  // ---------- Кадр ----------

  frameKickers() {
    return this.kickers.map((k) => {
      const flags =
        (k.flash > 0 || k.swing ? SQ_FLAG.swing : 0) |
        (k.sharp > 0 ? SQ_FLAG.sharp : 0) |
        (this.puddles.some((p) => Math.hypot(p.x - k.x, p.y - k.y) < SQ.puddle) ? SQ_FLAG.stuck : 0) |
        (k.down ? SQ_FLAG.down : 0) |
        (this.balls.some((b) => b.held) && k.seat === 3 ? SQ_FLAG.serve : 0);
      return [r100(k.x), r100(k.y), r100(k.face), flags, r100(k.charge), k.kind ? SQ_KINDS.indexOf(k.kind) : 0];
    });
  }
  frameBalls(secret: boolean) {
    return this.balls.map((b) => {
      const m = this.mark(b);
      const hidden = secret && !b.held && b.bounced === 0 && b.kind !== "plain" && b.t < b.f.T * (b.kind === "lead" ? 0.72 : 0.55);
      return [r100(b.x), r100(b.y), r100(b.z), hidden ? -1 : SQ_KINDS.indexOf(b.kind), r100(m.x), r100(m.y), b.held ? 0 : Math.max(0, Math.round((b.f.T - b.t) * 1000)), b.seat, b.id];
    });
  }
}
