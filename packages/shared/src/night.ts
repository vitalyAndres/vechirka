/**
 * «До перших півнів»: вікторина в хаті відьми Гапки.
 * Хто помилився — проходить випробування; хто його провалив — стає духом і грає далі.
 * Фінал — утеча до млина: живі стартують попереду, духи — позаду.
 */

export type NightPhase =
  | "intro"
  | "question"
  | "reveal"
  | "trialIntro"
  | "trial"
  | "trialResult"
  | "calm"
  | "finalIntro"
  | "finalRound"
  | "finalReveal"
  | "final";

export type NightTrialKind =
  | "candle"
  | "chest"
  | "mirror"
  | "fortune"
  | "court"
  | "cats"
  | "spin"
  | "broom"
  | "backwards"
  | "paths"
  | "spiders"
  | "keys";

export const NIGHT_TRIALS: Record<NightTrialKind, { emoji: string; title: string; rule: string }> = {
  candle: { emoji: "🕯️", title: "Свічка", rule: "Свічка згасне — рахуйте подумки й тисніть «Задути» рівно через 7 секунд. Хто найдалі від 7 — програє." },
  chest: { emoji: "🧰", title: "Скриня", rule: "Оберіть число. Виживе той, чиє число ніхто більше не обрав. Гапка теж обирає!" },
  mirror: { emoji: "🪞", title: "Дзеркало", rule: "Запам'ятайте символи на екрані й повторіть їх на телефоні в тому ж порядку. Помилка — погибель." },
  fortune: { emoji: "🔮", title: "Ворожіння", rule: "Назвіть число якомога точніше. Хто найдалі від правди — програє." },
  court: { emoji: "🐈‍⬛", title: "Котячий суд", rule: "Кіт Гапки голодний. Решта компанії вирішує, кого йому віддати." },
  cats: { emoji: "🐾", title: "Коти в темряві", rule: "На мить засвітиться хата. Порахуйте чорних котів! Точно — живі, з решти гине той, хто найдалі." },
  spin: { emoji: "🧶", title: "Прядка", rule: "Крутіть прядку: тисніть кнопку якомога частіше. Хто напряде найменше — програє." },
  broom: { emoji: "🧹", title: "Мітла", rule: "Мітла літає над хатою. Тисніть «Скинути», коли вона рівно над димарем. Дивіться на екран!" },
  backwards: { emoji: "🔁", title: "Слово навпаки", rule: "Напишіть слово з екрана задом наперед. Помилка чи не встигли — погибель." },
  paths: { emoji: "🌲", title: "Три стежки", rule: "Оберіть стежку. Чорний кіт перебіжить ту, де найбільше людей. Гапка теж іде!" },
  spiders: { emoji: "🕷️", title: "Павутина", rule: "Запам'ятайте, де сидять павуки, і позначте ці клітинки. Хто вгадає найменше — програє." },
  keys: { emoji: "🗝️", title: "Відьмині ключі", rule: "На екрані спалахують ключі. Тисніть той самий ключ на телефоні — швидко! Найповільніший програє." },
};

/** Символи «Дзеркала» */
export const NIGHT_MIRROR_SYMBOLS = ["🐈‍⬛", "🕯️", "🌙", "🦉", "🍄", "🔮"] as const;
/** Клітинок у «Павутині» */
export const NIGHT_SPIDER_GRID = 4;
/** Ключів у «Відьминих ключах» */
export const NIGHT_KEYS = 6;
export const NIGHT_KEY_EMOJI = ["🗝️", "🔑", "🪝", "🦴", "🪶", "🌿"] as const;
export const NIGHT_PATHS = ["🌲 Ліва", "🌕 Середня", "🍄 Права"] as const;
/** Ціль «Свічки», с */
export const NIGHT_CANDLE_TARGET = 7;

export const NIGHT_POINTS = {
  /** Правильна відповідь живого / духа */
  alive: 200,
  ghost: 100,
  /** Налякана духом жертва помилилась */
  haunt: 100,
  /** Ставка залу на випробування */
  bet: 150,
  /** Пережили випробування */
  survive: 300,
  /** Фінал: перше місце й крок для решти */
  winner: 3000,
  perStep: 100,
};

/** «Бу!»: на скільки дух закриває живому варіанти, мс */
export const NIGHT_HAUNT_MS = 4000;

/** Фінальна стежка: стільки кроків до млина; старт живих і духів */
export const NIGHT_TRACK = 12;
export const NIGHT_ALIVE_START = 4;

export interface NightQuestionView {
  number: number;
  total: number;
  category: string;
  text: string;
  options: string[];
  /** Відомо лише в reveal */
  correct: number | null;
}

export interface NightTrialPublic {
  kind: NightTrialKind;
  /** Коли відкривається введення (час сервера): до того — показ на ТВ */
  inputAt: number;
  endsAt: number;
  /** «Дзеркало»: послідовність (лише під час показу) */
  seq?: string[];
  /** «Коти в темряві»: поле емодзі (лише під час показу) */
  scene?: string[];
  /** «Павутина»: клітинки з павуками (лише під час показу) */
  spiders?: number[];
  /** «Слово навпаки» */
  word?: string;
  /** «Ворожіння» */
  question?: { text: string; unit: string };
  /** «Мітла»: період польоту (мс), положення димаря 0…1, старт руху (час сервера) */
  broom?: { period: number; chimney: number; startAt: number };
  /** «Відьмині ключі»: коли спалахує кожен ключ (час сервера) і який */
  keys?: { at: number[]; lit: number[]; window: number };
  /** «Прядка»: скільки напряли (наживо) */
  counts?: Record<string, number>;
  /** «Скриня»: числа 1…max */
  max?: number;
  /** «Котячий суд»: за кого голосують; хто голосує */
  options?: { id: string; label: string }[];
  voters?: string[];
  /** Підсумок: що показав кожен учасник; пояснення */
  results?: Record<string, string>;
  note?: string;
}

export interface NightFinalPublic {
  round: number;
  category: string;
  words: string[];
  /** finalReveal: які слова правильні; хто що обрав і на скільки посунувся */
  correct: number[] | null;
  picks: Record<string, number[]>;
  moves: Record<string, number>;
  /** Кого вхопив дух у цьому раунді: [дух, жертва] */
  grabs: [string, string][];
  pos: Record<string, number>;
  winner: string | null;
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
  timer: { endsAt: number; duration: number } | null;
  serverNow: number;
  ghosts: string[];
  question: NightQuestionView | null;
  /** Хто вже відповів / зробив хід */
  done: string[];
  picks: Record<string, number>;
  gained: Record<string, number>;
  /** Хто кого лякав на цьому питанні: [дух, жертва] */
  haunts: [string, string][];
  /** Випробування: хто його проходить і хто програв */
  trial: NightTrialPublic | null;
  victims: string[];
  losers: string[];
  /** Кого Гапка помилувала, щоб хтось лишився живим */
  pardoned: string | null;
  final: NightFinalPublic | null;
  awards: NightAward[];
}

export interface NightTrialPrivate {
  kind: NightTrialKind;
  /** player — проходить випробування; voter — голосує в «Котячому суді»; watch — дивиться */
  role: "player" | "voter" | "watch";
  submitted: boolean;
  options?: { id: string; label: string }[];
  max?: number;
  question?: { text: string; unit: string };
  /** Що вже ввели (для повернення на екран) */
  value?: string;
}

export interface NightPrivate {
  answer: number | null;
  trial: NightTrialPrivate | null;
  finalPicks: number[];
  /** Дух: кого ще можна налякати (null — не дух або вже лякав) */
  canHaunt: string[] | null;
  /** Живий: дух закрив варіанти до цього часу (сервера) */
  haunted: { by: string; until: number } | null;
}

export type NightAction =
  | { type: "answer"; index: number }
  | { type: "haunt"; target: string }
  | { type: "trial"; value: unknown }
  | { type: "final"; picks: number[]; done?: boolean };

/** «Мітла»: положення мітли 0…1 у момент t (час сервера) */
export const nightBroomX = (b: { period: number; startAt: number }, t: number) => 0.5 + 0.42 * Math.sin((2 * Math.PI * (t - b.startAt)) / b.period);
