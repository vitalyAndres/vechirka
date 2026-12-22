import { useEffect, useRef } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { EMOJI_KINDS, type EmojiPublic } from "@vechirka/shared";
import { useGamePublic } from "../../lib/useGame";
import { useNarration } from "../../lib/speech";
import { emojiLine } from "../narration";
import type { PlayerView } from "../../lib/types";
import { Avatar } from "../../components/Avatar";
import { Timer, TimerBar } from "../../components/Timer";
import { sfx } from "../../lib/sfx";
import { burst, celebrate } from "../../lib/confetti";
import { once } from "../../lib/once";
import { FinalHost } from "../Final";
import { Chip, Scores } from "../common";
import type { HostGameProps } from "../types";

type ById = Map<string, PlayerView>;

export function EmojiHost({ room, state, players }: HostGameProps) {
  const g = useGamePublic<EmojiPublic>(state);
  const byId: ById = new Map(players.map((p) => [p.id, p]));
  useNarration(g ? emojiLine(g, byId) : null);
  if (!g) return null;
  const kind = g.kind ? EMOJI_KINDS[g.kind] : null;

  return (
    <div className="flex flex-1 flex-col gap-5">
      {!["intro", "final", "scores", "compose"].includes(g.phase) && (
        <div className="flex items-center gap-3">
          <Chip>
            Ребус {g.turn}/{g.totalTurns}
          </Chip>
          {kind && (
            <Chip className="bg-cream text-ink">
              {kind.emoji} {kind.label}
            </Chip>
          )}
        </div>
      )}
      <AnimatePresence mode="wait">
        <motion.div
          key={`${g.phase}-${g.turn}`}
          initial={{ opacity: 0, y: 40, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -40, scale: 0.97 }}
          transition={{ duration: 0.3 }}
          className="flex flex-1 flex-col"
        >
          {g.phase === "intro" && <Intro g={g} />}
          {g.phase === "compose" && <Compose g={g} players={players} />}
          {(g.phase === "guess" || g.phase === "reveal") && <Guess g={g} byId={byId} players={players} />}
          {g.phase === "scores" && <Scores gained={g.gained} players={players} title="Рахунок 📊" />}
          {g.phase === "final" && <FinalHost players={players} room={room} awards={g.awards} />}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

function Intro({ g }: { g: EmojiPublic }) {
  useEffect(() => once(`emoji-intro-${g.serverNow}`, sfx.gong), [g.serverNow]);
  const rules = [
    ["🤫", "Кожен отримує секретну назву: фільм, пісню, казку чи приказку", "var(--color-sun)", -3],
    ["🧩", "Усі разом складають ребуси з емодзі — до шести штук", "var(--color-pink)", 2],
    ["⚡", "Далі відгадуємо по черзі. Хто швидше — тому більше", "var(--color-mint)", -1.5],
  ] as const;
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-10 text-center">
      <motion.div initial={{ scale: 0, rotate: -20 }} animate={{ scale: 1, rotate: -3 }} transition={{ type: "spring", damping: 9 }}>
        <div className="animate-wiggle inline-block text-8xl">🎬🍿</div>
        <h1 className="font-display text-outline mt-2 text-8xl font-black text-sun">Емодзі-кіно</h1>
      </motion.div>
      <div className="grid max-w-5xl grid-cols-3 gap-8">
        {rules.map(([emoji, text, color, tilt], i) => (
          <motion.div
            key={i}
            initial={{ y: 80, opacity: 0, rotate: 0 }}
            animate={{ y: 0, opacity: 1, rotate: tilt }}
            transition={{ delay: 0.4 + i * 0.35, type: "spring", damping: 12 }}
            className="sticker relative p-6 text-2xl font-bold text-ink"
            style={{ background: color }}
          >
            <div className="mb-3 text-6xl">{emoji}</div>
            {text}
          </motion.div>
        ))}
      </div>
      <div className="flex gap-4 text-2xl font-black">
        <span className="sticker-sm rotate-2 bg-cream px-4 py-2 text-ink">⚡ до 1000 за відгадку</span>
        <span className="sticker-sm -rotate-2 bg-buoy px-4 py-2 text-white">🥇 +200 найшвидшому</span>
        <span className="sticker-sm rotate-1 bg-grape px-4 py-2 text-cream">🎨 Автору +300 за кожного</span>
      </div>
      <div className="w-full max-w-xl">
        <TimerBar timer={g.timer} serverNow={g.serverNow} />
      </div>
    </div>
  );
}

function Compose({ g, players }: { g: EmojiPublic; players: PlayerView[] }) {
  const ready = new Set(g.done);
  const makers = players.filter((p) => g.actors.includes(p.id));
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-10 text-center">
      <div>
        <h2 className="font-display text-outline text-7xl font-black text-sun">Усі складають ребуси!</h2>
        <p className="mt-3 text-3xl font-bold text-cream/80">У кожного своя секретна назва — на телефоні</p>
      </div>
      <div className="flex max-w-6xl flex-wrap justify-center gap-6">
        {makers.map((p, i) => {
          const ok = ready.has(p.id);
          return (
            <motion.div
              key={p.id}
              initial={{ y: 60, opacity: 0 }}
              animate={{ y: 0, opacity: 1, rotate: ok ? 0 : [0, -3, 3, 0] }}
              transition={{ delay: i * 0.08, rotate: ok ? { duration: 0.2 } : { repeat: Infinity, duration: 1.6, delay: i * 0.2 } }}
              className={`sticker flex w-44 flex-col items-center gap-2 px-3 py-4 ${ok ? "bg-mint text-ink" : "bg-night-2"}`}
            >
              <Avatar avatar={p.avatar} size={84} seed={p.joinedAt} />
              <span className="w-full truncate text-xl font-black">{p.name}</span>
              <span className="text-3xl">{ok ? "✅" : ["🤔", "🧩", "🎨", "✨"][i % 4]}</span>
            </motion.div>
          );
        })}
      </div>
      <Timer timer={g.timer} serverNow={g.serverNow} size={110} sound />
    </div>
  );
}

function Guess({ g, byId, players }: { g: EmojiPublic; byId: ById; players: PlayerView[] }) {
  const reveal = g.phase === "reveal";
  const solved = new Map(g.solvers.map((s) => [s.id, s]));
  const prev = useRef(g.solvers.length);
  useEffect(() => {
    if (g.solvers.length > prev.current) {
      sfx.ding();
      if (g.solvers.length === 1) burst({ power: 0.5 });
    }
    prev.current = g.solvers.length;
  }, [g.solvers.length]);
  useEffect(() => {
    if (reveal) once(`emoji-reveal-${g.turn}`, () => (g.solvers.length ? (sfx.fanfare(), celebrate(1200)) : sfx.boing()));
  }, [reveal]); // eslint-disable-line react-hooks/exhaustive-deps
  const guessers = players.filter((p) => p.id !== g.author);
  const a = g.author ? byId.get(g.author) : null;

  return (
    <div className="flex flex-1 gap-8">
      <div className="relative flex flex-1 flex-col items-center justify-center gap-8">
        {g.emojis.length ? (
          <div className="sticker flex flex-wrap justify-center gap-4 bg-cream px-10 py-8" data-testid="rebus">
            {g.emojis.map((e, i) => (
              <motion.span
                key={i}
                data-alb={`emoji-${i}`}
                initial={{ scale: 0, rotate: -40 }}
                animate={{ scale: 1, rotate: 0 }}
                transition={{ delay: reveal ? 0 : i * 0.35, type: "spring", damping: 8 }}
                className="text-[7.5rem] leading-none"
              >
                {e}
              </motion.span>
            ))}
          </div>
        ) : (
          <div className="text-4xl font-bold text-cream/70">😶 Ребус так і не склався — йдемо далі</div>
        )}
        {reveal && g.answer ? (
          <motion.div initial={{ scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: "spring", damping: 9 }} className="text-center">
            <div className="text-2xl font-bold text-cream/60">Це було:</div>
            <div className="font-display text-outline text-7xl font-black text-sun" data-testid="answer">
              {g.answer}
            </div>
            {g.authorPoints > 0 && (
              <div className="mt-2 text-2xl font-black">
                🎨 {a?.name}: +{g.authorPoints}
              </div>
            )}
          </motion.div>
        ) : (
          g.mask && (
            <div className="font-display flex flex-wrap justify-center gap-x-8 gap-y-2 text-6xl font-black tracking-[0.3em] text-cream" data-testid="mask">
              {g.mask.split(" ").map((w, i) => (
                <span key={i}>{w}</span>
              ))}
            </div>
          )
        )}
        {!reveal && (
          <div className="w-full max-w-3xl">
            <TimerBar timer={g.timer} serverNow={g.serverNow} />
          </div>
        )}
        {/* Невдалі здогадки — кумедні наліпки */}
        {!reveal &&
          g.misses.map((m, i) => (
            <motion.span
              key={`${m.text}-${i}`}
              initial={{ scale: 0, opacity: 0 }}
              animate={{ scale: 1, opacity: 0.85 }}
              className="sticker-sm pointer-events-none absolute bg-night-2 px-3 py-1 text-xl font-bold"
              style={{ left: `${(i * 37) % 80}%`, top: i % 2 ? `${4 + ((i * 13) % 14)}%` : `${82 + ((i * 7) % 12)}%`, rotate: `${((i * 23) % 14) - 7}deg` }}
            >
              ❌ {m.text}
              {m.n > 1 && <span className="ml-1 text-sun">×{m.n}</span>}
            </motion.span>
          ))}
      </div>
      <div className="flex w-72 shrink-0 flex-col gap-3">
        <div className="font-display text-xl font-black text-cream/60">{reveal ? "Вгадали:" : "Хто вже знає:"}</div>
        {guessers.map((p) => {
          const s = solved.get(p.id);
          return (
            <motion.div
              key={p.id}
              layout
              className={`sticker-sm flex items-center gap-3 px-3 py-2 ${s ? "bg-mint text-ink" : "bg-night-2"}`}
              animate={s ? { scale: [1, 1.08, 1] } : {}}
            >
              <Avatar avatar={p.avatar} size={40} seed={p.joinedAt} dimmed={!s && !reveal} />
              <span className="flex-1 truncate font-bold">{p.name}</span>
              <span className="font-display font-black">{s ? `${s.first ? "🥇 " : "✔ "}+${s.points}` : reveal ? "—" : "🤔"}</span>
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}
