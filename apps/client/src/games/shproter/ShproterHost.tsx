import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { SH_BODIES, SH_WAND_BY_ID, SH_WANDS, curseCount, formLabel, totalCurses, type ShEvent, type ShPublic } from "@vechirka/shared";
import { useGamePublic } from "../../lib/useGame";
import { useNarration } from "../../lib/speech";
import { useMusicPlaylist } from "../../lib/music";
import type { PlayerView } from "../../lib/types";
import { Avatar } from "../../components/Avatar";
import { Timer, TimerBar } from "../../components/Timer";
import { sfx } from "../../lib/sfx";
import { burst, celebrate } from "../../lib/confetti";
import { FinalHost } from "../Final";
import { Scores } from "../common";
import { shproterLine } from "../narration";
import type { HostGameProps } from "../types";
import { Creature } from "./Creature";

export function ShproterHost({ room, state, players }: HostGameProps) {
  const g = useGamePublic<ShPublic>(state);
  const byId = new Map(players.map((p) => [p.id, p]));
  useNarration(g ? shproterLine(g, byId) : null);
  useMusicPlaylist("magic", 0.35);
  useHostSounds(g);
  if (!g) return null;
  const cast = players.filter((p) => g.forms[p.id]);

  return (
    <>
      <MagicSky />
      {g.phase === "final" ? (
        <FinalHost players={players} room={room} awards={g.awards} />
      ) : (
        <AnimatePresence mode="wait">
          <motion.div
            key={g.phase === "cast" ? `cast-${g.lesson}` : `${g.phase}-${g.lesson}`}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            className="flex min-h-0 flex-1 flex-col"
          >
            {g.phase === "intro" && <Intro g={g} players={cast} />}
            {g.phase === "lesson" && <Lesson g={g} players={cast} />}
            {g.phase === "cast" && <Cast g={g} players={cast} byId={byId} />}
            {(g.phase === "cleared" || g.phase === "failed") && <LessonEnd g={g} players={cast} />}
          </motion.div>
        </AnimatePresence>
      )}
    </>
  );
}

function useHostSounds(g: ShPublic | null) {
  const prev = useRef("");
  const lastEvent = useRef(0);
  useEffect(() => {
    if (!g) return;
    const key = `${g.phase}-${g.lesson}-${g.round}`;
    if (key !== prev.current) {
      prev.current = key;
      if (g.phase === "lesson") sfx.gong();
      if (g.phase === "cast") sfx.whoosh();
      if (g.phase === "cleared") {
        sfx.fanfare();
        celebrate(3500);
      }
      if (g.phase === "failed") sfx.boing();
    }
    const ev = g.events.at(-1);
    if (ev && ev.n !== lastEvent.current) {
      lastEvent.current = ev.n;
      if (ev.bounced) sfx.boing();
      else if (ev.delta > 0) sfx.ding();
      else sfx.whoosh();
    }
  }, [g]);
}

// ---------- Атмосфера ----------

/** Нічне небо чарівної школи: зорі, свічки, що літають, і магічний пил */
function MagicSky() {
  const stars = useMemo(
    () => Array.from({ length: 70 }, (_, i) => ({ x: (i * 37.7) % 100, y: (i * 53.3) % 100, s: 1 + ((i * 7) % 3), d: (i % 7) * 0.6 })),
    [],
  );
  const candles = useMemo(() => Array.from({ length: 9 }, (_, i) => ({ x: 6 + i * 11 + ((i * 13) % 5), y: 8 + ((i * 29) % 22), d: i * 0.7 })), []);
  const dust = useMemo(() => Array.from({ length: 18 }, (_, i) => ({ x: (i * 41) % 100, d: (i * 1.3) % 12, dur: 10 + (i % 6) * 2 })), []);
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-[9] overflow-hidden">
      <div className="absolute inset-0" style={{ background: "radial-gradient(ellipse at 50% 0%, #3a2483 0%, #1a0f3d 45%, #07031a 100%)" }} />
      <div className="absolute -bottom-[30vh] left-1/2 h-[60vh] w-[120vw] -translate-x-1/2 rounded-[50%] bg-[#7c3aed]/25 blur-[90px]" />
      {/* Місяць */}
      <div className="absolute top-[6vh] right-[7vw] h-28 w-28 rounded-full bg-[#fff6d5] shadow-[0_0_80px_30px_rgb(255_240_190/0.35)]">
        <div className="absolute top-3 left-6 h-6 w-6 rounded-full bg-[#efe2b3]" />
        <div className="absolute top-14 left-14 h-4 w-4 rounded-full bg-[#efe2b3]" />
      </div>
      {stars.map((s, i) => (
        <motion.div
          key={i}
          className="absolute rounded-full bg-white"
          style={{ left: `${s.x}%`, top: `${s.y * 0.7}%`, width: s.s, height: s.s }}
          animate={{ opacity: [0.2, 1, 0.2] }}
          transition={{ duration: 2.5 + s.d, repeat: Infinity, delay: s.d }}
        />
      ))}
      {candles.map((c, i) => (
        <motion.div
          key={i}
          className="absolute text-3xl opacity-80"
          style={{ left: `${c.x}%`, top: `${c.y}%`, filter: "drop-shadow(0 0 12px #ffcf6b)" }}
          animate={{ y: [0, -14, 0] }}
          transition={{ duration: 4 + (i % 3), repeat: Infinity, delay: c.d, ease: "easeInOut" }}
        >
          🕯️
        </motion.div>
      ))}
      {dust.map((p, i) => (
        <motion.div
          key={i}
          className="absolute bottom-0 text-lg"
          style={{ left: `${p.x}%` }}
          initial={{ y: 0, opacity: 0 }}
          animate={{ y: "-105vh", opacity: [0, 0.8, 0], x: [0, 30, -20, 0] }}
          transition={{ duration: p.dur, repeat: Infinity, delay: p.d, ease: "linear" }}
        >
          {i % 3 === 0 ? "✨" : i % 3 === 1 ? "⭐" : "💫"}
        </motion.div>
      ))}
    </div>
  );
}

function Big({ children }: { children: ReactNode }) {
  return <div className="flex flex-1 flex-col items-center justify-center gap-6 text-center">{children}</div>;
}

function Title({ children, sub }: { children: ReactNode; sub?: ReactNode }) {
  return (
    <motion.div initial={{ scale: 0, rotate: -12 }} animate={{ scale: 1, rotate: -2 }} transition={{ type: "spring", damping: 9 }}>
      <h1 className="font-display text-outline text-6xl font-black text-sun drop-shadow-[0_0_30px_rgb(255_200_80/0.5)]">{children}</h1>
      {sub && <div className="font-display mt-2 text-3xl font-black text-cream/80">{sub}</div>}
    </motion.div>
  );
}

// ---------- Вступ ----------

function Intro({ g, players }: { g: ShPublic; players: PlayerView[] }) {
  const rules = [
    ["🐸", "На уроці магії все пішло шкереберть: усіх зачаровано"],
    ["🪄", "У кожного — своя чарівна паличка. Раз за раунд можна чаклувати"],
    ["🤝", "Радьтеся вголос! Розчаклуйте всіх, поки не скінчилися раунди"],
  ] as const;
  const sample = useMemo(() => [...SH_WANDS].sort(() => Math.random() - 0.5).slice(0, 7), []);
  return (
    <Big>
      <Title sub="Школа чарів і шпротознавства">
        <span className="mr-4 inline-block animate-wiggle">🧙</span>Гарі Шпротер<span className="ml-4 inline-block animate-bob">🐟</span>
      </Title>
      <div className="flex flex-wrap justify-center gap-2">
        {players.map((p, i) => (
          <motion.div key={p.id} initial={{ y: 80, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.3 + i * 0.12 }}>
            <Creature avatar={p.avatar} form={g.forms[p.id]} size={80} badge={false} />
          </motion.div>
        ))}
      </div>
      <div className="grid max-w-5xl grid-cols-3 gap-6">
        {rules.map(([emoji, text], i) => (
          <motion.div
            key={i}
            initial={{ y: 60, opacity: 0 }}
            animate={{ y: 0, opacity: 1, rotate: [-2, 1.5, -1][i] }}
            transition={{ delay: 1 + i * 0.25 }}
            className="sticker p-5 text-xl font-bold text-ink"
            style={{ background: ["#c4a3ff", "var(--color-sun)", "var(--color-mint)"][i] }}
          >
            <div className="mb-2 text-5xl">{emoji}</div>
            {text}
          </motion.div>
        ))}
      </div>
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 2 }} className="flex flex-col items-center gap-3">
        <div className="font-display text-2xl font-black text-cream/80">{SH_WANDS.length} паличок, наприклад:</div>
        <div className="flex flex-wrap justify-center gap-3">
          {sample.map((w, i) => (
            <motion.span
              key={w.id}
              initial={{ scale: 0, rotate: -30 }}
              animate={{ scale: 1, rotate: i % 2 ? 3 : -3 }}
              transition={{ delay: 2.2 + i * 0.12, type: "spring" }}
              className="sticker-sm bg-night-2 px-3 py-1 text-lg font-bold"
            >
              {w.emoji} {w.name}
            </motion.span>
          ))}
        </div>
      </motion.div>
      <div className="w-full max-w-xl">
        <TimerBar timer={g.timer} serverNow={g.serverNow} />
      </div>
    </Big>
  );
}

// ---------- Початок уроку ----------

function Lesson({ g, players }: { g: ShPublic; players: PlayerView[] }) {
  return (
    <Big>
      <Title sub={`Розв'язок є завжди. Раундів: ${g.rounds} — з них ${g.rounds - g.par} про запас`}>{g.lessonTitle}</Title>
      <div className="flex max-w-6xl flex-wrap justify-center gap-4">
        {players.map((p, i) => {
          const w = SH_WAND_BY_ID[g.wands[p.id]];
          return (
            <motion.div
              key={p.id}
              initial={{ scale: 0, rotate: 30 }}
              animate={{ scale: 1, rotate: i % 2 ? 2 : -2 }}
              transition={{ delay: 0.4 + i * 0.15, type: "spring", damping: 11 }}
              className="sticker flex w-64 flex-col items-center gap-1 bg-night-2 p-3"
            >
              <Creature avatar={p.avatar} form={g.forms[p.id]} size={64} />
              <div className="font-display max-w-full truncate text-xl font-black">{p.name}</div>
              {w && (
                <div className="text-center">
                  <div className="font-display text-lg font-black text-sun">
                    {w.emoji} {w.name}
                  </div>
                  <div className="text-sm font-bold text-cream/70">{w.desc}</div>
                </div>
              )}
            </motion.div>
          );
        })}
      </div>
      <div className="w-full max-w-xl">
        <TimerBar timer={g.timer} serverNow={g.serverNow} />
      </div>
    </Big>
  );
}

// ---------- Чаклування ----------

function Cast({ g, players, byId }: { g: ShPublic; players: PlayerView[]; byId: Map<string, PlayerView> }) {
  const left = totalCurses(g.forms);
  const acted = new Set(g.acted);
  const passed = new Set(g.passed);
  const last = g.events.at(-1) ?? null;
  const boxRef = useRef<HTMLDivElement>(null);
  const cards = useRef(new Map<string, HTMLDivElement>());
  const big = players.length <= 4;

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4">
      <div className="flex items-center gap-4">
        <div className="sticker-sm font-display bg-grape px-4 py-1 text-2xl font-black text-cream">
          📜 Урок {g.lesson}/{g.lessons}
        </div>
        <div className="sticker-sm font-display bg-night-2 px-4 py-1 text-2xl font-black">
          Раунд <span className="text-sun">{g.round}</span> з {g.rounds}
        </div>
        <motion.div
          key={left}
          initial={{ scale: 1.5 }}
          animate={{ scale: 1 }}
          className={`sticker-sm font-display px-4 py-1 text-2xl font-black ${left ? "bg-pink text-ink" : "bg-mint text-ink"}`}
        >
          {left ? `Заклять лишилося: ${left}` : "Усіх розчакловано!"}
        </motion.div>
        <div className="ml-auto">
          <Timer timer={g.timer} serverNow={g.serverNow} size={84} sound />
        </div>
      </div>

      <EventBanner ev={last} byId={byId} />

      <div ref={boxRef} className="relative flex flex-1 flex-wrap content-center items-start justify-center gap-x-6 gap-y-4">
        {players.map((p) => {
          const w = SH_WAND_BY_ID[g.wands[p.id]];
          const form = g.forms[p.id];
          const done = acted.has(p.id);
          const hinted = g.hint?.caster === p.id;
          const targeted = g.hint?.target === p.id;
          return (
            <div
              key={p.id}
              ref={(el) => {
                if (el) cards.current.set(p.id, el);
                else cards.current.delete(p.id);
              }}
              className={`relative flex flex-col items-center rounded-3xl px-3 pt-1 pb-3 transition ${
                hinted ? "bg-[#7c3aed]/40 ring-4 ring-[#c4a3ff]" : targeted ? "bg-[#7c3aed]/20 ring-2 ring-[#c4a3ff]/60" : ""
              }`}
              style={{ width: big ? 290 : 220 }}
            >
              <Sound ev={last} id={p.id} form={form.body} />
              <Creature avatar={p.avatar} form={form} size={big ? 150 : 108} dimmed={!p.connected} badge={false} />
              <div className="font-display flex max-w-full items-center gap-1.5 truncate text-2xl font-black">
                {p.id === g.firstId && (
                  <span className="sticker-sm bg-sun px-1.5 text-sm font-black text-ink" title="Гравець №1">
                    №1
                  </span>
                )}
                {p.name}
                {curseCount(form) > 0 && <span className="sticker-sm bg-grape px-1.5 text-sm text-cream">🪄{curseCount(form)}</span>}
                {done && <span className="text-lg">{passed.has(p.id) ? "💤" : "✔"}</span>}
              </div>
              <div className="max-w-full truncate text-sm font-bold text-cream/60">{curseCount(form) ? formLabel(form) : "✨ без заклять"}</div>
              {w && (
                <div
                  className={`sticker-sm mt-1 max-w-full truncate px-2 py-0.5 text-base font-black ${done ? "bg-night-3 text-cream/50" : "bg-sun text-ink"}`}
                  title={w.desc}
                >
                  {w.emoji} {w.name}
                </div>
              )}
              {w && <div className="mt-0.5 line-clamp-2 text-center text-xs font-bold text-cream/50">{w.desc}</div>}
            </div>
          );
        })}
        <Beam ev={last} box={boxRef} cards={cards} />
      </div>

      <AnimatePresence>
        {g.hint && (
          <motion.div
            initial={{ y: 40, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 40, opacity: 0 }}
            className="sticker mx-auto flex items-center gap-3 bg-[#c4a3ff] px-5 py-2 text-xl font-bold text-ink"
          >
            <span className="animate-bob text-4xl">🔮</span>
            Кришталева куля шепоче: <b>{byId.get(g.hint.caster)?.name}</b>
            {g.hint.target ? (
              <>
                , чаклуй на <b>{byId.get(g.hint.target)?.name}</b>!
              </>
            ) : (
              ", махни паличкою!"
            )}
            <span className="text-base opacity-70">(−{g.hint.gain})</span>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/** Підпис над останньою подією: хто, чим, на кого і що вийшло */
function EventBanner({ ev, byId }: { ev: ShEvent | null; byId: Map<string, PlayerView> }) {
  return (
    <div className="flex min-h-[5.5rem] items-center justify-center">
      <AnimatePresence mode="wait">
        {ev ? (
          <motion.div
            key={ev.n}
            initial={{ scale: 0.6, opacity: 0, rotate: -3 }}
            animate={{ scale: 1, opacity: 1, rotate: 0 }}
            exit={{ opacity: 0, y: -20 }}
            transition={{ type: "spring", damping: 12 }}
            className={`sticker flex max-w-6xl items-center gap-4 px-5 py-2 text-ink ${ev.bounced ? "bg-cream" : ev.delta > 0 ? "bg-mint" : ev.delta < 0 ? "bg-pink" : "bg-sky"}`}
          >
            <Avatar avatar={byId.get(ev.caster)?.avatar ?? 0} size={48} />
            <div className="text-left">
              <div className="font-display text-xl font-black">
                {byId.get(ev.caster)?.name}: {SH_WAND_BY_ID[ev.wand]?.emoji} {SH_WAND_BY_ID[ev.wand]?.name}
                {ev.target && <> → {byId.get(ev.target)?.name}</>}
                {ev.points > 0 && <span className="ml-2 text-[#237804]">+{ev.points}</span>}
              </div>
              <div className="text-lg leading-snug font-bold">{ev.text}</div>
            </div>
          </motion.div>
        ) : (
          <motion.div key="none" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="font-display text-2xl font-black text-cream/60">
            🪄 Чаклуйте з телефонів! Радьтеся вголос — у кого яка паличка, видно під кожним.
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/** Звук тварини над тим, кого щойно перетворили */
function Sound({ ev, id, form }: { ev: ShEvent | null; id: string; form: keyof typeof SH_BODIES }) {
  const show = ev && ev.changed.includes(id) && SH_BODIES[form].sound;
  return (
    <AnimatePresence>
      {show && (
        <motion.div
          key={`${ev!.n}-${id}`}
          initial={{ scale: 0, y: 10, opacity: 0 }}
          animate={{ scale: 1, y: 0, opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ type: "spring", damping: 10 }}
          className="sticker-sm absolute -top-4 right-0 z-10 bg-cream px-2 py-0.5 text-base font-black text-ink"
        >
          {SH_BODIES[form].sound}
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/** Промінь від чарівника до цілі й спалах на тих, кого змінило */
function Beam({ ev, box, cards }: { ev: ShEvent | null; box: React.RefObject<HTMLDivElement | null>; cards: React.RefObject<Map<string, HTMLDivElement>> }) {
  const [geo, setGeo] = useState<{ n: number; from: { x: number; y: number }; to: { x: number; y: number } | null; puffs: { x: number; y: number }[] } | null>(null);
  useLayoutEffect(() => {
    if (!ev || !box.current) return;
    const base = box.current.getBoundingClientRect();
    const center = (id: string) => {
      const r = cards.current.get(id)?.getBoundingClientRect();
      return r ? { x: r.left - base.left + r.width / 2, y: r.top - base.top + r.height * 0.38 } : null;
    };
    const from = center(ev.caster);
    if (!from) return;
    const to = ev.target && ev.target !== ev.caster ? center(ev.target) : null;
    const puffs = (ev.changed.length ? ev.changed : ev.target ? [ev.target] : []).map(center).filter((p): p is { x: number; y: number } => !!p);
    setGeo({ n: ev.n, from, to, puffs });
    const id = window.setTimeout(() => setGeo(null), 1600);
    if (!ev.bounced) burst({ x: (base.left + (to ?? from).x) / window.innerWidth, y: (base.top + (to ?? from).y) / window.innerHeight, power: 0.35 });
    return () => clearTimeout(id);
  }, [ev?.n]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!geo) return null;
  return (
    <svg className="pointer-events-none absolute inset-0 h-full w-full overflow-visible">
      <defs>
        <linearGradient id={`beam-${geo.n}`} x1={geo.from.x} y1={geo.from.y} x2={geo.to?.x ?? geo.from.x} y2={geo.to?.y ?? geo.from.y} gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#fff6d5" />
          <stop offset="100%" stopColor="#c4a3ff" />
        </linearGradient>
      </defs>
      {geo.to && (
        <>
          <motion.line
            x1={geo.from.x}
            y1={geo.from.y}
            x2={geo.to.x}
            y2={geo.to.y}
            stroke="#c4a3ff"
            strokeWidth={22}
            strokeLinecap="round"
            opacity={0.35}
            style={{ filter: "blur(6px)" }}
            initial={{ pathLength: 0 }}
            animate={{ pathLength: 1, opacity: [0.5, 0.5, 0] }}
            transition={{ duration: 1.2 }}
          />
          <motion.line
            x1={geo.from.x}
            y1={geo.from.y}
            x2={geo.to.x}
            y2={geo.to.y}
            stroke={`url(#beam-${geo.n})`}
            strokeWidth={7}
            strokeLinecap="round"
            initial={{ pathLength: 0, opacity: 1 }}
            animate={{ pathLength: 1, opacity: [1, 1, 0] }}
            transition={{ duration: 1.2 }}
          />
        </>
      )}
      {geo.puffs.map((p, i) => (
        <motion.text
          key={i}
          x={p.x}
          y={p.y}
          textAnchor="middle"
          dominantBaseline="middle"
          fontSize={70}
          initial={{ scale: 0, opacity: 0 }}
          animate={{ scale: [0, 1.6, 2], opacity: [0, 1, 0] }}
          transition={{ duration: 1.1, delay: geo.to ? 0.35 : 0 }}
          style={{ transformOrigin: `${p.x}px ${p.y}px` }}
        >
          💥
        </motion.text>
      ))}
    </svg>
  );
}

// ---------- Кінець уроку ----------

function LessonEnd({ g, players }: { g: ShPublic; players: PlayerView[] }) {
  const r = g.result;
  const ok = r?.cleared;
  useEffect(() => {
    if (ok) burst({ y: 0.35, power: 1 });
  }, [ok]);
  return (
    <div className="flex flex-1 flex-col items-center gap-6">
      <Title
        sub={
          ok
            ? `За ${r!.roundsUsed} ${r!.roundsUsed === 1 ? "раунд" : r!.roundsUsed < 5 ? "раунди" : "раундів"}! Кожному +${r!.bonus}`
            : `Лишилося заклять: ${r?.left}. Професор Шпротер знімає їх сам… і тяжко зітхає`
        }
      >
        {ok ? "🎉 Усіх розчакловано!" : "⌛ Час вийшов!"}
      </Title>
      <div className="flex flex-wrap justify-center gap-3">
        {players.map((p, i) => (
          <motion.div key={p.id} initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.2 + i * 0.1 }} className="flex flex-col items-center">
            <Creature avatar={p.avatar} form={g.forms[p.id]} size={80} />
            <div className="font-display text-lg font-black">{p.name}</div>
          </motion.div>
        ))}
      </div>
      <div className="w-full flex-1">
        <Scores gained={g.gained} players={players} title={ok ? "Рахунок 🪄" : "Рахунок 🐟"} />
      </div>
    </div>
  );
}
