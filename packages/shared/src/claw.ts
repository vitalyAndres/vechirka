/**
 * «Кран-машина»: гравці — м'які іграшки всередині автомата, один — за клешнею.
 * Іграшка, що не ворушиться, нічим не відрізняється від сусідніх. Великі ведмеді затуляють собою.
 * Хто збере всі гвинтики, відкриє дверцята й утече. Кого спіймано — тицяє пальцем у скло.
 */

export type ClawPhase = "intro" | "hide" | "round" | "roundEnd" | "final";

export const CLAW = {
  w: 1800,
  h: 640,
  /** Іграшка: радіус основи; по глибині кола сплюснуті */
  r: 28,
  flat: 0.72,
  speed: 205,
  /** Як швидко набирається швидкість, 1/с (у пінопласті — ковзко) */
  grip: 13,
  slipGrip: 2.1,
  dash: 560,
  dashCooldown: 1.7,
  /** Ведмідь-схованка: ширина й глибина основи */
  bearR: 82,
  bearFlat: 0.55,
  bears: 5,
  /** Скільки разів ведмідь витримає клешню: на останній — їде в лоток */
  bearSeams: 2,
  decoys: 22,
  /** Клешня */
  clawSpeed: 520,
  clawAccel: 2600,
  grabR: 50,
  down: 0.55,
  grip2: 0.16,
  up: 0.55,
  carry: 640,
  open: 0.3,
  /** Жетонів на раунд: за кожну живу іграшку й кілька зверху */
  coinsPerToy: 2,
  coinsExtra: 4,
  bangs: 2,
  bangDelay: 0.85,
  /** Скільки разів натиснути, щоб випасти з клешні; щоразу важче */
  wriggle: 12,
  wriggleMore: 9,
  /** Лоток — отвір у підлозі ліворуч спереду */
  chute: { w: 210, h: 165 },
  /** Дверцята в правій стінці */
  door: { y0: 210, y1: 420 },
  screwsAtOnce: 4,
  screwR: 46,
  fingerSpeed: 720,
  markTime: 4,
  markCooldown: 5,
  markR: 125,
  /** Світло навколо клешні, коли в автоматі темно */
  lamp: 330,
  dangerR: 165,
} as const;

export type ClawTwist = "dark" | "windup" | "fan" | "foam" | "weak";
export const CLAW_TWISTS: Record<ClawTwist, { emoji: string; title: string; text: string }> = {
  dark: { emoji: "🔦", title: "Вибило пробки", text: "Світить лише ліхтар на клешні. Решту автомата доведеться згадувати" },
  windup: { emoji: "🗝️", title: "Заводні", text: "Половина звичайних іграшок сама ходить туди-сюди. Рух більше нікого не видає" },
  fan: { emoji: "🌀", title: "Вентилятор", text: "Раз у раз усіх здуває вбік: і живих, і плюшевих" },
  foam: { emoji: "🫧", title: "Мильна підлога", text: "Хтось помив автомат і не змив. Спинитися — окреме мистецтво" },
  weak: { emoji: "🪝", title: "Клешня-аферистка", text: "Тримає так само чесно, як усі автомати на вокзалі: вирватися майже вдвічі легше" },
};
export const CLAW_TWIST_LIST = Object.keys(CLAW_TWISTS) as ClawTwist[];

/** Подоби іграшок: у кожної жива копія губиться серед плюшевих */
export const CLAW_LOOKS: { name: string; color: string }[] = [
  { name: "кролик", color: "#f29ab8" },
  { name: "качка", color: "#f5bd2e" },
  { name: "жабка", color: "#5fb04a" },
  { name: "слоник", color: "#5a9bd8" },
  { name: "лисичка", color: "#ea7030" },
  { name: "восьминіжка", color: "#9665cf" },
  { name: "пінгвін", color: "#3d4a63" },
  { name: "овечка", color: "#f3ead8" },
];

/** Кольори пальців на склі — за порядком гравців */
export const CLAW_COLORS = ["#e5484d", "#3478f6", "#f5b81f", "#2fa866", "#a05be0", "#f2762e", "#12b3bd", "#ec5fa5"];

/** Мінімум живих іграшок: решту добираємо ботами гри */
export const CLAW_MIN_TOYS = 3;
export const CLAW_BOT_NAMES: { name: string; emoji: string }[] = [
  { name: "Нитка Без Голки", emoji: "🧵" },
  { name: "Синтепон Петрович", emoji: "☁️" },
  { name: "Приз Утішний", emoji: "🎗️" },
  { name: "Ґудзик Лівий", emoji: "🔘" },
  { name: "Бирка «Прати при 30»", emoji: "🏷️" },
  { name: "Плюш Невідомий", emoji: "🧸" },
];

export interface ClawBot {
  id: string;
  name: string;
  emoji: string;
}

/** in — в автоматі, caught — у лотку, out — на волі */
export type ClawToyState = "in" | "caught" | "out";

export type ClawLogKind = "catch" | "decoy" | "empty" | "bear" | "bearGone" | "free" | "door" | "shut" | "escape" | "bang" | "coins";
export interface ClawLog {
  id: number;
  kind: ClawLogKind;
  /** Про кого мова */
  who?: string;
  /** Чий палець підказав */
  by?: string;
  look?: number;
  /** Котра невдача поспіль або скільки писнуло */
  n?: number;
}

export interface ClawAward {
  id: string;
  emoji: string;
  title: string;
  playerId: string;
  text: string;
}

export interface ClawPublic {
  phase: ClawPhase;
  serverNow: number;
  timer: { endsAt: number; duration: number } | null;
  round: number;
  rounds: number;
  twist: ClawTwist | null;
  /** Хто за клешнею */
  op: string | null;
  order: string[];
  bots: ClawBot[];
  toys: { id: string; state: ClawToyState }[];
  coins: number;
  coinsMax: number;
  bangs: number;
  screws: number;
  screwsNeed: number;
  door: boolean;
  /** Скільки ще пролізе у дверцята, перш ніж їх заклинить */
  spots: number;
  /** Ведмеді [x, y] — для мапи на телефоні */
  bears: [number, number][];
  log: ClawLog[];
  /** Після раунду: котра іграшка ким була [номер у кадрі, id] */
  reveal: [number, string][];
  result: { caught: string[]; stayed: string[]; escaped: string[]; gained: Record<string, number> } | null;
  awards: ClawAward[];
}

export type ClawPrivate =
  | {
      role: "toy";
      look: number;
      x: number;
      y: number;
      /** Клешня майже над головою */
      danger: boolean;
      /** У клешні: скільки вже натиснуто й скільки треба */
      held: [number, number] | null;
      dashReady: boolean;
      screws: number;
      /** Скільки разів писнуто — телефон вібрує, коли число росте */
      squeaks: number;
    }
  | { role: "op"; state: ClawMove; look: number | null }
  | { role: "finger"; how: "caught" | "out"; color: number; ready: boolean; hits: number };

export type ClawMove = "free" | "down" | "grab" | "up" | "carry" | "open";

export type ClawAction = { t: "joy"; x: number; y: number } | { t: "press" } | { t: "bang" };

/** Прапорці іграшки в кадрі */
export const CLAW_FLAG = { walk: 1, held: 2, squeak: 4, left: 8, stun: 16 } as const;

/**
 * Кадр для ТВ (30 разів на секунду):
 * t — час від початку гри, мс; r — раунд;
 * k — іграшки: [номер, x, y, висота, подоба, прапорці]. Живі нічим не позначені;
 * b — ведмеді: [номер, x, y, висота, цілі шви];
 * c — клешня: [x, y, висота 0…100, розкриття 0…100, стан 0 — вільна, 1 — у ділі];
 * s — гвинтики: [номер, x, y]; m — пальці на склі: [колір, x, y, свіжість мітки 0…100, x мітки, y мітки];
 * g — вентилятор [напрям x, y]×100 або порожньо; q — замах кулаком 0…100; d — дверцята відчинено;
 * e — події: [тип, x, y, значення].
 */
export interface ClawFrame {
  t: number;
  r: number;
  k: number[][];
  b: number[][];
  c: [number, number, number, number, number];
  s: number[][];
  m: number[][];
  g: number[];
  q: number;
  d: 0 | 1;
  e: number[][];
}

export const CLAW_EVENT = { drop: 1, empty: 2, grab: 3, bear: 4, fall: 5, chute: 6, shut: 17, squeak: 7, screw: 8, door: 9, escape: 10, bang: 11, dash: 12, bump: 13, mark: 14, fan: 15, thump: 16 } as const;

/** Скільки гвинтиків тримають дверцята і скільком іграшкам вони дадуть утекти */
export const clawScrews = (toys: number) => Math.max(5, Math.round(toys * 2.5 - 1.5));
export const clawSpots = (toys: number) => Math.ceil(toys / 2);

export const CLAW_POINTS = {
  /** Крановому за живу іграшку та за всіх до одного */
  catch: 90,
  sweep: 100,
  /** Іграшкам */
  screw: 20,
  stay: 60,
  escape: 130,
  free: 30,
  /** Пальцю, який показав правильно */
  point: 40,
} as const;
