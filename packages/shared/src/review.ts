/**
 * «Відгук на одну ніч»: кожному випадає товар (його бачать усі) і таємна ніч.
 * Пишеш відгук наче на товар, а зала вгадує, про яку ніч насправді мова.
 */

export type ReviewPhase = "intro" | "roundIntro" | "write" | "reply" | "read" | "guess" | "reveal" | "final";

export type ReviewGoodsId = "washer" | "hotel" | "vacuum" | "sofa" | "scooter" | "pizza" | "coffee" | "gym" | "ride" | "fridge" | "mower" | "course";

/** Назва товару й у знахідному: «Відгук на …» */
export const REVIEW_GOODS: Record<ReviewGoodsId, { title: string; on: string }> = {
  washer: { title: "Пральна машина", on: "пральну машину" },
  hotel: { title: "Готель", on: "готель" },
  vacuum: { title: "Пилосос", on: "пилосос" },
  sofa: { title: "Розкладний диван", on: "розкладний диван" },
  scooter: { title: "Прокатний самокат", on: "прокатний самокат" },
  pizza: { title: "Доставка піци", on: "доставку піци" },
  coffee: { title: "Кавомашина", on: "кавомашину" },
  gym: { title: "Абонемент у спортзал", on: "абонемент у спортзал" },
  ride: { title: "Атракціон", on: "атракціон" },
  fridge: { title: "Холодильник", on: "холодильник" },
  mower: { title: "Газонокосарка", on: "газонокосарку" },
  course: { title: "Курси водіння", on: "курси водіння" },
};

export const REVIEW_MAX = 90;
export const REVIEW_REPLY_MAX = 110;
export const REVIEW_OPTIONS = 6;

export const REVIEW_POINTS = {
  /** Вгадати ніч: одразу й під кінець */
  fast: 300,
  slow: 150,
  /** Вгадати, скільки зірок сховано */
  stars: 50,
  /** Авторові за кожного, хто впізнав */
  hit: 100,
  /** Авторові, якщо впізнали не всі: натяк мав бути тонким */
  subtle: 150,
};

/** Слово, яке видає ніч: показуємо word, ловимо за початком stem (або лише ціле слово) */
export interface ReviewBan {
  word: string;
  stem: string;
  whole?: boolean;
}

const words = (s: string) =>
  s
    .toLocaleLowerCase("uk")
    .replace(/[’ʼ`´]/g, "'")
    .split(/[^а-щьюяґєіїa-z0-9']+/u)
    .filter(Boolean);

/** Яке заборонене слово трапилось у тексті */
export function reviewBanned(text: string, ban: ReviewBan[]): string | null {
  const list = words(text);
  return ban.find((b) => list.some((w) => (b.whole ? w === b.stem : w.startsWith(b.stem))))?.word ?? null;
}

/** Чому відгук ще не можна надіслати (null — можна) */
export function reviewProblem(plus: string, minus: string, stars: number, ban: ReviewBan[]): string | null {
  const bad = reviewBanned(`${plus} ${minus}`, ban);
  if (bad) return `Слово «${bad}» видає ніч. Заміни його`;
  if (plus.trim().length < 3 && minus.trim().length < 3) return "Напиши хоч щось: сподобалось чи ні";
  if (!Number.isInteger(stars) || stars < 1 || stars > 5) return "Постав зірки";
  return null;
}

export interface ReviewCard {
  author: string;
  goods: ReviewGoodsId;
  plus: string;
  minus: string;
  /** Не встигли написати: відгук склала гра */
  auto: boolean;
  reply: { by: string; text: string } | null;
}

export interface ReviewAward {
  id: string;
  emoji: string;
  title: string;
  playerId: string;
  text: string;
}

export interface ReviewPublic {
  phase: ReviewPhase;
  round: number;
  totalRounds: number;
  multiplier: number;
  /** Чи магазин відповідає на відгуки в цьому раунді */
  withReply: boolean;
  timer: { endsAt: number; duration: number } | null;
  serverNow: number;
  /** Хто що описує (видно всім) */
  orders: { id: string; goods: ReviewGoodsId }[];
  turn: number;
  card: ReviewCard | null;
  /** Коли має прозвучати кожен рядок, мс від початку фази */
  lineAt: number[];
  options: string[];
  worth: number;
  actors: string[];
  done: string[];
  reveal: {
    right: number;
    stars: number;
    guesses: Record<string, { i: number; stars: number | null }>;
    gained: Record<string, number>;
    subtle: boolean;
  } | null;
  awards: ReviewAward[];
}

export interface ReviewPrivate {
  goods: ReviewGoodsId | null;
  /** Таємна ніч */
  night: string | null;
  ban: ReviewBan[];
  /** Готові фрази з життя товару */
  phrases: string[];
  sent: { plus: string; minus: string; stars: number } | null;
  /** Чужий відгук, на який відповідаєш від імені магазину */
  ticket: Pick<ReviewCard, "author" | "goods" | "plus" | "minus"> | null;
  reply: string | null;
  answer: { i: number; stars: number | null } | null;
}

export type ReviewAction =
  | { t: "write"; plus: string; minus: string; stars: number }
  | { t: "edit" }
  | { t: "reply"; text: string }
  | { t: "answer"; i: number }
  | { t: "stars"; n: number };

/** Рядки, які ведучий читає вголос */
export function reviewLines(c: ReviewCard): { who: "client" | "shop"; label: string; text: string }[] {
  return [
    ...(c.plus ? [{ who: "client" as const, label: "Сподобалось", text: c.plus }] : []),
    ...(c.minus ? [{ who: "client" as const, label: "Не сподобалось", text: c.minus }] : []),
    ...(c.reply ? [{ who: "shop" as const, label: "Відповідь магазину", text: c.reply.text }] : []),
  ];
}
