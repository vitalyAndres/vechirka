import { CLAW, CLAW_EVENT, CLAW_FLAG, CLAW_LOOKS, clawSpots, type ClawFrame, type ClawMove, type ClawTwist } from "@vechirka/shared";
import { shuffle } from "../util.ts";

export interface Toy {
  /** Номер у кадрі */
  n: number;
  /** Гравець усередині або null — звичайна іграшка */
  id: string | null;
  look: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  joy: { x: number; y: number };
  state: "in" | "held" | "caught" | "out";
  left: boolean;
  stun: number;
  dashCd: number;
  dashing: number;
  squeak: number;
  squeaks: number;
  taps: number;
  need: number;
  lastTap: number;
  /** Заводна іграшка ходить сама */
  wind: { x: number; y: number; left: number } | null;
}
export interface Bear {
  n: number;
  x: number;
  y: number;
  z: number;
  vz: number;
  seams: number;
  state: "in" | "held" | "caught";
}
export interface Finger {
  id: string;
  color: number;
  how: "caught" | "out";
  x: number;
  y: number;
  joy: { x: number; y: number };
  mark: { x: number; y: number; left: number } | null;
  cd: number;
  hits: number;
}

/** Що сталося за крок — для балів і реплік */
export type ClawHappening =
  | { kind: "catch"; toy: Toy; by: string[] }
  | { kind: "decoy"; toy: Toy }
  | { kind: "empty" }
  | { kind: "bear" }
  | { kind: "bearGone" }
  | { kind: "free"; toy: Toy }
  | { kind: "screw"; toy: Toy }
  | { kind: "door" }
  | { kind: "shut" }
  | { kind: "escape"; toy: Toy }
  | { kind: "shove"; toy: Toy }
  | { kind: "bang"; n: number };

const { w: W, h: H } = CLAW;
export const CLAW_UP = 100;
const CHUTE = { x: CLAW.chute.w / 2, y: H - CLAW.chute.h / 2 };

export class ClawWorld {
  toys: Toy[] = [];
  bears: Bear[] = [];
  fingers: Finger[] = [];
  screws: { n: number; x: number; y: number }[] = [];
  taken = 0;
  door = false;
  /** Скільки ще пролізе, перш ніж дверцята заклинить */
  spots: number;
  time = 0;
  coins: number;
  bangs: number = CLAW.bangs;
  /** Скільки до удару кулаком, с */
  bangIn: number | null = null;
  fan: { x: number; y: number; left: number } | null = null;
  private fanAt = 4;
  claw = { x: W / 2, y: H / 2, vx: 0, vy: 0, alt: 1, open: 1, joy: { x: 0, y: 0 }, state: "free" as ClawMove, left: 0, toy: null as Toy | null, bear: null as Bear | null, tips: [] as string[] };
  private events: number[][] = [];
  private happened: ClawHappening[] = [];
  private nextScrew = 0;

  constructor(
    ids: string[],
    readonly twist: ClawTwist | null,
    readonly need: number,
    private random: () => number,
  ) {
    this.spots = clawSpots(ids.length);
    this.coins = ids.length * CLAW.coinsPerToy + CLAW.coinsExtra;
    // Ведмеді: по одному в кожній смузі, упереміш ближче й далі
    const lane = (W - 300) / CLAW.bears;
    for (let i = 0; i < CLAW.bears; i++)
      this.bears.push({ n: i, x: 220 + lane * (i + 0.25 + random() * 0.5), y: i % 2 ? 210 + random() * 90 : 400 + random() * 110, z: 0, vz: 0, seams: CLAW.bearSeams, state: "in" });
    const looks = shuffle(CLAW_LOOKS.map((_, i) => i), random).slice(0, Math.max(4, ids.length));
    const total = ids.length + CLAW.decoys;
    const list: { id: string | null; look: number }[] = Array.from({ length: total }, (_, i) => ({ id: ids[i] ?? null, look: looks[i % looks.length] }));
    shuffle(list, random).forEach((t, n) => {
      const p = this.spot(64);
      this.toys.push({ n, ...t, ...p, z: 0, vx: 0, vy: 0, vz: 0, joy: { x: 0, y: 0 }, state: "in", left: random() < 0.5, stun: 0, dashCd: 0, dashing: 0, squeak: 0, squeaks: 0, taps: 0, need: CLAW.wriggle * (twist === "weak" ? 0.6 : 1), lastTap: -1, wind: null });
    });
    // Кілька заводних є завжди: кожен рух — лише підозра, а не доказ
    const plain = shuffle(this.toys.filter((t) => !t.id), random);
    for (const t of plain.slice(0, twist === "windup" ? Math.round(plain.length / 2) : 2)) t.wind = { x: 0, y: 0, left: random() * 3 };
    for (let i = 0; i < 30; i++) this.collide(false);
    for (let i = 0; i < CLAW.screwsAtOnce; i++) this.addScrew();
  }

  // ---------- Керування ----------

  get(id: string) {
    return this.toys.find((t) => t.id === id) ?? null;
  }
  finger(id: string) {
    return this.fingers.find((f) => f.id === id) ?? null;
  }
  get live() {
    return this.toys.filter((t) => t.id && (t.state === "in" || t.state === "held"));
  }

  /** Кнопка іграшки: ривок, а в клешні — борсання */
  press(t: Toy) {
    if (t.state === "held") {
      if (this.time - t.lastTap < 0.07) return;
      t.lastTap = this.time;
      if (++t.taps >= t.need) this.slip(t);
      return;
    }
    if (t.state !== "in" || t.stun > 0 || t.dashCd > 0 || t.z > 4) return;
    const m = Math.hypot(t.joy.x, t.joy.y);
    const dx = m > 0.15 ? t.joy.x / m : t.left ? -1 : 1;
    const dy = m > 0.15 ? t.joy.y / m : 0;
    t.vx = dx * CLAW.dash;
    t.vy = dy * CLAW.dash;
    t.dashing = 0.2;
    t.dashCd = CLAW.dashCooldown;
    this.ev(CLAW_EVENT.dash, t.x, t.y);
  }

  drop() {
    const c = this.claw;
    if (c.state !== "free" || this.coins <= 0) return;
    this.coins--;
    c.state = "down";
    c.left = CLAW.down;
    c.vx = c.vy = 0;
    this.ev(CLAW_EVENT.drop, c.x, c.y);
  }

  bang() {
    if (this.bangs <= 0 || this.bangIn !== null) return;
    this.bangs--;
    this.bangIn = CLAW.bangDelay;
  }

  point(f: Finger) {
    if (f.cd > 0) return;
    f.cd = CLAW.markCooldown;
    f.mark = { x: f.x, y: f.y, left: CLAW.markTime };
    this.ev(CLAW_EVENT.mark, f.x, f.y, f.color);
  }

  addFinger(id: string, color: number, how: Finger["how"]) {
    if (!this.finger(id)) this.fingers.push({ id, color, how, x: how === "caught" ? 260 : W - 200, y: H / 2, joy: { x: 0, y: 0 }, mark: null, cd: 1, hits: 0 });
  }

  /** Поштовх у скло: іграшки поруч розлітаються */
  knock(x: number, y: number, r: number, v: number) {
    for (const t of this.toys) {
      const d = Math.hypot(t.x - x, t.y - y) || 1;
      if (t.state !== "in" || d > r) continue;
      t.vx += ((t.x - x) / d) * v;
      t.vy += ((t.y - y) / d) * v;
      t.vz = 190;
    }
    this.ev(CLAW_EVENT.thump, x, y);
  }

  // ---------- Крок ----------

  /** hiding — штору ще не відсунуто: клешня стоїть, гвинтики не рахуються */
  step(dt: number, hiding = false): ClawHappening[] {
    this.time += dt;
    this.moveToys(dt);
    this.collide(true);
    if (!hiding) {
      this.moveClaw(dt);
      this.moveFingers(dt);
      this.runBang(dt);
      if (this.twist === "fan") this.runFan(dt);
      this.pickScrews();
      this.leave();
    }
    return this.happened.splice(0);
  }

  private moveToys(dt: number) {
    const grip = this.twist === "foam" ? CLAW.slipGrip : CLAW.grip;
    for (const t of this.toys) {
      t.stun = Math.max(0, t.stun - dt);
      t.dashCd = Math.max(0, t.dashCd - dt);
      t.dashing = Math.max(0, t.dashing - dt);
      t.squeak = Math.max(0, t.squeak - dt);
      if (t.state !== "in") continue;
      if (t.z > 0 || t.vz > 0) {
        t.vz -= 1500 * dt;
        t.z += t.vz * dt;
        if (t.z <= 0) {
          if (t.vz < -330) this.ev(CLAW_EVENT.fall, t.x, t.y);
          t.z = t.vz = 0;
        }
      }
      if (t.wind) {
        t.wind.left -= dt;
        if (t.wind.left <= 0) {
          const go = Math.hypot(t.wind.x, t.wind.y) < 0.1;
          const a = this.random() * Math.PI * 2;
          t.wind = go ? { x: Math.cos(a) * 0.85, y: Math.sin(a) * 0.6, left: 0.7 + this.random() * 1.5 } : { x: 0, y: 0, left: 1.2 + this.random() * 3.5 };
        }
        t.joy = { x: t.wind.x, y: t.wind.y };
      }
      if (t.dashing > 0) {
        // летить за інерцією
      } else {
        const on = t.stun > 0 ? 0 : CLAW.speed;
        const k = Math.min(1, grip * dt);
        t.vx += (t.joy.x * on - t.vx) * k;
        t.vy += (t.joy.y * on - t.vy) * k;
      }
      if (this.fan && this.fan.left > 0) {
        t.vx += this.fan.x * 2900 * dt * (grip / CLAW.grip);
        t.vy += this.fan.y * 2900 * dt * (grip / CLAW.grip);
      }
      t.x += t.vx * dt;
      t.y += t.vy * dt;
      if (Math.abs(t.joy.x) > 0.2 && t.stun <= 0) t.left = t.joy.x < 0;
    }
    for (const b of this.bears)
      if (b.state === "in" && (b.z > 0 || b.vz)) {
        b.vz -= 1700 * dt;
        b.z += b.vz * dt;
        if (b.z <= 0) {
          b.z = b.vz = 0;
          this.ev(CLAW_EVENT.thump, b.x, b.y);
          for (const t of this.toys)
            if (t.state === "in" && Math.hypot(t.x - b.x, (t.y - b.y) / 0.7) < 230) {
              t.vz = 150 + this.random() * 60;
              t.z = Math.max(t.z, 1);
            }
        }
      }
  }

  private collide(shoves: boolean) {
    const T = this.toys.filter((t) => t.state === "in");
    const flat = CLAW.flat;
    const min = CLAW.r * 2;
    for (let i = 0; i < T.length; i++)
      for (let j = i + 1; j < T.length; j++) {
        const [a, b] = [T[i], T[j]];
        let dx = b.x - a.x;
        let dy = (b.y - a.y) / flat;
        let d = Math.hypot(dx, dy);
        if (d >= min) continue;
        if (d < 0.01) ((dx = this.random() - 0.5), (dy = this.random() - 0.5), (d = Math.hypot(dx, dy) || 1));
        const nx = dx / d;
        const ny = dy / d;
        const push = (min - d) / 2;
        a.x -= nx * push;
        a.y -= ny * push * flat;
        b.x += nx * push;
        b.y += ny * push * flat;
        const rel = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
        if (rel <= 0) continue;
        // Ривок передається майже весь: так штовхають сусіда з-за ведмедя
        const [hit, got] = a.dashing > 0 && b.dashing <= 0 ? [a, b] : b.dashing > 0 && a.dashing <= 0 ? [b, a] : [null, null];
        const k = hit ? 0.95 : 0.5;
        a.vx -= nx * rel * k;
        a.vy -= ny * rel * k;
        b.vx += nx * rel * k;
        b.vy += ny * rel * k;
        if (hit && got && shoves && rel > 260) {
          hit.dashing = 0;
          got.dashing = 0.16;
          this.ev(CLAW_EVENT.bump, (a.x + b.x) / 2, (a.y + b.y) / 2);
          if (hit.id && got.id) this.happened.push({ kind: "shove", toy: hit });
        }
      }
    for (const t of T) {
      for (const b of this.bears) {
        if (b.state !== "in" || b.z > 40) continue;
        const dx = t.x - b.x;
        const dy = (t.y - b.y) / CLAW.bearFlat;
        const d = Math.hypot(dx, dy) || 1;
        const lim = CLAW.bearR + CLAW.r * 0.8;
        if (d < lim) {
          t.x = b.x + (dx / d) * lim;
          t.y = b.y + (dy / d) * lim * CLAW.bearFlat;
        }
      }
      // Лоток обгороджено бортиком
      const { w, h } = CLAW.chute;
      if (t.x < w + 24 && t.y > H - h - 16) {
        if (w + 24 - t.x < t.y - (H - h - 16)) t.x = w + 24;
        else t.y = H - h - 16;
      }
      const out = this.door && t.id && t.y > CLAW.door.y0 && t.y < CLAW.door.y1;
      t.x = Math.max(34, Math.min(out ? W + 60 : W - 34, t.x));
      t.y = Math.max(40, Math.min(H - 14, t.y));
    }
  }

  private moveClaw(dt: number) {
    const c = this.claw;
    if (c.state === "free") {
      const [tx, ty] = [c.joy.x * CLAW.clawSpeed, c.joy.y * CLAW.clawSpeed * 0.85];
      const m = Math.hypot(tx - c.vx, ty - c.vy);
      const k = m ? Math.min(1, (CLAW.clawAccel * dt) / m) : 0;
      c.vx += (tx - c.vx) * k;
      c.vy += (ty - c.vy) * k;
      c.x = Math.max(60, Math.min(W - 40, c.x + c.vx * dt));
      c.y = Math.max(44, Math.min(H - 16, c.y + c.vy * dt));
      c.alt = Math.min(1, c.alt + dt * 3);
      c.open = Math.min(1, c.open + dt * 4);
      return;
    }
    c.left -= dt;
    if (c.state === "down") {
      c.alt = Math.max(0, c.left / CLAW.down);
      if (c.left <= 0) this.grab();
    } else if (c.state === "grab") {
      c.open = Math.max(c.toy || c.bear ? 0.4 : 0, c.left / CLAW.grip2);
      if (c.left <= 0) this.go("up", CLAW.up);
    } else if (c.state === "up") {
      c.alt = Math.min(1, 1 - Math.max(0, c.left) / CLAW.up);
      if (c.left <= 0) {
        if (c.bear && c.bear.seams > 0) {
          // Заважкий: вислизає назад, трохи вбік
          c.bear.x = Math.max(240, Math.min(W - 100, c.bear.x + (this.random() - 0.5) * 130));
          c.bear.state = "in";
          c.bear = null;
          this.go("open", CLAW.open);
        } else if (c.toy || c.bear) this.go("carry", 9);
        else this.go("free", 0);
      }
    } else if (c.state === "carry") {
      const d = Math.hypot(CHUTE.x - c.x, CHUTE.y - c.y);
      const s = Math.min(d, CLAW.carry * dt);
      if (d > 1) {
        c.x += ((CHUTE.x - c.x) / d) * s;
        c.y += ((CHUTE.y - c.y) / d) * s;
      }
      if (d <= 4) this.release();
    } else if (c.state === "open") {
      c.open = Math.min(1, c.open + dt * 5);
      if (c.left <= 0) this.go("free", 0);
    }
    const z = c.alt * 190;
    if (c.toy) Object.assign(c.toy, { x: c.x, y: c.y, z });
    if (c.bear) Object.assign(c.bear, { x: c.x, y: c.y, z });
  }

  private go(state: ClawMove, left: number) {
    this.claw.state = state;
    this.claw.left = left;
  }

  private grab() {
    const c = this.claw;
    c.alt = 0;
    this.go("grab", CLAW.grip2);
    const bear = this.bears.find((b) => b.state === "in" && Math.hypot(b.x - c.x, (b.y - c.y) / CLAW.bearFlat) < CLAW.bearR + 8);
    if (bear) {
      bear.state = "held";
      bear.seams--;
      c.bear = bear;
      this.ev(CLAW_EVENT.bear, c.x, c.y);
      this.happened.push({ kind: bear.seams > 0 ? "bear" : "bearGone" });
      return;
    }
    let best: Toy | null = null;
    let bd: number = CLAW.grabR;
    for (const t of this.toys) {
      const d = Math.hypot(t.x - c.x, (t.y - c.y) / CLAW.flat);
      if (t.state === "in" && t.z < 60 && d < bd) ((best = t), (bd = d));
    }
    if (!best) {
      this.ev(CLAW_EVENT.empty, c.x, c.y);
      this.happened.push({ kind: "empty" });
      return;
    }
    best.state = "held";
    best.taps = 0;
    best.vx = best.vy = best.vz = best.dashing = 0;
    c.toy = best;
    c.tips = this.fingers.filter((f) => f.mark && Math.hypot(f.mark.x - c.x, (f.mark.y - c.y) / CLAW.flat) < CLAW.markR).map((f) => f.id);
    this.ev(CLAW_EVENT.grab, c.x, c.y, best.look);
  }

  /** Вирвалася з клешні */
  private slip(t: Toy) {
    const c = this.claw;
    if (c.toy !== t) return;
    c.toy = null;
    t.state = "in";
    t.stun = 0.3;
    t.vz = 0;
    t.z = Math.max(1, t.z);
    t.taps = 0;
    t.need += CLAW.wriggleMore * (this.twist === "weak" ? 0.6 : 1);
    this.go("open", CLAW.open);
    this.happened.push({ kind: "free", toy: t });
  }

  private release() {
    const c = this.claw;
    this.ev(CLAW_EVENT.chute, CHUTE.x, CHUTE.y);
    if (c.toy) {
      c.toy.state = "caught";
      if (c.toy.id) {
        const by = c.tips;
        for (const f of this.fingers) if (by.includes(f.id)) f.hits++;
        this.happened.push({ kind: "catch", toy: c.toy, by });
      } else this.happened.push({ kind: "decoy", toy: c.toy });
    }
    if (c.bear) c.bear.state = "caught";
    c.toy = c.bear = null;
    this.go("open", CLAW.open);
  }

  private moveFingers(dt: number) {
    for (const f of this.fingers) {
      f.x = Math.max(20, Math.min(W - 20, f.x + f.joy.x * CLAW.fingerSpeed * dt));
      f.y = Math.max(0, Math.min(H, f.y + f.joy.y * CLAW.fingerSpeed * dt));
      f.cd = Math.max(0, f.cd - dt);
      if (f.mark && (f.mark.left -= dt) <= 0) f.mark = null;
    }
  }

  private runBang(dt: number) {
    if (this.bangIn === null || (this.bangIn -= dt) > 0) return;
    this.bangIn = null;
    let n = 0;
    for (const t of this.toys) {
      if (t.state !== "in") continue;
      if (t.id && (Math.hypot(t.joy.x, t.joy.y) > 0.25 || t.dashing > 0)) {
        n++;
        t.squeak = 1.3;
        t.squeaks++;
        this.ev(CLAW_EVENT.squeak, t.x, t.y);
      }
      t.vz = 170 + this.random() * 120;
      t.z = Math.max(t.z, 1);
    }
    this.ev(CLAW_EVENT.bang, W / 2, H / 2, n);
    this.happened.push({ kind: "bang", n });
  }

  private runFan(dt: number) {
    if (this.fan) {
      this.fan.left -= dt;
      if (this.fan.left < -0.2) {
        this.fan = null;
        this.fanAt = this.time + 4.5 + this.random() * 3;
      }
    } else if (this.time > this.fanAt) {
      const a = (this.random() - 0.5) * 0.9 + (this.random() < 0.5 ? Math.PI : 0);
      this.fan = { x: Math.cos(a), y: Math.sin(a), left: 1.3 };
      this.ev(CLAW_EVENT.fan, W / 2, H / 2, Math.sign(this.fan.x));
    }
  }

  private pickScrews() {
    if (this.taken >= this.need) return;
    for (const t of this.toys) {
      if (!t.id || t.state !== "in" || t.z > 40) continue;
      const i = this.screws.findIndex((s) => Math.hypot(s.x - t.x, (s.y - t.y) / CLAW.flat) < CLAW.screwR);
      if (i < 0) continue;
      const [s] = this.screws.splice(i, 1);
      this.taken++;
      this.ev(CLAW_EVENT.screw, s.x, s.y, this.taken);
      this.happened.push({ kind: "screw", toy: t });
      if (this.taken >= this.need) {
        this.door = true;
        this.screws = [];
        this.ev(CLAW_EVENT.door, W, (CLAW.door.y0 + CLAW.door.y1) / 2);
        this.happened.push({ kind: "door" });
        return;
      }
      if (this.taken + this.screws.length < this.need) this.addScrew();
    }
  }

  private leave() {
    if (!this.door) return;
    for (const t of this.toys)
      if (this.door && t.id && t.state === "in" && t.x > W + 8) {
        t.state = "out";
        this.ev(CLAW_EVENT.escape, W, t.y, t.look);
        this.happened.push({ kind: "escape", toy: t });
        if (--this.spots > 0) continue;
        this.door = false;
        this.ev(CLAW_EVENT.shut, W, (CLAW.door.y0 + CLAW.door.y1) / 2);
        this.happened.push({ kind: "shut" });
      }
  }

  private addScrew() {
    // Далі від інших гвинтиків і від живих: по гвинтик треба вийти
    let best = this.spot(40);
    let score = -1;
    for (let i = 0; i < 12; i++) {
      const p = this.spot(40);
      const near = Math.min(400, ...this.screws.map((s) => Math.hypot(s.x - p.x, s.y - p.y)));
      const live = Math.min(260, ...this.live.map((t) => Math.hypot(t.x - p.x, t.y - p.y)));
      if (near + live > score) ((best = p), (score = near + live));
    }
    this.screws.push({ n: this.nextScrew++, ...best });
  }

  /** Вільне місце на підлозі */
  spot(gap: number) {
    let p = { x: W / 2, y: H / 2 };
    for (let i = 0; i < 60; i++) {
      p = { x: 60 + this.random() * (W - 120), y: 60 + this.random() * (H - 90) };
      if (p.x < CLAW.chute.w + 50 && p.y > H - CLAW.chute.h - 40) continue;
      if (this.bears.some((b) => b.state === "in" && Math.hypot(b.x - p.x, (b.y - p.y) / CLAW.bearFlat) < CLAW.bearR + 36)) continue;
      if (this.toys.some((t) => t.state === "in" && Math.hypot(t.x - p.x, (t.y - p.y) / CLAW.flat) < gap)) continue;
      return p;
    }
    return p;
  }

  /** Чи затуляє іграшку ведмідь, якщо дивитися з-за скла */
  covered(x: number, y: number) {
    return this.bears.some((b) => b.state === "in" && b.z < 60 && Math.abs(b.x - x) < CLAW.bearR - 14 && b.y > y && b.y - y < 150);
  }

  private ev(type: number, x: number, y: number, v = 0) {
    this.events.push([type, Math.round(x), Math.round(y), v]);
  }

  frame(t: number, round: number): ClawFrame {
    const r = Math.round;
    const c = this.claw;
    const F = CLAW_FLAG;
    return {
      t: r(t),
      r: round,
      k: this.toys
        .filter((k) => k.state === "in" || k.state === "held")
        .map((k) => [
          k.n,
          r(k.x),
          r(k.y),
          r(k.z),
          k.look,
          (k.state === "in" && Math.hypot(k.joy.x, k.joy.y) > 0.15 && k.stun <= 0 ? F.walk : 0) | (k.state === "held" ? F.held : 0) | (k.squeak > 0 ? F.squeak : 0) | (k.left ? F.left : 0) | (k.stun > 0 ? F.stun : 0),
        ]),
      b: this.bears.filter((b) => b.state !== "caught").map((b) => [b.n, r(b.x), r(b.y), r(b.z), b.seams]),
      c: [r(c.x), r(c.y), r(c.alt * 100), r(c.open * 100), c.state === "free" ? 0 : 1],
      s: this.screws.map((s) => [s.n, r(s.x), r(s.y)]),
      m: this.fingers.map((f) => [f.color, r(f.x), r(f.y), f.mark ? r((f.mark.left / CLAW.markTime) * 100) : 0, r(f.mark?.x ?? 0), r(f.mark?.y ?? 0)]),
      g: this.fan && this.fan.left > 0 ? [r(this.fan.x * 100), r(this.fan.y * 100)] : [],
      q: this.bangIn === null ? 0 : r((1 - this.bangIn / CLAW.bangDelay) * 100),
      d: this.door ? 1 : 0,
      e: this.events.splice(0),
    };
  }
}
