/** «Аерохокей»: двоє грають, решта в черзі «Цар гори». Фізика — на сервері. */

/** Поле в умовних одиницях; ворота — отвори в лівій і правій стінці */
export const RINK = {
  w: 1600,
  h: 900,
  goal: 300,
  puckR: 30,
  paddleR: 56,
} as const;

/** Поле за бортиками на канвасі (ворота-кишені), у координатах поля */
export const RINK_PAD = 70;

export type HockeySide = "left" | "right";

export type HockeyPhase = "intro" | "matchIntro" | "play" | "goal" | "paused" | "matchEnd" | "final";

export interface HockeyMatchView {
  /** 1-based номер матчу і скільки всього */
  number: number;
  total: number;
  left: string;
  right: string;
  score: [number, number];
  /** До скількох голів */
  target: number;
  /** Час вийшов при нічиїй — наступний гол вирішує */
  goldenGoal: boolean;
  /** Скільки матчів поспіль виграв той, хто захищає титул (0 — новий матч новачків) */
  streak: number;
  /** Хто захищає титул ("Цар гори") */
  champion: string | null;
}

export interface HockeyGoalView {
  side: HockeySide;
  /** Хто забив (null — автогол) */
  scorer: string | null;
  /** Хто пропустив */
  against: string;
  own: boolean;
}

export interface HockeyStats {
  goals: number;
  own: number;
  wins: number;
  played: number;
  bestStreak: number;
}

export interface HockeyAward {
  id: string;
  emoji: string;
  title: string;
  playerId: string;
  text: string;
}

export interface HockeyPublic {
  phase: HockeyPhase;
  serverNow: number;
  timer: { endsAt: number; duration: number } | null;
  /** Залишок часу матчу, мс (коли годинник стоїть) */
  clockLeft: number;
  match: HockeyMatchView | null;
  /** Черга: хто гратиме далі (по порядку) */
  queue: string[];
  lastGoal: HockeyGoalView | null;
  /** Переможець щойно завершеного матчу */
  winner: string | null;
  /** Технічна перемога: суперник не повернувся */
  forfeit: boolean;
  /** Пауза: чекаємо на цього гравця */
  waitingFor: string | null;
  stats: Record<string, HockeyStats>;
  awards: HockeyAward[];
}

export interface HockeyPrivate {
  side: HockeySide | null;
  /** Номер у черзі (1 — наступний), 0 — граєш або черги нема */
  queuePos: number;
  /** Лічильник ударів по шайбі — для вібрації */
  hits: number;
}

/**
 * Керування з телефона.
 * pos — точка поля, куди тягнути биту (палець); joy — швидкість −1…1 по осях ТВ (нахил).
 */
export type HockeyAction = { t: "pos"; x: number; y: number } | { t: "joy"; x: number; y: number };

/**
 * Кадр фізики (сервер → ТВ, ~60/с). Масив чисел заради компактності:
 * [t, puckX, puckY, puckVX, puckVY, leftX, leftY, leftVX, leftVY, rightX, rightY, rightVX, rightVY, events]
 * t — мс від початку гри (для плавної інтерполяції на ТВ). Швидкості — одиниць/с.
 * events — бітова маска подій з минулого кадру.
 */
export type HockeyFrame = number[];
export const FRAME = { t: 0, puck: 1, left: 5, right: 9, events: 13 } as const;
export const HOCKEY_EVENT = { hitLeft: 1, hitRight: 2, wall: 4, post: 8 } as const;

export const HOCKEY_GOAL_POINTS = 100;
export const HOCKEY_WIN_POINTS = 400;
export const HOCKEY_STREAK_BONUS = 200;
