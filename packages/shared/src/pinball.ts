/**
 * «Пінбол на двох-чотирьох»: спільне поле на ТВ, знизу — сектор кожного гравця з парою фліперів.
 * Режими: «Разом» (спільні кульки, спільний множник) і «Кожен за себе»
 * (очки за цілі — тому, чий фліпер останнім торкнувся кульки; кулька, що впала у твій сектор, забирає життя).
 */

export type PbPhase = "intro" | "vote" | "play" | "over" | "final";
export type PbMode = "coop" | "versus";

export const PINBALL = {
  w: 1600,
  h: 1000,
  ballR: 12,
  /** Висота осей фліперів */
  flipperY: 880,
  /** Відстань осі фліпера від центру сектора */
  flipperGap: 95,
  flipperLen: 84,
  flipperR: 9,
  /** Кут фліпера (рад): опущений і піднятий */
  flipperRest: 0.52,
  flipperUp: -0.52,
  bumperR: 30,
  targetR: 16,
  gravity: 900,
  maxSpeed: 1600,
  /** Скільки секунд після запуску кулька «застрахована» */
  ballSave: 5,
  /** Скільки кульок одночасно максимум */
  maxBalls: 3,
};

/** Поля навколо столу на канвасі ТВ, в одиницях столу */
export const PB_PAD = 14;

export const PB_POINTS = {
  bumper: 10,
  target: 25,
  /** Усі вогники засвічено */
  bank: 250,
  /** Останній, хто лишився з життями (режим «Кожен за себе») */
  survivor: 300,
};

/** Життя в режимі «Кожен за себе» і кульки команди в режимі «Разом» */
export const PB_LIVES = 3;
export const PB_COOP_BALLS = 3;
export const PB_MAX_MULT = 10;

export const PB_MODES: Record<PbMode, { emoji: string; title: string; text: string }> = {
  coop: {
    emoji: "🤝",
    title: "Разом",
    text: "Спільні 3 кульки. Кожна ціль піднімає спільний множник, а впала кулька скидає його. Тримайте кульку в грі якнайдовше!",
  },
  versus: {
    emoji: "⚔️",
    title: "Кожен за себе",
    text: "Очки за цілі — тому, чий фліпер останнім торкнувся кульки. Кулька впала у твій сектор — мінус життя. Без життів за тебе грає Злий дух 👻.",
  },
};

/** Бот, що грає за гравця, який вибув («Кожен за себе») */
export const PB_GHOST = { name: "Злий дух", emoji: "👻", color: "#b48cff" };

/** Кольори секторів за порядком гравців */
export const PB_COLORS = ["#ff4d4f", "#2f80ff", "#52c41a", "#ffc53d"];

/** Відрізок стіни: x1, y1, x2, y2 */
export type PbSeg = [number, number, number, number];
/** Коло: x, y, радіус */
export type PbCircle = [number, number, number];
/** Фліпер: x осі, y осі, напрям (1 — лівий, -1 — правий), сектор */
export type PbFlipper = [number, number, number, number];

export interface PbNote {
  id: number;
  /** ghost — кульку проковтнув Злий дух у секторі гравця, що вибув */
  kind: "drain" | "save" | "bank" | "multiball" | "out" | "launch" | "ghost";
  /** Чий сектор / хто відзначився */
  who: string | null;
}

export interface PbAward {
  id: string;
  emoji: string;
  title: string;
  playerId: string;
  text: string;
}

export interface PbPublic {
  phase: PbPhase;
  serverNow: number;
  timer: { endsAt: number; duration: number } | null;
  mode: PbMode | null;
  votes: Record<string, PbMode>;
  /** Кулька вже в грі (false — відлік) */
  live: boolean;
  w: number;
  h: number;
  walls: PbSeg[];
  bumpers: PbCircle[];
  targets: PbCircle[];
  flippers: PbFlipper[];
  /** Власник кожного сектора */
  sectors: string[];
  /** Закриті пружиною сектори (гравець офлайн) */
  gates: boolean[];
  /** Сектори, де за гравця, що вибув, грає Злий дух */
  ghosts: boolean[];
  /** «Кожен за себе»: життя */
  lives: Record<string, number>;
  /** «Кожен за себе»: очки цієї гри */
  points: Record<string, number>;
  /** «Разом»: скільки кульок лишилось (разом із тією, що в грі) */
  balls: number;
  team: number;
  mult: number;
  /** Останні події для стрічки на ТВ */
  notes: PbNote[];
  result: { winner: string | null; team: number } | null;
  awards: PbAward[];
}

export interface PbPrivate {
  sector: number;
  mode: PbMode | null;
  lives: number;
  out: boolean;
  vote: PbMode | null;
}

export type PbAction = { t: "flip"; side: "l" | "r"; on: boolean } | { t: "vote"; mode: PbMode };

/**
 * Кадр для ТВ (30 разів на секунду):
 * t — час від початку гри, мс; b — кульки [x, y]; f — кути фліперів ×100;
 * l — засвічені цілі (бітова маска); e — події [тип, x, y].
 */
export interface PbFrame {
  t: number;
  b: number[][];
  f: number[];
  l: number;
  e: number[][];
}

export const PB_EVENT = { bumper: 1, target: 2, flip: 3, drain: 4, launch: 5, bank: 6, save: 7, gate: 8 } as const;
