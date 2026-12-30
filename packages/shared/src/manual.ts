/** Типи гри «Абсурдна інструкція», спільні для сервера і клієнта. */

/**
 * Три різні розділи:
 * steps — інструкція наосліп, кожен зі словом-«свинею»;
 * faults — «Можливі несправності»: один вигадує біду, інший — ремонт;
 * secret — «Прилад без назви»: опиши звичайну річ мовою інструкцій, решта вгадує.
 */
export type ManualKind = "steps" | "faults" | "secret";

export type ManualPhase =
  | "intro"
  | "roundIntro"
  | "gift"
  | "write"
  | "problem"
  | "solution"
  | "read"
  | "vote"
  | "result"
  | "describe"
  | "guess"
  | "reveal"
  | "scores"
  | "final";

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
  /** Слово, яке автор мав згадати */
  word: string;
  /** Чи згадано слово */
  used: boolean;
  /** Хто підкинув це слово (null — слово від гри); видно лише в результатах */
  giver: string | null;
  /** Крок дописала гра (автор не встиг) — за нього не голосують */
  auto: boolean;
  voters: string[];
  points: number;
  best: boolean;
}

/** Рядок таблиці «Можливі несправності» */
export interface ManualFaultView {
  index: number;
  problem: string;
  solution: string;
  /** Автори — лише в результатах; null — дописала гра */
  problemBy: string | null;
  solutionBy: string | null;
  auto: boolean;
  voters: string[];
  points: number;
  best: boolean;
}

/** Прилад, який зараз відгадують */
export interface ManualSecretView {
  index: number;
  total: number;
  author: string;
  /** Опис дала гра: автор не встиг */
  auto: boolean;
  steps: string[];
  totalSteps: number;
  /** Скільки зараз дають за відгадку */
  worth: number;
  guessed: { playerId: string; points: number }[];
  misses: { id: number; playerId: string; text: string }[];
  /** Відповідь — коли час вийшов */
  answer: string | null;
  authorPoints: number;
}

export interface ManualAward {
  id: "absurd" | "words" | "best" | "guess";
  emoji: string;
  title: string;
  playerId: string;
  text: string;
}

export interface ManualPublic {
  phase: ManualPhase;
  kind: ManualKind;
  plan: ManualKind[];
  round: number;
  totalRounds: number;
  timer: { endsAt: number; duration: number } | null;
  serverNow: number;
  topic: ManualTopic | null;
  /** Скільки кроків в інструкції (або рядків у таблиці несправностей) */
  stepCount: number;
  actors: string[];
  done: string[];
  /** Кроки (фази read, vote, result) */
  steps: ManualStepView[];
  faults: ManualFaultView[];
  /** Читання: початок кожного кроку, мс. У несправностях — по два на рядок: біда й ремонт */
  stepAt: number[];
  secret: ManualSecretView | null;
  votesEach: number;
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

/** Обери слово, з яким мучитиметься інший гравець */
export interface ManualGift {
  to: string;
  options: string[];
  picked: string | null;
}

/** Несправність, над якою працює гравець: біда вигадується, а ремонт пишеться до чужої */
export interface ManualFaultTask {
  index: number;
  problem: string | null;
  text: string | null;
}

export interface ManualSecretTask {
  title: string;
  banned: string[];
  steps: string[] | null;
}

export interface ManualPrivate {
  slots: ManualSlot[];
  faults: ManualFaultTask[];
  secret: ManualSecretTask | null;
  /** Свої рядки — за них не голосують */
  mine: number[];
  myVotes: number[];
  gift: ManualGift | null;
  error: string | null;
}

export type ManualAction =
  | { type: "step"; index: number; text: string }
  | { type: "vote"; index: number }
  | { type: "gift"; word: string }
  | { type: "fault"; index: number; text: string }
  | { type: "describe"; steps: string[] }
  | { type: "guess"; text: string };

export const MANUAL_STEP_MAX = 90;
export const MANUAL_FAULT_MAX = 70;
export const MANUAL_SECRET_MAX = 60;
export const MANUAL_GUESS_MAX = 40;
/** Найдовше власне слово-«свиня» */
export const MANUAL_GIFT_MAX = 18;

export const MANUAL_POINTS = {
  /** За голос за крок і найабсурднішому кроку */
  vote: 300,
  best: 300,
  /** Вплетено слово від гри */
  word: 100,
  /** Підкинуте слово вплетено — авторові; не вплетено — тому, хто підкинув */
  gift: 200,
  /** Несправність: і авторові біди, і авторові ремонту */
  faultVote: 250,
  faultBest: 300,
  /** Прилад без назви: за відгадку після першого, другого, третього кроку */
  guess: [500, 400, 300],
  /** Авторові опису за кожного, хто відгадав */
  secretAuthor: 150,
};
