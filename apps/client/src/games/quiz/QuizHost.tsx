import { useEffect, type ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { QUIZ_BETS, QUIZ_JOKERS, QUIZ_OPTION_STYLES, QUIZ_TWISTS, type QuizPublic, type QuizTwist } from "@vechirka/shared";
import { useGamePublic } from "../../lib/useGame";
import { useNarration } from "../../lib/speech";
import { quizLine } from "../narration";
import type { PlayerView } from "../../lib/types";
import { Avatar } from "../../components/Avatar";
import { Timer } from "../../components/Timer";
import { sfx } from "../../lib/sfx";
import { burst } from "../../lib/confetti";
import { once } from "../../lib/once";
import { FinalHost } from "../Final";
import { Chip, DoneRow, Scores } from "../common";
import type { HostGameProps } from "../types";
import { useFrame, useServerClock } from "./clock";
import { FlashTarget, TrapStage } from "./TrapStage";

export function QuizHost({ room, state, players }: HostGameProps) {
  const g = useGamePublic<QuizPublic>(state);
  useNarration(g ? quizLine(g, new Map(players.map((p) => [p.id, p]))) : null);
  useHostSounds(g);
  if (!g) return null;
  if (g.phase === "final") return <FinalHost players={players} room={room} awards={g.awards} />;
  const byId = new Map(players.map((p) => [p.id, p]));

  return (
    <div className="flex flex-1 flex-col gap-5">
      {(g.phase === "question" || g.phase === "reveal" || g.phase === "trap" || g.phase === "trapReveal") && <Header g={g} byId={byId} />}
      <AnimatePresence mode="wait">
        <motion.div
          key={stageKey(g)}
          initial={{ opacity: 0, y: 30, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -30, scale: 0.97 }}
          transition={{ duration: 0.25 }}
          className="flex flex-1 flex-col"
        >
          {g.phase === "intro" && <Intro />}
          {g.phase === "roundIntro" && <RoundIntro g={g} />}
          {g.phase === "twist" && g.twist && <TwistCard twist={g.twist} />}
          {g.phase === "bet" && <Bet g={g} players={players} />}
          {(g.phase === "question" || g.phase === "reveal") && <Question g={g} players={players} byId={byId} />}
          {g.phase === "trap" && <Trap g={g} players={players} />}
          {g.phase === "trapReveal" && <TrapReveal g={g} byId={byId} />}
          {g.phase === "scores" && <Scores gained={g.gained} players={players} title="Рахунок 📊" />}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

function stageKey(g: QuizPublic) {
  if (g.phase === "question" || g.phase === "reveal") return `q-${g.round.number}-${g.question?.index}`;
  if (g.phase === "trap" || g.phase === "trapReveal") return `t-${g.round.number}-${g.trapIndex?.index}-${g.phase}`;
  return `${g.phase}-${g.round.number}`;
}

function useHostSounds(g: QuizPublic | null) {
  const key = g ? stageKey(g) + g.phase : "";
  useEffect(() => {
    if (!g) return;
    once(`quiz-snd-${key}-${g.timer?.endsAt}`, () => {
      if (g.phase === "roundIntro") sfx.gong();
      if (g.phase === "twist") sfx.fanfare();
      if (g.phase === "question") sfx.whoosh();
      if (g.phase === "reveal" || g.phase === "trapReveal") sfx.ding();
    });
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
}

function Header({ g, byId }: { g: QuizPublic; byId: Map<string, PlayerView> }) {
  const q = g.question;
  const twist = q?.twist ? QUIZ_TWISTS[q.twist] : null;
  return (
    <div className="flex items-center gap-3">
      <Chip>{g.round.title}</Chip>
      {q && (
        <Chip>
          Питання {q.index}/{q.total}
        </Chip>
      )}
      {g.trapIndex && (
        <Chip className="bg-buoy text-white">
          Пастка {g.trapIndex.index}/{g.trapIndex.total}
        </Chip>
      )}
      {q && q.multiplier > 1 && <Chip className="-rotate-3 bg-sun text-ink">Очки ×{q.multiplier}</Chip>}
      {twist && (
        <Chip className="rotate-2 bg-grape text-cream">
          {twist.emoji} {twist.title}
          {q?.twist === "leader" && q.handicapped.length > 0 && `: ${q.handicapped.map((id) => byId.get(id)?.name).join(", ")}`}
        </Chip>
      )}
      <div className="ml-auto">{g.phase === "question" && <Timer timer={g.timer} serverNow={g.serverNow} size={84} sound />}</div>
    </div>
  );
}

function Big({ children }: { children: ReactNode }) {
  return <div className="flex flex-1 flex-col items-center justify-center gap-6 text-center">{children}</div>;
}

function Intro() {
  return (
    <Big>
      <motion.div animate={{ rotate: [0, -10, 10, 0], scale: [1, 1.15, 1] }} transition={{ repeat: Infinity, duration: 1.4 }} className="text-9xl">
        ⚡
      </motion.div>
      <h1 className="font-display text-outline text-7xl font-black text-sun">Бліц-квіз</h1>
      <div className="card flex max-w-3xl flex-col gap-3 p-8 text-left text-2xl font-bold">
        <p>📺 Питання — на екрані, 📱 відповідь — кнопкою на телефоні.</p>
        <p>⏱️ Що швидша правильна відповідь, то більше балів.</p>
        <p>🪤 Між раундами — пастки на реакцію. Не поспішайте… або поспішайте!</p>
        <p>🔥 Правильні поспіль — серія й бонус. ✂️ і 👀 на телефоні — по одній підказці на гру.</p>
        <p>🎁 І будьте пильні: іноді трапляються несподівані фішечки.</p>
      </div>
    </Big>
  );
}

function RoundIntro({ g }: { g: QuizPublic }) {
  const r = g.round;
  return (
    <Big>
      <motion.div
        initial={{ scale: 0.2, rotate: -15 }}
        animate={{ scale: 1, rotate: 0 }}
        transition={{ type: "spring", stiffness: 200, damping: 12 }}
        className="font-display text-outline text-8xl font-black text-sun"
      >
        {r.kind === "trap" ? "🪤 " : r.kind === "final" ? "🏁 " : ""}
        {r.title}
      </motion.div>
      {r.kind === "quiz" && (
        <p className="text-3xl font-bold text-cream/80">{r.multiplier > 1 ? `Подвійні очки! ×${r.multiplier}` : "5 питань. Розминаємося!"}</p>
      )}
      {r.kind === "final" && <p className="text-3xl font-bold text-cream/80">Одне питання — потрійні очки. Усе може змінитися!</p>}
      {r.kind === "trap" && (
        <div className="grid max-w-5xl grid-cols-2 gap-6 text-left">
          <div className="card p-6">
            <div className="font-display mb-2 text-3xl font-black">👀 Лови!</div>
            <p className="text-xl font-bold text-cream/80">На екрані миготять картинки. Тисни кнопку, лише коли з'явиться ціль. Хто зарано — мінус 300!</p>
          </div>
          <div className="card p-6">
            <div className="font-display mb-2 text-3xl font-black">
              🎨 <span style={{ color: "#40a9ff" }}>Колір</span>, а не слово
            </div>
            <p className="text-xl font-bold text-cream/80">Тисни колір, яким написано слово — а не той, що в ньому написаний.</p>
          </div>
        </div>
      )}
    </Big>
  );
}

function TwistCard({ twist }: { twist: QuizTwist }) {
  const t = QUIZ_TWISTS[twist];
  useEffect(() => {
    burst({ x: 0.5, y: 0.4, power: 1 });
  }, []);
  return (
    <Big>
      <motion.div
        initial={{ y: -40, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        className="font-display rounded-full bg-grape px-8 py-2 text-3xl font-black tracking-widest text-cream uppercase"
      >
        ⚡ Фішечка!
      </motion.div>
      <motion.div
        initial={{ scale: 0, rotate: 200 }}
        animate={{ scale: 1, rotate: 0 }}
        transition={{ type: "spring", stiffness: 160, damping: 12, delay: 0.2 }}
        className="text-[9rem] leading-none"
      >
        {t.emoji}
      </motion.div>
      <motion.h2
        initial={{ scale: 2, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ delay: 0.5 }}
        className="font-display text-outline text-7xl font-black text-sun"
      >
        {t.title}
      </motion.h2>
      <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.8 }} className="max-w-3xl text-3xl font-bold">
        {t.text}
      </motion.p>
    </Big>
  );
}

function Bet({ g, players }: { g: QuizPublic; players: PlayerView[] }) {
  return (
    <Big>
      <h2 className="font-display text-outline text-6xl font-black text-sun">🎰 Ставки на фінал!</h2>
      <div className="flex gap-6">
        {([1, 2, 3] as const).map((lvl) => (
          <div key={lvl} className={`card flex w-64 flex-col items-center gap-2 p-6 ${lvl === 3 ? "bg-buoy" : ""}`}>
            <div className="font-display text-3xl font-black">{QUIZ_BETS[lvl].title}</div>
            <div className="text-xl font-bold">Виграш ×{QUIZ_BETS[lvl].win}</div>
            <div className="text-lg font-bold opacity-80">{QUIZ_BETS[lvl].lose ? `Помилка: ${QUIZ_BETS[lvl].lose}` : "Без ризику"}</div>
          </div>
        ))}
      </div>
      <Timer timer={g.timer} serverNow={g.serverNow} size={84} sound />
      <DoneRow done={g.done} players={players} label="Поставили:" />
    </Big>
  );
}

function Question({ g, players, byId }: { g: QuizPublic; players: PlayerView[]; byId: Map<string, PlayerView> }) {
  const q = g.question!;
  const r = g.reveal;
  const now = useServerClock(g.serverNow);
  const fog = q.twist === "fog" && !r;
  const memoryHidden = q.twist === "memory" && !r && q.hideAt !== null && now() >= q.hideAt;
  useFrame(fog || (q.twist === "memory" && !r && !memoryHidden));
  let blur = 0;
  if (fog && g.timer) {
    // Туман розсіюється за перші 60% часу
    const k = Math.min(1, (now() - (g.timer.endsAt - g.timer.duration)) / (g.timer.duration * 0.6));
    blur = Math.max(0, 22 * (1 - k));
  }

  return (
    <div className="flex flex-1 flex-col gap-6">
      <div className="flex flex-col gap-2">
        <span className="text-xl font-black tracking-wider text-sun uppercase">{q.category}</span>
        <h2 className="font-display text-5xl leading-tight font-black" style={{ filter: blur ? `blur(${blur}px)` : undefined }}>
          {q.text}
        </h2>
      </div>
      <div className="grid grid-cols-2 gap-5">
        {q.options.map((o, i) => {
          const st = QUIZ_OPTION_STYLES[i];
          const correct = r && r.correct === i;
          const pickers = r ? Object.entries(r.picks).filter(([, v]) => v === i).map(([id]) => byId.get(id)).filter(Boolean) : [];
          return (
            <motion.div
              key={i}
              animate={r ? { scale: correct ? 1.04 : 0.96, opacity: correct ? 1 : 0.35 } : { scale: 1, opacity: 1 }}
              className="sticker relative flex min-h-28 items-center gap-4 px-6 py-4 text-ink"
              style={{ background: st.color }}
            >
              <span className="font-display text-5xl font-black opacity-70">{st.shape}</span>
              <span className="font-display min-w-0 text-3xl font-black [overflow-wrap:anywhere] hyphens-auto">{memoryHidden ? "❓" : o}</span>
              {correct && <span className="ml-auto text-5xl">✅</span>}
              {pickers.length > 0 && (
                <div className="absolute -bottom-5 left-6 flex -space-x-2">
                  {pickers.map((p) => (
                    <motion.div key={p!.id} initial={{ scale: 0 }} animate={{ scale: 1 }}>
                      <Avatar avatar={p!.avatar} size={44} />
                    </motion.div>
                  ))}
                </div>
              )}
            </motion.div>
          );
        })}
      </div>
      {r ? <RevealLine g={g} byId={byId} /> : <DoneRow done={g.done} players={players} label="Відповіли:" />}
    </div>
  );
}

function RevealLine({ g, byId }: { g: QuizPublic; byId: Map<string, PlayerView> }) {
  const r = g.reveal!;
  const gains = Object.entries(r.gained).sort((a, b) => b[1] - a[1]);
  const fastest = r.fastest ? byId.get(r.fastest) : null;
  return (
    <div className="mt-auto flex flex-wrap items-center gap-3 pt-4">
      {fastest && (
        <Chip className="bg-sun text-ink">
          ⚡ Найшвидше: {fastest.name}
        </Chip>
      )}
      {r.theft && (
        <motion.span initial={{ scale: 0, rotate: -20 }} animate={{ scale: 1, rotate: 0 }}>
          <Chip className="bg-grape text-cream">
            🦝 {byId.get(r.theft.to)?.name} {r.theft.from ? `краде ${r.theft.amount} у ${byId.get(r.theft.from)?.name}` : `отримує +${r.theft.amount}`}
          </Chip>
        </motion.span>
      )}
      {gains.map(([id, pts], i) => (
        <motion.span key={id} initial={{ y: 20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.3 + i * 0.08 }}>
          <Chip className={pts > 0 ? "bg-mint text-ink" : "bg-buoy text-white"}>
            {byId.get(id)?.name} {pts > 0 ? "+" : ""}
            {pts}
            {r.jokers[id] ? ` ${QUIZ_JOKERS[r.jokers[id]].emoji}` : ""}
            {r.streaks[id] ? ` 🔥×${r.streaks[id]}` : ""}
            {r.bets[id] && r.bets[id] > 1 ? ` 🎰×${QUIZ_BETS[r.bets[id]].win}` : ""}
          </Chip>
        </motion.span>
      ))}
      {!gains.length && <span className="text-2xl font-bold text-cream/60">Ніхто не вгадав 😅</span>}
    </div>
  );
}

function Trap({ g, players }: { g: QuizPublic; players: PlayerView[] }) {
  const t = g.trap!;
  return (
    <div className="flex flex-1 flex-col items-center gap-6">
      <div className="font-display text-4xl font-black">
        {t.kind === "flash" ? (
          <>
            Тисни, лише коли побачиш <FlashTarget trap={t} size={56} /> ({t.hint})
          </>
        ) : (
          <>
            Тисни <span className="text-sun">колір літер</span>, а не слово!
          </>
        )}
      </div>
      <div className="flex flex-1 items-center justify-center">
        <TrapStage trap={t} serverNow={g.serverNow} />
      </div>
      <DoneRow done={g.done} players={players} label="Натиснули:" />
    </div>
  );
}

function TrapReveal({ g, byId }: { g: QuizPublic; byId: Map<string, PlayerView> }) {
  const r = g.trapResult!;
  useEffect(() => {
    if (r.order.length) burst({ x: 0.3, y: 0.5 });
    if (r.failed.length) setTimeout(() => sfx.boing(), 500);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="grid flex-1 grid-cols-2 gap-8">
      <div className="card flex flex-col gap-3 p-6">
        <h3 className="font-display text-3xl font-black text-mint">⚡ Встигли</h3>
        {r.order.map((id, i) => (
          <motion.div key={id} initial={{ x: -30, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ delay: i * 0.12 }} className="flex items-center gap-3 text-2xl font-black">
            <span className="w-8 text-cream/50">{i + 1}.</span>
            <Avatar avatar={byId.get(id)?.avatar ?? 0} size={44} />
            {byId.get(id)?.name}
            <span className="ml-auto text-mint">+{r.gained[id]}</span>
          </motion.div>
        ))}
        {!r.order.length && <p className="text-xl font-bold text-cream/60">Ніхто 🙈</p>}
      </div>
      <div className="flex flex-col gap-6">
        <div className="card flex flex-col gap-3 p-6">
          <h3 className="font-display text-3xl font-black text-buoy">🪤 Попалися</h3>
          {r.failed.map((id, i) => (
            <motion.div key={id} initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: 0.4 + i * 0.12, type: "spring" }} className="flex items-center gap-3 text-2xl font-black">
              <Avatar avatar={byId.get(id)?.avatar ?? 0} size={44} />
              {byId.get(id)?.name}
              <span className="ml-auto text-buoy">{r.gained[id]}</span>
            </motion.div>
          ))}
          {!r.failed.length && <p className="text-xl font-bold text-cream/60">Ніхто не попався. Підозріло обережні 🤨</p>}
        </div>
        {r.late.length > 0 && (
          <div className="card p-6 text-xl font-bold text-cream/70">🐢 Запізнилися: {r.late.map((id) => byId.get(id)?.name).join(", ")}</div>
        )}
      </div>
    </div>
  );
}
