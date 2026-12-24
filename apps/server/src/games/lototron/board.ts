import { LT, LT_HIT, LT_PEGS, LT_SPOTS, ltPocketW, type LtHit, type LtPart, type LtPt } from "@vechirka/shared";

export interface Ball {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  seat: number;
  mult: number;
  gold: boolean;
  /** Кисіль чи альбатрос тримає до цієї миті */
  held: number | null;
  /** Місце, у якому кулька щойно побувала: деталь не спрацює, доки кулька не відлетить */
  inside: number | null;
  still: number;
  /** Скільки разів пірнала в нори: щоб не літала вічно */
  dives: number;
  /** Скільки разів ділилась */
  splits: number;
}

export type BoardHit =
  | { kind: "pocket"; ball: Ball; pocket: number }
  | { kind: "part"; ball: Ball; part: LtPart };

const STEP = 1 / 120;
const MAX_V = 1000;
const MAX_BALLS = 80;
const MAX_DIVES = 4;
const MAX_SPLITS = 2;
const DICE = [3, 2, 2, 0, -1];
const same = (p: LtPt, q: LtPt) => p[0] === q[0] && p[1] === q[1];

/** Поле з кульками: рахує лише рух і те, хто чого торкнувся. Бали — справа гри */
export class Board {
  balls: Ball[] = [];
  time = 0;
  gravity = 640;
  bounce = 0.5;
  private parts: LtPart[] = [];
  private pegs: LtPt[] = LT_PEGS;
  /** Скільки кульок уже перефарбувала кожна банка за цей залп */
  private used = new Map<number, number>();
  /** Залп затягнувся: магніти, кисіль і нори більше не тримають */
  tired = false;
  private events: LtHit[] = [];
  private nextId = 1;
  private rest = 0;

  constructor(private rnd: () => number) {}

  setParts(parts: LtPart[]) {
    this.parts = parts;
    this.pegs = LT_PEGS.filter((p) => !parts.some((q) => same(LT_SPOTS[q.spot], p)));
  }

  /** Новий залп: фарби знову повні */
  refill() {
    this.balls = [];
    this.used.clear();
    this.tired = false;
  }

  emit(type: number, x: number, y: number, seat = -1, value = 0) {
    if (this.events.length < 60) this.events.push([type, Math.round(x), Math.round(y), seat, value]);
  }
  readEvents() {
    return this.events.splice(0);
  }

  spawn(seat: number, x: number, over: Partial<Ball> = {}): Ball {
    const b: Ball = { id: this.nextId++, x: x + (this.rnd() - 0.5) * 34, y: LT.top, vx: (this.rnd() - 0.5) * 90, vy: 40, seat, mult: 1, gold: false, held: null, inside: null, still: 0, dives: 0, splits: 0, ...over };
    this.balls.push(b);
    return b;
  }

  /** Гупнули по автомату: свої кульки летять дужче за чужі. seat null — сусід із перфоратором */
  nudge(dir: 1 | -1, seat: number | null) {
    for (const b of this.balls) {
      if (b.held !== null || b.y > LT.wall - 10) continue;
      b.vx += dir * (b.seat === seat ? 430 : 230) * (0.8 + this.rnd() * 0.4);
      b.vy -= 130;
    }
  }

  get magnetOn() {
    return !this.tired && this.time % (LT.magnet.on + LT.magnet.off) < LT.magnet.on;
  }

  step(dt: number): BoardHit[] {
    const hits: BoardHit[] = [];
    this.rest += dt;
    while (this.rest >= STEP) {
      this.rest -= STEP;
      this.sub(hits);
    }
    return hits;
  }

  private sub(hits: BoardHit[]) {
    this.time += STEP;
    const gone = new Set<Ball>();
    for (const b of [...this.balls]) {
      if (b.held !== null) {
        if (this.time < b.held) continue;
        b.held = null;
        const a = this.rnd() * Math.PI * 2;
        b.vx = Math.cos(a) * 340;
        b.vy = Math.sin(a) * 260 - 60;
        this.emit(LT_HIT.spit, b.x, b.y, b.seat);
      }
      b.vy += this.gravity * STEP;
      this.pull(b);
      const v = Math.hypot(b.vx, b.vy);
      if (v > MAX_V) {
        b.vx *= MAX_V / v;
        b.vy *= MAX_V / v;
      }
      b.x += b.vx * STEP;
      b.y += b.vy * STEP;
      this.edges(b);
      for (const [x, y] of this.pegs) if (Math.abs(y - b.y) < 40 && this.hit(b, x, y, LT.pegR, this.bounce) > 70) this.emit(LT_HIT.peg, b.x, b.y, b.seat);
      this.touchParts(b, hits);
      if (b.y > LT.goal) {
        gone.add(b);
        hits.push({ kind: "pocket", ball: b, pocket: Math.max(0, Math.min(LT.pockets - 1, Math.floor(b.x / ltPocketW))) });
        continue;
      }
      // Застрягла між кілочками — штурхаємо
      b.still = v < 28 ? b.still + STEP : 0;
      if (b.still > 0.6) {
        b.still = 0;
        b.vx += (this.rnd() - 0.5) * 380;
        b.vy -= 170;
      }
    }
    if (gone.size) this.balls = this.balls.filter((b) => !gone.has(b));
    this.collide();
  }

  /** Магніт тягне, вентилятор дме */
  private pull(b: Ball) {
    for (const p of this.parts) {
      if (p.kind !== "magnet" && p.kind !== "fan") continue;
      const [x, y] = LT_SPOTS[p.spot];
      const dx = x - b.x;
      const dy = y - b.y;
      if (p.kind === "magnet") {
        const d = Math.hypot(dx, dy);
        if (!this.magnetOn || d > LT.magnet.r || d < 1) continue;
        const a = 1700 * (1 - d / LT.magnet.r) + 260;
        b.vx += (dx / d) * a * STEP;
        b.vy += (dy / d) * a * STEP;
      } else {
        const along = -dx * p.dir;
        if (along < 0 || along > LT.fan.len || Math.abs(dy) > LT.fan.half) continue;
        b.vx += p.dir * 1500 * (1 - along / (LT.fan.len * 1.3)) * STEP;
      }
    }
  }

  private edges(b: Ball) {
    const r = LT.ballR;
    if (b.x < r) {
      b.x = r;
      b.vx = Math.abs(b.vx) * 0.6;
    } else if (b.x > LT.w - r) {
      b.x = LT.w - r;
      b.vx = -Math.abs(b.vx) * 0.6;
    }
    if (b.y < r) {
      b.y = r;
      b.vy = Math.abs(b.vy) * 0.5;
    }
    if (b.y < LT.wall - 40) return;
    // Перегородки між лунками: кругла верхівка й рівна стінка
    for (let i = 1; i < LT.pockets; i++) {
      const x = i * ltPocketW;
      if (Math.abs(b.x - x) > r + 8) continue;
      if (b.y < LT.wall) this.hit(b, x, LT.wall, 6, 0.4);
      else {
        const side = b.x < x ? -1 : 1;
        b.x = x + side * (r + 6);
        b.vx = side * Math.abs(b.vx) * 0.4;
      }
    }
  }

  /** Пружний удар об нерухоме коло; повертає силу удару. Відскок щоразу трохи інший: на те він і лототрон */
  private hit(b: Ball, x: number, y: number, r: number, e: number): number {
    const dx = b.x - x;
    const dy = b.y - y;
    const R = r + LT.ballR;
    const d2 = dx * dx + dy * dy;
    if (d2 >= R * R) return 0;
    const d = Math.sqrt(d2) || 0.01;
    const [nx, ny] = d2 ? [dx / d, dy / d] : [0, -1];
    b.x = x + nx * R;
    b.y = y + ny * R;
    const vn = b.vx * nx + b.vy * ny;
    if (vn >= 0) return 0;
    b.vx -= (1 + e) * vn * nx;
    b.vy -= (1 + e) * vn * ny;
    b.vx += (this.rnd() - 0.5) * Math.min(120, -vn * 0.5);
    return -vn;
  }

  private touchParts(b: Ball, hits: BoardHit[]) {
    for (const p of this.parts) {
      const [x, y] = LT_SPOTS[p.spot];
      const d = Math.hypot(b.x - x, b.y - y);
      if (d > 80) {
        if (b.inside === p.spot) b.inside = null;
        continue;
      }
      if (p.kind === "spring") {
        if (d < LT.partR + LT.ballR) {
          this.hit(b, x, y, LT.partR, 0.2);
          const a = Math.atan2(b.y - y, b.x - x) + (this.rnd() - 0.5) * 0.5;
          b.vx = Math.cos(a) * 620;
          b.vy = Math.sin(a) * 620;
          this.emit(LT_HIT.spring, x, y, b.seat);
          hits.push({ kind: "part", ball: b, part: p });
        }
        continue;
      }
      if (p.kind === "magnet" || p.kind === "fan") {
        this.hit(b, x, y, LT.partR - 8, 0.3);
        continue;
      }
      if (d > LT.partR + 6 || b.inside === p.spot) continue;
      b.inside = p.spot;
      if (this.enter(b, p, x, y)) hits.push({ kind: "part", ball: b, part: p });
      if (p.kind === "portal" || p.kind === "glue") return;
    }
  }

  /** Чи деталь справді спрацювала */
  private enter(b: Ball, p: LtPart, x: number, y: number): boolean {
    switch (p.kind) {
      case "portal": {
        if (this.tired || b.dives >= MAX_DIVES) return false;
        b.dives++;
        this.emit(LT_HIT.portal, x, y, b.seat);
        const others = this.parts.filter((q) => q.kind === "portal" && q.spot !== p.spot);
        const out = others[Math.floor(this.rnd() * others.length)];
        [b.x, b.y] = out ? LT_SPOTS[out.spot] : [100 + this.rnd() * (LT.w - 200), LT.top];
        b.inside = out ? out.spot : null;
        b.vx = (this.rnd() - 0.5) * 420;
        b.vy = out ? -120 - this.rnd() * 160 : 40;
        this.emit(LT_HIT.spit, b.x, b.y, b.seat);
        break;
      }
      case "split": {
        if (b.splits >= MAX_SPLITS || this.balls.length >= MAX_BALLS) return false;
        b.splits++;
        const vx = 150 + this.rnd() * 130;
        b.vx = -vx;
        this.balls.push({ ...b, id: this.nextId++, vx, still: 0 });
        this.emit(LT_HIT.split, x, y, b.seat);
        break;
      }
      case "paint":
        if (p.seat === null || p.seat === b.seat || (this.used.get(p.spot) ?? 0) >= LT.paint) return false;
        this.used.set(p.spot, (this.used.get(p.spot) ?? 0) + 1);
        b.seat = p.seat;
        this.emit(LT_HIT.paint, x, y, p.seat);
        break;
      case "toll":
        if (p.seat === null || p.seat === b.seat) return false;
        this.emit(LT_HIT.toll, x, y, p.seat, LT.toll);
        break;
      case "glue":
        if (this.tired) return false;
        b.held = this.time + 0.8 + this.rnd() * 0.7;
        b.x = x + (this.rnd() - 0.5) * 16;
        b.y = y + (this.rnd() - 0.5) * 16;
        b.vx = b.vy = 0;
        this.emit(LT_HIT.glue, x, y, b.seat);
        break;
      case "dice":
        b.mult = DICE[Math.floor(this.rnd() * DICE.length)];
        this.emit(LT_HIT.dice, x, y, b.seat, b.mult);
        break;
    }
    return true;
  }

  private collide() {
    const R = LT.ballR * 2;
    const n = this.balls.length;
    for (let i = 0; i < n; i++)
      for (let j = i + 1; j < n; j++) {
        const p = this.balls[i];
        const q = this.balls[j];
        const dx = q.x - p.x;
        const dy = q.y - p.y;
        if (Math.abs(dx) >= R || Math.abs(dy) >= R || p.held !== null || q.held !== null) continue;
        const d = Math.hypot(dx, dy);
        if (d >= R || d === 0) continue;
        const nx = dx / d;
        const ny = dy / d;
        const push = (R - d) / 2;
        p.x -= nx * push;
        p.y -= ny * push;
        q.x += nx * push;
        q.y += ny * push;
        const v = (q.vx - p.vx) * nx + (q.vy - p.vy) * ny;
        if (v >= 0) continue;
        const k = v * 0.8;
        p.vx += nx * k;
        p.vy += ny * k;
        q.vx -= nx * k;
        q.vy -= ny * k;
        if (v < -170) this.emit(LT_HIT.ball, (p.x + q.x) / 2, (p.y + q.y) / 2, p.seat);
      }
  }
}
