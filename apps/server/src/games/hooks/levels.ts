import { Box, RevoluteJoint, RopeJoint, Vec2, type Body } from "planck";
import { HK_EVENT, HOOKS, type HkOrderId, type HkShape } from "@vechirka/shared";
import { box, disc, rect, type Hand, type HooksWorld, type Thing } from "./world.ts";

/**
 * Замовлення «Рук-гаків». Кожне розставляє речі у світі й щокроку каже, скільки зроблено.
 * jobs — підказка ботам: що взяти, за яке місце і куди вести (людям її не показують).
 */
export interface Job {
  thing: Thing;
  /** За яку точку речі братися (місцеві координати) */
  at?: [number, number];
  /** Або за будь-яку з цих точок */
  grips?: [number, number][];
  /** Скільки рук тут зайві вже не потрібні */
  hands: number;
  /** Куди вести руку; "drop" — відпустити; "wait" — тримати на місці */
  to: (h: Hand) => [number, number] | "drop" | "wait";
}

export interface Level {
  /** Крок замовлення; повертає частку зробленого, 1 — готово */
  step(dt: number): number;
  /** Зроблено / треба */
  count?: () => [number, number];
  /** Скільки ще протримати, 0…1 (null — не час) */
  hold?: () => number | null;
  extra?: () => number[];
  jobs(): Job[];
}

const G = 1; // верх підлоги
/** Скільки рук бере на себе важка річ */
const crew = (n: number) => Math.max(2, Math.round(n * 0.55));

const pos = (t: Thing) => t.body.getPosition();
const speed = (t: Thing) => t.body.getLinearVelocity().length();
const calm = (t: Thing) => speed(t) < 0.35 && Math.abs(t.body.getAngularVelocity()) < 0.35;
const inside = (x: number, y: number, r: readonly number[]) => x > r[0] && x < r[2] && y > r[1] && y < r[3];

const floor = (w: HooksWorld) => w.add({ look: "floor", x: 0, y: 0, shapes: [box(0, -1, HOOKS.w, G)], fixed: true, friction: 0.8 });
const block = (w: HooksWorld, look: string, x0: number, y0: number, x1: number, y1: number, more: { friction?: number; label?: string; tint?: number } = {}) =>
  w.add({ look, x: (x0 + x1) / 2, y: (y0 + y1) / 2, shapes: [rect(x1 - x0, y1 - y0)], fixed: true, friction: 0.7, ...more });

/** Де має бути рука, щоб річ прийшла в точку (x, y), потроху вирівнюючись */
const upright = (h: Hand, x: number, y: number): [number, number] => {
  const t = h.thing!;
  const now = t.body.getAngle();
  const snap = t.snap || Math.PI * 2;
  const a = now - (now - Math.round(now / snap) * snap) * 0.2;
  return [x + h.local.x * Math.cos(a) - h.local.y * Math.sin(a), y + h.local.x * Math.sin(a) + h.local.y * Math.cos(a)];
};

/** Піднести річ по висоті cruise і поставити в (gx, gy) */
function carry(t: Thing, h: Hand, gx: number, gy: number, cruise: number, tol = 0.8, near = 0.5): [number, number] | "drop" {
  const p = pos(t);
  if (Math.abs(gx - p.x) > (p.y < cruise - 0.4 ? tol * 2.5 : tol)) {
    if (p.y < cruise - 0.9) return upright(h, p.x + Math.sign(gx - p.x) * 0.15, cruise + 0.6);
    return upright(h, gx, cruise);
  }
  // Уже на щось оперлось, а рука тисне вниз — досить
  if (h.strain > 0.8 && speed(t) < 0.3 && h.y < t.body.getWorldPoint(h.local).y - 0.5) return "drop";
  if (p.y > gy + near) return upright(h, gx, Math.max(gy, p.y - 1.6));
  return "drop";
}

/** Місця й речі, які взаємозамінні: кожному місцю — найближча вільна (верхня в купі — перша) */
function assign(w: HooksWorld, slots: number[], things: Thing[]): Thing[] {
  const free = new Set(things);
  return slots.map((x) => {
    const cost = (t: Thing) => Math.abs(pos(t).x - x) - pos(t).y * 0.8 - (w.held(t) ? 4 : 0);
    const best = [...free].sort((a, b) => cost(a) - cost(b))[0];
    free.delete(best);
    return best;
  });
}

/** Таймер «протримай»: чужі дрижання не скидають одразу, а потроху з'їдають */
class Keep {
  v = 0;
  constructor(private need: number) {}
  step(ok: boolean, dt: number) {
    this.v = Math.max(0, Math.min(this.need, this.v + (ok ? dt : -dt * 2)));
    return this.v >= this.need;
  }
  get left() {
    return this.v > 0 ? 1 - this.v / this.need : null;
  }
}

type Build = (w: HooksWorld, n: number) => Level;

// ---------- Сміттєвий баскетбол ----------

const TRASH: { look: string; name: string; bin: number; shapes: HkShape[] }[] = [
  { look: "bottle", name: "Пляшка", bin: 0, shapes: [rect(0.55, 1.5)] },
  { look: "jar", name: "Банка", bin: 0, shapes: [rect(0.95, 1.15)] },
  { look: "bulb", name: "Лампочка", bin: 0, shapes: [disc(0.5)] },
  { look: "carton", name: "Коробка", bin: 1, shapes: [rect(1.3, 1)] },
  { look: "news", name: "Газета", bin: 1, shapes: [rect(1.5, 0.5)] },
  { look: "roll", name: "Рулон", bin: 1, shapes: [disc(0.55)] },
  { look: "fish", name: "Риб'ячий скелет", bin: 2, shapes: [rect(1.5, 0.6)] },
  { look: "banana", name: "Шкірка", bin: 2, shapes: [disc(0.5)] },
  { look: "apple", name: "Недогризок", bin: 2, shapes: [disc(0.45)] },
];

const sort: Build = (w, n) => {
  floor(w);
  block(w, "shelf", 0, 8.4, 8.6, 9);
  block(w, "lip", 8.2, 9, 8.6, 9.6);
  const X = [13, 20, 27];
  const labels = ["СКЛО", "ПАПІР", "РИБА Й КО"];
  X.forEach((x, i) =>
    w.add({ look: "bin", x, y: G, shapes: [box(-2.6, 0, 2.6, 0.3), box(-2.6, 0.3, -2.25, 3.2), box(2.25, 0.3, 2.6, 3.2)], fixed: true, tint: i, label: labels[i] }),
  );
  const total = 8 + n;
  const bag = Array.from({ length: total }, (_, i) => TRASH[(i * 4 + Math.floor(w.random() * 9)) % 9]);
  let spawned = 0;
  let done = 0;
  let next = 0;
  const live: Thing[] = [];
  const bad = new Map<Thing, number>();
  return {
    step() {
      if (spawned < total && live.length < n + 2 && w.time >= next) {
        const k = bag[spawned++];
        live.push(w.add({ look: k.look, name: k.name, x: 1.6 + w.random() * 4.5, y: 16.5, a: w.random() * 3, shapes: k.shapes, w: 0.45, tag: String(k.bin), bounce: 0.25 }));
        next = w.time + 0.8;
      }
      for (const t of [...live]) {
        const p = pos(t);
        const i = X.findIndex((x) => inside(p.x, p.y, [x - 2.25, G, x + 2.25, G + 2.6]));
        if (i < 0 || w.held(t)) continue;
        if (String(i) === t.tag) {
          done++;
          w.emit(HK_EVENT.good, p.x, p.y);
          live.splice(live.indexOf(t), 1);
          w.remove(t);
        } else if (w.time > (bad.get(t) ?? 0)) {
          // Не той бак — плюється назад
          bad.set(t, w.time + 1);
          w.emit(HK_EVENT.bad, p.x, p.y);
          t.body.setLinearVelocity(new Vec2(-6 - w.random() * 3, 15 * (w.twist === "moon" ? 0.65 : 1)));
          t.body.setAngularVelocity((w.random() - 0.5) * 14);
        }
      }
      return done / total;
    },
    count: () => [done, total],
    jobs: () => live.map((t) => ({ thing: t, hands: 1, to: () => {
      const p = pos(t);
      if (Math.abs(p.x - X[+t.tag]) < 1.2 && p.y > 4.5 && Math.abs(t.body.getLinearVelocity().x) < 3.5) return "drop";
      // Спершу через бортик полиці, тоді до свого бака
      if (p.x < 9.4 && p.y > 8 && p.y < 10.6) return [p.x + 0.2, 13];
      if (p.x < 9.4 && p.y < 8) return p.x > 9 ? [p.x + 0.4, 7] : [10.2, 5];
      return p.y < 5 ? [Math.min(p.x, 30.8), 7.5] : [X[+t.tag], 6.8];
    } })),
  };
};

// ---------- Качка в колодязі ----------

const well: Build = (w, n) => {
  floor(w);
  const [x0, x1, rim] = [13.5, 18.5, 10];
  block(w, "wellwall", x0 - 0.7, G, x0, rim);
  block(w, "wellwall", x1, G, x1 + 0.7, rim);
  w.zones.push({ kind: "nogo", r: [x0 - 0.7, 0, x1 + 0.7, rim + 0.3] }, { kind: "water", r: [x0, G, x1, rim] });
  const start = G + 3.1 + (8 - n) * 0.12;
  const goal = rim - 0.55;
  const duck = w.add({ look: "duck", name: "Качка", x: 16, y: start, shapes: [disc(0.62)], w: 0.25, grab: false, friction: 0.2, lane: "light" });
  const stones: Thing[] = [];
  const count = 13;
  for (let i = 0; i < count; i++) {
    const r = 0.85 + ((i * 7) % 5) * 0.07;
    const left = i % 2 === 0;
    const k = Math.floor(i / 2);
    const x = left ? 1.6 + (k % 4) * 2.4 : 30.4 - (k % 4) * 2.4;
    const pts = Array.from({ length: 7 }, (_, j): [number, number] => {
      const a = (j / 7) * Math.PI * 2;
      const q = r * (0.93 + ((i + j * 3) % 4) * 0.04);
      return [Math.cos(a) * q, Math.sin(a) * q];
    });
    stones.push(w.add({ look: "stone", name: "Каменюка", x, y: G + 1 + Math.floor(k / 4) * 2, shapes: [{ p: pts }], w: 0.75 + r * 0.25, friction: 0.7, tint: i % 3, lane: "heavy" }));
  }
  let level = start;
  const wet = new Set<Thing>();
  const inWell = (t: Thing) => {
    const p = pos(t);
    return p.x > x0 && p.x < x1 && p.y < rim;
  };
  return {
    step(dt) {
      let vol = 0;
      for (const t of stones) {
        if (!inWell(t)) continue;
        const p = pos(t);
        if (p.y < level) {
          if (!wet.has(t)) {
            wet.add(t);
            w.emit(HK_EVENT.splash, p.x, level, 60);
          }
          vol += 2.95;
          const v = t.body.getLinearVelocity();
          t.body.setLinearVelocity(new Vec2(v.x * 0.96, Math.max(v.y, -3.5)));
        }
      }
      const want = start + vol / (x1 - x0);
      level += (want - level) * Math.min(1, dt * 3);
      const d = pos(duck);
      const sub = Math.max(0, Math.min(1, (level + 0.5 - d.y) / 1.1));
      const g = -w.world.getGravity().y;
      duck.body.applyForceToCenter(new Vec2((16 - d.x) * 1.2, duck.body.getMass() * g * 2.1 * sub), true);
      const v = duck.body.getLinearVelocity();
      duck.body.setLinearVelocity(new Vec2(v.x * 0.97, v.y * 0.94));
      duck.body.setAngularVelocity(duck.body.getAngularVelocity() * 0.9 - duck.body.getAngle() * 0.4);
      return Math.min(1, (level - start) / (goal - start - 0.05));
    },
    extra: () => [Math.round(level * 100)],
    jobs: () =>
      stones
        .filter((t) => !inWell(t))
        .map((t) => ({ thing: t, hands: w.need(t), to: (h) => {
            const p = pos(t);
            if (Math.abs(p.x - 16) < 1.2 && p.y > rim + 0.6 && speed(t) < 4) return "drop";
            // Спершу вгору — і лише тоді над колодязь
            return p.y < rim + 1.2 && Math.abs(p.x - 16) > 1.5 ? upright(h, p.x < 16 ? Math.min(p.x, 10.6) : Math.max(p.x, 21.4), rim + 2.8) : upright(h, 16, rim + 2.4);
          } })),
  };
};

// ---------- Вежа до лінії ----------

const tower: Build = (w, n) => {
  floor(w);
  block(w, "pedestal", 12.3, G, 19.7, G + 0.6);
  const line = G + 0.6 + (n <= 2 ? 6 : n <= 4 ? 7.2 : 8.6);
  w.zones.push({ kind: "line", r: [10.5, line, 21.5, line], label: "СЮДИ" });
  const kit: [string, string, number, number, number][] = [
    ["crate", "Ящик", 2.3, 2.3, 0.9],
    ["crate", "Ящик", 2.3, 2.3, 0.9],
    ["fridge", "Холодильник", 2, 3.3, 1.7],
    ["tv", "Телевізор", 2.4, 1.8, 0.8],
    ["mattress", "Матрац", 4.8, 0.9, 0.8],
    ["books", "Книжки", 1.9, 1.1, 0.7],
    ["suitcase", "Валіза", 2.7, 1.7, 0.8],
    ["crate", "Ящик", 2.1, 2.1, 0.8],
    ["cactus", "Кактус", 1.2, 1.7, 0.45],
  ];
  const slots = [2, 5, 8.2, 24, 27, 30, 3.5, 28.5, 25];
  const parts = kit.map(([look, name, a, b, m], i) => w.add({ look, name, x: slots[i], y: G + b / 2 + (i > 5 ? 3.6 : 0.1), shapes: [rect(a, b)], w: m, friction: 0.85, bounce: 0 }));
  const size = new Map(parts.map((t, i) => [t, [kit[i][2], kit[i][3]] as const]));
  const keep = new Keep(2.4);
  const top = (t: Thing) => {
    const [a, b] = size.get(t)!;
    const c = Math.abs(Math.cos(t.body.getAngle()));
    const s = Math.abs(Math.sin(t.body.getAngle()));
    return pos(t).y + (b * c + a * s) / 2;
  };
  const stacked = () => parts.filter((t) => pos(t).x > 12 && pos(t).x < 20 && !w.held(t) && speed(t) < 1.2);
  const height = () => stacked().reduce((m, t) => Math.max(m, top(t)), G + 0.6);
  // Ботам: широке вниз, вузьке нагору
  const order = [4, 0, 1, 6, 2, 7, 3, 5, 8].map((i) => parts[i]);
  return {
    step(dt) {
      const h = height();
      const best = stacked().find((t) => top(t) === h);
      const still = h >= line - 0.05 && !!best && calm(best) && !w.hands.some((x) => x.thing);
      if (keep.step(still, dt)) return 1;
      return Math.min(0.95, Math.max(0, (h - G - 0.6) / (line - G - 0.6)) * 0.95);
    },
    hold: () => keep.left,
    jobs() {
      const h = height();
      if (h >= line - 0.05) return [];
      const t = order.find((x) => !stacked().includes(x) || w.held(x));
      if (!t) return [];
      const [, b] = size.get(t)!;
      return [{ thing: t, at: [0, b / 2 - 0.3], hands: w.need(t), to: (x) => carry(t, x, 16, h + b / 2 + 0.12, h + b / 2 + 1.6, 0.18) }];
    },
  };
};

// ---------- Хом'як у пральці ----------

const drum: Build = (w, n) => {
  floor(w);
  const [cx, cy, R] = [16, 9.4, 6.5];
  const shapes: HkShape[] = [];
  /** Обід з отвором: сегменти-бруски по колу */
  const ring = (r: number, segs: number, gapAt: number, gap: number) => {
    const arc = Math.PI * 2 - gap / r;
    const half = arc / segs / 2;
    for (let i = 0; i < segs; i++) {
      const a = gapAt + gap / r / 2 + half * (2 * i + 1);
      const c = [Math.cos(a), Math.sin(a)];
      const l = r * Math.tan(half) + 0.06;
      const corner = (u: number, v: number): [number, number] => [c[0] * (r + u) - c[1] * v, c[1] * (r + u) + c[0] * v];
      shapes.push({ p: [corner(-0.17, -l), corner(0.17, -l), corner(0.17, l), corner(-0.17, l)] });
    }
  };
  const gaps = [Math.PI / 2, -2.4, 0.5];
  const rim = Array.from({ length: 12 }, (_, i): [number, number] => {
    const a = gaps[2] + 0.4 + (i * (Math.PI * 2 - 0.8)) / 11;
    return [Math.cos(a) * R, Math.sin(a) * R];
  });
  ring(2.1, 11, gaps[0], 1.9);
  ring(4.3, 20, gaps[1], 1.9);
  ring(R, 30, gaps[2], 2);
  // Перегородки поруч з отворами: хом'як не проскочить повз навмання
  for (const [r0, r1, a] of [[2.1, 4.3, gaps[1] - 0.5], [4.3, R, gaps[2] - 0.36]] as const) {
    const c = [Math.cos(a), Math.sin(a)];
    const pt = (r: number, v: number): [number, number] => [c[0] * r - c[1] * v, c[1] * r + c[0] * v];
    shapes.push({ p: [pt(r0, -0.13), pt(r1, -0.13), pt(r1, 0.13), pt(r0, 0.13)] });
  }
  const wheel = w.add({ look: "drum", name: "Барабан", x: cx, y: cy, shapes, w: 3, snap: 0, friction: 0.5, home: false });
  wheel.body.setAngularDamping(1.6);
  const heavy = Math.max(1, n * 0.42);
  w.world.createJoint(new RevoluteJoint({ enableMotor: true, motorSpeed: 0, maxMotorTorque: 330 * heavy }, w.ground, wheel.body, new Vec2(cx, cy)));
  const pet = w.add({ look: "hamster", name: "Хом'як", x: cx, y: cy - 1, shapes: [disc(0.55)], w: 0.3, grab: false, friction: 0.4, bullet: true, bounce: 0.1, home: false });
  block(w, "cushion", 9.5, G, 22.5, G + 0.5);
  const far = () => Math.hypot(pos(pet).x - cx, pos(pet).y - cy);
  const stage = () => (far() < 2.1 ? 0 : far() < 4.3 ? 1 : far() < R ? 2 : 3);
  let best = 0;
  let way = 1;
  return {
    step() {
      const s = stage();
      if (s > best) {
        best = s;
        w.emit(HK_EVENT.good, pos(pet).x, pos(pet).y);
      }
      return s === 3 && far() > R + 0.5 ? 1 : s / 3;
    },
    count: () => [Math.min(3, stage()), 3],
    jobs() {
      const s = Math.min(2, stage());
      // Отвір — униз; крутимо туди, де ближче, але не крізь перегородку
      let d = -Math.PI / 2 - (gaps[s] + wheel.body.getAngle());
      d = Math.atan2(Math.sin(d), Math.cos(d));
      if (s > 0 && d < -0.25) d += Math.PI * 2;
      // Отвір якраз навпроти: однаково куди, аби всі в один бік
      if (s === 0 && Math.abs(d) > 2.6) d = Math.abs(d) * way;
      const dir = Math.sign(d);
      way = dir;
      return [
        {
          thing: wheel,
          hands: 8,
          // За зовнішній обід: у внутрішнього кільця плече закоротке
          grips: rim,
          to: (h) => {
            const a = w.anchor(h);
            const now = Math.atan2(a.y - cy, a.x - cx);
            const lead = Math.min(0.42, Math.abs(d) + 0.1) * dir;
            const r = Math.hypot(a.x - cx, a.y - cy);
            return [cx + Math.cos(now + lead) * r, cy + Math.sin(now + lead) * r];
          },
        },
      ];
    },
  };
};

// ---------- Піаніно на балкон ----------

const piano: Build = (w, n) => {
  floor(w);
  block(w, "house", 22.5, G, HOOKS.w, 7.4);
  block(w, "rail", 22.5, 7.4, 22.8, 8.5);
  w.add({ look: "tree", x: 13, y: G, shapes: [box(-0.4, 0, 0.4, 4), disc(2.1, 0, 5.2)], fixed: true, friction: 0.3 });
  const goal = [22.9, 7.4, HOOKS.w, 11.5] as const;
  w.zones.push({ kind: "goal", r: [...goal], label: "БАЛКОН" });
  const k = crew(n);
  const t = w.add({ look: "piano", name: "Піаніно", x: 5, y: G + 1.4, shapes: [rect(4.2, 2.7)], w: k * 1.5, snap: Math.PI * 2, friction: 0.7 });
  const keep = new Keep(1);
  return {
    step(dt) {
      const p = pos(t);
      if (keep.step(inside(p.x, p.y, goal) && !w.held(t) && calm(t), dt)) return 1;
      return Math.min(0.95, Math.max(0, ((p.x - 5) / 20) * 0.6 + Math.min(1, Math.max(0, (p.y - 2.4) / 6)) * 0.35));
    },
    hold: () => keep.left,
    jobs: () =>
      inside(pos(t).x, pos(t).y, goal) && pos(t).y < 10.2
        ? []
        : [{ thing: t, at: [w.holders(t).length % 2 ? 1.7 : -1.7, 1.1], hands: 8, to: (h) => carry(t, h, 27.4, 8.9, 11.2, 1.6, 1.3) }],
  };
};

// ---------- Вареники на стіл ----------

const soup: Build = (w) => {
  floor(w);
  block(w, "counter", 13.2, G, 15.2, 5.4);
  const top = 4.6;
  block(w, "table", 21.5, top - 0.5, 31, top);
  const pot = w.add({
    look: "pot",
    name: "Каструля",
    x: 5.5,
    y: G,
    shapes: [box(-2, 0, 2, 0.35), box(-2, 0.35, -1.65, 2.5), box(1.65, 0.35, 2, 2.5), box(-2.8, 1.7, -2, 2), box(2, 1.7, 2.8, 2)],
    w: 2,
    snap: Math.PI * 2,
    friction: 0.8,
    bounce: 0,
  });
  const total = 12;
  const need = 9;
  const food = Array.from({ length: total }, (_, i) =>
    w.add({ look: "dumpling", name: "Вареник", x: 4.4 + (i % 4) * 0.74, y: G + 0.8 + Math.floor(i / 4) * 0.75, shapes: [disc(0.35)], w: 0.07, friction: 0.7, bounce: 0.05, tag: "food" }),
  );
  const inPot = (t: Thing) => {
    const q = pot.body.getLocalPoint(pos(t));
    return q.x > -1.75 && q.x < 1.75 && q.y > 0.2 && q.y < 2.7;
  };
  const keep = new Keep(1.2);
  const onTable = () => pos(pot).x > 23 && pos(pot).x < 30 && pos(pot).y > top - 0.2 && pos(pot).y < top + 0.5 && Math.abs(pot.body.getAngle()) < 0.3;
  const have = () => food.filter(inPot).length;
  return {
    step(dt) {
      const c = have();
      if (keep.step(onTable() && !w.held(pot) && calm(pot) && c >= need, dt)) return 1;
      return Math.min(0.95, Math.max(0, Math.min(1, (pos(pot).x - 5.5) / 20)) * 0.7 * Math.min(1, c / need) + (onTable() ? 0.25 * Math.min(1, c / need) : 0));
    },
    count: () => [have(), need],
    hold: () => keep.left,
    jobs() {
      const out: Job[] = [];
      if (!onTable()) {
        // Спершу гурт збирає ручки, тоді несе
        const both = w.holders(pot).length >= 2;
        for (const s of [-1, 1])
          out.push({ thing: pot, at: [2.4 * s, 1.85], hands: 1, to: (h) => {
              if (!both) return "wait";
              // Несемо потихеньку: ціль щоразу трохи попереду
              const to = carry(pot, h, 26, top + 0.1, 7.2, 1);
              if (to === "drop") return to;
              const a = w.anchor(h);
              const d = Math.hypot(to[0] - a.x, to[1] - a.y);
              const k = Math.min(1, 0.55 / Math.max(0.01, d));
              return [a.x + (to[0] - a.x) * k, a.y + (to[1] - a.y) * k];
            } });
      }
      if (onTable() || have() < need)
        for (const t of food) if (!inPot(t)) out.push({ thing: t, hands: 1, to: () => (Math.abs(pos(t).x - pos(pot).x) < 1 && pos(t).y > pos(pot).y + 2.6 ? "drop" : [pos(pot).x, pos(pot).y + 4]) });
      return out;
    },
  };
};

// ---------- Ваги впертого аптекаря ----------

const LOAD = [
  ["pillow", "Подушка", 2.2, 1.3],
  ["nail", "Цвях", 0.7, 1.7],
  ["kettle", "Гиря", 1.5, 1.6],
  ["iron", "Праска", 1.8, 1.2],
  ["bear", "Ведмедик", 1.5, 1.6],
  ["brick", "Цеглина", 1.9, 1],
  ["cake", "Торт", 1.8, 1.2],
  ["books", "Енциклопедія", 1.7, 1.2],
] as const;

/** Набір ваг, який точно ділиться порівну */
export function evenLoad(count: number, random: () => number): { kg: number[]; left: Set<number> } {
  for (;;) {
    const a = Array.from({ length: count / 2 }, () => 1 + Math.floor(random() * 9));
    const b = Array.from({ length: count / 2 - 1 }, () => 1 + Math.floor(random() * 9));
    const rest = a.reduce((x, y) => x + y, 0) - b.reduce((x, y) => x + y, 0);
    if (rest < 1 || rest > 9) continue;
    const all = [...a.map((kg) => ({ kg, l: true })), ...[...b, rest].map((kg) => ({ kg, l: false }))];
    // Перемішуємо, щоб сусіди не видавали розгадку
    for (let i = all.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [all[i], all[j]] = [all[j], all[i]];
    }
    return { kg: all.map((x) => x.kg), left: new Set(all.flatMap((x, i) => (x.l ? [i] : []))) };
  }
}

const scales: Build = (w, n) => {
  floor(w);
  const [cx, cy, arm] = [16, 6, 7];
  const tray = (s: number): HkShape[] => [box(s * arm - 3, -0.15, s * arm + 3, 0.2), box(s * arm - 3, 0.2, s * arm - 2.7, 1.3), box(s * arm + 2.7, 0.2, s * arm + 3, 1.3)];
  block(w, "post", cx - 0.35, G, cx + 0.35, cy - 0.2);
  const beam = w.add({ look: "beam", x: cx, y: cy, shapes: [box(-arm + 3, -0.12, arm - 3, 0.12), ...tray(-1), ...tray(1)], w: 1, grab: false, friction: 0.95, home: false });
  beam.body.setType("kinematic");
  const count = n <= 3 ? 6 : 8;
  const { kg, left } = evenLoad(count, w.random);
  const spots = [1.4, 3.8, 28.2, 30.6, 1.4, 30.6, 3.8, 28.2];
  const items = kg.map((m, i) => {
    const [look, name, a, b] = LOAD[i];
    return w.add({ look, name: `${name}, ${m} кг`, x: spots[i], y: G + b / 2 + 0.1 + (i > 3 ? 2 : 0), shapes: [rect(a, b)], w: 0.3 + m * 0.085, friction: 0.95, bounce: 0, label: String(m) });
  });
  const side = (t: Thing) => {
    const q = beam.body.getLocalPoint(pos(t));
    if (w.held(t) || q.y < 0 || q.y > 5) return 0;
    return Math.abs(q.x + arm) < 3 ? -1 : Math.abs(q.x - arm) < 3 ? 1 : 0;
  };
  const sums = () => {
    const s = [0, 0];
    items.forEach((t, i) => {
      const k = side(t);
      if (k) s[k < 0 ? 0 : 1] += kg[i];
    });
    return s;
  };
  const keep = new Keep(1.5);
  return {
    step(dt) {
      const [a, b] = sums();
      const want = Math.max(-0.2, Math.min(0.2, (a - b) * 0.03));
      beam.body.setAngularVelocity(Math.max(-0.25, Math.min(0.25, (want - beam.body.getAngle()) * 2.5)));
      const placed = items.filter((t) => side(t)).length;
      if (keep.step(placed === count && a === b, dt)) return 1;
      return Math.min(0.95, (placed / count) * 0.6 + (placed === count ? Math.max(0, 0.35 - Math.abs(a - b) * 0.03) : 0));
    },
    count: () => [items.filter((t) => side(t)).length, count],
    hold: () => keep.left,
    extra: () => sums(),
    jobs() {
      const out: Job[] = [];
      items.forEach((t, i) => {
        const goal = left.has(i) ? -1 : 1;
        if (side(t) === goal) return;
        const mates = items.filter((_, j) => left.has(j) === left.has(i));
        const x = cx + goal * arm + (mates.indexOf(t) - (mates.length - 1) / 2) * (5 / mates.length);
        // З-під шальки спершу вбік, а вже тоді вгору
        const under = () => pos(t).y < cy - 0.2 && Math.abs(Math.abs(pos(t).x - cx) - arm) < 3.7;
        out.push({ thing: t, hands: w.need(t), to: (h) => (under() ? [pos(t).x < cx ? cx - arm - 5 : cx + arm + 5, Math.min(h.y, pos(t).y + 0.8)] : carry(t, h, x, cy + 1.7, cy + 4, 0.4)) });
      });
      return out;
    },
  };
};

// ---------- Дайте світло! ----------

const METAL = [
  ["pipe", "Труба"],
  ["spoon", "Велетенська ложка"],
  ["saw", "Пилка"],
  ["crowbar", "Лом"],
  ["fork", "Виделка"],
  ["pipe", "Труба"],
  ["spoon", "Ложка"],
] as const;

const wire: Build = (w, n) => {
  floor(w);
  const k = Math.min(5, Math.max(2, Math.ceil(n * 0.75)));
  const gap = k * 4;
  const [xl, xr] = [16 - gap / 2, 16 + gap / 2];
  const y = 5.4;
  block(w, "ledge", 0, G, xl, y);
  block(w, "ledge", xr, G, HOOKS.w, y);
  const metal = new Set<Body>();
  const post = (x0: number, x1: number, tint: number) => {
    const t = block(w, "terminal", x0, y, x1, y + 0.7, { tint });
    metal.add(t.body);
    return t;
  };
  const a = post(xl - 2, xl - 0.2, 0);
  const b = post(xr + 0.2, xr + 2, 1);
  const L = 5;
  const rods = Array.from({ length: k + 2 }, (_, i) => {
    const [look, name] = METAL[i % METAL.length];
    const t = w.add({ look, name, x: xl + ((i + 0.6) / (k + 2.2)) * gap, y: G + 0.8 + (i % 2) * 0.9, shapes: [rect(L, 0.4)], w: 0.5, snap: Math.PI, layered: true, friction: 0.9, bounce: 0 });
    metal.add(t.body);
    return t;
  });
  // Струм стрибає через крихітну щілину: навколо металу — трохи ширша «іскрова» зона
  for (const body of metal) body.createFixture({ shape: body.isStatic() ? new Box(1.1, 0.7) : new Box(L / 2 + 0.15, 0.4), isSensor: true });
  const reach = () => {
    const seen = new Set<Body>([a.body]);
    const queue: Body[] = [a.body];
    while (queue.length) {
      const cur = queue.pop()!;
      for (let e = cur.getContactList(); e; e = e.next ?? null) {
        if (!e.contact.isTouching() || !e.other || !metal.has(e.other) || seen.has(e.other)) continue;
        seen.add(e.other);
        queue.push(e.other);
      }
    }
    return seen;
  };
  const keep = new Keep(4);
  /** Хто з ботів яке місце закриває */
  const mine = new Map<Thing, number>();
  let lit = 0;
  let zapAt = 0;
  return {
    step(dt) {
      const live = reach();
      const on = live.has(b.body);
      let far = xl;
      for (const t of rods) if (live.has(t.body)) far = Math.max(far, pos(t).x + Math.abs(Math.cos(t.body.getAngle())) * (L / 2));
      lit = on ? 2 : live.size > 1 ? 1 : 0;
      if (lit && w.time > zapAt) {
        zapAt = w.time + (on ? 0.25 : 0.9);
        const t = rods.find((r) => live.has(r.body));
        if (t) w.emit(HK_EVENT.zap, on ? xr : Math.min(far, xr), y + 0.8, on ? 100 : 30);
      }
      if (keep.step(on, dt)) return 1;
      return Math.min(0.95, Math.max(0, (far - xl) / gap) * 0.9);
    },
    hold: () => keep.left,
    extra: () => [lit, ...rods.filter((t) => reach().has(t.body)).map((t) => t.id)],
    jobs() {
      // Кожному місцю — найближча вільна залізяка; хто вже тримає, той своє місце не міняє
      const slots = Array.from({ length: k }, (_, i) => xl + (i + 0.5) * (gap / k));
      for (const [t] of mine) if (!w.held(t)) mine.delete(t);
      const taken = new Set(mine.values());
      const open = slots.map((_, i) => i).filter((i) => !taken.has(i));
      const rest = assign(w, open.map((i) => slots[i]), rods.filter((t) => !mine.has(t)));
      open.forEach((i, j) => rest[j] && w.held(rest[j]) && mine.set(rest[j], i));
      return slots.map((_, i) => [...mine].find((m) => m[1] === i)?.[0] ?? rest[open.indexOf(i)]).map((t, i): Job => ({
        thing: t,
        at: [0, 0],
        hands: 1,
        to: (h) => {
          const x = xl + (i + 0.5) * (gap / k);
          const p = pos(t);
          const goal = y + 1.15;
          // Спершу вгору над уступом, тоді на своє місце зверху вниз
          const there = Math.abs(p.x - x) < 0.5;
          // Зачепилось навскіс — підняти вище, хай вирівняється
          if (there && Math.abs(Math.sin(t.body.getAngle())) > 0.25) return upright(h, x, y + 3);
          if (!there && p.y < y + 1.7) return upright(h, Math.max(xl + 2.7, Math.min(xr - 2.7, p.x)), y + 3);
          return there ? upright(h, x, Math.max(goal, p.y - 0.8)) : upright(h, x, y + 2.8 + (i % 2) * 0.8);
        },
      }));
    },
  };
};

// ---------- Нагодуй бегемота ----------

const sling: Build = (w, n) => {
  floor(w);
  const A = new Vec2(10, 6);
  w.add({ look: "slingpost", x: A.x, y: G, shapes: [box(-0.25, 0, 0.25, 2.2)], fixed: true });
  w.zones.push({ kind: "nogo", r: [13.5, 0, HOOKS.w + 1, HOOKS.h + 1] });
  const k = crew(n);
  const need = n <= 2 ? 2 : 3;
  // Паща: їздить угору-вниз, ловить згори
  const mouth = w.add({ look: "hippo", x: 26.5, y: 4, shapes: [box(-2.8, -0.4, 2.9, 0), box(2.4, 0, 2.9, 4.4), box(-2.8, 0, -2.4, 0.6)], w: 1, grab: false, friction: 0.9, home: false });
  mouth.body.setType("kinematic");
  let fed = 0;
  let state: "ready" | "pulled" | "shot" = "ready";
  let since = 0;
  let melon = load();
  /** Боти стріляють за одним сигналом */
  let fire = 0;
  function load() {
    state = "ready";
    since = 0;
    return w.add({ look: "melon", name: "Кавун", x: A.x, y: A.y, shapes: [disc(1.05)], w: (k * 2.2) / 6, friction: 0.6, bounce: 0.2, home: false });
  }
  const K = 8.1;
  return {
    step(dt) {
      mouth.body.setLinearVelocity(new Vec2(0, Math.sin(w.time * 0.9) * 1.7));
      const p = pos(melon);
      const d = Vec2.sub(A, p);
      const held = w.held(melon);
      const m = melon.body.getMass();
      const g = -w.world.getGravity().y;
      since += dt;
      if (state !== "shot") {
        // Гумка: тягне до розвилки; без рук — ще й гасить гойдання
        const v = melon.body.getLinearVelocity();
        const damp = held || state === "pulled" ? 0.3 : 5;
        melon.body.applyForceToCenter(new Vec2(m * (K * d.x - damp * v.x), m * (K * d.y - damp * v.y + g)), true);
        if (held && d.length() > 1.2) state = "pulled";
        else if (!held && state === "pulled" && d.length() < 0.9) {
          state = "shot";
          melon.body.setLinearDamping(0);
          since = 0;
          w.emit(HK_EVENT.shot, A.x, A.y, 80);
        } else if (state === "pulled" && !held && since > 3) state = "ready";
        if (held) since = 0;
      } else {
        const q = mouth.body.getLocalPoint(p);
        if (q.x > -2.5 && q.x < 2.4 && q.y > 0 && q.y < 2.4) {
          fed++;
          w.emit(HK_EVENT.good, p.x, p.y);
          w.remove(melon);
          melon = load();
        } else if (since > 5 || (since > 0.8 && p.y < G + 1.4)) {
          w.emit(HK_EVENT.splash, p.x, p.y, 50);
          w.remove(melon);
          melon = load();
        }
      }
      return Math.min(1, fed / need);
    },
    count: () => [fed, need],
    // Стан рогатки: чи тримає гумка і де розвилка
    extra: () => [state === "shot" ? 0 : 1, Math.round(A.x * 100), Math.round(A.y * 100)],
    jobs() {
      if (state === "shot") return [];
      // 45°, а швидкість — щоб долетіти до пащі: v² = g·R / (1 − Δy/R)
      const R = 26.5 - A.x;
      const dy = pos(mouth).y + 1.6 - A.y;
      const g = -w.world.getGravity().y;
      const v = Math.sqrt((g * R) / Math.max(0.3, 1 - dy / R));
      const pull = Math.min(6.5, (v / Math.sqrt(K)) * 1.12);
      const gx = A.x - pull * Math.SQRT1_2;
      const gy = A.y - pull * Math.SQRT1_2;
      const t = melon;
      return [
        {
          thing: t,
          hands: 8,
          to: (h) => {
            if (w.time < fire) return "drop";
            const p = pos(t);
            if (Math.hypot(p.x - gx, p.y - gy) < 0.4 && speed(t) < 0.7) {
              fire = w.time + 1;
              return "drop";
            }
            return upright(h, gx, gy);
          },
        },
      ];
    },
  };
};

// ---------- Диван за ріг ----------

const sofa: Build = (w, n) => {
  floor(w);
  block(w, "wall", 12, 5, 21.6, 8);
  block(w, "wall", 12, 8, 12.8, HOOKS.h);
  block(w, "wall", 27, G, HOOKS.w, HOOKS.h);
  block(w, "wall", -1, HOOKS.h - 0.4, HOOKS.w + 1, HOOKS.h + 1);
  const goal = [12.8, 8, 21.8, 11.5] as const;
  w.zones.push({ kind: "goal", r: [...goal], label: "ВІТАЛЬНЯ" });
  const t = w.add({ look: "sofa", name: "Диван", x: 5, y: G + 1, shapes: [box(-2.7, -0.8, 2.7, 0.15), box(-2.7, 0.15, -2.1, 0.75), box(2.1, 0.15, 2.7, 0.75)], w: crew(n) * 1.45, snap: 0, friction: 0.35 });
  const keep = new Keep(0.8);
  // Шлях кінців дивана: під стелею, у шахту, нагору й ліворуч
  const path: [number, number][] = [[2, 2.6], [23.2, 2.8], [24.3, 4], [24.3, 10.2], [23, 11], [15, 9.4], [13.6, 9.2]];
  const lens = path.map((p, i) => (i ? Math.hypot(p[0] - path[i - 1][0], p[1] - path[i - 1][1]) : 0));
  const total = lens.reduce((x, y) => x + y, 0);
  const at = (s: number): [number, number] => {
    let left = Math.max(0, Math.min(total, s));
    for (let i = 1; i < path.length; i++) {
      if (left <= lens[i]) {
        const q = left / lens[i];
        return [path[i - 1][0] + (path[i][0] - path[i - 1][0]) * q, path[i - 1][1] + (path[i][1] - path[i - 1][1]) * q];
      }
      left -= lens[i];
    }
    return path[path.length - 1];
  };
  /** Де на шляху точка (x, y) */
  const along = (x: number, y: number) => {
    let best = 0;
    let bd = 1e9;
    for (let s = 0; s <= total; s += 0.4) {
      const [px, py] = at(s);
      const d = Math.hypot(px - x, py - y);
      if (d < bd) [bd, best] = [d, s];
    }
    return best;
  };
  const lead = () => {
    const f = t.body.getWorldPoint(new Vec2(2.4, 0));
    return along(f.x, f.y);
  };
  let max = 0;
  return {
    step(dt) {
      const p = pos(t);
      max = Math.max(max, along(p.x, p.y) / total);
      if (keep.step(inside(p.x, p.y, goal) && !w.held(t) && calm(t), dt)) return 1;
      return Math.min(0.95, max);
    },
    hold: () => keep.left,
    jobs() {
      if (inside(pos(t).x, pos(t).y, goal) && calm(t) && !w.held(t)) return [];
      const s = lead();
      const arrived = inside(pos(t).x, pos(t).y, [13, 8.4, 19.4, 10.6]) && Math.abs(Math.sin(t.body.getAngle())) < 0.35;
      const ends = [1, -1].map(
        (e): Job => ({
          thing: t,
          at: [2.4 * e, 0],
          hands: 4,
          to: () => (arrived ? "drop" : at(s + 1.5 - (e < 0 ? 4.8 : 0))),
        }),
      );
      return w.holders(t).filter((h) => h.local.x > 0).length > w.holders(t).filter((h) => h.local.x <= 0).length ? ends.reverse() : ends;
    },
  };
};

// ---------- Вівці переходять ----------

const sheep: Build = (w, n) => {
  floor(w);
  const y = 6;
  const gaps = n <= 4 ? 2 : 3;
  const [xl, xr] = gaps === 2 ? [9, 23] : [6.5, 25.5];
  const pillar = 1.8;
  const span = (xr - xl - pillar * (gaps - 1)) / gaps;
  block(w, "cliff", 0, G, xl, y);
  block(w, "cliff", xr, G, HOOKS.w, y);
  const mids: number[] = [];
  for (let i = 0; i < gaps; i++) {
    const x = xl + i * (span + pillar);
    mids.push(x + span / 2);
    if (i) block(w, "cliff", x - pillar, G, x, y);
  }
  w.zones.push({ kind: "water", r: [xl, G, xr, G + 0.9] }, { kind: "goal", r: [xr + 1.5, y, HOOKS.w, y + 3], label: "ПАША" });
  const L = span + 0.8;
  const rack = Math.min(xr + 1.2 + L / 2, HOOKS.w - L / 2 - 0.2);
  /** Скільки дошка вже мокне у воді */
  const soak = new Map<Thing, number>();
  const planks = Array.from({ length: gaps + 1 }, (_, i) =>
    w.add({ look: "plank", name: "Дошка", x: rack, y: y + 0.4 + i * 0.6, shapes: [rect(L, 0.36)], w: 0.7, snap: Math.PI, friction: 0.95, bounce: 0 }),
  );
  const need = 4 + Math.ceil(n / 2);
  const flock: { t: Thing; stuck: number }[] = [];
  let sent = 0;
  let home = 0;
  let next = w.time + 9;
  const spawn = () => {
    flock.push({ t: w.add({ look: "sheep", name: "Вівця", x: 1, y: y + 1, shapes: [disc(0.68)], w: 0.45, friction: 0.05, upright: true, slip: 1.1, home: false, tag: "sheep" }), stuck: 0 });
    sent++;
  };
  return {
    step(dt) {
      if (!w.open) next = w.time + 9;
      if (sent < need && w.time > next) {
        spawn();
        next = w.time + 2.6;
      }
      for (const t of planks) {
        const s = pos(t).y < G + 2.4 && !w.held(t) ? (soak.get(t) ?? 0) + dt : 0;
        soak.set(t, s);
        // Намокла — спливла й повернулась у стос
        if (s > 2.5) {
          w.emit(HK_EVENT.splash, pos(t).x, G + 0.9, 70);
          w.place(t, rack, y + 3.5);
          soak.set(t, 0);
        }
      }
      for (const s of [...flock]) {
        const p = pos(s.t);
        const v = s.t.body.getLinearVelocity();
        if (p.x > xr + 1.5 && p.y > y) {
          home++;
          w.emit(HK_EVENT.good, p.x, p.y);
          flock.splice(flock.indexOf(s), 1);
          w.remove(s.t);
          continue;
        }
        if (p.y < G + 1.2) {
          // Скупалась — виходить на початок
          w.emit(HK_EVENT.splash, p.x, G + 0.9, 60);
          w.emit(HK_EVENT.bleat, p.x, p.y);
          w.place(s.t, 1 + w.random(), y + 5);
          continue;
        }
        if (w.held(s.t)) continue;
        s.t.body.setLinearVelocity(new Vec2(v.x + (1.9 - v.x) * Math.min(1, dt * 5), v.y));
        s.stuck = Math.abs(v.x) < 0.5 ? s.stuck + dt : 0;
        if (s.stuck > 0.7) {
          s.stuck = 0;
          s.t.body.setLinearVelocity(new Vec2(1.9, 4.6));
        }
      }
      return home / need;
    },
    count: () => [home, need],
    jobs: () =>
      assign(w, mids, planks).map((t, i) => ({
        thing: t,
        at: [0, 0],
        hands: n > gaps + 1 ? 2 : 1,
        to: (h) => {
          const p = pos(t);
          const off = Math.abs(p.x - mids[i]);
          if (off > 0.35) return upright(h, off > 1.2 && p.y < y + 1.6 ? p.x : mids[i], y + 2.6);
          return p.y > y + 0.5 ? upright(h, mids[i], Math.max(y + 0.15, p.y - 0.9)) : p.y < y - 0.3 ? upright(h, mids[i], y + 2.6) : "drop";
        },
      })),
  };
};

// ---------- Знести сарай ----------

const wreck: Build = (w, n) => {
  floor(w);
  const base = 5.2;
  block(w, "slab", 17.2, G, 23, base);
  w.zones.push({ kind: "nogo", r: [15.4, 0, HOOKS.w + 1, HOOKS.h + 1] });
  const [ax, ay, L] = [12, 18.8, 12.6];
  const ball = w.add({ look: "ball", name: "Куля", x: ax, y: ay - L, shapes: [disc(1.45)], w: crew(n) * 2.2, friction: 0.4, bounce: 0.15, home: false, bullet: true });
  w.world.createJoint(new RopeJoint({ maxLength: L, bodyA: w.ground, bodyB: ball.body, localAnchorA: new Vec2(ax, ay), localAnchorB: new Vec2(0, 0) }));
  ball.body.setLinearDamping(0.05);
  const bricks: Thing[] = [];
  for (let r = 0; r < 4; r++)
    for (let c = 0; c < 3; c++)
      bricks.push(w.add({ look: r === 3 ? "roof" : "hut", name: "Стіна", x: 18.3 + c * 1.75, y: base + 0.85 + r * 1.7, shapes: [rect(1.7, 1.66)], w: 0.45, grab: false, friction: 0.55, bounce: 0.02, home: false, tint: (r + c) % 2 }));
  const need = 8;
  const down = () => bricks.filter((t) => pos(t).y < base + 0.2 || pos(t).x > 23.6 || pos(t).x < 16.6).length;
  let fire = 0;
  let loose = 0;
  return {
    step(dt) {
      loose = w.held(ball) ? 0 : loose + dt;
      return Math.min(1, down() / need);
    },
    count: () => [Math.min(need, down()), need],
    extra: () => [Math.round(ax * 100), Math.round(ay * 100)],
    jobs() {
      // Відпустили — чекаємо, поки куля погойдається туди й назад
      if (!w.held(ball) && loose < 2.6 && w.time > 3 && fire) return [];
      const g: [number, number] = [ax - 8.4, ay - Math.sqrt(L * L - 8.4 * 8.4)];
      return [
        {
          thing: ball,
          hands: 8,
          to: () => {
            if (w.time < fire) return "drop";
            const p = pos(ball);
            if (p.x < g[0] + 0.7) {
              fire = w.time + 0.8;
              return "drop";
            }
            return [p.x - 2.3, p.y + 1.4];
          },
        },
      ];
    },
  };
};

export const HK_LEVELS: Record<HkOrderId, Build> = { sort, well, tower, drum, piano, soup, scales, wire, sling, sofa, sheep, wreck };
