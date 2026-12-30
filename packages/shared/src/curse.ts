/** «Матюкальна дуель»: прокляття, які гравці пишуть самі. Спільне для сервера й клієнта */

/**
 * dirt — компромат одне на одного; fight — прокляття вголос; snap — відповідь наживо; echo — відповіді вголос;
 * clash — промені схрестились (лише «Магічна дуель»); bomb — динаміт ходить по руках
 */
export type CursePhase = "intro" | "dirt" | "roundIntro" | "poison" | "write" | "fight" | "snap" | "echo" | "clash" | "vote" | "bomb" | "fall" | "final";
/** Що за раунд: просто прокляття, з підкинутим словом або динаміт */
export type CurseKind = "write" | "poison" | "bomb";
export type CurseGender = "m" | "f" | "n";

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

/** Болюче місце: відповідь когось із компанії */
export interface CurseDirt {
  q: string;
  text: string;
}

export interface CurseFighter {
  /** id гравця або CURSE_NPC */
  id: string;
  dirt: CurseDirt | null;
  /** Підкинуте суперником слово, без якого не випускали */
  poison: string | null;
  /** null — ще не прозвучало */
  text: string | null;
  manner: CurseManner;
  /** Зачеплено болюче місце суперника */
  painful: boolean;
  /** Написано без іскор */
  own: boolean;
  /** Не склалося: доповнила гра */
  auto: boolean;
  /** «Магічна дуель»: чим стрельнуто (null — ще не прозвучало) */
  spell: { word: string; fx: CurseFx } | null;
  /** Наслідок минулої поразки */
  hex: CurseFx | null;
  /** Чи тримається капелюх */
  hat: boolean;
  /** Відповідь; null — ще не прозвучала, "" — мовчить */
  snap: string | null;
  /** Поки пише: довжини слів, щоб на ТВ було видно лише каракулі */
  typing: number[];
  snapDone: boolean;
}

export interface CurseDuel {
  a: CurseFighter;
  b: CurseFighter;
}

export interface CurseFall {
  /** За кого проголосували: гравець → id дуелянта */
  votes: { by: string; on: string }[];
  /** Хто ліг: один, обоє */
  down: string[];
  /** Що вирішило: голоси, швидший язик, сильніший промінь чи вибух */
  by: "votes" | "snap" | "clash" | "bomb";
}

export interface CurseBombLine {
  by: string;
  text: string;
  letter: string;
  /** Кому із зали сподобалось */
  hits: string[];
  /** Зала визнала халтурою, динаміт повернувся */
  bad: boolean;
}

export interface CurseBomb {
  holder: string;
  letter: string;
  /** Скільки вже згоріло, на око: 0 — спокійно, 2 — ось-ось. Точного часу не знає ніхто */
  stage: 0 | 1 | 2;
  lines: CurseBombLine[];
  /** Хто вже підлив гасу */
  gas: string[];
}

export interface CurseClash {
  /** Де сходяться промені: 1 — біля правого дуелянта, −1 — біля лівого */
  beam: number;
  /** Скільки рун намалювали лівий і правий */
  runes: [number, number];
  /** null — ще б'ються; "" — нічия */
  winner: string | null;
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
  kind: CurseKind;
  round: number;
  totalRounds: number;
  multiplier: number;
  timer: { endsAt: number; duration: number } | null;
  serverNow: number;
  duels: CurseDuel[];
  /** Котра дуель на галявині */
  duel: number;
  /** Коли звучить перше й друге прокляття (або відповідь) від початку фази, мс */
  lineAt: number[];
  /** Скільки разів дмухнули на капелюх у цій дуелі */
  gusts: number;
  bomb: CurseBomb | null;
  clash: CurseClash | null;
  fall: CurseFall | null;
  actors: string[];
  done: string[];
  gained: Record<string, number>;
  awards: CurseAward[];
}

/** Що людина пише: кого обзиває й чого бажає */
export interface CurseDraft {
  who: string;
  wish: string;
  /** Назва закляття, лише в магічній */
  spell: string;
}

export interface CursePrivate {
  /** Компромат, який треба дописати */
  dirt: { id: number; about: string; q: string; text: string }[];
  dirtDone: boolean;
  rival: string | null;
  /** Болюче місце суперника */
  weak: CurseDirt | null;
  draft: CurseDraft;
  manner: CurseManner;
  ready: boolean;
  /** Підказки, коли в голові порожньо. Без них — бонус */
  sparks: { who: string[]; wish: string[]; spell: string[] };
  /** Слово, яке треба вплести */
  mustHave: string | null;
  /** Що підкинуто супернику */
  poisoned: string | null;
  hex: CurseFx | null;
  /** Що вміє паличка цієї ночі */
  fx: CurseFx | null;
  snap: string;
  snapDone: boolean;
  /** Що шепоче зала (бачить лише дуелянт) */
  whispers: { id: number; text: string }[];
  /** Чи вже шепнуто в цій дуелі */
  whispered: boolean;
  /** Чому динаміт не пішов далі */
  bombError: string | null;
  /** Які руни малювати, по порядку */
  runes: CurseRuneId[];
  vote: string | null;
}

export type CurseAction =
  | { t: "dirt"; id: number; text: string }
  | { t: "dirtDone" }
  | { t: "poison"; text: string }
  | ({ t: "draft" | "ready"; manner: CurseManner } & CurseDraft)
  | { t: "edit" }
  /** Капелюх упав */
  | { t: "hat" }
  /** Дмухнути на чужий капелюх */
  | { t: "gust" }
  | { t: "type" | "snap"; text: string }
  | { t: "whisper"; on: string; text: string }
  | { t: "rune"; n: number; acc: number }
  /** Зала підживлює промінь */
  | { t: "cheer"; on: string }
  | { t: "bomb"; text: string }
  | { t: "letter" }
  | { t: "gas" }
  | { t: "react"; n: number; good: boolean }
  | { t: "vote"; on: string };

export const CURSE_MAX = { dirt: 60, who: 70, wish: 90, spell: 26, poison: 18, snap: 90, whisper: 60, bomb: 50 };
export const CURSE_POINTS = { win: 300, draw: 100, vote: 100, weak: 50, own: 50, hat: 50, whisper: 50, clash: 100, hit: 20 };

/** «плісняв» + потрібне закінчення: -ий/-а/-е, -ій/-я/-є */
export function curseAdj(text: string, g: CurseGender): string {
  if (g === "m") return text;
  const stem = text.slice(0, -2);
  return stem + (text.endsWith("ій") ? { f: "я", n: "є" } : { f: "а", n: "е" })[g];
}


// ---------- Текст ----------

const words = (s: string) => s.toLocaleLowerCase("uk").replace(/[’ʼ`]/g, "'").match(/[а-щьюяґєії']+(?:-[а-щьюяґєії']+)*/gu) ?? [];
/** Слова, за якими болюче місце не впізнати */
const COMMON = new Set("коли завжди дуже який яка яке через після може його свою свій своя своє собі себе тобі тебе твій твоя твоє твої щоб щось хтось просто навіть тільки лише знову вона воно вони якщо того цього всіх усіх були було буде бути разом більше один одна одне".split(" "));
/** Основа без закінчення: «кабачком» і «кабачок», «кота» і «кіт» мають збігтися */
const stem = (w: string) => {
  const s = w.replace(/['-]/g, "").replace(/[іе]/g, "о");
  if (w.length <= 4) return s.replace(/[аоєиїйуьюя]$/u, "");
  return s.slice(0, w.length > 6 || (w.length === 6 && !/[аеєиіїйоуьюя]$/u.test(w)) ? 5 : 4);
};

/** Чи є в тексті це слово в якійсь формі */
export function curseHas(text: string, word: string): boolean {
  const [w] = words(word);
  if (!w) return true;
  const s = stem(w);
  return words(text).some((x) => x.replace(/['-]/g, "").replace(/[іе]/g, "о").startsWith(s) && Math.abs(x.length - w.length) <= 4);
}

/** Слова компромату, за які можна зачепитись */
export const cursePain = (dirt: string) => words(dirt).filter((w) => w.length >= 4 && !COMMON.has(w));

/** Чи зачіпає прокляття болюче місце: спільне вагоме слово в будь-якій формі */
export const curseHurts = (text: string, dirt: string) => cursePain(dirt).some((w) => curseHas(text, w));

const tidy = (s: string) => s.replace(/\s+/g, " ").trim();
/** Без «Ти, …» і «Щоб …»: їх ставить гра */
export function cursePart(raw: string, kind: "who" | "wish"): string {
  const s = tidy(raw).replace(kind === "who" ? /^(?:ах\s+)?ти[\s,]+/iu : /^(?:а\s+)?(?:і\s+)?щоб\s+/iu, "").replace(/[\s.!?,;…-]+$/u, "");
  // Велику літеру на початку ставить клавіатура, а це середина речення
  return /^[А-ЩЬЮЯҐЄІЇ][а-щьюяґєії']/u.test(s) || /^[А-ЩЬЮЯҐЄІЇ]\s/u.test(s) ? s[0].toLocaleLowerCase("uk") + s.slice(1) : s;
}

export function curseText(d: CurseDraft, hex: CurseFx | null = null): string {
  const who = cursePart(d.who, "who");
  const wish = cursePart(d.wish, "wish");
  const parts = [who && `Ти, ${who}!`, wish && `Щоб ${wish}!`].filter(Boolean).join(" ");
  const spell = curseSpell(d.spell);
  return [spell && `${spell}!`, hex ? curseHexed(parts, hex) : parts].filter(Boolean).join(" ");
}

/** «сракус пожарус» → «Сракус Пожарус» */
export const curseSpell = (raw: string) =>
  tidy(raw)
    .replace(/[\s.!?,;…-]+$/u, "")
    .replace(/(^|\s)(\S)/gu, (_, a: string, b: string) => a + b.toLocaleUpperCase("uk"));

/** Чому ще не пускають до бар'єра; null — усе гаразд */
export function curseProblem(d: CurseDraft, opts: { magic?: boolean; mustHave?: string | null } = {}): string | null {
  const text = `${cursePart(d.who, "who")} ${cursePart(d.wish, "wish")}`;
  const n = words(text).join("").length;
  if (!n) return "Напиши хоч щось образливе";
  if (n < 8) return "Закоротко. Навіть вахтерка сказала б більше";
  if (opts.mustHave && !curseHas(text, opts.mustHave)) return `Бракує слова «${opts.mustHave}», можна в будь-якій формі`;
  if (opts.magic && words(d.spell).join("").length < 3) return "Придумай назву закляття";
  return null;
}

// ---------- Динаміт ----------

/** На ці літери лайка знаходиться швидко */
export const CURSE_LETTERS = [..."бвгджзклмнопрстухцчш"];
/** Чому така лайка не годиться; null — динаміт летить далі */
export function curseBombProblem(raw: string, letter: string, used: readonly string[]): string | null {
  const own = words(raw).filter((w) => w.length >= 3);
  const key = own.filter((w) => w.startsWith(letter));
  if (!own.length) return "Це не лайка, а подих";
  if (!key.length) return `Потрібне слово на «${letter.toLocaleUpperCase("uk")}»`;
  const old = new Set(used.flatMap((l) => words(l)).map((w) => w.slice(0, 5)));
  if (key.every((w) => old.has(w.slice(0, 5)))) return "Таке вже було";
  return null;
}

// ---------- Руни ----------

export type CurseRuneId = "circle" | "triangle" | "zigzag" | "square" | "spiral" | "eight" | "star" | "wave" | "crown" | "heart";
type Pt = [number, number];
const arc = (n: number, f: (t: number) => Pt): Pt[] => Array.from({ length: n + 1 }, (_, i) => f(i / n));
const TAU = Math.PI * 2;
/** Контури в полі 100×100, кожен одним розчерком від першої точки */
export const CURSE_RUNES: Record<CurseRuneId, Pt[]> = {
  circle: arc(40, (t) => [50 + 36 * Math.sin(t * TAU), 50 - 36 * Math.cos(t * TAU)]),
  triangle: [[50, 12], [88, 84], [12, 84], [50, 12]],
  zigzag: [[12, 24], [38, 78], [50, 24], [62, 78], [88, 24]],
  square: [[16, 16], [84, 16], [84, 84], [16, 84], [16, 16]],
  spiral: arc(60, (t) => [50 + (6 + 34 * t) * Math.cos(t * TAU * 2), 50 + (6 + 34 * t) * Math.sin(t * TAU * 2)]),
  eight: arc(50, (t) => [50 + 38 * Math.sin(t * TAU), 50 + 26 * Math.sin(t * TAU * 2)]),
  star: [0, 2, 4, 1, 3, 0].map((k): Pt => [50 + 42 * Math.sin((k * TAU) / 5), 52 - 42 * Math.cos((k * TAU) / 5)]),
  wave: arc(50, (t) => [10 + 80 * t, 50 - 28 * Math.sin(t * TAU * 1.5)]),
  crown: [[14, 82], [14, 24], [34, 54], [50, 16], [66, 54], [86, 24], [86, 82], [14, 82]],
  heart: arc(50, (t) => [50 + 2.35 * 16 * Math.sin(t * TAU) ** 3, 46 - 2.35 * (13 * Math.cos(t * TAU) - 5 * Math.cos(2 * t * TAU) - 2 * Math.cos(3 * t * TAU) - Math.cos(4 * t * TAU))]),
};

/** Рівномірні точки вздовж ламаної */
function even(path: readonly Pt[], n: number): Pt[] {
  const seg = path.slice(1).map((p, i) => Math.hypot(p[0] - path[i][0], p[1] - path[i][1]));
  const all = seg.reduce((a, b) => a + b, 0);
  if (!all) return Array.from({ length: n }, () => path[0]);
  const out: Pt[] = [];
  let i = 0;
  let before = 0;
  for (let k = 0; k < n; k++) {
    const at = (all * k) / (n - 1);
    while (i < seg.length - 1 && before + seg[i] < at) before += seg[i++];
    const f = seg[i] ? Math.min(1, (at - before) / seg[i]) : 0;
    out.push([path[i][0] + (path[i + 1][0] - path[i][0]) * f, path[i][1] + (path[i + 1][1] - path[i][1]) * f]);
  }
  return out;
}

/** Нижче цього руна розсипається, і малювати треба знову */
export const CURSE_RUNE_MIN = 0.35;
/** Наскільки точно обведено руну, 0…1: рахуємо і пропущене, і зайве */
export function curseRuneScore(id: CurseRuneId, drawn: readonly Pt[]): number {
  if (drawn.length < 3) return 0;
  const a = even(CURSE_RUNES[id], 64);
  const b = even(drawn, 64);
  // Середнє квадратичне: пропущений шматок карає дужче, ніж легке тремтіння
  const off = (from: Pt[], to: Pt[]) => Math.sqrt(from.reduce((s, p) => s + Math.min(...to.map((q) => (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2)), 0) / from.length);
  return Math.max(0, Math.min(1, 1 - (Math.max(off(a, b), off(b, a)) - 3) / 14));
}

// ---------- Наслідки ----------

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
