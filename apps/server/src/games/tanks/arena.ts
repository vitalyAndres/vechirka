import { TANKS, TANKS_BLAST, TANKS_EVENT, TANKS_MODE_FX, TANKS_POWER_LIST, type TanksMode, type TanksPower, type TanksWall, type TanksWeapon } from "@vechirka/shared";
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
  /** Дрон підбитого гравця: де він і скільки ще злітає */
  drone: { x: number; y: number; wait: number } | null;
}

export interface Mine {
  x: number;
  y: number;
  owner: string;
  age: number;
}

export interface Bomb {
  x: number;
  y: number;
  owner: string;
  left: number;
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
  kind: "shell" | "pellet" | "big" | "rocket";
}

export interface Crate {
  x: number;
  y: number;
  power: TanksPower;
}

export interface Hit {
  /** Снаряд (для мін і бомб — лише чиї) */
  bullet: Pick<Bullet, "owner" | "bounces">;
  how?: TanksWeapon;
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
  mines: Mine[] = [];
  bombs: Bomb[] = [];
  /** Умови раунду */
  mode: TanksMode | null = null;
  /** «Крихкі стіни»: щось проламали з минулого кроку */
  cracked = false;
  events: number[][] = [];
  private nextBullet = 1;

  constructor(
    public walls: TanksWall[],
    public w: number,
    public h: number,
  ) {}

  addTank(id: string, color: number, x: number, y: number, a: number) {
    this.tanks.set(id, { id, color, x, y, a, alive: true, joy: { x: 0, y: 0 }, cooldown: 0, power: null, shield: false, turbo: 0, drone: null });
  }

  ammo(id: string): number {
    return TANKS.maxBullets - this.bullets.filter((b) => b.owner === id && b.kind === "shell").length;
  }

  /** Постріл; false — не можна (перезарядка або забагато снарядів) */
  fire(id: string): boolean {
    const t = this.tanks.get(id);
    if (!t || !t.alive || t.cooldown > 0) return false;
    if (t.power === "mine") {
      t.power = null;
      t.cooldown = TANKS.cooldown;
      this.mines.push({ x: t.x, y: t.y, owner: id, age: 0 });
      return true;
    }
    const power = t.power === "shotgun" || t.power === "big" || t.power === "rocket" ? t.power : null;
    if (!power && this.ammo(id) <= 0) return false;
    t.cooldown = TANKS.cooldown;
    const dirs = power === "shotgun" ? [-0.36, -0.24, -0.12, 0, 0.12, 0.24, 0.36] : [0];
    const kind = power === "shotgun" ? "pellet" : power === "big" ? "big" : power === "rocket" ? "rocket" : "shell";
    const r = kind === "big" ? TANKS.bigR : kind === "pellet" ? TANKS.pelletR : kind === "rocket" ? TANKS.bulletR + 2 : TANKS.bulletR;
    const life = kind === "big" ? TANKS.bigLife : kind === "pellet" ? TANKS.pelletLife : kind === "rocket" ? 6 : TANKS.bulletLife;
    const speed = TANKS.bulletSpeed * (kind === "big" ? 0.75 : kind === "pellet" ? 1.15 : kind === "rocket" ? 0.8 : 1) * (this.mode === "turbo" ? TANKS_MODE_FX.turboBullet : 1);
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
        const v = TANKS.tankSpeed * (t.turbo > 0 ? 1.6 : 1) * (this.mode === "turbo" ? TANKS_MODE_FX.turboTank : 1) * m * forward * forward;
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
    this.stepBlasts(dt, hits);
    const survivors: Bullet[] = [];
    for (const b of this.bullets) {
      b.life -= dt;
      b.age += dt;
      let dead = b.life <= 0;
      if (b.kind === "rocket") this.home(b, dt);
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
            // «Крихкі стіни»: внутрішня стінка (перші чотири — рамка) падає разом зі снарядом
            if (this.mode === "fragile" && b.kind !== "pellet" && this.walls.indexOf(w) >= 4) {
              this.walls.splice(this.walls.indexOf(w), 1);
              this.cracked = true;
              dead = b.kind !== "big";
              this.events.push([TANKS_EVENT.crack, Math.round(w[0] + w[2] / 2), Math.round(w[1] + w[3] / 2)]);
              break;
            }
            if (b.kind !== "pellet") this.events.push([TANKS_EVENT.bounce, Math.round(b.x), Math.round(b.y)]);
          }
        }
        if (dead) break;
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
          this.hurt(t, { bullet: b, how: b.kind === "rocket" ? "rocket" : undefined }, hits);
          break;
        }
      }
      if (!dead) survivors.push(b);
    }
    this.bullets = survivors;
    return hits;
  }

  private hurt(t: Tank, by: Pick<Hit, "bullet" | "how">, hits: Hit[]) {
    const shielded = t.shield;
    if (shielded) t.shield = false;
    else t.alive = false;
    hits.push({ ...by, victim: t.id, shielded });
    this.events.push([shielded ? TANKS_EVENT.shield : TANKS_EVENT.boom, Math.round(t.x), Math.round(t.y)]);
  }

  /** Ракета плавно повертає до найближчого чужого танка */
  private home(b: Bullet, dt: number) {
    let best: Tank | null = null;
    let bestD = Infinity;
    for (const t of this.tanks.values()) {
      const d = Math.hypot(t.x - b.x, t.y - b.y);
      if (t.alive && t.id !== b.owner && d < bestD) [best, bestD] = [t, d];
    }
    if (!best) return;
    const v = Math.hypot(b.vx, b.vy);
    const a = Math.atan2(b.vy, b.vx);
    const want = Math.atan2(best.y - b.y, best.x - b.x) - a;
    const diff = Math.atan2(Math.sin(want), Math.cos(want));
    const turn = Math.sign(diff) * Math.min(Math.abs(diff), 2.6 * dt);
    b.vx = Math.cos(a + turn) * v;
    b.vy = Math.sin(a + turn) * v;
  }

  /** Міни, дрони підбитих і бомби, що падають */
  private stepBlasts(dt: number, hits: Hit[]) {
    const blast = (x: number, y: number, r: number, owner: string, how: TanksWeapon) => {
      this.events.push([TANKS_EVENT.boom, Math.round(x), Math.round(y)]);
      for (const t of this.tanks.values())
        if (t.alive && Math.hypot(t.x - x, t.y - y) < r + TANKS.tankR * 0.5) this.hurt(t, { bullet: { owner, bounces: 0 }, how }, hits);
    };
    this.mines = this.mines.filter((m) => {
      m.age += dt;
      if (m.age < TANKS_BLAST.mineArm) return true;
      if (![...this.tanks.values()].some((t) => t.alive && Math.hypot(t.x - m.x, t.y - m.y) < TANKS.tankR + TANKS_BLAST.mineTrigger)) return true;
      blast(m.x, m.y, TANKS_BLAST.mineR, m.owner, "mine");
      return false;
    });
    this.bombs = this.bombs.filter((b) => {
      b.left -= dt;
      if (b.left > 0) return true;
      blast(b.x, b.y, TANKS_BLAST.bombR, b.owner, "bomb");
      return false;
    });
    for (const t of this.tanks.values()) {
      if (!t.drone) continue;
      t.drone.wait = Math.max(0, t.drone.wait - dt);
      t.drone.x = Math.max(0, Math.min(this.w, t.drone.x + t.joy.x * TANKS_BLAST.droneSpeed * dt));
      t.drone.y = Math.max(0, Math.min(this.h, t.drone.y + t.joy.y * TANKS_BLAST.droneSpeed * dt));
    }
  }

  /** Підбитий гравець піднімає дрон там, де згорів танк */
  launchDrone(id: string) {
    const t = this.tanks.get(id);
    if (t && !t.alive) {
      t.joy = { x: 0, y: 0 };
      t.drone = { x: t.x, y: t.y, wait: TANKS_BLAST.droneDelay };
    }
  }

  /** Єдина бомба дрона; впаде за мить — танки ще встигнуть втекти */
  dropBomb(id: string): boolean {
    const t = this.tanks.get(id);
    if (!t?.drone || t.drone.wait > 0) return false;
    this.bombs.push({ x: t.drone.x, y: t.drone.y, owner: id, left: TANKS_BLAST.bombFuse });
    t.drone = null;
    return true;
  }

  /** «Мінне поле»: нічийні міни у вільних клітинках */
  scatterMines(n: number, random: () => number, cols: number, rows: number) {
    for (let i = 0; i < n * 20 && this.mines.length < n; i++) {
      const x = (Math.floor(random() * cols) + 0.5) * C;
      const y = (Math.floor(random() * rows) + 0.5) * C;
      if ([...this.tanks.values()].some((t) => Math.hypot(t.x - x, t.y - y) < C) || this.mines.some((m) => m.x === x && m.y === y)) continue;
      this.mines.push({ x, y, owner: "", age: TANKS_BLAST.mineArm });
    }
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
