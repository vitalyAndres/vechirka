import { forwardRef } from "react";
import { motion } from "framer-motion";
import { WORDS_COLORS, WORDS_SIZE } from "@vechirka/shared";

export const playerColor = (colors: Record<string, number>, id: string | null | undefined) =>
  id && colors[id] !== undefined ? WORDS_COLORS[colors[id] % WORDS_COLORS.length] : null;

interface Props {
  grid: string[];
  owners: (string | null)[];
  gold: number;
  colors: Record<string, number>;
  /** Підсвічений шлях (поточне слово або щойно знайдене) */
  path?: number[];
  pathColor?: string;
  /** Розмір літер: ТВ — більші */
  big?: boolean;
  className?: string;
}

/** Сітка літер: клітинки фарбуються в колір власника, золота — із зіркою, поверх — лінія шляху */
export const WordsGrid = forwardRef<HTMLDivElement, Props>(function WordsGrid({ grid, owners, gold, colors, path = [], pathColor = "#fff8ec", big, className = "" }, ref) {
  // Клітинка — CELL частки ширини, між ними проміжок GAP (як у gap-[2.5%])
  const GAP = 0.025;
  const CELL = (1 - GAP * (WORDS_SIZE - 1)) / WORDS_SIZE;
  const at = (k: number) => (k * (CELL + GAP) + CELL / 2) * 100;
  const center = (i: number) => [at(i % WORDS_SIZE), at(Math.floor(i / WORDS_SIZE))];
  return (
    <div ref={ref} className={`relative aspect-square w-full touch-none select-none ${className}`} data-testid="words-grid">
      <div className="grid h-full w-full gap-[2.5%]" style={{ gridTemplateColumns: `repeat(${WORDS_SIZE}, minmax(0, 1fr))`, gridTemplateRows: `repeat(${WORDS_SIZE}, minmax(0, 1fr))` }}>
        {grid.map((l, i) => {
          const own = playerColor(colors, owners[i]);
          const inPath = path.includes(i);
          return (
            <div
              key={i}
              data-cell={i}
              data-alb={`words-${i}`}
              className={`font-display relative flex items-center justify-center rounded-[18%] border-[3px] border-ink font-black transition-colors duration-300 ${big ? "text-[min(5vw,8vh)]" : "text-[min(9vw,5.5dvh)]"}`}
              style={{
                background: own ?? "#fff8ec",
                color: "#0d0720",
                boxShadow: inPath ? `0 0 0 4px ${pathColor}, 0 6px 0 #0d0720` : "0 5px 0 #0d0720",
                transform: inPath ? "scale(1.06)" : undefined,
              }}
            >
              {/* Нова літера (альбатрос дзьобнув) — «вискакує» */}
              <motion.span key={l} initial={{ scale: 0.2, rotate: -25 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: "spring", stiffness: 380, damping: 14 }}>
                {l}
              </motion.span>
              {i === gold && (
                <span className={`absolute -top-[14%] -right-[10%] ${big ? "text-[min(2.6vw,4vh)]" : "text-[5vw]"}`} title="Золота літера: слово ×2">
                  ⭐
                </span>
              )}
            </div>
          );
        })}
      </div>
      {path.length > 1 && (
        <svg viewBox="0 0 100 100" className="pointer-events-none absolute inset-0 h-full w-full">
          <polyline
            points={path.map((i) => center(i).join(",")).join(" ")}
            fill="none"
            stroke={pathColor}
            strokeWidth={2.6}
            strokeLinecap="round"
            strokeLinejoin="round"
            opacity={0.85}
          />
          {path.map((i, k) => {
            const [x, y] = center(i);
            return <circle key={k} cx={x} cy={y} r={k === 0 ? 2.6 : 1.8} fill={pathColor} stroke="#0d0720" strokeWidth={0.6} />;
          })}
        </svg>
      )}
    </div>
  );
});
