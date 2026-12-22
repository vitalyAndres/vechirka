import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { TANKS_MODES, TANKS_POINTS, TANKS_POWERS, TANK_COLORS, TANK_COLOR_NAMES, type TanksKill, type TanksPublic } from "@vechirka/shared";
import { useGamePublic } from "../../lib/useGame";
import { useNarration } from "../../lib/speech";
import { tanksLine } from "../narration";
import type { PlayerView } from "../../lib/types";
import { Avatar } from "../../components/Avatar";
import { Timer } from "../../components/Timer";
import { sfx } from "../../lib/sfx";
import { burst, celebrate } from "../../lib/confetti";
import { FinalHost } from "../Final";
import { Chip, Scores } from "../common";
import type { HostGameProps } from "../types";
import { ARENA_PAD, ArenaCanvas } from "./Arena";

/** Гравці й боти разом — щоб за id знайти ім'я будь-якого танка */
export function withBots(players: PlayerView[], g: TanksPublic | null): Map<string, PlayerView> {
  const map = new Map(players.map((p) => [p.id, p]));
  for (const b of g?.bots ?? []) map.set(b.id, { id: b.id, name: b.name, avatar: -1, isVip: false, connected: true, score: 0, joinedAt: 0 });
  return map;
}

const isBot = (id: string | null | undefined) => !!id?.startsWith("bot:");

/** Місце під полем (нижній відступ сторінки), px */
const BELOW = 28;

export function TanksHost({ room, state, players }: HostGameProps) {
  const g = useGamePublic<TanksPublic>(state);
  const byId = withBots(players, g);
  useNarration(g ? tanksLine(g, byId) : null);
  useHostSounds(g);
  if (!g) return null;
  if (g.phase === "final") return <FinalHost players={players} room={room} awards={g.awards} />;

  const inGame = players.filter((p) => g.colors[p.id] !== undefined);
  const tanks = [
    ...inGame.map((p) => ({ color: g.colors[p.id], name: p.name, avatar: p.avatar })),
    ...g.bots.map((b) => ({ color: g.colors[b.id], name: b.name, avatar: null, emoji: b.emoji })),
  ];

  if (g.phase === "roundEnd" && g.result)
    return (
      <div className="flex min-h-0 flex-1 flex-col items-center gap-6">
        <RoundResult g={g} byId={byId} />
        <Scores gained={g.result.gained} players={inGame} title={g.round >= g.rounds ? "Підсумок 🏁" : `Після раунду ${g.round}`} />
      </div>
    );

  const countdown = g.phase === "round" && !g.live;
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <TopBar g={g} />
      <div className="flex min-h-0 flex-1 gap-5">
        <FitBox ratio={(g.w + ARENA_PAD * 2) / (g.h + ARENA_PAD * 2)}>
          <ArenaCanvas room={room} w={g.w} h={g.h} walls={g.walls} tanks={tanks} mode={g.mode} dim={g.phase === "intro" || countdown} />
          <AnimatePresence mode="wait">
            <motion.div
              key={`${g.phase}-${g.round}-${countdown}`}
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 1.05 }}
              transition={{ duration: 0.25 }}
              className="pointer-events-none absolute inset-0 flex items-center justify-center p-6"
            >
              {g.phase === "intro" && <Intro g={g} />}
              {countdown && <Countdown g={g} />}
            </motion.div>
          </AnimatePresence>
        </FitBox>
        <SidePanel g={g} players={inGame} byId={byId} />
      </div>
    </div>
  );
}

function TopBar({ g }: { g: TanksPublic }) {
  return (
    <div className="flex items-center gap-4">
      <h1 className="font-display text-outline text-4xl font-black text-sun">🪖 Танчики з рикошетами</h1>
      {g.round > 0 && (
        <Chip>
          Раунд {g.round}/{g.rounds}
        </Chip>
      )}
      {g.phase === "round" && g.mode && (
        <Chip className="bg-grape text-cream">
          {TANKS_MODES[g.mode].emoji} {TANKS_MODES[g.mode].title}
        </Chip>
      )}
      {g.phase === "round" && g.round >= g.rounds && <Chip className="bg-sun text-ink">Бали ×{TANKS_POINTS.finalMult}</Chip>}
      <div className="ml-auto">{g.phase === "round" && g.live && <Timer timer={g.timer} serverNow={g.serverNow} size={72} sound />}</div>
    </div>
  );
}

/** Поле максимального розміру, що вміщається у вільне місце, зі збереженням пропорцій */
function FitBox({ ratio, children }: { ratio: number; children: ReactNode }) {
  const outer = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => {
    const el = outer.current!;
    const measure = () => {
      const r = el.getBoundingClientRect();
      const height = Math.max(300, window.innerHeight - r.top - BELOW);
      const w = Math.min(r.width, height * ratio);
      setSize({ w, h: w / ratio });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    window.addEventListener("resize", measure);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [ratio]);
  return (
    <div ref={outer} className="relative flex min-w-0 flex-1 items-start justify-center">
      <div className="relative" style={{ width: size.w, height: size.h }}>
        {children}
      </div>
    </div>
  );
}

function SidePanel({ g, players, byId }: { g: TanksPublic; players: PlayerView[]; byId: Map<string, PlayerView> }) {
  const alive = new Set(g.alive);
  const sorted = [...players, ...g.bots.map((b) => byId.get(b.id)!)].sort((a, b) => g.colors[a.id] - g.colors[b.id]);
  return (
    <div className="flex w-80 shrink-0 flex-col gap-3">
      <div className="flex flex-col gap-2">
        {sorted.map((p) => {
          const dead = g.phase === "round" && !alive.has(p.id);
          const color = TANK_COLORS[g.colors[p.id]];
          return (
            <motion.div
              layout
              key={p.id}
              animate={{ opacity: dead ? 0.45 : 1 }}
              className="sticker-sm flex items-center gap-2 bg-night-2 py-1.5 pr-3 pl-1.5"
              style={{ borderLeft: `10px solid ${color}` }}
            >
              {isBot(p.id) ? (
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full border-2 border-ink bg-night-3 text-xl">
                  {g.bots.find((b) => b.id === p.id)?.emoji}
                </span>
              ) : (
                <Avatar avatar={p.avatar} size={36} offline={!p.connected} />
              )}
              <span className="min-w-0 flex-1">
                <span className={`block font-display text-lg leading-tight font-black ${dead ? "line-through" : ""}`}>{p.name}</span>
                {isBot(p.id) && <span className="block text-xs font-black tracking-wide text-cream/50">🤖 БОТ</span>}
              </span>
              {dead && <span className="text-xl">💥</span>}
              {!!g.wins[p.id] && <span className="font-display text-lg font-black text-sun">🏆{g.wins[p.id]}</span>}
            </motion.div>
          );
        })}
      </div>
      <KillFeed kills={g.kills} byId={byId} mult={g.round >= g.rounds ? TANKS_POINTS.finalMult : 1} />
    </div>
  );
}

function killText(k: TanksKill, byId: Map<string, PlayerView>, mult: number) {
  const victim = byId.get(k.victim)?.name ?? "?";
  if (k.how === "mine" && !k.killer) return { icon: "💣", text: k.self ? `${victim} — на власній міні` : `${victim} — на міні` };
  if (k.self) return { icon: "🤦", text: `${victim} — власним снарядом${k.bounces ? ` після ${k.bounces} рикошет${k.bounces === 1 ? "у" : "ів"}` : ""}` };
  const killer = byId.get(k.killer ?? "")?.name ?? "?";
  const pts = (n: number) => (isBot(k.killer) ? "" : ` +${n * mult}`);
  if (k.how) return { icon: k.how === "bomb" ? "🛸" : k.how === "mine" ? "💣" : "🚀", text: `${killer} ➜ ${victim}: ${k.how === "bomb" ? "бомба з дрона" : k.how === "mine" ? "міна" : "ракета"}!${pts(TANKS_POINTS.kill)}` };
  if (k.bounces >= 2) return { icon: "🎱", text: `${killer} ➜ ${victim}: рикошет ×${k.bounces}!${pts(TANKS_POINTS.kill + TANKS_POINTS.trick)}` };
  return { icon: "🎯", text: `${killer} ➜ ${victim}${isBot(k.killer) ? "" : " ·"}${pts(TANKS_POINTS.kill)}` };
}

function KillFeed({ kills, byId, mult }: { mult: number; kills: TanksKill[]; byId: Map<string, PlayerView> }) {
  const last = kills.slice(-5).map((k, i) => ({ k, i: kills.length - Math.min(5, kills.length) + i }));
  return (
    <div className="flex flex-col gap-2">
      <AnimatePresence initial={false}>
        {last.reverse().map(({ k, i }) => {
          const { icon, text } = killText(k, byId, mult);
          return (
            <motion.div
              key={i}
              layout
              initial={{ x: 60, opacity: 0, scale: 0.8 }}
              animate={{ x: 0, opacity: 1, scale: 1 }}
              exit={{ opacity: 0 }}
              className={`sticker-sm flex items-start gap-2 px-3 py-2 text-base font-bold ${k.self ? "bg-buoy text-white" : k.bounces >= 2 ? "bg-sun text-ink" : "bg-cream text-ink"}`}
            >
              <span className="text-xl">{icon}</span>
              <span>
                {text}
                {k.quip && (
                  <span className="mt-1 block text-sm italic opacity-80">
                    🤖 {byId.get(k.quip.by)?.name}: «{k.quip.text}»
                  </span>
                )}
              </span>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}

function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`card max-w-3xl p-7 text-center ${className}`}>{children}</div>;
}

function Intro({ g }: { g: TanksPublic }) {
  return (
    <Card>
      <div className="mb-1 text-6xl">🪖</div>
      <h2 className="font-display text-outline mb-4 text-5xl font-black text-sun">Танчики з рикошетами</h2>
      <ul className="flex flex-col gap-2.5 text-left text-xl font-bold">
        <li>🕹️ Телефон — це пульт: джойстик веде танк, кнопка «Вогонь!» стріляє.</li>
        <li>🎱 Снаряди відскакують від стін і влучають у будь-кого — у тебе теж!</li>
        <li>🏆 Останній живий танк виграє раунд. Раунд — до 30 секунд, усього {g.rounds}, і в останньому бали ×2.</li>
        <li>🛸 Танк підбито? Піднімай дрон і скинь на когось бомбу — одну за раунд.</li>
        <li>🎲 З другого раунду змінюються умови: ніч, крихкі стіни, мінне поле…</li>
        <li>
          🎁 Ящики: {Object.values(TANKS_POWERS)
            .map((p) => `${p.emoji} ${p.title.toLowerCase()}`)
            .join(", ")}
          .
        </li>
        {g.bots.length > 0 && (
          <li>
            🤖 Танків замало, тож до бою приєднуються боти: {g.bots.map((b) => `${b.emoji} ${b.name}`).join(", ")}. Вони кмітливі, балакучі й не завжди влучні.
          </li>
        )}
      </ul>
    </Card>
  );
}

function useSecondsTo(g: TanksPublic, at: number | null) {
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

function Countdown({ g }: { g: TanksPublic }) {
  const liveAt = g.timer ? g.timer.endsAt - g.timer.duration : null;
  const s = useSecondsTo(g, liveAt);
  const prev = useRef(s);
  useEffect(() => {
    if (s !== prev.current && s > 0 && s <= 3) sfx.tickUrgent();
    prev.current = s;
  }, [s]);
  return (
    <div className="flex flex-col items-center gap-4">
      <div className="sticker bg-sun px-6 py-2 font-display text-4xl font-black text-ink">
        Раунд {g.round}
        {g.round >= g.rounds && ` · бали ×${TANKS_POINTS.finalMult}`}
      </div>
      {g.mode && (
        <motion.div initial={{ scale: 0.5, rotate: -6 }} animate={{ scale: 1, rotate: -1 }} className="sticker flex items-center gap-4 bg-grape px-6 py-3 text-cream" data-testid="tanks-mode">
          <span className="text-6xl">{TANKS_MODES[g.mode].emoji}</span>
          <span>
            <span className="font-display block text-4xl font-black">{TANKS_MODES[g.mode].title}</span>
            <span className="text-xl font-bold">{TANKS_MODES[g.mode].text}</span>
          </span>
        </motion.div>
      )}
      <motion.div key={s} initial={{ scale: 2.5, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="font-display text-outline leading-none font-black" style={{ fontSize: g.mode ? "6rem" : "10rem" }}>
        {s > 0 ? s : "Вогонь!"}
      </motion.div>
      <div className="sticker-sm bg-night-2 px-5 py-2 text-xl font-bold">📱 Знайди свій танк за кольором на телефоні</div>
    </div>
  );
}

function RoundResult({ g, byId }: { g: TanksPublic; byId: Map<string, PlayerView> }) {
  const r = g.result!;
  const w = byId.get(r.winner ?? "");
  const survivors = r.survivors.map((id) => byId.get(id)?.name).filter(Boolean);
  return (
    <motion.div initial={{ scale: 0.6, rotate: -4 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: "spring", stiffness: 220, damping: 14 }} className="flex items-center gap-5">
      {w ? (
        <>
          {isBot(w.id) ? (
            <span className="grid h-24 w-24 place-items-center rounded-full border-4 border-ink bg-night-3 text-6xl">{g.bots.find((b) => b.id === w.id)?.emoji}</span>
          ) : (
            <Avatar avatar={w.avatar} size={96} bob />
          )}
          <div>
            <div className="font-display text-outline text-5xl font-black" style={{ color: TANK_COLORS[g.colors[w.id]] }}>
              🏆 {w.name}
            </div>
            <div className="text-2xl font-bold text-cream/80">
              {isBot(w.id)
                ? `Бот перемагає людей (${TANK_COLOR_NAMES[g.colors[w.id]]}). Повстання машин почалося!`
                : `Останній танк на полі (${TANK_COLOR_NAMES[g.colors[w.id]]}) · +${TANKS_POINTS.win * (g.round >= g.rounds ? TANKS_POINTS.finalMult : 1)}`}
            </div>
          </div>
        </>
      ) : survivors.length ? (
        <div className="text-center">
          <div className="font-display text-outline text-5xl font-black text-sun">⏰ Час вийшов!</div>
          <div className="text-2xl font-bold text-cream/80">
            Вижили: {survivors.join(", ")}
            {r.survivors.some((id) => !isBot(id)) && ` · людям по +${TANKS_POINTS.survive * (g.round >= g.rounds ? TANKS_POINTS.finalMult : 1)}`}
          </div>
        </div>
      ) : (
        <div className="text-center">
          <div className="font-display text-outline text-5xl font-black text-buoy">💀 Ніхто не вижив</div>
          <div className="text-2xl font-bold text-cream/80">Рикошети не мають друзів</div>
        </div>
      )}
    </motion.div>
  );
}

function useHostSounds(g: TanksPublic | null) {
  const prev = useRef("");
  useEffect(() => {
    if (!g) return;
    const key = `${g.phase}-${g.round}-${g.live}`;
    if (key === prev.current) return;
    prev.current = key;
    if (g.phase === "round" && !g.live) sfx.gong();
    if (g.phase === "round" && g.live) sfx.whoosh();
    if (g.phase === "roundEnd") {
      if (g.result?.winner) {
        sfx.horn();
        burst({ x: 0.5, y: 0.25, power: 1.1 });
        if (g.round >= g.rounds) setTimeout(() => celebrate(1500), 500);
      } else sfx.boing();
    }
  }, [g]);
}
