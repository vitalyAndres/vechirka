/** Тасування Фішера–Єйтса */
export function shuffle<T>(arr: T[], random: () => number): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * Вбудований контент з урахуванням режиму 18+: дорослі елементи плюс щонайбільше половина від їхньої
 * кількості звичайних — щоб приблизно дві третини були дорослими. Без 18+ — лише звичайні.
 * fresh — що ще не траплялось: зіграні дорослі заміняємо новими звичайними, а не повторюємо.
 */
export function withAdult<T>(regular: T[], grown: T[], adult: boolean | undefined, random: () => number, fresh?: (x: T) => boolean): T[] {
  if (!adult || !grown.length) return regular;
  const mixed = shuffle(regular, random);
  if (fresh) mixed.sort((a, b) => Number(fresh(b)) - Number(fresh(a)));
  const worn = fresh ? grown.filter((x) => !fresh(x)).length : 0;
  return [...grown, ...mixed.slice(0, Math.max(Math.ceil(grown.length / 2), 1) + worn)];
}

/** Нормалізація відповіді для порівняння: регістр, пробіли, лапки, розділові знаки. */
export function normalizeAnswer(s: string): string {
  return s
    .toLocaleLowerCase("uk")
    .replace(/[’ʼ`']/g, "'")
    .replace(/ё/g, "е")
    .replace(/[«»"“”„.,!?;:()\-–—]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Охайний вигляд введеного тексту */
export function cleanText(s: string, max: number): string {
  return s.replace(/\s+/g, " ").trim().slice(0, max);
}

/** Відстань Левенштейна (скільки літер змінити, щоб отримати інше слово) */
export function editDistance(a: string, b: string): number {
  if (a === b) return 0;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[b.length];
}

/** Чи вгадано: збіг після нормалізації з дозволом на дрібні описки (одна на кожні 5 літер) */
export function closeEnough(guess: string, answer: string): boolean {
  const g = normalizeAnswer(guess).replace(/ /g, "");
  const a = normalizeAnswer(answer).replace(/ /g, "");
  if (!g || !a) return false;
  return editDistance(g, a) <= Math.floor(a.length / 5);
}
