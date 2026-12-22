/**
 * «Пінбол по колу»: стіл — пологий пагорб із гранями. Центр угорі, і з кожної грані кулька котиться до свого краю,
 * а там — луза гравця з двома фліперами. Відбита кулька стає твоєю й летить через пагорб до когось іншого.
 * Форма столу й арени рахуються тут, однаково для сервера й екрана.
 */

export type PbPhase = "intro" | "roundIntro" | "play" | "roundEnd" | "final";
export type PbMode = "mix" | "battle" | "coop" | "sprint";
export type PbRule = "goals" | "paint" | "coins" | "bomb" | "siege" | "boss";
export type PbArenaId = "ring" | "carousel" | "mill" | "vortex" | "tunnels" | "pegs";
export type PbTwist = "sway" | "dark" | "giant" | "turbo" | "gifts";
export type PbItem = "shield" | "triple" | "fire" | "freeze" | "swap" | "sniper" | "big" | "blast";

export const PINBALL = {
  w: 1400,
  h: 1000,
  maxPlayers: 8,
  ballR: 15,
  bombR: 20,
  /** Кут фліпера: опущений і піднятий (від лінії краю, рад) */
  rest: 0.5,
  up: -0.5,
  flipperR: 9,
  gravity: 620,
  maxSpeed: 1180,
  /** Осі фліперів стоять на стільки глибше краю */
  inset: 44,
  bossR: 78,
  itemR: 25,
  portalR: 28,
  coinR: 15,
  /** Клітинка фарби */
  cell: 40,
};

export const PB_COLORS = ["#ef4444", "#3b8cff", "#46c263", "#ffc62b", "#a566f5", "#ff8126", "#1fc8cf", "#ff9ccf"];
export const PB_COLOR_NAMES = ["червоний", "синій", "зелений", "жовтий", "фіолетовий", "помаранчевий", "бірюзовий", "рожевий"];

/** Раунди в партії */
export const PB_ROUNDS: Record<PbMode, number> = { mix: 5, battle: 5, coop: 3, sprint: 3 };
/** Бали за місце в раунді; в останньому — ×2 */
export const PB_PLACE = [500, 350, 250, 180, 130, 90, 60, 40];
/** «Разом»: за переможеного боса й за кожне серце, що лишилось */
export const PB_COOP = { boss: 250, heart: 25, hearts: (n: number) => 8 + n * 3 };
/** «Разом» кульок менше, зате серця спільні */
export const pbCoopBalls = (n: number) => Math.max(2, Math.ceil(n * 0.6));
/** Кульок на столі залежно від кількості гравців */
export const pbBalls = (n: number) => [3, 3, 3, 4, 5, 5, 6, 7, 7][Math.min(8, n)];
export const PB_BOSS_HP = (n: number, k: number) => Math.round((14 + n * 5) * (1 + k * 0.2));
export const PB_NUDGE = { cooldown: 5000, tilt: 2200 };

export const PB_RULES: Record<PbRule, { emoji: string; title: string; text: string; score: string }> = {
  goals: { emoji: "🥅", title: "Чужі лузи", text: "Забий свою кульку в чужу лузу: +2. Пропуск у себе: −1", score: "очки" },
  paint: { emoji: "🎨", title: "Малярі", text: "Твоя кулька фарбує стіл. Гол — велика ляпка в чужих володіннях. Рахуємо площу", score: "площа" },
  coins: { emoji: "🪙", title: "Монетопад", text: "Збирай монети своєю кулькою. Гол краде в суперника дві", score: "монети" },
  bomb: { emoji: "💣", title: "Гаряча бомба", text: "Відбий бомбу до когось іншого. Вибухне у твоїй частині — мінус 2, а господар бомби бере +2", score: "очки" },
  siege: { emoji: "🧱", title: "Облога", text: "Ламай чужі мури: цеглина +1, гол +2. Кожна твоя вціліла цеглина в кінці: +1", score: "очки" },
  boss: { emoji: "👹", title: "Бос посеред столу", text: "Бий боса своєю кулькою: влучання +1, останній удар +5", score: "влучання" },
};

export const PB_ARENAS: Record<PbArenaId, { title: string; text: string; felt: string; line: string; rim: string }> = {
  ring: { title: "Коло бамперів", text: "Бампери навколо вершини відбивають сильніше, ніж влітає кулька", felt: "#2b2350", line: "#4a3f7c", rim: "#e9dcc0" },
  carousel: { title: "Карусель", text: "Бампери їздять по колу: вікно для пострілу щоразу інше", felt: "#4a1f3a", line: "#6f3759", rim: "#f0c987" },
  mill: { title: "Млин", text: "Лопаті посередині крутяться й відкидають усе, що до них долетить", felt: "#24402f", line: "#3d614a", rim: "#e0d3a8" },
  vortex: { title: "Вир", text: "Вершина ковтає кульки й випльовує їх куди заманеться", felt: "#16344a", line: "#2b5672", rim: "#cfe3e6" },
  tunnels: { title: "Нори", text: "Кулька пірнає в нору й вискакує з іншого боку столу", felt: "#4b3320", line: "#70502f", rim: "#efd3a0" },
  pegs: { title: "Кілочки", text: "Густий ліс кілочків: куди відскочить, не знає ніхто", felt: "#33363f", line: "#50545f", rim: "#d9dbe0" },
};

export const PB_TWISTS: Record<PbTwist, { emoji: string; title: string; text: string }> = {
  sway: { emoji: "🚢", title: "Хитавиця", text: "стіл хилиться то в один бік, то в інший" },
  dark: { emoji: "🔦", title: "Темрява", text: "видно лише біля кульок" },
  giant: { emoji: "🎱", title: "Велетні", text: "кульки вдвічі більші" },
  turbo: { emoji: "⚡", title: "Турбо", text: "усе летить швидше" },
  gifts: { emoji: "🎁", title: "Щедрий стіл", text: "фішки сиплються вдвічі частіше" },
};

export const PB_ITEMS: Record<PbItem, { emoji: string; title: string; text: string; seconds: number }> = {
  shield: { emoji: "🛡️", title: "Щит", text: "Твоя луза зачинена", seconds: 7 },
  triple: { emoji: "🔱", title: "Трійня", text: "Твоя кулька ділиться на три", seconds: 0 },
  fire: { emoji: "🔥", title: "Вогонь", text: "Твої кульки б'ють удвічі сильніше: ×2", seconds: 9 },
  freeze: { emoji: "🧊", title: "Лід", text: "Фліпери лідера замерзають", seconds: 3 },
  swap: { emoji: "🙃", title: "Плутанина", text: "У суперників кнопки навпаки", seconds: 6 },
  sniper: { emoji: "🎯", title: "Снайпер", text: "Наступна кулька з твоїх фліперів летить точно в лузу лідера", seconds: 12 },
  big: { emoji: "🦾", title: "Довгі фліпери", text: "Майже без щілини між ними", seconds: 9 },
  blast: { emoji: "🌪️", title: "Вихор", text: "Здуває всі кульки з твоєї частини столу", seconds: 0 },
};
export const PB_ITEM_LIST = Object.keys(PB_ITEMS) as PbItem[];

export const PB_BOSSES: { name: string; look: "dumpling" | "pumpkin" | "pot" }[] = [
  { name: "Великий Вареник", look: "dumpling" },
  { name: "Гарбуз-Відмова", look: "pumpkin" },
  { name: "Борщ, що википів", look: "pot" },
];

// ---------- Геометрія ----------

export type PbPt = [number, number];

export interface PbSide {
  /** Краї сторони: a — «лівий», якщо дивитись зі свого місця, b — «правий» */
  a: PbPt;
  b: PbPt;
  /** Середина */
  m: PbPt;
  /** Назовні (туди котиться кулька) */
  d: PbPt;
  /** Уздовж краю, від a до b */
  u: PbPt;
  /** Відстань від вершини пагорба */
  depth: number;
  half: number;
  /** Місце гравця або null — глуха стіна з пружиною */
  seat: number | null;
}

export interface PbTable {
  c: PbPt;
  sides: PbSide[];
  /** seat → індекс сторони */
  seats: number[];
  /** Внутрішні кути столу: звідси починаються напрямні до фліперів. corners[k] — між сторонами k-1 і k */
  corners: PbPt[];
  flipLen: number;
  /** Від середини лузи до осі фліпера */
  gap: number;
}

const FACES = [0, 6, 6, 6, 8, 5, 6, 7, 8];
const tables = new Map<number, PbTable>();

export function pbTable(players: number): PbTable {
  const n = Math.max(2, Math.min(PINBALL.maxPlayers, players));
  const known = tables.get(n);
  if (known) return known;
  const m = FACES[n];
  const step = (2 * Math.PI) / m;
  // Вершини: сторона 0 — рівно внизу, далі за годинниковою стрілкою
  const raw = Array.from({ length: m }, (_, k): PbPt => {
    const a = Math.PI / 2 - step / 2 + k * step;
    return [Math.cos(a), Math.sin(a)];
  });
  const [x0, x1] = [Math.min(...raw.map((p) => p[0])), Math.max(...raw.map((p) => p[0]))];
  const [y0, y1] = [Math.min(...raw.map((p) => p[1])), Math.max(...raw.map((p) => p[1]))];
  // Місце для табличок гравців довкола
  const top = 66;
  const side = 120;
  const sy = (PINBALL.h - top * 2) / (y1 - y0);
  const sx = Math.min((PINBALL.w - side * 2) / (x1 - x0), sy * 1.3);
  const c: PbPt = [PINBALL.w / 2 - ((x0 + x1) / 2) * sx, PINBALL.h / 2 - ((y0 + y1) / 2) * sy];
  const v = raw.map(([x, y]): PbPt => [c[0] + x * sx, c[1] + y * sy]);
  const active = n === m ? raw.map((_, k) => k) : n === 2 ? [0, 3] : n === 3 ? [0, 2, 4] : [0, 2, 4, 6];
  const sides = v.map((_, k): PbSide => {
    // Вершини йдуть за годинниковою: у нижньої сторони v[k] — праворуч, v[k+1] — ліворуч
    const b = v[k];
    const a = v[(k + 1) % m];
    const half = Math.hypot(b[0] - a[0], b[1] - a[1]) / 2;
    const u: PbPt = [(b[0] - a[0]) / (2 * half), (b[1] - a[1]) / (2 * half)];
    const d: PbPt = [-u[1], u[0]];
    const mid: PbPt = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    const seat = active.indexOf(k);
    return { a, b, m: mid, d, u, half, depth: (mid[0] - c[0]) * d[0] + (mid[1] - c[1]) * d[1], seat: seat < 0 ? null : seat };
  });
  const shortest = Math.min(...sides.filter((s) => s.seat !== null).map((s) => s.half * 2));
  const flipLen = Math.round(Math.max(78, Math.min(108, shortest * 0.2 + 8)));
  const gap = Math.round(flipLen * Math.cos(PINBALL.rest) + 38);
  // Кути: відсуваємо до вершини пагорба, поки обидві напрямні не стануть досить крутими
  const corners = v.map((p, k): PbPt => {
    const near = [sides[k], sides[(k + m - 1) % m]].filter((s) => s.seat !== null);
    for (let q = 0.04; q < 0.4; q += 0.005) {
      const s: PbPt = [p[0] + (c[0] - p[0]) * q, p[1] + (c[1] - p[1]) * q];
      const ok = near.every((f) => {
        const [lx, ly] = pbLocal(f, s[0], s[1]);
        return Math.atan2(-ly - PINBALL.inset, Math.abs(lx) - gap) > 0.4;
      });
      if (ok) return s;
    }
    return p;
  });
  const t: PbTable = { c, sides, seats: active, corners, flipLen, gap };
  tables.set(n, t);
  return t;
}

/** Точка в координатах сторони: x — уздовж краю, y — назовні (0 — сам край, мінус — усередині столу) */
export function pbLocal(s: PbSide, x: number, y: number): PbPt {
  const dx = x - s.m[0];
  const dy = y - s.m[1];
  return [dx * s.u[0] + dy * s.u[1], dx * s.d[0] + dy * s.d[1]];
}

export function pbWorld(s: PbSide, lx: number, ly: number): PbPt {
  return [s.m[0] + s.u[0] * lx + s.d[0] * ly, s.m[1] + s.u[1] * lx + s.d[1] * ly];
}

/** На якій грані точка і яка частка шляху від вершини (0) до краю (1) */
export function pbFace(t: PbTable, x: number, y: number): [number, number] {
  let best = 0;
  let k = -Infinity;
  t.sides.forEach((s, i) => {
    const q = ((x - t.c[0]) * s.d[0] + (y - t.c[1]) * s.d[1]) / s.depth;
    if (q > k) [k, best] = [q, i];
  });
  return [best, k];
}

/** Кнопки на телефоні стоять так, як фліпери на ТВ: поруч (x) або одна над одною (y). first — перша кнопка */
export function pbButtons(s: PbSide): { axis: "x" | "y"; first: "l" | "r" } {
  const axis = Math.abs(s.u[0]) >= Math.abs(s.u[1]) ? "x" : "y";
  const along = axis === "x" ? s.u[0] : s.u[1];
  return { axis, first: along > 0 ? "l" : "r" };
}

/** «внизу», «вгорі ліворуч»… */
export function pbWhere(s: PbSide): string {
  const [x, y] = s.d;
  const v = y > 0.35 ? "внизу" : y < -0.35 ? "вгорі" : "";
  const h = x > 0.35 ? "праворуч" : x < -0.35 ? "ліворуч" : "";
  return [v, h].filter(Boolean).join(" ");
}

/** Рухомий бампер по еліпсу: центр, радіус, півосі, рад/с, фаза */
export type PbMover = [x: number, y: number, r: number, ax: number, ay: number, w: number, phase: number];

export interface PbArena {
  bumpers: [x: number, y: number, r: number][];
  pegs: [x: number, y: number, r: number][];
  movers: PbMover[];
  /** Млин: центр, довжина лопаті, рад/с, лопатей */
  mill: [x: number, y: number, len: number, w: number, arms: number] | null;
  hole: [x: number, y: number, r: number] | null;
  portals: [x1: number, y1: number, x2: number, y2: number][];
}

/** Арени, у яких вершина вільна: там стане бос */
export const PB_BOSS_ARENAS: PbArenaId[] = ["ring", "carousel", "tunnels"];

/** Усе однаково для кожної сторони, щоб ніхто не мав переваги */
export function pbArena(players: number, id: PbArenaId, rule: PbRule = "goals"): PbArena {
  const boss = rule === "boss";
  const t = pbTable(players);
  const { c, sides, corners } = t;
  const m = sides.length;
  const toSide = (k: number, q: number): PbPt => [c[0] + (sides[k].m[0] - c[0]) * q, c[1] + (sides[k].m[1] - c[1]) * q];
  const toCorner = (k: number, q: number): PbPt => [c[0] + (corners[k].at(0)! - c[0]) * q, c[1] + (corners[k].at(1)! - c[1]) * q];
  const out: PbArena = { bumpers: [], pegs: [], movers: [], mill: null, hole: null, portals: [] };
  const rx = Math.max(...sides.map((s) => Math.abs(s.m[0] - c[0])));
  const ry = Math.max(...sides.map((s) => Math.abs(s.m[1] - c[1])));
  const every = sides.map((_, k) => k);
  switch (id) {
    case "ring":
      if (!boss) out.bumpers.push([c[0], c[1], 34]);
      for (const k of every) out.bumpers.push([...toCorner(k, boss ? 0.62 : 0.5), 24]);
      break;
    case "carousel": {
      const count = m > 6 ? 5 : 4;
      const q = boss ? 0.46 : 0.36;
      for (let k = 0; k < count; k++) out.movers.push([c[0], c[1], 25, rx * q, ry * q, 0.75, (k * 2 * Math.PI) / count]);
      for (const k of every) out.pegs.push([...toCorner(k, 0.72), 11]);
      break;
    }
    case "mill":
      out.mill = [c[0], c[1], 118, 1.5, 3];
      for (const k of every) out.bumpers.push([...toCorner(k, 0.64), 21]);
      break;
    case "vortex":
      out.hole = [c[0], c[1], 170];
      for (const k of every) out.bumpers.push([...toCorner(k, 0.62), 22]);
      break;
    case "tunnels":
      // Нора кожної пари сторін навпроти
      for (let k = 0; k < Math.floor(m / 2); k++) out.portals.push([...toSide(k, 0.44), ...toSide((k + Math.floor(m / 2)) % m, 0.44)]);
      for (const k of every) out.bumpers.push([...toCorner(k, 0.66), 20]);
      if (!boss) out.bumpers.push([c[0], c[1], 30]);
      break;
    case "pegs":
      for (const k of every) {
        out.pegs.push([...toCorner(k, 0.24), 12], [...toCorner(k, 0.72), 12]);
        const a = toCorner(k, 0.48);
        const b = toCorner((k + 1) % m, 0.48);
        out.pegs.push([...a, 12], [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 12]);
      }
      break;
  }
  const rnd = (list: [number, number, number][]) => list.map(([x, y, r]): [number, number, number] => [Math.round(x), Math.round(y), r]);
  out.bumpers = rnd(out.bumpers);
  out.pegs = rnd(out.pegs);
  if (rule === "siege") {
    // Мур не може стояти впритул до бампера
    const walls = pbBricks(players);
    const free = ([x, y, r]: [number, number, number]) => walls.every(([x1, y1, x2, y2]) => Math.hypot(x - (x1 + x2) / 2, y - (y1 + y2) / 2) > r + 46);
    out.bumpers = out.bumpers.filter(free);
    out.pegs = out.pegs.filter(free);
  }
  out.portals = out.portals.map((p) => p.map(Math.round) as PbArena["portals"][number]);
  return out;
}

/** Мури «Облоги»: п'ять цеглин дугою перед кожним. Відрізок x1,y1–x2,y2 і чий */
export const PB_BRICKS = 5;
export function pbBricks(players: number): [x1: number, y1: number, x2: number, y2: number, seat: number][] {
  const t = pbTable(players);
  return t.seats.flatMap((k, seat) => {
    const s = t.sides[k];
    const y = -s.depth * 0.5;
    const span = Math.min(420, s.half * 2 * 0.5 * 0.84);
    const w = span / PB_BRICKS;
    return Array.from({ length: PB_BRICKS }, (_, i): [number, number, number, number, number] => {
      const x = -span / 2 + i * w;
      const bow = (q: number) => y - 26 * (1 - Math.abs(q) / (span / 2)) + 14;
      return [...pbWorld(s, x + 5, bow(x + 5)), ...pbWorld(s, x + w - 5, bow(x + w - 5)), seat];
    });
  });
}

/** Клітинки, які можна фарбувати: центри */
const cellCache = new Map<number, PbPt[]>();
export function pbCells(players: number): PbPt[] {
  const t = pbTable(players);
  const n = t.seats.length;
  const known = cellCache.get(n);
  if (known) return known;
  const { cell, w, h } = PINBALL;
  const out: PbPt[] = [];
  for (let y = cell / 2; y < h; y += cell)
    for (let x = cell / 2; x < w; x += cell) {
      const [k, q] = pbFace(t, x, y);
      const s = t.sides[k];
      const [lx, ly] = pbLocal(s, x, y);
      // Не за напрямними: вони йдуть від кута до осі фліпера
      const [cx, cy] = pbLocal(s, ...t.corners[lx > 0 ? k : (k + 1) % t.sides.length]);
      const edge = s.seat === null ? cy : Math.abs(lx) <= t.gap ? -PINBALL.inset : -PINBALL.inset + ((cy + PINBALL.inset) * (Math.abs(lx) - t.gap)) / (Math.abs(cx) - t.gap);
      if (q < 1 && ly < edge - 4) out.push([x, y]);
    }
  cellCache.set(n, out);
  return out;
}

// ---------- Обмін ----------

/** Кулька в кадрі: id, x, y, власник (−1 — нічия), прапорці (1 вогонь, 2 бомба, 4 снайпер), гніт 0–100 */
export type PbFrameBall = [id: number, x: number, y: number, owner: number, flags: number, fuse: number];

export interface PbFrame {
  t: number;
  b: PbFrameBall[];
  /** Кути фліперів ×100: лівий і правий кожного місця */
  f: number[];
  /** Довгі фліпери: бітова маска місць */
  s?: number;
  e: PbEvent[];
  /** Рухомі бампери */
  m?: number[][];
  /** Кут млина ×100 */
  r?: number;
  /** Бос: x, y, здоров'я */
  z?: [number, number, number];
  /** Цілі цеглини: «1101…» */
  k?: string;
  c?: [x: number, y: number, v: number][];
  u?: [x: number, y: number, kind: number][];
  /** Фарба: власник кожної клітинки, «.» — чисто */
  p?: string;
  /** Нахил столу (хитавиця) ×100 */
  g?: [number, number];
}

/** Подія: що, де, чиє місце (−1 — нічиє), число для напису */
export type PbEvent = [type: number, x: number, y: number, seat: number, value: number];
export const PB_EVENT = {
  flip: 1, bumper: 2, peg: 3, spring: 4, goal: 5, spawn: 6, coin: 7, brick: 8, boss: 9, item: 10,
  portal: 11, hole: 12, spit: 13, boom: 14, shield: 15, nudge: 16, blast: 17, mill: 18, bossDown: 19, snipe: 20, bossSpit: 21, split: 22,
} as const;

export type PbNoteKind = "goal" | "own" | "streak" | "boom" | "wall" | "item" | "used" | "tilt" | "frenzy" | "bossDown" | "bossSpit" | "heart" | "leader";
export interface PbNote {
  id: number;
  kind: PbNoteKind;
  who: string | null;
  whom?: string | null;
  item?: PbItem;
}

export interface PbEffects {
  /** Діє до цієї миті (час сервера) */
  shield?: number;
  big?: number;
  fire?: number;
  freeze?: number;
  swap?: number;
  sniper?: number;
}

export interface PbAward {
  id: string;
  emoji: string;
  title: string;
  playerId: string;
  text: string;
}

export interface PbPublic {
  phase: PbPhase;
  serverNow: number;
  timer: { endsAt: number; duration: number } | null;
  mode: PbMode;
  /** Гравці за місцями навколо столу */
  seats: string[];
  /** Чия луза зачинена, бо телефон не на зв'язку */
  closed: boolean[];
  round: { number: number; total: number; rule: PbRule; arena: PbArenaId; twist: PbTwist | null; boss: number; final: boolean } | null;
  /** Рахунок раунду; для фарби — частка столу, % */
  scores: Record<string, number>;
  items: Record<string, PbItem | null>;
  effects: Record<string, PbEffects>;
  /** «Разом»: спільні серця */
  hearts: { left: number; max: number } | null;
  frenzy: boolean;
  notes: PbNote[];
  /** Підсумок раунду: місця й бали */
  result: { rows: { id: string; place: number; score: number; points: number }[]; won: boolean | null } | null;
  /** Скільки босів переможено («Разом») */
  bossesDown: number;
  awards: PbAward[];
}

export interface PbPrivate {
  seat: number;
  item: PbItem | null;
  nudgeAt: number;
  tiltUntil: number;
  effects: PbEffects;
  /** Лічильники для вібрації: дотики фліперів, пропущені, забиті */
  touches: number;
  missed: number;
  scored: number;
}
