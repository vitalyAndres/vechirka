/**
 * «Останній на льодині»: гурт у кожухах штовхається на крижині, що тане й тріскає.
 * Телефон — джойстик і одна кнопка: тримаєш — розганяєшся, відпускаєш — летиш. Хто лишився на льоду останнім — виграє раунд.
 * Хто впав, плаває на крузі, кидає сніжки й може вилізти назад, якщо когось зіб'є.
 */

export type IcePhase = "intro" | "round" | "roundEnd" | "final";

export const ICE = {
  w: 1800,
  h: 820,
  cx: 900,
  cy: 405,
  r: 30,
  /** Прискорення від джойстика й тертя об лід */
  accel: 470,
  drag: 1.55,
  /** Поштовх: від короткого натиску до повного розгону */
  dashMin: 230,
  dashMax: 590,
  /** Скільки тримати кнопку до повного розгону, с */
  chargeTime: 0.9,
  dashCooldown: 0.55,
  /** Скільки після поштовху гравець — таран, с */
  ramTime: 0.5,
  /** Ґудзики на кожусі: без них відлітаєш далі */
  buttons: 3,
  coatMul: [1.55, 1.15, 0.8, 0.55],
  /** Скільки секунд пам'ятаємо, хто штовхнув */
  credit: 4,
  /** У воді */
  swimAccel: 620,
  swimDrag: 2.4,
  ballR: 11,
  ballSpeed: 620,
  ballPush: 350,
  throwCooldown: 2,
  /** Радіус, у якому самовар розтоплює лід, і коли закипає, с */
  samovarR: 118,
  samovarFuse: 2,
  /** За скільки секунд до зникнення уламок тріскає */
  crackTime: 2,
  powerTime: 9,
  /** Перша частина раунду: хто впав, того за кілька секунд витягують назад */
  graceShare: 0.32,
  rescueTime: 2.6,
} as const;

/** Бонуси, що падають на лід */
export type IcePower = "pie" | "boots" | "samovar" | "balls";
export const ICE_POWERS: Record<IcePower, { emoji: string; title: string; text: string }> = {
  pie: { emoji: "🥧", title: "Пиріг", text: "Дев'ять секунд тебе майже не зрушити" },
  boots: { emoji: "🥾", title: "Валянки", text: "Не ковзаєш і гальмуєш, де схочеш" },
  samovar: { emoji: "🫖", title: "Самовар", text: "Кнопка ставить його на лід, і за дві секунди там буде дірка" },
  balls: { emoji: "⚪", title: "Три сніжки", text: "Кнопка кидає сніжку туди, куди дивишся" },
};
export const ICE_POWER_LIST = Object.keys(ICE_POWERS) as IcePower[];

/** Умови раунду: у першому — звичайна штовханина, далі щоразу щось нове */
export type IceTwist = "glaze" | "wind" | "tilt" | "holes" | "fish";
export const ICE_TWISTS: Record<IceTwist, { emoji: string; title: string; text: string }> = {
  glaze: { emoji: "⛸️", title: "Ожеледиця", text: "Лід відполіровано: рушити важко, зупинитися ще важче" },
  wind: { emoji: "🌬️", title: "Вітрюган", text: "Кожухи працюють як вітрила, а вітер щоразу інший" },
  tilt: { emoji: "⚖️", title: "Хитка льодина", text: "Крижина хилиться туди, де більше народу" },
  holes: { emoji: "🕳️", title: "Ополонки", text: "Рибалки лишили дірки, і лід ламається де завгодно" },
  fish: { emoji: "🐟", title: "Щось під кригою", text: "Бачиш темну тінь під ногами — тікай" },
};
export const ICE_TWIST_LIST = Object.keys(ICE_TWISTS) as IceTwist[];

/** Кольори шарфів і кожухів за порядком гравців */
export const ICE_COLORS = ["#e5484d", "#3478f6", "#f5b81f", "#2fa866", "#a05be0", "#f2762e", "#12b3bd", "#ec5fa5"];
export const ICE_COLOR_NAMES = ["червоний", "синій", "жовтий", "зелений", "фіолетовий", "помаранчевий", "бірюзовий", "рожевий"];

/** Мінімум фігур на льоду: решту добираємо ботами */
export const ICE_MIN = 4;
export const ICE_BOT_NAMES: { name: string; emoji: string }[] = [
  { name: "Сирник Полярний", emoji: "🥞" },
  { name: "Тітка Завірюха", emoji: "🌨️" },
  { name: "Бурулька Льова", emoji: "🧊" },
  { name: "Пан Холодець", emoji: "🍮" },
  { name: "Валянок Лівий", emoji: "🥾" },
  { name: "Валянок Правий", emoji: "👢" },
  { name: "Кум Мороз", emoji: "🥶" },
  { name: "Пельмень-Одинак", emoji: "🥟" },
  { name: "Батарея Ледь Тепла", emoji: "♨️" },
  { name: "Снігова Баба Зіна", emoji: "☃️" },
  { name: "Морква Без Сніговика", emoji: "🥕" },
  { name: "Пломбір Лютий", emoji: "🍦" },
];

/** Чим скинуто з льодини */
export type IceHow = "push" | "ball" | "samovar" | "fish" | "melt" | "slip" | "wind";

export interface IceFall {
  id: number;
  victim: string;
  by: string | null;
  how: IceHow;
  /** Той, хто плавав, цим влучанням повертається на лід */
  back?: string;
  /** Секунда раунду */
  at: number;
}

export interface IceBot {
  id: string;
  name: string;
  emoji: string;
}

export interface IceAward {
  id: string;
  emoji: string;
  title: string;
  playerId: string;
  text: string;
}

export interface IcePublic {
  phase: IcePhase;
  serverNow: number;
  timer: { endsAt: number; duration: number } | null;
  round: number;
  rounds: number;
  twist: IceTwist | null;
  /** Уже можна рухатись (false — відлік перед раундом) */
  live: boolean;
  /** Лід ще міцний: з води поки що витягують */
  grace: boolean;
  /** Уламки крижини: многокутники [x, y, x, y, …] в одиницях поля */
  plates: number[][];
  /** Порядок фігур у кадрах */
  order: string[];
  bots: IceBot[];
  /** Хто зараз на льоду */
  dry: string[];
  falls: IceFall[];
  result: { winner: string; second: string | null; gained: Record<string, number> } | null;
  wins: Record<string, number>;
  awards: IceAward[];
}

export interface IcePrivate {
  color: number;
  /** На льоду чи у воді */
  dry: boolean;
  /** Ґудзики, що лишилися */
  buttons: number;
  power: IcePower | null;
  /** Скільки сніжок у руках (бонус) */
  balls: number;
  /** У воді: чи ще можна повернутися на лід, збивши когось */
  canReturn: boolean;
  /** Уже тягнуть на лід — скоро назад */
  rescue: boolean;
  /** Скільки разів за раунд прилетіло — телефон вібрує, коли число росте */
  hits: number;
}

export type IceAction = { t: "joy"; x: number; y: number } | { t: "hold" } | { t: "release" };

/** Прапорці фігури в кадрі */
export const ICE_FLAG = { swim: 1, ram: 2, pie: 4, boots: 8, fresh: 16, samovar: 32, balls: 64, rescue: 128 } as const;

/**
 * Кадр для ТВ (30 разів на секунду):
 * t — час від початку гри, мс; r — раунд;
 * p — стан уламків, по цифрі на кожен: 0 — цілий, 1 — тріснув, 2 — нема;
 * k — фігури: [x, y, кут×100, прапорці, розгін 0…100, ґудзики];
 * b — сніжки: [x, y, висота];
 * c — бонуси: [x, y, індекс]; s — самовари: [x, y, скільки до кипіння, 0…100];
 * w — вітер [x, y]×100; l — нахил [x, y]×100; f — риба [x, y, 0…100 — до удару] або порожньо;
 * e — події: [тип, x, y, сила або фігура].
 */
export interface IceFrame {
  t: number;
  r: number;
  p: string;
  k: number[][];
  b: number[][];
  c: number[][];
  s: number[][];
  w: [number, number];
  l: [number, number];
  f: number[];
  e: number[][];
}

export const ICE_EVENT = { bump: 1, button: 2, splash: 3, crack: 4, sink: 5, throw: 6, puff: 7, pickup: 8, steam: 9, fish: 10, back: 11, dash: 12 } as const;

export const ICE_POINTS = {
  /** Скинути когось у воду */
  push: 100,
  /** Виграти раунд */
  win: 150,
  second: 75,
  /** За кожного, хто впав, поки ти ще на льоду (коли з води вже не витягують) */
  outlast: 15,
  finalMult: 2,
} as const;
