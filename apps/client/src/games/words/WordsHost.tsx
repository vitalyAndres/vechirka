import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { WORDS_CELL_POINTS, WORDS_HUNT_POINTS, type WordsFound, type WordsPublic } from "@vechirka/shared";
import { useGamePublic } from "../../lib/useGame";
import { useNarration } from "../../lib/speech";
import { wordsLine } from "../narration";
import type { PlayerView } from "../../lib/types";
import { Avatar } from "../../components/Avatar";
import { Timer, TimerBar } from "../../components/Timer";
import { sfx } from "../../lib/sfx";
import { burst } from "../../lib/confetti";
import { once } from "../../lib/once";
import { FinalHost } from "../Final";
import { Chip } from "../common";
import type { HostGameProps } from "../types";
import { WordsGrid, playerColor } from "./Grid";

type ById = Map<string, PlayerView>;

export function WordsHost({ room, state, players }: HostGameProps) {
  const g = useGamePublic<WordsPublic>(state);
  const byId: ById = new Map(players.map((p) => [p.id, p]));
  useNarration(g ? wordsLine(g, byId) : null);
  if (!g) return null;
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4">
      {(g.phase === "play" || g.phase === "roundEnd") && (
        <div className="flex items-center gap-3">
          <Chip>
            Раунд {g.round}/{g.totalRounds}
          </Chip>
          {g.multiplier > 1 && <Chip className="bg-buoy text-white">Фінальний раунд · бали ×{g.multiplier}</Chip>}
          <Chip className="bg-cream text-ink">
            Знайдено {g.found.length} з {g.total}
          </Chip>
          <Chip className="bg-sun text-ink">⭐ — слово ×2</Chip>
        </div>
      )}
      <AnimatePresence mode="wait">
        <motion.div
          key={`${g.phase}-${g.round}`}
          initial={{ opacity: 0, y: 40 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -40 }}
          transition={{ duration: 0.3 }}
          className="flex min-h-0 flex-1 flex-col"
        >
          {g.phase === "intro" && <Intro g={g} />}
          {g.phase === "play" && <Play g={g} byId={byId} players={players} />}
          {g.phase === "roundEnd" && <RoundEnd g={g} byId={byId} players={players} />}
          {g.phase === "final" && <FinalHost players={players} room={room} awards={g.awards} />}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

function Intro({ g }: { g: WordsPublic }) {
  useEffect(() => once(`words-intro-${g.serverNow}`, sfx.gong), [g.serverNow]);
  const rules = [
    ["👆", "Складай слова з сусідніх літер — і по діагоналі теж. Кожну літеру — раз", "var(--color-sun)", -2],
    ["🏁", "Хто перший знайшов слово — той його й забирає", "var(--color-pink)", 1.5],
    ["🎨", "Літери слова фарбуються у твій колір — навіть чужі. Наприкінці раунду бали за кожну свою", "var(--color-mint)", -1],
    ["⭐", "Слово через золоту літеру — ×2. Що довше слово — то більше балів", "var(--color-sky)", 2],
    ["🔥", "Слова одне за одним — серія: кожне наступне дорожче. Вигадане слово серію рве", "var(--color-tangerine)", -1.5],
    ["🎯", `Полювання: слово спалахує на екрані — перший, хто знайде його в сітці, бере +${WORDS_HUNT_POINTS}`, "var(--color-lime)", 1],
  ] as const;
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-8 text-center">
      <motion.div initial={{ scale: 0, rotate: -20 }} animate={{ scale: 1, rotate: -3 }} transition={{ type: "spring", damping: 9 }}>
        <div className="animate-wiggle inline-block text-8xl">🏎️💨</div>
        <h1 className="font-display text-outline text-7xl font-black text-sun">Перегони слів</h1>
      </motion.div>
      <div className="grid max-w-5xl grid-cols-2 gap-5">
        {rules.map(([emoji, text, bg, rot], i) => (
          <motion.div
            key={i}
            initial={{ y: 40, opacity: 0 }}
            animate={{ y: 0, opacity: 1, rotate: rot }}
            transition={{ delay: 0.4 + i * 0.25 }}
            className="sticker flex items-center gap-4 px-6 py-4 text-left text-2xl font-black text-ink"
            style={{ background: bg }}
          >
            <span className="text-5xl">{emoji}</span>
            {text}
          </motion.div>
        ))}
      </div>
      <p className="text-xl font-bold text-cream/70">Слово — у початковій формі: «кіт», «читати», «зелений». Від 3 літер.</p>
    </div>
  );
}

/** Підсвітка щойно знайденого слова на сітці */
function useFlash(found: WordsFound[], colors: Record<string, number>) {
  const [flash, setFlash] = useState<{ cells: number[]; color: string } | null>(null);
  const seen = useRef(found.length);
  useEffect(() => {
    if (found.length <= seen.current) {
      seen.current = found.length;
      return;
    }
    const f = found[found.length - 1];
    seen.current = found.length;
    setFlash({ cells: f.cells, color: playerColor(colors, f.by) ?? "#fff8ec" });
    if (f.word.length >= 6) {
      sfx.ding();
      burst({ x: 0.33, y: 0.5, power: 0.8 });
    } else if (f.steals) sfx.whoosh();
    else sfx.pop();
    const t = setTimeout(() => setFlash(null), 1800);
    return () => clearTimeout(t);
  }, [found, colors]);
  return flash;
}

function Play({ g, byId, players }: { g: WordsPublic; byId: ById; players: PlayerView[] }) {
  const flash = useFlash(g.found, g.colors);
  const owned = (id: string) => g.owners.filter((o) => o === id).length;
  const roundPts = (id: string) => g.found.filter((f) => f.by === id).reduce((s, f) => s + f.points, 0);
  const rows = [...players].sort((a, b) => roundPts(b.id) - roundPts(a.id));
  // Стрічка слів — скільки вміщається під списком гравців
  const feed = [...g.found].reverse().slice(0, Math.max(g.hunt ? 1 : 2, Math.floor(9 - players.length * 1.3) - (g.hunt ? 3 : 0)));
  return (
    <div className="flex min-h-0 flex-1 items-start gap-8">
      <div className="flex min-h-0 flex-1 justify-center">
        <div className="aspect-square w-[min(100%,calc(100dvh-215px))]">
          <WordsGrid grid={g.grid} owners={g.owners} gold={g.gold} colors={g.colors} path={flash?.cells} pathColor={flash?.color} big />
        </div>
      </div>
      <div className="flex w-[400px] shrink-0 flex-col gap-3">
        <div className="card flex items-center gap-4 p-4">
          <div className="min-w-0 flex-1">
            <div className="font-display text-2xl font-black">Шукайте слова!</div>
            <div className="text-sm font-bold text-cream/60">На телефоні — пальцем по літерах</div>
          </div>
          <Timer timer={g.timer} serverNow={g.serverNow} size={72} sound />
        </div>
        <Hunt g={g} byId={byId} />
        {rows.map((p) => {
          const color = playerColor(g.colors, p.id)!;
          return (
            <div key={p.id} className="flex items-center gap-3 rounded-2xl border-[3px] bg-night-2 px-3 py-2" style={{ borderColor: color }} data-player-row={p.id}>
              <Avatar avatar={p.avatar} size={40} offline={!p.connected} />
              <div className="min-w-0 flex-1">
                <div className="truncate text-xl font-black" style={{ color }}>
                  {p.name}
                </div>
                <div className="text-sm font-bold text-cream/60">
                  слів: {g.found.filter((f) => f.by === p.id).length} · літер: {owned(p.id)}
                </div>
              </div>
              <span className="font-display text-2xl font-black text-sun">{roundPts(p.id)}</span>
            </div>
          );
        })}
        <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-hidden">
          <AnimatePresence initial={false}>
            {feed.map((f) => (
              <motion.div
                key={`${f.word}-${f.at}`}
                layout
                initial={{ x: 80, opacity: 0, scale: 0.8 }}
                animate={{ x: 0, opacity: 1, scale: 1 }}
                className="sticker-sm flex items-center gap-2 px-3 py-1.5 text-ink"
                style={{ background: playerColor(g.colors, f.by) ?? "#fff8ec" }}
              >
                <span className="font-display flex-1 truncate text-2xl font-black tracking-wide">{f.word}</span>
                {f.hunt && <span className="text-xl">🎯</span>}
                {f.gold && <span className="text-xl">⭐</span>}
                {f.combo > 1 && <span className="text-sm font-black">🔥{f.combo}</span>}
                {f.steals > 0 && <span className="text-sm font-black">🏴‍☠️{f.steals}</span>}
                <span className="text-sm font-bold opacity-70">{byId.get(f.by)?.name}</span>
                <span className="font-display text-xl font-black">+{f.points}</span>
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}

function Hunt({ g, byId }: { g: WordsPublic; byId: ById }) {
  const h = g.hunt;
  useEffect(() => {
    if (h) (h.by ? sfx.fanfare : sfx.whoosh)();
  }, [h?.word, h?.by]);
  return (
    <AnimatePresence>
      {h && (
        <motion.div
          key={h.word}
          initial={{ scale: 0.4, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          exit={{ scale: 0.4, opacity: 0 }}
          transition={{ type: "spring", damping: 12 }}
          className={`sticker flex flex-col gap-2 px-4 py-3 text-ink ${h.by ? "bg-mint" : "bg-sun"}`}
          data-testid="words-hunt"
        >
          <div className="flex items-baseline justify-between gap-2 font-black">
            <span>🎯 {h.by ? `Є! ${byId.get(h.by)?.name ?? ""}` : "Полювання! Де це слово?"}</span>
            <span>+{WORDS_HUNT_POINTS * g.multiplier}</span>
          </div>
          <div className="font-display text-center text-5xl font-black tracking-widest">{h.word}</div>
          {!h.by && <TimerBar timer={h} serverNow={g.serverNow} />}
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function RoundEnd({ g, byId, players }: { g: WordsPublic; byId: ById; players: PlayerView[] }) {
  useEffect(() => once(`words-end-${g.round}`, sfx.fanfare), [g.round]);
  const longest = [...g.found].sort((a, b) => b.word.length - a.word.length || a.at - b.at)[0];
  const total = (id: string) => (g.wordPts[id] ?? 0) + (g.cellPts[id] ?? 0);
  const rows = [...players].sort((a, b) => total(b.id) - total(a.id));
  return (
    <div className="flex min-h-0 flex-1 items-start gap-8">
      <div className="flex min-h-0 flex-1 justify-center">
        <div className="aspect-square w-[min(100%,calc(100dvh-215px))]">
          <WordsGrid grid={g.grid} owners={g.owners} gold={g.gold} colors={g.colors} path={longest?.cells} pathColor="#fff8ec" big />
        </div>
      </div>
      <div className="flex w-[480px] shrink-0 flex-col gap-3">
        <h2 className="font-display text-outline text-5xl font-black text-sun">Раунд {g.round} — фініш!</h2>
        {longest && (
          <div className="sticker bg-cream px-4 py-3 text-ink">
            <div className="text-sm font-black uppercase opacity-60">Найдовше слово</div>
            <div className="font-display text-4xl font-black">{longest.word}</div>
            <div className="text-lg font-bold">знахідка: {byId.get(longest.by)?.name}</div>
          </div>
        )}
        {rows.map((p, i) => (
          <motion.div
            key={p.id}
            initial={{ x: -40, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            transition={{ delay: 0.2 + i * 0.12 }}
            className="flex items-center gap-3 rounded-2xl bg-night-2 px-3 py-2"
          >
            <Avatar avatar={p.avatar} size={40} />
            <span className="min-w-0 flex-1 truncate text-xl font-black" style={{ color: playerColor(g.colors, p.id)! }}>
              {p.name}
            </span>
            <span className="text-sm font-bold text-cream/70">
              слова {g.wordPts[p.id] ?? 0} + літери {g.cellPts[p.id] ?? 0}
            </span>
            <span className="font-display w-20 text-right text-2xl font-black text-sun">+{total(p.id)}</span>
          </motion.div>
        ))}
        <div className="text-sm font-bold text-cream/60">
          За кожну свою літеру — {WORDS_CELL_POINTS * g.multiplier} балів
        </div>
        {g.missed.length > 0 && (
          <div className="flex flex-col gap-2">
            <div className="font-display text-2xl font-black">А можна було ще:</div>
            <div className="flex flex-wrap gap-2" data-testid="missed">
              {g.missed.map((w) => (
                <span key={w} className="sticker-sm bg-night-3 px-3 py-1 font-display text-xl font-black">
                  {w}
                </span>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
