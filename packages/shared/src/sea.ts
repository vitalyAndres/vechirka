/**
 * «Морський бій: спільне море». Усі флоти — на одному полі. Раунди одночасні:
 * кожен обирає клітинку на телефоні, постріли летять разом. У морі заховані скарби
 * з фішечками й міни; іноді море влаштовує падлянки (туман, шторм, кракен…).
 * Промах не марний: клітинка показує, скільки палуб ховається довкола, — тож далі стріляють уже не навмання.
 */

export type SeaPhase = "intro" | "place" | "event" | "aim" | "resolve" | "final";

/** Фішечки: змінюють постріл. Падлянки: діють на іншого гравця (постріл лишається звичайним). */
export type SeaCardKind = "bomb" | "salvo" | "double" | "radar" | "ink" | "hook" | "whirl" | "torpedo";
export type SeaEventKind = "fog" | "storm" | "kraken" | "gold" | "magnet" | "drift" | "flare";

export const SEA_CARDS: Record<SeaCardKind, { emoji: string; title: string; text: string; target: "cell" | "player"; nasty?: boolean }> = {
  bomb: { emoji: "💣", title: "Бомба", text: "Б'є хрестом: клітинка й чотири сусідні", target: "cell" },
  salvo: { emoji: "🔥", title: "Залп", text: "Три постріли в ряд (можна повернути)", target: "cell" },
  double: { emoji: "🎯", title: "Подвійний", text: "Два постріли в будь-які клітинки", target: "cell" },
  radar: { emoji: "📡", title: "Радар", text: "Замість пострілу: скільки палуб у квадраті 3×3 (бачите лише ви)", target: "cell" },
  torpedo: { emoji: "🚀", title: "Торпеда", text: "Пливе рядком зліва направо, доки в щось не влучить", target: "cell" },
  ink: { emoji: "🦑", title: "Чорнило", text: "Падлянка: наступного раунду суперник стріляє наосліп", target: "player", nasty: true },
  hook: { emoji: "🪝", title: "Абордаж", text: "Падлянка: вкрасти фішечку в суперника", target: "player", nasty: true },
  whirl: { emoji: "🌀", title: "Вир", text: "Падлянка: наступний постріл суперника віднесе вбік", target: "player", nasty: true },
};

export const SEA_EVENTS: Record<SeaEventKind, { emoji: string; title: string; text: string }> = {
  fog: { emoji: "🌫️", title: "Туман", text: "Постріли цього раунду можуть зісковзнути на сусідню клітинку" },
  storm: { emoji: "⛈️", title: "Шторм", text: "Хвилі змили половину позначок «мимо» — там знову невідомо" },
  kraken: { emoji: "🐙", title: "Кракен", text: "Кракен напав на флот лідера!" },
  gold: { emoji: "✨", title: "Золотий залп", text: "Усі бали цього раунду ×2" },
  magnet: { emoji: "🧲", title: "Магнітна буря", text: "Постріл поруч із кораблем притягується до нього" },
  flare: { emoji: "🎇", title: "Сигнальна ракета", text: "Ракета освітила шматок моря: усі бачать, хто там ховається. Хутко стріляйте — або тікайте" },
  drift: { emoji: "🌊", title: "Течія", text: "Течія підхопила один із цілих кораблів кожного флоту й перенесла деінде" },
};

/** Режими: звичайна партія на 12 раундів або «До талого» — поки на плаву не лишиться один флот */
export type SeaMode = "rounds" | "last";
export const SEA_MODES: Record<SeaMode, { emoji: string; title: string; text: string }> = {
  rounds: { emoji: "⏱️", title: "12 раундів", text: "Класика: перемагає той, у кого більше балів після 12 раундів" },
  last: { emoji: "🔥", title: "До талого", text: "Без ліміту раундів: б'ємося, поки на плаву не лишиться один флот" },
};
/** «До талого»: після 12-го раунду кожні 3 раунди всім підвозять фішечку, щоб бій не затягувався */
export const SEA_SUPPLY_EVERY = 3;
/** «До талого»: запобіжник від нескінченної гри */
export const SEA_LAST_CAP = 60;

/** Розмір моря й флот від кількості гравців */
export function seaSize(players: number) {
  return players <= 2 ? 9 : players <= 3 ? 10 : players <= 5 ? 12 : 14;
}
export const SEA_FLEET = [3, 2, 2, 1];
export const SEA_REROLLS = 5;
export const SEA_HAND_MAX = 3;

export const SEA_POINTS = {
  hit: 100,
  /** За потоплений корабель: за кожну палубу; ділять усі, хто цього раунду в нього влучив */
  sinkPerDeck: 100,
  /** Знищено останній корабель флоту (теж ділять) */
  fleet: 300,
  mine: -150,
  friendly: -100,
  /** Наприкінці: за кожну вцілілу палубу */
  survivor: 100,
  /** Останній флот на плаву */
  lastAfloat: 500,
  /** Серія: влучання кілька раундів поспіль — за кожен крок, до максимуму */
  streak: 50,
  streakMax: 200,
  /** Влучання у флот лідера, за чию голову призначено нагороду */
  bounty: 50,
  /** Влучання в купецький корабель */
  merchant: 150,
};

/** Нагорода за голову лідера — з цього раунду */
export const SEA_BOUNTY_FROM = 4;
/** Купець: з якого раунду, як часто, скільки палуб і на скільки клітинок пливе за раунд */
export const SEA_MERCHANT = { from: 3, every: 5, len: 3, min: 1, max: 3 } as const;
/** Сигнальна ракета: сторона освітленого квадрата */
export const SEA_FLARE = 4;

/** «Маневр»: замість пострілу перевести цілий корабель на кілька клітинок; скільки разів за гру */
export const SEA_MOVES = 2;
export const SEA_MOVE_STEPS = 2;
/** Напрями маневру: угору, праворуч, униз, ліворуч */
export const SEA_DIRS = [
  { emoji: "⬆️", title: "Угору", dr: -1, dc: 0 },
  { emoji: "➡️", title: "Праворуч", dr: 0, dc: 1 },
  { emoji: "⬇️", title: "Униз", dr: 1, dc: 0 },
  { emoji: "⬅️", title: "Ліворуч", dr: 0, dc: -1 },
] as const;

export const SEA_COLORS = ["#ff4d4f", "#40a9ff", "#ffc53d", "#73d13d", "#b37feb", "#ff85c0", "#36cfc9", "#ff9c3d"] as const;

/**
 * Клітинка моря (що відомо всім):
 * "" — невідомо, "m" — мимо, "h" — влучання, "s" — потоплено, "x" — міна, "t" — скарб, "b" — щит відбив
 */
export type SeaCell = "" | "m" | "h" | "s" | "x" | "t" | "b";

export type SeaShotResult = "miss" | "hit" | "sunk" | "mine" | "treasure" | "shield" | "own" | "repeat" | "merchant";

export interface SeaShotView {
  by: string;
  /** Куди цілили й куди влучило (після туману, виру, магніту) */
  aimed: number[];
  cells: number[];
  results: SeaShotResult[];
  card: SeaCardKind | null;
  /** Падлянка: на кого */
  target: string | null;
  /** Знахідка в скарбі */
  found: SeaCardKind | null;
  points: number;
  /** Абордаж: що вкрали */
  stolen?: SeaCardKind | null;
  /** «Маневр» замість пострілу */
  move?: boolean;
  /** Серія влучань поспіль (від двох) */
  streak?: number;
  /** Коли снаряд долітає — мс від початку розбору */
  at: number;
  /** Скільки додала нагорода за голову лідера */
  bounty?: number;
}

/** Купецький корабель: видно всім, пливе рядком; де опиниться за раунд — не знає ніхто */
export interface SeaMerchant {
  cells: number[];
  /** Де стояв до цього раунду (для анімації) */
  from: number[];
  /** Пробиті палуби: номери від першої клітинки */
  hits: number[];
  dir: 1 | -1;
  sunk: boolean;
}

export interface SeaAward {
  id: string;
  emoji: string;
  title: string;
  playerId: string;
  text: string;
}

export interface SeaPublic {
  phase: SeaPhase;
  timer: { endsAt: number; duration: number } | null;
  serverNow: number;
  size: number;
  round: number;
  /** 0 — без ліміту («До талого») */
  totalRounds: number;
  /** Обраний режим (до початку бою — null) і голоси за режим */
  mode: SeaMode | null;
  votes: Record<string, SeaMode>;
  /** «До талого»: цього раунду всім підвезли фішечку */
  supply: boolean;
  event: SeaEventKind | null;
  /** Кракен: які клітинки зачепив */
  kraken: number[];
  cells: SeaCell[];
  /** Чий корабель у відкритій клітинці (влучання/потоплено/щит) */
  owners: Record<number, string>;
  sunk: { owner: string; cells: number[] }[];
  shots: SeaShotView[];
  /** Палуби на плаву / усього; скільки фішечок у руці */
  fleets: Record<string, { alive: number; total: number; cards: number; shield: boolean; ships: { len: number; hits: number }[] }>;
  /** Гідрофон: скільки палуб на плаву в сусідніх клітинках довкола відкритої порожньої */
  near: Record<number, number>;
  merchant: SeaMerchant | null;
  /** За чий флот призначено нагороду */
  bounty: string | null;
  /** Ракета: освітлений квадрат і палуби в ньому */
  flare: { area: number[]; decks: number[] } | null;
  colors: Record<string, number>;
  /** Хто вже готовий / прицілився */
  done: string[];
  /** Під падлянками цього раунду */
  inked: string[];
  whirled: string[];
  multiplier: number;
  awards: SeaAward[];
}

export interface SeaShip {
  cells: number[];
  hits: number[];
}

export interface SeaPrivate {
  ships: SeaShip[];
  hand: SeaCardKind[];
  shield: boolean;
  rerolls: number;
  ready: boolean;
  /** Ціль цього раунду (якщо вже обрано) */
  aim: { cells: number[]; card: SeaCardKind | null; target: string | null } | null;
  /** Скільки маневрів лишилось; обраний цього раунду маневр і чим закінчився попередній */
  moves: number;
  move: { cell: number; dir: number } | null;
  moved: { steps: number; found: SeaCardKind | null; mine: boolean } | null;
  /** На старті бою місце було зайняте — корабель зсунуло поруч */
  nudged: boolean;
  /** Чорнило: море не видно */
  inked: boolean;
  /** Результати радара: центр і скільки палуб у 3×3 */
  radar: { center: number; count: number; round: number }[];
}

export type SeaAction =
  | { type: "reroll" }
  /** Поставити свій корабель: cell — його верхня або ліва клітинка */
  | { type: "place"; ship: number; cell: number; vertical: boolean }
  | { type: "ready" }
  | { type: "mode"; mode: SeaMode }
  | { type: "move"; cell: number; dir: number }
  | { type: "aim"; cell: number; card?: SeaCardKind; cell2?: number; vertical?: boolean; target?: string };

/** Клітинки, у які б'є постріл із фішечкою (без торпеди — вона пливе) */
export function seaPattern(size: number, cell: number, card: SeaCardKind | null, opts: { cell2?: number; vertical?: boolean } = {}): number[] {
  const r = Math.floor(cell / size);
  const c = cell % size;
  const at = (rr: number, cc: number) => (rr >= 0 && rr < size && cc >= 0 && cc < size ? rr * size + cc : -1);
  let out: number[];
  if (card === "bomb") out = [at(r, c), at(r - 1, c), at(r + 1, c), at(r, c - 1), at(r, c + 1)];
  else if (card === "salvo") out = opts.vertical ? [at(r - 1, c), at(r, c), at(r + 1, c)] : [at(r, c - 1), at(r, c), at(r, c + 1)];
  else if (card === "double") out = [cell, opts.cell2 ?? -1];
  else if (card === "torpedo") out = Array.from({ length: size }, (_, i) => r * size + i);
  else out = [cell];
  return [...new Set(out.filter((x) => x >= 0))];
}

/** Квадрат 3×3 навколо клітинки */
export function seaArea(size: number, cell: number): number[] {
  const r = Math.floor(cell / size);
  const c = cell % size;
  const out: number[] = [];
  for (let dr = -1; dr <= 1; dr++)
    for (let dc = -1; dc <= 1; dc++) {
      const rr = r + dr;
      const cc = c + dc;
      if (rr >= 0 && rr < size && cc >= 0 && cc < size) out.push(rr * size + cc);
    }
  return out;
}

/** Клітинки корабля від верхньої/лівої; null — не вміщається */
export function seaShipCells(size: number, cell: number, len: number, vertical: boolean): number[] | null {
  const r = Math.floor(cell / size);
  const c = cell % size;
  if (cell < 0 || (vertical ? r : c) + len > size) return null;
  return Array.from({ length: len }, (_, i) => (vertical ? cell + i * size : cell + i));
}

/** Чи можна поставити корабель так, щоб не торкався інших своїх */
export function seaCanPlace(size: number, ships: SeaShip[], index: number, cells: number[]): boolean {
  const near = new Set(ships.flatMap((s, i) => (i === index ? [] : s.cells.flatMap((c) => seaArea(size, c)))));
  return cells.every((c) => !near.has(c));
}
