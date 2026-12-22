import { useState, type FormEvent } from "react";
import { motion } from "framer-motion";
import { GameMsg, WHEEL_ALPHABET, WHEEL_SECTORS, WHEEL_POINTS, WHEEL_SOLVE_MAX, type WheelPrivate, type WheelPublic } from "@vechirka/shared";
import type { Room } from "@colyseus/sdk";
import { useCountdown, useGamePublic } from "../../lib/useGame";
import type { PlayerView } from "../../lib/types";
import { buzz } from "../../lib/sfx";
import { FinalPlayer } from "../Final";
import { Watch } from "../common";
import type { PlayerGameProps } from "../types";
import { Board } from "./WheelView";

const send = (room: Room, action: object) => room.send(GameMsg.Action, action);

export function WheelPlayer({ room, state, players, me, priv }: PlayerGameProps<WheelPrivate>) {
  const g = useGamePublic<WheelPublic>(state);
  if (!g) return null;
  if (g.phase === "final") return <FinalPlayer players={players} me={me} room={room} awards={g.awards} />;
  if (g.phase === "intro")
    return <Watch room={room} emoji="🎡" title="Крути-верти!" text="Коли твій хід — крути барабан звідси. Літери й слово теж називаєш тут." />;
  if (g.phase === "scores" || g.phase === "roundEnd") {
    const n = g.gained[me.id] ?? 0;
    const pocket = g.pocketResults.find((p) => p.id === me.id);
    const about = pocket ? (pocket.ok ? ` · 🤫 Кишеня спрацювала: +${pocket.gained}!` : " · 🤫 У кишені було не те слово") : "";
    return (
      <Watch room={room} emoji={g.winner === me.id ? "🏆" : n ? "💰" : "🙈"} title={g.winner === me.id ? "Раунд твій!" : `За раунд: +${n}`} text={g.answer ? `Слово: ${g.answer}${about}` : undefined} />
    );
  }
  const mine = g.turn === me.id;
  const byId = new Map(players.map((p) => [p.id, p]));
  return (
    <div className="flex flex-1 flex-col gap-3">
      {g.round && (
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between text-sm font-bold text-cream/70">
            <span>
              Раунд {g.round.number}/{g.round.total} · 📚 {g.round.category}
            </span>
            <span className="sticker-sm bg-night-2 px-3 py-1 font-black text-sun">💰 {g.roundPts[me.id] ?? 0}</span>
          </div>
          <div className="text-center text-sm font-bold text-cream/80">{g.round.clue ?? `🙈 Без загадки${g.round.gift ? ` · подарована літера ${g.round.gift}` : ""}`}</div>
          {g.phase !== "lantern" || !mine ? <Board board={g.board} max={350} /> : null}
        </div>
      )}
      <Action g={g} room={room} me={me} mine={mine} byId={byId} />
      {!mine && g.phase !== "roundIntro" && g.phase !== "result" && <Pocket key={g.round?.number} g={g} room={room} mine={priv?.pocket ?? null} />}
    </div>
  );
}

function Action({ g, room, me, mine, byId }: { g: WheelPublic; room: Room; me: PlayerView; mine: boolean; byId: Map<string, PlayerView> }) {
  const who = byId.get(g.turn ?? "")?.name ?? "…";
  const { seconds } = useCountdown(g.timer, g.serverNow);
  const sector = g.wheel.sector !== null ? WHEEL_SECTORS[g.wheel.sector] : null;

  if (g.phase === "task" && g.task) {
    const t = g.task;
    if (t.by === me.id)
      return (
        <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
          <div className="text-6xl">{t.emoji}</div>
          <div className="font-display text-outline text-3xl font-black">{t.text}</div>
          <div className="font-bold text-cream/70">Виконуй! Інші вирішать, чи зараховано.</div>
          <button
            className="btn-primary font-display w-full py-5 text-3xl"
            disabled={t.done}
            onClick={() => {
              buzz(30);
              send(room, { t: "done" });
            }}
            data-testid="task-done"
          >
            {t.done ? "⏳ Чекаємо оцінок…" : "✅ Готово!"}
          </button>
          <span className="font-display text-xl font-black tabular-nums">{seconds} с</span>
        </div>
      );
    const vote = t.up.includes(me.id) ? true : t.down.includes(me.id) ? false : null;
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
        <div className="text-sm font-bold text-cream/60">{who} виконує:</div>
        <div className="font-display text-2xl font-black">
          {t.emoji} {t.text}
        </div>
        <div className="grid w-full grid-cols-2 gap-3">
          <button
            className={`sticker py-6 text-2xl font-black ${vote === true ? "bg-mint text-ink" : "bg-night-2"}`}
            onClick={() => {
              buzz(20);
              send(room, { t: "vote", ok: true });
            }}
            data-testid="vote-up"
          >
            👍
            <br />
            Зараховано
          </button>
          <button
            className={`sticker py-6 text-2xl font-black ${vote === false ? "bg-buoy text-white" : "bg-night-2"}`}
            onClick={() => {
              buzz(20);
              send(room, { t: "vote", ok: false });
            }}
            data-testid="vote-down"
          >
            👎
            <br />
            Халтура
          </button>
        </div>
      </div>
    );
  }

  if (!mine) {
    const text =
      g.phase === "spin"
        ? `${who} крутить барабан`
        : g.phase === "spinning"
          ? "🎡 Крутиться…"
          : g.phase === "letter"
            ? `${who} називає літеру`
            : g.phase === "lantern"
              ? `${who} обирає клітинку`
              : g.phase === "solve"
                ? `${who} називає слово!`
                : g.phase === "roundIntro"
                  ? "Новий раунд! Читай загадку"
                  : "Дивись на екран";
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-2 text-center">
        <motion.div animate={{ rotate: g.phase === "spinning" ? 360 : 0 }} transition={{ repeat: Infinity, duration: 1, ease: "linear" }} className="text-6xl">
          🎡
        </motion.div>
        <div className="font-display text-2xl font-black">{text}</div>
      </div>
    );
  }

  if (g.phase === "spin") return <SpinPanel room={room} seconds={seconds} />;
  if (g.phase === "letter" && sector) return <Keyboard g={g} room={room} seconds={seconds} title={sector.kind === "points" ? `${(sector.value ?? 0) * (g.round?.mult ?? 1)} за літеру` : `${sector.emoji} ${sector.title}`} />;
  if (g.phase === "lantern")
    return (
      <div className="flex flex-1 flex-col gap-3 text-center">
        <div className="font-display text-2xl font-black">🔦 Торкнись клітинки, яку відкрити</div>
        <Board board={g.board} max={350} onPick={(i) => send(room, { t: "lantern", index: i })} />
        <span className="font-display text-xl font-black tabular-nums">{seconds} с</span>
      </div>
    );
  if (g.phase === "solve") return <SolveForm room={room} seconds={seconds} />;
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-2 text-center">
      <div className="text-6xl">{g.phase === "spinning" ? "🎡" : "📺"}</div>
      <div className="font-display text-2xl font-black">{g.phase === "spinning" ? "Крутиться… дивись на екран!" : "Дивись на екран"}</div>
    </div>
  );
}

/** Чужий хід: відгадку можна сховати в кишеню — одну на раунд */
function Pocket({ g, room, mine }: { g: WheelPublic; room: Room; mine: WheelPrivate["pocket"] }) {
  const [text, setText] = useState("");
  const worth = WHEEL_POINTS.pocket * g.board.filter((c) => c === null).length * (g.round?.mult ?? 1);
  if (mine)
    return (
      <p className="sticker-sm bg-night-2 px-3 py-2 text-center text-sm font-bold" data-testid="pocketed">
        🤫 У кишені: <b className="text-sun">{mine.text}</b> · якщо правильно, +{mine.points}
      </p>
    );
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!text.trim()) return;
        buzz([20, 40]);
        send(room, { t: "pocket", text: text.trim() });
      }}
      className="sticker flex flex-col gap-2 bg-night-2 p-3"
      data-testid="pocket"
    >
      <span className="text-sm font-bold">
        🤫 Знаєш слово? Сховай відгадку в кишеню: одна на раунд, зараз <b className="text-sun">+{worth}</b>
      </span>
      <div className="flex gap-2">
        <input
          className="input min-w-0 flex-1 py-2 text-lg"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="send"
          maxLength={WHEEL_SOLVE_MAX}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Слово цілком"
        />
        <button className="btn-primary px-4 py-2 text-lg" disabled={!text.trim()}>
          Сховати
        </button>
      </div>
    </form>
  );
}

function SpinPanel({ room, seconds }: { room: Room; seconds: number }) {
  const [sent, setSent] = useState(false);
  return (
    <div className="flex flex-1 flex-col justify-center gap-4">
      <motion.button
        whileTap={{ scale: 0.92, rotate: 30 }}
        className="sticker font-display flex flex-col items-center gap-1 bg-sun py-8 text-4xl font-black text-ink"
        disabled={sent}
        onClick={() => {
          setSent(true);
          buzz([30, 30, 60]);
          send(room, { t: "spin" });
        }}
        data-testid="spin"
      >
        <motion.span animate={{ rotate: [0, 20, -20, 0] }} transition={{ repeat: Infinity, duration: 1.2 }} className="text-7xl">
          🎡
        </motion.span>
        Крутити!
      </motion.button>
      <button
        className="sticker bg-pink py-4 text-xl font-black text-ink"
        disabled={sent}
        onClick={() => {
          buzz(20);
          send(room, { t: "solve" });
        }}
        data-testid="solve"
      >
        💡 Знаю слово!
      </button>
      <div className="text-center font-bold text-cream/60">Твій хід · {seconds} с</div>
    </div>
  );
}

function Keyboard({ g, room, seconds, title }: { g: WheelPublic; room: Room; seconds: number; title: string }) {
  const [picked, setPicked] = useState<string | null>(null);
  return (
    <div className="flex flex-1 flex-col gap-2">
      <div className="flex items-center justify-between">
        <span className="font-display text-xl font-black text-sun">{title}</span>
        <span className={`font-display text-2xl font-black tabular-nums ${seconds <= 3 ? "text-buoy" : ""}`}>{seconds} с</span>
      </div>
      <div className="grid grid-cols-6 gap-1.5" data-testid="keyboard">
        {WHEEL_ALPHABET.map((l) => {
          const used = g.used.includes(l);
          return (
            <button
              key={l}
              disabled={used || !!picked}
              onClick={() => {
                setPicked(l);
                buzz(25);
                send(room, { t: "letter", letter: l });
              }}
              className={`font-display rounded-xl border-[3px] border-ink py-2.5 text-2xl font-black ${used ? "bg-night-3 text-cream/25" : picked === l ? "bg-sun text-ink" : "bg-cream text-ink active:bg-sun"}`}
              data-letter={l}
            >
              {l}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function SolveForm({ room, seconds }: { room: Room; seconds: number }) {
  const [text, setText] = useState("");
  const [sent, setSent] = useState(false);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!text.trim() || sent) return;
    setSent(true);
    send(room, { t: "word", text: text.trim() });
  };
  return (
    <form onSubmit={submit} className="flex flex-1 flex-col justify-center gap-3">
      <div className="font-display text-center text-2xl font-black">💡 Яке це слово?</div>
      <input
        className="input text-center text-2xl"
        autoFocus
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="characters"
        spellCheck={false}
        enterKeyHint="send"
        maxLength={WHEEL_SOLVE_MAX}
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="Пиши слово цілком"
        data-testid="solve-input"
      />
      <button className="btn-primary font-display py-4 text-2xl" disabled={!text.trim() || sent} data-testid="solve-send">
        Відповісти · {seconds} с
      </button>
      <p className="text-center text-sm text-cream/50">Помилишся — очки раунду згорять, і хід перейде далі.</p>
    </form>
  );
}
