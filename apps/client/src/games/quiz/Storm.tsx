/** Світ «Бліц-квізу»: нічне місто під грозою, хмара-ведучий, будинки з вивісками й постаті на дахах */
import { memo, useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { AVATARS } from "@vechirka/shared";
import { onSpeaking } from "../../lib/speech";

const INK = "#14102a";
export const u = (n: number) => `calc(var(--u) * ${n})`;

/** Псевдовипадкове, але стале */
const rnd = (n: number) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

// ---------- Небо й місто ----------

export const Sky = memo(function Sky() {
  const far = [0, 1].map((row) => {
    let d = "M-40 1100";
    let x = -40;
    for (let i = 0; x < 2000; i++) {
      const w = 60 + rnd(i + row * 50) * 90;
      const h = (row ? 640 : 560) + rnd(i * 3 + row * 70) * 130;
      d += `V${h}h${w * 0.35}v${-26 * rnd(i + 9)}h${w * 0.2}V${h}h${w * 0.45}`;
      x += w;
    }
    return `${d}V1100z`;
  });
  return (
    <svg viewBox="0 0 1930 1080" preserveAspectRatio="xMidYMax slice" className="absolute inset-0 h-full w-full" aria-hidden>
      <defs>
        <linearGradient id="qz-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#17132f" />
          <stop offset=".45" stopColor="#3a2a5e" />
          <stop offset=".75" stopColor="#8c3f6d" />
          <stop offset="1" stopColor="#e07a52" />
        </linearGradient>
      </defs>
      <rect width="1930" height="1080" fill="url(#qz-sky)" />
      <g className="qz-drift" fill="#2a2148" opacity=".75">
        <path d="M-100 330q60-90 170-50 60-90 190-40 120-50 180 50 110-20 130 60-300 70-670-20z" />
        <path d="M1230 270q50-80 170-50 80-80 190-20 130-30 170 70 130-10 150 70-360 50-680-70z" />
      </g>
      <path d={far[0]} fill="#4d2f62" />
      <path d={far[1]} fill="#2e2149" />
      <g fill="#ffc76b">
        {Array.from({ length: 90 }, (_, i) => (
          <rect key={i} x={rnd(i) * 1930} y={810 + rnd(i + 400) * 240} width="9" height="13" opacity={0.25 + rnd(i + 90) * 0.6} />
        ))}
      </g>
    </svg>
  );
});

export const Rain = memo(function Rain() {
  return (
    <div className="qz-rain" aria-hidden>
      <i />
      <i />
    </div>
  );
});

// ---------- Хмара ----------

export type CloudMood = "ask" | "wait" | "angry" | "glee" | "sulk" | "sly";

const BROWS: Record<CloudMood, string> = {
  ask: "M78 118q26-22 50-8M168 106q26-12 46 10",
  wait: "M78 124q26-12 50 0M168 104q24-16 46-2",
  angry: "M74 104l56 30M222 100l-54 32",
  glee: "M76 108q26-26 52-6M166 102q28-20 50 6",
  sulk: "M80 128q24-20 46-24M168 104q24 2 48 22",
  sly: "M76 122l54 4M166 112q26-24 50-6",
};
const MOUTHS: Record<CloudMood, ReactNode> = {
  ask: <path d="M124 214q26 16 52-2" fill="none" />,
  wait: <path d="M126 214q18-8 48 2" fill="none" />,
  angry: <path d="M112 232q36-40 78-4l-6 8q-34-16-64 4z" fill="#fff3dc" />,
  glee: <path d="M106 200q44 18 90-6-6 48-44 50-38 0-46-44z" fill="#7a1f3d" />,
  sulk: <path d="M122 226q26-24 54-2" fill="none" />,
  sly: <path d="M114 210q36 22 78-10-14 32-44 30-22 0-34-20z" fill="#fff3dc" />,
};

/** Чи говорить ведучий — тоді хмара ворушить ротом */
function useTalking() {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const off = onSpeaking(setOn);
    return () => void off();
  }, []);
  return on;
}

function CloudFace({ mood }: { mood: CloudMood }) {
  const talk = useTalking();
  return (
    <g stroke={INK} strokeWidth={9} strokeLinecap="round" strokeLinejoin="round">
      <g className="qz-blink">
        <ellipse cx="104" cy="156" rx="25" ry={mood === "sulk" ? 18 : 27} fill="#fff8ea" />
        <ellipse cx="190" cy="152" rx="25" ry={mood === "sulk" ? 18 : 27} fill="#fff8ea" />
        <g className={mood === "wait" ? "qz-look" : undefined} fill={INK} stroke="none">
          <circle cx={mood === "sly" ? 116 : 108} cy={mood === "ask" ? 162 : 158} r="11" />
          <circle cx={mood === "sly" ? 202 : 194} cy={mood === "ask" ? 158 : 154} r="11" />
        </g>
      </g>
      <path d={BROWS[mood]} fill="none" strokeWidth={15} />
      {talk && mood !== "glee" ? (
        <ellipse className="qz-talk" data-mouth="0.2 1.3" cx="150" cy="216" rx="25" ry="17" fill="#7a1f3d" />
      ) : (
        MOUTHS[mood]
      )}
    </g>
  );
}

/** Хмара-ведучий: обличчя ліворуч, текст — у неї в череві */
export function Cloud({ mood, children, timer, side }: { mood: CloudMood; children: ReactNode; timer?: ReactNode; side?: ReactNode }) {
  const calm = useReducedMotion();
  return (
    <div className="qz-cloud" data-mood={mood}>
      <motion.div className="absolute inset-0" animate={calm ? {} : mood === "angry" ? { x: [0, -5, 6, -4, 0] } : { y: [0, 5, 0] }} transition={mood === "angry" ? { duration: 0.35, repeat: 2 } : { duration: 5, repeat: Infinity, ease: "easeInOut" }}>
        <svg viewBox="0 0 1400 410" className="absolute inset-0 h-full w-full overflow-visible" aria-hidden>
          <g stroke={INK} strokeWidth={10} strokeLinejoin="round">
            <path
              d="M92 372q-84-6-84-92 0-66 58-88-8-92 84-116 70-18 118 22 58-86 176-82 96 2 148 58 70-70 188-60 96 8 140 68 76-52 178-26 98 26 114 106 110-10 156 58 44 72-10 124-32 30-86 28z"
              fill="#7f86ab"
            />
            <path d="M92 372q-84-6-84-92 0-34 16-56 28 62 104 52 60 44 150 10 120 60 260 20 150 50 300 6 160 46 300-6 130 30 236-50 34 60-14 106-32 30-86 28z" fill="#5a608a" stroke="none" />
            <path
              d="M92 372q-84-6-84-92 0-66 58-88-8-92 84-116 70-18 118 22 58-86 176-82 96 2 148 58 70-70 188-60 96 8 140 68 76-52 178-26 98 26 114 106 110-10 156 58 44 72-10 124-32 30-86 28z"
              fill="none"
            />
            <path d="M160 104q36-22 70-2M480 44q60-14 104 26M860 48q50-8 86 22M1136 74q44 0 66 30" stroke="#b9bfdb" fill="none" strokeLinecap="round" />
          </g>
          <CloudFace mood={mood} />
        </svg>
        <div className="qz-belly">{children}</div>
      </motion.div>
      {side && <div className="qz-side">{side}</div>}
      {timer && <div className="qz-lantern">{timer}</div>}
    </div>
  );
}

/** Розмір напису в череві — від довжини */
export const bellySize = (n: number) => (n < 40 ? 7.4 : n < 75 ? 6.1 : n < 120 ? 5 : n < 170 ? 4.2 : 3.6);

// ---------- Будинки ----------

const ROOFS: ReactNode[] = [
  <g key="0">
    <path d="M292 40V-24h44V40z" fill="#a5495a" />
    <path d="M284-34h60v16h-60z" fill="#7d3046" />
  </g>,
  <g key="1">
    <path d="M60 40V-30M36-20h48M44-34h32" fill="none" strokeWidth={6} />
    <path d="M300 40l8-34h52l8 34z" fill="#8b7aa8" />
    <path d="M298 6q36-34 72 0z" fill="#5f5080" />
  </g>,
  <g key="2">
    <path d="M330 40V8" strokeWidth={6} />
    <path d="M298-6q8 36 44 32 14-4 12-14z" fill="#c9cde0" />
    <path d="M40 40V-6h34V40z" fill="#a5495a" />
  </g>,
  <g key="3">
    <path d="M40 40V-14l50-22 50 22v54z" fill="#5f5080" transform="translate(220 0)" />
    <path d="M296 2h28v26h-28z" fill="#ffc76b" />
  </g>,
];

export type HouseState = "idle" | "right" | "wrong";

export function House({ i, color, state = "idle", children, w = 42, h = 44, testid, tower }: { i: number; color: string; tower?: boolean; state?: HouseState; children?: ReactNode; w?: number; h?: number; testid?: string }) {
  const H = Math.round((h / w) * 400);
  // Хмарочос за рахунком: вікна нижче за напис, рядами до самої землі
  const rows = tower ? Array.from({ length: Math.max(0, Math.floor((H - (20 / w) * 400) / 128)) }, (_, k) => (20 / w) * 400 + k * 128) : children ? [290] : [150, 290];
  return (
    <div className="qz-house" data-state={state} data-testid={testid} style={{ "--c": color, width: u(w), height: u(h) } as CSSProperties}>
      {state === "right" && <i className="qz-beam" />}
      <svg viewBox={`0 0 400 ${H}`} preserveAspectRatio="none" className="absolute inset-0 h-full w-full overflow-visible" aria-hidden>
        <g stroke={INK} strokeWidth={8} strokeLinejoin="round" strokeLinecap="round">
          {ROOFS[i % 4]}
          <path d={`M20 60h360V${H + 40}H20z`} fill="color-mix(in srgb, var(--c) 42%, #251a44)" />
          <path d="M6 38h388v28H6z" fill="color-mix(in srgb, var(--c) 62%, #2a1d4a)" />
          <g className="qz-win">
            {rows.flatMap((y, r) =>
              [50, 158, 266].map((x, k) => (
                <g key={`${x}-${r}`}>
                  <rect x={x} y={y} width="84" height="92" rx="6" data-lit={(i + k + r * 2) % 3 !== 1} />
                  <path d={`M${x + 42} ${y}v92M${x} ${y + 42}h84`} strokeWidth={5} />
                </g>
              )),
            )}
          </g>
        </g>
      </svg>
      {children}
    </div>
  );
}

// ---------- Блискавка ----------

export function Bolt({ x, top = 40, bottom = 60, delay = 0, seed = 1 }: { x: number; top?: number; bottom?: number; delay?: number; seed?: number }) {
  const n = 5;
  const left: string[] = [];
  const right: string[] = [];
  for (let k = 0; k <= n; k++) {
    const y = (k / n) * 200;
    const jag = k === 0 || k === n ? 0 : (k % 2 ? 26 : -22) + (rnd(seed * 7 + k) - 0.5) * 26;
    const w = 15 * (1 - k / n) + 2;
    left.push(`${60 + jag - w} ${y}`);
    right.unshift(`${60 + jag + w} ${y - (k % 2 ? 10 : -10)}`);
  }
  return (
    <motion.svg
      viewBox="0 0 120 200"
      preserveAspectRatio="none"
      className="qz-bolt"
      style={{ left: u(x - 7), top: u(top), width: u(14), height: u(bottom - top) }}
      initial={{ opacity: 0 }}
      animate={{ opacity: [0, 1, 1, 0.3, 1, 0] }}
      transition={{ delay, duration: 0.7, times: [0, 0.03, 0.35, 0.5, 0.6, 1] }}
      aria-hidden
    >
      <path d={`M${left.join("L")}L${right.join("L")}z`} fill="#fff7c9" stroke="#ffc93c" strokeWidth={7} strokeLinejoin="round" />
    </motion.svg>
  );
}

/** Одне м'яке спалахування неба: без стробоскопа */
export function SkyFlash({ delay = 0 }: { delay?: number }) {
  return <motion.i className="qz-flash" initial={{ opacity: 0 }} animate={{ opacity: [0, 0.55, 0] }} transition={{ delay, duration: 0.6, times: [0, 0.12, 1] }} />;
}

// ---------- Постаті ----------

export type FigureState = "wait" | "ready" | "fried" | "dry" | "wet";

/** Гравець у дощовику: голова — аватар, тіло намальоване; після удару — кістяк, а далі сажа */
export function Figure({ avatar, name, state, size = 11, flip, offline, tag, lift = 0, zapAt = 0 }: { avatar: number; lift?: number; name?: string; state: FigureState; size?: number; flip?: boolean; offline?: boolean; tag?: ReactNode; zapAt?: number }) {
  const a = AVATARS[avatar] ?? AVATARS[0];
  const calm = useReducedMotion();
  const [hit, setHit] = useState(false);
  useEffect(() => {
    if (state !== "fried") return setHit(false);
    const id = setTimeout(() => setHit(true), calm ? 0 : zapAt * 1000 + 450);
    return () => clearTimeout(id);
  }, [state, zapAt, calm]);
  const burnt = state === "fried" && hit;
  return (
    <div className="qz-fig" data-state={burnt ? "burnt" : state} data-offline={offline} data-flip={flip} style={{ "--c": a.color, fontSize: u(size) } as CSSProperties}>
      <svg viewBox="0 0 100 170" className="qz-body" aria-hidden>
        <g stroke={INK} strokeWidth={6} strokeLinejoin="round" strokeLinecap="round">
          {state === "ready" && (
            <g className="qz-umb">
              <path d="M84 118V22" />
              <path d="M22 26Q30-22 84-22t62 48q-10-9-20 0-10-9-21 0-10-9-21 0-10-9-21 0-10-9-21 0-9-9-20 0z" fill="#fff3dc" transform="translate(0 -4)" />
              <path d="M64 24q0-34 20-46 20 12 20 46-10-9-20 0-10-9-20 0z" fill="var(--c)" transform="translate(0 -4)" />
            </g>
          )}
          <path d="M34 150v14h-14M64 150v14h14" fill="none" strokeWidth={11} />
          <path d="M26 96q24-14 48 0l12 58H14z" fill={burnt ? "#2b2540" : "var(--c)"} />
          <path d="M50 92v62" strokeWidth={4} />
          <path d={state === "dry" ? "M26 104L6 78M74 104l20-26" : state === "ready" ? "M26 106l-12 22M74 106l10 6" : "M26 106l-12 24M74 106l12 24"} fill="none" strokeWidth={9} />
        </g>
      </svg>
      <span className="qz-head">
        <b>{a.emoji}</b>
      </span>
      {burnt && (
        <svg viewBox="0 0 100 100" className="qz-soot" aria-hidden>
          <g className="qz-smoke" fill="none" stroke="#b9b4cc" strokeWidth={5} strokeLinecap="round">
            <path d="M30 2q-8-12 0-22t0-20M52-2q8-12 0-24t2-20M72 4q-6-10 0-20" />
          </g>
          <circle cx="33" cy="48" r="13" fill="#fff" stroke={INK} strokeWidth={4} />
          <circle cx="67" cy="48" r="13" fill="#fff" stroke={INK} strokeWidth={4} />
          <circle cx="35" cy="50" r="4" fill={INK} />
          <circle cx="63" cy="46" r="4" fill={INK} />
          <path d="M36 76q14-10 28 0" fill="none" stroke="#fff" strokeWidth={5} strokeLinecap="round" />
        </svg>
      )}
      {state === "fried" && !hit && !calm && <XRay delay={zapAt} />}
      {name && <span className="qz-name">{name}</span>}
      {tag && (
        <span className="qz-tag" style={{ marginBottom: lift ? u(lift) : undefined }}>
          {tag}
        </span>
      )}
    </div>
  );
}

/** Рентген у мить удару */
function XRay({ delay }: { delay: number }) {
  return (
    <motion.svg viewBox="0 0 100 170" className="qz-xray" initial={{ opacity: 0 }} animate={{ opacity: [0, 1, 1, 0] }} transition={{ delay, duration: 0.55, times: [0, 0.05, 0.85, 1] }} aria-hidden>
      <path d="M50 2q44 0 44 42 0 24-14 34l8 78H12l8-78Q6 68 6 44 6 2 50 2z" fill="#0c0a1c" stroke="#ffe14d" strokeWidth={5} />
      <g fill="#fff" stroke="none">
        <path d="M50 12q32 0 32 30 0 14-10 20v10H28V62q-10-6-10-20 0-30 32-30z" />
        <path d="M47 82h6v50h-6zM30 90h40v5H30zM32 101h36v5H32zM36 112h28v5H36zM36 130h28v7H36zM36 137h6v18h-6zM58 137h6v18h-6zM20 92h6v34h-6zM74 92h6v34h-6z" />
      </g>
      <g fill="#0c0a1c">
        <circle cx="37" cy="42" r="8" />
        <circle cx="63" cy="42" r="8" />
        <path d="M50 50l5 8H45zM36 64h3v8h-3zM45 64h3v8h-3zM54 64h3v8h-3zM62 64h3v8h-3z" />
      </g>
    </motion.svg>
  );
}
