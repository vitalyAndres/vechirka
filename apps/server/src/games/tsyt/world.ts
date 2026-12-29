import { TSYT, TSYT_BELL, TSYT_CHEESE, TSYT_EVENT, TSYT_FLAG, TSYT_MAPS, TSYT_ROLL, tsytPendulum, tsytY, type TsytFrame, type TsytMap, type TsytMood, type TsytThings, type TsytTroubleKind, type TsytTwist } from "@vechirka/shared";
import { body, moveBody, platAt, type Around, type Body, type Feel } from "./body.ts";

export interface Mouse {
  id: string;
  n: number;
  b: Body;
  joy: { x: number; y: number };
  /** Тримає кнопку стрибка */
  hold: boolean;
  left: boolean;
  /** Номер сиру в лапах */
  carry: number | null;
  /** Поки не минув — сиру не бере */
  empty: number;
  stun: number;
  turbo: number;
  /** До наступного «гик» і скільки гикавці лишилось */
  hiccup: number;
  hiccupIn: number;
  stepIn: number;
  /** На чиїй голові стоїть */
  rides: Mouse | null;
  pushing: boolean;
  /** Щойно нашуміла: для телефона */
  loud: number;
  noise: number;
  hurt: number;
}
export type CheeseKind = 0 | 1 | 2 | 3;
export interface Cheese {
  n: number;
  kind: CheeseKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Поверхня; −1 — летить, −3 — висить на нитці */
  on: number;
  spot: number;
  held: string | null;
  /** Хто вже ніс чи котив: останній — у кінці */
  by: string[];
  thrown: { id: string; till: number } | null;
  pushers: number;
  pushedAt: Map<string, number>;
  rollIn: number;
}
export interface Pan {
  n: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  on: number;
  look: number;
  cd: number;
  by: string | null;
}
export interface Trap {
  on: number;
  x: number;
  sprung: boolean;
}

export type TsytHappening =
  | { kind: "home"; cheese: Cheese; by: string[] }
  | { kind: "clang" | "trap" | "caught" | "cat" | "jump"; who: string }
  | { kind: "wake" | "sleep" | "up" | "snoring" }
  | { kind: "noise"; who: string; v: number }
  | { kind: "pass"; from: string; to: string }
  | { kind: "saved"; trouble: TsytTroubleKind; who: string }
  | { kind: "failed"; trouble: TsytTroubleKind; who?: string };

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const E = TSYT_EVENT;
/** Наскільки підіймає тривогу кожна дрібниця, поки він слухає */
const LOUD = { step: 2.6, creak: 8, thud: 11, clang: 20, fall: 24, snap: 24, bell: 20, wheel: 34, roll: 1.8, tickle: 3.4, hic: 10, knock: 6, drop: 6, fly: 8, alarm: 80 };

export class TsytWorld {
  time = 0;
  readonly map: TsytMap;
  mice: Mouse[];
  cheese: Cheese[] = [];
  pans: Pan[] = [];
  traps: Trap[] = [];
  things: TsytThings = { creaks: [], jam: [], bells: [] };
  cat: { x: number; left: boolean; angry: string | null; goal: number; rest: number } | null = null;
  mood: TsytMood = "sleep";
  /** Тривога 0…100 */
  alarm = 0;
  wakes = 0;
  eyes = 0;
  breath = -1;
  /** Хропе просто зараз: чує ледь-ледь */
  snoring = true;
  /** Шумить хтось інший (гусак, годинник): до цієї миті не чує зовсім */
  coverTill = 0;
  trouble: { kind: TsytTroubleKind; who: string | null; x: number; y: number; on: number; left: number; total: number; landed: boolean } | null = null;
  private snoreT = 0;
  private snoreFor = 3;
  private sneezeIn = 9;
  private moodT = 0;
  private quietFor = 0;
  private next = 0;
  private goldIn = 0;
  private wheelIn = 0;
  private braidIn = 0;
  private spawnCd = 0;
  private bellCd = new Map<number, number>();
  private ev: number[][] = [];
  private out: TsytHappening[] = [];
  /** Гурт шумить гучніше за одну мишу — тож кожна миша в гурті тихіша */
  readonly crowd: number;

  constructor(
    ids: string[],
    readonly twist: TsytTwist | null,
    private random: () => number,
    readonly opts: { light: boolean; map: number; night: number },
  ) {
    this.map = TSYT_MAPS[opts.map];
    this.crowd = 2 / (1 + ids.length * 0.5);
    this.mice = ids.map((id, n) => ({ id, n, b: body(46 + (n % 4) * 34 + (n >> 2) * 17, TSYT.floor), joy: { x: 0, y: 0 }, hold: false, left: false, carry: null, empty: 0, stun: 0, turbo: 0, hiccup: 0, hiccupIn: 0, stepIn: 0, rides: null, pushing: false, loud: 0, noise: 0, hurt: 0 }));
    this.litter();
    for (let i = 0; i < ids.length + 3; i++) this.addCheese(0);
    this.addCheese(1);
    this.addCheese(2);
    this.addCheese(3);
    if (twist === "cat") this.cat = { x: 1300, left: true, angry: null, goal: 600, rest: 0 };
  }

  get(id: string) {
    return this.mice.find((m) => m.id === id);
  }
  held(m: Mouse) {
    return m.carry === null ? undefined : this.cheese.find((c) => c.n === m.carry);
  }
  /** У схованку з сиром не влізти */
  nested(m: Mouse) {
    return m.carry === null && m.b.on >= 0 && this.map.nests.some(([p, x]) => p === m.b.on && Math.abs(x - m.b.x) < 32);
  }
  /** Коли він дивиться, рухатися не можна */
  get watching() {
    return this.mood === "look";
  }
  get sneezing() {
    return this.twist === "cold" ? clamp((1.6 - this.sneezeIn) / 1.6, 0, 1) : 0;
  }
  get covered() {
    return this.time < this.coverTill;
  }
  /** Слух: 0 — нічого, 1 — чує все. Хропе — ледь чує, крутиться — чує й більше */
  get ear() {
    if (this.covered) return 0;
    if (this.mood === "stir") return 1.15;
    return this.snoring ? 0.25 : 1;
  }
  get around(): Around {
    return { map: this.map, time: this.time, breath: this.breath };
  }
  level(i: number, x: number) {
    return tsytY(this.map.plats[i], x, this.breath);
  }

  // ---------- Розкласти все по кімнаті ----------

  /** Вільне місце на поверхні: не біля краю, не на купі з іншим */
  private place(gap: number, only?: (i: number) => boolean): [number, number] | null {
    const busy = (p: number, x: number) => [...this.traps.map((t) => [t.on, t.x]), ...this.pans.map((t) => [t.on, t.x]), ...this.things.bells, ...[...this.things.creaks, ...this.things.jam].map(([q, a, b]) => [q, (a + b) / 2]), ...this.map.nests, ...this.map.ropes.map(([x]) => [0, x])].some(([q, a]) => q === p && Math.abs(a - x) < gap);
    const solid = this.map.plats.map((p, i) => i).filter((i) => i !== 1 && i !== 2 && !this.map.plats[i].swing && (!only || only(i)));
    const width = (i: number) => (i ? this.map.plats[i].x1 - this.map.plats[i].x0 - 70 : 1500);
    for (let k = 0; k < 50; k++) {
      let r = this.random() * solid.reduce((s, i) => s + Math.max(0, width(i)), 0);
      const i = solid.find((q) => (r -= Math.max(0, width(q))) <= 0) ?? 0;
      const p = this.map.plats[i];
      const x = i ? p.x0 + 35 + this.random() * width(i) : 190 + this.random() * 1600;
      if (!i && x > this.map.rug[0] - 20 && x < this.map.rug[1] + 20) continue;
      if (width(i) > 0 && !busy(i, x)) return [i, Math.round(x)];
    }
    return null;
  }
  private litter() {
    const { night } = this.opts;
    const wide = (i: number) => this.map.plats[i].x1 - this.map.plats[i].x0 > 160;
    for (let i = 0; i < (this.twist === "traps" ? 8 : 1 + night); i++) {
      const p = this.place(95);
      if (p) this.traps.push({ on: p[0], x: p[1], sprung: false });
    }
    for (let i = 0; i < (this.twist === "dishes" ? 10 : 3 + night); i++) {
      const p = this.place(80, (q) => q > 0 || this.random() < 0.3);
      if (p) this.pans.push({ n: i, on: p[0], x: p[1], y: this.level(p[0], p[1]), vx: 0, vy: 0, look: Math.floor(this.random() * 3), cd: 0, by: null });
    }
    for (let i = 0; i < Math.min(3, night); i++) {
      const p = this.place(110, (q) => q === 0 || wide(q));
      if (p) this.things.bells.push(p);
    }
    for (let i = 0; i < 3 + night; i++) {
      const p = this.place(110, (q) => q === 0 || wide(q));
      if (p) this.things.creaks.push([p[0], p[1] - 34, p[1] + 34]);
    }
    for (let i = 0; i < Math.min(2, night); i++) {
      const p = this.place(110, (q) => q === 0 || wide(q));
      if (p) this.things.jam.push([p[0], p[1] - 38, p[1] + 38]);
    }
  }

  private addCheese(kind: CheeseKind) {
    const c: Cheese = { n: this.next++, kind, x: 0, y: 0, vx: 0, vy: 0, on: 0, spot: -1, held: null, by: [], thrown: null, pushers: 0, pushedAt: new Map(), rollIn: 0 };
    if (kind === 1) [c.on, c.x] = this.map.wheel;
    else if (kind === 2) [c.on, c.x] = [1, 1410];
    else if (kind === 3) [c.on, c.x, c.y] = [-3, ...this.map.braid];
    else {
      const free = this.map.spots.map((_, i) => i).filter((i) => !this.cheese.some((q) => q.spot === i && !q.held && q.on >= 0));
      if (!free.length) return false;
      c.spot = free[Math.floor(this.random() * free.length)];
      [c.on, c.x] = this.map.spots[c.spot];
    }
    if (c.on >= 0) c.y = this.level(c.on, c.x);
    this.cheese.push(c);
    return true;
  }

  private emit(type: number, x: number, y: number, v = 0) {
    this.ev.push([type, Math.round(x), Math.round(y), Math.round(v)]);
  }

  // ---------- Шум ----------

  /** Шум у точці: далеко від вуха — тихіше, на м'якому — майже нечутно */
  sound(v: number, x: number, y: number, who: string | null) {
    const far = Math.hypot(x - TSYT.ear.x, y - TSYT.ear.y);
    const k = v * clamp(1.3 - far / 1500, 0.55, 1.3) * this.crowd * (this.opts.light ? 1.35 : 1) * (1 + this.wakes * 0.15);
    const up = k * this.ear;
    if (this.mood === "sleep" || this.mood === "stir") this.alarm = Math.min(100, this.alarm + up);
    if (up > 0.5) this.quietFor = 0;
    if (v >= 1) this.emit(E.noise, x, y, up * 10);
    const m = who ? this.get(who) : null;
    if (m) {
      m.loud = Math.max(m.loud, up > 5 ? 3 : up > 1.5 ? 2 : up > 0.4 ? 1 : 0);
      m.noise += up;
      if (up > 0) this.out.push({ kind: "noise", who: m.id, v: up });
    }
    return up;
  }
  /** Що під лапами: килим і подушки глушать, скрипуча дошка навпаки */
  private under(on: number, x: number) {
    if (on < 0) return { soft: 1, creak: false, jam: false };
    const inside = (list: number[][]) => list.some(([p, a, b]) => p === on && x > a && x < b);
    const soft = this.map.plats[on].soft || (on === 0 && x > this.map.rug[0] && x < this.map.rug[1]) || inside(this.things.jam);
    return { soft: soft ? 0.12 : 1, creak: inside(this.things.creaks), jam: inside(this.things.jam) };
  }

  // ---------- Кнопки ----------

  jump(m: Mouse, on: boolean) {
    m.hold = on;
    if (!on || m.stun > 0) return;
    m.b.buffer = 0.13;
    if (this.mood !== "look") return;
    // Стрибок під поглядом — теж рух
    this.spot(m);
  }
  toss(m: Mouse) {
    const c = this.held(m);
    if (!c || m.stun > 0) return;
    this.release(m, c);
    c.vx = m.joy.x * 420 + m.b.vx * 0.3;
    c.vy = Math.hypot(m.joy.x, m.joy.y) > 0.25 ? -430 + Math.min(0, m.joy.y) * 260 : -90;
    c.thrown = { id: m.id, till: this.time + 0.6 };
    m.empty = 0.8;
    this.emit(E.throw, m.b.x, m.b.y);
    if (this.mood === "look") this.spot(m);
  }
  private release(m: Mouse, c: Cheese) {
    m.carry = null;
    c.held = null;
    c.on = -1;
    c.x = m.b.x;
    c.y = m.b.y - TSYT.mh;
    c.vx = c.vy = 0;
    c.spot = -1;
  }
  private drop(m: Mouse, wait: number) {
    m.empty = Math.max(m.empty, wait);
    const c = this.held(m);
    if (!c) return;
    this.release(m, c);
    c.vy = -160;
    c.vx = m.b.vx * 0.3;
    this.emit(E.drop, m.b.x, m.b.y, c.kind);
  }
  /** Помітив: щиглик, сир падає, миша — в нору */
  private flick(m: Mouse) {
    this.emit(E.caught, m.b.x, m.b.y, m.n);
    this.drop(m, 1);
    Object.assign(m.b, body(50 + this.random() * 90, TSYT.floor));
    m.stun = TSYT.stun;
    m.hurt = 1;
  }
  private spot(m: Mouse) {
    if (m.stun > 0 || this.nested(m)) return;
    this.flick(m);
    this.out.push({ kind: "caught", who: m.id });
  }

  private set(mood: TsytMood) {
    this.mood = mood;
    this.moodT = 0;
  }

  step(dt: number): TsytHappening[] {
    this.time += dt;
    this.moodT += dt;
    this.out = [];
    this.sleepStep(dt);
    this.moveMice(dt);
    this.moveCheese(dt);
    this.movePans(dt);
    this.pendulum();
    this.moveCat(dt);
    this.troubleStep(dt);
    this.takeAndBring();
    this.refill(dt);
    return this.out;
  }

  private sleepStep(dt: number) {
    this.quietFor += dt;
    const open = this.mood === "wake" || this.mood === "look" || this.mood === "up";
    this.eyes = clamp(this.eyes + (open ? dt * 1.1 : -dt * 2), 0, 1);
    // Хропіння: гучно, пауза, гучно… Довжина щоразу інша
    this.snoreT += dt;
    if (this.snoreT >= this.snoreFor) {
      this.snoreT = 0;
      this.snoring = !this.snoring;
      this.snoreFor = this.snoring ? 2.4 + this.random() * 1.8 : 1.7 + this.random() * 1.9;
      if (this.mood === "sleep" && this.snoring) {
        this.emit(E.snore, TSYT.nose.x, TSYT.nose.y, this.snoreFor * 100);
        this.out.push({ kind: "snoring" });
      }
    }
    const k = this.snoreT / this.snoreFor;
    const goal = this.mood === "sleep" ? (this.snoring ? -Math.cos(k * Math.PI * 2) : -1) : -0.4;
    this.breath += (goal - this.breath) * Math.min(1, dt * 9);

    switch (this.mood) {
      case "sleep":
      case "stir": {
        // Лоскоче: на пузі довго не посидиш
        if (!this.covered)
          for (const m of this.mice) {
            if (m.b.on !== 1) continue;
            this.alarm += LOUD.tickle * this.crowd * dt;
            this.quietFor = 0;
          }
        if (this.quietFor > 0.6) this.alarm -= (this.opts.light ? 3.2 : 4.2) * dt;
        this.alarm = clamp(this.alarm, 0, 100);
        if (this.alarm >= 100) {
          this.wakes++;
          if (this.wakes >= TSYT.wakes) {
            this.set("up");
            this.emit(E.up, 0, 0);
            this.out.push({ kind: "up" });
          } else {
            this.set("wake");
            this.emit(E.wake, 0, 0, this.wakes);
            this.out.push({ kind: "wake" });
          }
        } else if (this.mood === "sleep" ? this.alarm > 52 : this.alarm < 30) {
          this.set(this.mood === "sleep" ? "stir" : "sleep");
          if (this.mood === "sleep") {
            this.snoring = false;
            this.snoreT = 0;
            this.snoreFor = 0.8;
          }
        }
        break;
      }
      case "wake":
        if (this.moodT >= TSYT.wakeTime) {
          this.set("look");
          this.emit(E.look, 0, 0);
        }
        break;
      case "look":
        for (const m of this.mice) {
          const wants = Math.hypot(m.joy.x, m.joy.y) > 0.15;
          const p = m.b.on >= 0 ? this.map.plats[m.b.on] : null;
          const moves = m.b.on === -2 ? Math.abs(m.b.vy) > TSYT.seen : Math.abs(m.b.vx) > TSYT.seen || !p;
          if (wants && moves) this.spot(m);
        }
        if (this.moodT >= TSYT.lookTime) {
          this.set("stir");
          this.alarm = 38;
          this.emit(E.sleep, 0, 0);
          this.out.push({ kind: "sleep" });
        }
        break;
      case "up":
        break;
    }
    if (this.twist === "cold" && (this.mood === "sleep" || this.mood === "stir")) this.cold(dt);
  }

  private cold(dt: number) {
    this.sneezeIn -= dt;
    if (this.sneezeIn > 0) return;
    this.sneezeIn = 13 + this.random() * 6;
    this.emit(E.sneeze, TSYT.nose.x, TSYT.nose.y);
    this.coverTill = Math.max(this.coverTill, this.time + 1.2);
    for (const m of this.mice) {
      if (this.nested(m) || m.b.on === -2) continue;
      const dx = m.b.x - TSYT.nose.x;
      const d = Math.hypot(dx, m.b.y - TSYT.nose.y);
      const k = clamp(1.3 - d / 1000, 0.2, 1);
      m.b.on = -1;
      m.b.vx = Math.sign(dx || -1) * 760 * k;
      m.b.vy = -430 * k;
      m.b.cut = true;
      if (k > 0.45) this.drop(m, 0.7);
    }
  }

  private feel(m: Mouse, jam: boolean): Feel {
    return { carry: m.carry !== null, speed: (m.carry !== null ? 0.8 : 1) * (m.turbo > 0 ? 1.3 : 1) * (jam ? 0.36 : 1), jump: jam ? 0.72 : 1, slick: this.twist === "soap" };
  }

  private moveMice(dt: number) {
    const a = this.around;
    for (const m of this.mice) {
      for (const k of ["empty", "stun", "turbo", "hurt", "loud"] as const) m[k] = Math.max(0, m[k] - dt * (k === "loud" ? 2.4 : 1));
      const b = m.b;
      const still = m.stun > 0 || this.mood === "up";
      const joy = still ? { x: 0, y: 0 } : m.joy;
      const u = this.under(b.on, b.x);
      const was = b.on;
      const wasX = b.x;
      m.pushing = false;

      // На чиїйсь голові: їде разом, стрибає з неї
      if (m.rides) {
        const o = m.rides;
        const ok = o.b.on >= 0 && !this.held(o) && Math.abs(o.b.x - b.x) < 24 && this.mice.includes(o);
        if (o.b.on === -1 && o.b.vy < -200 && Math.abs(o.b.x - b.x) < 30) {
          // Підкинули
          m.rides = null;
          b.on = -1;
          b.vy = -TSYT.jump * 1.06;
          b.cut = true;
          this.emit(E.boing, b.x, b.y);
        } else if (!ok || b.buffer > 0) {
          m.rides = null;
          b.on = -1;
          b.coyote = 0.1;
          b.vy = 0;
        } else {
          b.x += o.b.vx * dt + joy.x * 90 * dt;
          b.y = o.b.y - TSYT.mh + 4;
          b.glide = TSYT.glideTime;
          continue;
        }
      }

      const vy = b.vy;
      const hit = moveBody(b, { x: joy.x, y: joy.y, hold: m.hold && !still }, a, this.feel(m, u.jam), dt);
      if (vy >= 0 && b.vy < -300 && was !== -1) {
        this.emit(E.jump, b.x, b.y);
        this.out.push({ kind: "jump", who: m.id });
      }
      if (Math.abs(b.vx) > 20) m.left = b.vx < 0;
      if (hit !== null) this.land(m, hit);
      else if (b.on === -1 && b.vy > 0) this.ontoHead(m);

      // Крок: навшпиньки не чути, хіба дошка скрипить
      if (b.on >= 0) {
        const v = Math.abs(b.vx) / (TSYT.speed * (m.turbo > 0 ? 1.3 : 1));
        m.stepIn -= dt;
        if (v > TSYT.tiptoe + 0.06 && m.stepIn <= 0) {
          m.stepIn = 0.27;
          if (u.creak) {
            this.emit(E.creak, b.x, b.y);
            this.sound(LOUD.creak, b.x, b.y, m.id);
          } else this.sound(LOUD.step * u.soft, b.x, b.y, m.id);
        }
      }
      this.trip(m, wasX);
    }
    // Гикавка: підкидає сама, лікується переляком
    for (const m of this.mice) {
      if (m.hiccup <= 0) continue;
      m.hiccup = Math.max(0, m.hiccup - dt);
      m.hiccupIn -= dt;
      if (m.hiccupIn > 0 || this.mood === "wake" || this.watching) continue;
      m.hiccupIn = 1.9;
      this.emit(E.hiccup, m.b.x, m.b.y, m.n);
      this.sound(LOUD.hic, m.b.x, m.b.y, m.id);
      if (m.b.on >= 0) {
        m.b.on = -1;
        m.b.vy = -330;
        m.b.cut = true;
      }
    }
  }

  private land(m: Mouse, hit: number) {
    const b = m.b;
    const u = this.under(b.on, b.x);
    if (u.jam) this.emit(E.splat, b.x, b.y);
    if (u.creak) {
      this.emit(E.creak, b.x, b.y);
      this.sound(LOUD.creak, b.x, b.y, m.id);
    }
    if (hit < 300) return;
    const v = ((hit - 300) / 425) * LOUD.thud * (u.soft < 1 ? 0.2 : 1);
    this.emit(E.thud, b.x, b.y, clamp(hit / 10, 0, 130));
    this.sound(v, b.x, b.y, m.id);
  }

  /** Стати комусь на голову */
  private ontoHead(m: Mouse) {
    const b = m.b;
    for (const o of this.mice) {
      if (o === m || o.b.on < 0 || o.stun > 0 || o.carry !== null || o.rides === m || Math.abs(o.b.x - b.x) > 24) continue;
      const top = o.b.y - TSYT.mh + 4;
      if (b.y < top - 2 || b.y > top + 22) continue;
      m.rides = o;
      b.y = top;
      b.vx = b.vy = 0;
      this.emit(E.boing, b.x, b.y);
      return;
    }
  }

  /** Мишоловки, нитки, посуд */
  private trip(m: Mouse, wasX: number) {
    const b = m.b;
    if (m.stun > 0 || b.on === -2) return;
    const low = (on: number, x: number, h: number) => {
      const y = this.level(on, x);
      return b.y <= y + 4 && b.y > y - h;
    };
    for (const t of this.traps) {
      if (t.sprung || Math.abs(t.x - b.x) > 24 || !low(t.on, t.x, 12)) continue;
      this.snap(t, m.id);
      this.drop(m, 0.8);
      m.stun = TSYT.stun;
      m.hurt = 1;
      b.vx = 0;
      this.out.push({ kind: "trap", who: m.id });
    }
    this.things.bells.forEach(([on, x], i) => {
      const crossed = Math.abs(b.x - x) < 10 || (wasX - x) * (b.x - x) < 0;
      if (crossed && low(on, x, TSYT_BELL)) this.ring(i, m.id);
    });
    for (const p of this.pans) {
      if (p.on < 0 || Math.abs(p.x - b.x) > 40 || !low(p.on, p.x, 26)) continue;
      const side = p.x >= b.x ? 1 : -1;
      const v = Math.abs(b.vx);
      const toward = b.vx * side > 0;
      if (!toward) continue;
      // Навшпиньки посуд тихенько сунеться, з розгону — летить і дзвенить
      if (v > TSYT.speed * (TSYT.tiptoe + 0.08) && this.time > p.cd) {
        p.cd = this.time + 0.9;
        p.vx = side * (150 + v * 0.7);
        p.by = m.id;
        this.emit(E.clang, p.x, p.y, p.look);
        this.sound(LOUD.clang, p.x, p.y, m.id);
        this.out.push({ kind: "clang", who: m.id });
        b.vx *= 0.35;
      } else {
        p.vx = side * v * 0.75;
        p.by = m.id;
        b.vx *= 0.75;
      }
      if (b.on >= 0) b.x = p.x - side * 40;
    }
  }
  private snap(t: Trap, who: string | null) {
    t.sprung = true;
    const y = this.level(t.on, t.x);
    this.emit(E.snap, t.x, y);
    this.sound(LOUD.snap, t.x, y, who);
  }
  private ring(i: number, who: string | null) {
    if ((this.bellCd.get(i) ?? 0) > this.time) return;
    this.bellCd.set(i, this.time + 1.4);
    const [on, x] = this.things.bells[i];
    const y = this.level(on, x);
    this.emit(E.bell, x, y - TSYT_BELL, i);
    this.sound(LOUD.bell, x, y, who);
  }

  /** Те, що падає: на яку поверхню сіло за цей крок */
  private fall(o: { x: number; y: number; vx: number; vy: number; on: number }, dt: number): number | null {
    const from = o.y;
    o.vy = Math.min(1200, o.vy + TSYT.gravity * dt);
    o.x = clamp(o.x + o.vx * dt, 24, TSYT.w - 24);
    o.y += o.vy * dt;
    if (o.vy < 0) return null;
    for (let i = this.map.plats.length - 1; i >= 0; i--) {
      const q = platAt(this.map.plats[i], this.around, o.x);
      if (o.x < q.x0 || o.x > q.x1 || from > q.y + 5 || o.y < q.y) continue;
      const hit = o.vy;
      o.on = i;
      o.y = q.y;
      o.vy = 0;
      return hit;
    }
    return null;
  }
  /** Їде поверхнею; за краєм падає */
  private slide(o: { x: number; y: number; vx: number; vy: number; on: number }, dt: number) {
    const p = this.map.plats[o.on];
    if (p.swing) o.x += platAt(p, this.around, 0).x0 - platAt(p, { ...this.around, time: this.time - dt }, 0).x0;
    o.x = clamp(o.x + o.vx * dt, 24, TSYT.w - 24);
    const q = platAt(p, this.around, o.x);
    if (o.x < q.x0 || o.x > q.x1) o.on = -1;
    else o.y = q.y;
  }

  private moveCheese(dt: number) {
    for (const c of this.cheese) {
      c.pushers = 0;
      if (c.held || c.on === -3) continue;
      if (c.kind === 1) this.push(c, dt);
      if (c.on >= 0) {
        this.slide(c, dt);
        if (c.kind !== 1) c.vx *= Math.max(0, 1 - 9 * dt);
        continue;
      }
      const hit = this.fall(c, dt);
      if (hit === null) continue;
      const soft = this.under(c.on, c.x).soft;
      const who = c.by[c.by.length - 1] ?? null;
      if (c.kind === 1) {
        c.vx *= 0.5;
        if (hit > 150) {
          this.emit(E.thud, c.x, c.y, 130);
          this.sound(LOUD.wheel * clamp(hit / 800, 0.2, 1) * (soft < 1 ? 0.12 : 1), c.x, c.y, who);
        }
      } else if (hit > 260) this.sound(LOUD.drop * (soft < 1 ? 0.2 : 1), c.x, c.y, who);
      for (const t of this.traps) if (!t.sprung && t.on === c.on && Math.abs(t.x - c.x) < 34) this.snap(t, who);
    }
  }

  private push(c: Cheese, dt: number) {
    let dir = 0;
    const team: Mouse[] = [];
    if (c.on >= 0)
      for (const m of this.mice) {
        const side = m.b.x < c.x ? 1 : -1;
        const d = Math.abs(m.b.x - c.x);
        if (m.stun > 0 || m.carry !== null || m.b.on !== c.on || d > TSYT.wheelR + 24 || m.joy.x * side < 0.2) continue;
        team.push(m);
        dir += m.joy.x;
        m.pushing = true;
        c.pushedAt.set(m.id, this.time);
        c.by = [...c.by.filter((id) => id !== m.id), m.id];
      }
    c.pushers = team.length;
    if (team.length) {
      const v = (dir / team.length) * TSYT.speed * TSYT_ROLL[Math.min(4, team.length)];
      c.vx += (v - c.vx) * Math.min(1, 6 * dt);
      c.rollIn -= dt;
      if (Math.abs(c.vx) > TSYT.speed * 0.5 && c.rollIn <= 0) {
        c.rollIn = 0.3;
        this.sound(LOUD.roll * 2 * this.under(c.on, c.x).soft, c.x, c.y, team[0].id);
      }
    } else c.vx *= Math.max(0, 1 - 1.6 * dt);
    if (c.on < 0) return;
    // Голова сиру — перепона: крізь неї не пройти, лише перестрибнути
    for (const m of this.mice) {
      if (m.b.on !== c.on || Math.abs(m.b.x - c.x) > TSYT.wheelR + 14) continue;
      const side = m.b.x < c.x ? -1 : 1;
      m.b.x = clamp(c.x + side * (TSYT.wheelR + 14), 22, TSYT.w - 22);
      if (m.b.vx * side < 0) m.b.vx = Math.abs(c.vx) > 5 && c.vx * side < 0 ? c.vx : 0;
    }
    const who = c.by[c.by.length - 1] ?? null;
    if (Math.abs(c.vx) < 4) return;
    for (const t of this.traps) if (!t.sprung && t.on === c.on && Math.abs(t.x - c.x) < 28) this.snap(t, who);
    this.things.bells.forEach(([on, x], i) => on === c.on && Math.abs(x - c.x) < 34 && this.ring(i, who));
    for (const p of this.pans)
      if (p.on === c.on && Math.abs(p.x - c.x) < TSYT.wheelR + 32 && (p.x - c.x) * c.vx > 0) {
        p.vx = c.vx * 1.6;
        if (this.time < p.cd) continue;
        p.cd = this.time + 1.2;
        this.emit(E.clang, p.x, p.y, p.look);
        this.sound(LOUD.clang * 0.6, p.x, p.y, who);
      }
  }

  private movePans(dt: number) {
    for (const p of this.pans) {
      if (p.on >= 0) {
        this.slide(p, dt);
        p.vx *= Math.max(0, 1 - 5 * dt);
        continue;
      }
      const hit = this.fall(p, dt);
      if (hit === null || hit < 120) continue;
      const soft = this.under(p.on, p.x).soft < 1;
      p.vx *= 0.4;
      p.cd = this.time + 0.5;
      this.emit(E.clang, p.x, p.y, p.look);
      this.sound(LOUD.fall * (soft ? 0.25 : 1), p.x, p.y, p.by);
      // Каструля на голову
      for (const m of this.mice)
        if (m.stun <= 0 && Math.abs(m.b.x - p.x) < 30 && Math.abs(m.b.y - p.y) < 30 && m.id !== p.by) {
          this.drop(m, 0.6);
          m.stun = 1.4;
          m.hurt = 1;
        }
    }
  }

  bob() {
    const { x, y, len } = this.map.clock;
    const a = tsytPendulum(this.time);
    return { x: x + Math.sin(a) * len, y: y + Math.cos(a) * len, dir: Math.sign(Math.cos((this.time * Math.PI * 2) / 2.7)) || 1 };
  }
  private pendulum() {
    const q = this.bob();
    for (const m of this.mice) {
      if (m.hurt > 0.4 || m.stun > 0 || Math.hypot(m.b.x - q.x, m.b.y - TSYT.mh / 2 - q.y) > 46) continue;
      m.hurt = 1.2;
      m.rides = null;
      m.b.on = -1;
      m.b.vx = q.dir * 430;
      m.b.vy = -240;
      m.b.cut = true;
      this.drop(m, 0.8);
      this.emit(E.pendulum, q.x, q.y, m.n);
      this.sound(LOUD.knock, q.x, q.y, m.id);
    }
  }

  private moveCat(dt: number) {
    const c = this.cat;
    if (!c) return;
    // Як велетень прокинувся, кіт теж удає меблі
    if (this.watching || this.mood === "wake") return;
    c.rest = Math.max(0, c.rest - dt);
    const seen = this.mice
      .filter((m) => m.stun <= 0 && !this.nested(m) && m.b.x > 170 && m.b.y > TSYT.floor - 90 && Math.abs(m.b.vx) > 60 && Math.abs(m.b.x - c.x) < 330)
      .sort((p, q) => Math.abs(p.b.x - c.x) - Math.abs(q.b.x - c.x))[0];
    if (c.rest <= 0) {
      if (c.angry && !seen) {
        c.rest = 1;
        c.goal = c.x < TSYT.w / 2 ? 1500 : 420;
      }
      c.angry = seen?.id ?? null;
    }
    const m = c.angry ? this.get(c.angry) : null;
    const goal = m ? m.b.x : c.goal;
    const d = goal - c.x;
    if (Math.abs(d) > 6 && c.rest <= 0) {
      c.x += Math.sign(d) * (m ? 235 : 95) * dt;
      c.left = d < 0;
    }
    c.x = clamp(c.x, 230, TSYT.w - 80);
    if (m && Math.abs(m.b.x - c.x) < 46 && m.b.y > TSYT.floor - 60) {
      this.emit(E.cat, m.b.x, m.b.y, m.n);
      this.flick(m);
      this.out.push({ kind: "cat", who: m.id });
      c.angry = null;
      c.rest = 3;
    } else if (!m && Math.abs(d) < 30) c.goal = 300 + this.random() * (TSYT.w - 440);
  }

  // ---------- Лихо ----------

  /** Почати лихо; false — зараз не вийде */
  begin(kind: TsytTroubleKind): string | true | false {
    if (this.trouble) return false;
    const base = { who: null, on: -1, landed: false };
    if (kind === "fly") this.trouble = { ...base, kind, x: 200, y: 160, left: TSYT.fly + 4, total: TSYT.fly };
    else if (kind === "alarm") {
      const far = this.map.spots.filter(([p]) => p > 2 && !this.map.plats[p].swing);
      const [on, x] = far[Math.floor(this.random() * far.length)];
      const p = this.map.plats[on];
      const at = clamp(x + 34, p.x0 + 20, p.x1 - 20);
      this.trouble = { ...base, kind, on, x: at, y: p.y, left: TSYT.alarmClock, total: TSYT.alarmClock };
    } else {
      const lonely = this.mice.filter((m) => m.stun <= 0 && this.mice.every((o) => o === m || Math.hypot(o.b.x - m.b.x, o.b.y - m.b.y) > 200));
      const m = lonely[Math.floor(this.random() * lonely.length)];
      if (!m) return false;
      m.hiccup = TSYT.hiccup;
      m.hiccupIn = 0.7;
      this.trouble = { ...base, kind, who: m.id, x: m.b.x, y: m.b.y, left: TSYT.hiccup, total: TSYT.hiccup };
      return m.id;
    }
    return true;
  }
  private save(who: Mouse) {
    const t = this.trouble!;
    this.emit(E.saved, who.b.x, who.b.y, who.n);
    who.turbo = TSYT.turbo;
    this.out.push({ kind: "saved", trouble: t.kind, who: who.id });
    this.trouble = null;
  }
  private troubleStep(dt: number) {
    const t = this.trouble;
    if (!t || this.mood === "wake" || this.watching || this.mood === "up") return;
    t.left -= dt;
    const near = (x: number, y: number, r: number) => this.mice.filter((m) => m.stun <= 0 && Math.hypot(m.b.x - x, m.b.y - 30 - y) < r).sort((p, q) => Math.hypot(p.b.x - x, p.b.y - y) - Math.hypot(q.b.x - x, q.b.y - y))[0];
    if (t.kind === "fly") {
      if (!t.landed) {
        // Летить до носа, петляючи
        const k = clamp(1 - (t.left - TSYT.fly) / 4, 0, 1);
        t.x = 200 + (TSYT.nose.x - 200) * k + Math.sin(this.time * 4) * 60 * (1 - k);
        t.y = 160 + (TSYT.nose.y - 30 - 160) * k + Math.cos(this.time * 5.3) * 50 * (1 - k);
        t.landed = k >= 1;
      } else {
        this.alarm += LOUD.fly * dt;
        this.quietFor = 0;
        const m = near(TSYT.nose.x, TSYT.nose.y - 30, 165);
        if (m) return this.save(m);
      }
    } else if (t.kind === "alarm") {
      const m = near(t.x, t.y - 26, 52);
      if (m) return this.save(m);
    } else {
      const m = this.get(t.who!)!;
      t.x = m.b.x;
      t.y = m.b.y;
      const o = this.mice.find((q) => q !== m && q.stun <= 0 && Math.hypot(q.b.x - m.b.x, q.b.y - m.b.y) < 48);
      if (o && m.hiccup < TSYT.hiccup - 0.8) {
        m.hiccup = 0;
        m.turbo = TSYT.turbo;
        return this.save(o);
      }
    }
    if (t.left > 0) return;
    if (t.kind === "alarm") {
      this.emit(E.ring, t.x, t.y);
      if (this.mood === "sleep" || this.mood === "stir") this.alarm = Math.min(100, this.alarm + LOUD.alarm);
      this.quietFor = 0;
    }
    this.out.push({ kind: "failed", trouble: t.kind, who: t.who ?? undefined });
    this.trouble = null;
  }

  // ---------- Сир ----------

  private takeAndBring() {
    for (const m of this.mice) {
      if (m.stun > 0) continue;
      if (m.carry === null && m.empty <= 0 && !m.rides?.pushing) {
        const c = this.cheese.find((q) => q.kind !== 1 && !q.held && !(q.thrown && q.thrown.id === m.id && q.thrown.till > this.time) && Math.abs(q.x - m.b.x) < 40 && Math.abs(q.y - 14 - (m.b.y - 34)) < 46);
        // На голові в товариша: сир стелею не беремо
        if (c && !this.mice.some((o) => o.rides === m)) {
          if (c.on === -1 && c.thrown && c.thrown.id !== m.id) {
            this.emit(E.catch, c.x, c.y);
            this.out.push({ kind: "pass", from: c.thrown.id, to: m.id });
          } else this.emit(E.grab, c.x, c.y, c.kind);
          m.carry = c.n;
          c.held = m.id;
          c.on = 0;
          c.thrown = null;
          c.by = [...c.by.filter((id) => id !== m.id), m.id];
        }
      }
      const c = this.held(m);
      if (c) {
        c.x = m.b.x;
        c.y = m.b.y - TSYT.mh - 6;
      }
    }
    for (const c of [...this.cheese]) {
      const low = c.held ? this.get(c.held)!.b.y > TSYT.floor - 8 : c.on === 0 && c.kind !== 1 ? c.by.length > 0 : c.on === 0;
      if (!low || c.x > TSYT.hole + (c.kind === 1 ? 24 : 0)) continue;
      this.cheese = this.cheese.filter((q) => q !== c);
      const by = c.kind === 1 ? c.by.filter((id) => this.time - (c.pushedAt.get(id) ?? -99) < 9) : c.by.slice(-2);
      const m = c.held ? this.get(c.held) : null;
      if (m) {
        m.carry = null;
        m.empty = 0.3;
      }
      this.emit(E.home, TSYT.hole, TSYT.floor - 60, TSYT_CHEESE[c.kind].value);
      this.out.push({ kind: "home", cheese: c, by: by.length ? by : c.by.slice(-1) });
      if (c.kind === 1) this.wheelIn = 14;
      if (c.kind === 2) this.goldIn = 26;
      if (c.kind === 3) this.braidIn = 30;
    }
  }

  private refill(dt: number) {
    this.spawnCd -= dt;
    if (this.goldIn > 0 && (this.goldIn -= dt) <= 0) this.addCheese(2);
    if (this.wheelIn > 0 && (this.wheelIn -= dt) <= 0) this.addCheese(1);
    if (this.braidIn > 0 && (this.braidIn -= dt) <= 0) this.addCheese(3);
    if (this.spawnCd > 0 || this.cheese.filter((c) => c.kind === 0).length >= this.mice.length + 3) return;
    this.addCheese(0);
    this.spawnCd = 2.5;
  }

  frame(t: number, r: number): TsytFrame {
    const F = TSYT_FLAG;
    const q = this.trouble;
    const f: TsytFrame = {
      t: Math.round(t),
      r,
      w: Math.round(this.time * 1000),
      m: this.mice.map((m) => {
        const v = Math.abs(m.b.vx);
        return [
          m.n,
          Math.round(m.b.x),
          Math.round(m.b.y),
          (m.left ? F.left : 0) |
            (m.b.on >= 0 && !m.rides && v > 22 ? F.walk : 0) |
            (m.stun > 0 ? F.stun : 0) |
            (this.nested(m) ? F.nest : 0) |
            (m.turbo > 0 ? F.turbo : 0) |
            (m.b.on === -1 && !m.rides ? F.air : 0) |
            (m.b.gliding ? F.glide : 0) |
            (m.b.on === -2 ? F.climb : 0) |
            (m.pushing ? F.push : 0) |
            (m.hiccup > 0 ? F.hiccup : 0) |
            (v > 22 && v < TSYT.speed * (TSYT.tiptoe + 0.06) ? F.tiptoe : 0),
          this.held(m)?.kind ?? -1,
        ];
      }),
      c: this.cheese.map((c) => [c.n, c.kind, Math.round(c.x), Math.round(c.y), c.pushers, c.held ? 1 : 0]),
      p: this.pans.map((p) => [p.n, Math.round(p.x), Math.round(p.y), p.look, p.on < 0 ? 1 : 0]),
      q: this.traps.map((p) => [Math.round(p.x), Math.round(this.level(p.on, p.x)), p.sprung ? 1 : 0]),
      k: this.cat ? [Math.round(this.cat.x), TSYT.floor, this.cat.left ? 1 : 0, this.cat.angry ? 1 : 0] : [],
      f: q?.kind === "fly" ? [Math.round(q.x), Math.round(q.y), q.landed ? 1 : 0] : [],
      l: q?.kind === "alarm" ? [Math.round(q.x), Math.round(q.y), Math.round((q.left / q.total) * 100)] : [],
      a: Math.round(this.alarm),
      h: Math.round(Math.min(1, this.ear) * 100),
      o: Math.round(this.eyes * 100),
      b: Math.round(this.breath * 100),
      z: Math.round(this.sneezing * 100),
      e: this.ev,
    };
    this.ev = [];
    return f;
  }
}
