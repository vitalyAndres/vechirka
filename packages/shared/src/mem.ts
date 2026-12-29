/** «Перша приватна мемарня»: спільне для сервера, ТВ і телефонів */

export const MEM = {
  minPlayers: 3,
  maxPlayers: 8,
  /** Полотно мему */
  w: 800,
  h: 600,
  /** Скільки разів за варку можна поміняти шаблон */
  swaps: 1,
  /** Скільки своїх фото дає кожен у режимі «Власний розлив» */
  photosEach: 2,
} as const;

/** Напис зверху чи знизу, табличка на предметі, репліка в бульбашці */
export type MemSlotKind = "cap" | "label" | "bubble";
export const MEM_LEN: Record<MemSlotKind, number> = { cap: 70, label: 26, bubble: 46 };

export interface MemSlot {
  kind: MemSlotKind;
  x: number;
  y: number;
  w: number;
  h: number;
  /** Що сюди писати — підказка в полі на телефоні */
  hint: string;
  /** Куди вказує хвостик бульбашки */
  tail?: [number, number];
}
export interface MemTemplate {
  id: string;
  title: string;
  slots: MemSlot[];
}

const cap = (y: number, hint: string): MemSlot => ({ kind: "cap", x: 24, y, w: 752, h: 112, hint });
const TOP = cap(12, "Напис зверху");
const BOTTOM = cap(476, "Напис знизу");
const label = (x: number, y: number, w: number, h: number, hint: string): MemSlot => ({ kind: "label", x, y, w, h, hint });
const bubble = (x: number, y: number, w: number, h: number, tail: [number, number], hint: string): MemSlot => ({ kind: "bubble", x, y, w, h, tail, hint });

export const MEM_TEMPLATES: MemTemplate[] = [
  { id: "accountant", title: "Кіт-бухгалтер", slots: [TOP, BOTTOM] },
  { id: "goosejob", title: "Гусак на співбесіді", slots: [bubble(28, 24, 340, 134, [112, 222], "Що питають"), bubble(420, 24, 350, 134, [560, 216], "Що каже гусак")] },
  { id: "balloon", title: "Їжак і кулька", slots: [label(424, 104, 236, 104, "Що це за кулька"), label(92, 494, 300, 84, "Хто такий їжак")] },
  { id: "granny", title: "Бабуся з добавкою", slots: [bubble(24, 20, 420, 126, [132, 236], "Що каже бабуся"), label(500, 500, 270, 80, "Хто вже не може")] },
  { id: "dogcar", title: "Пес за кермом", slots: [label(132, 366, 250, 70, "Хто веде"), label(436, 366, 250, 70, "Хто поруч"), BOTTOM] },
  { id: "bath", title: "Ванна на восьмому поверсі", slots: [TOP, BOTTOM] },
  { id: "wire", title: "Голуб на дроті", slots: [label(286, 300, 240, 92, "Хто цей голуб"), label(520, 60, 250, 80, "Хто решта"), BOTTOM] },
  { id: "cosmo", title: "Космонавт на городі", slots: [TOP, BOTTOM] },
  { id: "herobus", title: "Супергерой у маршрутці", slots: [TOP, BOTTOM] },
  { id: "stairs", title: "Холодильник на п'ятий поверх", slots: [label(326, 128, 176, 130, "Що це за вантаж"), label(20, 500, 290, 80, "Хто несе"), label(560, 18, 226, 84, "Хто керує")] },
  { id: "snail", title: "Равлик на фініші", slots: [TOP, BOTTOM] },
  { id: "dumpling", title: "Вареник-утікач", slots: [label(64, 424, 270, 92, "Від чого тікає"), label(470, 486, 300, 88, "Хто тікає")] },
  { id: "night", title: "О третій ночі", slots: [TOP, BOTTOM] },
  { id: "bear", title: "Ведмідь і весна", slots: [bubble(24, 22, 330, 124, [180, 196], "Що каже весна"), bubble(396, 60, 376, 130, [540, 238], "Що каже ведмідь")] },
  { id: "cheeks", title: "Запас на чорний день", slots: [TOP, label(96, 312, 200, 104, "Що за лівою щокою"), label(504, 312, 200, 104, "Що за правою щокою")] },
  { id: "fishphoto", title: "Фото на пам'ять", slots: [TOP, BOTTOM] },
  { id: "umbrella", title: "Одна парасолька", slots: [label(286, 62, 300, 84, "Що це за парасолька"), label(330, 494, 250, 80, "Хто сухий"), label(44, 494, 250, 80, "Хто мокрий")] },
  { id: "cactus", title: "Обійми", slots: [label(74, 488, 290, 88, "Хто кактус"), label(450, 156, 210, 110, "Хто кулька")] },
  { id: "vacuum", title: "Кіт на пилососі", slots: [TOP, BOTTOM] },
  { id: "xray", title: "Рентген", slots: [bubble(24, 22, 390, 128, [108, 226], "Що каже лікар"), label(462, 446, 290, 84, "Що там усередині")] },
  { id: "skate", title: "Дід на скейті", slots: [TOP, BOTTOM] },
  { id: "queue", title: "Черга з однієї особи", slots: [TOP, BOTTOM] },
  { id: "cow", title: "Корова на льоду", slots: [TOP, BOTTOM] },
  { id: "puddle", title: "Відображення", slots: [label(44, 70, 260, 88, "Хто насправді"), label(232, 498, 260, 84, "Ким себе бачить")] },
  { id: "family", title: "Сімейне фото", slots: [TOP, BOTTOM] },
  { id: "volcano", title: "Гасіння вулкана", slots: [label(330, 210, 290, 100, "Що це за вулкан"), label(24, 500, 300, 80, "Хто гасить")] },
  { id: "mosquito", title: "Інтерв'ю з комаром", slots: [bubble(24, 20, 350, 122, [190, 196], "Питання"), bubble(410, 20, 366, 130, [560, 232], "Що каже комар")] },
  { id: "sloth", title: "Працівник місяця", slots: [label(250, 398, 300, 72, "Хто на портреті"), cap(484, "За що дали звання")] },
  { id: "sign", title: "Пес щось приніс", slots: [TOP, BOTTOM] },
  { id: "fridge", title: "Нічне світло", slots: [TOP, BOTTOM] },
  { id: "rescue", title: "Рятувальник риб", slots: [TOP, label(60, 488, 290, 86, "Хто рятує"), label(480, 488, 290, 86, "Кого рятують")] },
  { id: "potato", title: "Картопля на дивані", slots: [TOP, BOTTOM] },
  { id: "wizard", title: "Чарівник-початківець", slots: [TOP, label(470, 484, 300, 88, "Що вийшло")] },
  { id: "elephant", title: "Слон за торшером", slots: [TOP, label(270, 330, 260, 92, "Що намагаються приховати")] },
];
/** Своє фото: класичні два написи */
export const MEM_PHOTO: MemTemplate = { id: "photo", title: "Своє фото", slots: [TOP, BOTTOM] };
export const memTemplate = (id: string | null | undefined) => (id === "photo" ? MEM_PHOTO : MEM_TEMPLATES.find((t) => t.id === id));

/** Оцінка дегустатора: 0…3 */
export const MEM_GRADES = [
  { title: "Вода", text: "ні смаку, ні запаху", color: "#8fc4e8" },
  { title: "Пінка", text: "усміхнуло", color: "#f3dfa0" },
  { title: "Міцне", text: "смішно", color: "#f0a43a" },
  { title: "Вибух", text: "корок у стелі", color: "#e2543c" },
] as const;

export const MEM_POINTS = {
  /** За середню оцінку 3 із 3; решта — пропорційно */
  full: 300,
  /** Найміцніший мем варки */
  best: 100,
  /** Таємний інгредієнт у третій варці */
  ingredient: 60,
  /** Дегустаторові, чия оцінка збіглася з думкою більшості */
  taste: 15,
} as const;

/** Кожному свій шаблон, один на всіх, міцна: бали вдвічі й інгредієнт */
export type MemKind = "own" | "same" | "strong";
export type MemPhase = "intro" | "snap" | "brew" | "taste" | "pour" | "round" | "cellar" | "final";

export interface MemView {
  n: number;
  tpl: string;
  /** Адреса фото, якщо шаблон — своє фото */
  url: string | null;
  texts: string[];
  /** До відкриття — null */
  author: string | null;
  /** Хто як оцінив; до відкриття — null */
  grades: Record<string, number> | null;
  /** Середня оцінка 0…3 */
  avg: number;
  points: number;
  best: boolean;
  /** Чи влучив інгредієнт */
  used: boolean;
}

export interface MemAward {
  id: string;
  emoji: string;
  title: string;
  playerId: string;
  text: string;
}

export interface MemPublic {
  phase: MemPhase;
  mode: string;
  timer: { endsAt: number; duration: number } | null;
  serverNow: number;
  order: string[];
  round: number;
  rounds: number;
  kind: MemKind;
  mult: number;
  ingredient: string | null;
  /** Шаблон, спільний для всіх (варка «З одного чана») */
  common: { tpl: string; url: string | null } | null;
  /** Хто вже закоркував мем, оцінив або здав фото */
  done: string[];
  /** Скільки літер уже налито в кожен чан: ТВ показує, як він кипить */
  brewed: Record<string, number>;
  photos: Record<string, number>;
  meme: MemView | null;
  at: number;
  total: number;
  /** Меми варки, від найміцнішого */
  results: MemView[];
  gained: Record<string, number>;
  /** Погріб: усі меми вечора, від найміцнішого */
  album: MemView[];
  awards: MemAward[];
}

export interface MemPrivate {
  tpl: string | null;
  url: string | null;
  texts: string[];
  swaps: number;
  ready: boolean;
  /** На столі мій мем */
  mine: boolean;
  grade: number | null;
  error: string | null;
}

export type MemAction =
  | { t: "text"; n: number; i: number; v: string }
  | { t: "swap" }
  | { t: "ready"; on: boolean }
  | { t: "grade"; n: number; v: number }
  | { t: "photo"; img: string }
  | { t: "enough" };
