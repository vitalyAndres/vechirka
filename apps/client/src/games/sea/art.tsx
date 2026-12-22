/** Малюнки моря: клітинка — 40×40, усе решта — від неї */
import { SEA_DIRS, type SeaShip } from "@vechirka/shared";

export const U = 40;
const LINE = "var(--sea-hull-line)";

/** Як лежить корабель: верхня/ліва клітинка, довжина, чи стоїть вертикально */
export function lie(size: number, cells: number[]) {
  const first = Math.min(...cells);
  return { r: Math.floor(first / size), c: first % size, len: cells.length, vertical: cells.length > 1 && Math.max(...cells) - first >= size };
}

const hull = (len: number) => {
  const w = len * U;
  return `M5 9Q2 20 5 31H${w - 17}Q${w - 6} 29 ${w - 3} 20Q${w - 6} 11 ${w - 17} 9Z`;
};

/** Корабель носом праворуч (або вниз): корпус, палуба, гармати, місток */
export function Hull({ len, color, wreck }: { len: number; color: string; wreck?: boolean }) {
  const w = len * U;
  return (
    <g opacity={wreck ? 0.92 : 1}>
      <path d={hull(len)} fill={wreck ? `color-mix(in srgb, ${color} 52%, #10151c)` : color} stroke={LINE} strokeWidth={2.4} strokeLinejoin="round" />
      <path d={`M10 14H${w - 19}Q${w - 13} 16 ${w - 11} 20Q${w - 13} 24 ${w - 19} 26H10Z`} fill="#fff" opacity={wreck ? 0.08 : 0.3} />
      {Array.from({ length: len }, (_, i) => {
        const x = i * U + (i === len - 1 ? 15 : 20);
        // Місток — посередині, гармати — на решті палуб
        if (len > 1 && i === Math.floor((len - 1) / 2))
          return (
            <g key={i} fill={LINE}>
              <rect x={x - 8} y={13} width={16} height={14} rx={3} />
              <rect x={x - 4} y={16.500} width={8} height={7} rx={1.500} fill={wreck ? "#30363d" : "#fff"} opacity={0.75} />
            </g>
          );
        return (
          <g key={i} fill={LINE}>
            <rect x={x} y={18.300} width={13} height={3.400} rx={1.500} />
            <circle cx={x} cy={20} r={5.200} />
          </g>
        );
      })}
      {wreck && <path d={Array.from({ length: len }, (_, i) => `M${i * U + 10} 10l7 9-6 5 8 8`).join("")} fill="none" stroke="#05080c" strokeWidth={2.600} strokeLinejoin="round" />}
    </g>
  );
}

export function ShipAt({ size, cells, color, wreck, glow }: { size: number; cells: number[]; color: string; wreck?: boolean; glow?: string }) {
  const { r, c, len, vertical } = lie(size, cells);
  return (
    <g transform={vertical ? `translate(${(c + 1) * U} ${r * U}) rotate(90)` : `translate(${c * U} ${r * U})`}>
      {glow && <path d={hull(len)} fill="none" stroke={glow} strokeWidth={9} strokeLinejoin="round" opacity={0.9} />}
      <Hull len={len} color={color} wreck={wreck} />
    </g>
  );
}

export function Flame({ x, y, s = 1 }: { x: number; y: number; s?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <g className="sea-flame">
        <path d="M0-15C2-8 10-5 9 4 8 11 4 13 0 13-5 13-9 10-9 4-9-1-5-3-4-8-1-6 0-10 0-15Z" fill="#ff7a1f" stroke="#5c1a05" strokeWidth={1.800} />
        <path d="M0-4C2 0 5 2 4 6 3 9.500 1.500 10.500 0 10.500-2.500 10.500-4.500 9-4.500 6-4.500 3-1 1 0-4Z" fill="#ffd84a" />
      </g>
    </g>
  );
}

export function Mine({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <path d="M0-14V14M-14 0H14M-10-10 10 10M10-10-10 10" stroke="#0c1116" strokeWidth={3.600} strokeLinecap="round" />
      <circle r={9} fill="#39424c" stroke="#0c1116" strokeWidth={2.200} />
      <circle cx={-3} cy={-3} r={2.400} fill="#fff" opacity={0.5} />
      <circle cx={2.500} cy={2.500} r={2.200} fill="#ff5a4e" />
    </g>
  );
}

export function Chest({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`} stroke="#3b2208" strokeWidth={1.800} strokeLinejoin="round">
      <path d="M-13-3Q-12-13 0-13T13-3Z" fill="#8a5522" />
      <path d="M-11-3Q0-9 11-3Z" fill="#ffd34d" />
      <path d="M-13-3H13V11H-13Z" fill="#a9692b" />
      <path d="M-3-3H3V4H-3Z" fill="#ffd34d" />
    </g>
  );
}

export function Dome({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <path d="M0-14 12-9V1C12 9 5 13 0 15-5 13-12 9-12 1V-9Z" fill="#8fd6ff" stroke="#0b3150" strokeWidth={2.200} strokeLinejoin="round" />
      <path d="M0-9 7-6V1C7 6 3 9 0 10Z" fill="#fff" opacity={0.65} />
    </g>
  );
}

/** Купець: пузатий вітрильник із вантажем */
export function Merchant({ len, dir, hits }: { len: number; dir: 1 | -1; hits: number[] }) {
  const w = len * U;
  return (
    <g>
      <g className="sea-bob">
        <g transform={dir === 1 ? undefined : `translate(${w} 0) scale(-1 1)`}>
          <path d={`M4 22H${w - 4}Q${w - 10} 36 ${w - 26} 37H22Q8 35 4 22Z`} fill="#8a5a2c" stroke="#2c1807" strokeWidth={2.400} strokeLinejoin="round" />
          <path d={`M10 27H${w - 9}`} stroke="#d9a45c" strokeWidth={2.200} />
          {[0.27, 0.55, 0.8].map((k, i) => (
            <g key={i}>
              <path d={`M${w * k} 23V${i === 1 ? -9 : -3}`} stroke="#2c1807" strokeWidth={2.600} />
              <path d={`M${w * k + 1} ${i === 1 ? -7 : -1}Q${w * k + 21} 5 ${w * k + 1} 19Z`} fill="#fff4db" stroke="#2c1807" strokeWidth={1.800} strokeLinejoin="round" />
            </g>
          ))}
          <path d={`M${w * 0.55} -9l-11 -3.500 11 -3.500Z`} fill="#e9b13a" stroke="#2c1807" strokeWidth={1.400} />
        </g>
      </g>
      {hits.map((h) => (
        <Flame key={h} x={h * U + 20} y={20} />
      ))}
    </g>
  );
}

/** Силует корабля для списку флотів */
export function MiniShip({ len, hits, color, big }: { len: number; hits: number; color: string; big?: boolean }) {
  const dead = hits >= len;
  return (
    <svg viewBox={`0 5 ${len * U} 30`} height={big ? 24 : 15} width={len * (big ? 32 : 20)} className="shrink-0" aria-hidden>
      <path d={hull(len)} fill={dead ? "transparent" : color} stroke={dead ? "currentColor" : LINE} strokeWidth={dead ? 2.600 : 3} strokeDasharray={dead ? "6 5" : undefined} opacity={dead ? 0.4 : 1} />
      {!dead && Array.from({ length: hits }, (_, i) => <path key={i} d={`M${i * U + 12} 12l16 16m0-16-16 16`} stroke="#1a0503" strokeWidth={6} strokeLinecap="round" />)}
    </svg>
  );
}

/** Своя клітинка → корабель (для вибору пальцем) */
export const shipIndex = (ships: SeaShip[], cell: number) => ships.findIndex((s) => s.cells.includes(cell));
export const dirDelta = (i: number) => SEA_DIRS[i];
