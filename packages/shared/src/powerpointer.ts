/** Типи гри «Паверпоінтер», спільні для сервера і клієнта. */

export type PPPhase =
  | "intro"
  | "snap"
  | "titles"
  | "pick"
  | "ready"
  | "present"
  | "comments"
  | "review"
  | "relayIntro"
  | "relay"
  | "relayEnd"
  | "awardsWrite"
  | "awardsShow"
  | "final";

export type PPSlideKind = "title" | "picture" | "text" | "chart" | "chant" | "question" | "thanks";

/** Слайди, які обирає асистент */
export const PP_CHOSEN: PPSlideKind[] = ["picture", "text", "chart", "chant", "question"];

/** Шаблони оформлення: у кожної доповіді свій */
export const PP_LOOKS = ["office", "school", "eco", "wedding", "startup", "factory", "kids", "space", "canteen", "lux"] as const;
export type PPLook = (typeof PP_LOOKS)[number];

/** Як слайд влітає на екран */
export const PP_FX = ["spin", "blinds", "checker", "bounce", "drop", "zoom"] as const;
export type PPFx = (typeof PP_FX)[number];

/** Звуки з пульта асистента */
export const PP_SOUNDS = ["claps", "drum", "tada", "fail", "bell", "gasp"] as const;
export type PPSound = (typeof PP_SOUNDS)[number];

/** Кольори маркера */
export const PP_INKS = ["#d8262c", "#1f5fd0", "#14222b", "#f2c200"];

export type PPChartType = "pie" | "bars" | "line" | "venn" | "flow" | "pyramid";
export interface PPChart {
  type: PPChartType;
  title: string;
  parts: { t: string; v: number }[];
}

/** Жанр доповіді: ким прикидається спікер */
export interface PPGenre {
  id: string;
  title: string;
  /** «Ти — …» на телефоні спікера, «у ролі: …» на ТВ */
  role: string;
  /** Що робити, одним реченням */
  brief: string;
}

/** Фото з бібліотеки картинок (відібрані в адмінці); файл віддає сервер за адресою ppImagePath(id). url — фото когось із гравців */
export type PPPicture = { type: "photo"; id: string; title: string; credit: string; url?: string };

/** Шлях до картинки на сервері гри */
export const ppImagePath = (id: string) => `/pp-img/${id}`;

export const ppPictureUrl = (p: PPPicture) => p.url ?? ppImagePath(p.id);

/** Ідентифікатор картинки: px-123 — з Pixabay; UUID — з Openverse (вбудований набір і додані раніше) */
export const PP_IMAGE_ID = /^(?:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|px-[0-9]{1,12})$/;

/** Картинка з Pixabay */
export const ppFromPixabay = (id: string) => id.startsWith("px-");

/** Картинка в наборі адмінки: файл лежить на сервері, тут — опис і авторство */
export interface PPImageData {
  /** Ідентифікатор картинки (див. PP_IMAGE_ID) */
  id: string;
  title: string;
  creator: string;
  /** pixabay, cc0, pdm, by, by-sa, by-nc… */
  license: string;
  licenseVersion: string;
  /** pixabay, flickr, wikimedia… */
  source: string;
  /** Сторінка оригіналу */
  url: string;
}

/** Результат пошуку картинок (Pixabay) для адмінки */
export interface PPSearchResult extends PPImageData {
  width: number | null;
  height: number | null;
  /** Уже є в бібліотеці (у будь-якому наборі) */
  inLibrary: boolean;
}

export interface PPSearchPage {
  results: PPSearchResult[];
  page: number;
  pageCount: number;
  total: number;
}

/** Стан ключа Pixabay в адмінці (сам ключ на клієнт не віддаємо) */
export interface PPKeyState {
  configured: boolean;
  /** Ключ заданий змінною середовища PIXABAY_API_KEY — в адмінці його не змінити */
  fromEnv: boolean;
}

export interface PPAddReport {
  added: number;
  duplicates: number;
  failed: number;
}

/** «CC BY-SA 2.0», «CC0», «суспільне надбання» */
export function ppLicenseLabel(license: string, version?: string | null) {
  const l = license.toLowerCase();
  if (l === "pdm") return "суспільне надбання";
  if (l === "cc0") return "CC0";
  if (l === "pixabay") return "ліцензія Pixabay";
  return `CC ${l.toUpperCase()}${version ? ` ${version}` : ""}`;
}

/** Підпис під фото: автор · ліцензія · джерело */
export function ppCredit(d: Pick<PPImageData, "creator" | "license" | "licenseVersion" | "source">) {
  return `${d.creator.trim() || "автор невідомий"} · ${ppLicenseLabel(d.license, d.licenseVersion)} · ${d.source.replace(/_/g, " ")}`;
}

export interface PPSlide {
  kind: PPSlideKind;
  /** Текст слайда: заголовок, текст, речівка, питання */
  text?: string;
  /** Чиє питання, чий факт або чиє фото; без автора — від гри */
  by?: string;
  picture?: PPPicture;
  chart?: PPChart;
}

export interface PPComment {
  by: string;
  text: string;
}

/** Що почули глядачі з чуйкою */
export interface PPHeard {
  by: string;
  text: string;
  /** Спікер запротестував: не рахується */
  struck?: boolean;
}

export interface PPResult {
  speaker: string;
  assistant: string;
  title: string;
  ups: number;
  downs: number;
  /** Середній рівень залу */
  avg: number;
  /** Очки за настрій залу */
  graphScore: number;
  /** Хто вставав */
  ovations: string[];
  ovationScore: number;
  /** Разом спікеру */
  total: number;
  /** Асистенту — половина */
  assistantPoints: number;
  peak: number;
  comments: PPComment[];
  /** Чий відгук сподобався спікеру */
  favourite: string | null;
  heard: PPHeard[];
  /** Номери слайдів на графіку: [слайд, відлік графіка] */
  marks: number[];
  /** Найкращий слайд виступу */
  best: PPSlide | null;
}

export interface PPAward {
  id: string;
  emoji: string;
  title: string;
  playerId: string;
  /** «від Олі» */
  text: string;
  from: string;
}

export interface PPPublic {
  phase: PPPhase;
  mode: string;
  adult: boolean;
  timer: { endsAt: number; duration: number } | null;
  serverNow: number;
  /** Номер виступу з 1 */
  talk: number;
  totalTalks: number;
  /** Хто за ким виступає: спікер і асистент */
  order: { speaker: string; assistant: string }[];
  /** Хто зараз на сцені (і в естафеті теж) */
  speaker: string | null;
  assistant: string | null;
  genre: PPGenre | null;
  title: string | null;
  look: PPLook;
  fx: PPFx;
  slideIndex: number;
  /** Порядок слайдів цього виступу */
  kinds: PPSlideKind[];
  slide: PPSlide | null;
  /** Коли слайд перегорнеться сам (час сервера) */
  slideEndsAt: number | null;
  /** Наступний слайд уже обрано асистентом */
  nextReady: boolean;
  /** Рівень залу зараз: 0–100, а в ажіотажі до 150 */
  meter: number;
  boost: boolean;
  ups: number;
  downs: number;
  /** Настрій кожного глядача: −2…2 */
  crowd: Record<string, number>;
  /** Хто встав цього виступу */
  standing: string[];
  /** Спікер передав питання в зал */
  spot: { id: string; until: number; say?: string } | null;
  /** «Технічні неполадки»: що на екрані */
  glitch: { text: string; until: number } | null;
  heard: PPHeard[];
  /** Репліка бота-доповідача */
  say: string | null;
  /** Рівень залу кожні пів секунди — після виступу */
  history: number[];
  actors: string[];
  done: string[];
  /** Скільки фото здав кожен (режим «Свої фото») */
  photos: Record<string, number>;
  result: PPResult | null;
  /** Скільки виступів уже завершено — для таблиці */
  results: PPResult[];
  /** Естафета: хто вже виступив і скільки взяв */
  relay: { at: number; total: number; turns: { id: string; points: number }[] } | null;
  /** Слайд вечора */
  best: { slide: PPSlide; look: PPLook; speaker: string; assistant: string; title: string; level: number } | null;
  awards: PPAward[];
}

export interface PPTitleSlot {
  index: number;
  kind: "title" | "fact";
  /** Заголовок або факт з пропуском ____ */
  template: string;
  fill: string | null;
}

export type PPRole = "speaker" | "assistant" | "audience";

export interface PPHunch {
  id: string;
  text: string;
  mine: boolean;
  hit: boolean;
}

export interface PPPrivate {
  role: PPRole | null;
  slots: PPTitleSlot[];
  /** Спікер обирає тему й жанр (фаза pick) */
  titleOptions: { id: string; text: string; genre: PPGenre }[];
  /** Асистент: варіанти для наступного слайда */
  options: PPSlide[];
  optionsFor: number | null;
  chosen: number | null;
  /** Асистент: коли пульт знову дасть звук (час сервера) */
  soundAt: number;
  /** Спікер: коли можна гортати далі (час сервера) */
  nextAt: number | null;
  /** Спікер: підказка суфлера */
  cue: string | null;
  /** Спікер: що ще не використано */
  tools: { toss: boolean; glitch: boolean; protest: boolean };
  /** Глядач: на що ставить чуйка */
  hunches: PPHunch[];
  canStand: boolean;
  comment: string | null;
  /** Моє питання спікеру: його може обрати асистент */
  question: string | null;
  canAsk: boolean;
  award: { name: string; to: string } | null;
  /** Кому можна вручити нагороду */
  awardTargets: string[];
  error: string | null;
}

export type PPAction =
  | { type: "photo"; img: string }
  | { type: "noPhoto" }
  | { type: "fill"; index: number; text: string }
  | { type: "pickTitle"; id: string }
  | { type: "hunch"; id: string }
  | { type: "heard"; id: string }
  | { type: "choose"; index: number }
  | { type: "sound"; id: PPSound }
  | { type: "ink"; c: number; p: number[] }
  | { type: "wipe" }
  | { type: "next" }
  | { type: "cue" }
  | { type: "toss" }
  | { type: "glitch" }
  | { type: "react"; up: boolean }
  | { type: "stand" }
  | { type: "ask"; text: string }
  | { type: "comment"; text: string }
  | { type: "protest"; index: number }
  | { type: "favourite"; by: string }
  | { type: "award"; name: string; to: string };

/** Миттєві події лише для ТВ */
export type PPStream =
  | { t: "react"; by: string; up: boolean }
  | { t: "stand"; by: string }
  | { t: "sound"; id: PPSound }
  | { t: "ink"; s: string; id: number; c: number; p: number[] }
  | { t: "wipe" };

export const PP_FILL_MAX = 40;
export const PP_COMMENT_MAX = 80;
export const PP_QUESTION_MAX = 80;
export const PP_AWARD_MAX = 40;
/** Звичайна шкала залу і шкала ажіотажу */
export const PP_METER_MAX = 100;
export const PP_BOOST_MAX = 150;
/** Скільки фото здає кожен і скільки припущень робить чуйка */
export const PP_PHOTOS = 3;
export const PP_HUNCHES = 3;
/** Маркер: точок у шматку штриха й шматків на слайд */
export const PP_INK = { points: 60, strokes: 160 };

export const PP_POINTS = {
  /** Середній рівень залу × це число */
  graph: 8,
  /** Хтось у залі встав */
  ovation: 50,
  /** Питання глядача потрапило на слайд */
  question: 300,
  /** Чужий факт потрапив на слайд */
  fact: 100,
  /** Чуйка: кожне почуте й премія за всі три */
  hunch: 100,
  bingo: 150,
  /** Відгук, який обрав спікер */
  favourite: 200,
  /** Естафета: середній рівень × це число */
  relay: 5,
  /** Слайд вечора: спікеру й асистенту */
  best: 200,
  award: 300,
};

/** Підставити заповнення в заголовок */
export function ppFillTitle(template: string, fill: string): string {
  return template.replace("____", fill.trim());
}
