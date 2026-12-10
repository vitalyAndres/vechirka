/**
 * «Міні-гольф»: усі б'ють одночасно. Кожен цілиться на телефоні (рогатка), а коли удари зроблено —
 * сервер рахує всі м'ячі разом (вони штовхають один одного), ТВ програє траєкторії.
 * Хто менше ударів — більше балів. Іноді трапляються фішечки й підлянки.
 */

export const GOLF = {
  /** Поле в умовних одиницях */
  width: 1600,
  height: 1000,
  ballR: 18,
  holeR: 30,
  /** Найбільша швидкість удару, од/с */
  maxSpeed: 1500,
  /** Тертя на траві / в піску, од/с² */
  friction: 420,
  sandFriction: 1700,
  /** Пружність стін і бамперів */
  wallBounce: 0.72,
  bumperBounce: 1.05,
  /** М'яч падає в лунку, якщо котиться не швидше */
  captureSpeed: 620,
  portalR: 32,
  /** Скільки ударів на лунку; хто не влучив — отримує maxStrokes + 1 */
  maxStrokes: 6,
} as const;

/** Кольори м'ячів (порядок гравців) */
export const GOLF_COLORS = ["#ff4d4f", "#40a9ff", "#ffc53d", "#73d13d", "#b37feb", "#ff85c0", "#36cfc9", "#ff9c3d"] as const;

export type Pt = [number, number];

export interface GolfCourse {
  id: string;
  name: string;
  par: number;
  tee: Pt;
  hole: Pt;
  /** Межа поля (за годинниковою стрілкою чи ні — не важливо); стіни вздовж ребер */
  shape: Pt[];
  /** Внутрішні стінки [x1, y1, x2, y2] */
  walls?: [number, number, number, number][];
  bumpers?: { x: number; y: number; r: number }[];
  sand?: Pt[][];
  water?: Pt[][];
  /** Схил: прискорення (ax, ay) у межах багатокутника */
  slopes?: { poly: Pt[]; ax: number; ay: number }[];
  /** Пари порталів: м'яч, що влетів в a, вилітає з b (і навпаки) */
  portals?: { a: Pt; b: Pt }[];
}

const rect = (x1: number, y1: number, x2: number, y2: number): Pt[] => [
  [x1, y1],
  [x2, y1],
  [x2, y2],
  [x1, y2],
];

/** Лунки гри — по черзі. Остання — фінальна (бали ×2). */
export const GOLF_COURSES: GolfCourse[] = [
  {
    id: "warmup",
    name: "Розминка",
    par: 2,
    tee: [260, 500],
    hole: [1340, 500],
    shape: rect(100, 240, 1500, 760),
    bumpers: [
      { x: 760, y: 380, r: 42 },
      { x: 760, y: 620, r: 42 },
      { x: 1060, y: 500, r: 36 },
    ],
  },
  {
    id: "corner",
    name: "Кутик",
    par: 3,
    tee: [300, 260],
    hole: [1340, 730],
    shape: [
      [100, 100],
      [520, 100],
      [520, 560],
      [1500, 560],
      [1500, 900],
      [100, 900],
    ],
    bumpers: [
      { x: 760, y: 730, r: 40 },
      { x: 1060, y: 640, r: 32 },
      { x: 1060, y: 820, r: 32 },
    ],
    sand: [
      [
        [1220, 840],
        [1500, 840],
        [1500, 900],
        [1220, 900],
      ],
    ],
  },
  {
    id: "beach",
    name: "Пляж",
    par: 3,
    tee: [230, 500],
    hole: [1380, 500],
    shape: rect(100, 150, 1500, 850),
    sand: [rect(560, 150, 860, 400), rect(560, 600, 860, 850)],
    water: [rect(1060, 390, 1220, 610)],
    bumpers: [{ x: 1300, y: 330, r: 30 }],
  },
  {
    id: "portals",
    name: "Портали",
    par: 2,
    tee: [260, 500],
    hole: [1350, 500],
    shape: rect(100, 150, 1500, 850),
    walls: [[800, 150, 800, 850]],
    portals: [
      { a: [640, 290], b: [960, 710] },
      { a: [640, 710], b: [960, 290] },
    ],
    bumpers: [{ x: 1150, y: 500, r: 34 }],
  },
  {
    id: "hills",
    name: "Пагорби",
    par: 3,
    tee: [230, 500],
    hole: [1380, 330],
    shape: rect(100, 180, 1500, 820),
    slopes: [
      { poly: rect(440, 180, 740, 820), ax: 0, ay: 330 },
      { poly: rect(900, 180, 1200, 820), ax: 0, ay: -330 },
    ],
    walls: [[1260, 520, 1500, 520]],
    bumpers: [{ x: 820, y: 500, r: 36 }],
  },
  {
    id: "island",
    name: "Острів",
    par: 3,
    tee: [250, 500],
    hole: [1200, 500],
    shape: rect(100, 100, 1500, 900),
    water: [rect(860, 100, 960, 395), rect(860, 605, 960, 900), rect(960, 100, 1500, 220), rect(960, 780, 1500, 900)],
    bumpers: [
      { x: 600, y: 500, r: 46 },
      { x: 1340, y: 420, r: 28 },
      { x: 1340, y: 580, r: 28 },
    ],
  },
];

export type GolfPhase = "intro" | "holeIntro" | "twist" | "aim" | "rolling" | "result" | "holeEnd" | "final";

export interface GolfBall {
  /** Гравець */
  id: string;
  color: number;
  x: number;
  y: number;
  holed: boolean;
  /** Удари на цій лунці (зі штрафами) */
  strokes: number;
  /** Вибув з лунки: влучив або вичерпав удари */
  done: boolean;
  /** Удар у цьому раунді зроблено */
  shot: boolean;
}

export interface GolfAim {
  dx: number;
  dy: number;
  power: number;
}

export interface GolfStrokeResult {
  holed: string[];
  water: string[];
  /** Влучили першим ударом */
  aces: string[];
  /** Хто не встиг ударити */
  skipped: string[];
  /** Вичерпали удари */
  out: string[];
}

export type GolfTwistKind = "ice" | "wind" | "bigHole" | "tinyHole" | "magnet" | "mirror" | "weak" | "swap";

export const GOLF_TWISTS: Record<GolfTwistKind, { emoji: string; title: string; text: string; sneaky: boolean; personal: boolean }> = {
  ice: { emoji: "🧊", title: "Ожеледиця", text: "Поле замерзло: м'ячі ковзають утричі далі. Бийте легенько!", sneaky: true, personal: false },
  wind: { emoji: "🌬️", title: "Протяг", text: "Вітер зносить м'ячі в бік стрілок.", sneaky: true, personal: false },
  bigHole: { emoji: "🕳️", title: "Велика лунка", text: "Лунка стала вдвічі ширшою — саме час влучити!", sneaky: false, personal: false },
  tinyHole: { emoji: "🤏", title: "Наперсток", text: "Лунка зменшилась. Тут потрібна ювелірна точність.", sneaky: true, personal: false },
  magnet: { emoji: "🧲", title: "Магніт", text: "Лунка притягує м'ячі, що котяться поруч.", sneaky: false, personal: false },
  mirror: { emoji: "🙃", title: "Задом наперед", text: "М'яч лідера полетить у протилежний бік: тягни до цілі, а не від неї!", sneaky: true, personal: true },
  weak: { emoji: "🐌", title: "Ватні руки", text: "Лідер б'є не сильніше ніж на половину.", sneaky: true, personal: true },
  swap: { emoji: "🔄", title: "Рокіровка", text: "М'ячі лідера й відстаючого помінялися місцями!", sneaky: true, personal: true },
};

/** Параметри фішечок */
export const GOLF_TWIST_FX = {
  ice: 0.33,
  wind: 260,
  bigHole: 2.1,
  tinyHole: 0.65,
  /** Магніт: радіус і прискорення */
  magnetR: 320,
  magnetA: 900,
  weak: 0.5,
} as const;

export interface GolfTwist {
  kind: GolfTwistKind;
  /** Для особистих: на кого діє */
  player?: string;
  /** «Рокіровка»: з ким помінялися */
  other?: string;
  /** «Протяг»: напрям, одиничний вектор */
  wind?: { x: number; y: number };
}

export interface GolfAward {
  id: string;
  emoji: string;
  title: string;
  playerId: string;
  text: string;
}

export interface GolfPublic {
  phase: GolfPhase;
  serverNow: number;
  timer: { endsAt: number; duration: number } | null;
  hole: { index: number; number: number; total: number; course: string; final: boolean } | null;
  /** Номер удару на лунці */
  stroke: number;
  balls: GolfBall[];
  /** Хто куди цілиться зараз (наживо) */
  aims: Record<string, GolfAim>;
  /** Номер удару в грі — ключ траєкторії */
  shotNo: number;
  last: GolfStrokeResult | null;
  twist: GolfTwist | null;
  /** Удари по лунках: card[id][лунка] */
  card: Record<string, number[]>;
  /** Бали за щойно зіграну лунку */
  holePoints: Record<string, number> | null;
  awards: GolfAward[];
}

export type GolfAction = { t: "aim"; dx: number; dy: number; power: number } | { t: "shoot"; dx: number; dy: number; power: number };

/**
 * Траєкторія удару (сервер → ТВ). frames[i] = [x0, y0, x1, y1, …] для всіх м'ячів, крок step мс.
 * holed[b] / water[b] — кадр, коли м'яч упав у лунку / воду (або -1). hits — [кадр, сила 0…1, 0 — стіна, 1 — м'яч].
 */
export interface GolfTrack {
  shot: number;
  step: number;
  frames: number[][];
  holed: number[];
  water: number[];
  hits: [number, number, number][];
}

export const GOLF_POINTS = {
  /** За лунку: (maxStrokes + 1 − удари) × 100 */
  perStroke: 100,
  ace: 200,
  finalMultiplier: 2,
} as const;

export function golfHolePoints(strokes: number, holed: boolean, final: boolean): number {
  if (!holed) return 0;
  const base = Math.max(0, GOLF.maxStrokes + 1 - strokes) * GOLF_POINTS.perStroke + (strokes === 1 ? GOLF_POINTS.ace : 0);
  return base * (final ? GOLF_POINTS.finalMultiplier : 1);
}

export function pointInPoly(x: number, y: number, poly: Pt[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i];
    const [xj, yj] = poly[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** Стартові місця біля ті: до 8 м'ячів сіткою 2×4 */
export function teeSpots(course: GolfCourse, n: number): Pt[] {
  const out: Pt[] = [];
  for (let i = 0; i < n; i++) {
    const col = i % 2;
    const row = Math.floor(i / 2);
    out.push([course.tee[0] + (col ? 22 : -22), course.tee[1] + (row - 1.5) * 44]);
  }
  return out;
}
