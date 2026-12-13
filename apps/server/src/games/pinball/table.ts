import {
  PB_EVENT,
  PB_PICKUP_R,
  PB_PORTAL_R,
  PINBALL,
  type PbArenaId,
  type PbBrick,
  type PbCircle,
  type PbExtras,
  type PbFlipper,
  type PbMover,
  type PbPowerId,
  type PbSeg,
} from "@vechirka/shared";

const P = PINBALL;

export const NO_EXTRAS: PbExtras = { kickers: [], movers: [], bricks: [], portals: [], hole: null, gravity: P.gravity };

export interface TableGeometry {
  walls: PbSeg[];
  bumpers: PbCircle[];
  targets: PbCircle[];
  flippers: PbFlipper[];
  extras: PbExtras;
}

/** Геометрія столу під кількість секторів (гравців) і арену */
export function makeTable(n: number, arena: PbArenaId = "circus"): TableGeometry {
  const base = baseTable(n);
  const { w: W } = P;
  const S = W / n;
  // Рогатки на бічних стінках: відкидають кульку, що сповзає по стінці, назад у поле
  const kickers: PbSeg[] = [
    [0, 560, 34, 680],
    [W, 560, W - 34, 680],
  ];
  const extras: PbExtras = { ...NO_EXTRAS, kickers };
  if (arena === "space") {
    // Чорна діра посередині, навколо неї кружляють три планети-бампери; гравітація слабша
    extras.hole = [800, 430, 190];
    extras.gravity = 700;
    extras.movers = [0, 1, 2].map((k): PbMover => [800, 430, 26, 250, 250, 0.7, (k * 2 * Math.PI) / 3]);
    base.bumpers = [
      [300, 270, P.bumperR],
      [W - 300, 270, P.bumperR],
    ];
  } else if (arena === "castle") {
    // Два ряди цеглин закривають вогники; таємний хід з лівого низу — нагору за мури
    const bricks: PbBrick[] = [];
    const bw = 108;
    for (let k = 0; k < 10; k++) bricks.push([260 + k * bw, 168, bw - 6, 24]);
    for (let k = 0; k < 9; k++) bricks.push([314 + k * bw, 198, bw - 6, 24]);
    extras.bricks = bricks;
    extras.portals = [[150, 600, 800, 62]];
    base.bumpers = [
      [520, 340, P.bumperR],
      [W - 520, 340, P.bumperR],
      ...Array.from({ length: n }, (_, i): PbCircle => [Math.round((i + 0.5) * S), 500, P.bumperR]),
    ];
  } else if (arena === "portals") {
    // Дві пари порталів навхрест; верхній ряд бамперів їздить туди-сюди
    extras.portals = [
      [120, 640, W - 140, 230],
      [W - 120, 640, 140, 230],
    ];
    extras.movers = Array.from({ length: n + 1 }, (_, k): PbMover => [Math.round(((k + 0.5) * W) / (n + 1)), 320, P.bumperR, 130, 0, 1.1, k % 2 ? Math.PI : 0]);
    base.bumpers = Array.from({ length: n }, (_, i): PbCircle => [Math.round((i + 0.5) * S), 500, P.bumperR]);
  }
  return { ...base, extras };
}

function baseTable(n: number): Omit<TableGeometry, "extras"> {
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
  /** Кулька в чорній дірі (її виплюне, коли скінчиться held) */
  inHole?: boolean;
  /** До якого часу кулька не реагує на портали й чорну діру (с від початку) */
  cool?: number;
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
  | { kind: "touch"; ball: Ball; sector: number }
  | { kind: "kicker"; ball: Ball }
  | { kind: "brick"; ball: Ball; idx: number; all: boolean }
  | { kind: "portal"; ball: Ball }
  | { kind: "hole"; ball: Ball }
  | { kind: "power"; ball: Ball; power: PbPowerId };

export interface Pickup {
  id: number;
  x: number;
  y: number;
  kind: PbPowerId;
  /** Зникне о цій порі (с від початку) */
  until: number;
}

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
  /** Бустери й TILT, які виставляє гра щокадру */
  shields: boolean[];
  big: boolean[];
  tilt: boolean[];
  slow = false;
  fire = false;
  /** Цілі цеглини */
  bricksUp: boolean[];
  pickups: Pickup[] = [];
  readonly extras: PbExtras;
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
    extras: PbExtras = NO_EXTRAS,
  ) {
    this.extras = extras;
    this.flippers = flippers.map(([x, y, dir, sector]) => ({ x, y, dir, sector, th: P.flipperRest, w: 0, on: false }));
    this.lit = targets.map(() => false);
    this.sectors = Math.max(1, ...flippers.map((f) => f[3] + 1));
    this.gates = Array(this.sectors).fill(false);
    this.shields = Array(this.sectors).fill(false);
    this.big = Array(this.sectors).fill(false);
    this.tilt = Array(this.sectors).fill(false);
    this.bricksUp = extras.bricks.map(() => true);
  }

  static from(g: TableGeometry, random: () => number) {
    return new Table(g.walls, g.bumpers, g.targets, g.flippers, random, g.extras);
  }

  /** Довжина фліпера з урахуванням бустера */
  flipLen(f: Flipper) {
    return P.flipperLen * (this.big[f.sector] ? 1.4 : 1);
  }

  /** Положення рухомого бампера зараз */
  moverAt(m: PbMover, t = this.time): [number, number, number, number] {
    const [x, y, , ax, ay, w, ph] = m;
    const th = w * t + ph;
    return [x + ax * Math.sin(th), y + ay * Math.cos(th), ax * w * Math.cos(th), -ay * w * Math.sin(th)];
  }

  /** Новий бустер на полі — у вільному місці верхньої половини */
  spawnPickup(kind: PbPowerId, seconds = 20): Pickup | null {
    const busy: [number, number, number][] = [
      ...this.bumpers.map(([x, y, r]): [number, number, number] => [x, y, r + 50]),
      ...this.targets.map(([x, y, r]): [number, number, number] => [x, y, r + 40]),
      ...this.extras.portals.flatMap(([a, b, c, d]): [number, number, number][] => [
        [a, b, PB_PORTAL_R + 50],
        [c, d, PB_PORTAL_R + 50],
      ]),
      ...this.extras.bricks.map(([x, y, w, h]): [number, number, number] => [x + w / 2, y + h / 2, w / 2 + 40]),
      ...this.pickups.map((p): [number, number, number] => [p.x, p.y, 120]),
    ];
    const hole = this.extras.hole;
    for (let tries = 0; tries < 40; tries++) {
      const x = 260 + this.random() * (P.w - 520);
      const y = 260 + this.random() * 380;
      if (busy.some(([bx, by, r]) => Math.hypot(x - bx, y - by) < r)) continue;
      if (hole && Math.hypot(x - hole[0], y - hole[1]) < 90) continue;
      if (this.extras.movers.some((m) => Math.abs(y - m[1]) < m[4] + m[2] + 40 && Math.abs(x - m[0]) < m[3] + m[2] + 40)) continue;
      const p: Pickup = { id: this.nextId++, x: Math.round(x), y: Math.round(y), kind, until: this.time + seconds };
      this.pickups.push(p);
      return p;
    }
    return null;
  }

  /** Трусонути стіл: кульки внизу сектора підстрибують */
  nudge(sector: number) {
    const S = P.w / this.sectors;
    let any = false;
    for (const b of this.balls) {
      if (b.held !== undefined || b.x < sector * S - 20 || b.x > (sector + 1) * S + 20 || b.y < P.flipperY - 320) continue;
      b.vy = Math.min(b.vy, -620 - this.random() * 220);
      b.vx += (this.random() - 0.5) * 360;
      any = true;
    }
    this.events.push([PB_EVENT.nudge, Math.round((sector + 0.5) * S), P.flipperY]);
    return any;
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
    if (this.slow) dt *= 0.55;
    const h = dt / SUB;
    const gravity = this.extras.gravity;
    for (let s = 0; s < SUB; s++) {
      this.time += h;
      // Фліпери
      for (const f of this.flippers) {
        const target = f.on && !this.gates[f.sector] && !this.tilt[f.sector] ? P.flipperUp : P.flipperRest;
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
          // Альбатрос (або чорна діра) відпускає — кулька летить угору
          b.held = undefined;
          b.vy = -1000 - this.random() * 300;
          b.vx = (this.random() - 0.5) * 700;
          if (b.inHole) {
            b.inHole = false;
            b.cool = this.time + 1.5;
            b.vy = -700 - this.random() * 500;
            b.vx = (this.random() - 0.5) * 1000;
            this.events.push([PB_EVENT.spit, Math.round(b.x), Math.round(b.y)]);
          }
        }
        b.vy += gravity * h;
        this.pull(b, h, hits);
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
    this.pickups = this.pickups.filter((p) => p.until > this.time);
    return hits;
  }

  private collide(b: Ball, hits: TableHit[]) {
    const r = P.ballR;
    // Стіни
    const segs: PbSeg[] = [...this.walls];
    const nWalls = segs.length;
    segs.push(...this.extras.kickers);
    const nKick = segs.length;
    for (let i = 0; i < this.sectors; i++) if (this.gates[i] || this.shields[i]) segs.push(this.gateSeg(i));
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
      if (k >= nKick) {
        // Пружина закритого сектора або щит підкидає кульку вгору
        b.vy = -950 - this.random() * 250;
        b.vx = (this.random() - 0.5) * 400;
        const sector = Math.max(0, Math.min(this.sectors - 1, Math.floor(b.x / (P.w / this.sectors))));
        this.events.push([this.gates[sector] ? PB_EVENT.gate : PB_EVENT.shield, Math.round(b.x), Math.round(b.y)]);
        continue;
      }
      if (k >= nWalls) {
        // Рогатка: відбиває й додає поштовх від себе
        const vn = b.vx * nx + b.vy * ny;
        if (vn < 0) {
          b.vx -= 2 * vn * nx;
          b.vy -= 2 * vn * ny;
        }
        b.vx += nx * 420;
        b.vy += ny * 420 - 120;
        this.clamp(b);
        hits.push({ kind: "kicker", ball: b });
        this.events.push([PB_EVENT.kicker, Math.round(cx), Math.round(cy)]);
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
    // Рухомі бампери: як звичайні, але ще й передають свою швидкість
    this.extras.movers.forEach((m, idx) => {
      const [x, y, mvx, mvy] = this.moverAt(m);
      const R = m[2];
      const dx = b.x - x;
      const dy = b.y - y;
      const d = Math.hypot(dx, dy);
      if (d >= R + r || d < 1e-6) return;
      const nx = dx / d;
      const ny = dy / d;
      b.x = x + nx * (R + r);
      b.y = y + ny * (R + r);
      const vn = (b.vx - mvx) * nx + (b.vy - mvy) * ny;
      if (vn < 0) {
        b.vx -= 2 * vn * nx;
        b.vy -= 2 * vn * ny;
      }
      b.vx += nx * 300;
      b.vy += ny * 300;
      this.clamp(b);
      hits.push({ kind: "bumper", ball: b, idx: this.bumpers.length + idx });
      this.events.push([PB_EVENT.bumper, Math.round(x), Math.round(y)]);
    });
    // Цеглини: розбиваються від удару
    this.extras.bricks.forEach(([x, y, w, hh], idx) => {
      if (!this.bricksUp[idx]) return;
      const cx = Math.max(x, Math.min(x + w, b.x));
      const cy = Math.max(y, Math.min(y + hh, b.y));
      const dx = b.x - cx;
      const dy = b.y - cy;
      const d = Math.hypot(dx, dy);
      if (d >= r) return;
      const nx = d > 1e-6 ? dx / d : 0;
      const ny = d > 1e-6 ? dy / d : b.vy > 0 ? -1 : 1;
      b.x = cx + nx * r;
      b.y = cy + ny * r;
      const vn = b.vx * nx + b.vy * ny;
      if (vn < 0) {
        b.vx -= 1.8 * vn * nx;
        b.vy -= 1.8 * vn * ny;
      }
      this.bricksUp[idx] = false;
      const all = this.bricksUp.every((u) => !u);
      hits.push({ kind: "brick", ball: b, idx, all });
      this.events.push([PB_EVENT.brick, Math.round(x + w / 2), Math.round(y + hh / 2)]);
    });
    // Портали: кулька вилітає з пари з тією ж швидкістю
    if (!(b.cool && this.time < b.cool))
      for (const [x1, y1, x2, y2] of this.extras.portals) {
        const d1 = Math.hypot(b.x - x1, b.y - y1);
        const d2 = Math.hypot(b.x - x2, b.y - y2);
        if (d1 >= PB_PORTAL_R && d2 >= PB_PORTAL_R) continue;
        const [fx, fy, tx, ty] = d1 < PB_PORTAL_R ? [x1, y1, x2, y2] : [x2, y2, x1, y1];
        let sp = Math.hypot(b.vx, b.vy);
        if (sp < 350) {
          // Повільна кулька вилітає вниз-убік, щоб не лишитися в порталі
          b.vx = (this.random() - 0.5) * 300;
          b.vy = 350;
          sp = 350;
        }
        b.x = tx + (b.vx / sp) * 6;
        b.y = ty + (b.vy / sp) * 6;
        b.cool = this.time + 0.8;
        hits.push({ kind: "portal", ball: b });
        this.events.push([PB_EVENT.portal, fx, fy], [PB_EVENT.portal, tx, ty]);
        break;
      }
    // Бустери
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const p = this.pickups[i];
      if (Math.hypot(b.x - p.x, b.y - p.y) >= PB_PICKUP_R + r) continue;
      this.pickups.splice(i, 1);
      hits.push({ kind: "power", ball: b, power: p.kind });
      this.events.push([PB_EVENT.power, p.x, p.y]);
    }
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
      const len = this.flipLen(f);
      const tx = f.x + ux * len;
      const ty = f.y + uy * len;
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
      const lever = Math.max(arm, len / 3) / (arm || 1);
      const rx = arm > 1e-6 ? (cx - f.x) * lever : ux * (len / 3);
      const ry = arm > 1e-6 ? (cy - f.y) * lever : uy * (len / 3);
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

  /** Чорна діра: притягує, а повільну кульку в центрі ковтає на секунду */
  private pull(b: Ball, h: number, hits: TableHit[]) {
    const hole = this.extras.hole;
    if (!hole || b.held !== undefined || (b.cool && this.time < b.cool)) return;
    const [x, y, R] = hole;
    const dx = x - b.x;
    const dy = y - b.y;
    const d = Math.hypot(dx, dy);
    if (d > R || d < 1e-6) return;
    const k = 1500 * (1 - d / R);
    b.vx += (dx / d) * k * h;
    b.vy += (dy / d) * k * h;
    if (d < 22 && Math.hypot(b.vx, b.vy) < 900) {
      b.x = x;
      b.y = y;
      b.inHole = true;
      this.hold(b, 1.1);
      hits.push({ kind: "hole", ball: b });
      this.events.push([PB_EVENT.hole, x, y]);
    }
  }

  /** Усі цеглини назад */
  resetBricks() {
    this.bricksUp = this.extras.bricks.map(() => true);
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
