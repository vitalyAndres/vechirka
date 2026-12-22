import { useEffect, useState, type FormEvent } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { DUEL_ANSWER_MAX, duelRule, GameMsg, type DuelPrivate, type DuelPrompt, type DuelPublic } from "@vechirka/shared";
import type { Room } from "@colyseus/sdk";
import { useGamePublic } from "../../lib/useGame";
import type { PlayerView } from "../../lib/types";
import { Timer } from "../../components/Timer";
import { ReactionBar } from "../../components/Reactions";
import { buzz } from "../../lib/sfx";
import { once } from "../../lib/once";
import { FinalPlayer } from "../Final";
import { MiniScores, Watch } from "../common";
import { OPTION_LETTERS, optionStyle } from "../options";
import type { PlayerGameProps } from "../types";
import { RESULT_DELAY, SIDE_COLORS, SIDE_LETTERS } from "./DuelHost";

type Send = (action: object) => void;

export function DuelPlayer({ room, state, players, me, priv }: PlayerGameProps<DuelPrivate>) {
  const g = useGamePublic<DuelPublic>(state);
  if (!g) return null;
  const send: Send = (action) => room.send(GameMsg.Action, action);

  switch (g.phase) {
    case "write":
    case "showdownWrite":
      if (!g.actors.includes(me.id) || !priv?.prompts.length)
        return <Watch room={room} emoji="⏳" title="Зачекай трохи" text="Інші відповідають на питання" />;
      return <Write g={g} prompts={priv.prompts} error={priv.error} send={send} />;
    case "vote":
      if (!g.matchup?.voters.includes(me.id))
        return <Watch room={room} emoji="🥊" title="Це твоя дуель!" text="Інші вирішують, хто смішніше. Тримай кулачки 🤞" />;
      return <Vote g={g} priv={priv} send={send} />;
    case "result":
      return <MatchupResult g={g} me={me} myVote={priv?.myVote ?? null} room={room} />;
    case "showdownVote":
      if (!g.actors.includes(me.id)) return <Watch room={room} emoji="🗳️" title="Голосують інші" />;
      return <ShowdownVote g={g} priv={priv} send={send} />;
    case "showdownReveal":
      return <ShowdownResult g={g} me={me} room={room} />;
    case "scores":
      return (
        <Watch room={room} emoji="📊" title="Рахунок">
          <MiniScores players={players} />
        </Watch>
      );
    case "final":
      return <FinalPlayer players={players} me={me} room={room} awards={g.awards} />;
    case "roundIntro":
      return g.round === g.totalRounds ? (
        <Watch room={room} emoji="⚔️" title="Фінальна битва!" text="Одне питання для всіх. Кожен голос — +600!" />
      ) : (
        <Watch room={room} emoji="🔥" title={`Раунд ${g.round}`} text={`Очки ×${g.multiplier}. Нові суперники!`} />
      );
    default:
      return <Watch room={room} emoji="📺" title="Дивись на екран" text="Зараз пояснимо правила — і почнемо!" />;
  }
}

function PhonePrompt({ g, text, label, rule }: { g: DuelPublic; text: string; label: string; rule?: string | null }) {
  const r = duelRule(rule);
  return (
    <div className="flex items-start gap-3">
      <div className="sticker relative flex-1 -rotate-[0.6deg] bg-cream px-4 pt-5 pb-4 text-ink">
        <span className="sticker-sm font-display absolute -top-3 left-3 -rotate-2 bg-grape px-2 text-xs font-black text-cream">{label}</span>
        <div className="text-lg font-bold">{text}</div>
        {r && (
          <div className="sticker-sm mt-2 inline-block rotate-1 bg-pink px-2 py-0.5 text-sm font-black" data-testid="duel-rule">
            {r.emoji} {r.title}
          </div>
        )}
      </div>
      <Timer timer={g.timer} serverNow={g.serverNow} size={60} />
    </div>
  );
}

// ---------- Відповіді ----------

function Write({ g, prompts, error, send }: { g: DuelPublic; prompts: DuelPrompt[]; error: string | null; send: Send }) {
  const [editId, setEditId] = useState<string | null>(null);
  const [text, setText] = useState("");
  const firstOpen = prompts.find((p) => !p.answer);
  const current = prompts.find((p) => p.id === editId) ?? firstOpen ?? null;
  const index = current ? prompts.indexOf(current) : -1;
  const answered = prompts.filter((p) => p.answer).length;

  // Після надсилання переходимо до наступного питання
  useEffect(() => {
    setText(current?.id === editId ? (current?.answer ?? "") : "");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current?.id]);
  useEffect(() => {
    if (answered > 0) buzz([20, 40, 20]);
  }, [answered]);
  useEffect(() => {
    if (error) buzz([60, 40, 60]);
  }, [error]);

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!current || !text.trim()) return;
    send({ type: "answer", promptId: current.id, text });
    setEditId(null);
  }

  const showdown = g.phase === "showdownWrite";

  return (
    <div className="flex flex-1 flex-col gap-5">
      {prompts.length > 1 && (
        <div className="flex items-center justify-center gap-2">
          {prompts.map((p, i) => (
            <span
              key={p.id}
              className={`sticker-sm font-display flex h-8 w-8 items-center justify-center text-sm font-black text-ink ${
                p.answer ? "bg-mint" : i === index ? "bg-sun" : "bg-cream/40"
              }`}
            >
              {p.answer ? "✔" : i + 1}
            </span>
          ))}
        </div>
      )}
      <AnimatePresence mode="wait">
        {current ? (
          <motion.form
            key={current.id}
            onSubmit={submit}
            className="flex flex-col gap-3"
            initial={{ x: 60, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: -60, opacity: 0 }}
          >
            <PhonePrompt
              g={g}
              text={current.text}
              label={showdown ? "Фінальна битва" : `Питання ${index + 1} з ${prompts.length}`}
              rule={current.rule}
            />
            <div className="relative">
              <input
                data-alb="text"
                className="input pr-14"
                autoFocus
                autoComplete="off"
                enterKeyHint="send"
                placeholder="Твоя смішна відповідь…"
                maxLength={DUEL_ANSWER_MAX}
                value={text}
                onChange={(e) => setText(e.target.value)}
              />
              <span className="absolute top-1/2 right-4 -translate-y-1/2 text-sm font-bold text-ink/40">{DUEL_ANSWER_MAX - text.length}</span>
            </div>
            {error && (
              <motion.div key={error} animate={{ x: [12, -10, 6, 0] }} className="sticker-sm bg-buoy px-4 py-3 font-bold text-white">
                {error}
              </motion.div>
            )}
            <button className="btn-primary font-display w-full text-xl" disabled={!text.trim()}>
              {index < prompts.length - 1 && !prompts[index + 1].answer ? "Далі 👉" : "Надіслати 🎤"}
            </button>
            <p className="text-center text-sm text-cream/50">
              {showdown ? "Усі відповідають на це питання. Вигадай найкраще!" : "На це ж питання відповідає твій суперник 👀"}
            </p>
          </motion.form>
        ) : (
          <motion.div
            key="done"
            initial={{ scale: 0.5, rotate: -10, opacity: 0 }}
            animate={{ scale: 1, rotate: 1, opacity: 1 }}
            className="card flex flex-col items-center gap-3 text-center"
          >
            <div className="animate-wiggle text-5xl">😎</div>
            <div className="font-display text-2xl font-black">Готово!</div>
            <div className="flex w-full flex-col gap-2">
              {prompts.map((p) => (
                <div key={p.id} className="flex items-center gap-2 rounded-xl bg-night-3/60 p-2 text-left">
                  <div className="flex-1">
                    <div className="text-xs font-bold text-cream/60">{p.text}</div>
                    <div className="font-display font-black text-sun">{p.answer}</div>
                  </div>
                  <button type="button" className="btn-ghost px-2 text-sm" onClick={() => setEditId(p.id)} aria-label="Змінити">
                    ✏️
                  </button>
                </div>
              ))}
            </div>
            <p className="text-cream/60">Чекаємо на інших…</p>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// ---------- Голосування в дуелі ----------

function Vote({ g, priv, send }: { g: DuelPublic; priv: DuelPrivate | null; send: Send }) {
  const m = g.matchup!;
  const chosen = priv?.myVote ?? null;
  const [boost, setBoost] = useState(false);
  const canBoost = !chosen && !!priv?.superLeft;
  const boosted = chosen ? !!priv?.superVote : canBoost && boost;
  return (
    <div className="flex flex-1 flex-col gap-4">
      <PhonePrompt g={g} text={m.prompt} label="Що смішніше?" rule={m.rule} />
      <div className="flex flex-col gap-3">
        {([0, 1] as const).map((side) => {
          const picked = chosen === String(side);
          return (
            <motion.button
              key={side}
              data-alb={`opt-${side}`}
              initial={{ x: side ? 60 : -60, opacity: 0 }}
              animate={{ x: 0, opacity: 1, scale: picked ? 1.04 : 1, rotate: picked ? -1.5 : 0 }}
              transition={{ delay: side * 0.08 }}
              disabled={!!chosen}
              onClick={() => {
                buzz(35);
                send({ type: "vote", choice: String(side), super: boosted });
              }}
              className={`sticker flex min-h-24 items-center gap-3 px-4 py-4 text-left text-xl font-black text-ink transition active:scale-95 ${
                chosen && !picked ? "opacity-35 grayscale" : ""
              }`}
              style={{ background: SIDE_COLORS[side] }}
            >
              <span className="font-display flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border-[2.5px] border-ink bg-cream text-lg">
                {picked ? (boosted ? "⭐" : "✔") : SIDE_LETTERS[side]}
              </span>
              <span className="flex-1">{m.answers[side]}</span>
            </motion.button>
          );
        })}
      </div>
      {canBoost && (
        <button
          type="button"
          role="switch"
          aria-checked={boost}
          data-testid="duel-super"
          onClick={() => {
            buzz(20);
            setBoost((x) => !x);
          }}
          className={`sticker-sm flex items-center justify-center gap-2 px-4 py-3 font-black transition active:scale-95 ${boost ? "bg-sun text-ink" : "bg-night-2"}`}
        >
          ⭐ {boost ? "Суперголос увімкнено: рахується за два" : "Суперголос ×2 — один на всю гру"}
        </button>
      )}
      {chosen && <p className="text-center font-bold text-cream/60">{boosted ? "Суперголос зараховано за два! ⭐" : "Голос зараховано! Дивись на екран 📺"}</p>}
    </div>
  );
}

/** Результат дуелі на телефоні (з затримкою, щоб не випереджати ТВ) */
function MatchupResult({ g, me, myVote, room }: { g: DuelPublic; me: PlayerView; myVote: string | null; room: Room }) {
  const r = g.matchup?.result;
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setShown(true), RESULT_DELAY * 1000);
    return () => clearTimeout(t);
  }, []);

  const mySide = r ? r.authors.indexOf(me.id) : -1;
  useEffect(() => {
    if (!shown || !r || mySide < 0) return;
    once(`duel-phone-${g.round}-${g.matchup?.index}`, () => buzz(r.winner === mySide ? [40, 50, 40, 50, 120] : 120));
  }, [shown, r, mySide, g.round, g.matchup?.index]);

  if (!r || !shown)
    return (
      <Watch room={room} emoji="🥁" title="Рахуємо голоси…" text="Дивись на великий екран!" />
    );

  let card: { emoji: string; title: string; text: string; color: string };
  if (mySide >= 0) {
    const pts = r.points[mySide];
    const votes = r.votes[mySide].length;
    if (r.forfeit)
      card =
        pts > 0
          ? { emoji: "😅", title: `+${pts.toLocaleString("uk")}`, text: "Технічна перемога: суперник не відповів", color: "var(--color-sky)" }
          : { emoji: "🤐", title: "0 балів", text: "Без відповіді — без очок. Наступного разу пиши хоч щось!", color: "var(--color-pink)" };
    else if (r.winner === mySide)
      card = { emoji: r.knockout ? "💥" : "😎", title: `+${pts.toLocaleString("uk")}`, text: r.knockout ? "Розгром! Усі голоси твої" : `Перемога! Голосів: ${votes}`, color: "var(--color-mint)" };
    else if (r.winner === null)
      card = { emoji: "🤝", title: pts ? `+${pts.toLocaleString("uk")}` : "0 балів", text: pts ? "Нічия — очки навпіл" : "Ніхто не проголосував", color: "var(--color-sky)" };
    else
      card = { emoji: "🙈", title: pts ? `+${pts.toLocaleString("uk")}` : "0 балів", text: pts ? `Поразка, але голосів: ${votes}` : "Цього разу зал вирішив інакше", color: "var(--color-pink)" };
  } else if (myVote === null) {
    card = { emoji: "🤷", title: "Без твого голосу", text: "Наступного разу встигни проголосувати!", color: "var(--surface-chip, var(--color-cream))" };
  } else if (r.winner === null) {
    card = { emoji: "🤝", title: "Нічия!", text: "Зал розколовся навпіл", color: "var(--color-sky)" };
  } else if (String(r.winner) === myVote) {
    card = { emoji: "🎯", title: "Твій фаворит переміг!", text: "У тебе чудове почуття гумору", color: "var(--color-mint)" };
  } else {
    card = { emoji: "🤔", title: "Зал вирішив інакше", text: "Але твій смак — твоя справа 😉", color: "var(--color-pink)" };
  }

  return (
    <div className="flex flex-1 flex-col gap-4">
      <div className="flex flex-1 flex-col items-center justify-center">
        <motion.div
          initial={{ scale: 0.4, rotate: -12, opacity: 0 }}
          animate={{ scale: 1, rotate: -1.5, opacity: 1 }}
          transition={{ type: "spring", damping: 10 }}
          className="sticker w-full px-5 py-6 text-center text-ink"
          style={{ background: card.color }}
        >
          <div className="text-6xl">{card.emoji}</div>
          <div className="font-display mt-1 text-3xl font-black">{card.title}</div>
          <p className="mt-2 font-bold">{card.text}</p>
        </motion.div>
      </div>
      <ReactionBar room={room} />
    </div>
  );
}

// ---------- Фінальна битва ----------

function ShowdownVote({ g, priv, send }: { g: DuelPublic; priv: DuelPrivate | null; send: Send }) {
  const sd = g.showdown!;
  const chosen = priv?.myVote ?? null;
  return (
    <div className="flex flex-1 flex-col gap-4">
      <PhonePrompt g={g} text={sd.prompt} label="Найсмішніше?" />
      <div className="flex flex-col gap-3">
        {sd.options.map((o, i) => {
          const mine = o.id === priv?.myOptionId;
          const picked = o.id === chosen;
          const st = optionStyle(i);
          return (
            <motion.button
              key={o.id}
              data-alb={`opt-${i}`}
              initial={{ x: i % 2 ? 60 : -60, opacity: 0 }}
              animate={{ x: 0, opacity: 1, scale: picked ? 1.04 : 1, rotate: picked ? -1.5 : 0 }}
              transition={{ delay: i * 0.06 }}
              disabled={mine || !!chosen}
              onClick={() => {
                buzz(35);
                send({ type: "vote", choice: o.id });
              }}
              className={`sticker-sm flex items-center gap-3 px-3 py-3 text-left text-lg font-black transition active:scale-95 ${
                mine || (chosen && !picked) ? "opacity-35 grayscale" : ""
              }`}
              style={{ background: st.bg, color: st.fg }}
            >
              <span className="font-display flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border-[2.5px] border-ink bg-cream text-lg text-ink">
                {picked ? "✔" : OPTION_LETTERS[i]}
              </span>
              <span className="flex-1">{o.text}</span>
              {mine && <span className="rounded-full bg-ink/20 px-2 text-xs">твоя</span>}
            </motion.button>
          );
        })}
      </div>
      {chosen && <p className="text-center font-bold text-cream/60">Голос зараховано! 🤞</p>}
    </div>
  );
}

function ShowdownResult({ g, me, room }: { g: DuelPublic; me: PlayerView; room: Room }) {
  const r = g.showdown?.reveal;
  const myIndex = r ? r.steps.findIndex((s) => s.author === me.id) : -1;
  const revealed = r && myIndex >= 0 && r.current >= myIndex;
  const step = revealed ? r.steps[myIndex] : null;

  useEffect(() => {
    if (step) once(`sd-phone-${me.id}-${myIndex}`, () => buzz(step.winner ? [80, 60, 80, 60, 200] : 60));
  }, [step, me.id, myIndex]);

  if (!step)
    return <Watch room={room} emoji="🥁" title="Рахуємо голоси…" text={myIndex < 0 ? "Дивись на великий екран!" : "Твоя відповідь ще попереду 👀"} />;

  return (
    <Watch room={room} emoji={step.winner ? "🏆" : step.voters.length ? "😎" : "🫶"} title={step.points ? `+${step.points.toLocaleString("uk")}` : "0 балів"}>
      <p className="text-lg font-bold text-cream/70">
        {step.winner ? "Перемога у фінальній битві! 🎉" : step.voters.length ? `Голосів: ${step.voters.length}` : "Жодного голосу, але ми цінуємо старання"}
      </p>
    </Watch>
  );
}
