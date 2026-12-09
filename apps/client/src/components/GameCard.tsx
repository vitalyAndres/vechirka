import type { GameInfo } from "@vechirka/shared";

interface Props {
  game: GameInfo;
  selected: boolean;
  onSelect?: () => void;
  compact?: boolean;
}

export function GameCard({ game, selected, onSelect, compact }: Props) {
  return (
    <button
      type="button"
      onClick={onSelect}
      disabled={!onSelect}
      className={`relative w-full rounded-3xl p-4 text-left transition ${
        selected ? "bg-sun text-night ring-4 ring-sun/40" : "bg-night-3/70 text-cream hover:bg-night-3"
      } ${onSelect ? "cursor-pointer" : "cursor-default"}`}
    >
      {!game.available && (
        <span className="absolute top-3 right-3 rounded-full bg-buoy px-2 py-0.5 text-xs font-bold text-white">Скоро</span>
      )}
      <div className="flex items-center gap-3">
        <span className={compact ? "text-3xl" : "text-4xl"}>{game.emoji}</span>
        <div>
          <div className={`${compact ? "text-lg" : "text-xl"} font-black`}>{game.title}</div>
          <div className={`text-sm ${selected ? "text-night/70" : "text-cream/60"}`}>{game.tagline}</div>
        </div>
      </div>
      {!compact && (
        <div className={`mt-2 text-sm font-semibold ${selected ? "text-night/70" : "text-cream/50"}`}>
          👥 {game.minPlayers}–{game.maxPlayers} гравців · ⏱ ~{game.minutes} хв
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
