/**
 * «До перших півнів»: ніч у хаті Гапки згори, наживо. Телефон — джойстик, у руках — свічка.
 * Вона освітлює хату на ТВ, і саме на неї йде нечисть. Затулиш долонею — тебе не видно, але й ти не бачиш.
 * Щогодини приходить хтось новий зі своїм правилом. Чия свічка згасла, той дух: ходить крізь стіни й полює на чужі вогники.
 */

export type NightPhase = "intro" | "enter" | "hour" | "after" | "crow" | "final";

export const NIGHT = {
  w: 1800,
  h: 900,
  r: 24,
  speed: 225,
  /** Скільки забирає кожна річ у торбі */
  load: 0.05,
  coverSpeed: 0.5,
  ghostSpeed: 244,
  /** Долоню пече: на скільки секунд її вистачить і як швидко вона холоне */
  coverFor: 3.2,
  coverRest: 4.2,
  /** Після примусового «ой, пече» — з якої частки можна знову */
  coverMin: 0.3,
  /** Радіус світла свічки й кутової свічки */
  light: 330,
  bag: 3,
  pickR: 46,
  pot: { x: 900, y: 470, r: 60, reach: 118 },
  /** Дух: як далеко дме й скільки відсапується */
  blowR: 98,
  blowCooldown: 4,
  /** Щойно ожилого не чіпають, щойно згаслий ще не дме */
  safe: 3.4,
  fresh: 5,
  spareEvery: 13,
  wishEvery: 14,
  maraSees: 540,
  maraWalk: 125,
  maraRun: 208,
  bludR: 230,
  /** Швидше за це — уже тупотить, і упир чує */
  noisy: 95,
  gust: { rest: 3.2, warn: 2.5, blow: 1.3 },
  viy: { walk: 3.4, lift: 2.7, open: 1.7, close: 0.6 },
  upyr: { listen: 1.9, rush: 2.1, walk: 1.7, speed: 395 },
  roosterSpeed: 212,
  holderSpeed: 0.9,
  roosterSafe: 1.4,
} as const;

// ---------- Хата ----------

export type NightRect = readonly [x: number, y: number, w: number, h: number];
export type NightThing = "stove" | "table" | "chest" | "bench" | "barrel" | "shelf" | "sacks" | "bed" | "cradle" | "trunk" | "hay" | "trough";
export interface NightFurniture {
  kind: NightThing;
  at: NightRect;
}

/** Кімнати: 0 комора, 1 ванькир, 2 сіни, 3 хлів, 4 світлиця */
export const NIGHT_ROOM_NAMES = ["Комора", "Ванькир", "Сіни", "Хлів", "Світлиця"];
export const NIGHT_ROOM_CENTERS: readonly (readonly [number, number])[] = [
  [420, 330],
  [1380, 330],
  [420, 570],
  [1380, 570],
  [900, 300],
];
export function nightRoom(x: number, y: number): number {
  if (x < 560) return y < 450 ? 0 : 2;
  if (x > 1240) return y < 450 ? 1 : 3;
  return 4;
}

export const NIGHT_WALLS: readonly NightRect[] = [
  [545, 0, 30, 170],
  [545, 310, 30, 280],
  [545, 730, 30, 170],
  [1225, 0, 30, 170],
  [1225, 310, 30, 280],
  [1225, 730, 30, 170],
  [0, 435, 200, 30],
  [345, 435, 200, 30],
  [1255, 435, 200, 30],
  [1600, 435, 200, 30],
];
/** Двері: на загадках вони грюкають */
export const NIGHT_DOORS: readonly NightRect[] = [
  [545, 170, 30, 140],
  [545, 590, 30, 140],
  [1225, 170, 30, 140],
  [1225, 590, 30, 140],
  [200, 435, 145, 30],
  [1455, 435, 145, 30],
];

const f = (kind: NightThing, x: number, y: number, w: number, h: number): NightFurniture => ({ kind, at: [x, y, w, h] });
/** Щоночі Гапка переставляє меблі: варіанти для кожної кімнати */
export const NIGHT_SETS: readonly (readonly NightFurniture[][])[] = [
  [
    [f("shelf", 30, 0, 230, 58), f("barrel", 240, 185, 92, 92)],
    [f("shelf", 280, 0, 230, 58), f("sacks", 120, 185, 140, 84)],
    [f("barrel", 60, 60, 92, 92), f("chest", 260, 165, 130, 84)],
  ],
  [
    [f("bed", 1630, 20, 150, 200), f("cradle", 1410, 185, 126, 76)],
    [f("bed", 1330, 0, 220, 120), f("chest", 1530, 205, 130, 84)],
    [f("shelf", 1540, 0, 230, 58), f("barrel", 1460, 175, 92, 92)],
  ],
  [
    [f("trunk", 0, 690, 110, 160), f("barrel", 245, 640, 92, 92)],
    [f("bench", 110, 846, 280, 54), f("sacks", 130, 630, 140, 84)],
    [f("chest", 250, 655, 130, 84), f("barrel", 50, 760, 92, 92)],
  ],
  [
    [f("hay", 1650, 730, 150, 170), f("trough", 1410, 655, 160, 72)],
    [f("hay", 1330, 790, 210, 110), f("trough", 1530, 630, 160, 72)],
    [f("barrel", 1450, 640, 92, 92), f("sacks", 1640, 760, 140, 84)],
  ],
  [
    [f("stove", 780, 0, 240, 136), f("table", 660, 650, 180, 104), f("chest", 1020, 255, 130, 84), f("bench", 990, 770, 160, 54)],
    [f("stove", 780, 0, 240, 136), f("table", 965, 650, 180, 104), f("chest", 655, 255, 130, 84), f("bench", 650, 770, 160, 54)],
    [f("stove", 780, 0, 240, 136), f("barrel", 685, 670, 92, 92), f("barrel", 1025, 670, 92, 92), f("trunk", 650, 260, 130, 80), f("sacks", 1020, 260, 140, 84)],
  ],
];
export const nightFurniture = (sets: readonly number[]): NightFurniture[] => NIGHT_SETS.flatMap((s, i) => s[sets[i] ?? 0]);
export const nightSolids = (sets: readonly number[], slammed = false): NightRect[] => [...NIGHT_WALLS, ...(slammed ? NIGHT_DOORS : []), ...nightFurniture(sets).map((x) => x.at)];

/** Чи перетинає відрізок прямокутник, розширений на pad */
export function nightCross(ax: number, ay: number, bx: number, by: number, r: NightRect, pad = 0): boolean {
  let t0 = 0;
  let t1 = 1;
  for (const [a, d, lo, hi] of [
    [ax, bx - ax, r[0] - pad, r[0] + r[2] + pad],
    [ay, by - ay, r[1] - pad, r[1] + r[3] + pad],
  ]) {
    if (Math.abs(d) < 1e-9) {
      if (a <= lo || a >= hi) return false;
      continue;
    }
    const u = (lo - a) / d;
    const v = (hi - a) / d;
    t0 = Math.max(t0, Math.min(u, v));
    t1 = Math.min(t1, Math.max(u, v));
    if (t0 >= t1) return false;
  }
  return true;
}
export const nightSees = (ax: number, ay: number, bx: number, by: number, solids: readonly NightRect[], pad = 0) => !solids.some((r) => nightCross(ax, ay, bx, by, r, pad));

// ---------- Нечисть ----------

export type NightSpirit = "wind" | "mara" | "zlydni" | "viy" | "upyr" | "double" | "blud";
export type NightHour = NightSpirit | "riddle" | "rooster";
export const NIGHT_HOURS: Record<NightHour, { title: string; rule: string; tip: string }> = {
  wind: { title: "Протяг", rule: "Засвистіло в кімнаті — затуляйте свічку долонею або тікайте в сусідню", tip: "Засвистіло — затуляй" },
  mara: { title: "Мара", rule: "Іде на світло. Затулите свічку — і вона вас загубить. Тільки долоню пече", tip: "Побачила — затули свічку й відійди" },
  zlydni: { title: "Злидні", rule: "Тягнуть із торби все, що несете. Доженете злодюжку — заберете назад", tip: "Не носи багато. Вкрали — доганяй" },
  viy: { title: "Вій", rule: "Щойно повіки підіймуться, він побачить кожного, хто не сховався за стіною чи меблями", tip: "Повіки вгору — ховайся за меблі" },
  upyr: { title: "Упир", rule: "Сліпий, зате чує кроки. Коли прислухається — завмріть. Навшпиньки він теж не чує", tip: "Прислухається — завмри" },
  double: { title: "Перелесник", rule: "Прибирає подобу когось із вас. Придивіться: у нього вогник не тремтить", tip: "Не підходь ні до кого. Навіть до своїх" },
  blud: { title: "Блуд", rule: "Поруч із ним ліво стає правом, а верх — низом. Торкнеться — прокинетесь казна-де", tip: "Крутить поруч із собою. Обходь" },
  riddle: { title: "Загадки Гапки", rule: "Чотири кімнати — чотири відповіді. Двері грюкнуть, і в хибних кімнатах свічки згаснуть", tip: "Біжи в кімнату з відповіддю" },
  rooster: { title: "Півень утік!", rule: "Ловіть і тримайте: кожна секунда — бали. Відібрати можна дотиком, а нечисть іде по того, хто його має", tip: "Хапай півня й тікай" },
};

/** Що просить котел */
export const NIGHT_HERBS: { name: string; color: string }[] = [
  { name: "мухомор", color: "#d8432f" },
  { name: "пір'їна", color: "#7fa8d8" },
  { name: "жаб'яче око", color: "#8cc152" },
  { name: "мандрагора", color: "#c98a4b" },
  { name: "полин", color: "#4fa88a" },
];

export const NIGHT_POINTS = {
  /** За 1, 2, 3 речі разом */
  brew: [20, 50, 100],
  wish: 30,
  /** Свічка ще горить, коли б'є година */
  alive: 40,
  /** Дух забрав чужу свічку */
  swap: 50,
  right: 80,
  rightGhost: 40,
  /** Правильна відповідь, до якої не дійшов більше ніхто */
  alone: 40,
  hold: 5,
  crowHolder: 150,
  crowAlive: 100,
} as const;

export const nightClock = (hour: number, first = 22) => `${String((first + hour - 1) % 24).padStart(2, "0")}:00`;

// ---------- Стан ----------

export type NightOutBy = NightSpirit | "riddle" | "ghost" | "albatross";
export interface NightLog {
  id: number;
  kind: "out" | "swap" | "spare" | "brew" | "garlic" | "steal" | "back" | "spin" | "rooster" | "dark";
  who?: string;
  /** Чия була свічка / від кого півень */
  from?: string;
  by?: NightOutBy;
  n?: number;
}

export interface NightRiddle {
  n: number;
  of: number;
  category: string;
  text: string;
  options: string[];
  /** Номер правильної кімнати — коли двері вже грюкнули */
  correct: number | null;
  /** Хто де опинився (5-та кімната — світлиця, там не рахується) */
  picks: Record<string, number>;
}

export interface NightAward {
  id: string;
  emoji: string;
  title: string;
  playerId: string;
  text: string;
}

export interface NightPublic {
  phase: NightPhase;
  serverNow: number;
  timer: { endsAt: number; duration: number } | null;
  hour: number;
  hours: number;
  clock: string;
  /** Хто приходить цієї години */
  kinds: NightHour[];
  order: string[];
  /** Чия свічка горить */
  alive: Record<string, boolean>;
  /** Скільки речей у торбі */
  bags: Record<string, number>;
  /** Меблі: варіант для кожної кімнати */
  sets: number[];
  wish: number | null;
  gained: Record<string, number>;
  riddle: NightRiddle | null;
  /** У кого півень */
  holder: string | null;
  log: NightLog[];
  awards: NightAward[];
}

/** Що просто зараз робити живому: на телефоні великими літерами */
export type NightWarn = "cover" | "hide" | "freeze" | "seen" | "cold" | "spun" | null;

export type NightPrivate =
  | {
      alive: true;
      /** Запас терпіння долоні 0…100 */
      palm: number;
      covered: boolean;
      bag: number[];
      garlic: boolean;
      warn: NightWarn;
      rooster: boolean;
    }
  | {
      alive: false;
      x: number;
      y: number;
      ready: boolean;
      /** Хтось живий у межах подиху */
      reach: boolean;
      /** Дух бачить чужі свічки крізь стіни: [номер гравця, x, y] */
      lights: [number, number, number][];
      /** Кутова свічка, від якої можна ожити */
      spare: [number, number] | null;
    };

export type NightAction = { t: "joy"; x: number; y: number } | { t: "cover"; on: boolean } | { t: "blow" };

/** Прапорці людини в кадрі */
export const NIGHT_FLAG = { covered: 1, safe: 2, rooster: 4, garlic: 8, ghost: 16, hot: 32 } as const;
export const NIGHT_SPIRIT_IDS: NightSpirit[] = ["wind", "mara", "zlydni", "viy", "upyr", "double", "blud"];

/**
 * Кадр для ТВ (30 разів на секунду):
 * t — час від початку гри, мс;
 * p — гравці: [номер, x, y, прапорці, речей, подих до згасання 0…100];
 * s — нечисть: [вид (NIGHT_SPIRIT_IDS), номер, x, y, стан, значення 0…100, додатково];
 * i — речі: [x, y, вид], вид 9 — часник;
 * w — протяг [маска кімнат, хід −100…0 — попередження, 1…100 — дме] або порожньо;
 * c — кутова свічка [x, y] або порожньо; r — півень [x, y, у руках 0/1] або порожньо;
 * d — двері грюкнули; e — події: [тип, x, y, значення].
 */
export interface NightFrame {
  t: number;
  p: number[][];
  s: number[][];
  i: number[][];
  w: number[];
  c: number[];
  r: number[];
  d: 0 | 1;
  e: number[][];
}
export const NIGHT_EVENT = { out: 1, revive: 2, pick: 3, brew: 4, whistle: 5, gust: 6, spot: 7, lift: 8, gaze: 9, listen: 10, rush: 11, steal: 12, back: 13, spin: 14, garlic: 15, grab: 16, slam: 17, boo: 18, hot: 19, spare: 20 } as const;
