/**
 * «Ближче до правди»: питання з відповіддю-числом (або відсотком).
 * Усі одночасно вводять число на телефоні — корону отримує той, хто найближче.
 * Іноді трапляються фішечки й підлянки.
 */

export type CloserPhase = "intro" | "vote" | "twist" | "sabotage" | "question" | "bets" | "reveal" | "scores" | "final";

/** Режим гри: «Статист» — лише відсотки від 0 до 100, «Вундеркінд» — усі питання */
export type CloserMode = "stat" | "wunder";

export const CLOSER_MODES: Record<CloserMode, { emoji: string; title: string; text: string }> = {
  stat: {
    emoji: "📊",
    title: "Статист",
    text: "Лише відсотки: від 0 до 100. Скільки води в кавуні, скільки суші вкрито лісом — вгадайте частку.",
  },
  wunder: {
    emoji: "🧠",
    title: "Вундеркінд",
    text: "Усі питання: роки, кілометри, мільйони, відсотки — будь-яке число.",
  },
};

/** Питання для «Статиста»: відповідь у відсотках від 0 до 100 */
export const isPercentQuestion = (q: { unit: string; answer: number }) => q.unit.trim() === "%" && q.answer >= 0 && q.answer <= 100;

export type CloserTwist = "golden" | "spy" | "blitz" | "theft" | "compass" | "sabotage" | "sniper";

export const CLOSER_TWISTS: Record<CloserTwist, { emoji: string; title: string; text: string }> = {
  golden: { emoji: "🪙", title: "Золоте питання", text: "Корона за це питання коштує вдвічі більше!" },
  spy: { emoji: "🕵️", title: "Шпигуни", text: "Відповіді видно на екрані наживо. Можна підглядати, блефувати й змінювати відповідь до кінця!" },
  blitz: { emoji: "⚡", title: "Бліц", text: "На відповідь лише 10 секунд. Не думай — вгадуй!" },
  theft: { emoji: "🦝", title: "Крадіжка", text: "Хто буде найближче — вкраде 500 балів у лідера" },
  compass: { emoji: "🧭", title: "Компас", text: "На половині часу екран підкаже: правда вища чи нижча за середню відповідь. Можна передумати!" },
  sabotage: { emoji: "🪤", title: "Пастка", text: "Хто зараз останній — обирає жертву. Жертві перемішаємо цифри на клавіатурі!" },
  sniper: { emoji: "🎯", title: "Пан або пропав", text: "Подвійна корона — але лише якщо помилка менша за 10%. Інакше корона згорає!" },
};

/** Бали */
export const CLOSER_POINTS = {
  /** Корона — найближча відповідь (нічия — корона кожному) */
  crown: 1000,
  /** Друге й третє місце за влучністю — дрібні бали, щоб розвести нічиї. За гру не більше однієї корони. */
  second: 100,
  third: 50,
  theft: 500,
  /** Ставка залу на найближчу відповідь */
  bet: 150,
  /** «Пан або пропав»: допустима помилка */
  sniperTolerance: 0.1,
};

export interface CloserQuestionView {
  index: number;
  total: number;
  category: string;
  text: string;
  unit: string;
  twist: CloserTwist | null;
  /** Компас: правда вища / нижча за середню (медіану) відповідь гравців */
  compass: { direction: "higher" | "lower" | "exact"; median: number } | null;
}

export interface CloserRevealView {
  index: number;
  answer: number;
  unit: string;
  note: string;
  /** playerId → відповідь */
  guesses: Record<string, number>;
  /** Найближчі (нічия — кілька) */
  winners: string[];
  /** Хто влучив точно */
  exact: string[];
  gained: Record<string, number>;
  /** «Пан або пропав»: корона згоріла */
  burned: boolean;
  theft: { from: string; to: string; amount: number } | null;
  /** Медіана відповідей — «мудрість натовпу» */
  median: number | null;
}

export interface CloserAward {
  id: string;
  emoji: string;
  title: string;
  playerId: string;
  text: string;
}

export interface CloserPublic {
  phase: CloserPhase;
  /** Обраний режим (до кінця голосування — null) і хто за що голосує */
  mode: CloserMode | null;
  votes: Record<string, CloserMode>;
  serverNow: number;
  timer: { endsAt: number; duration: number } | null;
  /** Номер питання (1-based) і скільки всього */
  index: number;
  total: number;
  twist: CloserTwist | null;
  question: CloserQuestionView | null;
  /** Хто вже відповів */
  done: string[];
  /** Відповіді на екрані: «Шпигуни» — наживо, у фазі ставок — усі */
  live: Record<string, number> | null;
  /** «Підлянка»: хто обирає і кого обрали */
  saboteur: string | null;
  victim: string | null;
  reveal: CloserRevealView | null;
  /** Корони за гру */
  crowns: Record<string, number>;
  /** Здобуте з минулого рахунку — для екрана рахунку */
  gained: Record<string, number>;
  awards: CloserAward[];
}

export interface CloserPrivate {
  /** Мій голос за режим */
  vote: CloserMode | null;
  /** Ключ поточного питання — щоб телефон очистив поле */
  qKey: string | null;
  myGuess: number | null;
  /** Перемішані цифри клавіатури (жертва підлянки) */
  keypad: number[] | null;
  saboteur: boolean;
  /** Результат останнього питання */
  last: { index: number; crown: boolean; points: number; diff: number | null; place: number | null } | null;
}

export type CloserAction = { t: "guess"; value: number } | { t: "sabotage", target: string } | { t: "vote"; mode: CloserMode };

/** Дані питання в базі */
export interface CloserQuestionData {
  category: string;
  text: string;
  answer: number;
  /** Одиниця: «%», «м», «км», «рік»… Порожньо — просто число */
  unit: string;
  /** Джерело / пояснення: показується після відповіді */
  note: string;
}

/** Найбільше за модулем число, яке можна ввести */
export const CLOSER_MAX = 1e12;
export const CLOSER_INPUT_MAX = 14;

/** Чи це рік (тоді без розділювачів тисяч) */
export const isYearUnit = (unit: string) => /^(рік|році|року|роки)$/i.test(unit.trim());

/** Число по-українськи: 12 345,6. Тисячі розділяємо від п'яти цифр (1991, 8849 — без пробілу). Роки — як є. */
export function formatNumber(n: number, unit = ""): string {
  if (!Number.isFinite(n)) return "—";
  if (isYearUnit(unit)) return String(Math.round(n));
  const abs = Math.abs(n);
  const digits = abs >= 1000 ? 0 : abs >= 100 ? 1 : 3;
  const rounded = Math.round(abs * 10 ** digits) / 10 ** digits;
  const [int, frac] = String(rounded).split(".");
  const grouped = int.length >= 5 ? int.replace(/\B(?=(\d{3})+(?!\d))/g, "\u202f") : int;
  const s = frac ? `${grouped},${frac}` : grouped;
  return n < 0 && rounded !== 0 ? `−${s}` : s;
}

/** Число з одиницею: «71%», «2061 м», «1991» */
export function formatWithUnit(n: number, unit: string): string {
  const v = formatNumber(n, unit);
  const u = unit.trim();
  if (!u || isYearUnit(u)) return v;
  if (u === "%" || u === "°C" || u === "°") return `${v}${u}`;
  return `${v} ${u}`;
}

/** Розбір введеного тексту: «1 234,5», «-3», «−89.2» */
export function parseNumber(raw: string): number | null {
  const s = String(raw)
    .replace(/[\s  ]/g, "")
    .replace(/[−–—]/g, "-")
    .replace(",", ".");
  if (!/^-?\d+(\.\d+)?$/.test(s)) return null;
  const n = Number(s);
  if (!Number.isFinite(n) || Math.abs(n) > CLOSER_MAX) return null;
  return n;
}

/** Медіана */
export function median(values: number[]): number | null {
  if (!values.length) return null;
  const s = [...values].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}
