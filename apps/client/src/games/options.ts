/** Кольори й літери варіантів — однакові на ТВ і телефоні, щоб легко зіставляти */
export const OPTION_STYLES = [
  { bg: "var(--color-sun)", fg: "var(--color-ink)" },
  { bg: "var(--color-mint)", fg: "var(--color-ink)" },
  { bg: "var(--color-pink)", fg: "var(--color-ink)" },
  { bg: "var(--color-sky)", fg: "var(--color-ink)" },
  { bg: "var(--color-tangerine)", fg: "var(--color-ink)" },
  { bg: "var(--color-lime)", fg: "var(--color-ink)" },
  { bg: "var(--color-grape)", fg: "var(--color-cream)" },
  { bg: "var(--color-buoy)", fg: "var(--color-cream)" },
  { bg: "var(--color-cream)", fg: "var(--color-ink)" },
];
export const OPTION_LETTERS = ["А", "Б", "В", "Г", "Д", "Е", "Ж", "З", "И"];

export function optionStyle(i: number) {
  return OPTION_STYLES[i % OPTION_STYLES.length];
}
