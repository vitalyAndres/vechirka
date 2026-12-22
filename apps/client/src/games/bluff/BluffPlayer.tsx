import { useEffect, useState, type FormEvent } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { BLUFF_LIE_MAX, BLUFF_SURE_FINE, GameMsg, type BluffPrivate, type BluffPublic } from "@vechirka/shared";
import type { Room } from "@colyseus/sdk";
import { useGamePublic } from "../../lib/useGame";
import type { PlayerView } from "../../lib/types";
import { Timer } from "../../components/Timer";
import { QuestionText } from "../../components/Question";
import { ReactionBar } from "../../components/Reactions";
import { buzz } from "../../lib/sfx";
import { once } from "../../lib/once";
import { FinalPlayer } from "../Final";
import { MiniScores, Watch } from "../common";
import { OPTION_LETTERS, optionStyle } from "../options";
import type { PlayerGameProps } from "../types";

export function BluffPlayer({ room, state, players, me, priv }: PlayerGameProps<BluffPrivate>) {
  const g = useGamePublic<BluffPublic>(state);
  if (!g) return null;
  const send = (action: object) => room.send(GameMsg.Action, action);

  switch (g.phase) {
    case "write":
      return <Write g={g} priv={priv} send={send} />;
    case "choose":
      return <Choose g={g} priv={priv} send={send} />;
    case "final":
      return <FinalPlayer players={players} me={me} room={room} awards={g.awards} />;
    case "reveal":
    case "scores":
      return <Result g={g} priv={priv} players={players} room={room} />;
    case "roundIntro":
      return (
        <Watch room={room} emoji="🔥" title={g.round === g.totalRounds ? "Фінальне питання!" : `Раунд ${g.round}`} text={`Очки ×${g.multiplier}. Ставки ростуть!`} />
      );
    default:
      return <Watch room={room} emoji="📺" title="Дивись на екран" text="Зараз пояснимо правила — і почнемо!" />;
  }
}

type Send = (action: object) => void;

function PhoneQuestion({ g, label }: { g: BluffPublic; label: string }) {
  return (
    <div className="flex items-start gap-3">
      <div className="sticker relative flex-1 -rotate-[0.6deg] bg-cream px-4 pt-5 pb-4 text-ink">
        <span className="sticker-sm font-display absolute -top-3 left-3 -rotate-2 bg-grape px-2 text-xs font-black text-cream">{label}</span>
        <QuestionText text={g.question?.text ?? ""} className="text-lg" />
      </div>
      <Timer timer={g.timer} serverNow={g.serverNow} size={60} />
    </div>
  );
}

function Write({ g, priv, send }: { g: BluffPublic; priv: BluffPrivate | null; send: Send }) {
  const [text, setText] = useState("");
  const [editing, setEditing] = useState(true);
  const submitted = priv?.myLie ?? null;

  useEffect(() => {
    setText("");
    setEditing(true);
  }, [g.questionNumber]);
  useEffect(() => {
    if (submitted) {
      setEditing(false);
      buzz([20, 40, 20]);
    }
  }, [submitted]);
  useEffect(() => {
    if (priv?.error) buzz([60, 40, 60]);
  }, [priv?.error]);

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!text.trim()) return;
    if (submitted && text.trim() === submitted) return setEditing(false);
    send({ type: "lie", text });
  }

  return (
    <div className="flex flex-1 flex-col gap-5">
      <PhoneQuestion g={g} label={g.question?.category ?? "Факт"} />
      <AnimatePresence mode="wait">
        {submitted && !editing ? (
          <motion.div
            key="sent"
            initial={{ scale: 0.5, rotate: -10, opacity: 0 }}
            animate={{ scale: 1, rotate: 1, opacity: 1 }}
            exit={{ scale: 0.8, opacity: 0 }}
            className="card flex flex-col items-center gap-2 text-center"
          >
            <div className="animate-wiggle text-5xl">🤫</div>
            <div className="text-sm font-bold text-cream/60 uppercase">Твоя брехня</div>
            <div className="sticker-sm font-display -rotate-2 bg-sun px-4 py-2 text-2xl font-black text-ink">{submitted}</div>
            <p className="mt-1 text-cream/60">Чекаємо на інших…</p>
            <button className="btn-ghost text-sm" onClick={() => (setText(submitted), setEditing(true))}>
              ✏️ Змінити
            </button>
          </motion.div>
        ) : (
          <motion.form key="form" onSubmit={submit} className="flex flex-col gap-3" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
            <div className="relative">
              <input
                data-alb="text"
                className="input pr-14"
                autoFocus
                autoComplete="off"
                enterKeyHint="send"
                placeholder="Вигадай відповідь…"
                maxLength={BLUFF_LIE_MAX}
                value={text}
                onChange={(e) => setText(e.target.value)}
              />
              <span className="absolute top-1/2 right-4 -translate-y-1/2 text-sm font-bold text-ink/40">
                {BLUFF_LIE_MAX - text.length}
              </span>
            </div>
            {priv?.error && (
              <motion.div key={priv.error} animate={{ x: [12, -10, 6, 0] }} className="sticker-sm bg-buoy px-4 py-3 font-bold text-white">
                {priv.error}
              </motion.div>
            )}
            <button className="btn-primary font-display w-full text-xl" disabled={!text.trim()}>
              Надіслати 🤥
            </button>
            <p className="text-center text-sm text-cream/50">Пиши так, щоб інші повірили. Справжню відповідь не приймемо 😉</p>
          </motion.form>
        )}
      </AnimatePresence>
    </div>
  );
}

function Choose({ g, priv, send }: { g: BluffPublic; priv: BluffPrivate | null; send: Send }) {
  const chosen = priv?.myChoice ?? null;
  const [sure, setSure] = useState(false);
  const left = priv?.sureLeft ?? 0;
  const stamped = chosen ? !!priv?.sure : sure && left > 0;
  return (
    <div className="flex flex-1 flex-col gap-4">
      <PhoneQuestion g={g} label="Де правда?" />
      <div className="flex flex-col gap-3">
        {g.options.map((o, i) => {
          const mine = o.id === priv?.myOptionId;
          const picked = o.id === chosen;
          const st = optionStyle(i);
          const faded = mine || (chosen && !picked);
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
                send({ type: "choose", optionId: o.id, sure: stamped });
              }}
              className={`sticker-sm flex items-center gap-3 px-3 py-3 text-left text-lg font-black transition active:scale-95 ${faded ? "opacity-35 grayscale" : ""}`}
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
      {!chosen && left > 0 && (
        <button
          type="button"
          role="switch"
          aria-checked={sure}
          data-testid="bluff-sure"
          onClick={() => {
            buzz(20);
            setSure((x) => !x);
          }}
          className={`sticker flex items-center gap-3 px-4 py-3 text-left transition active:scale-95 ${sure ? "bg-buoy text-white" : "bg-night-2"}`}
        >
          <span className="text-3xl">🔥</span>
          <span className="flex-1 leading-tight">
            <span className="font-display block text-lg font-black">{sure ? "Певність: так!" : "Поставити печатку «Певність»?"}</span>
            <span className="text-sm font-bold opacity-80">
              Правда — ×2. Брехня — −{BLUFF_SURE_FINE * g.multiplier}, і забере їх той, хто збрехав
            </span>
          </span>
          <span className="font-display text-lg font-black">×{left}</span>
        </button>
      )}
      {chosen && <p className="text-center font-bold text-cream/60">{stamped ? "Печатка «Певність» стоїть. Назад дороги немає 🔥" : "Вибір зроблено! Тримай інтригу 🤞"}</p>}
    </div>
  );
}

/** Особистий підсумок питання на телефоні */
function Result({ g, priv, players, room }: { g: BluffPublic; priv: BluffPrivate | null; players: PlayerView[]; room: Room }) {
  const r = priv?.result;
  const name = (id: string) => players.find((p) => p.id === id);
  // Під час розкриття не спойлеримо результат, доки на ТВ не дійде до правди.
  const truthShown = g.phase === "scores" || (g.reveal ? g.reveal.steps[g.reveal.current]?.isTruth : false);

  useEffect(() => {
    if (!r || !truthShown) return;
    once(`res-${g.questionNumber}-${g.serverNow}`, () => buzz(r.gained > 0 ? [40, 50, 40, 50, 120] : 120));
  }, [r, truthShown, g.questionNumber, g.serverNow]);

  let card: { emoji: string; title: string; text: string; color: string } | null = null;
  if (r && truthShown) {
    const parts: string[] = [];
    if (r.foundTruth) parts.push(r.sure ? "Правду знайдено, ще й із певністю: ×2! 🔥" : "Правду знайдено! 🎯");
    else if (r.sure) parts.push("Печатка «Певність» цього разу коштувала балів 🔥");
    if (r.fooledCount > 0) parts.push(`Твоя брехня обдурила гравців: ${r.fooledCount} 😈`);
    if (r.pickedAuthors.length) {
      const authors = r.pickedAuthors.map((id) => name(id)?.name ?? "?").join(" і ");
      parts.push(`Ой! Це була брехня. Автор: ${authors} 🙈`);
    }
    if (r.pickedHouse) parts.push("Тебе підловила брехня від гри 😈");
    if (!parts.length) parts.push("Цього разу без очок. Наступне питання — твоє!");
    card = {
      emoji: r.gained >= 1000 ? "🤩" : r.gained > 0 ? "😎" : "🙈",
      title: r.gained > 0 ? `+${r.gained.toLocaleString("uk")}` : r.gained < 0 ? r.gained.toLocaleString("uk") : "0 балів",
      text: parts.join("\n"),
      color: r.gained > 0 ? "var(--color-mint)" : "var(--color-pink)",
    };
  }

  return (
    <div className="flex flex-1 flex-col gap-4">
      <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
        {card ? (
          <motion.div
            key={card.title}
            initial={{ scale: 0.4, rotate: -12, opacity: 0 }}
            animate={{ scale: 1, rotate: -1.5, opacity: 1 }}
            transition={{ type: "spring", damping: 10 }}
            className="sticker w-full px-5 py-6 text-ink"
            style={{ background: card.color }}
          >
            <div className="text-6xl">{card.emoji}</div>
            <div className="font-display mt-1 text-4xl font-black">{card.title}</div>
            <p className="mt-2 font-bold whitespace-pre-line">{card.text}</p>
          </motion.div>
        ) : (
          <>
            <motion.div animate={{ rotate: [0, -10, 10, 0] }} transition={{ repeat: Infinity, duration: 1.2 }} className="text-8xl">
              🥁
            </motion.div>
            <div className="font-display text-outline text-3xl font-black">Розкриваємо брехню…</div>
            <p className="font-bold text-cream/70">Дивись на великий екран!</p>
          </>
        )}
        {g.phase === "scores" && <MiniScores players={players} />}
      </div>
      <ReactionBar room={room} />
    </div>
  );
}
