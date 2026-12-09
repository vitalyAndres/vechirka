import { motion } from "framer-motion";
import { formatWithUnit } from "@vechirka/shared";
import type { PlayerView } from "../../lib/types";
import { Avatar } from "../../components/Avatar";

export interface LinePoint {
  player: PlayerView;
  value: number;
}

/** Межі шкали: лінійна або логарифмічна (коли числа різняться на порядки) */
function domain(values: number[]) {
  let lo = Math.min(...values);
  let hi = Math.max(...values);
  const log = lo > 0 && hi / lo >= 30;
  if (log) return { lo: Math.log10(lo) - 0.08, hi: Math.log10(hi) + 0.08, log };
  if (hi === lo) {
    const pad = Math.max(1, Math.abs(lo) * 0.2);
    lo -= pad;
    hi += pad;
  } else {
    const pad = (hi - lo) * 0.06;
    lo -= pad;
    hi += pad;
  }
  return { lo, hi, log };
}

/**
 * Числова пряма з аватарками гравців на їхніх відповідях.
 * Правильна відповідь «падає» згори, найближчі отримують корону.
 */
export function NumberLine({
  points,
  answer,
  showAnswer,
  winners = [],
  unit,
  height = 300,
}: {
  points: LinePoint[];
  answer: number | null;
  showAnswer: boolean;
  winners?: string[];
  unit: string;
  height?: number;
}) {
  const values = points.map((p) => p.value);
  if (answer !== null) values.push(answer);
  if (!values.length) return <div style={{ height }} />;
  const d = domain(values);
  const x = (v: number) => {
    const t = d.log ? (Math.log10(v) - d.lo) / (d.hi - d.lo) : (v - d.lo) / (d.hi - d.lo);
    return 5 + Math.min(1, Math.max(0, t)) * 90;
  };

  // Ряди аватарок, щоб не накладались
  const sorted = [...points].sort((a, b) => a.value - b.value);
  const laneEnd: number[] = [];
  const placed = sorted.map((p) => {
    const px = x(p.value);
    let lane = laneEnd.findIndex((end) => px - end >= 6);
    if (lane === -1) lane = laneEnd.length;
    laneEnd[lane] = px;
    return { ...p, px, lane };
  });
  const lineY = 112;
  const h = Math.max(height, lineY + 50 + laneEnd.length * 74);

  return (
    <div className="relative w-full" style={{ height: h }} data-testid="number-line">
      {/* Пряма */}
      <div className="absolute right-[2%] left-[2%] h-3 rounded-full border-[3px] border-ink bg-cream/90" style={{ bottom: lineY }} />
      <div className="absolute right-[2%] left-[2%] flex justify-between text-sm font-bold text-cream/50" style={{ bottom: lineY - 26 }}>
        <span>{d.log ? "◂ у рази менше" : ""}</span>
        <span>{d.log ? "у рази більше ▸" : ""}</span>
      </div>

      {/* Гравці */}
      {placed.map(({ player, value, px, lane }) => {
        const win = showAnswer && winners.includes(player.id);
        const lose = showAnswer && !win;
        return (
          <motion.div
            key={player.id}
            className="absolute flex -translate-x-1/2 flex-col items-center"
            initial={{ left: "50%", bottom: h, opacity: 0 }}
            animate={{ left: `${px}%`, bottom: lineY + 14 + lane * 74, opacity: lose ? 0.55 : 1, scale: win ? 1.15 : 1 }}
            transition={{ type: "spring", stiffness: 120, damping: 16 }}
            style={{ zIndex: win ? 5 : 1 }}
          >
            {win && (
              <motion.span initial={{ scale: 0, y: 20 }} animate={{ scale: 1, y: 0 }} transition={{ delay: 0.3, type: "spring" }} className="-mb-2 text-3xl">
                👑
              </motion.span>
            )}
            <Avatar avatar={player.avatar} size={44} seed={player.joinedAt} />
            <span className={`sticker-sm mt-0.5 px-1.5 text-xs font-black whitespace-nowrap ${win ? "bg-sun text-ink" : "bg-night-2"}`}>
              {formatWithUnit(value, unit)}
            </span>
          </motion.div>
        );
      })}

      {/* Правильна відповідь */}
      {answer !== null && showAnswer && (
        <motion.div
          className="absolute flex -translate-x-1/2 flex-col items-center"
          style={{ left: `${x(answer)}%`, bottom: 0, zIndex: 10 }}
          initial={{ y: -h, opacity: 0, scale: 2 }}
          animate={{ y: 0, opacity: 1, scale: 1 }}
          transition={{ type: "spring", stiffness: 240, damping: 15 }}
        >
          <span className="h-6 w-6 rounded-full border-[3px] border-ink bg-sun" />
          <span className="w-0 border-l-[5px] border-sun" style={{ height: lineY - 62 }} />
          <span className="sticker font-display bg-sun px-4 py-1 text-4xl font-black whitespace-nowrap text-ink" data-testid="answer">
            {formatWithUnit(answer, unit)}
          </span>
        </motion.div>
      )}
    </div>
  );
}
