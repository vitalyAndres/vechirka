import {
  ROB,
  ROB_ARENA,
  ROB_BLADE_R,
  ROB_CRATES,
  ROB_DISC_R,
  ROB_EVENT as E,
  ROB_FLAG as F,
  ROB_GRILL_R,
  ROB_GRILLS,
  ROB_OIL,
  ROB_RAILS,
  ROB_SPRING_R,
  ROB_SPRINGS,
  ROB_WALLS,
  ROBOTS,
  type RobCrate,
  type RobHow,
  type RobKind,
  type RobKo,
  type RobPart,
  type RobTwist,
} from "@vechirka/shared";

const R = ROB_ARENA.r;
const TAU = Math.PI * 2;
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** Сила зброї — саме ці числа крутимо заради рівноваги (scripts/robots-balance.ts) */
export const ROB_TUNE = {
  flip: { up: 6.1, away: 5.2, hit: 7, fall: 9.5, cool: 2.5, back: 0.45, safe: 1.5 },
  saw: { base: 4, spin: 15.5, push: 4.6, recoil: 1.8, keep: 0.3, gap: 0.35, hot: 0.5 },
  fire: { dps: 34, burn: 4.6, burnTime: 1.6, steal: 0.16, regen: 0.6, slow: 0.78 },
  hammer: { hit: 23.5, wave: 9, waveR: 2.6, back: 1.5, stun: 0.65, cool: 1.4 },
};

export interface Robot {
  id: string;
  i: number;
  kind: RobKind;
  team: number;
  parts: RobPart[];
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  a: number;
  hp: number;
  maxHp: number;
  mass: number;
  speed: number;
  turn: number;
  /** Множники запчастин */
  power: number;
  haste: number;
  joy: { x: number; y: number };
  hold: boolean;
  state: "on" | "air" | "back" | "out" | "dead";
  /** Кут перевороту довкола осі axis; на даху — π */
  tum: number;
  tumV: number;
  axis: number;
  /** Чим закінчиться політ */
  toBack: boolean;
  cool: number;
  /** Ліфт: 1 — щойно вистрілив, спадає до 0 */
  arm: number;
  rpm: number;
  sawGap: number;
  fuel: number;
  fuelWait: number;
  empty: boolean;
  firing: boolean;
  /** Замах молота: скільки лишилось, с */
  swing: number;
  dashCool: number;
  dashing: number;
  stun: number;
  stunSafe: number;
  burn: { left: number; by: string | null };
  scorch: number;
  rage: number;
  limp: number;
  right: number;
  flipSafe: number;
  bladeSafe: number;
  fallBy: { by: string | null; how: RobHow } | null;
  lastHit: { by: string; how: RobHow; at: number } | null;
  hits: number;
  landed: number;
}

export interface Drone {
  id: string;
  i: number;
  x: number;
  y: number;
  joy: { x: number; y: number };
  cool: number;
}
interface Bomb {
  x: number;
  y: number;
  left: number;
  by: string;
}
interface Crate {
  x: number;
  y: number;
  z: number;
  kind: RobCrate;
}
interface Trap {
  x: number;
  y: number;
  /** 0 — спить, 1 — попереджає, 2 — діє */
  state: 0 | 1 | 2;
  left: number;
}
export interface Damage {
  by: string;
  victim: string;
  n: number;
  how: RobHow;
}

export const WARN = { grill: 1.05, spring: 0.95 };
const GRILL_ON = 1.4;

export function robStats(kind: RobKind, parts: RobPart[]) {
  const s = ROBOTS[kind];
  const n = (p: RobPart) => parts.filter((x) => x === p).length;
  return {
    maxHp: s.hp + 35 * n("armor"),
    mass: s.mass * (1 + 0.25 * n("heavy")),
    speed: s.speed * (1 + 0.1 * n("motor")),
    turn: s.turn * (1 + 0.06 * n("motor")),
    power: 1 + 0.12 * n("power"),
    haste: 1 + 0.15 * n("cooler"),
  };
}

export class RobWorld {
  time = 0;
  robots: Robot[];
  drones: Drone[] = [];
  bombs: Bomb[] = [];
  crates: Crate[] = [];
  traps: Trap[] = [];
  blades: { x: number; y: number; half: number; k: number }[] = [];
  discAngle = 0;
  discSpeed = 0;
  walls: number[];
  /** Прискорює опускання бортів, коли людей на арені вже нема */
  hurry = 1;
  damages: Damage[] = [];
  private events: number[][] = [];
  private kos: Omit<RobKo, "id" | "at">[] = [];
  private wallTimer: number;
  private wallClock = 0;
  private wallOrder: number[];
  private trapTimer = 2.5;
  private crateTimer = 9;
  private discTimer = 11;

  constructor(
    crew: { id: string; kind: RobKind; team: number; parts?: RobPart[] }[],
    readonly twist: RobTwist | null,
    private rnd: () => number,
  ) {
    const n = crew.length;
    // Старт по еліпсу носом до середини; у командах — кожна на своєму боці
    const sides = [0, 0];
    this.robots = crew.map((c, i) => {
      let x: number;
      let y: number;
      if (c.team >= 0) {
        const size = crew.filter((o) => o.team === c.team).length;
        const k = sides[c.team]++;
        x = (c.team ? 1 : -1) * (9.4 - (k % 2) * 1.6);
        y = ((k + 0.5) / size - 0.5) * 11;
      } else {
        const t = ((i + 0.5) / n) * TAU + (n <= 4 ? Math.PI / 4 - Math.PI / n : 0);
        x = Math.cos(t) * 9.6;
        y = Math.sin(t) * 5.6;
      }
      const s = robStats(c.kind, c.parts ?? []);
      return {
        id: c.id, i, kind: c.kind, team: c.team, parts: c.parts ?? [],
        x, y, z: 0, vx: 0, vy: 0, vz: 0, a: c.team >= 0 ? (c.team ? Math.PI : 0) : Math.atan2(-y, -x),
        hp: s.maxHp, ...s,
        joy: { x: 0, y: 0 }, hold: false, state: "on", tum: 0, tumV: 0, axis: 0, toBack: false,
        cool: 0, arm: 0, rpm: 0, sawGap: 0, fuel: ROB.fireFuel, fuelWait: 0, empty: false, firing: false, swing: 0,
        dashCool: 0, dashing: 0, stun: 0, stunSafe: 0, burn: { left: 0, by: null }, scorch: 0, rage: 0, limp: 0, right: 0,
        flipSafe: 0, bladeSafe: 0, fallBy: null, lastHit: null, hits: 0, landed: 0,
      } satisfies Robot as Robot;
    });
    this.walls = ROB_WALLS.map(() => ROB_ARENA.wallHp as number);
    if (twist === "gaps") {
      const odd = rnd() < 0.5 ? 0 : 1;
      this.walls = this.walls.map((h, i) => (i % 2 === odd ? 0 : h));
    }
    this.wallOrder = this.walls.map((_, i) => i).sort(() => rnd() - 0.5);
    this.wallTimer = ROB.wallsFrom;
    if (twist === "grill") this.traps = ROB_GRILLS.map(([x, y]) => ({ x, y, state: 0, left: 0 }));
    if (twist === "spring") this.traps = ROB_SPRINGS.map(([x, y]) => ({ x, y, state: 0, left: 0 }));
    if (twist === "blades") this.blades = ROB_RAILS.map((r, i) => ({ x: 0, y: r.y, half: r.half, k: i * Math.PI + 0.3 }));
    if (twist === "disc") this.discSpeed = rnd() < 0.5 ? 0.75 : -0.75;
  }

  get(id: string) {
    return this.robots.find((r) => r.id === id) ?? null;
  }
  get alive() {
    return this.robots.filter((r) => r.state !== "out" && r.state !== "dead");
  }
  get dropping() {
    return this.wallClock >= ROB.wallsFrom - 3;
  }
  readEvents() {
    return this.events.splice(0);
  }
  private ev(type: number, x: number, y: number, z = 0, v = 0, who = -1) {
    this.events.push([type, Math.round(x * 100), Math.round(y * 100), Math.round(z * 100), Math.round(v * 100), who]);
  }

  // ---------- Керування ----------

  press(id: string) {
    const d = this.drones.find((q) => q.id === id);
    if (d) {
      if (d.cool > 0) return;
      d.cool = ROB.droneCool;
      this.bombs.push({ x: d.x, y: d.y, left: 0.7, by: id });
      this.ev(E.drop, d.x, d.y);
      return;
    }
    const r = this.get(id);
    if (!r || r.state === "out" || r.state === "dead") return;
    r.hold = true;
    if (r.state === "back") {
      r.right += ROB.rightTap;
      return;
    }
    if (r.state !== "on" || r.stun > 0 || r.cool > 0) return;
    if (r.kind === "flip") this.flip(r);
    if (r.kind === "hammer") {
      r.swing = ROB.hammerWind;
      r.cool = ROB_TUNE.hammer.cool / r.haste;
    }
  }
  release(id: string) {
    const r = this.get(id);
    if (r) r.hold = false;
  }
  dash(id: string) {
    const r = this.get(id);
    if (!r || r.state !== "on" || r.stun > 0 || r.dashCool > 0) return;
    r.dashCool = ROB.dashCool / (1 + 0.5 * r.parts.filter((p) => p === "turbo").length);
    r.dashing = 0.45;
    r.vx += Math.cos(r.a) * ROB.dash;
    r.vy += Math.sin(r.a) * ROB.dash;
    this.ev(E.dash, r.x, r.y, 0, 1, r.i);
  }
  /** Вибитий сідає за дрон */
  addDrone(id: string) {
    const r = this.get(id);
    if (!r || this.drones.some((d) => d.id === id)) return;
    this.drones.push({ id, i: r.i, x: clamp(r.x, -10, 10), y: clamp(r.y, -6, 6), joy: { x: 0, y: 0 }, cool: 1.2 });
  }

  // ---------- Удари ----------

  private foes(r: Robot) {
    return this.robots.filter((o) => o !== r && o.state !== "out" && o.state !== "dead" && (r.team < 0 || o.team !== r.team));
  }
  /** Де суперник відносно носа: lx — уперед, ly — убік */
  local(r: Robot, o: { x: number; y: number }) {
    const dx = o.x - r.x;
    const dy = o.y - r.y;
    const c = Math.cos(r.a);
    const s = Math.sin(r.a);
    return { lx: dx * c + dy * s, ly: -dx * s + dy * c };
  }

  hurt(o: Robot, n: number, by: string | null, how: RobHow, from?: { x: number; y: number }) {
    if (o.state === "dead" || o.state === "out" || n <= 0) return 0;
    const src = by ? this.get(by) : null;
    if (src && src !== o && src.team >= 0 && src.team === o.team) return 0;
    let k = 1;
    // Мотор у кормі
    if (from && Math.abs(wrap(Math.atan2(from.y - o.y, from.x - o.x) - o.a)) > 2.15) k *= ROB.rear;
    if (src && src.rage > 0 && how !== "bomb") k *= 1.6;
    const dealt = Math.min(o.hp, n * k);
    o.hp -= dealt;
    if (by && by !== o.id) {
      o.lastHit = { by, how, at: this.time };
      this.damages.push({ by, victim: o.id, n: dealt, how });
      if (src && how !== "burn") src.landed++;
    }
    if (how !== "burn" && how !== "fire") o.hits++;
    if (o.hp <= 0.01) this.wreck(o, by && by !== o.id ? by : this.credit(o), how);
    return dealt;
  }
  private credit(o: Robot) {
    return o.lastHit && this.time - o.lastHit.at < ROB.credit ? o.lastHit.by : null;
  }
  private wreck(o: Robot, by: string | null, how: RobHow) {
    o.state = "dead";
    o.hp = 0;
    this.kos.push({ victim: o.id, by, out: false, how });
    this.ev(E.boom, o.x, o.y, o.z, 1, o.i);
    // Вибух розкидає сусідів, але майже не калічить
    for (const r of this.alive) {
      const d = Math.hypot(r.x - o.x, r.y - o.y);
      if (d < 3.6 && r.state === "on") this.shove(r, r.x - o.x, r.y - o.y, 5.5 * (1 - d / 4.2));
    }
  }
  private shove(o: Robot, dx: number, dy: number, v: number) {
    // Замах молота не збити: інакше пила завжди відкидає Хамера раніше, ніж той ударить
    if (o.swing > 0) v *= 0.25;
    const m = Math.hypot(dx, dy) || 1;
    o.vx += (dx / m) * (v / o.mass);
    o.vy += (dy / m) * (v / o.mass);
  }
  /** Підкинути: напрям, швидкість угору й убік; back — чи впаде на дах */
  toss(o: Robot, dir: number, up: number, away: number, back: boolean, by: string | null, how: RobHow) {
    const k = (1 + 0.35 * (1 - o.hp / o.maxHp)) / Math.pow(o.mass, 0.6);
    const was = o.state === "back";
    o.state = "air";
    o.vz = up * k;
    o.vx = o.vx * 0.3 + Math.cos(dir) * away * k;
    o.vy = o.vy * 0.3 + Math.sin(dir) * away * k;
    o.axis = dir + Math.PI / 2;
    o.tum = was ? Math.PI : 0;
    o.toBack = was ? !back : back;
    const turns = (o.toBack ? Math.PI : 0) + (was ? 0 : 0) + (o.toBack ? 0 : TAU) - o.tum;
    const fly = (2 * o.vz) / ROB.gravity;
    o.tumV = (turns <= 0 ? turns + TAU : turns) / fly;
    o.fallBy = { by, how };
    o.right = 0;
    o.firing = false;
    o.swing = 0;
    if (by) o.lastHit = { by, how, at: this.time };
  }

  private flip(r: Robot) {
    const T = ROB_TUNE.flip;
    r.arm = 1;
    r.cool = 0.5;
    this.ev(E.flip, r.x + Math.cos(r.a) * 1.4, r.y + Math.sin(r.a) * 1.4, 0.3, 1, r.i);
    for (const o of this.foes(r)) {
      if (o.state === "air" || o.flipSafe > 0) continue;
      const { lx, ly } = this.local(r, o);
      if (lx < 0.4 || lx > ROB.flipReach || Math.abs(ly) > 1.05) continue;
      r.cool = T.cool / r.haste;
      const pow = Math.sqrt(r.power * (r.rage > 0 ? 1.25 : 1));
      this.toss(o, r.a + clamp(ly, -1, 1) * 0.25, T.up * pow, T.away * pow + Math.max(0, r.vx * Math.cos(r.a) + r.vy * Math.sin(r.a)) * 0.25, this.rnd() < T.back, r.id, "flip");
      this.hurt(o, T.hit * r.power, r.id, "flip", r);
      this.ev(E.hit, o.x, o.y, 0.4, 0.8, o.i);
    }
  }

  private strike(r: Robot) {
    const T = ROB_TUNE.hammer;
    const px = r.x + Math.cos(r.a) * 1.95;
    const py = r.y + Math.sin(r.a) * 1.95;
    let hit = false;
    for (const o of this.foes(r)) {
      if (o.z > 1.3) continue;
      const { lx, ly } = this.local(r, o);
      if (lx > 0.5 && lx < ROB.hammerReach && Math.abs(ly) < 0.95) {
        hit = true;
        // Щоб молот не тримав людину оглухлою весь бій
        if (o.stunSafe <= 0) {
          o.stun = Math.max(o.stun, T.stun);
          o.stunSafe = T.stun + 1.5;
        }
        o.vx *= 0.2;
        o.vy *= 0.2;
        o.rpm *= 0.45;
        this.hurt(o, T.hit * r.power * (o.state === "back" ? T.back : 1), r.id, "hammer", r);
        this.ev(E.hit, o.x, o.y, 0.7, 1.4, o.i);
      } else if (Math.hypot(o.x - px, o.y - py) < T.waveR && o.state === "on") {
        this.shove(o, o.x - px, o.y - py, 3.4);
        this.hurt(o, T.wave * r.power, r.id, "hammer");
      }
    }
    this.ev(E.slam, px, py, 0, hit ? 1.2 : 0.8, r.i);
    ROB_WALLS.forEach((w, i) => {
      if (this.walls[i] > 0 && this.wallDist(i, px, py) < 1.25) this.hitWall(i, 5.5, px, py);
      void w;
    });
  }

  // ---------- Борти ----------

  private wallDist(i: number, x: number, y: number) {
    const w = ROB_WALLS[i];
    const dx = w.x2 - w.x1;
    const dy = w.y2 - w.y1;
    const t = clamp(((x - w.x1) * dx + (y - w.y1) * dy) / (dx * dx + dy * dy), 0, 1);
    return Math.hypot(x - w.x1 - dx * t, y - w.y1 - dy * t);
  }
  hitWall(i: number, n: number, x: number, y: number) {
    if (this.walls[i] <= 0) return;
    this.walls[i] = Math.max(0, this.walls[i] - n);
    if (this.walls[i] <= 0) {
      const w = ROB_WALLS[i];
      this.ev(E.wall, (w.x1 + w.x2) / 2, (w.y1 + w.y2) / 2, 0.4, 1, i);
    } else this.ev(E.wallHit, x, y, 0.4, n / 6, i);
  }
  /** Відстань від точки до найближчого краю (від'ємна — вже за краєм) */
  edge(x: number, y: number) {
    let best = 1e9;
    let at = 0;
    ROB_WALLS.forEach((w, i) => {
      const d = (x - w.x1) * w.nx + (y - w.y1) * w.ny;
      const along = (x - w.x1) * (w.x2 - w.x1) + (y - w.y1) * (w.y2 - w.y1);
      const len2 = (w.x2 - w.x1) ** 2 + (w.y2 - w.y1) ** 2;
      // Серед частин однієї сторони беремо ту, навпроти якої стоїмо
      const off = along < 0 ? -along : along > len2 ? along - len2 : 0;
      if (d + (off > 0 ? 1e-3 + off * 1e-4 : 0) < best) {
        best = d + (off > 0 ? 1e-3 + off * 1e-4 : 0);
        at = i;
      }
    });
    return { d: best, i: at };
  }

  private bounds(r: Robot) {
    for (let pass = 0; pass < 2; pass++) {
      const { d, i } = this.edge(r.x, r.y);
      if (d >= R) return;
      const w = ROB_WALLS[i];
      const solid = this.walls[i] > 0 && r.z < ROB_ARENA.wallH;
      if (!solid) {
        if (d < 0) {
          r.state = "out";
          r.vz = Math.min(r.vz, 0);
          const by = this.credit(r);
          this.kos.push({ victim: r.id, by, out: true, how: by ? r.lastHit!.how : "fall" });
          this.ev(E.out, r.x, r.y, r.z, 1, r.i);
          return;
        }
        // Сусідня ціла секція тримає боком
        const next = [i - 1, i + 1].map((k) => (k + ROB_WALLS.length) % ROB_WALLS.length).find((k) => this.walls[k] > 0 && r.z < ROB_ARENA.wallH && this.wallDist(k, r.x, r.y) < R * 0.6);
        if (next === undefined) return;
        const q = ROB_WALLS[next];
        const mx = (q.x1 + q.x2) / 2;
        const my = (q.y1 + q.y2) / 2;
        const ox = r.x - mx;
        const oy = r.y - my;
        const m = Math.hypot(ox, oy) || 1;
        r.x += (ox / m) * 0.03;
        r.y += (oy / m) * 0.03;
        return;
      }
      r.x += w.nx * (R - d);
      r.y += w.ny * (R - d);
      const vn = r.vx * w.nx + r.vy * w.ny;
      // Підкинутий упритул до борта ковзає ним угору й перелітає, а не відскакує назад
      if (r.state === "air" && r.vz > 0) return;
      if (vn < 0) {
        const hit = -vn;
        r.vx -= w.nx * vn * 1.35;
        r.vy -= w.ny * vn * 1.35;
        if (hit > 5) {
          this.hitWall(i, (hit - 4.2) * 0.95 * Math.min(1.3, r.mass), r.x - w.nx * R, r.y - w.ny * R);
          // Хтось загнав у борт — трохи боляче
          const by = this.credit(r);
          if (hit > 6 && by && r.dashing <= 0) this.hurt(r, Math.min(7, (hit - 5.5) * 1.8), by, "ram");
        }
      }
    }
  }

  // ---------- Крок ----------

  step(dt: number): Omit<RobKo, "id" | "at">[] {
    this.time += dt;
    this.stepWalls(dt);
    this.stepTraps(dt);
    this.stepCrates(dt);
    for (const r of this.robots) this.stepRobot(r, dt);
    this.collide();
    for (const r of this.robots) if (r.state !== "dead" && r.state !== "out") this.bounds(r);
    this.stepDrones(dt);
    return this.kos.splice(0);
  }

  private stepWalls(dt: number) {
    this.wallClock += dt * this.hurry;
    if (this.wallClock < this.wallTimer) return;
    this.wallTimer += ROB.wallsEvery;
    const i = this.wallOrder.find((k) => this.walls[k] > 0);
    if (i !== undefined) this.hitWall(i, 99, 0, 0);
  }

  private stepTraps(dt: number) {
    if (this.twist === "disc") {
      this.discTimer -= dt;
      if (this.discTimer <= 0) {
        this.discTimer = 9 + this.rnd() * 4;
        this.discSpeed = -this.discSpeed;
      }
      this.discAngle += this.discSpeed * dt;
    }
    for (const b of this.blades) {
      b.k += dt * 0.62;
      b.x = Math.sin(b.k) * b.half;
      const vx = Math.cos(b.k) * b.half * 0.62;
      for (const r of this.alive) {
        const d = Math.hypot(r.x - b.x, r.y - b.y);
        if (r.bladeSafe > 0 || r.z > 0.9 || d > ROB_BLADE_R + R * 0.85) continue;
        r.bladeSafe = 0.8;
        this.shove(r, r.x - b.x + Math.sign(vx) * 0.6, r.y - b.y, 8.5);
        this.hurt(r, 13, this.credit(r), "trap");
        this.ev(E.hit, (r.x + b.x) / 2, (r.y + b.y) / 2, 0.4, 1.1, r.i);
      }
    }
    if (!this.traps.length) return;
    this.trapTimer -= dt;
    const grill = this.twist === "grill";
    if (this.trapTimer <= 0) {
      this.trapTimer = grill ? 2.6 : 2.9;
      const idle = this.traps.filter((t) => t.state === 0);
      for (let n = 0; n < 2 && idle.length; n++) {
        const t = idle.splice(Math.floor(this.rnd() * idle.length), 1)[0];
        t.state = 1;
        t.left = grill ? WARN.grill : WARN.spring;
      }
    }
    for (const t of this.traps) {
      if (!t.state) continue;
      t.left -= dt;
      const rad = grill ? ROB_GRILL_R : ROB_SPRING_R;
      if (t.state === 2 && grill)
        for (const r of this.alive)
          if (r.z < 1.2 && Math.hypot(r.x - t.x, r.y - t.y) < rad + 0.35) {
            this.hurt(r, 15 * dt, this.credit(r), "trap");
            r.burn.left = Math.max(r.burn.left, 0.9);
            r.scorch += dt;
          }
      if (t.left > 0) continue;
      if (t.state === 1) {
        t.state = 2;
        t.left = grill ? GRILL_ON : 0.35;
        if (!grill) {
          this.ev(E.spring, t.x, t.y, 0, 1);
          for (const r of this.alive)
            if (r.state !== "air" && Math.hypot(r.x - t.x, r.y - t.y) < rad + 0.25) {
              const by = this.credit(r);
              const v = Math.hypot(r.vx, r.vy);
              this.toss(r, v > 1.5 ? Math.atan2(r.vy, r.vx) : this.rnd() * TAU, 6.6, 3.8, this.rnd() < 0.45, by, "trap");
            }
        }
      } else t.state = 0;
    }
  }

  private stepCrates(dt: number) {
    this.crateTimer -= dt;
    if (this.crateTimer <= 0) {
      this.crateTimer = 11 + this.rnd() * 3;
      if (this.crates.length < 2)
        for (let k = 0; k < 12; k++) {
          const x = (this.rnd() * 2 - 1) * 9;
          const y = (this.rnd() * 2 - 1) * 5.4;
          if (this.alive.some((r) => Math.hypot(r.x - x, r.y - y) < 3)) continue;
          this.crates.push({ x, y, z: 9, kind: ROB_CRATES[this.rnd() < 0.62 ? 0 : 1] });
          break;
        }
    }
    for (const c of [...this.crates]) {
      c.z = Math.max(0, c.z - 7 * dt);
      if (c.z > 0.8) continue;
      const r = this.alive.find((q) => q.state === "on" && Math.hypot(q.x - c.x, q.y - c.y) < R + 0.55);
      if (!r) continue;
      this.crates.splice(this.crates.indexOf(c), 1);
      if (c.kind === "repair") r.hp = Math.min(r.maxHp, r.hp + 45);
      else r.rage = 7;
      this.ev(E.pickup, c.x, c.y, 0.5, ROB_CRATES.indexOf(c.kind), r.i);
    }
  }

  private stepRobot(r: Robot, dt: number) {
    if (r.state === "dead") return;
    if (r.state === "out") {
      r.vz -= ROB.gravity * dt;
      r.z = Math.max(-14, r.z + r.vz * dt);
      r.x += r.vx * dt;
      r.y += r.vy * dt;
      r.tum += (r.tumV || 2.2) * dt;
      return;
    }
    const down = (v: number) => Math.max(0, v - dt);
    r.cool = down(r.cool);
    r.arm = Math.max(0, r.arm - dt * 2.6);
    r.sawGap = down(r.sawGap);
    r.dashCool = down(r.dashCool);
    r.dashing = down(r.dashing);
    r.stun = down(r.stun);
    r.stunSafe = down(r.stunSafe);
    r.rage = down(r.rage);
    r.limp = down(r.limp);
    r.flipSafe = down(r.flipSafe);
    r.bladeSafe = down(r.bladeSafe);
    r.fuelWait = down(r.fuelWait);
    const slowed = r.scorch > 0;
    r.scorch = down(r.scorch);
    if (r.burn.left > 0) {
      r.burn.left -= dt;
      this.hurt(r, ROB_TUNE.fire.burn * dt, r.burn.by ?? this.credit(r), "burn");
      if ((r.state as string) === "dead") return;
    }
    if (r.state === "air") {
      r.vz -= ROB.gravity * dt;
      r.z += r.vz * dt;
      r.x += r.vx * dt;
      r.y += r.vy * dt;
      r.tum += r.tumV * dt;
      if (r.z <= 0 && r.vz < 0) this.land(r);
      return;
    }
    const oil = this.twist === "oil" && ROB_OIL.some(([x, y, q]) => Math.hypot(r.x - x, r.y - y) < q);
    if (this.twist === "disc" && Math.hypot(r.x, r.y) < ROB_DISC_R) {
      // Карусель везе й крутить разом із машиною
      const c = Math.cos(this.discSpeed * dt);
      const s = Math.sin(this.discSpeed * dt);
      [r.x, r.y] = [r.x * c - r.y * s, r.x * s + r.y * c];
      r.a += this.discSpeed * dt;
    }
    if (r.state === "back") {
      const fast = (r.kind === "flip" || r.kind === "hammer" ? 1.35 : 1) * (r.parts.includes("gyro") ? 1.7 : 1);
      r.right += dt * fast;
      const k = Math.exp(-(oil ? 0.5 : 2.4) * dt);
      r.vx *= k;
      r.vy *= k;
      r.x += r.vx * dt;
      r.y += r.vy * dt;
      if (r.right >= ROB.rightTime) {
        // Стрибком на колеса
        r.state = "air";
        r.vz = 3.4;
        r.toBack = false;
        r.tumV = Math.PI / ((2 * r.vz) / ROB.gravity);
        r.fallBy = null;
        r.right = 0;
      }
      return;
    }

    // На колесах
    const c = Math.cos(r.a);
    const s = Math.sin(r.a);
    let vf = r.vx * c + r.vy * s;
    let vl = -r.vx * s + r.vy * c;
    const mag = Math.min(1, Math.hypot(r.joy.x, r.joy.y));
    const can = r.stun <= 0;
    let top = r.speed * (r.limp > 0 ? 0.6 : 1) * (slowed ? ROB_TUNE.fire.slow : 1);
    if (r.kind === "saw") top *= 1 - r.rpm * 0.08;
    let diff = 0;
    if (mag > 0.08 && can) {
      diff = wrap(Math.atan2(r.joy.y, r.joy.x) - r.a);
      const rate = r.turn * (r.kind === "saw" ? 1 - 0.2 * r.rpm : 1) * (r.firing ? 0.75 : 1) * (r.swing > 0 ? 0.5 : 1) * (oil ? 0.55 : 1);
      r.a = wrap(r.a + clamp(diff, -rate * dt, rate * dt));
    }
    const want = can ? top * mag * Math.max(0, Math.cos(diff)) ** 0.7 : 0;
    const grip = oil ? 0.2 : 1;
    if (vf > top + 0.3) vf -= (vf - top) * Math.min(1, dt * 2.6 * grip);
    else vf += clamp(want - vf, -17 * grip * dt, 15 * grip * dt);
    vl *= Math.exp(-(oil ? 0.7 : 6) * dt);
    const nc = Math.cos(r.a);
    const ns = Math.sin(r.a);
    // Швидкість лишається у світі, а колеса поволі повертають її за носом
    const turnK = 1 - Math.exp(-(oil ? 0.8 : 9) * dt);
    const wx = vf * c - vl * s;
    const wy = vf * s + vl * c;
    const f2 = wx * nc + wy * ns;
    const l2 = (-wx * ns + wy * nc) * (1 - turnK);
    r.vx = f2 * nc - l2 * ns;
    r.vy = f2 * ns + l2 * nc;
    r.x += r.vx * dt;
    r.y += r.vy * dt;
    this.weapon(r, dt, can);
  }

  private weapon(r: Robot, dt: number, can: boolean) {
    if (r.kind === "saw") {
      const T = ROB_TUNE.saw;
      r.rpm = clamp(r.rpm + (r.hold ? (dt / ROB.sawSpin) * r.haste * (r.scorch > 0 ? T.hot : 1) : -dt * 0.45), 0, 1);
      if (r.rpm > 0.3 && r.sawGap <= 0)
        for (const o of this.foes(r)) {
          if (o.z > 0.8) continue;
          const { lx, ly } = this.local(r, o);
          if (lx < 0.5 || lx > ROB.sawReach || Math.abs(ly) > 1) continue;
          const n = (T.base + T.spin * r.rpm * r.rpm) * r.power;
          // Пила ще й відкидає вбік, куди крутиться
          this.shove(o, Math.cos(r.a) - Math.sin(r.a) * 0.45, Math.sin(r.a) + Math.cos(r.a) * 0.45, 2 + T.push * r.rpm);
          this.shove(r, -Math.cos(r.a), -Math.sin(r.a), T.recoil * (0.5 + r.rpm));
          this.ev(E.hit, r.x + Math.cos(r.a) * 1.5, r.y + Math.sin(r.a) * 1.5, 0.35, 0.5 + r.rpm, o.i);
          this.hurt(o, n, r.id, "saw", r);
          r.rpm *= T.keep;
          r.sawGap = T.gap;
          break;
        }
    } else if (r.kind === "fire") {
      const T = ROB_TUNE.fire;
      r.firing = r.hold && can && !r.empty && r.fuel > 0;
      if (r.firing) {
        r.fuel -= dt;
        r.fuelWait = 0.35;
        if (r.fuel <= 0) {
          r.fuel = 0;
          r.empty = true;
        }
        for (const o of this.foes(r)) {
          if (o.z > 1.4) continue;
          const { lx, ly } = this.local(r, o);
          const d = Math.hypot(lx, ly);
          if (lx < 0.3 || d > ROB.fireReach || Math.abs(Math.atan2(ly, lx)) > ROB.fireCone + 0.45 / Math.max(1, d)) continue;
          const n = this.hurt(o, T.dps * dt * r.power * (1 - 0.3 * (d / ROB.fireReach)), r.id, "fire", r);
          r.hp = Math.min(r.maxHp, r.hp + n * T.steal);
          o.burn = { left: T.burnTime, by: r.id };
          o.scorch = 0.25;
        }
      } else if (r.fuelWait <= 0) {
        r.fuel = Math.min(ROB.fireFuel, r.fuel + dt * T.regen * r.haste);
        if (r.empty && r.fuel > ROB.fireFuel * 0.38) r.empty = false;
      }
    } else if (r.kind === "hammer" && r.swing > 0) {
      r.swing -= dt;
      if (r.swing <= 0) {
        r.swing = 0;
        this.strike(r);
      }
    }
  }

  private land(r: Robot) {
    const v = -r.vz;
    r.z = 0;
    const soft = r.parts.includes("gyro") ? 0.6 : 1;
    this.ev(E.land, r.x, r.y, 0, v / 6, r.i);
    r.state = r.toBack ? "back" : "on";
    r.tum = r.toBack ? Math.PI : 0;
    r.tumV = 0;
    r.vz = 0;
    r.right = 0;
    r.flipSafe = ROB_TUNE.flip.safe;
    r.vx *= 0.55;
    r.vy *= 0.55;
    const f = r.fallBy;
    r.fallBy = null;
    if (!f) return;
    const src = f.by ? this.get(f.by) : null;
    this.hurt(r, ROB_TUNE.flip.fall * (v / 6) * soft * (f.how === "flip" ? (src?.power ?? 1) : 0.75), f.by, f.how === "flip" ? "fall" : f.how);
  }

  private collide() {
    const list = this.alive;
    for (let i = 0; i < list.length; i++)
      for (let j = i + 1; j < list.length; j++) {
        const a = list[i];
        const b = list[j];
        if (Math.abs(a.z - b.z) > 0.85) continue;
        let dx = b.x - a.x;
        let dy = b.y - a.y;
        const d = Math.hypot(dx, dy) || 0.01;
        if (d >= R * 2) continue;
        dx /= d;
        dy /= d;
        const m = a.mass + b.mass;
        const pen = R * 2 - d;
        a.x -= dx * pen * (b.mass / m);
        a.y -= dy * pen * (b.mass / m);
        b.x += dx * pen * (a.mass / m);
        b.y += dy * pen * (a.mass / m);
        const va = a.vx * dx + a.vy * dy;
        const vb = b.vx * dx + b.vy * dy;
        const rel = va - vb;
        if (rel <= 0) continue;
        const J = (rel * 1.3) / (1 / a.mass + 1 / b.mass);
        a.vx -= (dx * J) / a.mass;
        a.vy -= (dy * J) / a.mass;
        b.vx += (dx * J) / b.mass;
        b.vy += (dy * J) / b.mass;
        if (rel < 4.5) continue;
        this.ev(E.bump, (a.x + b.x) / 2, (a.y + b.y) / 2, 0.4, rel / 8);
        // Таранить той, хто швидше їхав на іншого
        const [atk, def] = va > -vb ? [a, b] : [b, a];
        if (rel > 6.5) this.hurt(def, Math.min(9, (rel - 5.6) * 1.5 * atk.mass) * (atk.parts.includes("spikes") ? 2 : 1), atk.id, "ram", atk);
        else if (atk.team < 0 || atk.team !== def.team) def.lastHit = { by: atk.id, how: "ram", at: this.time };
      }
  }

  private stepDrones(dt: number) {
    for (const d of this.drones) {
      d.cool = Math.max(0, d.cool - dt);
      d.x = clamp(d.x + d.joy.x * ROB.droneSpeed * dt, -ROB_ARENA.hx, ROB_ARENA.hx);
      d.y = clamp(d.y + d.joy.y * ROB.droneSpeed * dt, -ROB_ARENA.hy, ROB_ARENA.hy);
    }
    for (const b of [...this.bombs]) {
      b.left -= dt;
      if (b.left > 0) continue;
      this.bombs.splice(this.bombs.indexOf(b), 1);
      this.ev(E.bomb, b.x, b.y, 0, 1);
      for (const r of this.alive) {
        const d = Math.hypot(r.x - b.x, r.y - b.y);
        if (d > ROB.bombR + R * 0.6 || r.z > 1.2) continue;
        this.shove(r, r.x - b.x, r.y - b.y, 4.6);
        this.hurt(r, 6, b.by, "bomb");
      }
      ROB_WALLS.forEach((_, i) => this.walls[i] > 0 && this.wallDist(i, b.x, b.y) < 1 && this.hitWall(i, 2.5, b.x, b.y));
    }
  }

  frame() {
    const q = (v: number) => Math.round(v * 100);
    return {
      k: this.robots.map((r) => {
        const flags =
          (r.state === "back" ? F.back : 0) | (r.state === "air" ? F.air : 0) | (r.state === "dead" ? F.dead : 0) | (r.firing ? F.fire : 0) | (r.stun > 0 ? F.stun : 0) | (r.burn.left > 0 ? F.burn : 0) | (r.rage > 0 ? F.rage : 0) | (r.dashing > 0 ? F.dash : 0) | (r.state === "out" ? F.out : 0) | (r.limp > 0 ? F.limp : 0) | (r.swing > 0 ? F.swing : 0);
        const w = r.kind === "flip" ? r.arm : r.kind === "saw" ? r.rpm : r.kind === "fire" ? r.fuel / ROB.fireFuel : r.swing > 0 ? 1 - r.swing / ROB.hammerWind : Math.max(0, r.cool / (ROB_TUNE.hammer.cool / r.haste));
        return [q(r.x), q(r.y), q(r.z), q(r.a), q(r.tum % (TAU * 4)), q(wrap(r.axis)), Math.ceil((r.hp / r.maxHp) * 100), flags, q(w)];
      }),
      d: this.drones.map((d) => [d.i, q(d.x), q(d.y), q(1 - d.cool / ROB.droneCool)]),
      b: this.bombs.map((b) => [q(b.x), q(b.y), q(b.left / 0.7)]),
      c: this.crates.map((c) => [q(c.x), q(c.y), ROB_CRATES.indexOf(c.kind), q(c.z)]),
      w: this.walls.map((h) => (h <= 0 ? 0 : Math.max(1, Math.round((h / ROB_ARENA.wallHp) * 9)))).join(""),
      g: this.traps.map((t) => [t.state, q(Math.max(0, t.left))]),
      s: this.blades.map((b) => q(b.x)),
      o: q(this.discAngle),
      e: this.readEvents(),
    };
  }
}
