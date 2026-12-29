/** Чи те саме слово написали на телефоні: відмінок, чергування голосних, описка й неповна назва не заважають */
import { closeEnough, normalizeAnswer } from "../util.ts";

const ENDINGS = "яти ята ятам ятами ятах ят ами ями ові еві єві ого ому ими їми ій ої ів їв ей ам ям ах ях ою ею єю ем ом єм им ім их іх ий у ю а я о е є и і ї ь й".split(" ").sort((a, b) => b.length - a.length);
/** Службові слова всередині назв: самі по собі нічого не вгадують */
const SMALL = new Set(["від", "для", "над", "під", "при", "без"]);

const clean = (s: string) => normalizeAnswer(s).replace(/ґ/g, "г").replace(/'/g, "");

/** Основа без випадних і чергованих голосних: хрін — хрону, шкарпетка — шкарпеток — шкарпетці, гній — гною */
function bone(stem: string): string {
  const s = stem.replace(/ь$/, "").replace(/ц$/, "к").replace(/з$/, "г").replace(/с$/, "х");
  return s.replace(/[оеєії]([^аеєиіїоуюя])$/, "$1").replace(/[іо]$/, "*");
}

/** Усі основи, які лишаються, якщо зняти можливе закінчення */
function stems(w: string): Set<string> {
  const out = new Set<string>([w]);
  for (const e of ENDINGS) if (w.endsWith(e) && w.length - e.length >= 3) out.add(w.slice(0, -e.length));
  return new Set([...out].filter((s) => s.length >= 3).map(bone));
}

function sameWord(a: string, b: string): boolean {
  if (a === b) return true;
  // Довші слова прощають описку, коротким вона міняє зміст
  if (b.length >= 5 && closeEnough(a, b)) return true;
  const mine = stems(a);
  return [...stems(b)].some((s) => mine.has(s));
}

/**
 * 3 — слово в слово, 2 — те саме в іншій формі чи з опискою, 1 — частина назви («чоботи» замість «гумові чоботи»), 0 — ні.
 * known — слова, які в грі вже щось означають: «качка» не стане «тачкою» через одну літеру.
 */
export function trMatch(guess: string, word: string, known?: ReadonlySet<string>): 0 | 1 | 2 | 3 {
  const a = clean(guess);
  const b = clean(word);
  if (!a || !b) return 0;
  if (a.replace(/ /g, "") === b.replace(/ /g, "")) return 3;
  const same = known?.has(a) ? (x: string, y: string) => x === y : sameWord;
  const as = a.split(" ");
  const bs = b.split(" ");
  if (as.length === bs.length && as.every((x, i) => same(x, bs[i]))) return 2;
  const main = (l: string[]) => l.filter((x) => x.length >= 3 && !SMALL.has(x));
  // Одна спроба — одне слово: «кефір сметана самокат» нічого не вгадує
  return main(as).length && main(as).every((x) => main(bs).some((y) => same(x, y))) ? 1 : 0;
}

export const trKnown = (words: readonly string[]): ReadonlySet<string> => new Set(words.map(clean));

/** Котре зі слів мали на увазі; -1 — жодного. За рівної схожості виграє те, що стоїть раніше */
export function trFind(guess: string, words: readonly string[], known?: ReadonlySet<string>): number {
  let best = -1;
  let top = 0;
  words.forEach((w, i) => {
    const s = trMatch(guess, w, known);
    if (s > top) (top = s), (best = i);
  });
  return best;
}
