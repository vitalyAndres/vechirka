/**
 * «Сліпошарий еліас»: на ТВ кадр, який поступово проявляється. Хто впізнав — тисне «Знаю!» і відповідає.
 * Що раніше натиснуто, то більше балів; помилка — і до наступного кадру лише дивишся.
 */

export const BLURRY = {
  /** Скільки балів за кадр: на самому початку й коли все вже видно */
  best: 500,
  least: 100,
  /** Хто вгадав перше */
  first: 100,
  answerMax: 40,
  /** «Свої кадри»: по скільки фото з телефона */
  photosEach: 2,
  framesPhotos: 8,
  /** Наскільки далі видно тому, хто підглядає */
  peekAhead: 0.24,
  /** Туман повертає проявлення назад на таку частку */
  fogBack: 0.22,
  /** Автор свого кадру: за кожного, хто впізнав; що пізніше, то більше */
  authorEach: 60,
  authorMax: 400,
} as const;

/** Бали за відповідь, якщо «Знаю!» натиснуто, коли проявилась частка p */
export function blurryPoints(p: number, double = false): number {
  const q = Math.max(0, Math.min(1, p));
  const v = Math.round((BLURRY.best - (BLURRY.best - BLURRY.least) * q) / 10) * 10;
  return double ? v * 2 : v;
}

export type BlurryMode = "mix" | "easy" | "photos" | "sprint";
export type BlurryKind = "thing" | "animal" | "food" | "place" | "art" | "logo" | "scene" | "photo";
export const BLURRY_KINDS: Record<BlurryKind, { emoji: string; title: string; ask: string }> = {
  thing: { emoji: "🧰", title: "Річ", ask: "Що це за річ?" },
  animal: { emoji: "🐾", title: "Жива істота", ask: "Хто це?" },
  food: { emoji: "🍽️", title: "Їстівне", ask: "Що це за їжа?" },
  place: { emoji: "🏛️", title: "Місце", ask: "Що це за місце?" },
  art: { emoji: "🖼️", title: "Відома картина", ask: "Яка це картина?" },
  logo: { emoji: "🏷️", title: "Логотип", ask: "Чий це знак?" },
  scene: { emoji: "🤯", title: "Дивна сцена", ask: "Що тут коїться?" },
  photo: { emoji: "📸", title: "Кадр від гравця", ask: "Що це?" },
};

/** Як саме кадр ховається */
export type BlurryEffect = "pixel" | "blur" | "zoom" | "tiles" | "peep" | "shuffle" | "heat";
export const BLURRY_EFFECTS: Record<BlurryEffect, { title: string; text: string }> = {
  pixel: { title: "Великі пікселі", text: "Спершу квадрати, потім щось схоже на правду" },
  blur: { title: "Без окулярів", text: "Різкість повертається повільно" },
  zoom: { title: "Впритул", text: "Камера від'їжджає від самісінького носа" },
  tiles: { title: "Плитка", text: "Шматочки відпадають один за одним" },
  peep: { title: "Ліхтарик", text: "Світла пляма гуляє кадром і росте" },
  shuffle: { title: "Каша", text: "Шматки переплутано, вони розповзаються по місцях" },
  heat: { title: "Тепловізор", text: "Кольори брешуть, форма — майже ні" },
};

export type BlurryTwist = "double" | "blink" | "liar" | "flip";
export const BLURRY_TWISTS: Record<BlurryTwist, { emoji: string; title: string; text: string }> = {
  double: { emoji: "💰", title: "Подвійний кадр", text: "Усі бали за нього ×2" },
  blink: { emoji: "⚡", title: "Спалах", text: "Кадр блимне повністю на мить і сховається. Не кліпайте" },
  liar: { emoji: "🤥", title: "Ведучий підказує", text: "Підказка буде. Чи правдива вона — інше питання" },
  flip: { emoji: "🙃", title: "Догори дриґом", text: "Кадр висить на стелі" },
};

export type BlurryPhase = "intro" | "collect" | "card" | "show" | "reveal" | "final";
export type BlurryState = "typing" | "right" | "wrong";

export interface BlurryFrame {
  src: string;
  w: number;
  h: number;
  kind: BlurryKind;
  effect: BlurryEffect;
  seed: number;
}

export interface BlurryRow {
  id: string;
  /** Коли натиснуто «Знаю!»: частка проявлення */
  p: number;
  text: string;
  right: boolean;
  first: boolean;
  points: number;
  /** Промах, який можна зарахувати голосами решти: скільки вже «за» і скільки треба; null — нічого вирішувати */
  appeal: { yes: number; need: number; done: boolean } | null;
}

export interface BlurryReveal {
  answer: string;
  note: string;
  credit: string;
  rows: BlurryRow[];
  author: { id: string; points: number } | null;
  /** Чи збрехала підказка (null — її не було) */
  lied: boolean | null;
}

export interface BlurryPublic {
  phase: BlurryPhase;
  mode: BlurryMode;
  serverNow: number;
  timer: { endsAt: number; duration: number } | null;
  round: number;
  total: number;
  kind: BlurryKind | null;
  effect: BlurryEffect | null;
  twist: BlurryTwist | null;
  final: boolean;
  frame: BlurryFrame | null;
  /** Проявлення: почалося в t0, триває dur */
  t0: number;
  dur: number;
  hint: string | null;
  /** Хто напустив туману в цьому кадрі */
  fog: string | null;
  answers: { id: string; p: number; state: BlurryState }[];
  reveal: BlurryReveal | null;
  photos: Record<string, number>;
  ready: string[];
  awards: { id: string; emoji: string; title: string; playerId: string; text: string }[];
}

export interface BlurryPrivate {
  round: number;
  role: "player" | "author";
  state: BlurryState | null;
  /** Варіанти, якщо в цьому кадрі не пишуть, а обирають. Приходять лише після «Знаю!» */
  options: string[] | null;
  /** До якої миті треба відповісти */
  until: number;
  /** Скільки буде за правильну відповідь */
  stake: number;
  text: string;
  peeks: number;
  peekUntil: number;
  fog: boolean;
  /** За кого вже віддано голос «зарахувати» */
  votes: string[];
  gained: number;
}

export type BlurryAction =
  | { t: "know" }
  | { t: "answer"; text: string }
  | { t: "peek" }
  | { t: "fog" }
  | { t: "count"; id: string }
  | { t: "photo"; img: string; text: string; w: number; h: number }
  | { t: "ready" };
