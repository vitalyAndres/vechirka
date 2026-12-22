/** «Бліц-квіз»: швидкі питання з варіантами, раунди-пастки на реакцію і випадкові «фішечки». */

export type QuizPhase =
  | "intro"
  | "roundIntro"
  | "twist"
  | "bet"
  | "question"
  | "reveal"
  | "trap"
  | "trapReveal"
  | "scores"
  | "final";

export type QuizRoundKind = "quiz" | "trap" | "final";

/** Фішечки: у кожній грі випадає лише кілька, і щоразу різні */
export type QuizTwist = "runaway" | "fog" | "shuffle" | "memory" | "leader" | "golden" | "theft" | "bet";

export const QUIZ_TWISTS: Record<QuizTwist, { emoji: string; title: string; text: string }> = {
  runaway: { emoji: "🏃", title: "Втікачі", text: "Відповіді розбігаються по телефону. Влуч у правильну!" },
  fog: { emoji: "🌫️", title: "Туман", text: "Питання проступає крізь туман. Хто ризикне відповісти раніше — отримає більше" },
  shuffle: { emoji: "🔀", title: "Перемішка", text: "На телефонах кнопки перемішані й без кольорів. Читай уважно!" },
  memory: { emoji: "🧠", title: "Пам'ять", text: "Варіанти зникнуть за 4 секунди. Запам'ятай, де що!" },
  leader: { emoji: "🙃", title: "Тягар лідера", text: "У лідера кнопки догори дриґом і тремтять" },
  golden: { emoji: "🪙", title: "Золоте питання", text: "Це питання коштує втричі більше!" },
  theft: { emoji: "🦝", title: "Крадіжка", text: "Найшвидша правильна відповідь краде 300 балів у лідера" },
  bet: { emoji: "🎰", title: "Ва-банк", text: "Перед фінальним питанням — ставка. Ризикни або зіграй обережно" },
};

/** Кольори й форми варіантів (форми — для тих, хто погано розрізняє кольори) */
export const QUIZ_OPTION_STYLES = [
  // Кольори задає тема (CSS-змінні --ans-*), у дужках — запасні
  { color: "var(--ans-1, #ff4d4f)", shape: "▲" },
  { color: "var(--ans-2, #40a9ff)", shape: "◆" },
  { color: "var(--ans-3, #ffc53d)", shape: "●" },
  { color: "var(--ans-4, #5cdbd3)", shape: "■" },
] as const;

export type StroopColor = "red" | "blue" | "green" | "yellow";
export const STROOP_COLORS: Record<StroopColor, { word: string; hex: string }> = {
  red: { word: "ЧЕРВОНИЙ", hex: "#ff4d4f" },
  blue: { word: "СИНІЙ", hex: "#2f7cff" },
  green: { word: "ЗЕЛЕНИЙ", hex: "#3fbf4f" },
  yellow: { word: "ЖОВТИЙ", hex: "#ffc53d" },
};

/** Варіанти пастки «Лови»: ціль і схожі на неї обманки */
export const FLASH_THEMES = [
  { id: "frog", target: "🐸", decoys: ["🐢", "🦎", "🥦", "🍏", "🐊", "🌵", "🥝"], hint: "жабку" },
  { id: "heart", target: "❤️", decoys: ["🧡", "💗", "🍓", "🌹", "🎈", "💋", "🍒"], hint: "червоне серце" },
  { id: "ball", target: "⚽", decoys: ["🏀", "🏐", "🎾", "🥎", "🌕", "🍪", "⚾"], hint: "футбольний м'яч" },
  { id: "red", target: "red", decoys: ["orange", "pink", "purple", "crimson", "brown", "magenta"], hint: "червоне коло" },
  { id: "cat", target: "🐱", decoys: ["🐯", "🦁", "🐶", "🐹", "🦊", "🐭"], hint: "котика" },
] as const;

/** Кольори кіл для теми «red» (crimson — підступно схожий на червоний) */
export const FLASH_CIRCLE_COLORS: Record<string, string> = {
  red: "#ff2a2a",
  orange: "#ff8c1a",
  pink: "#ff7eb6",
  purple: "#9254de",
  crimson: "#a0153e",
  brown: "#8b4a2b",
  magenta: "#e0218a",
};

export interface QuizQuestionView {
  /** Номер у раунді (1-based) і скільки всього в раунді */
  index: number;
  total: number;
  category: string;
  text: string;
  options: string[];
  multiplier: number;
  twist: QuizTwist | null;
  /** Пам'ять: коли варіанти зникають (час сервера) */
  hideAt: number | null;
  /** Тягар лідера: хто страждає */
  handicapped: string[];
}

/** Підказки: кожна — раз на гру, лише поки не дано відповідь */
export type QuizJoker = "half" | "peek";
export const QUIZ_JOKERS: Record<QuizJoker, { emoji: string; title: string; text: string }> = {
  half: { emoji: "✂️", title: "Половинка", text: "Прибирає два неправильні варіанти" },
  peek: { emoji: "👀", title: "Підглянути", text: "Показує, хто що вже натиснув" },
};
/** Серія: за кожну правильну відповідь поспіль, починаючи з другої (× номер у серії, до максимуму) */
export const QUIZ_STREAK_STEP = 100;
export const QUIZ_STREAK_MAX = 500;

export interface QuizRevealView {
  correct: number;
  /** playerId → індекс вибраного варіанта */
  picks: Record<string, number>;
  /** Здобуте за питання (може бути від'ємним при ставці) */
  gained: Record<string, number>;
  fastest: string | null;
  /** Серії від двох правильних поспіль: гравець → довжина */
  streaks: Record<string, number>;
  /** Хто скористався підказкою на цьому питанні */
  jokers: Record<string, QuizJoker>;
  theft: { from: string | null; to: string; amount: number } | null;
  bets: Record<string, QuizBetLevel>;
}

export type QuizTrapView =
  | {
      kind: "flash";
      theme: string;
      target: string;
      hint: string;
      /** Послідовність: що показуємо і з якого моменту (мс від startAt) */
      sequence: { at: number; item: string }[];
      /** Скільки триває кожен показ, мс */
      itemMs: number;
      startAt: number;
    }
  | { kind: "stroop"; word: StroopColor; ink: StroopColor; startAt: number };

export interface QuizTrapResult {
  /** Успішні в порядку швидкості */
  order: string[];
  /** Натиснули зарано / не той колір */
  failed: string[];
  /** Запізнилися */
  late: string[];
  gained: Record<string, number>;
}

export type QuizBetLevel = 1 | 2 | 3;
export const QUIZ_BETS: Record<QuizBetLevel, { title: string; win: number; lose: number }> = {
  1: { title: "Обережно", win: 1, lose: 0 },
  2: { title: "Ризик", win: 2, lose: -1000 },
  3: { title: "Ва-банк", win: 3, lose: -2000 },
};

export interface QuizAward {
  id: string;
  emoji: string;
  title: string;
  playerId: string;
  text: string;
}

export interface QuizPublic {
  phase: QuizPhase;
  serverNow: number;
  timer: { endsAt: number; duration: number } | null;
  round: { kind: QuizRoundKind; number: number; title: string; multiplier: number };
  /** Яка фішечка зараз (оголошення / питання) */
  twist: QuizTwist | null;
  question: QuizQuestionView | null;
  reveal: QuizRevealView | null;
  trap: QuizTrapView | null;
  /** Номер пастки в раунді і скільки всього */
  trapIndex: { index: number; total: number } | null;
  trapResult: QuizTrapResult | null;
  /** Хто вже відповів / натиснув / поставив */
  done: string[];
  /** Здобуте за поточний раунд — для екрана рахунку */
  gained: Record<string, number>;
  awards: QuizAward[];
}

export interface QuizPrivate {
  /** Порядок показу варіантів на телефоні (індекси оригінальних варіантів) */
  order: number[];
  handicap: boolean;
  pick: number | null;
  /** Варіант, який зараз тримає в дзьобі альбатрос (на телефоні його немає) */
  stolen: number | null;
  /** Невикористані підказки */
  jokers: QuizJoker[];
  /** ✂️: які варіанти прибрано */
  cut: number[];
  /** 👀: скільки гравців обрали кожен варіант (null — не підглядаємо) */
  peek: number[] | null;
  /** Скільки правильних поспіль */
  streak: number;
  pressed: "none" | "early" | "ok" | "late" | "wrong";
  bet: QuizBetLevel | null;
  /** Результат останнього питання/пастки */
  last: { points: number; correct: boolean } | null;
}

export type QuizAction =
  | { t: "answer"; option: number }
  | { t: "joker"; joker: QuizJoker }
  | { t: "press" }
  | { t: "color"; color: StroopColor }
  | { t: "bet"; level: QuizBetLevel };

/** Дані питання в базі */
export interface QuizQuestionData {
  category: string;
  text: string;
  answer: string;
  /** Рівно три неправильні варіанти */
  wrong: string[];
  note: string;
}

export const QUIZ_OPTION_MAX = 50;
