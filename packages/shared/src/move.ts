import type { HkShape } from "./hooks";

/**
 * «Переїзд»: ліфт не працює, тож речі летять із дев'ятого поверху просто в кузов. Кожен крутить свою річ нахилом
 * телефона, кузов один на всіх. Хто завалив купу — платить за сервант.
 * Світ: x вправо, y вгору, одиниця — приблизно пів метра.
 */
export const MOVE = { w: 32, h: 18, ground: 1.1, floor: 3, bedL: 9, bedR: 21.6, wall: 1.3, back: 2.6, cabR: 27.2 } as const;
export const MV_MID = (MOVE.bedL + MOVE.bedR) / 2;

/** Поворот телефона множиться на стільки: чверть оберту речі — пів чверті телефоном */
export const MV_GAIN = 2;
/** Далі від початкового положення річ не крутиться, рад */
export const MV_TURN = (Math.PI / 180) * 115;
/** Куди можна завести середину речі */
export const MV_X = [MOVE.bedL + 0.2, MOVE.bedR - 0.2] as const;

const box = (x0: number, y0: number, x1: number, y1: number): HkShape => ({ p: [[x0, y0], [x1, y0], [x1, y1], [x0, y1]] });
const disc = (r: number, x = 0, y = 0): HkShape => ({ c: [x, y, r] });

export interface MvItem {
  id: string;
  name: string;
  /** Родовий: «за …» — не відмінюється однаково, тому окремо: «Рахунок за сервант» */
  bill: string;
  price: number;
  shapes: HkShape[];
  /** Скільки сильних ударів витримає; немає — небитке */
  fragile?: number;
  bounce?: number;
  slick?: boolean;
  live?: boolean;
  /** Підказка на телефоні */
  tip: string;
}

export const MV_ITEMS: MvItem[] = [
  { id: "servant", name: "Бабусин сервант", bill: "сервант", price: 300, fragile: 3, shapes: [box(-1.4, -1.9, 1.4, 1.9)], tip: "Усередині кришталь. Три удари — і рахунок" },
  { id: "goose", name: "Живий гусак", bill: "гусака", price: 200, live: true, shapes: [disc(0.78), { p: [[0.3, 0.3], [0.75, 0.2], [0.95, 1.5], [0.5, 1.6]] }], tip: "Летить куди хоче, а в кузові ще й стрибає" },
  { id: "piano", name: "Рояль", bill: "рояль", price: 240, shapes: [box(-2.4, 0, 2.4, 1), box(-2.1, -1.3, -1.6, 0), box(1.6, -1.3, 2.1, 0)], tip: "На ніжки — стоїть. На бік — тихо плаче" },
  { id: "wardrobe", name: "Шафа", bill: "шафу", price: 190, shapes: [box(-1.5, -2.1, 1.5, 2.1)], tip: "Плазом займе пів кузова, сторчма не влізе під міст" },
  { id: "fridge", name: "Холодильник", bill: "холодильник", price: 170, shapes: [box(-0.95, -1.85, 0.95, 1.85)], tip: "Усередині досі холодець" },
  { id: "bath", name: "Ванна", bill: "ванну", price: 160, slick: true, shapes: [box(-1.9, -0.9, 1.9, -0.45), { p: [[-1.9, -0.9], [-1.45, -0.45], [-1.85, 0.8], [-2.3, 0.8]] }, { p: [[1.45, -0.45], [1.9, -0.9], [2.3, 0.8], [1.85, 0.8]] }], tip: "Догори дном — гірка. Догори отвором — ще один кузов" },
  { id: "aquarium", name: "Акваріум", bill: "акваріум", price: 150, fragile: 2, shapes: [box(-1.3, -0.9, 1.3, 0.9)], tip: "Рибки просять без різких рухів" },
  { id: "sofa", name: "Диван", bill: "диван", price: 140, bounce: 0.15, shapes: [box(-2.5, -1, 2.5, 0.25), box(-2.05, 0.25, 2.05, 1)], tip: "Довгий. Клади плазом, бо поїде" },
  { id: "bike", name: "Велосипед", bill: "велосипед", price: 130, shapes: [disc(0.85, -1.25, -0.4), disc(0.85, 1.25, -0.4), { p: [[-0.6, -0.5], [0.5, -0.5], [0.95, 0.9], [-0.55, 0.75]] }], tip: "Самокатом покотиться туди, де його не чекають" },
  { id: "chair", name: "Крісло з котом", bill: "крісло", price: 120, shapes: [box(-1.2, -1.1, 1.2, 0), box(-1.2, 0, -0.55, 1.25)], tip: "Кіт не злізе. Кіт проти переїзду" },
  { id: "washer", name: "Пральна машина", bill: "пральку", price: 120, shapes: [box(-1.05, -1.1, 1.05, 1.1)], tip: "Ідеальний куб. Радій, поки дають" },
  { id: "tv", name: "Телевізор", bill: "телевізор", price: 110, fragile: 2, shapes: [box(-1.15, -0.95, 1.15, 0.95)], tip: "Старий, пузатий, боїться висоти" },
  { id: "pickles", name: "Ящик огірків", bill: "огірки", price: 100, fragile: 2, shapes: [box(-1.05, -0.7, 1.05, 0.7)], tip: "Банки рахувала бабуся. Поштучно" },
  { id: "carpet", name: "Килим у рулоні", bill: "килим", price: 100, shapes: [disc(0.95)], tip: "Круглий. Котиться туди, де нижче" },
  { id: "table", name: "Стіл", bill: "стіл", price: 100, shapes: [box(-2, 0.7, 2, 1.1), box(-1.8, -1.1, -1.4, 0.7), box(1.4, -1.1, 1.8, 0.7)], tip: "Під столом теж є місце" },
  { id: "lamp", name: "Торшер", bill: "торшер", price: 90, fragile: 2, shapes: [box(-0.65, -1.9, 0.65, -1.6), box(-0.13, -1.6, 0.13, 0.8), { p: [[-0.9, 0.7], [0.9, 0.7], [0.55, 1.9], [-0.55, 1.9]] }], tip: "Тонкий, гордий, падає від погляду" },
  { id: "mattress", name: "Матрац", bill: "матрац", price: 80, bounce: 0.62, shapes: [box(-2.2, -0.42, 2.2, 0.42)], tip: "Пружинить. Усе, що впаде зверху, теж" },
  { id: "ficus", name: "Фікус", bill: "фікус", price: 80, shapes: [{ p: [[-0.5, -1.4], [0.5, -1.4], [0.7, -0.5], [-0.7, -0.5]] }, disc(0.95, 0, 0.45)], tip: "Пережив три ремонти. Не підведи" },
];
export const mvItem = (id: string) => MV_ITEMS.find((i) => i.id === id)!;
export const MV_SERVANT = mvItem("servant").price;

/** Половина розмаху речі, повернутої на кут a: [вліво, вправо, униз, угору] */
export function mvSpan(item: MvItem, a: number, k = 1): [number, number, number, number] {
  const c = Math.cos(a) * k;
  const s = Math.sin(a) * k;
  let [l, r, d, u] = [0, 0, 0, 0];
  const add = (x: number, y: number, q: number) => {
    const X = x * c - y * s;
    const Y = x * s + y * c;
    [l, r, d, u] = [Math.max(l, q - X), Math.max(r, X + q), Math.max(d, q - Y), Math.max(u, Y + q)];
  };
  for (const sh of item.shapes) {
    if ("c" in sh) add(sh.c[0], sh.c[1], sh.c[2] * k);
    else for (const [x, y] of sh.p) add(x, y, 0);
  }
  return [l, r, d, u];
}

/**
 * Поворот телефона в площині екрана (як керма), рад: за годинниковою — плюс. Рахується з кутів датчика.
 * null — телефон лежить плазом, і «верху» в нього немає.
 */
export function mvRoll(beta: number, gamma: number): number | null {
  const b = (beta * Math.PI) / 180;
  const g = (gamma * Math.PI) / 180;
  const x = Math.cos(b) * Math.sin(g);
  const y = Math.sin(b);
  if (Math.hypot(x, y) < 0.3) return null;
  return Math.atan2(x, y);
}
/** Кут речі з повороту телефона: біля кожної чверті — невелика «засічка», щоб рівно ставало легко. Світ міряє проти годинникової */
export function mvAngle(roll: number, home: number): number {
  let a = Math.max(-MV_TURN, Math.min(MV_TURN, -roll * MV_GAIN)) + home;
  const q = Math.PI / 2;
  const near = Math.round(a / q) * q;
  const d = a - near;
  const lock = 0.2;
  if (Math.abs(d) < lock) a = near;
  else if (Math.abs(d) < lock * 2) a = near + Math.sign(d) * (Math.abs(d) - lock) * 2;
  return a;
}

export type MvTwist = "wind" | "slope" | "low" | "pair" | "dark" | "geese";
export const MV_TWISTS: Record<MvTwist, { title: string; text: string }> = {
  wind: { title: "Вітер", text: "Скатертини парусять: річ зносить убік. Стрілка вгорі каже куди" },
  slope: { title: "Машина на гірці", text: "Кузов стоїть похило, і все сповзає вниз" },
  low: { title: "Низький міст", text: "Складайте щільно: усе, що вище лінії, міст зніме" },
  pair: { title: "Удвох на одну річ", text: "Одне веде вбік, друге крутить. Домовляйтеся вголос" },
  dark: { title: "Вимкнули світло", text: "Видно лише те, що летить. Де що лежить — згадуйте" },
  geese: { title: "Гусяче весілля", text: "Гусаків троє. Вони знайомі й раді зустрічі" },
};
export const MV_TWIST_LIST = Object.keys(MV_TWISTS) as MvTwist[];

export const MV_POINTS = { whistle: 40, lean: 80, collapse: MV_SERVANT, collapseAt: 2, finalMult: 2 } as const;
export const MV_ROUNDS: Record<string, number> = { main: 4, quick: 2, geese: 3 };

/** Скільки речей летить водночас і скільки дістається кожному за ходку */
export const mvAir = (n: number, pair = false) => (pair ? Math.max(1, Math.min(3, Math.floor(n / 2))) : n <= 3 ? 2 : n <= 6 ? 3 : 4);
export const mvEach = (n: number) => (n <= 2 ? 5 : n === 3 ? 4 : n <= 5 ? 3 : 2);

export type MvPhase = "intro" | "brief" | "load" | "drive" | "bill" | "final";

export interface MvThing {
  id: number;
  kind: string;
  /** Хто веде; у «Удвох» другий — крутить */
  by: string[];
  state: "fly" | "in" | "lost";
  /** Де з'явилась — звідси телефон починає керувати */
  x0: number;
  a0: number;
  cracks: number;
  /** Кинуто зі свистом */
  whistle?: boolean;
}
export interface MvTurn {
  n: number;
  by: string[];
  offers: string[];
  pick: number;
}
/** Рядок рахунку: хто, за що, скільки. who порожній — винен гусак */
export interface MvBill {
  id: number;
  who: string[];
  kind: string;
  why: "fell" | "broke" | "collapse";
  sum: number;
}
export type MvCue = "gas" | "brake" | "bump" | "bridge";
export interface MvAward {
  id: string;
  emoji: string;
  title: string;
  text: string;
  playerId: string;
}
export interface MvPublic {
  phase: MvPhase;
  serverNow: number;
  timer: { endsAt: number; duration: number } | null;
  round: number;
  rounds: number;
  mult: number;
  twist: MvTwist | null;
  /** Низ мосту, у світі */
  line: number;
  /** Похила вулиця: бічна складова тяжіння, плюс — вправо */
  slope: number;
  /** Масштаб речей: що більше людей, то дрібніші */
  scale: number;
  things: MvThing[];
  turns: MvTurn[];
  total: number;
  bills: MvBill[];
  /** Їдемо: що зараз буде. at — з якої мс фази, len — скільки триває */
  ride: { cue: MvCue; at: number; len: number }[];
  /** Підсумок ходки */
  gained: Record<string, number>;
  delivered: Record<string, string[]>;
  leaned: string[];
  awards: MvAward[];
}

/** Кадр для ТВ */
export interface MvFrame {
  t: number;
  r: number;
  /** [id, x·100, y·100, кут·1000] */
  o: [number, number, number, number][];
  /** [тип, x·100, y·100, сила] */
  e: [number, number, number, number][];
  /** Вітер ·100 */
  w?: number;
  /** Їдемо: пройдено мс, спільний нахил ·100, прискорення ·100, край мосту x·100 */
  d?: [number, number, number, number];
}
export const MV_EVENT = { land: 1, crack: 2, smash: 3, lost: 4, honk: 5, cut: 6, bump: 7, break: 8 } as const;

/** Дії телефона. c — куди вести й як повернути; cut — відчепити скатертину; pick — котру з двох речей; lean — нахил у дорозі */
export type MvAction = { t: "c"; id: number; x?: number; a?: number } | { t: "cut"; id: number } | { t: "pick"; n: number; i: number } | { t: "lean"; v: number };
