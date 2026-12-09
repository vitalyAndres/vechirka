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
  /** Скількох гравців обдурила його брехня */
  fooledCount: number;
}

export interface BluffPrivate {
  myLie: string | null;
  /** Варіант, який гравець не може обрати (його власна брехня) */
  myOptionId: string | null;
  myChoice: string | null;
  error: string | null;
  result: BluffPersonalResult | null;
}

export type BluffAction = { type: "lie"; text: string } | { type: "choose"; optionId: string };

export const BLUFF_LIE_MAX = 40;
