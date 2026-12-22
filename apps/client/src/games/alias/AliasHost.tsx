import { useEffect, useRef, type ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ALIAS_LEVELS, ALIAS_MODE_ORDER, ALIAS_MODES, type AliasPublic } from "@vechirka/shared";
import { useCountdown, useGamePublic } from "../../lib/useGame";
import { useNarration } from "../../lib/speech";
import type { PlayerView } from "../../lib/types";
import { Avatar } from "../../components/Avatar";
import { Timer, TimerBar } from "../../components/Timer";
import { sfx } from "../../lib/sfx";
import { burst } from "../../lib/confetti";
import { FinalHost } from "../Final";
import { Chip, Scores } from "../common";
import { aliasLine } from "../narration";
import type { HostGameProps } from "../types";

export function AliasHost({ room, state, players }: HostGameProps) {
  const g = useGamePublic<AliasPublic>(state);
  const byId = new Map(players.map((p) => [p.id, p]));
  useNarration(g ? aliasLine(g, byId) : null);
  useHostSounds(g);
  if (!g) return null;
  if (g.phase === "final") return <FinalHost players={players} room={room} awards={g.awards} />;
  if (g.phase === "scores") return <Scores gained={g.gained} players={players} title={`Раунд ${g.round?.number}: підсумки`} />;

  return (
    <AnimatePresence mode="wait">
      <motion.div
        key={g.phase === "word" || g.phase === "reveal" ? "play" : g.phase}
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -20 }}
        className="flex min-h-0 flex-1 flex-col"
      >
        {g.phase === "intro" && <Intro g={g} byId={byId} />}
        {g.phase === "roundIntro" && <RoundIntro g={g} />}
        {(g.phase === "word" || g.phase === "reveal") && <Play g={g} players={players} byId={byId} />}
      </motion.div>
    </AnimatePresence>
  );
}

function useHostSounds(g: AliasPublic | null) {
  const prev = useRef({ key: "", guessed: 0, clues: 0 });
  useEffect(() => {
    if (!g) return;
    const key = `${g.phase}-${g.round?.number}-${g.word?.index ?? g.reveal?.word ?? ""}`;
    const p = prev.current;
    if (key !== p.key) {
      if (g.phase === "roundIntro") sfx.gong();
      if (g.phase === "word") sfx.whoosh();
      if (g.phase === "reveal") (g.reveal?.guessed.length ? sfx.ding : sfx.boing)();
      p.guessed = 0;
      p.clues = 0;
    }
    if (g.phase === "word") {
      if (g.guessed.length > p.guessed) {
        sfx.pop();
        if (p.guessed === 0) burst({ x: 0.5, y: 0.85, power: 0.6 });
      }
      if ((g.word?.clues.length ?? 0) > p.clues && p.clues > 0) sfx.tick();
      p.guessed = g.guessed.length;
      p.clues = g.word?.clues.length ?? 0;
    }
    p.key = key;
  }, [g]);
}

function Big({ children }: { children: ReactNode }) {
  return <div className="flex flex-1 flex-col items-center justify-center gap-6 text-center">{children}</div>;
}

function Intro({ g, byId }: { g: AliasPublic; byId: Map<string, PlayerView> }) {
  const rules = [
    ["📺", "Підказки до слова з'являються на екрані одна за одною"],
    ["⌨️", "Усі одночасно пишуть відгадку на телефонах — скільки завгодно спроб"],
    ["🦘", "Хто вгадав найбільше слів за раунд — молодець. Першому — бонус!"],
  ] as const;
  return (
    <Big>
      <motion.div initial={{ scale: 0, rotate: -20 }} animate={{ scale: 1, rotate: -3 }} transition={{ type: "spring", damping: 9 }}>
        <div className="animate-wiggle inline-block text-8xl">🦘</div>
        <h1 className="font-display text-outline mt-2 text-7xl font-black text-sun">Австралійський еліас</h1>
      </motion.div>
      <div className="grid max-w-5xl grid-cols-3 gap-6">
        {rules.map(([emoji, text], i) => (
          <motion.div
            key={i}
            initial={{ y: 60, opacity: 0 }}
            animate={{ y: 0, opacity: 1, rotate: [-2, 1.5, -1][i] }}
            transition={{ delay: 0.3 + i * 0.25 }}
            className="sticker p-5 text-xl font-bold text-ink"
            style={{ background: ["var(--color-sun)", "var(--color-pink)", "var(--color-mint)"][i] }}
          >
            <div className="mb-2 text-5xl">{emoji}</div>
            {text}
          </motion.div>
        ))}
      </div>
      <div className="font-display text-3xl font-black">📱 Голосуйте за складність на телефонах</div>
      <div className="grid w-full max-w-5xl grid-cols-4 gap-4">
        {ALIAS_MODE_ORDER.map((m) => {
          const voters = Object.entries(g.votes)
            .filter(([, v]) => v === m)
            .map(([id]) => byId.get(id))
            .filter(Boolean) as PlayerView[];
          return (
            <div key={m} className={`card flex flex-col items-center gap-2 p-4 ${voters.length ? "border-sun" : ""}`}>
              <div className="text-4xl">{ALIAS_MODES[m].emoji}</div>
              <div className="font-display text-2xl font-black">{ALIAS_MODES[m].title}</div>
              <div className="text-sm text-cream/60">{ALIAS_MODES[m].text}</div>
              <div className="flex min-h-10 flex-wrap justify-center gap-1">
                {voters.map((p) => (
                  <motion.div key={p.id} initial={{ scale: 0 }} animate={{ scale: 1 }}>
                    <Avatar avatar={p.avatar} size={36} />
                  </motion.div>
                ))}
              </div>
            </div>
          );
        })}
      </div>
      <div className="w-full max-w-xl">
        <TimerBar timer={g.timer} serverNow={g.serverNow} />
      </div>
    </Big>
  );
}

function RoundIntro({ g }: { g: AliasPublic }) {
  const r = g.round!;
  const lv = ALIAS_LEVELS[r.level];
  return (
    <Big>
      <motion.h1
        initial={{ scale: 4, rotate: 10, opacity: 0 }}
        animate={{ scale: 1, rotate: -2, opacity: 1 }}
        transition={{ type: "spring", damping: 10 }}
        className="font-display text-outline text-9xl font-black"
      >
        Раунд {r.number}
      </motion.h1>
      <motion.div
        initial={{ scale: 0, rotate: -20 }}
        animate={{ scale: 1, rotate: -4 }}
        transition={{ delay: 0.4 }}
        className="sticker font-display bg-cream px-8 py-3 text-5xl font-black text-ink"
      >
        {lv.emoji} {lv.title}
      </motion.div>
      <p className="max-w-3xl text-2xl font-bold text-cream/75">{lv.text}</p>
      <p className="text-2xl font-black text-sun">⏱ Вгадайте якомога більше слів, поки не скінчиться час!</p>
    </Big>
  );
}

function RoundClock({ g }: { g: AliasPublic }) {
  const { seconds, active } = useCountdown(g.roundTimer, g.serverNow);
  if (!active) return null;
  return (
    <div className={`sticker-sm font-display px-4 py-1 text-3xl font-black tabular-nums ${seconds <= 10 ? "bg-buoy text-white" : "bg-night-2"}`}>
      ⏱ {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}
    </div>
  );
}

function Play({ g, players, byId }: { g: AliasPublic; players: PlayerView[]; byId: Map<string, PlayerView> }) {
  const r = g.round!;
  const lv = ALIAS_LEVELS[r.level];
  const w = g.word;
  const ranked = [...players].sort((a, b) => (g.roundWords[b.id] ?? 0) - (g.roundWords[a.id] ?? 0) || b.score - a.score);
  return (
    <div className="grid min-h-0 flex-1 grid-cols-[1fr_300px] gap-8">
      <div className="flex min-h-0 flex-col gap-5">
        <div className="flex flex-wrap items-center gap-3">
          <Chip>
            Раунд {r.number}/{r.total}
          </Chip>
          <Chip className="bg-cream text-ink">
            {lv.emoji} {lv.title}
          </Chip>
          {w && <Chip>Слово {w.index}</Chip>}
          {w?.golden && (
            <motion.span initial={{ scale: 0, rotate: -20 }} animate={{ scale: 1, rotate: -2 }} transition={{ type: "spring", damping: 8 }}>
              <Chip className="bg-sun text-ink">🪙 Золоте слово ×2</Chip>
            </motion.span>
          )}
          {w && (
            <motion.span key={w.worth} initial={{ scale: 1.5 }} animate={{ scale: 1 }}>
              <Chip className="bg-mint text-ink">зараз +{w.worth}</Chip>
            </motion.span>
          )}
          <div className="ml-auto flex items-center gap-4">
            <RoundClock g={g} />
            {g.phase === "word" && <Timer timer={g.timer} serverNow={g.serverNow} size={84} sound />}
          </div>
        </div>

        <AnimatePresence mode="wait">
          {g.phase === "word" && w ? (
            <motion.div key={`w-${r.number}-${w.index}`} initial={{ opacity: 0, x: 60 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -60 }} className="flex flex-col gap-4">
              {w.clues.map((c, i) => (
                <motion.div
                  key={i}
                  data-alb={`clue-${i}`}
                  initial={{ scale: 0.6, opacity: 0, rotate: -3 }}
                  animate={{ scale: 1, opacity: 1, rotate: i % 2 ? 0.6 : -0.6 }}
                  transition={{ type: "spring", stiffness: 220, damping: 16 }}
                  className={`sticker flex items-start gap-4 px-6 py-4 text-left ${i === w.clues.length - 1 ? "bg-cream text-ink" : "bg-night-2 text-cream/80"}`}
                >
                  <span className="font-display text-3xl font-black opacity-50">{i + 1}</span>
                  <span className={`font-bold ${i === w.clues.length - 1 ? "text-4xl" : "text-2xl"}`} data-testid="clue">
                    {c}
                  </span>
                </motion.div>
              ))}
              {w.clues.length < w.totalClues && (
                <div className="text-xl font-bold text-cream/40">💡 Ще {w.totalClues - w.clues.length} {w.totalClues - w.clues.length === 1 ? "підказка" : "підказки"} — скоро…</div>
              )}
              {w.pattern && (
                <motion.div
                  key={w.pattern}
                  initial={{ scale: 1.2, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  className="font-display self-center pt-2 text-6xl font-black tracking-wider whitespace-pre text-sun"
                  data-testid="pattern"
                >
                  {w.pattern}
                </motion.div>
              )}
            </motion.div>
          ) : g.reveal ? (
            <motion.div key="reveal" initial={{ scale: 0.5, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: "spring", damping: 12 }} className="flex flex-1 flex-col items-center justify-center gap-5">
              <div className="text-2xl font-bold text-cream/60">Це було слово</div>
              <div className="sticker font-display bg-sun px-10 py-4 text-8xl font-black text-ink uppercase" data-testid="answer">
                {g.reveal.word}
              </div>
              <div className="text-2xl font-black">
                {g.reveal.guessed.length === 0
                  ? "😮 Ніхто не вгадав!"
                  : g.reveal.guessed.length === players.length
                    ? "🎉 Усі вгадали!"
                    : `✅ Вгадали: ${g.reveal.guessed.length} з ${players.length}`}
              </div>
            </motion.div>
          ) : null}
        </AnimatePresence>

        {g.phase === "word" && g.misses.length > 0 && (
          <div className="mt-auto flex flex-wrap gap-2 overflow-hidden" data-testid="misses">
            {g.misses.map((m, i) => (
              <motion.span
                key={`${m.id}-${m.text}-${i}`}
                initial={{ scale: 0.4, opacity: 0 }}
                animate={{ scale: 1, opacity: 0.85 }}
                className="sticker-sm max-w-80 truncate bg-night-2 px-3 py-1 text-xl font-bold"
              >
                ❌ {m.text} <span className="text-cream/50">— {byId.get(m.id)?.name}</span>
              </motion.span>
            ))}
          </div>
        )}
        {g.phase === "word" && (
          <div className={`${g.misses.length ? "" : "mt-auto "}flex flex-wrap items-center gap-4`}>
            <span className="font-display text-xl font-black text-cream/60">Вгадали:</span>
            {g.guessed.length === 0 && <span className="text-xl font-bold text-cream/40">поки ніхто… ⌨️</span>}
            {g.guessed.map((id, i) => {
              const p = byId.get(id);
              if (!p) return null;
              return (
                <motion.div key={id} initial={{ scale: 0, y: 30 }} animate={{ scale: 1, y: 0 }} transition={{ type: "spring", stiffness: 300, damping: 14 }} className="flex flex-col items-center gap-1">
                  <div className="relative">
                    <Avatar avatar={p.avatar} size={56} />
                    <span className="absolute -top-3 -right-3 text-2xl">{i === 0 ? "🥇" : "✅"}</span>
                  </div>
                  <span className="text-sm font-bold">{p.name}</span>
                </motion.div>
              );
            })}
          </div>
        )}
      </div>

      <div className="flex flex-col gap-2">
        <div className="font-display text-xl font-black text-cream/60">Слова за раунд</div>
        {ranked.map((p, i) => {
          const n = g.roundWords[p.id] ?? 0;
          const done = g.guessed.includes(p.id);
          return (
            <motion.div layout key={p.id} className={`sticker-sm flex items-center gap-3 py-1.5 pr-3 pl-2 ${done ? "bg-mint text-ink" : "bg-night-2"}`}>
              <span className="w-5 text-center font-black opacity-50">{i + 1}</span>
              <Avatar avatar={p.avatar} size={36} offline={!p.connected} />
              <span className="flex-1 truncate font-bold">{p.name}</span>
              {(g.streaks[p.id] ?? 0) >= 2 && <span className="text-sm font-black">🔥{g.streaks[p.id]}</span>}
              <motion.span key={n} initial={{ scale: 1.8 }} animate={{ scale: 1 }} className="font-display text-2xl font-black">
                {n}
              </motion.span>
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}
