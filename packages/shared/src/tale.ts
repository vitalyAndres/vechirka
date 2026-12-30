/** Типи гри «Склади казку», спільні для сервера і клієнта. */

/**
 * Три різні розділи вечора:
 * blind — кожен бачить лише попереднє речення;
 * ending — кіт забув кінець, усі пишуть свою розв'язку;
 * open — одна казка на всіх, за кожне наступне речення змагаються, і в кожного таємне бажання.
 */
export type TaleKind = "blind" | "ending" | "open";

export type TalePhase = "intro" | "cast" | "roundIntro" | "write" | "read" | "show" | "vote" | "result" | "judge" | "verdict" | "scores" | "final";

/** Початок казки: назва і зачин, з якого все починається */
export interface TaleStart {
  id: string;
  emoji: string;
  title: string;
  opener: string;
}

/** Герой, якого вигадав гравець */
export interface TaleHero {
  name: string;
  secret: string;
}

export interface TaleLineView {
  /** id рядка в межах раунду */
  id: number;
  text: string;
  /** Автор (лише в результатах; рядки гри — null) */
  author: string | null;
  /** Рядок дописала гра (автор не встиг) — за нього не голосують */
  auto: boolean;
  /** Річ, яку хтось підкинув у це речення (лише в результатах) */
  item: { word: string; giver: string; used: boolean } | null;
}

/** Рядок, за який голосують: у «наосліп» — рядки прочитаної казки, далі — варіанти розв'язки чи наступного речення */
export interface TaleCard extends TaleLineView {
  voters: string[];
  points: number;
  best: boolean;
}

export interface TaleBookView {
  index: number;
  title: string;
  opener: string;
  /** Герої від гравців, які трапляться в цій казці */
  heroes: string[];
  /** Рядки казки (порожньо, поки пишуть наосліп) */
  lines: TaleLineView[];
}

export interface TaleGoalView {
  playerId: string;
  text: string;
  /** Хто як розсудив (лише у вердикті) */
  yes: string[];
  no: string[];
  ok: boolean;
}

export interface TaleAward {
  id: "votes" | "best" | "goal" | "item";
  emoji: string;
  title: string;
  playerId: string;
  text: string;
}

export interface TalePublic {
  phase: TalePhase;
  kind: TaleKind;
  /** Розділи вечора по порядку */
  plan: TaleKind[];
  round: number;
  totalRounds: number;
  timer: { endsAt: number; duration: number } | null;
  serverNow: number;
  /** Хід (з 0) і скільки всього речень дописують */
  turn: number;
  totalTurns: number;
  books: TaleBookView[];
  /** Яку казку зараз розгорнуто */
  bookIndex: number;
  /** read: коли з'являється рядок від початку читання, мс; [0] — назва й зачин. show: коли звучить кожна картка */
  lineAt: number[];
  cards: TaleCard[];
  goals: TaleGoalView[];
  actors: string[];
  done: string[];
  votesEach: number;
  gained: Record<string, number>;
  awards: TaleAward[];
}

/** Що бачить автор на своєму ході */
export interface TaleTask {
  kind: TaleKind;
  title: string;
  heroes: string[];
  /** Останнє речення, яке видно з казки (або зачин) */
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
  title: string;
  options: string[];
  picked: string | null;
}

export interface TalePrivate {
  hero: TaleHero | null;
  task: TaleTask | null;
  /** Свої картки — за них не голосують */
  mine: number[];
  myVotes: number[];
  toss: TaleToss | null;
  /** Таємне бажання у спільній казці */
  goal: string | null;
  /** Чи справдились чужі бажання: id гравця → так/ні */
  judged: Record<string, boolean>;
  error: string | null;
}

export type TaleAction =
  | { type: "hero"; name: string; secret: string }
  | { type: "line"; text: string }
  | { type: "vote"; id: number }
  | { type: "toss"; word: string }
  | { type: "judge"; id: string; ok: boolean };

export const TALE_HERO_MAX = 32;
export const TALE_SECRET_MAX = 48;
export const TALE_LINE_MAX = 140;
export const TALE_ITEM_MAX = 18;

export const TALE_POINTS = {
  /** За кожне своє речення */
  line: 100,
  /** Підкинута річ потрапила в речення: і авторові, і тому, хто підкинув */
  item: 150,
  /** За голос */
  vote: { blind: 200, ending: 300, open: 200 } as Record<TaleKind, number>,
  /** Найкращому рядку казки, розв'язці, обраному реченню */
  best: { blind: 200, ending: 400, open: 300 } as Record<TaleKind, number>,
  /** Таємне бажання справдилося */
  goal: 600,
};
