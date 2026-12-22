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
  /** Хто з них поставив печатку «Певність» */
  sure: string[];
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
  question: { text: string; category: string } | null;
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
  id: "liar" | "detective" | "gullible";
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
  /** Вибір було зроблено з печаткою «Певність» */
  sure: boolean;
  /** Скількох гравців обдурила його брехня */
  fooledCount: number;
}

export interface BluffPrivate {
  myLie: string | null;
  /** Варіант, який гравець не може обрати (його власна брехня) */
  myOptionId: string | null;
  myChoice: string | null;
  /** Скільки печаток «Певність» лишилось і чи поставлено на цей вибір */
  sureLeft: number;
  sure: boolean;
  error: string | null;
  result: BluffPersonalResult | null;
}

export type BluffAction = { type: "lie"; text: string } | { type: "choose"; optionId: string; sure?: boolean };

export const BLUFF_LIE_MAX = 40;
/** «Певність»: правда — подвійні бали, брехня — штраф × множник (його забирає автор брехні) */
export const BLUFF_SURE_TOKENS = 2;
export const BLUFF_SURE_FINE = 500;
