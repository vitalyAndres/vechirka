import type { GameInfo } from "@vechirka/shared";

/** Підказка, чому не можна почати, або null якщо можна */
export function startBlocker(game: GameInfo | undefined, count: number): string | null {
  if (!game) return "Оберіть гру";
  if (!game.available) return "Ця гра ще в розробці";
  if (count < game.minPlayers) {
    const need = game.minPlayers - count;
    return `Потрібно ще ${need} ${plural(need, "гравець", "гравці", "гравців")}`;
  }
  if (count > game.maxPlayers) return `Максимум ${game.maxPlayers} гравців`;
  return null;
}

export function plural(n: number, one: string, few: string, many: string) {
  const m10 = n % 10;
  const m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return one;
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return few;
  return many;
}
