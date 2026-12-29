/** Слайди «Паверпоінтера»: десять жахливих шаблонів. Усі розміри — у частках ширини (cqw), тож той самий слайд живе на ТВ і на телефоні */
import { useState, type CSSProperties, type ReactNode } from "react";
import { ppPictureUrl, type PPChart, type PPLook, type PPPicture, type PPSlide } from "@vechirka/shared";
import { serverUrl } from "../../lib/colyseus";
import "./powerpointer.css";

interface Look {
  /** Папір і напис; hot — акцент */
  bg: string;
  fg: string;
  hot: string;
  font: string;
  weight: number;
  /** Фарби діаграм */
  pal: [string, string, string, string, string];
  /** Обведення в діаграмах */
  pen: string;
  small: string;
  art: ReactNode;
}

const star = (x: number, y: number, r: number) => <path d={`M${x} ${y - r}l${r * 0.3} ${r * 0.7} ${r * 0.7} ${r * 0.3}-${r * 0.7} ${r * 0.3}-${r * 0.3} ${r * 0.7}-${r * 0.3}-${r * 0.7}-${r * 0.7}-${r * 0.3} ${r * 0.7}-${r * 0.3}z`} />;
const heart = (x: number, y: number, s: number, fill: string) => <path d={`M${x} ${y}c${-s * 1.5} ${-s} ${-s} ${-s * 2.2} 0 ${-s * 1.2}c${s} ${-s} ${s * 1.5} ${s * 0.2} 0 ${s * 1.2}z`} fill={fill} />;
const leaf = (x: number, y: number, r: number, s: number, fill: string) => (
  <g transform={`translate(${x} ${y}) rotate(${r}) scale(${s})`}>
    <path d="M0 0C6-14 26-16 36-4C24 8 8 8 0 0Z" fill={fill} stroke="#1f4d2b" strokeWidth="0.8" />
    <path d="M0 0C12-4 22-5 33-4" fill="none" stroke="#1f4d2b" strokeWidth="0.7" />
  </g>
);

export const LOOKS: Record<PPLook, Look> = {
  // Синій градієнт, жовтий «вордарт»: той самий шаблон із шкільної інформатики
  office: {
    bg: "linear-gradient(#0a1a6b, #2c62d6 78%, #7fb0ff)",
    fg: "#ffffff",
    hot: "#ffe14a",
    font: "'Rubik Variable', sans-serif",
    weight: 900,
    pal: ["#ffe14a", "#ff5a4e", "#43d17a", "#5ad1ff", "#ff9ad5"],
    pen: "#0a1a6b",
    small: "#eef4ff",
    art: (
      <>
        <path d="M-5 78Q40 60 85 76T170 66V95H-5Z" fill="#ffffff" opacity="0.13" />
        <path d="M-5 84Q50 70 95 82T170 76V95H-5Z" fill="#ffffff" opacity="0.18" />
        <g fill="#ffe14a">{star(148, 12, 6)}</g>
        <g fill="#ff5a4e">{star(138, 7, 3)}</g>
      </>
    ),
  },
  // Зошит у клітинку, синя ручка, червона оцінка
  school: {
    bg: "linear-gradient(90deg, #0000 13cqw, #e2574c 13cqw 13.3cqw, #0000 13.3cqw), repeating-linear-gradient(#0000 0 3cqw, #a9c8e6 3cqw 3.14cqw), repeating-linear-gradient(90deg, #0000 0 3cqw, #a9c8e6 3cqw 3.14cqw), #fdfbf1",
    fg: "#1b3f9c",
    hot: "#c9281f",
    font: "'Caveat Variable', cursive",
    weight: 700,
    pal: ["#1b3f9c", "#c9281f", "#2f8a4b", "#e39a1c", "#6f7b8a"],
    pen: "#1b3f9c",
    small: "#4b5f8e",
    art: (
      <g fill="none" stroke="#c9281f" strokeWidth="1.1" strokeLinecap="round">
        <path d="M143 9q8-3 8 3t-8 4q10 0 8 6t-10 2" />
        <path d="M138 28q10 3 17-1" />
        <path d="M6 14l3 4 6-9M7 74q4-5 7 0t5-2" />
      </g>
    ),
  },
  eco: {
    bg: "#e4f2cf",
    fg: "#1f4d2b",
    hot: "#c4541b",
    font: "'Nunito Variable', sans-serif",
    weight: 900,
    pal: ["#4f9d4a", "#e3a02a", "#8fc9d9", "#c4541b", "#9b7a4c"],
    pen: "#1f4d2b",
    small: "#46704b",
    art: (
      <>
        <path d="M-5 80C30 70 60 86 90 80S140 72 170 80V95H-5Z" fill="#a9d186" />
        {leaf(-6, 14, -14, 1, "#7cbf5e")}
        {leaf(-6, 20, 24, 0.8, "#4f9d4a")}
        <g className="pw-gem">
          {leaf(166, 60, 190, 0.9, "#7cbf5e")}
          {leaf(166, 66, 208, 0.75, "#4f9d4a")}
        </g>
        {leaf(150, -2, 100, 0.7, "#a9d186")}
      </>
    ),
  },
  wedding: {
    bg: "radial-gradient(circle at 50% 40%, #fffaf3, #fbdfe2)",
    fg: "#7c1f3d",
    hot: "#b5852a",
    font: "'Playfair Display Variable', serif",
    weight: 800,
    pal: ["#d9728a", "#e9c46a", "#8db6a5", "#b5475f", "#f3b9a6"],
    pen: "#7c1f3d",
    small: "#9a5068",
    art: (
      <>
        <rect x="4" y="4" width="152" height="82" rx="3" fill="none" stroke="#d3a64c" strokeWidth="0.7" />
        <rect x="5.6" y="5.6" width="148.8" height="78.8" rx="2" fill="none" stroke="#d3a64c" strokeWidth="0.35" />
        {[[4, 4], [156, 4], [4, 86], [156, 86]].map(([x, y]) => (
          <g key={`${x}${y}`}>
            <circle cx={x} cy={y} r="6" fill="#d9728a" />
            <circle cx={x} cy={y} r="3.8" fill="#f3b9a6" />
            <circle cx={x} cy={y} r="1.7" fill="#7c1f3d" />
          </g>
        ))}
        <g className="pw-gem" fill="none" stroke="#d3a64c" strokeWidth="1.5">
          <circle cx="77" cy="11" r="4.4" />
          <circle cx="83" cy="11" r="4.4" />
        </g>
        {heart(16, 74, 3, "#d9728a")}
        {heart(144, 18, 3, "#d9728a")}
      </>
    ),
  },
  // Білизна, жирний шрифт і самотня крапка за мільйон
  startup: {
    bg: "#ffffff",
    fg: "#0e0e0e",
    hot: "#ff4b1f",
    font: "'Inter Variable', sans-serif",
    weight: 900,
    pal: ["#0e0e0e", "#ff4b1f", "#c9c9c9", "#6d6d6d", "#ffc7b8"],
    pen: "#0e0e0e",
    small: "#7a7a7a",
    art: (
      <circle cx="154" cy="8" r="17" fill="#ff4b1f" />
    ),
  },
  factory: {
    bg: "#d9c39a",
    fg: "#33261a",
    hot: "#a8281c",
    font: "'Russo One', sans-serif",
    weight: 400,
    pal: ["#a8281c", "#3f6b78", "#d98a1f", "#6b5a45", "#8a9a57"],
    pen: "#33261a",
    small: "#6b5333",
    art: (
      <>
        <path d="M0 0H160V4H0Z" fill="#33261a" />
        {Array.from({ length: 21 }, (_, i) => (
          <path key={i} d={`M${i * 8 - 4} 4l4-4h4l-4 4z`} fill="#e3a72c" />
        ))}
        <g className="pw-low" transform="translate(157 84) scale(0.9)" fill="#c8ad7c" stroke="#a98e62" strokeWidth="1">
          {Array.from({ length: 10 }, (_, i) => (
            <rect key={i} x="-2.6" y="-21" width="5.2" height="8" transform={`rotate(${i * 36})`} />
          ))}
          <circle r="15" />
          <circle r="5" fill="#d9c39a" />
        </g>
        <g className="pw-gem" transform="translate(18 74) rotate(-14)" fill="none" stroke="#a8281c" opacity="0.65">
          <circle r="9" strokeWidth="1.1" />
          <circle r="6.6" strokeWidth="0.6" />
          <text textAnchor="middle" y="1.2" fontSize="3.6" fontWeight="900" fill="#a8281c" stroke="none">
            ВТК
          </text>
        </g>
      </>
    ),
  },
  kids: {
    bg: "linear-gradient(#aee3ff, #e8f8ff 70%)",
    fg: "#d2322a",
    hot: "#1f7d3a",
    font: "'Nunito Variable', sans-serif",
    weight: 900,
    pal: ["#ff6b5e", "#ffc52e", "#4fc06a", "#4aa8ff", "#ff9bd0"],
    pen: "#2a3558",
    small: "#3a5d86",
    art: (
      <>
        <g className="pw-low" fill="none" strokeWidth="3" opacity="0.8">
          {["#ff6b5e", "#ffc52e", "#4fc06a", "#4aa8ff"].map((c, i) => (
            <circle key={c} cx="152" cy="92" r={34 - i * 3} stroke={c} />
          ))}
        </g>
        <path d="M-5 82Q40 70 90 82T165 80V95H-5Z" fill="#7fcf6b" />
        <g>
          {Array.from({ length: 10 }, (_, i) => (
            <path key={i} d="M12-1l-1.8-8h3.6z" transform={`rotate(${i * 36} 12 11)`} fill="#ffc52e" />
          ))}
          <circle cx="12" cy="11" r="8" fill="#ffd95a" stroke="#e59a12" strokeWidth="0.7" />
          <path d="M9 9.4v1.4M15 9.4v1.4M8.4 13q3.6 3.4 7.2 0" stroke="#7a4a00" fill="none" strokeWidth="0.9" strokeLinecap="round" />
        </g>
        <path className="pw-low" d="M128 15q-1-6 5-6 2-5 7-3 5-3 7 3 6 0 4 6z" fill="#fff" stroke="#8cc4e6" strokeWidth="0.6" />
        <g>
          {[18, 30, 60].map((x, i) => (
            <g key={x} transform={`translate(${x} ${82 + (i % 2) * 2})`}>
              <path d="M0 0v6" stroke="#2f8a3c" strokeWidth="0.9" />
              {[0, 72, 144, 216, 288].map((a) => (
                <circle key={a} cx="0" cy="-2.2" r="1.5" transform={`rotate(${a})`} fill={["#ff6b5e", "#ff9bd0", "#fff"][i]} />
              ))}
              <circle r="1.2" fill="#ffc52e" />
            </g>
          ))}
        </g>
      </>
    ),
  },
  space: {
    bg: "#0d1b2e",
    fg: "#f2f7ff",
    hot: "#ffb53d",
    font: "'Unbounded Variable', sans-serif",
    weight: 800,
    pal: ["#ffb53d", "#58c6d6", "#ef6a4c", "#dfe7f2", "#7c9a5a"],
    pen: "#0d1b2e",
    small: "#9db4d1",
    art: (
      <>
        {Array.from({ length: 34 }, (_, i) => (
          <circle key={i} cx={(i * 47) % 160} cy={(i * 29) % 90} r={i % 5 ? 0.35 : 0.7} fill="#f2f7ff" />
        ))}
        <g className="pw-low" transform="translate(142 74) rotate(-18)">
          <circle r="15" fill="#d9804a" />
          <path d="M-14.4-4Q0 2 14.4-4M-13 7Q0 12 13 7" stroke="#b3602f" strokeWidth="2.4" fill="none" />
          <ellipse rx="25" ry="5" fill="none" stroke="#f0cf9a" strokeWidth="1.8" />
          <path d="M-15 0A15 15 0 0 1 15 0" fill="#d9804a" />
        </g>
        <g transform="translate(14 14) rotate(38)" stroke="#0d1b2e" strokeWidth="0.6">
          <path d="M0-9C5-5 5 4 3 8H-3C-5 4-5-5 0-9Z" fill="#f2f7ff" />
          <path d="M3 3l4 6-4-1zM-3 3l-4 6 4-1z" fill="#ef6a4c" />
          <circle cy="-1" r="1.9" fill="#58c6d6" />
          <path d="M-2 8.5L0 15 2 8.5z" fill="#ffb53d" />
        </g>
      </>
    ),
  },
  // Крейдяна дошка меню, скатертина в клітинку
  canteen: {
    bg: "#23433a",
    fg: "#fbf6e6",
    hot: "#ffd166",
    font: "'Caveat Variable', cursive",
    weight: 700,
    pal: ["#ffd166", "#f08a6c", "#a8dba0", "#9fd0e8", "#fbf6e6"],
    pen: "#23433a",
    small: "#c3d8c9",
    art: (
      <>
        {Array.from({ length: 40 }, (_, i) => (
          <g key={i}>
            <rect x={i * 4} y={i % 2 ? 0 : 3} width="4" height="3" fill="#d8443a" />
            <rect x={i * 4} y={i % 2 ? 3 : 0} width="4" height="3" fill="#fbf6e6" />
          </g>
        ))}
        <g className="pw-low" fill="none" stroke="#fbf6e6" strokeWidth="0.9" strokeLinecap="round" opacity="0.85">
          <path d="M130 72h22q-1 10-11 10t-11-10zM126 84h30M136 67q-2-3 0-5t0-5M142 67q-2-3 0-5t0-5M148 67q-2-3 0-5" />
          <path d="M9 66v6q0 3 2.5 3T14 72v-6M11.5 66v18M22 66q-3 6 0 10v8" />
        </g>
      </>
    ),
  },
  lux: {
    bg: "#141216",
    fg: "#f3dfae",
    hot: "#d9aa4b",
    font: "'Yeseva One', serif",
    weight: 400,
    pal: ["#d9aa4b", "#f3dfae", "#8c6a2c", "#7d8a86", "#b84b3f"],
    pen: "#141216",
    small: "#b09a69",
    art: (
      <>
        <g fill="none" stroke="#3b363f" strokeWidth="0.5">
          <path d="M-5 30Q30 22 44 40T96 44 132 20 168 26M20-5Q34 14 28 30T60 66 62 95M110-5Q100 20 118 36T126 70 150 95" />
        </g>
        <rect x="4" y="4" width="152" height="82" fill="none" stroke="#d9aa4b" strokeWidth="0.8" />
        <path d="M4 14L14 4M4 18L18 4M156 14L146 4M156 18L142 4M4 76L14 86M4 72L18 86M156 76L146 86M156 72L142 86" stroke="#d9aa4b" strokeWidth="0.6" />
        <path d="M80 9l3-4 2.5 0 3 4-5.5 5.5zM74.5 9h11" fill="none" stroke="#f3dfae" strokeWidth="0.6" transform="translate(-1.5 0)" className="pw-gem" />
      </>
    ),
  },
};

/** Фото слайда. Поки вантажиться — порожня рамка; підпис автора й ліцензії обов'язковий */
export function Photo({ picture, credit = true, contain = true, className = "" }: { picture: PPPicture; credit?: boolean; contain?: boolean; className?: string }) {
  const [state, setState] = useState<"loading" | "ok" | "error">("loading");
  const src = `${serverUrl()}${ppPictureUrl(picture)}`;
  return (
    <div className={`relative h-full w-full overflow-hidden bg-black/10 ${className}`}>
      {/* Тло — та сама картинка, розмита: без сірих смуг, коли пропорції не збігаються */}
      {state === "ok" && contain && <img src={src} alt="" aria-hidden className="absolute inset-0 h-full w-full scale-110 object-cover opacity-70 blur-xl" />}
      {state === "error" && <div className="absolute inset-0 grid place-items-center font-bold">фото втекло</div>}
      <img
        src={src}
        alt={picture.title}
        draggable={false}
        onLoad={() => setState("ok")}
        onError={() => setState("error")}
        className={`relative h-full w-full transition-opacity duration-200 ${contain ? "object-contain" : "object-cover"} ${state === "ok" ? "" : "opacity-0"}`}
      />
      {credit && picture.credit && <div className="pw-credit">{picture.credit}</div>}
    </div>
  );
}

/** Розбити підпис на рядки не довші за max */
function wrap(t: string, max: number, lines = 3): string[] {
  const out: string[] = [];
  for (const w of t.split(" ")) {
    const last = out.at(-1);
    if (last !== undefined && (last + " " + w).length <= max) out[out.length - 1] = `${last} ${w}`;
    else out.push(w);
  }
  return out.length <= lines ? out : [...out.slice(0, lines - 1), out.slice(lines - 1).join(" ").slice(0, max - 1) + "…"];
}

function Label({ x, y, t, max, size: base, k, fill, anchor = "middle", lines }: { x: number; y: number; t: string; max: number; size: number; k: number; fill: string; anchor?: "start" | "middle" | "end"; lines?: number }) {
  const size = base * k;
  const l = wrap(t, max, lines);
  const long = Math.max(...l.map((s) => s.length));
  const s = long > max ? (size * max) / long : size;
  return (
    <text x={x} y={y - ((l.length - 1) * s * 1.05) / 2 + s * 0.35} textAnchor={anchor} fontSize={s} fill={fill}>
      {l.map((s2, i) => (
        <tspan key={i} x={x} dy={i ? s * 1.05 : 0}>
          {s2}
        </tspan>
      ))}
    </text>
  );
}

/** Рукописний шрифт дрібніший за решту, «космічний» — ширший */
const FONT_K = (font: string) => (font.startsWith("'Caveat") ? 1.28 : font.startsWith("'Unbounded") ? 0.8 : 1);

/** Діаграма: полотно 150×62 */
export function Chart({ chart, look }: { chart: PPChart; look: PPLook }) {
  const L = LOOKS[look];
  const { parts, type } = chart;
  const k = FONT_K(L.font) * (look === "space" ? 0.88 : 1);
  const s = { stroke: L.pen === L.bg ? L.fg : L.pen, strokeWidth: 0.7, strokeLinejoin: "round" as const };
  let art: ReactNode = null;
  if (type === "pie") {
    let a = -Math.PI / 2;
    art = (
      <>
        {parts.map((p, i) => {
          const b = a + (p.v / 100) * Math.PI * 2;
          const mid = (a + b) / 2;
          const at = (ang: number, r: number) => `${(43 + Math.cos(ang) * r).toFixed(2)} ${(31 + Math.sin(ang) * r).toFixed(2)}`;
          const d = `M43 31L${at(a, 28)}A28 28 0 ${b - a > Math.PI ? 1 : 0} 1 ${at(b, 28)}Z`;
          a = b;
          const [ox, oy] = i === 0 ? [Math.cos(mid) * 2, Math.sin(mid) * 2] : [0, 0];
          return <path key={i} className="pw-grow" style={{ animationDelay: `${0.15 + i * 0.12}s` }} d={d} fill={L.pal[i]} transform={`translate(${ox} ${oy})`} {...s} />;
        })}
        {parts.map((p, i) => (
          <g key={i} transform={`translate(84 ${31 + (i - (parts.length - 1) / 2) * 13})`}>
            <rect x="0" y="-4" width="8" height="8" rx="1" fill={L.pal[i]} {...s} />
            <Label k={k} x={12} y={0} t={`${p.v}%\u00a0·\u00a0${p.t}`} max={18} size={k > 1 ? 4.7 : 5.4} fill={L.fg} anchor="start" lines={2} />
          </g>
        ))}
      </>
    );
  } else if (type === "bars") {
    const w = 136 / parts.length;
    const top = Math.max(...parts.map((p) => p.v));
    art = (
      <>
        <path d="M6 1V46H146" fill="none" stroke={L.fg} strokeWidth="0.8" />
        {parts.map((p, i) => {
          const h = (p.v / top) * 38;
          return (
            <g key={i}>
              <rect className="pw-bar" style={{ animationDelay: `${0.15 + i * 0.14}s` }} x={10 + i * w + w * 0.14} y={46 - h} width={w * 0.62} height={h} fill={L.pal[i]} {...s} />
              <text x={10 + i * w + w * 0.45} y={46 - h - 1.6} textAnchor="middle" fontSize="5" fill={L.fg}>
                {p.v}
              </text>
              <Label k={k} x={10 + i * w + w * 0.45} y={54} t={p.t} max={Math.floor(w / 2.5)} size={4.6} fill={L.fg} lines={3} />
            </g>
          );
        })}
      </>
    );
  } else if (type === "line") {
    const w = 114 / (parts.length - 1);
    const top = Math.max(...parts.map((p) => p.v));
    const at = parts.map((p, i) => [18 + i * w, 44 - (p.v / top) * 38] as const);
    art = (
      <>
        <path d="M6 1V46H146" fill="none" stroke={L.fg} strokeWidth="0.8" />
        {[14, 24, 34].map((y) => (
          <path key={y} d={`M6 ${y}H146`} stroke={L.fg} strokeWidth="0.25" opacity="0.5" />
        ))}
        <path className="pw-line" pathLength={1} d={`M${at.map((p) => p.join(" ")).join("L")}`} fill="none" stroke={L.pal[0]} strokeWidth="2.4" strokeLinejoin="round" strokeLinecap="round" />
        {at.map(([x, y], i) => (
          <g key={i}>
            <circle cx={x} cy={y} r="2.5" fill={L.pal[1]} {...s} />
            <Label k={k} x={x} y={54} t={parts[i].t} max={Math.floor(w / 3)} size={4.6} fill={L.fg} lines={3} />
          </g>
        ))}
      </>
    );
  } else if (type === "venn") {
    const c = [[56, 23], [94, 23], [75, 41]] as const;
    art = (
      <>
        {c.map(([x, y], i) => (
          <circle key={i} className="pw-grow" style={{ animationDelay: `${0.15 + i * 0.15}s` }} cx={x} cy={y} r="21" fill={L.pal[i]} fillOpacity="0.62" {...s} />
        ))}
        <Label k={k} x={30} y={12} t={parts[0].t} max={13} size={5.4} fill={L.fg} anchor="end" />
        <Label k={k} x={120} y={12} t={parts[1].t} max={13} size={5.4} fill={L.fg} anchor="start" />
        <Label k={k} x={100} y={56} t={parts[2].t} max={18} size={k > 1 ? 4.7 : 5.4} fill={L.fg} anchor="start" lines={2} />
        <path d="M31 13L39 16M119 13L111 16M99 55L91 52" stroke={L.fg} strokeWidth="0.6" />
        <g transform="translate(75 28)">
          <path d="M0-3.5V1.5M0 4v0.3" stroke={L.pen === "#0d1b2e" || L.pen === "#141216" || L.pen === "#23433a" ? L.pen : "#fff"} strokeWidth="1.8" strokeLinecap="round" />
        </g>
      </>
    );
  } else if (type === "flow") {
    const n = parts.length;
    const w = 146 / n;
    art = (
      <>
        {parts.map((p, i) => (
          <g key={i} className="pw-grow" style={{ animationDelay: `${0.12 + i * 0.22}s` }}>
            <path d={i === n - 1 ? `M${2 + i * w} 14h${w - 2}v32h-${w - 2}l5-16z` : `M${2 + i * w} 14h${w - 6}l6 16-6 16h-${w - 6}${i ? "l5-16" : ""}z`} fill={L.pal[i]} {...s} />
            <Label k={k} x={2 + i * w + w / 2} y={30} t={p.t} max={Math.max(8, Math.floor(w / 3.9))} size={5.2} fill={inkOn(L.pal[i])} lines={3} />
          </g>
        ))}
      </>
    );
  } else {
    const n = parts.length;
    const h = 58 / n;
    art = (
      <>
        {parts.map((p, i) => {
          const y = 2 + i * h;
          const x = (k: number) => (k / 58) * 40;
          return (
            <g key={i}>
              <path className="pw-grow" style={{ animationDelay: `${0.15 + (n - i) * 0.12}s` }} d={`M${46 - x(i * h)} ${y}H${46 + x(i * h)}L${46 + x((i + 1) * h)} ${y + h - 0.8}H${46 - x((i + 1) * h)}Z`} fill={L.pal[i]} {...s} />
              <path d={`M${46 + x((i + 0.5) * h)} ${y + h / 2}H88`} stroke={L.fg} strokeWidth="0.5" />
              <Label k={k} x={91} y={y + h / 2} t={p.t} max={22} size={5.6} fill={L.fg} anchor="start" lines={2} />
            </g>
          );
        })}
      </>
    );
  }
  return (
    <svg viewBox="0 0 150 62" className="h-full w-full overflow-visible" style={{ fontFamily: L.font, fontWeight: L.weight }} aria-hidden>
      {art}
    </svg>
  );
}

/** Темний чи світлий напис на фарбі */
export function inkOn(hex: string) {
  const n = parseInt(hex.slice(1), 16);
  return ((n >> 16) * 299 + ((n >> 8) & 255) * 587 + (n & 255) * 114) / 1000 > 140 ? "#14222b" : "#ffffff";
}

/** Кегль у cqw: що довший текст, то дрібніший */
const fit = (t: string, big: number) => {
  const long = Math.max(...t.split(/\s+/).map((w) => w.length));
  return Math.min(big, big * Math.sqrt(34 / Math.max(34, t.length)), 118 / Math.max(9, long));
};

interface SlideProps {
  slide: PPSlide;
  look: PPLook;
  /** Тема доповіді: рядок унизу */
  title?: string | null;
  genre?: string | null;
  speaker?: string;
  byName?: string;
  number?: number;
  total?: number;
  className?: string;
}

export function Slide({ slide, look, title, genre, speaker, byName, number, total, className = "" }: SlideProps) {
  const L = LOOKS[look];
  const caveat = FONT_K(L.font);
  const size = (t: string, big: number): CSSProperties => ({ fontSize: `${fit(t, big) * caveat}cqw` });
  const text = slide.text ?? "";
  let body: ReactNode;
  switch (slide.kind) {
    case "title":
      body = (
        <div className="pw-center">
          {genre && <div className="pw-tag">{genre}</div>}
          <div className={`pw-big ${look === "office" ? "pw-wordart" : ""}`} style={size(text, 7.6)}>
            {text}
          </div>
          {speaker && <div className="pw-sub">доповідає {speaker}</div>}
        </div>
      );
      break;
    case "text":
      body = (
        <div className="pw-center">
          <div className={`pw-big ${look === "office" ? "pw-wordart" : ""}`} style={size(text, 8.2)}>
            {text}
          </div>
          {byName && <div className="pw-sub">джерело: {byName}, особисто</div>}
        </div>
      );
      break;
    case "picture":
      body = slide.picture ? (
        <div className="pw-photo">
          <Photo key={slide.picture.id} picture={slide.picture} />
          {byName && <div className="pw-sticker">з телефона: {byName}</div>}
        </div>
      ) : null;
      break;
    case "chart":
      body = slide.chart ? (
        <div className="pw-chart">
          <div className="pw-head" style={size(slide.chart.title, 5)}>
            {slide.chart.title}
          </div>
          <div className="min-h-0 flex-1">
            <Chart chart={slide.chart} look={look} />
          </div>
        </div>
      ) : null;
      break;
    case "chant":
      body = (
        <div className="pw-center">
          <div className="pw-tag">усі разом, уголос</div>
          <div className="pw-big pw-shout" style={size(text, 7.8)}>
            {text}
          </div>
        </div>
      );
      break;
    case "question":
      body = (
        <div className="pw-center">
          <div className="pw-tag">питання із зали</div>
          <div className="pw-big" style={size(text, 7.2)}>
            {text}
          </div>
          {byName && <div className="pw-sub">питає {byName}</div>}
        </div>
      );
      break;
    case "thanks":
      body = (
        <div className="pw-center">
          <div className={`pw-big ${look === "office" ? "pw-wordart" : ""}`} style={size("Дякую за увагу!", 8.6)}>
            Дякую за увагу!
          </div>
          <div className="pw-sub">{text}</div>
        </div>
      );
      break;
  }
  return (
    <div className={`pw-slide ${className}`} data-look={look} data-kind={slide.kind}>
      <div className="pw-paper" style={{ background: L.bg, color: L.fg, fontFamily: L.font, fontWeight: L.weight, "--pw-hot": L.hot, "--pw-small": L.small, "--pw-hot-ink": inkOn(L.hot) } as CSSProperties}>
        <svg viewBox="0 0 160 90" preserveAspectRatio="none" className="absolute inset-0 h-full w-full" aria-hidden>
          {L.art}
        </svg>
        {body}
        {number !== undefined && (
          <div className="pw-foot">
            <span className="truncate">{slide.kind === "title" ? "" : title}</span>
            <span>
              {number} з {total}
            </span>
          </div>
        )}
      </div>
    </div>
  );
}

export const KIND_NAMES: Record<PPSlide["kind"], string> = {
  title: "титул",
  picture: "картинка",
  text: "текст",
  chart: "діаграма",
  chant: "речівка для зали",
  question: "питання із зали",
  thanks: "подяка",
};
