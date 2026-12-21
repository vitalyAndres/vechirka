import { useEffect, useMemo, useState, type FormEvent } from "react";
import { motion } from "framer-motion";
import {
  GameMsg,
  WHO_HINT_COST,
  WHO_NAME_MAX,
  WHO_QUESTION_MAX,
  WHO_VERDICT_TEXT,
  whoDeck,
  type WhoVote,
  type WhoamiPrivate,
  type WhoamiPublic,
} from "@vechirka/shared";
import { useGamePublic } from "../../lib/useGame";
import { Timer } from "../../components/Timer";
import { Avatar } from "../../components/Avatar";
import { buzz } from "../../lib/sfx";
import type { PlayerView } from "../../lib/types";
import { FinalPlayer } from "../Final";
import { MiniScores, Watch } from "../common";
import type { PlayerGameProps } from "../types";
import { VERDICT_COLOR } from "./WhoamiHost";
import { questionsWord } from "../narration";

type Send = (action: object) => void;

export function WhoamiPlayer({ room, state, players, me, priv }: PlayerGameProps<WhoamiPrivate>) {
  const g = useGamePublic<WhoamiPublic>(state);
  if (!g) return null;
  const send: Send = (action) => room.send(GameMsg.Action, action);
  const byId = new Map(players.map((p) => [p.id, p]));
  const guesser = g.guesser ? byId.get(g.guesser) : undefined;
  const role = priv?.role ?? "idle";

  switch (g.phase) {
    case "write":
      if (!priv?.write) return <Watch room={room} emoji="🎁" title="Інші загадують" />;
      return <Write g={g} target={byId.get(priv.write.target)} done={priv.write.text} error={priv.error} send={send} />;
    case "turnIntro":
      if (role === "guesser")
        return <Watch room={room} emoji="🪑" title="Ти в кріслі!" text={g.twist ? `${g.twist.emoji} ${g.twist.title}: ${g.twist.text}` : "Усі знають, хто ти. Крім тебе. Зараз почнеш питати"} />;
      return <SecretCard g={g} priv={priv} guesser={guesser} />;
    case "ask":
      if (role === "guesser") return <Ask key={g.turn} g={g} priv={priv} players={players} me={me} send={send} />;
      return <SecretCard g={g} priv={priv} guesser={guesser} />;
    case "answer":
      if (role === "guesser") return <Watch room={room} emoji="👂" title="Зал думає…" text={g.current?.text} />;
      return <Answer g={g} priv={priv} guesser={guesser} send={send} />;
    case "answered": {
      const last = g.log[g.log.length - 1];
      if (role === "guesser" && last?.type === "q")
        return (
          <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
            <div className="text-xl font-bold text-cream/70">{last.text}</div>
            <motion.div
              initial={{ scale: 2.5, rotate: -20 }}
              animate={{ scale: 1, rotate: -6 }}
              className="sticker px-8 py-4 text-ink"
              style={{ background: VERDICT_COLOR[last.verdict] }}
              data-testid="whoami-my-verdict"
            >
              <div className="font-display text-5xl font-black">{WHO_VERDICT_TEXT[last.verdict]}</div>
            </motion.div>
          </div>
        );
      return <SecretCard g={g} priv={priv} guesser={guesser} />;
    }
    case "judge":
      if (role === "guesser") return <Watch room={room} emoji="⚖️" title="Зал вирішує" text={`Чи зарахувати «${g.judge?.guess}»?`} />;
      return <Judge g={g} priv={priv} send={send} />;
    case "reveal": {
      const r = g.reveal;
      if (!r) return null;
      if (role === "guesser")
        return (
          <Watch
            room={room}
            emoji={r.ok ? "🎉" : "😵"}
            title={r.ok ? `Ти — ${r.name}!` : `Відповідь: ${r.name}`}
            text={r.ok ? `+${r.points.toLocaleString("uk")} · ${questionsWord(r.questions)}` : "Наступного разу пощастить"}
          />
        );
      return <Watch room={room} emoji={r.ok ? "🤝" : "🙈"} title={r.ok ? "Вгадали!" : "Не вгадали"} text={r.ok ? "Залу +100 за гарні відповіді" : `Відповідь: ${r.name}`} />;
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
      return <Watch room={room} emoji="🎭" title="Дивись на екран" text="Зараз пояснимо правила — і почнемо!" />;
  }
}

function Write({ g, target, done, error, send }: { g: WhoamiPublic; target?: PlayerView; done: string | null; error: string | null; send: Send }) {
  const [text, setText] = useState(done ?? "");
  const [editing, setEditing] = useState(!done);
  useEffect(() => {
    if (error) buzz([60, 40, 60]);
  }, [error]);
  function submit(e: FormEvent) {
    e.preventDefault();
    if (!text.trim()) return;
    send({ type: "write", text });
    setEditing(false);
    buzz([20, 40, 20]);
  }
  return (
    <div className="flex flex-1 flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <div className="font-display text-xl font-black">Загадай персонажа 🎁</div>
        <Timer timer={g.timer} serverNow={g.serverNow} size={56} />
      </div>
      <div className="sticker-sm flex items-center gap-3 bg-night-2 px-3 py-2">
        {target && <Avatar avatar={target.avatar} size={48} />}
        <div className="text-left">
          <div className="text-xs font-black text-cream/60">Для кого</div>
          <div className="font-display text-2xl font-black">{target?.name}</div>
        </div>
      </div>
      {editing ? (
        <form onSubmit={submit} className="flex flex-col gap-3">
          <input
            className="input text-xl font-bold"
            autoFocus
            maxLength={WHO_NAME_MAX}
            placeholder="Тарас Шевченко, Шрек, вчителька фізики…"
            value={text}
            onChange={(e) => setText(e.target.value)}
            data-testid="whoami-write"
          />
          <p className="text-sm font-bold text-cream/60">Обирай того, кого знають усі в кімнаті. Якщо персонаж є в бібліотеці гри, боти теж зможуть відповідати.</p>
          {error && <div className="text-center font-bold text-buoy">{error}</div>}
          <button className="btn-primary py-3 text-2xl" disabled={!text.trim()} data-testid="whoami-write-ok">
            Загадати 🤫
          </button>
        </form>
      ) : (
        <button className="sticker-sm bg-night-2 px-3 py-3 text-left" onClick={() => setEditing(true)}>
          <div className="text-xs font-black text-cream/60">Загадано · ✏️ змінити</div>
          <div className="font-display text-2xl font-black">{done ?? text}</div>
        </button>
      )}
    </div>
  );
}

/** Що бачить зал: хто зараз у кріслі насправді */
function SecretCard({ g, priv, guesser, children }: { g: WhoamiPublic; priv: WhoamiPrivate | null; guesser?: PlayerView; children?: React.ReactNode }) {
  const s = priv?.secret;
  return (
    <div className="flex flex-1 flex-col gap-3" data-testid="whoami-secret">
      <div className="flex items-center gap-3">
        {guesser && <Avatar avatar={guesser.avatar} size={44} />}
        <div className="flex-1 text-left">
          <div className="text-xs font-black text-cream/60">У кріслі</div>
          <div className="font-display text-xl font-black">{guesser?.name} — це:</div>
        </div>
        <span className="text-sm font-bold text-cream/60">питань: {g.questionsLeft}</span>
      </div>
      <motion.div
        initial={{ rotateY: 90 }}
        animate={{ rotateY: 0, rotate: -2 }}
        className="sticker flex flex-col items-center gap-1 bg-sun px-4 py-5 text-center text-ink"
      >
        <div className="text-6xl">{s?.emoji ?? "❔"}</div>
        <div className="font-display text-3xl font-black" data-testid="whoami-secret-name">
          {s?.name ?? "…"}
        </div>
        <div className="text-sm font-bold opacity-70">🤫 Не показуй екран і не підказуй уголос</div>
      </motion.div>
      {priv?.liar && (
        <motion.div animate={{ rotate: [-2, 2, -2] }} transition={{ repeat: Infinity, duration: 1.5 }} className="sticker-sm bg-buoy px-3 py-2 text-center font-black text-white" data-testid="whoami-liar">
          🤥 Ти — брехун цього ходу! Відповідай навпаки, але так, щоб не спалитися
        </motion.div>
      )}
      {children}
      {!children && g.phase === "ask" && <div className="mt-auto text-center font-bold text-cream/60">Чекаємо питання…</div>}
    </div>
  );
}

const VOTES: { v: WhoVote; label: string; emoji: string; bg: string }[] = [
  { v: "yes", label: "Так", emoji: "👍", bg: "var(--color-mint)" },
  { v: "no", label: "Ні", emoji: "👎", bg: "var(--color-pink)" },
  { v: "partly", label: "Частково", emoji: "🤏", bg: "var(--color-sun)" },
  { v: "unknown", label: "Не знаю", emoji: "🤷", bg: "var(--color-sky)" },
];

function Answer({ g, priv, guesser, send }: { g: WhoamiPublic; priv: WhoamiPrivate | null; guesser?: PlayerView; send: Send }) {
  return (
    <SecretCard g={g} priv={priv} guesser={guesser}>
      <div className="flex items-center gap-2">
        <div className="sticker-sm flex-1 bg-cream px-3 py-2 text-left text-lg font-black text-ink" data-testid="whoami-q">
          {g.current?.text}
        </div>
        <Timer timer={g.timer} serverNow={g.serverNow} size={52} />
      </div>
      <div className="grid grid-cols-2 gap-2">
        {VOTES.map((x) => {
          const on = priv?.myVote === x.v;
          return (
            <button
              key={x.v}
              data-vote={x.v}
              onClick={() => {
                buzz(25);
                send({ type: "answer", vote: x.v });
              }}
              className={`sticker-sm py-4 text-2xl font-black text-ink ${on ? "ring-4 ring-cream" : priv?.myVote ? "opacity-50" : ""}`}
              style={{ background: x.bg }}
            >
              {x.emoji} {x.label}
            </button>
          );
        })}
      </div>
    </SecretCard>
  );
}

function Judge({ g, priv, send }: { g: WhoamiPublic; priv: WhoamiPrivate | null; send: Send }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
      <div className="text-6xl">⚖️</div>
      <div className="text-lg font-bold text-cream/70">Загадано: «{priv?.secret?.name}»</div>
      <div className="font-display text-3xl font-black">Зараховуємо «{g.judge?.guess}»?</div>
      <div className="grid w-full grid-cols-2 gap-3">
        {([true, false] as const).map((ok) => (
          <button
            key={String(ok)}
            data-judge={ok ? "yes" : "no"}
            onClick={() => {
              buzz(25);
              send({ type: "judge", ok });
            }}
            className={`sticker-sm py-5 text-2xl font-black text-ink ${priv?.myJudge === ok ? "ring-4 ring-cream" : priv?.myJudge != null ? "opacity-50" : ""}`}
            style={{ background: ok ? "var(--color-mint)" : "var(--color-pink)" }}
          >
            {ok ? "✅ Так" : "❌ Ні"}
          </button>
        ))}
      </div>
    </div>
  );
}

/** Той, хто в кріслі: питання (своє чи з колоди), здогадка, підказка, виклик брехуна, здача */
function Ask({ g, priv, players, me, send }: { g: WhoamiPublic; priv: WhoamiPrivate | null; players: PlayerView[]; me: PlayerView; send: Send }) {
  const [text, setText] = useState("");
  const [mode, setMode] = useState<"ask" | "guess" | "accuse">(g.questionsLeft === 0 ? "guess" : "ask");
  const [page, setPage] = useState(0);
  useEffect(() => {
    if (priv?.error) buzz([60, 40, 60]);
  }, [priv?.error]);
  useEffect(() => {
    if (g.questionsLeft === 0) setMode("guess");
  }, [g.questionsLeft]);
  const asked = new Set(g.log.flatMap((l) => (l.type === "q" && l.deck ? [l.deck] : [])));
  const deck = useMemo(() => whoDeck(g.mode).filter((q) => !asked.has(q.id)), [g.mode, g.log.length]); // eslint-disable-line react-hooks/exhaustive-deps
  const shown = deck.length ? Array.from({ length: Math.min(5, deck.length) }, (_, i) => deck[(page * 5 + i) % deck.length]) : [];
  const last = [...g.log].reverse().find((l) => l.type === "q");

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!text.trim()) return;
    send(mode === "guess" ? { type: "guess", text } : { type: "ask", text });
    setText("");
    buzz([20, 40, 20]);
  }

  return (
    <div className="flex flex-1 flex-col gap-3" data-testid="whoami-ask">
      <div className="flex items-center justify-between gap-3">
        <div>
          <div className="font-display text-xl font-black">Хто ж ти? 🤔</div>
          <div className="text-sm font-bold text-cream/60">Питань лишилось: {g.questionsLeft}</div>
        </div>
        <Timer timer={g.timer} serverNow={g.serverNow} size={56} />
      </div>
      {last?.type === "q" && (
        <div className="flex items-center gap-2 text-sm font-bold">
          <span className="truncate text-cream/60">{last.text}</span>
          <span className="sticker-sm shrink-0 px-2 font-black text-ink" style={{ background: VERDICT_COLOR[last.verdict] }}>
            {WHO_VERDICT_TEXT[last.verdict]}
          </span>
        </div>
      )}
      <div className="grid grid-cols-3 gap-1.5">
        {(
          [
            ["ask", "❓ Питати"],
            ["guess", "🎯 Вгадати"],
            ...(g.twist?.id === "liar" && !g.accused ? [["accuse", "🤥 Брехун"]] : []),
          ] as [typeof mode, string][]
        ).map(([m, label]) => (
          <button
            key={m}
            type="button"
            disabled={m === "ask" && g.questionsLeft === 0}
            onClick={() => setMode(m)}
            className={`sticker-sm py-2 font-black ${mode === m ? "bg-sun text-ink" : "bg-night-2"} disabled:opacity-40`}
            data-testid={`whoami-mode-${m}`}
          >
            {label}
          </button>
        ))}
      </div>
      {mode === "accuse" ? (
        <div className="flex flex-col gap-2">
          <p className="text-sm font-bold text-cream/70">Хто з залу відповідає навпаки? Вгадаєш — +200. Спроба лише одна.</p>
          <div className="grid grid-cols-2 gap-2">
            {players
              .filter((p) => p.id !== me.id && g.answerers.includes(p.id))
              .map((p) => (
                <button
                  key={p.id}
                  className="sticker-sm flex items-center gap-2 bg-night-2 px-2 py-2 font-black"
                  onClick={() => {
                    buzz(30);
                    send({ type: "accuse", target: p.id });
                    setMode("ask");
                  }}
                >
                  <Avatar avatar={p.avatar} size={32} /> {p.name}
                </button>
              ))}
          </div>
        </div>
      ) : (
        <form onSubmit={submit} className="flex flex-col gap-2">
          <input
            data-alb="text"
            className="input text-lg font-bold"
            maxLength={mode === "guess" ? WHO_NAME_MAX : WHO_QUESTION_MAX}
            placeholder={mode === "guess" ? "Я — …" : "Я вмію літати?"}
            value={text}
            onChange={(e) => setText(e.target.value)}
            data-testid="whoami-input"
          />
          {priv?.error && <div className="text-center text-sm font-bold text-buoy">{priv.error}</div>}
          <button className="btn-primary py-2.5 text-xl" disabled={!text.trim()} data-testid="whoami-send">
            {mode === "guess" ? "Це я! 🎯" : "Спитати ❓"}
          </button>
        </form>
      )}
      {mode === "ask" && shown.length > 0 && (
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between text-xs font-black text-cream/60">
            <span>🃏 Колода питань — зал відповість точно</span>
            <button type="button" className="underline" onClick={() => setPage((x) => x + 1)}>
              ще ↻
            </button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {shown.map((q) => (
              <button
                key={q.id}
                data-deck={q.id}
                className="sticker-sm bg-cream px-2.5 py-1.5 text-left text-sm font-bold text-ink"
                onClick={() => {
                  buzz(20);
                  send({ type: "ask", deck: q.id });
                }}
              >
                {q.text}
              </button>
            ))}
          </div>
        </div>
      )}
      <div className="mt-auto grid grid-cols-2 gap-2">
        <button
          type="button"
          disabled={g.hintsLeft <= 0}
          className="sticker-sm bg-sky py-2 font-black text-ink disabled:opacity-40"
          onClick={() => send({ type: "hint" })}
          data-testid="whoami-hint"
        >
          💡 Підказка −{WHO_HINT_COST}
        </button>
        <button
          type="button"
          className="sticker-sm bg-night-3 py-2 font-black"
          onClick={() => {
            if (confirm("Здаєшся? Бали за цей хід не отримаєш.")) send({ type: "giveup" });
          }}
          data-testid="whoami-giveup"
        >
          🏳️ Здаюся
        </button>
      </div>
      {g.hints.length > 0 && <div className="text-center text-sm font-black text-sky">💡 {g.hints.join(" · ")}</div>}
    </div>
  );
}
