/** Спільне море: одна мапа для ТВ і телефона */
import { memo, type ReactNode } from "react";
import { SEA_COLORS, SEA_MERCHANT, type SeaCell, type SeaMerchant, type SeaShip } from "@vechirka/shared";
import { Chest, Dome, Flame, Merchant, Mine, ShipAt, U } from "./art";
import "./sea.css";

/** Літери стовпців (без Ґ, Є, З, И, І, Ї, Й — щоб не плутати на слух і з цифрами) */
export const SEA_LETTERS = ["А", "Б", "В", "Г", "Д", "Е", "Ж", "К", "Л", "М", "Н", "О", "П", "Р"];
export const cellName = (size: number, c: number) => `${SEA_LETTERS[c % size]}${Math.floor(c / size) + 1}`;
export const seaColor = (colors: Record<string, number>, id: string | undefined) => (id !== undefined ? SEA_COLORS[(colors[id] ?? 0) % SEA_COLORS.length] : "#fff");

interface Props {
  size: number;
  cells: SeaCell[];
  owners: Record<number, string>;
  colors: Record<string, number>;
  /** Гідрофон: скільки палуб чути довкола відкритої клітинки */
  near: Record<number, number>;
  sunk: { owner: string; cells: number[] }[];
  /** Свої кораблі (на телефоні) */
  ships?: SeaShip[];
  myColor?: string;
  /** Обраний свій корабель (розстановка, маневр) */
  picked?: number | null;
  /** Куди цілимо: клітинка → колір */
  highlight?: Map<number, string>;
  /** Перехрестя прицілу */
  cross?: number | null;
  /** Позначки поверх (радар, кракен): клітинка → текст */
  marks?: Map<number, string>;
  merchant?: SeaMerchant | null;
  /** Показати, куди купець може допливти */
  lane?: boolean;
  flare?: { area: number[]; decks: number[] } | null;
  /** Сховати все (чорнило) */
  blind?: boolean;
  labels?: boolean;
  onTap?: (cell: number) => void;
  /** Снаряди й вибухи (ТВ) */
  children?: ReactNode;
  /** Телефон: скільки пікселів висоти лишити решті екрана */
  spare?: number;
}

/** Від «десь поруч» до «та їх тут купа» */
const HEAT = ["", "#bfe9ff", "#ffe27a", "#ffb547", "#ff8a3d", "#ff5f4a"];

/** Вода, хвилі й сітка — малюються один раз */
const Water = memo(function Water({ size }: { size: number }) {
  const w = size * U;
  return (
    <>
      <defs>
        <radialGradient id="sea-water" cx="42%" cy="34%" r="82%">
          <stop offset="0" stopColor="var(--sea-shallow)" />
          <stop offset="1" stopColor="var(--sea-deep)" />
        </radialGradient>
        <pattern id="sea-wave" width="80" height="52" patternUnits="userSpaceOnUse">
          <path d="M6 14q7-7 14 0t14 0M46 40q7-7 14 0t14 0" fill="none" stroke="var(--sea-line)" strokeWidth="1.6" strokeLinecap="round" opacity="0.22" />
        </pattern>
        <clipPath id="sea-clip">
          <rect width={w} height={w} rx={10} />
        </clipPath>
      </defs>
      <rect width={w} height={w} rx={10} fill="url(#sea-water)" />
      <g clipPath="url(#sea-clip)">
        <rect className="sea-waves" x={-90} y={-60} width={w + 180} height={w + 120} fill="url(#sea-wave)" />
      </g>
      <path
        d={Array.from({ length: size - 1 }, (_, i) => `M${(i + 1) * U} 0V${w}M0 ${(i + 1) * U}H${w}`).join("")}
        stroke="var(--sea-line)"
        strokeWidth={1}
        opacity={0.28}
      />
      <rect x={-1.500} y={-1.500} width={w + 3} height={w + 3} rx={11} fill="none" stroke="var(--sea-hull-line)" strokeWidth={4} />
    </>
  );
});

export function SeaMap({ size, cells, owners, colors, near, sunk, ships, myColor = "#fff", picked, highlight, cross, marks, merchant, lane, flare, blind, labels, onTap, children, spare }: Props) {
  const xy = (c: number) => [(c % size) * U + U / 2, Math.floor(c / size) * U + U / 2] as const;
  const w = size * U;
  const mine = new Set(ships?.flatMap((s) => s.cells) ?? []);
  const pad = labels ? 26 : 3;
  const wrecks = sunk.filter((s) => s.cells.every((c) => cells[c] === "s"));
  return (
    <div className="sea-map" style={spare ? { maxWidth: `max(270px, calc(100dvh - ${spare}px))`, marginInline: "auto" } : undefined}>
      <svg viewBox={`${-pad} ${-pad} ${w + pad + 3} ${w + pad + 3}`}>
        {labels &&
          Array.from({ length: size }, (_, i) => (
            <g key={i} className="font-display" fill="var(--color-cream)" opacity={0.65} fontSize={15} fontWeight={800} textAnchor="middle">
              <text x={i * U + 20} y={-8}>
                {SEA_LETTERS[i]}
              </text>
              <text x={-14} y={i * U + 25}>
                {i + 1}
              </text>
            </g>
          ))}
        <Water size={size} />
        {!blind && (
          <>
            {flare && (
              <g>
                {(() => {
                  const [x, y] = xy(flare.area[0]);
                  const side = Math.sqrt(flare.area.length) * U;
                  return <rect x={x - 20} y={y - 20} width={side} height={side} rx={6} fill="#ffe9a8" opacity={0.3} stroke="#ffe9a8" strokeWidth={4} />;
                })()}
                {flare.decks.map((c) => {
                  const [x, y] = xy(c);
                  return mine.has(c) ? null : <rect key={c} x={x - 15} y={y - 15} width={30} height={30} rx={7} fill="#241a08" opacity={0.78} />;
                })}
              </g>
            )}
            {cells.map((v, c) => {
              if (v !== "m" && v !== "t" && v !== "x") return null;
              const [x, y] = xy(c);
              const n = near[c] ?? 0;
              return (
                <g key={c}>
                  <rect x={x - 20} y={y - 20} width={U} height={U} fill="var(--sea-deep)" opacity={v === "m" ? 0.55 : 0.35} />
                  {v === "t" && <Chest x={x} y={y} />}
                  {v === "x" && <Mine x={x} y={y} />}
                  {v === "m" &&
                    (n ? (
                      <g>
                        <circle cx={x} cy={y} r={14.500} fill="#07141f" opacity={0.6} />
                        <text x={x} y={y + 1} textAnchor="middle" dominantBaseline="central" fontSize={21} fontWeight={900} fill={HEAT[Math.min(5, n)]} className="font-display" data-near={n}>
                          {n}
                        </text>
                      </g>
                    ) : (
                      <circle cx={x} cy={y} r={4} fill="var(--sea-foam)" opacity={0.6} />
                    ))}
                  {v !== "m" && n > 0 && (
                    <g>
                      <circle cx={x + 12} cy={y - 12} r={8.500} fill="#07141f" />
                      <text x={x + 12} y={y - 11.500} textAnchor="middle" dominantBaseline="central" fontSize={12} fontWeight={900} fill={HEAT[Math.min(5, n)]}>
                        {n}
                      </text>
                    </g>
                  )}
                </g>
              );
            })}
            {wrecks.map((s) => (
              <ShipAt key={s.cells[0]} size={size} cells={s.cells} color={seaColor(colors, s.owner)} wreck />
            ))}
            {ships?.map((s, i) => (s.hits.length >= s.cells.length ? null : <ShipAt key={i} size={size} cells={s.cells} color={myColor} glow={picked === i ? "#ffe27a" : undefined} />))}
            {cells.map((v, c) => {
              const [x, y] = xy(c);
              if (v === "h")
                return (
                  <g key={c}>
                    {!mine.has(c) && <rect x={x - 18} y={y - 13} width={36} height={26} rx={6} fill={seaColor(colors, owners[c])} stroke="var(--sea-hull-line)" strokeWidth={2.400} />}
                    <Flame x={x} y={y - 2} s={1.050} />
                  </g>
                );
              if (v === "b") return <Dome key={c} x={x} y={y} />;
              return null;
            })}
            {merchant && merchant.cells.length > 0 && !merchant.sunk && <MerchantAt size={size} m={merchant} lane={lane} />}
          </>
        )}
        {blind && (
          <g clipPath="url(#sea-clip)" fill="#0b0912">
            <rect width={w} height={w} opacity={0.82} />
            {[0.18, 0.5, 0.78, 0.32, 0.66].map((k, i) => (
              <circle key={i} cx={w * k} cy={w * ((i * 0.37 + 0.2) % 1)} r={w * (0.16 + (i % 3) * 0.05)} />
            ))}
          </g>
        )}
        {cross != null && (
          <g fill="#ffe27a" opacity={0.17}>
            <rect x={(cross % size) * U} width={U} height={w} />
            <rect y={Math.floor(cross / size) * U} width={w} height={U} />
          </g>
        )}
        {highlight &&
          [...highlight].map(([c, color]) => {
            const [x, y] = xy(c);
            return (
              <g key={c} fill="none" stroke={color} strokeWidth={3.400}>
                <rect x={x - 17.500} y={y - 17.500} width={35} height={35} rx={6} fill={color} fillOpacity={0.22} />
                <path d={`M${x} ${y - 9}V${y + 9}M${x - 9} ${y}H${x + 9}`} strokeWidth={2.400} />
              </g>
            );
          })}
        {marks &&
          [...marks].map(([c, text]) => {
            const [x, y] = xy(c);
            return (
              <text key={c} x={x} y={y + 1} textAnchor="middle" dominantBaseline="central" fontSize={text.length > 2 ? 17 : 30} fontWeight={900} fill="#ffe27a" stroke="#07141f" strokeWidth={4} paintOrder="stroke">
                {text}
              </text>
            );
          })}
        {children}
      </svg>
      <div
        className="sea-taps"
        style={{
          gridTemplateColumns: `repeat(${size}, minmax(0, 1fr))`,
          gridTemplateRows: `repeat(${size}, minmax(0, 1fr))`,
          top: `${(pad / (w + pad + 3)) * 100}%`,
          left: `${(pad / (w + pad + 3)) * 100}%`,
          right: `${(3 / (w + pad + 3)) * 100}%`,
          bottom: `${(3 / (w + pad + 3)) * 100}%`,
        }}
      >
        {cells.map((_, i) =>
          onTap ? (
            <button key={i} type="button" data-sea={i} data-alb={`sea-${i}`} aria-label={cellName(size, i)} onClick={() => onTap(i)} />
          ) : (
            <i key={i} data-sea={i} data-alb={`sea-${i}`} />
          ),
        )}
      </div>
    </div>
  );
}

/** Купець на місці й пунктир: на 1–3 клітинки вперед — десь там він і буде */
function MerchantAt({ size, m, lane }: { size: number; m: SeaMerchant; lane?: boolean }) {
  const row = Math.floor(m.cells[0] / size);
  const c0 = m.cells[0] % size;
  const head = m.dir === 1 ? c0 + m.cells.length : c0 - 1;
  const ahead = Array.from({ length: SEA_MERCHANT.max }, (_, i) => head + i * m.dir).filter((c) => c >= 0 && c < size);
  return (
    <g>
      {lane &&
        ahead.map((c, i) => (
          <path
            key={c}
            d={m.dir === 1 ? `M${c * U + 13} ${row * U + 11}l10 9-10 9` : `M${c * U + 27} ${row * U + 11}l-10 9 10 9`}
            fill="none"
            stroke="#ffe27a"
            strokeWidth={4}
            strokeLinecap="round"
            strokeLinejoin="round"
            opacity={0.9 - i * 0.22}
          />
        ))}
      <g transform={`translate(${c0 * U} ${row * U})`}>
        <Merchant len={m.cells.length} dir={m.dir} hits={m.hits} />
      </g>
    </g>
  );
}
