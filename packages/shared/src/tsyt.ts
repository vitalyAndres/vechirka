/**
 * «Цить!»: велетень спить, миші виносять із його хати сир. Будить його справжній шум у кімнаті:
 * його слухають мікрофони екрана й телефонів («вуха»). А гра весь час смішить.
 * Прокинувся — розплющує очі: хто ворухнеться, той дістане щигля.
 */

export type TsytPhase = "intro" | "ears" | "hush" | "shout" | "prep" | "night" | "morning" | "final";
/** Сон велетня: спить, крутиться, розплющує очі, дивиться, встав */
export type TsytMood = "sleep" | "stir" | "wake" | "look" | "up";

export const TSYT = {
  /** Підлога хати: x — праворуч, y — до глядача */
  w: 1800,
  h: 560,
  r: 24,
  flat: 0.72,
  speed: 250,
  grip: 12,
  /** Нора: лівий край підлоги */
  hole: { x: 104, y0: 90, y1: 350 },
  /** Ліжко затуляє задню частину підлоги праворуч */
  bed: { x0: 860, y1: 96 },
  /** Капці велетня: хто всередині, того не видно */
  nests: [
    { x: 640, y: 150 },
    { x: 1240, y: 420 },
  ],
  nestR: 62,
  /** Подих біля голови велетня: втягує й відштовхує */
  breath: { x: 960, y: 150, r: 260, force: 150 },
  /** Навшпиньки не дзвенить: частка повної швидкості */
  tiptoe: 0.55,
  panR: 34,
  pans: 5,
  pansMore: 12,
  dash: 640,
  dashCooldown: 2.2,
  /** Скільки разів за ніч можна його розбудити */
  wakes: 3,
  /** Мить на те, щоб завмерти */
  wakeTime: 1.3,
  lookTime: 3.4,
  /** Рух, який він помічає, од./с */
  seen: 46,
  stun: 3.2,
  /** Скільки тримати кнопку, шепочучи, с */
  whisper: 2.6,
  whisperTime: 16,
  turbo: 9,
} as const;

/** Наскільки шум (0 — тиша кімнати, 1 — ваше гучне «СИР!») велетень уже чує, за чутливістю слуху */
export const TSYT_HEAR = [0.62, 0.46, 0.32] as const;
export const TSYT_SENSES = ["Глухуватий", "Звичайний", "Як у кажана"] as const;

/** 0 — шматок, 1 — голова сиру (краще котити гуртом), 2 — золотий сир під носом велетня */
export const TSYT_CHEESE = [
  { value: 1, name: "шматок" },
  { value: 3, name: "голова сиру" },
  { value: 4, name: "золотий сир" },
] as const;
/** Швидкість голови сиру за кількістю носіїв */
export const TSYT_ROLL = [0, 0.3, 0.62, 0.82, 0.95] as const;

export type TsytTwist = "cat" | "dark" | "dishes" | "cold";
export const TSYT_TWISTS: Record<TsytTwist, { title: string; text: string }> = {
  cat: { title: "Кіт на зміні", text: "Кіт бачить лише те, що рухається. Женеться — завмри, і він про тебе забуде" },
  dark: { title: "Свічка згасла", text: "Видно лише те, що біля вас, і місячну пляму на підлозі" },
  dishes: { title: "Немитий посуд", text: "По всій підлозі каструлі. Біля них — тільки навшпиньки" },
  cold: { title: "Велетень застудився", text: "Чхає крізь сон, і всіх здуває. Чуєте «а-а…» — тримайте сир" },
};
export const TSYT_TWIST_LIST = Object.keys(TSYT_TWISTS) as TsytTwist[];

/** Чим гра смішить. Перші чотири — на ТВ, phones — звуки з телефонів, whisper — завдання комусь одному */
export type TsytPrankKind = "goose" | "talk" | "portrait" | "band" | "gas" | "phones" | "whisper";
export type TsytSound = "oink" | "moo" | "quack" | "toot" | "squeaky" | "trombone";
export const TSYT_SOUNDS: TsytSound[] = ["oink", "moo", "quack", "toot", "squeaky", "trombone"];

export interface TsytPrank {
  id: number;
  kind: TsytPrankKind;
  /** Що каже велетень крізь сон */
  text?: string;
  /** Чиї телефони видають звук, один за одним */
  who?: string[];
  sound?: TsytSound;
}

export interface TsytTask {
  id: number;
  kind: "say" | "do";
  text: string;
  /** Скільки вже витримано, 0…1 */
  done: number;
  left: number;
  /** Зашепотів заголосно */
  loud: boolean;
}

export type TsytLogKind = "wake" | "caught" | "wheel" | "gold" | "quota" | "whisper" | "whisperFail" | "clang" | "cat" | "up" | "dawn";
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
  /** Чий телефон найчастіше чув найгучніший регіт */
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
  order: string[];
  /** Мікрофон екрана: ще не знаємо, є, нема */
  tv: "unknown" | "ok" | "no";
  /** Чиї телефони теж слухають */
  phones: string[];
  /** Слух велетня: індекс у TSYT_HEAR */
  sense: number;
  /** Граємо без мікрофона: шумлять лише самі миші */
  deaf: boolean;
  mood: TsytMood;
  wakes: number;
  cheese: number;
  quota: number;
  prank: TsytPrank | null;
  /** Кому зараз велено шепотіти */
  whisper: string | null;
  log: TsytLog[];
  results: TsytNight[];
  awards: TsytAward[];
}

export interface TsytPrivate {
  mood: TsytMood;
  carry: -1 | 0 | 1 | 2;
  /** Скільки мишей котять цю голову */
  helpers: number;
  dashReady: boolean;
  stun: boolean;
  nest: boolean;
  turbo: boolean;
  task: TsytTask | null;
  /** Скільки сиру за ніч принесено */
  brought: number;
  /** Як голосно в кімнаті для велетня, 0…1 (1 — будить) */
  noise: number;
}

export type TsytAction =
  | { t: "joy"; x: number; y: number }
  | { t: "press" }
  | { t: "hold"; on: boolean }
  | { t: "mic"; ok: boolean }
  /** Рівень шуму від вуха: 0 — тиша, 1 — «СИР!» */
  | { t: "ear"; v: number }
  | { t: "sense"; v: number }
  | { t: "noears" };
/** Екран каже серверу: чи є мікрофон, що чує, і чи саме говорить велетень (тоді вуха не рахуються) */
export type TsytHostData = { t: "mic"; ok: boolean } | { t: "ear"; v: number; talk?: boolean };

export const TSYT_FLAG = { left: 1, walk: 2, stun: 4, nest: 8, turbo: 16, freeze: 32 } as const;

/**
 * Кадр для ТВ (30 разів на секунду): t — час від початку гри, r — ніч;
 * m — миші: [номер у order, x, y, прапорці, сир у лапах −1…2];
 * c — сир: [номер, вид, x, y, скільки мишей тримає]; p — посуд: [номер, x, y, вид]; k — кіт: [x, y, ліворуч, злий] або порожньо;
 * a — тривога 0…100; n — шум 0…150, де 100 — уже будить; o — очі велетня 0…100; b — подих −100…100;
 * z — чхання 0…100; e — події: [тип, x, y, значення].
 */
export interface TsytFrame {
  t: number;
  r: number;
  m: number[][];
  c: number[][];
  p: number[][];
  k: number[];
  a: number;
  n: number;
  o: number;
  b: number;
  z: number;
  e: number[][];
}

export const TSYT_EVENT = { grab: 1, drop: 2, home: 3, clang: 4, dash: 5, wake: 6, look: 7, caught: 8, sleep: 9, cat: 10, sneeze: 11, whisper: 12, up: 13, nest: 14 } as const;

export const TSYT_POINTS = { wedge: 30, wheel: 45, gold: 110, whisper: 40, quota: 100, quiet: 60 } as const;

/** Кольори хусток мишей — за порядком гравців */
export const TSYT_COLORS = ["#e5484d", "#3478f6", "#f5b81f", "#2fa866", "#a05be0", "#f2762e", "#12b3bd", "#ec5fa5"];

/** Скільки сиру треба за ніч: більше мишей — більша комора */
export const tsytQuota = (mice: number, night: number) => Math.round((4 + mice * 5) * (1 + (night - 1) * 0.12));
