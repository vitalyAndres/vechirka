import fs from "node:fs";
import path from "node:path";
import { brotliDecompressSync } from "node:zlib";
import { AFTER_PREPOSITION, FIXES, GENITIVE, LOCATIVE } from "./stressFixes.ts";

/**
 * Наголоси для Supertonic: без підказки модель хибно наголошує приблизно кожне шосте слово (140 окремих слів: 83 % правильно, зі знаком — 91 %), а знак
 * наголосу (U+0301 після голосної) розуміє. Інші рушії не розуміють: Edge на ньому ковтає саму голосну.
 *
 * Словник — 2,8 млн словоформ із ukrainian-word-stress (MIT), формат — у scripts/build-stress.py. Двозначних слів
 * («за́мок» і «замо́к») у ньому нема: їх читає модель за змістом, а де вона плутає — stressFixes.ts або знак у самому тексті.
 */

export const ACUTE = "\u0301";
const VOWEL = /[аеєиіїоуюя]/;
const LETTERS = "'-абвгґдеєжзиіїйклмнопрстуфхцчшщьюя";
const CODE = new Map([...LETTERS].map((c, i) => [c, i + 1]));
const BLOCK = 64;
const FILE = path.resolve(import.meta.dirname, "../../assets/uk-stress.bin.br");

let data: Buffer | null = null;
/** Де починається кожне 64-те слово */
let starts: number[] = [];

function load(): Buffer {
  if (data) return data;
  const d = brotliDecompressSync(fs.readFileSync(FILE));
  for (let i = 0, n = 0; i < d.length; n++) {
    if (n % BLOCK === 0) starts.push(i);
    i++;
    while (d[i] < 64) i++;
    i += 2;
  }
  return (data = d);
}

const compare = (a: number[], b: number[]) => {
  for (let i = 0; i < a.length && i < b.length; i++) if (a[i] !== b[i]) return a[i] - b[i];
  return a.length - b.length;
};

/** Котра за ліком голосна наголошена (від нуля); null — слова немає або воно двозначне */
export function lookup(word: string): number | null {
  const want: number[] = [];
  for (const c of word) {
    const k = CODE.get(c);
    if (!k) return null;
    want.push(k);
  }
  const d = load();
  /** Читає слово з місця i, маючи попереднє в prev; повертає місце номера голосної */
  const read = (i: number, prev: number[]) => {
    prev.length = d[i++];
    while (d[i] < 64) prev.push(d[i++]);
    prev.push(d[i] - 64);
    return i + 1;
  };
  let lo = 0;
  let hi = starts.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    const first: number[] = [];
    read(starts[mid], first);
    if (compare(first, want) <= 0) lo = mid;
    else hi = mid - 1;
  }
  const cur: number[] = [];
  for (let i = starts[lo], n = 0; n < BLOCK && i < d.length; n++) {
    const at = read(i, cur);
    const c = compare(cur, want);
    if (c === 0) return d[at];
    if (c > 0) return null;
    i = at + 1;
  }
  return null;
}

const bare = (w: string) => [w.replaceAll(ACUTE, ""), w.indexOf(ACUTE)] as const;
const pairs = (list: string[]) =>
  new Map(
    list.map((p) => {
      const [[word, a], [, b]] = p.split("/").map(bare);
      return [word, [a, b]] as const;
    }),
  );
const FIXED = new Map(FIXES.map(bare));
const BY_CASE = pairs(GENITIVE);
const BY_PREP = pairs(AFTER_PREPOSITION);
const BY_PLACE = pairs(LOCATIVE);

const PREPOSITION = /^(?:до|без|від|од|біля|з|із|зі|зо|для|після|крім|окрім|проти|замість|навколо|посеред|серед|поза|повз|коло|у|в|на|о|об|по|при|через|про|за|над|під|перед|між|щодо)$/;
const NEEDS_GENITIVE = /^(?:до|без|від|од|біля|з|із|зі|для|після|крім|окрім|проти|замість|навколо|посеред|серед|поза|коло|немає|нема|нету|пів|півтора|півтори|два|дві|три|чотири|обидва|обидві)$|(?<!^(?:й|нь|к))ого$|(?<!^(?:м|тв|св))ої$|єї$/;
/** «Та са́ма», але «сама́ впала» */
const SAME = /^(?:той|та|те|ті|того|тої|тієї|тому|тій|ту|тим|тією|тих|тими|такий|така|таке|такі|такого|такої|таку|таких|цей|ця|це|ці)$/;

/** Наголос, який залежить від попереднього слова; -1 — правила немає */
function byContext(low: string, before: string): number {
  if (/^сам(?:ий|а|е|і|ого|ої|ому|ій|у|им|ою|их|ими)$/.test(low) && SAME.test(before)) return 2;
  if (/^одного$|^одному$/.test(low) && /^од(?:ин|на|не|ні)$/.test(before)) return 1;
  // «Назви́ місто» — завдання; «красиві на́зви» — речі
  if (low === "назви" && !before) return 5;
  const c = BY_CASE.get(low);
  if (c) return c[NEEDS_GENITIVE.test(before) ? 0 : 1];
  const l = BY_PLACE.get(low);
  if (l) return l[/^(?:на|у|в|по)$/.test(before) ? 0 : 1];
  const p = BY_PREP.get(low);
  return p ? p[PREPOSITION.test(before) ? 0 : 1] : -1;
}

/** Слово без наголосу → з наголосом; невідоме лишаємо, як є */
function mark(word: string, before = ""): string {
  const low = word.toLowerCase().replace(/[’ʼ]/g, "'");
  const ruled = byContext(low, before);
  const fixed = ruled > 0 ? ruled : FIXED.get(low);
  if (fixed) return word.slice(0, fixed) + ACUTE + word.slice(fixed);
  const n = lookup(low);
  if (n !== null) {
    let seen = -1;
    for (let i = 0; i < low.length; i++) if (VOWEL.test(low[i]) && ++seen === n) return word.slice(0, i + 1) + ACUTE + word.slice(i + 1);
  }
  // «Івано-Франківськ», «хто-небудь»
  return word.includes("-") ? word.split("-").map((w) => mark(w)).join("-") : word;
}

const WORD = /[а-щьюяєіїґ\u0301]+(?:['’ʼ-][а-щьюяєіїґ\u0301]+)*/giu;

/** Розставляє наголоси. Слова, де знак уже стоїть (ім'я гравця, підказка в тексті), не чіпає */
export function stressed(text: string): string {
  return text.replace(WORD, (w, at: number) => {
    if (w.includes(ACUTE) || (w.match(/[аеєиіїоуюя]/giu)?.length ?? 0) < 2) return w;
    const before = /([а-щьюяєіїґ]+)\s+$/iu.exec(text.slice(Math.max(0, at - 24), at))?.[1] ?? "";
    return mark(w, before.toLowerCase());
  });
}

export const unstressed = (text: string) => text.replaceAll(ACUTE, "");
