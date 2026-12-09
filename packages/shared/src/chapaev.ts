/**
 * «Чапаєв»: клацни шашкою — збий чужі з дошки.
 * Двоє — дуель (по 4 шашки); від трьох — усі проти всіх (по 2–3 шашки по колу).
 * Фізика рахується на сервері одразу на весь удар; ТВ програє траєкторію.
 */

/** Дошка 8×8 у умовних одиницях */
export const BOARD = {
  size: 1000,
  cells: 8,
  discR: 40,
  /** Найбільша швидкість удару, од/с */
  maxSpeed: 2000,
  /** Тертя: сповільнення, од/с² (повний удар проїжджає ~1,5 дошки) */
  friction: 1300,
} as const;

/** Кольори гравців (індекс — порядок за столом) */
export const CHAPAEV_COLORS = ["#ff4d4f", "#40a9ff", "#ffc53d", "#73d13d", "#b37feb", "#ff85c0", "#36cfc9", "#ff9c3d"] as const;

export type ChapaevPhase = "intro" | "roundIntro" | "aim" | "rolling" | "result" | "roundEnd" | "final";

export interface ChapaevDisc {
  /** Індекс у масиві — постійний упродовж раунду */
  id: number;
  owner: string;
  x: number;
  y: number;
  alive: boolean;
}

export interface ChapaevSeat {
  id: string;
  /** Індекс кольору */
  color: number;
  /** Напрям від центру дошки до «дому» гравця, радіани (екран: y донизу) */
  home: number;
  /** Скільки шашок лишилось */
  discs: number;
  /** Місце у раунді (1 — переміг), null — ще грає */
  place: number | null;
}

export interface ChapaevRoundView {
  number: number;
  total: number;
  /** duo — двоє до двох перемог; ffa — усі проти всіх */
  mode: "duo" | "ffa";
  /** Скільки ударів лишилось до кінця раунду */
  shotsLeft: number;
}

export interface ChapaevAim {
  disc: number;
  /** Напрям удару (одиничний вектор у координатах дошки) */
  dx: number;
  dy: number;
  /** 0…1 */
  power: number;
}

export interface ChapaevShotResult {
  by: string;
  disc: number;
  /** Скільки чужих шашок збито */
  knocked: number;
  /** Скільки своїх упало */
  lost: number;
  /** Чи б'є гравець ще раз */
  again: boolean;
  /** Хто вибув цим ударом */
  eliminated: string[];
  points: number;
}

export interface ChapaevStats {
  knocked: number;
  lost: number;
  /** Найбільше збитих за один удар */
  bestShot: number;
  roundWins: number;
}

export interface ChapaevAward {
  id: string;
  emoji: string;
  title: string;
  playerId: string;
  text: string;
}

export interface ChapaevPublic {
  phase: ChapaevPhase;
  serverNow: number;
  timer: { endsAt: number; duration: number } | null;
  round: ChapaevRoundView | null;
  seats: ChapaevSeat[];
  discs: ChapaevDisc[];
  /** Чий удар */
  turn: string | null;
  /** Номер удару в грі — ключ для траєкторії */
  shot: number;
  /** Приціл гравця, що б'є (для ТВ) */
  aim: ChapaevAim | null;
  last: ChapaevShotResult | null;
  roundWinner: string | null;
  /** Раунд скінчився, бо вичерпались удари */
  roundByShots: boolean;
  wins: Record<string, number>;
  stats: Record<string, ChapaevStats>;
  awards: ChapaevAward[];
}

export type ChapaevAction =
  | { t: "aim"; disc: number; dx: number; dy: number; power: number }
  | { t: "shoot"; disc: number; dx: number; dy: number; power: number };

/**
 * Траєкторія удару (сервер → ТВ). frames[i] = [x0, y0, x1, y1, …] для всіх шашок раунду, крок step мс.
 * out[d] — кадр, на якому шашка d злетіла з дошки (або -1). hits — [кадр, сила 0…1] зіткнень.
 */
export interface ChapaevTrack {
  shot: number;
  step: number;
  frames: number[][];
  out: number[];
  hits: [number, number][];
}

export const CHAPAEV_POINTS = {
  knock: 100,
  roundWin: 400,
  /** Друге місце у раунді «усі проти всіх» */
  second: 150,
} as const;
