import { TSYT, TSYT_CHEESE, TSYT_EVENT, TSYT_FLAG, TSYT_ROLL, type TsytFrame, type TsytMood, type TsytTwist } from "@vechirka/shared";

export interface Mouse {
  id: string;
  n: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  joy: { x: number; y: number };
  left: boolean;
  /** Номер сиру в лапах */
  carry: number | null;
  /** Поки не минув — сиру не бере */
  empty: number;
  dashCd: number;
  stun: number;
  turbo: number;
}
export interface Cheese {
  n: number;
  kind: 0 | 1 | 2;
  x: number;
  y: number;
  by: string[];
}
export interface Pan {
  n: number;
  x: number;
  y: number;
  look: number;
  cd: number;
}

export type TsytHappening =
  | { kind: "home"; cheese: Cheese; by: string[] }
  | { kind: "clang"; who: string }
  | { kind: "wake" }
  | { kind: "caught"; who: string }
  | { kind: "cat"; who: string }
  | { kind: "sleep" }
  | { kind: "up" };

const { w: W, h: H, r: R } = TSYT;
/** Відстань на підлозі: глибина сплюснута */
export const far = (ax: number, ay: number, bx: number, by: number) => Math.hypot(ax - bx, (ay - by) / TSYT.flat);
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

export class TsytWorld {
  time = 0;
  mice: Mouse[];
  cheese: Cheese[] = [];
  pans: Pan[] = [];
  cat: { x: number; y: number; left: boolean; angry: string | null; goal: { x: number; y: number }; rest: number } | null = null;
  mood: TsytMood = "sleep";
  /** Тривога 0…100 */
  alarm = 0;
  wakes = 0;
  /** Шум у кімнаті: 0 — тиша, 1 — «СИР!» */
  noise = 0;
  eyes = 0;
  /** Застуда: коли наступне «апчхи» */
  private sneezeIn = 9;
  private moodT = 0;
  private quietFor = 0;
  private grabCd = 0;
  private lookExtra = 0;
  private next = 0;
  private goldIn = 0;
  private spawnCd = 0;
  private ev: number[][] = [];

  constructor(
    ids: string[],
    readonly twist: TsytTwist | null,
    private random: () => number,
    /** Без мікрофона самі миші шумлять дужче */
    public opts: { hear: number; deaf: boolean; light: boolean },
  ) {
    this.mice = ids.map((id, n) => ({ id, n, x: 150 + (n % 4) * 58, y: 120 + Math.floor(n / 4) * 120 + (n % 2) * 34, vx: 0, vy: 0, joy: { x: 0, y: 0 }, left: false, carry: null, empty: 0, dashCd: 0, stun: 0, turbo: 0 }));
    const many = twist === "dishes" ? TSYT.pansMore : TSYT.pans;
    for (let i = 0; i < many; i++) {
      const p = this.spot(330, W - 60, 130);
      this.pans.push({ n: i, ...p, look: Math.floor(random() * 3), cd: 0 });
    }
    for (let i = 0; i < ids.length + 3; i++) this.addCheese(0);
    for (let i = 0; i < (ids.length > 4 ? 2 : 1); i++) this.addCheese(1);
    this.addCheese(2);
    if (twist === "cat") this.cat = { x: 1300, y: 300, left: true, angry: null, goal: { x: 500, y: 400 }, rest: 0 };
  }

  get(id: string) {
    return this.mice.find((m) => m.id === id);
  }
  held(m: Mouse) {
    return m.carry === null ? undefined : this.cheese.find((c) => c.n === m.carry);
  }
  nested(m: Mouse) {
    return m.carry === null && TSYT.nests.some((q) => far(q.x, q.y, m.x, m.y) < TSYT.nestR * 0.7);
  }
  speedOf(m: Mouse) {
    return Math.hypot(m.vx, m.vy);
  }
  /** Коли він дивиться, рухатися не можна */
  get watching() {
    return this.mood === "look";
  }
  get sneezing() {
    return this.twist === "cold" ? clamp((1.5 - this.sneezeIn) / 1.5, 0, 1) : 0;
  }

  /** Вільне місце на підлозі */
  private spot(x0: number, x1: number, gap: number) {
    let p = { x: 0, y: 0 };
    for (let i = 0; i < 60; i++) {
      p = { x: x0 + this.random() * (x1 - x0), y: 60 + this.random() * (H - 110) };
      if (p.x > TSYT.bed.x0 - 40 && p.y < TSYT.bed.y1 + 50) continue;
      const k = i < 40 ? gap : gap / 2;
      if (TSYT.nests.some((q) => far(q.x, q.y, p.x, p.y) < TSYT.nestR + 60)) continue;
      if (this.pans.some((q) => far(q.x, q.y, p.x, p.y) < k) || this.cheese.some((q) => far(q.x, q.y, p.x, p.y) < k)) continue;
      return p;
    }
    return p;
  }

  private addCheese(kind: 0 | 1 | 2) {
    // Золотий — просто під носом у велетня, голови сиру — далеко від нори
    const p = kind === 2 ? { x: TSYT.breath.x + 20, y: TSYT.bed.y1 + 62 } : kind === 1 ? this.spot(1080, W - 90, 120) : this.spot(420, W - 70, 105);
    this.cheese.push({ n: this.next++, kind, ...p, by: [] });
  }

  private emit(type: number, x: number, y: number, v = 0) {
    this.ev.push([type, Math.round(x), Math.round(y), v]);
  }

  /** Кнопка: з сиром — покласти, без сиру — ривок (тупіт чутно) */
  press(m: Mouse) {
    if (m.stun > 0) return;
    if (m.carry !== null) return this.drop(m, 0.9);
    if (m.dashCd > 0) return;
    const j = Math.hypot(m.joy.x, m.joy.y);
    const [x, y] = j > 0.1 ? [m.joy.x / j, m.joy.y / j] : [m.left ? -1 : 1, 0];
    m.vx = x * TSYT.dash;
    m.vy = y * TSYT.dash;
    m.dashCd = TSYT.dashCooldown;
    this.scare(2.5);
    this.emit(TSYT_EVENT.dash, m.x, m.y);
  }

  private drop(m: Mouse, wait: number) {
    const c = this.held(m);
    m.carry = null;
    m.empty = wait;
    if (!c) return;
    c.by = c.by.filter((id) => id !== m.id);
    if (c.kind !== 1) {
      c.x = clamp(m.x, 60, W - 40);
      c.y = clamp(m.y, 40, H - 20);
    }
    this.emit(TSYT_EVENT.drop, m.x, m.y, c.kind);
  }

  /** Шум самої гри: посуд, тупіт */
  scare(v: number) {
    if (this.mood === "sleep" || this.mood === "stir") this.alarm = Math.min(100, this.alarm + v * (this.opts.deaf ? 2 : 1) * (this.opts.light ? 1.3 : 1));
  }

  /** Хто попався: сир падає, миша летить до нори й трохи приходить до тями */
  private flick(m: Mouse) {
    this.emit(TSYT_EVENT.caught, m.x, m.y, m.n);
    this.drop(m, 1);
    m.x = 150 + this.random() * 120;
    m.y = 130 + this.random() * 200;
    m.vx = m.vy = 0;
    m.stun = TSYT.stun;
  }

  private set(mood: TsytMood) {
    this.mood = mood;
    this.moodT = 0;
  }

  step(dt: number): TsytHappening[] {
    this.time += dt;
    this.moodT += dt;
    const out: TsytHappening[] = [];
    this.sleepStep(dt, out);
    this.moveMice(dt, out);
    this.moveWheels(dt);
    this.moveCat(dt, out);
    this.takeAndBring(out);
    this.refill(dt);
    return out;
  }

  private sleepStep(dt: number, out: TsytHappening[]) {
    const over = this.noise - this.opts.hear;
    this.quietFor = over > 0 ? 0 : this.quietFor + dt;
    const open = this.mood === "wake" || this.mood === "look" || this.mood === "up";
    this.eyes = clamp(this.eyes + (open ? dt * 1.1 : -dt * 2), 0, 1);
    switch (this.mood) {
      case "sleep":
      case "stir": {
        if (over > 0) this.alarm += (13 + Math.min(0.8, over) * 72) * (this.opts.light ? 1.35 : 1) * dt;
        else if (this.quietFor > 0.7) this.alarm -= (this.opts.light ? 5 : 7.5) * dt;
        if (this.opts.deaf) for (const m of this.mice) if (this.speedOf(m) > TSYT.speed * 0.72 && m.turbo <= 0) this.alarm += (9 / Math.max(2, this.mice.length)) * dt;
        this.alarm = clamp(this.alarm, 0, 100);
        if (this.alarm >= 100) {
          this.wakes++;
          if (this.wakes >= TSYT.wakes) {
            this.set("up");
            this.emit(TSYT_EVENT.up, 0, 0);
            out.push({ kind: "up" });
          } else {
            this.set("wake");
            this.lookExtra = 0;
            this.emit(TSYT_EVENT.wake, 0, 0, this.wakes);
            out.push({ kind: "wake" });
          }
        } else if (this.mood === "sleep" ? this.alarm > 45 : this.alarm < 32) this.set(this.mood === "sleep" ? "stir" : "sleep");
        break;
      }
      case "wake":
        if (this.moodT >= TSYT.wakeTime) {
          this.set("look");
          this.grabCd = 0.8;
          this.emit(TSYT_EVENT.look, 0, 0);
        }
        break;
      case "look": {
        // Сміх під час погляду: він дивиться довше й хапає найближчого
        this.grabCd -= dt;
        if (over > 0) {
          this.lookExtra = Math.min(4, this.lookExtra + dt);
          if (this.grabCd <= 0) {
            const near = this.mice.filter((m) => m.stun <= 0 && !this.nested(m)).sort((a, b) => far(a.x, a.y, TSYT.breath.x, 60) - far(b.x, b.y, TSYT.breath.x, 60))[0];
            if (near) {
              this.flick(near);
              out.push({ kind: "caught", who: near.id });
              this.grabCd = 1.5;
            }
          }
        }
        for (const m of this.mice)
          if (m.stun <= 0 && !this.nested(m) && Math.hypot(m.joy.x, m.joy.y) > 0.15 && this.speedOf(m) > TSYT.seen) {
            this.flick(m);
            out.push({ kind: "caught", who: m.id });
          }
        if (this.moodT >= TSYT.lookTime + this.lookExtra) {
          this.set("stir");
          this.alarm = 40;
          this.emit(TSYT_EVENT.sleep, 0, 0);
          out.push({ kind: "sleep" });
        }
        break;
      }
      case "up":
        break;
    }
    if (this.twist === "cold" && (this.mood === "sleep" || this.mood === "stir")) {
      this.sneezeIn -= dt;
      if (this.sneezeIn <= 0) {
        this.sneezeIn = 11 + this.random() * 5;
        this.emit(TSYT_EVENT.sneeze, TSYT.breath.x, TSYT.breath.y);
        for (const m of this.mice) {
          if (this.nested(m)) continue;
          const d = far(m.x, m.y, TSYT.breath.x, 60);
          const k = clamp(1.25 - d / 1100, 0.25, 1) * (m.carry === null ? 1 : 0.7);
          const a = Math.atan2(m.y - 40, m.x - TSYT.breath.x);
          m.vx = Math.cos(a) * 900 * k;
          m.vy = Math.abs(Math.sin(a)) * 560 * k;
          if (m.carry !== null && k > 0.45) this.drop(m, 0.7);
        }
      }
    }
  }

  private moveMice(dt: number, out: TsytHappening[]) {
    for (const m of this.mice) {
      for (const k of ["empty", "dashCd", "stun", "turbo"] as const) m[k] = Math.max(0, m[k] - dt);
      const c = this.held(m);
      if (c?.kind === 1) continue;
      const top = TSYT.speed * (c ? 0.74 : 1) * (m.turbo > 0 ? 1.35 : 1);
      const j = m.stun > 0 ? { x: 0, y: 0 } : m.joy;
      const g = Math.min(1, TSYT.grip * dt * (this.speedOf(m) > top * 1.2 ? 0.35 : 1));
      m.vx += (j.x * top - m.vx) * g;
      m.vy += (j.y * top * TSYT.flat - m.vy) * g;
      let [vx, vy] = [m.vx, m.vy];
      // Подих: втягує й відштовхує тих, хто під носом
      if (this.mood === "sleep" && m.stun <= 0) {
        const d = far(m.x, m.y, TSYT.breath.x, TSYT.breath.y);
        if (d < TSYT.breath.r && d > 20 && !this.nested(m)) {
          const f = this.breathNow() * TSYT.breath.force * (1 - d / TSYT.breath.r);
          vx += ((m.x - TSYT.breath.x) / d) * f;
          vy += ((m.y - TSYT.breath.y) / d) * f;
        }
      }
      m.x += vx * dt;
      m.y += vy * dt;
      if (Math.abs(m.vx) > 20) m.left = m.vx < 0;
      this.fence(m);
      this.kickPans(m, out);
    }
    // Миші трохи розштовхуються
    for (let i = 0; i < this.mice.length; i++)
      for (let k = i + 1; k < this.mice.length; k++) {
        const [a, b] = [this.mice[i], this.mice[k]];
        const d = far(a.x, a.y, b.x, b.y);
        if (d > 38 || d < 0.01 || a.carry !== null || b.carry !== null) continue;
        const p = ((38 - d) / d) * 0.25;
        a.x += (a.x - b.x) * p;
        a.y += (a.y - b.y) * p;
        b.x -= (a.x - b.x) * p;
        b.y -= (a.y - b.y) * p;
        this.fence(a);
        this.fence(b);
      }
  }

  breathNow() {
    return Math.sin(this.time * 1.55);
  }

  private fence(m: { x: number; y: number }) {
    m.x = clamp(m.x, 52, W - 30);
    m.y = clamp(m.y, 26, H - 12);
    if (m.x > TSYT.bed.x0 && m.y < TSYT.bed.y1) {
      if (m.x - TSYT.bed.x0 < TSYT.bed.y1 - m.y) m.x = TSYT.bed.x0;
      else m.y = TSYT.bed.y1;
    }
  }

  private kickPans(m: Mouse, out: TsytHappening[]) {
    const s = this.speedOf(m);
    for (const p of this.pans) {
      const d = far(p.x, p.y, m.x, m.y);
      if (d > TSYT.panR + R * 0.7 || d < 0.01) continue;
      const nx = (p.x - m.x) / d;
      const ny = (p.y - m.y) / d;
      // Обережно — просто обходить, з розгону — летить і дзвенить
      m.x = p.x - nx * (TSYT.panR + R * 0.7);
      m.y = p.y - ny * (TSYT.panR + R * 0.7);
      if (s > TSYT.speed * TSYT.tiptoe && this.time > p.cd) {
        p.cd = this.time + 1.2;
        p.x = clamp(p.x + nx * 46, 200, W - 50);
        p.y = clamp(p.y + ny * 46, p.x > TSYT.bed.x0 - 30 ? TSYT.bed.y1 + 40 : 40, H - 30);
        this.scare(11);
        this.emit(TSYT_EVENT.clang, p.x, p.y, p.look);
        out.push({ kind: "clang", who: m.id });
      }
    }
  }

  private moveWheels(dt: number) {
    for (const c of this.cheese) {
      if (c.kind !== 1 || !c.by.length) continue;
      const team = c.by.map((id) => this.get(id)!).filter(Boolean);
      const n = Math.min(4, team.length);
      let [x, y] = [0, 0];
      for (const m of team) {
        x += m.joy.x;
        y += m.joy.y;
      }
      const k = (TSYT.speed * TSYT_ROLL[n]) / team.length;
      const ox = c.x;
      const oy = c.y;
      c.x = clamp(c.x + x * k * dt, 60, W - 60);
      c.y = clamp(c.y + y * k * TSYT.flat * dt, 40, H - 26);
      if (c.x > TSYT.bed.x0 - 20 && c.y < TSYT.bed.y1 + 26) c.y = TSYT.bed.y1 + 26;
      team.forEach((m, i) => {
        const side = i % 2 ? -1 : 1;
        m.x = c.x + side * (42 + (i > 1 ? 30 : 0));
        m.y = c.y + (i > 1 ? -12 : 4);
        m.vx = (c.x - ox) / dt;
        m.vy = (c.y - oy) / dt;
        m.left = m.vx < 0;
        this.fence(m);
      });
    }
  }

  private moveCat(dt: number, out: TsytHappening[]) {
    const c = this.cat;
    if (!c) return;
    // Як велетень прокинувся, кіт теж удає меблі
    if (this.watching || this.mood === "wake") return;
    c.rest = Math.max(0, c.rest - dt);
    const seen = this.mice.filter((m) => m.stun <= 0 && !this.nested(m) && m.x > 190 && this.speedOf(m) > 60 && far(m.x, m.y, c.x, c.y) < 280).sort((a, b) => far(a.x, a.y, c.x, c.y) - far(b.x, b.y, c.x, c.y))[0];
    if (c.rest <= 0) {
      // Здобич завмерла — кіт нюхає повітря й іде геть
      if (c.angry && !seen) {
        c.rest = 1.1;
        c.goal = { x: c.x < W / 2 ? W - 200 : 340, y: 170 + this.random() * (H - 240) };
      }
      c.angry = seen?.id ?? null;
    }
    const m = c.angry ? this.get(c.angry) : null;
    const goal = m ?? c.goal;
    const d = far(goal.x, goal.y, c.x, c.y);
    const v = m ? 190 : 85;
    if (d > 6 && c.rest <= 0) {
      c.x += ((goal.x - c.x) / d) * v * dt;
      c.y += ((goal.y - c.y) / d) * v * dt;
      c.left = goal.x < c.x;
    }
    c.x = clamp(c.x, 230, W - 60);
    if (c.x > TSYT.bed.x0 - 30) c.y = Math.max(c.y, TSYT.bed.y1 + 30);
    if (m && far(m.x, m.y, c.x, c.y) < 52) {
      this.emit(TSYT_EVENT.cat, m.x, m.y, m.n);
      this.flick(m);
      out.push({ kind: "cat", who: m.id });
      c.angry = null;
      c.rest = 3.5;
    } else if (!m && d < 30) c.goal = { x: 320 + this.random() * (W - 420), y: 170 + this.random() * (H - 240) };
  }

  private takeAndBring(out: TsytHappening[]) {
    for (const m of this.mice) {
      if (m.stun > 0) continue;
      if (m.carry === null && m.empty <= 0) {
        const c = this.cheese.find((q) => (q.kind === 1 ? q.by.length < 4 : !q.by.length) && far(q.x, q.y, m.x, m.y) < (q.kind === 1 ? 62 : 40));
        if (c) {
          m.carry = c.n;
          c.by.push(m.id);
          this.emit(TSYT_EVENT.grab, c.x, c.y, c.kind);
        }
      }
      const c = this.held(m);
      if (c && c.kind !== 1) {
        c.x = m.x;
        c.y = m.y;
      }
    }
    const { x, y0, y1 } = TSYT.hole;
    for (const c of [...this.cheese]) {
      if (!c.by.length || c.x > x + (c.kind === 1 ? 46 : 0) || c.y < y0 || c.y > y1) continue;
      this.cheese = this.cheese.filter((q) => q !== c);
      for (const id of c.by) {
        const m = this.get(id);
        if (m) {
          m.carry = null;
          m.empty = 0.3;
        }
      }
      this.emit(TSYT_EVENT.home, x, (y0 + y1) / 2, TSYT_CHEESE[c.kind].value);
      out.push({ kind: "home", cheese: c, by: [...c.by] });
      if (c.kind === 2) this.goldIn = 26;
    }
  }

  private refill(dt: number) {
    this.spawnCd -= dt;
    if (this.goldIn > 0 && (this.goldIn -= dt) <= 0) this.addCheese(2);
    if (this.spawnCd > 0) return;
    const free = (k: number) => this.cheese.filter((c) => c.kind === k).length;
    if (free(0) < this.mice.length + 2) this.addCheese(0);
    else if (free(1) < (this.mice.length > 4 ? 2 : 1)) this.addCheese(1);
    else return;
    this.spawnCd = 1.4;
  }

  frame(t: number, r: number): TsytFrame {
    const F = TSYT_FLAG;
    const f: TsytFrame = {
      t: Math.round(t),
      r,
      m: this.mice.map((m) => [
        m.n,
        Math.round(m.x),
        Math.round(m.y),
        (m.left ? F.left : 0) | (this.speedOf(m) > 25 ? F.walk : 0) | (m.stun > 0 ? F.stun : 0) | (this.nested(m) ? F.nest : 0) | (m.turbo > 0 ? F.turbo : 0),
        this.held(m)?.kind ?? -1,
      ]),
      c: this.cheese.map((c) => [c.n, c.kind, Math.round(c.x), Math.round(c.y), c.by.length]),
      p: this.pans.map((p) => [p.n, Math.round(p.x), Math.round(p.y), p.look]),
      k: this.cat ? [Math.round(this.cat.x), Math.round(this.cat.y), this.cat.left ? 1 : 0, this.cat.angry ? 1 : 0] : [],
      a: Math.round(this.alarm),
      n: Math.round(Math.min(1.5, this.noise / this.opts.hear) * 100),
      o: Math.round(this.eyes * 100),
      b: Math.round(this.breathNow() * 100),
      z: Math.round(this.sneezing * 100),
      e: this.ev,
    };
    this.ev = [];
    return f;
  }
}
