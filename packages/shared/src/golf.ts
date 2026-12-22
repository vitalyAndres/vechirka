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
  /** Множник тертя на льоду */
  iceFriction: 0.3,
  /** Товщина лопаті млина (половина) */
  spinnerT: 10,
  /** Скільки ударів на лунку; хто не влучив — отримує maxStrokes + 1 */
  maxStrokes: 6,
} as const;

/** Кольори м'ячів (порядок гравців) */
export const GOLF_COLORS = ["#ff4d4f", "#40a9ff", "#ffc53d", "#73d13d", "#b37feb", "#ff85c0", "#36cfc9", "#ff9c3d"] as const;

export type Pt = [number, number];

/**
 * Млин: лопаті від центру (arms штук, довжина len), обертаються зі швидкістю speed рад/с.
 * Кут залежить від «годинника лунки» — часу, поки котились м'ячі (під час прицілювання млин стоїть).
 */
export interface GolfSpinner {
  x: number;
  y: number;
  len: number;
  arms: number;
  speed: number;
  phase?: number;
}

export interface GolfCourse {
  id: string;
  name: string;
  par: number;
  /** Складність: 1 — для першої лунки, 2 — середина, 3 — фінальна */
  tier: 1 | 2 | 3;
  /** Коротка підказка до лунки (ТВ і голос) */
  hint?: string;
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
  /** Лід: м'яч ковзає значно далі */
  ice?: Pt[][];
  spinners?: GolfSpinner[];
}

/** Кути лопатей млина в момент t (с) годинника лунки */
export function spinnerAngles(s: GolfSpinner, t: number): number[] {
  const base = (s.phase ?? 0) + s.speed * t;
  return Array.from({ length: s.arms }, (_, k) => base + (k * Math.PI * 2) / s.arms);
}

const rect = (x1: number, y1: number, x2: number, y2: number): Pt[] => [
  [x1, y1],
  [x2, y1],
  [x2, y2],
  [x1, y2],
];

/** Скільки лунок за гру: перша — з tier 1, середні — tier 2, остання (фінальна, бали ×2) — tier 3 */
export const GOLF_HOLES_PER_GAME = 6;

/** Усі лунки. Гра щоразу обирає з них GOLF_HOLES_PER_GAME, віддаючи перевагу ще не зіграним. */
export const GOLF_COURSES: GolfCourse[] = [
  // ---------- tier 1: розминочні ----------
  {
    id: "warmup",
    name: "Розминка",
    par: 2,
    tier: 1,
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
    id: "diamond",
    name: "Ромб",
    par: 2,
    tier: 1,
    hint: "Косі борти — бийте від стінки",
    tee: [400, 500],
    hole: [1200, 500],
    shape: [
      [160, 500],
      [800, 140],
      [1440, 500],
      [800, 860],
    ],
    bumpers: [
      { x: 800, y: 500, r: 50 },
      { x: 800, y: 335, r: 28 },
      { x: 800, y: 665, r: 28 },
    ],
  },
  {
    id: "funnel",
    name: "Воронка",
    par: 2,
    tier: 1,
    hint: "Схили самі підкочують м'яч до лунки",
    tee: [250, 500],
    hole: [1250, 500],
    shape: rect(100, 150, 1500, 850),
    slopes: [
      { poly: rect(980, 150, 1500, 470), ax: 0, ay: 260 },
      { poly: rect(980, 530, 1500, 850), ax: 0, ay: -260 },
      { poly: rect(1330, 150, 1500, 850), ax: -260, ay: 0 },
    ],
    bumpers: [
      { x: 640, y: 330, r: 36 },
      { x: 640, y: 670, r: 36 },
    ],
  },
  // ---------- tier 2: основні ----------
  {
    id: "corner",
    name: "Кутик",
    par: 3,
    tier: 2,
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
    tier: 2,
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
    tier: 2,
    hint: "Стіна посередині — пройти можна лише крізь портал",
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
    tier: 2,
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
    id: "zigzag",
    name: "Змійка",
    par: 3,
    tier: 2,
    hint: "Дві стінки — доведеться петляти",
    tee: [290, 560],
    hole: [1290, 260],
    shape: rect(100, 120, 1500, 880),
    walls: [
      [580, 120, 580, 620],
      [1020, 380, 1020, 880],
    ],
    bumpers: [{ x: 800, y: 760, r: 30 }],
  },
  {
    id: "windmill",
    name: "Млин",
    par: 2,
    tier: 2,
    hint: "Млин крутиться, лише поки котяться м'ячі — ловіть момент",
    tee: [260, 500],
    hole: [1340, 500],
    shape: rect(100, 200, 1500, 800),
    walls: [
      [800, 200, 800, 385],
      [800, 615, 800, 800],
    ],
    spinners: [{ x: 800, y: 500, len: 120, arms: 2, speed: 1.6 }],
  },
  {
    id: "rink",
    name: "Каток",
    par: 3,
    tier: 2,
    hint: "На льоду м'яч ковзає втричі далі, а за лункою — ополонка",
    tee: [240, 500],
    hole: [1260, 500],
    shape: rect(100, 150, 1500, 850),
    ice: [rect(420, 150, 1180, 850)],
    water: [rect(1400, 150, 1500, 850)],
    bumpers: [
      { x: 800, y: 330, r: 36 },
      { x: 800, y: 670, r: 36 },
    ],
  },
  {
    id: "pinball",
    name: "Пінбол",
    par: 2,
    tier: 2,
    hint: "Бампери пружать сильніше за борти",
    tee: [250, 500],
    hole: [1330, 500],
    shape: rect(100, 120, 1500, 880),
    bumpers: [
      { x: 560, y: 320, r: 40 },
      { x: 560, y: 680, r: 40 },
      { x: 800, y: 500, r: 44 },
      { x: 1050, y: 320, r: 40 },
      { x: 1050, y: 680, r: 40 },
      { x: 800, y: 220, r: 28 },
      { x: 800, y: 780, r: 28 },
    ],
  },
  {
    id: "horseshoe",
    name: "Підкова",
    par: 3,
    tier: 2,
    hint: "Лунка зовсім поруч — але навпростець не дістати",
    tee: [300, 240],
    hole: [300, 760],
    shape: [
      [100, 100],
      [1500, 100],
      [1500, 900],
      [100, 900],
      [100, 620],
      [1100, 620],
      [1100, 380],
      [100, 380],
    ],
    bumpers: [{ x: 1300, y: 500, r: 50 }],
  },
  {
    id: "conveyor",
    name: "Конвеєр",
    par: 3,
    tier: 2,
    hint: "Стрічки зносять м'яч — цільтеся з поправкою",
    tee: [250, 500],
    hole: [1340, 500],
    shape: rect(100, 120, 1500, 880),
    slopes: [
      { poly: rect(480, 120, 680, 880), ax: 0, ay: -420 },
      { poly: rect(820, 120, 1020, 880), ax: 0, ay: 420 },
    ],
    bumpers: [{ x: 1180, y: 500, r: 30 }],
  },
  {
    id: "gates",
    name: "Ворота",
    par: 3,
    tier: 2,
    hint: "Два ряди воріт, і щілини в них не навпроти",
    tee: [250, 500],
    hole: [1320, 500],
    shape: rect(100, 100, 1500, 900),
    walls: [
      [600, 100, 600, 300],
      [600, 400, 600, 600],
      [600, 700, 600, 900],
      [1000, 100, 1000, 200],
      [1000, 300, 1000, 700],
      [1000, 800, 1000, 900],
    ],
  },
  {
    id: "desert",
    name: "Пустеля",
    par: 3,
    tier: 2,
    hint: "Пісок гальмує, а кактуси відбивають",
    tee: [250, 500],
    hole: [1320, 500],
    shape: rect(100, 150, 1500, 850),
    sand: [rect(450, 150, 1150, 420), rect(450, 580, 1150, 850), rect(700, 420, 900, 580)],
    bumpers: [
      { x: 620, y: 300, r: 30 },
      { x: 980, y: 700, r: 30 },
      { x: 1250, y: 300, r: 26 },
    ],
  },
  // ---------- tier 3: фінальні ----------
  {
    id: "island",
    name: "Острів",
    par: 3,
    tier: 3,
    hint: "Лунка на острові посеред води",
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
  {
    id: "carousel",
    name: "Карусель",
    par: 3,
    tier: 3,
    hint: "Хрестовина крутиться, поки котяться м'ячі",
    tee: [260, 500],
    hole: [1340, 500],
    shape: rect(100, 100, 1500, 900),
    walls: [
      [800, 100, 800, 290],
      [800, 710, 800, 900],
    ],
    spinners: [{ x: 800, y: 500, len: 190, arms: 4, speed: 1.1, phase: Math.PI / 4 }],
    bumpers: [
      { x: 1150, y: 340, r: 34 },
      { x: 1150, y: 660, r: 34 },
    ],
  },
  {
    id: "frozen",
    name: "Замерзле озеро",
    par: 3,
    tier: 3,
    hint: "Лід, ополонки, а перед лункою — смуга піску",
    tee: [250, 500],
    hole: [1320, 500],
    shape: rect(100, 100, 1500, 900),
    ice: [rect(480, 100, 1120, 900)],
    water: [rect(700, 100, 900, 340), rect(700, 660, 900, 900)],
    sand: [rect(1140, 360, 1210, 640)],
    bumpers: [{ x: 1440, y: 500, r: 30 }],
  },
  {
    id: "maze",
    name: "Лабіринт",
    par: 4,
    tier: 3,
    hint: "Петляйте — або шукайте таємний портал",
    tee: [250, 300],
    hole: [1300, 250],
    shape: rect(100, 100, 1500, 900),
    walls: [
      [420, 100, 420, 640],
      [740, 360, 740, 900],
      [1060, 100, 1060, 640],
    ],
    portals: [{ a: [260, 790], b: [1180, 790] }],
  },
  {
    id: "volcano",
    name: "Вулкан",
    par: 3,
    tier: 3,
    hint: "Лунка на вершині — схили скочують м'яч униз",
    tee: [250, 500],
    hole: [1000, 500],
    shape: rect(100, 100, 1500, 900),
    slopes: [
      { poly: rect(760, 260, 1240, 420), ax: 0, ay: -300 },
      { poly: rect(760, 580, 1240, 740), ax: 0, ay: 300 },
      { poly: rect(760, 420, 920, 580), ax: -300, ay: 0 },
      { poly: rect(1080, 420, 1240, 580), ax: 300, ay: 0 },
    ],
    bumpers: [
      { x: 520, y: 260, r: 30 },
      { x: 520, y: 740, r: 30 },
    ],
  },
  {
    id: "bridge",
    name: "Міст",
    par: 3,
    tier: 3,
    hint: "Вузький міст над водою",
    tee: [250, 500],
    hole: [1300, 500],
    shape: rect(100, 150, 1500, 850),
    water: [rect(550, 150, 1050, 440), rect(550, 560, 1050, 850)],
    bumpers: [{ x: 1420, y: 500, r: 30 }],
  },
];

export const golfCourse = (id: string | undefined): GolfCourse => GOLF_COURSES.find((c) => c.id === id) ?? GOLF_COURSES[0];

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

/** Прийоми: у кожного по одному на гру, вмикаються перед своїм ударом */
export type GolfTrick = "turbo" | "magnet" | "heavy" | "ghost";
export const GOLF_TRICKS: Record<GolfTrick, { emoji: string; title: string; text: string }> = {
  turbo: { emoji: "🚀", title: "Турбо", text: "Удар у півтора раза сильніший" },
  magnet: { emoji: "🧲", title: "Магніт", text: "Лунка тягне твій м'яч здалеку" },
  heavy: { emoji: "🎳", title: "Чавун", text: "Важкий м'яч: розкидає чужі й не збивається з курсу" },
  ghost: { emoji: "👻", title: "Привид", text: "Крізь стінки, бампери, млини й чужі м'ячі" },
};
export const GOLF_TRICK_LIST = Object.keys(GOLF_TRICKS) as GolfTrick[];
export const GOLF_TRICK_FX = { turbo: 1.5, heavyMass: 7, magnetR: 460, magnetA: 900 } as const;
/** Ставка тих, хто вже в лунці: хто влучить цим ударом */
export const GOLF_BET_POINTS = 75;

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
  /** Прийоми цього удару (видно, коли м'ячі вже летять) і що в кого лишилось */
  tricks: Record<string, GolfTrick>;
  tricksLeft: Record<string, GolfTrick[]>;
  /** Номер удару в грі — ключ траєкторії */
  shotNo: number;
  last: GolfStrokeResult | null;
  twist: GolfTwist | null;
  /** Удари по лунках: card[id][лунка] */
  card: Record<string, number[]>;
  /** Бали за щойно зіграну лунку */
  holePoints: Record<string, number> | null;
  awards: GolfAward[];
  /** Годинник лунки (с): скільки котились м'ячі на цій лунці — від нього залежить кут млинів */
  clock: number;
}

export type GolfAction = { t: "aim"; dx: number; dy: number; power: number } | { t: "shoot"; dx: number; dy: number; power: number; trick?: GolfTrick };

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
  /** Годинник лунки (с) на початку удару і скільки секунд симуляції між кадрами — для млинів */
  clock: number;
  frameT: number;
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
