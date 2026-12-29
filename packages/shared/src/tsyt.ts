/**
 * «Цить!»: велетень спить, миші виносять із його хати сир. Хату видно збоку: меблі, полиці, люстра, мотузки.
 * Будить його лише те, що роблять самі миші: тупіт, гупання після стрибка, рипіння, посуд, мишоловки.
 * Хропе — майже нічого не чує. Замовк — чує все. Прокинувся — завмріть.
 */

export type TsytPhase = "intro" | "prep" | "night" | "morning" | "final";
/** Сон велетня: спить, крутиться (вже не хропе), розплющує очі, дивиться, встав */
export type TsytMood = "sleep" | "stir" | "wake" | "look" | "up";

export const TSYT = {
  /** Кімната: x — праворуч, y — вниз, підлога на floor */
  w: 1920,
  h: 1080,
  floor: 940,
  /** Миша: півширини й зріст */
  mw: 15,
  mh: 62,
  speed: 270,
  /** До цієї частки швидкості йдуть навшпиньки, нечутно */
  tiptoe: 0.55,
  gravity: 1500,
  /** Стрибок: 175 угору без сиру, 120 із сиром */
  jump: 725,
  jumpCarry: 0.83,
  /** Відпустив кнопку раніше — стрибок обривається */
  cut: 300,
  /** Спуск на хустці: швидкість і на скільки її вистачає, с */
  glide: 135,
  glideCarry: 215,
  glideTime: 1.5,
  climb: 150,
  /** Нора — внизу ліворуч */
  hole: 78,
  /** Вухо велетня: що ближче, то чутніше */
  ear: { x: 1062, y: 770 },
  /** Ніс: сюди сідає муха */
  nose: { x: 1064, y: 726 },
  /** Подих на видиху дме на всіх біля голови */
  bed: { x0: 930, x1: 1900 },
  wheelR: 42,
  /** Скільки разів за ніч можна його розбудити */
  wakes: 3,
  /** Мить на те, щоб завмерти */
  wakeTime: 1.25,
  lookTime: 3.2,
  /** Рух, який він помічає, од./с */
  seen: 46,
  stun: 2.6,
  turbo: 7,
  /** Скільки до дзвінка будильника й скільки муха сидить на носі, с */
  alarmClock: 13,
  fly: 9,
  hiccup: 15,
} as const;

/** 0 — шматок, 1 — голова сиру (котити гуртом), 2 — золотий сир на пузі, 3 — сир-косичка під стелею */
export const TSYT_CHEESE = [
  { value: 1, name: "шматок" },
  { value: 4, name: "голова сиру" },
  { value: 4, name: "золотий сир" },
  { value: 3, name: "сир-косичка" },
] as const;
/** Швидкість голови сиру за кількістю мишей, що пхають */
export const TSYT_ROLL = [0, 0.34, 0.62, 0.82, 0.95] as const;

// ---------- Кімнати ----------

export type TsytLook = "floor" | "belly" | "head" | "stool" | "table" | "shelf" | "wardrobe" | "lamp" | "chest" | "stove" | "stoveTop" | "beam" | "barrel" | "crate";
export interface TsytPlat {
  look: TsytLook;
  x0: number;
  x1: number;
  y: number;
  /** Гойдається вбік: розмах і період */
  swing?: { amp: number; period: number };
  soft?: boolean;
}
export interface TsytMap {
  name: string;
  /** 0 — підлога, 1 — пузо велетня, 2 — бильце ліжка, далі меблі. Заходять на них знизу крізь дошку */
  plats: TsytPlat[];
  /** Мотузки: [x, верх, низ] */
  ropes: [number, number, number][];
  /** Маятник годинника */
  clock: { x: number; y: number; len: number };
  /** Килимок на підлозі: гупати можна */
  rug: [number, number];
  /** Де лежить сир: [поверхня, x] */
  spots: [number, number][];
  /** Звідки котять голову сиру — ліворуч, до краю */
  wheel: [number, number];
  /** Сир-косичка висить на нитці */
  braid: [number, number];
  /** Схованки: [поверхня, x, вид 0 — капець, 1 — горщик] */
  nests: [number, number, 0 | 1][];
}

const bed = (): TsytPlat[] => [
  { look: "floor", x0: 0, x1: 1920, y: 940 },
  { look: "belly", x0: 1190, x1: 1780, y: 600, soft: true },
  { look: "head", x0: 900, x1: 972, y: 636 },
];
export const TSYT_MAPS: TsytMap[] = [
  {
    name: "Світлиця",
    plats: [
      ...bed(),
      { look: "stool", x0: 290, x1: 400, y: 820 },
      { look: "table", x0: 470, x1: 800, y: 700 },
      { look: "shelf", x0: 190, x1: 400, y: 560 },
      { look: "shelf", x0: 480, x1: 700, y: 420 },
      { look: "lamp", x0: 775, x1: 895, y: 400, swing: { amp: 65, period: 4.6 } },
      { look: "shelf", x0: 1000, x1: 1270, y: 430 },
      { look: "shelf", x0: 1360, x1: 1560, y: 300 },
      { look: "wardrobe", x0: 1660, x1: 1862, y: 420 },
    ],
    ropes: [[1884, 385, 925]],
    clock: { x: 945, y: 235, len: 130 },
    rug: [405, 560],
    spots: [[5, 230], [6, 520], [6, 640], [8, 1050], [8, 1210], [9, 1400], [9, 1520], [10, 1700], [10, 1820], [0, 1400], [0, 1790], [4, 520], [2, 936]],
    wheel: [4, 710],
    braid: [262, 262],
    nests: [[0, 760, 0], [8, 1130, 1], [0, 1560, 0]],
  },
  {
    name: "Біля печі",
    plats: [
      ...bed(),
      { look: "chest", x0: 220, x1: 410, y: 830 },
      { look: "stove", x0: 480, x1: 800, y: 760 },
      { look: "stoveTop", x0: 480, x1: 700, y: 610, soft: true },
      { look: "shelf", x0: 220, x1: 400, y: 480 },
      { look: "beam", x0: 460, x1: 900, y: 345 },
      { look: "shelf", x0: 1010, x1: 1180, y: 440 },
      { look: "shelf", x0: 1290, x1: 1430, y: 320 },
      { look: "lamp", x0: 1475, x1: 1595, y: 340, swing: { amp: 60, period: 5.2 } },
      { look: "shelf", x0: 1650, x1: 1860, y: 310 },
    ],
    ropes: [[1246, 285, 520]],
    clock: { x: 958, y: 220, len: 135 },
    rug: [415, 570],
    spots: [[6, 250], [6, 360], [7, 560], [7, 760], [8, 1050], [8, 1140], [9, 1330], [9, 1400], [11, 1700], [11, 1820], [0, 1400], [0, 1790], [4, 740]],
    wheel: [5, 615],
    braid: [300, 200],
    nests: [[0, 860, 0], [7, 660, 1], [0, 1600, 0]],
  },
  {
    name: "Комора",
    plats: [
      ...bed(),
      { look: "barrel", x0: 205, x1: 320, y: 815 },
      { look: "crate", x0: 400, x1: 600, y: 695 },
      { look: "shelf", x0: 640, x1: 840, y: 575 },
      { look: "shelf", x0: 380, x1: 560, y: 455 },
      { look: "shelf", x0: 120, x1: 300, y: 335 },
      { look: "shelf", x0: 400, x1: 640, y: 230 },
      { look: "lamp", x0: 740, x1: 860, y: 270, swing: { amp: 70, period: 4.9 } },
      { look: "beam", x0: 965, x1: 1290, y: 310 },
      { look: "shelf", x0: 1430, x1: 1570, y: 425 },
      { look: "wardrobe", x0: 1660, x1: 1862, y: 400 },
    ],
    ropes: [[1352, 275, 510]],
    clock: { x: 905, y: 190, len: 130 },
    rug: [325, 465],
    spots: [[6, 420], [7, 160], [7, 260], [8, 460], [8, 590], [10, 1010], [10, 1130], [10, 1250], [11, 1500], [12, 1700], [12, 1820], [0, 1400], [5, 690]],
    wheel: [4, 495],
    braid: [880, 420],
    nests: [[0, 700, 0], [10, 1070, 1], [0, 1620, 0]],
  },
];

/** Пузо здіймається з подихом: b — від −1 до 1 */
export function tsytBelly(x: number, b: number) {
  const top = -238 - b * 26;
  const pts: [number, number][] = [[1190, -130], [1250, -196], [1330, top + 2], [1410, top - 11], [1490, top + 6], [1570, top + 58], [1680, -128], [1786, -92]];
  let i = 1;
  while (i < pts.length - 1 && x > pts[i][0]) i++;
  const [[ax, ay], [bx, by]] = [pts[i - 1], pts[i]];
  const k = Math.max(0, Math.min(1, (x - ax) / (bx - ax)));
  return 836 + ay + (by - ay) * k;
}
/** Зсув того, що гойдається, у мить t, с */
export const tsytSwing = (p: TsytPlat, t: number) => (p.swing ? Math.sin((t * Math.PI * 2) / p.swing.period) * p.swing.amp : 0);
export const tsytY = (p: TsytPlat, x: number, b: number) => (p.look === "belly" ? tsytBelly(x, b) : p.y);
/** Кут маятника у мить t, рад. */
export const tsytPendulum = (t: number) => Math.sin((t * Math.PI * 2) / 2.7) * 0.85;

/** Перепони цієї ночі. Мишоловки й посуд рухаються, тож вони в кадрі */
export interface TsytThings {
  /** Скрипучі дошки: [поверхня, x0, x1] */
  creaks: number[][];
  /** Розлите варення: [поверхня, x0, x1] */
  jam: number[][];
  /** Нитки з дзвониками: [поверхня, x] */
  bells: number[][];
}
/** Нитка натягнута на такій висоті: її перестрибують */
export const TSYT_BELL = 30;

// ---------- Ніч ----------

export type TsytTwist = "cat" | "dark" | "dishes" | "cold" | "soap" | "traps";
export const TSYT_TWISTS: Record<TsytTwist, { title: string; text: string }> = {
  cat: { title: "Кіт на зміні", text: "Кіт ходить по підлозі й бачить лише те, що рухається. Женеться — завмри або стрибай вище" },
  dark: { title: "Свічка згасла", text: "Видно лише те, що біля вас. Перепони доведеться пам'ятати" },
  dishes: { title: "Немитий посуд", text: "Каструлі на всіх полицях. Зачепите — полетять униз, а внизу їм є на що впасти" },
  cold: { title: "Велетень застудився", text: "Чхає крізь сон, і всіх здуває з полиць. Чуєте «а-а…» — у схованку або на мотузку" },
  soap: { title: "Натерта підлога", text: "Усе слизьке, наче лід. Гальмуйте заздалегідь" },
  traps: { title: "Мишоловки всюди", text: "Велетень щось запідозрив. Дивіться під лапи й перестрибуйте" },
};
export const TSYT_TWIST_LIST = Object.keys(TSYT_TWISTS) as TsytTwist[];

/** Поки шумить хтось інший, велетень мишей не чує взагалі */
export type TsytPrankKind = "goose" | "talk" | "portrait" | "band" | "gas" | "clock";
export interface TsytPrank {
  id: number;
  kind: TsytPrankKind;
  /** Що каже велетень крізь сон */
  text?: string;
}
/** Лихо: муха на носі, будильник, гикавка в когось одного */
export type TsytTroubleKind = "fly" | "alarm" | "hiccup";
export interface TsytTrouble {
  id: number;
  kind: TsytTroubleKind;
  who?: string;
}

export type TsytLogKind = "wake" | "caught" | "wheel" | "gold" | "braid" | "quota" | "saved" | "failed" | "clang" | "trap" | "cat" | "up" | "dawn";
export interface TsytLog {
  id: number;
  kind: TsytLogKind;
  who?: string[];
}

export interface TsytNight {
  night: number;
  cheese: number;
  quota: number;
  /** Досидів до ранку чи встав із ліжка */
  how: "dawn" | "up";
  wakes: number;
  gained: Record<string, number>;
  /** Чиї лапи нашуміли найбільше */
  loud: string | null;
}

export interface TsytAward {
  id: string;
  emoji: string;
  title: string;
  playerId: string;
  text: string;
}

export interface TsytPublic {
  phase: TsytPhase;
  serverNow: number;
  timer: { endsAt: number; duration: number } | null;
  night: number;
  nights: number;
  twist: TsytTwist | null;
  /** Індекс у TSYT_MAPS */
  map: number;
  things: TsytThings;
  order: string[];
  mood: TsytMood;
  wakes: number;
  cheese: number;
  quota: number;
  prank: TsytPrank | null;
  trouble: TsytTrouble | null;
  log: TsytLog[];
  results: TsytNight[];
  awards: TsytAward[];
}

export interface TsytPrivate {
  mood: TsytMood;
  /** Хропе чи шумить хтось інший: можна бігти */
  cover: boolean;
  carry: -1 | 0 | 2 | 3;
  /** Скільки мишей пхають цю голову сиру */
  helpers: number;
  stun: boolean;
  nest: boolean;
  turbo: boolean;
  hiccup: boolean;
  /** Скільки сиру за ніч принесено */
  brought: number;
  /** Наскільки ця миша щойно нашуміла, 0…3 */
  loud: number;
}

export type TsytAction = { t: "joy"; x: number; y: number } | { t: "jump"; on: boolean } | { t: "throw" };

export const TSYT_FLAG = { left: 1, walk: 2, stun: 4, nest: 8, turbo: 16, air: 32, glide: 64, climb: 128, push: 256, hiccup: 512, tiptoe: 1024 } as const;

/**
 * Кадр для ТВ (30 разів на секунду): t — час від початку гри, r — ніч, w — час кімнати, мс (за ним гойдаються люстра й маятник);
 * m — миші: [номер у order, x, y, прапорці, сир у лапах −1…3];
 * c — сир: [номер, вид, x, y, скільки мишей пхають, у лапах 0/1]; p — посуд: [номер, x, y, вид, нахил]; q — мишоловки: [x, y, спрацювала];
 * k — кіт: [x, y, ліворуч, злий] або порожньо; f — муха: [x, y] або порожньо; l — будильник: [x, y, лишилось, %] або порожньо;
 * a — тривога 0…100; h — слух: 0 — глухий, 100 — чує все; o — очі велетня 0…100; b — подих −100…100; z — чхання 0…100;
 * e — події: [тип, x, y, значення].
 */
export interface TsytFrame {
  t: number;
  r: number;
  w: number;
  m: number[][];
  c: number[][];
  p: number[][];
  q: number[][];
  k: number[];
  f: number[];
  l: number[];
  a: number;
  h: number;
  o: number;
  b: number;
  z: number;
  e: number[][];
}

export const TSYT_EVENT = {
  grab: 1,
  drop: 2,
  home: 3,
  clang: 4,
  /** Коло шуму: значення — наскільки підняло тривогу, ×10 */
  noise: 5,
  wake: 6,
  look: 7,
  caught: 8,
  sleep: 9,
  cat: 10,
  sneeze: 11,
  up: 13,
  jump: 14,
  creak: 15,
  snap: 16,
  bell: 17,
  thud: 18,
  boing: 19,
  throw: 20,
  catch: 21,
  pendulum: 22,
  hiccup: 23,
  saved: 24,
  ring: 25,
  snore: 26,
  splat: 27,
} as const;

export const TSYT_POINTS = { wedge: 30, wheel: 60, gold: 110, braid: 80, pass: 15, save: 40, quota: 100, quiet: 100 } as const;

/** Кольори хусток мишей — за порядком гравців */
export const TSYT_COLORS = ["#e5484d", "#3478f6", "#f5b81f", "#2fa866", "#a05be0", "#f2762e", "#12b3bd", "#ec5fa5"];

/** Скільки сиру треба за ніч: більше мишей — більша комора */
export const tsytQuota = (mice: number, night: number) => Math.round((3 + mice * 2) * (1 + (night - 1) * 0.1));
