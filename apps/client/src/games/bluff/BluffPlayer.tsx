import { useEffect, useState, type FormEvent } from "react";
import { motion } from "framer-motion";
import { BLUFF_LIE_MAX, GameMsg, type BluffPrivate, type BluffPublic } from "@vechirka/shared";
import { useGamePublic } from "../../lib/useGame";
import { Timer } from "../../components/Timer";
import { QuestionText } from "../../components/Question";
import { FinalPlayer } from "../Final";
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
      return <FinalPlayer players={players} me={me} room={room} />;
    case "reveal":
      return <Watch emoji="👀" text="Хто кого обдурив? Дивись на екран!" />;
    case "scores":
      return <Watch emoji="📊" text={`У тебе ${me.score.toLocaleString("uk")} балів`} />;
    case "roundIntro":
      return <Watch emoji="🔥" text={`Раунд ${g.round}: очки ×${g.multiplier}`} />;
    default:
      return <Watch emoji="📺" text="Дивись на великий екран — зараз почнемо!" />;
  }
}

function Watch({ emoji, text }: { emoji: string; text: string }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
      <motion.div animate={{ scale: [1, 1.1, 1] }} transition={{ repeat: Infinity, duration: 2 }} className="text-7xl">
        {emoji}
      </motion.div>
      <p className="text-2xl font-bold">{text}</p>
    </div>
  );
}

type Send = (action: object) => void;

function Write({ g, priv, send }: { g: BluffPublic; priv: BluffPrivate | null; send: Send }) {
  const [text, setText] = useState("");
  const [editing, setEditing] = useState(true);
  const submitted = priv?.myLie ?? null;

  // Нове питання — чисте поле
  useEffect(() => {
    setText("");
    setEditing(true);
  }, [g.questionNumber]);
  // Сервер прийняв брехню — ховаємо поле; відхилив — лишаємо
  useEffect(() => {
    if (submitted) setEditing(false);
  }, [submitted]);

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!text.trim()) return;
    if (submitted && text.trim() === submitted) return setEditing(false);
    send({ type: "lie", text });
  }

  return (
    <div className="flex flex-1 flex-col gap-5 pt-2">
      <div className="flex items-start gap-3">
        <QuestionText text={g.question?.text ?? ""} className="flex-1 text-xl" />
        <Timer timer={g.timer} serverNow={g.serverNow} size={56} />
      </div>
      {submitted && !editing ? (
        <div className="card flex flex-col items-center gap-3 text-center">
          <div className="text-4xl">🤫</div>
          <div className="text-cream/60">Твоя брехня:</div>
          <div className="text-2xl font-black text-sun">{submitted}</div>
          <p className="text-cream/60">Чекаємо на інших…</p>
          <button className="btn-ghost" onClick={() => (setText(submitted), setEditing(true))}>
            ✏️ Змінити
          </button>
        </div>
      ) : (
        <form onSubmit={submit} className="flex flex-col gap-3">
          <input
            className="input"
            autoFocus
            autoComplete="off"
            enterKeyHint="send"
            placeholder="Вигадай відповідь…"
            maxLength={BLUFF_LIE_MAX}
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
          {priv?.error && <div className="rounded-xl bg-buoy/20 px-4 py-3 font-semibold text-buoy">{priv.error}</div>}
          <button className="btn-primary w-full text-xl" disabled={!text.trim()}>
            Надіслати 🤥
          </button>
          <p className="text-center text-sm text-cream/50">Пиши так, щоб інші повірили. Справжню відповідь не приймемо 😉</p>
        </form>
      )}
    </div>
  );
}

function Choose({ g, priv, send }: { g: BluffPublic; priv: BluffPrivate | null; send: Send }) {
  const chosen = priv?.myChoice ?? null;
  return (
    <div className="flex flex-1 flex-col gap-4 pt-2">
      <div className="flex items-start gap-3">
        <div className="flex-1">
          <div className="text-sm font-bold tracking-wider text-sun uppercase">Де правда?</div>
          <QuestionText text={g.question?.text ?? ""} className="text-lg" />
        </div>
        <Timer timer={g.timer} serverNow={g.serverNow} size={56} />
      </div>
      <div className="flex flex-col gap-3">
        {g.options.map((o) => {
          const mine = o.id === priv?.myOptionId;
          const picked = o.id === chosen;
          return (
            <button
              key={o.id}
              disabled={mine || !!chosen}
              onClick={() => send({ type: "choose", optionId: o.id })}
              className={`rounded-2xl px-5 py-4 text-left text-xl font-bold transition ${
                picked
                  ? "bg-sun text-night"
                  : mine
                    ? "bg-night-2 text-cream/30"
                    : chosen
                      ? "bg-night-3/50 text-cream/40"
                      : "bg-night-3 active:scale-95"
              }`}
            >
              {o.text}
              {mine && <span className="ml-2 text-sm font-medium">(твоя брехня)</span>}
            </button>
          );
        })}
      </div>
      {chosen && <p className="text-center text-cream/60">Вибір зроблено! Чекаємо інших…</p>}
    </div>
  );
}
