/**
 * «Гострий прийом»: кубики їжі біжать кухонним столом до злого сушиста, а той пускає ножем повітряні хвилі.
 * Хвиля справді відрізає ту частину тіла, через яку пройшла. Добігли — таранять шефа головою.
 * Світ: x — упоперек столу, y — угору, z — уперед, до шефа. Одиниця — ребро цілого кубика.
 */

export type KnifePhase = "intro" | "round" | "roundEnd" | "final";

export const KNIFE = {
  minPlayers: 2,
  maxPlayers: 8,
  /** Довжина столу й ширина доріжки */
  len: 112,
  w: 7.6,
  /** Швидкість: на початку й біля шефа */
  run: [2.8, 3.8],
  side: 5.4,
  accel: 34,
  jump: 6.7,
  gravity: 17.5,
  /** Від чого тіло розсипається, частка цілого */
  crumble: 0.17,
  /** Звідки починається двобій із шефом */
  ring: 11,
  /** Де стоїть голова шефа */
  head: { y: 5.6, z: 4.6 },
  /** Де закінчується стіл: шеф стоїть за ним */
  end: 1.4,
  /** Шеф ходить уздовж краю; влучить той, хто стрибнув майже навпроти */
  chef: { x: 2.3, v: 1.7, home: 0.9, reach: 1.45 },
  /** Долоня: радіус ляпаса, замах, скільки лежить на столі */
  palm: { r: 1.5, warn: 1.05, stay: 1.5 },
  /** Відтятий шматок: скільки летить і скільки лежить, с */
  chunk: { fly: 0.6, left: 2.6, r: 0.9 },
  /** Муха: швидкість, радіус штурхана, перезарядка */
  fly: { v: 7.5, r: 1.5, cool: 2.4 },
} as const;

/** Хто біжить: колір боків, колір зрізу */
export interface KnifeFood {
  id: string;
  title: string;
  color: string;
  inside: string;
}
export const KNIFE_FOODS: KnifeFood[] = [
  { id: "tofu", title: "Тофу", color: "#f6efdc", inside: "#fffaf0" },
  { id: "cheese", title: "Сир", color: "#f7b92e", inside: "#ffd566" },
  { id: "melon", title: "Кавун", color: "#2f8f3e", inside: "#ee4256" },
  { id: "salmon", title: "Лосось", color: "#f5794f", inside: "#ff9d72" },
  { id: "jelly", title: "Холодець", color: "#a9744a", inside: "#c9925d" },
  { id: "beet", title: "Буряк", color: "#8c1f5b", inside: "#c23482" },
  { id: "matcha", title: "Чайний бісквіт", color: "#8fbf4d", inside: "#c4e07f" },
  { id: "berry", title: "Чорничний мус", color: "#4a5fc4", inside: "#8b9bf0" },
];

/** Хто добігає, коли гравців мало */
export const KNIFE_MIN = 4;
export const KNIFE_BOT_NAMES = ["Су-шеф Кубик", "Недоїдок", "Пані Порція", "Кум Добавка", "Залишок учорашній", "Гарнір Петрович", "Скибка Без Паніки", "Дегустатор"];

/** Підлянка подачі: у першій — без нічого */
export type KnifeTwist = "soy" | "rolls" | "wasabi" | "double" | "dark";
export const KNIFE_TWISTS: Record<KnifeTwist, { title: string; text: string }> = {
  soy: { title: "Соєвий потоп", text: "Стіл залито соусом: рушити легко, спинитися ніяк" },
  rolls: { title: "Роли котяться", text: "Шеф пускає назустріч великі роли. Їх перестрибують або обходять" },
  wasabi: { title: "Усе у васабі", text: "Хто наступить, той летить удвічі швидше, навіть якщо не хотілося" },
  double: { title: "Два ножі", text: "Хвилі йдуть парами: за першою одразу летить друга" },
  dark: { title: "Вибило пробки", text: "Світла нема. Видно тільки хвилі й шефове обличчя" },
};
export const KNIFE_TWIST_LIST = Object.keys(KNIFE_TWISTS) as KnifeTwist[];
export const KNIFE_COURSES = ["Закуска", "Перша страва", "Головна страва", "Десерт"];

/** Форма хвилі: рубай, коса, низька, висока */
export const KNIFE_WAVES = ["chop", "slant", "low", "high"] as const;
export type KnifeWave = (typeof KNIFE_WAVES)[number];

/** Що стоїть і лежить на столі */
export const KNIFE_ITEMS = ["bottle", "bowl", "cucumber", "soy", "wasabi", "rice", "lid"] as const;
export type KnifeItem = (typeof KNIFE_ITEMS)[number];

/** З чого складено стіл: конвеєр зносить убік, плита підкидає, щілину треба перестрибнути */
export const KNIFE_ZONES = ["belt", "grill", "gap"] as const;
export type KnifeZone = (typeof KNIFE_ZONES)[number];

export const KNIFE_POINTS = {
  /** За ціле тіло; за частину — частка */
  body: 500,
  butt: 30,
  ko: 70,
  first: 50,
  /** Кожен відсоток шляху, якщо шеф переміг */
  way: 1,
  /** Муха звела когось під ніж */
  fly: 25,
  finalMult: 2,
} as const;

export interface KnifeBot {
  id: string;
  name: string;
}
export interface KnifeAward {
  id: string;
  emoji: string;
  title: string;
  playerId: string;
  text: string;
}
export interface KnifeNews {
  id: number;
  kind: "half" | "crumble" | "butt" | "ring";
  who: string;
  /** Скільки відсотків тіла лишилось */
  left: number;
}
export interface KnifeResult {
  win: boolean;
  ko: string | null;
  /** Відсоток тіла, 0 — розсипався */
  body: Record<string, number>;
  gained: Record<string, number>;
  /** Зрізи кожного: для портретів на підсумку */
  cuts: Record<string, number[]>;
}

export interface KnifePublic {
  phase: KnifePhase;
  serverNow: number;
  timer: { endsAt: number; duration: number } | null;
  mode: string;
  round: number;
  rounds: number;
  mult: number;
  twist: KnifeTwist | null;
  live: boolean;
  /** Хтось уже добіг: двобій */
  ring: boolean;
  order: string[];
  /** Їжа кожної фігури, індекс у KNIFE_FOODS */
  foods: number[];
  bots: KnifeBot[];
  /** Посуд і соуси: [вид, x·100, z·100] */
  items: number[][];
  /** Ділянки столу: [вид, від z·100, до z·100, куди несе: −1 або 1] */
  zones: number[][];
  alive: string[];
  news: KnifeNews | null;
  result: KnifeResult | null;
  awards: KnifeAward[];
}

export interface KnifePrivate {
  food: number;
  alive: boolean;
  /** Відсоток тіла */
  body: number;
  cuts: number[];
  shield: boolean;
  /** Добіг до шефа: стрибок б'є його в лоб */
  edge: boolean;
  /** Росте з кожним зрізом і ударом: телефон вібрує */
  hits: number;
  /** Муха готова до штурхана */
  buzz: boolean;
}

export type KnifeAction = { t: "joy"; x: number; y: number } | { t: "jump" };

export const KNIFE_FLAG = { fly: 1, air: 2, shield: 4, stun: 8, fast: 16, butt: 32, fresh: 64, edge: 128, fell: 256 } as const;
export const KNIFE_EVENT = { cut: 1, crumble: 2, wave: 3, swing: 4, jump: 5, stomp: 6, bump: 7, pick: 8, shield: 9, butt: 10, ko: 11, near: 12, fly: 13, land: 14, miss: 15, slam: 16, fall: 17, sizzle: 18 } as const;

/**
 * Кадр для ТВ (30 разів на секунду):
 * t — час, мс; r — подача;
 * k — фігури: [x, y, z (·100), прапорці, відсоток тіла];
 * w — хвилі: [номер, форма, x·100, y·100, кут·1000, півдовжина·100, z·100, готовність 0…100 (100 — летить)];
 * o — роли, що котяться: [x·100, z·100];
 * i — підібране зі столу: по символу на предмет;
 * h — шеф: [нерви 0…100, лють 0…100, x·100 — куди дивиться, x·100 — де стоїть];
 * c — відтяті шматки, які ще можна підібрати: [номер, чий, x·100, z·100, скільки лишилось лежати 0…100];
 * p — долоня: [x·100, z·100, замах 0…100; 101 — лежить на столі] або порожньо;
 * b — зрізи всіх фігур, лише коли змінились (і раз на пів секунди): по чотири числа ·1000 на зріз;
 * e — події: [тип, x·100, y·100, z·100, сила, фігура].
 */
export interface KnifeFrame {
  t: number;
  r: number;
  k: number[][];
  w: number[][];
  o: number[][];
  i: string;
  h: [number, number, number, number];
  c: number[][];
  p: number[];
  b?: number[][];
  e: number[][];
}

// ---------- Тіло: опуклий многогранник, який ріжуть площини ----------

export type V3 = [number, number, number];
/** Грань: -1 — зріз, 0…5 — рідний бік (0 права, 1 ліва, 2 верх, 3 низ, 4 перед, 5 спина) */
export interface KnifeFace {
  side: number;
  pts: V3[];
}
/** Площина n·p = d; лишається бік n·p ≤ d */
export type KnifePlane = [number, number, number, number];

const h = 0.5;
export const knifeCube = (): KnifeFace[] => [
  { side: 0, pts: [[h, -h, -h], [h, h, -h], [h, h, h], [h, -h, h]] },
  { side: 1, pts: [[-h, -h, h], [-h, h, h], [-h, h, -h], [-h, -h, -h]] },
  { side: 2, pts: [[-h, h, -h], [-h, h, h], [h, h, h], [h, h, -h]] },
  { side: 3, pts: [[-h, -h, h], [-h, -h, -h], [h, -h, -h], [h, -h, h]] },
  { side: 4, pts: [[-h, -h, h], [h, -h, h], [h, h, h], [-h, h, h]] },
  { side: 5, pts: [[h, -h, -h], [-h, -h, -h], [-h, h, -h], [h, h, -h]] },
];

export function knifeClip(faces: KnifeFace[], [a, b, c, d]: KnifePlane): KnifeFace[] {
  const at = (p: V3) => a * p[0] + b * p[1] + c * p[2] - d;
  const E = 1e-7;
  // Площина нічого не чіпає — тіло те саме (і кришка поверх наявної грані не з'явиться)
  if (!faces.some((f) => f.pts.some((p) => at(p) > E))) return faces;
  const out: KnifeFace[] = [];
  const rim: V3[] = [];
  for (const f of faces) {
    const pts: V3[] = [];
    for (let i = 0; i < f.pts.length; i++) {
      const p = f.pts[i];
      const q = f.pts[(i + 1) % f.pts.length];
      const s = at(p);
      const t = at(q);
      if (s <= E) pts.push(p);
      // Вершина рівно на площині — теж край зрізу
      if (Math.abs(s) <= E) rim.push(p);
      if ((s < -E && t > E) || (s > E && t < -E)) {
        const k = s / (s - t);
        const m: V3 = [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k, p[2] + (q[2] - p[2]) * k];
        pts.push(m);
        rim.push(m);
      }
    }
    if (pts.length > 2) out.push({ side: f.side, pts });
  }
  if (rim.length > 2 && out.length) {
    // Кришка зрізу: точки по колу довкола середини, проти годинникової, якщо дивитися з боку зрізу
    const m = rim.reduce<V3>((s, p) => [s[0] + p[0] / rim.length, s[1] + p[1] / rim.length, s[2] + p[2] / rim.length], [0, 0, 0]);
    const u: V3 = Math.abs(a) < 0.8 ? [0, c, -b] : [-c, 0, a];
    const v: V3 = [b * u[2] - c * u[1], c * u[0] - a * u[2], a * u[1] - b * u[0]];
    const dot = (p: V3, q: V3) => (p[0] - m[0]) * q[0] + (p[1] - m[1]) * q[1] + (p[2] - m[2]) * q[2];
    const pts = rim
      .map((p) => ({ p, w: Math.atan2(dot(p, v), dot(p, u)) }))
      .sort((x, y) => x.w - y.w)
      .map((x) => x.p)
      .filter((p, i, l) => ((q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) > 1e-6)(l[(i || l.length) - 1]));
    if (pts.length > 2) out.push({ side: -1, pts });
  }
  return out;
}

export function knifeVolume(faces: KnifeFace[]): number {
  if (faces.length < 4) return 0;
  let n = 0;
  const m: V3 = [0, 0, 0];
  for (const f of faces) for (const p of f.pts) (n++, (m[0] += p[0]), (m[1] += p[1]), (m[2] += p[2]));
  m[0] /= n;
  m[1] /= n;
  m[2] /= n;
  let sum = 0;
  for (const { pts } of faces)
    for (let i = 1; i + 1 < pts.length; i++) {
      const [p, q, r] = [pts[0], pts[i], pts[i + 1]].map((z) => [z[0] - m[0], z[1] - m[1], z[2] - m[2]]);
      sum += Math.abs(p[0] * (q[1] * r[2] - q[2] * r[1]) - p[1] * (q[0] * r[2] - q[2] * r[0]) + p[2] * (q[0] * r[1] - q[1] * r[0])) / 6;
    }
  return sum;
}

export interface KnifeBox {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  z0: number;
  z1: number;
}
export function knifeBounds(faces: KnifeFace[]): KnifeBox {
  const b = { x0: 9, x1: -9, y0: 9, y1: -9, z0: 9, z1: -9 };
  for (const f of faces)
    for (const [x, y, z] of f.pts) {
      b.x0 = Math.min(b.x0, x);
      b.x1 = Math.max(b.x1, x);
      b.y0 = Math.min(b.y0, y);
      b.y1 = Math.max(b.y1, y);
      b.z0 = Math.min(b.z0, z);
      b.z1 = Math.max(b.z1, z);
    }
  return b;
}

/** Зрізи одним рядком чисел (·1000): так вони їдуть мережею */
export const knifePack = (cuts: KnifePlane[]) => cuts.flatMap((c) => c.map((v) => Math.round(v * 1000)));
export function knifeUnpack(list: readonly number[]): KnifePlane[] {
  const out: KnifePlane[] = [];
  for (let i = 0; i + 3 < list.length; i += 4) out.push([list[i] / 1000, list[i + 1] / 1000, list[i + 2] / 1000, list[i + 3] / 1000]);
  return out;
}
export const knifeBody = (cuts: KnifePlane[]) => cuts.reduce(knifeClip, knifeCube());
