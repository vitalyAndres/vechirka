import type { ReactNode } from "react";
import { motion } from "framer-motion";
import { LT, LT_COLORS, LT_PEGS, LT_SPOTS, ltPocketW, ltPocketX, ltSlotX, type LtPart, type LtPartKind, type LtPocket } from "@vechirka/shared";
import "./lototron.css";

export const INK = "#1d1a20";
/** Телефон не показує планки з жолобами: їх там заступають кнопки */
export const LT_CROP = 86;
const PLAIN = "#e9e2d0";

/** Деталь у колі радіусом 34 довкола (0, 0). color — колір хазяїна */
export function PartArt({ kind, dir = 1, color = PLAIN }: { kind: LtPartKind; dir?: 1 | -1; color?: string }) {
  return (
    <g stroke={INK} strokeWidth={5} strokeLinejoin="round" strokeLinecap="round">
      {ART[kind](color, dir)}
    </g>
  );
}

const ART: Record<LtPartKind, (color: string, dir: 1 | -1) => ReactNode> = {
  spring: (c) => (
    <>
      <circle r={30} fill={c} />
      <path d="M-13 14L13 7L-13 0L13 -7L-13 -14" fill="none" strokeWidth={6} />
      <path d="M-16 -19H16M-16 19H16" strokeWidth={7} />
    </>
  ),
  magnet: (c) => (
    <>
      <circle r={27} fill="#fff" />
      <path d="M-19 -22V2a19 19 0 0 0 38 0V-22H7V2a7 7 0 0 1-14 0V-22z" fill={c} />
      <path d="M-19 -22H-7V-11H-19zM7 -22H19V-11H7z" fill="#8d8a93" />
    </>
  ),
  fan: (c, dir) => (
    <g transform={`scale(${dir} 1)`}>
      <circle r={25} fill="#fff" />
      <g className="lt-spin">
        <circle r={19} fill="none" stroke="none" />
        <path d="M0 0C-12 -6-10 -19 0 -19S8 -8 0 0C6 -12 19 -10 19 0S8 8 0 0C12 6 10 19 0 19S-8 8 0 0C-6 12-19 10-19 0S-8 -8 0 0z" fill={c} strokeWidth={3.5} />
      </g>
      <path d="M31 -13L45 0L31 13" fill="none" strokeWidth={8} />
    </g>
  ),
  portal: (c) => (
    <>
      <circle r={33} fill={c} />
      <circle r={24} fill="#241533" />
      <path className="lt-spin-slow" d="M0 0c6-5 12 1 9 8s-15 7-19-2 3-21 14-20" fill="none" stroke="#b98cff" strokeWidth={4} />
    </>
  ),
  split: (c) => (
    <>
      <path d="M0 -33L32 24H-32z" fill={c} />
      <circle cx={-10} cy={9} r={8} fill="#fff" strokeWidth={4} />
      <circle cx={11} cy={9} r={8} fill="#fff" strokeWidth={4} />
    </>
  ),
  paint: (c) => (
    <>
      <path d="M-24 -14V22q24 14 48 0V-14z" fill="#fff" />
      <ellipse cy={-14} rx={24} ry={9} fill={c} />
      <path d="M-24 -12q-1 22 6 22t6-12 7 0 1 22 8 20 5-24 9-20 7 10 7-8q-24 12-50 0z" fill={c} strokeWidth={4} />
    </>
  ),
  toll: (c) => (
    <>
      <circle r={31} fill={c} />
      <g transform="rotate(-24)">
        <rect x={-36} y={-9} width={72} height={18} rx={4} fill="#fff" />
        <path d="M-24 -9h12v18h-12zM0 -9h12v18H0zM24 -9h8a4 4 0 0 1 4 4V5a4 4 0 0 1-4 4h-8z" fill="#d6372f" stroke="none" />
        <rect x={-36} y={-9} width={72} height={18} rx={4} fill="none" />
      </g>
    </>
  ),
  glue: (c) => (
    <>
      <path d="M-30 4C-36 -18-20 -32-4 -28S30 -28 32 -6 24 16 20 28 6 22 0 24-14 36-19 24-28 18-30 4z" fill={c} />
      <circle cx={-9} cy={-9} r={6} fill="#fff" stroke="none" opacity={0.75} />
      <path d="M-8 9q9 8 19 0" fill="none" strokeWidth={4} />
    </>
  ),
  dice: (c) => (
    <>
      <rect x={-25} y={-25} width={50} height={50} rx={10} fill={c} transform="rotate(-12)" />
      {[[-11, -13], [13, -8], [1, 0], [-13, 9], [10, 14]].map(([x, y]) => (
        <circle key={`${x}${y}`} cx={x} cy={y} r={4.6} fill={INK} stroke="none" />
      ))}
    </>
  ),
};

/** Як підписати лунку */
export const pocketText = (p: LtPocket) => (p.value === null ? "?" : p.value < 0 ? `−${-p.value}` : `${p.value}`);
function pocketFill(p: LtPocket) {
  if (p.kind === "thief") return "#5b2f86";
  if (p.kind === "mystery" && p.value === null) return "#2b6cb0";
  const v = p.value ?? 0;
  return v >= 150 ? "#d6372f" : v < 0 ? "#26222b" : v >= 60 ? "#2f7d55" : "#7a6a3e";
}

/** Маска злодія */
const Mask = () => (
  <g stroke="#fff" strokeWidth={3}>
    <path d="M-30 -8q30-10 60 0 2 18-12 19-9 0-13-7h-10q-4 7-13 7-14-1-12-19z" fill="#fff" stroke="none" />
    <path d="M-20 -1q7-4 12 2M20 -1q-7-4-12 2" fill="none" stroke="#5b2f86" strokeWidth={5} strokeLinecap="round" />
  </g>
);

interface Props {
  pockets: LtPocket[];
  parts: LtPart[];
  /** Щойно поставлені: з'являються по черзі */
  fresh?: number[];
  each?: number;
  calm?: boolean;
  /** Телефон: більші підписи, без дрібниць */
  small?: boolean;
  /** Позначки мого жолоба на мапі */
  children?: ReactNode;
}

export function BoardSvg({ pockets, parts, fresh = [], each = 0, calm, small, children }: Props) {
  const busy = new Set(parts.map((p) => LT_SPOTS[p.spot].join()));
  return (
    <svg viewBox={small ? `0 ${LT_CROP} ${LT.w} ${LT.h - LT_CROP}` : `0 0 ${LT.w} ${LT.h}`} className="lt-board" aria-hidden>
      <rect width={LT.w} height={LT.h} fill="#dfc28b" />
      {/* Фанера: кілька довгих волокон */}
      {!small &&
        [90, 205, 330, 470, 590, 660].map((y, i) => (
          <path key={y} d={`M0 ${y}C${260 + i * 40} ${y - 34},${520 - i * 30} ${y + 40},${820} ${y - 6}S1120 ${y + 18},1200 ${y - 10}`} fill="none" stroke="#c9a768" strokeWidth={i % 2 ? 5 : 9} />
        ))}
      <path d={`M0 0H${LT.w}V58H0z`} fill="#8d2b26" stroke={INK} strokeWidth={6} />
      {Array.from({ length: LT.slots }, (_, i) => (
        <path key={i} d={`M${ltSlotX(i) - 46} 26H${ltSlotX(i) + 46}L${ltSlotX(i) + 24} 72H${ltSlotX(i) - 24}z`} fill="#c8a566" stroke={INK} strokeWidth={6} strokeLinejoin="round" />
      ))}
      {LT_PEGS.filter((p) => !busy.has(p.join())).map(([x, y]) => (
        <g key={`${x},${y}`}>
          {!small && <ellipse cx={x + 4} cy={y + 7} rx={9} ry={7} fill="#b48f52" />}
          <circle cx={x} cy={y} r={LT.pegR} fill={small ? "#8a6a36" : "#f3d27a"} stroke={INK} strokeWidth={small ? 0 : 4} />
        </g>
      ))}
      {parts.map((p) => {
        const [x, y] = LT_SPOTS[p.spot];
        const k = fresh.indexOf(p.spot);
        const color = p.seat === null ? PLAIN : LT_COLORS[p.seat];
        return (
          <g key={`${p.spot}-${p.kind}-${p.seat}`} transform={`translate(${x} ${y})`}>
            <motion.g initial={k < 0 || calm ? { opacity: k < 0 ? 1 : 0, scale: 1 } : { opacity: 0, scale: 2.2 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: calm ? 0.15 : 0.22, delay: k < 0 ? 0 : 0.5 + k * each, ease: "easeIn" }}>
              {p.kind === "magnet" && !small && <circle className="lt-pull" r={LT.magnet.r * 0.92} fill="none" stroke="#d6372f" strokeWidth={5} strokeDasharray="6 22" strokeLinecap="round" />}
              {p.kind === "fan" && !small && (
                <path className="lt-blow" d={p.dir > 0 ? "M62 -26H230M62 0H262M62 26H230" : "M-62 -26H-230M-62 0H-262M-62 26H-230"} fill="none" stroke="#fff" strokeWidth={6} strokeDasharray="22 26" strokeLinecap="round" opacity={0.7} />
              )}
              <PartArt kind={p.kind} dir={p.dir} color={color} />
            </motion.g>
          </g>
        );
      })}
      {/* Лунки: кожна їздить цілою */}
      <rect y={LT.wall + 6} width={LT.w} height={LT.h - LT.wall} fill="#3a2f28" />
      {pockets.map((p, i) => (
        <motion.g key={p.id} initial={false} animate={{ x: ltPocketX(i) }} transition={{ duration: calm || i === 0 ? 0 : 0.35 }}>
          <rect x={-ltPocketW / 2 + 4} y={LT.wall + 14} width={ltPocketW - 8} height={LT.h - LT.wall} fill={pocketFill(p)} />
          {p.kind === "thief" && (
            <g transform={`translate(0 ${LT.wall + (small ? 34 : 36)}) scale(${small ? 1.15 : 1})`}>
              <Mask />
            </g>
          )}
          <text y={p.kind === "thief" ? LT.h - 16 : LT.h - 34} textAnchor="middle" fontSize={p.kind === "thief" ? 36 : pocketText(p).length > 2 ? 40 : small ? 54 : 50} fill="#fff">
            {pocketText(p)}
          </text>
        </motion.g>
      ))}
      {Array.from({ length: LT.pockets + 1 }, (_, i) => (
        <path key={i} d={`M${i * ltPocketW} ${LT.wall}V${LT.h}`} stroke={INK} strokeWidth={14} strokeLinecap="round" />
      ))}
      {Array.from({ length: LT.pockets - 1 }, (_, i) => (
        <path key={i} d={`M${(i + 1) * ltPocketW} ${LT.wall}V${LT.h}`} stroke="#c8a566" strokeWidth={5} strokeLinecap="round" />
      ))}
      {children}
    </svg>
  );
}
