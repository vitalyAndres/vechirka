import { useEffect, useState, type FormEvent } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { GameMsg, MANUAL_GIFT_BONUS, MANUAL_GIFT_MAX, MANUAL_STEP_MAX, MANUAL_WORD_BONUS, type ManualPrivate, type ManualPublic, type ManualSlot } from "@vechirka/shared";
import { useGamePublic } from "../../lib/useGame";
import type { PlayerView } from "../../lib/types";
import { Avatar } from "../../components/Avatar";
import { Timer } from "../../components/Timer";
import { buzz } from "../../lib/sfx";
import { FinalPlayer } from "../Final";
import { MiniScores, Watch } from "../common";
import type { PlayerGameProps } from "../types";

type Send = (action: object) => void;

export function ManualPlayer({ room, state, players, me, priv }: PlayerGameProps<ManualPrivate>) {
  const g = useGamePublic<ManualPublic>(state);
  if (!g) return null;
  const send: Send = (action) => room.send(GameMsg.Action, action);

  switch (g.phase) {
    case "roundIntro":
      return <Watch room={room} emoji={g.topic?.emoji ?? "📜"} title={g.topic?.title ?? ""} text={`Раунд ${g.round}. Скоро — твій крок!`} />;
    case "gift":
      if (!priv?.gift) return <Watch room={room} emoji="🐷" title="Підкладають слова" />;
      return <Gift key={g.round} g={g} priv={priv} players={players} send={send} />;
    case "write":
      if (!priv?.slots.length) return <Watch room={room} emoji="⏳" title="Зачекай" text="Інші пишуть кроки" />;
      return <Write g={g} priv={priv} send={send} />;
    case "read":
      return <Watch room={room} emoji="🎙️" title="Слухай інструкцію!" text="Ведучий зачитує, що вийшло" />;
    case "vote":
      if (!g.actors.includes(me.id)) return <Watch room={room} emoji="🗳️" title="Голосують інші" />;
      return <Vote g={g} priv={priv} send={send} />;
    case "result": {
      const mine = g.results.filter((r) => r.author === me.id);
      const pts = mine.reduce((s, r) => s + r.points, 0);
      return (
        <Watch
          room={room}
          emoji={mine.some((r) => r.best) ? "👑" : pts ? "🎉" : "🫡"}
          title={`+${pts.toLocaleString("uk")}`}
          text={mine.some((r) => r.used) ? "Секретне слово зараховано 🔤" : undefined}
        />
      );
    }
    case "scores":
      return (
        <Watch room={room} emoji="📊" title="Рахунок">
          <MiniScores players={players} />
        </Watch>
      );
    case "final":
      return <FinalPlayer players={players} me={me} room={room} awards={g.awards} />;
    default:
      return <Watch room={room} emoji="📺" title="Дивись на екран" text="Зараз пояснимо правила — і почнемо!" />;
  }
}

/** «Свиня»: обери слово іншому гравцеві — готове або своє */
function Gift({ g, priv, players, send }: { g: ManualPublic; priv: ManualPrivate; players: PlayerView[]; send: Send }) {
  const [own, setOwn] = useState("");
  const gift = priv.gift!;
  const to = players.find((p) => p.id === gift.to);
  const give = (word: string) => {
    buzz(25);
    send({ type: "gift", word });
  };
  return (
    <div className="flex flex-1 flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          {to && <Avatar avatar={to.avatar} size={52} />}
          <div className="min-w-0">
            <div className="text-sm font-bold text-cream/60">Підклади слово. Кому:</div>
            <div className="font-display truncate text-2xl font-black">{to?.name}</div>
          </div>
        </div>
        <Timer timer={g.timer} serverNow={g.serverNow} size={56} />
      </div>
      {gift.options.map((w) => (
        <button
          key={w}
          data-testid="gift-word"
          onClick={() => give(w)}
          className={`sticker font-display py-4 text-2xl font-black text-ink transition active:scale-95 ${gift.picked === w ? "bg-sun" : "bg-cream"} ${gift.picked && gift.picked !== w ? "opacity-45" : ""}`}
        >
          {w}
        </button>
      ))}
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (own.trim()) give(own);
        }}
      >
        <input className="input min-w-0 flex-1" autoComplete="off" placeholder="…або своє слово" maxLength={MANUAL_GIFT_MAX} value={own} onChange={(e) => setOwn(e.target.value)} />
        <button className="btn-primary px-5" disabled={!own.trim()} aria-label="Підкласти своє слово">
          🐷
        </button>
      </form>
      {priv.error && <div className="text-center font-bold text-buoy">{priv.error}</div>}
      {gift.picked && !gift.options.includes(gift.picked) && <p className="text-center font-black">Підкладено: «{gift.picked}» 😈</p>}
      <p className="text-center text-sm font-bold text-cream/60">Не вплете — +{MANUAL_GIFT_BONUS * g.multiplier} тобі. Вплете — стільки ж іншій стороні.</p>
    </div>
  );
}

function Write({ g, priv, send }: { g: ManualPublic; priv: ManualPrivate; send: Send }) {
  const [editIdx, setEditIdx] = useState<number | null>(null);
  const [text, setText] = useState("");
  const open = priv.slots.find((s) => s.index === editIdx) ?? priv.slots.find((s) => !s.text) ?? null;
  useEffect(() => {
    setText(open?.index === editIdx ? (open?.text ?? "") : "");
  }, [open?.index]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (priv.error) buzz([60, 40, 60]);
  }, [priv.error]);

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!open || !text.trim()) return;
    send({ type: "step", index: open.index, text });
    setEditIdx(null);
    buzz([20, 40, 20]);
  }

  return (
    <div className="flex flex-1 flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="text-sm font-bold text-cream/60">Інструкція:</div>
          <div className="font-display truncate text-xl font-black">
            {g.topic?.emoji} {g.topic?.title}
          </div>
        </div>
        <Timer timer={g.timer} serverNow={g.serverNow} size={56} />
      </div>
      <AnimatePresence mode="wait">
        {open ? (
          <motion.form key={open.index} onSubmit={submit} initial={{ x: 60, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: -60, opacity: 0 }} className="flex flex-col gap-3">
            <SlotCard slot={open} />
            <textarea
              data-alb="text"
              className="input min-h-28 resize-none text-xl font-bold"
              autoFocus
              maxLength={MANUAL_STEP_MAX}
              placeholder="Наприклад: «Акуратно покладіть кота в мікрохвильовку…»"
              value={text}
              onChange={(e) => setText(e.target.value)}
              data-testid="step-input"
            />
            {priv.error && <div className="text-center font-bold text-buoy">{priv.error}</div>}
            <button className="btn-primary py-3 text-2xl" disabled={!text.trim()} data-testid="step-ok">
              Записати крок ✍️
            </button>
          </motion.form>
        ) : (
          <motion.div key="done" initial={{ scale: 0.8 }} animate={{ scale: 1 }} className="flex flex-col gap-2">
            <div className="text-center text-6xl">📜</div>
            <div className="font-display text-center text-2xl font-black">Готово! Чекаємо інших</div>
            {priv.slots.map((s) => (
              <button key={s.index} className="sticker-sm bg-night-2 px-3 py-2 text-left" onClick={() => setEditIdx(s.index)}>
                <div className="text-xs font-black text-cream/60">
                  Крок {s.index + 1} · ✏️ змінити
                </div>
                <div className="font-bold">{s.text}</div>
              </button>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function SlotCard({ slot }: { slot: ManualSlot }) {
  return (
    <div className="sticker relative -rotate-1 bg-cream px-4 pt-5 pb-3 text-ink">
      <span className="sticker-sm font-display absolute -top-3 left-3 bg-grape px-2 text-xs font-black text-cream">
        Крок {slot.index + 1} з {slot.total}
      </span>
      <div className="font-display text-2xl font-black">{slot.label}</div>
      <div className="mt-1 text-sm font-bold">
        {slot.gifted ? "🐷 Тобі підклали слово:" : "Вплети слово:"} <span className="rounded bg-sun px-1.5 font-black">{slot.word}</span> (+
        {slot.gifted ? MANUAL_GIFT_BONUS : MANUAL_WORD_BONUS})
      </div>
    </div>
  );
}

function Vote({ g, priv, send }: { g: ManualPublic; priv: ManualPrivate | null; send: Send }) {
  const mine = new Set(priv?.mine ?? []);
  const votes = priv?.myVotes ?? [];
  return (
    <div className="flex flex-1 flex-col gap-2">
      <div className="flex items-center justify-between gap-3">
        <div>
          <div className="font-display text-xl font-black">Найбезглуздіший крок? 🗳️</div>
          <div className="text-sm font-bold text-cream/60">
            Голосів: {votes.length}/{g.votesEach}
          </div>
        </div>
        <Timer timer={g.timer} serverNow={g.serverNow} size={56} />
      </div>
      {g.steps.map((s, i) => {
        const own = mine.has(s.index) || s.auto;
        const on = votes.includes(s.index);
        return (
          <button
            key={s.index}
            disabled={own}
            data-step={s.index}
            data-alb={`opt-${i}`}
            onClick={() => {
              buzz(20);
              send({ type: "vote", index: s.index });
            }}
            className={`sticker-sm flex items-start gap-2 px-3 py-2 text-left ${own ? "bg-night-3 opacity-50" : on ? "bg-sun text-ink ring-4 ring-cream" : "bg-cream text-ink"}`}
          >
            <span className="font-display font-black">{s.index + 1}.</span>
            <span className="flex-1 font-bold">{s.text}</span>
            <span className="font-black">{s.auto ? "🤖" : own ? "твій" : on ? "✔" : ""}</span>
          </button>
        );
      })}
    </div>
  );
}
