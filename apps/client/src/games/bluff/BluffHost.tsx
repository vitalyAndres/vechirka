import { AnimatePresence, motion } from "framer-motion";
import type { BluffPublic, BluffRevealStep } from "@vechirka/shared";
import { useGamePublic } from "../../lib/useGame";
import type { PlayerView } from "../../lib/types";
import { Avatar } from "../../components/Avatar";
import { Timer, TimerBar } from "../../components/Timer";
import { QuestionText } from "../../components/Question";
import { FinalHost } from "../Final";
import type { HostGameProps } from "../types";

export function BluffHost({ room, state, players }: HostGameProps) {
  const g = useGamePublic<BluffPublic>(state);
  if (!g) return null;
  const byId = new Map(players.map((p) => [p.id, p]));

  return (
    <div className="flex flex-1 flex-col gap-6">
      {g.phase !== "intro" && g.phase !== "final" && (
        <div className="flex items-center gap-4 text-xl font-bold text-cream/60">
          <span>
            Раунд {g.round}/{g.totalRounds}
          </span>
          <span>·</span>
          <span>
            Питання {g.questionNumber}/{g.totalQuestions}
          </span>
          {g.multiplier > 1 && <span className="rounded-full bg-buoy px-3 py-1 text-white">Очки ×{g.multiplier}</span>}
        </div>
      )}

      <AnimatePresence mode="wait">
        <motion.div
          key={g.phase === "reveal" ? `reveal` : `${g.phase}-${g.questionNumber}`}
          initial={{ opacity: 0, y: 30 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -30 }}
          transition={{ duration: 0.35 }}
          className="flex flex-1 flex-col"
        >
          {g.phase === "intro" && <Intro g={g} />}
          {g.phase === "roundIntro" && <RoundIntro g={g} />}
          {g.phase === "write" && <Write g={g} players={players} />}
          {g.phase === "choose" && <Choose g={g} players={players} />}
          {g.phase === "reveal" && <Reveal g={g} byId={byId} />}
          {g.phase === "scores" && <Scores g={g} players={players} />}
          {g.phase === "final" && <FinalHost players={players} room={room} />}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

function Intro({ g }: { g: BluffPublic }) {
  const rules = [
    ["🧐", "Читаємо дивний, але правдивий факт з пропуском"],
    ["🤥", "Кожен вигадує правдоподібну відповідь на телефоні"],
    ["🔍", "Шукаємо правду серед брехні"],
  ];
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-10 text-center">
      <div>
        <div className="text-8xl">🤥</div>
        <h1 className="mt-2 text-7xl font-black text-sun">Вигадай!</h1>
      </div>
      <div className="grid max-w-5xl grid-cols-3 gap-6">
        {rules.map(([emoji, text], i) => (
          <motion.div
            key={i}
            initial={{ scale: 0.8, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ delay: 0.3 + i * 0.4 }}
            className="card text-2xl font-bold"
          >
            <div className="mb-3 text-5xl">{emoji}</div>
            {text}
          </motion.div>
        ))}
      </div>
      <p className="text-2xl text-cream/70">
        <b className="text-cream">+1000</b> за знайдену правду · <b className="text-cream">+500</b> за кожного, кого
        обдурив
      </p>
      <div className="w-full max-w-xl">
        <TimerBar timer={g.timer} serverNow={g.serverNow} />
      </div>
    </div>
  );
}

function RoundIntro({ g }: { g: BluffPublic }) {
  const last = g.round === g.totalRounds;
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-6 text-center">
      <motion.h1 initial={{ scale: 3 }} animate={{ scale: 1 }} className="text-9xl font-black">
        {last ? "Фінальне питання!" : `Раунд ${g.round}`}
      </motion.h1>
      <motion.div
        initial={{ rotate: -20, opacity: 0 }}
        animate={{ rotate: -3, opacity: 1 }}
        transition={{ delay: 0.5, duration: 0.45, ease: "backOut" }}
        className="rounded-3xl bg-buoy px-8 py-3 text-5xl font-black text-white"
      >
        Очки ×{g.multiplier}
      </motion.div>
    </div>
  );
}

function Header({ g, small }: { g: BluffPublic; small?: boolean }) {
  return (
    <div className="flex items-start gap-8">
      <div className="flex-1">
        {g.question?.category && (
          <span className="mb-3 inline-block rounded-full bg-night-3 px-4 py-1 text-lg font-bold text-mint">
            {g.question.category}
          </span>
        )}
        <QuestionText text={g.question?.text ?? ""} className={small ? "text-4xl" : "text-6xl"} />
      </div>
      <Timer timer={g.timer} serverNow={g.serverNow} size={small ? 100 : 130} />
    </div>
  );
}

function DoneRow({ g, players, label }: { g: BluffPublic; players: PlayerView[]; label: string }) {
  const done = new Set(g.done);
  return (
    <div className="mt-auto flex items-center gap-6">
      <span className="text-xl text-cream/60">{label}</span>
      <div className="flex gap-3">
        {players.map((p) => (
          <motion.div key={p.id} animate={{ y: done.has(p.id) ? -8 : 0 }} className="relative">
            <Avatar avatar={p.avatar} size={56} dimmed={!done.has(p.id)} offline={!p.connected} />
            {done.has(p.id) && <span className="absolute -right-1 -bottom-1 text-2xl">✅</span>}
          </motion.div>
        ))}
      </div>
    </div>
  );
}

function Write({ g, players }: { g: BluffPublic; players: PlayerView[] }) {
  return (
    <div className="flex flex-1 flex-col gap-10">
      <Header g={g} />
      <p className="text-3xl text-cream/70">✍️ Вигадайте правдоподібну відповідь на телефонах</p>
      <DoneRow g={g} players={players} label="Вже вигадали:" />
    </div>
  );
}

function Choose({ g, players }: { g: BluffPublic; players: PlayerView[] }) {
  return (
    <div className="flex flex-1 flex-col gap-8">
      <Header g={g} small />
      <div className="grid grid-cols-2 gap-4">
        {g.options.map((o, i) => (
          <motion.div
            key={o.id}
            initial={{ scale: 0.8, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ delay: i * 0.1 }}
            className="rounded-3xl bg-night-3 px-6 py-5 text-3xl font-bold"
          >
            {o.text}
          </motion.div>
        ))}
      </div>
      <DoneRow g={g} players={players} label="Вже обрали:" />
    </div>
  );
}

function Reveal({ g, byId }: { g: BluffPublic; byId: Map<string, PlayerView> }) {
  const r = g.reveal!;
  const step = r.steps[r.current];
  return (
    <div className="flex flex-1 flex-col gap-8">
      <QuestionText
        text={g.question?.text ?? ""}
        fill={step.isTruth ? r.answer : null}
        className="text-4xl text-cream/80"
      />
      <div className="flex flex-1 items-center justify-center">
        <AnimatePresence mode="wait">
          <RevealCard key={r.current} step={step} byId={byId} />
        </AnimatePresence>
      </div>
      <div className="flex justify-center gap-2">
        {r.steps.map((_, i) => (
          <span key={i} className={`h-2 w-10 rounded-full ${i <= r.current ? "bg-sun" : "bg-night-3"}`} />
        ))}
      </div>
    </div>
  );
}

function RevealCard({ step, byId }: { step: BluffRevealStep; byId: Map<string, PlayerView> }) {
  const choosers = step.choosers.map((id) => byId.get(id)).filter(Boolean) as PlayerView[];
  const authors = step.authors.map((id) => byId.get(id)).filter(Boolean) as PlayerView[];
  return (
    <motion.div
      initial={{ scale: 0.6, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      exit={{ scale: 0.8, opacity: 0, x: -200 }}
      transition={{ type: "spring", damping: 15 }}
      className="flex w-full max-w-4xl flex-col items-center gap-6 text-center"
    >
      <div className="w-full rounded-[2rem] bg-night-3 px-10 py-8 text-6xl font-black">
        {step.text}
      </div>

      <div className="flex min-h-20 items-center gap-4">
        {choosers.length > 0 ? (
          <>
            <span className="text-2xl text-cream/60">Обрали:</span>
            {choosers.map((p, i) => (
              <motion.div
                key={p.id}
                initial={{ y: -40, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                transition={{ delay: 0.4 + i * 0.2 }}
                className="flex flex-col items-center"
              >
                <Avatar avatar={p.avatar} size={64} />
                <span className="text-lg font-bold">{p.name}</span>
              </motion.div>
            ))}
          </>
        ) : (
          <span className="text-2xl text-cream/60">Ніхто не знайшов правду 🙈</span>
        )}
      </div>

      <motion.div
        initial={{ scale: 2, opacity: 0, rotate: -10 }}
        animate={{ scale: 1, opacity: 1, rotate: -3 }}
        transition={{ delay: 1.4, duration: 0.45, ease: "backOut" }}
      >
        {step.isTruth ? (
          <div className="rounded-3xl bg-mint px-10 py-4 text-5xl font-black text-night">✅ ПРАВДА!</div>
        ) : authors.length > 0 ? (
          <div className="rounded-3xl bg-buoy px-10 py-4 text-4xl font-black text-white">
            🤥 Це вигадали: {authors.map((a) => a.name).join(" і ")}! +{Object.values(step.points)[0]?.toLocaleString("uk")}
            {authors.length > 1 ? " кожному" : ""}
          </div>
        ) : (
          <div className="rounded-3xl bg-buoy px-10 py-4 text-4xl font-black text-white">😈 Це наша брехня!</div>
        )}
      </motion.div>
    </motion.div>
  );
}

function Scores({ g, players }: { g: BluffPublic; players: PlayerView[] }) {
  const list = [...players].sort((a, b) => b.score - a.score || a.joinedAt - b.joinedAt);
  return (
    <div className="flex flex-1 flex-col items-center gap-6">
      <h2 className="text-5xl font-black">Рахунок</h2>
      <div className="flex w-full max-w-3xl flex-col gap-3">
        {list.map((p, i) => (
          <motion.div
            key={p.id}
            layout
            initial={{ x: -60, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            transition={{ delay: i * 0.08 }}
            className="flex items-center gap-4 rounded-3xl bg-night-2/80 px-6 py-3"
          >
            <span className="w-8 text-3xl font-black text-cream/40">{i + 1}</span>
            <Avatar avatar={p.avatar} size={52} offline={!p.connected} />
            <span className="flex-1 truncate text-3xl font-bold">{p.name}</span>
            {g.gained[p.id] ? (
              <motion.span
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
                transition={{ delay: 0.6 + i * 0.08 }}
                className="text-2xl font-bold text-mint"
              >
                +{g.gained[p.id].toLocaleString("uk")}
              </motion.span>
            ) : null}
            <span className="w-32 text-right text-3xl font-black text-sun">{p.score.toLocaleString("uk")}</span>
          </motion.div>
        ))}
      </div>
    </div>
  );
}
