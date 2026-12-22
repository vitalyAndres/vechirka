/**
 * «Зал»: спільний шар участі поверх усіх ігор. Хто зараз не ходить — ставить на результат,
 * а під час читання й розкриттів — сміється за балами. Гра лише описує момент (див. GameInstance).
 */

export interface HallBetOption {
  id: string;
  label: string;
  emoji?: string;
  /** Ставка на гравця — покажемо його аватарку */
  playerId?: string;
}

export interface HallBet {
  key: string;
  title: string;
  options: HallBetOption[];
  points: number;
  /** Приймаємо ставки до цього часу (час сервера); null — поки гра не закриє */
  timer: { endsAt: number; duration: number } | null;
  open: boolean;
  /** Хто вже поставив (поки ставки відкриті, на що — секрет) */
  done: string[];
  /** Хто на що поставив: видно, коли ставки закрито */
  picks: Record<string, string>;
  /** Варіанти, що справдились; null — ще невідомо */
  result: string[] | null;
  /** Виграш: гравець → бали */
  won: Record<string, number>;
  /** Ставка лише для телефонів: на ТВ її не видно (у «Мафії» привиди не мають підказувати живим) */
  quiet?: boolean;
}

export interface HallLaugh {
  key: string;
  /** Хто вже засміявся */
  by: string[];
}

export interface HallPublic {
  /** Час сервера в момент публікації: зал оновлюється й тоді, коли гра мовчить */
  now: number;
  bet: HallBet | null;
  laugh: HallLaugh | null;
}

export interface HallPrivate {
  canBet: boolean;
  myBet: string | null;
  canLaugh: boolean;
  laughed: boolean;
}

export type HallAction = { type: "hallBet"; key: string; option: string } | { type: "hallLaugh"; key: string };

export const HALL_LAUGH_POINTS = 50;
