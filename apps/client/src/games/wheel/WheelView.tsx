/** Спільне для ТВ і телефона: барабан, стрічка прицілу й табло */
import { memo, useEffect, useRef } from "react";
import { motion } from "framer-motion";
import { WHEEL_AIM_LAP, WHEEL_SECTORS, type WheelSectorInfo } from "@vechirka/shared";
import { sfx } from "../../lib/sfx";
import { SectorGlyph } from "./glyphs";

/**
 * Барабан — річ, а не частина інтерфейсу, тож фарби в нього власні й однакові в усіх темах.
 * Світлі сектори — очки, кольорові — пригоди: одразу видно, що де.
 */
export function sectorPaint(s: WheelSectorInfo): { bg: string; fg: string } {
  if (s.kind === "bankrupt") return { bg: "#17130f", fg: "#e2604c" };
  if (s.kind === "jackpot") return { bg: "#e9b13a", fg: "#3a2206" };
  if (s.tone === "task") return { bg: "#5b4a94", fg: "#f3ecff" };
  if (s.tone === "bonus") return { bg: "#1f7568", fg: "#e6fff6" };
  return (s.value ?? 0) >= 500 ? { bg: "#b63a2b", fg: "#fff3dc" } : { bg: "#f1e2c4", fg: "#2a1d12" };
}

const N = WHEEL_SECTORS.length;
const STEP = 360 / N;
const R = 200;

const at = (deg: number, r: number) => [200 + r * Math.sin((deg * Math.PI) / 180), 200 - r * Math.cos((deg * Math.PI) / 180)] as const;
function ring(a0: number, a1: number, r0: number, r1: number) {
  const [x0, y0] = at(a0, r1);
  const [x1, y1] = at(a1, r1);
  const [x2, y2] = at(a1, r0);
  const [x3, y3] = at(a0, r0);
  return `M${x0} ${y0}A${r1} ${r1} 0 0 1 ${x1} ${y1}L${x2} ${y2}A${r0} ${r0} 0 0 0 ${x3} ${y3}Z`;
}

/** Диск із секторами: важкий малюнок, під час обертання не перемальовується */
const Disc = memo(function Disc({ highlight, aim }: { highlight: number | null; aim: number | null }) {
  return (
    <>
      {/* Темна підкладка: пригашені сектори темніють, а не просвічують */}
      <circle cx={200} cy={200} r={R - 9} fill="#1b130c" />
      {WHEEL_SECTORS.map((s, i) => {
        const { bg, fg } = sectorPaint(s);
        const mid = i * STEP + STEP / 2;
        const dim = highlight !== null && highlight !== i;
        const text = s.kind === "points" ? s.label : s.kind === "double" ? "×2" : null;
        // Напис лежить уздовж радіуса: навпроти стрілки (праворуч) він стоїть рівно
        const size = s.kind === "points" ? 17 + Math.min(9, (s.value ?? 0) / 110) : 25;
        return (
          <g key={i} opacity={dim ? 0.42 : 1}>
            <path d={ring(i * STEP, (i + 1) * STEP, 62, R - 9)} fill={bg} />
            <path d={ring(i * STEP, (i + 1) * STEP, R - 24, R - 9)} fill="#fff" opacity={0.1} />
            <g transform={`rotate(${mid} 200 200) translate(200 46) rotate(-90)`} color={fg}>
              {text ? (
                <text textAnchor="middle" dominantBaseline="central" fontSize={size} fontWeight={900} fill={fg} style={{ fontFamily: "'Unbounded Variable', sans-serif" }}>
                  {text}
                </text>
              ) : (
                <g transform="translate(-14 -14) scale(1.16)">
                  <SectorGlyph kind={s.kind} />
                </g>
              )}
            </g>
          </g>
        );
      })}
      {WHEEL_SECTORS.map((_, i) => {
        const [x0, y0] = at(i * STEP, 62);
        const [x1, y1] = at(i * STEP, R - 9);
        return <line key={i} x1={x0} y1={y0} x2={x1} y2={y1} stroke="#c9973f" strokeWidth={1.6} />;
      })}
      {aim !== null && <path d={ring(aim * STEP, (aim + 1) * STEP, 64, R - 10)} fill="none" stroke="#fff" strokeWidth={4} strokeDasharray="9 6" />}
      {highlight !== null && <path d={ring(highlight * STEP, (highlight + 1) * STEP, 63, R - 9)} fill="none" stroke="#fff6dc" strokeWidth={5} />}
      {/* Обід і кілочки, об які чіпляється язичок */}
      <circle cx={200} cy={200} r={R - 4} fill="none" stroke="#8a5f22" strokeWidth={11} />
      <circle cx={200} cy={200} r={R - 2} fill="none" stroke="#dcae57" strokeWidth={4} />
      {WHEEL_SECTORS.map((_, i) => {
        const [x, y] = at(i * STEP, R - 4);
        return <circle key={i} cx={x} cy={y} r={4.2} fill="#fff1cc" stroke="#5e3f12" strokeWidth={1.4} />;
      })}
      <circle cx={200} cy={200} r={64} fill="#3a2614" stroke="#dcae57" strokeWidth={4} />
    </>
  );
});

/** Розгін різкий, а наприкінці барабан ледве повзе — саме тоді й видно, чи дотягне */
const glide = (t: number) => 1 - (1 - t) ** 3.4;

/**
 * Барабан: сектор i займає [i·крок, (i+1)·крок) за годинниковою стрілкою від язичка.
 * Язичок — праворуч, тож увесь диск домальовано поверненим на 90°.
 */
export function Wheel({ angle, spin, duration, size, highlight, aim, jackpot }: { angle: number; spin: number; duration: number; size: number; highlight: number | null; aim: number | null; jackpot: number }) {
  const disc = useRef<SVGGElement>(null);
  const flap = useRef<SVGGElement>(null);
  const shown = useRef(angle);
  const prevSpin = useRef(spin);
  useEffect(() => {
    const set = (a: number) => disc.current?.setAttribute("transform", `rotate(${(a + 90) % 360} 200 200)`);
    if (spin === prevSpin.current) {
      shown.current = angle;
      set(angle);
      return;
    }
    prevSpin.current = spin;
    const from = shown.current;
    const start = performance.now();
    let raf = 0;
    let pins = Math.floor(from / STEP);
    let lastTick = 0;
    let bend = 0;
    const frame = (now: number) => {
      const t = Math.min(1, (now - start) / (duration * 0.96));
      const a = from + (angle - from) * glide(t);
      shown.current = a;
      set(a);
      const p = Math.floor(a / STEP);
      if (p !== pins) {
        pins = p;
        bend = 1;
        if (now - lastTick > 45) {
          lastTick = now;
          sfx.tick();
        }
      }
      bend *= 0.82;
      flap.current?.setAttribute("transform", `rotate(${-bend * 20} 418 200)`);
      if (t < 1) raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [angle, spin, duration]);
  return (
    <svg viewBox="0 0 430 400" width={(size * 430) / 400} height={size} className="block overflow-visible">
      <circle cx={200} cy={206} r={R + 2} fill="#000" opacity={0.28} />
      <g ref={disc} style={{ willChange: "transform" }}>
        <Disc highlight={highlight} aim={aim} />
      </g>
      <g textAnchor="middle" fill="#ffe3a0" style={{ fontFamily: "'Unbounded Variable', sans-serif" }}>
        <text x={200} y={184} fontSize={11} fontWeight={700} letterSpacing={1.5} fill="#dcae57">
          ДЖЕКПОТ
        </text>
        <motion.text key={jackpot} x={200} y={212} fontSize={jackpot >= 10_000 ? 21 : 26} fontWeight={900} initial={{ opacity: 0.2 }} animate={{ opacity: 1 }} data-testid="jackpot">
          {jackpot.toLocaleString("uk")}
        </motion.text>
      </g>
      <g ref={flap}>
        <path d="M388 200 L420 186 Q430 200 420 214 Z" fill="#e2604c" stroke="#2a120c" strokeWidth={3} strokeLinejoin="round" />
        <circle cx={419} cy={200} r={5} fill="#ffe3a0" stroke="#2a120c" strokeWidth={2} />
      </g>
    </svg>
  );
}

/**
 * Стрічка прицілу на телефоні: сектори біжать повз мітку, палець спиняє.
 * У вікні видно якраз ті п'ять секторів, куди барабан може стати.
 */
export function AimBelt({ width, stopped, onSector }: { width: number; stopped: boolean; onSector: (i: number) => void }) {
  const belt = useRef<HTMLDivElement>(null);
  const cell = width / 5;
  const start = useRef(Math.random());
  useEffect(() => {
    if (stopped) return;
    let raf = 0;
    const t0 = performance.now();
    const frame = (now: number) => {
      const pos = ((start.current + (now - t0) / WHEEL_AIM_LAP) % 1) * N;
      onSector(Math.floor(pos));
      if (belt.current) belt.current.style.transform = `translateX(${width / 2 - (pos + N) * cell}px)`;
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [stopped, width, cell, onSector]);
  return (
    <div className="relative overflow-hidden rounded-xl border-[3px] border-[#8a5f22]" style={{ width, height: 84 }} data-testid="aim-belt">
      <div ref={belt} className="flex h-full" style={{ width: cell * N * 3 }}>
        {[0, 1, 2].flatMap((k) =>
          WHEEL_SECTORS.map((s, i) => {
            const { bg, fg } = sectorPaint(s);
            return (
              <div key={`${k}-${i}`} className="font-display flex h-full shrink-0 items-center justify-center border-r-2 border-[#c9973f] font-black" style={{ width: cell, background: bg, color: fg, fontSize: s.label.length > 3 ? 17 : 21 }}>
                {s.kind === "points" ? s.label : s.kind === "double" ? "×2" : (
                  <svg viewBox="0 0 24 24" width={34} height={34}>
                    <SectorGlyph kind={s.kind} />
                  </svg>
                )}
              </div>
            );
          }),
        )}
      </div>
      <i aria-hidden className="absolute inset-y-0 left-1/2 w-1 -translate-x-1/2 bg-white shadow-[0_0_0_2px_#2a120c]" />
      <i aria-hidden className="absolute top-0 left-1/2 h-0 w-0 -translate-x-1/2 border-x-[9px] border-t-[12px] border-x-transparent border-t-[#e2604c]" />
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
  // Щойно відкриті клітинки перевертаються по черзі, а не всі разом
  const seen = useRef(board);
  const fresh = board.map((ch, i) => (ch !== null && seen.current.length === board.length && seen.current[i] === null ? i : -1)).filter((i) => i >= 0);
  useEffect(() => {
    seen.current = board;
  }, [board]);
  const longest = Math.max(...words.map((w) => w.length), 1);
  const tv = max > 500;
  const gap = tv ? 6 : 3;
  const cell = Math.min(max / longest - gap, tv ? 80 : 46);
  return (
    <div className="flex flex-wrap justify-center gap-x-6 gap-y-2" data-testid="board">
      {words.map((w, k) => (
        <div key={k} className="flex" style={{ gap }}>
          {w.map(({ ch, i }) => {
            const punct = ch !== null && /['’ʼ-]/.test(ch);
            const hidden = ch === null;
            const hot = !!flash && ch === flash;
            const order = fresh.indexOf(i);
            return (
              <motion.button
                key={`${i}-${hidden}`}
                type="button"
                disabled={!onPick || !hidden}
                onClick={() => onPick?.(i)}
                initial={order >= 0 ? { rotateX: -90 } : false}
                animate={{ rotateX: 0 }}
                transition={{ duration: 0.32, delay: Math.max(0, order) * 0.16, ease: "easeOut" }}
                className={`font-display flex items-center justify-center font-black ${tv ? "rounded-lg border-[3px]" : "rounded-md border-2"} ${punct ? "border-transparent text-cream" : "border-ink"} ${
                  hidden ? (onPick ? "animate-pulse bg-sky" : "wheel-tile") : punct ? "" : hot ? "bg-sun text-[#1d120a]" : "bg-[#fff8e9] text-[#1d120a]"
                }`}
                style={{ width: punct ? cell * 0.45 : cell, height: cell * 1.2, fontSize: cell * 0.6 }}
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
