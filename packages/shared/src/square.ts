/**
 * «Квадрат»: дворовий квадрат крейдою на асфальті, чотири сектори і м'яч, що від кожного удару міняє вагу.
 * Координати в метрах: поле −5…5, x — праворуч, y — до глядача, z — угору.
 */

export type SqMode = "main" | "double" | "secret";
export type SqPhase = "intro" | "ready" | "rally" | "point" | "final";
/** plain — чесна подача; решта — вага, яку м'ячу дає удар */
export type SqKind = "plain" | "feather" | "lead" | "spring";
export const SQ_KINDS: SqKind[] = ["plain", "feather", "lead", "spring"];
export type SqCharge = Exclude<SqKind, "plain">;
export const SQ_CHARGES: SqCharge[] = ["feather", "lead", "spring"];

export const SQ_WEIGHTS: Record<SqKind, { title: string; text: string; color: string }> = {
  plain: { title: "М'яч", text: "Летить чесно", color: "#e8573f" },
  feather: { title: "Перо", text: "Довго кружляє, падає не зовсім туди й майже не відскакує", color: "#f3efe2" },
  lead: { title: "Свинець", text: "Зависає над квадратом і гепає вниз. Відскоку на пів подиху", color: "#93a1b1" },
  spring: { title: "Пружина", text: "Скаче двічі, а з повним зарядом перестрибує до сусіда", color: "#a6d84b" },
};

/** Сектори за званням: 0 — найнижчий. На полі йдуть по колу: ліворуч унизу, праворуч унизу, праворуч угорі, ліворуч угорі */
export const SQ_SECTORS: { title: string; sx: -1 | 1; sy: -1 | 1; pay: number; fav: SqCharge | null; perk: string; color: string }[] = [
  { title: "Гімно", sx: -1, sy: 1, pay: 10, fav: null, perk: "Після твого удару на місці падіння лишається липка пляма", color: "#a4713d" },
  { title: "Солдат", sx: 1, sy: 1, pay: 20, fav: "lead", perk: "Свинець заряджається вдвічі швидше", color: "#7f9a4c" },
  { title: "Принцеса", sx: 1, sy: -1, pay: 30, fav: "feather", perk: "Перо заряджається вдвічі швидше", color: "#e98bb4" },
  { title: "Король", sx: -1, sy: -1, pay: 50, fav: "spring", perk: "Подає, а пружина заряджається вдвічі швидше", color: "#efb93a" },
];

export const SQ = {
  /** Половина поля */
  half: 5,
  /** Наскільки можна вийти за зовнішню лінію і скільки не дійти до внутрішньої */
  out: 2.1,
  gap: 0.35,
  speed: 6,
  accel: 34,
  /** Дощ: ковзаєш */
  slick: 7,
  /** Дістаєш до м'яча: убік і вгору */
  reach: 1.45,
  high: 2.5,
  /** Влучно по центру — «точний удар» */
  sweet: 0.55,
  /** Повний заряд, с; скільки його можна тримати, поки не пшикне */
  charge: 0.85,
  favMul: 1.9,
  hold: 1.5,
  /** Скільки після відпускання рука ще ловить м'яч, с */
  swing: 0.34,
  cooldown: 0.28,
  /** Заряд, з якого пружина перестрибує до сусіда */
  leap: 0.55,
  tempo: 0.045,
  tempoMax: 2,
  /** З якого удару розіграш починає летіти, на скільки за удар і де стеля */
  rushFrom: 14,
  rush: 0.1,
  rushMax: 4,
  /** І на скільки за удар коротшає рука (частка), до якої межі */
  tired: 0.015,
  tiredMin: 0.15,
  serve: 4.5,
  puddle: 1.15,
  puddleTime: 8,
  /** Через скільки ударів вилітає другий м'яч */
  second: 3,
} as const;

export type SqTwist = "wind" | "rain" | "big" | "night";
export const SQ_TWISTS: Record<SqTwist, { title: string; text: string }> = {
  wind: { title: "Протяг між будинками", text: "М'яч зносить убік, а перо й поготів" },
  rain: { title: "Після дощу", text: "Асфальт мокрий: розігнатися важко, зупинитися ще важче" },
  big: { title: "М'яч від сусіда", text: "Величезний: дістати легше, але скаче він удвічі вище" },
  night: { title: "Ліхтар згорів", text: "Видно лише те, що поруч із м'ячем і з вами" },
};
export const SQ_TWIST_LIST = Object.keys(SQ_TWISTS) as SqTwist[];

export const SQ_RALLIES: Record<SqMode, number> = { main: 16, double: 14, secret: 16 };
/** Скільки останніх розіграшів ідуть за подвійні бали */
export const SQ_LAST = 2;
export const SQ_POINTS = { out: 60, sharp: 10, bet: 40 } as const;

/** Хто стає на вільні місця, коли гравців менше чотирьох */
export const SQ_KIDS: { name: string; emoji: string }[] = [
  { name: "Вовчик із третього", emoji: "🐺" },
  { name: "Сусідська Каріна", emoji: "🐿️" },
  { name: "Толік Рогатка", emoji: "🐗" },
  { name: "Кузен Едік", emoji: "🦝" },
  { name: "Малий Не-Дайте-Йому-М'яч", emoji: "🐤" },
];

export interface SqKid {
  id: string;
  name: string;
  emoji: string;
}

/** Чим скінчився розіграш: dead — не встиг до м'яча; low — другий відскок у свинцю; leap — прилетіло пружиною від сусіда; none — ведучий перемотав */
export interface SqPoint {
  loser: string | null;
  /** Чий удар добив (null — власний, подача дітвори чи нічий) */
  by: string | null;
  kind: SqKind;
  leap: boolean;
  smudge: boolean;
  /** Сектор, у якому все скінчилось */
  sector: number;
  hits: number;
  gained: Record<string, number>;
}

export interface SqAward {
  id: string;
  emoji: string;
  title: string;
  playerId: string;
  text: string;
}

export interface SqPublic {
  phase: SqPhase;
  mode: SqMode;
  timer: { endsAt: number; duration: number } | null;
  serverNow: number;
  rally: number;
  rallies: number;
  twist: SqTwist | null;
  /** Хто в якому секторі (індекс — звання) і хто чекає на лавці */
  seats: string[];
  bench: string[];
  kids: SqKid[];
  point: SqPoint | null;
  /** Скільки розіграшів поспіль тримається Король */
  reign: number;
  awards: SqAward[];
}

export interface SqPrivate {
  /** Сектор або null — на лавці */
  seat: number | null;
  /** Черга на лавці, з 1 */
  queue: number;
  /** М'яч летить до тебе */
  hot: boolean;
  serve: boolean;
  /** Лавка ще може свиснути в цьому розіграші */
  boo: boolean;
  /** Скільки разів ти влучно вдарив: телефон вібрує, коли число росте */
  hits: number;
  /** Скільки разів рука промахнулась */
  miss: number;
}

export type SqAction = { t: "joy"; x: number; y: number } | { t: "hold"; k: SqCharge } | { t: "release" } | { t: "boo" };

/** Прапорці гравця в кадрі */
export const SQ_FLAG = { swing: 1, sharp: 2, stuck: 4, down: 8, serve: 16 } as const;

/**
 * Кадр для ТВ (30 разів на секунду):
 * t — час від початку гри, мс; r — розіграш;
 * p — гравці за секторами: [x×100, y×100, куди дивиться ×100, прапорці, заряд 0…100, що заряджає (0 — нічого)];
 * b — м'ячі: [x×100, y×100, z×100, вага (−1 — ще не видно), куди впаде x×100, y×100, мс до падіння, чий він тепер сектор, номер];
 * q — плями: [x×100, y×100, 0…100 — скільки лишилось]; w — вітер ×100;
 * e — події: [тип, x×100, y×100, сила ×100, сектор].
 */
export interface SqFrame {
  t: number;
  r: number;
  p: number[][];
  b: number[][];
  q: number[][];
  w: [number, number];
  e: number[][];
}

export const SQ_EVENT = { hit: 1, bounce: 2, dead: 3, miss: 4, fizz: 5, puddle: 6, boo: 7, leap: 8, second: 9, sharp: 10 } as const;

export const sqCenter = (sector: number) => ({ x: SQ_SECTORS[sector].sx * 2.5, y: SQ_SECTORS[sector].sy * 2.5 });
export const sqSectorAt = (x: number, y: number) => (y > 0 ? (x < 0 ? 0 : 1) : x < 0 ? 3 : 2);
