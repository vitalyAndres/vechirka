import { GOLF_COURSES } from "./golfCourses";
export { GOLF_COURSES };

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
  coinR: 22,
  barrelR: 30,
  /** Вибух: радіус і поштовх */
  boomR: 290,
  boomPush: 1150,
  /** Ящик розлітається від удару, сильнішого за */
  crateBreak: 260,
  buttonR: 34,
  cannonR: 44,
  burrowR: 30,
  boostA: 2600,
  /** Від якої швидкості трамплін підкидає і скільки с летить м'яч на найбільшій */
  rampMin: 320,
  rampAir: 0.62,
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
  /** Оформлення поля (типово — лука) */
  theme?: GolfThemeId;
  /** Особливі правила: без цього — звичайна лунка */
  rule?: GolfRule;
  /** Поле без бортів: з краю падають */
  open?: boolean;
  /** Лунка їздить між hole і holeTo з періодом holePeriod, с */
  holeTo?: Pt;
  holePeriod?: number;
  movers?: GolfMover[];
  /** Трамплін: хто в'їхав у напрямку (dx, dy) досить швидко — летить над перешкодами */
  ramps?: { poly: Pt[]; dx: number; dy: number }[];
  /** Прискорювач: штовхає вздовж (dx, dy) */
  boosts?: { poly: Pt[]; dx: number; dy: number }[];
  /** Ящики (центр і розміри): розлітаються від сильного удару */
  blocks?: { x: number; y: number; w: number; h: number }[];
  /** Порохові бочки: вибухають від удару й розкидають м'ячі */
  barrels?: Pt[];
  /** Планети: тягнуть м'ячі в радіусі R; pit — чорна діра, хто впав — той «у воді» */
  wells?: { x: number; y: number; r: number; R: number; a: number; pit?: boolean }[];
  /** Брама зачинена, доки чийсь м'яч не проїде по кнопці */
  gates?: { button: Pt; wall: [number, number, number, number] }[];
  cannons?: GolfCannon[];
  /** Нори: упав в одну — вилетів з іншої (з якої — залежить від годинника) */
  burrows?: Pt[];
  /** Монети, розкладені на самому полі; v — вартість у монетах */
  coins?: GolfCoin[];
}

/** Рухома перешкода: їздить між a і b; loop — лише від a до b, потім з'являється знову */
export interface GolfMover {
  look: "car" | "truck" | "sheep" | "crab" | "cart" | "ufo" | "mouse";
  r: number;
  a: Pt;
  b: Pt;
  /** с на повний цикл */
  period: number;
  /** Зсув, частка циклу */
  phase?: number;
  loop?: boolean;
}

/** Гармата: ловить м'яч і стріляє туди, куди дивиться дуло; дуло хитається з годинником лунки */
export interface GolfCannon {
  x: number;
  y: number;
  angle: number;
  /** На скільки дуло відхиляється в кожен бік, рад */
  sweep: number;
  period: number;
  /** Швидкість пострілу й дальність польоту */
  speed: number;
  fly: number;
}

export interface GolfCoin {
  x: number;
  y: number;
  v: number;
}

export type GolfThemeId = "meadow" | "beach" | "ice" | "space" | "lava" | "kitchen" | "city" | "farm" | "storage" | "dojo" | "raft";
/** wet — як звемо «воду» цього поля */
export const GOLF_THEMES: Record<GolfThemeId, { wet: string }> = {
  meadow: { wet: "У воді" },
  beach: { wet: "У воді" },
  ice: { wet: "В ополонці" },
  space: { wet: "У безодні" },
  lava: { wet: "У лаві" },
  kitchen: { wet: "У соусі" },
  city: { wet: "У каналі" },
  farm: { wet: "У ставку" },
  storage: { wet: "У мазуті" },
  dojo: { wet: "За краєм" },
  raft: { wet: "У воді" },
};

/** target — ближче до центру мішені; sumo — втриматися на майданчику; coins — назбирати монет */
export type GolfRule = "target" | "sumo" | "coins";
export const GOLF_RULES: Record<GolfRule, { emoji: string; title: string; text: string; strokes: number }> = {
  target: { emoji: "🎯", title: "Мішень", text: "Лунки немає. Три удари — і бали за те, де м'яч зупинився. Чужі можна вибивати!", strokes: 3 },
  sumo: { emoji: "🥋", title: "Сумо", text: "Виштовхуйте чужі м'ячі за край: за кожен — 150. Майданчик щоудару менший!", strokes: 4 },
  coins: { emoji: "🪙", title: "Полювання на монети", text: "Лунки немає. Три удари — і скільки монет зачепили, стільки й ваші.", strokes: 3 },
};
/** Кільця мішені: радіус → бали */
export const GOLF_RINGS: [number, number][] = [
  [70, 400],
  [160, 250],
  [270, 150],
  [400, 75],
];
export const golfRingPoints = (d: number) => GOLF_RINGS.find(([r]) => d <= r)?.[1] ?? 0;
export const GOLF_SUMO = {
  /** За кожен чужий м'яч, що полетів за край після твого поштовху */
  push: 150,
  /** Наскільки слабші удари й цупкіша підлога: інакше майданчик порожніє з першого разу */
  power: 0.58,
  friction: 1.7,
  /** За кожен удар, який м'яч пережив на майданчику */
  stay: 100,
  /** Хто лишився до кінця; і ще — якщо лишився один м'яч */
  last: 300,
  alone: 200,
  /** Наскільки меншає майданчик щоудару */
  shrink: 0.14,
} as const;
/** Бали за одну монету */
export const GOLF_COIN = 50;

/** Де перешкода в момент t годинника лунки */
export function golfMoverAt(m: GolfMover, t: number): { x: number; y: number; vx: number; vy: number } {
  const u = t / m.period + (m.phase ?? 0);
  const dx = m.b[0] - m.a[0];
  const dy = m.b[1] - m.a[1];
  if (m.loop) {
    const k = u - Math.floor(u);
    return { x: m.a[0] + dx * k, y: m.a[1] + dy * k, vx: dx / m.period, vy: dy / m.period };
  }
  const k = 0.5 - 0.5 * Math.cos(u * Math.PI * 2);
  const dk = (Math.PI / m.period) * Math.sin(u * Math.PI * 2);
  return { x: m.a[0] + dx * k, y: m.a[1] + dy * k, vx: dx * dk, vy: dy * dk };
}

/** Де лунка: moved — куди її перенесла підлянка */
export function golfPinAt(c: GolfCourse, t: number, moved?: Pt | null): Pt {
  if (moved) return moved;
  if (!c.holeTo) return c.hole;
  const k = 0.5 - 0.5 * Math.cos((t / (c.holePeriod ?? 5)) * Math.PI * 2);
  return [c.hole[0] + (c.holeTo[0] - c.hole[0]) * k, c.hole[1] + (c.holeTo[1] - c.hole[1]) * k];
}

export const golfCannonAngle = (c: GolfCannon, t: number) => c.angle + c.sweep * Math.sin((t / c.period) * Math.PI * 2);

/** Майданчик, що зменшується: межа поля, стиснута до центру */
export function golfArena(c: GolfCourse, shrink: number): GolfCourse {
  if (shrink === 1) return c;
  const [hx, hy] = c.hole;
  return { ...c, shape: c.shape.map(([x, y]) => [hx + (x - hx) * shrink, hy + (y - hy) * shrink]) };
}

/** Те саме поле у дзеркалі: fx — ліворуч-праворуч, fy — догори-донизу. Ознака лишається в id: "maze~x" */
export function flipGolfCourse(c: GolfCourse, fx: boolean, fy: boolean): GolfCourse {
  if (!fx && !fy) return c;
  const p = ([x, y]: Pt): Pt => [fx ? GOLF.width - x : x, fy ? GOLF.height - y : y];
  const poly = (a: Pt[]) => a.map(p);
  const wall = ([x1, y1, x2, y2]: [number, number, number, number]): [number, number, number, number] => [...p([x1, y1]), ...p([x2, y2])];
  const at = <T extends { x: number; y: number }>(o: T): T => {
    const [x, y] = p([o.x, o.y]);
    return { ...o, x, y };
  };
  const sx = fx ? -1 : 1;
  const sy = fy ? -1 : 1;
  const ang = (a: number) => {
    if (fx) a = Math.PI - a;
    return fy ? -a : a;
  };
  const push = <T extends { poly: Pt[]; dx: number; dy: number }>(o: T): T => ({ ...o, poly: poly(o.poly), dx: o.dx * sx, dy: o.dy * sy });
  return {
    ...c,
    id: `${c.id}~${fx ? "x" : ""}${fy ? "y" : ""}`,
    tee: p(c.tee),
    hole: p(c.hole),
    holeTo: c.holeTo && p(c.holeTo),
    shape: poly(c.shape),
    walls: c.walls?.map(wall),
    bumpers: c.bumpers?.map(at),
    sand: c.sand?.map(poly),
    water: c.water?.map(poly),
    ice: c.ice?.map(poly),
    slopes: c.slopes?.map((s) => ({ poly: poly(s.poly), ax: s.ax * sx, ay: s.ay * sy })),
    portals: c.portals?.map((q) => ({ a: p(q.a), b: p(q.b) })),
    spinners: c.spinners?.map((s) => ({ ...at(s), phase: ang(s.phase ?? 0), speed: s.speed * sx * sy })),
    movers: c.movers?.map((m) => ({ ...m, a: p(m.a), b: p(m.b) })),
    ramps: c.ramps?.map(push),
    boosts: c.boosts?.map(push),
    blocks: c.blocks?.map(at),
    barrels: c.barrels?.map(p),
    wells: c.wells?.map(at),
    gates: c.gates?.map((g) => ({ button: p(g.button), wall: wall(g.wall) })),
    cannons: c.cannons?.map((k) => ({ ...at(k), angle: ang(k.angle), sweep: k.sweep * sx * sy })),
    burrows: c.burrows?.map(p),
    coins: c.coins?.map(at),
  };
}

/** Кути лопатей млина в момент t (с) годинника лунки */
export function spinnerAngles(s: GolfSpinner, t: number): number[] {
  const base = (s.phase ?? 0) + s.speed * t;
  return Array.from({ length: s.arms }, (_, k) => base + (k * Math.PI * 2) / s.arms);
}

/** Скільки лунок за гру: перша — з tier 1, середні — tier 2, остання (фінальна, бали ×2) — tier 3 */
export const GOLF_HOLES_PER_GAME = 6;

const flipped = new Map<string, GolfCourse>();
/** Поле за id; "maze~xy" — віддзеркалене */
export function golfCourse(id: string | undefined): GolfCourse {
  const [base, flip = ""] = (id ?? "").split("~");
  const c = GOLF_COURSES.find((x) => x.id === base) ?? GOLF_COURSES[0];
  if (!flip) return c;
  let f = flipped.get(id!);
  if (!f) flipped.set(id!, (f = flipGolfCourse(c, flip.includes("x"), flip.includes("y"))));
  return f;
}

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
  /** Впав з майданчика («Сумо») — на полі його немає */
  out?: boolean;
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
  /** Впали з майданчика («Сумо») */
  fell: string[];
  /** Хто скількох виштовхнув цим ударом */
  pushes: Record<string, number>;
  /** Монети за цей удар */
  coins: Record<string, number>;
}

/** Прийоми: кожному на гру випадає GOLF_HAND різних, вмикаються перед своїм ударом */
export type GolfTrick = "turbo" | "magnet" | "heavy" | "ghost" | "jump" | "bomb" | "ring";
export const GOLF_HAND = 4;
export const GOLF_TRICKS: Record<GolfTrick, { emoji: string; title: string; text: string }> = {
  turbo: { emoji: "🚀", title: "Турбо", text: "Удар у півтора раза сильніший" },
  magnet: { emoji: "🧲", title: "Магніт", text: "Лунка тягне твій м'яч здалеку" },
  heavy: { emoji: "🎳", title: "Чавун", text: "Важкий м'яч: розкидає чужі" },
  ghost: { emoji: "👻", title: "Привид", text: "Крізь стінки, млини й чужі м'ячі" },
  jump: { emoji: "🦘", title: "Стрибок", text: "М'яч одразу злітає над перешкодами" },
  bomb: { emoji: "💣", title: "Бомба", text: "Вибухне від першого чужого м'яча" },
  ring: { emoji: "🛟", title: "Рятівник", text: "Котиться по воді, доки не зупиниться" },
};
export const GOLF_TRICK_LIST = Object.keys(GOLF_TRICKS) as GolfTrick[];
export const GOLF_TRICK_FX = { turbo: 1.5, heavyMass: 7, magnetR: 460, magnetA: 900 } as const;
/** Ставка тих, хто вже в лунці: хто влучить цим ударом */
export const GOLF_BET_POINTS = 75;

export type GolfTwistKind = "ice" | "wind" | "bigHole" | "tinyHole" | "magnet" | "mirror" | "weak" | "swap" | "bouncy" | "dark" | "shuffle" | "moved";

export const GOLF_TWISTS: Record<GolfTwistKind, { emoji: string; title: string; text: string; sneaky: boolean; personal: boolean }> = {
  ice: { emoji: "🧊", title: "Ожеледиця", text: "Поле замерзло: м'ячі ковзають утричі далі. Бийте легенько!", sneaky: true, personal: false },
  wind: { emoji: "🌬️", title: "Протяг", text: "Вітер зносить м'ячі в бік стрілок.", sneaky: true, personal: false },
  bigHole: { emoji: "🕳️", title: "Велика лунка", text: "Лунка стала вдвічі ширшою — саме час влучити!", sneaky: false, personal: false },
  tinyHole: { emoji: "🤏", title: "Наперсток", text: "Лунка зменшилась. Тут потрібна ювелірна точність.", sneaky: true, personal: false },
  magnet: { emoji: "🧲", title: "Магніт", text: "Лунка притягує м'ячі, що котяться поруч.", sneaky: false, personal: false },
  mirror: { emoji: "🙃", title: "Задом наперед", text: "М'яч лідера полетить у протилежний бік: тягни до цілі, а не від неї!", sneaky: true, personal: true },
  weak: { emoji: "🐌", title: "Ватні руки", text: "Лідер б'є не сильніше ніж на половину.", sneaky: true, personal: true },
  swap: { emoji: "🔄", title: "Рокіровка", text: "М'ячі лідера й відстаючого помінялися місцями!", sneaky: true, personal: true },
  bouncy: { emoji: "🏀", title: "Гумові борти", text: "Стінки відбивають м'яч ще сильніше, ніж він прилетів.", sneaky: false, personal: false },
  dark: { emoji: "🔦", title: "Світло згасло", text: "Видно лише м'ячі. Цільтеся з пам'яті!", sneaky: true, personal: false },
  shuffle: { emoji: "🎰", title: "Перетасовка", text: "Усі м'ячі помінялися місцями. Шукайте свій!", sneaky: true, personal: false },
  moved: { emoji: "🚚", title: "Лунка переїхала", text: "Була там, а тепер тут. Без попередження.", sneaky: true, personal: false },
};
/** Фішечки, що мають сенс і без лунки (особливі раунди) */
export const GOLF_TWISTS_ANYWHERE: GolfTwistKind[] = ["ice", "wind", "mirror", "weak", "bouncy", "dark", "shuffle"];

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
  /** «Гумові борти»: пружність стін */
  bouncy: 1.08,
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
  hole: { index: number; number: number; total: number; course: string; final: boolean; rule: GolfRule | null; /** Ударів на це поле */ limit: number } | null;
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
  mode: GolfMode;
  /** Монети поля */
  coins: GolfCoin[];
  /** Чого на полі вже немає: "k0" — ящик, "b1" — бочка, "g0" — брама (відчинена), "c3" — монета */
  gone: string[];
  /** Куди переїхала лунка (null — на своєму місці) */
  pin: Pt | null;
  /** «Сумо»: який майданчик зараз, частка від повного */
  shrink: number;
  /** Монет зібрано на цьому полі */
  purse: Record<string, number>;
}

export type GolfMode = "mix" | "classic" | "crazy" | "sprint";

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
  /** Події поля за кадрами */
  fx: GolfFx[];
}

/**
 * gone — id зникає з поля (b — хто); boom — вибух у (x, y); fire — постріл гармати; air — м'яч b летить до кадру to.
 */
export interface GolfFx {
  f: number;
  k: "gone" | "boom" | "fire" | "air";
  id?: string;
  b?: number;
  x?: number;
  y?: number;
  to?: number;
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
  // «Сумо»: по колу навколо центру
  if (course.rule === "sumo")
    return Array.from({ length: n }, (_, i) => {
      const a = (i / n) * Math.PI * 2 - Math.PI / 2;
      return [Math.round(course.hole[0] + Math.cos(a) * 225), Math.round(course.hole[1] + Math.sin(a) * 225)];
    });
  for (let i = 0; i < n; i++) {
    const col = i % 2;
    const row = Math.floor(i / 2);
    out.push([course.tee[0] + (col ? 22 : -22), course.tee[1] + (row - 1.5) * 44]);
  }
  return out;
}
