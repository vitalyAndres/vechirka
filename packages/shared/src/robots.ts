/**
 * «Битва роботів»: арена над прірвою, чотири види бойових машин. Виграє той, хто лишився останнім:
 * решту розібрано на болти або перекинуто за борт. Борти ламаються від ударів, а під кінець опускаються самі.
 * Телефон — джойстик, кнопка зброї й ривок. Вибиті керують дроном і скидають гайки на тих, хто ще їздить.
 *
 * Одиниці — метри: x праворуч, y до глядача, z угору. Кут 0 дивиться праворуч.
 */

export type RobPhase = "intro" | "garage" | "round" | "roundEnd" | "final";
export type RobKind = "flip" | "saw" | "fire" | "hammer";
export const ROB_KINDS: RobKind[] = ["flip", "saw", "fire", "hammer"];

export interface RobSpec {
  title: string;
  weapon: string;
  /** Одним реченням, як ним битися */
  text: string;
  /** Що робити з кнопкою */
  how: string;
  hp: number;
  mass: number;
  speed: number;
  turn: number;
  /** Смужки в гаражі, 1…5 */
  bars: { armor: number; speed: number; damage: number };
}

export const ROBOTS: Record<RobKind, RobSpec> = {
  flip: {
    title: "Перевертень",
    weapon: "Пневмоліфт",
    text: "Під'їдь упритул і підкинь. Біля борта — просто за борт, посеред арени — гепне об підлогу",
    how: "Тисни, коли суперник перед носом",
    hp: 236,
    mass: 1,
    speed: 6.3,
    turn: 4.8,
    bars: { armor: 2, speed: 4, damage: 3 },
  },
  saw: {
    title: "Синтез",
    weapon: "Циркулярна пила",
    text: "Розкрути пилу й заїжджай нею в когось. Що швидше крутиться, то дужче рве",
    how: "Тримай, щоб розкрутити",
    hp: 300,
    mass: 1,
    speed: 5.9,
    turn: 4.4,
    bars: { armor: 4, speed: 3, damage: 5 },
  },
  fire: {
    title: "Вампір",
    weapon: "Вогняне дихання",
    text: "Смаж здалеку й тікай. Частину спаленого забирає собі в броню",
    how: "Тримай, щоб дихати вогнем",
    hp: 262,
    mass: 0.92,
    speed: 7.1,
    turn: 5,
    bars: { armor: 3, speed: 5, damage: 4 },
  },
  hammer: {
    title: "Хамер",
    weapon: "Молот",
    text: "Повільний і товстий. Влучив — суперник оглух, лежачого б'є в півтора раза дужче, а борти ламає з двох ударів",
    how: "Тисни трохи наперед: замах триває мить",
    hp: 340,
    mass: 1.25,
    speed: 5.3,
    turn: 4.2,
    bars: { armor: 5, speed: 2, damage: 4 },
  },
};

/** Арена — восьмикутник; за край падають у прірву */
export const ROB_ARENA = { hx: 13, hy: 8, cut: 4.2, r: 0.95, wallH: 0.95, wallHp: 10 } as const;

export interface RobWall {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  /** Нормаль усередину арени */
  nx: number;
  ny: number;
}
/** Борти по колу за годинниковою стрілкою, від лівого краю верхньої сторони */
export const ROB_WALLS: RobWall[] = (() => {
  const { hx, hy, cut } = ROB_ARENA;
  const pts = [
    [-hx + cut, -hy],
    [hx - cut, -hy],
    [hx, -hy + cut],
    [hx, hy - cut],
    [hx - cut, hy],
    [-hx + cut, hy],
    [-hx, hy - cut],
    [-hx, -hy + cut],
  ];
  const parts = [4, 1, 2, 1, 4, 1, 2, 1];
  const out: RobWall[] = [];
  pts.forEach(([x1, y1], i) => {
    const [x2, y2] = pts[(i + 1) % pts.length];
    const len = Math.hypot(x2 - x1, y2 - y1);
    const nx = -(y2 - y1) / len;
    const ny = (x2 - x1) / len;
    for (let k = 0; k < parts[i]; k++) {
      const a = k / parts[i];
      const b = (k + 1) / parts[i];
      out.push({ x1: x1 + (x2 - x1) * a, y1: y1 + (y2 - y1) * a, x2: x1 + (x2 - x1) * b, y2: y1 + (y2 - y1) * b, nx, ny });
    }
  });
  return out;
})();

export const ROB = {
  gravity: 16,
  /** Ривок: поштовх і перезарядка, с */
  dash: 6.2,
  dashCool: 4.5,
  /** Скільки секунд пам'ятаємо, хто вдарив */
  credit: 4,
  /** Лежачи на даху: скільки перевертатися назад; кожне натискання пришвидшує */
  rightTime: 2.2,
  rightTap: 0.25,
  /** Удар у спину, де мотор */
  rear: 1.3,
  /** Пила */
  sawReach: 2.5,
  sawSpin: 1.15,
  /** Вогонь: дальність, пів кута, скільки секунд дихати */
  fireReach: 4.4,
  fireCone: 0.28,
  fireFuel: 2.4,
  /** Молот: замах */
  hammerWind: 0.26,
  hammerReach: 2.7,
  flipReach: 2.3,
  /** Секунда раунду, коли борти починають опускатись, і як часто */
  wallsFrom: 34,
  wallsEvery: 2,
  droneSpeed: 9,
  droneCool: 3.2,
  bombR: 1.6,
} as const;

/** Умови раунду: перший — чиста бійка, далі щоразу щось нове */
export type RobTwist = "grill" | "spring" | "blades" | "oil" | "disc" | "gaps";
export const ROB_TWISTS: Record<RobTwist, { title: string; text: string }> = {
  grill: { title: "Гриль", text: "Решітки спершу червоніють, а тоді дихають полум'ям" },
  spring: { title: "Катапульти", text: "Плити в підлозі підкидають усе, що на них стоїть" },
  blades: { title: "Лісопилка", text: "По рейках їздять дві великі пили. Їм байдуже, хто перед ними" },
  oil: { title: "Розлите мастило", text: "На плямах гальм нема. Керма, власне, теж" },
  disc: { title: "Карусель", text: "Середина арени крутиться й раз у раз міняє бік" },
  gaps: { title: "Половина бортів", text: "Решту забрали на металобрухт. Випасти дуже легко" },
};
export const ROB_TWIST_LIST = Object.keys(ROB_TWISTS) as RobTwist[];

/** Де стоять пастки */
export const ROB_GRILLS = [
  [-7.6, -3.4],
  [7.6, 3.4],
  [-7.6, 3.6],
  [7.6, -3.6],
  [0, 0],
] as const;
export const ROB_SPRINGS = [
  [-8.6, 0],
  [8.6, 0],
  [-3.2, -4.9],
  [3.2, 4.9],
] as const;
export const ROB_GRILL_R = 1.7;
export const ROB_SPRING_R = 1.35;
/** Рейки пилорам: центр, пів ходу; їздять уздовж x */
export const ROB_RAILS = [
  { y: -3.1, half: 8.5 },
  { y: 3.1, half: 8.5 },
] as const;
export const ROB_BLADE_R = 1.05;
export const ROB_OIL = [
  [-6.2, -2.6, 2.1],
  [5.8, -3.8, 1.8],
  [0.4, 1.2, 2.3],
  [-5.4, 4.6, 1.8],
  [7.2, 2.6, 2.1],
] as const;
export const ROB_DISC_R = 4.9;

/** Запчастини: одна після кожного раунду, до кінця гри */
export type RobPart = "armor" | "motor" | "power" | "heavy" | "cooler" | "spikes" | "gyro" | "turbo";
export const ROB_PARTS: Record<RobPart, { title: string; text: string }> = {
  armor: { title: "Лист броні", text: "+35 до міцності" },
  motor: { title: "Мотор із маршрутки", text: "Їде на 10% швидше" },
  power: { title: "Гостріша зброя", text: "Б'є на 12% дужче" },
  heavy: { title: "Бетонне дно", text: "Важче на чверть: гірше літає" },
  cooler: { title: "Кулер із ноутбука", text: "Зброя готова на 15% швидше" },
  spikes: { title: "Шипи", text: "Таран болить удвічі дужче" },
  gyro: { title: "Котячі гени", text: "Падає м'якше й швидко стає на колеса" },
  turbo: { title: "Закис азоту", text: "Ривок заряджається на третину швидше" },
};
export const ROB_PART_LIST = Object.keys(ROB_PARTS) as RobPart[];

export type RobCrate = "repair" | "rage";
export const ROB_CRATES: RobCrate[] = ["repair", "rage"];

/** Кольори машин за порядком учасників */
export const ROB_COLORS = ["#ff4b3e", "#2f8bff", "#ffc21a", "#35c46a", "#b15cff", "#ff8a1f", "#19c8d4", "#ff62ac"];
export const ROB_COLOR_NAMES = ["червоний", "синій", "жовтий", "зелений", "фіолетовий", "помаранчевий", "бірюзовий", "рожевий"];
export const ROB_TEAMS = [
  { title: "Іржа", color: "#ff4b3e" },
  { title: "Хром", color: "#2f8bff" },
];

/** Менше машин на арені не буває: решту добираємо ботами */
export const ROB_MIN = 4;
export const ROB_BOT_NAMES = ["Пилосос Аркадій", "Тостер-Месник", "Баба Шестерня", "Консервна Банка", "Дід Реостат", "Чайник Судного Дня", "Праска Люта", "Холодильник Ігор", "Міксер Без Кришки", "Дриль Сусіда", "Болт Невдахович", "М'ясорубка Люся"];

export type RobHow = RobKind | "fall" | "ram" | "burn" | "trap" | "bomb" | "blast";

export interface RobKo {
  id: number;
  victim: string;
  by: string | null;
  /** Випав за борт (true) чи розібраний на місці */
  out: boolean;
  how: RobHow;
  at: number;
}
export interface RobBot {
  id: string;
  name: string;
}
export interface RobAward {
  id: string;
  emoji: string;
  title: string;
  playerId: string;
  text: string;
}

export interface RobPublic {
  phase: RobPhase;
  serverNow: number;
  timer: { endsAt: number; duration: number } | null;
  round: number;
  rounds: number;
  twist: RobTwist | null;
  live: boolean;
  /** Борти вже опускаються */
  dropping: boolean;
  teams: number[] | null;
  /** Порядок машин у кадрах */
  order: string[];
  kinds: RobKind[];
  parts: RobPart[][];
  bots: RobBot[];
  /** Хто вже готовий у гаражі */
  ready: string[];
  alive: string[];
  kos: RobKo[];
  result: { winners: string[]; team: number | null; gained: Record<string, number> } | null;
  wins: Record<string, number>;
  awards: RobAward[];
}

export interface RobPrivate {
  color: number;
  kind: RobKind;
  /** Запчастини на вибір (лише в гаражі) */
  offer: RobPart[];
  picked: RobPart | null;
  ready: boolean;
  hp: number;
  maxHp: number;
  /** on — їздить, back — лежить на даху, air — летить, gone — вибули (керує дроном) */
  state: "on" | "back" | "air" | "gone";
  /** Зброя: 0…100 — готовність, оберти пили або запас вогню */
  charge: number;
  /** Вогонь скінчився, чекаємо */
  empty: boolean;
  dash: boolean;
  rage: boolean;
  /** Лежачи: скільки до коліс, 0…100 */
  right: number;
  /** Росте від кожного удару, телефон вібрує */
  hits: number;
  /** Росте від кожного влучання */
  landed: number;
}

export type RobAction =
  | { t: "joy"; x: number; y: number }
  | { t: "hold" }
  | { t: "release" }
  | { t: "dash" }
  | { t: "kind"; kind: RobKind }
  | { t: "part"; part: RobPart }
  | { t: "ready" };

/** Прапорці машини в кадрі */
export const ROB_FLAG = { back: 1, air: 2, dead: 4, fire: 8, stun: 16, burn: 32, rage: 64, dash: 128, out: 256, limp: 512, swing: 1024 } as const;
export const ROB_EVENT = { hit: 1, spark: 2, flip: 3, land: 4, slam: 5, boom: 6, wall: 7, wallHit: 8, bomb: 9, pickup: 10, out: 11, spring: 12, bump: 13, dash: 14, drop: 15 } as const;

/**
 * Кадр для ТВ (30 разів на секунду), координати ×100:
 * k — машини: [x, y, z, кут, переворот, вісь перевороту, міцність %, прапорці, зброя 0…100];
 * d — дрони: [номер машини, x, y, готовність 0…100]; b — гайки: [x, y, скільки падати 0…100];
 * c — ящики: [x, y, індекс, висота]; w — борти: по цифрі 0…9; g — пастки: [стан 0 | 1 гріється | 2 діє, 0…100];
 * s — пили на рейках: x; o — кут каруселі; e — події [тип, x, y, z, сила, машина].
 */
export interface RobFrame {
  t: number;
  r: number;
  k: number[][];
  d: number[][];
  b: number[][];
  c: number[][];
  w: string;
  g: number[][];
  s: number[];
  o: number;
  e: number[][];
}

export const ROB_POINTS = {
  /** За кожну відбиту одиницю міцності */
  damage: 0.6,
  ko: 80,
  /** Скинути за борт */
  out: 100,
  win: 150,
  second: 70,
  /** Дрон влучив */
  bomb: 10,
  finalMult: 2,
} as const;
