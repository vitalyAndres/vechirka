/** Спільне для ТВ і телефона: барабан і табло */
import { useEffect, useRef } from "react";
import { motion } from "framer-motion";
import { WHEEL_SECTORS, type WheelSectorInfo } from "@vechirka/shared";
import { sfx } from "../../lib/sfx";

const POINT_COLORS = ["var(--color-sun)", "var(--color-sky)", "var(--color-pink)", "var(--color-mint)", "var(--color-tangerine)"];

export function sectorColor(s: WheelSectorInfo, i: number) {
  if (s.kind === "bankrupt") return "#0d0720";
  if (s.tone === "sneaky") return "var(--color-buoy)";
  if (s.tone === "task") return "var(--color-grape)";
  if (s.tone === "bonus") return "var(--color-lime)";
  return POINT_COLORS[Math.floor(i / 2) % POINT_COLORS.length];
}

function arc(cx: number, cy: number, r: number, a0: number, a1: number) {
  const p = (a: number) => [cx + r * Math.sin((a * Math.PI) / 180), cy - r * Math.cos((a * Math.PI) / 180)];
  const [x0, y0] = p(a0);
  const [x1, y1] = p(a1);
  return `M ${cx} ${cy} L ${x0} ${y0} A ${r} ${r} 0 0 1 ${x1} ${y1} Z`;
}

/**
 * Барабан: сектор i займає [i·крок, (i+1)·крок) за годинниковою стрілкою від стрілки вгорі.
 * Повертається на angle градусів за годинниковою стрілкою — під стрілкою опиняється сектор, що випав.
 */
export function Wheel({ angle, spin, duration, size, highlight }: { angle: number; spin: number; duration: number; size: number; highlight: number | null }) {
  const n = WHEEL_SECTORS.length;
  const step = 360 / n;
  const R = 200;
  const first = useRef(true);
  const prevSpin = useRef(spin);
  // Тріскіт барабана: часто на початку, рідше під кінець
  useEffect(() => {
    if (spin === prevSpin.current) return;
    prevSpin.current = spin;
    const timers: number[] = [];
    let t = 0;
    let gap = 45;
    while (t < duration * 0.95) {
      timers.push(window.setTimeout(() => sfx.tick(), t));
      t += gap;
      gap *= 1.07;
    }
    return () => timers.forEach(clearTimeout);
  }, [spin, duration]);
  useEffect(() => {
    first.current = false;
  }, []);
  return (
    <div className="relative" style={{ width: size, height: size }}>
      <svg viewBox="-12 -12 424 424" width={size} height={size} className="drop-shadow-[0_10px_0_rgba(13,7,32,0.6)]">
        <g
          style={{
            transform: `rotate(${angle}deg)`,
            transformOrigin: "200px 200px",
            transition: first.current ? "none" : `transform ${duration}ms cubic-bezier(0.12, 0.8, 0.22, 1)`,
          }}
        >
          <circle cx={200} cy={200} r={R + 8} fill="#0d0720" />
          {WHEEL_SECTORS.map((s, i) => {
            const a0 = i * step;
            const mid = a0 + step / 2;
            const dark = s.kind === "bankrupt" || s.tone === "sneaky" || s.tone === "task";
            return (
              <g key={i}>
                <path d={arc(200, 200, R, a0, a0 + step)} fill={sectorColor(s, i)} stroke="#0d0720" strokeWidth={2.5} opacity={highlight === null || highlight === i ? 1 : 0.55} />
                <g transform={`rotate(${mid} 200 200)`}>
                  <text
                    x={200}
                    y={38}
                    textAnchor="middle"
                    dominantBaseline="middle"
                    fontSize={s.kind === "points" ? 20 : s.kind === "zero" ? 30 : 26}
                    fontWeight={900}
                    fill={dark ? "#fff8ec" : "#0d0720"}
                    style={{ fontFamily: "var(--font-display, inherit)" }}
                    transform={s.kind === "points" ? `rotate(90 200 38)` : undefined}
                  >
                    {s.kind === "points" || s.kind === "zero" || s.kind === "double" ? s.label : s.kind === "blitz" ? "⚡" : s.emoji}
                  </text>
                </g>
              </g>
            );
          })}
          {Array.from({ length: n }, (_, i) => {
            const a = (i * step * Math.PI) / 180;
            return <circle key={i} cx={200 + (R + 1) * Math.sin(a)} cy={200 - (R + 1) * Math.cos(a)} r={4} fill="#fff8ec" stroke="#0d0720" strokeWidth={1.5} />;
          })}
          <circle cx={200} cy={200} r={42} fill="#fff8ec" stroke="#0d0720" strokeWidth={5} />
          <text x={200} y={203} textAnchor="middle" dominantBaseline="middle" fontSize={40}>
            🎡
          </text>
        </g>
        {/* Стрілка */}
        <path d="M 200 30 L 182 -6 L 218 -6 Z" fill="var(--color-buoy)" stroke="#0d0720" strokeWidth={4} strokeLinejoin="round" />
      </svg>
    </div>
  );
}

/** Табло зі словом. onPick — для «ліхтарика» на телефоні. */
export function Board({ board, max, onPick, flash }: { board: (string | null)[]; max: number; onPick?: (i: number) => void; flash?: string | null }) {
  // Розбиваємо на слова, щоб фраза переносилась між словами
  const words: { ch: string | null; i: number }[][] = [[]];
  board.forEach((ch, i) => {
    if (ch === " ") words.push([]);
    else words[words.length - 1].push({ ch, i });
  });
  const longest = Math.max(...words.map((w) => w.length), 1);
  const tv = max > 500;
  const cell = Math.min(max / longest - (tv ? 6 : 3), tv ? 76 : 48);
  return (
    <div className="flex flex-wrap justify-center gap-x-6 gap-y-2" data-testid="board">
      {words.map((w, k) => (
        <div key={k} className={`flex ${tv ? "gap-1.5" : "gap-[3px]"}`}>
          {w.map(({ ch, i }) => {
            const punct = ch !== null && /['’ʼ-]/.test(ch);
            const hidden = ch === null;
            const hot = !!flash && ch === flash;
            return (
              <motion.button
                key={i}
                type="button"
                disabled={!onPick || !hidden}
                onClick={() => onPick?.(i)}
                initial={false}
                animate={{ rotateY: hidden ? 180 : 0, scale: hot ? [1, 1.15, 1] : 1 }}
                transition={{ duration: 0.5 }}
                className={`font-display flex items-center justify-center border-ink ${tv ? "rounded-xl border-[3px]" : "rounded-md border-2"} font-black ${
                  hidden ? (onPick ? "animate-pulse bg-sky" : "bg-night-3") : hot ? "bg-sun text-ink" : "bg-cream text-ink"
                }`}
                style={{ width: punct ? cell * 0.45 : cell, height: cell * 1.18, fontSize: cell * 0.62 }}
                data-cell={i}
              >
                {hidden ? "" : ch}
              </motion.button>
            );
          })}
        </div>
      ))}
    </div>
  );
}
