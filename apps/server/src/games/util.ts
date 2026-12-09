/** Тасування Фішера–Єйтса */
export function shuffle<T>(arr: T[], random: () => number): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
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
