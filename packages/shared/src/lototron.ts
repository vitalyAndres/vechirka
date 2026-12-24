/**
 * «Лототрон»: кульки сиплються крізь ліс кілочків у лунки з балами. Перед кожним залпом усі потай ставлять на поле по деталі
 * й обирають жолоб. Деталі лишаються до кінця партії, тож поле з кожним залпом божевільнішає.
 */

export type LtPhase = "intro" | "roundIntro" | "build" | "reveal" | "drop" | "roundEnd" | "final";
export type LtMode = "five" | "quick" | "mess";
export type LtPartKind = "spring" | "magnet" | "fan" | "portal" | "split" | "paint" | "toll" | "glue" | "dice";
export type LtEventId = "moon" | "rubber" | "quake" | "walk" | "gold" | "rain";
export type LtPocketKind = "points" | "mystery" | "thief";

export const LT = {
  w: 1200,
  h: 800,
  maxPlayers: 8,
  ballR: 15,
  pegR: 8,
  partR: 30,
  /** Верх перегородок між лунками й лінія, за якою кулька вже в лунці */
  wall: 694,
  goal: 742,
  /** Звідки сиплються кульки */
  top: 62,
  pockets: 9,
  slots: 7,
  hand: 3,
  /** Скільки шлагбаум бере з чужої кульки */
  toll: 20,
  /** На скільки чужих кульок вистачає банки фарби за залп */
  paint: 3,
  /** Скільки краде лунка-злодій */
  steal: 60,
  magnet: { r: 180, on: 1.7, off: 1.3 },
  fan: { len: 270, half: 58 },
} as const;

export const LT_COLORS = ["#ef4444", "#3b8cff", "#46c263", "#ffc62b", "#a566f5", "#ff8126", "#1fc8cf", "#ff9ccf"];

export const LT_ROUNDS: Record<LtMode, number> = { five: 5, quick: 3, mess: 4 };
/** Скільки деталей ставить кожен за залп */
export const LT_PICKS: Record<LtMode, number> = { five: 1, quick: 1, mess: 2 };
/** Кульок у кожного за залп */
export const ltBalls = (players: number) => (players <= 2 ? 6 : players <= 4 ? 5 : players <= 6 ? 4 : 3);

export const LT_PARTS: Record<LtPartKind, { title: string; text: string }> = {
  spring: { title: "Пружина", text: "Відбиває кульки щосили" },
  magnet: { title: "Магніт", text: "То тягне все до себе, то відпускає" },
  fan: { title: "Вентилятор", text: "Здуває кульки вбік" },
  portal: { title: "Нора", text: "Викидає з іншої нори або знову згори" },
  split: { title: "Ділильник", text: "Була одна кулька, стало дві" },
  paint: { title: "Фарба", text: "Чужа кулька стає твоєю, до трьох за залп" },
  toll: { title: "Шлагбаум", text: `Чужа кулька платить тобі ${LT.toll}` },
  glue: { title: "Кисіль", text: "Тримає кульку й випльовує куди попало" },
  dice: { title: "Кубик", text: "Множить кульку: ×3, ×2, ×0 або навиворіт" },
};
export const LT_PART_LIST = Object.keys(LT_PARTS) as LtPartKind[];
/** Без хазяїна ці деталі нічого не роблять, тож самі на полі не з'являються */
export const LT_OWNED: LtPartKind[] = ["paint", "toll"];

export const LT_EVENTS: Record<LtEventId, { title: string; text: string }> = {
  moon: { title: "Місячна тяга", text: "Кульки падають, наче їм нікуди поспішати" },
  rubber: { title: "Гумові кілочки", text: "Кульки стрибають удвічі дужче" },
  quake: { title: "Сусід із перфоратором", text: "Автомат трусить, і ніхто тут ні до чого" },
  walk: { title: "Мандрівні лунки", text: "Бали переїжджають, поки кульки летять" },
  gold: { title: "Золота кулька", text: "Перша кулька в кожного рахується втричі" },
  rain: { title: "Злива", text: "У кожного на дві кульки більше" },
};
export const LT_EVENT_LIST = Object.keys(LT_EVENTS) as LtEventId[];

export type LtPt = [x: number, y: number];

/** Місця під деталі: 5 + 6 + 5 */
export const LT_SPOTS: LtPt[] = [
  ...[200, 400, 600, 800, 1000].map((x): LtPt => [x, 264]),
  ...[100, 300, 500, 700, 900, 1100].map((x): LtPt => [x, 396]),
  ...[200, 400, 600, 800, 1000].map((x): LtPt => [x, 528]),
];

/** Кілочки: рядки через 66, парні й непарні зсунуто на пів кроку. На місцях під деталі кілочок стоїть, доки там порожньо */
export const LT_PEGS: LtPt[] = Array.from({ length: 8 }, (_, row) => {
  const y = 132 + row * 66;
  return row % 2 ? Array.from({ length: 12 }, (_, i): LtPt => [50 + i * 100, y]) : Array.from({ length: 11 }, (_, i): LtPt => [100 + i * 100, y]);
}).flat();

export const ltSlotX = (slot: number) => 150 + slot * 150;
export const ltPocketW = LT.w / LT.pockets;
export const ltPocketX = (i: number) => (i + 0.5) * ltPocketW;

export interface LtPart {
  spot: number;
  kind: LtPartKind;
  /** Куди дме вентилятор */
  dir: 1 | -1;
  /** Місце гравця або null — деталь заводська */
  seat: number | null;
}
export interface LtCard {
  id: string;
  kind: LtPartKind;
  dir: 1 | -1;
}
export interface LtPocket {
  id: number;
  kind: LtPocketKind;
  /** null — таємна лунка, яку ще ніхто не відкрив */
  value: number | null;
}

/** Скільки бере кулька з лунки: множник кулькою, золото — ще втричі */
export const ltWorth = (value: number, mult: number, gold: boolean) => value * mult * (gold ? 3 : 1);

// ---------- Обмін ----------

/** Кулька в кадрі: id, x, y, місце власника, множник, золота */
export type LtFrameBall = [id: number, x: number, y: number, seat: number, mult: number, gold: 0 | 1];
/** Подія: що, де, чиє місце (−1 — нічиє), число */
export type LtHit = [type: number, x: number, y: number, seat: number, value: number];
export const LT_HIT = { peg: 1, spring: 2, portal: 3, split: 4, paint: 5, toll: 6, glue: 7, spit: 8, dice: 9, pocket: 10, thief: 11, nudge: 12, quake: 13, ball: 14, drop: 15, mystery: 16 } as const;

export interface LtFrame {
  t: number;
  b: LtFrameBall[];
  e: LtHit[];
  /** Магніти зараз тягнуть */
  m: 0 | 1;
}

export interface LtAward {
  id: string;
  emoji: string;
  title: string;
  playerId: string;
  text: string;
}

export type LtNoteKind = "jackpot" | "hole" | "thief" | "paint" | "dice0" | "dice3" | "flip" | "mystery" | "leader" | "nudge";
export interface LtNote {
  id: number;
  kind: LtNoteKind;
  who: string;
  whom?: string | null;
  value?: number;
}

export interface LtPublic {
  phase: LtPhase;
  serverNow: number;
  timer: { endsAt: number; duration: number } | null;
  mode: LtMode;
  seats: string[];
  round: number;
  totalRounds: number;
  multiplier: number;
  event: LtEventId | null;
  pockets: LtPocket[];
  /** Що стоїть на полі. Під час складання нових деталей тут немає: вони таємні */
  parts: LtPart[];
  /** Щойно поставлені (місця): їх екран показує по черзі */
  fresh: number[];
  /** Двоє в одне місце: чия деталь відлетіла й куди */
  bumped: { seat: number; from: number; to: number | null }[];
  /** Хто звідки сипле; під час складання порожньо */
  slots: Record<string, number>;
  ready: string[];
  /** Бали цього залпу */
  scores: Record<string, number>;
  /** Кульок ще летить */
  left: number;
  /** Хто вже гупнув по автомату */
  nudged: string[];
  notes: LtNote[];
  result: { id: string; place: number; score: number; points: number }[] | null;
  awards: LtAward[];
}

export interface LtPrivate {
  seat: number;
  hand: LtCard[];
  picks: number;
  placed: { card: string; spot: number }[];
  slot: number;
  ready: boolean;
  canNudge: boolean;
  /** Лічильник влучань: для вібрації */
  hits: number;
}

export type LtAction = { t: "put"; card: string; spot: number } | { t: "slot"; slot: number } | { t: "ready" } | { t: "edit" } | { t: "nudge"; dir: 1 | -1 };
