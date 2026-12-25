import { Box, Circle, Polygon, Vec2, World, type Body, type Contact } from "planck";
import { MOVE, MV_EVENT, MV_X, mvItem, mvSpan, type MvItem, type MvThing } from "@vechirka/shared";

export const MV_PHYS = {
  gravity: 14,
  /** Спуск на скатертині, од/с */
  fall: 1.45,
  /** «Кидай»: з якою швидкістю річ іде вниз одразу */
  cut: 5,
  /** Наскільки жваво річ слухається */
  vx: 8,
  spin: 5.5,
  wind: 3.4,
  /** Похила вулиця: бічна складова тяжіння */
  slope: 1.5,
  /** Різка зміна швидкості, від якої тріскає бите, од/с */
  crack: 3.6,
  /** Газ і гальма */
  jerk: 7,
  /** Скільки з цього знімає спільний нахил */
  lean: 6,
  bridge: 9,
} as const;

const STEP = 1 / 60;

export interface Thing extends MvThing {
  item: MvItem;
  body: Body;
  /** Куди веде телефон */
  tx: number;
  ta: number;
  /** Через кого річ востаннє зрушила: хто це, той і платить. Порожній — гусак */
  cause: string[];
  causedAt: number;
  /** Скільки вже стоїть спокійно, с */
  calm: number;
  speed: number;
  hurtAt: number;
  hopAt: number;
  releasedAt: number;
  touched: boolean;
  gone: boolean;
}

export interface Loss {
  thing: Thing;
  cause: string[];
}

/** Кузов, речі, міст. Правил гри тут немає — лише фізика й хто кого штовхнув */
export class TruckWorld {
  world = new World({ gravity: new Vec2(0, -MV_PHYS.gravity), allowSleep: false });
  things: Thing[] = [];
  losses: Loss[] = [];
  breaks: Loss[] = [];
  time = 0;
  /** Вітер у повітрі, од/с */
  wind = 0;
  /** Бічне прискорення кузова (газ, гальма, нахил) */
  push = 0;
  driving = false;
  line = 99;
  private ground: Body;
  private bridge: Body | null = null;
  private lastLand: { by: string[]; at: number } | null = null;
  private events: [number, number, number, number][] = [];
  private accu = 0;
  private nextId = 1;

  constructor(
    private rnd: () => number,
    readonly scale = 1,
    readonly slope = 0,
  ) {
    const w = this.world;
    this.ground = w.createBody({ type: "static" });
    this.ground.createFixture({ shape: new Box(60, 1, new Vec2(16, MOVE.ground - 1)), friction: 0.8 });
    const truck = w.createBody({ type: "static" });
    const block = (x0: number, y0: number, x1: number, y1: number) => truck.createFixture({ shape: new Polygon([new Vec2(x0, y0), new Vec2(x1, y0), new Vec2(x1, y1), new Vec2(x0, y1)]), friction: 0.75 });
    const f = MOVE.floor;
    block(MOVE.bedL - 0.35, f - 0.5, MOVE.bedR + 0.3, f);
    block(MOVE.bedL - 0.35, f, MOVE.bedL, f + MOVE.wall);
    block(MOVE.bedR, f, MOVE.bedR + 0.3, f + MOVE.back);
    // Кабіна: дах похилий, тож на ньому ніщо не лишиться
    truck.createFixture({
      shape: new Polygon([new Vec2(MOVE.bedR + 0.5, f - 0.5), new Vec2(MOVE.cabR, f - 0.5), new Vec2(MOVE.cabR, f + 0.5), new Vec2(MOVE.cabR - 1.6, f + 1.9), new Vec2(MOVE.bedR + 0.5, f + 2.5)]),
      friction: 0.08,
    });
    w.on("post-solve", (c, imp) => this.onHit(c, (imp.normalImpulses[0] ?? 0) + (imp.normalImpulses[1] ?? 0)));
    w.on("begin-contact", (c) => this.onTouch(c));
  }

  spawn(kind: string, by: string[], x: number, a: number): Thing {
    const item = mvItem(kind);
    const [, , down] = mvSpan(item, a, this.scale);
    const body = this.world.createBody({ type: "dynamic", position: new Vec2(x, MOVE.h + down + 0.4), angle: a, gravityScale: 0, bullet: true, angularDamping: item.id === "carpet" ? 1.2 : 0.3 });
    const k = this.scale;
    for (const s of item.shapes)
      body.createFixture({
        shape: "c" in s ? new Circle(new Vec2(s.c[0] * k, s.c[1] * k), s.c[2] * k) : new Polygon(s.p.map(([px, py]) => new Vec2(px * k, py * k))),
        density: 1,
        friction: item.slick ? 0.25 : 0.5,
        restitution: item.bounce ?? 0.04,
      });
    const t: Thing = {
      id: this.nextId++, kind, by, state: "fly", x0: x, a0: a, cracks: 0, item, body, tx: x, ta: a,
      cause: by, causedAt: 0, calm: 0, speed: 0, hurtAt: -9, hopAt: 0, releasedAt: 0, touched: false, gone: false,
    };
    body.setUserData(t);
    this.things.push(t);
    return t;
  }

  /** Скатертину відчеплено: далі річ падає сама */
  release(t: Thing, whistle = false) {
    if (t.state !== "fly") return;
    t.state = "in";
    t.releasedAt = this.time;
    t.causedAt = this.time;
    t.hopAt = this.time + 2.5 + this.rnd() * 2;
    t.body.setGravityScale(1);
    if (whistle) {
      t.whistle = true;
      const v = t.body.getLinearVelocity();
      t.body.setLinearVelocity(new Vec2(v.x * 0.3, -MV_PHYS.cut));
      t.body.setAngularVelocity(0);
    }
    const p = t.body.getPosition();
    this.emit(MV_EVENT.cut, p.x, p.y, whistle ? 1 : 0);
  }

  /** Чи лежить річ у кузові (а не на кабіні чи на землі) */
  inside(t: Thing) {
    const p = t.body.getPosition();
    return t.state === "in" && !t.gone && p.x > MOVE.bedL - 0.4 && p.x < MOVE.bedR + 0.3 && p.y > MOVE.floor - 0.2;
  }

  bump(power: number) {
    for (const t of this.things) {
      if (t.gone || t.state !== "in") continue;
      const v = t.body.getLinearVelocity();
      t.body.setLinearVelocity(new Vec2(v.x, v.y + power * (0.8 + this.rnd() * 0.4)));
      t.body.setAngularVelocity(t.body.getAngularVelocity() + (this.rnd() - 0.5) * 0.7);
    }
    this.emit(MV_EVENT.bump, MOVE.bedL, MOVE.ground, power * 10);
  }

  startBridge() {
    this.bridge = this.world.createBody({ type: "kinematic", position: new Vec2(MOVE.w + 5, this.line + 6), linearVelocity: new Vec2(-MV_PHYS.bridge, 0) });
    this.bridge.createFixture({ shape: new Box(3, 6), friction: 0.3 });
  }
  /** Передній край мосту або null, якщо його немає в кадрі */
  bridgeX() {
    return this.bridge ? this.bridge.getPosition().x - 3 : null;
  }

  step(dt: number) {
    this.accu = Math.min(0.1, this.accu + dt);
    while (this.accu >= STEP) {
      this.accu -= STEP;
      this.tick();
    }
  }

  takeEvents() {
    const e = this.events;
    this.events = [];
    return e;
  }

  private tick() {
    this.time += STEP;
    for (const t of this.things) {
      if (t.gone) continue;
      const v = t.body.getLinearVelocity();
      const w = t.body.getAngularVelocity();
      if (t.state === "fly") {
        this.steer(t, v, w);
        continue;
      }
      const speed = Math.hypot(v.x, v.y) + Math.abs(w) * 0.8;
      // Стояло спокійно й раптом поїхало саме: винен той, хто клав останнім
      if (t.calm > 0.4 && speed > 0.7) {
        if (t.causedAt < this.time - 0.3 && this.lastLand && this.time - this.lastLand.at < 5) {
          t.cause = this.lastLand.by;
          t.causedAt = this.time;
        }
        t.calm = 0;
      } else t.calm = speed < 0.45 ? t.calm + STEP : speed > 0.7 ? 0 : t.calm;
      t.speed = speed;
      if (t.item.live) this.goose(t, w);
    }
    this.world.setGravity(new Vec2(this.push + this.slope, -MV_PHYS.gravity));
    this.world.step(STEP, 8, 4);
    for (const t of this.things) {
      if (t.gone) continue;
      if (t.state === "fly" && t.touched) {
        this.release(t);
        this.lastLand = { by: t.by, at: this.time };
        const p = t.body.getPosition();
        this.emit(MV_EVENT.land, p.x, p.y, Math.min(99, t.body.getMass() * 4));
      }
      const p = t.body.getPosition();
      if (t.state === "in" && (p.x < -6 || p.x > MOVE.w + 6 || p.y < MOVE.ground - 1)) this.lose(t);
    }
    if (this.bridge && this.bridge.getPosition().x < -8) {
      this.world.destroyBody(this.bridge);
      this.bridge = null;
    }
  }

  private steer(t: Thing, v: Vec2, w: number) {
    const p = t.body.getPosition();
    const want = Math.max(-MV_PHYS.vx, Math.min(MV_PHYS.vx, (Math.max(MV_X[0], Math.min(MV_X[1], t.tx)) - p.x) * 7)) + this.wind;
    const flap = t.item.live ? Math.sin(this.time * 3.1 + t.id) * 2.2 : 0;
    const go = 45 * STEP;
    t.body.setLinearVelocity(new Vec2(v.x + Math.max(-go, Math.min(go, want + flap - v.x)), -MV_PHYS.fall + (t.item.live ? Math.sin(this.time * 7) * 0.7 : 0)));
    const spin = Math.max(-MV_PHYS.spin, Math.min(MV_PHYS.spin, (t.ta - t.body.getAngle()) * 9));
    const turn = 40 * STEP;
    t.body.setAngularVelocity(w + Math.max(-turn, Math.min(turn, spin - w)));
  }

  /** Гусак тримається на лапах і час від часу стрибає. За його стрибки ніхто з людей не платить */
  private goose(t: Thing, w: number) {
    const a = t.body.getAngle();
    const tilt = Math.atan2(Math.sin(a), Math.cos(a));
    t.body.setAngularVelocity(w * 0.9 - tilt * 0.9);
    if (this.time < t.hopAt || this.driving) return;
    t.hopAt = this.time + 2.6 + this.rnd() * 3.2;
    const p = t.body.getPosition();
    if (!this.inside(t)) return;
    // Частіше стрибає до середини, але не завжди
    const dir = this.rnd() < 0.68 ? Math.sign((MOVE.bedL + MOVE.bedR) / 2 - p.x) || 1 : this.rnd() < 0.5 ? -1 : 1;
    t.body.setLinearVelocity(new Vec2(dir * (1.4 + this.rnd() * 1.6), 4.2 + this.rnd() * 1.8));
    t.cause = [];
    t.causedAt = this.time;
    t.calm = 0;
    this.emit(MV_EVENT.honk, p.x, p.y + 1, 0);
  }

  private lose(t: Thing) {
    if (t.state === "lost") return;
    t.state = "lost";
    t.gone = true;
    const p = t.body.getPosition();
    this.emit(t.item.fragile ? MV_EVENT.smash : MV_EVENT.lost, Math.max(0.5, Math.min(MOVE.w - 0.5, p.x)), p.y, Math.min(99, t.body.getMass() * 5));
    this.losses.push({ thing: t, cause: t.cause });
    this.dead.push(t.body);
  }
  private dead: Body[] = [];
  /** Прибрати з фізики те, що вже на асфальті (не можна посеред кроку) */
  sweep() {
    for (const b of this.dead.splice(0)) this.world.destroyBody(b);
  }

  private onTouch(c: Contact) {
    const [a, b] = [c.getFixtureA().getBody(), c.getFixtureB().getBody()];
    const [ta, tb] = [a.getUserData() as Thing | null, b.getUserData() as Thing | null];
    // Двоє в повітрі лише штовхаються; торкнулись чогось твердого — скатертина відчіпляється
    if (ta?.state === "fly" && tb?.state !== "fly") ta.touched = true;
    if (tb?.state === "fly" && ta?.state !== "fly") tb.touched = true;
  }

  private onHit(c: Contact, J: number) {
    const [a, b] = [c.getFixtureA().getBody(), c.getFixtureB().getBody()];
    const [ta, tb] = [a.getUserData() as Thing | null, b.getUserData() as Thing | null];
    if (a === this.ground || b === this.ground) {
      const t = ta ?? tb;
      if (t && t.state !== "lost") {
        t.state = t.state === "fly" ? "in" : t.state;
        this.lose(t);
      }
      return;
    }
    if (ta && tb && ta.state === "in" && tb.state === "in") {
      this.blame(ta, tb, J);
      this.blame(tb, ta, J);
    }
    if (ta) this.hurt(ta, tb, J);
    if (tb) this.hurt(tb, ta, J);
  }

  /** Хто рухався, той і передає провину тому, хто стояв */
  private blame(from: Thing, to: Thing, J: number) {
    if (to.calm < 0.25 || from.calm > 0.1 || J / to.body.getMass() < 0.5) return;
    to.cause = from.cause;
    to.causedAt = this.time;
    to.calm = 0;
  }

  private hurt(t: Thing, by: Thing | null, J: number) {
    if (!t.item.fragile || t.state !== "in" || t.cracks >= t.item.fragile || this.time - t.hurtAt < 0.6) return;
    if (J / t.body.getMass() < MV_PHYS.crack) return;
    t.hurtAt = this.time;
    t.cracks++;
    const p = t.body.getPosition();
    const broken = t.cracks >= t.item.fragile;
    this.emit(broken ? MV_EVENT.break : MV_EVENT.crack, p.x, p.y, t.cracks);
    // Б'є той, хто летів; якщо впала сама річ — той, хто її штовхнув
    if (broken) this.breaks.push({ thing: t, cause: by && by.speed > t.speed ? by.cause : t.cause });
  }

  private emit(type: number, x: number, y: number, f: number) {
    if (this.events.length < 40) this.events.push([type, Math.round(x * 100), Math.round(y * 100), Math.round(f)]);
  }

  frame(): [number, number, number, number][] {
    return this.things.flatMap((t): [number, number, number, number][] => {
      if (t.gone) return [];
      const p = t.body.getPosition();
      return [[t.id, Math.round(p.x * 100), Math.round(p.y * 100), Math.round(t.body.getAngle() * 1000)]];
    });
  }

  /** Обрис купи: висота в точках уздовж кузова (для ботів) */
  skyline(n = 57): number[] {
    const out = Array<number>(n).fill(MOVE.floor);
    const w = (MOVE.bedR - MOVE.bedL) / (n - 1);
    for (let i = 0; i < n; i++) {
      const x = MOVE.bedL + i * w;
      this.world.rayCast(new Vec2(x, MOVE.h), new Vec2(x, MOVE.floor), (fix, point) => {
        const t = fix.getBody().getUserData() as Thing | null;
        if (t?.state === "fly") return -1;
        out[i] = Math.max(MOVE.floor, point.y);
        return point.y === MOVE.h ? -1 : (MOVE.h - point.y) / (MOVE.h - MOVE.floor);
      });
    }
    return out;
  }
}
