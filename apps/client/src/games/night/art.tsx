/** Намальовані речі «До перших півнів»: свічки, двері, очі, хата, Мара */
import { useId, type CSSProperties, type ReactNode } from "react";
import { AVATARS, NIGHT_FLAMES } from "@vechirka/shared";
import type { PlayerView } from "../../lib/types";

/** Розмір у частках висоти екрана ТВ (на телефоні --u — кілька пікселів) */
export const u = (n: number) => `calc(var(--u) * ${n})`;

export function Face({ p, size = 9, ghost, style }: { p?: PlayerView; size?: number; ghost?: boolean; style?: CSSProperties }) {
  const a = AVATARS[p?.avatar ?? 0] ?? AVATARS[0];
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center rounded-full ${ghost ? "nt-ghost" : ""}`}
      style={{
        width: u(size),
        height: u(size),
        fontSize: u(size * 0.54),
        lineHeight: 1,
        background: `radial-gradient(circle at 38% 78%, color-mix(in srgb, ${a.color} 72%, #ffd58a), color-mix(in srgb, ${a.color} 62%, #0a0d0e) 78%)`,
        boxShadow: `0 0 0 ${u(size * 0.035)} #0a0d0e, 0 ${u(size * 0.1)} ${u(size * 0.3)} #000a`,
        opacity: p && !p.connected ? 0.35 : undefined,
        ...style,
      }}
    >
      {a.emoji}
    </span>
  );
}

/** Свічка гравця: що менше вогників, то нижча (віск осідає в підсвічник); 0 — лишився недогарок і дим */
export function Candle({ flames, size = 14, seed = 0 }: { flames: number; size?: number; seed?: number }) {
  const sink = flames <= 0 ? 57 : (1 - Math.min(flames, NIGHT_FLAMES) / NIGHT_FLAMES) * 50;
  const clip = useId();
  return (
    <svg viewBox="0 0 60 116" aria-hidden style={{ width: u(size * 0.52), height: u(size), overflow: "visible", flexShrink: 0 }}>
      <clipPath id={clip}>
        <path d="M-60 -120H120V104Q30 112 -60 104z" />
      </clipPath>
      <ellipse cx="30" cy="106" rx="22" ry="6" fill="#0a0d0e" stroke="#5b4a34" strokeWidth="1.5" />
      <g clipPath={`url(#${clip})`}>
        <g style={{ transform: `translateY(${sink}px)`, transition: "transform 0.9s ease-in" }}>
          {flames > 0 && <ellipse cx="30" cy="22" rx="46" ry="44" fill="url(#nt-halo)" />}
          <path d="M19 41q11 -6 22 0V112H19z" fill="url(#nt-wax)" />
          <path d="M21 40c-1 12 3 16 1 28M38 40c2 6 -1 11 0 19" stroke="#fff8e4" strokeWidth="3" strokeLinecap="round" fill="none" opacity="0.7" />
          <ellipse cx="30" cy="40" rx="11" ry="3" fill="#caa66b" />
          <path d="M30 40q-1 -5 1 -8" stroke="#20140a" strokeWidth="2" fill="none" />
          {flames > 0 ? (
            <g className="nt-fire" style={{ transformOrigin: "30px 34px", animationDelay: `${-(seed * 0.43) % 1.7}s` }}>
              <path d="M30 4c9 12 9 22 0 30c-9 -8 -9 -18 0 -30z" fill="#f2a93b" />
              <path d="M30 16c5 7 5 12 0 17c-5 -5 -5 -10 0 -17z" fill="#fff4cf" />
            </g>
          ) : (
            <path className="nt-smoke" d="M31 32c-8 -10 7 -16 0 -28c-6 -10 5 -14 1 -24" stroke="#9fb0a8" strokeWidth="2.5" strokeLinecap="round" fill="none" style={{ animationDelay: `${-seed * 0.7}s` }} />
          )}
        </g>
      </g>
    </svg>
  );
}

/** Спільні градієнти: один раз на екран */
export function Defs() {
  return (
    <svg width="0" height="0" className="absolute" aria-hidden>
      <defs>
        <linearGradient id="nt-wax" x1="0" x2="1">
          <stop offset="0" stopColor="#a98a57" />
          <stop offset="0.35" stopColor="#f3e6c4" />
          <stop offset="1" stopColor="#8d7043" />
        </linearGradient>
        <radialGradient id="nt-halo">
          <stop offset="0" stopColor="#ffce6b" stopOpacity="0.55" />
          <stop offset="0.45" stopColor="#f2a93b" stopOpacity="0.16" />
          <stop offset="1" stopColor="#f2a93b" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="nt-beast" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#030505" stopOpacity="0.95" />
          <stop offset="0.6" stopColor="#030505" stopOpacity="0.85" />
          <stop offset="1" stopColor="#030505" stopOpacity="0" />
        </linearGradient>
        <linearGradient id="nt-door" x1="0" x2="1">
          <stop offset="0" stopColor="#2b1e14" />
          <stop offset="0.5" stopColor="#4a3524" />
          <stop offset="1" stopColor="#2a1d13" />
        </linearGradient>
      </defs>
    </svg>
  );
}

/** Пара очей у темряві */
export function Eyes({ x, y, s = 1, delay = 0, red }: { x: number; y: number; s?: number; delay?: number; red?: boolean }) {
  return (
    <g className="nt-blink" style={{ animationDelay: `${-delay}s` }}>
      {[-1, 1].map((k) => (
        <g key={k} transform={`translate(${x + k * 9 * s} ${y}) scale(${s})`}>
          <path d="M-7 0Q0 -7 7 0Q0 6 -7 0z" fill={red ? "#e0563a" : "#f1e6a8"} />
          <ellipse cx="0" cy="-0.4" rx="1.3" ry="3.4" fill="#0a0d0e" />
        </g>
      ))}
    </g>
  );
}

/** Двері: зачинені або навстіж — а за ними хтось дивиться */
export function Door({ open, eyes, number, width = 26 }: { open?: boolean; eyes?: boolean; number?: string; width?: number }) {
  return (
    <svg viewBox="0 0 160 230" aria-hidden style={{ width: u(width), height: u((width * 230) / 160), overflow: "visible" }}>
      <path d="M4 230V44Q80 -14 156 44V230z" fill="#0c0906" stroke="#5a412b" strokeWidth="7" />
      <path d="M16 230V52Q80 4 144 52V230z" fill="#030404" />
      {open && (
        <>
          <path d="M30 230L62 96Q80 80 98 96L130 230z" fill="#f2a93b" opacity="0.07" />
          {eyes && <Eyes x={80} y={92} s={1.25} red delay={1} />}
        </>
      )}
      <g style={{ transformOrigin: "16px 0", transform: open ? "scaleX(0.16) skewY(9deg)" : "none", transition: "transform 1.1s cubic-bezier(.5,0,.3,1) .25s" }}>
        <path d="M16 230V52Q80 4 144 52V230z" fill="url(#nt-door)" />
        <path d="M48 230V33M80 230V25M112 230V33" stroke="#1a110a" strokeWidth="3" />
        <path d="M16 78H70q12 0 12 -9M16 190H70q12 0 12 9" stroke="#0e0c0a" strokeWidth="9" fill="none" strokeLinecap="round" />
        <circle cx="126" cy="138" r="8" fill="none" stroke="#a5834f" strokeWidth="4.5" />
        <circle cx="126" cy="127" r="4" fill="#a5834f" />
        <path d="M34 120q6 14 1 30M96 60q-4 18 3 34M62 150q5 18 0 40" stroke="#00000055" strokeWidth="3" fill="none" />
        {number && (
          <text x="80" y="124" textAnchor="middle" fontSize="42" fontWeight="900" fontFamily="var(--serif)" fill="#c9a263" opacity="0.9">
            {number}
          </text>
        )}
      </g>
    </svg>
  );
}

/** Гапка: лише обрис біля свічки. Посмішка надто широка */
export function Gapka({ size = 44 }: { size?: number }) {
  return (
    <svg viewBox="0 0 220 230" aria-hidden style={{ width: u(size), height: u((size * 230) / 220), overflow: "visible" }}>
      <ellipse cx="112" cy="150" rx="150" ry="120" fill="url(#nt-halo)" opacity="0.5" />
      <path d="M18 230Q24 148 74 132Q48 104 56 66Q70 16 114 14Q162 18 170 68Q174 106 148 132Q198 148 204 230z" fill="#0b0f10" stroke="#3a2c1c" strokeWidth="3" />
      <path d="M56 66Q70 16 114 14Q162 18 170 68Q172 86 166 100Q158 48 113 46Q70 48 62 102Q54 86 56 66z" fill="#7f1b15" />
      <g fill="#c94333">
        <circle cx="84" cy="40" r="5" />
        <circle cx="113" cy="29" r="5" />
        <circle cx="142" cy="40" r="5" />
      </g>
      <path d="M74 84Q113 58 152 84Q156 128 113 138Q70 128 74 84z" fill="#c9a980" />
      <path d="M74 84Q113 58 152 84Q155 100 148 114Q140 82 113 80Q86 82 78 114Q72 100 74 84z" fill="#5d4128" opacity="0.75" />
      <Eyes x={113} y={95} s={1.05} delay={2} />
      <path d="M112 98l-7 14h9" stroke="#5d4128" strokeWidth="3" fill="none" />
      <path d="M84 113Q113 137 142 113Q113 126 84 113z" fill="#2a0f0b" />
      <path d="M92 117.500v3.500M100 120v4M108 121.500v4M117 121.500v4M125 120v4M133 117.500v3.500" stroke="#e9dfc8" strokeWidth="2" />
      <path d="M44 230Q60 176 98 176M184 230Q170 180 130 176" stroke="#5a412b" strokeWidth="3" fill="none" />
    </svg>
  );
}

/** Мара: висока, тонка, волосся до пояса, руки до землі */
export function MaraShape() {
  return (
    <g strokeLinecap="round" strokeLinejoin="round">
      <path d="M-7 -12C-17 -4 -19 16 -17 36M7 -12C17 -4 19 16 17 36" stroke="#6d8079" strokeWidth="5.4" fill="none" />
      <path d="M-7 -12C-17 -4 -19 16 -17 36M7 -12C17 -4 19 16 17 36" stroke="#030505" strokeWidth="3.6" fill="none" />
      <path d="M-17 36l-3.5 8M-17 36l-0.500 9M-17 36l2.500 8M17 36l3.500 8M17 36l0.500 9M17 36l-2.500 8" stroke="#8fa39b" strokeWidth="1.3" />
      <path d="M0 -44C7 -44 9.500 -36 8.500 -27C8 -20 6 -18 7 -14C11 2 8 18 13 47L8 43L5 49L1 43L-3 49L-7 43L-13 47C-8 18 -11 2 -7 -14C-6 -18 -8 -20 -8.500 -27C-9.500 -36 -7 -44 0 -44z" fill="#030505" stroke="#6d8079" strokeWidth="1.1" />
      <path d="M-5.500 -39C-11 -26 -8 -8 -10 6M-3 -42C-7.500 -28 -5 -10 -6 10M5.500 -39C11 -26 8 -8 10 6M3 -42C7.500 -28 5 -10 6 10" stroke="#2c3a36" strokeWidth="1.500" fill="none" />
      <ellipse cx="-3.300" cy="-30" rx="1.900" ry="2.400" fill="#fff" />
      <ellipse cx="3.300" cy="-30" rx="1.900" ry="2.400" fill="#fff" />
      <ellipse cx="0" cy="-22.500" rx="1.500" ry="3.200" fill="#7f1b15" />
    </g>
  );
}

/** Світлиця: зруб, вікно з місяцем, піч. Інколи у вікні хтось є */
export function Hut({ watcher, bare }: { watcher?: boolean; bare?: boolean }) {
  return (
    <>
      <div className="nt-wall" />
      <svg viewBox="0 0 1280 620" preserveAspectRatio="xMidYMax slice" className="absolute inset-0 h-full w-full" aria-hidden>
        <path d="M0 0H1280V34H0z" fill="#0c0f10" />
        <path d="M150 0h30v34h-30zM640 0h30v34h-30zM1090 0h30v34h-30z" fill="#1d1711" />
        {/* Вікно: під час випробувань його не видно, щоб не лізло під гру */}
        {!bare && (
          <g transform="translate(1112 74) scale(0.86)">
            <path d="M-10 -10H170V178H-10z" fill="#251a11" />
            <path d="M0 0H160V168H0z" fill="#0d1a24" />
            <circle cx="112" cy="50" r="27" fill="#e6dcb6" />
            <circle cx="104" cy="44" r="6" fill="#cfc291" />
            <path d="M0 168V132Q40 112 78 130T160 122V168z" fill="#05090c" />
            {watcher && (
              <g>
                <path d="M30 168Q34 92 66 88Q98 92 102 168z" fill="#020303" />
                <Eyes x={66} y={114} s={0.95} delay={3} />
              </g>
            )}
            <path d="M80 0V168M0 84H160" stroke="#251a11" strokeWidth="9" />
            <path d="M-10 -10Q30 60 -10 178zM170 -10Q130 60 170 178z" fill="#5c1c17" opacity="0.8" />
          </g>
        )}
        {/* Рушник і трави */}
        <g transform="translate(120 34)" stroke="#33443d" strokeWidth="4" fill="none" strokeLinecap="round">
          <path d="M0 0V44M0 44l-14 40M0 44l-5 48M0 44l6 46M0 44l15 38" />
          <path d="M66 0V30M66 30l-12 36M66 30v42M66 30l12 36" stroke="#4a3a28" />
        </g>
        <path d="M0 560H1280V620H0z" fill="#080a0a" />
      </svg>
      <div className="nt-glow" />
      <div className="nt-vignette" />
    </>
  );
}

const ICON = { fill: "none", stroke: "currentColor", strokeWidth: 3.2, strokeLinecap: "round", strokeLinejoin: "round" } as const;

/** Схованки: кожна — маленький малюнок */
const HIDEOUT_ART: ReactNode[] = [
  <g key="stove" {...ICON}><path d="M10 86V30h52v14h28v42z" /><path d="M22 86V66q14 -16 28 0v20" /><path d="M30 80q6 -12 12 0" stroke="#f2a93b" /><path d="M22 30V12h18v18" /></g>,
  <g key="chest" {...ICON}><path d="M12 48q0 -22 22 -22h34q22 0 22 22v36H12z" /><path d="M12 52h78M46 46h10v14H46z" /></g>,
  <g key="bed" {...ICON}><path d="M8 84V28M94 84V44M8 60h86M8 46q14 -10 30 0" /><path d="M20 74h62" strokeDasharray="3 9" /></g>,
  <g key="curtain" {...ICON}><path d="M8 16h86" /><path d="M16 16q-4 36 0 70h34q-10 -34 2 -70M86 16q4 36 0 70H60q8 -34 -4 -70" /></g>,
  <g key="attic" {...ICON}><path d="M8 58L51 14l43 44" /><path d="M36 86V46h30v40M36 58h30M36 72h30" /></g>,
  <g key="cellar" {...ICON}><path d="M10 40h82L80 84H22z" /><path d="M36 52l30 0M34 66h34" /><circle cx="51" cy="28" r="6" /></g>,
];

export function Hideout({ i, size = 12 }: { i: number; size?: number }) {
  return (
    <svg viewBox="0 0 102 98" aria-hidden style={{ width: u(size), height: u(size * 0.96) }}>
      {HIDEOUT_ART[i]}
    </svg>
  );
}

export function Cat({ style }: { style?: CSSProperties }) {
  return (
    <svg viewBox="0 0 60 60" aria-hidden style={style}>
      <path d="M12 56Q8 34 18 27L15 9L26 18Q31 16 36 18L47 9L44 27Q53 36 48 56q8 0 8 -12" fill="#050606" stroke="#2f3b38" strokeWidth="1.6" />
      <path d="M20 29q4 -5 8 0q-4 4 -8 0zM34 29q4 -5 8 0q-4 4 -8 0z" fill="#d9e86a" />
    </svg>
  );
}

/** Знаки варіантів: ті самі на ТВ і телефоні (у темряві на телефоні лише вони) */
export function Rune({ i, size = 6, dark }: { i: number; size?: number; dark?: boolean }) {
  const shapes = [
    <path key="0" d="M20 5L36 34H4z" />,
    <path key="1" d="M20 3L36 20L20 37L4 20z" />,
    <circle key="2" cx="20" cy="20" r="15" />,
    <path key="3" d="M6 6h28v28H6z" />,
  ];
  return (
    <svg viewBox="0 0 40 40" aria-hidden style={{ width: u(size), height: u(size), flexShrink: 0 }} fill={dark ? "#1d1206" : ["#e0563a", "#f2a93b", "#8fb7a8", "#e9dfc8"][i]}>
      {shapes[i]}
    </svg>
  );
}
