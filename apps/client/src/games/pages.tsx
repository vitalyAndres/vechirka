/** Спільні шматки екрана ТВ для ігор з книжкою чи аркушем посередині («Склади казку», «Абсурдна інструкція») */
import type { ReactNode } from "react";
import type { PlayerView } from "../lib/types";
import { Avatar } from "../components/Avatar";
import { Odometer } from "../components/Odometer";
import { Timer } from "../components/Timer";
import "./pages.css";

/** Праворуч від аркуша: час і закладки з розділами */
export function Side({ timer, serverNow, sound, plan, round }: { timer: { endsAt: number; duration: number } | null; serverNow: number; sound: boolean; plan: string[]; round: number }) {
  return (
    <div className="absolute top-[14px] right-0 flex w-[172px] flex-col items-end gap-2">
      <div className="mr-9 h-[104px]">{timer && <Timer timer={timer} serverNow={serverNow} size={100} sound={sound} />}</div>
      <div className="mt-2 flex flex-col gap-1.5" data-testid="pg-plan">
        {plan.map((t, i) => (
          <div key={i} className="pg-mark" data-on={i + 1 === round ? "now" : i + 1 < round ? "past" : ""}>
            {t}
          </div>
        ))}
      </div>
    </div>
  );
}

/** Гравці внизу: хто пише, хто вже здав, хто відпочиває */
export function Row({ actors, done, players }: { actors: string[]; done: string[]; players: PlayerView[] }) {
  const small = players.length > 6;
  return (
    <div className="absolute inset-x-[90px] bottom-[10px] flex justify-center gap-3" data-testid="pg-row">
      {players.map((p) => {
        const state = !actors.length ? "" : done.includes(p.id) ? "done" : actors.includes(p.id) ? "busy" : "idle";
        return (
          <div key={p.id} className="pg-seat" data-state={state}>
            <Avatar avatar={p.avatar} size={small ? 62 : 72} offline={!p.connected} />
            <b className="truncate">{p.name}</b>
            {state === "busy" && (
              <svg viewBox="0 0 40 40" className="pg-quill" aria-hidden>
                <path d="M4 38L12 26Q12 6 36 2 38 24 18 30Z" fill="#fff" stroke="#2a1a12" strokeWidth="3" strokeLinejoin="round" />
                <path d="M4 38L28 12" stroke="#2a1a12" strokeWidth="2.500" />
              </svg>
            )}
            {state === "done" && (
              <svg viewBox="0 0 40 40" className="pg-tick" aria-hidden>
                <circle cx="20" cy="20" r="17" fill="#6fb04a" stroke="#2a1a12" strokeWidth="3" />
                <path d="M11 21l7 7 12-14" fill="none" stroke="#fff" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            )}
          </div>
        );
      })}
    </div>
  );
}

/** Найбільший кегль, з яким картки обох стовпців стають на свою висоту (ширина й висота в пікселях сцени) */
export function fitSize(cols: string[][], width: number, height: number, max: number, min = 13) {
  const lines = (text: string, room: number) => {
    let [n, at] = [1, 0];
    for (const w of text.split(/\s+/)) {
      if (at && at + 1 + w.length > room) [n, at] = [n + 1, 0];
      at += (at ? 1 : 0) + w.length;
    }
    return n;
  };
  for (let f = max; f > min; f -= 0.5) if (cols.every((c) => c.reduce((h, t) => h + lines(t, width / (0.61 * f)) * f * 1.2 + 32, 0) <= height)) return f;
  return min;
}

/** Картки у два стовпці: спершу лівий, потім правий */
export function Spread({ n, children }: { n: number; children: (i: number) => ReactNode }) {
  const left = Math.ceil(n / 2);
  return (
    <div className="grid min-h-0 flex-1 grid-cols-2 gap-x-14">
      {[0, 1].map((side) => (
        <div key={side} className="flex min-h-0 flex-col justify-center gap-2.5">
          {Array.from({ length: side ? n - left : left }, (_, k) => children(side ? left + k : k))}
        </div>
      ))}
    </div>
  );
}

/** Рахунок після розділу */
export function Tally({ title, gained, players, className = "" }: { title: string; gained: Record<string, number>; players: PlayerView[]; className?: string }) {
  const list = [...players].sort((a, b) => b.score - a.score || a.joinedAt - b.joinedAt);
  return (
    <div className={`flex min-h-0 flex-col gap-2 ${className}`} data-testid="pg-scores">
      <h2 className="pg-h" style={{ fontSize: 29 }}>
        {title}
      </h2>
      <Spread n={list.length}>
        {(i) => {
          const p = list[i];
          const got = gained[p.id] ?? 0;
          return (
            <div key={p.id} className="pg-card items-center" data-best={i === 0 && p.score > 0}>
              <span className="w-7 text-center text-[26px] font-black" style={{ color: "var(--pg-hot, #a8281c)" }}>
                {i + 1}
              </span>
              <Avatar avatar={p.avatar} size={56} offline={!p.connected} />
              <div className="min-w-0 flex-1 leading-tight">
                <div className="truncate text-[23px] font-black">{p.name}</div>
                <div className="h-6 text-[18px] font-black text-[#3f7a35]">{got > 0 ? `+${got.toLocaleString("uk")}` : ""}</div>
              </div>
              <span className="text-right text-[26px] font-black tabular-nums">
                <Odometer from={p.score - got} value={p.score} delay={0.4} />
              </span>
            </div>
          );
        }}
      </Spread>
    </div>
  );
}
