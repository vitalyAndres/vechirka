/** Типи гри «Вигадай!» (блеф-вікторина), спільні для сервера і клієнта. */

export type BluffPhase = "intro" | "roundIntro" | "write" | "choose" | "reveal" | "scores" | "final";

export interface BluffOption {
  id: string;
  text: string;
}

export interface BluffRevealStep {
  optionId: string;
  text: string;
  isTruth: boolean;
  /** Автори брехні; порожньо для правди або «брехні від гри» */
  authors: string[];
  /** Хто обрав цей варіант */
  choosers: string[];
  /** Хто з них заковтнув наживку цілком */
  sure: string[];
  /** Хто натиснув на ній «Регочу!» */
  laughs: string[];
  /** Очки за цей крок: playerId → бали */
  points: Record<string, number>;
}

export interface BluffPublic {
  phase: BluffPhase;
  round: number;
  totalRounds: number;
  multiplier: number;
  /** Номер питання загалом, з 1 */
  questionNumber: number;
  totalQuestions: number;
  /** word — у раунді дивних слів: саме слово, а text — «Слово» — це ______ */
  question: { text: string; category: string; word: string | null } | null;
  /** Таймер поточної фази (час сервера) */
  timer: { endsAt: number; duration: number } | null;
  /** Хто вже виконав дію в поточній фазі */
  done: string[];
  options: BluffOption[];
  reveal: { steps: BluffRevealStep[]; current: number; answer: string } | null;
  /** Бали, отримані за останнє питання */
  gained: Record<string, number>;
  /** Нагороди у фіналі */
  awards: BluffAward[];
  /** Час сервера в момент публікації — для синхронізації таймерів */
  serverNow: number;
}

export interface BluffAward {
  id: "liar" | "detective" | "gullible" | "comic";
  emoji: string;
  title: string;
  playerId: string;
  text: string;
}

/** Особистий підсумок питання (у фазах розкриття й рахунку) */
export interface BluffPersonalResult {
  gained: number;
  foundTruth: boolean;
  /** Чию брехню обрав гравець (автори); порожньо — правда, нічого або брехня гри */
  pickedAuthors: string[];
  /** Обрав «брехню від гри» */
  pickedHouse: boolean;
  /** Наживку заковтнуто цілком */
  sure: boolean;
  /** Скількох гравців обдурила його брехня */
  fooledCount: number;
  /** Скільки гравців реготало з його брехні */
  laughs: number;
}

export interface BluffPrivate {
  myLie: string | null;
  /** Варіант, який гравець не може обрати (його власна брехня) */
  myOptionId: string | null;
  myChoice: string | null;
  /** Скільки разів ще можна «заковтнути цілком» і чи зроблено це з цим вибором */
  sureLeft: number;
  sure: boolean;
  /** Варіант, з якого гравець регоче */
  myLaugh: string | null;
  /** Чи лишилась позичена наживка (раз на гру) і яку позичено для цього питання */
  hintLeft: boolean;
  hint: string | null;
  error: string | null;
  result: BluffPersonalResult | null;
}

export type BluffAction = { type: "lie"; text: string } | { type: "choose"; optionId: string; sure?: boolean } | { type: "laugh"; optionId: string } | { type: "hint" };

export const BLUFF_LIE_MAX = 40;
/** «Заковтнути цілком»: правда — подвійні бали, брехня — штраф × множник (його забирає автор брехні) */
export const BLUFF_SURE_TOKENS = 2;
export const BLUFF_SURE_FINE = 500;
/** «Регочу!»: раз на питання, бали × множник авторові найсмішнішої брехні — навіть якщо на неї ніхто не клюнув */
export const BLUFF_LAUGH = 100;
/** Раунд дивних слів */
export const BLUFF_WORD_ROUND = 2;
