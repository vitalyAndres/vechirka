/** Стіл «Гострого прийому»: біг, штовханина, хвилі, зрізи, шеф. Без часу платформи й балів — лише світ */
import {
  KNIFE,
  KNIFE_EVENT as E,
  KNIFE_FLAG as F,
  KNIFE_ITEMS,
  KNIFE_WAVES,
  knifeBody,
  knifeBounds,
  knifeClip,
  knifeVolume,
  type KnifeBox,
  type KnifeFace,
  type KnifeItem,
  type KnifePlane,
  type KnifeTwist,
  type KnifeWave,
} from "@vechirka/shared";

export interface Runner {
  id: string;
  i: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  joy: { x: number; y: number };
  /** Натиснули стрибок: діє ще мить, якщо тіло в повітрі */
  want: number;
  air: boolean;
  alive: boolean;
  /** Найдальше, куди добігли на своїх ногах */
  far: number;
  cuts: KnifePlane[];
  faces: KnifeFace[];
  box: KnifeBox;
  vol: number;
  shield: boolean;
  stun: number;
  fast: number;
  slip: number;
  /** Скільки ще не чіпають після удару */
  safe: number;
  /** Політ у лоб шефові й назад, 0…1 */
  butt: { k: number; from: { x: number; y: number; z: number }; back: { x: number; z: number }; hit: boolean } | null;
  /** Скільки стоїть біля краю */
  waits: number;
  cool: number;
  hits: number;
  /** Хто штовхнув і коли: муха дістає бали за чужий зріз */
  pushed: { by: string; at: number } | null;
}
export interface Wave {
  id: number;
  kind: KnifeWave;
  x: number;
  y: number;
  a: number;
  hl: number;
  z: number;
  v: number;
  /** Замах: лишилось і скільки було */
  warn: number;
  warn0: number;
  tilt: number;
  done: Set<string>;
}
export interface Item {
  kind: KnifeItem;
  x: number;
  z: number;
  taken: boolean;
}
export type Happening =
  | { t: "cut"; who: string; lost: number; by: string | null }
  | { t: "crumble"; who: string; by: string | null }
  | { t: "butt"; who: string }
  | { t: "ko"; who: string }
  | { t: "ring"; who: string }
  | { t: "near"; who: string }
  | { t: "stomp"; who: string; on: string }
  | { t: "pick"; who: string };

const HALF = KNIFE.w / 2;
const RADIUS: Partial<Record<KnifeItem, number>> = { bottle: 0.42, bowl: 0.72 };
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

export class KnifeWorld {
  time = 0;
  runners: Runner[];
  waves: Wave[] = [];
  items: Item[] = [];
  rolls: { x: number; z: number; v: number; hit: Set<string> }[] = [];
  /** Нерви шефа */
  hp = 1;
  hp0 = 1;
  ring = false;
  ko: string | null = null;
  events: number[][] = [];
  private next = 2.4;
  private queue: { at: number; kind: KnifeWave; x: number }[] = [];
  private nextRoll = 3;
  private ids = 0;
  private lastKind: KnifeWave | null = null;
  private ringFor = 0;
  /** Зрізи змінились: слати знову */
  dirty = true;
  aimX = 0;

  constructor(
    order: string[],
    readonly twist: KnifeTwist | null,
    /** 0 — перша подача, далі страшніше */
    readonly level: number,
    private rnd: () => number,
    readonly wild = false,
  ) {
    const row = 4;
    this.runners = order.map((id, i) => {
      const line = Math.floor(i / row);
      const n = Math.min(row, order.length - line * row);
      return {
        id, i,
        x: (i % row - (n - 1) / 2) * 1.65,
        y: 0,
        z: 1.8 - line * 1.7,
        vx: 0, vy: 0,
        joy: { x: 0, y: 0 },
        want: 0, air: false, alive: true, far: 0,
        cuts: [], faces: knifeBody([]), box: knifeBounds(knifeBody([])), vol: 1,
        shield: false, stun: 0, fast: 0, slip: 0, safe: 0, butt: null, waits: 0, cool: 0, hits: 0, pushed: null,
      };
    });
    this.lay();
  }

  get(id: string) {
    return this.runners.find((r) => r.id === id);
  }
  get alive() {
    return this.runners.filter((r) => r.alive);
  }
  /** Наскільки шеф лютий, 0…1 */
  get anger() {
    return clamp((this.lead / KNIFE.len) * 0.6 + (1 - this.hp / this.hp0) * 0.4 + (this.ring ? 0.1 : 0), 0, 1);
  }
  /** Хто попереду */
  get lead() {
    return this.runners.reduce((m, r) => (r.alive && !r.butt ? Math.max(m, r.z) : m), 0);
  }

  /** Розставити посуд: щоразу лишаємо прохід щонайменше на два тіла */
  private lay() {
    const r = this.rnd;
    const put = (kind: KnifeItem, x: number, z: number) => this.items.push({ kind, x, z, taken: false });
    let good = 0;
    for (let z = 11; z < KNIFE.len - KNIFE.ring - 3; z += 4.6 - this.level * 0.35 + r() * 2) {
      const x = (r() * 2 - 1) * (HALF - 0.9);
      const k = r();
      if (k < 0.2) put("bottle", x, z), r() < 0.5 && put("bottle", x + (x > 0 ? -1 : 1) * (2.7 + r()), z + r() * 0.4);
      else if (k < 0.4) put("bowl", x, z);
      else if (k < 0.62) put("cucumber", x * 0.75, z);
      else if (k < 0.76) put("soy", x, z);
      else if (k < 0.86 || this.twist === "wasabi") put("wasabi", x, z);
      if (++good % 4 === 0) put(good % 8 ? "rice" : "lid", (r() * 2 - 1) * (HALF - 0.8), z + 2.1);
      if (this.twist === "wasabi" && r() < 0.7) put("wasabi", (r() * 2 - 1) * (HALF - 0.8), z + 1.2);
      if (this.twist === "soy") put("soy", (r() * 2 - 1) * (HALF - 1), z + 1.5);
    }
    // Перед самим шефом — миска рису для тих, від кого мало лишилось
    put("rice", (r() < 0.5 ? -1 : 1) * 2.2, KNIFE.len - KNIFE.ring + 0.5);
  }

  press(id: string) {
    const r = this.get(id);
    if (!r) return;
    if (r.alive) r.want = 0.16;
    else this.dive(r);
  }

  /** Муха пікірує й розштовхує тих, хто поруч */
  private dive(f: Runner) {
    if (f.cool > 0) return;
    f.cool = KNIFE.fly.cool;
    this.say(E.fly, f, 1, f.i);
    for (const r of this.alive) {
      if (r.butt || r.y > 1.2) continue;
      const dx = r.x - f.x;
      const dz = r.z - f.z;
      if (Math.hypot(dx, dz) > KNIFE.fly.r) continue;
      r.vx += (dx >= 0 ? 1 : -1) * 8.5;
      r.stun = Math.max(r.stun, 0.35);
      r.pushed = { by: f.id, at: this.time };
      r.hits++;
    }
  }

  private say(type: number, at: { x: number; y: number; z: number }, v: number, who: number) {
    this.events.push([type, Math.round(at.x * 100), Math.round(at.y * 100), Math.round(at.z * 100), Math.round(v * 100) / 100, who]);
  }

  step(dt: number): Happening[] {
    const out: Happening[] = [];
    this.time += dt;
    this.think(dt);
    const lead = this.lead;
    for (const r of this.runners) (r.alive ? this.run(r, dt, lead, out) : this.buzz(r, dt, lead));
    this.jostle(out);
    this.touch(dt, out);
    this.fly(dt, out);
    if (!this.ring) {
      const first = this.alive.find((r) => r.z > KNIFE.len - KNIFE.ring);
      if (first) {
        this.ring = true;
        this.hp0 = this.hp = 0.7 + 1.75 * this.alive.length;
        out.push({ t: "ring", who: first.id });
      }
    } else this.ringFor += dt;
    return out;
  }

  // ---------- Біг ----------

  private run(r: Runner, dt: number, lead: number, out: Happening[]) {
    r.stun = Math.max(0, r.stun - dt);
    r.fast = Math.max(0, r.fast - dt);
    r.slip = Math.max(0, r.slip - dt);
    r.safe = Math.max(0, r.safe - dt);
    r.want = Math.max(0, r.want - dt);
    if (r.butt) return this.ram(r, dt, out);
    const edge = KNIFE.len - 1;
    // Уперед біжать самі; хто відстав, того трохи підтягує
    const k = clamp(r.z / KNIFE.len, 0, 1);
    let v = KNIFE.run[0] + (KNIFE.run[1] - KNIFE.run[0]) * k;
    v *= 1 + clamp((lead - r.z - 2) * 0.09, 0, 0.7);
    if (r.fast > 0) v *= 1.9;
    if (r.stun > 0) v *= 0.3;
    r.z = Math.min(edge, r.z + v * dt);
    r.far = Math.max(r.far, r.z);
    // Убік: у соусі ноги роз'їжджаються
    const grip = r.stun > 0 ? 0.25 : r.slip > 0 ? 0.12 : r.air ? 0.55 : 1;
    const want = clamp(r.joy.x, -1, 1) * KNIFE.side * (r.fast > 0 ? 0.75 : 1);
    r.vx += clamp(want - r.vx, -KNIFE.accel * grip * dt, KNIFE.accel * grip * dt);
    r.x += r.vx * dt;
    const lim = HALF - (r.box.x1 - r.box.x0) / 2;
    if (Math.abs(r.x) > lim) {
      if (Math.abs(r.vx) > 4.5) this.say(E.bump, r, 0.6, r.i);
      r.x = clamp(r.x, -lim, lim);
      r.vx *= -0.35;
    }
    // Стрибок
    if (r.want > 0 && !r.air) {
      if (r.z >= edge - 2.4) return this.launch(r);
      r.vy = KNIFE.jump;
      r.air = true;
      r.want = 0;
      this.say(E.jump, r, 1, r.i);
    }
    if (r.air) {
      r.vy -= KNIFE.gravity * dt;
      r.y += r.vy * dt;
      if (r.y <= 0) {
        r.y = r.vy = 0;
        r.air = false;
        this.say(E.land, r, 0.5, r.i);
      }
    }
    // Хто застряг біля краю, той колись таки наважиться
    r.waits = r.z >= edge - 0.05 ? r.waits + dt : 0;
    if (r.waits > 3) this.launch(r);
  }

  private launch(r: Runner) {
    r.butt = { k: 0, from: { x: r.x, y: r.y, z: r.z }, back: { x: (this.rnd() * 2 - 1) * (HALF - 1), z: KNIFE.len - KNIFE.ring + 0.6 + this.rnd() * 2.4 }, hit: false };
    r.waits = r.want = 0;
    r.air = true;
    this.say(E.jump, r, 1.6, r.i);
  }

  private ram(r: Runner, dt: number, out: Happening[]) {
    const b = r.butt!;
    b.k += dt / (b.hit ? 0.95 : 0.42);
    const goal = { x: 0, y: KNIFE.head.y, z: KNIFE.len + KNIFE.head.z - 1.3 };
    const k = Math.min(1, b.k);
    if (!b.hit) {
      r.x = b.from.x + (goal.x - b.from.x) * k;
      r.y = b.from.y + (goal.y - b.from.y) * (1 - (1 - k) ** 1.7);
      r.z = b.from.z + (goal.z - b.from.z) * k;
      if (k < 1) return;
      b.hit = true;
      b.k = 0;
      if (this.ko === null) {
        const hit = 0.45 + r.vol;
        this.hp = Math.max(0, this.hp - hit);
        this.say(E.butt, r, hit, r.i);
        out.push({ t: "butt", who: r.id });
        if (this.hp <= 0.001) {
          this.ko = r.id;
          this.waves = [];
          this.queue = [];
          this.say(E.ko, r, 1, r.i);
          out.push({ t: "ko", who: r.id });
        }
      }
      return;
    }
    r.x = goal.x + (b.back.x - goal.x) * k;
    r.z = goal.z + (b.back.z - goal.z) * k;
    r.y = goal.y * (1 - k) + Math.sin(k * Math.PI) * 2.2;
    if (k < 1) return;
    r.butt = null;
    r.y = r.vy = r.vx = 0;
    r.air = false;
    r.safe = 0.7;
    this.say(E.land, r, 1.2, r.i);
  }

  private buzz(r: Runner, dt: number, lead: number) {
    r.cool = Math.max(0, r.cool - dt);
    const v = KNIFE.fly.v;
    r.x = clamp(r.x + r.joy.x * v * dt, -HALF, HALF);
    // Муха тримається зграї: стік угору екрана — вперед по столу
    r.z = clamp(r.z + -r.joy.y * v * dt + KNIFE.run[0] * dt * (lead < KNIFE.len - 2 ? 1 : 0), lead - 9, Math.min(lead + 9, KNIFE.len - 1));
    r.y += ((r.cool > KNIFE.fly.cool - 0.25 ? 0.7 : 2.3) - r.y) * Math.min(1, dt * 12);
  }

  // ---------- Штовханина ----------

  private jostle(out: Happening[]) {
    const list = this.alive.filter((r) => !r.butt);
    for (let i = 0; i < list.length; i++)
      for (let j = i + 1; j < list.length; j++) {
        const a = list[i];
        const b = list[j];
        const wx = (a.box.x1 - a.box.x0 + b.box.x1 - b.box.x0) / 2;
        const wz = (a.box.z1 - a.box.z0 + b.box.z1 - b.box.z0) / 2;
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const px = wx - Math.abs(dx);
        const pz = wz - Math.abs(dz);
        if (px <= 0 || pz <= 0) continue;
        const [up, low] = a.y > b.y ? [a, b] : [b, a];
        const tall = low.box.y1 - low.box.y0;
        if (up.y >= low.y + tall) continue;
        // Приземлились на голову: верхній підскакує, нижній сплющується
        if (up.vy < 0 && up.y > low.y + tall * 0.45 && px > 0.2 && pz > 0.2) {
          up.y = low.y + tall;
          up.vy = KNIFE.jump * 1.05;
          low.stun = 0.6;
          low.hits++;
          low.pushed = { by: up.id, at: this.time };
          this.say(E.stomp, low, 1, low.i);
          out.push({ t: "stomp", who: up.id, on: low.id });
          continue;
        }
        // Більшого важче зрушити
        const ka = b.vol / (a.vol + b.vol);
        const kb = 1 - ka;
        if (px < pz) {
          const s = dx >= 0 ? 1 : -1;
          a.x -= s * px * ka;
          b.x += s * px * kb;
          const rel = (a.vx - b.vx) * s;
          if (rel > 0) {
            const imp = rel * 1.65;
            a.vx -= s * imp * ka;
            b.vx += s * imp * kb;
            if (rel > 2.5) {
              this.say(E.bump, { x: (a.x + b.x) / 2, y: 0.5, z: (a.z + b.z) / 2 }, rel / 6, a.i);
              if (a.vx * s > 0 || Math.abs(a.joy.x) > 0.5) b.pushed = { by: a.id, at: this.time };
              if (b.vx * s < 0 || Math.abs(b.joy.x) > 0.5) a.pushed = { by: b.id, at: this.time };
            }
          }
        } else {
          const s = dz >= 0 ? 1 : -1;
          a.z -= s * pz * ka;
          b.z += s * pz * kb;
        }
      }
    const lim = (r: Runner) => HALF - (r.box.x1 - r.box.x0) / 2;
    for (const r of list) (r.x = clamp(r.x, -lim(r), lim(r))), (r.z = Math.min(r.z, KNIFE.len - 1));
  }

  // ---------- Посуд, соуси, роли ----------

  private touch(dt: number, out: Happening[]) {
    for (const r of this.alive) {
      if (r.butt) continue;
      const hx = (r.box.x1 - r.box.x0) / 2;
      const hz = (r.box.z1 - r.box.z0) / 2;
      for (const it of this.items) {
        if (it.taken || Math.abs(it.z - r.z) > 2) continue;
        const dx = r.x - it.x;
        const dz = r.z - it.z;
        if (it.kind === "bottle" || it.kind === "bowl") {
          const rad = RADIUS[it.kind]!;
          // Миску перестрибують, пляшку — ні
          if (it.kind === "bowl" && r.y > 0.55) continue;
          const nx = clamp(it.x, r.x - hx, r.x + hx) - it.x;
          const nz = clamp(it.z, r.z - hz, r.z + hz) - it.z;
          const d = Math.hypot(nx, nz);
          if (d >= rad) continue;
          // Завжди виштовхуємо вбік: стояти за пляшкою ніхто не мусить. Але не туди, де до краю не пролізти
          const side = dx >= 0 ? 1 : -1;
          const s = HALF - side * it.x - rad < hx * 2 + 0.08 ? -side : side;
          if (dz < 0 && Math.abs(dx) < hx + rad * 0.7) {
            r.z = Math.min(r.z, it.z - Math.sqrt(Math.max(0, rad * rad - nx * nx)) - hz);
            if (Math.abs(r.vx) < 2.2) r.vx = s * 2.2;
            if (r.stun <= 0 && r.safe <= 0) {
              this.say(E.bump, { x: it.x, y: 0.5, z: it.z }, 0.8, r.i);
              r.safe = Math.max(r.safe, 0.01);
            }
          } else r.x += side * (rad - d);
        } else if (it.kind === "cucumber") {
          if (Math.abs(dx) > 1.35 + hx || Math.abs(dz) > 0.28 + hz || r.y > 0.42) continue;
          // Перечепились: перевалюємось через огірок повільно
          if (r.stun <= 0) {
            this.say(E.bump, r, 1, r.i);
            r.hits++;
          }
          r.stun = Math.max(r.stun, 0.12);
        } else if (it.kind === "soy") {
          if (r.y < 0.2 && Math.hypot(dx, dz) < 1.05) r.slip = 0.45;
        } else if (it.kind === "wasabi") {
          if (r.y < 0.3 && Math.hypot(dx, dz) < 0.65 && r.fast <= 0.9) {
            r.fast = 1.5;
            this.say(E.pick, r, 0, r.i);
          }
        } else if (r.y < 1 && Math.hypot(dx, dz) < 0.95) {
          if (it.kind === "rice") {
            if (!r.cuts.length) continue;
            r.cuts.pop();
            this.rebuild(r);
          } else {
            if (r.shield) continue;
            r.shield = true;
          }
          it.taken = true;
          this.say(E.pick, r, it.kind === "rice" ? 1 : 2, r.i);
          out.push({ t: "pick", who: r.id });
        }
      }
    }
    // Роли котяться від шефа
    if (this.twist === "rolls" && !this.ring && this.lead > 4) {
      this.nextRoll -= dt;
      if (this.nextRoll <= 0) {
        this.nextRoll = 2.1 + this.rnd() * 1.6;
        this.rolls.push({ x: (this.rnd() * 2 - 1) * (HALF - 1.2), z: Math.min(KNIFE.len, this.lead + 30), v: 7 + this.rnd() * 3, hit: new Set() });
      }
    }
    for (const o of this.rolls) {
      o.z -= o.v * dt;
      for (const r of this.alive) {
        if (r.butt || o.hit.has(r.id) || r.y > 0.75 || Math.abs(r.x - o.x) > 0.95 + (r.box.x1 - r.box.x0) / 2 || Math.abs(r.z - o.z) > 0.9) continue;
        o.hit.add(r.id);
        r.stun = 0.8;
        r.vx += (r.x >= o.x ? 1 : -1) * 6;
        r.hits++;
        this.say(E.stomp, r, 0.8, r.i);
      }
    }
    this.rolls = this.rolls.filter((o) => o.z > this.lead - 14);
  }

  // ---------- Шеф ----------

  private think(dt: number) {
    if (this.ko !== null || !this.alive.length) return;
    const live = this.alive.filter((r) => !r.butt);
    // Найбільше шеф не любить тих, хто ще цілий
    const total = live.reduce((s, r) => s + r.vol + 0.15, 0);
    let pick = this.rnd() * total;
    const target = live.find((r) => (pick -= r.vol + 0.15) <= 0) ?? live[0];
    this.next -= dt;
    if (this.next <= 0 && target) {
      const rage = this.anger;
      // Перші хвилі прості, далі додаються нові форми
      const kinds: KnifeWave[] = ["chop", "chop", "slant"];
      if (this.time > 6 || this.level) kinds.push("low", "low");
      if (this.time > 11 || this.level) kinds.push("high", "slant");
      let kind = kinds[Math.floor(this.rnd() * kinds.length)];
      if (kind === this.lastKind) kind = kinds[Math.floor(this.rnd() * kinds.length)];
      this.lastKind = kind;
      this.queue.push({ at: 0, kind, x: target.x });
      const r = this.rnd();
      const fan = 0.1 + this.level * 0.09 + rage * 0.2;
      if (kind === "chop" && r < fan + 0.2) this.queue.push({ at: 0, kind, x: target.x + (target.x > 0 ? -1 : 1) * (2.3 + this.rnd() * 0.9) });
      if (this.twist === "double" || r < fan * 0.7) this.queue.push({ at: 0.75, kind: kind === "low" ? "chop" : kind === "chop" ? "low" : "chop", x: (live[Math.floor(this.rnd() * live.length)] ?? target).x });
      const pace = (this.ring ? 2 : 2.7) - rage * 0.8 - this.level * 0.16 - (this.wild ? 0.8 : 0) - Math.min(1.1, this.ringFor / 22);
      this.next = Math.max(0.7, pace) * (0.85 + this.rnd() * 0.3);
    }
    for (const q of this.queue) q.at -= dt;
    for (const q of this.queue.filter((x) => x.at <= 0)) this.swing(q.kind, q.x);
    this.queue = this.queue.filter((x) => x.at > 0);
  }

  swing(kind: KnifeWave, x: number, force: Partial<Wave> = {}) {
    const r = this.rnd;
    const gap = KNIFE.len + 2 - Math.max(0, this.lead);
    const warn = this.ring ? 0.62 : 0.8 - this.level * 0.04;
    const shape =
      kind === "chop"
        ? { x: clamp(x + (r() - 0.5) * 0.7, -HALF + 0.2, HALF - 0.2), y: 1.3, a: Math.PI / 2 + (r() - 0.5) * 0.24, hl: 2.2 }
        : kind === "slant"
          ? { x: clamp(x + (r() - 0.5) * 0.8, -HALF + 0.5, HALF - 0.5), y: 0.62, a: (r() < 0.5 ? 1 : -1) * (0.6 + r() * 0.4), hl: 1.9 }
          : kind === "low"
            ? { x: clamp(x, -HALF + 2.6, HALF - 2.6), y: 0.26 + r() * 0.08, a: (r() - 0.5) * 0.1, hl: r() < 0.55 ? 6 : 2.6 }
            : { x: clamp(x, -HALF + 2.6, HALF - 2.6), y: 1.32, a: (r() - 0.5) * 0.12, hl: 6 };
    const w: Wave = { id: ++this.ids, kind, ...shape, z: KNIFE.len + 2, v: Math.max(19, gap / 1.35), warn, warn0: warn, tilt: (r() - 0.5) * 0.5, done: new Set(), ...force };
    this.aimX = w.x;
    this.waves.push(w);
    this.say(E.swing, { x: w.x, y: w.y, z: w.z }, warn, KNIFE_WAVES.indexOf(kind));
    return w;
  }

  private fly(dt: number, out: Happening[]) {
    for (const w of this.waves) {
      if (w.warn > 0) {
        w.warn -= dt;
        if (w.warn <= 0) this.say(E.wave, w, 1, KNIFE_WAVES.indexOf(w.kind));
        continue;
      }
      w.z -= w.v * dt;
      for (const r of this.alive) {
        if (w.done.has(r.id) || w.z > r.z) continue;
        w.done.add(r.id);
        if (r.butt || r.safe > 0.05) continue;
        this.strike(r, w, out);
      }
    }
    const back = Math.min(...this.runners.map((r) => r.z)) - 9;
    this.waves = this.waves.filter((w) => w.z > back);
  }

  /** Лінія хвилі в координатах тіла */
  private local(r: Runner, w: Wave) {
    // Тіло стоїть на найнижчій точці, а по ширині — серединою
    return { x: w.x - r.x + (r.box.x0 + r.box.x1) / 2, y: w.y - r.y + r.box.y0 };
  }
  /** Чи дістане хвиля тіло: 0 — ні, інакше довжина спільного відрізка; near — пройшла впритул */
  reach(r: Runner, w: Wave, pad = 0): { cut: boolean; near: number } {
    const p = this.local(r, w);
    const [c, s] = [Math.cos(w.a), Math.sin(w.a)];
    let lo = 9;
    let hi = -9;
    let t0 = 99;
    let t1 = -99;
    for (const f of r.faces)
      for (const [x, y] of f.pts) {
        const n = -(x - p.x) * s + (y - p.y) * c;
        lo = Math.min(lo, n);
        hi = Math.max(hi, n);
        if (Math.abs(n) < 0.75) {
          const t = (x - p.x) * c + (y - p.y) * s;
          t0 = Math.min(t0, t);
          t1 = Math.max(t1, t);
        }
      }
    const miss = Math.max(lo, -hi);
    if (miss > -0.045 + -pad) return { cut: false, near: Math.max(0, miss) };
    const share = Math.min(t1, w.hl) - Math.max(t0, -w.hl);
    return { cut: share > (t1 - t0) * 0.4, near: 0 };
  }

  private strike(r: Runner, w: Wave, out: Happening[]) {
    const { cut, near } = this.reach(r, w);
    if (!cut) {
      if (near > 0 && near < 0.3) {
        this.say(E.near, { x: r.x, y: r.y + 1, z: r.z }, 1, r.i);
        out.push({ t: "near", who: r.id });
      }
      return;
    }
    if (r.shield) {
      r.shield = false;
      r.hits++;
      r.safe = 0.3;
      this.say(E.shield, r, 1, r.i);
      return;
    }
    const p = this.local(r, w);
    const n: [number, number, number] = [-Math.sin(w.a), Math.cos(w.a), w.tilt];
    const len = Math.hypot(...n);
    const plane: KnifePlane = [n[0] / len, n[1] / len, n[2] / len, (n[0] * p.x + n[1] * p.y) / len];
    const flip: KnifePlane = [-plane[0], -plane[1], -plane[2], -plane[3]];
    const one = knifeClip(r.faces, plane);
    const two = knifeClip(r.faces, flip);
    const keep = knifeVolume(one) >= knifeVolume(two) ? plane : flip;
    const was = r.vol;
    const mid = (r.box.x0 + r.box.x1) / 2;
    r.cuts.push(keep.map((v) => Math.round(v * 1000) / 1000) as KnifePlane);
    this.rebuild(r);
    // Тіло лишається там, де стояло, хоч середина й зсунулась
    r.x += (r.box.x0 + r.box.x1) / 2 - mid;
    r.hits++;
    const by = r.pushed && this.time - r.pushed.at < 1.3 ? r.pushed.by : null;
    this.say(E.cut, { x: r.x, y: r.y + 0.5, z: r.z }, was - r.vol, r.i);
    out.push({ t: "cut", who: r.id, lost: was - r.vol, by });
    if (r.vol < KNIFE.crumble) {
      r.alive = false;
      r.vol = 0;
      r.y = Math.max(r.y, 0.6);
      r.cool = 1;
      r.vx = 0;
      this.say(E.crumble, r, 1, r.i);
      out.push({ t: "crumble", who: r.id, by });
    }
  }

  rebuild(r: Runner) {
    r.faces = knifeBody(r.cuts);
    r.box = knifeBounds(r.faces);
    r.vol = Math.min(1, knifeVolume(r.faces));
    this.dirty = true;
  }

  // ---------- Кадр ----------

  frameRunners() {
    return this.runners.map((r) => [
      Math.round(r.x * 100),
      Math.round(r.y * 100),
      Math.round(r.z * 100),
      (r.alive ? 0 : F.fly) | (r.air ? F.air : 0) | (r.shield ? F.shield : 0) | (r.stun > 0.15 ? F.stun : 0) | (r.fast > 0 ? F.fast : 0) | (r.butt ? F.butt : 0) | (r.safe > 0.1 ? F.fresh : 0) | (this.atEdge(r) ? F.edge : 0),
      Math.round(r.vol * 100),
    ]);
  }
  atEdge(r: Runner) {
    return r.alive && !r.butt && r.z >= KNIFE.len - 3.4;
  }
  frameWaves() {
    return this.waves.map((w) => [w.id, KNIFE_WAVES.indexOf(w.kind), Math.round(w.x * 100), Math.round(w.y * 100), Math.round(w.a * 1000), Math.round(w.hl * 100), Math.round(w.z * 100), w.warn > 0 ? Math.min(99, Math.round((1 - w.warn / w.warn0) * 100)) : 100]);
  }
  frameItems() {
    return this.items.map((i) => (i.taken ? "1" : "0")).join("");
  }
  layout() {
    return this.items.map((i) => [KNIFE_ITEMS.indexOf(i.kind), Math.round(i.x * 100), Math.round(i.z * 100)]);
  }
  readEvents() {
    return this.events.splice(0);
  }
}
