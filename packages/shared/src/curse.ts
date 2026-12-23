/** «Матюкальна дуель»: прокляття з роздачі дивних слів. Спільне для сервера й клієнта */

export type CursePhase = "intro" | "roundIntro" | "poison" | "write" | "fight" | "vote" | "fall" | "final";
export type CurseKind = "adj" | "noun" | "tail" | "wish";
export type CurseTheme = "food" | "beast" | "body" | "home" | "office";
export type CurseGender = "m" | "f" | "n";

export const CURSE_THEMES: Record<CurseTheme, string> = { food: "їжа", beast: "звірина", body: "тіло", home: "побут", office: "установи" };

export interface CurseCard {
  id: string;
  kind: CurseKind;
  /** Прикметник зберігаємо в чоловічому роді, рід іменника — у g */
  text: string;
  g?: CurseGender;
  theme: CurseTheme | null;
  /** Підкинуте суперником: без нього не випустять */
  poison?: boolean;
}

/** Як виголошувати */
export type CurseManner = "market" | "otaman" | "news" | "love";
export const CURSE_MANNERS: Record<CurseManner, { title: string; pitch: number; rate: number; gender: "m" | "f" }> = {
  market: { title: "Базарна сварка", pitch: 1.4, rate: 1.15, gender: "f" },
  otaman: { title: "Отаманський бас", pitch: 0.65, rate: 0.85, gender: "m" },
  news: { title: "Новини о дев'ятій", pitch: 1, rate: 1, gender: "m" },
  love: { title: "Ніжно на вушко", pitch: 1.1, rate: 0.78, gender: "f" },
};

/** Хто виходить, коли людей непарно */
export const CURSE_NPC = "npc";
export const CURSE_NPC_NAME = "Тітка Зоя";

export interface CurseFighter {
  /** id гравця або CURSE_NPC */
  id: string;
  weak: CurseTheme;
  /** null — ще не прозвучало */
  text: string | null;
  manner: CurseManner;
  /** Слів по болючому */
  hits: number;
  /** Не склалося: доповнила гра */
  auto: boolean;
}

export interface CurseDuel {
  a: CurseFighter;
  b: CurseFighter;
}

export interface CurseFall {
  /** За чиє прокляття проголосували: гравець → id дуелянта */
  votes: { by: string; on: string }[];
  /** Хто ліг: один, обоє */
  down: string[];
  /** Голоси порівну, вирішили болючі місця */
  byWeak: boolean;
}

export interface CurseAward {
  id: string;
  emoji: string;
  title: string;
  playerId: string;
  text: string;
}

export interface CursePublic {
  phase: CursePhase;
  round: number;
  totalRounds: number;
  multiplier: number;
  /** Цього раунду підкидають слово супернику */
  poison: boolean;
  timer: { endsAt: number; duration: number } | null;
  serverNow: number;
  duels: CurseDuel[];
  /** Котра дуель на галявині */
  duel: number;
  /** Коли звучить перше й друге прокляття від початку фази, мс */
  lineAt: number[];
  fall: CurseFall | null;
  actors: string[];
  done: string[];
  gained: Record<string, number>;
  awards: CurseAward[];
}

export interface CursePrivate {
  rival: string | null;
  /** Слабке місце суперника */
  weak: CurseTheme | null;
  hand: CurseCard[];
  picked: string[];
  manner: CurseManner;
  ready: boolean;
  /** Чи можна ще раз перероздати */
  redeal: boolean;
  /** Слова, з яких обираєш, що підкинути */
  poison: CurseCard[];
  poisoned: string | null;
  vote: string | null;
}

export type CurseAction = { t: "poison"; id: string } | { t: "ready"; ids: string[]; manner: CurseManner } | { t: "edit" } | { t: "redeal" } | { t: "vote"; on: string };

export const CURSE_MAX_CARDS = 7;
export const CURSE_POINTS = { win: 300, draw: 100, vote: 100, weak: 50 };

/** «плісняв» + потрібне закінчення: -ий/-а/-е, -ій/-я/-є */
export function curseAdj(text: string, g: CurseGender): string {
  if (g === "m") return text;
  const stem = text.slice(0, -2);
  return stem + (text.endsWith("ій") ? { f: "я", n: "є" } : { f: "а", n: "е" })[g];
}

/** Чи складається з карток речення: null — так, інакше чого бракує */
export function curseProblem(cards: CurseCard[]): string | null {
  const has = (k: CurseKind) => cards.some((c) => c.kind === k);
  if (cards.length < 2) return "Замало. Додай хоч два слова";
  if (cards.length > CURSE_MAX_CARDS) return `Не більше ніж ${CURSE_MAX_CARDS} слів, бо не вистачить повітря`;
  if ((has("adj") || has("tail")) && !has("noun")) return "Бракує головного: ким обзиваємо?";
  return null;
}

/**
 * Прокляття цілим реченням. Порядок — як натискали, лише побажання завжди в кінці.
 * Прикметник узгоджується з найближчим іменником після себе, а нема такого — з попереднім.
 */
export function curseText(cards: CurseCard[]): string {
  const run = cards.filter((c) => c.kind !== "wish");
  const wishes = cards.filter((c) => c.kind === "wish");
  const phrases: string[][] = [];
  let noun: CurseCard | null = null;
  run.forEach((c, i) => {
    const next = run.slice(i).find((x) => x.kind === "noun");
    if (!phrases.length || (noun && c.kind !== "tail" && next)) {
      phrases.push([]);
      noun = null;
    }
    if (c.kind === "noun") noun = c;
    const word = c.kind === "adj" ? curseAdj(c.text, (next ?? noun)?.g ?? "m") : c.text;
    phrases.at(-1)!.push(word);
  });
  const parts: string[] = [];
  if (phrases.length) parts.push(`Ти, ${phrases.map((p) => p.join(" ")).join(", ")}!`);
  if (wishes.length) parts.push(`Щоб ${wishes.map((w) => w.text).join(", і щоб ")}!`);
  return parts.join(" ");
}
