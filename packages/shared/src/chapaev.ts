/**
 * «Чапаєв»: клацни шашкою — збий чужі з дошки.
 * Двоє — дуель (по 8 шашок); від трьох — усі проти всіх (по 3–5 шашок по колу).
 * Б'ють строго по черзі: один удар — і хід переходить. Іноді трапляються фішечки й підлянки.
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

/** Рамка дошки на канвасі, в одиницях дошки */
export const BOARD_PAD = 46;

/** Кольори гравців (індекс — порядок за столом) */
export const CHAPAEV_COLORS = ["#ff4d4f", "#40a9ff", "#ffc53d", "#73d13d", "#b37feb", "#ff85c0", "#36cfc9", "#ff9c3d"] as const;

export type ChapaevPhase = "intro" | "roundIntro" | "twist" | "aim" | "volley" | "rolling" | "result" | "roundEnd" | "final";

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
  /** Фішечка чи підлянка, що діяла на цей удар */
  twist: ChapaevTwistKind | null;
  /** Хто вибув цим ударом */
  eliminated: string[];
  points: number;
  /** «Залп»: підсумок кожного (null — звичайний удар) */
  volley: { id: string; knocked: number; lost: number; points: number }[] | null;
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
  /** Цей удар — «Друге дихання»: гравець відстає і б'є ще раз поспіль */
  bonus: boolean;
  /** Номер удару в грі — ключ для траєкторії */
  shot: number;
  /** «Залп»: хто вже зарядив (null — звичайний хід) */
  volley: string[] | null;
  /** Приціл гравця, що б'є (для ТВ) */
  aim: ChapaevAim | null;
  last: ChapaevShotResult | null;
  /** Фішечка чи підлянка на поточний удар */
  twist: ChapaevTwist | null;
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
  /** «Бомба»: [кадр, x, y] вибуху */
  boom?: [number, number, number];
}

/** «Друге дихання»: на скільки шашок треба відставати від лідера, щоб бити ще раз */
export const CHAPAEV_COMEBACK_GAP = 2;

/** «Залп»: через скільки повних кіл (у дуелі — ударів) усі б'ють одночасно */
export const CHAPAEV_VOLLEY = { laps: 2, duoShots: 8 } as const;

export const CHAPAEV_POINTS = {
  knock: 100,
  /** Ставка залу: скільки шашок зіб'є удар */
  bet: 75,
  roundWin: 400,
  /** Друге місце у раунді «усі проти всіх» */
  second: 150,
} as const;

export type ChapaevTwistKind = "ice" | "wind" | "bomb" | "golden" | "mirror" | "weak" | "target";

/**
 * Фішечки (на користь тому, хто б'є) і підлянки (проти нього).
 * Діють лише на один удар; оголошуються перед ним.
 */
export const CHAPAEV_TWISTS: Record<ChapaevTwistKind, { emoji: string; title: string; text: string; sneaky: boolean }> = {
  ice: { emoji: "🧊", title: "Ожеледиця", text: "Дошку залило льодом: шашки ковзають удвічі далі. Обережно з силою!", sneaky: true },
  wind: { emoji: "🌬️", title: "Протяг", text: "Хтось відчинив вікно: вітер зносить шашки в бік стрілки.", sneaky: true },
  bomb: { emoji: "💣", title: "Бомба", text: "Шашка вибухне від першого ж зіткнення й розкидає всіх навколо!", sneaky: false },
  golden: { emoji: "💰", title: "Золотий удар", text: "Кожна збита цим ударом шашка — втричі дорожча!", sneaky: false },
  mirror: { emoji: "🙃", title: "Задом наперед", text: "Шашка полетить у протилежний бік: тягни до цілі, а не від неї!", sneaky: true },
  weak: { emoji: "🐌", title: "Ватні руки", text: "Цей удар — не сильніше ніж на половину.", sneaky: true },
  target: { emoji: "🎯", title: "Мішень", text: "Шашку лідера виставлено в центр дошки. Цілься!", sneaky: false },
};

export interface ChapaevTwist {
  kind: ChapaevTwistKind;
  /** Для кого (той, хто б'є) */
  player: string;
  /** «Мішень»: чию шашку виставили в центр */
  victim?: string;
  /** «Протяг»: напрям вітру, одиничний вектор */
  wind?: { x: number; y: number };
}

/** Параметри фішечок для фізики */
export const CHAPAEV_TWIST_FX = {
  /** Множник тертя на льоду */
  ice: 0.45,
  /** Прискорення вітру, од/с² */
  wind: 650,
  /** Радіус і сила вибуху бомби */
  blastR: 300,
  blastV: 1700,
  /** Найбільша сила при «Ватних руках» */
  weak: 0.5,
  golden: 3,
} as const;
