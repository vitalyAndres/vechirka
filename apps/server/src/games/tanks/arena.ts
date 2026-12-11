import { TANKS, TANKS_EVENT, TANKS_POWER_LIST, type TanksPower, type TanksWall } from "@vechirka/shared";
import { shuffle } from "../util.ts";

const { cell: C, wall: WT } = TANKS;

/** Лабіринт cols × rows: ідеальний лабіринт (обхід у глибину), потім частину стін прибираємо — щоб були петлі й простір для рикошетів */
export function makeMaze(cols: number, rows: number, random: () => number, open = 0.35): TanksWall[] {
  // right[r][c] — стіна праворуч від клітинки, down[r][c] — знизу
  const right = Array.from({ length: rows }, () => Array(cols).fill(true));
  const down = Array.from({ length: rows }, () => Array(cols).fill(true));
  const seen = Array.from({ length: rows }, () => Array(cols).fill(false));
  const stack: [number, number][] = [[Math.floor(random() * cols), Math.floor(random() * rows)]];
  seen[stack[0][1]][stack[0][0]] = true;
  while (stack.length) {
    const [c, r] = stack[stack.length - 1];
    const next = shuffle(
      [
        [c + 1, r],
        [c - 1, r],
        [c, r + 1],
        [c, r - 1],
      ] as [number, number][],
      random,
    ).find(([x, y]) => x >= 0 && y >= 0 && x < cols && y < rows && !seen[y][x]);
    if (!next) {
      stack.pop();
      continue;
    }
    const [x, y] = next;
    if (x > c) right[r][c] = false;
    else if (x < c) right[r][x] = false;
    else if (y > r) down[r][c] = false;
    else down[y][c] = false;
    seen[y][x] = true;
    stack.push(next);
  }
  // Прибираємо частину внутрішніх стін
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      if (c < cols - 1 && right[r][c] && random() < open) right[r][c] = false;
      if (r < rows - 1 && down[r][c] && random() < open) down[r][c] = false;
    }
  const W = cols * C;
  const H = rows * C;
  const walls: TanksWall[] = [
    [-WT / 2, -WT / 2, W + WT, WT],
    [-WT / 2, H - WT / 2, W + WT, WT],
    [-WT / 2, -WT / 2, WT, H + WT],
    [W - WT / 2, -WT / 2, WT, H + WT],
  ];
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      if (c < cols - 1 && right[r][c]) walls.push([(c + 1) * C - WT / 2, r * C - WT / 2, WT, C + WT]);
      if (r < rows - 1 && down[r][c]) walls.push([c * C - WT / 2, (r + 1) * C - WT / 2, C + WT, WT]);
    }
  return walls;
}

/** Найкоротша відстань (у клітинках) між двома клітинками — для перевірки, що лабіринт зв'язний */
export function reachable(walls: TanksWall[], cols: number, rows: number): number {
  const blocked = (c: number, r: number, c2: number, r2: number) => {
    // Точка посередині між центрами клітинок
    const x = ((c + c2) / 2 + 0.5) * C;
    const y = ((r + r2) / 2 + 0.5) * C;
    return walls.some(([wx, wy, ww, wh]) => x >= wx && x <= wx + ww && y >= wy && y <= wy + wh);
  };
  const seen = new Set(["0,0"]);
  const q: [number, number][] = [[0, 0]];
  while (q.length) {
    const [c, r] = q.shift()!;
    for (const [x, y] of [
      [c + 1, r],
      [c - 1, r],
      [c, r + 1],
      [c, r - 1],
    ]) {
      if (x < 0 || y < 0 || x >= cols || y >= rows || seen.has(`${x},${y}`) || blocked(c, r, x, y)) continue;
      seen.add(`${x},${y}`);
      q.push([x, y]);
    }
  }
  return seen.size;
}

/** Розмір лабіринту під кількість гравців */
export function mazeSize(players: number): { cols: number; rows: number } {
  return players <= 3 ? { cols: 8, rows: 5 } : players <= 5 ? { cols: 10, rows: 6 } : { cols: 12, rows: 7 };
}

export interface Tank {
  id: string;
  color: number;
  x: number;
  y: number;
  a: number;
  alive: boolean;
  joy: { x: number; y: number };
  cooldown: number;
  power: TanksPower | null;
  shield: boolean;
  turbo: number;
}

export interface Bullet {
  id: number;
  owner: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  life: number;
  /** Скільки секунд у польоті */
  age: number;
  bounces: number;
  /** Вже вилетів за корпус власника (до того власника не зачіпає) */
  armed: boolean;
  kind: "shell" | "pellet" | "big";
}

export interface Crate {
  x: number;
  y: number;
  power: TanksPower;
}

export interface Hit {
  bullet: Bullet;
  victim: string;
  /** Влучання в щит — танк живий */
  shielded: boolean;
}

/** Перетин кола з прямокутником: вектор виштовхування або null */
function push(x: number, y: number, r: number, [wx, wy, ww, wh]: TanksWall): { dx: number; dy: number; nx: number; ny: number } | null {
  const cx = Math.max(wx, Math.min(x, wx + ww));
  const cy = Math.max(wy, Math.min(y, wy + wh));
  let dx = x - cx;
  let dy = y - cy;
  const d2 = dx * dx + dy * dy;
  if (d2 >= r * r) return null;
  if (d2 > 1e-9) {
    const d = Math.sqrt(d2);
    return { dx: (dx / d) * (r - d), dy: (dy / d) * (r - d), nx: dx / d, ny: dy / d };
  }
  // Центр усередині стіни — виштовхуємо найкоротшим шляхом
  const left = x - wx;
  const rightD = wx + ww - x;
  const top = y - wy;
  const bottom = wy + wh - y;
  const m = Math.min(left, rightD, top, bottom);
  if (m === left) return { dx: -(left + r), dy: 0, nx: -1, ny: 0 };
  if (m === rightD) return { dx: rightD + r, dy: 0, nx: 1, ny: 0 };
  if (m === top) return { dx: 0, dy: -(top + r), nx: 0, ny: -1 };
  dx = 0;
  dy = bottom + r;
  return { dx, dy, nx: 0, ny: 1 };
}

/** Відбиття снаряда: дзеркально відносно нормалі стіни (кут падіння = куту відбиття) */
export function reflect(vx: number, vy: number, nx: number, ny: number): [number, number] {
  // Стіни прямокутні: якщо влучили в кут, нормаль може бути косою — округлюємо до осі
  if (Math.abs(nx) > 0.92) return [-vx, vy];
  if (Math.abs(ny) > 0.92) return [vx, -vy];
  const d = vx * nx + vy * ny;
  return [vx - 2 * d * nx, vy - 2 * d * ny];
}

export class Arena {
  tanks = new Map<string, Tank>();
  bullets: Bullet[] = [];
  crates: Crate[] = [];
  events: number[][] = [];
  private nextBullet = 1;

  constructor(
    public walls: TanksWall[],
    public w: number,
    public h: number,
  ) {}

  addTank(id: string, color: number, x: number, y: number, a: number) {
    this.tanks.set(id, { id, color, x, y, a, alive: true, joy: { x: 0, y: 0 }, cooldown: 0, power: null, shield: false, turbo: 0 });
  }

  ammo(id: string): number {
    return TANKS.maxBullets - this.bullets.filter((b) => b.owner === id && b.kind === "shell").length;
  }

  /** Постріл; false — не можна (перезарядка або забагато снарядів) */
  fire(id: string): boolean {
    const t = this.tanks.get(id);
    if (!t || !t.alive || t.cooldown > 0) return false;
    const power = t.power === "shotgun" || t.power === "big" ? t.power : null;
    if (!power && this.ammo(id) <= 0) return false;
    t.cooldown = TANKS.cooldown;
    const dirs = power === "shotgun" ? [-0.36, -0.24, -0.12, 0, 0.12, 0.24, 0.36] : [0];
    const kind = power === "shotgun" ? "pellet" : power === "big" ? "big" : "shell";
    const r = kind === "big" ? TANKS.bigR : kind === "pellet" ? TANKS.pelletR : TANKS.bulletR;
    const life = kind === "big" ? TANKS.bigLife : kind === "pellet" ? TANKS.pelletLife : TANKS.bulletLife;
    const speed = TANKS.bulletSpeed * (kind === "big" ? 0.75 : kind === "pellet" ? 1.15 : 1);
    for (const d of dirs) {
      const a = t.a + d;
      // Снаряд з'являється біля дула; якщо дуло в стіні — у центрі танка (тоді він одразу відскочить)
      const muzzle = TANKS.tankR + r + 2;
      let x = t.x + Math.cos(a) * muzzle;
      let y = t.y + Math.sin(a) * muzzle;
      if (this.walls.some((w) => push(x, y, r, w))) {
        x = t.x;
        y = t.y;
      }
      this.bullets.push({ id: this.nextBullet++, owner: id, x, y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, r, life, age: 0, bounces: 0, kind, armed: false });
    }
    if (power) t.power = null;
    this.events.push([TANKS_EVENT.fire, Math.round(t.x + Math.cos(t.a) * TANKS.tankR * 1.5), Math.round(t.y + Math.sin(t.a) * TANKS.tankR * 1.5)]);
    return true;
  }

  /** Крок фізики; повертає влучання */
  step(dt: number): Hit[] {
    for (const t of this.tanks.values()) {
      t.cooldown = Math.max(0, t.cooldown - dt);
      t.turbo = Math.max(0, t.turbo - dt);
      if (!t.alive) continue;
      const m = Math.min(1, Math.hypot(t.joy.x, t.joy.y));
      if (m > 0.15) {
        // Танк повертає в бік джойстика і їде, коли більш-менш дивиться туди
        const want = Math.atan2(t.joy.y, t.joy.x);
        let diff = want - t.a;
        diff = Math.atan2(Math.sin(diff), Math.cos(diff));
        const turn = TANKS.turnRate * dt;
        t.a += Math.abs(diff) <= turn ? diff : Math.sign(diff) * turn;
        const forward = Math.max(0, Math.cos(diff));
        const v = TANKS.tankSpeed * (t.turbo > 0 ? 1.6 : 1) * m * forward * forward;
        t.x += Math.cos(t.a) * v * dt;
        t.y += Math.sin(t.a) * v * dt;
      }
      for (let i = 0; i < 2; i++)
        for (const w of this.walls) {
          const p = push(t.x, t.y, TANKS.tankR, w);
          if (p) {
            t.x += p.dx;
            t.y += p.dy;
          }
        }
    }
    // Танки не проїжджають один крізь одного
    const list = [...this.tanks.values()].filter((t) => t.alive);
    for (let i = 0; i < list.length; i++)
      for (let j = i + 1; j < list.length; j++) {
        const a = list[i];
        const b = list[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = Math.hypot(dx, dy);
        const min = TANKS.tankR * 2;
        if (d < min && d > 1e-6) {
          const k = (min - d) / 2 / d;
          a.x -= dx * k;
          a.y -= dy * k;
          b.x += dx * k;
          b.y += dy * k;
        }
      }
    // Ящики
    for (const t of list)
      this.crates = this.crates.filter((c) => {
        if (Math.hypot(c.x - t.x, c.y - t.y) > TANKS.tankR + 16) return true;
        if (c.power === "shield") t.shield = true;
        else if (c.power === "speed") t.turbo = 8;
        else t.power = c.power;
        this.events.push([TANKS_EVENT.pickup, Math.round(c.x), Math.round(c.y)]);
        return false;
      });

    // Снаряди: дрібні підкроки, щоб не пролітали крізь стіни
    const hits: Hit[] = [];
    const survivors: Bullet[] = [];
    for (const b of this.bullets) {
      b.life -= dt;
      b.age += dt;
      let dead = b.life <= 0;
      const sub = Math.max(1, Math.ceil((Math.hypot(b.vx, b.vy) * dt) / 3));
      for (let s = 0; s < sub && !dead; s++) {
        b.x += (b.vx * dt) / sub;
        b.y += (b.vy * dt) / sub;
        for (const w of this.walls) {
          const p = push(b.x, b.y, b.r, w);
          if (!p) continue;
          b.x += p.dx;
          b.y += p.dy;
          // Відбиваємося, лише якщо летимо в стіну
          if (b.vx * p.nx + b.vy * p.ny < 0) {
            [b.vx, b.vy] = reflect(b.vx, b.vy, p.nx, p.ny);
            b.bounces++;
            if (b.kind !== "pellet") this.events.push([TANKS_EVENT.bounce, Math.round(b.x), Math.round(b.y)]);
          }
        }
        for (const t of this.tanks.values()) {
          if (!t.alive) continue;
          const d = Math.hypot(t.x - b.x, t.y - b.y);
          if (t.id === b.owner && !b.armed) {
            // Свій снаряд стає небезпечним, лише коли вилетів за корпус:
            // постріл упритул у стіну пролітає крізь власний танк, а не вбиває миттєво
            if (d > TANKS.tankR + b.r + 1) b.armed = true;
            continue;
          }
          if (d > TANKS.tankR + b.r) continue;
          dead = true;
          if (t.shield) {
            t.shield = false;
            hits.push({ bullet: b, victim: t.id, shielded: true });
            this.events.push([TANKS_EVENT.shield, Math.round(t.x), Math.round(t.y)]);
          } else {
            t.alive = false;
            hits.push({ bullet: b, victim: t.id, shielded: false });
            this.events.push([TANKS_EVENT.boom, Math.round(t.x), Math.round(t.y)]);
          }
          break;
        }
      }
      if (!dead) survivors.push(b);
    }
    this.bullets = survivors;
    return hits;
  }

  /**
   * Уявний постріл під кутом a: летить як справжній снаряд (з рикошетами) повз нерухомі танки.
   * Повертає, у кого влучить першим (або null), — так боти шукають хитрі рикошети.
   */
  trace(owner: string, a: number, maxLen = 650): string | null {
    const t = this.tanks.get(owner);
    if (!t) return null;
    const r = TANKS.bulletR;
    const muzzle = TANKS.tankR + r + 2;
    let x = t.x + Math.cos(a) * muzzle;
    let y = t.y + Math.sin(a) * muzzle;
    if (this.walls.some((w) => push(x, y, r, w))) {
      x = t.x;
      y = t.y;
    }
    let vx = Math.cos(a);
    let vy = Math.sin(a);
    let armed = false;
    const STEP = 5;
    for (let d = 0; d < maxLen; d += STEP) {
      x += vx * STEP;
      y += vy * STEP;
      for (const w of this.walls) {
        const p = push(x, y, r, w);
        if (!p) continue;
        x += p.dx;
        y += p.dy;
        if (vx * p.nx + vy * p.ny < 0) [vx, vy] = reflect(vx, vy, p.nx, p.ny);
      }
      for (const o of this.tanks.values()) {
        if (!o.alive) continue;
        const dist = Math.hypot(o.x - x, o.y - y);
        if (o.id === owner && !armed) {
          if (dist > TANKS.tankR + r + 1) armed = true;
          continue;
        }
        if (dist <= TANKS.tankR + r + 2) return o.id;
      }
    }
    return null;
  }

  /** Чи можна проїхати з клітинки (c, r) у сусідню (c2, r2) */
  passable(c: number, r: number, c2: number, r2: number): boolean {
    const x = ((c + c2) / 2 + 0.5) * C;
    const y = ((r + r2) / 2 + 0.5) * C;
    return !this.walls.some(([wx, wy, ww, wh]) => x >= wx && x <= wx + ww && y >= wy && y <= wy + wh);
  }

  /** Новий ящик з бонусом у вільній клітинці подалі від танків */
  dropCrate(random: () => number, cols: number, rows: number) {
    for (let i = 0; i < 20; i++) {
      const x = (Math.floor(random() * cols) + 0.5) * C;
      const y = (Math.floor(random() * rows) + 0.5) * C;
      const near = [...this.tanks.values()].some((t) => t.alive && Math.hypot(t.x - x, t.y - y) < C * 1.5);
      if (near || this.crates.some((c) => c.x === x && c.y === y)) continue;
      this.crates.push({ x, y, power: TANKS_POWER_LIST[Math.floor(random() * TANKS_POWER_LIST.length)] });
      return;
    }
  }

  readEvents() {
    const e = this.events;
    this.events = [];
    return e;
  }
}

/** Клітинки для появи танків: якомога далі одна від одної */
export function spawnCells(n: number, cols: number, rows: number, random: () => number): [number, number][] {
  const all: [number, number][] = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) all.push([c, r]);
  const out: [number, number][] = [all[Math.floor(random() * all.length)]];
  while (out.length < n) {
    let best = all[0];
    let bestD = -1;
    for (const p of shuffle(all, random)) {
      const d = Math.min(...out.map((o) => Math.abs(o[0] - p[0]) + Math.abs(o[1] - p[1])));
      if (d > bestD) [best, bestD] = [p, d];
    }
    out.push(best);
  }
  return out;
}
