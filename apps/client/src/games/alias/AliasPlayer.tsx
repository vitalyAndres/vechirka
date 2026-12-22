import { useEffect, useRef, useState, type FormEvent } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ALIAS_GUESS_MAX, ALIAS_LEVELS, ALIAS_MODE_ORDER, ALIAS_MODES, GameMsg, type AliasPrivate, type AliasPublic } from "@vechirka/shared";
import type { Room } from "@colyseus/sdk";
import { useCountdown, useGamePublic } from "../../lib/useGame";
import type { PlayerView } from "../../lib/types";
import { buzz } from "../../lib/sfx";
import { FinalPlayer } from "../Final";
import { Watch } from "../common";
import type { PlayerGameProps } from "../types";

export function AliasPlayer({ room, state, players, me, priv }: PlayerGameProps<AliasPrivate>) {
  const g = useGamePublic<AliasPublic>(state);
  if (!g) return null;
  if (g.phase === "final") return <FinalPlayer players={players} me={me} room={room} awards={g.awards} />;
  if (g.phase === "intro") return <Vote room={room} priv={priv} />;
  if (g.phase === "roundIntro" && g.round) {
    const lv = ALIAS_LEVELS[g.round.level];
    return <Watch room={room} emoji={lv.emoji} title={`Раунд ${g.round.number}: ${lv.title.toLowerCase()}`} text="Підказки — на екрані. Будь готовий писати!" />;
  }
  if (g.phase === "scores") {
    const n = g.roundWords[me.id] ?? 0;
    return <Watch room={room} emoji={n ? "🦘" : "🙈"} title={`Вгадано слів: ${n}`} text={`За гру — ${g.words[me.id] ?? 0}. Дивись рахунок на екрані.`} />;
  }
  return <Guess room={room} g={g} me={me} priv={priv} />;
}

function Vote({ room, priv }: { room: Room; priv: AliasPrivate | null }) {
  return (
    <div className="flex flex-1 flex-col gap-4">
      <div className="text-center">
        <div className="text-6xl">🦘</div>
        <h2 className="font-display text-outline text-3xl font-black">Яка складність?</h2>
        <p className="text-cream/60">Голосуй — переможе більшість</p>
      </div>
      <div className="flex flex-col gap-3">
        {ALIAS_MODE_ORDER.map((m) => {
          const on = priv?.myVote === m;
          return (
            <button
              key={m}
              onClick={() => {
                buzz(20);
                room.send(GameMsg.Action, { t: "vote", mode: m });
              }}
              className={`sticker flex items-center gap-3 px-4 py-3 text-left transition ${on ? "bg-sun text-ink" : "bg-night-2"}`}
            >
              <span className="text-3xl">{ALIAS_MODES[m].emoji}</span>
              <span className="flex-1">
                <span className="font-display block text-xl font-black">{ALIAS_MODES[m].title}</span>
                <span className={`text-sm ${on ? "text-ink/70" : "text-cream/60"}`}>{ALIAS_MODES[m].text}</span>
              </span>
              {on && <span className="text-2xl">✓</span>}
            </button>
          );
        })}
      </div>
    </div>
  );
}

const VERDICT = {
  right: { text: "✅ Так!", cls: "bg-mint text-ink" },
  close: { text: "🔥 Гаряче!", cls: "bg-tangerine text-ink" },
  wrong: { text: "❌ Ні", cls: "bg-night-3 text-cream/70" },
} as const;

/**
 * Поле відгадки. Лишається на екрані весь раунд (і між словами), щоб клавіатура телефона не ховалась.
 */
function Guess({ room, g, me, priv }: { room: Room; g: AliasPublic; me: PlayerView; priv: AliasPrivate | null }) {
  const [text, setText] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const guessed = !!priv?.guessed && g.phase === "word";
  const attempts = priv?.attempts ?? [];
  const last = attempts[0];
  const { seconds } = useCountdown(g.phase === "word" ? g.timer : null, g.serverNow);

  // Вібрація на результат спроби
  const lastKey = last ? `${priv?.wordKey}-${attempts.length}-${last.verdict}` : "";
  useEffect(() => {
    if (!last) return;
    buzz(last.verdict === "right" ? [40, 40, 90] : last.verdict === "close" ? [30, 30, 30] : 25);
  }, [lastKey]); // eslint-disable-line react-hooks/exhaustive-deps

  // Нове слово — чисте поле
  useEffect(() => {
    setText("");
  }, [priv?.wordKey]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const t = text.trim();
    if (!t || g.phase !== "word" || guessed) return;
    room.send(GameMsg.Action, { t: "guess", text: t });
    setText("");
    input.current?.focus();
  };

  const n = g.roundWords[me.id] ?? 0;
  return (
    <div className="flex flex-1 flex-col gap-3">
      <div className="flex items-center justify-between text-sm font-bold text-cream/70">
        <span>
          📺 Підказки — на екрані {g.word && `· слово ${g.word.index}`}
        </span>
        <span className="flex gap-2">
          {(g.streaks[me.id] ?? 0) >= 2 && <span className="sticker-sm bg-buoy px-3 py-1 font-black text-white">🔥 {g.streaks[me.id]} поспіль</span>}
          <span className="sticker-sm bg-night-2 px-3 py-1 font-black text-sun">🦘 {n}</span>
        </span>
      </div>

      <AnimatePresence mode="wait">
        {g.phase === "reveal" && g.reveal ? (
          <motion.div key="reveal" initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ opacity: 0 }} className="card flex flex-col items-center gap-1 text-center">
            <div className="text-sm font-bold text-cream/60 uppercase">Це було слово</div>
            <div className="font-display text-4xl font-black text-sun">{g.reveal.word}</div>
            <div className="font-bold">{g.reveal.guessed.includes(me.id) ? `✅ Вгадано! +${g.reveal.gained[me.id] ?? 0}` : "😅 Цього разу ні"}</div>
          </motion.div>
        ) : guessed ? (
          <motion.div key="ok" initial={{ scale: 0.6, rotate: -6 }} animate={{ scale: 1, rotate: 0 }} className="sticker flex flex-col items-center gap-1 bg-mint p-5 text-center text-ink" data-testid="guessed">
            <div className="text-5xl">🎉</div>
            <div className="font-display text-3xl font-black">Вгадано!</div>
            <div className="font-bold">
              {g.guessed[0] === me.id ? "Найшвидше! " : ""}+{priv?.points ?? 0} · чекай наступне слово
            </div>
          </motion.div>
        ) : (
          <motion.div key="hint" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex items-center justify-between">
            <span className="text-lg font-black">
              {g.word?.golden ? "🪙 Золоте слово!" : "Що це за слово?"} {g.word && <span className="text-sun">+{g.word.worth}</span>}
            </span>
            {g.phase === "word" && <span className={`font-display text-2xl font-black tabular-nums ${seconds <= 5 ? "text-buoy" : ""}`}>{seconds} с</span>}
          </motion.div>
        )}
      </AnimatePresence>

      <form onSubmit={submit} className="flex gap-2">
        <input
          ref={input}
          className="input flex-1"
          autoFocus
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="none"
          spellCheck={false}
          enterKeyHint="send"
          placeholder={guessed ? "Вгадано ✓" : "Пиши відгадку…"}
          maxLength={ALIAS_GUESS_MAX}
          value={text}
          onChange={(e) => setText(e.target.value)}
          data-testid="guess-input"
          data-alb="text"
        />
        <button className="btn-primary font-display px-5 text-xl" disabled={!text.trim() || guessed || g.phase !== "word"} aria-label="Надіслати">
          ➤
        </button>
      </form>

      <div className="flex flex-col gap-2">
        <AnimatePresence initial={false}>
          {g.phase === "word" &&
            attempts.map((a, i) => (
              <motion.div
                key={`${attempts.length - i}`}
                layout
                initial={{ x: -40, opacity: 0 }}
                animate={{ x: 0, opacity: i === 0 ? 1 : 0.55, rotate: i === 0 && a.verdict === "close" ? [0, -2, 2, 0] : 0 }}
                className="flex items-center justify-between gap-3 rounded-2xl border-2 border-ink bg-night-2 px-4 py-2"
                data-testid={i === 0 ? "last-attempt" : undefined}
              >
                <span className="truncate font-bold">{a.text}</span>
                <span className={`shrink-0 rounded-xl px-2 py-0.5 text-sm font-black ${VERDICT[a.verdict].cls}`}>{VERDICT[a.verdict].text}</span>
              </motion.div>
            ))}
        </AnimatePresence>
      </div>
      {g.phase === "word" && !guessed && attempts.length === 0 && (
        <p className="text-center text-sm text-cream/50">Спроб скільки завгодно. Що менше підказок відкрито, то більше балів. Дрібні описки й інші форми слова зараховуються.</p>
      )}
    </div>
  );
}
