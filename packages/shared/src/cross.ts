/** «Кросворд-диверсія»: спільний кросворд для нічного номера газети, а хтось із редакції його псує */

export type CwMode = "main" | "paranoia" | "blitz";
/** work — заповнюємо; desk — летючка: яке слово нести коректорові; proof — його вирок; vote — хто диверсант; print — друк; unmask — викриття */
export type CwPhase = "intro" | "role" | "work" | "desk" | "proof" | "vote" | "print" | "unmask" | "final";
export type CwDir = "h" | "v";

export const CW = {
  cols: 14,
  rows: 10,
  minLen: 3,
  maxLen: 9,
  /** Бали редактора за правильне слово; з підглянутою літерою — половина */
  word: 100,
  hinted: 50,
  /** Номер вийшов чистим (не більш як п'ята частина помилок) або стерпним (дві п'ятих) — кожному редакторові */
  clean: 150,
  fair: 50,
  cleanShare: 0.2,
  fairShare: 0.4,
  /** Голос за того, хто справді диверсант */
  catch: 150,
  /** Хто послав до коректора справжню помилку */
  proof: 50,
  /** Диверсантові: за помилку в друці й за порожнє місце */
  wrong: 60,
  empty: 30,
  /** Більше за зіпсований номер не дають: інакше виграє той, кому випала роль */
  spoilMax: 250,
  /** «Параноя»: усі ткнули пальцем у невинного */
  slander: 150,
} as const;

/** Номерів за гру, секунд на роботу до й після летючки, чи є коректор, премія диверсантові, якого не впіймали (без коректора втекти легше) */
export const CW_PLAN: Record<CwMode, { issues: number; first: number; second: number; proof: boolean; escape: number }> = {
  main: { issues: 2, first: 100, second: 55, proof: true, escape: 150 },
  paranoia: { issues: 2, first: 100, second: 55, proof: true, escape: 150 },
  blitz: { issues: 3, first: 80, second: 0, proof: false, escape: 80 },
};

export interface CwWord {
  /** Номер у сітці й напрямок */
  n: number;
  dir: CwDir;
  x: number;
  y: number;
  len: number;
  /** Чиє це слово; null — підказка вже на загалі й писати може будь-хто */
  owner: string | null;
  /** Що зараз стоїть на шпальті */
  text: string | null;
  /** Хто вписав */
  by: string | null;
  /** Підказка, якщо її вже знають усі */
  clue: string | null;
  /** Перевірив коректор: слово правильне, його вже не змінити */
  lock: boolean;
}

/** Рядок у друці: що стояло й що мало бути */
export interface CwLine {
  i: number;
  ok: boolean;
  text: string | null;
  answer: string;
  by: string | null;
}

export interface CwProof {
  i: number;
  ok: boolean;
  /** Що стояло до перевірки */
  text: string;
  by: string | null;
  /** Помилка не того, хто писав: літеру хтось підмінив потім */
  smudged: boolean;
}

export interface CwResult {
  /** Хто псував номер (у «Параної» буває нуль або двоє) */
  spies: string[];
  /** Кого назвала редакція; null — нікого */
  accused: string | null;
  caught: boolean;
  votes: Record<string, string | null>;
  /** Скільки літер підмінено потай */
  smudges: number;
  points: Record<string, number>;
}

export interface CwPublic {
  phase: CwPhase;
  mode: CwMode;
  timer: { endsAt: number; duration: number } | null;
  serverNow: number;
  order: string[];
  issue: number;
  issues: number;
  /** Перша чи друга робоча частина */
  part: 1 | 2;
  cols: number;
  rows: number;
  words: CwWord[];
  /** Хто здав свою роботу або вже проголосував */
  done: string[];
  proofs: CwProof[];
  lines: CwLine[];
  result: CwResult | null;
  bird: number | null;
  awards: { id: string; emoji: string; title: string; playerId: string; text: string }[];
}

export interface CwMine {
  i: number;
  clue: string;
  /** Підглянуті літери: місце → літера */
  hints: Record<number, string>;
  /** Лише диверсантові: як правильно й чим підмінити */
  answer?: string;
  fakes?: { text: string; loud: boolean }[];
}

export interface CwPrivate {
  spy: boolean;
  mine: CwMine[];
  /** Мій голос: слово на летючці або гравець */
  vote: string | null;
  /** Коли знову можна підмінити літеру (час сервера); null — не диверсант */
  smudgeAt: number | null;
  /** Яке слово я щойно підмінив */
  smudged: number;
}

export type CwAction =
  | { t: "write"; i: number; text: string }
  | { t: "hint"; i: number }
  | { t: "ready"; on: boolean }
  | { t: "smudge"; i: number; at: number }
  | { t: "pick"; i: number }
  | { t: "accuse"; id: string | null };

/** Літера як у клітинці: мала, ґ пишемо й як г */
export const cwClean = (s: string) =>
  s
    .toLocaleLowerCase("uk")
    .replace(/ё/g, "е")
    .replace(/[^а-щьюяєіїґ]/g, "");
export const cwSame = (a: string, b: string) => a.replace(/ґ/g, "г") === b.replace(/ґ/g, "г");
export const cwCell = (w: Pick<CwWord, "x" | "y" | "dir">, i: number): [number, number] => (w.dir === "h" ? [w.x + i, w.y] : [w.x, w.y + i]);
export const cwName = (w: Pick<CwWord, "n" | "dir">) => `${w.n} ${w.dir === "h" ? "по горизонталі" : "по вертикалі"}`;

export interface CwSquare {
  x: number;
  y: number;
  /** Номер, якщо тут починається слово */
  n: number | null;
  /** Які слова проходять: [номер слова у списку, місце літери] */
  at: [number, number][];
  /** Одна літера, дві різні (пляма) або жодної */
  letters: string[];
}

/** Клітинки сітки з того, що зараз вписано */
export function cwSquares(words: CwWord[]): CwSquare[] {
  const map = new Map<string, CwSquare>();
  words.forEach((w, i) => {
    for (let k = 0; k < w.len; k++) {
      const [x, y] = cwCell(w, k);
      const key = `${x},${y}`;
      const sq = map.get(key) ?? { x, y, n: null, at: [], letters: [] };
      if (!k) sq.n = w.n;
      sq.at.push([i, k]);
      if (w.text && !sq.letters.some((l) => cwSame(l, w.text![k]))) sq.letters.push(w.text[k]);
      map.set(key, sq);
    }
  });
  return [...map.values()].sort((a, b) => a.y - b.y || a.x - b.x);
}
/** Клітинки, де два слова не сходяться */
export const cwBlots = (words: CwWord[]) => cwSquares(words).filter((s) => s.letters.length > 1);
/** Коли на друці з'являється i-й рядок, частка тривалості */
export const cwPrintAt = (i: number, n: number) => 0.08 + (0.74 * i) / Math.max(1, n);
