/** Спільні елементи ігрових екранів (ТВ і телефон) */
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { AVATARS } from "@vechirka/shared";
import type { Room } from "@colyseus/sdk";
import type { PlayerView } from "../lib/types";
import { Avatar } from "../components/Avatar";
import { Odometer } from "../components/Odometer";
import { ReactionBar } from "../components/Reactions";
import { sfx } from "../lib/sfx";

export function Chip({ children, className = "bg-night-2 text-cream" }: { children: React.ReactNode; className?: string }) {
  return <span className={`sticker-sm font-display px-3 py-1 text-base font-black ${className}`}>{children}</span>;
}

export function RotatingHint({ lines }: { lines: string[] }) {
  const [i, setI] = useState(() => Math.floor(Math.random() * lines.length));
  useEffect(() => {
    const t = setInterval(() => setI((x) => x + 1), 6000);
    return () => clearInterval(t);
  }, []);
  return (
    <AnimatePresence mode="wait">
      <motion.p
        key={i}
        initial={{ opacity: 0, x: 20 }}
        animate={{ opacity: 1, x: 0 }}
        exit={{ opacity: 0, x: -20 }}
        className="text-2xl font-bold text-cream/70"
      >
        💡 {lines[i % lines.length]}
      </motion.p>
    </AnimatePresence>
  );
}

/** Ряд гравців: хто вже відповів. Звук при кожній новій відповіді. */
export function DoneRow({ done: doneIds, players, label }: { done: string[]; players: PlayerView[]; label: string }) {
  const done = new Set(doneIds);
  const prev = useRef(doneIds.length);
  useEffect(() => {
    if (doneIds.length > prev.current) sfx.pop();
    prev.current = doneIds.length;
  }, [doneIds.length]);
  return (
    <div className="mt-auto flex items-end gap-6">
      <span className="font-display pb-3 text-xl font-black text-cream/60">{label}</span>
      <div className="flex gap-4">
        {players.map((p) => {
          const ok = done.has(p.id);
          return (
            <div key={p.id} className="relative flex flex-col items-center">
              <AnimatePresence mode="wait">
                {ok ? (
                  <motion.span
                    key="ok"
                    initial={{ scale: 0, rotate: -40 }}
                    animate={{ scale: 1, rotate: 0 }}
                    className="sticker-sm mb-1 bg-mint px-2 text-lg"
                  >
                    ✔
                  </motion.span>
                ) : (
                  <motion.span key="wait" className="sticker-sm mb-1 animate-wiggle bg-cream px-2 text-lg">
                    {p.connected ? "✍️" : "💤"}
                  </motion.span>
                )}
              </AnimatePresence>
              <motion.div animate={{ y: ok ? -6 : 0 }}>
                <Avatar avatar={p.avatar} size={62} dimmed={!ok} offline={!p.connected} bob={ok} seed={p.joinedAt} />
              </motion.div>
              <span className="mt-1 max-w-20 truncate text-sm font-bold">{p.name}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** Таблиця рахунку на ТВ: бали за раунд, зміна місць */
export function Scores({ gained, players, title = "Рахунок 📊" }: { gained: Record<string, number>; players: PlayerView[]; title?: string }) {
  const now = [...players].sort((a, b) => b.score - a.score || a.joinedAt - b.joinedAt);
  const before = [...players].sort(
    (a, b) => b.score - (gained[b.id] ?? 0) - (a.score - (gained[a.id] ?? 0)) || a.joinedAt - b.joinedAt,
  );
  const leader = now[0];
  const top = Math.max(1, leader?.score ?? 0);
  // Смуга під рядком росте від старого рахунку до нового: видно, хто наздоганяє
  const bar = (score: number) => `${Math.max(0, Math.min(100, (score / top) * 100))}%`;
  return (
    <div className="flex flex-1 flex-col items-center gap-6">
      <motion.h2
        initial={{ scale: 0.5, rotate: -10 }}
        animate={{ scale: 1, rotate: -2 }}
        className="font-display text-outline text-6xl font-black"
      >
        {title}
      </motion.h2>
      <div className="flex w-full max-w-4xl flex-col gap-3">
        {now.map((p, i) => {
          const g = gained[p.id] ?? 0;
          const moved = before.findIndex((x) => x.id === p.id) - i;
          return (
            <motion.div
              key={p.id}
              initial={{ x: -80, opacity: 0 }}
              animate={{ x: 0, opacity: 1, rotate: i === 0 ? -0.8 : 0 }}
              transition={{ delay: i * 0.08 }}
              className={`sticker relative flex items-center gap-4 overflow-hidden px-6 py-3 [&>*]:relative ${i === 0 && p.score > 0 ? "bg-sun text-ink" : "bg-night-2"}`}
            >
              {i > 0 && p.score > 0 && (
                <motion.i
                  aria-hidden
                  className="!absolute inset-y-0 left-0 opacity-45"
                  style={{ background: AVATARS[p.avatar]?.color ?? "var(--color-grape)" }}
                  initial={{ width: bar(p.score - g) }}
                  animate={{ width: bar(p.score) }}
                  transition={{ delay: 0.5, duration: 0.9, ease: [0.3, 0, 0.2, 1] }}
                />
              )}
              <span className="font-display w-10 text-3xl font-black opacity-50">{i + 1}</span>
              <Avatar avatar={p.avatar} size={56} offline={!p.connected} vip={p.id === leader?.id && p.score > 0} />
              <span className="font-display flex-1 truncate text-3xl font-black">{p.name}</span>
              {moved > 0 && <span className="text-xl font-black text-[#389e0d]">▲{moved}</span>}
              {moved < 0 && <span className="text-xl font-black text-buoy">▼{-moved}</span>}
              {g > 0 && (
                <motion.span
                  initial={{ scale: 0, rotate: -20 }}
                  animate={{ scale: 1, rotate: 0 }}
                  transition={{ delay: 0.5 + i * 0.08, type: "spring" }}
                  className="sticker-sm bg-mint px-3 py-1 text-xl font-black text-ink"
                >
                  +{g.toLocaleString("uk")}
                </motion.span>
              )}
              <span className="font-display w-36 text-right text-3xl font-black">
                <Odometer from={p.score - g} value={p.score} delay={0.5} />
              </span>
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}

/** Міні-рахунок на телефоні */
export function MiniScores({ players }: { players: PlayerView[] }) {
  return (
    <div className="flex flex-wrap justify-center gap-2">
      {[...players]
        .sort((a, b) => b.score - a.score)
        .map((p, i) => (
          <span key={p.id} className="sticker-sm flex items-center gap-1 bg-night-2 py-1 pr-3 pl-1 text-sm font-bold">
            <Avatar avatar={p.avatar} size={24} />
            #{i + 1} · {p.score.toLocaleString("uk")}
          </span>
        ))}
    </div>
  );
}

/** Екран очікування на телефоні: «дивись на ТВ» */
export function Watch({ room, emoji, title, text, children }: { room: Room; emoji: ReactNode; title: string; text?: string; children?: React.ReactNode }) {
  return (
    <div className="flex flex-1 flex-col gap-4">
      <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center">
        <motion.div animate={{ scale: [1, 1.15, 1], rotate: [0, -6, 6, 0] }} transition={{ repeat: Infinity, duration: 2.2 }} className="text-8xl">
          {emoji}
        </motion.div>
        <div className="font-display text-outline text-3xl font-black">{title}</div>
        {text && <p className="text-lg font-bold text-cream/70">{text}</p>}
        {children}
      </div>
      <ReactionBar room={room} />
    </div>
  );
}

/** Нижній відступ сторінки під грою, px */
const BELOW = 34;

/** Колонка рівно на висоту екрана: гра не прокручується */
export function FitColumn({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [h, setH] = useState<number>();
  useLayoutEffect(() => {
    const el = ref.current!;
    const measure = () => setH(Math.max(420, window.innerHeight - el.getBoundingClientRect().top - window.scrollY - BELOW));
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, []);
  // Шапка могла підрости (бали перейшли на другий рядок) — тоді колонка коротша
  useLayoutEffect(() => {
    setH(Math.max(420, window.innerHeight - ref.current!.getBoundingClientRect().top - window.scrollY - BELOW));
  });
  return (
    <div ref={ref} className="flex w-full flex-col gap-3" style={{ height: h }}>
      {children}
    </div>
  );
}
