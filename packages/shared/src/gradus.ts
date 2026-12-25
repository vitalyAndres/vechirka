/**
 * «Градус маразму». Кожен отримує своє завдання й таємний градус: намалюй цуценя, миле рівно на 3 з 10.
 * Роботи по одній показує ТВ, решта вгадує градус. Хто певен, ставить на чуйку.
 * Фінал — гібрид: дві речі в одній роботі, градус — скільки там від першої.
 *
 * Усі градуси всередині гри — у відсотках (0…100); шкала «з 10» лише інакше їх підписує.
 */
import type { TelDrawing } from "./telephone";

export type GmPhase = "intro" | "roundIntro" | "make" | "guess" | "pour" | "result" | "scores" | "final";
export type GmMedium = "draw" | "text";
export type GmScale = "ten" | "pct";

export interface GmRound {
  id: "draw" | "text" | "mixDraw" | "mixText";
  medium: GmMedium;
  scale: GmScale;
  mix: boolean;
  mult: number;
  title: string;
  text: string;
}

export const GM_ROUNDS: Record<GmRound["id"], GmRound> = {
  draw: { id: "draw", medium: "draw", scale: "ten", mix: false, mult: 1, title: "Малюнок", text: "Намалюй рівно на свій таємний градус: ні більше, ні менше" },
  text: { id: "text", medium: "text", scale: "pct", mix: false, mult: 1, title: "Слово", text: "Напиши одне речення на свій таємний відсоток. Цифр писати не можна" },
  mixDraw: { id: "mixDraw", medium: "draw", scale: "pct", mix: true, mult: 2, title: "Гібрид", text: "Дві речі в одному малюнку, у точній пропорції. Усі бали подвійні" },
  mixText: { id: "mixText", medium: "text", scale: "pct", mix: true, mult: 2, title: "Гібрид", text: "Опиши істоту з двох частин, у точній пропорції. Усі бали подвійні" },
};

export const GM_MODES: Record<string, GmRound["id"][]> = {
  main: ["draw", "text", "mixDraw"],
  quick: ["text", "mixDraw"],
  art: ["draw", "draw", "mixDraw"],
  words: ["text", "text", "mixText"],
};

export const GM_TEXT_MAX = 90;
/** Ставок «на чуйку» на всю гру: більше ніж одна на раунд, але не на кожну роботу */
export const GM_CHIPS = 3;

/** Похибка, з якої починається кожна сходинка балів */
export const GM_HIT = 5;
export const GM_MISS = 20;
export const GM_POINTS = { hit: 1000, near: 600, warm: 300, cold: 100, sure: 1000, fine: 500 };

export function gmBase(diff: number): number {
  const d = Math.abs(diff);
  if (d <= GM_HIT) return GM_POINTS.hit;
  if (d <= 10) return GM_POINTS.near;
  if (d <= GM_MISS) return GM_POINTS.warm;
  if (d <= 30) return GM_POINTS.cold;
  return 0;
}

/** Ставка на чуйку: влучання — бонус, велика похибка — штраф, між ними — нічого */
export function gmSure(diff: number): number {
  const d = Math.abs(diff);
  return d <= GM_HIT ? GM_POINTS.sure : d > GM_MISS ? -GM_POINTS.fine : 0;
}

/** Крок повзунка й межі: у «з 10» немає нуля */
export const gmStep = (s: GmScale) => (s === "ten" ? 10 : 5);
export const gmMin = (s: GmScale) => (s === "ten" ? 10 : 0);
export function gmSnap(v: number, s: GmScale): number {
  const st = gmStep(s);
  return Math.min(100, Math.max(gmMin(s), Math.round(v / st) * st));
}
/** Як підписати градус: 7 або 70% */
export const gmLabel = (v: number, s: GmScale) => (s === "ten" ? String(Math.round(v / 10)) : `${Math.round(v)}%`);

/** Відповідь, де видає сама цифра: «на 80%», «7 з 10» */
export const gmHasNumber = (t: string) => /\d|%|відсот|процент/iu.test(t);

export interface GmTask {
  id: string;
  /** Після «Намалюй» / «Напиши»: «цуценя», «назву фільму». У гібриді — перша річ */
  what: string;
  /** Градус чого: «милоти» */
  trait: string;
  /** Дно й верх шкали (у гібриді порожні: там підписано самі рідини) */
  lo: string;
  hi: string;
  /** Гібрид: друга річ (градус — частка першої) */
  other?: string;
}

export interface GmGuess {
  id: string;
  at: number;
  sure: boolean;
  /** За влучність і за ставку, вже з множником */
  points: number;
  bonus: number;
}

export interface GmWork {
  index: number;
  total: number;
  author: string;
  task: GmTask;
  drawing?: TelDrawing;
  text?: string;
}

export interface GmAward {
  id: string;
  emoji: string;
  title: string;
  playerId: string;
  text: string;
}

export interface GmPublic {
  phase: GmPhase;
  serverNow: number;
  timer: { endsAt: number; duration: number } | null;
  round: number;
  rounds: number;
  info: GmRound | null;
  /** Хто здав роботу або зафіксував градус */
  done: string[];
  work: GmWork | null;
  /** Лише після вгадування */
  target: number | null;
  guesses: GmGuess[];
  authorPoints: number;
  gained: Record<string, number>;
  /** Хто нічого не здав у цьому раунді */
  missing: string[];
  awards: GmAward[];
}

export interface GmPrivate {
  key: string;
  /** Моє завдання: градус бачу лише я */
  task: (GmTask & { target: number }) | null;
  /** Одна заміна завдання на раунд; градус лишається */
  canSwap: boolean;
  submitted: boolean;
  /** Чернетка — щоб перезавантажена сторінка не починала з нуля */
  draft: { text?: string; drawing?: TelDrawing } | null;
  /** Моє вгадування */
  guess: { at: number; sure: boolean; locked: boolean } | null;
  chips: number;
  /** Авторові: хто куди схиляється просто зараз */
  lean: { id: string; at: number; locked: boolean }[] | null;
  error: string | null;
  /** Лише ботам: приблизний градус (картинок вони не бачать) */
  hunch?: number;
}

export type GmAction =
  | { type: "draft"; text?: string; drawing?: TelDrawing }
  | { type: "submit"; text?: string; drawing?: TelDrawing }
  | { type: "swap" }
  | { type: "lean"; at: number }
  | { type: "guess"; at: number; sure: boolean };

/** Десять смуг рідини: від крижаного дна до кипіння */
export const GM_BANDS = ["#163b57", "#1d6a7c", "#2b9c90", "#83bb78", "#f0cd52", "#f6a63a", "#f0762f", "#de432f", "#b4234c", "#771a55"];
export const gmColor = (v: number) => GM_BANDS[Math.min(9, Math.max(0, Math.ceil(v / 10) - 1))];
