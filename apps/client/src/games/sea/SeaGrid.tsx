/** Спільне море: сітка для ТВ і телефона */
import { motion } from "framer-motion";
import { SEA_COLORS, type SeaCell, type SeaShip } from "@vechirka/shared";

/** Літери стовпців (без Ґ, Є, З, И, І, Ї, Й — щоб не плутати на слух і з цифрами) */
export const SEA_LETTERS = ["А", "Б", "В", "Г", "Д", "Е", "Ж", "К", "Л", "М", "Н", "О", "П", "Р"];
export const cellName = (size: number, c: number) => `${SEA_LETTERS[c % size]}${Math.floor(c / size) + 1}`;
export const seaColor = (colors: Record<string, number>, id: string | undefined) => (id !== undefined ? SEA_COLORS[(colors[id] ?? 0) % SEA_COLORS.length] : "#fff");

interface Props {
  size: number;
  cells: SeaCell[];
  owners: Record<number, string>;
  colors: Record<string, number>;
  /** Свої кораблі (на телефоні) */
  ships?: SeaShip[];
  myColor?: string;
  /** Підсвітка: клітинка → колір */
  highlight?: Map<number, string>;
  /** Позначки поверх (радар, кракен): клітинка → текст */
  marks?: Map<number, string>;
  /** Сховати все (чорнило) */
  blind?: boolean;
  labels?: boolean;
  onTap?: (cell: number) => void;
  className?: string;
}

const ICON: Partial<Record<SeaCell, string>> = { x: "💥", t: "🪙", b: "🛡️", h: "🔥" };

export function SeaGrid({ size, cells, owners, colors, ships, myColor, highlight, marks, blind, labels, onTap, className = "" }: Props) {
  const mine = new Set(ships?.flatMap((s) => s.cells) ?? []);
  const grid = (
    <div
      className="grid aspect-square w-full gap-[2px] rounded-xl border-[3px] border-ink bg-[#0b3a5c] p-[3px]"
      // Рядки теж рівні: інакше клітинка з емодзі (🪙, ☠️) розтягує свій рядок
      style={{ gridTemplateColumns: `repeat(${size}, minmax(0, 1fr))`, gridTemplateRows: `repeat(${size}, minmax(0, 1fr))` }}
    >
      {Array.from({ length: size * size }, (_, i) => {
        const v: SeaCell = blind ? "" : cells[i];
        const owner = owners[i];
        const ownerColor = owner ? seaColor(colors, owner) : undefined;
        const own = !blind && mine.has(i);
        const hl = highlight?.get(i);
        let bg = "linear-gradient(160deg,#1f6fa8,#14507e)";
        if (v === "m") bg = "#0f3f66";
        if (v === "s" && ownerColor) bg = ownerColor;
        if (v === "h" && ownerColor) bg = `repeating-linear-gradient(45deg, ${ownerColor} 0 6px, #0d0720 6px 9px)`;
        if (own && v !== "s") bg = v === "h" ? `repeating-linear-gradient(45deg, ${myColor} 0 6px, #0d0720 6px 9px)` : (myColor ?? "#fff");
        return (
          <button
            key={i}
            type="button"
            data-sea={i}
            data-alb={`sea-${i}`}
            disabled={!onTap}
            onClick={() => onTap?.(i)}
            className="relative flex min-h-0 min-w-0 items-center justify-center overflow-hidden rounded-[4px] p-0 text-[min(2.2vw,1.6rem)] leading-none disabled:cursor-default"
            style={{ background: bg, boxShadow: hl ? `inset 0 0 0 3px ${hl}` : own ? "inset 0 0 0 2px #0d0720" : undefined }}
          >
            {v === "m" && <span className="h-[22%] w-[22%] rounded-full bg-white/60" />}
            {v === "s" && <span className="text-[0.8em]">☠️</span>}
            {v && v !== "m" && v !== "s" && ICON[v]}
            {hl && !v && <span className="text-[0.8em]">🎯</span>}
            {marks?.get(i) && (
              <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} className="absolute inset-0 flex items-center justify-center bg-black/40 font-display font-black text-sun">
                {marks.get(i)}
              </motion.span>
            )}
          </button>
        );
      })}
    </div>
  );
  if (!labels) return <div className={className}>{grid}</div>;
  return (
    <div className={`grid gap-1 ${className}`} style={{ gridTemplateColumns: "1.6em 1fr", gridTemplateRows: "1.4em 1fr" }}>
      <span />
      <div className="grid px-[6px]" style={{ gridTemplateColumns: `repeat(${size}, minmax(0, 1fr))` }}>
        {Array.from({ length: size }, (_, i) => (
          <span key={i} className="text-center text-sm font-black text-cream/60">
            {SEA_LETTERS[i]}
          </span>
        ))}
      </div>
      <div className="grid py-[6px]" style={{ gridTemplateRows: `repeat(${size}, minmax(0, 1fr))` }}>
        {Array.from({ length: size }, (_, i) => (
          <span key={i} className="flex items-center justify-end pr-1 text-sm font-black text-cream/60">
            {i + 1}
          </span>
        ))}
      </div>
      {grid}
    </div>
  );
}
