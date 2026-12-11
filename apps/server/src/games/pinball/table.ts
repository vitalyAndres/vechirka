import { PB_EVENT, PINBALL, type PbCircle, type PbFlipper, type PbSeg } from "@vechirka/shared";

const P = PINBALL;

/** Геометрія столу під кількість секторів (гравців) */
export function makeTable(n: number): { walls: PbSeg[]; bumpers: PbCircle[]; targets: PbCircle[]; flippers: PbFlipper[] } {
  const { w: W, h: H, flipperY: FY, flipperGap: G } = P;
  const S = W / n;
  const walls: PbSeg[] = [
    [0, 0, W, 0],
    [0, 0, 0, H + 60],
    [W, 0, W, H + 60],
    // Скошені верхні кути
    [0, 220, 220, 0],
    [W - 220, 0, W, 220],
  ];
  const flippers: PbFlipper[] = [];
  for (let i = 0; i < n; i++) {
    const x0 = i * S;
    const cx = x0 + S / 2;
    // Напрямні: від краю сектора вниз до осей фліперів (схил як у опущеного фліпера)
    const slope = Math.tan(P.flipperRest);
    walls.push([x0, FY - (cx - G - x0) * slope, cx - G, FY]);
    walls.push([cx + G, FY, x0 + S, FY - (x0 + S - cx - G) * slope]);
    flippers.push([cx - G, FY, 1, i], [cx + G, FY, -1, i]);
  }
  // Бампери: ряд із n+1 угорі та n над центрами секторів
  const bumpers: PbCircle[] = [];
  for (let k = 0; k <= n; k++) bumpers.push([Math.round(((k + 0.5) * W) / (n + 1)), 300, P.bumperR]);
  for (let i = 0; i < n; i++) bumpers.push([Math.round((i + 0.5) * S), 500, P.bumperR]);
  // Ряд цілей-вогників під стелею
  const T = 2 * n + 2;
  const targets: PbCircle[] = [];
  for (let k = 0; k < T; k++) targets.push([Math.round(260 + ((k + 0.5) * (W - 520)) / T), 120, P.targetR]);
  return { walls, bumpers, targets, flippers };
}

export interface Ball {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Сектор, чий фліпер останнім торкнувся кульки */
  toucher: number | null;
  /** До якого часу (с від початку) кулька застрахована */
  saveUntil: number;
  /** Скільки секунд кулька тупцює на місці (не відходить від точки ax, ay) */
  still: number;
  ax: number;
  ay: number;
  /** Кульку тримає альбатрос до цього моменту (с від початку), потім підкидає */
  held?: number;
}

export interface Flipper {
  x: number;
  y: number;
  dir: number;
  sector: number;
  /** Кут від опущеного (rest) до піднятого (up), у системі лівого фліпера */
  th: number;
  /** Кутова швидкість th, рад/с */
  w: number;
  on: boolean;
}

export type TableHit =
  | { kind: "bumper"; ball: Ball; idx: number }
  | { kind: "target"; ball: Ball; idx: number; bank: boolean }
  | { kind: "drain"; ball: Ball; sector: number; saved: boolean }
  | { kind: "touch"; ball: Ball; sector: number };

const SUB = 10;
const UP_SPEED = 20;
const DOWN_SPEED = 12;

/** Найближча точка відрізка до точки */
function closest(px: number, py: number, x1: number, y1: number, x2: number, y2: number): [number, number] {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const l2 = dx * dx + dy * dy || 1;
  const k = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / l2));
  return [x1 + dx * k, y1 + dy * k];
}

export class Table {
  balls: Ball[] = [];
  flippers: Flipper[];
  lit: boolean[];
  gates: boolean[];
  events: number[][] = [];
  /** Секунди від початку (для страховки кульки) */
  time = 0;
  private nextId = 1;
  readonly sectors: number;

  constructor(
    readonly walls: PbSeg[],
    readonly bumpers: PbCircle[],
    readonly targets: PbCircle[],
    flippers: PbFlipper[],
    private random: () => number,
  ) {
    this.flippers = flippers.map(([x, y, dir, sector]) => ({ x, y, dir, sector, th: P.flipperRest, w: 0, on: false }));
    this.lit = targets.map(() => false);
    this.sectors = Math.max(1, ...flippers.map((f) => f[3] + 1));
    this.gates = Array(this.sectors).fill(false);
  }

  /** Кут фліпера в системі екрана */
  angle(f: Flipper) {
    return f.dir === 1 ? f.th : Math.PI - f.th;
  }

  /** Відрізок закритого сектора: пружина під фліперами */
  gateSeg(sector: number): PbSeg {
    const S = P.w / this.sectors;
    const cx = (sector + 0.5) * S;
    const y = P.flipperY + P.flipperLen * Math.sin(P.flipperRest) + 18;
    return [cx - P.flipperGap, y, cx + P.flipperGap, y];
  }

  /** Нова кулька згори по центру */
  launch(save = true): Ball {
    const b: Ball = {
      id: this.nextId++,
      x: P.w / 2 + (this.random() - 0.5) * 240,
      y: 60,
      vx: (this.random() - 0.5) * 360,
      vy: 60,
      toucher: null,
      saveUntil: save ? this.time + P.ballSave : 0,
      still: 0,
      ax: 0,
      ay: 0,
    };
    this.balls.push(b);
    this.events.push([PB_EVENT.launch, Math.round(b.x), Math.round(b.y)]);
    return b;
  }

  /** Альбатрос хапає кульку: вона завмирає на seconds, потім злітає вгору */
  hold(ball: Ball, seconds: number) {
    ball.held = this.time + seconds;
    ball.vx = 0;
    ball.vy = 0;
  }

  setFlipper(sector: number, side: "l" | "r", on: boolean) {
    const f = this.flippers.find((x) => x.sector === sector && (side === "l" ? x.dir === 1 : x.dir === -1));
    if (!f || f.on === on) return;
    f.on = on;
    if (on) this.events.push([PB_EVENT.flip, Math.round(f.x), Math.round(f.y)]);
  }

  step(dt: number): TableHit[] {
    const hits: TableHit[] = [];
    const h = dt / SUB;
    for (let s = 0; s < SUB; s++) {
      this.time += h;
      // Фліпери
      for (const f of this.flippers) {
        const target = f.on && !this.gates[f.sector] ? P.flipperUp : P.flipperRest;
        const speed = target < f.th ? UP_SPEED : DOWN_SPEED;
        const d = target - f.th;
        const move = Math.sign(d) * Math.min(Math.abs(d), speed * h);
        f.th += move;
        f.w = move / h;
      }
      for (const b of this.balls) {
        if (b.held !== undefined) {
          if (this.time < b.held) {
            b.vx = 0;
            b.vy = 0;
            b.still = 0;
            continue;
          }
          // Альбатрос відпускає — кулька летить угору
          b.held = undefined;
          b.vy = -1000 - this.random() * 300;
          b.vx = (this.random() - 0.5) * 700;
        }
        b.vy += P.gravity * h;
        b.x += b.vx * h;
        b.y += b.vy * h;
        this.collide(b, hits);
      }
      this.collideBalls();
    }
    // Стік і «застряглі» кульки: застряглою вважаємо кульку, що 2 с не відходить далі ніж на 28 px
    // (навіть якщо тремтить між стінкою і фліпером зі швидкістю)
    const keep: Ball[] = [];
    for (const b of this.balls) {
      if (Math.hypot(b.x - b.ax, b.y - b.ay) > 28) {
        b.ax = b.x;
        b.ay = b.y;
        b.still = 0;
      } else b.still += dt;
      if (b.still > 2) {
        // Поштовх столу
        b.vy = -500 - this.random() * 300;
        b.vx = (this.random() - 0.5) * 500;
        b.still = 0;
      }
      if (b.y > P.h + 30) {
        const sector = Math.max(0, Math.min(this.sectors - 1, Math.floor(b.x / (P.w / this.sectors))));
        const saved = this.time < b.saveUntil;
        hits.push({ kind: "drain", ball: b, sector, saved });
        this.events.push([saved ? PB_EVENT.save : PB_EVENT.drain, Math.round(b.x), Math.round(P.h)]);
        continue;
      }
      keep.push(b);
    }
    this.balls = keep;
    return hits;
  }

  private collide(b: Ball, hits: TableHit[]) {
    const r = P.ballR;
    // Стіни
    const segs: PbSeg[] = [...this.walls];
    for (let i = 0; i < this.sectors; i++) if (this.gates[i]) segs.push(this.gateSeg(i));
    for (let k = 0; k < segs.length; k++) {
      const [x1, y1, x2, y2] = segs[k];
      const [cx, cy] = closest(b.x, b.y, x1, y1, x2, y2);
      const dx = b.x - cx;
      const dy = b.y - cy;
      const d = Math.hypot(dx, dy);
      if (d >= r || d < 1e-6) continue;
      const nx = dx / d;
      const ny = dy / d;
      b.x += nx * (r - d);
      b.y += ny * (r - d);
      const isGate = k >= this.walls.length;
      if (isGate) {
        // Пружина закритого сектора підкидає кульку вгору
        b.vy = -950 - this.random() * 250;
        b.vx = (this.random() - 0.5) * 400;
        this.events.push([PB_EVENT.gate, Math.round(b.x), Math.round(b.y)]);
        continue;
      }
      const vn = b.vx * nx + b.vy * ny;
      if (vn < 0) {
        b.vx -= 1.5 * vn * nx;
        b.vy -= 1.5 * vn * ny;
      }
    }
    // Бампери: відштовхують сильніше, ніж влетіла кулька
    this.bumpers.forEach(([x, y, R], idx) => {
      const dx = b.x - x;
      const dy = b.y - y;
      const d = Math.hypot(dx, dy);
      if (d >= R + r || d < 1e-6) return;
      const nx = dx / d;
      const ny = dy / d;
      b.x = x + nx * (R + r);
      b.y = y + ny * (R + r);
      const vn = b.vx * nx + b.vy * ny;
      b.vx -= 2 * vn * nx;
      b.vy -= 2 * vn * ny;
      b.vx += nx * 320;
      b.vy += ny * 320;
      this.clamp(b);
      hits.push({ kind: "bumper", ball: b, idx });
      this.events.push([PB_EVENT.bumper, x, y]);
    });
    // Цілі-вогники
    this.targets.forEach(([x, y, R], idx) => {
      const dx = b.x - x;
      const dy = b.y - y;
      const d = Math.hypot(dx, dy);
      if (d >= R + r || d < 1e-6) return;
      const nx = dx / d;
      const ny = dy / d;
      b.x = x + nx * (R + r);
      b.y = y + ny * (R + r);
      const vn = b.vx * nx + b.vy * ny;
      if (vn < 0) {
        b.vx -= 1.7 * vn * nx;
        b.vy -= 1.7 * vn * ny;
      }
      if (this.lit[idx]) return;
      this.lit[idx] = true;
      const bank = this.lit.every(Boolean);
      if (bank) this.lit = this.lit.map(() => false);
      hits.push({ kind: "target", ball: b, idx, bank });
      this.events.push([bank ? PB_EVENT.bank : PB_EVENT.target, x, y]);
    });
    // Фліпери: капсула, що обертається навколо осі
    for (const f of this.flippers) {
      const a = this.angle(f);
      const ux = Math.cos(a);
      const uy = Math.sin(a);
      const tx = f.x + ux * P.flipperLen;
      const ty = f.y + uy * P.flipperLen;
      const [cx, cy] = closest(b.x, b.y, f.x, f.y, tx, ty);
      const dx = b.x - cx;
      const dy = b.y - cy;
      const d = Math.hypot(dx, dy);
      const R = r + P.flipperR;
      if (d >= R || d < 1e-6) continue;
      const nx = dx / d;
      const ny = dy / d;
      b.x += nx * (R - d);
      b.y += ny * (R - d);
      // Швидкість поверхні фліпера в точці дотику
      const omega = f.dir === 1 ? f.w : -f.w;
      // Біля самої осі плече майже нуль, і кулька в «кишені» між напрямною й фліпером не вилітала б:
      // беремо плече щонайменше третину довжини фліпера
      const arm = Math.hypot(cx - f.x, cy - f.y);
      const lever = Math.max(arm, P.flipperLen / 3) / (arm || 1);
      const rx = arm > 1e-6 ? (cx - f.x) * lever : ux * (P.flipperLen / 3);
      const ry = arm > 1e-6 ? (cy - f.y) * lever : uy * (P.flipperLen / 3);
      const sx = -omega * ry;
      const sy = omega * rx;
      const rvx = b.vx - sx;
      const rvy = b.vy - sy;
      const vn = rvx * nx + rvy * ny;
      if (vn < 0) {
        b.vx = sx + rvx - 1.45 * vn * nx;
        b.vy = sy + rvy - 1.45 * vn * ny;
        this.clamp(b);
      }
      if (b.toucher !== f.sector) hits.push({ kind: "touch", ball: b, sector: f.sector });
      b.toucher = f.sector;
    }
  }

  private collideBalls() {
    const r = P.ballR;
    for (let i = 0; i < this.balls.length; i++)
      for (let j = i + 1; j < this.balls.length; j++) {
        const a = this.balls[i];
        const c = this.balls[j];
        const dx = c.x - a.x;
        const dy = c.y - a.y;
        const d = Math.hypot(dx, dy);
        if (d >= 2 * r || d < 1e-6) continue;
        const nx = dx / d;
        const ny = dy / d;
        const push = (2 * r - d) / 2;
        a.x -= nx * push;
        a.y -= ny * push;
        c.x += nx * push;
        c.y += ny * push;
        const rel = (c.vx - a.vx) * nx + (c.vy - a.vy) * ny;
        if (rel < 0) {
          a.vx += rel * nx;
          a.vy += rel * ny;
          c.vx -= rel * nx;
          c.vy -= rel * ny;
        }
      }
  }

  private clamp(b: Ball) {
    const sp = Math.hypot(b.vx, b.vy);
    if (sp > P.maxSpeed) {
      b.vx *= P.maxSpeed / sp;
      b.vy *= P.maxSpeed / sp;
    }
  }

  readEvents() {
    const e = this.events;
    this.events = [];
    return e;
  }
}
