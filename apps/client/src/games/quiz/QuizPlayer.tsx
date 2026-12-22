import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  GameMsg,
  QUIZ_BETS,
  QUIZ_JOKERS,
  QUIZ_OPTION_STYLES,
  QUIZ_TWISTS,
  STROOP_COLORS,
  type QuizAction,
  type QuizBetLevel,
  type QuizPrivate,
  type QuizPublic,
  type QuizQuestionView,
  type StroopColor,
} from "@vechirka/shared";
import { useGamePublic } from "../../lib/useGame";
import { buzz } from "../../lib/sfx";
import { FinalPlayer } from "../Final";
import { MiniScores, Watch } from "../common";
import type { PlayerGameProps } from "../types";
import { useFrame, useServerClock } from "./clock";
import { FlashTarget } from "./TrapStage";

type Send = (a: QuizAction) => void;

export function QuizPlayer({ room, state, players, me, priv }: PlayerGameProps<QuizPrivate>) {
  const g = useGamePublic<QuizPublic>(state);
  if (!g) return null;
  const send: Send = (a) => room.send(GameMsg.Action, a);

  switch (g.phase) {
    case "final":
      return <FinalPlayer players={players} me={me} room={room} awards={g.awards} />;
    case "twist": {
      const t = QUIZ_TWISTS[g.twist!];
      return <Watch room={room} emoji={t.emoji} title={`Фішечка: ${t.title}!`} text={t.text} />;
    }
    case "bet":
      return <Bet priv={priv} send={send} />;
    case "question":
      if (priv?.pick !== null && priv?.pick !== undefined) return <Answered g={g} pick={priv.pick} />;
      return <Answer g={g} q={g.question!} priv={priv} send={send} />;
    case "reveal":
      return <Result last={priv?.last ?? null} g={g} meId={me.id} />;
    case "trap":
      return <Trap g={g} priv={priv} send={send} />;
    case "trapReveal":
      return <Result last={priv?.last ?? null} g={g} meId={me.id} trap />;
    case "scores":
      return (
        <Watch room={room} emoji="📊" title="Рахунок">
          <MiniScores players={players} />
        </Watch>
      );
    case "roundIntro":
      return g.round.kind === "trap" ? (
        <Watch room={room} emoji="🪤" title="Пастка!" text="Дивись на ТВ, а палець тримай над кнопкою. Але не поспішай…" />
      ) : (
        <Watch room={room} emoji={g.round.kind === "final" ? "🏁" : "⚡"} title={g.round.title} text={g.round.multiplier > 1 ? `Очки ×${g.round.multiplier}!` : "Приготуйся!"} />
      );
    default:
      return <Watch room={room} emoji="⚡" title="Бліц-квіз!" text="Дивись на екран: зараз пояснимо правила" />;
  }
}

// ---------- Ставка ----------

function Bet({ priv, send }: { priv: QuizPrivate | null; send: Send }) {
  const mine = priv?.bet ?? null;
  return (
    <div className="flex flex-1 flex-col justify-center gap-4">
      <h2 className="font-display text-outline text-center text-3xl font-black text-sun">🎰 Твоя ставка</h2>
      <p className="text-center font-bold text-cream/70">Фінальне питання. Скільки ризикнеш?</p>
      {([1, 2, 3] as QuizBetLevel[]).map((lvl) => (
        <button
          key={lvl}
          onClick={() => {
            buzz(20);
            send({ t: "bet", level: lvl });
          }}
          className={`sticker flex items-center justify-between px-5 py-4 text-left font-black transition active:scale-95 ${
            mine === lvl ? "bg-sun text-ink" : lvl === 3 ? "bg-buoy text-white" : "bg-night-2"
          }`}
        >
          <span className="font-display text-2xl">{QUIZ_BETS[lvl].title}</span>
          <span className="text-right text-sm">
            виграш ×{QUIZ_BETS[lvl].win}
            <br />
            {QUIZ_BETS[lvl].lose ? `помилка ${QUIZ_BETS[lvl].lose}` : "без ризику"}
          </span>
        </button>
      ))}
      {mine && <p className="text-center text-sm text-cream/60">Можна передумати, поки йде час</p>}
    </div>
  );
}

// ---------- Відповідь ----------

function Answer({ g, q, priv, send }: { g: QuizPublic; q: QuizQuestionView; priv: QuizPrivate | null; send: Send }) {
  const pick = (option: number) => {
    buzz(25);
    send({ t: "answer", option });
  };
  const order = priv?.order ?? [0, 1, 2, 3];
  const now = useServerClock(g.serverNow);
  const memory = q.twist === "memory" && q.hideAt !== null;
  useFrame(memory && now() < (q.hideAt ?? 0));
  const hidden = memory && now() >= (q.hideAt ?? 0);

  if (q.twist === "runaway") return <Runaway q={q} pick={pick} cut={priv?.cut ?? []} below={<Jokers priv={priv} send={send} />} />;

  const shuffled = q.twist === "shuffle";
  const handicap = !!priv?.handicap;
  return (
    <div className="flex flex-1 flex-col gap-3">
      <p className="text-center text-sm font-bold text-cream/60">
        {handicap ? "🙃 Ти лідер — тримайся!" : shuffled ? "🔀 Кнопки перемішані — читай!" : hidden ? "🧠 Пам'ятаєш, де що?" : "Обери відповідь"}
      </p>
      <motion.div
        className="grid flex-1 grid-cols-2 gap-3"
        style={{ rotate: handicap ? 180 : 0 }}
        animate={handicap ? { x: [0, -6, 6, -3, 0], y: [0, 4, -4, 2, 0] } : {}}
        transition={handicap ? { repeat: Infinity, duration: 0.6 } : {}}
      >
        {order.map((i) => {
          const st = QUIZ_OPTION_STYLES[i];
          // Альбатрос тримає цей варіант у дзьобі — на його місці лише порожня рамка
          if (priv?.stolen === i)
            return (
              <div key={i} data-alb={`quiz-opt-${i}`} className="flex min-h-32 items-center justify-center rounded-3xl border-4 border-dashed border-cream/30 text-4xl opacity-60">
                🪶
              </div>
            );
          if (priv?.cut.includes(i)) return <div key={i} className="grid min-h-32 place-items-center rounded-3xl border-4 border-dashed border-cream/20 text-3xl opacity-50">✂️</div>;
          const seen = priv?.peek?.[i] ?? 0;
          return (
            <motion.button
              key={i}
              data-alb={`quiz-opt-${i}`}
              initial={{ scale: 0.6, rotate: -8 }}
              animate={{ scale: 1, rotate: 0 }}
              onClick={() => pick(i)}
              className="sticker relative flex min-h-32 min-w-0 flex-col items-center justify-center gap-1 p-3 text-center font-black text-ink transition active:scale-95"
              style={{ background: shuffled ? "#e8e1f5" : st.color }}
            >
              {!shuffled && <span className="text-3xl opacity-70">{st.shape}</span>}
              {!hidden && <span className="max-w-full text-lg leading-tight [overflow-wrap:anywhere] hyphens-auto">{q.options[i]}</span>}
              {seen > 0 && <span className="sticker-sm absolute -top-2 -right-1 bg-cream px-2 text-base text-ink">👀 {seen}</span>}
            </motion.button>
          );
        })}
      </motion.div>
      <Jokers priv={priv} send={send} />
    </div>
  );
}

/** Підказки: по одній кожного виду на гру */
function Jokers({ priv, send }: { priv: QuizPrivate | null; send: Send }) {
  if (!priv?.jokers.length) return null;
  return (
    <div className="flex justify-center gap-2" data-testid="quiz-jokers">
      {priv.jokers.map((j) => (
        <button
          key={j}
          aria-label={QUIZ_JOKERS[j].text}
          className="sticker-sm flex-1 bg-night-2 px-2 py-2 text-sm font-black active:scale-95"
          onClick={() => {
            buzz([15, 25, 15]);
            send({ t: "joker", joker: j });
          }}
        >
          {QUIZ_JOKERS[j].emoji} {QUIZ_JOKERS[j].title}
        </button>
      ))}
    </div>
  );
}

/** Відповіді-втікачі: кульки, що відбиваються від стінок */
function Runaway({ q, pick, cut, below }: { q: QuizQuestionView; pick: (i: number) => void; cut: number[]; below: React.ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const els = useRef<(HTMLButtonElement | null)[]>([]);
  useEffect(() => {
    const area = box.current!;
    const W = () => area.clientWidth;
    const H = () => area.clientHeight;
    const balls = [0, 1, 2, 3].map((i) => {
      const angle = Math.random() * Math.PI * 2;
      const speed = 110 + Math.random() * 90;
      return { x: (i % 2) * 0.5 * W() + 10, y: Math.floor(i / 2) * 0.45 * H() + 10, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed };
    });
    let last = performance.now();
    let raf = 0;
    const loop = (t: number) => {
      const dt = Math.min(0.05, (t - last) / 1000);
      last = t;
      // Що далі — то швидше
      const boost = 1 + dt * 0.25;
      balls.forEach((b, i) => {
        const el = els.current[i];
        if (!el) return;
        b.vx *= boost;
        b.vy *= boost;
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        const maxX = W() - el.offsetWidth;
        const maxY = H() - el.offsetHeight;
        if (b.x < 0 || b.x > maxX) {
          b.vx = -b.vx;
          b.x = Math.max(0, Math.min(maxX, b.x));
        }
        if (b.y < 0 || b.y > maxY) {
          b.vy = -b.vy;
          b.y = Math.max(0, Math.min(maxY, b.y));
        }
        el.style.transform = `translate(${b.x}px, ${b.y}px)`;
      });
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);
  return (
    <div className="flex flex-1 flex-col gap-2">
      <p className="text-center text-sm font-bold text-cream/60">🏃 Лови правильну!</p>
      <div ref={box} className="relative min-h-[52dvh] flex-1 overflow-hidden rounded-3xl border-4 border-ink bg-night-2" data-testid="runaway">
        {q.options.map((o, i) => (
          <button
            key={i}
            ref={(el) => {
              els.current[i] = el;
            }}
            onPointerDown={() => pick(i)}
            className={`sticker absolute top-0 left-0 flex w-[44%] flex-col items-center rounded-full px-2 py-3 text-center font-black text-ink ${cut.includes(i) ? "invisible" : ""}`}
            style={{ background: QUIZ_OPTION_STYLES[i].color }}
          >
            <span className="text-xl opacity-70">{QUIZ_OPTION_STYLES[i].shape}</span>
            <span className="max-w-full text-sm leading-tight [overflow-wrap:anywhere] hyphens-auto">{o}</span>
          </button>
        ))}
      </div>
      {below}
    </div>
  );
}

function Answered({ g, pick }: { g: QuizPublic; pick: number }) {
  const st = QUIZ_OPTION_STYLES[pick];
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
      <motion.div initial={{ scale: 0 }} animate={{ scale: 1 }} className="sticker grid h-28 w-28 place-items-center text-6xl text-ink" style={{ background: st.color }}>
        {st.shape}
      </motion.div>
      <div className="font-display text-2xl font-black">Прийнято!</div>
      <p className="font-bold text-cream/60">
        {g.question?.twist === "memory" ? "Сподіваємось, пам'ять не підвела 🤞" : `Твій вибір: ${g.question?.options[pick] ?? ""}`}
      </p>
    </div>
  );
}

// ---------- Пастки ----------

function Trap({ g, priv, send }: { g: QuizPublic; priv: QuizPrivate | null; send: Send }) {
  const t = g.trap!;
  const pressed = priv?.pressed ?? "none";
  const now = useServerClock(g.serverNow);
  useFrame(now() < t.startAt);
  const started = now() >= t.startAt;

  if (pressed !== "none") {
    const view = {
      early: { e: "🙈", text: "Зарано! −300", cls: "bg-buoy text-white" },
      wrong: { e: "🙈", text: "Не той колір!", cls: "bg-buoy text-white" },
      ok: { e: "⚡", text: "Є! Чекаємо інших", cls: "bg-mint text-ink" },
      late: { e: "🐢", text: "Запізно…", cls: "bg-night-3 text-cream" },
    }[pressed];
    return (
      <div className="flex flex-1 items-center justify-center">
        <motion.div initial={{ scale: 0.3, rotate: -10 }} animate={{ scale: 1, rotate: 0 }} className={`sticker flex flex-col items-center gap-2 px-8 py-6 ${view.cls}`}>
          <span className="text-7xl">{view.e}</span>
          <span className="font-display text-3xl font-black">{view.text}</span>
        </motion.div>
      </div>
    );
  }

  if (t.kind === "flash") {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-5 text-center">
        <p className="text-lg font-bold">
          Тисни, коли на ТВ з'явиться <FlashTarget trap={t} size={36} />
        </p>
        <button
          onPointerDown={() => {
            buzz(30);
            send({ t: "press" });
          }}
          className="font-display aspect-square w-[78%] rounded-full border-[6px] border-ink bg-buoy text-5xl font-black text-white shadow-[0_10px_0_var(--color-ink)] active:translate-y-2 active:shadow-[0_2px_0_var(--color-ink)]"
        >
          ТИСНИ!
        </button>
        <p className="text-sm text-cream/50">👀 Дивись на екран, а не сюди</p>
      </div>
    );
  }

  return (
    <div className="flex flex-1 flex-col gap-3">
      <p className="text-center text-lg font-bold">
        {started ? (
          <>
            Якого кольору <u>літери</u> на ТВ?
          </>
        ) : (
          "Увага… дивись на ТВ"
        )}
      </p>
      <div className="grid flex-1 grid-cols-2 gap-3">
        {(Object.keys(STROOP_COLORS) as StroopColor[]).map((c) => (
          <button
            key={c}
            disabled={!started}
            onPointerDown={() => {
              buzz(25);
              send({ t: "color", color: c });
            }}
            className="sticker min-h-32 transition active:scale-95 disabled:opacity-30"
            style={{ background: STROOP_COLORS[c].hex }}
            aria-label={STROOP_COLORS[c].word}
          />
        ))}
      </div>
    </div>
  );
}

// ---------- Результат ----------

function Result({ last, g, meId, trap }: { last: QuizPrivate["last"]; g: QuizPublic; meId: string; trap?: boolean }) {
  const pts = last?.points ?? 0;
  const theft = g.reveal?.theft;
  useEffect(() => {
    if (pts > 0) buzz([40, 30, 40]);
    else if (pts < 0) buzz(300);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const correctText = !trap && g.question ? g.question.options[g.reveal?.correct ?? 0] : null;
  const good = pts > 0;
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
      <AnimatePresence>
        <motion.div
          initial={{ scale: 0.2, rotate: good ? -20 : 20 }}
          animate={{ scale: 1, rotate: 0 }}
          transition={{ type: "spring", stiffness: 220, damping: 12 }}
          className="text-8xl"
        >
          {good ? "🎉" : pts < 0 ? "💥" : last?.correct === false && !trap ? "😬" : "😶"}
        </motion.div>
      </AnimatePresence>
      <div className={`font-display text-outline text-5xl font-black ${good ? "text-mint" : pts < 0 ? "text-buoy" : "text-cream"}`}>
        {pts > 0 ? `+${pts}` : pts < 0 ? pts : "0"}
      </div>
      {correctText && (
        <p className="font-bold text-cream/70">
          Правильно: <b className="text-cream">{correctText}</b>
        </p>
      )}
      {!trap && (g.reveal?.streaks[meId] ?? 0) >= 2 && (
        <motion.p initial={{ scale: 0 }} animate={{ scale: 1, rotate: [0, -4, 4, 0] }} className="sticker-sm bg-buoy px-4 py-1 text-xl font-black text-white">
          🔥 Серія: {g.reveal!.streaks[meId]} поспіль
        </motion.p>
      )}
      {theft && theft.to === meId && <p className="font-black text-sun">🦝 Найшвидше! Вкрадено {theft.amount}</p>}
      {theft && theft.from === meId && <p className="font-black text-buoy">🦝 У тебе вкрали {theft.amount}!</p>}
    </div>
  );
}
