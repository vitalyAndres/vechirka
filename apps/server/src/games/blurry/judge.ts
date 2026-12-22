import { closeEnough, normalizeAnswer } from "../util.ts";

const FILLER = new Set(["це", "якийсь", "якась", "якесь", "мабуть", "здається", "точно", "просто", "звичайний", "звичайна", "великий", "велика", "маленький", "маленька", "картина", "логотип", "фото", "знак"]);

/** Чи зараховуємо відповідь: описки пробачаємо, зайві слова («це якийсь кіт») — теж */
export function blurryRight(guess: string, answer: string, accept: string[]): boolean {
  const all = [answer, ...accept].map(normalizeAnswer).filter(Boolean);
  const g = normalizeAnswer(guess);
  if (!g) return false;
  const words = g.split(" ");
  const core = words.filter((w) => !FILLER.has(w)).join(" ");
  if (all.some((a) => closeEnough(g, a) || (core && closeEnough(core, a)))) return true;
  // Правильна назва серед кількох слів: «велосипед біля стіни». Перелік «кіт пес миша» не проходить
  if (words.length < 2 || words.length > 4) return false;
  const hits = new Set<string>();
  for (const w of words) if (w.length >= 4 && all.some((a) => !a.includes(" ") && closeEnough(w, a))) hits.add(w);
  return hits.size > 0 && words.filter((w) => w.length >= 3 && !FILLER.has(w)).length <= 3 && !/[,;/]| чи | або /.test(guess.toLocaleLowerCase("uk"));
}
