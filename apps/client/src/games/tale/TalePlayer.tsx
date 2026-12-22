import { useEffect, useState, type FormEvent } from "react";
import { motion } from "framer-motion";
import { GameMsg, TALE_ITEM_MAX, TALE_ITEM_POINTS, TALE_LINE_MAX, type TalePrivate, type TalePublic, type TaleTask, type TaleToss } from "@vechirka/shared";
import { useGamePublic } from "../../lib/useGame";
import { Timer } from "../../components/Timer";
import { buzz } from "../../lib/sfx";
import { FinalPlayer } from "../Final";
import { MiniScores, Watch } from "../common";
import type { PlayerGameProps } from "../types";

type Send = (action: object) => void;

export function TalePlayer({ room, state, players, me, priv }: PlayerGameProps<TalePrivate>) {
  const g = useGamePublic<TalePublic>(state);
  if (!g) return null;
  const send: Send = (action) => room.send(GameMsg.Action, action);

  switch (g.phase) {
    case "roundIntro":
      return <Watch room={room} emoji="📚" title={`Раунд ${g.round}`} text="Зараз почнемо писати казки!" />;
    case "write":
      if (!priv?.task && priv?.toss)
        return (
          <div className="flex flex-1 flex-col gap-3">
            <div className="flex items-center justify-between gap-3">
              <div className="font-display text-xl font-black">Цей хід пишуть інші</div>
              <Timer timer={g.timer} serverNow={g.serverNow} size={56} />
            </div>
            <Toss key={`${g.round}-${g.turn}`} g={g} toss={priv.toss} error={priv.error} send={send} />
          </div>
        );
      if (!priv?.task) return <Watch room={room} emoji="☕" title="Цей хід пишуть інші" text="Відпочинь — наступне речення може бути твоїм" />;
      return <Write key={`${g.round}-${priv.task.turn}`} g={g} task={priv.task} toss={priv.toss} error={priv.error} send={send} />;
    case "read":
      return <Watch room={room} emoji="🎙️" title="Слухай казку!" text={`Ведучий читає казку ${g.readIndex + 1} з ${g.stories.length}`} />;
    case "vote":
      if (!g.actors.includes(me.id)) return <Watch room={room} emoji="🗳️" title="Голосують інші" />;
      return <Vote g={g} priv={priv} send={send} />;
    case "result": {
      const mine = g.results.filter((r) => r.author === me.id);
      const pts = mine.reduce((s, r) => s + r.points, 0);
      const votes = mine.reduce((s, r) => s + r.voters.length, 0);
      return (
        <Watch
          room={room}
          emoji={mine.some((r) => r.best) ? "👑" : votes ? "🎉" : "🫡"}
          title={`+${pts.toLocaleString("uk")}`}
          text={votes ? `Голосів за твої рядки: ${votes}` : "Цього разу без голосів"}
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

/** Підкинь річ у наступне речення чужої казки */
function Toss({ g, toss, error, send }: { g: TalePublic; toss: TaleToss; error: string | null; send: Send }) {
  const [own, setOwn] = useState("");
  const give = (word: string) => {
    buzz(25);
    send({ type: "toss", word });
  };
  return (
    <section className="card flex flex-col gap-2.5 p-3" data-testid="tale-toss">
      <div className="text-center">
        <div className="font-display text-lg leading-tight font-black">🎁 Підкинь річ у казку</div>
        <div className="text-sm font-bold text-cream/65">
          {toss.emoji} «{toss.title}», наступне речення. Вплетуть — +{TALE_ITEM_POINTS * g.multiplier} вам обом
        </div>
      </div>
      <div className="grid grid-cols-3 gap-2">
        {toss.options.map((w) => (
          <button
            key={w}
            type="button"
            onClick={() => give(w)}
            className={`sticker-sm min-h-12 px-1 py-2 text-sm leading-tight font-black break-words text-ink active:scale-95 ${toss.picked === w ? "bg-sun" : "bg-cream"} ${toss.picked && toss.picked !== w ? "opacity-45" : ""}`}
          >
            {w}
          </button>
        ))}
      </div>
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (own.trim()) give(own);
        }}
      >
        <input className="input min-w-0 flex-1 py-2" autoComplete="off" placeholder="…або своя річ" maxLength={TALE_ITEM_MAX} value={own} onChange={(e) => setOwn(e.target.value)} />
        <button className="btn-primary px-4 py-2" disabled={!own.trim()} aria-label="Підкинути свою річ">
          🎁
        </button>
      </form>
      {error && <p className="text-center font-bold text-buoy">{error}</p>}
      {toss.picked && <p className="text-center text-sm font-black">У казку летить: {toss.picked}</p>}
    </section>
  );
}

function Write({ g, task, toss, error, send }: { g: TalePublic; task: TaleTask; toss: TaleToss | null; error: string | null; send: Send }) {
  const [editing, setEditing] = useState(!task.text);
  const [text, setText] = useState(task.text ?? "");
  useEffect(() => {
    if (error) buzz([60, 40, 60]);
  }, [error]);
  const hint = task.prompt.replace(/…$/, "").trim();
  const canStart = !task.last && !text.trim();

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!text.trim()) return;
    send({ type: "line", text });
    setEditing(false);
    buzz([20, 40, 20]);
  }

  return (
    <div className="flex flex-1 flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="text-sm font-bold text-cream/60">{task.last ? "Фінальне речення!" : `Речення ${task.turn + 1} з ${task.totalTurns}`}</div>
          <div className="font-display truncate text-xl font-black">
            {task.emoji} {task.title}
          </div>
        </div>
        <Timer timer={g.timer} serverNow={g.serverNow} size={56} />
      </div>
      <div className="sticker relative -rotate-1 bg-cream px-4 pt-5 pb-3 text-ink" data-testid="tale-prev">
        <span className="sticker-sm font-display absolute -top-3 left-3 bg-grape px-2 text-xs font-black text-cream">
          {task.prevIsOpener ? "Зачин казки" : "Попереднє речення"}
        </span>
        <div className="text-lg leading-snug font-bold italic">{task.prevIsOpener ? "" : "…"}{task.prev}</div>
      </div>
      {task.item && (
        <div className="sticker-sm bg-mint px-3 py-2 text-center font-bold text-ink" data-testid="tale-item">
          🎁 Тобі підкинули: <b className="font-black">{task.item}</b>. Вплети — +{TALE_ITEM_POINTS * g.multiplier}
        </div>
      )}
      {editing ? (
        <form onSubmit={submit} className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-2 text-sm font-bold">
            <span className="text-cream/60">Ідея:</span>
            {canStart ? (
              <button type="button" className="sticker-sm bg-sun px-2 py-0.5 font-black text-ink" onClick={() => setText(`${hint} `)} data-testid="tale-hint">
                {task.prompt} ✨
              </button>
            ) : (
              <span className="sticker-sm bg-night-2 px-2 py-0.5 font-black">{task.prompt}</span>
            )}
          </div>
          <textarea
            data-alb="text"
            className="input min-h-28 resize-none text-xl font-bold"
            autoFocus
            maxLength={TALE_LINE_MAX}
            placeholder={task.last ? "І жили вони довго, але…" : "Що було далі?"}
            value={text}
            onChange={(e) => setText(e.target.value)}
            data-testid="tale-input"
          />
          <div className="-mt-2 text-right text-xs font-bold text-cream/50">
            {text.length}/{TALE_LINE_MAX}
          </div>
          {error && <div className="text-center font-bold text-buoy">{error}</div>}
          <button className="btn-primary py-3 text-2xl" disabled={!text.trim()} data-testid="tale-ok">
            Дописати ✍️
          </button>
        </form>
      ) : (
        <motion.div initial={{ scale: 0.8 }} animate={{ scale: 1 }} className="flex flex-col gap-2">
          <div className="text-center text-6xl">📖</div>
          <div className="font-display text-center text-2xl font-black">Записано! Чекаємо інших</div>
          <button className="sticker-sm bg-night-2 px-3 py-2 text-left" onClick={() => setEditing(true)}>
            <div className="text-xs font-black text-cream/60">Твоє речення · ✏️ змінити</div>
            <div className="font-bold">{task.text ?? text}</div>
          </button>
          {toss && <Toss g={g} toss={toss} error={error} send={send} />}
        </motion.div>
      )}
    </div>
  );
}

function Vote({ g, priv, send }: { g: TalePublic; priv: TalePrivate | null; send: Send }) {
  const mine = new Set(priv?.mine ?? []);
  const votes = priv?.myVotes ?? [];
  let n = 0;
  return (
    <div className="flex flex-1 flex-col gap-2">
      <div className="flex items-center justify-between gap-3">
        <div>
          <div className="font-display text-xl font-black">Найкращий рядок? 🗳️</div>
          <div className="text-sm font-bold text-cream/60">
            Голосів: {votes.length}/{g.votesEach}
          </div>
        </div>
        <Timer timer={g.timer} serverNow={g.serverNow} size={56} />
      </div>
      {g.stories.map((s) => (
        <div key={s.index} className="flex flex-col gap-1.5">
          <div className="font-display mt-1 text-sm font-black text-cream/70">
            {s.emoji} {s.title}
          </div>
          {s.lines.map((l) => {
            const own = mine.has(l.id) || l.auto;
            const on = votes.includes(l.id);
            const idx = n++;
            return (
              <button
                key={l.id}
                disabled={own}
                data-line={l.id}
                data-alb={`opt-${idx}`}
                onClick={() => {
                  buzz(20);
                  send({ type: "vote", id: l.id });
                }}
                className={`sticker-sm flex items-start gap-2 px-3 py-2 text-left ${own ? "bg-night-3 opacity-50" : on ? "bg-sun text-ink ring-4 ring-cream" : "bg-cream text-ink"}`}
              >
                <span className="flex-1 font-bold">{l.text}</span>
                <span className="font-black">{l.auto ? "🤖" : own ? "твій" : on ? "✔" : ""}</span>
              </button>
            );
          })}
        </div>
      ))}
    </div>
  );
}
