/** Чи вгадали пісню: пишуть як чують, тож «бохеміан рапсоді», «Bohemian Rapsody» і «богемна рапсодія» — те саме */
import { editDistance, normalizeAnswer } from "../util.ts";
import { SING_SONGS, type SingSong } from "./songs.ts";

const CYR: Record<string, string> = {
  а: "a", б: "b", в: "v", г: "h", ґ: "g", д: "d", е: "e", є: "e", ж: "zh", з: "z", и: "i", і: "i", ї: "i", й: "i", к: "k", л: "l", м: "m", н: "n", о: "o", п: "p", р: "r", с: "s", т: "t",
  у: "u", ф: "f", х: "h", ц: "ts", ч: "ch", ш: "sh", щ: "shch", ь: "", ю: "u", я: "a", ы: "i", э: "e", ъ: "", ё: "e",
};

/** Звуковий кістяк: кирилиця й латиниця в одному написанні, без пробілів і подвоєнь */
export function singSound(s: string): string {
  return normalizeAnswer(s)
    .replace(/&/g, "and")
    .replace(/[’'*/∆+]/g, "")
    .replace(/[а-яіїєґё]/g, (c) => CYR[c] ?? "")
    .normalize("NFD")
    .replace(/[^a-z0-9]/g, "")
    .replace(/ph/g, "f")
    .replace(/kh/g, "h")
    .replace(/ck/g, "k")
    .replace(/x/g, "ks")
    .replace(/q/g, "k")
    .replace(/c(?!h)/g, "k")
    .replace(/w/g, "v")
    .replace(/y/g, "i")
    .replace(/(.)\1+/g, "$1");
}

/** Скільки описок пробачаємо */
const slack = (len: number) => (len < 4 ? 0 : len < 7 ? 1 : Math.floor(len / 5));

/** 2 — те саме, 1 — дуже схоже, 0 — ні */
function same(guess: string, word: string): 0 | 1 | 2 {
  if (!guess || !word) return 0;
  // Назва всередині довшої відповіді: «це ж hotel california»
  if (guess === word || (word.length >= 6 && guess.length <= word.length + 14 && guess.includes(word))) return 2;
  const d = editDistance(guess, word);
  if (d <= slack(word.length)) return 2;
  return word.length >= 6 && guess.length >= 5 && d <= Math.ceil(word.length * 0.36) ? 1 : 0;
}

const best = (guess: string, words: readonly string[]) => words.reduce<0 | 1 | 2>((m, w) => Math.max(m, same(guess, singSound(w))) as 0 | 1 | 2, 0);

export const singTitles = (s: SingSong) => [s.title, s.title.replace(/\s*\(.*?\)/, ""), ...(s.ok ?? [])];
export const singArtists = (s: SingSong) => (s.by ? [s.by, ...(s.who ?? [])] : []);

/** Точні назви й виконавці: «Hello» — це не описка в «Shallow», а «Imagine Dragons» — не «Imagine» */
export type SingIndex = Map<string, Set<string>>;
export function singIndex(songs: readonly SingSong[]): SingIndex {
  const out: SingIndex = new Map();
  for (const s of songs) for (const w of [...singTitles(s), ...singArtists(s)].map(singSound)) out.set(w, (out.get(w) ?? new Set()).add(s.id));
  return out;
}
const BUILT_IN = singIndex(SING_SONGS);

export type SingVerdict = "title" | "by" | "translated" | "near" | "miss";

export function singMatch(text: string, song: SingSong, index: SingIndex = BUILT_IN): SingVerdict {
  const g = singSound(text);
  const own = index.get(g);
  if (own && !own.has(song.id)) return "miss";
  const t = best(g, singTitles(song));
  if (t === 2) return "title";
  if (best(g, singArtists(song)) === 2) return "by";
  if (song.tr && same(g, singSound(song.tr)) === 2) return "translated";
  return t ? "near" : "miss";
}

/** «Квін» пишуть у будь-якій пісні Queen: написання виконавця спільні для всіх його пісень */
export function singArtistsShared(songs: readonly SingSong[], more: readonly SingSong[] = []): SingSong[] {
  const known = new Map<string, Set<string>>();
  for (const s of [...songs, ...more]) if (s.by) known.set(singSound(s.by), new Set([...(known.get(singSound(s.by)) ?? []), ...(s.who ?? [])]));
  return songs.map((s) => (s.by ? { ...s, who: [...known.get(singSound(s.by))!] } : s));
}

/** Скелет назви: перші літери слів, решта — риски */
export function singBones(title: string): string {
  return title.replace(/[\p{L}\p{N}][\p{L}\p{N}'’]*/gu, (w) => w[0] + w.slice(1).replace(/[\p{L}\p{N}]/gu, "_"));
}
