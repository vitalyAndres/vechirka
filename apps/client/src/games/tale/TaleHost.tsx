import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import type { TaleLineResult, TalePublic, TaleStoryView } from "@vechirka/shared";
import { useGamePublic } from "../../lib/useGame";
import { speak, useNarration } from "../../lib/speech";
import { taleLine } from "../narration";
import type { PlayerView } from "../../lib/types";
import { Avatar } from "../../components/Avatar";
import { Timer, TimerBar } from "../../components/Timer";
import { sfx } from "../../lib/sfx";
import { burst, celebrate } from "../../lib/confetti";
import { once } from "../../lib/once";
import { FinalHost } from "../Final";
import { Chip, DoneRow, RotatingHint, Scores } from "../common";
import type { HostGameProps } from "../types";

type ById = Map<string, PlayerView>;

/** Кольори обкладинок казок */
const COVERS = ["var(--color-pink)", "var(--color-sky)", "var(--color-mint)", "var(--color-sun)"];

export function TaleHost({ room, state, players }: HostGameProps) {
  const g = useGamePublic<TalePublic>(state);
  const byId: ById = new Map(players.map((p) => [p.id, p]));
  useNarration(g ? taleLine(g, byId) : null);
  if (!g) return null;

  return (
    <div className="flex flex-1 flex-col gap-5">
      {!["intro", "final", "roundIntro"].includes(g.phase) && (
        <div className="flex items-center gap-3">
          <Chip>
            Раунд {g.round}/{g.totalRounds}
          </Chip>
          {g.multiplier > 1 && <Chip className="-rotate-3 bg-buoy text-white">🔥 Очки ×{g.multiplier}</Chip>}
        </div>
      )}
      <AnimatePresence mode="wait">
        <motion.div
          key={`${g.phase}-${g.round}-${g.phase === "read" ? g.readIndex : ""}`}
          initial={{ opacity: 0, y: 40, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -40, scale: 0.97 }}
          transition={{ duration: 0.3 }}
          className="flex flex-1 flex-col"
        >
          {g.phase === "intro" && <Intro g={g} />}
          {g.phase === "roundIntro" && <RoundIntro g={g} />}
          {g.phase === "write" && <Write g={g} players={players} />}
          {g.phase === "read" && <Read g={g} />}
          {g.phase === "vote" && <Vote g={g} players={players} />}
          {g.phase === "result" && <Result g={g} byId={byId} />}
          {g.phase === "scores" && <Scores gained={g.gained} players={players} title={`Рахунок після раунду ${g.round} 📊`} />}
          {g.phase === "final" && <FinalHost players={players} room={room} awards={g.awards} />}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

function Intro({ g }: { g: TalePublic }) {
  useEffect(() => once(`tale-intro-${g.serverNow}`, sfx.gong), [g.serverNow]);
  const rules = [
    ["📖", "Кілька казок пишуться одночасно. У кожної — свій зачин", "var(--color-sun)", -3],
    ["👀", "Ти бачиш лише попереднє речення — і дописуєш одне своє", "var(--color-pink)", 2],
    ["🎙️", "Ведучий урочисто читає казки від початку до кінця", "var(--color-mint)", -1.5],
    ["🗳️", "Голосуйте за найкращий рядок (за свій не можна)", "var(--color-sky)", 2.5],
  ] as const;
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-10 text-center">
      <motion.div initial={{ scale: 0, rotate: -20 }} animate={{ scale: 1, rotate: -3 }} transition={{ type: "spring", damping: 9 }}>
        <div className="animate-wiggle inline-block text-8xl">📖</div>
        <h1 className="font-display text-outline mt-2 text-8xl font-black text-sun">Склади казку</h1>
      </motion.div>
      <div className="grid max-w-6xl grid-cols-4 gap-6">
        {rules.map(([emoji, text, color, tilt], i) => (
          <motion.div
            key={i}
            initial={{ y: 80, opacity: 0, rotate: 0 }}
            animate={{ y: 0, opacity: 1, rotate: tilt }}
            transition={{ delay: 0.4 + i * 0.35, type: "spring", damping: 12 }}
            className="sticker relative p-5 text-xl font-bold text-ink"
            style={{ background: color }}
          >
            <div className="mb-3 text-6xl">{emoji}</div>
            {text}
          </motion.div>
        ))}
      </div>
      <div className="flex gap-4 text-2xl font-black">
        <span className="sticker-sm rotate-2 bg-cream px-4 py-2 text-ink">✍️ +100 за речення</span>
        <span className="sticker-sm -rotate-1 bg-sun px-4 py-2 text-ink">🗳️ +400 за голос</span>
        <span className="sticker-sm -rotate-2 bg-buoy px-4 py-2 text-white">👑 +300 найкращому рядку</span>
        <span className="sticker-sm rotate-1 bg-grape px-4 py-2 text-cream">🔥 Раунд 2 — ×2</span>
      </div>
      <div className="w-full max-w-xl">
        <TimerBar timer={g.timer} serverNow={g.serverNow} />
      </div>
    </div>
  );
}

function RoundIntro({ g }: { g: TalePublic }) {
  useEffect(() => once(`tale-round-${g.round}-${g.serverNow}`, sfx.whoosh), [g.round, g.serverNow]);
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-8 text-center">
      <div className="font-display text-3xl font-black text-cream/60">
        Раунд {g.round} з {g.totalRounds}
        {g.multiplier > 1 ? ` · очки ×${g.multiplier}` : ""}
      </div>
      <h2 className="font-display text-outline text-7xl font-black text-sun">Відкриваємо книжки 📚</h2>
      <div className="flex flex-wrap justify-center gap-6">
        {g.stories.map((s, i) => (
          <Cover key={s.index} story={s} i={i} delay={0.2 + i * 0.25} />
        ))}
      </div>
      <p className="text-3xl font-bold">У кожну казку — {g.totalTurns} речень від вас</p>
    </div>
  );
}

/** Обкладинка казки */
function Cover({ story, i, delay = 0, children }: { story: TaleStoryView; i: number; delay?: number; children?: React.ReactNode }) {
  return (
    <motion.div
      initial={{ rotateY: -90, opacity: 0 }}
      animate={{ rotateY: 0, opacity: 1, rotate: i % 2 ? 2 : -2 }}
      transition={{ delay, type: "spring", damping: 12 }}
      className="sticker relative flex w-72 flex-col items-center gap-2 overflow-hidden px-5 pt-6 pb-5 text-center text-ink"
      style={{ background: COVERS[i % COVERS.length] }}
    >
      {/* Корінець книжки */}
      <div className="absolute inset-y-0 left-0 w-3 bg-ink/25" />
      <div className="text-7xl drop-shadow">{story.emoji}</div>
      <div className="font-display text-2xl leading-tight font-black">{story.title}</div>
      {children}
    </motion.div>
  );
}

const WRITE_HINTS = [
  "Попереднього речення досить. Решту казки побачите, коли її читатиме ведучий",
  "Підказка-поворот на телефоні — лише ідея, її можна ігнорувати",
  "Останнє речення — фінал казки. Мораль вітається",
  "Хто не пише, підкидає річ у наступне речення. Вплетуть — бонус обом",
  "Хто не встигне — за того допише гра. Нудно",
  "Пишіть, як справжній казкар: «І тоді…», «Аж ось…»",
];

function Write({ g, players }: { g: TalePublic; players: PlayerView[] }) {
  const last = g.turn === g.totalTurns - 1;
  return (
    <div className="flex flex-1 flex-col gap-8">
      <div className="flex items-center justify-between">
        <div>
          <div className="text-2xl font-bold text-cream/60">Пишемо казки ✍️</div>
          <h2 className="font-display text-outline text-6xl font-black text-sun">
            {last ? "Фінальне речення!" : `Речення ${g.turn + 1} з ${g.totalTurns}`}
          </h2>
        </div>
        <Timer timer={g.timer} serverNow={g.serverNow} size={120} sound />
      </div>
      <div className="flex flex-wrap justify-center gap-6">
        {g.stories.map((s, i) => (
          <Cover key={s.index} story={s} i={i}>
            <div className="mt-2 flex gap-1.5">
              {Array.from({ length: g.totalTurns }, (_, k) => (
                <span
                  key={k}
                  className={`grid h-8 w-8 place-items-center rounded-full border-[3px] border-ink text-sm font-black ${k < g.turn ? "bg-ink text-cream" : k === g.turn ? "animate-pulse bg-cream" : "bg-cream/40"}`}
                >
                  {k < g.turn ? "✓" : k === g.turn ? "✍️" : ""}
                </span>
              ))}
            </div>
          </Cover>
        ))}
      </div>
      <RotatingHint lines={WRITE_HINTS} />
      <DoneRow done={g.done} players={players.filter((p) => g.actors.includes(p.id))} label="Дописали:" />
    </div>
  );
}

/** Сторінка книжки з казкою */
function Page({ story, i, visible, current, big }: { story: TaleStoryView; i: number; visible: number; current: number; big?: boolean }) {
  const lines = story.lines.slice(0, Math.max(0, visible - 1));
  const first = story.opener.charAt(0);
  return (
    <div className="sticker relative overflow-hidden bg-cream px-12 py-8 text-ink" data-testid="tale-page">
      <div className="absolute inset-y-0 left-0 w-4" style={{ background: COVERS[i % COVERS.length] }} />
      <div className="absolute top-3 right-5 text-6xl opacity-80">{story.emoji}</div>
      <div className="mb-1 text-sm font-black tracking-[0.3em] text-ink/50 uppercase">Казка</div>
      <div className="font-display mb-4 pr-16 text-5xl font-black">{story.title}</div>
      <div className={`${big ? "text-[1.7rem] leading-snug" : "text-xl"} font-bold`}>
        <motion.p initial={{ opacity: 0 }} animate={{ opacity: current <= 0 ? 1 : 0.55 }} className="italic">
          <span
            className="sticker-sm font-display float-left mt-1 mr-3 grid h-14 w-14 place-items-center text-4xl leading-none font-black not-italic"
            style={{ background: COVERS[i % COVERS.length] }}
          >
            {first}
          </span>
          {story.opener.slice(1)}
        </motion.p>
        {lines.map((l, k) => (
          <motion.p
            key={l.id}
            initial={{ x: -30, opacity: 0 }}
            animate={{ x: 0, opacity: k + 1 === current ? 1 : 0.55 }}
            className={`mt-2 ${k + 1 === current ? "rounded-xl bg-sun/40 px-2 -mx-2" : ""}`}
          >
            {l.text}
          </motion.p>
        ))}
      </div>
    </div>
  );
}

function Read({ g }: { g: TalePublic }) {
  const story = g.stories[g.readIndex];
  const startLocal = useRef(0);
  const [, tick] = useState(0);
  useEffect(() => {
    const startServer = g.timer ? g.timer.endsAt - g.timer.duration : g.serverNow;
    startLocal.current = Date.now() - (g.serverNow - startServer);
    once(`tale-read-${g.round}-${g.readIndex}`, () => {
      if (!story) return;
      if (g.readIndex === 0) sfx.drumroll();
      else sfx.whoosh();
      const end = (t: string) => (/[.!?…»]$/.test(t.trim()) ? t.trim() : `${t.trim()}.`);
      speak(`Казка «${story.title}». ${end(story.opener)} ${story.lines.map((l) => end(l.text)).join(" ")}`);
    });
    const t = setInterval(() => tick((x) => x + 1), 200);
    return () => clearInterval(t);
  }, [g.round, g.readIndex]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!story) return null;
  const elapsed = Date.now() - startLocal.current;
  const visible = g.lineAt.filter((t) => elapsed >= t).length;
  return (
    <div className="flex flex-1 flex-col justify-center gap-5">
      <div className="flex items-center gap-3 text-xl font-bold text-cream/70">
        📚 Казка {g.readIndex + 1} з {g.stories.length}
      </div>
      <Page story={story} i={g.readIndex} visible={visible} current={visible - 1} big />
      <TimerBar timer={g.timer} serverNow={g.serverNow} />
    </div>
  );
}

/** Усі казки дрібно — для голосування й результатів */
function Shelf({ g, extra }: { g: TalePublic; extra?: (id: number) => React.ReactNode }) {
  const cols = g.stories.length === 4 ? "grid-cols-2" : g.stories.length === 3 ? "grid-cols-3" : "grid-cols-2";
  const small = g.stories.length >= 3;
  return (
    <div className={`grid ${cols} gap-4`}>
      {g.stories.map((s, i) => (
        <div key={s.index} className="sticker relative overflow-hidden bg-cream py-3 pr-3 pl-6 text-ink">
          <div className="absolute inset-y-0 left-0 w-2.5" style={{ background: COVERS[i % COVERS.length] }} />
          <div className="font-display mb-1 text-xl font-black">
            {s.emoji} {s.title}
          </div>
          <div className={`mb-1 italic text-ink/55 ${small ? "text-sm" : "text-base"}`}>{s.opener}</div>
          <ol className={`flex flex-col gap-1 ${small ? "text-sm" : "text-base"} font-bold`}>
            {s.lines.map((l) => (
              <li key={l.id} className={`flex items-start gap-2 ${l.auto ? "text-ink/45" : ""}`}>
                <span className="flex-1">{l.text}</span>
                {extra?.(l.id)}
              </li>
            ))}
          </ol>
        </div>
      ))}
    </div>
  );
}

function Vote({ g, players }: { g: TalePublic; players: PlayerView[] }) {
  return (
    <div className="flex flex-1 flex-col gap-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="font-display text-outline text-5xl font-black text-sun">Найкращий рядок? 🗳️</h2>
          <p className="mt-1 text-xl font-bold text-cream/70">
            {g.votesEach > 1 ? `У кожного ${g.votesEach} голоси` : "Один голос"} · голосуйте на телефонах · за свій не можна
          </p>
        </div>
        <Timer timer={g.timer} serverNow={g.serverNow} size={100} sound />
      </div>
      <Shelf g={g} />
      <DoneRow done={g.done} players={players.filter((p) => g.actors.includes(p.id))} label="Проголосували:" />
    </div>
  );
}

function Result({ g, byId }: { g: TalePublic; byId: ById }) {
  useEffect(
    () =>
      once(`tale-result-${g.round}`, () => {
        sfx.fanfare();
        if (g.results.some((r) => r.best)) celebrate(1500);
      }),
    [g.round], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const byLine = new Map<number, TaleLineResult>(g.results.map((r) => [r.id, r]));
  const best = g.results.filter((r) => r.best);
  return (
    <div className="flex flex-1 flex-col gap-4">
      {best.length > 0 && (
        <motion.div initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="flex flex-col items-center gap-2 text-center">
          <div className="font-display text-outline text-4xl font-black text-sun">👑 Золотий рядок</div>
          {best.slice(0, 2).map((r) => {
            const a = r.author ? byId.get(r.author) : null;
            return (
              <div key={r.id} className="sticker-sm flex max-w-5xl items-center gap-3 bg-sun px-5 py-2 text-left text-2xl font-black text-ink">
                «{r.text}»
                {a && (
                  <span className="flex shrink-0 items-center gap-1 text-lg">
                    — <Avatar avatar={a.avatar} size={32} seed={a.joinedAt} /> {a.name}
                  </span>
                )}
              </div>
            );
          })}
        </motion.div>
      )}
      <Shelf
        g={g}
        extra={(id) => {
          const r = byLine.get(id);
          if (!r) return null;
          const a = r.author ? byId.get(r.author) : null;
          return (
            <motion.span
              initial={{ scale: 0 }}
              animate={{ scale: 1 }}
              transition={{ delay: 0.3 + (id % 12) * 0.08 }}
              onAnimationComplete={() => r.best && burst({ power: 0.3 })}
              className="flex shrink-0 items-center gap-1 text-xs"
            >
              {r.voters.length > 0 && <span className="sticker-sm bg-sun px-1.5 font-black">🗳️ {r.voters.length}</span>}
              {r.best && <span className="text-lg">👑</span>}
              {r.item && (
                <span className={`sticker-sm flex items-center gap-1 px-1.5 font-black ${r.item.used ? "bg-mint" : "bg-cream text-ink/45 line-through"}`} title="Підкинута річ">
                  🎁 {r.item.word}
                </span>
              )}
              {a ? <Avatar avatar={a.avatar} size={22} seed={a.joinedAt} /> : <span className="font-black text-ink/40">🤖</span>}
            </motion.span>
          );
        }}
      />
    </div>
  );
}
