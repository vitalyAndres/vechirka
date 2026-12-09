import type { GameInfo } from "@vechirka/shared";

/** Фірмовий колір кожної гри */
export const GAME_COLORS: Record<string, string> = {
  bluff: "var(--color-sun)",
  duel: "var(--color-pink)",
};

interface Props {
  game: GameInfo;
  selected: boolean;
  onSelect?: () => void;
  compact?: boolean;
  tilt?: number;
}

export function GameCard({ game, selected, onSelect, compact, tilt = 0 }: Props) {
  const color = GAME_COLORS[game.id] ?? "var(--color-mint)";
  return (
    <button
      type="button"
      onClick={onSelect}
      disabled={!onSelect}
      style={{ background: selected ? color : undefined, rotate: `${selected ? 0 : tilt}deg` }}
      className={`sticker relative w-full p-4 text-left transition duration-200 ${
        selected ? "scale-[1.03] text-ink" : "bg-night-2 text-cream hover:-translate-y-1 hover:bg-night-3"
      } ${onSelect ? "cursor-pointer" : "cursor-default"}`}
    >
      {!game.available && (
        <span className="sticker-sm absolute -top-3 -right-2 rotate-6 bg-buoy px-2 py-0.5 text-xs font-black text-white">
          СКОРО
        </span>
      )}
      {selected && (
        <span className="sticker-sm absolute -top-3 -left-2 -rotate-6 bg-cream px-2 py-0.5 text-xs font-black text-ink">
          ✔ ОБРАНО
        </span>
      )}
      <div className="flex items-center gap-3">
        <span
          className={`flex shrink-0 items-center justify-center rounded-2xl border-[3px] border-ink ${
            compact ? "h-12 w-12 text-3xl" : "h-16 w-16 text-4xl"
          }`}
          style={{ background: selected ? "var(--color-cream)" : color }}
        >
          {game.emoji}
        </span>
        <div className="min-w-0">
          <div className={`font-display ${compact ? "text-lg" : "text-xl"} font-black`}>{game.title}</div>
          <div className={`text-sm leading-snug ${selected ? "text-ink/70" : "text-cream/60"}`}>{game.tagline}</div>
        </div>
      </div>
      {!compact && (
        <div className={`mt-3 flex gap-2 text-sm font-bold ${selected ? "text-ink/80" : "text-cream/60"}`}>
          <span className="rounded-full bg-black/15 px-2 py-0.5">👥 {game.minPlayers}–{game.maxPlayers}</span>
          <span className="rounded-full bg-black/15 px-2 py-0.5">⏱ ~{game.minutes} хв</span>
        </div>
      )}
    </button>
  );
}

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
