/**
 * «Чапаєв»: клацни шашкою — збий чужі з дошки.
 * Типово всі цілять водночас і б'ють одним залпом; режим «По черзі» — один удар за хід.
 * «Класика» — як у дворі: проста дошка, однакові шашки, по одному удару за хід, виграв раунд — твій ряд наступає.
 * Щораунду інша дошка, край якої поступово обсипається. Кого вибили, той стріляє з гармати з-за борту.
 * Фізика рахується на сервері одразу на весь залп; ТВ програє траєкторію.
 */

/** Дошка 8×8 у умовних одиницях */
export const BOARD = {
  size: 1000,
  cells: 8,
  discR: 40,
  /** Найбільша швидкість звичайної шашки, од/с */
  maxSpeed: 2000,
  /** Тертя: сповільнення, од/с² (повний удар проїжджає ~1,5 дошки) */
  friction: 1300,
} as const;

/** Поле навколо дошки на канвасі, в одиницях дошки */
export const BOARD_PAD = 60;

/** Кольори гравців (індекс — порядок за столом) */
export const CHAPAEV_COLORS = ["#ff4d4f", "#40a9ff", "#ffc53d", "#73d13d", "#b37feb", "#ff85c0", "#36cfc9", "#ff9c3d"] as const;

export type ChapaevPhase = "intro" | "roundIntro" | "aim" | "rolling" | "result" | "crumble" | "roundEnd" | "final";
/** all — усі водночас; turns — по черзі; classic — дворові правила */
export type ChapaevMode = "all" | "turns" | "classic";

// ---------- Шашки ----------

/** plain — звичайна; rider — кіннота: менша й прудкіша; captain — командир: збити його втричі дорожче */
export type ChapaevDiscKind = "plain" | "rider" | "captain";

export interface ChapaevDisc {
  /** Індекс у масиві — постійний упродовж раунду */
  id: number;
  owner: string;
  x: number;
  y: number;
  alive: boolean;
  kind: ChapaevDiscKind;
  /** Броня: важку шашку складно зрушити, але й летить вона повільніше */
  armor: boolean;
  /** Бомба: вибухне від першого ж зіткнення */
  bomb: boolean;
}

export const CHAPAEV_KINDS: Record<ChapaevDiscKind | "armor" | "bomb", { title: string; text: string }> = {
  plain: { title: "Шашка", text: "Звичайна й надійна" },
  rider: { title: "Кіннота", text: "Легка й найпрудкіша" },
  captain: { title: "Командир", text: "Збити його — втричі дорожче" },
  armor: { title: "Броня", text: "Важка: її не зрушиш" },
  bomb: { title: "Бомба", text: "Вибухне від першого дотику" },
};

type DiscLook = Pick<ChapaevDisc, "kind" | "armor">;
export const discRadius = (d: DiscLook) => (d.kind === "rider" ? 34 : BOARD.discR) + (d.armor ? 4 : 0);
export const discMass = (d: DiscLook) => (d.kind === "rider" ? 0.7 : 1) * (d.armor ? 2.3 : 1);
/** Початкова швидкість за повної сили */
export const discSpeed = (d: DiscLook) => BOARD.maxSpeed * (d.kind === "rider" ? 1.22 : 1) * (d.armor ? 0.85 : 1);

/** Ядро гармати, з якої стріляють вибулі */
export const CHAPAEV_BALL = { r: 28, m: 0.75, speed: BOARD.maxSpeed * 1.1 } as const;

// ---------- Дошки ----------

export type ChapaevArenaId = "yard" | "well" | "rink" | "stumps" | "fort" | "draft" | "carousel" | "cheese";

export interface ChapaevArena {
  id: ChapaevArenaId;
  title: string;
  text: string;
  /** Множник тертя */
  friction: number;
  /** Провалля */
  holes: { x: number; y: number; r: number }[];
  /** Пружні пеньки */
  pegs: { x: number; y: number; r: number }[];
  /** Мури: x1, y1, x2, y2 */
  walls: [number, number, number, number][];
  /** Кучугури: там тертя більше у k разів */
  snow: { x: number; y: number; r: number; k: number }[];
  /** Щоразу новий вітер */
  wind: boolean;
  /** Поворотний круг: радіус */
  spin: number;
}

const arena = (id: ChapaevArenaId, title: string, text: string, more: Partial<ChapaevArena> = {}): ChapaevArena => ({
  id,
  title,
  text,
  friction: 1,
  holes: [],
  pegs: [],
  walls: [],
  snow: [],
  wind: false,
  spin: 0,
  ...more,
});

const C = BOARD.size / 2;

export const CHAPAEV_ARENAS: ChapaevArena[] = [
  arena("yard", "Дворовий стіл", "Класична дошка без жодних хитрощів. Просто збивай"),
  arena("well", "Колодязь", "Посередині — провалля. Воно ковтає всіх, зокрема й твоїх", { holes: [{ x: C, y: C, r: 125 }] }),
  arena("rink", "Ковзанка", "Лід! Шашки їдуть удвічі далі, а гальмують лише в кучугурах", {
    friction: 0.5,
    snow: [
      { x: 330, y: 330, r: 85, k: 7 },
      { x: 670, y: 670, r: 85, k: 7 },
      { x: 670, y: 330, r: 60, k: 7 },
      { x: 330, y: 670, r: 60, k: 7 },
    ],
  }),
  arena("stumps", "Гумові пеньки", "Від пеньків шашки відскакують ще швидше. Бий рикошетом", {
    pegs: [
      { x: C, y: C, r: 52 },
      { x: 360, y: 360, r: 34 },
      { x: 640, y: 360, r: 34 },
      { x: 360, y: 640, r: 34 },
      { x: 640, y: 640, r: 34 },
    ],
  }),
  arena("fort", "Фортеця", "По кутах мури. Вилетіти можна лише крізь ворота", {
    walls: [
      [0, 0, 290, 0],
      [710, 0, 1000, 0],
      [0, 1000, 290, 1000],
      [710, 1000, 1000, 1000],
      [0, 0, 0, 290],
      [0, 710, 0, 1000],
      [1000, 0, 1000, 290],
      [1000, 710, 1000, 1000],
    ],
  }),
  arena("draft", "Протяг", "Вітер зносить усе, що котиться, і щоразу дме в інший бік", { wind: true }),
  arena("carousel", "Карусель", "Після кожного удару круг посередині повертається разом із шашками", { spin: 330 }),
  arena("cheese", "Сирна дошка", "Дірки, дірки, ще раз дірки. Цілься акуратно", {
    holes: [
      { x: 385, y: 385, r: 62 },
      { x: 620, y: 400, r: 56 },
      { x: 400, y: 625, r: 54 },
      { x: 618, y: 618, r: 64 },
    ],
  }),
];

export const getChapaevArena = (id: string) => CHAPAEV_ARENAS.find((a) => a.id === id) ?? CHAPAEV_ARENAS[0];

/** Дошка обсипається рядами клітинок: скільки рядів може впасти */
export const CHAPAEV_MAX_RING = 3;

/** Межі дошки після того, як обсипалось `ring` рядів */
export const boardBounds = (ring: number) => ({ min: (ring * BOARD.size) / BOARD.cells, max: BOARD.size - (ring * BOARD.size) / BOARD.cells });

export const CHAPAEV_FX = {
  /** Прискорення вітру, од/с² */
  wind: 480,
  /** Радіус і сила вибуху */
  blastR: 270,
  blastV: 1500,
  /** На скільки повертається карусель, рад */
  spin: Math.PI / 3,
  /** Мури: половина товщини */
  wall: 14,
  pickupR: 34,
} as const;

/** Звідки летить ядро: край дошки з боку «дому» гравця */
export function chapaevCannon(home: number, ring: number) {
  const half = BOARD.size / 2 - boardBounds(ring).min - CHAPAEV_BALL.r;
  const dx = Math.cos(home);
  const dy = Math.sin(home);
  const k = half / Math.max(Math.abs(dx), Math.abs(dy));
  return { x: Math.round(C + dx * k), y: Math.round(C + dy * k) };
}

/** Як далеко проїде шашка сама (для прицілу), од */
export const travel = (speed: number, power: number, friction = 1) => (speed * power) ** 2 / (2 * BOARD.friction * friction);

// ---------- Знахідки ----------

/** medkit — повертає збиту шашку; bomb, armor — чіпляються до шашки; gold — бали */
export type ChapaevPickupKind = "medkit" | "bomb" | "armor" | "gold";

export interface ChapaevPickup {
  id: number;
  kind: ChapaevPickupKind;
  x: number;
  y: number;
}

export const CHAPAEV_PICKUPS: Record<ChapaevPickupKind, { title: string; text: string }> = {
  medkit: { title: "Підкріплення", text: "Повертає збиту шашку" },
  bomb: { title: "Бомба", text: "Вибухне від наступного зіткнення" },
  armor: { title: "Броня", text: "Шашка стає важкою" },
  gold: { title: "Золото", text: "Бали одразу" },
};

// ---------- Стан ----------

export interface ChapaevSeat {
  /** Id гравця */
  id: string;
  /** «Класика»: на скільки рядів військо вже просунулось */
  rank: number;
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
  arena: ChapaevArenaId;
  /** Два війська — одне навпроти одного */
  duo: boolean;
  /** «Класика»: до скількох виграних раундів воюють */
  goal: number | null;
}

export interface ChapaevAim {
  /** −1 — гармата вибулого */
  disc: number;
  /** Напрям удару (одиничний вектор у координатах дошки) */
  dx: number;
  dy: number;
  /** 0…1 */
  power: number;
}

export interface ChapaevShotRow {
  id: string;
  /** Скільки чужих шашок збито */
  knocked: number;
  /** Скільки своїх упало через власний удар */
  lost: number;
  captains: number;
  points: number;
  /** Стріляли з гармати */
  cannon: boolean;
}

export interface ChapaevShotResult {
  /** Чий це був хід (null — спільний залп) */
  by: string | null;
  rows: ChapaevShotRow[];
  /** Усього збитих */
  knocked: number;
  /** Хто вибув */
  eliminated: string[];
  taken: { id: string; kind: ChapaevPickupKind }[];
}

export interface ChapaevStats {
  knocked: number;
  lost: number;
  /** Найбільше збитих за один удар */
  bestShot: number;
  roundWins: number;
  captains: number;
  /** Збито з гармати */
  cannon: number;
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
  mode: ChapaevMode;
  round: ChapaevRoundView | null;
  seats: ChapaevSeat[];
  discs: ChapaevDisc[];
  pickups: ChapaevPickup[];
  /** Скільки рядів клітинок уже обсипалось */
  ring: number;
  /** Крайній ряд тріснув: упаде після цього удару */
  cracked: boolean;
  /** «Протяг»: напрям, одиничний вектор */
  wind: { x: number; y: number } | null;
  /** «Карусель»: на скільки повернуто круг, рад */
  spin: number;
  /** Чий хід (null — б'ють усі) */
  turn: string | null;
  /** «Друге дихання» («По черзі»): гравець відстає і б'є ще раз поспіль */
  bonus: boolean;
  /** Номер удару в грі — ключ для траєкторії */
  shot: number;
  /** Приціли — їх видно всім */
  aims: Record<string, ChapaevAim>;
  /** Хто вже натис «Готово» */
  ready: string[];
  last: ChapaevShotResult | null;
  /** Чиї шашки щойно забрала дошка, що обсипалась */
  crumbled: string[];
  roundWinner: string | null;
  /** «Класика»: скільки ударів лишилось у раунді (null — ще багато) */
  left: number | null;
  /** «Класика»: хто виграв війну і скільки балів за це отримав кожен */
  champion: { id: string; bonus: number } | null;
  wins: Record<string, number>;
  stats: Record<string, ChapaevStats>;
  awards: ChapaevAward[];
}

export type ChapaevAction = ({ t: "aim" } & ChapaevAim) | ({ t: "shoot" } & ChapaevAim);

/**
 * Траєкторія удару (сервер → ТВ). frames[i] = [x0, y0, x1, y1, …] для всіх шашок раунду, а за ними — ядер; крок step мс.
 * out[d] — кадр, на якому шашка d злетіла з дошки (або -1). hits — [кадр, сила 0…1, x, y] зіткнень.
 */
export interface ChapaevTrack {
  shot: number;
  step: number;
  frames: number[][];
  out: number[];
  hits: [number, number, number, number][];
  /** Вибухи: [кадр, x, y] */
  booms: [number, number, number][];
  /** Знахідки, що лежали на дошці до удару */
  pickups: ChapaevPickup[];
  /** Що й коли підібрали: [кадр, id знахідки] */
  taken: [number, number][];
  /** Збиті: [шашка, хто збив ("" — сама), бали] */
  falls: [number, string, number][];
  /** Чиї ядра йдуть у кадрах після шашок */
  balls: string[];
  /** «Карусель»: з якого кадру крутиться */
  spinFrom?: number;
}

/** «Класика»: до скількох перемог воюють. Компанією — до двох, бо кожен довше чекає свого ходу */
export const chapaevClassicGoal = (players: number) => (players === 2 ? 3 : 2);

/** «Класика»: більше раундів не буде, навіть якщо ніхто не набрав перемог (що більша компанія, то довший раунд) */
export const chapaevClassicRounds = (players: number) => (players === 2 ? 7 : players === 3 ? 5 : players === 4 ? 4 : 3);

/** «Класика» від трьох гравців: відстань між сусідніми шашками в ряду */
export const CHAPAEV_ROW_GAP = 88;

/**
 * «Класика»: як далеко від центру стоїть ряд. Кожен виграний раунд — крок уперед.
 * Удвох і вчотирьох ряд стоїть уздовж свого краю; решті місце — теж на краю, але під кутом, тож скільки влізе.
 */
export function chapaevRowDist(players: number, discs: number, home: number, rank: number) {
  const c = BOARD.size / 2;
  const cell = BOARD.size / BOARD.cells;
  if (players === 2) return c - cell * (rank + 0.5);
  if (players === 3) return 360 - 75 * rank;
  const half = ((discs - 1) / 2) * CHAPAEV_ROW_GAP;
  const [cos, sin] = [Math.abs(Math.cos(home)), Math.abs(Math.sin(home))];
  const edge = c - cell / 2;
  return Math.min(cos > 0.01 ? (edge - sin * half) / cos : Infinity, sin > 0.01 ? (edge - cos * half) / sin : Infinity) - (players > 6 ? 45 : 75) * rank;
}

/** Чиїми шашками б'є гравець */
export const chapaevSeatOf = (seats: ChapaevSeat[], playerId: string | null | undefined) => seats.find((s) => s.id === playerId);

/** «Класика»: про ліміт ударів попереджаємо, коли їх лишилось стільки */
export const CHAPAEV_LAST_SHOTS = 6;

/** «Друге дихання» (лише «По черзі»): на скільки шашок треба відставати від лідера, щоб бити ще раз */
export const CHAPAEV_COMEBACK_GAP = 2;

export const CHAPAEV_POINTS = {
  knock: 100,
  /** Збити командира */
  captain: 300,
  /** Друга й кожна наступна шашка тим самим ударом — ще стільки */
  combo: 50,
  /** Збити з гармати */
  cannon: 50,
  gold: 150,
  /** Підкріплення, коли повертати нікого */
  medkit: 100,
  /** Ставка залу: скільки шашок зіб'є удар */
  bet: 75,
  roundWin: 400,
  /** Друге місце у раунді «усі проти всіх» */
  second: 150,
  /** «Класика»: виграна війна — щонайменше стільки переможцю */
  war: 1000,
  /** «Класика»: ставка на чужий удар */
  classicBet: 25,
} as const;
