import type { ReactNode } from "react";
import { TR_INK } from "./exhibits";

/** Люди музею: гід, відвідувачі, сторож. Голова радіусом 34 у точці (0, 0); фігури стоять на y = 0 */
export const TR_COLORS = ["#d8573f", "#3f8fc4", "#e8b04a", "#4fa362", "#9567b5", "#ee8336", "#2f9e8f", "#d8659b", "#93a23a", "#6d7d96"];
const SKIN = ["#f3c9a4", "#e2a67c", "#f7d7b8", "#c98a5e", "#f3c9a4", "#8f5a3c", "#f7d7b8", "#e2a67c", "#f3c9a4", "#c98a5e"];
const HAIR = ["#3a2a2a", "#8a4d1c", "#2b2338", "#5a2f1e", "#c9c3b8", "#3a2a2a", "#d99a3a", "#c93f3a", "#6b4a2a", "#8d8794"];
export const lookColor = (i: number) => TR_COLORS[((i % 10) + 10) % 10];

export type Mood = "ok" | "talk" | "nervous" | "alert" | "joy" | "sad";

const Ink = ({ children, w = 4.5 }: { children: ReactNode; w?: number }) => (
  <g stroke={TR_INK} strokeWidth={w} strokeLinejoin="round" strokeLinecap="round">
    {children}
  </g>
);

function Hat({ i, back }: { i: number; back?: boolean }) {
  const h = HAIR[i];
  const c = TR_COLORS[i];
  switch (i) {
    case 0:
      return <path d="M-38-12C-52-34-22-54 8-50C40-48 52-30 38-14C14-22-14-22-38-12ZM4-50l4-10" fill={c} />;
    case 1:
      return (
        <>
          <circle cx="0" cy="-46" r="16" fill={h} />
          <path d="M-36 0C-42-34-18-40 0-40C18-40 42-34 36 0C28-20-28-20-36 0Z" fill={h} />
        </>
      );
    case 2:
      return (
        <>
          <path d="M-36-8C-36-46 36-46 36-8Z" fill={c} />
          {back ? <path d="M-14-9C-12-24 12-24 14-9Z" fill={h} /> : <path d="M-38-8C-20-18 30-18 54-6C40 0 0-4-38-8Z" fill={c} />}
        </>
      );
    case 3:
      return <path d="M-34 4C-56 0-54-26-42-28C-46-50-20-58-10-48C0-62 28-58 30-42C52-42 56-14 42-8C46 2 40 8 34 4C32-16 16-22 0-20C-16-22-32-16-34 4Z" fill={h} />;
    case 4:
      return (
        <>
          <path d="M-36 0C-40-52 40-52 36 0" fill="none" strokeWidth={9} />
          <path d="M-36 0C-40-52 40-52 36 0" fill="none" stroke={c} strokeWidth={3} />
          <path d="M-44-10h14v26h-14ZM30-10h14v26H30Z" fill={c} />
        </>
      );
    case 5:
      return (
        <>
          <path d="M-60-12C-30-24 30-24 60-12C40 0-40 0-60-12Z" fill="#f2d58a" />
          <path d="M-28-18C-26-54 26-54 28-18C10-24-10-24-28-18Z" fill="#f2d58a" />
          <path d="M-28-20C-10-28 10-28 28-20" fill="none" stroke={c} strokeWidth={8} />
        </>
      );
    case 6:
      return (
        <>
          <path d="M-36 2C-42-34-18-42 0-42C18-42 42-34 36 2C28-18-10-28-24-14C-30-10-34-4-36 2Z" fill={h} />
          <path d={back ? "M-8-20C-20 10-14 40 0 62C14 40 20 10 8-20Z" : "M32-20C62-24 66 20 50 44C46 20 40 4 30-4Z"} fill={h} />
          <circle cx={back ? 0 : 34} cy={-16} r="7" fill={c} />
        </>
      );
    case 7:
      return <path d="M-8-30L-20-62L-4-52L4-72L12-52L28-60L16-30Z" fill={h} />;
    case 8:
      return (
        <>
          <path d="M-37-6C-38-50 38-50 37-6Z" fill={c} />
          <path d="M-40-16H40V-2H-40Z" fill="#fbf6ea" />
          <circle cx="0" cy="-48" r="11" fill="#fbf6ea" />
        </>
      );
    default:
      return back ? (
        <path d="M-38 6C-44-44 44-44 38 6C30 34 12 42 0 50C-12 42-30 34-38 6Z" fill={c} />
      ) : (
        <>
          <path d="M-38 10C-46-46 46-46 38 10C34 30 18 40 8 40L0 34L-8 40C-18 40-34 30-38 10ZM-24 6C-24 26-10 32 0 32C10 32 24 26 24 6C24-18-24-18-24 6Z" fill={c} fillRule="evenodd" />
          <path d="M0 36l-14 16 14-6 14 6Z" fill={c} />
        </>
      );
  }
}

/** Голова: обличчям чи потилицею */
export function Head({ i: n, back, mood = "ok" }: { i: number; back?: boolean; mood?: Mood }) {
  const i = ((n % 10) + 10) % 10;
  const bald = i === 4 || i === 7;
  return (
    <Ink>
      <path d="M-34 2h-6a7 9 0 0 0 6 14ZM34 2h6a7 9 0 0 1-6 14Z" fill={SKIN[i]} />
      <path d="M-34-4C-34-44 34-44 34-4C34 24 18 37 0 37C-18 37-34 24-34-4Z" fill={SKIN[i]} />
      {back ? (
        !bald && i !== 9 && <path d="M-35 0C-38-46 38-46 35 0C34 20 20 30 0 30C-20 30-34 20-35 0Z" fill={HAIR[i]} />
      ) : (
        <Face mood={mood} />
      )}
      <Hat i={i} back={back} />
    </Ink>
  );
}

function Face({ mood }: { mood: Mood }) {
  if (mood === "joy")
    return (
      <>
        <path d="M-20-2Q-13-11-6-2M6-2Q13-11 20-2" fill="none" />
        <path d="M-12 11H12C12 26-12 26-12 11Z" fill="#7d2433" strokeWidth={3.5} />
      </>
    );
  const alert = mood === "alert";
  const nervous = mood === "nervous";
  return (
    <>
      <path d={alert ? "M-22-16L-6-12M6-22Q14-28 23-20" : nervous || mood === "sad" ? "M-22-14L-7-19M7-19L22-14" : "M-21-16Q-14-20-7-16M7-16Q14-20 21-16"} fill="none" />
      <circle cx="-13" cy="-2" r={alert ? 6 : 7.5} fill="#fff" strokeWidth={3} />
      <circle cx="13" cy="-2" r={alert ? 9 : 7.5} fill="#fff" strokeWidth={3} />
      <circle className="tr-eyes" cx={nervous ? -10 : -12} cy="-1" r="3.4" fill={TR_INK} strokeWidth={0} />
      <circle className="tr-eyes" cx={nervous ? 16 : 14} cy="-1" r="3.4" fill={TR_INK} strokeWidth={0} />
      <path d="M-2 6q4 4 6 0" fill="none" strokeWidth={3} />
      {mood === "talk" || nervous ? (
        <path className="tr-mouth" d="M-9 16C-9 11 9 11 9 16C9 26-9 26-9 16Z" fill="#7d2433" strokeWidth={3.5} />
      ) : alert ? (
        <path d="M-8 20Q0 14 9 18" fill="none" />
      ) : mood === "sad" ? (
        <path d="M-10 22Q0 14 10 22" fill="none" />
      ) : (
        <path d="M-9 17Q0 23 9 17" fill="none" />
      )}
      {nervous && <path className="tr-sweat" d="M27-18c-6 9-4 14 0 14s6-5 0-14Z" fill="#9fd6f0" strokeWidth={2.5} />}
    </>
  );
}

/** Відвідувач зі спини; почув щось дивне — обертається */
export function Visitor({ i: n, alert, mood }: { i: number; alert?: boolean; mood?: Mood }) {
  const i = ((n % 10) + 10) % 10;
  return (
    <g>
      <Ink w={5}>
        <path d="M-74 40C-76-40-52-68-22-72H22C52-68 76-40 74 40Z" fill={TR_COLORS[i]} />
        <path d="M-12-84H12V-66C6-60-6-60-12-66Z" fill={SKIN[i]} />
        {!alert && !mood && <path d="M-26-70Q0-52 26-70" fill="none" />}
        {alert && (
          <>
            <path d="M44-34C70-44 78-70 74-94" fill="none" strokeWidth={24} />
            <path d="M44-34C70-44 78-70 74-94" fill="none" stroke={TR_COLORS[i]} strokeWidth={14} />
            <circle cx="72" cy="-102" r="10" fill={SKIN[i]} />
            <path d="M72-108V-126" strokeWidth={9} />
            <circle cx="72" cy="-146" r="21" fill="#cfeaf2" />
            <path d="M60-152q5-9 13-9" fill="none" stroke="#fff" strokeWidth={5} />
          </>
        )}
      </Ink>
      <g transform="translate(0 -114)">
        <g className={alert ? "" : "tr-nod"} style={{ animationDelay: `${-i * 0.7}s` }}>
          <Head i={i} back={!alert && !mood} mood={mood ?? "alert"} />
        </g>
      </g>
      {alert && (
        <text className="tr-pop" x="-52" y="-150" fontSize="54" fontWeight={900} textAnchor="middle" fill="#ffd23f" stroke={TR_INK} strokeWidth={9} paintOrder="stroke" fontFamily="'Unbounded Variable', sans-serif">
          ?!
        </text>
      )}
    </g>
  );
}

/** Гід в уніформі, з указкою */
export function Guide({ i: n, mood = "ok", point = true }: { i: number; mood?: Mood; point?: boolean }) {
  const i = ((n % 10) + 10) % 10;
  return (
    <g>
      <ellipse cx="0" cy="2" rx="62" ry="9" fill="#000" opacity={0.22} />
      <Ink w={5}>
        <path d="M-26-92L-30-6H-4L0-70L4-6H30L26-92Z" fill="#3a3550" />
        <path d="M-32-8H-2V2H-40C-42-4-38-8-32-8ZM32-8H2V2H40C42-4 38-8 32-8Z" fill="#2b2338" />
        {/* Рука з теки */}
        <path d="M-34-158C-58-140-56-112-34-100" fill="none" strokeWidth={26} />
        <path d="M-34-158C-58-140-56-112-34-100" fill="none" stroke="#2f5d6b" strokeWidth={16} />
        <path d="M-42-178C-34-184-14-186 0-186S34-184 42-178C46-140 42-100 36-82H-36C-42-100-46-140-42-178Z" fill="#2f5d6b" />
        <path d="M-16-186L0-150L16-186Z" fill="#fbf6ea" />
        <path d="M-5-176H5L9-138L0-126L-9-138Z" fill={TR_COLORS[i]} />
        <path d="M-16-186L-24-160L0-128L24-160L16-186" fill="none" />
        <path d="M14-150H36V-134H14Z" fill="#ffd96b" strokeWidth={3.5} />
        <path d="M18-142h14" strokeWidth={3} />
        <circle cx="0" cy="-110" r="3" fill={TR_INK} />
        <path d="M-58-128H-22V-84H-58Z" fill="#fbf6ea" strokeWidth={4} />
        <path d="M-52-118h24M-52-108h24M-52-98h16" strokeWidth={3} stroke="#8d8794" />
        <circle cx="-30" cy="-98" r="9" fill={SKIN[i]} />
        <g className={mood === "talk" || mood === "nervous" ? "tr-point" : ""} style={{ transformOrigin: "36px -164px" }}>
          {point && (
            <>
              <path d="M88-178L156-214" strokeWidth={11} />
              <path d="M88-178L156-214" stroke="#c98a45" strokeWidth={5} />
            </>
          )}
          <path d={point ? "M34-164C52-150 70-158 88-176" : "M34-164C54-144 54-120 40-100"} fill="none" strokeWidth={26} />
          <path d={point ? "M34-164C52-150 70-158 88-176" : "M34-164C54-144 54-120 40-100"} fill="none" stroke="#2f5d6b" strokeWidth={16} />
          <circle cx={point ? 92 : 38} cy={point ? -180 : -96} r="10" fill={SKIN[i]} />
        </g>
        <path d="M-10-198H10V-182C4-176-4-176-10-182Z" fill={SKIN[i]} />
      </Ink>
      <g transform="translate(0 -228)">
        <g className="tr-nod">
          <Head i={i} mood={mood} />
        </g>
      </g>
    </g>
  );
}

/** Сторож: спить, одним оком чує або вже на ногах */
export function Guard({ level }: { level: 0 | 1 | 2 }) {
  return (
    <g>
      <ellipse cx="4" cy="2" rx="74" ry="9" fill="#000" opacity={0.22} />
      <Ink w={5}>
        <path d="M-52-150V0M-52-66H34V0" fill="none" strokeWidth={13} />
        <path d="M-52-150V-2M-52-66H34V-2" fill="none" stroke="#a5643a" strokeWidth={5} />
        <path d="M-30-66H30C48-66 52-54 52-40V-4H28V-38H-30Z" fill="#3a3550" />
        <path d="M24-10H52C64-10 66 0 60 2H24Z" fill="#2b2338" />
        <path d="M-38-56C-46-110-34-138 0-138C36-138 44-108 38-56Z" fill="#4a5a86" />
        <path d="M0-138V-58" strokeWidth={3.5} />
        <circle cx="0" cy="-112" r="3" fill="#ffd96b" strokeWidth={2.5} />
        <circle cx="0" cy="-88" r="3" fill="#ffd96b" strokeWidth={2.5} />
        <path d="M-30-116C-46-90-20-70 6-74" fill="none" strokeWidth={22} />
        <path d="M-30-116C-46-90-20-70 6-74" fill="none" stroke="#4a5a86" strokeWidth={12} />
        <circle cx="10" cy="-74" r="9" fill="#e2a67c" />
      </Ink>
      <g transform={level ? "translate(2 -170)" : "translate(12 -160) rotate(20)"}>
        <Ink>
          <path d="M-34-4C-34-44 34-44 34-4C34 24 18 37 0 37C-18 37-34 24-34-4Z" fill="#e2a67c" />
          {level === 0 ? (
            <path d="M-21-2Q-14 4-7-2M7-2Q14 4 21-2" fill="none" />
          ) : (
            <>
              {level === 1 ? <path d="M-21-2Q-14 4-7-2" fill="none" /> : <circle cx="-13" cy="-3" r="8" fill="#fff" strokeWidth={3} />}
              <circle cx="13" cy="-3" r="8" fill="#fff" strokeWidth={3} />
              {level === 2 && <circle cx="-16" cy="-3" r="3.4" fill={TR_INK} strokeWidth={0} />}
              <circle cx="10" cy="-3" r="3.4" fill={TR_INK} strokeWidth={0} />
              <path d="M-23-17L-6-14M6-20L23-22" fill="none" />
            </>
          )}
          <path d="M0 6C-10 0-26 4-28 14C-20 12-10 18 0 14C10 18 20 12 28 14C26 4 10 0 0 6Z" fill="#c9c3b8" strokeWidth={3.5} />
          <path d="M-38-16C-40-50 40-50 38-16Z" fill="#3b4a6b" />
          <path d="M-40-18C-20-26 34-26 48-10C30-6-10-10-40-18Z" fill="#2b2338" />
          <circle cx="0" cy="-32" r="6" fill="#ffd96b" strokeWidth={3} />
        </Ink>
      </g>
      {level === 0 && (
        <g fill="#fbf6ea" stroke={TR_INK} strokeWidth={5} paintOrder="stroke" fontWeight={900} fontFamily="'Unbounded Variable', sans-serif">
          <text className="tr-z" x="56" y="-196" fontSize="24">
            z
          </text>
          <text className="tr-z" x="76" y="-222" fontSize="32" style={{ animationDelay: "-1s" }}>
            z
          </text>
        </g>
      )}
    </g>
  );
}

/** Голова в рядку чи картці */
export function HeadIcon({ i, size, mood, className = "" }: { i: number; size: number; mood?: Mood; className?: string }) {
  return (
    <svg viewBox="-58 -66 116 116" width={size} height={size} className={`shrink-0 ${className}`} aria-hidden>
      <Head i={i} mood={mood} />
    </svg>
  );
}
