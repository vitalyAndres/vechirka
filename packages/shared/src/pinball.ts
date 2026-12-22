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
  /** Рогатка біля стінки */
  kicker: 5,
  /** Цеглина замку */
  brick: 40,
  /** Усі цеглини розбито */
  wall: 400,
  /** Чорна діра проковтнула й виплюнула кульку */
  hole: 150,
  /** Портал */
  portal: 30,
  /** Підібраний бустер */
  power: 50,
  /** Усі вогники засвічено */
  bank: 250,
  /** Останній, хто лишився з життями (режим «Кожен за себе») */
  survivor: 300,
  /** Виконана місія (і ще кулька команді або життя гравцеві, якщо бракує) */
  mission: 300,
};

// ---------- Місії ----------

export type PbMissionKind = "bumper" | "target" | "power" | "hole" | "brick" | "portal";
/** goal — скільки разів: команді й одному гравцеві */
export const PB_MISSIONS: Record<PbMissionKind, { emoji: string; title: string; goal: [number, number] }> = {
  bumper: { emoji: "🔟", title: "Влучай у бампери", goal: [14, 7] },
  target: { emoji: "⭐", title: "Засвічуй вогники", goal: [4, 2] },
  power: { emoji: "🎁", title: "Лови бустери", goal: [2, 1] },
  hole: { emoji: "🕳️", title: "Нагодуй чорну діру", goal: [2, 1] },
  brick: { emoji: "🧱", title: "Ламай мур", goal: [6, 3] },
  portal: { emoji: "🌀", title: "Пірнай у портали", goal: [4, 2] },
};

export interface PbMission {
  id: number;
  kind: PbMissionKind;
  goal: number;
  until: number;
  /** «Разом» — спільний лічильник під ключем team; «Кожен за себе» — у кожного свій */
  progress: Record<string, number>;
}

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

// ---------- Арени ----------

export type PbArenaId = "circus" | "space" | "castle" | "portals";

export const PB_ARENAS: Record<PbArenaId, { emoji: string; title: string; text: string; bg: [string, string]; wall: string }> = {
  circus: {
    emoji: "🎪",
    title: "Неоновий цирк",
    text: "Класика: бампери, вогники під стелею й рогатки біля стінок.",
    bg: ["#2b1d52", "#1b1035"],
    wall: "#e6d5ff",
  },
  space: {
    emoji: "🪐",
    title: "Відкритий космос",
    text: "Посередині — чорна діра: затягує кульку й виплюває з джекпотом. Навколо кружляють планети-бампери, а гравітація слабша.",
    bg: ["#0b1a3a", "#050816"],
    wall: "#91d5ff",
  },
  castle: {
    emoji: "🏰",
    title: "Облога замку",
    text: "Вогники сховані за мурами. Розбийте цеглини — і за всю стіну буде великий бонус. Знизу — таємний хід нагору.",
    bg: ["#3a2214", "#1a0f0a"],
    wall: "#ffd591",
  },
  portals: {
    emoji: "🌀",
    title: "Лабіринт порталів",
    text: "Дві пари порталів перекидають кульку через усе поле, а бампери їздять туди-сюди.",
    bg: ["#132f2a", "#071512"],
    wall: "#87e8de",
  },
};

// ---------- Бустери ----------

export type PbPowerId = "multi" | "shield" | "big" | "slow" | "fire" | "double" | "swap";

export const PB_POWERS: Record<PbPowerId, { emoji: string; title: string; text: string; seconds: number; versusOnly?: boolean }> = {
  multi: { emoji: "⚪", title: "Мультибол", text: "ще дві кульки на полі", seconds: 0 },
  shield: { emoji: "🛡️", title: "Щит", text: "під фліперами пружина — кулька не впаде", seconds: 12 },
  big: { emoji: "🦾", title: "Великі фліпери", text: "фліпери довші", seconds: 15 },
  slow: { emoji: "🐢", title: "Сповільнення", text: "усе поле повільніше", seconds: 7 },
  fire: { emoji: "🔥", title: "Вогняна кулька", text: "кулька дає втричі більше очок", seconds: 10 },
  double: { emoji: "💰", title: "Подвійні очки", text: "усі очки ×2", seconds: 15 },
  swap: { emoji: "🙃", title: "Плутанина", text: "у суперників переплутано кнопки", seconds: 8, versusOnly: true },
};

/** Бустер діє: на сектор (null — на всіх) до моменту until (час сервера, мс) */
export interface PbEffect {
  kind: PbPowerId;
  sector: number | null;
  until: number;
}

/** Трусонути стіл: перезарядка, мс; натиснув раніше — TILT і фліпери блокуються */
export const PB_NUDGE = { cooldown: 6000, tilt: 2500 };

/** Відрізок стіни: x1, y1, x2, y2 */
export type PbSeg = [number, number, number, number];
/** Коло: x, y, радіус */
export type PbCircle = [number, number, number];
/** Фліпер: x осі, y осі, напрям (1 — лівий, -1 — правий), сектор */
export type PbFlipper = [number, number, number, number];
/** Рухомий бампер: центр руху x, y, радіус, розмах ax, ay, кутова швидкість, фаза. Положення: x + ax·sin(θ), y + ay·cos(θ) */
export type PbMover = [number, number, number, number, number, number, number];
/** Цеглина: x, y, ширина, висота (лівий верхній кут) */
export type PbBrick = [number, number, number, number];
/** Пара порталів: x1, y1, x2, y2 (кулька влітає в будь-який і вилітає з другого) */
export type PbPortal = [number, number, number, number];

/** Особливості арени, що доповнюють базовий стіл */
export interface PbExtras {
  kickers: PbSeg[];
  movers: PbMover[];
  bricks: PbBrick[];
  portals: PbPortal[];
  /** Чорна діра: x, y, радіус притягання */
  hole: PbCircle | null;
  gravity: number;
}

export const PB_PORTAL_R = 26;
export const PB_PICKUP_R = 24;

export interface PbNote {
  id: number;
  /** ghost — кульку проковтнув Злий дух у секторі гравця, що вибув */
  kind: "drain" | "save" | "bank" | "multiball" | "out" | "launch" | "ghost" | "power" | "wall" | "hole" | "tilt" | "mission" | "missionDone" | "frenzy";
  /** Для місій — яка саме й чи дала кульку / життя */
  mission?: PbMissionKind;
  extra?: boolean;
  /** Для power — який бустер */
  power?: PbPowerId;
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
  arena: PbArenaId;
  extras: PbExtras;
  /** Бустери, що зараз діють */
  effects: PbEffect[];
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
  mission: PbMission | null;
  /** Шалений фінал: очки ×2 */
  frenzy: boolean;
  /** Останні події для стрічки на ТВ */
  notes: PbNote[];
  result: { winner: string | null; team: number } | null;
  awards: PbAward[];
}

export interface PbPrivate {
  sector: number;
  /** Коли можна знову трусонути стіл і до коли триває TILT (час сервера, мс) */
  nudgeAt: number;
  tiltUntil: number;
  mode: PbMode | null;
  lives: number;
  out: boolean;
  vote: PbMode | null;
}

export type PbAction = { t: "flip"; side: "l" | "r"; on: boolean } | { t: "vote"; mode: PbMode } | { t: "nudge" };

/**
 * Кадр для ТВ (30 разів на секунду):
 * t — час від початку гри, мс; b — кульки [x, y, вогняна 0/1]; f — кути фліперів ×100;
 * l — засвічені цілі (бітова маска); e — події [тип, x, y];
 * m — рухомі бампери [x, y]; k — цілі цеглини (бітова маска); u — бустери на полі [x, y, номер у PB_POWER_LIST];
 * s — довжина фліперів ×100 від звичайної (якщо не всі звичайні).
 */
export interface PbFrame {
  t: number;
  b: number[][];
  f: number[];
  l: number;
  e: number[][];
  m?: number[][];
  k?: number;
  u?: number[][];
  s?: number[];
}

export const PB_POWER_LIST = Object.keys(PB_POWERS) as PbPowerId[];

export const PB_EVENT = {
  bumper: 1,
  target: 2,
  flip: 3,
  drain: 4,
  launch: 5,
  bank: 6,
  save: 7,
  gate: 8,
  kicker: 9,
  brick: 10,
  portal: 11,
  hole: 12,
  spit: 13,
  power: 14,
  nudge: 15,
  shield: 16,
} as const;
