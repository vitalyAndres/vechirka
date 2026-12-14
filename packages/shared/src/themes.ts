/**
 * Теми оформлення платформи. Тему обирає ведучий (або VIP) — і вона однакова на ТВ та всіх телефонах.
 * Палітра, шрифти й декорації тем — у клієнті (styles.css і components/themes).
 */
export type ThemeId = "party" | "neon" | "ocean" | "space" | "winter" | "sunflower" | "spooky" | "arcade";

export interface ThemeInfo {
  id: ThemeId;
  title: string;
  emoji: string;
  blurb: string;
  /** Кольори для мініатюри у виборі теми: тло, картка, акцент, другий акцент */
  swatch: [string, string, string, string];
}

export const THEMES: ThemeInfo[] = [
  { id: "party", title: "Вечірка", emoji: "🎉", blurb: "Конфеті, кульки й кольорові плями", swatch: ["#1b1035", "#2a1a52", "#ffc53d", "#ff4d4f"] },
  { id: "neon", title: "Неонове місто", emoji: "🌃", blurb: "Ретро-сонце, сяйво неону й нічні хмарочоси", swatch: ["#0b0318", "#1d0b3a", "#ff2fd6", "#22e4ff"] },
  { id: "ocean", title: "Морська глибина", emoji: "🐠", blurb: "Промені крізь воду, бульбашки, рибки й водорості", swatch: ["#04213a", "#073a5c", "#ffd166", "#ff7a59"] },
  { id: "space", title: "Відкритий космос", emoji: "🪐", blurb: "Мерехтливі зорі, туманності, планети й комети", swatch: ["#070818", "#151a3d", "#ffd84d", "#9b7bff"] },
  { id: "winter", title: "Зимове свято", emoji: "🎄", blurb: "Сніг, ялинки, гірлянди й затишне вікно", swatch: ["#0c1f3f", "#16315c", "#ffd36e", "#e8414e"] },
  { id: "sunflower", title: "Соняшникове поле", emoji: "🌻", blurb: "Вишиванковий орнамент, пшениця, соняшники й світлячки", swatch: ["#0f1d4a", "#1b2c66", "#ffcf33", "#d7263d"] },
  { id: "spooky", title: "Моторошна ніч", emoji: "🎃", blurb: "Повний місяць, кажани, гарбузи й туман", swatch: ["#120a1f", "#24123a", "#ff8a1f", "#7ae04a"] },
  { id: "arcade", title: "Ретро-аркада", emoji: "👾", blurb: "Пікселі, ЕПТ-розгортка й космічні загарбники", swatch: ["#08080f", "#161630", "#fff23a", "#00e676"] },
];

export const DEFAULT_THEME: ThemeId = "party";

export function isThemeId(id: unknown): id is ThemeId {
  return typeof id === "string" && THEMES.some((t) => t.id === id);
}
