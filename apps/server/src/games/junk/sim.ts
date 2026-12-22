import { Body, Box, Circle, DistanceJoint, Polygon, RevoluteJoint, Vec2, WeldJoint, World, type Joint } from "planck";
import { JK_EVENT, JUNK, type JkItem, type JkLevel, type JkOutcome, type JkPt } from "@vechirka/shared";
import type { Contact } from "planck";

/** Межі міцності зварних вузлів: сила, Н, і момент, Н·м */
export const JK_STRENGTH = { force: 8000, torque: 4000, smooth: 0.12, hz: 3 };

const DENSITY = { beam: 22, crate: 45, tyre: 14, cart: 60, safe: 70, rock: 40, basket: 25, ball: 6 };
/** Каменепад: перший камінь, інтервал, скільки чекати після останнього, с */
const ROCKS = { first: 1.5, every: 0.75, after: 3 };
/** Доставка: межа часу і скільки м'яч має пролежати в лунці, с */
const DELIVER = { limit: 20, settle: 0.6 };
const CART_SPEED = 3.2;
const SUB = 2;

/** Групи зіткнень: балки не зачіпають одна одну (вони й так зварені у вузлах) */
const BEAM_GROUP = -1;

interface Part {
  item: JkItem;
  body: Body | null;
  /** Пружина: до чого причеплені кінці */
  ends?: [{ body: Body; local: Vec2 }, { body: Body; local: Vec2 }];
  /** Кулька: до чого прив'язана */
  hold?: { body: Body; local: Vec2 };
}

interface Bond {
  joint: Joint;
  owner: string | null;
  at: JkPt;
  kind: "weld" | "spring";
  /** Згладжене навантаження: удари на мить не ламають вузол, а тривала вага — так */
  f: number;
  t: number;
  /** Обмотано скотчем */
  taped?: boolean;
  part?: Part;
}

export interface SimStep {
  done: JkOutcome | null;
}

/** Фізика одного рівня: будується з предметів гравців і крутиться, поки вантаж не доїде / не впаде */
export class JunkSim {
  world: World;
  ground: Body;
  parts: Part[] = [];
  bonds: Bond[] = [];
  cargo: Body[] = [];
  time = 0;
  events: [number, number, number][] = [];
  /** Власник деталі, вузол якої тріснув першим */
  weak: string | null = null;
  outcome: JkOutcome | null = null;
  private quakePhase = 0;
  private still = 0;
  private dropAt = 0;
  private landed = false;
  private holdStart = 0;
  private startX = 0;
  private crackCooldown = 0;
  /** Укриття: кошик, камені, скільки вже впало, влучання */
  private basket: Body | null = null;
  private rocks: Body[] = [];
  private hit = false;
  private inBasket = 0;

  constructor(
    private level: JkLevel,
    items: JkItem[],
    private random: () => number,
  ) {
    this.world = new World({ gravity: new Vec2(0, -10) });
    this.ground = this.world.createBody({ type: level.quake ? "kinematic" : "static" });
    for (const poly of level.ground)
      this.ground.createFixture({ shape: new Polygon(poly.map(([x, y]) => new Vec2(x, y))), friction: 0.9 });
    this.build(items);
    if (level.kind === "bridge") this.spawnCart();
    if (level.kind === "shelter") this.spawnBasket();
    if (level.kind === "deliver") this.spawnBall();
    this.world.on("begin-contact", (c: Contact) => this.onContact(c));
  }

  private onContact(c: Contact) {
    if (!this.basket || this.hit) return;
    const a = c.getFixtureA().getBody();
    const b = c.getFixtureB().getBody();
    const other = a === this.basket ? b : b === this.basket ? a : null;
    if (other && this.rocks.includes(other)) this.hit = true;
  }

  /** Кошик з яйцями: важкенький, щоб камінь, що влучив у дах, не зсунув його вбік */
  private spawnBasket() {
    const [x, y] = this.level.target!;
    const body = this.world.createBody({ type: "dynamic", position: new Vec2(x, y + 0.36) });
    body.createFixture({ shape: new Box(0.7, 0.35), density: DENSITY.basket, friction: 1 });
    this.basket = body;
    this.cargo.push(body);
  }

  private spawnRock() {
    const R = this.level.rocks!;
    const x = R.x0 + this.random() * (R.x1 - R.x0);
    const r = R.r * (0.85 + this.random() * 0.3);
    const body = this.world.createBody({ type: "dynamic", position: new Vec2(x, JUNK.h - 1), angle: this.random() * 6 });
    body.setLinearVelocity(new Vec2((this.random() - 0.5) * 1.2, -4));
    body.createFixture({ shape: new Circle(r), density: DENSITY.rock, friction: 0.6, restitution: 0.25 });
    this.rocks.push(body);
    this.cargo.push(body);
  }

  private spawnBall() {
    const [x, y] = this.level.start!;
    this.startX = x;
    const body = this.world.createBody({ type: "dynamic", position: new Vec2(x, y), bullet: true });
    body.createFixture({ shape: new Circle(0.5), density: DENSITY.ball, friction: 0.6, restitution: 0.3 });
    body.setLinearVelocity(new Vec2(this.level.push ?? 2, 0));
    body.setAngularVelocity(-(this.level.push ?? 2) / 0.5);
    this.cargo.push(body);
  }

  // ---------- Побудова ----------

  private build(items: JkItem[]) {
    /** Вузли: точка → тіла, що в ній сходяться */
    const nodes = new Map<string, { at: JkPt; bodies: { body: Body; owner: string | null }[] }>();
    const key = (p: JkPt) => `${Math.round(p[0] * 20)},${Math.round(p[1] * 20)}`;
    const node = (p: JkPt) => {
      const k = key(p);
      let n = nodes.get(k);
      if (!n) nodes.set(k, (n = { at: p, bodies: [] }));
      return n;
    };
    for (const b of this.level.bolts) node(b).bodies.push({ body: this.ground, owner: null });

    for (const item of items) {
      const part: Part = { item, body: null };
      this.parts.push(part);
      if (item.kind === "beam" && item.b) {
        const [ax, ay] = item.a;
        const [bx, by] = item.b;
        const len = Math.hypot(bx - ax, by - ay);
        const body = this.world.createBody({
          type: "dynamic",
          position: new Vec2((ax + bx) / 2, (ay + by) / 2),
          angle: Math.atan2(by - ay, bx - ax),
        });
        body.createFixture({
          shape: new Box(len / 2, JUNK.beamThick / 2),
          density: DENSITY.beam,
          friction: 0.8,
          filterGroupIndex: BEAM_GROUP,
        });
        part.body = body;
        node(item.a).bodies.push({ body, owner: item.owner });
        node(item.b).bodies.push({ body, owner: item.owner });
      } else if (item.kind === "crate") {
        const body = this.world.createBody({ type: "dynamic", position: new Vec2(...item.a), angle: item.angle ?? 0 });
        body.createFixture({ shape: new Box(JUNK.crate / 2, JUNK.crate / 2), density: DENSITY.crate, friction: 0.7 });
        part.body = body;
      } else if (item.kind === "tyre") {
        const body = this.world.createBody({ type: "dynamic", position: new Vec2(...item.a) });
        body.createFixture({ shape: new Circle(JUNK.tyreR), density: DENSITY.tyre, friction: 0.9, restitution: 0.55 });
        part.body = body;
      }
    }

    // Зварюємо все, що сходиться в одному вузлі: кожне тіло — з першим у вузлі
    for (const n of nodes.values()) {
      const [first, ...rest] = n.bodies;
      for (const other of rest) {
        if (other.body === first.body) continue;
        const joint = this.world.createJoint(new WeldJoint({ frequencyHz: JK_STRENGTH.hz, dampingRatio: 0.7 }, first.body, other.body, new Vec2(...n.at)));
        if (joint) this.bonds.push({ joint, owner: other.owner ?? first.owner, at: n.at, kind: "weld", f: 0, t: 0 });
      }
    }

    // Кульки: тягнуть угору балку, до кінця якої прив'язані
    for (const part of this.parts) {
      if (part.item.kind !== "balloon") continue;
      const body = nodes.get(key(part.item.a))?.bodies.find((b) => b.body !== this.ground)?.body;
      if (body) part.hold = { body, local: body.getLocalPoint(new Vec2(...part.item.a)) };
    }

    // Пружини: між тілами у вузлах на кінцях
    for (const part of this.parts) {
      const it = part.item;
      if (it.kind !== "spring" || !it.b) continue;
      const A = nodes.get(key(it.a))?.bodies[0]?.body;
      const B = nodes.get(key(it.b))?.bodies[0]?.body;
      if (!A || !B || A === B) continue;
      const pa = new Vec2(...it.a);
      const pb = new Vec2(...it.b);
      const joint = this.world.createJoint(
        new DistanceJoint({ frequencyHz: 2.2, dampingRatio: 0.15, collideConnected: true }, A, B, pa, pb),
      );
      if (!joint) continue;
      part.ends = [
        { body: A, local: A.getLocalPoint(pa) },
        { body: B, local: B.getLocalPoint(pb) },
      ];
      this.bonds.push({ joint, owner: it.owner, at: it.a, kind: "spring", f: 0, t: 0, part });
    }
  }

  private spawnCart() {
    const [sx, sy] = this.level.start!;
    this.startX = sx;
    const d = DENSITY.cart * this.level.load;
    const chassis = this.world.createBody({ type: "dynamic", position: new Vec2(sx, sy + 1.05) });
    chassis.createFixture({ shape: new Box(1.2, 0.3), density: d, friction: 0.6 });
    this.cargo.push(chassis);
    for (const dx of [-0.8, 0.8]) {
      const wheel = this.world.createBody({ type: "dynamic", position: new Vec2(sx + dx, sy + 0.5) });
      wheel.createFixture({ shape: new Circle(0.5), density: d * 0.5, friction: 1.2 });
      this.world.createJoint(
        new RevoluteJoint(
          { enableMotor: true, motorSpeed: -CART_SPEED / 0.5, maxMotorTorque: 900 * this.level.load },
          chassis,
          wheel,
          wheel.getPosition(),
        ),
      );
      this.cargo.push(wheel);
    }
  }

  /** Сейф з'являється над найвищою деталлю в зоні падіння */
  private dropSafe() {
    const x = this.level.dropX! + (this.random() - 0.5) * 0.6;
    let top = this.level.goalY!;
    for (const p of this.parts) {
      const b = p.body;
      if (!b) continue;
      for (let f = b.getFixtureList(); f; f = f.getNext()) {
        const aabb = f.getAABB(0);
        if (aabb.upperBound.x > x - 1.2 && aabb.lowerBound.x < x + 1.2) top = Math.max(top, aabb.upperBound.y);
      }
    }
    const safe = this.world.createBody({
      type: "dynamic",
      position: new Vec2(x, Math.min(JUNK.h - 1, top + (this.level.dropH ?? 1.6))),
      angle: (this.random() - 0.5) * 0.3,
    });
    safe.createFixture({ shape: new Box(0.6, 0.6), density: DENSITY.safe * this.level.load, friction: 0.8 });
    this.cargo.push(safe);
  }

  // ---------- Крок ----------

  step(dt: number): JkOutcome | null {
    if (this.outcome) return this.outcome;
    const h = dt / SUB;
    for (let s = 0; s < SUB; s++) {
      this.time += h;
      this.applyQuake(h);
      this.applyFans();
      this.applyWind();
      this.world.step(h, 10, 8);
      this.checkBonds(1 / h);
      this.cleanup();
    }
    this.crackCooldown = Math.max(0, this.crackCooldown - dt);
    const k = this.level.kind;
    this.outcome = k === "bridge" ? this.judgeBridge(dt) : k === "tower" ? this.judgeTower() : k === "shelter" ? this.judgeShelter() : this.judgeDeliver(dt);
    return this.outcome;
  }

  private applyQuake(h: number) {
    const A = this.level.quake;
    if (!A || this.time < 1.5) return;
    const w = Math.PI * 2 * 1.4;
    this.quakePhase += h;
    const amp = A * Math.min(1, (this.time - 1.5) / 2);
    this.ground.setLinearVelocity(new Vec2(amp * w * Math.cos(w * this.quakePhase), 0));
  }

  quakeOffset() {
    return this.ground.getPosition().x;
  }

  /** Вітер поривами: вмикається за секунду після старту, дме на все, що рухається */
  private applyWind() {
    const W = this.level.wind;
    if (!W || this.time < 1) return;
    const a = this.windNow();
    for (let b = this.world.getBodyList(); b; b = b.getNext()) {
      if (!b.isDynamic()) continue;
      b.applyForceToCenter(new Vec2(a * b.getMass(), 0), true);
    }
  }

  /** Поточна сила вітру, м/с² (0 — тиша) */
  windNow() {
    const W = this.level.wind;
    if (!W || this.time < 1) return 0;
    const ramp = Math.min(1, (this.time - 1) / 1.5);
    return W * ramp * (0.7 + 0.3 * Math.sin(this.time * 1.7) + 0.15 * Math.sin(this.time * 4.3));
  }

  private applyFans() {
    for (const p of this.parts)
      if (p.hold) p.hold.body.applyForce(new Vec2(0, JUNK.balloonLift), p.hold.body.getWorldPoint(p.hold.local), true);
    for (const p of this.parts) {
      if (p.item.kind !== "fan") continue;
      const [fx, fy] = p.item.a;
      const dir = p.item.angle ?? 0;
      const ux = Math.cos(dir);
      const uy = Math.sin(dir);
      for (let b = this.world.getBodyList(); b; b = b.getNext()) {
        if (!b.isDynamic()) continue;
        const c = b.getWorldCenter();
        const dx = c.x - fx;
        const dy = c.y - fy;
        const along = dx * ux + dy * uy;
        if (along <= 0 || along > JUNK.fanRange) continue;
        const side = Math.abs(-dx * uy + dy * ux);
        if (side > along * Math.tan(JUNK.fanHalf) + 0.5) continue;
        const k = 14 * (1 - along / JUNK.fanRange);
        const m = b.getMass();
        b.applyForceToCenter(new Vec2(ux * k * m, uy * k * m), true);
      }
    }
  }

  /** Навантаження вузла: 1 — межа, далі тріщить */
  private load(b: Bond) {
    const k = b.taped ? JUNK.tape : 1;
    return Math.max(b.f / (JK_STRENGTH.force * k), b.t / (JK_STRENGTH.torque * k));
  }

  private weakest(fresh = false): Bond | null {
    let best: Bond | null = null;
    for (const b of this.bonds) if (b.kind === "weld" && !(fresh && b.taped) && (!best || this.load(b) > this.load(best))) best = b;
    return best;
  }

  /** «Скотч»: обмотує найбільш навантажений вузол — він стає вдвічі міцнішим */
  tape(): boolean {
    const b = this.outcome ? null : this.weakest(true);
    if (!b) return false;
    b.taped = true;
    const a = b.joint.getAnchorA();
    this.events.push([JK_EVENT.tape, Math.round(a.x * 100), Math.round(a.y * 100)]);
    return true;
  }

  /** Найслабше місце для ТВ */
  stress(): [number, number, number] | undefined {
    const b = this.weakest();
    if (!b) return undefined;
    const a = b.joint.getAnchorA();
    return [Math.round(a.x * 100), Math.round(a.y * 100), Math.min(100, Math.round(this.load(b) * 100))];
  }

  private checkBonds(invDt: number) {
    for (let i = this.bonds.length - 1; i >= 0; i--) {
      const bond = this.bonds[i];
      if (bond.kind !== "weld") continue;
      bond.f += (bond.joint.getReactionForce(invDt).length() - bond.f) * JK_STRENGTH.smooth;
      bond.t += (Math.abs(bond.joint.getReactionTorque(invDt)) - bond.t) * JK_STRENGTH.smooth;
      if (this.load(bond) > 1) {
        this.world.destroyJoint(bond.joint);
        this.bonds.splice(i, 1);
        if (this.weak === null && bond.owner) this.weak = bond.owner;
        const a = bond.joint.getAnchorA();
        this.events.push([JK_EVENT.crack, Math.round(a.x * 100), Math.round(a.y * 100)]);
      }
    }
    // Пружина рветься, якщо її розтягли втричі
    for (let i = this.bonds.length - 1; i >= 0; i--) {
      const bond = this.bonds[i];
      if (bond.kind !== "spring") continue;
      const j = bond.joint as DistanceJoint;
      const len = j.getAnchorA().sub(j.getAnchorB()).length();
      if (len > j.getLength() * 3) {
        this.world.destroyJoint(j);
        this.bonds.splice(i, 1);
        if (bond.part) bond.part.ends = undefined;
        const a = j.getAnchorA();
        this.events.push([JK_EVENT.crack, Math.round(a.x * 100), Math.round(a.y * 100)]);
      }
    }
  }

  /** Те, що впало глибоко вниз, прибираємо */
  private cleanup() {
    for (const r of this.rocks)
      if (r.isActive() && r.getPosition().y < -3) r.setActive(false);
    for (const p of this.parts) {
      if (p.body && p.body.getPosition().y < -3) {
        for (const q of this.parts) if (q.hold?.body === p.body) q.hold = undefined;
        this.world.destroyBody(p.body);
        p.body = null;
      }
    }
  }

  private judgeBridge(dt: number): JkOutcome | null {
    const chassis = this.cargo[0];
    const pos = chassis.getPosition();
    const goal = this.level.goalX!;
    const edge = this.level.bolts[0][0];
    const progress = Math.max(0, Math.min(1, (pos.x - edge) / (goal - edge)));
    const top = Math.min(this.level.start![1], this.level.endY ?? this.level.start![1]);
    if (pos.x >= goal && pos.y > top - 1) {
      this.events.push([JK_EVENT.win, Math.round(pos.x * 100), Math.round(pos.y * 100)]);
      return { ok: true, progress: 1, weak: this.weak, reason: "goal" };
    }
    if (pos.y < top - 3.5) {
      if (pos.y < (this.level.water ?? 0) + 0.8)
        this.events.push([JK_EVENT.splash, Math.round(pos.x * 100), Math.round(pos.y * 100)]);
      // Чекаємо, поки візок долетить до низу — так ефектніше
      if (pos.y < 2.2 || chassis.getLinearVelocity().length() < 0.5) return { ok: false, progress, weak: this.weak, reason: "fell" };
      return null;
    }
    const v = chassis.getLinearVelocity().length();
    this.still = v < 0.25 && this.time > 2 ? this.still + dt : 0;
    if (this.still > 3) return { ok: false, progress, weak: this.weak, reason: "stuck" };
    if (this.time > JUNK.bridgeLimit) return { ok: false, progress, weak: this.weak, reason: "time" };
    return null;
  }

  private judgeTower(): JkOutcome | null {
    if (!this.dropAt) {
      if (this.time < 1) return null;
      this.dropSafe();
      this.dropAt = this.time;
      return null;
    }
    const safe = this.cargo[0];
    const pos = safe.getPosition();
    const goalY = this.level.goalY!;
    if (!this.landed) {
      // Приземлився: майже не рухається або минуло 2 секунди
      const t = this.time - this.dropAt;
      if ((t > 0.4 && safe.getLinearVelocity().length() < 1.5) || t > 2.5) {
        this.landed = true;
        this.holdStart = this.time;
        this.events.push([JK_EVENT.thud, Math.round(pos.x * 100), Math.round(pos.y * 100)]);
      }
      if (pos.y - 0.6 < goalY - 0.05 && t > 0.3)
        return { ok: false, progress: 0, weak: this.weak, reason: "dropped" };
      return null;
    }
    const held = this.time - this.holdStart;
    if (pos.y - 0.6 < goalY - 0.05) return { ok: false, progress: Math.min(1, held / JUNK.hold), weak: this.weak, reason: "dropped" };
    if (held >= JUNK.hold) {
      this.events.push([JK_EVENT.win, Math.round(pos.x * 100), Math.round(pos.y * 100)]);
      return { ok: true, progress: 1, weak: this.weak, reason: "held" };
    }
    return null;
  }

  private judgeShelter(): JkOutcome | null {
    const R = this.level.rocks!;
    const due = Math.min(R.count, Math.floor((this.time - ROCKS.first) / ROCKS.every) + 1);
    while (this.time >= ROCKS.first && this.rocks.length < due) this.spawnRock();
    const fell = this.rocks.length;
    const basket = this.basket!;
    const pos = basket.getPosition();
    const progress = Math.min(1, Math.max(0, (fell - 1) / R.count));
    const [tx, ty] = this.level.target!;
    if (this.hit) {
      this.events.push([JK_EVENT.smash, Math.round(pos.x * 100), Math.round(pos.y * 100)]);
      return { ok: false, progress, weak: this.weak, reason: "hit" };
    }
    // Кошик зіштовхнули або він перекинувся — яйця теж розбилися
    if (Math.abs(pos.x - tx) > 2.5 || pos.y < ty - 0.8 || Math.abs(basket.getAngle()) > 1.2) {
      this.events.push([JK_EVENT.smash, Math.round(pos.x * 100), Math.round(pos.y * 100)]);
      return { ok: false, progress, weak: this.weak, reason: "hit" };
    }
    const last = ROCKS.first + (R.count - 1) * ROCKS.every;
    if (fell >= R.count && this.time > last + ROCKS.after) {
      this.events.push([JK_EVENT.win, Math.round(pos.x * 100), Math.round(pos.y * 100)]);
      return { ok: true, progress: 1, weak: this.weak, reason: "sheltered" };
    }
    return null;
  }

  private deliverProgress(x: number) {
    const [b0, b1] = this.level.basket!;
    const goal = (b0 + b1) / 2;
    return Math.max(0, Math.min(1, (x - this.startX) / (goal - this.startX)));
  }

  private judgeDeliver(dt: number): JkOutcome | null {
    const ball = this.cargo[0];
    const pos = ball.getPosition();
    const [b0, b1, top] = this.level.basket!;
    if (pos.x > b0 && pos.x < b1 && pos.y < top) {
      this.inBasket += dt;
      if (this.inBasket >= DELIVER.settle) {
        this.events.push([JK_EVENT.win, Math.round(pos.x * 100), Math.round(pos.y * 100)]);
        return { ok: true, progress: 1, weak: this.weak, reason: "scored" };
      }
      return null;
    }
    this.inBasket = 0;
    const progress = Math.min(0.95, this.deliverProgress(pos.x));
    const low = (this.level.water ?? 0) + 0.6;
    // Упав у воду, а де води нема — опустився на три метри нижче кошика: звідти вже не підніметься
    const sunk = this.level.water !== null ? pos.y < low : pos.y < top - 3;
    if (sunk || pos.y < -1 || pos.x < -2 || pos.x > JUNK.w + 2) {
      if (this.level.water !== null && pos.y < low) this.events.push([JK_EVENT.splash, Math.round(pos.x * 100), Math.round(pos.y * 100)]);
      return { ok: false, progress, weak: this.weak, reason: "lost" };
    }
    const v = ball.getLinearVelocity().length();
    this.still = v < 0.2 && this.time > 1.5 ? this.still + dt : 0;
    if (this.still > 2.5) return { ok: false, progress, weak: this.weak, reason: "lost" };
    if (this.time > DELIVER.limit) return { ok: false, progress, weak: this.weak, reason: "time" };
    return null;
  }

  /** Що показати на ТВ: міст і доставка — прогрес, вежа — скільки ще тримати (-1 — сейф падає), укриття — скільки каменів лишилося */
  status(): number {
    if (this.level.kind === "shelter") return Math.max(0, this.level.rocks!.count - this.rocks.length);
    if (this.level.kind === "deliver") return this.inBasket > 0 ? 100 : Math.round(Math.min(0.95, this.deliverProgress(this.cargo[0].getPosition().x)) * 100);
    if (this.level.kind === "bridge") {
      const x = this.cargo[0].getPosition().x;
      const edge = this.level.bolts[0][0];
      return Math.round(Math.max(0, Math.min(1, (x - edge) / (this.level.goalX! - edge))) * 100);
    }
    if (!this.landed) return -1;
    return Math.max(0, Math.round((JUNK.hold - (this.time - this.holdStart)) * 10));
  }

  /** Позиції для кадру */
  snapshot(): { o: number[][]; c: number[][] } {
    const r = (v: number) => Math.round(v * 100);
    const o = this.parts.map((p) => {
      if (p.item.kind === "spring") {
        if (!p.ends) return [];
        const a = p.ends[0].body.getWorldPoint(p.ends[0].local);
        const b = p.ends[1].body.getWorldPoint(p.ends[1].local);
        return [r(a.x), r(a.y), r(b.x), r(b.y)];
      }
      if (p.item.kind === "fan") return [r(p.item.a[0]), r(p.item.a[1]), r(p.item.angle ?? 0)];
      if (p.item.kind === "balloon") {
        if (!p.hold) return [];
        const at = p.hold.body.getWorldPoint(p.hold.local);
        return [r(at.x), r(at.y), 0];
      }
      if (!p.body) return [];
      const pos = p.body.getPosition();
      return [r(pos.x), r(pos.y), r(p.body.getAngle())];
    });
    const c = this.cargo.map((b) => {
      const pos = b.getPosition();
      return [r(pos.x), r(pos.y), r(b.getAngle())];
    });
    return { o, c };
  }

  readEvents() {
    const e = this.events;
    this.events = [];
    return e;
  }

  /** Деталі, що вціліли: тіло ще є, і в балки лишився хоч один вузол */
  intactBy(owner: string) {
    let n = 0;
    for (const p of this.parts) {
      if (p.item.owner !== owner) continue;
      if (p.item.kind === "fan") n++;
      else if (p.item.kind === "balloon") n += p.hold ? 1 : 0;
      else if (p.item.kind === "spring") n += p.ends ? 1 : 0;
      else if (p.body && p.body.getPosition().y > -1) n++;
    }
    return n;
  }
}
