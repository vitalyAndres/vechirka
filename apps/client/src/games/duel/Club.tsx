/** Світ «Хто смішніше?»: сцена сільського клубу, гусак-конферансьє, мішок і скатертина (у них дуелянти), зал із місцевими */
import { memo, useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { AVATARS, type DuelAnticView } from "@vechirka/shared";
import { onSpeaking } from "../../lib/speech";

export const u = (n: number) => `calc(var(--u) * ${n})`;
/** Сторони дуелі: ліворуч — мішок, праворуч — скатертина */
export const SIDES = [
  { name: "Мішок", color: "#d9a35f" },
  { name: "Скатертина", color: "#7fb3e0" },
] as const;

const INK = "#231216";
const rnd = (n: number) => {
  const x = Math.sin(n * 77.3 + 19.1) * 43758.5453;
  return x - Math.floor(x);
};

export function Ball({ avatar, size }: { avatar: number; size?: number }) {
  const a = AVATARS[avatar] ?? AVATARS[0];
  return (
    <span className="tz-ball" style={{ "--c": a.color, fontSize: size ? u(size) : undefined } as CSSProperties}>
      <b>{a.emoji}</b>
    </span>
  );
}

// ---------- Сцена ----------

const Sunflower = ({ x, y, s }: { x: number; y: number; s: number }) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    <path d="M0 0Q8 90 0 220M2 120q-46 -30-66 6 40 26 66 -6M4 90q46 -36 70 0-40 30-70 0" stroke="#1d5a45" strokeWidth="9" fill="#2a7355" />
    {Array.from({ length: 14 }, (_, i) => (
      <ellipse key={i} rx="13" ry="30" cy="-46" fill={i % 2 ? "#f0b62f" : "#ffce4d"} transform={`rotate(${(i * 360) / 14})`} />
    ))}
    <circle r="31" fill="#5b2f1c" />
    <circle r="20" fill="#7a4526" />
  </g>
);

const Backdrop = memo(function Backdrop() {
  return (
    <svg viewBox="0 0 1930 1080" preserveAspectRatio="xMidYMax slice" className="absolute inset-0 h-full w-full" aria-hidden>
      <defs>
        <linearGradient id="tz-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#1e3a5c" />
          <stop offset="1" stopColor="#4f8a96" />
        </linearGradient>
        <linearGradient id="tz-floor" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#8a4d2a" />
          <stop offset="1" stopColor="#c17c45" />
        </linearGradient>
        <radialGradient id="tz-spot">
          <stop offset="0" stopColor="#fff3c4" stopOpacity=".55" />
          <stop offset="1" stopColor="#fff3c4" stopOpacity="0" />
        </radialGradient>
      </defs>
      {/* Мальований задник: хата, соняхи, місяць — робота місцевого художника */}
      <rect width="1930" height="830" fill="url(#tz-sky)" />
      <g transform="translate(822 428) scale(.76)">
        <circle r="66" fill="#ffe7a3" />
        <path d="M-26 -10q9 -12 18 0M10 -10q9 -12 18 0M-26 22q28 26 54 0" stroke="#c98f3a" strokeWidth="7" fill="none" strokeLinecap="round" />
      </g>
      {Array.from({ length: 22 }, (_, i) => (
        <path key={i} d={`M${rnd(i) * 1900} ${90 + rnd(i + 40) * 330}l4 10 10 4-10 4-4 10-4 -10-10 -4 10 -4z`} fill="#ffe7a3" opacity=".8" />
      ))}
      <path d="M-20 690Q260 480 620 640T1240 610 1950 660V840H-20z" fill="#2c6c62" />
      <path d="M-20 750Q400 640 900 730T1950 720V840H-20z" fill="#245a4c" />
      <g transform="translate(590 520)">
        <rect x="30" y="100" width="230" height="140" fill="#f4e7cc" />
        <path d="M0 110L60 10H230L292 110z" fill="#c79a4b" />
        <path d="M20 108l34 -62M66 108l14 -66M120 108V40M172 108l-10 -66M224 108l-28 -64M268 108l-40 -64" stroke="#a87b32" strokeWidth="5" />
        <rect x="66" y="142" width="50" height="48" fill="#ffd257" stroke="#3c6f9e" strokeWidth="9" />
        <rect x="170" y="142" width="50" height="98" fill="#3c6f9e" />
      </g>
      {[[70, 560, 1.1], [270, 600, 0.9], [430, 640, 0.7], [1500, 640, 0.75], [1660, 590, 0.95], [1850, 560, 1.1]].map(([x, y, s]) => (
        <Sunflower key={x} x={x} y={y} s={s} />
      ))}
      <rect y="815" width="1930" height="270" fill="url(#tz-floor)" />
      <path d={`M0 818H1930${Array.from({ length: 17 }, (_, i) => `M${965 + (i - 8) * 118} 818L${965 + (i - 8) * 190} 1080`).join("")}`} stroke="#6b371d" strokeWidth="5" fill="none" opacity=".65" />
      <ellipse className="tz-spot" cx="420" cy="905" rx="430" ry="120" fill="url(#tz-spot)" />
      <ellipse className="tz-spot" cx="1510" cy="905" rx="430" ry="120" fill="url(#tz-spot)" />
      <ellipse cx="965" cy="890" rx="330" ry="100" fill="url(#tz-spot)" />
    </svg>
  );
});

/** Завіса: дві половини роз'їжджаються, під нею лишається щілина для ніг */
const Curtain = memo(function Curtain({ open }: { open: boolean }) {
  return (
    <div className="tz-curtain" data-open={open} aria-hidden>
      <i />
      <i />
      <b />
    </div>
  );
});

const CROWD = ["kerchief", "cap", "cow", "bun", "hat", "goat", "curls", "kerchief", "cap", "bun"] as const;
const HEADS: Record<(typeof CROWD)[number], ReactNode> = {
  kerchief: <path d="M20 120Q6 60 34 34 60 10 88 34 114 60 100 120zM46 96l14 16 14 -16 4 24H42z" />,
  cap: <path d="M24 120V74Q22 30 60 30T96 74V120zM16 56Q18 16 62 18 104 18 104 54z" />,
  cow: <path d="M22 120V70Q24 34 60 34T98 70V120zM26 58Q2 50 4 22 12 40 36 42zM94 58q24 -8 22 -36Q108 40 84 42zM20 76L-4 66l14 24zM100 76l24 -10-14 24z" />,
  bun: <path d="M24 120V80Q22 40 60 40T96 80V120zM60 6a19 19 0 1 1 -.1 0zM22 78q38 -30 76 0z" />,
  hat: <path d="M26 120V76Q26 46 60 46T94 76V120zM4 62H116V52H92L86 14Q60 4 34 14L28 52H4z" />,
  goat: <path d="M30 120V76Q32 44 60 44T90 76V120zM40 48Q34 10 6 6 30 24 30 58zM80 48Q86 10 114 6 90 24 90 58zM30 78L4 74l20 18zM90 78l26 -4-20 18z" />,
  curls: <path d="M20 120Q4 104 18 90 6 72 24 62 24 40 44 42 58 24 76 42 98 40 98 62 114 72 102 90 116 104 100 120z" />,
};

/** Зал: місцеві — темні потилиці, а гравці сидять між ними з табличками */
export function Crowd({ seats, cheer }: { seats?: ReactNode; cheer?: boolean }) {
  return (
    <div className="tz-crowd" data-cheer={cheer}>
      {CROWD.map((k, i) => (
        <svg key={i} viewBox="-6 0 132 120" style={{ left: `${i * 10.4 - 3}%`, "--d": `${-rnd(i) * 1.2}s`, "--h": 0.84 + rnd(i + 7) * 0.3 } as CSSProperties} aria-hidden>
          {HEADS[k]}
        </svg>
      ))}
      <i />
      {seats && <div className="tz-seats">{seats}</div>}
    </div>
  );
}

export function Seat({ avatar, name, done, offline }: { avatar: number; name: string; done?: boolean; offline?: boolean }) {
  return (
    <div className="tz-seat" data-done={done} data-offline={offline} data-testid="duel-seat">
      <svg viewBox="0 0 60 100" aria-hidden>
        <path d="M30 40V100" stroke="#8a5a34" strokeWidth="8" />
        <circle cx="30" cy="30" r="26" fill="#ffd257" stroke={INK} strokeWidth="4" />
        <path d="M18 31l9 9 17 -19" stroke={INK} strokeWidth="7" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <Ball avatar={avatar} />
      <span>{name}</span>
    </div>
  );
}

export function Club({ open, children }: { open: boolean; children?: ReactNode }) {
  return (
    <>
      <Backdrop />
      <Curtain open={open} />
      {children}
    </>
  );
}

// ---------- Гусак ----------

export type GooseMood = "calm" | "sly" | "laugh" | "shock";

export function Goose({ mood = "calm", w = 30, mic = true }: { mood?: GooseMood; w?: number; mic?: boolean }) {
  const [talk, setTalk] = useState(false);
  useEffect(() => {
    const off = onSpeaking(setTalk);
    return () => void off();
  }, []);
  const shut = mood === "laugh";
  return (
    <svg className="tz-goose" data-mood={mood} data-talk={talk} viewBox="0 0 220 300" style={{ width: u(w) }} aria-hidden>
      <g stroke={INK} strokeWidth="6" strokeLinejoin="round" strokeLinecap="round">
        <path d="M86 262v24M130 262v24" stroke="#d9722b" strokeWidth="11" />
        <path d="M64 292l22 -12 20 12zM110 292l20 -12 22 12z" fill="#f08a34" strokeWidth="5" />
        <path d="M34 206Q8 176 4 140 40 162 58 168 78 150 82 130V76Q82 26 122 26T160 74Q160 100 146 116 138 130 146 146 188 176 182 222 172 272 106 272 50 270 34 206z" fill="#fffaf0" />
        {/* Крила: одне тримає картку, друге розводиться від захвату */}
        <path className="tz-wing" d="M60 186Q28 196 30 226 62 238 94 214 98 190 60 186z" fill="#efe3d0" />
        <path d="M150 186Q182 190 188 216 166 236 138 222 126 196 150 186z" fill="#efe3d0" />
        <rect x="160" y="190" width="40" height="28" rx="3" fill="#ffd257" transform="rotate(-12 180 204)" />
        <path d="M168 202l20 -4M170 209l14 -3" strokeWidth="3.4" />
        {/* Метелик */}
        <path d="M114 142L84 126V160zM114 142L146 126V160z" fill="#c22f45" />
        <circle cx="114" cy="143" r="8" fill="#e9b44c" />
      </g>
      <g className="tz-head">
        <g stroke={INK} strokeWidth="6" strokeLinejoin="round" strokeLinecap="round">
          <path key={talk ? "talk" : "calm"} className="tz-beak" data-mouth={talk ? "0 21 deg" : undefined} d="M146 86Q176 88 202 96 178 112 146 104z" fill="#d9722b" />
          <path d="M146 68Q186 66 212 88 178 98 146 94z" fill="#f79b3e" />
          <path d="M84 40H160M98 38V6Q122 -4 146 6V38z" fill="#2f2230" strokeWidth="9" />
          <path d="M98 29H146" stroke="#c22f45" strokeWidth="9" strokeLinecap="butt" />
          {shut ? (
            <path d="M112 70q9 -12 18 0" fill="none" />
          ) : (
            <>
              <circle cx="122" cy="68" r={mood === "shock" ? 15 : 12} fill="#fff" />
              <circle cx={mood === "shock" ? 124 : 126} cy="69" r="3" fill={INK} />
              {mood === "sly" && <path d="M107 62h30" strokeWidth="9" />}
            </>
          )}
          <path d={mood === "shock" ? "M108 44l22 -4" : mood === "sly" ? "M108 52l28 6" : "M108 54l24 -4"} fill="none" strokeWidth="5" />
        </g>
      </g>
      {mic && (
        <g stroke={INK} strokeWidth="5" strokeLinecap="round">
          <path d="M212 128V286M192 290h40" stroke="#c9c2cf" strokeWidth="8" />
          <rect x="201" y="104" width="22" height="34" rx="11" fill="#6c6478" />
        </g>
      )}
    </svg>
  );
}

// ---------- Дуелянти ----------

const Shoes = ({ c }: { c: string }) => (
  <g stroke={INK} strokeWidth="5" strokeLinejoin="round">
    <path d="M44 186v24M96 186v24" stroke="#4a3140" strokeWidth="17" />
    <path d="M18 222q2 -16 22 -16h14v16zM86 222V206h14q20 0 22 16z" fill={c} />
  </g>
);

/** Ніхто не знає, хто всередині. font-size = висота */
export function Sack({ side, antic, size = 34 }: { side: 0 | 1; antic?: DuelAnticView; size?: number }) {
  return (
    <div className="tz-body" style={{ fontSize: u(size) }} data-testid="duel-sack">
      <div key={antic?.n ?? 0} className="tz-antic" data-kind={antic?.n ? antic.kind : undefined}>
        <svg viewBox="0 0 140 226" aria-hidden>
          <Shoes c={side ? "#c22f45" : "#3f6b4a"} />
          {side ? (
            <g stroke={INK} strokeWidth="5" strokeLinejoin="round">
              <path d="M70 6Q112 8 116 60L134 186 116 178 104 194 88 182 70 196 52 182 36 194 24 178 6 186 24 60Q28 8 70 6z" fill="#f3efe4" />
              <path d="M36 34H104M25 66H115M20 100H120M14 134H126M10 164H130M48 12L38 188M92 12L102 188M70 8V194" stroke="#4d8ac0" strokeWidth="6" opacity=".75" />
              <path d="M70 6Q112 8 116 60L134 186 116 178 104 194 88 182 70 196 52 182 36 194 24 178 6 186 24 60Q28 8 70 6z" fill="none" />
              <path className="tz-hand" d="M116 92Q140 84 138 58 128 48 118 58" fill="#f3efe4" />
            </g>
          ) : (
            <g stroke={INK} strokeWidth="5" strokeLinejoin="round">
              <path d="M40 8L58 30H84L102 8Q88 2 70 8 54 2 40 8z" fill="#b98247" />
              <path d="M56 32Q18 46 16 106 6 180 26 196 70 206 114 196 134 180 124 106 122 46 84 32z" fill="#cf9a5a" />
              <path d="M52 32q18 9 36 0" stroke="#7a3f22" strokeWidth="8" fill="none" />
              <path d="M84 138l28 -6 5 26-28 5z" fill="#9c6b3a" />
              <path d="M82 142l-6 1M86 158l-6 1M100 133l-1 -6M106 162l1 6" strokeWidth="3" />
              <text x="60" y="126" fontSize="17" fontWeight="900" textAnchor="middle" fill="#7a3f22" stroke="none" transform="rotate(-5 60 126)">
                БУЛЬБА
              </text>
              <path className="tz-hand" d="M122 104Q144 92 138 66 126 58 118 70" fill="#cf9a5a" />
            </g>
          )}
          <g className="tz-eyes">
            <ellipse cx="50" cy="74" rx="17" ry="13" fill={INK} />
            <ellipse cx="92" cy="74" rx="17" ry="13" fill={INK} />
            <g className="tz-pupils" fill="#fff">
              <circle cx="50" cy="74" r="8.4" />
              <circle cx="92" cy="74" r="8.4" />
              <g fill={INK}>
                <circle cx={side ? 47 : 53} cy="75" r="3.8" />
                <circle cx={side ? 89 : 95} cy="75" r="3.8" />
              </g>
            </g>
          </g>
        </svg>
      </div>
    </div>
  );
}

/** Той самий артист без мішка */
export function Star({ avatar, pose = "idle", size = 34, splat = 0 }: { avatar: number; pose?: "idle" | "win" | "lose"; size?: number; splat?: number }) {
  const c = AVATARS[avatar]?.color ?? "#c22f45";
  return (
    <div className="tz-body tz-star" data-pose={pose} style={{ fontSize: u(size), "--c": c } as CSSProperties}>
      <svg viewBox="0 0 140 226" aria-hidden>
        <Shoes c={c} />
        <g stroke={INK} strokeWidth="5" strokeLinejoin="round" strokeLinecap="round">
          <path d="M34 150H106L110 196H78L70 178 62 196H30z" fill="#4a3140" />
          <path d="M46 94Q26 100 28 158H112Q114 100 94 94z" fill="#fff8ea" />
          {/* Вишиванка */}
          <path d="M56 94V142H84V94" fill="none" stroke="none" />
          <path d="M58 98h24v44H58z" fill="#fff" stroke="none" />
          <path d="M60 102l5 5 5 -5 5 5 5 -5M60 114l5 5 5 -5 5 5 5 -5M60 126l5 5 5 -5 5 5 5 -5M60 138l5 5 5 -5 5 5 5 -5" stroke={c} strokeWidth="4" fill="none" />
          {pose === "win" ? (
            <path d="M38 106Q14 92 10 58M102 106Q126 92 130 58" stroke={INK} strokeWidth="23" fill="none" />
          ) : pose === "lose" ? (
            <path d="M36 108Q22 130 26 160M104 108Q118 130 114 160" stroke={INK} strokeWidth="23" fill="none" />
          ) : (
            <path d="M36 108Q14 126 34 144M104 108Q126 126 106 144" stroke={INK} strokeWidth="23" fill="none" />
          )}
          {pose === "win" ? (
            <path d="M38 106Q14 92 10 58M102 106Q126 92 130 58" stroke="#fff8ea" strokeWidth="13" fill="none" />
          ) : pose === "lose" ? (
            <path d="M36 108Q22 130 26 160M104 108Q118 130 114 160" stroke="#fff8ea" strokeWidth="13" fill="none" />
          ) : (
            <path d="M36 108Q14 126 34 144M104 108Q126 126 106 144" stroke="#fff8ea" strokeWidth="13" fill="none" />
          )}
        </g>
      </svg>
      <Ball avatar={avatar} />
      {Array.from({ length: splat }, (_, i) => (
        <Splat key={i} style={{ left: `${[12, 48, 26][i]}%`, top: `${[16, 52, 66][i]}%`, animationDelay: `${0.35 + i * 0.22}s` }} />
      ))}
    </div>
  );
}

const Splat = ({ style }: { style: CSSProperties }) => (
  <svg className="tz-splat" viewBox="0 0 60 70" style={style} aria-hidden>
    <path d="M30 6q7 9 14 5 6 10-1 15 13 2 13 11-10 1-12 8 5 8-3 13-4 -5-7 -4v14h-5V54q-8 6-14 2 2 -8-3 -11-8 0-9 -9 9 0 11 -7-5 -9 3 -14 7 4 13 -9z" fill="#d8372b" stroke={INK} strokeWidth="3" strokeLinejoin="round" />
    <circle cx="27" cy="27" r="3" fill="#ffb199" />
    <circle cx="37" cy="35" r="2.4" fill="#ffb199" />
  </svg>
);

/** Квітка = голос; суперголос — сонях */
export function Flower({ big, i = 0, from = 0, delay = 0 }: { big?: boolean; i?: number; from?: number; delay?: number }) {
  const c = ["#ff6f91", "#ffd257", "#8ec5ff", "#ff9a5c", "#d9a2ff"][i % 5];
  return (
    <svg className="tz-flower" viewBox="0 0 60 110" data-big={big} style={{ "--x": u(from), "--d": `${delay}s`, "--r": `${(i % 5) * 12 - 24}deg` } as CSSProperties} aria-hidden>
      <path d="M30 34Q26 74 32 108M31 74q-20 -14-24 2 14 10 24 -2" stroke="#2f7a4b" strokeWidth="5" fill="#3e9460" />
      {Array.from({ length: big ? 12 : 6 }, (_, k) => (
        <ellipse key={k} cx="30" cy={big ? 9 : 13} rx={big ? 6 : 9} ry={big ? 13 : 12} fill={big ? "#ffc83a" : c} stroke={INK} strokeWidth="2.4" transform={`rotate(${(k * 360) / (big ? 12 : 6)} 30 30)`} />
      ))}
      <circle cx="30" cy="30" r={big ? 11 : 7} fill={big ? "#5b2f1c" : "#fff3c4"} stroke={INK} strokeWidth="2.4" />
    </svg>
  );
}

/** Головний приз: трилітрова банка огірків */
export const Trophy = ({ w = 14 }: { w?: number }) => (
  <svg className="tz-trophy" viewBox="0 0 100 130" style={{ width: u(w) }} aria-hidden>
    <g stroke={INK} strokeWidth="5" strokeLinejoin="round">
      <path d="M24 28Q8 40 8 58V112Q8 124 22 124H78Q92 124 92 112V58Q92 40 76 28z" fill="#cfe9d2" />
      <g fill="#5f9a46" strokeWidth="4">
        <path d="M24 56q12 -10 18 4l4 46q-10 10-20 0z" />
        <path d="M50 52q14 -8 18 6l-4 50q-10 8-18 -2z" />
        <path d="M72 66q10 -4 12 8l-4 32q-6 6-12 0z" />
      </g>
      <rect x="18" y="10" width="64" height="20" rx="5" fill="#e9b44c" />
      <path d="M20 74H80V98H20z" fill="#fff8ea" strokeWidth="4" />
    </g>
    <text x="50" y="92" fontSize="16" fontWeight="900" textAnchor="middle" fill="#c22f45">
      №1
    </text>
  </svg>
);

/** За завісою: видно лише черевики, а коли жарт готовий — у щілину вистромлюється голова */
export function Behind({ avatar, name, done, offline, i }: { avatar: number; name: string; done?: boolean; offline?: boolean; i: number }) {
  const c = AVATARS[avatar]?.color ?? "#c22f45";
  return (
    <div className="tz-behind" data-done={done} data-offline={offline} style={{ "--d": `${-i * 0.37}s` } as CSSProperties} data-testid="duel-behind">
      <div className="tz-slit">
        <Ball avatar={avatar} />
      </div>
      <svg viewBox="0 0 140 44" aria-hidden>
        <g stroke={INK} strokeWidth="5" strokeLinejoin="round">
          <g className="tz-foot">
            <path d="M44 -6v26" stroke="#4a3140" strokeWidth="17" />
            <path d="M16 38q2 -20 24 -20h14v20z" fill={c} />
          </g>
          <g className="tz-foot">
            <path d="M96 -6v26" stroke="#4a3140" strokeWidth="17" />
            <path d="M86 38V18h14q22 0 24 20z" fill={c} />
          </g>
        </g>
      </svg>
      <span>{name}</span>
    </div>
  );
}
