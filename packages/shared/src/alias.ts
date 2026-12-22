/**
 * «Австралійський еліас»: на ТВ — пояснення слова (підказки відкриваються поступово),
 * усі одночасно пишуть відгадку на телефонах. Перемагає той, хто вгадав найбільше слів.
 */

export type AliasLevel = "easy" | "medium" | "hard";
/** Вибір складності на всю гру: один рівень або «наростання» (легкий → середній → складний) */
export type AliasMode = AliasLevel | "ramp";

export interface AliasLevelInfo {
  title: string;
  emoji: string;
  text: string;
  /** Скільки триває одне слово, мс */
  wordMs: number;
  /** Коли відкривається кожна підказка, мс від початку слова */
  clueAt: number[];
  /** Коли показати кількість літер (null — не показувати) */
  lettersAt: number | null;
  /** Коли показати першу літеру (null — не показувати) */
  firstLetterAt: number | null;
}

export const ALIAS_LEVELS: Record<AliasLevel, AliasLevelInfo> = {
  easy: {
    title: "Легкий",
    emoji: "🟢",
    text: "Знайомі предмети й тварини, видно кількість літер, а згодом і першу",
    wordMs: 24_000,
    clueAt: [0, 7000, 14_000],
    lettersAt: 0,
    firstLetterAt: 17_000,
  },
  medium: {
    title: "Середній",
    emoji: "🟡",
    text: "Професії, місця й речі; кількість літер — після другої підказки",
    wordMs: 21_000,
    clueAt: [0, 7000, 14_000],
    lettersAt: 7000,
    firstLetterAt: null,
  },
  hard: {
    title: "Складний",
    emoji: "🔴",
    text: "Абстрактні поняття, менше часу й жодних літер",
    wordMs: 18_000,
    clueAt: [0, 6000, 12_000],
    lettersAt: null,
    firstLetterAt: null,
  },
};

export const ALIAS_MODES: Record<AliasMode, { title: string; emoji: string; text: string }> = {
  ramp: { title: "Наростання", emoji: "📈", text: "Раунд 1 — легкий, 2 — середній, 3 — складний" },
  easy: { title: ALIAS_LEVELS.easy.title, emoji: ALIAS_LEVELS.easy.emoji, text: ALIAS_LEVELS.easy.text },
  medium: { title: ALIAS_LEVELS.medium.title, emoji: ALIAS_LEVELS.medium.emoji, text: ALIAS_LEVELS.medium.text },
  hard: { title: ALIAS_LEVELS.hard.title, emoji: ALIAS_LEVELS.hard.emoji, text: ALIAS_LEVELS.hard.text },
};

export const ALIAS_MODE_ORDER: AliasMode[] = ["ramp", "easy", "medium", "hard"];

export type AliasPhase = "intro" | "roundIntro" | "word" | "reveal" | "scores" | "final";

export interface AliasWordView {
  /** Номер слова в раунді, з 1 */
  index: number;
  level: AliasLevel;
  /** Уже відкриті підказки */
  clues: string[];
  totalClues: number;
  /** Шаблон слова: «_ _ _ _», «к _ _ _» або null (ще не показуємо) */
  pattern: string | null;
  startedAt: number;
  endsAt: number;
  /** Золоте слово раунду: бали ×2 */
  golden: boolean;
  /** Скільки зараз дають за відгадку (без серії) */
  worth: number;
}

export interface AliasRevealView {
  word: string;
  /** Хто вгадав, у порядку швидкості */
  guessed: string[];
  gained: Record<string, number>;
}

export interface AliasAward {
  id: string;
  emoji: string;
  title: string;
  playerId: string;
  text: string;
}

export interface AliasPublic {
  phase: AliasPhase;
  serverNow: number;
  /** Таймер фази (голосування, заставка, слово) */
  timer: { endsAt: number; duration: number } | null;
  /** Скільки лишилось раунду */
  roundTimer: { endsAt: number; duration: number } | null;
  round: { number: number; total: number; level: AliasLevel } | null;
  mode: AliasMode | null;
  /** Голоси за складність (у вступі): playerId → режим */
  votes: Record<string, AliasMode>;
  word: AliasWordView | null;
  /** Хто вже вгадав поточне слово (по порядку) */
  guessed: string[];
  reveal: AliasRevealView | null;
  /** Сміливі версії повз ціль — летять на екран (без «гарячих», щоб не підказувати) */
  misses: { id: string; text: string }[];
  /** Скільки слів поспіль вгадано */
  streaks: Record<string, number>;
  /** Вгадано слів за гру */
  words: Record<string, number>;
  /** Вгадано слів за поточний раунд */
  roundWords: Record<string, number>;
  /** Бали за раунд (екран рахунку) */
  gained: Record<string, number>;
  awards: AliasAward[];
}

export type AliasVerdict = "right" | "close" | "wrong";

export interface AliasPrivate {
  /** Ключ поточного слова: щоб телефон знав, що слово змінилось */
  wordKey: string | null;
  guessed: boolean;
  /** Бали за це слово, коли вгадано */
  points: number;
  /** Останні спроби на це слово (нові — першими) */
  attempts: { text: string; verdict: AliasVerdict }[];
  myVote: AliasMode | null;
}

export type AliasAction = { t: "guess"; text: string } | { t: "vote"; mode: AliasMode };

export interface AliasWordData {
  level: AliasLevel;
  word: string;
  /** Інші прийнятні відгадки (синоніми, форми) */
  accept: string[];
  /** Підказки від найскладнішої до найпростішої (2–3) */
  clues: string[];
  note: string;
}

export const ALIAS_GUESS_MAX = 40;
export const ALIAS_POINTS = {
  /** За кожне вгадане слово */
  word: 100,
  /** Тому, хто вгадав першим (менше за слово: кількість слів важливіша) */
  first: 25,
  /** За кожну ще не відкриту підказку: ризикнути раніше — вигідніше */
  hidden: 50,
  /** Серія: за кожне слово поспіль, починаючи з другого, до максимуму */
  streak: 25,
  streakMax: 100,
} as const;

/** Бали за відгадане слово */
export function aliasPoints(o: { hidden: number; first: boolean; streak: number; golden: boolean }): number {
  const base = ALIAS_POINTS.word + o.hidden * ALIAS_POINTS.hidden + (o.first ? ALIAS_POINTS.first : 0);
  return base * (o.golden ? 2 : 1) + Math.min(ALIAS_POINTS.streakMax, Math.max(0, o.streak - 1) * ALIAS_POINTS.streak);
}

// ---------- Перевірка відгадки ----------

/** Нормалізація: регістр, апостроф, дефіси й пробіли; латинські двійники літер у кириличному слові */
const LATIN: Record<string, string> = { a: "а", c: "с", e: "е", i: "і", o: "о", p: "р", x: "х", y: "у", k: "к", m: "м", t: "т", h: "н", b: "в" };
export function normalizeGuess(s: string): string {
  let out = s.toLowerCase().normalize("NFC").replace(/ё/g, "е");
  if (/[а-яіїєґ]/.test(out)) out = out.replace(/[aceiopxykmthb]/g, (ch) => LATIN[ch] ?? ch);
  return out.replace(/[’ʼ'`´"«»\-–—\s.,!?]/g, "");
}

/** Відстань Левенштейна (кількість правок) */
export function editDistance(a: string, b: string): number {
  if (a === b) return 0;
  const prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let diag = prev[0];
    prev[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = prev[j];
      prev[j] = Math.min(prev[j] + 1, prev[j - 1] + 1, diag + (a[i - 1] === b[j - 1] ? 0 : 1));
      diag = tmp;
    }
  }
  return prev[b.length];
}

/** Скільки описок пробачаємо: короткі слова — точно, довгі — 1–2 літери */
function tolerance(len: number) {
  return len >= 9 ? 2 : len >= 5 ? 1 : 0;
}

/**
 * right — вгадав (з урахуванням синонімів, форм і дрібних описок);
 * close — «гаряче»: спільний корінь або 2–3 помилки.
 */
export function judgeGuess(guess: string, data: Pick<AliasWordData, "word" | "accept">): AliasVerdict {
  const g = normalizeGuess(guess);
  if (!g) return "wrong";
  let close = false;
  for (const target of [data.word, ...data.accept]) {
    const t = normalizeGuess(target);
    if (!t) continue;
    const d = editDistance(g, t);
    if (d <= tolerance(t.length)) return "right";
    let prefix = 0;
    while (prefix < g.length && prefix < t.length && g[prefix] === t[prefix]) prefix++;
    if (d <= Math.max(2, tolerance(t.length) + 1) || (prefix >= 4 && prefix >= t.length * 0.6)) close = true;
  }
  return close ? "close" : "wrong";
}

/** Корінь слова для перевірки, що підказка його не видає */
export function stemOf(word: string) {
  const n = normalizeGuess(word);
  return n.slice(0, Math.min(n.length, Math.max(4, n.length - 2)));
}

/** Шаблон для ТВ: літери ховаємо за «_», пробіли й дефіси лишаємо */
export function wordPattern(word: string, firstLetter: boolean) {
  let first = true;
  return [...word.toUpperCase()]
    .map((ch) => {
      if (/\s/.test(ch)) return "  ";
      if (/[-'’ʼ]/.test(ch)) return ch;
      if (first) {
        first = false;
        if (firstLetter) return ch;
      }
      return "_";
    })
    .join(" ")
    .replace(/\s{3,}/g, "   ");
}
