/** Типи гри «Енімем» (реп-вірші з власних слів), спільні для сервера і клієнта. */

export type RapPhase =
  | "intro"
  /** Вибір псевдоніма з двох половинок */
  | "nick"
  | "roundIntro"
  /** Гравці пишуть слова за підказками, потім обирають, хто читатиме */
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

export interface RapPerformanceView {
  index: number;
  total: number;
  author: string;
  title: string;
  /** Кого дисять (раунд батлу) — id гравця */
  rival: string | null;
  /** Гість, що підмінив одне слово; null — фіту немає */
  feat: string | null;
  mode: RapMode;
  lines: RapLine[];
  /** Як вимовляти кожен рядок голосом гри (псевдоніми — у вимові) */
  say: string[];
  /** Початок кожного рядка від старту виступу, мс */
  lineAt: number[];
  duration: number;
  /** Скільки 🔥 від залу під час виступу */
  hype: number;
}

export interface RapBallotItem {
  author: string;
  title: string;
  /** Перший рядок — щоб згадати вірш */
  preview: RapLine;
  mode: RapMode;
}

export interface RapResultItem {
  author: string;
  title: string;
  voters: string[];
  points: number;
  /** Бонус за сміливість (читав власним голосом) */
  brave: number;
  /** Гість треку і його бали за голоси */
  feat: { by: string; points: number } | null;
  winner: boolean;
}

export interface RapRoundInfo {
  kind: "intro" | "diss";
  emoji: string;
  title: string;
  text: string;
}

export interface RapAward {
  id: "hitmaker" | "hype" | "brave";
  emoji: string;
  title: string;
  playerId: string;
  text: string;
}

export interface RapPublic {
  phase: RapPhase;
  round: number;
  totalRounds: number;
  multiplier: number;
  timer: { endsAt: number; duration: number } | null;
  serverNow: number;
  /** Псевдоніми гравців: id → текст */
  nicks: Record<string, string>;
  /** Псевдоніми для голосу */
  nickSay: Record<string, string>;
  actors: string[];
  done: string[];
  roundInfo: RapRoundInfo | null;
  /** Хто кого дисить у раунді батлу: автор → суперник */
  rivals: Record<string, string>;
  performance: RapPerformanceView | null;
  ballot: RapBallotItem[];
  /** Скільки голосів має кожен */
  votesEach: number;
  results: RapResultItem[];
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

export interface RapPrivate {
  /** Вибір псевдоніма */
  nickOptions: { prefixes: { id: string; text: string }[]; suffixes: string[] } | null;
  /** Половинки, які вже обрали інші (кожен псевдонім — унікальний) */
  takenNicks: string[];
  blanks: RapBlank[];
  /** Готовий вірш (коли всі слова вписано) */
  verse: { title: string; lines: RapLine[] } | null;
  mode: RapMode | null;
  /** «Фіт»: одне слово в чужому треку, яке можна підмінити своїм */
  feat: { nick: string; q: string; hint: string; word: string | null; diss: boolean } | null;
  /** Суперник у раунді батлу — псевдонім */
  rivalNick: string | null;
  myVotes: string[];
  error: string | null;
}

export type RapAction =
  | { type: "nick"; prefix: string; suffix: string }
  | { type: "reroll" }
  | { type: "words"; words: string[] }
  | { type: "feat"; word: string }
  | { type: "edit" }
  | { type: "mode"; mode: RapMode }
  | { type: "hype" }
  | { type: "vote"; author: string };

export const RAP_WORD_MAX = 30;
/** Бали за кожен голос × множник раунду */
export const RAP_VOTE_POINTS = 500;
/** Бонус найкращому треку раунду × множник */
export const RAP_WIN_BONUS = 500;
/** Гостю за кожен голос треку, в якому він підмінив слово, × множник */
export const RAP_FEAT_POINTS = 200;
/** Бонус за власний голос × множник */
export const RAP_BRAVE_BONUS = 200;
/** Найбільше 🔥 від одного гравця за виступ */
export const RAP_HYPE_MAX = 25;

/** Текст рядка без розмітки */
export const rapLineText = (line: RapLine) => line.map((s) => s.t).join("");
