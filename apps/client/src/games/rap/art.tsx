/** Намальовані речі «Енімема»: мікрофон, кепка, стіна клубу, колонки, натовп */
import type { ReactNode } from "react";

const st = { stroke: "#120c1f", strokeWidth: 5, strokeLinejoin: "round", strokeLinecap: "round" } as const;

function Icon({ children, className = "", box = "0 0 100 100" }: { children: ReactNode; className?: string; box?: string }) {
  return (
    <svg viewBox={box} className={className} aria-hidden>
      <g {...st}>{children}</g>
    </svg>
  );
}

export const Mic = ({ className }: { className?: string }) => (
  <Icon className={className}>
    <path d="M44 56L16 88q-5 5 0 8t8-1l32-28z" fill="#3a3352" />
    <circle cx="66" cy="34" r="25" fill="#d9d5e8" />
    <path d="M46 50q-9-14 2-30M58 58q-20-16-2-46M74 56q-22-20-2-46M87 46Q68 30 84 17" fill="none" strokeWidth={3} />
    <path d="M42 47l14 13" strokeWidth={9} stroke="#ffc53d" />
  </Icon>
);

export const Cap = ({ className, color = "#ff4d6d" }: { className?: string; color?: string }) => (
  <Icon className={className} box="0 0 120 70">
    <path d="M14 50Q12 10 54 8q40 0 42 40z" fill={color} />
    <path d="M54 8v40M54 8q-20 8-22 40M54 8q20 8 24 40" fill="none" strokeWidth={3} />
    <path d="M12 52q42-14 86-4 18 5 18 11 0 5-12 4-44-8-90-1-6-3-2-10z" fill="#2a2440" />
    <circle cx="54" cy="8" r="4" fill="#2a2440" />
  </Icon>
);

export const Pen = ({ className }: { className?: string }) => (
  <Icon className={className}>
    <path d="M12 88l8-26L70 12q6-5 13 1l5 5q6 7 0 13L38 80z" fill="#ffc53d" />
    <path d="M20 62l18 18M62 20l18 18M12 88l12-4-8-8z" fill="none" />
  </Icon>
);

export const Fist = ({ className }: { className?: string }) => (
  <Icon className={className}>
    <path d="M26 34q0-10 9-10t9 8q0-12 10-12t10 12q1-9 10-8t9 11v26q0 27-27 27-30 0-30-28v-8q0-9 8-10z" fill="#ffd9b8" />
    <path d="M44 32v16M64 32v16M26 34v16q18 4 30 2 8 0 8 8t-10 8H38" fill="none" />
    <path d="M36 86h42v10H36z" fill="#ff4d6d" />
  </Icon>
);

export const Vinyl = ({ className }: { className?: string }) => (
  <Icon className={className}>
    <circle cx="50" cy="50" r="44" fill="#241d38" />
    <circle cx="50" cy="50" r="33" fill="none" stroke="#4b4168" strokeWidth={2} />
    <circle cx="50" cy="50" r="25" fill="none" stroke="#4b4168" strokeWidth={2} />
    <circle cx="50" cy="50" r="16" fill="#ff4d6d" />
    <circle cx="50" cy="50" r="3" fill="#fff" />
    <path d="M24 32q8-13 22-15" fill="none" stroke="#8b80b0" />
  </Icon>
);

export const Circle = ({ className }: { className?: string }) => (
  <Icon className={className}>
    <ellipse cx="50" cy="62" rx="42" ry="22" fill="none" stroke="#ffc53d" strokeDasharray="9 9" />
    {[
      [50, 26, "#ff4d6d"],
      [16, 48, "#43d9c8"],
      [84, 48, "#b18cff"],
      [30, 74, "#ffc53d"],
      [70, 74, "#6cb6ff"],
    ].map(([x, y, c], i) => (
      <g key={i}>
        <path d={`M${+x - 11} ${+y + 18}q0-14 11-14t11 14z`} fill={c as string} />
        <circle cx={x} cy={y} r="8" fill="#ffe3c7" />
      </g>
    ))}
  </Icon>
);

/** Корона переможця */
export const Crown = ({ className }: { className?: string }) => (
  <Icon className={className} box="0 0 100 74">
    <path d="M12 62L6 18l24 18L50 6l20 30 24-18-6 44z" fill="#ffc53d" />
    <path d="M14 62h72v8H14z" fill="#ff9c3a" />
  </Icon>
);

const Speaker = ({ x, flip = false }: { x: number; flip?: boolean }) => (
  <g transform={`translate(${x} 0)${flip ? " scale(-1 1)" : ""}`}>
    <path d="M0 330V120h112l12 10v200z" fill="#2b2342" />
    <path d="M112 120l12 10v200h-12z" fill="#1b152d" />
    {[
      [56, 170, 32],
      [56, 264, 46],
    ].map(([cx, cy, r]) => (
      <g key={cy} className="mc-cone" style={{ transformOrigin: `${cx}px ${cy}px` }}>
        <circle cx={cx} cy={cy} r={r} fill="#120c1f" />
        <circle cx={cx} cy={cy} r={r * 0.72} fill="#4a3f6e" />
        <circle cx={cx} cy={cy} r={r * 0.3} fill="#ffc53d" />
      </g>
    ))}
  </g>
);

/** Цегла: рядки зі зсувом, кілька світліших цеглин */
const BRICKS = Array.from({ length: 9 }, (_, r) => Array.from({ length: 15 }, (_, c) => ({ x: c * 74 - (r % 2) * 37, y: r * 34, on: (r * 7 + c * 5) % 11 === 0 }))).flat();

/** Стіна клубу з колонками */
export function Club() {
  return (
    <svg viewBox="0 0 1024 552" preserveAspectRatio="xMidYMax slice" className="mc-bg" aria-hidden>
      <rect width="1024" height="552" fill="#2a1f3f" />
      <g>
        {BRICKS.map((b, i) => (
          <rect key={i} x={b.x} y={b.y} width="70" height="30" rx="3" fill={b.on ? "#43325f" : "#35284f"} />
        ))}
      </g>
      <path d="M0 306h1024v246H0z" fill="#1a1329" />
      <path d="M0 330h1024" stroke="#0e0918" strokeWidth="6" />
      {Array.from({ length: 9 }, (_, i) => (
        <path key={i} d={`M${512 + (i - 4) * 120} 330L${512 + (i - 4) * 300} 552`} stroke="#241b38" strokeWidth="4" />
      ))}
      <g className="mc-beams">
        <path d="M250 -20L60 420h300z" fill="#ff4d8d" />
        <path d="M774 -20L664 420h300z" fill="#43d9c8" />
        <path d="M512 -30L330 430h364z" fill="#ffd86b" />
      </g>
      <g {...st}>
        <Speaker x={18} />
        <Speaker x={1006} flip />
      </g>
    </svg>
  );
}

/** Гірлянда під стелею: що краще зал тримає ритм, то більше ламп горить. lights — частка, 0…1 */
export function Garland({ lights }: { lights: number }) {
  return (
    <svg viewBox="0 0 1024 60" preserveAspectRatio="xMidYMin slice" className="mc-garland" aria-hidden>
      <path d="M0 14Q128 52 256 20t256 0 256 0 256-6" fill="none" stroke="#0e0918" strokeWidth="4" />
      {Array.from({ length: 21 }, (_, i) => {
        const x = 22 + i * 49;
        const y = 34 + Math.sin(i * 1.25) * 9;
        const on = i / 21 < lights;
        return <circle key={i} cx={x} cy={y} r="9" fill={on ? ["#ffc53d", "#ff4d8d", "#43d9c8"][i % 3] : "#40355c"} stroke="#0e0918" strokeWidth="3" className={on ? "mc-lamp" : undefined} />;
      })}
    </svg>
  );
}

/** Силуети зали перед сценою; руки вгору, коли зал тримає ритм */
export function Crowd({ level }: { level: number }) {
  return (
    <svg viewBox="0 0 1024 110" preserveAspectRatio="xMidYMax slice" className="mc-crowd" aria-hidden>
      {Array.from({ length: 19 }, (_, i) => {
        const x = 14 + i * 56;
        const h = 44 + ((i * 29) % 17);
        const up = ((i * 37) % 100) / 100 < level;
        return (
          <g key={i} className="mc-fan" style={{ "--d": (i % 3) * 0.4 } as React.CSSProperties}>
            {up && <path d={`M${x - 20} 112L${x - 27} ${h - 8}M${x + 20} 112L${x + 28} ${h - 14}`} stroke="#0b0714" strokeWidth="11" strokeLinecap="round" />}
            <circle cx={x} cy={h + 14} r="17" fill="#0b0714" />
            <path d={`M${x - 29} 120q0-52 29-52t29 52z`} fill="#0b0714" />
          </g>
        );
      })}
    </svg>
  );
}
