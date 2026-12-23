import { memo } from "react";
import type { GameInfo } from "@vechirka/shared";
import { COVERS, type CoverArt, type Pattern } from "./art";
import { useFace } from "../../lib/face";

/** Запасна обкладинка: гра без ілюстрації отримає свій емодзі на яскравому тлі */
const fallback = (game: GameInfo): CoverArt => ({
  bg: "#7a3fd0",
  bg2: "#8d55e0",
  deep: "#2b0d5c",
  pattern: "rays",
  art: (
    <text x="200" y="170" fontSize="190" textAnchor="middle" dominantBaseline="central">
      {game.emoji}
    </text>
  ),
});

export const coverOf = (game: GameInfo) => COVERS[game.id] ?? fallback(game);

/** Візерунок тла — чистим CSS, щоб десятки постерів не навантажували ТВ */
export function patternCss(p: Pattern, c: string, center = "50% 42%"): React.CSSProperties {
  switch (p) {
    case "rays":
      return { backgroundImage: `repeating-conic-gradient(from 0deg at ${center}, ${c} 0 11.25deg, transparent 11.25deg 22.5deg)` };
    case "dots":
      return { backgroundImage: `radial-gradient(circle, ${c} 26%, transparent 28%)`, backgroundSize: "34px 34px" };
    case "stripes":
      return { backgroundImage: `repeating-linear-gradient(115deg, ${c} 0 22px, transparent 22px 52px)` };
    case "grid":
      return { backgroundImage: `linear-gradient(${c} 2px, transparent 2px), linear-gradient(90deg, ${c} 2px, transparent 2px)`, backgroundSize: "26px 26px" };
    case "waves":
      return { backgroundImage: `radial-gradient(circle at 50% 100%, transparent 38%, ${c} 40% 52%, transparent 54%)`, backgroundSize: "48px 24px" };
    case "rings":
      return { backgroundImage: `repeating-radial-gradient(circle at ${center}, ${c} 0 20px, transparent 20px 44px)` };
    case "checks":
      return { backgroundImage: `conic-gradient(${c} 25%, transparent 0 50%, ${c} 0 75%, transparent 0)`, backgroundSize: "56px 56px" };
    case "plain":
      return {};
  }
}

/** Сама ілюстрація. live — деталі рухаються (лише на великій афіші й заставці) */
export const CoverScene = memo(function CoverScene({ game, live, className, fit = "slice" }: { game: GameInfo; live?: boolean; className?: string; fit?: "slice" | "meet" }) {
  const c = coverOf(game);
  return (
    <svg viewBox="0 0 400 400" preserveAspectRatio={`xMidYMid ${fit}`} className={`${live ? "cover-live" : ""} ${className ?? ""}`} aria-hidden>
      {c.art}
    </svg>
  );
});

/** Постер гри: ілюстрація, під нею назва. Форма й контур — від теми */
export const Poster = memo(function Poster({ game: info, title = true }: { game: GameInfo; title?: boolean }) {
  const game = useFace(info);
  const c = coverOf(game);
  const longest = Math.max(...game.title.split(" ").map((w) => w.length));
  // Найдовше слово має вміститися в рядок (cqw — від ширини постера)
  const size = Math.min(12.5, 103 / Math.max(longest, 8), game.title.length > 24 ? 8.6 : 99);
  return (
    <div className="@container relative h-full w-full overflow-hidden" style={{ background: c.bg }}>
      <div className="absolute inset-0" style={patternCss(c.pattern, c.bg2, "50% 32%")} />
      <CoverScene game={game} className={`absolute inset-x-0 top-0 w-full ${title ? "h-[88%]" : "h-full"}`} />
      {title && (
        <div
          className="absolute inset-x-0 bottom-0 flex min-h-[27%] items-end px-[7cqw] pt-[14cqw] pb-[6cqw]"
          style={{ background: `linear-gradient(to top, ${c.deep} 62%, transparent)` }}
        >
          <span className="font-display leading-[1.02] font-black text-[#fff8ec]" style={{ fontSize: `${size}cqw` }}>
            {game.title}
          </span>
        </div>
      )}
    </div>
  );
});

/** Горизонтальна афіша: назва ліворуч, ілюстрація праворуч (телефон, шапка гри) */
export function CoverBanner({ game: info, children, live, className = "" }: { game: GameInfo; children?: React.ReactNode; live?: boolean; className?: string }) {
  const game = useFace(info);
  const c = coverOf(game);
  return (
    <div className={`sticker relative overflow-hidden text-[#fff8ec] ${className}`} style={{ background: c.bg }}>
      <div className="absolute inset-0" style={patternCss(c.pattern, c.bg2, "78% 45%")} />
      <CoverScene game={game} live={live} fit="meet" className="absolute inset-y-0 right-0 h-full w-[46%]" />
      <div className="absolute inset-0" style={{ background: `linear-gradient(100deg, ${c.deep} 46%, transparent 78%)` }} />
      <div className="relative flex h-full w-[62%] flex-col justify-center gap-1.5 p-4">
        <div className="font-display text-xl leading-[1.05] font-black hyphens-auto" lang="uk">
          {game.title}
        </div>
        <div className="text-sm leading-snug font-semibold opacity-85">{game.tagline}</div>
        {children}
      </div>
    </div>
  );
}
