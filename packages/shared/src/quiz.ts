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

/**
 * Пастка «Лови»: повз місяць вітер несе всяку всячину. Річ — «форма:варіант», малює її клієнт.
 * У кожної цілі є двійник, що відрізняється лише кольором або дрібницею.
 */
export const FLASH_THEMES = [
  { id: "cat", target: "cat:a", decoys: ["cat:b", "goose:a", "hat:a", "boot:b", "umbrella:b"], hint: "чорного кота" },
  { id: "umbrella", target: "umbrella:a", decoys: ["umbrella:b", "pan:a", "hat:a", "trousers:b", "cat:b"], hint: "червону парасолю" },
  { id: "trousers", target: "trousers:a", decoys: ["trousers:b", "boot:a", "goose:b", "umbrella:a", "pan:a"], hint: "труси в горошок" },
  { id: "goose", target: "goose:a", decoys: ["goose:b", "cat:a", "boot:b", "trousers:a", "hat:a"], hint: "гуску в капелюсі" },
  { id: "boot", target: "boot:a", decoys: ["boot:b", "pan:a", "umbrella:b", "goose:b", "trousers:b"], hint: "жовтий чобіт" },
] as const;

/** «Повітряний змій»: скільки балів набрано на цій висоті (0..1 — частка від найдовшого польоту) */
export const quizKitePoints = (k: number) => Math.round((1000 * Math.min(1, Math.max(0, k)) ** 1.1) / 10) * 10;
export const QUIZ_KITE_FRIED = -300;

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
  /** Питання про саму компанію: правильно те, що обрала більшість */
  crowd: boolean;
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
  /** Правильний варіант; −1 — такого немає (компанія не змовилась) */
  correct: number;
  /** Усі правильні варіанти: у питанні про компанію їх може бути кілька */
  right: number[];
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
  | { kind: "stroop"; word: StroopColor; ink: StroopColor; startAt: number }
  /** Змій летить угору й дорожчає; блискавка вдарить будь-якої миті до fullMs */
  | { kind: "kite"; startAt: number; fullMs: number };

export type QuizTrapKind = QuizTrapView["kind"];

export interface QuizTrapResult {
  /** Успішні в порядку швидкості */
  order: string[];
  /** Натиснули зарано / не той колір */
  failed: string[];
  /** Запізнилися */
  late: string[];
  gained: Record<string, number>;
  /** Змій: коли вдарила блискавка (мс від startAt); null — усі встигли змотати */
  struckAt: number | null;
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
  /** Змій: хто вже змотав і на якій висоті (мс від startAt) */
  pulled: Record<string, number>;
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
  pressed: "none" | "early" | "ok" | "late" | "wrong" | "fried";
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
