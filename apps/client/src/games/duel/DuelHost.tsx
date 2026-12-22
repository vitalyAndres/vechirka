import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { duelRule, type DuelMatchupView, type DuelPublic, type DuelShowdownStep } from "@vechirka/shared";
import { useGamePublic } from "../../lib/useGame";
import { useNarration } from "../../lib/speech";
import { duelLine } from "../narration";
import type { PlayerView } from "../../lib/types";
import { Avatar } from "../../components/Avatar";
import { Timer, TimerBar } from "../../components/Timer";
import { sfx } from "../../lib/sfx";
import { burst, celebrate } from "../../lib/confetti";
import { once } from "../../lib/once";
import { DUEL_VOTE_HINTS, DUEL_WRITE_HINTS, KNOCKOUT_LINES, TIE_LINES, WIN_LINES, pick } from "../../lib/quips";
import { FinalHost } from "../Final";
import { Chip, DoneRow, RotatingHint, Scores } from "../common";
import { OPTION_LETTERS, optionStyle } from "../options";
import type { HostGameProps } from "../types";

export const SIDE_COLORS = ["var(--color-sun)", "var(--color-pink)"] as const;
export const SIDE_LETTERS = ["А", "Б"] as const;
/** Затримка «печатки» результату дуелі, с */
export const RESULT_DELAY = 1.4;

export function DuelHost({ room, state, players }: HostGameProps) {
  const g = useGamePublic<DuelPublic>(state);
  useNarration(g ? duelLine(g, new Map(players.map((p) => [p.id, p]))) : null);
  if (!g) return null;
  const byId = new Map(players.map((p) => [p.id, p]));
  const actors = players.filter((p) => g.actors.includes(p.id));
  const showdown = g.phase.startsWith("showdown");

  return (
    <div className="flex flex-1 flex-col gap-5">
      {g.phase !== "intro" && g.phase !== "final" && g.phase !== "roundIntro" && (
        <div className="flex items-center gap-3">
          <Chip>{showdown ? "🏆 Фінальна битва" : `Раунд ${g.round}/${g.totalRounds}`}</Chip>
          {g.matchup && (
            <Chip>
              Дуель {g.matchup.index}/{g.matchup.total}
            </Chip>
          )}
          {g.multiplier > 1 && <Chip className="-rotate-3 bg-buoy text-white">🔥 Очки ×{g.multiplier}</Chip>}
        </div>
      )}

      <AnimatePresence mode="wait">
        <motion.div
          key={g.phase === "showdownReveal" ? "sdr" : g.matchup ? `m-${g.round}-${g.matchup.index}` : `${g.phase}-${g.round}`}
          initial={{ opacity: 0, y: 40, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -40, scale: 0.97 }}
          transition={{ duration: 0.3 }}
          className="flex flex-1 flex-col"
        >
          {g.phase === "intro" && <Intro g={g} />}
          {g.phase === "roundIntro" && <RoundIntro g={g} />}
          {g.phase === "write" && <Write g={g} actors={actors} />}
          {(g.phase === "vote" || g.phase === "result") && g.matchup && <Matchup g={g} m={g.matchup} byId={byId} actors={actors} />}
          {g.phase === "scores" && (
            <Scores
              gained={g.gained}
              players={players}
              title={g.round === g.totalRounds ? "Підсумок фіналу 📊" : `Рахунок після раунду ${g.round} 📊`}
            />
          )}
          {g.phase === "showdownWrite" && <ShowdownWrite g={g} actors={actors} />}
          {g.phase === "showdownVote" && <ShowdownVote g={g} actors={actors} />}
          {g.phase === "showdownReveal" && <ShowdownReveal g={g} byId={byId} />}
          {g.phase === "final" && <FinalHost players={players} room={room} awards={g.awards} />}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

// ---------- Вступ ----------

function Intro({ g }: { g: DuelPublic }) {
  useEffect(() => once(`duel-intro-${g.serverNow}`, sfx.gong), [g.serverNow]);
  const rules = [
    ["📱", "Кожен отримує на телефон два питання", "var(--color-sun)", -3],
    ["🥊", "На кожне питання відповідають двоє — це дуель", "var(--color-pink)", 2],
    ["🗳️", "Решта голосує за смішнішу відповідь", "var(--color-mint)", -1.5],
  ] as const;
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-10 text-center">
      <motion.div initial={{ scale: 0, rotate: -20 }} animate={{ scale: 1, rotate: -3 }} transition={{ type: "spring", damping: 9 }}>
        <div className="animate-wiggle inline-block text-8xl">🎤</div>
        <h1 className="font-display text-outline mt-2 text-8xl font-black text-pink">Хто смішніше?</h1>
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
        <span className="sticker-sm rotate-2 bg-cream px-4 py-2 text-ink">🥊 до 1000 за дуель</span>
        <span className="sticker-sm -rotate-2 bg-buoy px-4 py-2 text-white">💥 +250 за розгром</span>
        <span className="sticker-sm rotate-1 bg-grape px-4 py-2 text-cream">⚔️ У фіналі — усі проти всіх</span>
      </div>
      <div className="w-full max-w-xl">
        <TimerBar timer={g.timer} serverNow={g.serverNow} />
      </div>
    </div>
  );
}

function RoundIntro({ g }: { g: DuelPublic }) {
  const last = g.round === g.totalRounds;
  useEffect(() => once(`duel-round-${g.round}-${g.serverNow}`, sfx.gong), [g.round, g.serverNow]);
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-8 text-center">
      <motion.h1
        initial={{ scale: 4, rotate: 10, opacity: 0 }}
        animate={{ scale: 1, rotate: -2, opacity: 1 }}
        transition={{ type: "spring", damping: 10 }}
        className="font-display text-outline text-9xl font-black"
      >
        {last ? "Фінальна битва!" : `Раунд ${g.round}`}
      </motion.h1>
      <motion.div
        initial={{ scale: 0, rotate: -30 }}
        animate={{ scale: 1, rotate: -6 }}
        transition={{ delay: 0.5, duration: 0.45, ease: "backOut" }}
        className="sticker font-display bg-buoy px-10 py-4 text-6xl font-black text-white"
      >
        {last ? "Усі проти всіх ⚔️" : `Очки ×${g.multiplier} 🔥`}
      </motion.div>
      <p className="text-2xl text-cream/70">
        {last ? "Одне питання для всіх. Кожен голос — +600, переможцю ще +1000!" : "Нові суперники — і в кожної дуелі своя умова!"}
      </p>
    </div>
  );
}

// ---------- Дуелі ----------

function Write({ g, actors }: { g: DuelPublic; actors: PlayerView[] }) {
  return (
    <div className="flex flex-1 flex-col gap-8">
      <div className="flex items-start gap-8">
        <motion.div
          initial={{ rotate: -4, scale: 0.9 }}
          animate={{ rotate: -1, scale: 1 }}
          className="sticker flex flex-1 items-center gap-6 bg-cream px-8 py-8 text-ink"
        >
          <span className="animate-wiggle text-8xl">📱</span>
          <div>
            <div className="font-display text-5xl font-black">Відповідайте на телефонах!</div>
            <div className="mt-2 text-2xl font-bold opacity-70">{g.round >= 2 ? "Цього разу — з умовами. Телефон не прийме відповідь, що їх порушує 🚨" : "Кожен має два питання — і суперника на кожне 🤫"}</div>
          </div>
        </motion.div>
        <Timer timer={g.timer} serverNow={g.serverNow} size={140} sound />
      </div>
      <RotatingHint lines={DUEL_WRITE_HINTS} />
      <DoneRow done={g.done} players={actors} label="Хто вже готовий:" />
    </div>
  );
}

function PromptCard({ text, timer, serverNow, small, rule }: { text: string; timer?: DuelPublic["timer"]; serverNow: number; small?: boolean; rule?: string | null }) {
  const r = duelRule(rule);
  return (
    <div className="flex items-start gap-8">
      <motion.div initial={{ rotate: -4, scale: 0.9 }} animate={{ rotate: -0.8, scale: 1 }} className="sticker relative flex-1 bg-cream px-8 py-7 text-ink">
        <div className={`font-display font-black ${small ? "text-3xl" : "text-5xl"}`}>{text}</div>
        {r && (
          <motion.div
            initial={{ scale: 0, rotate: 20 }}
            animate={{ scale: 1, rotate: 2 }}
            transition={{ delay: 0.4, type: "spring", damping: 9 }}
            className="sticker-sm font-display absolute right-6 -bottom-5 bg-pink px-4 py-1 text-2xl font-black"
          >
            {r.emoji} {r.title}
          </motion.div>
        )}
      </motion.div>
      {timer && <Timer timer={timer} serverNow={serverNow} size={small ? 110 : 140} sound />}
    </div>
  );
}

function Matchup({ g, m, byId, actors }: { g: DuelPublic; m: DuelMatchupView; byId: Map<string, PlayerView>; actors: PlayerView[] }) {
  const r = m.result;
  const key = `${g.round}-${m.index}`;
  const [line] = useState(() => ({ ko: pick(KNOCKOUT_LINES), tie: pick(TIE_LINES), win: pick(WIN_LINES) }));

  useEffect(() => {
    if (g.phase === "vote") once(`duel-vote-${key}`, sfx.whoosh);
  }, [g.phase, key]);

  useEffect(() => {
    if (!r) return;
    let t: ReturnType<typeof setTimeout> | undefined;
    once(`duel-result-${key}`, () => {
      sfx.drumroll(RESULT_DELAY - 0.15);
      t = setTimeout(() => {
        if (r.winner === null) sfx.boing();
        else sfx.ding();
        if (r.knockout) burst({ y: 0.5, power: 1.3 });
      }, RESULT_DELAY * 1000);
    });
    return () => clearTimeout(t);
  }, [r, key]);

  let verdict: { text: string; bg: string; fg: string } | null = null;
  if (r) {
    const totalVotes = r.votes[0].length + r.votes[1].length;
    if (r.forfeit) verdict = { text: "🤐 Технічна перемога", bg: "var(--color-sky)", fg: "var(--color-ink)" };
    else if (totalVotes === 0) verdict = { text: "🦗 Ніхто не проголосував", bg: "var(--color-night-3)", fg: "var(--color-cream)" };
    else if (r.knockout) verdict = { text: `💥 ${line.ko}`, bg: "var(--color-buoy)", fg: "white" };
    else if (r.winner === null) verdict = { text: `🤝 ${line.tie}`, bg: "var(--color-sky)", fg: "var(--color-ink)" };
    else verdict = { text: `🎉 ${line.win}`, bg: "var(--color-mint)", fg: "var(--color-ink)" };
  }

  return (
    <div className="flex flex-1 flex-col gap-6">
      <PromptCard text={m.prompt} timer={g.phase === "vote" ? g.timer : null} serverNow={g.serverNow} small={!!r} rule={m.rule} />
      <div className="relative grid grid-cols-2 items-start gap-16 pt-4">
        {([0, 1] as const).map((side) => (
          <AnswerCard key={side} side={side} text={m.answers[side]} result={r} byId={byId} />
        ))}
        <motion.div
          initial={{ scale: 0, rotate: -40 }}
          animate={{ scale: 1, rotate: -8 }}
          transition={{ delay: 0.5, type: "spring", damping: 8 }}
          className="sticker font-display absolute top-16 left-1/2 z-10 -translate-x-1/2 bg-ink px-4 py-2 text-4xl font-black text-sun"
        >
          VS
        </motion.div>
      </div>
      {verdict && (
        <div className="flex justify-center">
          <motion.div
            initial={{ scale: 3, opacity: 0, rotate: 0 }}
            animate={{ scale: 1, opacity: 1, rotate: -3 }}
            transition={{ delay: RESULT_DELAY, duration: 0.25, ease: "easeIn" }}
            className="sticker font-display px-8 py-3 text-4xl font-black whitespace-nowrap"
            style={{ background: verdict.bg, color: verdict.fg }}
          >
            {verdict.text}
          </motion.div>
        </div>
      )}
      {g.phase === "vote" && (
        <div className="mt-auto flex items-end justify-between gap-6">
          <DoneRow done={g.done} players={actors} label="Голосують:" />
          <RotatingHint lines={DUEL_VOTE_HINTS} />
        </div>
      )}
    </div>
  );
}

function AnswerCard({
  side,
  text,
  result: r,
  byId,
}: {
  side: 0 | 1;
  text: string | null;
  result: DuelMatchupView["result"];
  byId: Map<string, PlayerView>;
}) {
  const author = r ? byId.get(r.authors[side]) : undefined;
  const voters = r ? (r.votes[side].map((id) => byId.get(id)).filter(Boolean) as PlayerView[]) : [];
  const won = r?.winner === side;
  const lost = !!r && r.winner !== null && !won;
  const points = r?.points[side] ?? 0;
  const tilt = side === 0 ? -1.5 : 1.5;

  return (
    <motion.div
      initial={{ x: side === 0 ? -300 : 300, opacity: 0, rotate: side === 0 ? -12 : 12 }}
      animate={{ x: 0, opacity: lost ? 0.55 : 1, rotate: won ? tilt * 2 : tilt, scale: won ? 1.05 : lost ? 0.94 : 1 }}
      transition={{
        x: { type: "spring", damping: 14, delay: side * 0.25 },
        opacity: { delay: lost ? RESULT_DELAY : side * 0.25 },
        scale: { delay: RESULT_DELAY, type: "spring", damping: 10 },
        rotate: { delay: r ? RESULT_DELAY : side * 0.25 },
      }}
      className="flex flex-col items-center gap-4"
    >
      <div className="relative w-full">
        {won && (
          <motion.span
            initial={{ y: -40, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ delay: RESULT_DELAY + 0.1 }}
            className="absolute -top-12 left-1/2 z-10 -translate-x-1/2 text-6xl"
          >
            👑
          </motion.span>
        )}
        <div
          className="sticker font-display flex min-h-44 w-full items-center justify-center px-8 py-8 text-center text-5xl leading-tight font-black"
          style={text ? { background: SIDE_COLORS[side], color: "var(--color-ink)" } : { background: "var(--color-night-3)", color: "var(--color-cream)" }}
        >
          {text ?? "🤐 Без відповіді"}
        </div>
        <span className="sticker-sm font-display absolute -top-4 -left-4 flex h-12 w-12 items-center justify-center bg-cream text-2xl font-black text-ink">
          {SIDE_LETTERS[side]}
        </span>
      </div>

      {r && (
        <>
          <div className="flex min-h-20 flex-wrap justify-center gap-2">
            {voters.map((p, i) => (
              <motion.div
                key={p.id}
                initial={{ y: -50, opacity: 0, rotate: -30 }}
                animate={{ y: 0, opacity: 1, rotate: 0 }}
                transition={{ delay: 0.3 + i * 0.15, type: "spring", damping: 10 }}
                className="flex flex-col items-center"
              >
                <span className="relative">
                  <Avatar avatar={p.avatar} size={56} />
                  {r.supers.includes(p.id) && (
                    <motion.span initial={{ scale: 0 }} animate={{ scale: 1, rotate: [0, 20, -10, 0] }} transition={{ delay: 0.8 }} className="absolute -top-3 -right-3 text-3xl">
                      ⭐
                    </motion.span>
                  )}
                </span>
                <span className="max-w-20 truncate text-sm font-bold">{p.name}</span>
              </motion.div>
            ))}
            {!r.forfeit && voters.length === 0 && <span className="self-center text-xl font-bold text-cream/40">жодного голосу</span>}
          </div>
          {author && (
            <motion.div
              initial={{ y: 30, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{ delay: RESULT_DELAY + 0.3, duration: 0.4, ease: "backOut" }}
              className="sticker flex items-center gap-3 bg-night-2 px-5 py-2"
            >
              <Avatar avatar={author.avatar} size={48} />
              <span className="font-display text-2xl font-black">{author.name}</span>
              {points > 0 && <span className="font-display text-2xl font-black text-sun">+{points.toLocaleString("uk")}</span>}
            </motion.div>
          )}
        </>
      )}
    </motion.div>
  );
}

// ---------- Фінальна битва ----------

function ShowdownWrite({ g, actors }: { g: DuelPublic; actors: PlayerView[] }) {
  return (
    <div className="flex flex-1 flex-col gap-8">
      <PromptCard text={g.showdown?.prompt ?? ""} timer={g.timer} serverNow={g.serverNow} />
      <div className="flex items-center gap-4">
        <span className="sticker-sm font-display -rotate-2 bg-pink px-4 py-2 text-xl font-black text-ink">⚔️ Усі відповідають на одне питання!</span>
        <RotatingHint lines={DUEL_WRITE_HINTS} />
      </div>
      <DoneRow done={g.done} players={actors} label="Хто вже готовий:" />
    </div>
  );
}

function ShowdownVote({ g, actors }: { g: DuelPublic; actors: PlayerView[] }) {
  useEffect(() => once(`sd-vote-${g.timer?.endsAt}`, sfx.whoosh), [g.timer?.endsAt]);
  const options = g.showdown?.options ?? [];
  return (
    <div className="flex flex-1 flex-col gap-6">
      <PromptCard text={g.showdown?.prompt ?? ""} timer={g.timer} serverNow={g.serverNow} small />
      <div className="grid grid-cols-2 gap-5">
        {options.map((o, i) => {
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
      <DoneRow done={g.done} players={actors} label="Голосують:" />
    </div>
  );
}

function ShowdownReveal({ g, byId }: { g: DuelPublic; byId: Map<string, PlayerView> }) {
  const sd = g.showdown!;
  const r = sd.reveal!;
  const step = r.steps[r.current];
  const index = sd.options.findIndex((o) => o.id === step.optionId);
  return (
    <div className="flex flex-1 flex-col gap-6">
      <PromptCard text={sd.prompt} serverNow={g.serverNow} small />
      <div className="flex flex-1 items-center justify-center">
        <AnimatePresence mode="wait">
          <ShowdownCard key={r.current} step={step} index={index} byId={byId} soundKey={`${r.current}-${g.timer?.endsAt}`} />
        </AnimatePresence>
      </div>
      <div className="flex justify-center gap-2">
        {r.steps.map((s, i) => (
          <span
            key={i}
            className={`h-3 w-12 rounded-full border-2 border-ink ${i < r.current ? "bg-cream/60" : i === r.current ? "bg-sun" : "bg-night-3"}`}
            title={s.winner ? "переможець" : ""}
          />
        ))}
      </div>
    </div>
  );
}

function ShowdownCard({ step, index, byId, soundKey }: { step: DuelShowdownStep; index: number; byId: Map<string, PlayerView>; soundKey: string }) {
  const author = byId.get(step.author);
  const voters = step.voters.map((id) => byId.get(id)).filter(Boolean) as PlayerView[];
  const st = optionStyle(Math.max(0, index));

  useEffect(() => {
    let t: ReturnType<typeof setTimeout> | undefined;
    once(`sd-step-${soundKey}`, () => {
      if (step.winner) {
        sfx.drumroll(1.35);
        t = setTimeout(() => {
          sfx.fanfare();
          celebrate(1800);
        }, 1500);
      } else if (voters.length) sfx.ding();
      else sfx.pop();
    });
    return () => clearTimeout(t);
  }, [soundKey, step.winner, voters.length]);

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
        {step.winner && (
          <motion.div
            initial={{ scale: 3, opacity: 0 }}
            animate={{ scale: 1, opacity: 1, rotate: -8 }}
            transition={{ delay: 1.5, duration: 0.25, ease: "easeIn" }}
            className="sticker font-display absolute -top-8 -right-6 bg-sun px-6 py-2 text-4xl font-black text-ink"
          >
            🏆 Переможець!
          </motion.div>
        )}
      </div>
      <div className="flex min-h-24 items-center gap-4">
        {voters.length > 0 ? (
          <>
            <span className="font-display text-2xl font-black text-cream/60">Голоси:</span>
            {voters.map((p, i) => (
              <motion.div
                key={p.id}
                initial={{ y: -60, opacity: 0, rotate: -30 }}
                animate={{ y: 0, opacity: 1, rotate: 0 }}
                transition={{ delay: 0.3 + i * 0.15, type: "spring", damping: 10 }}
                className="flex flex-col items-center"
              >
                <Avatar avatar={p.avatar} size={64} />
                <span className="mt-1 text-lg font-black">{p.name}</span>
              </motion.div>
            ))}
          </>
        ) : (
          <span className="text-2xl font-bold text-cream/50">Жодного голосу… але ми цінуємо старання 🫶</span>
        )}
      </div>
      {author && (
        <motion.div
          initial={{ y: 30, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ delay: step.winner ? 1.8 : 0.6, duration: 0.4, ease: "backOut" }}
          className={`sticker flex -rotate-2 items-center gap-4 px-8 py-3 ${step.winner ? "bg-buoy text-white" : "bg-night-2"}`}
        >
          <Avatar avatar={author.avatar} size={52} />
          <span className="font-display text-3xl font-black">
            {author.name}
            {step.points > 0 && <span className="ml-3 text-sun">+{step.points.toLocaleString("uk")}</span>}
          </span>
        </motion.div>
      )}
    </motion.div>
  );
}
