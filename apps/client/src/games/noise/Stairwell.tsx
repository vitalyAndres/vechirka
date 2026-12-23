import { memo, type ReactNode } from "react";

/** Під'їзд: побілка, зелена панель, плитка, щиток і лампа, що блимає разом зі звуком */
export const Stairwell = memo(function Stairwell() {
  return (
    <svg viewBox="0 0 1180 520" preserveAspectRatio="xMidYMid slice" className="nz-back" aria-hidden>
      <defs>
        <radialGradient id="nz-lamp" cx="0.5" cy="0" r="1">
          <stop offset="0" stopColor="#fff2c4" stopOpacity="0.95" />
          <stop offset="1" stopColor="#fff2c4" stopOpacity="0" />
        </radialGradient>
        <pattern id="nz-tile" width="74" height="26" patternUnits="userSpaceOnUse">
          <path d="M0 0h74v26H0z" fill="#8c5a44" />
          <path d="M0 0h37v13H0zM37 13h37v13H37z" fill="#a56f55" />
        </pattern>
      </defs>
      <path d="M0 0h1180v520H0z" fill="#d9d8c6" />
      <path d="M0 236h1180v232H0z" fill="#4c7a68" />
      <path d="M0 232h1180v7H0z" fill="#2f5447" />
      {/* Побілка лущиться, панель пам'ятає всіх мешканців */}
      <path d="M1010 0l26 30-14 22 30 26-8 30M1052 78l34 12" fill="none" stroke="#b9b7a0" strokeWidth="4" strokeLinecap="round" />
      <path d="M1092 300q16-10 24 4t14 2l-4 22q-18 10-32-2z" fill="#d9d8c6" stroke="#2f5447" strokeWidth="3" />
      <path d="M0 468h1180v52H0z" fill="url(#nz-tile)" />
      <path d="M0 466h1180v6H0z" fill="#5d3a2c" />
      <ellipse className="nz-glow" cx="346" cy="0" rx="560" ry="330" fill="url(#nz-lamp)" />
      <path d="M346 0v20" stroke="#3a3a34" strokeWidth="6" />
      <path d="M316 34q0-18 30-18t30 18z" fill="#3a3a34" />
      <circle cx="346" cy="36" r="11" fill="#fff6d4" />
      {/* Труба й кабель, які ніхто не ховав */}
      <path d="M1140 0v468" stroke="#8a8a78" strokeWidth="16" />
      <path d="M1130 90h20M1130 330h20" stroke="#5f5f52" strokeWidth="8" />
    </svg>
  );
});

/** Двері в дерматині. На розкритті відчиняються, а за ними світло й ті, хто все це видавав */
export function Door({ n, open, loud, children }: { n: number; open: boolean; loud: boolean; children?: ReactNode }) {
  const buttons: [number, number][] = [];
  for (let r = 0; r < 8; r++) for (let c = 0; c < (r % 2 ? 3 : 4); c++) buttons.push([42 + c * 52 + (r % 2 ? 26 : 0), 62 + r * 44]);
  return (
    <div className="nz-door" data-open={open} data-loud={loud}>
      <div className="nz-room">{children}</div>
      <div className="nz-leaf">
        <svg viewBox="0 0 240 420" aria-hidden>
          <path d="M3 3h234v414H3z" fill="#5a2b2a" stroke="#1f1614" strokeWidth="6" />
          <g stroke="#3c1a1a" strokeWidth="4">
            {buttons.map(([x, y], i) => (
              <path key={i} d={`M${x} ${y}l26 44M${x} ${y}l-26 44`} />
            ))}
          </g>
          {buttons.map(([x, y], i) => (
            <circle key={i} cx={x} cy={y} r="5.5" fill="#d9a441" stroke="#1f1614" strokeWidth="2.5" />
          ))}
          <path d="M3 3h234v26H3zM3 391h234v26H3z" fill="#472020" stroke="#1f1614" strokeWidth="6" />
          <circle cx="120" cy="150" r="13" fill="#c9c4b0" stroke="#1f1614" strokeWidth="5" />
          <circle className="nz-eye" cx="120" cy="150" r="5" fill="#1f1614" />
          <path d="M196 222h26v52h-26z" fill="#c9c4b0" stroke="#1f1614" strokeWidth="5" />
          <path d="M209 236h-34" stroke="#1f1614" strokeWidth="13" strokeLinecap="round" />
          <path d="M209 236h-33" stroke="#e6e1cc" strokeWidth="6" strokeLinecap="round" />
          <path d="M209 254v9" stroke="#1f1614" strokeWidth="5" />
        </svg>
        <span className="nz-num">{n}</span>
      </div>
      <div className="nz-slit" />
      <svg viewBox="0 0 120 420" className="nz-waves" aria-hidden>
        {[0, 1, 2].map((i) => (
          <path key={i} d={`M${12 + i * 34} ${150 - i * 34}q${26 + i * 8} ${60 + i * 34} 0 ${120 + i * 68}`} style={{ animationDelay: `${i * 0.12}s` }} />
        ))}
      </svg>
    </div>
  );
}

/** Старий електролічильник, тільки рахує не кіловати */
export function Meter({ value }: { value: number | null }) {
  const digits = String(value ?? 0).padStart(3, "0");
  return (
    <div className="nz-meter" data-testid="noise-meter" title="Зіпсованість залу">
      <span className="nz-meter-cap">Зіпсованість</span>
      <span className="nz-meter-num">
        {[...digits].map((d, i) => (
          <i key={i}>{d}</i>
        ))}
        <b>%</b>
      </span>
      <span className="nz-disc" style={{ animationDuration: `${Math.max(0.5, 6 - (value ?? 0) / 18)}s` }} />
    </div>
  );
}

/** Склянка, приставлена до стіни */
export const Glass = () => (
  <svg viewBox="0 0 40 34" className="nz-glass" aria-hidden>
    <path d="M4 3h5l26 5v18l-26 5H4z" fill="#dff1f0cc" stroke="#1f1614" strokeWidth="3.5" strokeLinejoin="round" />
    <path d="M12 9l15 3" stroke="#fff" strokeWidth="3" strokeLinecap="round" />
  </svg>
);
