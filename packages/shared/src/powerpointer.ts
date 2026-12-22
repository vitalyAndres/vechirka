/** Типи гри «Паверпоінтер», спільні для сервера і клієнта. */

export type PPPhase =
  | "intro"
  | "titles"
  | "pick"
  | "ready"
  | "present"
  | "comments"
  | "review"
  | "awardsWrite"
  | "awardsShow"
  | "final";

export type PPSlideKind = "greet" | "title" | "picture" | "text" | "question" | "thanks";

/** Порядок слайдів у кожній презентації */
export const PP_SLIDES: PPSlideKind[] = ["greet", "title", "picture", "text", "picture", "text", "picture", "question", "thanks"];

/** Фото з бібліотеки картинок (відібрані в адмінці); файл віддає сервер за адресою ppImagePath(id) */
export type PPPicture = { type: "photo"; id: string; title: string; credit: string };

/** Шлях до картинки на сервері гри */
export const ppImagePath = (id: string) => `/pp-img/${id}`;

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
  /** Текст слайда: заголовок, текстовий слайд */
  text?: string;
  /** Чиє питання (слайд «question»); без автора — від гри */
  by?: string;
  picture?: PPPicture;
}

export interface PPComment {
  by: string;
  text: string;
}

export interface PPResult {
  speaker: string;
  assistant: string;
  title: string;
  ups: number;
  downs: number;
  /** Очки за натискання */
  pressScore: number;
  /** Очки за графік (середній рівень залу) */
  graphScore: number;
  /** Разом спікеру */
  total: number;
  /** Асистенту — половина */
  assistantPoints: number;
  peak: number;
  comments: PPComment[];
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
  timer: { endsAt: number; duration: number } | null;
  serverNow: number;
  /** Номер виступу з 1 */
  talk: number;
  totalTalks: number;
  /** Хто за ким виступає: спікер і асистент */
  order: { speaker: string; assistant: string }[];
  speaker: string | null;
  assistant: string | null;
  title: string | null;
  slideIndex: number;
  slide: PPSlide | null;
  /** Наступний слайд уже обрано асистентом */
  nextReady: boolean;
  /** Рівень залу зараз */
  meter: number;
  /** 100 звичайно; у режимі ажіотажу — більше */
  meterMax: number;
  boost: boolean;
  ups: number;
  downs: number;
  /** Рівень залу кожні пів секунди виступу */
  history: number[];
  actors: string[];
  done: string[];
  result: PPResult | null;
  /** Скільки виступів уже завершено — для таблиці */
  results: PPResult[];
  awards: PPAward[];
}

export interface PPTitleSlot {
  index: number;
  /** Заголовок з пропуском ____ */
  template: string;
  fill: string | null;
}

export type PPRole = "speaker" | "assistant" | "audience";

export interface PPPrivate {
  role: PPRole | null;
  slots: PPTitleSlot[];
  /** Спікер обирає тему (фаза pick) */
  titleOptions: { id: string; text: string }[];
  /** Асистент: варіанти для наступного слайда */
  options: PPSlide[];
  optionsFor: number | null;
  chosen: number | null;
  /** Спікер: коли можна гортати далі (час сервера) */
  nextAt: number | null;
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
  | { type: "fill"; index: number; text: string }
  | { type: "pickTitle"; id: string }
  | { type: "choose"; index: number }
  | { type: "next" }
  | { type: "react"; up: boolean }
  | { type: "ask"; text: string }
  | { type: "comment"; text: string }
  | { type: "award"; name: string; to: string };

export const PP_FILL_MAX = 40;
export const PP_COMMENT_MAX = 80;
export const PP_QUESTION_MAX = 80;
/** Автору питання, на яке спікер відповідав зі сцени */
export const PP_QUESTION_POINTS = 300;
export const PP_AWARD_MAX = 40;
/** Звичайна шкала залу і шкала ажіотажу */
export const PP_METER_MAX = 100;
export const PP_BOOST_MAX = 150;
/** Очки за нагороду */
export const PP_AWARD_POINTS = 300;
/** Очки за натискання */
export const PP_UP_POINTS = 5;
export const PP_DOWN_POINTS = 5;
/** Очки за графік: середній рівень × це число */
export const PP_GRAPH_POINTS = 8;

/** Підставити заповнення в заголовок */
export function ppFillTitle(template: string, fill: string): string {
  return template.replace("____", fill.trim());
}
