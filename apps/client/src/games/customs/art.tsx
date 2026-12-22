import type { CSSProperties } from "react";
import { AVATARS, CUS_LAWS, type CusStamp, type CusTag } from "@vechirka/shared";
import type { PlayerView } from "../../lib/types";

const INK = "#1b2624";

/** Розмір у частках сцени */
export const u = (n: number) => `calc(var(--u) * ${n})`;

export const STAMPS: Record<CusStamp, string> = { pass: "Пройшло", envelope: "Конверт", search: "Обшук" };

export function LawSign({ tag, big, style }: { tag: CusTag; big?: boolean; style?: CSSProperties }) {
  return (
    <div className="cs-law" data-big={big || undefined} style={style}>
      <div>
        <small>Сьогодні заборонено</small>
        <b>усе {CUS_LAWS[tag].what}</b>
      </div>
    </div>
  );
}

/** Обличчя гравця; розмір — будь-яка довжина CSS */
export function Face({ p, size }: { p: PlayerView | undefined; size: string }) {
  const a = AVATARS[p?.avatar ?? 0] ?? AVATARS[0];
  return (
    <span
      className="inline-grid shrink-0 place-items-center rounded-full leading-none"
      style={{ width: size, height: size, fontSize: `calc(${size} * 0.56)`, background: a.color, border: `max(2px, calc(${size} * 0.06)) solid ${INK}`, opacity: p && !p.connected ? 0.5 : 1 }}
    >
      {a.emoji}
    </span>
  );
}

/** Митник: обличчя гравця в службовому кашкеті */
export function Officer({ p, size }: { p: PlayerView | undefined; size: string }) {
  if (!p) return null;
  return (
    <span className="relative inline-block shrink-0" style={{ width: size, height: size }}>
      <Face p={p} size={size} />
      <svg viewBox="0 0 80 44" className="absolute" style={{ left: "-8%", top: "-26%", width: "116%" }} aria-hidden>
        <g stroke={INK} strokeWidth="3.5" strokeLinejoin="round">
          <path d="M8 22C4 4 26 2 40 2s36 2 32 20l-8 6H16z" fill="#2f6b58" />
          <path d="M14 24h52v8H14z" fill="#bf3426" />
          <path d="M12 32q28-7 56 0l-6 8q-22-6-44 0z" fill="#1b2624" />
          <circle cx="40" cy="20" r="6.5" fill="#dca73f" />
        </g>
      </svg>
    </span>
  );
}

export function Envelope({ amount }: { amount: number }) {
  return (
    <svg viewBox="0 0 120 80" role="img" aria-label={`Конверт: ${amount}`}>
      <g stroke={INK} strokeWidth="4" strokeLinejoin="round">
        <path d="M20 26l80-14 6 40-80 14z" fill="#8fc492" />
        <path d="M4 26h108v50H4z" fill="#f3e2b4" />
        <path d="M4 26l54 30 54-30" fill="#e6cd8c" />
      </g>
      <text x="58" y="70" textAnchor="middle" fontFamily="var(--sign)" fontWeight="700" fontSize="27" fill={INK} stroke="#f3e2b4" strokeWidth="6" paintOrder="stroke">
        {amount}
      </text>
    </svg>
  );
}

/** Службовий пес Протокол */
export function Dog({ mood, className, style }: { mood: "bark" | "yawn" | null; className?: string; style?: CSSProperties }) {
  return (
    <svg viewBox="0 0 80 76" className={className} style={style} aria-hidden>
      <g stroke={INK} strokeWidth="3.5" strokeLinejoin="round" strokeLinecap="round">
        <path d="M14 30Q2 34 6 56q8 4 14-8zM66 30q12 4 8 26-8 4-14-8z" fill="#7a4a22" />
        <path d="M14 34q2-22 26-22t26 22-10 36q-16 6-32 0-12-14-10-36z" fill="#c78a4a" />
        <path d="M26 46q14-12 28 0 4 22-14 24-18-2-14-24z" fill="#f3e2c4" />
        <ellipse cx="40" cy="44" rx="7" ry="5" fill={INK} />
        {mood === "yawn" ? (
          <path d="M22 32q5 4 10 0M48 32q5 4 10 0" fill="none" />
        ) : (
          <>
            <circle cx="28" cy="32" r="2.6" fill={INK} />
            <circle cx="52" cy="32" r="2.6" fill={INK} />
            {mood === "bark" && <path d="M20 24l12 3M60 24l-12 3" fill="none" />}
          </>
        )}
        {mood ? <path d="M32 54q8-3 16 0-1 13-8 13t-8-13z" fill="#a3293a" /> : <path d="M40 49v5q-6 6-10 1M40 54q6 6 10 1" fill="none" />}
        <path d="M18 16Q20 4 40 4t22 12q-22-6-44 0z" fill="#2f6b58" />
      </g>
    </svg>
  );
}

export function Eye({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 120 70" className={className} aria-hidden>
      <g stroke={INK} strokeWidth="5" strokeLinejoin="round">
        <path d="M4 38Q60-20 116 38 60 86 4 38z" fill="#fffaed" />
        <circle cx="60" cy="36" r="20" fill="#2f6b58" />
        <circle cx="60" cy="36" r="9" fill={INK} />
        <path d="M2 34Q60-32 118 34 60-6 2 34z" fill="#c78a4a" />
      </g>
    </svg>
  );
}

export const colorOf = (p: PlayerView | undefined) => AVATARS[p?.avatar ?? 0]?.color ?? "#a9683a";

export const signed = (n: number) => `${n > 0 ? "+" : "−"}${Math.abs(n).toLocaleString("uk")}`;
