/**
 * Типи гри «Енімем», спільні для сервера і клієнта.
 * Три раунди: «Наосліп» (слова за підказками), «Сайфер» (закінчи рядок у риму) і «Батл» (дис і відповідь).
 */

export type RapPhase =
  | "intro"
  /** Псевдонім з двох половинок і два зізнання — вони стануть зброєю в батлі */
  | "nick"
  | "roundIntro"
  /** Гравці пишуть: слова наосліп, рядки сайферу, дис або відповідь */
  | "write"
  /** Анонс виконавця */
  | "stage"
  /** Виступ: читає гравець або голос гри */
  | "perform"
  | "vote"
  | "result"
  | "scores"
  | "final";

/** Перша половинка псевдоніма: атрибут репера. say — як вимовляти голосом. */
export interface RapPrefix {
  id: string;
  text: string;
  say?: string;
}

export const RAP_PREFIXES: RapPrefix[] = [
  { id: "mc", text: "MC", say: "Ем-Сі" },
  { id: "lil", text: "Ліл" },
  { id: "gm", text: "Грандмайстер" },
  { id: "big", text: "Біг" },
  { id: "young", text: "Янг" },
  { id: "kid", text: "Кід" },
  { id: "doc", text: "Доктор" },
  { id: "dj", text: "DJ", say: "Ді-джей" },
  { id: "sensei", text: "Сенсей" },
  { id: "prof", text: "Професор" },
  { id: "mega", text: "Мега" },
  { id: "cap", text: "Капітан" },
  { id: "baby", text: "Бейбі" },
  { id: "chef", text: "Шеф" },
  { id: "tru", text: "Тру" },
  { id: "og", text: "OG", say: "О-Джі" },
  { id: "flow", text: "Флоу" },
  { id: "dirty", text: "Дьорті" },
  { id: "notorious", text: "Ноторіус" },
  { id: "jr", text: "Джуніор" },
];

/** Друга половинка: щось дивне — будматеріали, хвороби, їжа, побут */
export const RAP_SUFFIXES: string[] = [
  // будматеріали
  "Пінопласт",
  "Цемент",
  "Шпаклівка",
  "Гіпсокартон",
  "Рубероїд",
  "Арматура",
  "Плінтус",
  "Ламінат",
  "Монтажна Піна",
  "Цегла",
  "Профнастил",
  "Шифер",
  // хвороби
  "Гайморит",
  "Радикуліт",
  "Нежить",
  "Ячмінь",
  "Гикавка",
  "Мігрень",
  "Бронхіт",
  "Остеохондроз",
  "Алергія",
  "Мозоль",
  // їжа
  "Вафля",
  "Холодець",
  "Вареник",
  "Шпротина",
  "Пельмень",
  "Оселедець",
  "Сирник",
  "Компот",
  "Майонез",
  "Кабачок",
  "Мівіна",
  "Батон",
  "Деруни",
  "Буряк",
  // побут і все інше
  "Тапок",
  "Ополоник",
  "Віник",
  "Пилосос",
  "Дуршлаг",
  "Килим",
  "Сервант",
  "Квитанція",
  "Маршрутка",
  "Пенсія",
  "Шкарпетка",
  "Кактус",
];

export const RAP_NICK_LIMIT = 40;
/** Скільки половинок показуємо кожному на вибір */
export const RAP_PREFIX_CHOICES = 6;
export const RAP_SUFFIX_CHOICES = 8;

export interface RapNick {
  text: string;
  /** Для голосу */
  say: string;
}

export function rapNickOf(prefixId: string, suffix: string): RapNick | null {
  const p = RAP_PREFIXES.find((x) => x.id === prefixId);
  if (!p || !RAP_SUFFIXES.includes(suffix)) return null;
  return { text: `${p.text} ${suffix}`, say: `${p.say ?? p.text} ${suffix}` };
}

/** Шматок рядка: звичайний текст, слово гравця (w) або псевдонім (n) */
export interface RapSeg {
  t: string;
  w?: boolean;
  n?: boolean;
  /** Слово підмінив гість (фіт) */
  f?: boolean;
}
export type RapLine = RapSeg[];

export type RapMode = "self" | "tts";
export type RapRoundKind = "blind" | "cypher" | "battle";

export type RapBeatId = "boombap" | "trap" | "disco" | "troisti" | "chip";
export interface RapBeat {
  id: RapBeatId;
  title: string;
  bpm: number;
}
/** Біти, які ТВ грає сам: на них лягає голос, у них плескає зал */
export const RAP_BEATS: RapBeat[] = [
  { id: "boombap", title: "Старий двір", bpm: 90 },
  { id: "trap", title: "Важкий бас", bpm: 76 },
  { id: "disco", title: "Фанк на підборах", bpm: 104 },
  { id: "troisti", title: "Троїсті музики", bpm: 100 },
  { id: "chip", title: "Ігрова приставка", bpm: 96 },
];

/** Рядок виступу, прив'язаний до біту */
export interface RapBar {
  /** Хто читає; null — голос гри (зачин) або автор поки що таємний */
  by: string | null;
  line: RapLine;
  /** Як вимовляти голосом гри */
  say: string;
  /** Початок від старту виступу й скільки місця є на біті, мс */
  at: number;
  ms: number;
  mode: RapMode;
  /** Зачин (рядок гри) чи панч (рядок гравця) */
  role: "verse" | "setup" | "punch";
  /** Скільки «Ого!» зібрав панч */
  oho: number;
}

export interface RapPerformanceView {
  index: number;
  total: number;
  kind: RapRoundKind;
  title: string;
  /** Хто на сцені; у сайфері — порожньо: авторів розкриє результат */
  performers: string[];
  /** Кого дисить трек раунду «Наосліп» — id гравця */
  rival: string | null;
  /** Гість, що підмінив одне слово; null — фіту немає */
  feat: string | null;
  bars: RapBar[];
  beat: RapBeatId;
  /** Довжина долі, мс */
  beatMs: number;
  duration: number;
  /** Як зал тримає ритм, 0…100 */
  hype: number;
}

export interface RapBallotItem {
  id: string;
  /** null — анонімно (сайфер) */
  author: string | null;
  title: string;
  lines: RapLine[];
  mode: RapMode;
}

export interface RapResultItem {
  id: string;
  author: string;
  title: string;
  lines: RapLine[];
  voters: string[];
  points: number;
  /** Бонус за сміливість (читав власним голосом) */
  brave: number;
  /** Бонус за те, що зал тримав ритм */
  crowd: number;
  /** Бонус за риму */
  rhyme: number;
  /** Бонус за «Ого!» */
  oho: number;
  /** Гість треку і його бали за голоси */
  feat: { by: string; points: number } | null;
  winner: boolean;
}

export interface RapRoundInfo {
  kind: RapRoundKind;
  title: string;
  text: string;
}

export interface RapAward {
  id: "hitmaker" | "rhymer" | "groove" | "brave" | "oho";
  emoji: string;
  title: string;
  playerId: string;
  text: string;
}

export interface RapPublic {
  phase: RapPhase;
  round: number;
  totalRounds: number;
  timer: { endsAt: number; duration: number } | null;
  serverNow: number;
  /** Псевдоніми гравців: id → текст */
  nicks: Record<string, string>;
  /** Псевдоніми для голосу */
  nickSay: Record<string, string>;
  actors: string[];
  done: string[];
  roundInfo: RapRoundInfo | null;
  /** Зачини сайферу, поки гравці пишуть */
  openers: string[];
  /** Хто з ким у батлі (по двоє, а якщо гравців непарно — одна трійка) */
  battles: string[][];
  /** Батл пишемо двічі: 1 — дис, 2 — відповідь */
  step: 1 | 2;
  performance: RapPerformanceView | null;
  /** Рядок, який закінчували в сайфері, — для голосування й результатів */
  opener: string | null;
  ballot: RapBallotItem[];
  /** Скільки голосів має кожен */
  votesEach: number;
  results: RapResultItem[];
  /** Ритм залу: id → відсоток влучань за останній виступ */
  groove: Record<string, number>;
  gained: Record<string, number>;
  awards: RapAward[];
}

export interface RapBlank {
  /** Питання, на яке відповідає слово: «Хто?», «Чим?», «Який?»… */
  q: string;
  /** Невеличка підказка, що саме вписати */
  hint: string;
  value: string | null;
}

/** Зізнання для досьє: ним скористається суперник у батлі */
export interface RapFact {
  id: string;
  q: string;
  /** Приклад у потрібному відмінку */
  hint: string;
}

export interface RapOption {
  id: string;
  /** Рядок гри, до якого треба дописати риму */
  text: string;
  /** Закінчення, що римуються */
  ends: string[];
  /** Слова-підказки */
  hints: string[];
}

/** Дописати рядок: зачин (один або на вибір) і відповідь гравця */
export interface RapTask {
  options: RapOption[];
  pick: number;
  text: string | null;
}

export interface RapPrivate {
  /** Вибір псевдоніма */
  nickOptions: { prefixes: { id: string; text: string }[]; suffixes: string[] } | null;
  /** Половинки, які вже обрали інші (кожен псевдонім — унікальний) */
  takenNicks: string[];
  /** Два питання досьє; null — уже надіслано або не час */
  facts: RapFact[] | null;
  blanks: RapBlank[];
  /** Назва складеного треку (текст — сюрприз до виступу) */
  verse: { title: string } | null;
  mode: RapMode | null;
  beat: RapBeatId;
  /** «Фіт»: одне слово в чужому треку, яке можна підмінити своїм */
  feat: { nick: string; q: string; hint: string; word: string | null; diss: boolean } | null;
  /** Рядки сайферу або батлу */
  tasks: RapTask[];
  /** Що суперник щойно сказав про тебе — на це й відповідаємо */
  heard: { nick: string; lines: RapLine[] } | null;
  rivalNick: string | null;
  /** Свої варіанти на голосуванні */
  own: string[];
  myVotes: string[];
  ohoLeft: number;
  error: string | null;
}

export type RapAction =
  | { type: "nick"; prefix: string; suffix: string }
  | { type: "reroll" }
  | { type: "facts"; facts: string[] }
  | { type: "words"; words: string[] }
  | { type: "feat"; word: string }
  | { type: "edit" }
  | { type: "mode"; mode: RapMode }
  | { type: "beat"; beat: RapBeatId }
  | { type: "lines"; lines: { pick: number; text: string }[]; mode?: RapMode }
  /** Плеск у долю; телефон сам знає, чи влучив */
  | { type: "groove" }
  | { type: "oho" }
  | { type: "vote"; id: string };

export const RAP_WORD_MAX = 30;
export const RAP_FACT_MAX = 28;
export const RAP_LINE_MAX = 60;

/** «Наосліп»: за кожен голос і бонус найкращому треку */
export const RAP_VOTE_POINTS = 500;
export const RAP_WIN_BONUS = 500;
/** Сайфер: за голос і за перемогу */
export const RAP_CYPHER_VOTE = 300;
export const RAP_CYPHER_WIN = 300;
/** Батл: банк ділиться за голосами, переможцю — ще бонус */
export const RAP_BATTLE_POT = 1500;
export const RAP_BATTLE_WIN = 500;
export const RAP_RHYME_BONUS = 100;
/** Гостю за кожен голос треку, в якому він підмінив слово */
export const RAP_FEAT_POINTS = 200;
/** Бонус за власний голос */
export const RAP_BRAVE_BONUS = 200;
/** Автору, якщо зал тримав ритм щонайменше на стільки відсотків */
export const RAP_CROWD_LEVEL = 60;
export const RAP_CROWD_BONUS = 200;
/** Глядачу, який тримав ритм, за виступ */
export const RAP_GROOVE_POINTS = 50;
/** Яку частку долей треба впіймати, щоб ритм рахувався повним */
export const RAP_GROOVE_NEED = 0.4;
/** Вікно влучання: частка долі в обидва боки */
export const RAP_GROOVE_WINDOW = 0.24;
export const RAP_OHO_POINTS = 50;
/** Скільки «Ого!» є в глядача на один батл */
export const RAP_OHO_MAX = 3;

/** Текст рядка без розмітки */
export const rapLineText = (line: RapLine) => line.map((s) => s.t).join("");

/** Останнє слово рядка: лише літери */
export function rapLastWord(text: string) {
  const words = text.toLowerCase().replace(/['’ʼ]/g, "").match(/[\p{L}]+/gu);
  return words?.at(-1) ?? "";
}

/** Чи римується рядок гравця із зачином: закінчення з переліку, але не те саме слово */
export function rapRhymes(text: string, ends: string[], setup: string) {
  // «-яд» і «-ад», «-їх» і «-іх» звучать однаково
  const soft = (x: string) => x.replace(/[яюєї]/g, (c) => ({ я: "а", ю: "у", є: "е", ї: "і" })[c]!);
  const w = rapLastWord(text);
  return !!w && w !== rapLastWord(setup) && ends.some((e) => w.length > e.length && soft(w).endsWith(soft(e)));
}
