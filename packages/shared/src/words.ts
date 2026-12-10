/**
 * «Перегони слів»: спільна сітка літер, усі шукають слова одночасно.
 * Слово з сусідніх клітинок (і по діагоналі), кожна клітинка — раз.
 * Хто перший знайшов слово — забирає його; клітинки слова фарбуються в його колір
 * (навіть чужі — «перефарбовує»). Наприкінці раунду — бали за свої клітинки.
 */

export type WordsPhase = "intro" | "play" | "roundEnd" | "final";

export const WORDS_SIZE = 5;
export const WORDS_MIN = 3;
export const WORDS_MAX = 9;
export const WORDS_ROUNDS = 3;
/** Множник балів за раунд: фінальний — подвійний */
export const WORDS_MULTIPLIERS = [1, 1, 2];
/** Бал за кожну свою клітинку наприкінці раунду */
export const WORDS_CELL_POINTS = 40;

/** Бали за слово за довжиною */
export function wordPoints(len: number): number {
  const table: Record<number, number> = { 3: 100, 4: 200, 5: 350, 6: 550, 7: 800, 8: 1100, 9: 1500 };
  return table[Math.min(WORDS_MAX, len)] ?? 0;
}

/** Чи сусідні клітинки (по діагоналі теж) */
export function wordsAdjacent(a: number, b: number, size = WORDS_SIZE): boolean {
  const ax = a % size;
  const ay = Math.floor(a / size);
  const bx = b % size;
  const by = Math.floor(b / size);
  return a !== b && Math.abs(ax - bx) <= 1 && Math.abs(ay - by) <= 1;
}

export interface WordsFound {
  word: string;
  by: string;
  cells: number[];
  points: number;
  /** Скільки чужих клітинок перефарбовано */
  steals: number;
  /** Пройшло через золоту клітинку (бали ×2) */
  gold: boolean;
  /** Мс від початку раунду */
  at: number;
}

export interface WordsAward {
  id: string;
  emoji: string;
  title: string;
  playerId: string;
  text: string;
}

export interface WordsPublic {
  phase: WordsPhase;
  round: number;
  totalRounds: number;
  multiplier: number;
  timer: { endsAt: number; duration: number } | null;
  serverNow: number;
  /** Літери сітки рядками (WORDS_SIZE × WORDS_SIZE), великими */
  grid: string[];
  /** Золота клітинка: слово через неї — ×2 */
  gold: number;
  /** Чия клітинка (id гравця) */
  owners: (string | null)[];
  /** Знайдені в цьому раунді слова, по черзі */
  found: WordsFound[];
  /** Скільки слів узагалі є в сітці */
  total: number;
  /** Кінець раунду: кілька слів, яких ніхто не знайшов */
  missed: string[];
  /** Кінець раунду: бали за слова й за клітинки */
  wordPts: Record<string, number>;
  cellPts: Record<string, number>;
  /** Колір гравця — індекс у палітрі (за порядком входу) */
  colors: Record<string, number>;
  awards: WordsAward[];
}

export type WordsVerdict = "ok" | "taken" | "mine" | "unknown" | "short" | "path";

export interface WordsPrivate {
  /** Відповідь на останнє слово; seq — щоб телефон знав, що прийшла нова */
  last: { seq: number; word: string; verdict: WordsVerdict; points: number; by?: string } | null;
}

export type WordsAction = { type: "word"; cells: number[] };

export const WORDS_COLORS = ["#ff4d4f", "#40a9ff", "#ffc53d", "#73d13d", "#b37feb", "#ff85c0", "#36cfc9", "#ff9c3d"] as const;
