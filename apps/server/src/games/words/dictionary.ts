import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { WORDS_MAX, WORDS_MIN, WORDS_SIZE, wordsAdjacent } from "@vechirka/shared";

/**
 * Український словник Hunspell (пакет dictionary-uk, GPL-3.0, не копіюємо до репозиторію).
 * Беремо початкові форми з малої літери (без власних назв і скорочень), 3–9 літер, без дефісів і апострофів.
 */
export interface WordList {
  has(word: string): boolean;
  hasPrefix(prefix: string): boolean;
  size: number;
  /** Усі слова в тому порядку, як у джерелі */
  list: string[];
}

let cache: WordList | null = null;
let commonCache: WordList | null = null;

/**
 * Вживані слова (≈6 тис.): частотний список із субтитрів, відфільтрований словником ВЕСУМ
 * (лише початкові форми, без рідкісних, застарілих, жаргонних і грубих). Див. scripts/build-common-words.mjs.
 * З них будуємо сітку й показуємо, що можна було знайти; приймаємо ж будь-яке слово зі словника.
 */
export function commonWords(): WordList {
  if (commonCache) return commonCache;
  const file = join(dirname(fileURLToPath(import.meta.url)), "../../../assets/uk-common-words.txt");
  const words = readFileSync(file, "utf8")
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith("#"));
  commonCache = fromWords(words);
  return commonCache;
}

export function ukWords(): WordList {
  if (cache) return cache;
  const dir = dirname(createRequire(import.meta.url).resolve("dictionary-uk"));
  const text = readFileSync(join(dir, "index.dic"), "utf8");
  const re = new RegExp(`^[а-щьюяєіїґ]{${WORDS_MIN},${WORDS_MAX}}$`);
  const set = new Set<string>();
  for (const line of text.split("\n")) {
    const w = line.split("/")[0].trim();
    if (re.test(w) && /[аеиіоуяюєї]/.test(w)) set.add(w);
  }
  cache = fromWords([...set]);
  return cache;
}

/** Список слів (для тестів — свій маленький) */
export function fromWords(words: string[]): WordList {
  const set = new Set(words);
  const sorted = [...set].sort();
  return {
    has: (w) => set.has(w),
    hasPrefix: (p) => {
      let lo = 0;
      let hi = sorted.length;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (sorted[mid] < p) lo = mid + 1;
        else hi = mid;
      }
      return lo < sorted.length && sorted[lo].startsWith(p);
    },
    size: set.size,
    list: [...set],
  };
}

/** Частоти літер (≈ українська мова; ґ, щ і ф — рідко) */
const FREQ: [string, number][] = [
  ["о", 94], ["а", 80], ["н", 65], ["и", 60], ["і", 56], ["т", 55], ["е", 50], ["в", 46], ["р", 46], ["с", 42],
  ["к", 39], ["л", 36], ["у", 34], ["д", 34], ["м", 31], ["п", 29], ["я", 22], ["з", 22], ["ь", 15], ["г", 16],
  ["б", 16], ["ч", 12], ["х", 10], ["й", 10], ["ж", 9], ["ш", 9], ["ю", 7], ["ц", 7], ["є", 5], ["ї", 6], ["ф", 3], ["щ", 3],
];
const FREQ_SUM = FREQ.reduce((s, [, n]) => s + n, 0);
const VOWELS = new Set([..."аеиіоуяюєї"]);

export function randomLetter(random: () => number) {
  let r = random() * FREQ_SUM;
  for (const [l, n] of FREQ) if ((r -= n) < 0) return l;
  return "о";
}

/** Усі слова, які можна скласти на сітці (малими літерами) */
export function solveGrid(grid: string[], words: WordList, size = WORDS_SIZE): Set<string> {
  const out = new Set<string>();
  const used = new Array(grid.length).fill(false);
  const dfs = (i: number, prefix: string) => {
    const s = prefix + grid[i].toLowerCase();
    if (!words.hasPrefix(s)) return;
    if (s.length >= WORDS_MIN && words.has(s)) out.add(s);
    if (s.length >= WORDS_MAX) return;
    used[i] = true;
    for (let j = 0; j < grid.length; j++) if (!used[j] && wordsAdjacent(i, j, size)) dfs(j, s);
    used[i] = false;
  };
  for (let i = 0; i < grid.length; i++) dfs(i, "");
  return out;
}

/** Сітка з доброю кількістю слів: кілька спроб, беремо найкращу */
export function makeGrid(random: () => number, words: WordList, size = WORDS_SIZE): { grid: string[]; all: Set<string> } {
  let best: { grid: string[]; all: Set<string>; score: number } | null = null;
  for (let attempt = 0; attempt < 40; attempt++) {
    const grid: string[] = [];
    while (grid.length < size * size) {
      const l = randomLetter(random);
      // Не більше двох однакових літер і ь не більше одного
      if (grid.filter((x) => x === l).length >= (l === "ь" ? 1 : 2)) continue;
      grid.push(l);
    }
    const vowels = grid.filter((l) => VOWELS.has(l)).length;
    if ((vowels < 8 || vowels > 12) && attempt < 30) continue;
    const all = solveGrid(grid, words, size);
    const long = [...all].filter((w) => w.length >= 6).length;
    const score = Math.min(all.size, 140) + Math.min(long, 10) * 8;
    if (!best || score > best.score) best = { grid, all, score };
    if (all.size >= 80 && long >= 4) break;
  }
  return { grid: best!.grid.map((l) => l.toUpperCase()), all: best!.all };
}
