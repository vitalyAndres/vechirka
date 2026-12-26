/** «Закрутки»: замість карт — банки з варенням. Скидай за смаком або числом; хто першим спорожнить полицю, той виграв */

export type JarMode = "main" | "calm" | "wild";
export type JarPhase = "intro" | "deal" | "play" | "shout" | "gran" | "round" | "final";

/** Смаки: 0 вишня, 1 абрикос, 2 аґрус, 3 чорниця */
export type JarTaste = 0 | 1 | 2 | 3;
export const JAR_TASTES: { id: string; title: string; /** Кого? чого? */ of: string; /** Що їсти */ what: string; color: string; dark: string; light: string }[] = [
  { id: "cherry", title: "вишня", of: "вишні", what: "вишню", color: "#c42a36", dark: "#7d1420", light: "#f0707a" },
  { id: "apricot", title: "абрикос", of: "абрикоса", what: "абрикос", color: "#ee9a1f", dark: "#a85c08", light: "#ffc968" },
  { id: "gooseberry", title: "аґрус", of: "аґрусу", what: "аґрус", color: "#6f9e32", dark: "#40641a", light: "#aed069" },
  { id: "blueberry", title: "чорниця", of: "чорниці", what: "чорницю", color: "#4b55b0", dark: "#282f74", light: "#8f98e6" },
];

/**
 * 1…9 — число на етикетці. skip — «Кришка» (наступний пропускає), turn — «Перекрут» (хід у зворотний бік),
 * two — «Добавка» (+2), treat — «Частування» (решта бере по одній).
 * Без смаку, тобто смак обирає той, хто кладе: mix — «Асорті», gran — «Бабуся» (+4), draft — «Протяг» (полиці їдуть по колу)
 */
export type JarKind = "skip" | "turn" | "two" | "treat" | "mix" | "gran" | "draft";
export interface Jar {
  taste: JarTaste | null;
  /** Число або дія */
  n: number | JarKind;
}
export const JAR_KINDS: Record<JarKind, { title: string; text: string }> = {
  skip: { title: "Кришка", text: "Наступний пропускає хід" },
  turn: { title: "Перекрут", text: "Хід розвертається в інший бік" },
  two: { title: "Добавка", text: "Наступний бере дві банки" },
  treat: { title: "Частування", text: "Усі, крім тебе, беруть по банці" },
  mix: { title: "Асорті", text: "Пасує до всього. Смак обираєш ти" },
  gran: { title: "Бабуся", text: "Наступний бере чотири. Смак обираєш ти" },
  draft: { title: "Протяг", text: "Усі полиці їдуть до сусіда" },
};

/** Усі банки комори; банка на полиці — це її номер у цьому списку */
export const JARS: Jar[] = [];
for (let t = 0 as JarTaste; t < 4; t = (t + 1) as JarTaste) {
  for (let n = 1; n <= 9; n++) JARS.push({ taste: t, n }, { taste: t, n });
  for (const n of ["skip", "turn", "two"] as const) JARS.push({ taste: t, n }, { taste: t, n });
  JARS.push({ taste: t, n: "treat" });
}
for (let i = 0; i < 4; i++) JARS.push({ taste: null, n: "mix" }, { taste: null, n: "gran" });
for (let i = 0; i < 2; i++) JARS.push({ taste: null, n: "draft" });

export const jarWild = (id: number) => JARS[id].taste === null;
/** Однакові банки: той самий смак і те саме на етикетці */
export const jarSame = (a: number, b: number) => JARS[a].taste === JARS[b].taste && JARS[a].n === JARS[b].n;

/** Чи стає банка на стіл: за смаком (taste — смак, що зараз на столі), за етикеткою або без смаку */
export const jarFits = (id: number, top: number, taste: JarTaste) => jarWild(id) || JARS[id].taste === taste || JARS[id].n === JARS[top].n;

/** Чим можна відбити добавку: добавкою на добавку, бабусею на будь-що */
export const jarStacks = (id: number, top: number) => JARS[id].n === "gran" || (JARS[id].n === "two" && JARS[top].n === "two");

export function jarName(id: number): string {
  const { taste, n } = JARS[id];
  const label = typeof n === "number" ? String(n) : JAR_KINDS[n].title;
  return taste === null ? label : `${label}, ${JAR_TASTES[taste].title}`;
}

/** Порядок на полиці: за смаком, далі числа, далі дії; без смаку — наприкінці */
export const jarSort = (hand: number[]) => [...hand].sort((a, b) => a - b);

export const JAR = {
  minPlayers: 2,
  maxPlayers: 8,
  /** Скільки банок на початку: великим гуртом менше, щоб раунд не тягнувся */
  hand: (players: number) => (players <= 4 ? 7 : players <= 6 ? 6 : 5),
  /** Банки за те, що «Остання!» прокричав хтось інший */
  fine: 2,
  /** Бали за перше місце в кожному раунді; далі рівними сходинками до нуля */
  top: [150, 300],
} as const;

/** Бали за раунд: менше банок — вище місце, порівну — місце спільне */
export function jarPoints(left: number[], round: number): number[] {
  const top = JAR.top[round - 1] ?? JAR.top[0];
  return left.map((n) => {
    const place = left.filter((x) => x < n).length;
    return Math.round((top * (left.length - 1 - place)) / Math.max(1, left.length - 1) / 10) * 10;
  });
}

/** Що спадає на думку бабусі посеред раунду */
export type GranMood = "eat" | "gift" | "season" | "hurry" | "share";
export const GRAN_MOODS: Record<GranMood, { title: string; text: string }> = {
  eat: { title: "Доїдайте!", text: "У кого є {t}, з'їдає одну банку" },
  gift: { title: "Худенькі ви мої!", text: "Дві банки тому, у кого їх найменше: {a}" },
  season: { title: "Нині сезон!", text: "Тепер на столі {s}" },
  hurry: { title: "Ворушіться!", text: "Ціле коло думаємо вдвічі швидше" },
  share: { title: "Діліться!", text: "{a} віддає дві банки. Їх дістає {b}" },
};

export interface JarSeat {
  id: string;
  /** Скільки банок на полиці */
  hand: number;
  /** Лишилась одна, і про це сказано вголос */
  last: boolean;
}

/** Остання подія: за нею ТВ пускає банки в політ */
export interface JarEvent {
  n: number;
  /** play — на стіл, take — з комори, safe/caught — чим скінчився крик «Остання!» */
  kind: "play" | "take" | "keep" | "safe" | "caught";
  by: string;
  /** Кого зачепило: хто пропускає, бере чи спіймав */
  to: string | null;
  jar: number | null;
  count: number;
  /** Не в свою чергу */
  jump: boolean;
}

export interface JarAward {
  id: string;
  emoji: string;
  title: string;
  playerId: string;
  text: string;
}

export interface JarPublic {
  phase: JarPhase;
  mode: JarMode;
  adult: boolean;
  timer: { endsAt: number; duration: number } | null;
  serverNow: number;
  round: number;
  rounds: number;
  /** За годинниковою стрілкою */
  seats: JarSeat[];
  /** 1 — за годинниковою стрілкою, -1 — проти */
  dir: 1 | -1;
  turn: string | null;
  /** Банка на столі */
  top: number | null;
  /** Кілька банок під нею, від давніших */
  under: number[];
  /** Смак, під який треба класти */
  taste: JarTaste;
  /** Скільки банок уже набігло тому, чий хід */
  owed: number;
  /** Скільки ще в коморі */
  stock: number;
  event: JarEvent | null;
  /** Хто має крикнути «Остання!» */
  shout: { id: string; catch: boolean } | null;
  gran: { mood: GranMood; taste: JarTaste | null; a: string | null; b: string | null } | null;
  /** Поспішаємо: ходів до кінця кола */
  hurry: number;
  /** Підсумок раунду: від переможця */
  board: { id: string; left: number; points: number }[];
  awards: JarAward[];
}

export interface JarPrivate {
  hand: number[];
  /** Що зараз можна поставити на стіл */
  can: number[];
  /**
   * move — ходи або бери; answer — тобі несуть добавку: відбий або бери; drawn — узята банка пасує: стави чи лишай;
   * shout — кричи «Остання!»; catch — лови того, хто мовчить; null — чекай
   */
  step: "move" | "answer" | "drawn" | "shout" | "catch" | null;
  /** Щойно взята банка */
  drawn: number | null;
  /** Можна влізти без черги: така сама банка, як на столі */
  jump: number[];
}

export type JarAction = { t: "play"; jar: number; taste?: JarTaste } | { t: "take" } | { t: "keep" } | { t: "shout" } | { t: "catch" };
