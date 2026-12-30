/** Хата вночі, піч і кіт-казкар на ній */
import { memo } from "react";

const INK = "#2a1a12";

/** Тло на весь екран, 1280×720 (верх — під панеллю) */
export const Hut = memo(function Hut() {
  return (
    <svg viewBox="0 0 1280 720" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 h-full w-full" aria-hidden>
      <rect width="1280" height="720" fill="#7a5233" />
      {/* Зруб */}
      {Array.from({ length: 9 }, (_, i) => (
        <g key={i}>
          <path d={`M0 ${i * 68}H1280V${i * 68 + 62}H0Z`} fill={i % 2 ? "#875c3a" : "#7f5535"} />
          <path d={`M0 ${i * 68 + 65}H1280`} stroke="#3f2817" strokeWidth="6" />
          <path d={`M${120 + ((i * 173) % 900)} ${i * 68 + 22}h170M${400 + ((i * 257) % 700)} ${i * 68 + 42}h210`} stroke="#6a4529" strokeWidth="3" strokeLinecap="round" />
        </g>
      ))}
      {/* Вікно з ніччю */}
      <g stroke={INK} strokeWidth="5" strokeLinejoin="round">
        <path d="M1118 270H1262V470H1118Z" fill="#1f2f55" />
        <circle cx="1218" cy="322" r="24" fill="#ffe28a" />
        <path d="M1118 440Q1160 400 1200 436 1236 412 1262 430V470H1118Z" fill="#2e4d4a" />
        <path d="M1190 270V470M1118 366H1262" stroke="#4a2f1c" strokeWidth="9" />
        <path d="M1108 260H1272V480H1108Z" fill="none" stroke="#4a2f1c" strokeWidth="14" />
        <path d="M1104 258Q1160 300 1130 400L1104 402ZM1276 258Q1222 300 1250 400L1276 402Z" fill="#c8453a" />
        <path d="M1108 268Q1150 306 1127 392M1272 268Q1230 306 1253 392" stroke="#fff3dc" strokeWidth="4" fill="none" strokeDasharray="8 7" />
      </g>
      {/* Піч */}
      <g stroke={INK} strokeWidth="5" strokeLinejoin="round">
        <path d="M-10 0H96V330H-10Z" fill="#efe6d2" />
        <path d="M-10 430H206V640H-10Z" fill="#f6eedb" />
        <path d="M-10 408H220V436H-10Z" fill="#dccfb0" />
        <path d="M40 640V540Q40 486 104 486 168 486 168 540V640Z" fill="#2c1b13" />
        <g className="sk-fire">
          <path d="M104 520Q112 552 134 566 146 600 128 640H80Q62 600 78 572 86 588 92 586 86 548 104 520Z" fill="#ef7a28" stroke="none" />
          <path d="M106 572Q124 594 118 640H92Q88 604 106 572Z" fill="#ffd21f" stroke="none" />
        </g>
        <path d="M6 454h22M50 454h22M94 454h22M138 454h22M182 454h22" stroke="#3c6f9a" strokeWidth="6" />
        <path d="M17 446v16M61 446v16M105 446v16M149 446v16M193 446v16" stroke="#c8453a" strokeWidth="5" />
      </g>
      {/* Цибуля й часник під стелею */}
      {[1088, 1112].map((x, k) => (
        <g key={x} stroke={INK} strokeWidth="3.500">
          <path d={`M${x} 60V${210 - k * 34}`} stroke="#c9a15a" strokeWidth="5" />
          {[0, 1, 2, 3].map((i) => (
            <path key={i} d={`M${x} ${104 + i * 30 - k * 14}q-15 6-9 18 9 9 18 0 6-12-9-18z`} fill={k ? "#f3ead8" : "#d9813a"} />
          ))}
        </g>
      ))}
      {/* Долівка й лава */}
      <path d="M0 636H1280V720H0Z" fill="#4a2f1c" stroke={INK} strokeWidth="5" />
      <path d="M0 668H1280M200 640L180 668M520 640L510 668M860 640L866 668M1120 640L1136 668" stroke="#35210f" strokeWidth="4" />
      <path d="M180 600Q640 640 1110 600V660H180Z" fill="#000" opacity="0.18" />
    </svg>
  );
});

export type CatMood = "talk" | "calm" | "lost" | "nap";

/** Казкар. talk — читає, lost — забув кінець, nap — поки ви пишете, дрімає */
export function Cat({ mood }: { mood: CatMood }) {
  const nap = mood === "nap";
  return (
    <svg viewBox="0 0 220 330" className="h-full w-full overflow-visible" aria-hidden data-testid="tale-cat" data-mood={mood}>
      <g stroke={INK} strokeWidth="5" strokeLinejoin="round" strokeLinecap="round">
        <g className="sk-tail">
          <path d="M168 308Q222 306 206 250 198 226 214 214" fill="none" strokeWidth="27" />
          <path d="M168 308Q222 306 206 250 198 226 214 214" fill="none" stroke="#6f7687" strokeWidth="17" />
        </g>
        <path d="M44 318Q28 214 110 200 192 214 176 318Z" fill="#6f7687" />
        {/* Вишиванка */}
        <path d="M58 318Q50 236 110 212 170 236 162 318Z" fill="#fffaf0" />
        <path d="M98 222H122V318H98Z" fill="#c8453a" />
        <path d="M110 230l7 9-7 9-7-9zM110 256l7 9-7 9-7-9zM110 282l7 9-7 9-7-9z" fill="#fffaf0" strokeWidth="2.500" />
        <path d="M62 316q0-22 20-22t18 22zM120 316q0-22 20-22t18 22z" fill="#fff" />
        <g className={mood === "talk" ? "sk-nod" : nap ? "sk-doze" : undefined}>
          <path d="M46 96L36 22 86 54M174 96L184 22 134 54" fill="#6f7687" />
          <path d="M52 78L48 44 72 60M168 78L172 44 148 60" fill="#f3b7c2" strokeWidth="3" />
          <path d="M110 48Q190 48 190 124 188 196 110 200 32 196 30 124 30 48 110 48Z" fill="#7d8597" />
          <path d="M92 52v22M110 50v28M128 52v22" strokeWidth="7" stroke="#4f5566" />
          <path d="M110 138Q150 136 156 168 146 196 110 198 74 196 64 168 70 136 110 138Z" fill="#fffaf0" strokeWidth="3.500" />
          {/* Окуляри */}
          <circle cx="76" cy="118" r="25" fill="#fff" fillOpacity="0.85" />
          <circle cx="144" cy="118" r="25" fill="#fff" fillOpacity="0.85" />
          <path d="M101 116Q110 110 119 116M51 114L34 106M169 114L186 106" fill="none" stroke="#b5732c" strokeWidth="6" />
          {nap ? (
            <path d="M62 120q14 10 28 0M130 120q14 10 28 0" fill="none" />
          ) : (
            <g className="sk-blink">
              <ellipse cx={mood === "lost" ? 78 : 80} cy={mood === "lost" ? 106 : 120} rx="8" ry="11" fill={INK} />
              <ellipse cx={mood === "lost" ? 146 : 142} cy={mood === "lost" ? 106 : 120} rx="8" ry="11" fill={INK} />
            </g>
          )}
          <path d="M100 146h20l-10 10z" fill="#e88a9a" />
          {mood === "talk" ? <path className="sk-jaw" data-mouth="0.18 1.15" d="M92 164Q110 158 128 164 126 188 110 188 94 188 92 164Z" fill="#8a2f36" /> : <path d="M110 156v6q-10 12-22 4M110 162q10 12 22 4" fill="none" strokeWidth="4" />}
          <path d="M58 158L22 150M58 170L22 176M162 158L198 150M162 170L198 176" fill="none" strokeWidth="3" />
        </g>
        {mood === "lost" && <path className="sk-scratch" d="M170 268Q212 220 184 76" fill="none" strokeWidth="26" />}
        {mood === "lost" && <path className="sk-scratch" d="M170 268Q212 220 184 76" fill="none" stroke="#7d8597" strokeWidth="16" />}
      </g>
      {(mood === "lost" || nap) && (
        <g className="sk-puff" fontFamily="'Rubik Variable', sans-serif" fontWeight="900" fill="#ffe28a" stroke={INK} strokeWidth="6" paintOrder="stroke">
          <text x="146" y="22" fontSize="48">
            {nap ? "z" : "?"}
          </text>
          <text x="182" y="-6" fontSize="34">
            {nap ? "z" : "?"}
          </text>
        </g>
      )}
    </svg>
  );
}
