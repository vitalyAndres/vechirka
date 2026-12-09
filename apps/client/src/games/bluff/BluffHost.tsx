import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import type { BluffPublic, BluffRevealStep } from "@vechirka/shared";
import { useGamePublic } from "../../lib/useGame";
import type { PlayerView } from "../../lib/types";
import { Avatar } from "../../components/Avatar";
import { Timer, TimerBar } from "../../components/Timer";
import { QuestionText } from "../../components/Question";
import { CountUp } from "../../components/CountUp";
import { sfx } from "../../lib/sfx";
import { burst } from "../../lib/confetti";
import { once } from "../../lib/once";
import {
  CHOOSE_HINTS,
  FOOLED_LINES,
  HOUSE_LINES,
  NOBODY_TRUTH,
  TRUTH_LINES,
  WRITE_HINTS,
  pick,
} from "../../lib/quips";
import { FinalHost } from "../Final";
import { OPTION_LETTERS, optionStyle } from "../options";
import type { HostGameProps } from "../types";

export function BluffHost({ room, state, players }: HostGameProps) {
  const g = useGamePublic<BluffPublic>(state);
  if (!g) return null;
  const byId = new Map(players.map((p) => [p.id, p]));

  return (
    <div className="flex flex-1 flex-col gap-5">
      {g.phase !== "intro" && g.phase !== "final" && g.phase !== "roundIntro" && (
        <div className="flex items-center gap-3">
          <Chip>
            Раунд {g.round}/{g.totalRounds}
          </Chip>
          <Chip>
            Питання {g.questionNumber}/{g.totalQuestions}
          </Chip>
          {g.multiplier > 1 && (
            <Chip className="-rotate-3 bg-buoy text-white">
              🔥 Очки ×{g.multiplier}
            </Chip>
          )}
        </div>
      )}

      <AnimatePresence mode="wait">
        <motion.div
          key={g.phase === "reveal" ? "reveal" : `${g.phase}-${g.questionNumber}`}
          initial={{ opacity: 0, y: 40, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -40, scale: 0.97 }}
          transition={{ duration: 0.3 }}
          className="flex flex-1 flex-col"
        >
          {g.phase === "intro" && <Intro g={g} />}
          {g.phase === "roundIntro" && <RoundIntro g={g} />}
          {g.phase === "write" && <Write g={g} players={players} />}
          {g.phase === "choose" && <Choose g={g} players={players} />}
          {g.phase === "reveal" && <Reveal g={g} byId={byId} />}
          {g.phase === "scores" && <Scores g={g} players={players} />}
          {g.phase === "final" && <FinalHost players={players} room={room} awards={g.awards} />}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

function Chip({ children, className = "bg-night-2 text-cream" }: { children: React.ReactNode; className?: string }) {
  return <span className={`sticker-sm font-display px-3 py-1 text-base font-black ${className}`}>{children}</span>;
}

// ---------- Вступ ----------

function Intro({ g }: { g: BluffPublic }) {
  useEffect(() => once(`intro-${g.serverNow}`, sfx.gong), [g.serverNow]);
  const rules = [
    ["🧐", "Читаємо дивний, але правдивий факт з пропуском", "var(--color-sun)", -3],
    ["🤥", "Кожен вигадує правдоподібну відповідь на телефоні", "var(--color-pink)", 2],
    ["🔍", "Шукаємо правду серед брехні", "var(--color-mint)", -1.5],
  ] as const;
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-10 text-center">
      <motion.div initial={{ scale: 0, rotate: -20 }} animate={{ scale: 1, rotate: -3 }} transition={{ type: "spring", damping: 9 }}>
        <div className="animate-wiggle inline-block text-8xl">🤥</div>
        <h1 className="font-display text-outline mt-2 text-8xl font-black text-sun">Вигадай!</h1>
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
            <span className="sticker-sm font-display absolute -top-4 -left-4 flex h-10 w-10 items-center justify-center bg-cream text-xl font-black">
              {i + 1}
            </span>
            <div className="mb-3 text-6xl">{emoji}</div>
            {text}
          </motion.div>
        ))}
      </div>
      <div className="flex gap-4 text-2xl font-black">
        <span className="sticker-sm rotate-2 bg-cream px-4 py-2 text-ink">🎯 +1000 за правду</span>
        <span className="sticker-sm -rotate-2 bg-buoy px-4 py-2 text-white">😈 +500 за кожного обдуреного</span>
      </div>
      <div className="w-full max-w-xl">
        <TimerBar timer={g.timer} serverNow={g.serverNow} />
      </div>
    </div>
  );
}

function RoundIntro({ g }: { g: BluffPublic }) {
  const last = g.round === g.totalRounds;
  useEffect(() => once(`round-${g.round}-${g.serverNow}`, sfx.gong), [g.round, g.serverNow]);
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-8 text-center">
      <motion.h1
        initial={{ scale: 4, rotate: 10, opacity: 0 }}
        animate={{ scale: 1, rotate: -2, opacity: 1 }}
        transition={{ type: "spring", damping: 10 }}
        className="font-display text-outline text-9xl font-black"
      >
        {last ? "Фінальне питання!" : `Раунд ${g.round}`}
      </motion.h1>
      <motion.div
        initial={{ scale: 0, rotate: -30 }}
        animate={{ scale: 1, rotate: -6 }}
        transition={{ delay: 0.5, duration: 0.45, ease: "backOut" }}
        className="sticker font-display bg-buoy px-10 py-4 text-6xl font-black text-white"
      >
        Очки ×{g.multiplier} 🔥
      </motion.div>
      <p className="text-2xl text-cream/70">{last ? "Усе вирішиться зараз. Брешіть як ніколи!" : "Ставки ростуть!"}</p>
    </div>
  );
}

// ---------- Питання ----------

function QuestionCard({ g, small, fill, noTimer }: { g: BluffPublic; small?: boolean; fill?: string | null; noTimer?: boolean }) {
  return (
    <div className="flex items-start gap-8">
      <motion.div
        initial={{ rotate: -4, scale: 0.9 }}
        animate={{ rotate: -0.8, scale: 1 }}
        className="sticker relative flex-1 bg-cream px-8 pt-8 pb-7 text-ink"
      >
        {g.question?.category && (
          <span className="sticker-sm font-display absolute -top-4 left-6 -rotate-3 bg-grape px-3 py-1 text-sm font-black text-cream">
            {g.question.category}
          </span>
        )}
        <QuestionText text={g.question?.text ?? ""} fill={fill} className={`font-display ${small ? "text-3xl" : "text-5xl"}`} />
      </motion.div>
      {!noTimer && <Timer timer={g.timer} serverNow={g.serverNow} size={small ? 110 : 140} sound />}
    </div>
  );
}

function RotatingHint({ lines }: { lines: string[] }) {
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
function DoneRow({ g, players, label }: { g: BluffPublic; players: PlayerView[]; label: string }) {
  const done = new Set(g.done);
  const prev = useRef(g.done.length);
  useEffect(() => {
    if (g.done.length > prev.current) sfx.pop();
    prev.current = g.done.length;
  }, [g.done.length]);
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

function Write({ g, players }: { g: BluffPublic; players: PlayerView[] }) {
  return (
    <div className="flex flex-1 flex-col gap-8">
      <QuestionCard g={g} />
      <div className="flex items-center gap-4">
        <span className="sticker-sm font-display rotate-[-2deg] bg-pink px-4 py-2 text-xl font-black text-ink">✍️ Вигадуйте на телефонах!</span>
        <RotatingHint lines={WRITE_HINTS} />
      </div>
      <DoneRow g={g} players={players} label="Хто вже вигадав:" />
    </div>
  );
}

function Choose({ g, players }: { g: BluffPublic; players: PlayerView[] }) {
  useEffect(() => once(`choose-${g.questionNumber}-${g.timer?.endsAt}`, sfx.whoosh), [g.questionNumber, g.timer?.endsAt]);
  return (
    <div className="flex flex-1 flex-col gap-6">
      <QuestionCard g={g} small />
      <div className="grid grid-cols-2 gap-5">
        {g.options.map((o, i) => {
          const st = optionStyle(i);
          return (
            <motion.div
              key={o.id}
              initial={{ scale: 0, rotate: i % 2 ? 12 : -12 }}
              animate={{ scale: 1, rotate: i % 2 ? 0.8 : -0.8 }}
              transition={{ delay: 0.15 + i * 0.12, type: "spring", damping: 12 }}
              className="sticker flex items-center gap-4 px-5 py-4"
              style={{ background: st.bg, color: st.fg }}
            >
              <span className="font-display flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border-[3px] border-ink bg-cream text-2xl font-black text-ink">
                {OPTION_LETTERS[i]}
              </span>
              <span className="text-3xl font-black">{o.text}</span>
            </motion.div>
          );
        })}
      </div>
      <RotatingHint lines={CHOOSE_HINTS} />
      <DoneRow g={g} players={players} label="Хто вже обрав:" />
    </div>
  );
}

// ---------- Розкриття ----------

function Reveal({ g, byId }: { g: BluffPublic; byId: Map<string, PlayerView> }) {
  const r = g.reveal!;
  const step = r.steps[r.current];
  const optionIndex = g.options.findIndex((o) => o.id === step.optionId);
  return (
    <div className="flex flex-1 flex-col gap-6">
      <QuestionCard g={g} small noTimer fill={step.isTruth ? r.answer : null} />
      <div className="flex flex-1 items-center justify-center">
        <AnimatePresence mode="wait">
          <RevealCard
            key={r.current}
            step={step}
            index={optionIndex}
            byId={byId}
            soundKey={`${g.questionNumber}-${r.current}-${g.timer?.endsAt}`}
          />
        </AnimatePresence>
      </div>
      <div className="flex justify-center gap-2">
        {r.steps.map((s, i) => (
          <span
            key={i}
            className={`h-3 w-12 rounded-full border-2 border-ink ${i < r.current ? "bg-cream/60" : i === r.current ? "bg-sun" : "bg-night-3"}`}
            title={s.isTruth ? "правда" : "брехня"}
          />
        ))}
      </div>
    </div>
  );
}

const STAMP_DELAY = 1.5;

function RevealCard({
  step,
  index,
  byId,
  soundKey,
}: {
  step: BluffRevealStep;
  index: number;
  byId: Map<string, PlayerView>;
  soundKey: string;
}) {
  const choosers = step.choosers.map((id) => byId.get(id)).filter(Boolean) as PlayerView[];
  const authors = step.authors.map((id) => byId.get(id)).filter(Boolean) as PlayerView[];
  const st = optionStyle(Math.max(0, index));
  const [line] = useState(() =>
    step.isTruth
      ? choosers.length
        ? pick(TRUTH_LINES)
        : pick(NOBODY_TRUTH)
      : authors.length
        ? pick(FOOLED_LINES)
        : pick(HOUSE_LINES),
  );

  // Дріб → печатка зі звуком (і конфеті для правди)
  useEffect(() => {
    let t: ReturnType<typeof setTimeout> | undefined;
    once(`reveal-${soundKey}`, () => {
      sfx.drumroll(STAMP_DELAY - 0.15);
      t = setTimeout(() => {
        if (step.isTruth) {
          sfx.ding();
          burst({ y: 0.55, power: choosers.length ? 1.2 : 0.6 });
        } else {
          sfx.boing();
        }
      }, STAMP_DELAY * 1000);
    });
    return () => clearTimeout(t);
  }, [soundKey, step.isTruth, choosers.length]);

  const points = Object.values(step.points)[0];
  return (
    <motion.div
      initial={{ scale: 0.4, opacity: 0, rotate: -6 }}
      animate={{ scale: 1, opacity: 1, rotate: 0 }}
      exit={{ x: -400, opacity: 0, rotate: -12 }}
      transition={{ type: "spring", damping: 14 }}
      className="flex w-full max-w-5xl flex-col items-center gap-6 text-center"
    >
      <div className="relative w-full">
        <div className="sticker font-display w-full px-10 py-8 text-6xl font-black" style={{ background: st.bg, color: st.fg }}>
          {step.text}
        </div>
        {/* Печатка */}
        <motion.div
          initial={{ scale: 3, opacity: 0, rotate: 0 }}
          animate={{ scale: 1, opacity: 1, rotate: step.isTruth ? -8 : 10 }}
          transition={{ delay: STAMP_DELAY, duration: 0.25, ease: "easeIn" }}
          className={`font-display absolute -top-8 -right-6 rounded-2xl border-[6px] px-6 py-2 text-5xl font-black tracking-wider uppercase ${
            step.isTruth ? "border-[#08979c] bg-mint/95 text-[#00474f]" : "border-[#a8071a] bg-cream/95 text-[#a8071a]"
          }`}
          style={{ boxShadow: "4px 5px 0 var(--color-ink)" }}
        >
          {step.isTruth ? "✔ Правда" : "✘ Брехня"}
        </motion.div>
      </div>

      <div className="flex min-h-24 items-center gap-4">
        {choosers.length > 0 ? (
          <>
            <span className="font-display text-2xl font-black text-cream/60">{step.isTruth ? "Знайшли:" : "Повірили:"}</span>
            {choosers.map((p, i) => (
              <motion.div
                key={p.id}
                initial={{ y: -60, opacity: 0, rotate: -30 }}
                animate={{ y: 0, opacity: 1, rotate: 0 }}
                transition={{ delay: 0.35 + i * 0.18, type: "spring", damping: 10 }}
                className="flex flex-col items-center"
              >
                <Avatar avatar={p.avatar} size={72} />
                <span className="mt-1 text-lg font-black">{p.name}</span>
              </motion.div>
            ))}
          </>
        ) : step.isTruth ? (
          <span className="text-2xl font-bold text-cream/60">{line}</span>
        ) : null}
      </div>

      <motion.div
        initial={{ y: 30, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ delay: STAMP_DELAY + 0.3, duration: 0.4, ease: "backOut" }}
        className="flex flex-col items-center gap-2"
      >
        {step.isTruth ? (
          choosers.length > 0 && (
            <div className="sticker font-display -rotate-2 bg-mint px-8 py-3 text-3xl font-black text-ink">
              🎯 {line}
            </div>
          )
        ) : authors.length > 0 ? (
          <div className="sticker flex -rotate-2 items-center gap-4 bg-buoy px-8 py-3 text-white">
            <div className="flex -space-x-3">
              {authors.map((a) => (
                <Avatar key={a.id} avatar={a.avatar} size={52} />
              ))}
            </div>
            <span className="font-display text-3xl font-black">
              Вигадка: {authors.map((a) => a.name).join(" і ")}
              <span className="ml-3 text-sun">
                +{points?.toLocaleString("uk")}
                {authors.length > 1 ? " кожному" : ""}
              </span>
            </span>
          </div>
        ) : (
          <div className="sticker font-display -rotate-2 bg-grape px-8 py-3 text-3xl font-black text-cream">😈 Брехня від гри!</div>
        )}
        {!step.isTruth && <span className="text-xl font-bold text-cream/70">{line}</span>}
      </motion.div>
    </motion.div>
  );
}

// ---------- Рахунок ----------

function Scores({ g, players }: { g: BluffPublic; players: PlayerView[] }) {
  const now = [...players].sort((a, b) => b.score - a.score || a.joinedAt - b.joinedAt);
  const before = [...players].sort(
    (a, b) => b.score - (g.gained[b.id] ?? 0) - (a.score - (g.gained[a.id] ?? 0)) || a.joinedAt - b.joinedAt,
  );
  const leader = now[0];
  return (
    <div className="flex flex-1 flex-col items-center gap-6">
      <motion.h2
        initial={{ scale: 0.5, rotate: -10 }}
        animate={{ scale: 1, rotate: -2 }}
        className="font-display text-outline text-6xl font-black"
      >
        Рахунок 📊
      </motion.h2>
      <div className="flex w-full max-w-4xl flex-col gap-3">
        {now.map((p, i) => {
          const gained = g.gained[p.id] ?? 0;
          const moved = before.findIndex((x) => x.id === p.id) - i;
          return (
            <motion.div
              key={p.id}
              initial={{ x: -80, opacity: 0 }}
              animate={{ x: 0, opacity: 1, rotate: i === 0 ? -0.8 : 0 }}
              transition={{ delay: i * 0.08 }}
              className={`sticker flex items-center gap-4 px-6 py-3 ${i === 0 ? "bg-sun text-ink" : "bg-night-2"}`}
            >
              <span className="font-display w-10 text-3xl font-black opacity-50">{i + 1}</span>
              <Avatar avatar={p.avatar} size={56} offline={!p.connected} vip={p.id === leader?.id && p.score > 0} />
              <span className="font-display flex-1 truncate text-3xl font-black">{p.name}</span>
              {moved > 0 && <span className="text-xl font-black text-[#389e0d]">▲{moved}</span>}
              {moved < 0 && <span className="text-xl font-black text-buoy">▼{-moved}</span>}
              {gained > 0 && (
                <motion.span
                  initial={{ scale: 0, rotate: -20 }}
                  animate={{ scale: 1, rotate: 0 }}
                  transition={{ delay: 0.5 + i * 0.08, type: "spring" }}
                  className="sticker-sm bg-mint px-3 py-1 text-xl font-black text-ink"
                >
                  +{gained.toLocaleString("uk")}
                </motion.span>
              )}
              <span className="font-display w-36 text-right text-3xl font-black">
                <CountUp from={p.score - gained} to={p.score} delay={500} />
              </span>
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}
