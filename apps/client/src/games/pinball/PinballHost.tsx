import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  PB_ARENAS,
  PB_COLORS,
  PB_COOP_BALLS,
  PB_GHOST,
  PB_LIVES,
  PB_MISSIONS,
  PB_MODES,
  PB_POINTS,
  PB_POWERS,
  PINBALL,
  type PbMode,
  type PbNote,
  type PbPublic,
} from "@vechirka/shared";
import { useGamePublic } from "../../lib/useGame";
import { useNarration } from "../../lib/speech";
import { pinballLine } from "../narration";
import type { PlayerView } from "../../lib/types";
import { Avatar } from "../../components/Avatar";
import { Timer } from "../../components/Timer";
import { sfx } from "../../lib/sfx";
import { burst, celebrate } from "../../lib/confetti";
import { FinalHost } from "../Final";
import { Chip } from "../common";
import type { HostGameProps } from "../types";
import { PB_PAD, PlayfieldCanvas } from "./Playfield";

/** Під полем: смуга секторів і нижній відступ, px */
const BELOW = 118;
const RATIO = (PINBALL.w + PB_PAD * 2) / (PINBALL.h + PB_PAD * 2);

export function PinballHost({ room, state, players }: HostGameProps) {
  const g = useGamePublic<PbPublic>(state);
  const byId = new Map(players.map((p) => [p.id, p]));
  useNarration(g ? pinballLine(g, byId) : null);
  useHostSounds(g);
  if (!g) return null;
  if (g.phase === "final") return <FinalHost players={players} room={room} awards={g.awards} />;
  const countdown = g.phase === "play" && !g.live;

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <TopBar g={g} />
      <FitBox
        footer={(w) => (
          <div className="flex" style={{ width: w }}>
            {g.sectors.map((id, i) => (
              <SectorCard key={id} g={g} i={i} p={byId.get(id)} />
            ))}
          </div>
        )}
      >
        <PlayfieldCanvas room={room} geo={g} dim={g.phase !== "play" || countdown} />
        {g.phase === "play" && <Toasts notes={g.notes} byId={byId} />}
        <AnimatePresence mode="wait">
          <motion.div
            key={`${g.phase}-${countdown}`}
            initial={{ opacity: 0, scale: 0.92 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0 }}
            className="pointer-events-none absolute inset-0 flex items-center justify-center p-6"
          >
            {g.phase === "intro" && <Intro />}
            {g.phase === "vote" && <Vote g={g} byId={byId} />}
            {countdown && <Countdown g={g} />}
            {g.phase === "over" && <Over g={g} byId={byId} />}
          </motion.div>
        </AnimatePresence>
      </FitBox>
    </div>
  );
}

function TopBar({ g }: { g: PbPublic }) {
  const m = g.mode ? PB_MODES[g.mode] : null;
  return (
    <div className="flex items-center gap-4">
      <h1 className="font-display text-outline text-4xl font-black text-sun">🕹️ Пінбол</h1>
      {m && !(g.phase === "play" && g.live) && (
        <Chip>
          {m.emoji} {m.title}
        </Chip>
      )}
      {g.phase === "play" && g.live && <MissionCard g={g} />}
      {g.arena && !(g.phase === "play" && g.live) && g.phase !== "intro" && g.phase !== "vote" && (
        <Chip>
          {PB_ARENAS[g.arena].emoji} {PB_ARENAS[g.arena].title}
        </Chip>
      )}
      {g.phase === "play" && g.live && <Effects g={g} />}
      {g.mode === "coop" && g.phase === "play" && (
        <>
          <Chip className="bg-sun text-ink">🏆 {g.team.toLocaleString("uk")}</Chip>
          <motion.span key={g.mult} initial={{ scale: 1.8 }} animate={{ scale: 1 }}>
            <Chip className={g.mult > 1 ? "bg-buoy text-white" : "bg-night-2 text-cream"}>×{g.mult}</Chip>
          </motion.span>
          <Chip>
            {"⚪".repeat(Math.max(0, g.balls))}
            {"·".repeat(Math.max(0, PB_COOP_BALLS - g.balls))} кульки
          </Chip>
        </>
      )}
      <div className="ml-auto">{g.phase === "play" && g.live && <Timer timer={g.timer} serverNow={g.serverNow} size={68} sound />}</div>
    </div>
  );
}

/** Місія, що триває: що робити, скільки зроблено (командою) і скільки лишилось часу */
function MissionCard({ g }: { g: PbPublic }) {
  const now = useServerNow(g);
  const m = g.mission;
  if (!m && !g.frenzy) return null;
  const left = m ? Math.max(0, Math.ceil((m.until - now) / 1000)) : 0;
  const done = m?.progress.team ?? 0;
  return (
    <div className="flex items-center gap-2">
      {g.frenzy && <Chip className="animate-pulse bg-buoy text-white">🔥 Фінал: очки ×2</Chip>}
      {m && (
        <motion.div key={m.id} initial={{ y: -30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="sticker-sm relative overflow-hidden bg-grape px-4 py-1.5 font-black text-cream" data-testid="pb-mission">
          {g.mode === "coop" && <span className="absolute inset-y-0 left-0 bg-mint/50 transition-all" style={{ width: `${Math.min(100, (done / m.goal) * 100)}%` }} />}
          <span className="relative">
            {PB_MISSIONS[m.kind].emoji} {PB_MISSIONS[m.kind].title}: {g.mode === "coop" ? `${done}/${m.goal}` : `хто перший ×${m.goal}`} · {left} с
          </span>
        </motion.div>
      )}
    </div>
  );
}

/** Активні бустери з таймерами */
function Effects({ g }: { g: PbPublic }) {
  const now = useServerNow(g);
  const list = (g.effects ?? []).filter((e) => e.until > now);
  return (
    <div className="flex flex-wrap gap-2">
      <AnimatePresence>
        {list.map((e) => {
          const p = PB_POWERS[e.kind];
          const left = Math.ceil((e.until - now) / 1000);
          const color = e.sector === null ? undefined : PB_COLORS[e.sector];
          return (
            <motion.span key={`${e.kind}-${e.sector}`} initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }}>
              <Chip className={left <= 3 ? "animate-pulse bg-buoy text-white" : "bg-mint text-ink"}>
                <span style={color ? { borderBottom: `4px solid ${color}` } : undefined}>
                  {p.emoji} {p.title} {left}с
                </span>
              </Chip>
            </motion.span>
          );
        })}
      </AnimatePresence>
    </div>
  );
}

function useServerNow(g: PbPublic) {
  const [, tick] = useState(0);
  const offset = useRef(0);
  useEffect(() => {
    offset.current = g.serverNow - Date.now();
  }, [g.serverNow]);
  useEffect(() => {
    const id = setInterval(() => tick((n) => n + 1), 250);
    return () => clearInterval(id);
  }, []);
  return Date.now() + offset.current;
}

function FitBox({ children, footer }: { children: ReactNode; footer: (w: number) => ReactNode }) {
  const outer = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => {
    const el = outer.current!;
    const measure = () => {
      const r = el.getBoundingClientRect();
      const height = Math.max(300, window.innerHeight - r.top - BELOW);
      const w = Math.min(r.width, height * RATIO);
      setSize({ w, h: w / RATIO });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    window.addEventListener("resize", measure);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, []);
  return (
    <div ref={outer} className="flex flex-col items-center gap-2">
      <div className="relative" style={{ width: size.w, height: size.h }}>
        {children}
      </div>
      {footer(size.w)}
    </div>
  );
}

function SectorCard({ g, i, p }: { g: PbPublic; i: number; p?: PlayerView }) {
  const color = PB_COLORS[i];
  const lives = g.lives[p?.id ?? ""] ?? 0;
  const out = g.mode === "versus" && lives <= 0 && g.phase !== "vote" && g.phase !== "intro";
  const ghost = !!g.ghosts?.[i] && g.phase === "play";
  const voted = g.votes[p?.id ?? ""];
  return (
    <div className="flex flex-1 justify-center px-1">
      <motion.div
        animate={{ opacity: out || !p?.connected ? 0.5 : 1 }}
        className="sticker-sm flex items-center gap-2 bg-night-2 py-1 pr-3 pl-1"
        style={{ borderBottom: `6px solid ${color}` }}
      >
        {p && <Avatar avatar={p.avatar} size={40} offline={!p.connected} />}
        <div className="leading-tight">
          <div className="font-display text-xl font-black" style={{ color }}>
            {p?.name ?? "?"}
          </div>
          <div className="text-sm font-bold text-cream/80">
            {(g.phase === "intro" || g.phase === "vote") && (voted ? `голос: ${PB_MODES[voted].emoji}` : "обирає режим…")}
            {g.mode === "versus" && g.phase !== "vote" && g.phase !== "intro" && (out ? (ghost ? `${PB_GHOST.emoji} грає ${PB_GHOST.name}` : "🔒 вибуває") : "❤️".repeat(lives) + "🖤".repeat(PB_LIVES - lives))}
            {g.mode === "versus" && g.phase !== "vote" && g.phase !== "intro" && <span className="ml-2 font-display text-sun">{(g.points[p?.id ?? ""] ?? 0).toLocaleString("uk")}</span>}
            {g.mission && g.mode === "versus" && !out && (
              <span className="ml-2">
                {PB_MISSIONS[g.mission.kind].emoji} {g.mission.progress[p?.id ?? ""] ?? 0}/{g.mission.goal}
              </span>
            )}
            {g.mode === "coop" && g.phase !== "vote" && "🤝 команда"}
          </div>
        </div>
      </motion.div>
    </div>
  );
}

const NOTE_TEXT: Record<PbNote["kind"], (who: string, n: PbNote) => { text: string; className: string } | null> = {
  drain: (who) => ({ text: `🕳️ Кулька пропала в секторі: ${who}`, className: "bg-buoy text-white" }),
  save: () => ({ text: "🛟 Страховка! Кулька повертається", className: "bg-mint text-ink" }),
  bank: (who) => ({ text: `🎆 Усі вогники!${who ? ` Ряд зібрано — ${who}` : ""} +${PB_POINTS.bank}`, className: "bg-sun text-ink" }),
  multiball: () => ({ text: "⚪⚪ МУЛЬТИБОЛ!", className: "bg-grape text-white" }),
  out: (who) => ({ text: `${PB_GHOST.emoji} ${who} вибуває — у сектор вселяється ${PB_GHOST.name}!`, className: "bg-night-3 text-cream" }),
  ghost: () => ({ text: `${PB_GHOST.emoji} ${PB_GHOST.name} ковтає кульку. Хе-хе-хе!`, className: "bg-grape text-white" }),
  launch: () => null,
  power: (who, n) => {
    const p = n.power ? PB_POWERS[n.power] : null;
    if (!p) return null;
    return { text: `${p.emoji} ${p.title}!${who ? ` Ловить: ${who}` : ""}`, className: "bg-mint text-ink" };
  },
  wall: (who) => ({ text: `🧱 Стіну зруйновано!${who ? ` Таран: ${who}` : ""} +${PB_POINTS.wall}`, className: "bg-sun text-ink" }),
  hole: (who) => ({ text: `🕳️ Чорна діра ковтає кульку…${who ? ` (${who})` : ""} і випльовує!`, className: "bg-grape text-white" }),
  mission: (_, n) => (n.mission ? { text: `🎯 Місія! ${PB_MISSIONS[n.mission].emoji} ${PB_MISSIONS[n.mission].title}`, className: "bg-grape text-cream" } : null),
  missionDone: (who, n) => ({ text: `🏅 Місію виконано!${who ? ` ${who}:` : ""} +${PB_POINTS.mission}${n.extra ? " і ще один шанс" : ""}`, className: "bg-sun text-ink" }),
  frenzy: () => ({ text: "🔥 ШАЛЕНИЙ ФІНАЛ! Усі очки ×2", className: "bg-buoy text-white" }),
  tilt: (who) => ({ text: `⚠️ TILT! ${who} трусить надто часто — фліпери заблоковано`, className: "bg-buoy text-white" }),
};

/** Остання подія — великою плашкою зверху поля */
function Toasts({ notes, byId }: { notes: PbNote[]; byId: Map<string, PlayerView> }) {
  const [shown, setShown] = useState<PbNote | null>(null);
  const last = notes[notes.length - 1];
  useEffect(() => {
    if (last && NOTE_TEXT[last.kind](byId.get(last.who ?? "")?.name ?? "", last)) setShown(last);
  }, [last?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  // Таймер прив'язаний до показаної плашки: подія без напису його не скасує, і плашка завжди зникне
  useEffect(() => {
    if (!shown) return;
    const t = setTimeout(() => setShown(null), 2200);
    return () => clearTimeout(t);
  }, [shown?.id]);
  const view = shown ? NOTE_TEXT[shown.kind](byId.get(shown.who ?? "")?.name ?? "", shown) : null;
  return (
    <div className="pointer-events-none absolute inset-x-0 top-[22%] flex justify-center">
      <AnimatePresence>
        {view && (
          <motion.div
            key={shown!.id}
            initial={{ y: -20, scale: 0.6, opacity: 0 }}
            animate={{ y: 0, scale: 1, opacity: 1 }}
            exit={{ opacity: 0, scale: 1.1 }}
            className={`sticker px-6 py-3 font-display text-3xl font-black ${view.className}`}
          >
            {view.text}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`card max-w-4xl p-7 text-center ${className}`}>{children}</div>;
}

function Intro() {
  return (
    <Card>
      <div className="mb-1 text-6xl">🕹️</div>
      <h2 className="font-display text-outline mb-4 text-5xl font-black text-sun">Пінбол на двох-чотирьох</h2>
      <ul className="flex flex-col gap-2.5 text-left text-xl font-bold">
        <li>📱 Внизу поля — твій сектор із двома фліперами. Ліва й права кнопки на телефоні їх піднімають.</li>
        <li>🔟 Бампери дають очки, ⭐ вогники-цілі — більше. Засвітиш усі вогники — бонус і ще одна кулька!</li>
        <li>🎁 На полі з'являються бустери: мультибол, щит, великі фліпери, вогняна кулька, подвійні очки… Влуч кулькою — і він твій.</li>
        <li>🫨 Кнопка «Трусонути стіл» підкидає кульку у твоєму секторі. Але трусиш надто часто — TILT!</li>
        <li>🗺️ Арена щоразу інша: цирк, космос із чорною дірою, замок зі стіною чи лабіринт порталів.</li>
        <li>🎯 Місії: виконай завдання вчасно — +{PB_POINTS.mission} і втрачена кулька чи життя повертається. Останні 30 секунд — очки ×2.</li>
        <li>🛟 Перші секунди після запуску кулька застрахована.</li>
        <li>🗳️ Зараз оберете режим: разом чи кожен за себе.</li>
      </ul>
    </Card>
  );
}

function Vote({ g, byId }: { g: PbPublic; byId: Map<string, PlayerView> }) {
  return (
    <div className="flex flex-col items-center gap-4">
      <div className="sticker bg-sun px-6 py-2 font-display text-4xl font-black text-ink">🗳️ Голосуйте з телефонів!</div>
      <div className="grid max-w-5xl grid-cols-2 gap-5">
        {(Object.keys(PB_MODES) as PbMode[]).map((m) => {
          const voters = Object.entries(g.votes)
            .filter(([, v]) => v === m)
            .map(([id]) => byId.get(id));
          return (
            <div key={m} className="card flex flex-col items-center gap-2 p-6 text-center">
              <div className="text-6xl">{PB_MODES[m].emoji}</div>
              <div className="font-display text-4xl font-black text-sun">{PB_MODES[m].title}</div>
              <p className="text-lg font-bold text-cream/80">{PB_MODES[m].text}</p>
              <div className="flex min-h-12 gap-2">
                {voters.map((p) => p && <Avatar key={p.id} avatar={p.avatar} size={48} bob />)}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function useSecondsTo(g: PbPublic, at: number | null) {
  const [, tick] = useState(0);
  const offset = useRef(0);
  useEffect(() => {
    offset.current = g.serverNow - Date.now();
  }, [g.serverNow]);
  useEffect(() => {
    const id = setInterval(() => tick((n) => n + 1), 100);
    return () => clearInterval(id);
  }, []);
  return at === null ? 0 : Math.ceil((at - (Date.now() + offset.current)) / 1000);
}

function Countdown({ g }: { g: PbPublic }) {
  const s = useSecondsTo(g, g.timer ? g.timer.endsAt - g.timer.duration : null);
  const prev = useRef(s);
  useEffect(() => {
    if (s !== prev.current && s > 0 && s <= 3) sfx.tickUrgent();
    prev.current = s;
  }, [s]);
  const m = g.mode ? PB_MODES[g.mode] : null;
  return (
    <div className="flex flex-col items-center gap-4">
      {m && (
        <div className="sticker bg-sun px-6 py-2 font-display text-4xl font-black text-ink">
          {m.emoji} {m.title}
        </div>
      )}
      <motion.div key={s} initial={{ scale: 2.5, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="font-display text-outline text-[10rem] leading-none font-black">
        {s > 0 ? s : "Старт!"}
      </motion.div>
      {g.arena && (
        <div className="card max-w-2xl px-5 py-3 text-center">
          <div className="font-display text-3xl font-black text-sun">
            {PB_ARENAS[g.arena].emoji} {PB_ARENAS[g.arena].title}
          </div>
          <div className="text-lg font-bold text-cream/80">{PB_ARENAS[g.arena].text}</div>
        </div>
      )}
      {m && <div className="card max-w-2xl px-5 py-3 text-xl font-bold">{m.text}</div>}
    </div>
  );
}

function Over({ g, byId }: { g: PbPublic; byId: Map<string, PlayerView> }) {
  if (g.mode === "coop")
    return (
      <Card className="flex flex-col items-center gap-3">
        <div className="text-6xl">🤝</div>
        <h2 className="font-display text-outline text-5xl font-black text-sun">Командний рахунок</h2>
        <div className="font-display text-8xl font-black">{g.team.toLocaleString("uk")}</div>
        <p className="text-xl font-bold text-cream/70">Кожен отримує ці бали — бо разом!</p>
      </Card>
    );
  const ranked = [...g.sectors].sort((a, b) => (g.points[b] ?? 0) - (g.points[a] ?? 0));
  const w = byId.get(g.result?.winner ?? "");
  return (
    <Card className="flex flex-col items-center gap-4">
      <div className="text-6xl">🏆</div>
      {w && <h2 className="font-display text-outline text-5xl font-black text-sun">Перемога: {w.name}!</h2>}
      <div className="flex flex-col gap-2">
        {ranked.map((id, i) => {
          const p = byId.get(id);
          return (
            <div key={id} className={`sticker-sm flex items-center gap-3 px-4 py-2 ${i === 0 ? "bg-sun text-ink" : "bg-night-2"}`}>
              <span className="font-display w-8 text-2xl font-black opacity-60">{i + 1}</span>
              {p && <Avatar avatar={p.avatar} size={40} />}
              <span className="font-display w-48 text-left text-2xl font-black">{p?.name}</span>
              <span>{(g.lives[id] ?? 0) > 0 ? `❤️×${g.lives[id]}` : "🔒"}</span>
              <span className="font-display w-28 text-right text-2xl font-black">{(g.points[id] ?? 0).toLocaleString("uk")}</span>
            </div>
          );
        })}
      </div>
      <p className="text-lg font-bold text-cream/70">Бонус за життя, що лишились до кінця: +{PB_POINTS.survivor}</p>
    </Card>
  );
}

function useHostSounds(g: PbPublic | null) {
  const prev = useRef("");
  useEffect(() => {
    if (!g) return;
    const key = `${g.phase}-${g.live}`;
    if (key === prev.current) return;
    prev.current = key;
    if (g.phase === "vote") sfx.gong();
    if (g.phase === "over") {
      sfx.fanfare();
      burst({ x: 0.5, y: 0.3, power: 1.2 });
      setTimeout(() => celebrate(1500), 500);
    }
  }, [g]);
}
