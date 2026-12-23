import { CW, type CwDir } from "@vechirka/shared";
import { commonWords } from "../words/dictionary.ts";
import { shuffle } from "../util.ts";
import type { CwEntry } from "./words.ts";

export interface Placed {
  e: CwEntry;
  x: number;
  y: number;
  dir: CwDir;
  n: number;
}
export interface Layout {
  words: Placed[];
  cols: number;
  rows: number;
  /** Скільки клітинок спільні */
  crossings: number;
}

type Spot = { x: number; y: number; dir: CwDir };

/** Чи стає слово на місце: сусідні клітинки порожні, на перетинах літери ті самі. Повертає кількість перетинів або -1 */
function fits(grid: Map<number, [string, number]>, word: string, { x, y, dir }: Spot, box: [number, number, number, number]): number {
  const [dx, dy] = dir === "h" ? [1, 0] : [0, 1];
  const ex = x + dx * (word.length - 1);
  const ey = y + dy * (word.length - 1);
  if (Math.max(box[2], ex) - Math.min(box[0], x) >= CW.cols || Math.max(box[3], ey) - Math.min(box[1], y) >= CW.rows) return -1;
  const at = (a: number, b: number) => grid.get(a * 1000 + b);
  if (at(x - dx, y - dy) || at(ex + dx, ey + dy)) return -1;
  let hits = 0;
  for (let i = 0; i < word.length; i++) {
    const [cx, cy] = [x + dx * i, y + dy * i];
    const c = at(cx, cy);
    if (c) {
      // Уздовж чужого слова лягати не можна: лише впоперек
      if (c[0] !== word[i] || c[1] & (dir === "h" ? 1 : 2)) return -1;
      hits++;
    } else if (at(cx + dy, cy + dx) || at(cx - dy, cy - dx)) return -1;
  }
  return hits;
}

function attempt(pool: CwEntry[], count: number, random: () => number): Layout | null {
  const grid = new Map<number, [string, number]>();
  const words: Omit<Placed, "n">[] = [];
  const box: [number, number, number, number] = [500, 500, 500, 500];
  let crossings = 0;
  const put = (e: CwEntry, s: Spot) => {
    for (let i = 0; i < e.word.length; i++) {
      const [x, y] = s.dir === "h" ? [s.x + i, s.y] : [s.x, s.y + i];
      const c = grid.get(x * 1000 + y);
      if (c) crossings++;
      grid.set(x * 1000 + y, [e.word[i], (c?.[1] ?? 0) | (s.dir === "h" ? 1 : 2)]);
      if (!words.length && !i) [box[0], box[1], box[2], box[3]] = [x, y, x, y];
      else [box[0], box[1], box[2], box[3]] = [Math.min(box[0], x), Math.min(box[1], y), Math.max(box[2], x), Math.max(box[3], y)];
    }
    words.push({ e, ...s });
  };
  const rest = shuffle(pool, random);
  const first = rest.findIndex((e) => e.word.length >= 6);
  put(rest.splice(Math.max(0, first), 1)[0], { x: 500, y: 500, dir: "h" });
  while (words.length < count) {
    let best: { k: number; s: Spot; score: number } | null = null;
    for (let k = 0; k < rest.length; k++) {
      const w = rest[k].word;
      for (const [key, [ch, dirs]] of grid) {
        if (dirs === 3) continue;
        const dir: CwDir = dirs & 1 ? "v" : "h";
        const [gx, gy] = [Math.floor(key / 1000), key % 1000];
        for (let i = 0; i < w.length; i++) {
          if (w[i] !== ch) continue;
          const s: Spot = dir === "h" ? { x: gx - i, y: gy, dir } : { x: gx, y: gy - i, dir };
          const hits = fits(grid, w, s, box);
          if (hits < 1) continue;
          const ex = s.x + (dir === "h" ? w.length - 1 : 0);
          const ey = s.y + (dir === "v" ? w.length - 1 : 0);
          const grow = Math.max(box[2], ex) - Math.min(box[0], s.x) - (box[2] - box[0]) + (Math.max(box[3], ey) - Math.min(box[1], s.y) - (box[3] - box[1])) * 1.4;
          const score = hits * 10 + w.length * 0.5 - grow * 0.8 + random() * 3;
          if (!best || score > best.score) best = { k, s, score };
        }
      }
    }
    if (!best) return null;
    put(rest.splice(best.k, 1)[0], best.s);
  }
  const placed = words.map((w) => ({ ...w, x: w.x - box[0], y: w.y - box[1], n: 0 })).sort((a, b) => a.y - b.y || a.x - b.x || (a.dir === "h" ? -1 : 1));
  let n = 0;
  placed.forEach((w, i) => {
    const prev = placed[i - 1];
    w.n = prev && prev.x === w.x && prev.y === w.y ? n : ++n;
  });
  return { words: placed, cols: box[2] - box[0] + 1, rows: box[3] - box[1] + 1, crossings };
}

/** Кросворд із count слів: кілька спроб, беремо найщільніший */
export function makeLayout(pool: CwEntry[], count: number, random: () => number): Layout {
  for (let want = count; want > 2; want--) {
    let best: Layout | null = null;
    for (let i = 0; i < 8; i++) {
      const l = attempt(shuffle(pool, random).slice(0, Math.max(60, count * 4)), want, random);
      if (l && (!best || l.crossings > best.crossings)) best = l;
    }
    if (best) return best;
  }
  throw new Error("кросворд не склався");
}

/** Сусіди кожного слова: [яке слово, моє місце, його місце] */
export function crossingsOf(words: Placed[]): [number, number, number][][] {
  const out: [number, number, number][][] = words.map(() => []);
  words.forEach((a, i) =>
    words.forEach((b, j) => {
      if (a.dir !== "h" || b.dir !== "v") return;
      const p = b.x - a.x;
      const q = a.y - b.y;
      if (p < 0 || p >= a.e.word.length || q < 0 || q >= b.e.word.length) return;
      out[i].push([j, p, q]);
      out[j].push([i, q, p]);
    }),
  );
  return out;
}

/** Кому які слова: порівну, а сусідні по змозі різним людям — тоді пляма завжди про двох */
export function dealWords(near: [number, number, number][][], ids: string[], random: () => number): string[] {
  let best: { deal: string[]; same: number } | null = null;
  for (let t = 0; t < 60; t++) {
    const bag = shuffle(near.map((_, i) => ids[i % ids.length]), random);
    const same = near.reduce((a, list, i) => a + list.filter(([j]) => bag[j] === bag[i]).length, 0);
    if (!best || same < best.same) best = { deal: bag, same };
    if (!same) break;
  }
  return best!.deal;
}

/** Літери, які легко сплутати на око чи в поспіху */
const TWIN: Record<string, string> = {
  а: "о", о: "а", е: "и", и: "е", і: "ї", ї: "і", у: "ю", ю: "у", я: "а", є: "е", б: "в", в: "б", г: "к", ґ: "к", к: "г", д: "т", т: "д", ж: "ш", ш: "ж", з: "с", с: "з", л: "м", м: "л", н: "м", п: "б", р: "л", ф: "в", х: "к", ц: "ч", ч: "ц", щ: "ш", й: "ї", ь: "й",
};
export const swapLetter = (word: string, at: number) => word.slice(0, at) + (TWIN[word[at]] ?? "о") + word.slice(at + 1);

let byLen: Map<number, string[]> | null = null;
function wordsOf(len: number): string[] {
  if (!byLen) {
    byLen = new Map();
    for (const w of commonWords().list) byLen.set(w.length, [...(byLen.get(w.length) ?? []), w]);
  }
  return byLen.get(len) ?? [];
}

/**
 * Готові підробки: тиха сходиться з усіма сусідами (її видає лише підказка), гучна ламає щонайменше одного.
 * Шукаємо справжні слова, найсхожіші на правильне; тихої може не бути — тоді міняємо літеру там, де ніхто не перетинає.
 */
export function makeFakes(answer: string, cross: number[], random: () => number): { text: string; loud: boolean }[] {
  const quiet: [number, string][] = [];
  const loud: [number, string][] = [];
  for (const w of wordsOf(answer.length)) {
    if (w === answer) continue;
    let same = 0;
    let broken = false;
    for (let i = 0; i < w.length; i++) if (w[i] === answer[i]) same++;
      else if (cross.includes(i)) broken = true;
    (broken ? loud : quiet).push([same + random() * 0.9, w]);
  }
  const top = (list: [number, string][], n: number) => list.sort((a, b) => b[0] - a[0]).slice(0, n).map((x) => x[1]);
  const free = [...answer].map((_, i) => i).filter((i) => !cross.includes(i));
  const q = top(quiet.filter(([s]) => s >= Math.ceil(answer.length / 2)), 1);
  if (!q.length && free.length) q.push(swapLetter(answer, free[Math.floor(random() * free.length)]));
  const l = top(loud, 3 - q.length);
  if (!l.length && cross.length) l.push(swapLetter(answer, cross[0]));
  return [...q.map((text) => ({ text, loud: false })), ...l.map((text) => ({ text, loud: true }))];
}
