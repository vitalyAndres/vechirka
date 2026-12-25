import { RevoluteJoint, Vec2 } from "planck";
import { HK_EVENT, HOOKS, type HkOrderId, type HkShape } from "@vechirka/shared";
import { box, disc, rect, type Hand, type HooksWorld, type Thing } from "./world.ts";
import { G, Keep, block, carry, crew, floor, inside, pos, speed, upright, type Build, type Job } from "./kit.ts";

/** Замовлення-головоломки: спершу думати, тоді тягати */

const dist = (ax: number, ay: number, bx: number, by: number) => Math.hypot(ax - bx, ay - by);
const pickOf = <T>(w: HooksWorld, list: readonly T[]): T => list[Math.floor(w.random() * list.length)];
function shuffle<T>(w: HooksWorld, list: T[]): T[] {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(w.random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

/** Розкидати речі по підлозі двома-трьома рядами, не накриваючи одна одну */
function litter(sizes: [number, number][], x0 = 1, x1 = HOOKS.w - 1): [number, number][] {
  const out: [number, number][] = [];
  let x = x0;
  let y = G;
  let high = 0;
  for (const [a, b] of sizes) {
    if (x + a > x1) {
      x = x0 + 0.3;
      y += high + 0.15;
      high = 0;
    }
    out.push([x + a / 2, y + b / 2 + 0.05]);
    x += a + 0.25;
    high = Math.max(high, b);
  }
  return out;
}

/** Нерухоме тло: видно, але крізь нього все проходить */
function ghost(t: Thing) {
  for (let f = t.body.getFixtureList(); f; f = f.getNext()) f.setSensor(true);
  return t;
}

/** Ботам: витягти річ із купи вгору, донести в точку й відпустити */
const bring = (w: HooksWorld, t: Thing, x: number, y: number, tol = 0.4, clear = 5.6): Job => ({
  thing: t,
  hands: w.need(t),
  to: (h) => {
    const p = pos(t);
    if (dist(p.x, p.y, x, y) < tol) return "drop";
    if (p.y < Math.min(y, clear) - 0.4 && Math.abs(p.x - x) > 0.6) return upright(h, p.x + Math.sign(x - p.x) * 0.1, p.y + 1.7);
    return upright(h, x, y);
  },
});

/** Помічає мить, коли річ відпустили */
class Letgo {
  private was = new Set<Thing>();
  constructor(private w: HooksWorld, private things: Thing[]) {}
  take(): Thing[] {
    const out: Thing[] = [];
    for (const t of this.things) {
      const now = this.w.held(t);
      if (!now && this.was.has(t)) out.push(t);
      if (now) this.was.add(t);
      else this.was.delete(t);
    }
    return out;
  }
}

/**
 * Дошка з гніздами: відпущене поруч стає в гніздо, а те, що там було, випадає.
 * at[i] — що стоїть у гнізді i.
 */
class Board {
  at: (Thing | null)[];
  private go: Letgo;
  constructor(
    private w: HooksWorld,
    readonly slots: [number, number][],
    private things: Thing[],
    private tol: number,
  ) {
    this.at = slots.map(() => null);
    this.go = new Letgo(w, things);
  }
  /** Повертає true, якщо щось щойно стало на місце */
  step(): boolean {
    let put = false;
    this.at = this.at.map((t) => (t?.pin ? t : null));
    for (const t of this.go.take()) {
      const p = pos(t);
      let best = -1;
      let bd = this.tol;
      this.slots.forEach(([x, y], i) => {
        const d = dist(p.x, p.y, x, y);
        if (d < bd) [bd, best] = [d, i];
      });
      if (best < 0) continue;
      const old = this.at[best];
      if (old) this.kick(old);
      this.w.pin(t, ...this.slots[best]);
      this.at[best] = t;
      put = true;
    }
    return put;
  }
  kick(t: Thing) {
    this.at = this.at.map((x) => (x === t ? null : x));
    this.w.unpin(t);
    t.body.setLinearVelocity(new Vec2((this.w.random() - 0.5) * 5, 2));
  }
  get full() {
    return this.at.every(Boolean);
  }
  free() {
    return this.things.filter((t) => !this.at.includes(t));
  }
}

/** Гнізда з наперед відомою відповіддю: коли повно й неправильно — хибне сиплеться */
function matching(w: HooksWorld, board: Board, need: string[], things: Thing[]) {
  const right = () => board.at.filter((t, i) => t?.tag === need[i]).length;
  const keep = new Keep(0.6);
  let judge = 0;
  return {
    right,
    step(dt: number) {
      if (board.step()) judge = 0;
      const n = right();
      if (board.full && n < need.length) {
        judge += dt;
        if (judge > 0.7) {
          judge = 0;
          board.at.forEach((t, i) => {
            if (!t || t.tag === need[i]) return;
            w.emit(HK_EVENT.bad, pos(t).x, pos(t).y);
            board.kick(t);
          });
        }
      }
      if (keep.step(n === need.length, dt)) return 1;
      return Math.min(0.95, (n / need.length) * 0.95);
    },
    count: (): [number, number] => [board.at.filter(Boolean).length, need.length],
    jobs(): Job[] {
      const out: Job[] = [];
      const free = new Set(things.filter((t) => { const i = board.at.indexOf(t); return i < 0 || need[i] !== t.tag; }));
      need.forEach((tag, i) => {
        if (board.at[i]?.tag === tag) return;
        const [x, y] = board.slots[i];
        const t = [...free].filter((q) => q.tag === tag).sort((a, b) => Number(w.held(b)) - Number(w.held(a)) || dist(pos(a).x, pos(a).y, x, y) - dist(pos(b).x, pos(b).y, x, y))[0];
        if (!t) return;
        free.delete(t);
        out.push(bring(w, t, x, y));
      });
      return out;
    },
  };
}

// ---------- Уперта гірлянда ----------

const lamps: Build = (w, n) => {
  floor(w);
  const cols = n > 3 || w.hard > 1 ? 4 : 3;
  const rows = 3;
  const total = cols * rows;
  const on = Array.from({ length: total }, () => true);
  /** Що ще лишилось натиснути (двічі те саме — нічого) */
  const todo = new Set<number>();
  const flip = (i: number) => {
    const [c, r] = [i % cols, Math.floor(i / cols)];
    for (const [dc, dr] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const [a, b] = [c + dc, r + dr];
      if (a >= 0 && a < cols && b >= 0 && b < rows) on[b * cols + a] = !on[b * cols + a];
    }
    if (!todo.delete(i)) todo.add(i);
  };
  const cells = shuffle(w, Array.from({ length: total }, (_, i) => i));
  for (const i of cells.slice(0, 4 + w.hard)) flip(i);
  if (on.filter(Boolean).length > total - 4) flip(cells[4 + w.hard]);
  const bulbs = Array.from({ length: total }, (_, i) =>
    w.add({
      look: "lamp",
      name: "Лампочка",
      x: 16 + ((i % cols) - (cols - 1) / 2) * 4.4,
      y: 13 - Math.floor(i / cols) * 3.9,
      shapes: [disc(1)],
      tint: i % 5,
      press: (h) => {
        flip(i);
        const p = pos(bulbs[i]);
        w.emit(HK_EVENT.zap, p.x, p.y, 20);
        h.work += 0.5;
      },
    }),
  );
  const lit = () => on.filter(Boolean).length;
  const start = lit();
  const keep = new Keep(0.8);
  return {
    step: (dt) => (keep.step(lit() === total, dt) ? 1 : Math.min(0.95, Math.max(0, (lit() - start) / (total - start)) * 0.95)),
    count: () => [lit(), total],
    extra: () => on.map(Number),
    jobs: () => [...todo].map((i) => ({ thing: bulbs[i], at: [0, 0], hands: 1, to: () => "drop" })),
  };
};

// ---------- Дзвони на пам'ять ----------

const bells: Build = (w) => {
  floor(w);
  const X = [4, 10, 16, 22, 28];
  const lens = [3, 4, 5].map((k) => k + w.hard);
  let round = 0;
  let song: number[] = [];
  let at = 0;
  let state: "wait" | "show" | "play" = "wait";
  let next = 1.2;
  let shown = 0;
  let glow = -1;
  let glowTo = 0;
  const things = X.map((x, i) =>
    w.add({ look: "bell", name: "Дзвін", x, y: 9.5 - Math.abs(i - 2) * 0.7, shapes: [box(-1.3, -1.3, 1.3, 1.5)], tint: i, press: (h) => hit(i, h) }),
  );
  const compose = () => {
    song = [];
    while (song.length < lens[round]) {
      const k = Math.floor(w.random() * 5);
      if (k !== song.at(-1)) song.push(k);
    }
  };
  compose();
  const ring = (i: number) => {
    glow = i;
    glowTo = w.time + 0.42;
    w.emit(HK_EVENT.bell, X[i], pos(things[i]).y, i);
  };
  const replay = (pause: number) => {
    state = "wait";
    next = w.time + pause;
    at = shown = 0;
  };
  function hit(i: number, h: Hand) {
    if (state !== "play") return;
    ring(i);
    if (song[at] !== i) {
      w.emit(HK_EVENT.bad, X[i], pos(things[i]).y);
      replay(1.4);
      return;
    }
    h.work += 1.5;
    if (++at < song.length) return;
    w.emit(HK_EVENT.good, 16, 12);
    round++;
    if (round < lens.length) {
      compose();
      replay(1.5);
    }
  }
  const total = lens.reduce((a, b) => a + b, 0);
  return {
    step() {
      if (w.time > glowTo) glow = -1;
      if (!w.open) {
        next = w.time + 1.2;
        return 0;
      }
      if (round >= lens.length) return 1;
      if (state === "wait" && w.time > next) {
        state = "show";
        shown = 0;
      }
      if (state === "show" && w.time > next) {
        if (shown < song.length) {
          ring(song[shown++]);
          next = w.time + 0.62;
        } else state = "play";
      }
      return Math.min(0.95, (lens.slice(0, round).reduce((a, b) => a + b, 0) + at) / total);
    },
    count: () => [Math.min(lens.length, round), lens.length],
    // Хто світиться; 0 — слухайте, 1 — ваша черга; скільки вже повторено; довжина
    extra: () => [glow, state === "play" ? 1 : 0, at, song.length],
    jobs: () => (state === "play" && round < lens.length ? [{ thing: things[song[at]], at: [0, 0], hands: 1, to: () => "drop" }] : []),
  };
};

// ---------- Вивіска впала ----------

/** Слово й підказка на вивісці */
export const HK_SIGNS: readonly (readonly [string, string])[] = [
  ["АПТЕКА", "Тут знають, від чого ти кашляєш"],
  ["ПЕКАРНЯ", "О шостій ранку пахне на весь квартал"],
  ["ВОКЗАЛ", "Усі з валізами, і всі запізнюються"],
  ["МОРОЗИВО", "Тане швидше, ніж обіцянки"],
  ["ПЕРУКАРНЯ", "«Мені трошки підрівняти» — і в сльози"],
  ["ЗООПАРК", "Мешканці за ґратами, а винних немає"],
  ["ЛІКАРНЯ", "Черга, бахіли, «я тільки спитати»"],
  ["БАСЕЙН", "Вхід лише в шапочці"],
  ["СТАДІОН", "Двадцять двоє бігають, тисячі кричать"],
  ["ПІЦЕРІЯ", "Кругле в квадратному, їдять трикутним"],
  ["РИНОК", "Тут кавун стукають і торгуються"],
  ["ЦУКЕРНЯ", "Дієти помирають саме тут"],
  ["КІНОТЕАТР", "Темно, хрумтять, хтось переказує фінал"],
  ["ГОТЕЛЬ", "Чужі капці, чужі рушники, хтось вкрав шампунь"],
  ["ТЕАТР", "Починається з вішака"],
  ["МУЗЕЙ", "Руками не чіпати, бабуся дивиться"],
  ["ВЕСІЛЛЯ", "Двоє щасливі, решта танцює"],
  ["БІБЛІОТЕКА", "Тс-с-с!"],
];

const sign: Build = (w, n) => {
  floor(w);
  const long = n > 3 ? 7 : 6;
  const fits = HK_SIGNS.filter(([word]) => (w.hard > 1 ? word.length >= long : w.hard ? word.length >= 6 : word.length <= long));
  const [word, clue] = pickOf(w, fits);
  const step = Math.min(2.5, 24 / word.length);
  const size = Math.min(2.1, step - 0.2);
  const slots = [...word].map((_, i): [number, number] => [16 + (i - (word.length - 1) / 2) * step, 9.6]);
  ghost(w.add({ look: "signboard", x: 16, y: 10.6, shapes: [rect(word.length * step + 0.8, 5.4)], fixed: true, tint: word.length, label: clue }));
  const extra = shuffle(w, [..."БГДЖЗКЛМНПРСТУФХЦЧШЯЮЄ"].filter((c) => !word.includes(c))).slice(0, 2 + w.hard);
  const all = shuffle(w, [...word, ...extra]);
  const spots = litter(all.map(() => [size, size]), 2, 30);
  const tiles = all.map((c, i) => w.add({ look: "letter", name: `Літера ${c}`, x: spots[i][0], y: spots[i][1], shapes: [rect(size, size)], w: 0.5, upright: true, tag: c, label: c, tint: i % 5, bounce: 0 }));
  const board = new Board(w, slots, tiles, 1.2);
  const m = matching(w, board, [...word], tiles);
  return { step: m.step, count: m.count, jobs: m.jobs };
};

// ---------- Портрет із шматків ----------

const photo: Build = (w, n) => {
  floor(w);
  const cols = n > 2 || w.hard ? 4 : 3;
  const rows = 3;
  const c = 2.5;
  const pic = Math.floor(w.random() * 4);
  ghost(w.add({ look: "canvas", x: 16, y: 10.6, shapes: [rect(cols * c + 0.6, rows * c + 0.6)], fixed: true, tint: cols }));
  const slots = Array.from({ length: cols * rows }, (_, i): [number, number] => [16 + ((i % cols) - (cols - 1) / 2) * c, 10.6 - (Math.floor(i / cols) - 1) * c]);
  const order = shuffle(w, slots.map((_, i) => i));
  const spots = litter(order.map(() => [c - 0.12, c - 0.12]), 0.8, 31.2);
  // tint — котрий шматок, label — яка картина й скільки стовпців
  const pieces = order.map((k, i) => w.add({ look: "shard", name: "Шматок портрета", x: spots[i][0], y: spots[i][1], shapes: [rect(c - 0.12, c - 0.12)], w: 0.6, upright: true, tag: String(k), tint: k, label: `${pic}:${cols}`, bounce: 0 }));
  const board = new Board(w, slots, pieces, 1.35);
  const m = matching(w, board, slots.map((_, i) => String(i)), pieces);
  return { step: m.step, count: m.count, jobs: m.jobs };
};

// ---------- Сантехнік у відпустці ----------

const DIR = [[0, 1], [1, 0], [0, -1], [-1, 0]] as const; // угору, праворуч, униз, ліворуч
const back = (d: number) => (d + 2) % 4;

/** Випадковий шлях труб зліва направо; бетон — там, де шляху немає */
export function pipePath(cols: number, rows: number, min: number, random: () => number): { path: number[]; mask: number[]; r0: number; r1: number } {
  for (;;) {
    const r0 = Math.floor(random() * rows);
    const path = [r0 * cols];
    const dirs = [1];
    let ok = true;
    while (ok) {
      const cur = path.at(-1)!;
      const [x, y] = [cur % cols, Math.floor(cur / cols)];
      if (x === cols - 1 && path.length >= min && random() < 0.7) break;
      const go = [0, 1, 2].filter((d) => {
        const [a, b] = [x + DIR[d][0], y + DIR[d][1]];
        return a >= 0 && a < cols && b >= 0 && b < rows && !path.includes(b * cols + a);
      });
      if (!go.length) ok = false;
      else {
        const d = go[Math.floor(random() * go.length)];
        dirs.push(d);
        path.push((y + DIR[d][1]) * cols + x + DIR[d][0]);
      }
    }
    if (!ok || path.length < min || path.at(-1)! % cols !== cols - 1) continue;
    dirs.push(1);
    return { path, mask: path.map((_, i) => (1 << back(dirs[i])) | (1 << dirs[i + 1])), r0, r1: Math.floor(path.at(-1)! / cols) };
  }
}

const pipes: Build = (w, n) => {
  floor(w);
  const cols = 5;
  const rows = 3;
  const c = 2.5;
  const { path, mask, r0, r1 } = pipePath(cols, rows, Math.min(9, 6 + w.hard + (n > 4 ? 1 : 0)), w.random);
  const at = (i: number): [number, number] => [16 + ((i % cols) - (cols - 1) / 2) * c, 7.6 + Math.floor(i / cols) * c];
  const x0 = 16 - (cols / 2) * c;
  const x1 = 16 + (cols / 2) * c;
  ghost(w.add({ look: "pipewall", x: 16, y: 7.6 + c, shapes: [rect(cols * c + 0.3, rows * c + 0.3)], fixed: true }));
  ghost(w.add({ look: "tap", x: x0 - 0.2, y: at(r0 * cols)[1], shapes: [box(-1.8, -0.7, 0, 0.7)], fixed: true }));
  ghost(w.add({ look: "bath", x: x1 + 0.2, y: at(r1 * cols)[1], shapes: [box(0, -1.4, 3.6, 0.7)], fixed: true }));
  const rest = shuffle(w, Array.from({ length: cols * rows }, (_, i) => i).filter((i) => !path.includes(i)));
  const blocked = rest.slice(0, 2 + w.hard);
  for (const i of blocked) {
    const [x, y] = at(i);
    ghost(w.add({ look: "concrete", x, y, shapes: [rect(c - 0.15, c - 0.15)], fixed: true }));
  }
  const cells = Array.from({ length: cols * rows }, (_, i) => i).filter((i) => !blocked.includes(i));
  const kinds = [3, 5, 6, 9, 10, 12];
  const all = shuffle(w, [...mask, ...Array.from({ length: 2 + w.hard }, () => pickOf(w, kinds))]);
  const spots = litter(all.map(() => [2, 2]), 1, 31);
  const things = all.map((k, i) => w.add({ look: "tube", name: "Труба", x: spots[i][0], y: spots[i][1], shapes: [rect(2, 2)], w: 0.55, upright: true, tag: String(k), tint: k, bounce: 0 }));
  const board = new Board(w, cells.map(at), things, 1.35);
  const keep = new Keep(1.4);
  let wet: Thing[] = [];
  let done = false;
  let far = 0;
  const flow = () => {
    wet = [];
    done = false;
    let cell = r0 * cols;
    let from = 3;
    for (let i = 0; i < 20; i++) {
      const t = board.at[cells.indexOf(cell)];
      if (!t) return;
      const m = +t.tag;
      if (!(m & (1 << from))) return;
      wet.push(t);
      const out = [0, 1, 2, 3].find((d) => d !== from && m & (1 << d))!;
      const [x, y] = [(cell % cols) + DIR[out][0], Math.floor(cell / cols) + DIR[out][1]];
      if (x === cols && y === r1) {
        done = true;
        return;
      }
      if (x < 0 || x >= cols || y < 0 || y >= rows) return;
      cell = y * cols + x;
      from = back(out);
    }
  };
  return {
    step(dt) {
      if (board.step() || w.hands.some((h) => h.thing)) flow();
      if (wet.length > far) {
        far = wet.length;
        const t = wet.at(-1)!;
        w.emit(HK_EVENT.splash, pos(t).x, pos(t).y, 30);
      }
      if (keep.step(done, dt)) return 1;
      return done ? 0.95 : Math.min(0.9, (wet.length / path.length) * 0.9);
    },
    hold: () => keep.left,
    extra: () => [done ? 1 : 0, ...wet.map((t) => t.id)],
    jobs() {
      const out: Job[] = [];
      const good = new Set<Thing>();
      path.forEach((cell, i) => {
        const t = board.at[cells.indexOf(cell)];
        if (t?.tag === String(mask[i])) good.add(t);
      });
      const free = new Set(things.filter((t) => !good.has(t)));
      path.forEach((cell, i) => {
        if (board.at[cells.indexOf(cell)]?.tag === String(mask[i])) return;
        const [x, y] = at(cell);
        const t = [...free].filter((q) => q.tag === String(mask[i])).sort((a, b) => Number(w.held(b)) - Number(w.held(a)) || dist(pos(a).x, pos(a).y, x, y) - dist(pos(b).x, pos(b).y, x, y))[0];
        if (!t) return;
        free.delete(t);
        out.push(bring(w, t, x, y));
      });
      return out;
    },
  };
};

// ---------- Годинник без мізків ----------

const COGS = [0.85, 1.25, 1.65, 2.05];

const gears: Build = (w, n) => {
  floor(w);
  const k = Math.min(6, 3 + w.hard + (n > 3 ? 1 : 0));
  /** Ведуча, k кілочків і шестерня годинника */
  let radii: number[] = [];
  let pegs: [number, number][] = [];
  for (let good = false; !good; ) {
    radii = [1.25, ...Array.from({ length: k }, () => pickOf(w, COGS)), 1.65];
    pegs = [[4.2, 9.5]];
    for (let i = 1; i < radii.length; i++) {
      const a = (w.random() - 0.5) * 2.2;
      const d = radii[i - 1] + radii[i];
      pegs.push([pegs[i - 1][0] + Math.cos(a) * d, pegs[i - 1][1] + Math.sin(a) * d]);
    }
    good =
      new Set(radii.slice(1, -1)).size > 1 &&
      pegs.every(([x, y], i) => x < 25 && y > 7 && y < 14 && pegs.every(([a, b], j) => Math.abs(i - j) < 2 || dist(x, y, a, b) > radii[i] + radii[j] + 0.35));
  }
  const fixed = (i: number, look: string) => {
    const t = w.add({ look, x: pegs[i][0], y: pegs[i][1], shapes: [disc(radii[i])], grab: false, home: false, snap: 0 });
    w.pin(t, ...pegs[i]);
    return t;
  };
  const first = fixed(0, "motor");
  const last = fixed(k + 1, "clock");
  for (let i = 1; i <= k; i++) {
    ghost(w.add({ look: "peg", x: pegs[i][0], y: pegs[i][1], shapes: [disc(0.2)], fixed: true }));
  }
  const all = shuffle(w, [...radii.slice(1, -1), ...Array.from({ length: 2 + (w.hard > 1 ? 1 : 0) }, () => pickOf(w, COGS))]);
  const spots = litter(all.map((r) => [r * 2, r * 2]), 1, 31);
  const things = all.map((r, i) => {
    const t = w.add({ look: "cog", name: "Шестерня", x: spots[i][0], y: spots[i][1], shapes: [disc(r)], w: 0.4 + r * 0.25, snap: 0, tag: String(r), tint: COGS.indexOf(r), friction: 0.9, bounce: 0 });
    t.body.setAngularDamping(6);
    return t;
  });
  const board = new Board(w, pegs.slice(1, -1), things, 1.3);
  const keep = new Keep(1.2);
  let turning: Thing[] = [];
  const check = () => {
    // Завелика не влазить: вилітає сама
    const row = () => [first, ...board.at, last];
    board.at.forEach((t, i) => {
      if (!t) return;
      const r = +t.tag;
      const jam = row().some((o, j) => {
        if (!o || o === t) return false;
        const q = o === first ? radii[0] : o === last ? radii[k + 1] : +o.tag;
        return dist(...pegs[i + 1], ...pegs[j]) < r + q - 0.12;
      });
      if (!jam) return;
      w.emit(HK_EVENT.bad, ...pegs[i + 1]);
      board.kick(t);
    });
    turning = [first];
    const line = row();
    for (let i = 1; i < line.length; i++) {
      const t = line[i];
      if (!t) break;
      const r = i === k + 1 ? radii[i] : +t.tag;
      const p = i === 1 ? radii[0] : +line[i - 1]!.tag;
      if (Math.abs(dist(...pegs[i], ...pegs[i - 1]) - r - p) > 0.12) break;
      turning.push(t);
    }
  };
  check();
  return {
    step(dt) {
      if (board.step() || w.hands.some((h) => h.thing)) check();
      const done = turning.length === k + 2;
      if (keep.step(done, dt)) return 1;
      return Math.min(0.95, ((turning.length - 1) / (k + 1)) * 0.95);
    },
    count: () => [Math.min(k, turning.length - 1), k],
    hold: () => keep.left,
    // Хто крутиться, по черзі від мотора
    extra: () => turning.map((t) => t.id),
    jobs() {
      const out: Job[] = [];
      const ok = (i: number) => board.at[i]?.tag === String(radii[i + 1]);
      const free = new Set(things.filter((t) => !board.at.some((b, i) => b === t && ok(i))));
      for (let i = 0; i < k; i++) {
        if (ok(i)) continue;
        const [x, y] = pegs[i + 1];
        const t = [...free].filter((q) => q.tag === String(radii[i + 1])).sort((a, b) => Number(w.held(b)) - Number(w.held(a)) || dist(pos(a).x, pos(a).y, x, y) - dist(pos(b).x, pos(b).y, x, y))[0];
        if (!t) continue;
        free.delete(t);
        out.push(bring(w, t, x, y));
      }
      return out;
    },
  };
};

// ---------- Ліфт на гирях ----------

const lift: Build = (w, n) => {
  floor(w);
  const kit = pickOf(w, w.hard ? [[1, 2, 3, 5], [1, 3, 3, 4], [2, 2, 3, 4]] : [[1, 2, 3, 4], [1, 1, 3, 5]]);
  const kg = shuffle(w, [...kit]);
  const FLOOR = 1.35;
  const top = kit.reduce((a, b) => a + b, 0);
  block(w, "tray", 18.6, G, 30, G + 0.9, { friction: 0.9 });
  block(w, "traylip", 18.2, G, 18.6, G + 1.6);
  block(w, "traylip", 30, G, 30.4, G + 1.6);
  block(w, "shaft", 0, G, 0.5, 17.5, { tint: top });
  const items = kg.map((m, i) =>
    w.add({ look: "kettle", name: `Гиря, ${m} кг`, x: 9.2 + i * 2.3, y: G + 0.9, shapes: [rect(1.5, 1.6)], w: 0.4 + m * 0.2, label: String(m), friction: 0.95, bounce: 0 }),
  );
  const onTray = (t: Thing) => !w.held(t) && inside(pos(t).x, pos(t).y, [18.5, G + 0.8, 30.1, 9]);
  const sum = () => items.reduce((s, t, i) => s + (onTray(t) ? kg[i] : 0), 0);
  const subsets = Array.from({ length: 1 << items.length }, (_, m) => ({ m, sum: kg.reduce((s, v, i) => s + (m & (1 << i) ? v : 0), 0) }));
  const mask = () => items.reduce((m, t, i) => m | (onTray(t) ? 1 << i : 0), 0);
  const moves = (a: number, b: number) => [...(a ^ b).toString(2)].filter((c) => c === "1").length;
  /** Найближчий набір, що дає цей поверх */
  const best = (target: number, from: number) => subsets.filter((s) => s.sum === target).sort((a, b) => moves(a.m, from) - moves(b.m, from))[0];
  const total = 3 + w.hard + (n > 4 ? 1 : 0);
  let done = 0;
  let last = 0;
  const order = () => {
    const from = mask();
    const list = Array.from({ length: top }, (_, i) => i + 1).filter((f) => f !== last && best(f, from) && moves(best(f, from).m, from) >= Math.min(2, 1 + done));
    last = pickOf(w, list.length ? list : [1, 2, 3].filter((f) => f !== last));
    return last;
  };
  let target = order();
  let cabin = G;
  const keep = { v: 0 };
  const spot = (i: number, on: boolean) => (on ? 20.2 + i * 2.6 : 9.2 + i * 2.3);
  return {
    step(dt) {
      const s = sum();
      const goal = G + s * FLOOR;
      cabin += Math.max(-7 * dt, Math.min(7 * dt, goal - cabin));
      const there = s === target && Math.abs(cabin - goal) < 0.05;
      keep.v = there && w.open ? keep.v + dt : 0;
      if (keep.v > 1 && done < total) {
        done++;
        keep.v = 0;
        w.emit(HK_EVENT.good, 4, cabin + 0.7);
        if (done < total) target = order();
      }
      return done / total;
    },
    count: () => [done, total],
    // Сума, потрібний поверх, де кабіна, висота поверху
    extra: () => [sum(), target, Math.round(cabin * 100), Math.round(FLOOR * 100), top],
    jobs() {
      const want = best(target, mask()).m;
      const out: Job[] = [];
      items.forEach((t, i) => {
        const on = !!(want & (1 << i));
        const x = spot(i, on);
        if (!w.held(t) && (on ? onTray(t) : !onTray(t) && pos(t).x < 18)) return;
        const y = (on ? G + 0.9 : G) + 0.85;
        out.push({ thing: t, hands: w.need(t), to: (h) => carry(t, h, x, y, 5.4, 0.5) });
      });
      return out;
    },
  };
};

// ---------- Сонце для кактуса ----------

type Seg = [number, number, number, number];
/** Де промінь (x, y, dx, dy) перетне відрізок: відстань або null */
function cross(x: number, y: number, dx: number, dy: number, [ax, ay, bx, by]: Seg): number | null {
  const [ex, ey] = [bx - ax, by - ay];
  const det = dx * ey - dy * ex;
  if (Math.abs(det) < 1e-9) return null;
  const t = ((ax - x) * ey - (ay - y) * ex) / det;
  const u = ((ax - x) * dy - (ay - y) * dx) / det;
  return t > 1e-3 && u >= 0 && u <= 1 ? t : null;
}

const SCHEMES = [
  { from: [1.6, 13], mirrors: [[11, 13], [7, 5], [21, 5]], to: [24.5, 14], walls: [[15.6, 7.4, 17.2, 17.9]] },
  { from: [1.6, 5], mirrors: [[12.5, 5], [8, 13.2], [20, 12.6]], to: [27, 4.6], walls: [[16.4, 1, 18, 10]] },
  { from: [1.6, 14.2], mirrors: [[9.5, 14.2], [5.4, 5], [15, 4.6], [16, 13.4]], to: [28.6, 6.6], walls: [[11.6, 7, 12.9, 17.9], [20.4, 1, 21.7, 8]] },
] as const;

const laser: Build = (w, n) => {
  floor(w);
  const s = w.hard > 0 && n > 2 ? SCHEMES[2] : SCHEMES[Math.floor(w.random() * 2)];
  const mirror = w.random() < 0.5;
  const fx = (x: number) => (mirror ? HOOKS.w - x : x);
  const from = [fx(s.from[0]), s.from[1]] as const;
  const to = [fx(s.to[0]), s.to[1]] as const;
  const dir = mirror ? -1 : 1;
  const walls = s.walls.map(([a, b, c, d]) => (mirror ? [HOOKS.w - c, b, HOOKS.w - a, d] : [a, b, c, d]));
  for (const [a, b, c, d] of walls) block(w, "screen", a, b, c, d);
  w.add({ look: "torch", x: from[0], y: from[1], shapes: [rect(2, 1.2)], fixed: true, tint: mirror ? 1 : 0 });
  w.add({ look: "sunny", x: to[0], y: to[1], shapes: [disc(1.15)], fixed: true, label: "" });
  const L = 1.5;
  const pivots = s.mirrors.map(([x, y]) => [fx(x), y] as const);
  /** Під яким кутом дзеркало шле промінь далі */
  const want = pivots.map(([x, y], i) => {
    const [px, py] = i ? pivots[i - 1] : from;
    const [nx, ny] = pivots[i + 1] ?? to;
    const a = Math.atan2(y - py, x - px);
    const b = Math.atan2(ny - y, nx - x);
    return (a + b) / 2;
  });
  const STIFF = 9;
  const joints: RevoluteJoint[] = [];
  const things = pivots.map(([x, y], i) => {
    const t = w.add({ look: "mirror", name: "Дзеркало", x, y, a: want[i] + (w.random() < 0.5 ? 1 : -1) * (0.55 + w.random() * 0.5), shapes: [rect(L * 2, 0.34)], w: 0.7, snap: 0, layered: true, home: false, loose: true });
    // Тугий шарнір: відпустиш — стоїть, як лишили. У руці м'якшає, інакше взявши біля осі не довернеш
    const pin = w.world.createJoint(new RevoluteJoint({ enableMotor: true, motorSpeed: 0, maxMotorTorque: STIFF }, w.ground, t.body, new Vec2(x, y)))!;
    joints.push(pin);
    t.body.setAngularDamping(4);
    t.body.setGravityScale(0);
    return t;
  });
  const line: number[] = [];
  let hits = 0;
  let lit = false;
  const trace = () => {
    line.length = 0;
    hits = 0;
    lit = false;
    let [x, y] = [from[0] + dir * 1, from[1] as number];
    let [dx, dy] = [dir as number, 0];
    let skip = -1;
    line.push(x, y);
    const seen = new Set<number>();
    for (let k = 0; k < 9; k++) {
      let best = 60;
      let what: number | "wall" | "goal" | "out" = "out";
      const consider = (d: number | null, v: typeof what) => {
        if (d !== null && d < best) [best, what] = [d, v];
      };
      for (const [a, b, c, d] of walls) for (const e of [[a, b, c, b], [c, b, c, d], [c, d, a, d], [a, d, a, b]] as Seg[]) consider(cross(x, y, dx, dy, e), "wall");
      for (const e of [[0, G, HOOKS.w, G], [0, HOOKS.h, HOOKS.w, HOOKS.h], [0, 0, 0, HOOKS.h], [HOOKS.w, 0, HOOKS.w, HOOKS.h]] as Seg[]) consider(cross(x, y, dx, dy, e), "out");
      things.forEach((t, i) => {
        if (i === skip) return;
        const p = pos(t);
        const a = t.body.getAngle();
        const [cx, cy] = [Math.cos(a) * L, Math.sin(a) * L];
        consider(cross(x, y, dx, dy, [p.x - cx, p.y - cy, p.x + cx, p.y + cy]), i);
      });
      // Кактус — коло
      const along = (to[0] - x) * dx + (to[1] - y) * dy;
      const off = Math.abs((to[0] - x) * dy - (to[1] - y) * dx);
      if (along > 0 && off < 0.95) consider(along - Math.sqrt(0.95 ** 2 - off ** 2), "goal");
      x += dx * best;
      y += dy * best;
      line.push(x, y);
      if (typeof what !== "number") {
        lit = (what as string) === "goal";
        return;
      }
      skip = what;
      seen.add(what);
      hits = seen.size;
      const a = things[what].body.getAngle();
      const dot = dx * Math.cos(a) + dy * Math.sin(a);
      [dx, dy] = [2 * dot * Math.cos(a) - dx, 2 * dot * Math.sin(a) - dy];
    }
  };
  trace();
  const first = hits;
  const keep = new Keep(1.6);
  const off = (i: number) => {
    const d = want[i] - things[i].body.getAngle();
    return d - Math.round(d / Math.PI) * Math.PI;
  };
  return {
    step(dt) {
      // Майже влучили й відпустили — дзеркало саме стає в найближчу засічку
      things.forEach((t, i) => {
        const d = off(i);
        joints[i].setMaxMotorTorque(w.held(t) ? 0 : STIFF);
        if (!w.held(t) && d && Math.abs(d) < 0.07) w.place(t, ...pivots[i], t.body.getAngle() + d * Math.min(1, dt * 7));
      });
      trace();
      if (keep.step(lit, dt)) return 1;
      return lit ? 0.95 : Math.min(0.8, Math.max(0, (hits - first) / Math.max(1, pivots.length - first)) * 0.8);
    },
    hold: () => keep.left,
    extra: () => [lit ? 1 : 0, ...line.map((v) => Math.round(v * 100))],
    jobs: () =>
      things.flatMap((t, i): Job[] =>
        lit || (Math.abs(off(i)) < 0.02 && !w.held(t))
          ? []
          : [
              {
                thing: t,
                hands: 1,
                grips: [[1.25, 0], [-1.25, 0]],
                to: (h) => {
                  const d = off(i);
                  if (Math.abs(d) < 0.05 && Math.abs(t.body.getAngularVelocity()) < 0.1) return "drop";
                  const a = t.body.getAngle() + Math.max(-0.5, Math.min(0.5, d * 1.15));
                  const { x, y } = h.local;
                  return [pivots[i][0] + Math.cos(a) * x - Math.sin(a) * y, pivots[i][1] + Math.sin(a) * x + Math.cos(a) * y];
                },
              },
            ],
      ),
  };
};

// ---------- Рівно стільки літрів ----------

/** Найкоротший план переливань: [хто, куди]; −1 — кран, −2 — злив */
export function pourPlan(caps: number[], from: number[], target: number): [number, number][] | null {
  const key = (s: number[]) => s.join();
  const seen = new Set([key(from)]);
  let wave: { s: number[]; path: [number, number][] }[] = [{ s: from, path: [] }];
  while (wave.length) {
    const next: typeof wave = [];
    for (const { s, path } of wave) {
      if (s.includes(target)) return path;
      const go = (t: number[], step: [number, number]) => {
        if (seen.has(key(t))) return;
        seen.add(key(t));
        next.push({ s: t, path: [...path, step] });
      };
      caps.forEach((c, i) => {
        go(s.map((v, k) => (k === i ? c : v)), [i, -1]);
        go(s.map((v, k) => (k === i ? 0 : v)), [i, -2]);
        caps.forEach((q, j) => {
          if (i === j) return;
          const m = Math.min(s[i], q - s[j]);
          go(s.map((v, k) => (k === i ? v - m : k === j ? v + m : v)), [i, j]);
        });
      });
    }
    wave = next;
  }
  return null;
}

const JUGS: [number, number, number][][] = [
  // Чотири переливання
  [[3, 5, 1], [3, 4, 2], [5, 7, 3], [4, 7, 1], [2, 7, 4]],
  // Шість
  [[3, 5, 4], [4, 7, 6], [4, 5, 2]],
  [[5, 7, 4], [5, 6, 2], [5, 8, 6], [3, 7, 2]],
];

const jugs: Build = (w, n) => {
  floor(w);
  const [a, b, target] = pickOf(w, JUGS[w.hard]);
  const caps = [a, b];
  const TAP = 3.4;
  const DRAIN = 28.6;
  const HOME = [10, 22];
  const GOAL = 16;
  block(w, "stand", GOAL - 2, G, GOAL + 2, G + 1, { label: `${target} Л` });
  ghost(block(w, "bigtap", TAP - 1.6, 7.2, TAP + 1.2, 9));
  block(w, "sink", DRAIN - 2, G, DRAIN + 2, G + 0.15);
  const size = (c: number): [number, number] => [1.5 + c * 0.1, 1.5 + c * 0.17];
  const lit = [0, 0];
  const heavy = n > 3 ? 1.55 : 0.9;
  const things = caps.map((c, i) => {
    const [x, y] = size(c);
    return w.add({ look: "jug", name: `Глечик на ${c} л`, x: HOME[i], y: G + y / 2 + 0.05, shapes: [rect(x, y)], w: heavy, upright: true, tag: String(i), tint: c, friction: 0.95, bounce: 0 });
  });
  const near = [0, 0];
  /** Щойно перелито: поки не відвели — вдруге не ллється */
  let poured = false;
  let over = 0;
  const keep = new Keep(1.2);
  const onStand = (t: Thing) => Math.abs(pos(t).x - GOAL) < 1.9 && pos(t).y > G + 1.3 && pos(t).y < G + 3.4 && !w.held(t);
  const water = (i: number, v: number) => {
    if (lit[i] === v) return;
    lit[i] = v;
    w.emit(HK_EVENT.splash, pos(things[i]).x, pos(things[i]).y + 1, 40);
  };
  const best = pourPlan(caps, [0, 0], target)!.length;
  let done = false;
  return {
    step(dt) {
      things.forEach((t, i) => {
        const p = pos(t);
        const station = p.y < 4.6 && speed(t) < 2.5 ? (Math.abs(p.x - TAP) < 1.7 ? 1 : Math.abs(p.x - DRAIN) < 1.9 ? 2 : 0) : 0;
        near[i] = station ? near[i] + dt : 0;
        if (near[i] > 0.35) water(i, station === 1 ? caps[i] : 0);
      });
      const [p, q] = things.map(pos);
      const close = Math.abs(p.x - q.x) < 1.5 && Math.abs(p.y - q.y) > 1.1 && Math.abs(p.y - q.y) < 5.2;
      const up = p.y > q.y ? 0 : 1;
      const lo = 1 - up;
      over = close && w.held(things[up]) && !w.held(things[lo]) ? over + dt : 0;
      if (Math.abs(p.x - q.x) > 2.4) poured = false;
      if (over > 0.4 && !poured) {
        poured = true;
        const m = Math.min(lit[up], caps[lo] - lit[lo]);
        if (m) {
          lit[up] -= m;
          lit[lo] += m;
          w.emit(HK_EVENT.pour, pos(things[lo]).x, pos(things[lo]).y + 1, m * 10);
        }
      }
      const ready = things.some((t, i) => lit[i] === target && onStand(t));
      if (keep.step(ready, dt)) done = true;
      if (done) return 1;
      const left = pourPlan(caps, lit, target)?.length ?? best;
      return Math.min(0.9, Math.max(0, (best - left) / best) * 0.85);
    },
    hold: () => keep.left,
    extra: () => [target, ...lit],
    jobs() {
      const plan = pourPlan(caps, lit, target)!;
      // Один стоїть на другому — спершу зняти верхній і відвести вбік, а тоді вже думати далі
      const [p, q] = things.map(pos);
      const top = p.y > q.y ? 0 : 1;
      if (Math.abs(p.x - q.x) < 2.4 && Math.abs(p.y - q.y) > 1 && (poured || (!w.held(things[top]) && w.held(things[1 - top])))) return [bring(w, things[top], HOME[top], 6.5, 1)];
      const at = (t: Thing, x: number, y: number, cruise = 6.4, tol = 0.5): Job => ({ thing: t, hands: w.need(t), to: (h) => carry(t, h, x, y, cruise, tol) });
      const high = (i: number) => size(caps[i])[1] / 2;
      /** Поставити глечик на підлогу; місце зайняте іншим — спершу відсунути того */
      const put = (i: number, x: number, y: number) => {
        const o = things[1 - i];
        return Math.abs(pos(o).x - x) < 2.6 && !w.held(things[i]) && pos(o).y < 5 ? at(o, HOME[1 - i], G + high(1 - i)) : at(things[i], x, y);
      };
      const station = (t: Thing) => Math.abs(pos(t).x - TAP) < 2.6 || Math.abs(pos(t).x - DRAIN) < 2.6;
      if (!plan.length) {
        const i = lit.indexOf(target);
        const other = things[1 - i];
        if (Math.abs(pos(other).x - GOAL) < 2.6 && !w.held(things[i])) return [at(other, HOME[1 - i], G + high(1 - i))];
        return onStand(things[i]) ? [] : [put(i, GOAL, G + 1 + high(i))];
      }
      const [i, to] = plan[0];
      if (to < 0) return [put(i, to === -1 ? TAP : DRAIN, G + high(i))];
      // Переливаємо в той, що стоїть на своєму місці: під краном він знову набереться
      const low = things[to];
      if (station(low) || w.held(low)) return [put(to, HOME[to], G + high(to))];
      if (poured) return [{ thing: things[i], hands: w.need(things[i]), to: (h) => (w.held(things[i]) ? upright(h, HOME[i], 6.5) : "drop") }];
      const [x, y] = [pos(low).x, pos(low).y + high(to) + high(i) + 0.7];
      return [{ thing: things[i], hands: w.need(things[i]), to: (h) => (pos(things[i]).y < y - 0.5 && Math.abs(pos(things[i]).x - x) < 2.8 && Math.abs(pos(things[i]).x - x) > 0.9 ? upright(h, pos(things[i]).x, y + 1) : pos(things[i]).y < y - 0.6 && Math.abs(pos(things[i]).x - x) >= 2.8 ? upright(h, pos(things[i]).x + Math.sign(x - pos(things[i]).x) * 0.3, y + 1) : upright(h, x, y + 0.3)) }];
    },
  };
};

// ---------- Торт переїжджає ----------

/** Наступний найкращий хід: at[i] — на якому столі ярус i (0 — найменший) */
export function cakeMove(at: number[], goal = 2): [number, number] | null {
  let t = goal;
  let move: [number, number] | null = null;
  for (let d = at.length - 1; d >= 0; d--) {
    if (at[d] === t) continue;
    move = [d, t];
    t = 3 - at[d] - t;
  }
  return move;
}

const cake: Build = (w, n) => {
  floor(w);
  const X = [6, 16, 26];
  const top = G + 1.8;
  X.forEach((x, i) => block(w, "cakestand", x - 3.6, top - 0.4, x + 3.6, top, { tint: i }));
  const k = w.hard > 0 && n > 2 ? 4 : 3;
  const high = 1.5;
  const layers = Array.from({ length: k }, (_, i) =>
    w.add({ look: "layer", name: ["Верхівка", "Малий ярус", "Середній ярус", "Нижній ярус"][i + (k === 3 && i ? 1 : 0)], x: X[0], y: top + 1, shapes: [rect(2.4 + i * 1.15, high)], w: 0.6 + i * (n > 3 ? 0.5 : 0.25), upright: true, tag: String(i), tint: i }),
  );
  const at = layers.map(() => 0);
  const lay = (d: number) => {
    const under = at.filter((s, i) => s === at[d] && i > d).length;
    w.pin(layers[d], X[at[d]], top + high / 2 + under * high);
  };
  for (let d = k - 1; d >= 0; d--) lay(d);
  const go = new Letgo(w, layers);
  const goal = [26 - 3.6, top, 26 + 3.6, top + k * high + 0.4];
  w.zones.push({ kind: "goal", r: goal as [number, number, number, number], label: "" });
  const best = 2 ** k - 1;
  const left = () => {
    const s = [...at];
    for (let i = 0; i <= 20; i++) {
      const m = cakeMove(s);
      if (!m) return i;
      s[m[0]] = m[1];
    }
    return best;
  };
  const keep = new Keep(0.5);
  return {
    step(dt) {
      for (const t of go.take()) {
        const d = layers.indexOf(t);
        const p = pos(t);
        const to = X.findIndex((x) => Math.abs(p.x - x) < 3.4);
        if (to < 0 || p.y < top) w.emit(HK_EVENT.drop, p.x, p.y);
        else if (at.some((s, i) => i < d && s === to && i !== d)) w.emit(HK_EVENT.bad, p.x, p.y);
        else at[d] = to;
        lay(d);
      }
      // Брати можна лише верхній ярус
      layers.forEach((t, d) => (t.grab = !at.some((s, i) => i < d && s === at[d] && !w.held(layers[i]))));
      if (keep.step(at.every((s) => s === 2) && layers.every((t) => t.pin), dt)) return 1;
      return Math.min(0.95, ((best - left()) / best) * 0.95);
    },
    count: () => [at.filter((s) => s === 2).length, k],
    jobs() {
      const m = cakeMove(at);
      if (!m) return [];
      const t = layers[m[0]];
      return [{ thing: t, hands: w.need(t), to: (h) => {
        const p = pos(t);
        const x = X[m[1]];
        if (Math.abs(p.x - x) < 0.9 && p.y > top) return "drop";
        return p.y < top + k * high - 0.5 && Math.abs(p.x - x) > 3.6 ? upright(h, p.x, top + k * high + 1.6) : upright(h, x, top + k * high + 1);
      } }];
    },
  };
};

// ---------- Вовк, коза й капуста ----------

const EATS = [[0, 1], [1, 2]] as const; // вовк — козу, коза — капусту
export const bankSafe = (bank: number) => !EATS.some(([a, b]) => bank & (1 << a) && bank & (1 << b));

/** Кого везти далі (−1 — порожній човен): right — хто праворуч, side — де човен */
export function ferryNext(right: number, side: 0 | 1): number | null {
  const seen = new Set([`${right}:${side}`]);
  let wave: { r: number; s: 0 | 1; first: number | null }[] = [{ r: right, s: side, first: null }];
  while (wave.length) {
    const next: typeof wave = [];
    for (const { r, s, first } of wave) {
      if (r === 7) return first;
      const here = s ? r : 7 & ~r;
      for (const c of [-1, 0, 1, 2]) {
        if (c >= 0 && !(here & (1 << c))) continue;
        const bit = c < 0 ? 0 : 1 << c;
        if (!bankSafe(here & ~bit)) continue;
        const q = r ^ bit;
        const o: 0 | 1 = s ? 0 : 1;
        if (seen.has(`${q}:${o}`)) continue;
        seen.add(`${q}:${o}`);
        next.push({ r: q, s: o, first: first ?? c });
      }
    }
    wave = next;
  }
  return null;
}

const ferry: Build = (w, n) => {
  floor(w);
  const y = 4.6;
  const [xl, xr] = [8, 24];
  block(w, "cliff", 0, G, xl, y);
  block(w, "cliff", xr, G, HOOKS.w, y);
  const level = y - 1.3;
  w.zones.push({ kind: "water", r: [xl, G, xr, level] }, { kind: "goal", r: [xr + 0.2, y, HOOKS.w, y + 3], label: "СЮДИ" });
  const DOCK = [xl + 2.9, xr - 2.9];
  const boat = w.add({ look: "boat", name: "Човен", x: DOCK[0], y: level + 0.2, shapes: [box(-2.6, -0.5, 2.6, 0.5)], w: n > 5 ? 2.3 : n > 2 ? 1.6 : 0.9, upright: true, home: false, friction: 0.2 });
  boat.body.setGravityScale(0);
  for (let f = boat.body.getFixtureList(); f; f = f.getNext()) f.setFilterData({ groupIndex: 0, categoryBits: 0, maskBits: 0 });
  const NAMES = [["wolf", "Вовк"], ["goat", "Коза"], ["cabbage", "Капуста"]] as const;
  type Loc = "L" | "R" | "B";
  const loc: Loc[] = ["L", "L", "L"];
  const beasts = NAMES.map(([look, name], i) => w.add({ look, name, x: 1.6 + i * 2.4, y: y + 0.9, shapes: [disc(0.95)], w: 0.7, upright: true, home: false, tag: String(i) }));
  const lay = (i: number) => {
    const t = beasts[i];
    if (loc[i] === "B") w.pin(t, pos(boat).x, pos(boat).y + 1.15);
    else w.pin(t, (loc[i] === "L" ? 1.6 : 25.8) + i * 2.4, y + 0.9);
  };
  beasts.forEach((_, i) => lay(i));
  const go = new Letgo(w, beasts);
  let dock: 0 | 1 | null = 0;
  /** Звідки відпливли й чи завертаємо назад */
  let from: 0 | 1 = 0;
  let scold = 0;
  const bank = (s: 0 | 1) => beasts.reduce((m, _, i) => m | (loc[i] === (s ? "R" : "L") ? 1 << i : 0), 0);
  const cargo = () => loc.indexOf("B");
  const keep = new Keep(0.5);
  let trips = 0;
  const side = (s: 0 | 1): Loc => (s ? "R" : "L");
  return {
    step(dt) {
      const p = pos(boat);
      const held = w.held(boat);
      // Човен ходить лише по воді; без рук сам тулиться до причалу
      let vx = boat.body.getLinearVelocity().x;
      if (scold > 0) {
        scold -= dt;
        vx = (DOCK[from] - p.x) * 5;
      } else if (!held) vx = Math.abs(p.x - DOCK[0]) < 2 ? (DOCK[0] - p.x) * 3 : Math.abs(p.x - DOCK[1]) < 2 ? (DOCK[1] - p.x) * 3 : vx * 0.96;
      const x = Math.max(DOCK[0], Math.min(DOCK[1], p.x));
      boat.body.setTransform(new Vec2(x, level + 0.2 + Math.sin(w.time * 2) * 0.06), Math.max(-0.12, Math.min(0.12, -vx * 0.012)));
      boat.body.setAngularVelocity(0);
      boat.body.setLinearVelocity(new Vec2(Math.max(-6.5, Math.min(6.5, vx)), 0));
      boat.grab = scold <= 0;
      const at = Math.abs(x - DOCK[0]) < 0.7 ? 0 : Math.abs(x - DOCK[1]) < 0.7 ? 1 : null;
      if (at !== null) {
        if (at !== from && dock === null) trips++;
        dock = at;
        if (scold <= 0) from = at;
      } else if (Math.abs(x - DOCK[from]) > 1.3 && dock !== null && scold <= 0) {
        dock = null;
        const left = bank(from);
        if (!bankSafe(left)) {
          // Хтось уже облизується — човен завертає
          scold = 1.6;
          for (const h of w.holders(boat)) w.release(h, false);
          const eater = left & 1 && left & 2 ? 0 : 1;
          w.emit(HK_EVENT.bad, pos(beasts[eater]).x, pos(beasts[eater]).y + 1);
          w.emit(HK_EVENT.bleat, pos(beasts[1]).x, pos(beasts[1]).y);
        }
      }
      const drop = go.take();
      beasts.forEach((t, i) => {
        if (w.held(t)) {
          // Човен відплив — пасажира з рук не довезти
          const here = pos(t);
          if (dock === null || (here.x > DOCK[0] + 3.4 && dock === 0) || (here.x < DOCK[1] - 3.4 && dock === 1)) for (const h of w.holders(t)) w.release(h, true);
          else return;
          drop.push(t);
        }
        t.grab = dock !== null && (loc[i] === "B" || loc[i] === side(dock));
      });
      for (const t of drop) {
        const i = beasts.indexOf(t);
        const here = pos(t);
        if (dock !== null) {
          const c = cargo();
          if (Math.abs(here.x - x) < 2.4) {
            if (c < 0 || c === i) loc[i] = "B";
            else w.emit(HK_EVENT.bad, here.x, here.y);
          } else if (dock ? here.x > xr - 0.6 : here.x < xl + 0.6) loc[i] = side(dock);
        }
        lay(i);
      }
      const c = cargo();
      if (c >= 0 && !w.held(beasts[c])) lay(c);
      if (keep.step(loc.every((l) => l === "R"), dt)) return 1;
      return Math.min(0.95, loc.filter((l) => l === "R").length * 0.25 + Math.min(0.15, trips * 0.02));
    },
    count: () => [loc.filter((l) => l === "R").length, 3],
    extra: () => [scold > 0 ? 1 : 0],
    jobs() {
      if (dock === null) return [{ thing: boat, hands: w.need(boat), to: (h) => [pos(boat).x + (from ? -1.6 : 1.6) + h.local.x, level + 0.6] }];
      const c = cargo();
      // Пасажир у човні — вважаймо, що він на цьому березі
      const right = bank(1) | (c >= 0 && dock ? 1 << c : 0);
      const next = ferryNext(right, dock);
      if (next === null) return c >= 0 ? [bring(w, beasts[c], 28.4, y + 2.6, 1.5, 9)] : [];
      if (c >= 0 && c !== next) return [bring(w, beasts[c], dock ? 26.6 : 4, y + 2.6, 1.2, 9)];
      if (next >= 0 && c < 0) return [bring(w, beasts[next], DOCK[dock], y + 2.4, 0.9, 9)];
      return [{ thing: boat, hands: w.need(boat), to: (h) => [pos(boat).x + (dock ? -1.6 : 1.6) + h.local.x, level + 0.6] }];
    },
  };
};

// ---------- Двері з характером ----------

const doors: Build = (w, n) => {
  floor(w);
  const roof = 5.2;
  block(w, "bank", 6.6, roof, 27.4, HOOKS.h, { friction: 0.3 });
  const gx = [9.5, 16, 22.5];
  const gates = gx.map((x, i) => {
    const t = w.add({ look: "gate", x, y: G + 2.05, shapes: [rect(0.6, 4.1)], grab: false, home: false, tint: i, snap: 0 });
    t.body.setType("kinematic");
    return t;
  });
  const both = n > 3;
  const count = (both ? 4 : 3) + Math.min(1, w.hard);
  const ids = shuffle(w, Array.from({ length: count }, (_, i) => i));
  /** Які важелі відчиняють двері: великій бригаді — по два водночас */
  const keys = gx.map((_, i) => (both ? [ids[i % count], ids[(i + 1 + (w.hard > 1 && i === 2 ? 1 : 0)) % count]] : [ids[i]]));
  const levers = Array.from({ length: count }, (_, i) =>
    w.add({ look: "lever", name: "Важіль", x: 17 + (i - (count - 1) / 2) * 4, y: 11.6, shapes: [box(-1, -1.3, 1, 1.3)], tint: i, press: () => void 0 }),
  );
  const safe = w.add({ look: "safe", name: "Сейф", x: 3.4, y: G + 1.3, shapes: [rect(2.6, 2.4)], w: n > 5 ? 1.7 : 0.9, upright: true, friction: 0.12, bounce: 0 });
  w.zones.push({ kind: "goal", r: [27.6, G, HOOKS.w, roof], label: "ВИХІД" });
  const keep = new Keep(0.4);
  const open = (i: number) => keys[i].every((k) => w.pressed(levers[k]));
  const next = () => gx.findIndex((x) => x > pos(safe).x - 1.6);
  return {
    step(dt) {
      const p = pos(safe);
      gates.forEach((t, i) => {
        const under = Math.abs(p.x - gx[i]) < 1.9 && p.y < roof;
        const to = open(i) ? G + 6.1 : under ? Math.max(pos(t).y, G + 4.7) : G + 2.05;
        t.body.setLinearVelocity(new Vec2(0, Math.max(-9, Math.min(9, (to - pos(t).y) * 7))));
      });
      if (keep.step(p.x > 28.6 && p.y < roof, dt)) return 1;
      return Math.min(0.95, Math.max(0, (p.x - 3.4) / 25.2) * 0.95);
    },
    count: () => [next() < 0 ? 3 : next(), 3],
    // Які двері відчинені, які важелі натиснуто
    extra: () => [gx.reduce((m, _, i) => m | (open(i) ? 1 << i : 0), 0), levers.reduce((m, t, i) => m | (w.pressed(t) ? 1 << i : 0), 0)],
    jobs() {
      const i = next();
      const out: Job[] = i < 0 ? [] : keys[i].map((k) => ({ thing: levers[k], at: [0, 0], hands: 1, to: () => "wait" }));
      const pull: Job = {
        thing: safe,
        hands: w.need(safe),
        to: () => {
          const p = pos(safe);
          const shut = i >= 0 && pos(gates[i]).y < G + 5;
          if (p.y > G + 2.2) return [p.x, G + 1.4];
          if (p.x > 29) return "drop";
          return [Math.min(p.x + 1.9, shut ? gx[i] - 1.7 : 40), G + 1.5];
        },
      };
      return [pull, ...out];
    },
  };
};

// ---------- Валіза не закривається ----------

/** Розрізати прямокутник на фігурки по 3–5 клітинок */
export function cutCase(cols: number, rows: number, random: () => number, max = 5): number[][] {
  for (;;) {
    const owner = Array.from({ length: cols * rows }, () => -1);
    const parts: number[][] = [];
    const around = (i: number) => [i % cols ? i - 1 : -1, i % cols < cols - 1 ? i + 1 : -1, i - cols, i + cols].filter((k) => k >= 0 && k < cols * rows && owner[k] < 0);
    let ok = true;
    while (ok) {
      // Починаємо з клітинки, де найтісніше, — так рідше лишаються діри
      const free = owner.flatMap((o, i) => (o < 0 ? [i] : []));
      if (!free.length) return parts;
      const seed = free.sort((a, b) => around(a).length - around(b).length || a - b)[0];
      const part = [seed];
      owner[seed] = parts.length;
      const size = 3 + Math.floor(random() * (max - 2));
      while (part.length < size) {
        const grow = part.flatMap(around);
        if (!grow.length) break;
        const k = grow[Math.floor(random() * grow.length)];
        part.push(k);
        owner[k] = parts.length;
      }
      if (part.length < 3) ok = false;
      else parts.push(part);
    }
  }
}

const pack: Build = (w, n) => {
  floor(w);
  const cols = n > 3 || w.hard > 1 ? 7 : 6;
  const rows = w.hard && n > 2 ? 4 : 3;
  const c = 1.55;
  const [x0, y0] = [16 - (cols * c) / 2, 7.4];
  ghost(w.add({ look: "case", x: 16, y: y0 + (rows * c) / 2, shapes: [rect(cols * c + 0.5, rows * c + 0.5)], fixed: true, tint: cols * 10 + rows }));
  const parts = cutCase(cols, rows, w.random);
  /** Середина фігурки в клітинках */
  const mids = parts.map((p) => {
    const xs = p.map((i) => i % cols);
    const ys = p.map((i) => Math.floor(i / cols));
    return { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs) + 1, h: Math.max(...ys) - Math.min(...ys) + 1 };
  });
  const order = shuffle(w, parts.map((_, i) => i));
  const spots = litter(order.map((i) => [mids[i].w * c, mids[i].h * c]), 0.6, 31.4);
  const things: Thing[] = [];
  /** Клітинки фігурки від її лівого нижнього кута */
  const cells: [number, number][][] = [];
  order.forEach((i, k) => {
    const m = mids[i];
    const list = parts[i].map((q): [number, number] => [(q % cols) - m.x, Math.floor(q / cols) - m.y]);
    const e = 0.05;
    const shapes = list.map(([a, b]): HkShape => box((a - m.w / 2) * c + e, (b - m.h / 2) * c + e, (a + 1 - m.w / 2) * c - e, (b + 1 - m.h / 2) * c - e));
    cells.push(list);
    things.push(w.add({ look: "stuff", name: "Манаття", x: spots[k][0], y: spots[k][1], shapes, w: 0.5 + list.length * 0.06, upright: true, tag: String(i), tint: k, bounce: 0 }));
  });
  /** Де лежить: клітинка лівого нижнього кута */
  const put = new Map<Thing, [number, number]>();
  const go = new Letgo(w, things);
  const center = (t: Thing, [a, b]: [number, number]): [number, number] => {
    const m = mids[+t.tag];
    return [x0 + (a + m.w / 2) * c, y0 + (b + m.h / 2) * c];
  };
  const taken = (t: Thing) => (put.get(t) ? cells[things.indexOf(t)].map(([a, b]) => `${a + put.get(t)![0]}:${b + put.get(t)![1]}`) : []);
  const keep = new Keep(0.6);
  const filled = () => things.reduce((s, t) => s + (put.has(t) ? cells[things.indexOf(t)].length : 0), 0);
  return {
    step(dt) {
      for (const t of [...put.keys()]) if (!t.pin) put.delete(t);
      for (const t of go.take()) {
        const m = mids[+t.tag];
        const p = pos(t);
        const a = Math.round((p.x - x0) / c - m.w / 2);
        const b = Math.round((p.y - y0) / c - m.h / 2);
        if (a < 0 || b < 0 || a + m.w > cols || b + m.h > rows || dist(...center(t, [a, b]), p.x, p.y) > c) continue;
        put.set(t, [a, b]);
        const mine = new Set(taken(t));
        // Хто заважав — випадає
        for (const o of [...put.keys()]) {
          if (o === t || !taken(o).some((k) => mine.has(k))) continue;
          put.delete(o);
          w.unpin(o);
          o.body.setLinearVelocity(new Vec2((w.random() - 0.5) * 6, 3));
          w.emit(HK_EVENT.bad, pos(o).x, pos(o).y);
        }
        w.pin(t, ...center(t, [a, b]));
      }
      if (keep.step(filled() === cols * rows, dt)) return 1;
      return Math.min(0.95, (filled() / (cols * rows)) * 0.9);
    },
    count: () => [filled(), cols * rows],
    jobs: () =>
      things.flatMap((t) => {
        const m = mids[+t.tag];
        const at = put.get(t);
        return at && at[0] === m.x && at[1] === m.y ? [] : [bring(w, t, ...center(t, [m.x, m.y]), 0.35)];
      }),
  };
};

// ---------- Люстра з приданого ----------

const glass: Build = (w, n) => {
  floor(w);
  block(w, "wall", 8.4, G, 9.6, 10.4);
  block(w, "wall", 16, 6.6, 17.2, HOOKS.h);
  block(w, "wall", 23.4, G, 24.6, 10.4);
  const goal = [25.2, G, HOOKS.w, G + 4.2] as const;
  w.zones.push({ kind: "goal", r: [...goal], label: "БАЛЬНА ЗАЛА" });
  const start: [number, number] = [4.2, G + 1.2];
  const t = w.add({ look: "chandelier", name: "Люстра", x: start[0], y: start[1], shapes: [rect(3, 2.2)], w: crew(n) * 1.3, snap: Math.PI * 2, friction: 0.6, bounce: 0.05 });
  let cracks = 0;
  let safe = 0;
  let max = 0;
  const limit = 2.6;
  const old = w.onThud;
  w.onThud = (x, f) => {
    old?.(x, f);
    if (x !== t || !w.open || w.time < safe || f / t.body.getMass() < limit) return;
    safe = w.time + 0.9;
    cracks++;
    w.emit(HK_EVENT.bad, pos(t).x, pos(t).y);
  };
  const keep = new Keep(0.8);
  const path: [number, number][] = [[4.2, 13.6], [12.6, 13.4], [12.9, 3.9], [20.3, 3.9], [20.4, 13.6], [28.4, 13.4], [28.4, 2.3]];
  let leg = 0;
  return {
    step(dt) {
      const p = pos(t);
      if (cracks >= 3) {
        // Розбилась — графиня дістає запасну
        cracks = 0;
        leg = 0;
        w.emit(HK_EVENT.thud, p.x, p.y, 90);
        for (const h of w.holders(t)) w.release(h, true);
        w.place(t, ...start);
        safe = w.time + 2;
      }
      max = Math.max(max, inside(p.x, p.y, goal) ? 0.9 : p.x > 23 ? 0.75 : p.x > 16.6 ? 0.5 : p.x > 9 ? 0.25 : 0);
      if (keep.step(inside(p.x, p.y, goal) && !w.held(t) && speed(t) < 0.4, dt)) return 1;
      return max;
    },
    hold: () => keep.left,
    extra: () => [cracks],
    jobs() {
      const p = pos(t);
      if (inside(p.x, p.y, goal) && p.y < G + 2) return w.held(t) ? [{ thing: t, hands: 8, to: () => "drop" }] : [];
      while (leg < path.length - 1 && dist(p.x, p.y, ...path[leg]) < 0.8) leg++;
      const [x, y] = path[leg];
      const d = dist(p.x, p.y, x, y);
      const k = Math.min(1, 1.5 / Math.max(0.01, d));
      // Впала дорогою — піднімаємось рівно там, де лежить
      const low = leg > 0 && p.y < 3 && leg !== 3 && leg !== 2 && leg !== 6;
      return [{ thing: t, at: [w.holders(t).length % 2 ? 1 : -1, 0.6], hands: 8, to: (h) => (low ? upright(h, p.x, p.y + 1.5) : upright(h, p.x + (x - p.x) * k, p.y + (y - p.y) * k)) }];
    },
  };
};

export const PUZZLES = { lamps, bells, sign, photo, pipes, gears, lift, laser, jugs, cake, ferry, doors, pack, glass } satisfies Partial<Record<HkOrderId, Build>>;
