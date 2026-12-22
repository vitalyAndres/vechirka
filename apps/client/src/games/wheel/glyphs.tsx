/** Знаки спеціальних секторів: прості силуети 24×24, щоб читалися з дивана */
import type { ReactNode } from "react";
import type { WheelSectorKind } from "@vechirka/shared";

const line = { fill: "none", stroke: "currentColor", strokeWidth: 2.4, strokeLinecap: "round", strokeLinejoin: "round" } as const;

const GLYPHS: Partial<Record<WheelSectorKind, ReactNode>> = {
  sport: (
    <g fill="currentColor">
      <rect x="1" y="8.5" width="3" height="7" rx="1.2" />
      <rect x="4.6" y="5.5" width="4" height="13" rx="1.4" />
      <rect x="8.4" y="10.4" width="7.2" height="3.2" />
      <rect x="15.4" y="5.5" width="4" height="13" rx="1.4" />
      <rect x="20" y="8.5" width="3" height="7" rx="1.2" />
    </g>
  ),
  art: (
    <g>
      <rect x="8.4" y="1.8" width="7.2" height="12" rx="3.6" fill="currentColor" />
      <path d="M5 11a7 7 0 0 0 14 0M12 18v4M8 22h8" {...line} />
    </g>
  ),
  lantern: (
    <g fill="currentColor">
      <path d="M9.2 9.5h5.6l2-3.6H7.2zM9.4 11h5.2v10a1.5 1.5 0 0 1-1.5 1.5h-2.2A1.5 1.5 0 0 1 9.4 21z" />
      <path d="M12 .8v2.6M5.6 2l1.5 2M18.4 2l-1.5 2" {...line} strokeWidth={2} />
    </g>
  ),
  box: (
    <g fill="currentColor">
      <path d="M3.5 12.5h7.3V22H5a1.5 1.5 0 0 1-1.5-1.5zM13.2 12.5h7.3v8A1.5 1.5 0 0 1 19 22h-5.8zM2.2 7.4h8.6V11H2.2zM13.2 7.4h8.6V11h-8.6z" />
      <path d="M12 7C9 1 4.6 2.4 6 5.6 6.600 7 12 7 12 7zm0 0c3-6 7.400-4.600 6-1.400C17.400 7 12 7 12 7z" {...line} strokeWidth={2} />
    </g>
  ),
  rush: (
    <g fill="currentColor">
      <path d="M2 9.200h4.500L16 4v16l-9.500-5.200H2zM5.400 16.200h3.400l1.200 5.600H6.800z" />
      <path d="M19 8.600c1.700 2 1.700 4.800 0 6.800" {...line} />
    </g>
  ),
  bankrupt: (
    <g>
      <circle cx="12" cy="12" r="9" {...line} />
      <path d="M5.800 5.800l12.400 12.400" {...line} strokeWidth={3} />
      <path d="M14.800 8.800c-3.600-2-6 .6-4.800 2.200M9.200 15.200c3.600 2 6-.6 4.800-2.200" {...line} strokeWidth={2} />
    </g>
  ),
  jackpot: (
    <g fill="currentColor">
      <path d="M6 3.500h3.600L7.500 9H1.800zM11 3.500h2L15.400 9H8.600zM14.400 3.500H18L22.200 9h-5.700zM1.900 10.500h5.700L11 20.800zM9 10.500h6L12 21.500zM16.400 10.500h5.700L13 20.800z" />
    </g>
  ),
  thief: (
    <path
      fillRule="evenodd"
      fill="currentColor"
      d="M1.500 8.500C5 6 9 7 12 8.600 15 7 19 6 22.500 8.500c.4 5-2 8.500-5.600 8.500-2.400 0-3.700-1.700-4.900-3.200C10.800 15.300 9.500 17 7.100 17c-3.600 0-6-3.500-5.600-8.500zM5 11.600c1.500 2 3.600 2 4.800.3-1.600-1.400-3.300-1.500-4.800-.3zm14 0c-1.500-1.200-3.200-1.100-4.800.3 1.200 1.700 3.300 1.700 4.800-.3z"
    />
  ),
  blitz: <path fill="currentColor" d="M13.800 1.500 4 13.800h6.200L8.800 22.500 20 9.600h-6.800z" />,
  bomb: (
    <g>
      <circle cx="10.500" cy="14.500" r="7.500" fill="currentColor" />
      <path d="M15.500 8.500l2.300-2.400c1.200-1.300 2.700-.8 3.200.5" {...line} />
      <path d="M21.500 2.500v1M22.800 9l-.6-.7" {...line} strokeWidth={2} />
    </g>
  ),
};

/** Знак сектора; для ×2 і очок — текст малює барабан */
export function SectorGlyph({ kind }: { kind: WheelSectorKind }) {
  return <>{GLYPHS[kind] ?? null}</>;
}

export function GlyphIcon({ kind, size, className = "" }: { kind: WheelSectorKind; size: number; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} className={className} aria-hidden>
      <SectorGlyph kind={kind} />
    </svg>
  );
}
