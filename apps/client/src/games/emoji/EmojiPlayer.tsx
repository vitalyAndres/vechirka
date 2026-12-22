import { useEffect, useRef, useState, type FormEvent } from "react";
import { motion } from "framer-motion";
import { EMOJI_GUESS_MAX, EMOJI_KINDS, EMOJI_MAX, EMOJI_PALETTE, GameMsg, type AlbAct, type EmojiPrivate, type EmojiPublic } from "@vechirka/shared";
import { useGamePublic } from "../../lib/useGame";
import { Timer } from "../../components/Timer";
import { buzz } from "../../lib/sfx";
import { FinalPlayer } from "../Final";
import { MiniScores, Watch } from "../common";
import type { PlayerGameProps } from "../types";

type Send = (action: object) => void;

export function EmojiPlayer({ room, state, players, me, priv }: PlayerGameProps<EmojiPrivate>) {
  const g = useGamePublic<EmojiPublic>(state);
  if (!g) return null;
  const send: Send = (action) => room.send(GameMsg.Action, action);
  const mine = g.author === me.id;

  switch (g.phase) {
    case "compose":
      if (!priv?.title) return <Watch room={room} emoji="🧩" title="Усі складають ребуси" text="Приготуйся вгадувати — на швидкість!" />;
      if (priv.ready)
        return (
          <Watch room={room} emoji="🧩" title="Ребус готовий!" text={`Здали ${g.done.length} з ${g.actors.length}`}>
            <div className="sticker bg-cream px-4 py-3 text-4xl">{priv.draft.join(" ")}</div>
            <button className="btn-ghost py-2 text-lg" onClick={() => send({ type: "compose", emojis: priv.draft })}>
              ✏️ Ще подумаю
            </button>
          </Watch>
        );
      return <Compose key={g.lap} g={g} priv={priv} send={send} />;
    case "guess":
      if (mine)
        return (
          <Watch room={room} emoji="🍿" title="Твій ребус на екрані" text={priv?.title ? `Загадано: «${priv.title}»` : undefined}>
            <div className="font-display text-2xl font-black">Вгадали: {g.solvers.length}</div>
            {priv?.canBoost && <Boost send={send} />}
            {g.boosted && <p className="font-bold text-cream/70">Підказку підкинуто ✨</p>}
          </Watch>
        );
      return <Guess key={g.turn} g={g} meId={me.id} priv={priv} send={send} />;
    case "reveal": {
      const s = g.solvers.find((x) => x.id === me.id);
      return (
        <Watch
          room={room}
          emoji={mine ? "🎨" : s ? "🎉" : "🙈"}
          title={g.answer ? `«${g.answer}»` : "Ребусу не було"}
          text={mine ? `+${g.authorPoints} за ребус` : s ? `+${s.points}` : "Цього разу не вийшло"}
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

function Compose({ g, priv, send }: { g: EmojiPublic; priv: EmojiPrivate; send: Send }) {
  const [draft, setDraft] = useState<string[]>(priv.draft);
  const [tab, setTab] = useState(0);
  const kind = priv.kind ? EMOJI_KINDS[priv.kind] : null;
  // Нова назва після заміни — починаємо спочатку
  useEffect(() => setDraft(priv.draft), [priv.title]); // eslint-disable-line react-hooks/exhaustive-deps

  const update = (next: string[]) => {
    setDraft(next);
    send({ type: "compose", emojis: next });
  };

  // Западліст дзьобає ребус: одне емодзі підміняє своїм, випадковим
  const latest = useRef({ draft, update });
  latest.current = { draft, update };
  useEffect(() => {
    const onAlb = (e: Event) => {
      if ((e as CustomEvent<AlbAct>).detail.el !== "draft") return;
      const { draft: d, update: up } = latest.current;
      const all = EMOJI_PALETTE.flatMap((p) => p.items);
      const junk = all[Math.floor(Math.random() * all.length)];
      if (d.length && Math.random() < 0.7) {
        const i = Math.floor(Math.random() * d.length);
        up(d.map((x, k) => (k === i ? junk : x)));
      } else if (d.length < EMOJI_MAX) up([...d, junk]);
    };
    window.addEventListener("vk-alb", onAlb);
    return () => window.removeEventListener("vk-alb", onAlb);
  }, []);

  return (
    <div className="flex flex-1 flex-col gap-3">
      <div className="flex items-start justify-between gap-3">
        <div className="sticker relative flex-1 -rotate-1 bg-sun px-4 pt-5 pb-3 text-ink">
          <span className="sticker-sm absolute -top-3 left-3 bg-grape px-2 text-xs font-black text-cream">
            {kind?.emoji} {kind?.label} · тсс, лише тобі
          </span>
          <div className="font-display text-2xl font-black" data-testid="secret-title">
            {priv.title}
          </div>
        </div>
        <Timer timer={g.timer} serverNow={g.serverNow} size={56} />
      </div>

      <div className="sticker flex min-h-20 items-center justify-center gap-1 bg-cream px-2 py-2" data-testid="draft" data-alb="draft">
        {Array.from({ length: EMOJI_MAX }, (_, i) => (
          <button
            key={i}
            className={`flex h-14 w-12 items-center justify-center rounded-xl text-4xl ${draft[i] ? "" : "border-2 border-dashed border-ink/20"}`}
            onClick={() => draft[i] && update(draft.filter((_, k) => k !== i))}
            aria-label={draft[i] ? "Прибрати" : "Порожньо"}
          >
            {draft[i] ?? ""}
          </button>
        ))}
      </div>
      <div className="text-center text-xs font-bold text-cream/60">Торкнись емодзі в ребусі, щоб прибрати</div>

      <div className="flex gap-1 overflow-x-auto pb-1">
        {EMOJI_PALETTE.map((grp, i) => (
          <button
            key={grp.title}
            onClick={() => setTab(i)}
            className={`sticker-sm shrink-0 px-3 py-1 text-sm font-black ${i === tab ? "bg-pink text-ink" : "bg-night-2"}`}
          >
            {grp.items[0]} {grp.title}
          </button>
        ))}
      </div>
      <div className="grid max-h-[34dvh] grid-cols-7 gap-1 overflow-y-auto rounded-2xl bg-night-2 p-2" data-testid="palette">
        {EMOJI_PALETTE[tab].items.map((e) => (
          <button
            key={e}
            className="flex aspect-square items-center justify-center rounded-xl text-3xl active:scale-90 active:bg-night-3"
            disabled={draft.length >= EMOJI_MAX}
            onClick={() => {
              buzz(10);
              update([...draft, e]);
            }}
          >
            {e}
          </button>
        ))}
      </div>

      <div className="mt-auto flex gap-2">
        <button
          className="btn-secondary px-3 text-base"
          disabled={priv.skipped}
          onClick={() => send({ type: "skip" })}
        >
          🔄 Інша назва
        </button>
        <button className="btn-primary flex-1 py-3 text-xl" disabled={!draft.length} onClick={() => send({ type: "compose", emojis: draft, done: true })} data-testid="compose-ok">
          Готово! 🎬
        </button>
      </div>
    </div>
  );
}

/** Автор рятує свій ребус: одне додаткове емодзі просто під час відгадування */
function Boost({ send }: { send: Send }) {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState(0);
  if (!open)
    return (
      <button className="btn-secondary px-4 py-3 text-lg" data-testid="emoji-boost" onClick={() => setOpen(true)}>
        ✨ Ніхто не розуміє? Підкинь емодзі
      </button>
    );
  return (
    <div className="flex w-full flex-col gap-2">
      <div className="flex gap-1 overflow-x-auto pb-1">
        {EMOJI_PALETTE.map((grp, i) => (
          <button key={grp.title} onClick={() => setTab(i)} aria-label={grp.title} className={`sticker-sm shrink-0 px-3 py-1 text-xl ${i === tab ? "bg-pink" : "bg-night-2"}`}>
            {grp.items[0]}
          </button>
        ))}
      </div>
      <div className="grid max-h-[32dvh] grid-cols-7 gap-1 overflow-y-auto rounded-2xl bg-night-2 p-2">
        {EMOJI_PALETTE[tab].items.map((e) => (
          <button
            key={e}
            className="flex aspect-square items-center justify-center rounded-xl text-3xl active:scale-90 active:bg-night-3"
            onClick={() => {
              buzz(30);
              send({ type: "boost", emoji: e });
            }}
          >
            {e}
          </button>
        ))}
      </div>
    </div>
  );
}

function Guess({ g, meId, priv, send }: { g: EmojiPublic; meId: string; priv: EmojiPrivate | null; send: Send }) {
  const [text, setText] = useState("");
  const me = g.solvers.find((s) => s.id === meId);
  useEffect(() => {
    if (me) buzz([30, 50, 30]);
  }, [!!me]); // eslint-disable-line react-hooks/exhaustive-deps

  if (me)
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center">
        <motion.div initial={{ scale: 0 }} animate={{ scale: 1, rotate: [0, -10, 10, 0] }} className="text-8xl">
          {me.first ? "🥇" : "✅"}
        </motion.div>
        <div className="font-display text-outline text-4xl font-black text-mint">Вгадано!</div>
        <div className="font-display text-3xl font-black">+{me.points}</div>
        <p className="font-bold text-cream/70">Чекаємо на інших…</p>
      </div>
    );

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!text.trim()) return;
    send({ type: "guess", text });
    setText("");
  }

  return (
    <form onSubmit={submit} className="flex flex-1 flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <div className="font-display text-2xl font-black">Що це? 🤔</div>
        <Timer timer={g.timer} serverNow={g.serverNow} size={56} />
      </div>
      <div className="flex flex-wrap justify-center gap-1 rounded-2xl bg-cream/10 p-2 text-4xl">{g.emojis.join(" ")}</div>
      <div className="font-display text-center text-xl font-black tracking-[0.2em]">{g.mask}</div>
      <input
        data-alb="text"
        className="input text-xl"
        autoFocus
        autoComplete="off"
        enterKeyHint="send"
        maxLength={EMOJI_GUESS_MAX}
        placeholder="Твоя версія…"
        value={text}
        onChange={(e) => setText(e.target.value)}
        data-testid="guess-input"
      />
      {priv?.lastGuess && (
        <motion.div key={priv.lastGuess} initial={{ x: -10 }} animate={{ x: [10, -10, 6, 0] }} className="text-center font-bold">
          {priv.close ? <span className="text-sun">🔥 «{priv.lastGuess}» — гаряче, майже!</span> : <span className="text-cream/60">❌ «{priv.lastGuess}» — ні</span>}
        </motion.div>
      )}
      <button className="btn-primary mt-auto py-3 text-2xl" data-testid="guess-ok">
        Це воно! 🎯
      </button>
      <p className="text-center text-xs font-bold text-cream/50">Можна пробувати скільки завгодно — дрібні описки прощаються</p>
    </form>
  );
}
