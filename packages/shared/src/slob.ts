/** «Розгільдяй» (у режимі 18+ — «Розпиздяй»): дві стадії, козир з останньої непікової карти, програє той, хто лишився з картами */

export type SlobMode = "d36" | "d52";
export type SlobPhase = "intro" | "deal" | "draw" | "trump" | "play" | "loser" | "final";

/** Масті: 0 ♠, 1 ♥, 2 ♦, 3 ♣ */
export type SlobSuit = 0 | 1 | 2 | 3;
export const SLOB_SUITS: { sign: string; title: string; red: boolean }[] = [
  { sign: "♠", title: "піка", red: false },
  { sign: "♥", title: "чирва", red: true },
  { sign: "♦", title: "бубна", red: true },
  { sign: "♣", title: "трефа", red: false },
];
/** Карта одним числом: масть × 20 + номінал (2…14, де 11 — валет, 14 — туз) */
export type SlobCard = number;
export const slobCard = (suit: number, rank: number): SlobCard => suit * 20 + rank;
export const slobSuit = (c: SlobCard) => Math.floor(c / 20) as SlobSuit;
export const slobRank = (c: SlobCard) => c % 20;
const FACES: Record<number, string> = { 11: "В", 12: "Д", 13: "К", 14: "Т" };
export const slobFace = (c: SlobCard) => FACES[slobRank(c)] ?? String(slobRank(c));
export const slobName = (c: SlobCard) => slobFace(c) + SLOB_SUITS[slobSuit(c)].sign;

/** Наймолодший номінал колоди */
export const slobLow = (mode: SlobMode) => (mode === "d52" ? 2 : 6);
export function slobDeck(mode: SlobMode): SlobCard[] {
  const from = slobLow(mode);
  return [0, 1, 2, 3].flatMap((s) => Array.from({ length: 15 - from }, (_, i) => slobCard(s, from + i)));
}

/** Чи продовжує карта стопку при роздачі: рівно на один номінал старша, масть байдужа. На туза йде наймолодша, і лік починається знову */
export const slobFits = (c: SlobCard, top: SlobCard, mode: SlobMode) => slobRank(c) === (slobRank(top) === 14 ? slobLow(mode) : slobRank(top) + 1);

/** Чи б'є карта ту, що зверху: старша тієї ж масті або козир. Піку козир не бере: її криє лише старша піка */
export function slobBeats(c: SlobCard, top: SlobCard, trump: SlobSuit | null): boolean {
  if (slobSuit(c) === slobSuit(top)) return slobRank(c) > slobRank(top);
  return trump !== null && slobSuit(c) === trump && slobSuit(top) !== 0;
}

/** Порядок карт у руці: козирі скраю праворуч, далі за мастю й номіналом */
export function slobSort(hand: SlobCard[], trump: SlobSuit | null): SlobCard[] {
  const key = (c: SlobCard) => (trump !== null && slobSuit(c) === trump ? 1000 : 0) + c;
  return [...hand].sort((a, b) => key(a) - key(b));
}

export const SLOB = {
  minPlayers: 2,
  maxPlayers: 6,
  closed: 2,
  /** Бали першому, хто скинув усе; далі рівними сходинками до нуля */
  top: 300,
  bet: 40,
} as const;
export const slobPoints = (place: number, players: number) => Math.round((SLOB.top * (players - place)) / Math.max(1, players - 1) / 10) * 10;

/** Як звати того, хто програв */
export const slobWord = (adult: boolean) => (adult ? "Розпиздяй" : "Розгільдяй");

export interface SlobSeat {
  id: string;
  /** Скільки закритих карт ще лежить на столі; відкриті альбатросом показані */
  closed: (SlobCard | null)[];
  /** Відкрита стопка (перший етап), верхня — остання */
  stack: SlobCard[];
  /** Скільки карт у руках (другий етап) */
  hand: number;
  /** Яким за ліком усе скинуто */
  place: number | null;
}

/** Карта, яку зараз можна віддати, і стопки, що вона продовжує */
export interface SlobOffer {
  card: SlobCard;
  to: string[];
}

/** Остання подія — за нею ТВ пускає карти в політ */
export interface SlobEvent {
  n: number;
  kind: "own" | "gift" | "lead" | "beat" | "take";
  by: string;
  to: string | null;
  card: SlobCard;
  /** Після ходу: руки спорожніли, і взято закриті карти / усе скинуто */
  after: "closed" | "out" | null;
}

export interface SlobAward {
  id: string;
  emoji: string;
  title: string;
  playerId: string;
  text: string;
}

export interface SlobPublic {
  phase: SlobPhase;
  mode: SlobMode;
  adult: boolean;
  timer: { endsAt: number; duration: number } | null;
  serverNow: number;
  dealer: string;
  /** За годинниковою стрілкою */
  seats: SlobSeat[];
  turn: string | null;
  /** Скільки карт лишилось у колоді */
  stock: number;
  /** Щойно витягнута карта, яка ще не лягла */
  drawn: SlobCard | null;
  /** Що той, чий хід, може віддати: витягнуту карту й верхню зі своєї стопки */
  offers: SlobOffer[];
  /** Козир; null — ще невідомо */
  trump: SlobSuit | null;
  trumpCard: SlobCard | null;
  /** Піки, що вийшли з колоди після козиря: піка козирем не буває */
  skipped: SlobCard[];
  /** Стопка, що розігрується: верхня — остання */
  pile: { card: SlobCard; by: string }[];
  /** Скільки карт на столі дають «бито»: стільки, скільки гравців ще з картами */
  need: number;
  /** Стопку побито по колу, вона йде у відбій */
  swept: boolean;
  discard: number;
  event: SlobEvent | null;
  loser: string | null;
  /** З чим лишився розгільдяй: рука й закриті */
  leftover: SlobCard[];
  awards: SlobAward[];
}

export interface SlobPrivate {
  hand: SlobCard[];
  /** Чим можна ходити чи битися просто зараз */
  can: SlobCard[];
  /** Що від тебе треба: тягнути, віддати чи лишити собі, ходити чи битися */
  step: "pull" | "put" | "lead" | "beat" | null;
}

export type SlobAction = { t: "pull" } | { t: "give"; card: SlobCard; to: string } | { t: "keep" } | { t: "play"; card: SlobCard } | { t: "take" };
