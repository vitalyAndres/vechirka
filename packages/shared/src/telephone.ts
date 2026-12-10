/**
 * «Зіпсований телефон: Малювання». Кожен починає свій ланцюжок смішною фразою.
 * Далі ланцюжки передаються по колу: фразу малюють, малюнок описують словами, опис знову малюють…
 * Кожен бачить лише попередній крок. У фіналі ТВ показує, на що перетворилася кожна фраза.
 */

export type TelPhase = "intro" | "write" | "draw" | "describe" | "reveal" | "final";
export type TelKind = "phrase" | "drawing" | "text";

/** Малюнок: штрихи в координатах 0…1000 × 0…750 (4:3) */
export interface TelStroke {
  /** Індекс кольору з TEL_COLORS */
  c: number;
  /** Індекс товщини з TEL_WIDTHS */
  w: number;
  /** Точки: x0, y0, x1, y1, … (цілі) */
  p: number[];
}
export type TelDrawing = TelStroke[];

export const TEL_W = 1000;
export const TEL_H = 750;
export const TEL_COLORS = ["#0d0720", "#ff4d4f", "#ff9c3a", "#ffc53d", "#52c41a", "#2f80ff", "#9254de", "#f759ab", "#8b5a2b", "#ffffff"];
/** Останній колір — гумка (білий на білому папері) */
export const TEL_ERASER = TEL_COLORS.length - 1;
export const TEL_WIDTHS = [6, 14, 30, 60];
export const TEL_TEXT_MAX = 80;
export const TEL_MAX_STROKES = 600;
export const TEL_MAX_POINTS = 30_000;

export interface TelEntry {
  kind: TelKind;
  author: string;
  text?: string;
  drawing?: TelDrawing;
  /** Автор не встиг — підставлено за нього */
  auto?: boolean;
}

export interface TelAward {
  id: string;
  emoji: string;
  title: string;
  playerId: string;
  text: string;
}

export interface TelPublic {
  phase: TelPhase;
  serverNow: number;
  timer: { endsAt: number; duration: number } | null;
  /** Крок ланцюжка (0 — фраза) і скільки всього */
  step: number;
  steps: number;
  /** Хто вже здав цей крок */
  done: string[];
  /** Показ: поточний ланцюжок до поточного запису включно */
  reveal: {
    chain: number;
    chains: number;
    owner: string;
    entries: TelEntry[];
    /** Скільки «😂» отримав кожен показаний запис */
    likes: number[];
    /** Фраза дійшла до кінця майже без змін */
    perfect: boolean;
    /** Ланцюжок показано повністю */
    complete: boolean;
  } | null;
  awards: TelAward[];
}

export interface TelPrivate {
  /** Ключ кроку — щоб телефон очистив поле */
  key: string;
  task: { kind: TelKind; prev: TelEntry | null; suggestions: string[] } | null;
  submitted: boolean;
  /** Чи вже лайкнуто поточний запис показу */
  liked: boolean;
  /** Поточний запис показу — мій */
  mine: boolean;
}

export type TelAction =
  | { t: "draft"; text?: string; drawing?: TelDrawing }
  | { t: "submit"; text?: string; drawing?: TelDrawing }
  | { t: "like" };

export const TEL_POINTS = {
  /** За кожне «😂» на твоєму записі */
  like: 50,
  /** Кожному учаснику ланцюжка, якщо фраза дійшла до кінця впізнаваною */
  perfect: 300,
};

/** Скільки кроків у ланцюжку: удвох-утрьох — мінімум 4, щоб було що зіпсувати */
export function telSteps(players: number): number {
  return Math.max(players, 4);
}

/** Хто робить крок step ланцюжка chain (n гравців) — щоразу інший, по колу */
export function telAuthorIndex(chain: number, step: number, n: number): number {
  return (chain + step) % n;
}

export function telKindOf(step: number): TelKind {
  return step === 0 ? "phrase" : step % 2 === 1 ? "drawing" : "text";
}

/** Очистити малюнок від сміття й обрізати завеликий */
export function sanitizeDrawing(raw: unknown): TelDrawing {
  if (!Array.isArray(raw)) return [];
  const out: TelDrawing = [];
  let points = 0;
  for (const s of raw.slice(0, TEL_MAX_STROKES)) {
    if (!s || typeof s !== "object") continue;
    const { c, w, p } = s as { c?: unknown; w?: unknown; p?: unknown };
    if (!Number.isInteger(c) || (c as number) < 0 || (c as number) >= TEL_COLORS.length) continue;
    if (!Number.isInteger(w) || (w as number) < 0 || (w as number) >= TEL_WIDTHS.length) continue;
    if (!Array.isArray(p) || p.length < 2) continue;
    const room = TEL_MAX_POINTS - points;
    if (room < 2) break;
    const pts: number[] = [];
    for (let i = 0; i + 1 < p.length && pts.length < room * 2; i += 2) {
      const x = Number(p[i]);
      const y = Number(p[i + 1]);
      if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
      pts.push(Math.round(Math.min(TEL_W, Math.max(0, x))), Math.round(Math.min(TEL_H, Math.max(0, y))));
    }
    if (pts.length < 2) continue;
    points += pts.length / 2;
    out.push({ c: c as number, w: w as number, p: pts });
  }
  return out;
}

/** Чи є на малюнку хоч щось, крім гумки */
export function hasInk(d: TelDrawing | undefined): boolean {
  return !!d && d.some((s) => s.c !== TEL_ERASER);
}
