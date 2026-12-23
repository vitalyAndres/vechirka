import { useEffect, useRef, type RefObject } from "react";
import type { RevClip } from "@vechirka/shared";
import type { Sound } from "./player";

/** Що зараз робить магнітофон */
export interface DeckMove {
  /** −1 — крутиться назад, 1 — уперед, 0 — стоїть */
  dir: -1 | 0 | 1;
  rate: number;
  lamp: "rec" | "back" | "play" | null;
  clip: RevClip | null;
  label: string;
}

interface Props {
  move: DeckMove;
  sound: RefObject<{ sound: Sound | null } | null>;
  /** Рівень мікрофона, 0…1 */
  mic: () => number;
  /** Скільки плівки вже перейшло на правий бік, 0…1 */
  spent: number;
  seconds: number | null;
}

const L = { x: 268, y: 236 };
const R = { x: 832, y: 236 };
const BARS = 72;
const WIN = { x: 312, y: 566, w: 476, h: 128 };

/** Котушка: алюмінієві щоки з трьома вирізами, крізь які видно плівку */
function Reel({ at, pack, spin, alb }: { at: { x: number; y: number }; pack: number; spin: RefObject<SVGGElement | null>; alb?: string }) {
  return (
    <g transform={`translate(${at.x} ${at.y})`} data-alb={alb}>
      <ellipse cx="6" cy="16" rx="196" ry="194" fill="#0005" />
      <circle r="194" fill="#8f948f" />
      <circle r="190" fill="#23211f" />
      <circle r={pack} fill="#5a3018" />
      {[0.2, 0.42, 0.64, 0.86].map((k) => (
        <circle key={k} r={70 + (pack - 70) * k} fill="none" stroke="#7c4a28" strokeWidth="1.5" opacity="0.6" />
      ))}
      <g ref={spin}>
        {/* Щока: кільце, три широкі спиці, маточина */}
        <circle r="184" fill="none" stroke="url(#rv-alu)" strokeWidth="17" />
        {[0, 120, 240].map((a) => (
          <path key={a} transform={`rotate(${a})`} d="M-24 -52L-44 -178Q0 -190 44 -178L24 -52Z" fill="url(#rv-alu)" stroke="#6f7470" strokeWidth="1.5" />
        ))}
        <circle r="66" fill="url(#rv-alu)" stroke="#6f7470" strokeWidth="2" />
        <path d="M0 -118l13 20h-26z" fill="#d9552c" />
        <circle r="30" fill="#2a2c2c" />
        {[0, 120, 240].map((a) => (
          <rect key={a} transform={`rotate(${a})`} x="-5" y="-29" width="10" height="17" rx="2" fill="#c9cdc6" />
        ))}
        <circle r="9" fill="#c9cdc6" />
      </g>
      <path d="M-150 -92A176 176 0 0 1 -40 -171" stroke="#fff" strokeWidth="9" strokeLinecap="round" fill="none" opacity="0.35" />
    </g>
  );
}

/** Стрілковий індикатор */
function Meter({ x, needle, label }: { x: number; needle: RefObject<SVGGElement | null>; label: string }) {
  return (
    <g transform={`translate(${x} 566)`}>
      <rect width="206" height="128" rx="10" fill="#1b1512" />
      <rect x="7" y="7" width="192" height="114" rx="6" fill="url(#rv-vu)" />
      <path d="M32 74A98 98 0 0 1 137 43" fill="none" stroke="#2a1b10" strokeWidth="4" />
      <path d="M137 43A98 98 0 0 1 174 74" fill="none" stroke="#c23616" strokeWidth="8" />
      {[-46, -31, -16, 0, 15, 29, 43].map((a) => (
        <path key={a} d="M103 34V24" stroke={a > 18 ? "#c23616" : "#2a1b10"} strokeWidth="3" transform={`rotate(${a} 103 132)`} />
      ))}
      <text x="103" y="92" textAnchor="middle" fontSize="19" fontWeight="700" fill="#5d4024">
        {label}
      </text>
      <g ref={needle} style={{ transformOrigin: "103px 132px", transform: "rotate(-50deg)" }}>
        <path d="M103 121V30" stroke="#160d08" strokeWidth="3.5" strokeLinecap="round" />
      </g>
      <path d="M7 104H199V115a6 6 0 0 1-6 6H13a6 6 0 0 1-6-6Z" fill="#1b1512" />
      <path d="M14 14H120L80 60H14Z" fill="#fff" opacity="0.13" />
    </g>
  );
}

function Lamp({ x, y, on, color, label }: { x: number; y: number; on: boolean; color: string; label: string }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      {on && <circle r="30" fill={color} opacity="0.32" />}
      <circle r="13" fill="#2b1f18" />
      <circle r="9.5" fill={on ? color : "#5b4a3d"} />
      {on && <circle cx="-3" cy="-3" r="3" fill="#fff" opacity="0.9" />}
      <text x="24" y="6.5" fontSize="19" fontWeight="700" fill={on ? "#221611" : "#8f7a5c"}>
        {label}
      </text>
    </g>
  );
}

/** Бобінний магнітофон: котушки, лічильник, індикатори й віконце з хвилею */
export function Deck({ move, sound, mic, spent, seconds }: Props) {
  const left = useRef<SVGGElement>(null);
  const right = useRef<SVGGElement>(null);
  const vuL = useRef<SVGGElement>(null);
  const vuR = useRef<SVGGElement>(null);
  const lit = useRef<SVGRectElement>(null);
  const head = useRef<SVGPathElement>(null);
  const live = useRef<SVGGElement>(null);
  const now = useRef({ move, mic });
  now.current = { move, mic };

  useEffect(() => {
    let id = 0;
    let angle = 0;
    let speed = 0;
    let vu = 0;
    let vu2 = 0;
    let last = performance.now();
    const trail = new Array<number>(BARS).fill(0);
    let step = 0;
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const frame = (t: number) => {
      const dt = Math.min(0.06, (t - last) / 1000);
      last = t;
      const { move: m, mic: level } = now.current;
      const s = sound.current?.sound ?? null;
      // Мотор розганяється й зупиняється не миттєво
      speed += (m.dir * m.rate * (calm ? 24 : 150) - speed) * Math.min(1, dt * 7);
      angle += speed * dt;
      left.current?.setAttribute("transform", `rotate(${angle.toFixed(2)})`);
      right.current?.setAttribute("transform", `rotate(${(angle * 1.18 + 40).toFixed(2)})`);
      const loud = m.lamp === "rec" ? level() : s && m.dir ? s.level() : 0;
      vu += (loud - vu) * Math.min(1, dt * (loud > vu ? 18 : 5));
      vu2 += (loud * 0.93 - vu2) * Math.min(1, dt * (loud > vu2 ? 13 : 4.4));
      if (vuL.current) vuL.current.style.transform = `rotate(${-50 + vu * 98}deg)`;
      if (vuR.current) vuR.current.style.transform = `rotate(${-50 + vu2 * 98}deg)`;
      // Плівка назад — читаємо хвилю справа наліво
      const p = s && m.clip ? s.progress() : 0;
      const w = WIN.w - 28;
      lit.current?.setAttribute("x", String(m.dir < 0 ? WIN.x + 14 + w * (1 - p) : WIN.x + 14));
      lit.current?.setAttribute("width", String(w * p));
      const hx = WIN.x + 14 + w * (m.dir < 0 ? 1 - p : p);
      head.current?.setAttribute("transform", `translate(${hx.toFixed(1)} 0)`);
      if (head.current) head.current.style.opacity = m.clip && m.dir ? "1" : "0";
      if (m.lamp === "rec" && live.current) {
        step += dt;
        if (step > 0.045) {
          step = 0;
          trail.push(loud);
          trail.shift();
          const bars = live.current.children;
          for (let i = 0; i < bars.length; i++) {
            const h = 4 + trail[i] * 84;
            bars[i].setAttribute("height", h.toFixed(1));
            bars[i].setAttribute("y", (WIN.y + 60 - h / 2).toFixed(1));
          }
        }
      } else trail.fill(0);
      id = requestAnimationFrame(frame);
    };
    id = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(id);
  }, [sound]);

  const digits = seconds === null ? "––" : String(Math.min(99, seconds)).padStart(2, "0");
  const step = (WIN.w - 28) / BARS;
  // Зворотний запис малюємо так, як звучить оригінал, а головка їде назад
  const wave = move.clip ? (move.lamp === "back" ? [...move.clip.peaks].reverse() : move.clip.peaks) : null;
  const bars = (fill: string) =>
    wave?.map((p, i) => {
      const h = 4 + p * 0.84;
      return <rect key={i} x={WIN.x + 14 + (i * (WIN.w - 28)) / wave.length} y={WIN.y + 60 - h / 2} width={step * 0.62} height={h} rx="1.5" fill={fill} />;
    });
  return (
    <svg viewBox="0 0 1100 730" className="h-full w-full" style={{ filter: "drop-shadow(0 16px 18px #000a)" }}>
      <defs>
        <linearGradient id="rv-alu" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#f2f2ea" />
          <stop offset="0.5" stopColor="#b9beb7" />
          <stop offset="1" stopColor="#e2e3db" />
        </linearGradient>
        <linearGradient id="rv-face" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#f3e7ca" />
          <stop offset="1" stopColor="#d6c397" />
        </linearGradient>
        <linearGradient id="rv-wood" x1="0" y1="0" x2="1" y2="0.2">
          <stop offset="0" stopColor="#8b5230" />
          <stop offset="0.5" stopColor="#6a3c20" />
          <stop offset="1" stopColor="#7d4828" />
        </linearGradient>
        <linearGradient id="rv-vu" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffe9a8" />
          <stop offset="1" stopColor="#f0b95a" />
        </linearGradient>
        <clipPath id="rv-lit">
          <rect ref={lit} x={WIN.x} y={WIN.y} width="0" height={WIN.h} />
        </clipPath>
      </defs>
      <rect width="1100" height="730" rx="24" fill="url(#rv-wood)" />
      {[70, 190, 330, 480, 610].map((y, i) => (
        <path key={y} d={`M0 ${y}q14 ${i % 2 ? 18 : -14} 26 0M1074 ${y + 24}q12 ${i % 2 ? -16 : 14} 26 2`} stroke="#4a2917" strokeWidth="2" fill="none" opacity="0.6" />
      ))}
      <rect x="26" y="18" width="1048" height="694" rx="12" fill="url(#rv-face)" />
      <rect x="26" y="530" width="1048" height="182" rx="12" fill="#c4ad7c" opacity="0.55" />
      {[
        [48, 40],
        [1052, 40],
        [48, 508],
        [1052, 508],
      ].map(([x, y]) => (
        <g key={`${x}${y}`} transform={`translate(${x} ${y})`}>
          <circle r="8" fill="#9b8a66" />
          <path d="M-5 -3L5 3" stroke="#4e412a" strokeWidth="2.5" />
        </g>
      ))}
      {/* Плівка: з котушки повз ролики й головки на другу */}
      <path d={`M${L.x - 150} ${L.y + 60}L118 476L410 498H690L982 476L${R.x + 150} ${R.y + 60}`} fill="none" stroke="#54290f" strokeWidth="8" strokeLinejoin="round" />
      <Reel at={L} pack={176 - spent * 74} spin={left} alb="rev-reel" />
      <Reel at={R} pack={102 + spent * 74} spin={right} />
      {[
        [118, 476],
        [982, 476],
      ].map(([x, y]) => (
        <g key={x}>
          <circle cx={x} cy={y} r="22" fill="#2b2f2f" />
          <circle cx={x} cy={y} r="14" fill="url(#rv-alu)" />
        </g>
      ))}
      <rect x="432" y="436" width="236" height="82" rx="10" fill="#2b2f2f" />
      <rect x="440" y="443" width="220" height="30" rx="5" fill="#454b4a" />
      {[476, 550, 624].map((x) => (
        <rect key={x} x={x - 21} y="480" width="42" height="30" rx="5" fill="url(#rv-alu)" />
      ))}
      <text x="550" y="466" textAnchor="middle" fontSize="20" fontWeight="700" fill="#e9dcc0">
        Задом-4000
      </text>
      {/* Лічильник: скільки лишилось секунд */}
      <g transform="translate(550 116)" data-testid="rev-clock">
        <rect x="-59" y="-45" width="118" height="90" rx="10" fill="#1b1512" />
        {[...digits].map((d, i) => (
          <g key={i} transform={`translate(${-26 + i * 52} 0)`}>
            <rect x="-23" y="-36" width="46" height="72" rx="5" fill={seconds !== null && seconds <= 5 ? "#c23616" : "#efe3c6"} />
            <text textAnchor="middle" y="20" fontSize="56" fontWeight="800" fill={seconds !== null && seconds <= 5 ? "#fff3dd" : "#221611"} style={{ fontVariantNumeric: "tabular-nums" }}>
              {d}
            </text>
            <path d="M-23 0H23" stroke="#0004" strokeWidth="2" />
          </g>
        ))}
      </g>
      <Lamp x={500} y={206} on={move.lamp === "rec"} color="#ff3b1f" label="Запис" />
      <Lamp x={500} y={250} on={move.lamp === "back"} color="#ffb52e" label="Навпаки" />
      <Lamp x={500} y={294} on={move.lamp === "play"} color="#3ed598" label="Як є" />
      <Meter x={84} needle={vuL} label="Лівий" />
      <Meter x={810} needle={vuR} label="Правий" />
      <rect x={WIN.x} y={WIN.y} width={WIN.w} height={WIN.h} rx="10" fill="#1b1512" />
      <rect x={WIN.x + 6} y={WIN.y + 6} width={WIN.w - 12} height={WIN.h - 12} rx="6" fill="#0f2422" />
      <path d={`M${WIN.x + 14} ${WIN.y + 60}H${WIN.x + WIN.w - 14}`} stroke="#2f5a53" strokeWidth="2" />
      {move.lamp === "rec" ? (
        <g ref={live}>
          {Array.from({ length: BARS }, (_, i) => (
            <rect key={i} x={WIN.x + 14 + i * step} y={WIN.y + 58} width={step * 0.62} height="4" rx="1.5" fill="#ff6a3d" />
          ))}
        </g>
      ) : (
        <>
          <g opacity="0.95">{bars("#3c7a70")}</g>
          <g clipPath="url(#rv-lit)">{bars(move.lamp === "back" ? "#ffb52e" : "#7ff0c0")}</g>
        </>
      )}
      <path ref={head} d={`M0 ${WIN.y + 8}V${WIN.y + 108}`} stroke="#fff3d6" strokeWidth="3" style={{ opacity: 0 }} />
      <text x={WIN.x + WIN.w / 2} y={WIN.y + WIN.h - 9} textAnchor="middle" fontSize="19" fontWeight="600" fill="#a9d3c8">
        {move.label}
      </text>
    </svg>
  );
}
