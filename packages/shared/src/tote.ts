/**
 * «Тоталізатор»: четверо саморобних роботів б'ються самі, а гравці ставлять на них квитки й потай підкидають на арену
 * каністри, магніти та гайкові ключі. Коефіцієнти чесні: сервер заздалегідь прокручує цей бій десятки разів.
 */

export type TtPhase = "intro" | "roundIntro" | "bet" | "ready" | "fight" | "roundEnd" | "final";
export type TtMode = "evening" | "quick" | "rigged";
export type TtBotId = "pan" | "saw" | "flip" | "match" | "pea" | "top" | "ram" | "plug" | "cactus" | "roach";
export type TtItem = "can" | "magnet" | "wrench" | "oil" | "energy" | "dummy" | "bribe";
export type TtArena = "garage" | "nails" | "pit" | "wheel" | "press";

export const TT = {
  w: 1200,
  h: 640,
  maxPlayers: 8,
  fighters: 4,
  /** Квитків у кожного на бій і ціна одного */
  tickets: 3,
  price: 100,
  /** Скільки падає підкинута річ, с */
  fall: 1.1,
  pit: { x: 600, y: 320, rx: 125, ry: 92 },
  wheel: { x: 600, y: 320, r: 215 },
  pressR: 95,
} as const;

/** Сцена на ТВ: підлога лежить під кутом, тому y стиснуто */
export const TT_VIEW = { w: 1200, h: 530, top: 122, k: 0.6 } as const;
export const ttScreenY = (y: number, z = 0) => TT_VIEW.top + y * TT_VIEW.k - z;

export const TT_ROUNDS: Record<TtMode, number> = { evening: 4, quick: 2, rigged: 3 };
/** Скільки речей у кожного за пазухою на бій */
export const TT_ITEMS_EACH: Record<TtMode, number> = { evening: 3, quick: 3, rigged: 6 };
/** Пауза між кидками одного гравця, мс */
export const TT_COOLDOWN: Record<TtMode, number> = { evening: 4000, quick: 4000, rigged: 2500 };

export interface TtBotSpec {
  name: string;
  /** Чим б'ється */
  text: string;
  hp: number;
  speed: number;
  mass: number;
  r: number;
  color: string;
}

export const TT_BOTS: Record<TtBotId, TtBotSpec> = {
  pan: { name: "Пательня", text: "Гепає чавуном по тім'ю", hp: 120, speed: 150, mass: 1.2, r: 40, color: "#8a5a3c" },
  saw: { name: "Пан Пила", text: "Ріже все, що стоїть поруч", hp: 105, speed: 175, mass: 1, r: 38, color: "#d8452e" },
  flip: { name: "Млинець", text: "Підкидає лопаткою аж до стелі", hp: 110, speed: 185, mass: 0.9, r: 38, color: "#e8a92c" },
  match: { name: "Сірник", text: "Дихає вогнем і панікує", hp: 90, speed: 200, mass: 0.8, r: 36, color: "#e0662b" },
  pea: { name: "Горохостріл", text: "Стріляє горохом здалеку", hp: 84, speed: 165, mass: 0.8, r: 36, color: "#5f9a3d" },
  top: { name: "Дзиґа", text: "Крутиться й розкидає всіх", hp: 100, speed: 165, mass: 1, r: 38, color: "#7a5bb5" },
  ram: { name: "Баран", text: "Розганяється й б'є лобом", hp: 125, speed: 145, mass: 1.4, r: 42, color: "#b9ab92" },
  plug: { name: "Розетка", text: "Б'є струмом усіх довкола", hp: 95, speed: 160, mass: 0.9, r: 37, color: "#3f7fb5" },
  cactus: { name: "Кактус", text: "Повільний, зате колеться сам", hp: 150, speed: 110, mass: 1.5, r: 42, color: "#3d8a63" },
  roach: { name: "Тарган", text: "Дрібний, прудкий і живучий", hp: 78, speed: 270, mass: 0.6, r: 30, color: "#7c4a2d" },
};
export const TT_BOT_LIST = Object.keys(TT_BOTS) as TtBotId[];

export const TT_ITEMS: Record<TtItem, { title: string; text: string }> = {
  can: { title: "Каністра", text: "Вибухає, щойно її зачеплять" },
  magnet: { title: "Магніт", text: "Стягує всіх в одну купу" },
  wrench: { title: "Гайковий ключ", text: "Лагодить того, хто підбере" },
  oil: { title: "Олива", text: "Калюжа, на якій ніхто не стоїть" },
  energy: { title: "Енергетик", text: "Хто вип'є, той скаженіє" },
  dummy: { title: "Опудало", text: "Усі б'ють його, а не когось" },
  bribe: { title: "Хабар", text: "Хто візьме, той піддається" },
};
export const TT_ITEM_LIST = Object.keys(TT_ITEMS) as TtItem[];
/** Речі, які роботи самі біжать підбирати */
export const TT_TASTY: TtItem[] = ["wrench", "energy", "bribe"];

export const TT_ARENAS: Record<TtArena, { title: string; text: string }> = {
  garage: { title: "Гараж", text: "Чотири стіни й жодних свідків" },
  nails: { title: "Паркан із цвяхами", text: "До стін краще не тулитися" },
  pit: { title: "Оглядова яма", text: "Хто впав, того вже не шукають" },
  wheel: { title: "Карусель", text: "Середина крутиться й усіх розносить" },
  press: { title: "Прес", text: "Гепає куди заманеться" },
};
export const TT_ARENA_LIST = Object.keys(TT_ARENAS) as TtArena[];

export interface TtFighter {
  bot: TtBotId;
  /** Коефіцієнт; 0 — ще рахуємо */
  odds: number;
  /** Чемпіон минулого бою: виходить пом'ятим */
  champ: boolean;
  /** 0…100 */
  hp: number;
  out: boolean;
  /** Місце після бою, 0 — ще б'ється */
  place: number;
  /** Скільки квитків на нього поставлено; до закриття каси null */
  tickets: number | null;
}

/** Скільки балів дає розклад квитків: переможець множить, друге місце повертає ставку */
export function ttPayout(bets: number[], fighters: Pick<TtFighter, "odds" | "place">[], mult = 1): number {
  return Math.round(bets.reduce((sum, n, i) => sum + n * TT.price * (fighters[i].place === 1 ? fighters[i].odds : fighters[i].place === 2 ? 1 : 0), 0) * mult);
}
export const ttOdds = (n: number) => `×${String(n).replace(".", ",")}`;

// ---------- Кадри бою ----------

/** Прапорці стану бійця */
export const TT_FLAG = { stun: 1, burn: 2, rage: 4, bribed: 8, slip: 16, held: 32, dash: 64, out: 128 } as const;
/** x, y, висота над підлогою, куди дивиться (1/−1), здоров'я 0…100, прапорці, фаза зброї 0…100 */
export type TtFrameBot = [x: number, y: number, z: number, face: number, hp: number, flags: number, weapon: number];
/** Річ на підлозі: id, вид, x, y, скільки ще падати 0…100 */
export type TtFrameItem = [id: number, kind: number, x: number, y: number, fall: number];
export type TtHit = [type: number, x: number, y: number, who: number, value: number];
export const TT_HIT = { bang: 1, clang: 2, cut: 3, toss: 4, burn: 5, pea: 6, spin: 7, ram: 8, zap: 9, prick: 10, bite: 11, boom: 12, heal: 13, rage: 14, bribe: 15, land: 16, out: 17, fall: 18, nails: 19, press: 20, magnet: 21, dodge: 22, decoy: 23, swing: 24 } as const;

export interface TtFrame {
  t: number;
  b: TtFrameBot[];
  /** Горошини в польоті */
  p: [x: number, y: number][];
  i: TtFrameItem[];
  /** Прес: x, y, скільки до удару 0…100; null — ніде не цілиться */
  s: [number, number, number] | null;
  /** Кут каруселі, градуси */
  a: number;
  e: TtHit[];
}

export type TtNoteKind = "out" | "pit" | "boom" | "heal" | "rage" | "bribe" | "dummy" | "magnet" | "toss" | "press" | "last2";
export interface TtNote {
  id: number;
  kind: TtNoteKind;
  /** Номер бійця */
  who: number;
  /** Хто його так, −1 — ніхто */
  by: number;
}

export interface TtAward {
  id: string;
  emoji: string;
  title: string;
  playerId: string;
  text: string;
}

export interface TtRow {
  id: string;
  bets: number[];
  points: number;
  /** Що підкидав за бій */
  threw: TtItem[];
}

export interface TtPublic {
  phase: TtPhase;
  serverNow: number;
  timer: { endsAt: number; duration: number } | null;
  mode: TtMode;
  seats: string[];
  round: number;
  totalRounds: number;
  multiplier: number;
  arena: TtArena;
  fighters: TtFighter[];
  /** Хто вже здав квитки */
  ready: string[];
  /** Де зараз бійці — для мапи на телефоні: x, y */
  dots: [x: number, y: number][];
  /** Скільки речей уже прилетіло. Від кого — таємниця до кінця бою */
  tossed: number;
  notes: TtNote[];
  /** Після бою таємниці скінчились */
  result: TtRow[] | null;
  awards: TtAward[];
}

export interface TtCard {
  id: string;
  kind: TtItem;
}
export interface TtPrivate {
  seat: number;
  bets: number[];
  ready: boolean;
  hand: TtCard[];
  /** Коли можна кидати знову, час сервера */
  nextAt: number;
}

export type TtAction = { t: "bet"; bets: number[] } | { t: "ready" } | { t: "edit" } | { t: "toss"; card: string; x: number; y: number };
