/**
 * «Пальцеплут»: телефон лежить між двома гравцями, ТВ командує «мізинець на червоне», і пальці сплітаються.
 * Поле — тарілки 4×6 у портретному телефоні: унизу сидять Ложки (бік 0), угорі Виделки (бік 1).
 * Телефон знає, чий це палець, бо команди дістає один бік (або обидва, але на різні кольори).
 */

export const PL_COLS = 4;
export const PL_ROWS = 6;
export const PL_CELLS = PL_COLS * PL_ROWS;
/** Стільки команд — і стіл розходиться миром */
export const PL_MAX_CALLS = 24;
/** Скільки разів за раунд бік може на мить відпустити палець */
export const PL_LIVES = 2;

export const PL_POINTS = {
  /** За кожну витриману команду — обом за столом */
  call: 30,
  win: 800,
  /** Стіл витримав усі команди або розійшовся нічиєю */
  draw: 400,
  /** Дует: за команду, за найдовший стіл, за всі команди */
  duetCall: 50,
  duetBest: 500,
  duetFull: 500,
  /** Хто командує: за столи, що посипались (на всіх разом) */
  chef: 400,
  /** Хто вже вилетів і замовив той самий колір */
  cook: 150,
} as const;

export type PlSide = 0 | 1;
export const PL_SIDES = ["Ложки", "Виделки"] as const;

export interface PlColor {
  id: string;
  /** «мізинець на …» */
  on: string;
  food: string;
  /** «вляпатися в …» */
  into: string;
  hex: string;
  dark: string;
}
export const PL_COLORS: PlColor[] = [
  { id: "red", on: "червоне", food: "борщ", into: "борщ", hex: "#d8342c", dark: "#8f1a1c" },
  { id: "yellow", on: "жовте", food: "мед", into: "мед", hex: "#f7b916", dark: "#a86a06" },
  { id: "green", on: "зелене", food: "горошок", into: "горошок", hex: "#4fa63a", dark: "#256424" },
  { id: "blue", on: "синє", food: "чорничне варення", into: "варення", hex: "#3b55c9", dark: "#1f2c7d" },
];

export interface PlFinger {
  id: string;
  title: string;
  /** «замість …» */
  of: string;
}
/** Від великого до мізинця: різниця номерів — наскільки широко можна розчепірити пару */
export const PL_FINGERS: PlFinger[] = [
  { id: "thumb", title: "великий", of: "великого" },
  { id: "index", title: "вказівний", of: "вказівного" },
  { id: "middle", title: "середній", of: "середнього" },
  { id: "ring", title: "безіменний", of: "безіменного" },
  { id: "pinky", title: "мізинець", of: "мізинця" },
];

export interface PlAsk {
  /** Який палець стає на тарілку */
  finger: number;
  /** Котрий із поставлених пальців (0 або 1) рухається; null — додаємо новий */
  slot: number | null;
  /** Заміна: який палець звільняє місце */
  was?: number;
  color: number;
}

/** dark — тарілки під кришками, both — обидва боки разом, swap — заміна пальця, rush — удвічі швидше */
export type PlTwist = "dark" | "both" | "swap" | "rush";

export interface PlCall {
  n: number;
  twist: PlTwist | null;
  asks: [PlAsk | null, PlAsk | null];
  /** Хто замовив колір (кухарі) */
  by: string[];
  /** Перед командою тарілки наповнили знову */
  refill: boolean;
}

export interface PlSpot {
  finger: number;
  cell: number;
  /** Палець щойно відірвався: ще можна повернути */
  lost?: boolean;
}

export type PlWhy = "slip" | "late" | "void" | "full" | "stop";
export interface PlOut {
  /** Чий бік програв; null — нічия */
  side: PlSide | null;
  why: PlWhy;
  /** Який палець підвів */
  finger: number | null;
  color: number | null;
  n: number;
}

export interface PlTable {
  id: number;
  /** [Ложки, Виделки] */
  ids: [string, string];
  /** Чий телефон лежить на столі; null — грають самі боти */
  device: string | null;
  ready: boolean;
  spots: [PlSpot[], PlSpot[]];
  /** Порожні тарілки: сюди вже не можна */
  eaten: number[];
  /** Хто ще має виконати поточну команду */
  need: [boolean, boolean];
  lives: [number, number];
  /** Витримані команди */
  calls: number;
  /** Телефон сам збив дотики: чекаємо, поки пальці повернуться */
  broken: boolean;
  out: PlOut | null;
}

export type PlPhase = "intro" | "seat" | "play" | "result" | "final";
export interface PlAward {
  id: string;
  emoji: string;
  title: string;
  playerId: string;
  text: string;
}

export interface PlPublic {
  phase: PlPhase;
  serverNow: number;
  timer: { endsAt: number; duration: number } | null;
  duet: boolean;
  round: number;
  rounds: number;
  mult: number;
  /** Колір кожної тарілки, рядами згори вниз */
  board: number[];
  tables: PlTable[];
  call: PlCall | null;
  /** Кому не вистачило пари: цього раунду командує */
  chef: string | null;
  /** Замовлені кольори на наступну команду: хто — який */
  orders: Record<string, number>;
  gained: Record<string, number>;
  awards: PlAward[];
}

export type PlAction =
  | { type: "ready" }
  /** «Грати на моєму телефоні» */
  | { type: "device" }
  | { type: "put"; n: number; side: PlSide; cell: number }
  | { type: "lift"; side: PlSide; slot: number }
  | { type: "back"; side: PlSide; slot: number }
  | { type: "slip"; side: PlSide; slot: number }
  /** Система скасувала дотики — і коли всі пальці знову на місцях */
  | { type: "break" }
  | { type: "restored" }
  | { type: "order"; color: number };

export const PL_MODES = {
  main: { rounds: 4, duet: false, wild: false },
  quick: { rounds: 2, duet: false, wild: false },
  duet: { rounds: 3, duet: true, wild: false },
  wild: { rounds: 3, duet: false, wild: true },
} as const;
export type PlModeId = keyof typeof PL_MODES;
export const plMode = (id: string | undefined) => PL_MODES[(id ?? "main") as PlModeId] ?? PL_MODES.main;

export const plRow = (cell: number) => Math.floor(cell / PL_COLS);
export const plCol = (cell: number) => cell % PL_COLS;
/** Відстань між тарілками в тарілках */
export const plDist = (a: number, b: number) => Math.hypot(plRow(a) - plRow(b), plCol(a) - plCol(b));

const askText = (side: PlSide, a: PlAsk) =>
  `${PL_SIDES[side]}, ${a.was === undefined ? "" : `замість ${PL_FINGERS[a.was].of} `}${PL_FINGERS[a.finger].title} на ${PL_COLORS[a.color].on}`;

/** Команда так, як її вигукує ведучий */
export function plCallText(c: PlCall): string {
  const parts = ([0, 1] as const).flatMap((s) => (c.asks[s] ? [askText(s, c.asks[s]!)] : []));
  const head = c.twist === "both" ? "Разом! " : c.twist === "dark" ? "Під кришками! " : c.twist === "rush" ? "Бігом! " : "";
  return `${c.refill ? "Добавка! " : ""}${head}${parts.join(". ")}!`;
}

/** Вільні тарілки кольору: не порожні й без пальців */
export function plFree(t: Pick<PlTable, "spots" | "eaten">, board: number[], color: number): number[] {
  const busy = new Set([...t.spots[0], ...t.spots[1]].map((s) => s.cell));
  return board.flatMap((c, i) => (c === color && !busy.has(i) && !t.eaten.includes(i) ? [i] : []));
}

// ---------- Хват: чий це дотик і чи палець ще на місці ----------

/** Дотик, що зник на мить, — це блимнув екран, а не палець */
export const PL_BLINK_MS = 220;
/** Стільки є, щоб повернути палець на тарілку */
export const PL_RETURN_MS = 1200;

export interface GripFinger {
  finger: number;
  cell: number;
  touch: number | null;
  lostAt: number | null;
  /** Уже сказали серверові, що палець відірвався */
  lifted: boolean;
}

export type GripEvent =
  | { type: "put"; n: number; side: PlSide; cell: number }
  | { type: "lift" | "back" | "slip"; side: PlSide; slot: number }
  | { type: "break" }
  | { type: "restored" }
  /** Лише для телефона: не той колір, порожня тарілка або старий палець ще не піднято */
  | { type: "wrong"; cell: number | null; why: "color" | "empty" | "busy" | "lift" };

/** Де дотик у координатах поля: колонка й ряд дробові, центр тарілки — цілі числа */
export interface GripPoint {
  col: number;
  row: number;
}

/** Як далеко від центра тарілки палець ще «на ній», у тарілках */
const HIT = 0.56;
const HOLD = 0.85;

/**
 * Перетворює сирі дотики на події гри. Чистий клас без браузера: час і координати дає той, хто викликає.
 */
export class PlGrip {
  sides: [GripFinger[], GripFinger[]] = [[], []];
  /** Дотики, що не тримають жодної тарілки: долоня, помилка або палець у дорозі */
  private stray = new Map<number, number | null>();
  private asks: [PlAsk | null, PlAsk | null] = [null, null];
  private n = 0;
  private eaten = new Set<number>();
  private human: [boolean, boolean] = [true, true];
  private frozen = false;
  private over = false;
  broken = false;

  constructor(
    private board: number[],
    private emit: (e: GripEvent) => void,
  ) {}

  /** Новий стан із сервера. Пальці людей веде сам хват, пальці бота — сервер */
  sync(t: Pick<PlTable, "spots" | "eaten" | "need" | "out" | "broken">, call: PlCall | null, human: [boolean, boolean]) {
    this.human = human;
    this.over = !!t.out;
    for (const s of [0, 1] as const) {
      // Телефон щойно відкрили посеред раунду: пальці треба поставити заново
      if (!human[s] || this.sides[s].length < t.spots[s].length) this.sides[s] = t.spots[s].map((p) => ({ finger: p.finger, cell: p.cell, touch: null, lostAt: null, lifted: false }));
    }
    for (const c of t.eaten) this.eaten.add(c);
    if (call?.refill && call.n !== this.n) this.eaten = new Set(t.eaten);
    if (call && call.n !== this.n) {
      this.n = call.n;
      for (const s of [0, 1] as const) {
        const ask = human[s] && t.need[s] ? call.asks[s] : null;
        this.asks[s] = ask;
        const f = ask?.slot != null ? this.sides[s][ask.slot] : undefined;
        if (!f) continue;
        // Команда саме для пальця, що зіскочив: повертатися вже не треба
        f.lostAt = null;
        if (f.lifted) this.emit({ type: "back", side: s, slot: ask!.slot! });
        f.lifted = false;
      }
    }
    // Зв'язок блимнув, і сервер чекає на пальці, а вони нікуди й не ділися
    if (t.broken && !this.broken) {
      if (this.still().every((f) => f.touch !== null)) this.emit({ type: "restored" });
      else this.broken = true;
    }
  }

  /** Після перезавантаження сторінки чи паузи пальців на екрані немає — просимо час їх повернути */
  recover() {
    if (!this.over && !this.broken && this.still().some((f) => f.touch === null)) this.fall();
  }

  freeze(on: boolean) {
    if (on === this.frozen) return;
    this.frozen = on;
    if (!on) this.recover();
  }

  private each() {
    return ([0, 1] as const).flatMap((s) => (this.human[s] ? this.sides[s].map((f, i) => ({ s, i, f })) : []));
  }
  /** Чи саме цей палець зараз у дорозі за командою */
  moving(s: PlSide, i: number) {
    return this.asks[s]?.slot === i;
  }
  /** Пальці, які зараз мають стояти нерухомо */
  private still() {
    return this.each().flatMap(({ s, i, f }) => (this.moving(s, i) ? [] : [f]));
  }

  private hit(p: GripPoint): number | null {
    const c = Math.round(p.col);
    const r = Math.round(p.row);
    if (c < 0 || c >= PL_COLS || r < 0 || r >= PL_ROWS) return null;
    return Math.hypot(p.col - c, p.row - r) <= HIT ? r * PL_COLS + c : null;
  }

  start(id: number, p: GripPoint) {
    const cell = this.hit(p);
    this.stray.set(id, cell);
    if (cell !== null) this.land(id, cell, true);
  }

  /** Дотик на тарілці: повертається загублений палець або виконується команда */
  private land(id: number, cell: number, fresh: boolean) {
    const home = this.each().find(({ f }) => f.cell === cell);
    if (home) {
      if (home.f.touch !== null) return;
      home.f.touch = id;
      home.f.lostAt = null;
      this.stray.delete(id);
      if (home.f.lifted) this.emit({ type: "back", side: home.s, slot: home.i });
      home.f.lifted = false;
      if (this.broken && this.still().every((f) => f.touch !== null)) {
        this.broken = false;
        this.emit({ type: "restored" });
      }
      return;
    }
    if (this.over || this.frozen) return;
    const waiting = ([0, 1] as const).filter((s) => this.asks[s]);
    if (!waiting.length) return;
    if (this.sides.flat().some((f) => f.cell === cell)) return void (fresh && this.emit({ type: "wrong", cell, why: "busy" }));
    if (this.eaten.has(cell)) return void (fresh && this.emit({ type: "wrong", cell, why: "empty" }));
    const s = waiting.find((x) => this.asks[x]!.color === this.board[cell]);
    if (s === undefined) return void (fresh && this.emit({ type: "wrong", cell, why: "color" }));
    const ask = this.asks[s]!;
    const old = ask.slot === null ? null : this.sides[s][ask.slot];
    // Старий палець ще стоїть: інакше команду виконав би будь-хто вільний
    if (old && old.touch !== null) return void (fresh && this.emit({ type: "wrong", cell, why: "lift" }));
    const next: GripFinger = { finger: ask.finger, cell, touch: id, lostAt: null, lifted: false };
    if (old) {
      this.eaten.add(old.cell);
      this.sides[s][ask.slot!] = next;
    } else this.sides[s].push(next);
    this.stray.delete(id);
    this.asks[s] = null;
    this.emit({ type: "put", n: this.n, side: s, cell });
  }

  move(id: number, p: GripPoint, now: number) {
    const held = this.each().find(({ f }) => f.touch === id);
    if (held) {
      const off = Math.hypot(p.col - plCol(held.f.cell), p.row - plRow(held.f.cell));
      if (off <= HOLD) return;
      this.release(held, now);
      this.stray.set(id, held.f.cell);
    }
    if (!this.stray.has(id)) return;
    const cell = this.hit(p);
    if (cell === this.stray.get(id)) return;
    this.stray.set(id, cell);
    if (cell !== null) this.land(id, cell, false);
  }

  end(id: number, now: number) {
    this.stray.delete(id);
    const held = this.each().find(({ f }) => f.touch === id);
    if (held) this.release(held, now);
    // Палець піднято, а поруч уже чекає новий на правильній тарілці
    for (const [other, cell] of [...this.stray]) if (cell !== null) this.land(other, cell, false);
  }

  private release({ s, i, f }: { s: PlSide; i: number; f: GripFinger }, now: number) {
    f.touch = null;
    f.lostAt = this.moving(s, i) || this.broken ? null : now;
  }

  /** touchcancel: телефон забрав усі дотики сам, гравці не винні */
  cancel() {
    this.stray.clear();
    const had = this.still().some((f) => f.touch !== null);
    for (const { f } of this.each()) f.touch = null;
    if (had && !this.over && !this.broken) this.fall();
  }

  private fall() {
    this.broken = true;
    for (const { f } of this.each()) {
      f.lostAt = null;
      f.lifted = false;
    }
    if (!this.frozen) this.emit({ type: "break" });
  }

  tick(now: number) {
    if (this.over || this.broken) return;
    for (const { s, i, f } of this.each()) {
      if (f.lostAt === null) continue;
      if (this.frozen) {
        f.lostAt = now;
        continue;
      }
      const away = now - f.lostAt;
      if (away > PL_BLINK_MS && !f.lifted) {
        f.lifted = true;
        this.emit({ type: "lift", side: s, slot: i });
      }
      if (away > PL_RETURN_MS) {
        this.over = true;
        return this.emit({ type: "slip", side: s, slot: i });
      }
    }
  }

  /** Куди зараз можна ставити палець: для підсвітки на телефоні */
  targets(): number[] {
    return ([0, 1] as const).flatMap((s) => {
      const a = this.asks[s];
      return a ? this.board.flatMap((c, i) => (c === a.color && !this.eaten.has(i) && !this.sides.flat().some((f) => f.cell === i) ? [i] : [])) : [];
    });
  }
}
