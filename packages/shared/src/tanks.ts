/**
 * «Танчики з рикошетами»: вид зверху, лабіринт на ТВ, кожен керує танком з телефона.
 * Снаряди відбиваються від стін (кут падіння = куту відбиття) і влучають у будь-кого — і в автора теж.
 * Короткі раунди: хто вижив останнім — той і молодець.
 */

export type TanksPhase = "intro" | "round" | "roundEnd" | "final";

/** Розміри в одиницях поля */
/** Рамка навколо поля на канвасі, в одиницях поля */
export const TANKS_PAD = 16;

export const TANKS = {
  cell: 100,
  wall: 8,
  tankR: 17,
  bulletR: 4.5,
  bigR: 13,
  pelletR: 3.5,
  tankSpeed: 135,
  turnRate: 5.5,
  bulletSpeed: 200,
  /** Скільки секунд живе снаряд */
  bulletLife: 8.5,
  pelletLife: 2.8,
  bigLife: 10,
  /** Звичайних снарядів одного танка одночасно на полі */
  maxBullets: 5,
  /** Мінімум між пострілами, с */
  cooldown: 0.32,
};

export type TanksPower = "shotgun" | "big" | "shield" | "speed" | "rocket" | "mine";

/** Умови раунду: у першому — звичайний бій, далі щоразу щось нове */
export type TanksMode = "night" | "turbo" | "fragile" | "crates" | "mines";
export const TANKS_MODES: Record<TanksMode, { emoji: string; title: string; text: string }> = {
  night: { emoji: "🌙", title: "Темна ніч", text: "Лабіринт у темряві — видно лише те, що у світлі фар" },
  turbo: { emoji: "⚡", title: "Турбодень", text: "Усі танки й снаряди вдвічі нервовіші" },
  fragile: { emoji: "🧱", title: "Крихкі стіни", text: "Снаряди проламують внутрішні стінки" },
  crates: { emoji: "🎁", title: "Щедрий склад", text: "Ящики з бонусами сиплються один за одним" },
  mines: { emoji: "💣", title: "Мінне поле", text: "На полі повно мін — дивись, куди їдеш" },
};
export const TANKS_MODE_LIST = Object.keys(TANKS_MODES) as TanksMode[];
export const TANKS_MODE_FX = { turboTank: 1.45, turboBullet: 1.35, mines: 7, crateEvery: 0.3, crateMax: 6 } as const;
/** Міна й бомба з дрона: радіуси та затримки, с */
export const TANKS_BLAST = { mineArm: 1.2, mineTrigger: 12, mineR: 52, bombFuse: 1.4, bombR: 48, droneSpeed: 280, droneDelay: 1.2 } as const;
/** Чим підбито, якщо не снарядом */
export type TanksWeapon = "mine" | "bomb" | "rocket";

export const TANKS_POWERS: Record<TanksPower, { emoji: string; title: string; text: string }> = {
  shotgun: { emoji: "💥", title: "Дріб", text: "Наступний постріл — віялом із семи дробинок" },
  big: { emoji: "🎳", title: "Ядро", text: "Велетенське ядро, яке довго скаче лабіринтом" },
  shield: { emoji: "🛡️", title: "Щит", text: "Витримує одне влучання" },
  speed: { emoji: "⚡", title: "Турбо", text: "Танк їде швидше 8 секунд" },
  rocket: { emoji: "🚀", title: "Ракета", text: "Сама повертає до найближчого суперника" },
  mine: { emoji: "💣", title: "Міна", text: "Лишається там, де стоїть танк, і чекає на гостей" },
};
export const TANKS_POWER_LIST = Object.keys(TANKS_POWERS) as TanksPower[];

/** Кольори танків за порядком гравців */
export const TANK_COLORS = ["#ff4d4f", "#2f80ff", "#52c41a", "#ffc53d", "#9254de", "#ff9c3a", "#13c2c2", "#f759ab"];
export const TANK_COLOR_NAMES = ["червоний", "синій", "зелений", "жовтий", "фіолетовий", "помаранчевий", "бірюзовий", "рожевий"];

/** Стіна: прямокутник x, y, w, h */
export type TanksWall = [number, number, number, number];

export interface TanksKill {
  killer: string | null;
  victim: string;
  /** Власним снарядом */
  self: boolean;
  /** Скільки разів снаряд відбився перед влучанням */
  bounces: number;
  how?: TanksWeapon;
  /** Репліка бота з приводу цього влучання */
  quip?: { by: string; text: string };
}

/** Бот-танк: з'являється, коли живих гравців мало */
export interface TanksBot {
  id: string;
  name: string;
  emoji: string;
}

/** Ботів додаємо, поки танків менше за це число */
export const TANKS_MIN_TANKS = 4;

export const TANKS_BOT_NAMES: { name: string; emoji: string }[] = [
  { name: "Капітан Пельмень", emoji: "🥟" },
  { name: "Бабця Ракета", emoji: "👵" },
  { name: "Кібер-Вареник", emoji: "🤖" },
  { name: "Залізний Борщ", emoji: "🍲" },
  { name: "Пан Гусениця", emoji: "🐛" },
  { name: "Тостер-Т1000", emoji: "🍞" },
  { name: "Сало-3000", emoji: "🥓" },
  { name: "Дядько Рикошет", emoji: "🧔" },
  { name: "Гарбуз Грізний", emoji: "🎃" },
  { name: "Холодильник Мрія", emoji: "🧊" },
  { name: "Шкарпетка Долі", emoji: "🧦" },
  { name: "Їжачок-Бронебійник", emoji: "🦔" },
  { name: "Мікрохвильовка Зла", emoji: "📟" },
  { name: "Огірок Бойовий", emoji: "🥒" },
  { name: "Качка Апокаліпсису", emoji: "🦆" },
  { name: "Пиріжок з Динамітом", emoji: "🥧" },
];

/** Репліки ботів (без роду — боти бувають різні) */
export const TANKS_BOT_QUIPS = {
  /** Бот когось підбив */
  kill: [
    "Нічого особистого, це просто алгоритм.",
    "Біп-буп. Ціль знищено. Можна чаю?",
    "Мене навчали на відео з котиками, і ось результат.",
    "Вибач, у мене оновлення прошивки.",
    "Сто балів штучному інтелекту!",
    "Так написано в інструкції. Боти читають інструкції.",
    "Рикошет — це мистецтво. А ти — експонат.",
    "Обчислено. Заряджено. Зроблено.",
  ],
  /** Бот підбив сам себе */
  self: [
    "Так і було задумано. Мабуть.",
    "Помилка 404: розум не знайдено.",
    "Перезавантаження… Не дивіться!",
    "Хто поставив тут стіну?!",
    "Це тест гравітації снарядів. Успішний.",
    "Ой. Видаліть це з повтору.",
    "Мій внутрішній ворог сьогодні в ударі.",
  ],
  /** Гравець підбив бота */
  died: [
    "Передайте материнській платі привіт…",
    "Я ще повернуся. У наступному раунді.",
    "Синій екран смерті!",
    "Мої гусениці бачили забагато.",
    "Це нечесно, в мене лапки!",
    "Збережіть мій прогрес…",
    "Скажіть тостеру, що я його пробачаю.",
  ],
};

export interface TanksAward {
  id: string;
  emoji: string;
  title: string;
  playerId: string;
  text: string;
}

export interface TanksPublic {
  phase: TanksPhase;
  serverNow: number;
  timer: { endsAt: number; duration: number } | null;
  round: number;
  rounds: number;
  /** Умови раунду */
  mode: TanksMode | null;
  /** Танки вже можуть їхати (false — відлік перед раундом) */
  live: boolean;
  /** Розмір поля */
  w: number;
  h: number;
  walls: TanksWall[];
  /** Колір (індекс) кожного танка: гравці й боти */
  colors: Record<string, number>;
  /** Боти в грі (якщо гравців мало) */
  bots: TanksBot[];
  alive: string[];
  /** Хроніка раунду */
  kills: TanksKill[];
  /** Результат раунду */
  result: { winner: string | null; survivors: string[]; gained: Record<string, number> } | null;
  /** Перемоги в раундах */
  wins: Record<string, number>;
  awards: TanksAward[];
}

export interface TanksPrivate {
  color: number;
  alive: boolean;
  power: TanksPower | null;
  shield: boolean;
  /** Скільки звичайних снарядів ще можна випустити */
  ammo: number;
  /** Підбитий гравець керує дроном і має одну бомбу на раунд */
  drone: boolean;
}

export type TanksAction = { t: "joy"; x: number; y: number } | { t: "fire" };

/**
 * Кадр для ТВ (30 разів на секунду):
 * t — час від початку гри, мс;
 * k — танки: [колір, x, y, кут×100, прапорці (1 — живий, 2 — щит, 4 — турбо)];
 * b — снаряди: [id, x, y, радіус, колір танка, що вистрілив];
 * c — ящики з бонусами: [x, y, індекс бонусу];
 * m — міни: [x, y, 1 — вже зведена];
 * d — дрони підбитих: [колір, x, y];
 * s — бомби, що падають: [x, y, скільки лишилось, 0…100];
 * e — події: [тип, x, y].
 */
export interface TanksFrame {
  t: number;
  k: number[][];
  b: number[][];
  c: number[][];
  m: number[][];
  d: number[][];
  s: number[][];
  e: number[][];
}

export const TANKS_EVENT = { fire: 1, bounce: 2, boom: 3, shield: 4, pickup: 5, crack: 6 } as const;

export const TANKS_POINTS = {
  kill: 100,
  /** Влучання після двох і більше рикошетів */
  trick: 50,
  /** Останній живий */
  win: 150,
  /** Дожив до кінця часу (коли живих кілька) */
  survive: 50,
  /** Останній раунд — подвійний */
  finalMult: 2,
};
