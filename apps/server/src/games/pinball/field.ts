import {
  PB_BRICKS,
  PB_EVENT,
  PINBALL,
  pbArena,
  pbBricks,
  pbFace,
  pbLocal,
  pbTable,
  pbWorld,
  type PbArena,
  type PbArenaId,
  type PbEvent,
  type PbItem,
  type PbRule,
  type PbSide,
  type PbTable,
} from "@vechirka/shared";

const P = PINBALL;
const SUB = 8;
const UP_SPEED = 14;
const DOWN_SPEED = 10;

export interface Ball {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  /** Місце, чий фліпер останнім ударив кульку */
  owner: number | null;
  bomb: boolean;
  /** Коли бомба вибухне (час поля, с) */
  fuse: number;
  fuseFull: number;
  /** Постріл снайпера: летить прямо в цю лузу, перешкоди наскрізь */
  aim: { seat: number | null; until: number } | null;
  /** До цієї миті кулька не бачить нір, виру й боса */
  cool: number;
  held: number | null;
  /** Чиста кулька, якої ще ніхто не торкався після викиду */
  fresh: boolean;
  /** Коли кульки востаннє торкався фліпер */
  touched: number;
  still: number;
  ax: number;
  ay: number;
}

export interface Flipper {
  x: number;
  y: number;
  /** 1 — лівий, −1 — правий (зі свого місця) */
  dir: 1 | -1;
  seat: number;
  /** Поворот сторони на екрані */
  phi: number;
  th: number;
  w: number;
  on: boolean;
}

export type FieldHit =
  | { kind: "goal"; ball: Ball; seat: number }
  | { kind: "touch"; ball: Ball; seat: number }
  | { kind: "coin"; ball: Ball; value: number }
  | { kind: "brick"; ball: Ball; seat: number; left: number }
  | { kind: "boss"; ball: Ball }
  | { kind: "item"; ball: Ball; item: PbItem }
  | { kind: "boom"; ball: Ball; seat: number | null };

export interface Boss {
  x: number;
  y: number;
  hp: number;
  max: number;
}

type Seg = [number, number, number, number];

function closest(px: number, py: number, x1: number, y1: number, x2: number, y2: number): [number, number] {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const k = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / (dx * dx + dy * dy || 1)));
  return [x1 + dx * k, y1 + dy * k];
}

/** Стіл одного раунду: фізика без правил гри */
export class Field {
  readonly table: PbTable;
  readonly arena: PbArena;
  balls: Ball[] = [];
  flippers: Flipper[];
  time = 0;
  /** Щит або зачинена луза */
  shut: boolean[];
  big: boolean[];
  /** Фліпери не слухаються: лід або TILT */
  stuck: boolean[];
  fire: boolean[];
  sniper: (number | null | undefined)[];
  coins: { x: number; y: number; v: number }[] = [];
  items: { x: number; y: number; kind: PbItem; until: number }[] = [];
  bricks: ReturnType<typeof pbBricks> = [];
  up: boolean[] = [];
  boss: Boss | null = null;
  sway = false;
  speed = 1;
  /** Множник розміру кульок */
  scale = 1;
  private events: PbEvent[] = [];
  private nextId = 1;
  private readonly walls: Seg[] = [];
  private readonly springs: (Seg & { length: 4 })[] = [];
  private readonly posts: [number, number, number][];

  constructor(
    players: number,
    arena: PbArenaId,
    private random: () => number,
    rule: PbRule = "goals",
  ) {
    const t = (this.table = pbTable(players));
    this.arena = pbArena(players, arena, rule);
    const n = t.seats.length;
    this.shut = Array(n).fill(false);
    this.big = Array(n).fill(false);
    this.stuck = Array(n).fill(false);
    this.fire = Array(n).fill(false);
    this.sniper = Array(n).fill(undefined);
    this.flippers = t.seats.flatMap((k, seat) => {
      const s = t.sides[k];
      const phi = Math.atan2(s.u[1], s.u[0]);
      return ([1, -1] as const).map((dir): Flipper => {
        const [x, y] = pbWorld(s, -dir * t.gap, -P.inset);
        return { x, y, dir, seat, phi, th: P.rest, w: 0, on: false };
      });
    });
    t.sides.forEach((s, k) => {
      const right = t.corners[k];
      const left = t.corners[(k + 1) % t.sides.length];
      if (s.seat === null) this.springs.push([...left, ...right] as Seg);
      else {
        this.walls.push([...left, ...pbWorld(s, -t.gap, -P.inset)] as Seg, [...pbWorld(s, t.gap, -P.inset), ...right] as Seg);
      }
    });
    this.posts = t.corners.map(([x, y]) => [x, y, 12]);
  }

  side(seat: number): PbSide {
    return this.table.sides[this.table.seats[seat]];
  }

  /** Чия це частина столу (null — глуха стіна) */
  seatAt(x: number, y: number): number | null {
    return this.table.sides[pbFace(this.table, x, y)[0]].seat;
  }

  flipLen(seat: number) {
    return this.table.flipLen * (this.big[seat] ? 1.24 : 1);
  }

  angle(f: Flipper) {
    return f.phi + (f.dir === 1 ? f.th : Math.PI - f.th);
  }

  emit(type: number, x: number, y: number, seat: number | null = null, value = 0) {
    this.events.push([type, Math.round(x), Math.round(y), seat ?? -1, value]);
  }

  readEvents() {
    const e = this.events;
    this.events = [];
    return e;
  }

  /** Нова кулька з вершини пагорба котиться до гравця */
  spawn(seat: number, opts: { fuse?: number; owner?: number | null; from?: [number, number]; speed?: number } = {}): Ball {
    const { c } = this.table;
    const s = this.side(seat);
    const a = Math.atan2(s.d[1], s.d[0]) + (this.random() - 0.5) * 0.5;
    // Посередині може щось стояти — викидаємо поруч
    const busy = this.boss || this.arena.mill || this.arena.hole || this.arena.bumpers.some(([x, y]) => Math.hypot(x - c[0], y - c[1]) < 5);
    const off = busy ? (this.arena.mill ? 150 : 100) : 10;
    const from = opts.from ?? [c[0] + Math.cos(a) * off, c[1] + Math.sin(a) * off];
    const v = opts.speed ?? 130;
    const b: Ball = {
      id: this.nextId++,
      x: from[0],
      y: from[1],
      vx: Math.cos(a) * v,
      vy: Math.sin(a) * v,
      r: (opts.fuse ? P.bombR : P.ballR) * this.scale,
      owner: opts.owner ?? null,
      bomb: !!opts.fuse,
      fuse: opts.fuse ? this.time + opts.fuse : 0,
      fuseFull: opts.fuse ?? 0,
      aim: null,
      cool: this.time + 0.6,
      held: null,
      fresh: opts.owner === undefined || opts.owner === null,
      touched: 0,
      still: 0,
      ax: from[0],
      ay: from[1],
    };
    this.balls.push(b);
    this.emit(PB_EVENT.spawn, b.x, b.y, seat);
    return b;
  }

  press(seat: number, dir: 1 | -1, on: boolean) {
    const f = this.flippers.find((q) => q.seat === seat && q.dir === dir);
    if (!f || f.on === on) return;
    f.on = on;
    if (on && !this.stuck[seat]) this.emit(PB_EVENT.flip, f.x, f.y, seat);
  }

  /** Штовхнути стіл: кульки у своїй частині відлітають від лузи */
  nudge(seat: number): boolean {
    const s = this.side(seat);
    let any = false;
    for (const b of this.balls) {
      const [, ly] = pbLocal(s, b.x, b.y);
      if (b.held !== null || this.seatAt(b.x, b.y) !== seat || ly < -s.depth * 0.55) continue;
      this.kick(b, s, 560 + this.random() * 160, 160);
      any = true;
    }
    this.emit(PB_EVENT.nudge, ...pbWorld(s, 0, -P.inset), seat);
    return any;
  }

  /** Вихор: усе геть зі своєї частини */
  blast(seat: number) {
    const s = this.side(seat);
    for (const b of this.balls) if (b.held === null && this.seatAt(b.x, b.y) === seat) this.kick(b, s, 980, 500, seat);
    this.emit(PB_EVENT.blast, ...pbWorld(s, 0, -s.depth * 0.3), seat);
  }

  private kick(b: Ball, s: PbSide, v: number, spread: number, owner?: number) {
    const x = (this.random() - 0.5) * spread;
    b.vx = -s.d[0] * v + s.u[0] * x;
    b.vy = -s.d[1] * v + s.u[1] * x;
    if (owner !== undefined) this.own(b, owner);
  }

  own(b: Ball, seat: number) {
    b.owner = seat;
    b.fresh = false;
  }

  /** Вибух відкидає кульки поруч */
  boom(x: number, y: number) {
    for (const b of this.balls) {
      const d = Math.hypot(b.x - x, b.y - y);
      if (d > 230 || d < 1e-6) continue;
      b.vx += ((b.x - x) / d) * 800 * (1 - d / 260);
      b.vy += ((b.y - y) / d) * 800 * (1 - d / 260);
      this.clamp(b);
    }
  }

  /** Вільне місце на столі: для монет і фішок */
  freeSpot(seat: number | null = null): [number, number] {
    const t = this.table;
    const a = this.arena;
    for (let i = 0; i < 60; i++) {
      const k = seat === null ? Math.floor(this.random() * t.sides.length) : t.seats[seat];
      const s = t.sides[k];
      const q = 0.2 + this.random() * 0.5;
      const [x, y] = pbWorld(s, (this.random() - 0.5) * 2 * s.half * q * 0.85, -s.depth * (1 - q));
      const bad =
        [...a.bumpers, ...a.pegs].some(([bx, by, r]) => Math.hypot(x - bx, y - by) < r + 34) ||
        (a.mill && Math.hypot(x - a.mill[0], y - a.mill[1]) < a.mill[2] + 30) ||
        (a.hole && Math.hypot(x - a.hole[0], y - a.hole[1]) < 80) ||
        a.portals.some(([x1, y1, x2, y2]) => Math.min(Math.hypot(x - x1, y - y1), Math.hypot(x - x2, y - y2)) < P.portalR + 34) ||
        (this.boss && Math.hypot(x - t.c[0], y - t.c[1]) < P.bossR + 75) ||
        this.bricks.some(([x1, y1, x2, y2]) => Math.hypot(x - (x1 + x2) / 2, y - (y1 + y2) / 2) < 55) ||
        this.items.some((p) => Math.hypot(x - p.x, y - p.y) < 90) ||
        this.coins.some((p) => Math.hypot(x - p.x, y - p.y) < 44);
      if (!bad) return [Math.round(x), Math.round(y)];
    }
    const s = t.sides[seat === null ? 0 : t.seats[seat]];
    return pbWorld(s, 0, -s.depth * 0.35);
  }

  raiseBricks() {
    this.bricks = pbBricks(this.table.seats.length);
    this.up = this.bricks.map(() => true);
  }

  bricksLeft(seat: number) {
    return this.up.slice(seat * PB_BRICKS, (seat + 1) * PB_BRICKS).filter(Boolean).length;
  }

  moverAt(i: number): [number, number, number, number] {
    const [x, y, , ax, ay, w, ph] = this.arena.movers[i];
    const th = w * this.time + ph;
    return [x + ax * Math.cos(th), y + ay * Math.sin(th), -ax * w * Math.sin(th), ay * w * Math.cos(th)];
  }

  /** Додаткова сила хитавиці */
  swayNow(): [number, number] {
    return this.sway ? [Math.cos(this.time * 0.75) * 260, Math.sin(this.time * 0.75) * 260] : [0, 0];
  }

  step(real: number): FieldHit[] {
    const hits: FieldHit[] = [];
    const h = (real * this.speed) / SUB;
    for (let i = 0; i < SUB; i++) {
      this.time += h;
      for (const f of this.flippers) {
        const target = f.on && !this.stuck[f.seat] ? P.up : P.rest;
        const d = target - f.th;
        const move = Math.sign(d) * Math.min(Math.abs(d), (d < 0 ? UP_SPEED : DOWN_SPEED) * h);
        f.th += move;
        f.w = move / h;
      }
      if (this.boss) {
        this.boss.x = this.table.c[0] + Math.cos(this.time * 0.9) * 46;
        this.boss.y = this.table.c[1] + Math.sin(this.time * 1.3) * 30;
      }
      const sway = this.swayNow();
      for (const b of this.balls) this.move(b, h, sway, hits);
      this.collideBalls();
    }
    this.items = this.items.filter((p) => p.until > this.time);
    this.settle(real, hits);
    return hits;
  }

  private move(b: Ball, h: number, sway: [number, number], hits: FieldHit[]) {
    if (b.held !== null) {
      if (this.time < b.held) return;
      b.held = null;
      b.still = 0;
      b.cool = this.time + 1.4;
      const a = this.random() * Math.PI * 2;
      b.vx = Math.cos(a) * 520;
      b.vy = Math.sin(a) * 520;
      this.emit(PB_EVENT.spit, b.x, b.y, b.owner);
    }
    if (b.aim && this.time > b.aim.until) b.aim = null;
    if (!b.aim) {
      const [k, q] = pbFace(this.table, b.x, b.y);
      const s = this.table.sides[k];
      // Біля вершини пагорб пологий, до краю крутішає: добрий удар легко перелітає на той бік
      const g = P.gravity * (0.35 + 0.8 * Math.min(1, q));
      b.vx += (s.d[0] * g + sway[0]) * h;
      b.vy += (s.d[1] * g + sway[1]) * h;
      const drag = 1 - 0.12 * h;
      b.vx *= drag;
      b.vy *= drag;
      this.pull(b, h);
      if (b.held !== null) return;
    }
    b.x += b.vx * h;
    b.y += b.vy * h;
    this.collide(b, hits);
  }

  /** Голи, вибухи, застряглі кульки */
  private settle(real: number, hits: FieldHit[]) {
    const keep: Ball[] = [];
    for (const b of this.balls) {
      const [k, q] = pbFace(this.table, b.x, b.y);
      const s = this.table.sides[k];
      const [lx, ly] = pbLocal(s, b.x, b.y);
      if (q > 1 && ly > 6) {
        if (s.seat === null || Math.abs(lx) > this.table.gap + 60) {
          // Кулька якось опинилась за стіною — повертаємо на стіл
          [b.x, b.y] = pbWorld(s, 0, -s.depth * 0.4);
          b.vx = b.vy = 0;
          b.aim = null;
          keep.push(b);
          continue;
        }
        if (b.bomb) hits.push({ kind: "boom", ball: b, seat: s.seat });
        else hits.push({ kind: "goal", ball: b, seat: s.seat });
        continue;
      }
      if (b.bomb && this.time >= b.fuse) {
        hits.push({ kind: "boom", ball: b, seat: s.seat });
        continue;
      }
      if (Math.hypot(b.x - b.ax, b.y - b.ay) > 30) {
        b.ax = b.x;
        b.ay = b.y;
        b.still = 0;
      } else if (b.held === null) b.still += real;
      // Кульку можна притримати на піднятому фліпері, але не вічно
      if (b.still > 2.6) {
        b.still = 0;
        this.kick(b, s, 520 + this.random() * 200, 420);
      }
      keep.push(b);
    }
    this.balls = keep;
  }

  private bounce(b: Ball, nx: number, ny: number, k: number, push = 0) {
    const vn = b.vx * nx + b.vy * ny;
    if (vn < 0) {
      b.vx -= k * vn * nx;
      b.vy -= k * vn * ny;
    }
    b.vx += nx * push;
    b.vy += ny * push;
    if (push) this.clamp(b);
  }

  /** Коло: повертає нормаль, якщо кулька його торкнулась, і виштовхує назовні */
  private circle(b: Ball, x: number, y: number, R: number): [number, number] | null {
    const dx = b.x - x;
    const dy = b.y - y;
    const d = Math.hypot(dx, dy);
    if (d >= R + b.r || d < 1e-6) return null;
    b.x = x + (dx / d) * (R + b.r);
    b.y = y + (dy / d) * (R + b.r);
    return [dx / d, dy / d];
  }

  private segment(b: Ball, [x1, y1, x2, y2]: Seg, thick = 0): [number, number] | null {
    const [cx, cy] = closest(b.x, b.y, x1, y1, x2, y2);
    return this.circle(b, cx, cy, thick);
  }

  private collide(b: Ball, hits: FieldHit[]) {
    const t = this.table;
    const a = this.arena;
    for (const w of this.walls) {
      const n = this.segment(b, w);
      if (n) this.bounce(b, n[0], n[1], 1.45);
    }
    for (const w of this.springs) {
      const n = this.segment(b, w, 4);
      if (!n) continue;
      this.bounce(b, n[0], n[1], 1.5, 460 + this.random() * 160);
      this.emit(PB_EVENT.spring, b.x, b.y);
    }
    this.shut.forEach((on, seat) => {
      if (!on) return;
      const s = this.side(seat);
      const n = this.segment(b, [...pbWorld(s, -t.gap - 10, -4), ...pbWorld(s, t.gap + 10, -4)] as Seg, 5);
      if (!n) return;
      this.kick(b, s, 760 + this.random() * 160, 420);
      this.emit(PB_EVENT.shield, b.x, b.y, seat);
    });
    // Прицільний постріл не зупиняє ніщо, крім фліперів, щита й боса
    if (!b.aim) {
      for (const [x, y, r] of this.posts) {
        const n = this.circle(b, x, y, r);
        if (n) this.bounce(b, n[0], n[1], 1.6);
      }
      for (const [x, y, r] of a.pegs) {
        const n = this.circle(b, x, y, r);
        if (!n) continue;
        if (b.vx * n[0] + b.vy * n[1] < -120) this.emit(PB_EVENT.peg, x, y);
        this.bounce(b, n[0], n[1], 1.8);
      }
      for (const [x, y, r] of a.bumpers) {
        const n = this.circle(b, x, y, r);
        if (!n) continue;
        this.bounce(b, n[0], n[1], 1.9, 230);
        this.emit(PB_EVENT.bumper, x, y, b.owner);
      }
      a.movers.forEach((m, i) => {
        const [x, y, vx, vy] = this.moverAt(i);
        const n = this.circle(b, x, y, m[2]);
        if (!n) return;
        b.vx -= vx;
        b.vy -= vy;
        this.bounce(b, n[0], n[1], 1.9, 230);
        b.vx += vx;
        b.vy += vy;
        this.emit(PB_EVENT.bumper, x, y, b.owner);
      });
      if (a.mill) this.mill(b, a.mill);
      this.tunnels(b);
      this.breakBricks(b, hits);
    }
    this.hitBoss(b, hits);
    this.collect(b, hits);
    for (const f of this.flippers) this.flip(b, f, hits);
  }

  private mill(b: Ball, [x, y, len, w, arms]: NonNullable<PbArena["mill"]>) {
    for (let k = 0; k < arms; k++) {
      const a = w * this.time + (k * 2 * Math.PI) / arms;
      const [cx, cy] = closest(b.x, b.y, x, y, x + Math.cos(a) * len, y + Math.sin(a) * len);
      const n = this.circle(b, cx, cy, 10);
      if (!n) continue;
      const sx = -w * (cy - y);
      const sy = w * (cx - x);
      b.vx -= sx;
      b.vy -= sy;
      if (b.vx * n[0] + b.vy * n[1] < -80) this.emit(PB_EVENT.mill, cx, cy);
      this.bounce(b, n[0], n[1], 1.75);
      b.vx += sx + n[0] * 60;
      b.vy += sy + n[1] * 60;
    }
  }

  private tunnels(b: Ball) {
    if (this.time < b.cool) return;
    for (const [x1, y1, x2, y2] of this.arena.portals) {
      const first = Math.hypot(b.x - x1, b.y - y1) < P.portalR;
      if (!first && Math.hypot(b.x - x2, b.y - y2) >= P.portalR) continue;
      const [fx, fy, tx, ty] = first ? [x1, y1, x2, y2] : [x2, y2, x1, y1];
      const sp = Math.max(260, Math.hypot(b.vx, b.vy) * 0.8);
      const s = this.table.sides[pbFace(this.table, tx, ty)[0]];
      // Вискакує вниз схилом — просто до сусіда
      const x = (this.random() - 0.5) * 0.7;
      b.x = tx;
      b.y = ty;
      b.vx = (s.d[0] + s.u[0] * x) * sp;
      b.vy = (s.d[1] + s.u[1] * x) * sp;
      b.cool = this.time + 0.8;
      this.emit(PB_EVENT.portal, fx, fy);
      this.emit(PB_EVENT.portal, tx, ty);
      return;
    }
  }

  private breakBricks(b: Ball, hits: FieldHit[]) {
    for (let i = 0; i < this.bricks.length; i++) {
      const [x1, y1, x2, y2, seat] = this.bricks[i];
      // Крізь власний мур кулька проходить, нічия — крізь будь-який
      if (!this.up[i] || b.owner === seat || b.owner === null) continue;
      const n = this.segment(b, [x1, y1, x2, y2], 9);
      if (!n) continue;
      this.bounce(b, n[0], n[1], 1.7);
      this.up[i] = false;
      hits.push({ kind: "brick", ball: b, seat, left: this.bricksLeft(seat) });
      this.emit(PB_EVENT.brick, (x1 + x2) / 2, (y1 + y2) / 2, b.owner, 1);
    }
  }

  private hitBoss(b: Ball, hits: FieldHit[]) {
    if (!this.boss) return;
    const n = this.circle(b, this.boss.x, this.boss.y, P.bossR);
    if (!n) return;
    b.aim = null;
    this.bounce(b, n[0], n[1], 1.8, 260);
    if (this.time < b.cool || b.owner === null) return;
    b.cool = this.time + 0.25;
    hits.push({ kind: "boss", ball: b });
  }

  private collect(b: Ball, hits: FieldHit[]) {
    if (b.owner === null || b.bomb) return;
    for (let i = this.coins.length - 1; i >= 0; i--) {
      const c = this.coins[i];
      if (Math.hypot(b.x - c.x, b.y - c.y) >= P.coinR + b.r + 3) continue;
      this.coins.splice(i, 1);
      hits.push({ kind: "coin", ball: b, value: c.v });
    }
    for (let i = this.items.length - 1; i >= 0; i--) {
      const p = this.items[i];
      if (Math.hypot(b.x - p.x, b.y - p.y) >= P.itemR + b.r) continue;
      this.items.splice(i, 1);
      hits.push({ kind: "item", ball: b, item: p.kind });
      this.emit(PB_EVENT.item, p.x, p.y, b.owner);
    }
  }

  private flip(b: Ball, f: Flipper, hits: FieldHit[]) {
    // Прицільна кулька щойно вилетіла з цих самих фліперів
    if (b.aim && b.owner === f.seat) return;
    const len = this.flipLen(f.seat);
    const a = this.angle(f);
    const ux = Math.cos(a);
    const uy = Math.sin(a);
    const [cx, cy] = closest(b.x, b.y, f.x, f.y, f.x + ux * len, f.y + uy * len);
    const n = this.circle(b, cx, cy, P.flipperR);
    if (!n) return;
    b.aim = null;
    const omega = f.dir === 1 ? f.w : -f.w;
    // Біля осі плече майже нульове, і кулька в «кишені» не вилетіла б: беремо щонайменше третину довжини
    const arm = Math.max(Math.hypot(cx - f.x, cy - f.y), len / 3);
    const sx = -omega * uy * arm;
    const sy = omega * ux * arm;
    b.vx -= sx;
    b.vy -= sy;
    this.bounce(b, n[0], n[1], 1.42);
    b.vx += sx;
    b.vy += sy;
    this.clamp(b);
    const target = this.sniper[f.seat];
    const swing = f.w < -1;
    if (target !== undefined && swing) {
      this.sniper[f.seat] = undefined;
      this.shoot(b, target);
      this.emit(PB_EVENT.snipe, b.x, b.y, f.seat);
    }
    // Кулька твоя лише після удару: якщо вона просто прокотилась опущеним фліпером у лузу, гол зарахують суперникові
    if (!swing) return;
    if (b.owner !== f.seat || this.time > b.touched + 0.25) hits.push({ kind: "touch", ball: b, seat: f.seat });
    b.touched = this.time;
    this.own(b, f.seat);
  }

  /** Постріл прямо в лузу (або в боса) */
  private shoot(b: Ball, seat: number | null) {
    const [tx, ty] = seat === null ? [this.boss?.x ?? this.table.c[0], this.boss?.y ?? this.table.c[1]] : pbWorld(this.side(seat), 0, 20);
    const d = Math.hypot(tx - b.x, ty - b.y) || 1;
    b.vx = ((tx - b.x) / d) * P.maxSpeed;
    b.vy = ((ty - b.y) / d) * P.maxSpeed;
    b.aim = { seat, until: this.time + d / P.maxSpeed + 0.15 };
  }

  /** Вир притягує, а що долетіло до середини — ковтає */
  private pull(b: Ball, h: number) {
    const hole = this.arena.hole;
    if (!hole || this.time < b.cool) return;
    const [x, y, R] = hole;
    const dx = x - b.x;
    const dy = y - b.y;
    const d = Math.hypot(dx, dy);
    if (d > R || d < 1e-6) return;
    const k = 2100 * (1 - d / R);
    // Трохи закручує
    b.vx += ((dx / d) * k - (dy / d) * k * 0.5) * h;
    b.vy += ((dy / d) * k + (dx / d) * k * 0.5) * h;
    if (d < 30 && Math.hypot(b.vx, b.vy) < 1000) {
      b.x = x;
      b.y = y;
      b.vx = b.vy = 0;
      b.held = this.time + 0.7;
      this.emit(PB_EVENT.hole, x, y, b.owner);
    }
  }

  private collideBalls() {
    for (let i = 0; i < this.balls.length; i++)
      for (let j = i + 1; j < this.balls.length; j++) {
        const p = this.balls[i];
        const q = this.balls[j];
        if (p.held !== null || q.held !== null || p.aim || q.aim) continue;
        const dx = q.x - p.x;
        const dy = q.y - p.y;
        const d = Math.hypot(dx, dy);
        if (d >= p.r + q.r || d < 1e-6) continue;
        const nx = dx / d;
        const ny = dy / d;
        const push = (p.r + q.r - d) / 2;
        p.x -= nx * push;
        p.y -= ny * push;
        q.x += nx * push;
        q.y += ny * push;
        const rel = (q.vx - p.vx) * nx + (q.vy - p.vy) * ny;
        if (rel >= 0) continue;
        p.vx += rel * nx;
        p.vy += rel * ny;
        q.vx -= rel * nx;
        q.vy -= rel * ny;
      }
  }

  private clamp(b: Ball) {
    const sp = Math.hypot(b.vx, b.vy);
    if (sp > P.maxSpeed) {
      b.vx *= P.maxSpeed / sp;
      b.vy *= P.maxSpeed / sp;
    }
  }
}
