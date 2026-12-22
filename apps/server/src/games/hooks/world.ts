import { AABB, Box, Circle, FrictionJoint, MouseJoint, Polygon, Vec2, World, type Body, type Contact, type Fixture, type Shape } from "planck";
import { HK_EVENT, HOOKS, type HkScene, type HkShape, type HkThing, type HkTwist, type HkZone } from "@vechirka/shared";

export const HK_PHYS = {
  gravity: 12,
  /** Найбільша сила однієї руки, Н */
  force: 130,
  /** Маса «на одну руку»: вага w = 1 — рука несе легко, w = 2 — потрібні дві */
  mass: 6,
  /** Коли рук вистачає, гурт бере на себе цю частку ваги — нести легко; коли ні — річ стоїть як укопана */
  assist: 0.75,
  /** «Тверде зап'ястя»: момент, яким рука не дає речі провернутися */
  wrist: 26,
  /** Момент, яким кожна рука вирівнює річ */
  level: 45,
  moon: 0.4,
  wind: 5.5,
  /** Масляні рукавиці: скільки тримають, с */
  butter: 3,
  /** Зв'язані: довжина шнурка */
  cord: 7,
} as const;

const STEP = 1 / 60;

export interface Thing {
  id: number;
  look: string;
  name: string;
  body: Body;
  shapes: HkShape[];
  /** Вага «в руках» */
  w: number;
  grab: boolean;
  /** Звідки повертати, якщо випало за край */
  home: [number, number] | null;
  tag: string;
  tint?: number;
  label?: string;
  /** Довго не втримаєш (вівці!), с */
  slip?: number;
  /** Рука вирівнює річ до найближчого кута, кратного цьому (0 — не вирівнює) */
  snap: number;
  gone?: boolean;
  /** Хто торкався останнім */
  lastBy: string | null;
}

export interface Hand {
  id: string;
  bot: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  jx: number;
  jy: number;
  want: boolean;
  thing: Thing | null;
  local: Vec2;
  joint: MouseJoint | null;
  wrist: FrictionJoint | null;
  /** Гравець зник: рука нікого не тримає й не малюється */
  away: boolean;
  /** Скільки вже тримає, с, і до якого часу рука «слизька» */
  since: number;
  coolUntil: number;
  /** Натяг, 0…1 */
  strain: number;
  slips: number;
  /** Корисна робота, кинуте, найгучніший удар, час без діла — для нагород і підколів */
  work: number;
  drops: number;
  loud: number;
  idle: number;
}

export interface ThingSpec {
  look: string;
  name?: string;
  x: number;
  y: number;
  a?: number;
  shapes: HkShape[];
  w?: number;
  fixed?: boolean;
  grab?: boolean;
  friction?: number;
  bounce?: number;
  tag?: string;
  tint?: number;
  label?: string;
  slip?: number;
  /** false — не повертати, якщо впало */
  home?: boolean;
  /** Не котиться */
  upright?: boolean;
  bullet?: boolean;
  snap?: number;
  /** Такі речі проходять одна повз одну (стоять «у різних рядах») */
  layered?: boolean;
  /** Качка й каміння: пара «light»/«heavy» одне одного не чіпає, решту — так */
  lane?: "light" | "heavy";
}

const LANE = { none: 1, light: 2, heavy: 4 };

export const box = (x0: number, y0: number, x1: number, y1: number): HkShape => ({ p: [[x0, y0], [x1, y0], [x1, y1], [x0, y1]] });
export const rect = (w: number, h: number): HkShape => box(-w / 2, -h / 2, w / 2, h / 2);
export const disc = (r: number, x = 0, y = 0): HkShape => ({ c: [x, y, r] });

const area = (s: HkShape) => {
  if ("c" in s) return Math.PI * s.c[2] ** 2;
  let sum = 0;
  s.p.forEach(([x, y], i) => {
    const [nx, ny] = s.p[(i + 1) % s.p.length];
    sum += x * ny - nx * y;
  });
  return Math.abs(sum) / 2;
};

const toShape = (s: HkShape): Shape => ("c" in s ? new Circle(new Vec2(s.c[0], s.c[1]), s.c[2]) : new Polygon(s.p.map(([x, y]) => new Vec2(x, y))));

/** Фізичний світ одного замовлення: речі, руки, хват, умови зміни */
export class HooksWorld {
  world: World;
  ground: Body;
  things: Thing[] = [];
  zones: HkZone[] = [];
  hands: Hand[] = [];
  pairs: [number, number][] = [];
  time = 0;
  /** Росте, коли змінився склад сцени */
  version = 0;
  events: [number, number, number, number][] = [];
  /** Сила рук: росте, якщо хтось із бригади зник */
  power = 1;
  /** Чи можна вже хапати (поки читають умову — ні) */
  open = false;
  private nextId = 1;
  private acc = 0;
  private thudAt = 0;
  private byBody = new Map<Body, Thing>();
  onThud: ((t: Thing, force: number) => void) | null = null;

  constructor(
    public twist: HkTwist | null,
    public random: () => number,
  ) {
    this.world = new World({ gravity: new Vec2(0, -HK_PHYS.gravity * (twist === "moon" ? HK_PHYS.moon : 1)) });
    this.ground = this.world.createBody({ type: "static" });
    // Бічні стіни — високі, щоб закинуте за верх екрана повернулося
    for (const x of [-0.5, HOOKS.w + 0.5]) this.ground.createFixture({ shape: new Box(0.5, 40, new Vec2(x, 30)), friction: 0.2 });
    this.world.on("post-solve", (c: Contact, impulse) => this.onImpact(c, impulse.normalImpulses[0] ?? 0));
  }

  // ---------- Речі ----------

  add(spec: ThingSpec): Thing {
    const body = this.world.createBody({
      type: spec.fixed ? "static" : "dynamic",
      position: new Vec2(spec.x, spec.y),
      angle: spec.a ?? 0,
      linearDamping: 0.15,
      angularDamping: 0.5,
      fixedRotation: spec.upright,
      bullet: spec.bullet,
    });
    const w = spec.w ?? 1;
    const density = spec.fixed ? 0 : (w * HK_PHYS.mass) / spec.shapes.reduce((n, s) => n + area(s), 0);
    for (const s of spec.shapes) body.createFixture({ shape: toShape(s), density, friction: spec.friction ?? 0.6, restitution: spec.bounce ?? 0.08, filterGroupIndex: spec.layered ? -1 : 0, filterCategoryBits: LANE[spec.lane ?? "none"], filterMaskBits: spec.lane === "light" ? 0xffff & ~LANE.heavy : 0xffff });
    const t: Thing = {
      id: this.nextId++,
      look: spec.look,
      name: spec.name ?? spec.look,
      body,
      shapes: spec.shapes,
      w,
      grab: !spec.fixed && spec.grab !== false,
      home: spec.home === false || spec.fixed ? null : [spec.x, spec.y],
      tag: spec.tag ?? "",
      tint: spec.tint,
      label: spec.label,
      slip: spec.slip,
      snap: spec.snap ?? (spec.shapes.every((s) => "c" in s) ? 0 : Math.PI / 2),
      lastBy: null,
    };
    this.things.push(t);
    this.byBody.set(body, t);
    this.version++;
    return t;
  }

  remove(t: Thing) {
    for (const h of this.hands) if (h.thing === t) this.release(h, false);
    t.gone = true;
    this.things = this.things.filter((x) => x !== t);
    this.byBody.delete(t.body);
    this.world.destroyBody(t.body);
    this.version++;
  }

  of(body: Body) {
    return this.byBody.get(body) ?? null;
  }

  /** Скільки рук тримає річ */
  holders(t: Thing) {
    return this.hands.filter((h) => h.thing === t);
  }

  held(t: Thing) {
    return this.hands.some((h) => h.thing === t);
  }

  /** Скільки рук треба, щоб підняти */
  need(t: Thing) {
    const g = this.twist === "moon" ? HK_PHYS.moon : 1;
    return Math.max(1, Math.ceil((t.w * HK_PHYS.mass * HK_PHYS.gravity * g * 1.12) / (HK_PHYS.force * this.power)));
  }

  place(t: Thing, x: number, y: number, a = 0) {
    t.body.setTransform(new Vec2(x, y), a);
    t.body.setLinearVelocity(new Vec2(0, 0));
    t.body.setAngularVelocity(0);
    t.body.setAwake(true);
  }

  emit(type: number, x: number, y: number, force = 0) {
    if (this.events.length < 24) this.events.push([type, Math.round(x * 100), Math.round(y * 100), Math.round(force)]);
  }

  takeEvents() {
    const e = this.events;
    this.events = [];
    return e;
  }

  // ---------- Руки ----------

  addHand(id: string, i: number, n: number, bot = false): Hand {
    const h: Hand = {
      id,
      bot,
      x: (HOOKS.w * (i + 1)) / (n + 1),
      y: 14.5,
      vx: 0,
      vy: 0,
      jx: 0,
      jy: 0,
      want: false,
      away: false,
      thing: null,
      local: new Vec2(0, 0),
      joint: null,
      wrist: null,
      since: 0,
      coolUntil: 0,
      strain: 0,
      slips: 0,
      work: 0,
      drops: 0,
      loud: 0,
      idle: 0,
    };
    this.hands.push(h);
    return h;
  }

  anchor(h: Hand): Vec2 {
    return h.thing!.body.getWorldPoint(h.local);
  }

  /** Найближча точка речі, до якої дістає рука */
  private find(h: Hand): { t: Thing; p: Vec2 } | null {
    const R = HOOKS.reach;
    const near: Fixture[] = [];
    this.world.queryAABB(new AABB(new Vec2(h.x - R, h.y - R), new Vec2(h.x + R, h.y + R)), (f) => {
      if (this.byBody.get(f.getBody())?.grab) near.push(f);
      return true;
    });
    if (!near.length) return null;
    // Кілька речей одна на одній — беремо ту, чия середина ближче
    const mid = (f: Fixture) => Math.hypot(f.getBody().getPosition().x - h.x, f.getBody().getPosition().y - h.y);
    near.sort((a, b) => mid(a) - mid(b));
    for (const r of [0, R * 0.3, R * 0.6, R])
      for (let k = 0; k < (r ? 12 : 1); k++) {
        const p = new Vec2(h.x + Math.cos((k / 12) * Math.PI * 2) * r, h.y + Math.sin((k / 12) * Math.PI * 2) * r);
        const f = near.find((x) => !x.isSensor() && x.testPoint(p));
        if (f) return { t: this.byBody.get(f.getBody())!, p };
      }
    return null;
  }

  private tryGrab(h: Hand) {
    const hit = this.find(h);
    if (!hit) return;
    const { t, p } = hit;
    h.thing = t;
    h.local = t.body.getLocalPoint(p);
    h.since = 0;
    h.joint = this.world.createJoint(new MouseJoint({ maxForce: HK_PHYS.force * this.power, frequencyHz: 4.5, dampingRatio: 0.85 }, this.ground, t.body, p))!;
    h.wrist = this.world.createJoint(new FrictionJoint({ maxForce: 0, maxTorque: t.snap ? 4 : HK_PHYS.wrist }, this.ground, t.body, p))!;
    t.body.setAwake(true);
    t.lastBy = h.id;
    this.emit(HK_EVENT.grab, p.x, p.y);
    if (t.look === "sheep") this.emit(HK_EVENT.bleat, p.x, p.y);
  }

  release(h: Hand, slipped: boolean) {
    if (!h.thing) return;
    const at = this.anchor(h);
    if (h.joint) this.world.destroyJoint(h.joint);
    if (h.wrist) this.world.destroyJoint(h.wrist);
    // Кинуте з висоти — «руки-дірки»
    if (slipped || (at.y > 6 && h.thing.body.getLinearVelocity().length() < 3)) h.drops++;
    h.thing = null;
    h.joint = h.wrist = null;
    h.strain = 0;
    if (slipped) {
      h.slips++;
      h.coolUntil = this.time + 0.7;
    }
    this.emit(slipped ? HK_EVENT.slip : HK_EVENT.drop, at.x, at.y);
  }

  private moveHand(h: Hand, dt: number) {
    const k = Math.min(1, dt * 14);
    const jx = this.twist === "mirror" ? -h.jx : h.jx;
    h.vx += (jx * HOOKS.speed - h.vx) * k;
    h.vy += (h.jy * HOOKS.speed - h.vy) * k;
    h.x += h.vx * dt;
    h.y += h.vy * dt;
    for (const z of this.zones) {
      if (z.kind !== "nogo") continue;
      const [x0, y0, x1, y1] = z.r;
      if (h.x <= x0 || h.x >= x1 || h.y <= y0 || h.y >= y1) continue;
      // Виштовхуємо найкоротшим шляхом
      const d = [h.x - x0, x1 - h.x, h.y - y0, y1 - h.y];
      const i = d.indexOf(Math.min(...d));
      if (i === 0) h.x = x0;
      else if (i === 1) h.x = x1;
      else if (i === 2) h.y = y0;
      else h.y = y1;
    }
    h.x = Math.max(0.3, Math.min(HOOKS.w - 0.3, h.x));
    h.y = Math.max(0.6, Math.min(HOOKS.h - 0.6, h.y));
    if (h.thing) {
      const a = this.anchor(h);
      const dx = h.x - a.x;
      const dy = h.y - a.y;
      const d = Math.hypot(dx, dy);
      if (d > HOOKS.leash) {
        h.x = a.x + (dx / d) * HOOKS.leash;
        h.y = a.y + (dy / d) * HOOKS.leash;
      }
    }
  }

  // ---------- Крок ----------

  step(dt: number, each?: (dt: number) => void) {
    this.acc = Math.min(0.1, this.acc + dt);
    while (this.acc >= STEP) {
      this.acc -= STEP;
      this.tick(STEP);
      each?.(STEP);
    }
  }

  private tick(dt: number) {
    this.time += dt;
    for (const h of this.hands) {
      this.moveHand(h, dt);
      if ((!h.want || h.away) && h.thing) this.release(h, false);
      else if (h.want && !h.away && !h.thing && this.open && this.time >= h.coolUntil) this.tryGrab(h);
      const t = h.thing;
      if (!t) {
        h.idle += dt;
        continue;
      }
      h.idle = 0;
      h.since += dt;
      const limit = Math.min(t.slip ?? Infinity, this.twist === "butter" ? HK_PHYS.butter : Infinity);
      if (h.since > limit) {
        this.release(h, true);
        continue;
      }
      h.joint!.setTarget(new Vec2(h.x, h.y));
      t.body.setAwake(true);
      h.strain = Math.min(1, h.joint!.getReactionForce(1 / dt).length() / (HK_PHYS.force * this.power));
      h.work += Math.min(h.strain, 1) * t.body.getLinearVelocity().length() * dt;
    }
    for (const t of this.things) {
      if (!t.body.isDynamic()) continue;
      const n = this.holders(t).length;
      if (n && t.snap) this.level(t, n);
      if (n && n >= this.need(t)) t.body.applyForceToCenter(new Vec2(0, -this.world.getGravity().y * t.body.getMass() * HK_PHYS.assist), true);
    }
    for (const [i, j] of this.pairs) this.tie(this.hands[i], this.hands[j]);
    if (this.twist === "wind") {
      const gust = Math.sin(this.time * 0.9) * Math.max(0.25, Math.sin(this.time * 0.37 + 1)) * HK_PHYS.wind;
      for (const t of this.things) if (t.body.isDynamic()) t.body.applyForceToCenter(new Vec2(gust * t.body.getMass(), 0), false);
    }
    this.world.step(dt, 8, 4);
    for (const t of [...this.things]) {
      if (!t.home) continue;
      const p = t.body.getPosition();
      if (p.y < -2 || p.x < -1.5 || p.x > HOOKS.w + 1.5) this.place(t, t.home[0], Math.max(t.home[1] + 2, HOOKS.h - 1));
    }
  }

  /** Руки потроху ставлять річ рівно — інакше самотужки балку не розвернути */
  private level(t: Thing, n: number) {
    const a = t.body.getAngle();
    const err = a - Math.round(a / t.snap) * t.snap;
    const I = t.body.getInertia();
    const max = HK_PHYS.level * n;
    t.body.applyTorque(Math.max(-max, Math.min(max, -I * (45 * err + 9 * t.body.getAngularVelocity()))), true);
  }

  partner(h: Hand): Hand | null {
    const i = this.hands.indexOf(h);
    const pair = this.pairs.find((p) => p.includes(i));
    return pair ? (this.hands[pair[0] === i ? pair[1] : pair[0]] ?? null) : null;
  }

  private tie(a: Hand | undefined, b: Hand | undefined) {
    if (!a || !b) return;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const d = Math.hypot(dx, dy);
    if (d <= HK_PHYS.cord) return;
    // Людину бот за собою не тягне — поступається сам
    const share = a.bot === b.bot ? 0.5 : a.bot ? 1 : 0;
    const k = (d - HK_PHYS.cord) / d;
    a.x += dx * k * share;
    a.y += dy * k * share;
    b.x -= dx * k * (1 - share);
    b.y -= dy * k * (1 - share);
  }

  private onImpact(c: Contact, impulse: number) {
    if (impulse < 14 || this.time < this.thudAt) return;
    const a = this.of(c.getFixtureA().getBody());
    const b = this.of(c.getFixtureB().getBody());
    const t = a && a.body.isDynamic() ? a : b;
    if (!t) return;
    this.thudAt = this.time + 0.09;
    const m = c.getWorldManifold(null);
    const p = m?.points[0] ?? t.body.getPosition();
    this.emit(HK_EVENT.thud, p.x, p.y, Math.min(100, impulse));
    const by = this.hands.find((h) => h.id === t.lastBy);
    if (by && impulse > by.loud) by.loud = impulse;
    this.onThud?.(t, impulse);
  }

  // ---------- Для кадрів ----------

  scene(): HkScene {
    return {
      v: this.version,
      zones: this.zones,
      things: this.things.map((t): HkThing => {
        const p = t.body.getPosition();
        return {
          id: t.id,
          look: t.look,
          shapes: t.shapes,
          ...(t.body.isStatic() ? { at: [p.x, p.y, t.body.getAngle()] as [number, number, number] } : {}),
          ...(t.tint === undefined ? {} : { tint: t.tint }),
          ...(t.label === undefined ? {} : { label: t.label }),
        };
      }),
    };
  }

  snapshot(): number[] {
    const out: number[] = [];
    for (const t of this.things) {
      if (t.body.isStatic()) continue;
      const p = t.body.getPosition();
      out.push(t.id, Math.round(p.x * 100), Math.round(p.y * 100), Math.round(t.body.getAngle() * 100));
    }
    return out;
  }
}
