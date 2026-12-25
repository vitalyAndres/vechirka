import {
  NIGHT,
  NIGHT_EVENT,
  NIGHT_FLAG,
  NIGHT_HERBS,
  NIGHT_ROOM_CENTERS,
  NIGHT_SETS,
  NIGHT_SPIRIT_IDS,
  nightCross,
  nightRoom,
  nightSees,
  nightSolids,
  type NightFrame,
  type NightOutBy,
  type NightRect,
  type NightSpirit,
  type NightWarn,
} from "@vechirka/shared";

const { w: W, h: H } = NIGHT;
const E = NIGHT_EVENT;
const CELL = 50;
const COLS = W / CELL;
const ROWS = H / CELL;
export const GARLIC = 9;

export interface Vec {
  x: number;
  y: number;
}
export interface Person extends Vec {
  id: string;
  n: number;
  joy: Vec;
  /** Фактична швидкість — її чує упир */
  v: number;
  alive: boolean;
  /** Кнопку тримають / долоня справді затуляє */
  hold: boolean;
  covered: boolean;
  /** Долоня: 1 — холодна, 0 — «ой, пече» */
  palm: number;
  burnt: boolean;
  bag: number[];
  garlic: boolean;
  /** Скільки ще не чіпають */
  safe: number;
  /** Скільки духові ще відсапуватись */
  cd: number;
  /** Злидень видмухує вогник: 0…1 */
  breath: number;
  spunCd: number;
}
export interface Spirit extends Vec {
  kind: NightSpirit;
  n: number;
  state: number;
  /** Час у стані */
  t: number;
  to: Vec | null;
  /** За ким іде / чиєю подобою прикидається */
  who: string | null;
  loot: number | null;
  value: number;
}
export type NightHappening =
  | { kind: "out"; who: string; by: NightOutBy }
  | { kind: "swap"; who: string; from: string }
  | { kind: "spare"; who: string }
  | { kind: "brew"; who: string; n: number; wish: number }
  | { kind: "garlic"; who: string; by: NightOutBy }
  | { kind: "steal"; who: string }
  | { kind: "back"; who: string }
  | { kind: "spin"; who: string }
  | { kind: "rooster"; who: string; from: string | null }
  | { kind: "hold"; who: string; dt: number };

const dist = (a: Vec, b: Vec) => Math.hypot(a.x - b.x, a.y - b.y);
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** Які кімнати продуває: протяг завжди йде наскрізь */
const DRAUGHTS = [[0, 4], [1, 4], [2, 4], [3, 4], [0, 2], [1, 3], [0, 4, 1], [2, 4, 3], [0, 4, 3], [2, 4, 1]].map((r) => r.reduce((m, i) => m | (1 << i), 0));

export class NightWorld {
  people: Person[];
  sets: number[];
  solids: NightRect[] = [];
  spirits: Spirit[] = [];
  items: (Vec & { kind: number })[] = [];
  wish: number | null = null;
  gust: { mask: number; t: number; phase: "rest" | "warn" | "blow" } | null = null;
  spare: Vec | null = null;
  rooster: (Vec & { by: string | null; safe: number; a: number; t: number }) | null = null;
  slammed = false;
  /** Духи дмуть, речі падають, нечисть ходить */
  live = false;
  time = 0;
  private free: boolean[] = [];
  private fields = new Map<number, Float32Array>();
  private events: number[][] = [];
  private brewing = false;
  private respawn: number[] = [];
  private garlicAt = Infinity;
  private spareAt = 0;
  private wishAt = 0;
  private ids = 0;
  private out: NightHappening[] = [];

  constructor(
    ids: string[],
    private rnd: () => number,
    sets?: number[],
  ) {
    this.sets = sets ?? NIGHT_SETS.map((s) => Math.floor(rnd() * s.length));
    this.people = ids.map((id, n) => ({ id, n, x: 0, y: 0, joy: { x: 0, y: 0 }, v: 0, alive: true, hold: false, covered: false, palm: 1, burnt: false, bag: [], garlic: false, safe: 0, cd: 0, breath: 0, spunCd: 0 }));
    this.rebuild();
    this.gather();
  }

  get(id: string) {
    return this.people.find((p) => p.id === id);
  }
  get living() {
    return this.people.filter((p) => p.alive);
  }

  // ---------- Мапа ----------

  private rebuild() {
    this.solids = nightSolids(this.sets, this.slammed);
    this.fields.clear();
    this.free = [];
    for (let j = 0; j < ROWS; j++) for (let i = 0; i < COLS; i++) this.free.push(this.clear((i + 0.5) * CELL, (j + 0.5) * CELL, NIGHT.r));
  }

  /** Чи вміщається коло */
  clear(x: number, y: number, r: number) {
    if (x < r || y < r || x > W - r || y > H - r) return false;
    if (Math.hypot(x - NIGHT.pot.x, y - NIGHT.pot.y) < NIGHT.pot.r + r) return false;
    return !this.solids.some(([sx, sy, sw, sh]) => Math.hypot(x - clamp(x, sx, sx + sw), y - clamp(y, sy, sy + sh)) < r);
  }

  /** Випадкове вільне місце; far — не ближче, ніж far, до away */
  spot(away: Vec[] = [], far = 0): Vec {
    let best: Vec = { x: NIGHT_ROOM_CENTERS[4][0], y: NIGHT_ROOM_CENTERS[4][1] };
    let bestD = -1;
    for (let k = 0; k < 40; k++) {
      const p = { x: 50 + this.rnd() * (W - 100), y: 50 + this.rnd() * (H - 100) };
      if (!this.clear(p.x, p.y, 40)) continue;
      const d = Math.min(1e9, ...away.map((a) => dist(a, p)));
      if (d >= far) return p;
      if (d > bestD) [best, bestD] = [p, d];
    }
    return best;
  }

  sees(a: Vec, b: Vec, pad = 0) {
    return nightSees(a.x, a.y, b.x, b.y, this.solids, pad);
  }
  private straight(a: Vec, b: Vec, r: number) {
    if (!this.sees(a, b, r)) return false;
    const { x, y } = NIGHT.pot;
    const R = NIGHT.pot.r + r;
    return dist(b, NIGHT.pot) < R || !nightCross(a.x, a.y, b.x, b.y, [x - R * 0.8, y - R * 0.8, R * 1.6, R * 1.6]);
  }

  /** Відстані до клітинки в кроках (вісім напрямків, кути не зрізаємо) */
  private field(to: Vec): Float32Array {
    let c = clamp(Math.floor(to.y / CELL), 0, ROWS - 1) * COLS + clamp(Math.floor(to.x / CELL), 0, COLS - 1);
    if (!this.free[c]) {
      let best = Infinity;
      const from = c;
      for (let i = 0; i < this.free.length; i++) {
        const d = Math.hypot((i % COLS) - (from % COLS), Math.floor(i / COLS) - Math.floor(from / COLS));
        if (this.free[i] && d < best) [best, c] = [d, i];
      }
    }
    const had = this.fields.get(c);
    if (had) return had;
    const d = new Float32Array(this.free.length).fill(1e9);
    d[c] = 0;
    const queue = [c];
    for (let q = 0; q < queue.length; q++) {
      const a = queue[q];
      this.around(a, (b, cost) => {
        if (d[a] + cost < d[b] - 0.01) {
          d[b] = d[a] + cost;
          queue.push(b);
        }
      });
    }
    this.fields.set(c, d);
    return d;
  }
  private around(a: number, fn: (b: number, cost: number) => void) {
    const x = a % COLS;
    const y = Math.floor(a / COLS);
    const ok = (i: number, j: number) => i >= 0 && j >= 0 && i < COLS && j < ROWS && this.free[j * COLS + i];
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) {
        if ((!dx && !dy) || !ok(x + dx, y + dy)) continue;
        if (dx && dy && (!ok(x + dx, y) || !ok(x, y + dy))) continue;
        fn((y + dy) * COLS + x + dx, dx && dy ? 1.42 : 1);
      }
  }

  /** Куди ступити, щоб дійти: навпростець або за полем відстаней */
  toward(a: Vec, b: Vec, r: number = NIGHT.r): Vec {
    const d = dist(a, b);
    if (d < 2) return { x: 0, y: 0 };
    if (this.straight(a, b, r + 2)) return { x: (b.x - a.x) / d, y: (b.y - a.y) / d };
    const f = this.field(b);
    const me = clamp(Math.floor(a.y / CELL), 0, ROWS - 1) * COLS + clamp(Math.floor(a.x / CELL), 0, COLS - 1);
    // Найдальша клітинка шляху, яку ще видно навпростець: хода виходить рівна, а не сходинками
    let c = me;
    let aim: Vec | null = null;
    for (let k = 0; k < 9; k++) {
      let next = c;
      if (this.free[c]) this.around(c, (n) => f[n] < f[next] && (next = n));
      else for (let i = 0; i < f.length; i++) if (this.free[i] && Math.hypot((i % COLS) - (c % COLS), Math.floor(i / COLS) - Math.floor(c / COLS)) < 2.3 && f[i] < f[next] && this.sees(a, { x: ((i % COLS) + 0.5) * CELL, y: (Math.floor(i / COLS) + 0.5) * CELL }, 6)) next = i;
      if (next === c) break;
      c = next;
      const p = { x: ((c % COLS) + 0.5) * CELL, y: (Math.floor(c / COLS) + 0.5) * CELL };
      if (aim && !this.straight(a, p, r)) break;
      aim = p;
    }
    if (!aim) return { x: (b.x - a.x) / d, y: (b.y - a.y) / d };
    const m = Math.max(1, dist(a, aim));
    return { x: (aim.x - a.x) / m, y: (aim.y - a.y) / m };
  }
  /** Довжина шляху, px */
  far(a: Vec, b: Vec) {
    const f = this.field(b)[clamp(Math.floor(a.y / CELL), 0, ROWS - 1) * COLS + clamp(Math.floor(a.x / CELL), 0, COLS - 1)];
    return f > 1e8 ? dist(a, b) * 1.5 : f * CELL;
  }

  private slide(p: Vec, r: number) {
    p.x = clamp(p.x, r, W - r);
    p.y = clamp(p.y, r, H - r);
    for (let k = 0; k < 2; k++)
      for (const [sx, sy, sw, sh] of this.solids) {
        const cx = clamp(p.x, sx, sx + sw);
        const cy = clamp(p.y, sy, sy + sh);
        const d = Math.hypot(p.x - cx, p.y - cy);
        if (d >= r) continue;
        if (d > 0.01) {
          p.x = cx + ((p.x - cx) / d) * r;
          p.y = cy + ((p.y - cy) / d) * r;
        } else {
          // Опинились усередині: найближчий бік, що не за стіною хати
          const sides: [number, Vec][] = [
            [p.x - sx, { x: sx - r, y: p.y }],
            [sx + sw - p.x, { x: sx + sw + r, y: p.y }],
            [p.y - sy, { x: p.x, y: sy - r }],
            [sy + sh - p.y, { x: p.x, y: sy + sh + r }],
          ];
          const to = sides.filter(([, q]) => q.x >= r && q.x <= W - r && q.y >= r && q.y <= H - r).sort((a, b) => a[0] - b[0])[0];
          if (to) Object.assign(p, to[1]);
        }
      }
    const { x, y, r: R } = NIGHT.pot;
    const d = Math.hypot(p.x - x, p.y - y);
    if (d < R + r) {
      const k = (R + r) / Math.max(1, d);
      p.x = x + (p.x - x || 1) * k;
      p.y = y + (p.y - y) * k;
    }
  }

  // ---------- Година ----------

  /** Усі стають колом біля котла */
  gather() {
    this.people.forEach((p, i) => {
      const a = (i / this.people.length) * Math.PI * 2 + 0.4;
      Object.assign(p, { x: NIGHT.pot.x + Math.cos(a) * 125, y: NIGHT.pot.y + Math.sin(a) * 125 });
      this.slide(p, NIGHT.r);
    });
  }

  /** Готує годину; нечисть прокидається в begin() */
  prepare(brewing: boolean, rooster: boolean) {
    this.live = false;
    this.spirits = [];
    this.gust = null;
    this.items = [];
    this.respawn = [];
    this.spare = null;
    this.rooster = null;
    this.brewing = brewing;
    this.wish = null;
    this.slam(false);
    for (const p of this.people) Object.assign(p, { bag: [], breath: 0, covered: false, palm: 1, burnt: false, garlic: false, cd: 1, safe: 0 });
    if (brewing) {
      for (let i = 0; i < this.people.length + 2; i++) this.drop();
      this.wish = Math.floor(this.rnd() * NIGHT_HERBS.length);
    }
    if (rooster) this.rooster = { ...this.spot(this.people, 420), by: null, safe: 0, a: 0, t: 0 };
  }

  begin(kinds: NightSpirit[], calm = false) {
    this.live = !calm;
    this.time = 0;
    this.wishAt = NIGHT.wishEvery;
    this.garlicAt = this.brewing ? 8 + this.rnd() * 14 : Infinity;
    this.spareAt = 6;
    for (const p of this.people) p.safe = p.alive ? NIGHT.safe : 0;
    const n = this.people.length;
    for (const k of kinds) {
      if (k === "wind") {
        this.gust = { mask: 0, t: 1.5, phase: "rest" };
        continue;
      }
      const count = { mara: n >= 6 ? 2 : 1, zlydni: 3 + Math.ceil(n * 0.75), viy: 1, upyr: n >= 7 ? 2 : 1, double: n >= 6 ? 3 : 2, blud: 1 }[k];
      for (let i = 0; i < count; i++) {
        const s: Spirit = { kind: k, n: this.ids++, ...this.spot(this.people, k === "blud" ? 300 : 430), state: 0, t: k === "zlydni" ? -i * 0.6 : 0, to: null, who: null, loot: null, value: 0 };
        if (k === "double") s.who = this.disguise();
        this.spirits.push(s);
      }
    }
  }

  slam(on: boolean) {
    if (this.slammed === on) return;
    this.slammed = on;
    this.rebuild();
    if (on) this.events.push([E.slam, W / 2, H / 2, 0]);
  }

  private drop() {
    const kind = Math.floor(this.rnd() * NIGHT_HERBS.length);
    this.items.push({ ...this.spot([NIGHT.pot, ...this.items], 230), kind });
  }
  private disguise() {
    const used = new Set(this.spirits.map((s) => s.who));
    const pool = this.living.filter((p) => !used.has(p.id));
    const from = pool.length ? pool : this.people;
    return from[Math.floor(this.rnd() * from.length)].id;
  }

  /** Свічка гасне — якщо не врятує часник */
  extinguish(p: Person, by: NightOutBy): boolean {
    if (!p.alive || p.safe > 0) return false;
    if (p.garlic && by !== "riddle") {
      p.garlic = false;
      p.safe = NIGHT.safe;
      this.events.push([E.garlic, p.x, p.y, p.n]);
      this.out.push({ kind: "garlic", who: p.id, by });
      return false;
    }
    this.toGhost(p);
    this.events.push([E.out, p.x, p.y, p.n]);
    if (by !== "ghost" && by !== "riddle") this.out.push({ kind: "out", who: p.id, by });
    return true;
  }
  private toGhost(p: Person) {
    Object.assign(p, { alive: false, covered: false, breath: 0, cd: NIGHT.fresh, garlic: false });
    // Торба розсипається — хтось підбере
    for (const kind of p.bag) this.items.push({ x: clamp(p.x + (this.rnd() - 0.5) * 90, 30, W - 30), y: clamp(p.y + (this.rnd() - 0.5) * 90, 30, H - 30), kind });
    p.bag = [];
    if (this.rooster?.by === p.id) this.freeRooster();
    if (!this.living.length) this.spareAt = Math.min(this.spareAt, this.time + 0.4);
  }
  revive(p: Person) {
    Object.assign(p, { alive: true, safe: NIGHT.safe, palm: 1, burnt: false, covered: false, breath: 0 });
    this.slide(p, NIGHT.r);
    this.events.push([E.revive, p.x, p.y, p.n]);
  }
  private freeRooster() {
    const r = this.rooster!;
    r.by = null;
    r.safe = 0.9;
    r.a = this.rnd() * Math.PI * 2;
    r.t = 0;
  }

  /** Дух дме: забирає свічку найближчого, хто її не затулив */
  blow(g: Person) {
    if (g.alive || g.cd > 0 || !this.live) return;
    g.cd = NIGHT.blowCooldown;
    this.events.push([E.boo, g.x, g.y, g.n]);
    const prey = this.living.filter((p) => dist(p, g) < NIGHT.blowR && p.safe <= 0 && !p.covered).sort((a, b) => dist(a, g) - dist(b, g))[0];
    if (!prey || !this.extinguish(prey, "ghost")) return;
    this.revive(g);
    this.out.push({ kind: "swap", who: g.id, from: prey.id });
  }

  /** Протяг просто зараз (альбатрос вибив шибку) */
  draught(room: number) {
    this.gust = { mask: (1 << room) | 16, t: NIGHT.gust.warn, phase: "warn" };
    this.events.push([E.whistle, NIGHT_ROOM_CENTERS[room][0], NIGHT_ROOM_CENTERS[room][1], this.gust.mask]);
  }

  // ---------- Крок ----------

  step(dt: number): NightHappening[] {
    this.time += dt;
    for (const p of this.people) this.move(p, dt);
    for (let i = 0; i < this.people.length; i++)
      for (let j = i + 1; j < this.people.length; j++) {
        const [a, b] = [this.people[i], this.people[j]];
        if (!a.alive || !b.alive) continue;
        const d = dist(a, b);
        if (d >= NIGHT.r * 1.8 || d < 0.01) continue;
        const k = ((NIGHT.r * 1.8 - d) / d) * 0.25;
        const [dx, dy] = [(a.x - b.x) * k, (a.y - b.y) * k];
        a.x += dx;
        a.y += dy;
        b.x -= dx;
        b.y -= dy;
        this.slide(a, NIGHT.r);
        this.slide(b, NIGHT.r);
      }
    if (this.live) {
      this.stepGust(dt);
      for (const s of this.spirits) this.stepSpirit(s, dt);
      this.stepSpare();
      if (this.brewing) this.stepBrew(dt);
      if (this.rooster) this.stepRooster(dt);
    }
    // Дух міг дмухнути й між кроками — ця подія теж тут
    const out = this.out;
    this.out = [];
    return out;
  }

  private move(p: Person, dt: number) {
    p.safe = Math.max(0, p.safe - dt);
    p.cd = Math.max(0, p.cd - dt);
    p.spunCd = Math.max(0, p.spunCd - dt);
    const holding = this.rooster?.by === p.id;
    // Долоня над вогнем
    p.covered = p.alive && p.hold && !p.burnt && !holding;
    if (p.covered) {
      p.palm -= dt / NIGHT.coverFor;
      if (p.palm <= 0) {
        p.palm = 0;
        p.burnt = true;
        p.covered = false;
        this.events.push([E.hot, p.x, p.y, p.n]);
      }
    } else {
      p.palm = Math.min(1, p.palm + dt / NIGHT.coverRest);
      if (p.palm >= NIGHT.coverMin) p.burnt = false;
    }
    const spun = this.spun(p);
    let v: number = p.alive ? NIGHT.speed * (1 - p.bag.length * NIGHT.load) : NIGHT.ghostSpeed;
    if (p.covered) v *= NIGHT.coverSpeed;
    if (holding) v *= NIGHT.holderSpeed;
    const [ox, oy] = [p.x, p.y];
    p.x += p.joy.x * v * dt * (spun ? -1 : 1);
    p.y += p.joy.y * v * dt * (spun ? -1 : 1);
    if (p.alive) this.slide(p, NIGHT.r);
    else {
      p.x = clamp(p.x, NIGHT.r, W - NIGHT.r);
      p.y = clamp(p.y, NIGHT.r, H - NIGHT.r);
    }
    p.v = Math.hypot(p.x - ox, p.y - oy) / Math.max(dt, 1e-4);
  }
  spun(p: Person) {
    return p.alive && this.live && this.spirits.some((s) => s.kind === "blud" && dist(s, p) < NIGHT.bludR);
  }

  private stepGust(dt: number) {
    const g = this.gust;
    if (!g) return;
    g.t -= dt;
    if (g.phase === "blow") for (const p of this.living) if (g.mask & (1 << nightRoom(p.x, p.y)) && !p.covered) this.extinguish(p, "wind");
    if (g.t > 0) return;
    if (g.phase === "rest") {
      let mask = g.mask;
      while (mask === g.mask) mask = DRAUGHTS[Math.floor(this.rnd() * DRAUGHTS.length)];
      Object.assign(g, { phase: "warn", t: Math.max(1.7, NIGHT.gust.warn - this.time * 0.015), mask });
      this.events.push([E.whistle, W / 2, H / 2, mask]);
    } else if (g.phase === "warn") {
      Object.assign(g, { phase: "blow", t: NIGHT.gust.blow });
      this.events.push([E.gust, W / 2, H / 2, g.mask]);
    } else Object.assign(g, { phase: "rest", t: Math.max(1.6, NIGHT.gust.rest - this.time * 0.03) });
  }

  private walk(s: Vec, to: Vec, v: number, dt: number, r: number = NIGHT.r) {
    const d = this.toward(s, to, r);
    const k = Math.min(v * dt, dist(s, to));
    s.x += d.x * k;
    s.y += d.y * k;
    this.slide(s, r);
  }
  private roam(s: Spirit, v: number, dt: number) {
    if (!s.to || dist(s, s.to) < 30) s.to = this.spot([s], 300);
    this.walk(s, s.to, v, dt);
  }
  private near(s: Vec, list: Person[]) {
    return list.sort((a, b) => dist(a, s) - dist(b, s))[0] as Person | undefined;
  }

  private stepSpirit(s: Spirit, dt: number) {
    s.t += dt;
    if (s.t < 0) return;
    const go = (state: number) => {
      s.state = state;
      s.t = 0;
    };
    switch (s.kind) {
      case "mara": {
        // 0 — блукає, 1 — помітила, 2 — іде
        const holder = this.rooster?.by ? this.get(this.rooster.by) : undefined;
        const prey = holder ?? this.near(s, this.living.filter((p) => !p.covered && p.safe <= 0 && dist(p, s) < NIGHT.maraSees && this.sees(s, p)));
        s.who = prey?.id ?? null;
        if (prey) {
          s.to = { x: prey.x, y: prey.y };
          if (s.state === 0) {
            go(1);
            this.events.push([E.spot, s.x, s.y, prey.n]);
          }
        } else if (s.state === 2 && s.to && dist(s, s.to) < 34) {
          s.to = null;
          go(0);
        }
        if (s.state === 1) {
          if (s.t > 0.45) go(2);
        } else if (s.state === 2 && s.to) this.walk(s, s.to, holder ? NIGHT.maraRun * 0.9 : NIGHT.maraRun, dt);
        else if (s.t > 0.8) this.roam(s, NIGHT.maraWalk, dt);
        for (const p of this.living) if (!p.covered && dist(p, s) < 46 && this.extinguish(p, "mara")) [s.to, s.who] = [null, null], go(0);
        break;
      }
      case "zlydni": {
        // 0 — шукає торбу, 1 — тікає зі здобиччю, 2 — у норі
        if (s.state === 2) {
          if (s.t > 3) {
            Object.assign(s, this.spot(this.people, 320), { loot: null });
            go(0);
          }
          break;
        }
        if (s.state === 1) {
          this.walk(s, s.to!, 192, dt, 16);
          const p = this.living.find((q) => dist(q, s) < 44 && s.t > 0.5);
          if (p) {
            if (p.bag.length < NIGHT.bag) p.bag.push(s.loot!);
            else this.items.push({ x: s.x, y: s.y, kind: s.loot! });
            this.events.push([E.back, s.x, s.y, p.n]);
            this.out.push({ kind: "back", who: p.id });
            go(2);
          } else if (dist(s, s.to!) < 30) {
            this.respawn.push(1);
            go(2);
          }
          break;
        }
        const rich = this.living.filter((p) => p.bag.length && p.safe <= 0);
        const prey = this.near(s, rich.length ? rich : this.living);
        s.who = prey?.id ?? null;
        if (!prey) {
          this.roam(s, 110, dt);
          break;
        }
        if (dist(s, prey) > 30) this.walk(s, prey, 168, dt, 16);
        if (dist(s, prey) < 42 && prey.safe <= 0) {
          if (prey.bag.length) {
            s.loot = prey.bag.pop()!;
            const holes = [{ x: 40, y: 40 }, { x: W - 40, y: 400 }, { x: 40, y: 500 }, { x: W - 40, y: 500 }, { x: 610, y: 860 }, { x: 1190, y: 860 }];
            s.to = holes.filter((h) => this.clear(h.x, h.y, 16)).sort((a, b) => dist(b, prey) - dist(a, prey))[Math.floor(this.rnd() * 3)] ?? this.spot([prey], 400);
            this.events.push([E.steal, s.x, s.y, prey.n]);
            this.out.push({ kind: "steal", who: prey.id });
            go(1);
          } else if (!prey.covered) {
            prey.breath += dt * 0.75;
            if (prey.breath >= 1) {
              prey.breath = 0;
              this.extinguish(prey, "zlydni");
            }
          }
        }
        break;
      }
      case "viy": {
        // 0 — суне, 1 — підіймають повіки, 2 — дивиться, 3 — заплющує
        const V = NIGHT.viy;
        if (s.state === 0) {
          s.value = 0;
          if (!s.to) {
            const crowd = this.living[Math.floor(this.rnd() * this.living.length)];
            const c = NIGHT_ROOM_CENTERS[this.rnd() < 0.5 && crowd ? nightRoom(crowd.x, crowd.y) : Math.floor(this.rnd() * 5)];
            s.to = { x: c[0], y: c[1] };
          }
          this.walk(s, s.to, 215, dt, 40);
          if (s.t > V.walk) {
            s.to = null;
            go(1);
            this.events.push([E.lift, s.x, s.y, 0]);
          }
        } else if (s.state === 1) {
          s.value = Math.min(1, s.t / V.lift);
          if (s.t > V.lift) {
            go(2);
            this.events.push([E.gaze, s.x, s.y, 0]);
          }
        } else if (s.state === 2) {
          for (const p of this.living) if (this.sees(s, p)) this.extinguish(p, "viy");
          if (s.t > V.open) go(3);
        } else {
          s.value = Math.max(0, 1 - s.t / V.close);
          if (s.t > V.close) go(0);
        }
        break;
      }
      case "upyr": {
        // 0 — човгає, 1 — прислухається, 2 — кидається
        const U = NIGHT.upyr;
        if (s.state === 0) {
          this.roam(s, 105, dt);
          if (s.t > U.walk) {
            go(1);
            s.to = null;
            s.value = 0;
            this.events.push([E.listen, s.x, s.y, 0]);
          }
        } else if (s.state === 1) {
          s.value = Math.min(1, s.t / U.listen);
          // Перші пів секунди — щоб устигли завмерти
          if (s.t > 0.55) {
            const loud = this.near(s, this.living.filter((p) => p.v > NIGHT.noisy && p.safe <= 0 && dist(p, s) < 900));
            if (loud) {
              s.to = { x: loud.x, y: loud.y };
              s.who = loud.id;
            }
          }
          if (s.t > U.listen) {
            if (s.to) this.events.push([E.rush, s.x, s.y, 0]);
            go(s.to ? 2 : 0);
          }
        } else {
          this.walk(s, s.to!, U.speed, dt);
          if (dist(s, s.to!) < 24 || s.t > U.rush) {
            s.to = null;
            s.who = null;
            go(0);
          }
        }
        for (const p of this.living) if (dist(p, s) < 50) this.extinguish(p, "upyr");
        break;
      }
      case "double": {
        const prey = this.near(s, this.living.filter((p) => p.safe <= 0 && dist(p, s) < 310 && this.sees(s, p)));
        if (prey && s.state === 0) go(1);
        else if (!prey && s.state === 1) go(0);
        if (s.state === 1 && prey) this.walk(s, prey, s.t < 0.7 ? 140 : 188, dt);
        else {
          // Вдає, що збирає зілля, як усі
          if (!s.to || dist(s, s.to) < 30) {
            const it = this.items[Math.floor(this.rnd() * this.items.length)];
            s.to = it && this.rnd() < 0.75 ? { x: it.x, y: it.y } : this.spot([s], 250);
          }
          this.walk(s, s.to, 185, dt);
        }
        for (const p of this.living)
          if (dist(p, s) < 44 && p.safe <= 0) {
            this.extinguish(p, "double");
            // Зробив своє — і вже хтось інший в іншому кутку
            s.who = null;
            s.who = this.disguise();
            Object.assign(s, this.spot(this.people, 380), { to: null });
            go(0);
            break;
          }
        break;
      }
      case "blud":
        this.roam(s, 118, dt);
        for (const p of this.living)
          if (dist(p, s) < 52 && p.spunCd <= 0) {
            p.spunCd = 3;
            Object.assign(p, this.spot([s, p], 600));
            this.events.push([E.spin, p.x, p.y, p.n]);
            this.out.push({ kind: "spin", who: p.id });
          }
        break;
    }
  }

  private stepSpare() {
    if (this.spare) {
      const g = this.near(this.spare, this.people.filter((p) => !p.alive && dist(p, this.spare!) < NIGHT.pickR));
      if (g) {
        this.spare = null;
        this.spareAt = this.time + NIGHT.spareEvery * (this.people.length > 5 ? 0.6 : 1);
        this.revive(g);
        this.out.push({ kind: "spare", who: g.id });
      }
    } else if (this.time > this.spareAt && this.people.some((p) => !p.alive)) {
      this.spare = this.spot(this.people.filter((p) => !p.alive), 420);
      this.events.push([E.spare, this.spare.x, this.spare.y, 0]);
    }
  }

  private stepBrew(dt: number) {
    for (const p of this.living) {
      p.breath = Math.max(0, p.breath - dt * 0.35);
      const i = this.items.findIndex((it) => dist(it, p) < NIGHT.pickR && (it.kind === GARLIC ? !p.garlic : p.bag.length < NIGHT.bag));
      if (i >= 0) {
        const [it] = this.items.splice(i, 1);
        if (it.kind === GARLIC) p.garlic = true;
        else {
          p.bag.push(it.kind);
          this.respawn.push(1.2);
        }
        this.events.push([E.pick, it.x, it.y, it.kind]);
      }
      if (p.bag.length && dist(p, NIGHT.pot) < NIGHT.pot.reach) {
        const wish = p.bag.filter((k) => k === this.wish).length;
        this.events.push([E.brew, p.x, p.y, p.bag.length]);
        this.out.push({ kind: "brew", who: p.id, n: p.bag.length, wish });
        p.bag = [];
        if (wish) this.newWish();
      }
    }
    this.respawn = this.respawn.map((t) => t - dt);
    // Розсипані торби вже лежать на підлозі — нових речей не досипаємо
    while (this.respawn.length && Math.min(...this.respawn) <= 0) {
      this.respawn.splice(this.respawn.findIndex((t) => t <= 0), 1);
      if (this.items.filter((i) => i.kind !== GARLIC).length < this.people.length + 2) this.drop();
    }
    if (this.time > this.garlicAt) {
      this.garlicAt = Infinity;
      this.items.push({ ...this.spot([NIGHT.pot], 380), kind: GARLIC });
    }
    if (this.time > this.wishAt) this.newWish();
  }
  private newWish() {
    this.wishAt = this.time + NIGHT.wishEvery;
    const pool = NIGHT_HERBS.map((_, i) => i).filter((i) => i !== this.wish);
    const lying = pool.filter((i) => this.items.some((it) => it.kind === i));
    const from = lying.length ? lying : pool;
    this.wish = from[Math.floor(this.rnd() * from.length)];
  }

  private stepRooster(dt: number) {
    const r = this.rooster!;
    r.safe = Math.max(0, r.safe - dt);
    r.t += dt;
    const holder = r.by ? this.get(r.by) : undefined;
    const grab = (p: Person, from: string | null) => {
      r.by = p.id;
      r.safe = NIGHT.roosterSafe;
      this.events.push([E.grab, p.x, p.y, p.n]);
      this.out.push({ kind: "rooster", who: p.id, from });
    };
    if (holder) {
      r.x = holder.x;
      r.y = holder.y;
      this.out.push({ kind: "hold", who: holder.id, dt });
      if (r.safe <= 0) {
        const thief = this.near(holder, this.living.filter((p) => p !== holder && dist(p, holder) < NIGHT.r * 2.15));
        if (thief) grab(thief, holder.id);
      }
      return;
    }
    const scare = this.near(r, this.living.filter((p) => dist(p, r) < 270));
    // Тікає, петляє й подекуди зупиняється віддихатись
    const tired = r.t % 3.1 > 2.3 && r.safe <= 0;
    if (!tired) {
      if (scare) {
        const away = Math.atan2(r.y - scare.y, r.x - scare.x);
        let best = r.a;
        let bestV = -Infinity;
        for (let k = 0; k < 16; k++) {
          const a = (k / 16) * Math.PI * 2;
          const q = { x: r.x + Math.cos(a) * 90, y: r.y + Math.sin(a) * 90 };
          const v = Math.cos(a - away) + Math.cos(a - r.a) * 0.45 - (this.clear(q.x, q.y, 18) ? 0 : 2.5) - (this.sees(r, q) ? 0 : 2);
          if (v > bestV) [best, bestV] = [a, v];
        }
        r.a = best;
      } else if (this.rnd() < dt * 1.4) r.a += (this.rnd() - 0.5) * 2.6;
      const v = scare || r.safe > 0 ? NIGHT.roosterSpeed : 90;
      const [ox, oy] = [r.x, r.y];
      r.x += Math.cos(r.a) * v * dt;
      r.y += Math.sin(r.a) * v * dt;
      this.slide(r, 18);
      if (Math.hypot(r.x - ox, r.y - oy) < v * dt * 0.4) r.a += 1.3;
    }
    if (r.safe <= 0) {
      const p = this.near(r, this.living.filter((q) => dist(q, r) < 46));
      if (p) grab(p, null);
    }
  }

  // ---------- Для телефона й ТВ ----------

  /** Що просто зараз загрожує живому */
  warn(p: Person): NightWarn {
    if (!p.alive || !this.live) return null;
    const g = this.gust;
    if (g && g.phase !== "rest" && g.mask & (1 << nightRoom(p.x, p.y))) return "cover";
    for (const s of this.spirits) {
      if (s.kind === "viy" && (s.state === 1 || s.state === 2) && this.sees(s, p)) return "hide";
      if (s.kind === "upyr" && s.state === 1 && dist(s, p) < 900) return "freeze";
      if (s.kind === "mara" && s.who === p.id && s.state > 0) return "seen";
    }
    if (this.people.some((q) => !q.alive && dist(q, p) < 190)) return "cold";
    if (this.spun(p)) return "spun";
    return null;
  }

  frame(t: number): NightFrame {
    const F = NIGHT_FLAG;
    const R = Math.round;
    const e = this.events;
    this.events = [];
    const g = this.gust;
    return {
      t: R(t),
      p: this.people.map((p) => [
        p.n,
        R(p.x),
        R(p.y),
        (p.covered ? F.covered : 0) | (p.safe > 0 ? F.safe : 0) | (this.rooster?.by === p.id ? F.rooster : 0) | (p.garlic ? F.garlic : 0) | (p.alive ? 0 : F.ghost) | (p.burnt ? F.hot : 0),
        p.bag.length,
        R(p.breath * 100),
      ]),
      s: this.spirits
        .filter((s) => s.t >= 0 && !(s.kind === "zlydni" && s.state === 2))
        .map((s) => [NIGHT_SPIRIT_IDS.indexOf(s.kind), s.n, R(s.x), R(s.y), s.state, R(s.value * 100), s.kind === "double" ? (this.get(s.who!)?.n ?? 0) : s.kind === "zlydni" ? (s.loot ?? -1) : s.who ? (this.get(s.who)?.n ?? -1) : -1]),
      i: this.items.map((i) => [R(i.x), R(i.y), i.kind]),
      w: !g || g.phase === "rest" ? [] : [g.mask, g.phase === "warn" ? -R(clamp(g.t / NIGHT.gust.warn, 0, 1) * 100) : Math.max(1, R((1 - g.t / NIGHT.gust.blow) * 100))],
      c: this.spare ? [R(this.spare.x), R(this.spare.y)] : [],
      r: this.rooster ? [R(this.rooster.x), R(this.rooster.y), this.rooster.by ? 1 : 0] : [],
      d: this.slammed ? 1 : 0,
      e: e.map(([k, x, y, v]) => [k, R(x), R(y), v]),
    };
  }
}
