/** Типи гри «Абсурдна інструкція», спільні для сервера і клієнта. */

export type ManualPhase = "intro" | "roundIntro" | "gift" | "write" | "read" | "vote" | "result" | "scores" | "final";

export interface ManualTopic {
  id: string;
  emoji: string;
  /** «Як приготувати борщ» */
  title: string;
}

export interface ManualStepView {
  /** id кроку: номер з 0 */
  index: number;
  text: string;
  author: string | null;
  /** Секретне слово, яке автор мав згадати */
  word: string;
  /** Чи згадано секретне слово */
  used: boolean;
  /** Хто підкинув це слово (null — слово від гри); видно лише в результатах */
  giver: string | null;
  /** Крок дописала гра (автор не встиг) — за нього не голосують */
  auto: boolean;
}

export interface ManualStepResult extends ManualStepView {
  voters: string[];
  points: number;
  best: boolean;
}

export interface ManualAward {
  id: "absurd" | "words" | "best";
  emoji: string;
  title: string;
  playerId: string;
  text: string;
}

export interface ManualPublic {
  phase: ManualPhase;
  round: number;
  totalRounds: number;
  multiplier: number;
  timer: { endsAt: number; duration: number } | null;
  serverNow: number;
  topic: ManualTopic | null;
  /** Скільки кроків в інструкції */
  stepCount: number;
  actors: string[];
  done: string[];
  /** Кроки (фази read, vote, result) */
  steps: ManualStepView[];
  /** Початок кожного кроку від старту читання, мс */
  stepAt: number[];
  votesEach: number;
  results: ManualStepResult[];
  gained: Record<string, number>;
  awards: ManualAward[];
}

export interface ManualSlot {
  index: number;
  total: number;
  /** «З чого почати?», «Що далі?», «Фінальний штрих» */
  label: string;
  word: string;
  /** Слово підкинув хтось із компанії */
  gifted: boolean;
  text: string | null;
}

/** Раунди зі «свинею»: обери слово, з яким мучитиметься інший гравець */
export interface ManualGift {
  to: string;
  options: string[];
  picked: string | null;
}

export interface ManualPrivate {
  slots: ManualSlot[];
  /** Свої кроки — за них не голосують */
  mine: number[];
  myVotes: number[];
  gift: ManualGift | null;
  error: string | null;
}

export type ManualAction = { type: "step"; index: number; text: string } | { type: "vote"; index: number } | { type: "gift"; word: string };

export const MANUAL_STEP_MAX = 90;
/** За голос × множник */
export const MANUAL_VOTE_POINTS = 400;
/** Найабсурднішому кроку раунду × множник */
export const MANUAL_BEST_BONUS = 300;
/** За згадане секретне слово × множник */
export const MANUAL_WORD_BONUS = 100;
/** Підкинуте слово вплетено — авторові; не вплетено — тому, хто підкинув. × множник */
export const MANUAL_GIFT_BONUS = 200;
/** Найдовше власне слово-«свиня» */
export const MANUAL_GIFT_MAX = 18;
