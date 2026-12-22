import { ICE, ICE_EVENT, ICE_FLAG, ICE_POWER_LIST, type IceHow, type IcePower, type IceTwist } from "@vechirka/shared";
import { inside, makeFloe, scheduleMelt, type Floe, type Plate } from "./floe.ts";

export interface Skater {
  id: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Куди дивиться */
  a: number;
  joy: { x: number; y: number };
  dry: boolean;
  /** Тримає кнопку: розгін 0…1 */
  charging: boolean;
  charge: number;
  cooldown: number;
  /** Скільки ще секунд вважається тараном */
  ram: number;
  buttons: number;
  power: IcePower | null;
  /** Скільки лишилось дії пирога чи валянок */
  powerLeft: number;
  balls: number;
  canReturn: boolean;
  /** Скільки секунд лишилось, доки витягнуть на лід (0 — не витягують) */
  rescue: number;
  /** Щойно виліз на лід: штовхається погано */
  fresh: number;
  hits: number;
  off: number;
  lastHit: { by: string | null; how: IceHow; at: number } | null;
}

interface Ball {
  owner: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  left: number;
  life: number;
}
interface Samovar {
  owner: string;
  x: number;
  y: number;
  left: number;
}

export interface WorldFall {
  victim: string;
  by: string | null;
  how: IceHow;
  back?: string;
}
/** Хто в кого врізався й чи відлетів ґудзик — для статистики */
export interface WorldHit {
  by: string;
  victim: string;
  button: boolean;
}

const clampLen = (x: number, y: number, max: number): [number, number] => {
  const m = Math.hypot(x, y);
  return m > max ? [(x / m) * max, (y / m) * max] : [x, y];
};

export class IceWorld {
  floe: Floe;
  skaters: Skater[] = [];
  balls: Ball[] = [];
  crates: { x: number; y: number; power: IcePower }[] = [];
  samovars: Samovar[] = [];
  time = 0;
  /** Танення швидше, коли на льоду лишились самі боти */
  hurry = 1;
  wind = { x: 0, y: 0 };
  tilt = { x: 0, y: 0 };
  fish: { x: number; y: number; tx: number; ty: number; left: number } | null = null;
  hits: WorldHit[] = [];
  private windGoal = { x: 0, y: 0 };
  private windAt = 1;
  private fishAt = 5;
  private crateAt = 4;
  private events: number[][] = [];

  constructor(
    ids: string[],
    readonly twist: IceTwist | null,
    readonly duration: number,
    private random: () => number,
  ) {
    const n = Math.max(ICE_MIN_SIZE, ids.length);
    this.floe = makeFloe(ICE.cx, ICE.cy, 510 + n * 18, 252 + n * 6, random);
    scheduleMelt(this.floe, duration, Math.min(ICE.crackTime, duration * 0.05), twist === "holes" ? 1.1 : 0.3, random);
    // Стартові місця — колом, обличчям до середини
    const turn = random() * Math.PI * 2;
    ids.forEach((id, i) => {
      const a = turn + (i / ids.length) * Math.PI * 2;
      const x = ICE.cx + Math.cos(a) * this.floe.rx * 0.52;
      const y = ICE.cy + Math.sin(a) * this.floe.ry * 0.52;
      this.skaters.push({
        id, x, y, vx: 0, vy: 0, a: Math.atan2(ICE.cy - y, ICE.cx - x), joy: { x: 0, y: 0 }, dry: true, charging: false, charge: 0, cooldown: 0, ram: 0,
        buttons: ICE.buttons, power: null, powerLeft: 0, balls: 0, canReturn: true, rescue: 0, fresh: 0, hits: 0, off: 0, lastHit: null,
      });
    });
    if (twist === "holes") {
      // Готові ополонки — не під ногами
      const free = this.floe.plates.filter((p) => this.skaters.every((s) => Math.hypot(s.x - p.x, s.y - p.y) > 120) && Math.hypot((p.x - ICE.cx) / this.floe.rx, (p.y - ICE.cy) / this.floe.ry) < 0.75);
      for (let i = 0; i < 4 && free.length; i++) {
        const p = free.splice(Math.floor(random() * free.length), 1)[0];
        p.state = 2;
        p.crackAt = p.goneAt = 0;
      }
    }
  }

  get(id: string) {
    return this.skaters.find((s) => s.id === id);
  }

  /** Уламок під точкою (або null — вода) */
  plateAt(x: number, y: number): Plate | null {
    let best: Plate | null = null;
    let bd = Infinity;
    for (const p of this.floe.plates) {
      const d = (p.x - x) ** 2 + (p.y - y) ** 2;
      if (d < bd) {
        bd = d;
        best = p;
      }
    }
    return best && best.state < 2 && inside(best.poly, x, y) ? best : null;
  }

  private emit(type: number, x: number, y: number, v = 0) {
    this.events.push([type, Math.round(x), Math.round(y), Math.round(v)]);
  }
  readEvents() {
    const e = this.events;
    this.events = [];
    return e;
  }

  // ---------- Кнопка ----------

  press(id: string) {
    const s = this.get(id);
    if (!s) return;
    if (!s.dry) return this.throwBall(s, true);
    if (s.power === "samovar") {
      s.power = null;
      this.samovars.push({ owner: s.id, x: s.x, y: s.y, left: ICE.samovarFuse });
      this.emit(ICE_EVENT.pickup, s.x, s.y);
      return;
    }
    if (s.balls > 0) {
      this.throwBall(s, false);
      if (--s.balls <= 0) s.power = null;
      return;
    }
    s.charging = true;
    s.charge = 0;
  }

  release(id: string) {
    const s = this.get(id);
    if (!s?.charging) return;
    s.charging = false;
    const k = s.charge;
    s.charge = 0;
    if (!s.dry || s.cooldown > 0) return;
    const [dx, dy] = this.aim(s);
    const v = ICE.dashMin + (ICE.dashMax - ICE.dashMin) * k;
    s.vx = s.vx * 0.3 + dx * v;
    s.vy = s.vy * 0.3 + dy * v;
    s.a = Math.atan2(dy, dx);
    s.ram = ICE.ramTime;
    s.cooldown = ICE.dashCooldown;
    this.emit(ICE_EVENT.dash, s.x, s.y, k * 100);
  }

  private aim(s: Skater): [number, number] {
    const m = Math.hypot(s.joy.x, s.joy.y);
    return m > 0.25 ? [s.joy.x / m, s.joy.y / m] : [Math.cos(s.a), Math.sin(s.a)];
  }

  private throwBall(s: Skater, water: boolean) {
    if (water && s.cooldown > 0) return;
    let [dx, dy] = this.aim(s);
    const idle = Math.hypot(s.joy.x, s.joy.y) <= 0.25;
    // Допомагаємо прицілитися: з води — ширше, бо джойстиком ще й пливеш
    let best = water ? (idle ? Math.PI : 0.75) : 0.4;
    for (const o of this.skaters) {
      if (o === s || !o.dry) continue;
      const far = Math.hypot(o.x - s.x, o.y - s.y);
      if (far > 950) continue;
      const lead = far / ICE.ballSpeed;
      const tx = o.x + o.vx * lead * 0.6 - s.x;
      const ty = o.y + o.vy * lead * 0.6 - s.y;
      const m = Math.hypot(tx, ty) || 1;
      const diff = Math.acos(Math.max(-1, Math.min(1, (tx * Math.cos(Math.atan2(dy, dx)) + ty * Math.sin(Math.atan2(dy, dx))) / m)));
      if (diff < best) {
        best = diff;
        dx = tx / m;
        dy = ty / m;
      }
    }
    const err = (this.random() - 0.5) * 0.12;
    const a = Math.atan2(dy, dx) + err;
    s.a = a;
    const life = 1.35;
    this.balls.push({ owner: s.id, x: s.x + Math.cos(a) * 34, y: s.y + Math.sin(a) * 34, vx: Math.cos(a) * ICE.ballSpeed, vy: Math.sin(a) * ICE.ballSpeed, left: life, life });
    if (water) s.cooldown = ICE.throwCooldown;
    this.emit(ICE_EVENT.throw, s.x, s.y);
  }

  /** Лід ще міцний: хто впав, того витягнуть */
  get grace() {
    return this.time < this.duration * ICE.graceShare;
  }

  // ---------- Крок ----------

  step(dt: number): WorldFall[] {
    this.time += dt * this.hurry;
    this.melt();
    this.weather(dt);
    for (const s of this.skaters) this.move(s, dt);
    this.collide();
    this.stepBalls(dt);
    this.stepSamovars(dt);
    this.stepFish(dt);
    this.stepCrates();
    return this.drown(dt);
  }

  private melt() {
    for (const p of this.floe.plates) {
      if (p.state === 0 && this.time >= p.crackAt) {
        p.state = 1;
        this.emit(ICE_EVENT.crack, p.x, p.y);
      }
      if (p.state === 1 && this.time >= p.goneAt) this.sink(p);
    }
  }
  private sink(p: Plate) {
    p.state = 2;
    this.emit(ICE_EVENT.sink, p.x, p.y);
    this.crates = this.crates.filter((c) => this.plateAt(c.x, c.y));
  }
  /** Уламок тріскає достроково: удар знизу, самовар, дзьоб */
  crackPlate(p: Plate, inSeconds: number) {
    if (p.state === 2) return;
    if (p.state === 0) this.emit(ICE_EVENT.crack, p.x, p.y);
    p.state = 1;
    p.crackAt = Math.min(p.crackAt, this.time);
    p.goneAt = Math.min(p.goneAt, this.time + inSeconds * this.hurry);
  }

  private weather(dt: number) {
    if (this.twist === "wind") {
      if (this.time >= this.windAt) {
        const a = this.random() * Math.PI * 2;
        const v = 0.7 + this.random() * 0.3;
        this.windGoal = { x: Math.cos(a) * v, y: Math.sin(a) * v };
        this.windAt = this.time + 4 + this.random() * 2;
      }
      const k = Math.min(1, dt * 1.6);
      this.wind.x += (this.windGoal.x - this.wind.x) * k;
      this.wind.y += (this.windGoal.y - this.wind.y) * k;
    }
    if (this.twist === "tilt") {
      const dry = this.skaters.filter((s) => s.dry);
      let x = Math.sin(this.time * 0.7) * 0.18;
      let y = Math.cos(this.time * 0.53) * 0.12;
      let m = 0;
      let sx = 0;
      let sy = 0;
      for (const s of dry) {
        const w = this.mass(s);
        m += w;
        sx += ((s.x - ICE.cx) / this.floe.rx) * w;
        sy += ((s.y - ICE.cy) / this.floe.ry) * w;
      }
      if (m) {
        x += (sx / m) * 1.25;
        y += (sy / m) * 1.25;
      }
      [x, y] = clampLen(x, y, 0.8);
      const k = Math.min(1, dt * 1.3);
      this.tilt.x += (x - this.tilt.x) * k;
      this.tilt.y += (y - this.tilt.y) * k;
    }
  }

  private mass(s: Skater) {
    return s.power === "pie" ? 3.4 : 1;
  }

  private move(s: Skater, dt: number) {
    s.cooldown = Math.max(0, s.cooldown - dt);
    s.ram = Math.max(0, s.ram - dt);
    s.fresh = Math.max(0, s.fresh - dt);
    if (s.powerLeft > 0 && (s.powerLeft -= dt) <= 0) s.power = null;
    if (s.charging) s.charge = Math.min(1, s.charge + dt / ICE.chargeTime);
    const jm = Math.hypot(s.joy.x, s.joy.y);
    if (jm > 0.15) {
      const want = Math.atan2(s.joy.y, s.joy.x);
      let d = want - s.a;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      s.a += d * Math.min(1, dt * 11);
    }
    if (!s.dry) return this.swim(s, dt);
    const boots = s.power === "boots";
    const glaze = this.twist === "glaze" && !boots;
    const accel = ICE.accel * (boots ? 2.3 : glaze ? 0.62 : 1) * (s.charging ? 0.3 : 1);
    const drag = ICE.drag * (boots ? 3 : glaze ? 0.42 : 1) * (s.ram > 0 ? 0.6 : 1);
    s.vx += s.joy.x * accel * dt;
    s.vy += s.joy.y * accel * dt;
    const sail = s.power === "pie" ? 0.35 : 1;
    s.vx += (this.wind.x * 215 + this.tilt.x * 340) * sail * dt;
    s.vy += (this.wind.y * 215 + this.tilt.y * 340) * sail * dt;
    const k = Math.exp(-drag * dt);
    [s.vx, s.vy] = clampLen(s.vx * k, s.vy * k, 1100);
    s.x += s.vx * dt;
    s.y += s.vy * dt;
  }

  private swim(s: Skater, dt: number) {
    if (s.rescue > 0 && (s.rescue -= dt) <= 0) {
      s.rescue = 0;
      const again = s.canReturn;
      this.comeBack(s);
      s.canReturn = again;
      if (s.dry) return;
    }
    s.vx += s.joy.x * ICE.swimAccel * dt;
    s.vy += s.joy.y * ICE.swimAccel * dt;
    const k = Math.exp(-ICE.swimDrag * dt);
    s.vx *= k;
    s.vy *= k;
    // Під цілий лід не пірнаємо: крізь край не пускає, але вздовж нього — будь ласка
    const nx = Math.max(45, Math.min(ICE.w - 45, s.x + s.vx * dt));
    const ny = Math.max(60, Math.min(ICE.h - 64, s.y + s.vy * dt));
    if (!this.plateAt(nx, ny)) {
      s.x = nx;
      s.y = ny;
    } else if (!this.plateAt(nx, s.y)) {
      s.x = nx;
      s.vy *= 0.5;
    } else if (!this.plateAt(s.x, ny)) {
      s.y = ny;
      s.vx *= 0.5;
    } else {
      s.vx *= -0.3;
      s.vy *= -0.3;
    }
  }

  /** Штовхаємо жертву: чим менше ґудзиків, тим далі летить */
  private shove(v: Skater, dx: number, dy: number, by: string | null, how: IceHow) {
    const k = (ICE.coatMul[v.buttons] / this.mass(v)) * (v.fresh > 0 ? 0.25 : 1);
    v.vx += dx * k;
    v.vy += dy * k;
    v.lastHit = { by, how, at: this.time };
    v.charging = false;
    v.charge = 0;
    v.hits++;
  }

  private collide() {
    const min = ICE.r * 2;
    for (let i = 0; i < this.skaters.length; i++)
      for (let j = i + 1; j < this.skaters.length; j++) {
        const a = this.skaters[i];
        const b = this.skaters[j];
        if (a.dry !== b.dry) continue;
        let nx = b.x - a.x;
        let ny = b.y - a.y;
        const d = Math.hypot(nx, ny);
        if (d >= min) continue;
        if (d < 0.01) {
          nx = 1;
          ny = 0;
        } else {
          nx /= d;
          ny /= d;
        }
        const ma = this.mass(a);
        const mb = this.mass(b);
        const push = min - d;
        a.x -= (nx * push * mb) / (ma + mb);
        a.y -= (ny * push * mb) / (ma + mb);
        b.x += (nx * push * ma) / (ma + mb);
        b.y += (ny * push * ma) / (ma + mb);
        const va = a.vx * nx + a.vy * ny;
        const vb = -(b.vx * nx + b.vy * ny);
        const rel = va + vb;
        if (rel <= 0) continue;
        if (!a.dry) {
          a.vx -= nx * rel * 0.5;
          a.vy -= ny * rel * 0.5;
          b.vx += nx * rel * 0.5;
          b.vy += ny * rel * 0.5;
          continue;
        }
        const J = (1.8 * rel) / (1 / ma + 1 / mb);
        // Хто кого: таран завжди б'є, без тарану — той, хто летів швидше
        const aHits = a.ram > 0 || (b.ram <= 0 && va > vb && va > 90);
        const bHits = b.ram > 0 || (a.ram <= 0 && vb > va && vb > 90);
        if (aHits) this.strike(a, b, nx * J, ny * J, rel);
        else {
          b.vx += (nx * J) / mb;
          b.vy += (ny * J) / mb;
        }
        if (bHits) this.strike(b, a, -nx * J, -ny * J, rel);
        else {
          a.vx -= ((nx * J) / ma) * (aHits ? 0.75 : 1);
          a.vy -= ((ny * J) / ma) * (aHits ? 0.75 : 1);
        }
        if (rel > 60) this.emit(ICE_EVENT.bump, (a.x + b.x) / 2, (a.y + b.y) / 2, rel);
      }
  }

  private strike(by: Skater, v: Skater, ix: number, iy: number, rel: number) {
    const extra = by.ram > 0 ? 1.18 : 1;
    this.shove(v, ix * extra, iy * extra, by.id, "push");
    const button = by.ram > 0 && rel > 260 && v.buttons > 0 && v.fresh <= 0;
    if (button) {
      v.buttons--;
      this.emit(ICE_EVENT.button, v.x, v.y, this.skaters.indexOf(v));
    }
    by.ram = 0;
    this.hits.push({ by: by.id, victim: v.id, button });
  }

  private stepBalls(dt: number) {
    this.balls = this.balls.filter((b) => {
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.left -= dt;
      for (const s of this.skaters) {
        if (!s.dry || s.id === b.owner || Math.hypot(s.x - b.x, s.y - b.y) > ICE.r + ICE.ballR) continue;
        const m = Math.hypot(b.vx, b.vy);
        this.shove(s, (b.vx / m) * ICE.ballPush, (b.vy / m) * ICE.ballPush, b.owner, "ball");
        this.hits.push({ by: b.owner, victim: s.id, button: false });
        this.emit(ICE_EVENT.puff, b.x, b.y);
        return false;
      }
      return b.left > 0;
    });
  }

  private stepSamovars(dt: number) {
    this.samovars = this.samovars.filter((m) => {
      m.left -= dt;
      if (m.left > 0) return true;
      this.emit(ICE_EVENT.steam, m.x, m.y);
      for (const p of this.floe.plates) if (Math.hypot(p.x - m.x, p.y - m.y) < ICE.samovarR) this.crackPlate(p, 0.45);
      for (const s of this.skaters) {
        const d = Math.hypot(s.x - m.x, s.y - m.y);
        if (s.dry && s.id !== m.owner && d < ICE.samovarR + 40) s.lastHit = { by: m.owner, how: "samovar", at: this.time };
      }
      return false;
    });
  }

  private stepFish(dt: number) {
    if (this.twist !== "fish") return;
    if (!this.fish) {
      if (this.time < this.fishAt) return;
      const dry = this.skaters.filter((s) => s.dry);
      const t = dry[Math.floor(this.random() * dry.length)];
      if (!t) return;
      const a = this.random() * Math.PI * 2;
      this.fish = { x: t.x + Math.cos(a) * 420, y: t.y + Math.sin(a) * 260, tx: t.x + t.vx * 0.5, ty: t.y + t.vy * 0.5, left: FISH_TIME };
      return;
    }
    const f = this.fish;
    f.left -= dt;
    // Перші пів шляху ще доганяє ціль, далі місце удару вже не змінюється
    if (f.left > FISH_TIME * 0.55) {
      const near = this.skaters.filter((s) => s.dry).sort((p, q) => Math.hypot(p.x - f.tx, p.y - f.ty) - Math.hypot(q.x - f.tx, q.y - f.ty))[0];
      if (near) {
        f.tx += (near.x - f.tx) * Math.min(1, dt * 3);
        f.ty += (near.y - f.ty) * Math.min(1, dt * 3);
      }
    }
    const k = Math.min(1, dt * 3.2);
    f.x += (f.tx - f.x) * k;
    f.y += (f.ty - f.y) * k;
    if (f.left > 0) return;
    this.emit(ICE_EVENT.fish, f.tx, f.ty);
    for (const s of this.skaters) {
      const d = Math.hypot(s.x - f.tx, s.y - f.ty);
      if (!s.dry || d > 125) continue;
      const m = d || 1;
      this.shove(s, ((s.x - f.tx) / m) * 430, ((s.y - f.ty) / m) * 430, null, "fish");
    }
    const p = this.plateAt(f.tx, f.ty);
    if (p) this.crackPlate(p, 0.9);
    this.fish = null;
    this.fishAt = this.time + 3.5 + this.random() * 2.5;
  }

  private stepCrates() {
    if (this.time >= this.crateAt) {
      this.crateAt = this.time + 5 + this.random() * 2.5;
      if (this.crates.length < 2) {
        const ok = this.floe.plates.filter((p) => p.state === 0 && p.goneAt > this.time + 5 && this.skaters.every((s) => !s.dry || Math.hypot(s.x - p.x, s.y - p.y) > 90));
        const p = ok[Math.floor(this.random() * ok.length)];
        // На хвилях і без того мокро: самовар не випадає, коли льоду лишилося мало
        const pool = ICE_POWER_LIST.filter((w) => w !== "samovar" || this.floe.plates.filter((q) => q.state === 0).length > 14);
        if (p) this.crates.push({ x: p.x, y: p.y, power: pool[Math.floor(this.random() * pool.length)] });
      }
    }
    for (const s of this.skaters) {
      if (!s.dry) continue;
      const i = this.crates.findIndex((c) => Math.hypot(c.x - s.x, c.y - s.y) < ICE.r + 24);
      if (i < 0) continue;
      const [c] = this.crates.splice(i, 1);
      s.power = c.power;
      s.powerLeft = c.power === "pie" || c.power === "boots" ? ICE.powerTime : 0;
      s.balls = c.power === "balls" ? 3 : 0;
      if (c.power === "balls" || c.power === "samovar") {
        s.charging = false;
        s.charge = 0;
      }
      this.emit(ICE_EVENT.pickup, c.x, c.y);
    }
  }

  private drown(dt: number): WorldFall[] {
    const falls: WorldFall[] = [];
    for (const s of this.skaters) {
      if (!s.dry) {
        // Уламок під плавцем не буває; якщо лід скінчився — вода всюди
        continue;
      }
      const p = this.plateAt(s.x, s.y);
      if (p) {
        s.off = 0;
        continue;
      }
      s.off += dt;
      // Мить балансування на краю: крізь вузьку тріщину можна проскочити з розгону
      if (s.off < 0.1) continue;
      const hit = s.lastHit && this.time - s.lastHit.at < ICE.credit * Math.max(1, this.hurry) ? s.lastHit : null;
      const under = this.floe.plates.reduce((m, q) => (Math.hypot(q.x - s.x, q.y - s.y) < Math.hypot(m.x - s.x, m.y - s.y) ? q : m));
      const melted = under.state === 2 && this.time - under.goneAt < 0.6 && inside(under.poly, s.x, s.y);
      const fall: WorldFall = {
        victim: s.id,
        by: hit && hit.by !== s.id ? hit.by : null,
        how: hit ? hit.how : melted ? "melt" : this.twist === "wind" && Math.hypot(this.wind.x, this.wind.y) > 0.45 ? "wind" : "slip",
      };
      Object.assign(s, { dry: false, off: 0, charging: false, charge: 0, ram: 0, power: null, powerLeft: 0, balls: 0, cooldown: 0.8, lastHit: null, rescue: this.grace ? ICE.rescueTime : 0 });
      s.vx *= 0.35;
      s.vy *= 0.35;
      this.emit(ICE_EVENT.splash, s.x, s.y, this.skaters.indexOf(s));
      const by = fall.by ? this.get(fall.by) : null;
      if (by && !by.dry && by.canReturn && by.rescue <= 0 && this.comeBack(by)) fall.back = by.id;
      falls.push(fall);
    }
    return falls;
  }

  /** Плавець вилазить на найвільніший міцний уламок */
  private comeBack(s: Skater): boolean {
    const ok = this.floe.plates.filter((p) => p.state === 0 && p.goneAt > this.time + 4);
    if (!ok.length) return false;
    const room = (p: Plate) => Math.min(...this.skaters.filter((o) => o.dry).map((o) => Math.hypot(o.x - p.x, o.y - p.y)), 260) - Math.hypot(p.x - s.x, p.y - s.y) * 0.15;
    const p = ok.reduce((m, q) => (room(q) > room(m) ? q : m));
    Object.assign(s, { x: p.x, y: p.y, vx: 0, vy: 0, dry: true, canReturn: false, rescue: 0, fresh: 1.6, buttons: ICE.buttons, off: 0, cooldown: 0, lastHit: null });
    this.emit(ICE_EVENT.back, p.x, p.y, this.skaters.indexOf(s));
    return true;
  }

  frameSkaters() {
    const r = Math.round;
    return this.skaters.map((s) => [
      r(s.x),
      r(s.y),
      r(s.a * 100),
      (s.dry ? 0 : ICE_FLAG.swim) |
        (s.ram > 0 ? ICE_FLAG.ram : 0) |
        (s.power === "pie" ? ICE_FLAG.pie : 0) |
        (s.power === "boots" ? ICE_FLAG.boots : 0) |
        (s.fresh > 0 ? ICE_FLAG.fresh : 0) |
        (s.power === "samovar" ? ICE_FLAG.samovar : 0) |
        (s.balls > 0 ? ICE_FLAG.balls : 0) |
        (s.rescue > 0 ? ICE_FLAG.rescue : 0),
      s.charging ? Math.max(1, r(s.charge * 100)) : 0,
      s.buttons,
    ]);
  }
}

const ICE_MIN_SIZE = 3;
export const FISH_TIME = 1.9;
