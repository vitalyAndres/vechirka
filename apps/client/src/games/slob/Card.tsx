import { memo } from "react";
import { SLOB_SUITS, slobFace, slobRank, slobSuit, type SlobCard } from "@vechirka/shared";

/** Власна колода: туш на жовтуватому папері, на картинках — мешканці кухні */
const INK = "#231a1c";
const RED = "#c5302b";
const SUIT = [
  "M0-32C38-4 31 27 8 20C4 19 2 16 1 13C2 22 5 27 11 31H-11C-5 27-2 22-1 13C-2 16-4 19-8 20C-31 27-38-4 0-32z",
  "M0 31C-42 1-32-31-10-28C-3-27 0-20 0-15C0-20 3-27 10-28C32-31 42 1 0 31z",
  "M0-35L25 0L0 35L-25 0z",
  "M0-33A13.5 13.5 0 0 1 10-10A13.5 13.5 0 1 1 3 12C3 21 6 27 12 31H-12C-6 27-3 21-3 12A13.5 13.5 0 1 1-10-10A13.5 13.5 0 0 1 0-33z",
];
export const suitColor = (s: number) => (SLOB_SUITS[s].red ? RED : INK);

export function Suit({ suit, className, color }: { suit: number; className?: string; color?: string }) {
  return (
    <svg viewBox="-36 -38 72 76" className={className} aria-hidden>
      <path d={SUIT[suit]} fill={color ?? suitColor(suit)} />
    </svg>
  );
}

/** Валет у кепці, дама в бігудях, король у газетній короні */
function Court({ rank, color }: { rank: number; color: string }) {
  const line = { stroke: INK, strokeWidth: 3.2, strokeLinejoin: "round", strokeLinecap: "round" } as const;
  return (
    <g transform="translate(56 78)" {...line} fill="none">
      <path d="M-29 46Q-27 20 0 20Q27 20 29 46z" fill={color} />
      {rank === 11 && <path d="M-9 21L0 32L9 21M0 32V46" stroke="#fff6e2" />}
      {rank === 12 && <path d="M-15 24Q0 40 15 24" stroke="#ffd98a" strokeDasharray="1 7" strokeWidth={6} />}
      {rank === 13 && <path d="M-10 21L0 46L10 21" fill="#fff6e2" />}
      <path d="M-19-10Q-20 22 0 24Q20 22 19-10Q18-24 0-24Q-18-24-19-10z" fill="#f6cda0" />
      <path d="M-8-4v3M8-4v3" strokeWidth={5} />
      {rank === 11 && (
        <>
          <path d="M-5 13Q1 16 7 11" />
          <path d="M-24-13Q-26-36 0-37Q26-36 22-15Q36-14 37-8Q18-13-24-13z" fill={color} />
          <path d="M-18-12Q-14-4-9-11" fill="#6a4426" />
        </>
      )}
      {rank === 12 && (
        <>
          <path d="M-6 11Q0 6 6 11Q0 17-6 11z" fill={RED} strokeWidth={2} />
          {[-19, 0, 19].map((x) => (
            <g key={x} transform={`translate(${x} ${x ? -20 : -29})`}>
              <rect x={-11} y={-8} width={22} height={16} rx={7} fill="#e8a33d" />
              <path d="M-4-8v16M4-8v16" strokeWidth={2} />
            </g>
          ))}
          <circle cx={-21} cy={7} r={4} fill="#ffd23f" strokeWidth={2} />
          <circle cx={21} cy={7} r={4} fill="#ffd23f" strokeWidth={2} />
        </>
      )}
      {rank === 13 && (
        <>
          <path d="M-14 11Q-7 4 0 9Q7 4 14 11Q7 15 0 12Q-7 15-14 11z" fill="#5a3a24" strokeWidth={2} />
          <path d="M-23-14L-27-41L-12-28L0-47L12-28L27-41L23-14Q0-21-23-14z" fill="#f4efdf" />
          <path d="M-18-21H-6M4-22H17M-19-27L-12-26M10-28H16" strokeWidth={1.8} />
        </>
      )}
    </g>
  );
}

export const CardFace = memo(function CardFace({ card, className = "" }: { card: SlobCard; className?: string }) {
  const s = slobSuit(card);
  const rank = slobRank(card);
  const c = suitColor(s);
  const corner = (
    <>
      <text x={17} y={33} textAnchor="middle" fontSize={rank === 10 ? 27 : 32} fontWeight={900} fill={c} letterSpacing={rank === 10 ? -3 : 0} style={{ fontFamily: '"Rubik","Inter",system-ui,sans-serif' }}>
        {slobFace(card)}
      </text>
      <path d={SUIT[s]} fill={c} transform="translate(17 52) scale(.4)" />
    </>
  );
  return (
    <svg viewBox="0 0 100 140" className={className} data-card={card} role="img" aria-label={slobFace(card) + SLOB_SUITS[s].sign}>
      <rect x={1.5} y={1.5} width={97} height={137} rx={9} fill="#fdf7e7" stroke={INK} strokeWidth={3} />
      {rank > 10 && rank < 14 ? (
        <Court rank={rank} color={c} />
      ) : (
        <>
          {rank === 14 && (
            <g transform="translate(54 78)" fill="none" stroke={c} strokeWidth={2.4}>
              {Array.from({ length: 12 }, (_, i) => (
                <path key={i} d="M0-41Q5-46 0-52Q-5-46 0-41z" transform={`rotate(${i * 30}) scale(.76)`} />
              ))}
            </g>
          )}
          <path d={SUIT[s]} fill={c} transform={`translate(54 78) scale(${rank === 14 ? 0.8 : 1.02})`} />
        </>
      )}
      {corner}
      <g transform="rotate(180 50 70)">{corner}</g>
    </svg>
  );
});

/** Сорочка: килимок із ромбами */
export const CardBack = memo(function CardBack({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 100 140" className={className} aria-hidden>
      <rect x={1.5} y={1.5} width={97} height={137} rx={9} fill="#fdf7e7" stroke={INK} strokeWidth={3} />
      <rect x={9} y={9} width={82} height={122} rx={4} fill="#274b63" />
      <g stroke="#7fb0c4" strokeWidth={2.4} fill="none">
        {[30, 70, 110].map((y) =>
          [29.5, 70.5].map((x) => (
            <g key={`${x}-${y}`} transform={`translate(${x} ${y})`}>
              <path d="M0-20L20.5 0L0 20L-20.5 0z" />
              <path d="M0-9L9 0L0 9L-9 0z" fill="#e2573f" stroke="none" />
            </g>
          )),
        )}
        <rect x={9} y={9} width={82} height={122} rx={4} />
      </g>
    </svg>
  );
});
