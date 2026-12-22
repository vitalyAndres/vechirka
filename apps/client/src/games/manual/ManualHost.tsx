import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { MANUAL_GIFT_BONUS, type ManualPublic, type ManualStepView } from "@vechirka/shared";
import { useGamePublic } from "../../lib/useGame";
import { speak, useNarration } from "../../lib/speech";
import { manualLine } from "../narration";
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

export function ManualHost({ room, state, players }: HostGameProps) {
  const g = useGamePublic<ManualPublic>(state);
  const byId: ById = new Map(players.map((p) => [p.id, p]));
  useNarration(g ? manualLine(g, byId) : null);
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
          key={`${g.phase}-${g.round}`}
          initial={{ opacity: 0, y: 40, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -40, scale: 0.97 }}
          transition={{ duration: 0.3 }}
          className="flex flex-1 flex-col"
        >
          {g.phase === "intro" && <Intro g={g} />}
          {g.phase === "roundIntro" && <RoundIntro g={g} />}
          {g.phase === "gift" && <Gift g={g} players={players} />}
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

function Intro({ g }: { g: ManualPublic }) {
  useEffect(() => once(`manual-intro-${g.serverNow}`, sfx.gong), [g.serverNow]);
  const rules = [
    ["📜", "Тема — «Як помити кота». Кожен пише свій крок і не бачить інших", "var(--color-sun)", -3],
    ["🔤", "У кожного — секретне слово. Вплети його в крок: +100", "var(--color-pink)", 2],
    ["🎙️", "Ведучий урочисто зачитує інструкцію повністю", "var(--color-mint)", -1.5],
    ["🗳️", "Голосуйте за найбезглуздіший крок", "var(--color-sky)", 2.5],
  ] as const;
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-10 text-center">
      <motion.div initial={{ scale: 0, rotate: -20 }} animate={{ scale: 1, rotate: -3 }} transition={{ type: "spring", damping: 9 }}>
        <div className="animate-wiggle inline-block text-8xl">📜</div>
        <h1 className="font-display text-outline mt-2 text-8xl font-black text-sun">Абсурдна інструкція</h1>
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
        <span className="sticker-sm rotate-2 bg-cream px-4 py-2 text-ink">🗳️ +400 за голос</span>
        <span className="sticker-sm -rotate-2 bg-buoy px-4 py-2 text-white">🤪 +300 найабсурднішому</span>
        <span className="sticker-sm rotate-1 bg-grape px-4 py-2 text-cream">🔥 Фінальний раунд ×2</span>
      </div>
      <div className="w-full max-w-xl">
        <TimerBar timer={g.timer} serverNow={g.serverNow} />
      </div>
    </div>
  );
}

function RoundIntro({ g }: { g: ManualPublic }) {
  useEffect(() => once(`manual-round-${g.round}-${g.serverNow}`, sfx.whoosh), [g.round, g.serverNow]);
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-6 text-center">
      <div className="font-display text-3xl font-black text-cream/60">
        Раунд {g.round} з {g.totalRounds}
        {g.multiplier > 1 ? ` · очки ×${g.multiplier}` : ""}
      </div>
      <motion.div initial={{ scale: 0, rotate: -30 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: "spring", damping: 8 }} className="text-[9rem]">
        {g.topic?.emoji}
      </motion.div>
      <h2 className="font-display text-outline text-7xl font-black text-sun">{g.topic?.title}</h2>
      <p className="text-3xl font-bold">Інструкція з {g.stepCount} кроків</p>
    </div>
  );
}

function Gift({ g, players }: { g: ManualPublic; players: PlayerView[] }) {
  return (
    <div className="flex flex-1 flex-col gap-6">
      <div className="flex items-start justify-between">
        <div>
          <h2 className="font-display text-outline text-6xl font-black text-sun">Підклади слово! 🐷</h2>
          <p className="mt-2 text-2xl font-bold text-cream/75">Обери слово, яке хтось інший мусить вплести у свій крок</p>
        </div>
        <Timer timer={g.timer} serverNow={g.serverNow} size={110} sound />
      </div>
      <div className="grid flex-1 grid-cols-2 content-center gap-8">
        <motion.div initial={{ x: -80, opacity: 0 }} animate={{ x: 0, opacity: 1 }} className="sticker flex items-center gap-5 bg-mint p-7 text-ink">
          <span className="text-7xl">🧵</span>
          <span className="text-3xl leading-tight font-black">Слово вплетено — +{MANUAL_GIFT_BONUS * g.multiplier} авторові кроку</span>
        </motion.div>
        <motion.div initial={{ x: 80, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ delay: 0.15 }} className="sticker flex items-center gap-5 bg-pink p-7 text-ink">
          <span className="text-7xl">😈</span>
          <span className="text-3xl leading-tight font-black">Не вплетено — +{MANUAL_GIFT_BONUS * g.multiplier} тому, хто підклав</span>
        </motion.div>
      </div>
      <DoneRow done={g.done} players={players.filter((p) => g.actors.includes(p.id))} label="Підклали:" />
    </div>
  );
}

const WRITE_HINTS = [
  "Пишіть серйозно, як справжня інструкція, — так смішніше",
  "Попередніх кроків ви не бачите. Вірте в найкраще",
  "Секретне слово можна змінювати за відмінками: «бегемотом» теж рахується",
  "Хто не встигне — за того допише гра. Нудно",
];

function Write({ g, players }: { g: ManualPublic; players: PlayerView[] }) {
  return (
    <div className="flex flex-1 flex-col gap-8">
      <div className="flex items-center justify-between">
        <div>
          <div className="text-2xl font-bold text-cream/60">Пишемо інструкцію ✍️</div>
          <h2 className="font-display text-outline text-6xl font-black text-sun">
            {g.topic?.emoji} {g.topic?.title}
          </h2>
        </div>
        <Timer timer={g.timer} serverNow={g.serverNow} size={120} sound />
      </div>
      <div className="flex flex-wrap gap-3">
        {Array.from({ length: g.stepCount }, (_, i) => (
          <div key={i} className="sticker-sm font-display flex h-16 w-16 items-center justify-center bg-night-2 text-2xl font-black text-cream/50">
            {i + 1}
          </div>
        ))}
      </div>
      <RotatingHint lines={WRITE_HINTS} />
      <DoneRow done={g.done} players={players.filter((p) => g.actors.includes(p.id))} label="Готові:" />
    </div>
  );
}

/** Картка-інструкція: кроки з номерами */
function Sheet({ g, steps, visible, current, extra }: { g: ManualPublic; steps: ManualStepView[]; visible: number; current: number; extra?: (s: ManualStepView) => React.ReactNode }) {
  // Довга інструкція — щільніше, щоб разом із рядком «Проголосували» влізла на екран
  const dense = steps.length > 6;
  return (
    <div className={`sticker relative bg-cream px-10 text-ink ${dense ? "py-4" : "py-7"}`} data-testid="sheet">
      <div className="mb-1 text-sm font-black tracking-[0.3em] text-ink/50 uppercase">Інструкція з використання</div>
      <div className={`font-display text-4xl font-black ${dense ? "mb-2" : "mb-4"}`}>
        {g.topic?.emoji} {g.topic?.title}
      </div>
      <ol className={`flex flex-col ${dense ? "gap-1.5 text-2xl" : "gap-3 text-3xl"} font-bold`}>
        {steps.slice(0, visible).map((s, i) => (
          <motion.li
            key={s.index}
            initial={{ x: -40, opacity: 0 }}
            animate={{ x: 0, opacity: current < 0 || i === current ? 1 : 0.55 }}
            className="flex items-start gap-4"
          >
            <span className={`sticker-sm font-display flex shrink-0 items-center justify-center font-black ${dense ? "h-8 w-8 text-lg" : "h-10 w-10 text-xl"} ${i === current ? "bg-sun" : "bg-ink text-cream"}`}>
              {i + 1}
            </span>
            <span className="flex-1">{s.text}</span>
            {extra?.(s)}
          </motion.li>
        ))}
      </ol>
    </div>
  );
}

function Read({ g }: { g: ManualPublic }) {
  const startLocal = useRef(0);
  const [, tick] = useState(0);
  useEffect(() => {
    const startServer = g.timer ? g.timer.endsAt - g.timer.duration : g.serverNow;
    startLocal.current = Date.now() - (g.serverNow - startServer);
    once(`manual-read-${g.round}`, () => {
      sfx.drumroll();
      const end = (t: string) => (/[.!?…]$/.test(t.trim()) ? t.trim() : `${t.trim()}.`);
      speak(`Інструкція. ${end(g.topic?.title ?? "")} ${g.steps.map((s, i) => `Крок ${i + 1}. ${end(s.text)}`).join(" ")}`);
    });
    const t = setInterval(() => tick((x) => x + 1), 200);
    return () => clearInterval(t);
  }, [g.round]); // eslint-disable-line react-hooks/exhaustive-deps
  const elapsed = Date.now() - startLocal.current;
  const visible = g.stepAt.filter((t) => elapsed >= t).length;
  return (
    <div className="flex flex-1 flex-col justify-center gap-6">
      <Sheet g={g} steps={g.steps} visible={visible} current={visible - 1} />
      <TimerBar timer={g.timer} serverNow={g.serverNow} />
    </div>
  );
}

function Vote({ g, players }: { g: ManualPublic; players: PlayerView[] }) {
  return (
    <div className="flex flex-1 flex-col gap-5">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="font-display text-outline text-5xl font-black text-sun">Найбезглуздіший крок? 🗳️</h2>
          <p className="mt-1 text-xl font-bold text-cream/70">
            {g.votesEach > 1 ? `У кожного ${g.votesEach} голоси` : "Один голос"} · за свій не можна
          </p>
        </div>
        <Timer timer={g.timer} serverNow={g.serverNow} size={100} sound />
      </div>
      <Sheet g={g} steps={g.steps} visible={g.steps.length} current={-1} />
      <DoneRow done={g.done} players={players.filter((p) => g.actors.includes(p.id))} label="Проголосували:" />
    </div>
  );
}

function Result({ g, byId }: { g: ManualPublic; byId: ById }) {
  useEffect(
    () =>
      once(`manual-result-${g.round}`, () => {
        sfx.fanfare();
        if (g.results.some((r) => r.best)) celebrate(1500);
      }),
    [g.round], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const byIndex = new Map(g.results.map((r) => [r.index, r]));
  return (
    <div className="flex flex-1 flex-col justify-center gap-4">
      <Sheet
        g={g}
        steps={g.results}
        visible={g.results.length}
        current={-1}
        extra={(s) => {
          const r = byIndex.get(s.index)!;
          const a = r.author ? byId.get(r.author) : null;
          return (
            <motion.span
              initial={{ scale: 0 }}
              animate={{ scale: 1 }}
              transition={{ delay: 0.3 + s.index * 0.15 }}
              onAnimationComplete={() => r.best && burst({ power: 0.4 })}
              className="flex shrink-0 items-center gap-2 text-lg"
            >
              {r.used && (
                <span className="sticker-sm bg-mint px-2 text-sm font-black">
                  {r.giver ? "🐷" : "🔤"} {r.word}
                </span>
              )}
              {!r.used && r.giver && !r.auto && (
                <span className="sticker-sm bg-pink px-2 text-sm font-black">
                  😈 «{r.word}» — {byId.get(r.giver)?.name ?? "?"} +{MANUAL_GIFT_BONUS * g.multiplier}
                </span>
              )}
              {r.voters.length > 0 && <span className="sticker-sm bg-sun px-2 font-black">🗳️ {r.voters.length}</span>}
              {r.best && <span className="text-3xl">👑</span>}
              {a ? (
                <span className="flex items-center gap-1 font-black">
                  <Avatar avatar={a.avatar} size={30} seed={a.joinedAt} />
                  {a.name}
                </span>
              ) : (
                <span className="font-black text-ink/40">🤖 гра</span>
              )}
              {r.points > 0 && <span className="font-display font-black text-grape">+{r.points}</span>}
            </motion.span>
          );
        }}
      />
    </div>
  );
}
