/** «Матюкальна дуель»: прокляття з роздачі дивних слів. Спільне для сервера й клієнта */

export type CursePhase = "intro" | "roundIntro" | "poison" | "write" | "fight" | "vote" | "fall" | "final";
/** spell — лише в режимі «Магічна дуель» */
export type CurseKind = "spell" | "adj" | "noun" | "tail" | "wish";
export type CurseTheme = "food" | "beast" | "body" | "home" | "office";
export type CurseGender = "m" | "f" | "n";

export const CURSE_THEMES: Record<CurseTheme, string> = { food: "їжа", beast: "звірина", body: "тіло", home: "побут", office: "установи" };

/** Що робить заклинання з тим, у кого влучило */
export type CurseFx = "toad" | "ice" | "float" | "fire" | "slug" | "pants" | "tickle" | "doom" | "goose";
export const CURSE_FX: Record<
  CurseFx,
  {
    title: string;
    /** Після імені, коли зала присудила поразку: «Оля квакає» */
    down: string;
    /** Наслідок на наступну ніч */
    hex: string;
    /** Вигук, який вискакує між словами */
    say?: string;
    color: string;
  }
> = {
  toad: { title: "жаба", down: "квакає", hex: "між словами вискакує «ква»", say: "ква", color: "#9be15d" },
  ice: { title: "крига", down: "стоїть у кризі", hex: "зуби цокотять, слова заїкаються", color: "#8fe3ff" },
  float: { title: "політ", down: "висить догори дриґом", hex: "голос пищить, наче після гелію", color: "#ffd1f3" },
  fire: { title: "вогонь", down: "димиться", hex: "між словами вискакує «ай, пече»", say: "ай, пече", color: "#ff9a3c" },
  slug: { title: "слимаки", down: "плюється слимаками", hex: "між словами вискакує «буе»", say: "буе", color: "#d6c34a" },
  pants: { title: "штани геть", down: "світить трусами", hex: "між словами вискакує «перепрошую»", say: "перепрошую", color: "#ff7a7a" },
  tickle: { title: "лоскіт", down: "регоче й не може спинитись", hex: "між словами вискакує «хі-хі»", say: "хі-хі", color: "#ffe45c" },
  doom: { title: "привид", down: "тепер привид", hex: "між словами вискакує «у-у-у»", say: "у-у-у", color: "#4dff8a" },
  goose: { title: "гусак-патронус", down: "тікає від гусака", hex: "між словами вискакує «ґа-ґа»", say: "ґа-ґа", color: "#dfe9ff" },
};

export interface CurseCard {
  id: string;
  kind: CurseKind;
  /** Прикметник зберігаємо в чоловічому роді, рід іменника — у g */
  text: string;
  g?: CurseGender;
  theme: CurseTheme | null;
  /** Лише в заклинань */
  fx?: CurseFx;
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
  /** «Магічна дуель»: чим стрельнуто (null — ще не прозвучало) */
  spell: { word: string; fx: CurseFx } | null;
  /** Наслідок минулої поразки */
  hex: CurseFx | null;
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
  /** Режим «Магічна дуель» */
  magic: boolean;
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
  hex: CurseFx | null;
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
export function curseProblem(all: CurseCard[], magic = false): string | null {
  const spells = all.filter((c) => c.kind === "spell").length;
  if (magic && !spells) return "Без заклинання паличка мовчить";
  if (spells > 1) return "Паличка тягне лише одне заклинання";
  const cards = all.filter((c) => c.kind !== "spell");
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
export function curseText(all: CurseCard[], hex: CurseFx | null = null): string {
  const spell = all.find((c) => c.kind === "spell");
  const cards = all.filter((c) => c.kind !== "spell");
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
  const text = hex ? curseHexed(parts.join(" "), hex) : parts.join(" ");
  return [...(spell ? [`${spell.text}!`] : []), text].join(" ").trim();
}

/** Прокляття вустами зачаклованого: вигуки між словами або дрижаки. Політ міняє лише голос */
export function curseHexed(text: string, hex: CurseFx): string {
  const words = text.split(" ");
  if (hex === "ice") return words.map((w, i) => (i % 2 && /^[а-щюяґєії]{4}/iu.test(w) ? `${w[0]}-${w[0].toLowerCase()}-${w.toLowerCase()}` : w)).join(" ");
  const say = CURSE_FX[hex].say;
  if (!say) return text;
  let left = 3;
  return words
    .map((w, i) => {
      // Не після «Ти,» і не в самому кінці
      if (i % 3 !== 1 || i === words.length - 1 || !left) return w;
      left--;
      if (/[!?.]$/.test(w)) return `${w} ${say[0].toUpperCase()}${say.slice(1)}!`;
      return `${w.replace(/,$/, "")}, ${say},`;
    })
    .join(" ");
}
