/** Типи гри «Склади казку», спільні для сервера і клієнта. */

export type TalePhase = "intro" | "roundIntro" | "write" | "read" | "vote" | "result" | "scores" | "final";

/** Початок казки: назва і зачин, з якого все починається */
export interface TaleStart {
  id: string;
  emoji: string;
  title: string;
  opener: string;
}

export interface TaleLineView {
  /** id рядка в межах раунду */
  id: number;
  story: number;
  text: string;
  /** Автор (лише в результатах; рядки гри — null) */
  author: string | null;
  /** Рядок дописала гра (автор не встиг) — за нього не голосують */
  auto: boolean;
  /** Річ, яку хтось підкинув у це речення (лише в результатах) */
  item: { word: string; giver: string; used: boolean } | null;
}

export interface TaleLineResult extends TaleLineView {
  voters: string[];
  points: number;
  best: boolean;
}

export interface TaleStoryView {
  index: number;
  emoji: string;
  title: string;
  opener: string;
  /** Рядки казки (порожньо, поки пишуть) */
  lines: TaleLineView[];
}

export interface TaleAward {
  id: "votes" | "best" | "long";
  emoji: string;
  title: string;
  playerId: string;
  text: string;
}

export interface TalePublic {
  phase: TalePhase;
  round: number;
  totalRounds: number;
  multiplier: number;
  timer: { endsAt: number; duration: number } | null;
  serverNow: number;
  /** Хід (з 0) і скільки всього речень дописують у кожну казку */
  turn: number;
  totalTurns: number;
  stories: TaleStoryView[];
  /** Яку казку зараз читає ведучий */
  readIndex: number;
  /** Коли з'являється рядок поточної казки від початку читання, мс; [0] — назва й зачин */
  lineAt: number[];
  actors: string[];
  done: string[];
  votesEach: number;
  results: TaleLineResult[];
  gained: Record<string, number>;
  awards: TaleAward[];
}

/** Що бачить автор на своєму ході */
export interface TaleTask {
  story: number;
  turn: number;
  totalTurns: number;
  emoji: string;
  title: string;
  /** Єдине, що видно з казки: попереднє речення (або зачин) */
  prev: string;
  prevIsOpener: boolean;
  /** Підказка-поворот: «Раптом…», «Тим часом…» */
  prompt: string;
  last: boolean;
  text: string | null;
  /** Річ, яку підкинули в це речення */
  item: string | null;
}

/** Хто цього ходу не пише (або вже дописав), підкидає річ у наступне речення */
export interface TaleToss {
  emoji: string;
  title: string;
  options: string[];
  picked: string | null;
}

export interface TalePrivate {
  task: TaleTask | null;
  /** Свої рядки — за них не голосують */
  mine: number[];
  myVotes: number[];
  toss: TaleToss | null;
  error: string | null;
}

export type TaleAction = { type: "line"; text: string } | { type: "vote"; id: number } | { type: "toss"; word: string };

export const TALE_LINE_MAX = 140;
/** За голос × множник */
export const TALE_VOTE_POINTS = 400;
/** Найкращому рядку раунду × множник */
export const TALE_BEST_BONUS = 300;
/** За кожне своє речення × множник */
export const TALE_LINE_POINTS = 100;
/** Підкинута річ потрапила в речення: стільки ж і авторові, і тому, хто підкинув. × множник */
export const TALE_ITEM_POINTS = 150;
export const TALE_ITEM_MAX = 18;
