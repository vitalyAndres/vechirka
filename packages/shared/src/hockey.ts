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

/** Бонуси на полі: хто провів крізь бонус шайбу (торкався останнім), той його й бере */
export type HockeyBonus = "big" | "wall" | "ice" | "turbo";
export const HOCKEY_BONUSES: Record<HockeyBonus, { emoji: string; title: string; text: string; color: string; ms: number }> = {
  big: { emoji: "🦍", title: "Велетень", text: "твоя бита вдвічі ширша", color: "#73d13d", ms: 9000 },
  wall: { emoji: "🧱", title: "Мур", text: "твої ворота замуровано", color: "#ffc53d", ms: 6000 },
  ice: { emoji: "🥶", title: "Мороз", text: "суперник ледь ворушиться", color: "#40a9ff", ms: 4500 },
  turbo: { emoji: "🔥", title: "Вогняна шайба", text: "шайба летить як навіжена", color: "#ff7a45", ms: 7000 },
};
export const HOCKEY_BONUS_LIST = Object.keys(HOCKEY_BONUSES) as HockeyBonus[];
export const HOCKEY_BONUS_R = 52;
/** Скільки балів дає підібраний бонус і ставка залу на матч */
export const HOCKEY_BONUS_POINTS = 25;
export const HOCKEY_BET_POINTS = 150;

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
  /** Останній підібраний бонус; n — номер, щоб показати один раз */
  bonus: { n: number; kind: HockeyBonus; by: string } | null;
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
  /** Бонус, що діє на твоєму боці (або мороз суперника на тобі) */
  effects: HockeyBonus[];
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
 * Далі — бонус на полі: [номер у HOCKEY_BONUS_LIST + 1 або 0, x, y] і маска дій HOCKEY_FX.
 */
export type HockeyFrame = number[];
export const FRAME = { t: 0, puck: 1, left: 5, right: 9, events: 13, item: 14, fx: 17 } as const;
/** Ліва й права сторона — сусідні біти */
export const HOCKEY_FX = { bigLeft: 1, bigRight: 2, wallLeft: 4, wallRight: 8, iceLeft: 16, iceRight: 32, turbo: 64 } as const;
export const HOCKEY_EVENT = { hitLeft: 1, hitRight: 2, wall: 4, post: 8, bonus: 16 } as const;

export const HOCKEY_GOAL_POINTS = 100;
export const HOCKEY_WIN_POINTS = 400;
export const HOCKEY_STREAK_BONUS = 200;
