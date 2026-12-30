/** Зала «Ду ю сінг інгліш?»: лаштунки, цап-перекладач, платівки, оцінки. SVG, туш і пласкі фарби */
import { useId } from "react";

const INK = "#1b1624";

/** Сцена старого палацу культури. Полотно 1280×720 */
export function Stage({ solo }: { solo?: boolean }) {
  const id = useId();
  const folds = (from: number, n: number, w: number, a: string, b: string) => Array.from({ length: n }, (_, i) => <path key={i} d={`M${from + i * w} -10H${from + (i + 1) * w}V586Q${from + (i + 0.5) * w} 604 ${from + i * w} 586Z`} fill={i % 2 ? a : b} />);
  return (
    <svg viewBox="0 0 1280 720" preserveAspectRatio="xMidYMax slice" className="absolute inset-0 h-full w-full" aria-hidden>
      <defs>
        <pattern id={`${id}w`} width="80" height="80" patternUnits="userSpaceOnUse">
          <rect width="80" height="80" fill="#27355c" />
          <path d="M40 8L72 40L40 72L8 40Z" fill="none" stroke="#31416d" strokeWidth="5" />
          <circle cx="40" cy="40" r="6" fill="#31416d" />
        </pattern>
        <pattern id={`${id}f`} width="220" height="44" patternUnits="userSpaceOnUse">
          <rect width="220" height="44" fill="#b9743f" />
          <path d="M0 0H220M70 0V44M180 0V44" stroke="#8d5229" strokeWidth="4" />
        </pattern>
      </defs>
      <rect width="1280" height="720" fill={`url(#${id}w)`} />
      <g stroke={INK} strokeWidth="5" strokeLinejoin="round">
        {folds(-30, 7, 52, "#b23a34", "#95302e")}
        {folds(946, 7, 52, "#95302e", "#b23a34")}
      </g>
      <path d="M-20 590H1300V740H-20Z" fill={`url(#${id}f)`} />
      <path d="M-20 590H1300" stroke={INK} strokeWidth="7" />
      {/* Ламбрекен із торочкою */}
      <g stroke={INK} strokeWidth="6" strokeLinejoin="round">
        {Array.from({ length: 9 }, (_, i) => (
          <g key={i}>
            <path d={`M${i * 160 - 80} -20H${i * 160 + 80}V44Q${i * 160} 128 ${i * 160 - 80} 44Z`} fill="#c44a3d" />
            <path d={`M${i * 160 - 80} 44Q${i * 160} 128 ${i * 160 + 80} 44`} fill="none" strokeWidth="15" />
            <path d={`M${i * 160 - 80} 44Q${i * 160} 128 ${i * 160 + 80} 44`} fill="none" stroke="#e8b64c" strokeWidth="6" />
          </g>
        ))}
      </g>
      {/* Рампа */}
      {Array.from({ length: 12 }, (_, i) => (
        <g key={i} transform={`translate(${60 + i * 105} 706)`} stroke={INK} strokeWidth="5">
          <path d="M-26 20C-26-16 26-16 26 20Z" fill="#e8b64c" />
          <path d="M-13 20C-13 2 13 2 13 20Z" fill="#fff3c9" strokeWidth="3" />
        </g>
      ))}
      {solo && (
        <>
          <rect width="1280" height="720" fill="#120e1c" opacity="0.62" />
          <path className="ka-beam" d="M560-20H720L960 700H320Z" fill="#ffe49a" opacity="0.3" />
          <ellipse cx="640" cy="668" rx="330" ry="44" fill="#fff3c9" opacity="0.4" />
        </>
      )}
    </svg>
  );
}

/** Цап-синхроніст у будці. talk — читає, mood — що думає про почуте */
export function Goat({ talk, mood = "calm", className = "" }: { talk?: boolean; mood?: "calm" | "proud" | "shock"; className?: string }) {
  return (
    <svg viewBox="0 0 260 400" className={className} aria-hidden stroke={INK} strokeWidth="6" strokeLinejoin="round" strokeLinecap="round">
      <g className={talk ? "ka-nod" : ""}>
        {/* Роги */}
        <path d="M104 92C90 50 60 34 32 44C54 52 68 72 78 110Z" fill="#d8c39a" />
        <path d="M156 92C170 50 200 34 228 44C206 52 192 72 182 110Z" fill="#d8c39a" />
        <path d="M58 54L66 66M48 50L52 58M202 54L194 66M212 50L208 58" strokeWidth="4" fill="none" />
        {/* Светр */}
        <path d="M36 330C34 268 74 238 130 238S226 268 224 330Z" fill="#e0a63c" />
        <path d="M96 236C98 218 162 218 164 236L162 258C150 268 110 268 98 258Z" fill="#c98a28" />
        {/* Вуха */}
        <path d="M76 128C44 118 24 130 18 150C40 160 64 158 80 146ZM184 128C216 118 236 130 242 150C220 160 196 158 180 146Z" fill="#cfc7bd" />
        {/* Голова */}
        <path d="M76 120C76 78 184 78 184 120C186 160 170 190 162 214C156 236 104 236 98 214C90 190 74 160 76 120Z" fill="#efe8dc" />
        <path d="M112 84C104 66 122 58 130 66C142 54 158 68 148 86C140 98 120 98 112 84Z" fill="#fff" />
        {/* Рот і борода */}
        <path d="M108 218C112 262 122 282 132 288C140 280 150 262 152 218Z" fill="#fff" />
        <g key={talk ? "talk" : "calm"} data-mouth={talk ? "0.6 2.3" : undefined} style={{ transformOrigin: "130px 206px" }}>
          <path d="M110 204Q130 226 150 204Q130 212 110 204Z" fill="#7d2433" strokeWidth="5" />
        </g>
        <path d="M118 182L130 190L142 182" fill="none" strokeWidth="5" />
        {/* Окуляри */}
        <circle cx="105" cy="138" r="25" fill="#fff" />
        <circle cx="155" cy="138" r="25" fill="#fff" />
        <path d="M130 136H130" strokeWidth="8" />
        <g className="ka-blink">
          <ellipse cx={mood === "shock" ? 105 : 109} cy="141" rx={mood === "shock" ? 5 : 8} ry={mood === "shock" ? 5 : 9} fill={INK} stroke="none" />
          <ellipse cx={mood === "shock" ? 155 : 151} cy="141" rx={mood === "shock" ? 5 : 8} ry={mood === "shock" ? 5 : 9} fill={INK} stroke="none" />
        </g>
        {mood === "proud" && <path d="M80 138H130V112H80ZM130 138H180V112H130Z" fill="#efe8dc" stroke="none" opacity="0.96" />}
        {mood === "proud" && <path d="M82 138H128M132 138H178" fill="none" strokeWidth="5" />}
        <path d={mood === "shock" ? "M84 100L118 92M176 100L142 92" : "M82 106L120 104M178 106L140 104"} fill="none" strokeWidth="8" />
        {/* Навушники */}
        <path d="M66 140C56 52 204 52 194 140" fill="none" strokeWidth="19" />
        <path d="M66 140C56 52 204 52 194 140" fill="none" stroke="#c44a3d" strokeWidth="8" />
        <rect x="48" y="118" width="28" height="52" rx="12" fill="#c44a3d" />
        <rect x="184" y="118" width="28" height="52" rx="12" fill="#c44a3d" />
      </g>
      {/* Мікрофон і стіл */}
      <path d="M206 316C206 270 190 244 172 232" fill="none" strokeWidth="13" />
      <path d="M206 316C206 270 190 244 172 232" fill="none" stroke="#8d99a8" strokeWidth="4" />
      <path d="M150 220L172 206L188 230L164 242Z" fill="#4a4458" />
      <path d="M8 316H252V398H8Z" fill="#8d5229" />
      <path d="M0 304H260V326H0Z" fill="#c98a4a" />
      <g transform="translate(58 292) rotate(-5)">
        <path d="M-34 -10H34V14H-34Z" fill="#35588f" />
        <path d="M-34 6H34" stroke="#fff" strokeWidth="4" />
      </g>
      <rect x="44" y="340" width="172" height="40" rx="6" fill="#f6e7bd" strokeWidth="5" />
      <text x="130" y="368" textAnchor="middle" fill={INK} stroke="none" style={{ font: "900 21px 'Unbounded Variable', sans-serif" }}>
        ПЕРЕКЛАД
      </text>
    </svg>
  );
}

const INKS = [
  ["#e8b64c", "#c44a3d", "#27355c", "#fbf3df"],
  ["#7fb7a6", "#27355c", "#e8b64c", "#fbf3df"],
  ["#e88f7a", "#5a2a45", "#f6d58a", "#fbf3df"],
  ["#8fb4dd", "#c44a3d", "#1b1624", "#fbf3df"],
  ["#f3e2b6", "#3f7f6a", "#c44a3d", "#1b1624"],
];

/** Конверт платівки: візерунок і барви з назви пісні */
export function Sleeve({ id, className = "" }: { id: string; className?: string }) {
  let h = 7;
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const [a, b, c, d] = INKS[h % INKS.length];
  const kind = Math.floor(h / 7) % 6;
  const ref = useId();
  return (
    <svg viewBox="0 0 460 320" className={className} aria-hidden stroke={INK} strokeWidth="6" strokeLinejoin="round">
      <defs>
        <clipPath id={ref}>
          <rect x="8" y="8" width="304" height="304" rx="6" />
        </clipPath>
      </defs>
      <g className="ka-disc">
        <g className="ka-spin" style={{ transformOrigin: "300px 160px" }}>
          <circle cx="300" cy="160" r="142" fill="#231d2e" />
          <g fill="none" stroke="#4a4458" strokeWidth="3">
            <circle cx="300" cy="160" r="124" />
            <circle cx="300" cy="160" r="104" />
            <circle cx="300" cy="160" r="84" />
          </g>
          <path d="M300 18A142 142 0 0 1 400 60L356 104A80 80 0 0 0 300 80Z" fill="#4a4458" stroke="none" opacity="0.7" />
          <circle cx="300" cy="160" r="46" fill={b} strokeWidth="5" />
          <circle cx="300" cy="160" r="8" fill="#fbf3df" strokeWidth="4" />
        </g>
      </g>
      <rect x="8" y="8" width="304" height="304" rx="6" fill={a} />
      <g clipPath={`url(#${ref})`} strokeWidth="5">
        {kind === 0 && Array.from({ length: 12 }, (_, i) => <path key={i} d="M160 190L130-160H190Z" fill={i % 2 ? b : d} transform={`rotate(${i * 30} 160 190)`} />)}
        {kind === 0 && <circle cx="160" cy="190" r="56" fill={c} />}
        {kind === 1 && [150, 116, 82, 48].map((r, i) => <circle key={r} cx="160" cy="312" r={r * 1.5} fill={[b, d, c, a][i]} />)}
        {kind === 2 && [0, 1, 2, 3].map((x) => [0, 1, 2, 3].map((y) => ((x + y) % 2 ? <rect key={`${x}${y}`} x={8 + x * 76} y={8 + y * 76} width="76" height="76" fill={x > 1 ? b : c} /> : <circle key={`${x}${y}`} cx={46 + x * 76} cy={46 + y * 76} r="22" fill={d} />)))}
        {kind === 3 && [0, 1, 2, 3, 4].map((i) => <path key={i} d={`M-10 ${70 + i * 56}Q75 ${10 + i * 56} 160 ${70 + i * 56}T330 ${70 + i * 56}V340H-10Z`} fill={[b, d, c, b, d][i]} />)}
        {kind === 4 && (
          <>
            <circle cx="160" cy="150" r="104" fill={b} />
            <path d="M160 60L186 126L256 130L202 174L220 242L160 204L100 242L118 174L64 130L134 126Z" fill={d} />
          </>
        )}
        {kind === 5 && [0, 1, 2, 3, 4, 5].map((i) => <path key={i} d={`M${-60 + i * 76} 330L${40 + i * 76} -10H${78 + i * 76}L${-22 + i * 76} 330Z`} fill={i % 2 ? b : d} />)}
        <rect x="8" y="266" width="304" height="46" fill={c} />
        <path d="M30 289H120M140 289H180" stroke={d} strokeWidth="9" strokeLinecap="round" />
        <circle cx="278" cy="289" r="12" fill={d} />
      </g>
      <rect x="8" y="8" width="304" height="304" rx="6" fill="none" />
    </svg>
  );
}

/** Мікрофон співака */
export const Mic = ({ className = "" }: { className?: string }) => (
  <svg viewBox="0 0 120 200" className={className} aria-hidden stroke={INK} strokeWidth="7" strokeLinejoin="round">
    <path d="M44 88H76L70 192H50Z" fill="#4a4458" />
    <path d="M52 124H68" stroke="#e8b64c" strokeWidth="8" />
    <circle cx="60" cy="50" r="42" fill="#c9d0d8" />
    <path d="M22 34H98M18 52H102M24 70H96M42 12V88M60 8V92M78 12V88" stroke="#7c8794" strokeWidth="4" />
    <circle cx="60" cy="50" r="42" fill="none" />
    <path d="M34 86H86V102H34Z" fill="#e8b64c" />
  </svg>
);

/** Оцінка співу: швабра в стелю, чашка чаю, долоні, зірка */
export function Note({ v, size = 48, className = "" }: { v: number; size?: number; className?: string }) {
  return (
    <svg viewBox="-14 -12 88 88" width={size} height={size} className={className} aria-hidden stroke={INK} strokeWidth="4" strokeLinejoin="round" strokeLinecap="round">
      {/* Світлий кружок: туш має читатися й на темному телефоні */}
      <circle cx="30" cy="32" r="41" fill="#f6e7bd" />
      {v === 0 && (
        <>
          <path d="M4 8H56V16H4Z" fill="#b9b2c4" />
          <path d="M30 26V58" strokeWidth="8" />
          <path d="M30 26V58" stroke="#c98a4a" strokeWidth="3" />
          <path d="M16 18H44L40 34H20Z" fill="#e8b64c" />
          <path d="M26 22V32M34 22V32" strokeWidth="3" />
        </>
      )}
      {v === 1 && (
        <>
          <path d="M10 24H44V42C44 54 10 54 10 42Z" fill="#fbf3df" />
          <path d="M44 28C58 26 58 44 44 42" fill="none" />
          <path d="M20 34C20 28 27 28 27 33C27 28 34 28 34 34C34 39 27 43 27 43S20 39 20 34Z" fill="#c44a3d" strokeWidth="3" />
          <path d="M20 16Q16 11 20 6M32 16Q28 11 32 6" fill="none" />
        </>
      )}
      {v === 2 && (
        <>
          <path d="M14 34L30 14C34 9 40 13 37 18L32 26L42 14C46 9 52 14 48 19L38 32L46 24C50 21 54 26 51 30L36 48C28 57 14 50 14 42Z" fill="#f0c29a" />
          <path d="M8 16L4 10M16 10L15 3M6 26H-1" strokeWidth="4" />
        </>
      )}
      {v === 3 && <path d="M30 4L38 21L57 23L43 36L47 55L30 45L13 55L17 36L3 23L22 21Z" fill="#e8b64c" />}
    </svg>
  );
}
