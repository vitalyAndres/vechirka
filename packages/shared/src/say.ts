/** Знак наголосу: ставиться після голосної */
export const ACUTE = "\u0301";
export const SAY_MAX_LENGTH = 24;

/**
 * Як ведучий вимовляє ім'я гравця: українські літери, апостроф, дефіс, пробіл і щонайбільше один наголос на слово.
 * null — так не вимовиш.
 */
export function normalizeSay(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  let s = raw.slice(0, 80).normalize("NFC").replace(/[’ʼ`´]/g, "'").replace(/\s+/g, " ").trim();
  // Наголос лише після голосної; другий у тому самому слові зайвий
  s = s.replace(/(?<![аеєиіїоуюя])\u0301/giu, "").replace(/(\u0301[^\s\u0301-]*)\u0301/gu, "$1");
  if (s === "") return "";
  if (!/^[а-щьюяєіїґ' \u0301-]+$/iu.test(s) || !/[аеєиіїоуюя]/iu.test(s)) return null;
  return s.replaceAll(ACUTE, "").length > SAY_MAX_LENGTH ? null : s;
}
