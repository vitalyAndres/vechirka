import { useEffect, useRef } from "react";
import { Avatar } from "../../components/Avatar";
import { buzz } from "../../lib/sfx";
import type { PlayerView } from "../../lib/types";
import { WizardHat } from "./Magic";

const INK = "#1d1a26";

export function TopHat({ band = "#b5483c", className = "" }: { band?: string; className?: string }) {
  return (
    <svg viewBox="0 0 120 74" className={className} aria-hidden>
      <g stroke={INK} strokeWidth={5} strokeLinejoin="round">
        <path d="M28 58L24 8q36-8 72 0l-4 50z" fill="#2a2634" />
        <path d="M27 44q33 8 66 0l-1 14q-32 8-64 0z" fill={band} strokeWidth={4} />
        <path d="M6 58q54 18 108 0 2 10-10 12-44 8-88 0-12-2-10-12z" fill="#2a2634" />
      </g>
    </svg>
  );
}

/** Нахил у частках від падіння: сам валиться все швидше, палець штовхає, а чужий подих смикає */
const FALL = 5.2;
const PUSH = 9;
const GUST = 2.1;
const DRAG = 1.1;

/**
 * Капелюх на голові: тисни ліворуч чи праворуч, щоб не впав.
 * gusts — скільки разів суперник дмухнув; кожен новий подих штовхає в випадковий бік.
 */
export function HatKeeper({ me, magic, gusts, lost, onLost }: { me: PlayerView; magic: boolean; gusts: number; lost: boolean; onLost: () => void }) {
  const hat = useRef<HTMLDivElement>(null);
  const s = useRef({ a: Math.random() < 0.5 ? 0.09 : -0.09, v: 0, push: 0, gusts, lost });
  s.current.lost = lost;
  useEffect(() => {
    const k = s.current;
    if (gusts > k.gusts) {
      k.v += (Math.random() < 0.5 ? -1 : 1) * GUST * (0.7 + Math.random() * 0.6);
      buzz(15);
    }
    k.gusts = gusts;
  }, [gusts]);
  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    const loop = (t: number) => {
      const k = s.current;
      const dt = Math.min(0.04, (t - last) / 1000);
      last = t;
      if (!k.lost) {
        k.v += (k.a * FALL + k.push * PUSH - k.v * DRAG) * dt;
        k.a += k.v * dt;
        if (Math.abs(k.a) >= 1) {
          k.lost = true;
          buzz([40, 40, 80]);
          onLost();
        }
        if (hat.current) hat.current.style.transform = `translateX(${k.a * 26}%) rotate(${k.a * 42}deg)`;
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const press = (e: React.PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    s.current.push = e.clientX < r.left + r.width / 2 ? -1 : 1;
  };
  const stop = () => (s.current.push = 0);
  return (
    <div
      className="cu-keep"
      data-lost={lost}
      data-testid="curse-hat"
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        press(e);
      }}
      onPointerMove={(e) => s.current.push && press(e)}
      onPointerUp={stop}
      onPointerCancel={stop}
      onContextMenu={(e) => e.preventDefault()}
    >
      <span className="cu-keep-side">◀</span>
      <div className="cu-keep-me">
        <div ref={hat} className="cu-keep-hat">
          {magic ? <WizardHat right={false} plain /> : <TopHat />}
        </div>
        <Avatar avatar={me.avatar} size={128} />
      </div>
      <span className="cu-keep-side">▶</span>
    </div>
  );
}
