/** Світ «Вигадай!»: ставок у сутінках, Сом Степанович, рибалки в човнах (це ви, коли брешете) і риби (це ви, коли вірите) */
import { memo, useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { AVATARS } from "@vechirka/shared";
import { onSpeaking } from "../../lib/speech";

const INK = "#0d2029";
export const u = (n: number) => `calc(var(--u) * ${n})`;
export const LURE_COLORS = ["#f6c445", "#ef6f53", "#8fd0c0", "#e9a6b5", "#a9c95c", "#f29b4b", "#9db8e8", "#d9b38c", "#c9a0dc"];

const rnd = (n: number) => {
  const x = Math.sin(n * 91.7 + 47.3) * 43758.5453;
  return x - Math.floor(x);
};

// ---------- Тло: над водою й під водою, одне над одним ----------

const Reeds = ({ x, n, seed }: { x: number; n: number; seed: number }) => (
  <g transform={`translate(${x} 1090)`} stroke={INK} strokeWidth="5" strokeLinecap="round">
    {Array.from({ length: n }, (_, i) => {
      const dx = i * 26 + rnd(seed + i) * 14;
      const h = 250 + rnd(seed + i * 3) * 190;
      const lean = (rnd(seed + i * 7) - 0.5) * 60;
      return (
        <g key={i}>
          <path d={`M${dx} 0Q${dx} ${-h * 0.6} ${dx + lean} ${-h}`} fill="none" stroke="#1d4a3c" strokeWidth="9" />
          {i % 2 === 0 && <path d={`M${dx + lean} ${-h}l${lean * 0.12} -58`} stroke="#6b3d22" strokeWidth="20" />}
        </g>
      );
    })}
  </g>
);

const Above = memo(function Above() {
  return (
    <svg viewBox="0 0 1930 1080" preserveAspectRatio="xMidYMax slice" className="absolute inset-0 h-full w-full" aria-hidden>
      <defs>
        <linearGradient id="bf-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#38335f" />
          <stop offset=".3" stopColor="#a34e6d" />
          <stop offset=".52" stopColor="#f08a5b" />
          <stop offset=".6" stopColor="#ffd08a" />
        </linearGradient>
        <linearGradient id="bf-lake" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#d9805f" />
          <stop offset=".25" stopColor="#5d6a78" />
          <stop offset="1" stopColor="#174a56" />
        </linearGradient>
      </defs>
      <rect width="1930" height="700" fill="url(#bf-sky)" />
      <circle cx="1500" cy="612" r="112" fill="#fff0c2" />
      <g fill="#7b3f63" opacity=".6">
        <path d="M120 190q120-34 260 0t330-8q-90 34-240 30t-350-22zM1220 130q140-30 250 4t300-6q-110 34-260 28t-290-26z" />
      </g>
      <path d={`M-20 650${Array.from({ length: 34 }, (_, i) => `q30 ${-70 - rnd(i) * 90} 60 0`).join("")}V720H-20z`} fill="#4d3354" />
      <path d={`M-20 660${Array.from({ length: 50 }, (_, i) => `l20 ${-40 - rnd(i + 60) * 60}l20 ${40 + rnd(i + 60) * 60}`).join("")}V720H-20z`} fill="#33294a" />
      <rect y="655" width="1930" height="430" fill="url(#bf-lake)" />
      <g className="bf-glint" stroke="#ffe3a8" strokeWidth="7" strokeLinecap="round" opacity=".75">
        {Array.from({ length: 13 }, (_, i) => {
          const w = 150 - i * 7 + rnd(i) * 60;
          return <path key={i} d={`M${1500 - w / 2 + (rnd(i + 5) - 0.5) * 60} ${676 + i * 30}h${w}`} opacity={1 - i * 0.07} />;
        })}
      </g>
      <g stroke="#9fc3c4" strokeWidth="5" strokeLinecap="round" opacity=".35">
        {Array.from({ length: 26 }, (_, i) => (
          <path key={i} d={`M${rnd(i + 30) * 1850} ${700 + rnd(i + 80) * 350}h${40 + rnd(i) * 90}`} />
        ))}
      </g>
      <Reeds x={-10} n={5} seed={3} />
      <Reeds x={1800} n={6} seed={40} />
    </svg>
  );
});

const Under = memo(function Under() {
  return (
    <svg viewBox="0 0 1930 1080" preserveAspectRatio="xMidYMax slice" className="absolute inset-0 h-full w-full" aria-hidden>
      <defs>
        <linearGradient id="bf-deep" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#2f8c92" />
          <stop offset=".5" stopColor="#176274" />
          <stop offset="1" stopColor="#0c3550" />
        </linearGradient>
      </defs>
      <rect width="1930" height="1080" fill="url(#bf-deep)" />
      <g fill="#c9f2dc" opacity=".1" className="bf-rays">
        <path d="M260-20h150L180 1080H-160zM760-20h90l60 1100H640zM1190-20h190l330 1100h-330zM1640-20h70l360 1100h-220z" />
      </g>
      <path d="M-20 1000q160-80 340-40t360 10 380-24 420 20 470-26V1100H-20z" fill="#0a2a3e" />
      <g fill="#0e3a4d" stroke={INK} strokeWidth="6" strokeLinejoin="round">
        {/* Черевик, чайник і корона: усе, що сюди падало роками */}
        <path d="M300 940h64v52q50 4 66 34v18H296z" />
        <path d="M1480 1010q0-62 74-62t74 62v36h-148zM1536 946q18-20 36 0M1628 990l44-30M1480 990q-44-10-40 24t40 18" />
        <path d="M920 1040l-10-64 34 26 26-40 26 40 34-26-10 64z" />
      </g>
      <g className="bf-weeds" fill="none" stroke="#1c6a5c" strokeWidth="18" strokeLinecap="round">
        {[70, 130, 190, 1700, 1766, 1830, 1886].map((x, i) => (
          <path key={x} d={`M${x} 1090q-36-80 0-150t0-${120 + rnd(i) * 160}`} />
        ))}
      </g>
      <g fill="none" stroke="#d8f5ea" strokeWidth="4" opacity=".45">
        {Array.from({ length: 16 }, (_, i) => (
          <circle key={i} className="bf-bubble" style={{ animationDelay: `${-i * 1.3}s`, animationDuration: `${9 + rnd(i) * 7}s` }} cx={90 + rnd(i + 11) * 1750} cy="1100" r={7 + rnd(i + 2) * 12} />
        ))}
      </g>
    </svg>
  );
});

/** Тло їде вгору, коли камера пірнає; саме питання при цьому вже на екрані */
export function Pond({ under }: { under: "true" | "half" | "false" }) {
  return (
    <div className="bf-pond" data-under={under}>
      <div>
        <Above />
      </div>
      <div>
        <Under />
      </div>
    </div>
  );
}

// ---------- Сом Степанович ----------

export type CatMood = "calm" | "sly" | "laugh" | "shock" | "sulk";

const LIDS: Record<CatMood, [string, string]> = {
  calm: ["M118 92q26-22 54-6", "M232 86q28-14 52 8"],
  sly: ["M116 104l58-2", "M230 82q28-22 56 4"],
  laugh: ["M116 88q28-30 58-6", "M228 82q30-24 58 8"],
  shock: ["M114 70q30-26 60-6", "M228 64q30-20 60 8"],
  sulk: ["M114 98l60 14", "M288 98l-60 14"],
};
const MOUTHS: Record<CatMood, ReactNode> = {
  calm: <path d="M126 210q76 30 152 0" fill="none" strokeWidth="9" />,
  sly: <path d="M130 214q90 22 150-22" fill="none" strokeWidth="9" />,
  laugh: <path d="M112 192q90 26 180 0-8 88-90 88t-90-88z" fill="#6d1f34" />,
  shock: <ellipse cx="202" cy="224" rx="34" ry="40" fill="#6d1f34" />,
  sulk: <path d="M130 228q72-36 146 0" fill="none" strokeWidth="9" />,
};

/** Господар ставка. Рот ворушиться, поки звучить озвучка */
export function Catfish({ mood = "calm", className }: { mood?: CatMood; className?: string }) {
  const [talk, setTalk] = useState(false);
  useEffect(() => {
    const off = onSpeaking(setTalk);
    return () => void off();
  }, []);
  return (
    <svg viewBox="0 0 400 330" className={`bf-cat ${className ?? ""}`} data-mood={mood} aria-hidden>
      <g stroke={INK} strokeWidth="8" strokeLinejoin="round" strokeLinecap="round">
        <path className="bf-whisk" d="M96 196Q20 176-40 232M98 214Q40 226 2 290" fill="none" stroke="#0d2029" strokeWidth="11" />
        <path className="bf-whisk" d="M306 196q80-22 134 34M304 214q56 12 94 74" fill="none" stroke="#0d2029" strokeWidth="11" />
        <path d="M30 400Q24 90 202 66q178 24 172 334z" fill="#5f7f6d" />
        <path d="M74 400q6-128 128-134t128 134z" fill="#b9c9a4" stroke="none" />
        <path d="M62 236q20 10 24 34M342 236q-20 10-24 34M54 280q22 6 30 26M350 280q-22 6-30 26" fill="none" strokeWidth="6" opacity=".55" />
        {/* Кашкет */}
        <path d="M104 78Q96-4 206-6t106 84q-104-26-208 0z" fill="#24405f" />
        <path d="M100 82q104-34 214 0l22 26q-124-40-258 0z" fill="#132a42" />
        <path d="M190 26a18 18 0 1 0 32 0M206 14v44M192 30h28" fill="none" stroke="#f6c445" strokeWidth="6" />
        <g>
          <ellipse cx="146" cy="138" rx="34" ry="32" fill="#fdf6df" />
          <ellipse cx="258" cy="136" rx="34" ry="32" fill="#fdf6df" />
          <g className="bf-look">
            <circle cx="150" cy="142" r="13" fill={INK} stroke="none" />
            <circle cx="260" cy="140" r="13" fill={INK} stroke="none" />
          </g>
          {(mood === "sly" || mood === "sulk") && <path d="M112 134q34-34 68 0v-30h-68zM224 132q34-34 68 0v-30h-68z" fill="#4f6d5d" strokeWidth="6" />}
        </g>
        <path d={LIDS[mood][0]} fill="none" strokeWidth="13" />
        <path d={LIDS[mood][1]} fill="none" strokeWidth="13" />
        <g key={talk ? "talk" : "calm"} className={talk ? "bf-talk" : undefined} data-mouth={talk && mood !== "laugh" ? "0.2 1.15" : undefined}>{talk && mood !== "laugh" ? MOUTHS.shock : MOUTHS[mood]}</g>
        {/* Вуса */}
        <path d="M202 186q-40-20-84 6 30 24 84 8 54 16 84-8-44-26-84-6z" fill="#3e5548" strokeWidth="6" />
      </g>
    </svg>
  );
}

// ---------- Гравці ----------

export function Ball({ avatar, className }: { avatar: number; className?: string }) {
  const a = AVATARS[avatar] ?? AVATARS[0];
  return (
    <span className={`bf-ball ${className ?? ""}`} style={{ "--c": a.color } as CSSProperties}>
      <b>{a.emoji}</b>
    </span>
  );
}

/** Гравець — риба. font-size = її висота */
export function Fish({ avatar, name, state = "swim", offline, tag, size = 11, flip, delay = 0 }: { avatar: number; name?: string; state?: "swim" | "ready" | "hooked" | "happy"; offline?: boolean; tag?: ReactNode; size?: number; flip?: boolean; delay?: number }) {
  const a = AVATARS[avatar] ?? AVATARS[0];
  return (
    <div className="bf-fish" data-state={state} data-offline={offline} data-flip={flip} style={{ "--c": a.color, "--d": `${delay}s`, fontSize: u(size) } as CSSProperties}>
      <i className="bf-line" />
      <div className="bf-fbody">
        <svg viewBox="0 0 170 100" aria-hidden>
          <g stroke={INK} strokeWidth="6" strokeLinejoin="round" strokeLinecap="round">
            <path className="bf-tail" d="M46 50L4 14q10 36 0 72z" fill="color-mix(in srgb, var(--c) 70%, #0d2029)" />
            <path d="M76 14q22-20 46-4l-6 18H70z" fill="color-mix(in srgb, var(--c) 70%, #0d2029)" />
            <path d="M34 50Q66 8 118 10q48 4 48 40t-48 40Q66 92 34 50z" fill="var(--c)" />
            <path d="M58 40q8 10 0 20M74 32q12 18 0 36" fill="none" strokeWidth="4" opacity=".5" />
            <path d="M84 74q-6 20-22 20 2-18 6-26z" fill="color-mix(in srgb, var(--c) 70%, #0d2029)" />
          </g>
        </svg>
        <Ball avatar={avatar} />
      </div>
      {name && <span className="bf-name">{name}</span>}
      {tag && <span className="bf-tag">{tag}</span>}
    </div>
  );
}

/** Гравець — рибалка в човні. secret — під капюшоном, автора ще не видно */
export function Fisher({ avatars, name, done, offline, secret, size = 17, tag, cat }: { avatars: number[]; name?: string; done?: boolean; offline?: boolean; secret?: boolean; size?: number; tag?: ReactNode; cat?: boolean }) {
  return (
    <div className="bf-fisher" data-done={done} data-offline={offline} style={{ fontSize: u(size) }}>
      <svg viewBox="0 0 200 150" aria-hidden>
        <g stroke={INK} strokeWidth="6" strokeLinejoin="round" strokeLinecap="round">
          <path d={done ? "M118 84L190 40" : "M118 84L166 6"} fill="none" stroke="#6b3d22" strokeWidth="7" />
          {done ? <path d="M190 40v76" fill="none" stroke="#f3ead2" strokeWidth="3" /> : <path d="M166 6q18 26 6 50" fill="none" stroke="#f3ead2" strokeWidth="3" />}
          {done && (
            <g className="bf-float">
              <path d="M182 122a8 12 0 0 1 16 0z" fill="#ef6f53" />
              <path d="M182 122a8 12 0 0 0 16 0z" fill="#fbf3dc" />
            </g>
          )}
          {!cat && avatars.map((_, i) => <path key={i} d={`M${64 + i * 30 - (avatars.length - 1) * 15} 74q22-14 44 0l8 42h-60z`} fill={secret ? "#3d4a44" : "#7d8c4a"} />)}
          <path d="M8 104q92 22 176 0-10 44-42 44H48Q18 148 8 104z" fill="#8a5530" />
          <path d="M22 122q74 16 148 0" fill="none" strokeWidth="4" opacity=".6" />
        </g>
      </svg>
      {!cat && avatars.map((a, i) => (
        <span key={i} className="bf-crew" style={{ left: `${(86 + i * 30 - (avatars.length - 1) * 15) / 200 * 1.333}em` }}>
          {secret ? (
            <svg viewBox="0 0 100 100" className="bf-hood">
              <path d="M8 92Q2 8 50 6t42 86z" fill="#3d4a44" stroke={INK} strokeWidth="6" />
              <path d="M24 84q-2-54 26-54t26 54z" fill={INK} />
              <circle cx="40" cy="58" r="5" fill="#ffd08a" />
              <circle cx="60" cy="58" r="5" fill="#ffd08a" />
            </svg>
          ) : (
            <>
              <Ball avatar={a} />
              <svg viewBox="0 0 100 50" className="bf-hat">
                <path d="M4 40q46-16 92 0-46 14-92 0zM24 36q0-32 26-32t26 32q-26-8-52 0z" fill="#e7cf95" stroke={INK} strokeWidth="6" strokeLinejoin="round" />
              </svg>
            </>
          )}
        </span>
      ))}
      {name && <span className="bf-name">{name}</span>}
      {tag && <span className="bf-tag">{tag}</span>}
    </div>
  );
}

/** Наживка з текстом. Гачок є лише в брехні — і видно його тільки на розкритті */
export function Lure({ text, i, hook, state = "idle", size, children }: { text: string; i: number; hook?: boolean; state?: "idle" | "lie" | "truth"; size: number; children?: ReactNode }) {
  return (
    <div className="bf-lure" data-state={state} style={{ "--c": LURE_COLORS[i % LURE_COLORS.length], fontSize: u(size) } as CSSProperties}>
      <span data-fit>{text}</span>
      {hook && (
        <svg viewBox="0 0 80 100" className="bf-hook" aria-hidden>
          <path d="M40 0v58q0 28-22 28T-2 62l14 10" fill="none" stroke={INK} strokeWidth="16" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M40 0v58q0 28-22 28T-2 62l14 10" fill="none" stroke="#cfd9d8" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      )}
      {children}
    </div>
  );
}

export const LaughIcon = ({ className }: { className?: string }) => (
  <svg viewBox="0 0 100 100" className={className} aria-hidden>
    <g stroke={INK} strokeWidth="7" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="50" cy="50" r="44" fill="#f6c445" />
      <path d="M20 40l18-8M80 40l-18-8M24 40l12 6M76 40l-12 6" fill="none" />
      <path d="M22 56h56q-4 30-28 30T22 56z" fill="#6d1f34" />
    </g>
  </svg>
);
