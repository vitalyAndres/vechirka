import { useEffect, useRef, useState, type ReactNode } from "react";
import { motion } from "framer-motion";
import {
  GameMsg,
  NIGHT_ALIVE_START,
  NIGHT_KEY_EMOJI,
  NIGHT_MIRROR_SYMBOLS,
  NIGHT_PATHS,
  NIGHT_POINTS,
  NIGHT_SPIDER_GRID,
  NIGHT_TRIALS,
  QUIZ_OPTION_STYLES,
  type NightAction,
  type NightPrivate,
  type NightPublic,
  type NightTrialPrivate,
} from "@vechirka/shared";
import { useGamePublic } from "../../lib/useGame";
import { buzz } from "../../lib/sfx";
import { FinalPlayer } from "../Final";
import { MiniScores, Watch } from "../common";
import type { PlayerGameProps } from "../types";
import type { PlayerView } from "../../lib/types";
import { useServerClock } from "../quiz/clock";

type Send = (a: NightAction) => void;

export function NightPlayer({ room, state, players, me, priv }: PlayerGameProps<NightPrivate>) {
  const g = useGamePublic<NightPublic>(state);
  if (!g) return null;
  const send: Send = (a) => room.send(GameMsg.Action, a);
  const ghost = g.ghosts.includes(me.id);
  const byId = new Map(players.map((p) => [p.id, p]));

  switch (g.phase) {
    case "final":
      return <FinalPlayer players={players} me={me} room={room} awards={g.awards} />;
    case "intro":
      return <Watch room={room} emoji="🏚️" title="Хата Гапки" text="Дивіться на екран: Гапка пояснює правила ночі" />;
    case "question":
      return (
        <div className="flex flex-1 flex-col gap-3">
          {priv?.answer != null ? (
            <Watch room={room} emoji={ghost ? "👻" : "🕯️"} title="Відповідь прийнято" text="Чекаємо на решту…" />
          ) : priv?.haunted ? (
            <Haunted g={g} until={priv.haunted.until} by={byId.get(priv.haunted.by)?.name ?? "Дух"} fallback={<Answer g={g} ghost={ghost} send={send} />} />
          ) : (
            <Answer g={g} ghost={ghost} send={send} />
          )}
          {!!priv?.canHaunt?.length && (
            <div className="sticker flex shrink-0 flex-col gap-2 bg-night-2 p-3" data-testid="haunt">
              <span className="text-sm font-black">👻 Налякай живого: на 4 секунди варіанти зникнуть. Помилиться — тобі +{NIGHT_POINTS.haunt}</span>
              <div className="flex flex-wrap gap-2">
                {priv.canHaunt.map((id) => (
                  <button
                    key={id}
                    className="sticker-sm min-h-11 bg-grape px-3 py-1 font-black text-white active:scale-95"
                    onClick={() => {
                      buzz([30, 40, 80]);
                      send({ type: "haunt", target: id });
                    }}
                  >
                    Бу! {byId.get(id)?.name}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      );
    case "reveal": {
      const ok = priv?.answer === g.question?.correct;
      if (g.victims.includes(me.id)) return <Watch room={room} emoji="😱" title="Помилка!" text="Вас чекає випробування. Тримайтеся!" />;
      return <Watch room={room} emoji={ok ? "✅" : ghost ? "👻" : "❌"} title={ok ? `Правильно! +${g.gained[me.id] ?? 0}` : "Не вгадано"} text={ghost && !ok ? "Духам випробування не страшні" : undefined} />;
    }
    case "trialIntro": {
      const info = NIGHT_TRIALS[g.trial!.kind];
      if (priv?.trial?.role === "player")
        return <Watch room={room} emoji={info.emoji} title={`Випробування: ${info.title}`} text={info.rule} />;
      return <Watch room={room} emoji={info.emoji} title={info.title} text={priv?.trial?.kind === "court" ? "Скоро вирішуватимете, кого віддати коту…" : "Дивіться, як інші випробовують долю"} />;
    }
    case "trial": {
      const t = priv?.trial;
      if (!t || t.role === "watch") return <Watch room={room} emoji={NIGHT_TRIALS[g.trial!.kind].emoji} title="Дивіться на екран" text="Цього разу випробування — не для вас" />;
      if (t.submitted && g.trial!.kind !== "spin" && g.trial!.kind !== "keys") return <Watch room={room} emoji="🤞" title="Готово!" text="Чекаємо, що скаже Гапка…" />;
      return (
        <div data-night-input={t.kind} className="flex flex-1 flex-col">
          <TrialInput key={g.trial!.kind} g={g} t={t} send={send} byId={byId} />
        </div>
      );
    }
    case "trialResult": {
      if (!g.victims.includes(me.id)) return <Watch room={room} emoji="🕯️" title="Підсумки випробування" />;
      const dead = g.losers.includes(me.id);
      return (
        <Watch
          room={room}
          emoji={dead ? "👻" : "💪"}
          title={dead ? "Тепер ви — дух" : g.pardoned === me.id ? "Гапка вас помилувала!" : `Вціліли! +${g.gained[me.id] ?? 0}`}
          text={dead ? "Не біда: духи відповідають далі й можуть виграти втечу" : g.trial?.results?.[me.id]}
        />
      );
    }
    case "calm":
      return (
        <Watch room={room} emoji="😴" title="Тиха хвилинка" text="Ніхто з живих не помилився">
          <MiniScores players={players} />
        </Watch>
      );
    case "finalIntro":
      return <Watch room={room} emoji="🐓" title="Світає!" text={ghost ? "Ти — дух: старт із самого початку, зате можна хапати живих!" : `Ти серед живих: старт на ${NIGHT_ALIVE_START} кроки попереду`} />;
    case "finalRound":
      return <FinalPicks key={g.final!.round} g={g} priv={priv} send={send} meId={me.id} />;
    case "finalReveal": {
      const move = g.final!.moves[me.id] ?? 0;
      const grabbed = g.final!.grabs.find(([, v]) => v === me.id);
      return (
        <Watch
          room={room}
          emoji={g.final!.winner === me.id ? "🏆" : grabbed ? "🫳" : move > 0 ? "🏃" : "🐌"}
          title={g.final!.winner === me.id ? "Перемога!" : `${move > 0 ? "+" : ""}${move} ${Math.abs(move) === 1 ? "крок" : "кроки"}`}
          text={grabbed ? `Вас схопив дух ${byId.get(grabbed[0])?.name}!` : `Позиція: ${g.final!.pos[me.id]}`}
        />
      );
    }
  }
}

/** Дух закрив собою варіанти: минуть секунди — і вони повернуться */
function Haunted({ g, until, by, fallback }: { g: NightPublic; until: number; by: string; fallback: ReactNode }) {
  const now = useServerClock(g.serverNow);
  const [over, setOver] = useState(false);
  useEffect(() => {
    buzz([80, 40, 120]);
    const id = setTimeout(() => setOver(true), Math.max(0, until - now()));
    return () => clearTimeout(id);
  }, [until]); // eslint-disable-line react-hooks/exhaustive-deps
  if (over) return <>{fallback}</>;
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center" data-testid="haunted">
      <motion.span initial={{ scale: 0.2 }} animate={{ scale: [0.2, 1.5, 1.2], rotate: [0, -8, 8, 0] }} transition={{ duration: 0.6 }} className="text-[9rem] leading-none">
        👻
      </motion.span>
      <span className="font-display text-outline text-5xl font-black text-sun">Бу-у-у!</span>
      <span className="font-bold text-cream/70">{by} лякає. Зараз минеться…</span>
    </div>
  );
}

function Answer({ g, ghost, send }: { g: NightPublic; ghost: boolean; send: Send }) {
  const q = g.question!;
  return (
    <div className="flex flex-1 flex-col gap-3">
      <p className="text-center text-sm font-bold text-cream/60">{ghost ? "👻 Ти дух — правильна відповідь дає пів ціни" : "Помилка — і на тебе чекає випробування!"}</p>
      <div className="grid flex-1 grid-cols-1 gap-3">
        {q.options.map((o, i) => {
          const st = QUIZ_OPTION_STYLES[i];
          return (
            <button
              key={i}
              data-answer={i}
              data-alb={`opt-${i}`}
              onClick={() => {
                buzz(25);
                send({ type: "answer", index: i });
              }}
              className="sticker flex items-center gap-3 px-4 py-3 text-left transition active:scale-95"
              style={{ background: st.color }}
            >
              <span className="text-2xl text-ink/70">{st.shape}</span>
              <span className={`font-display min-w-0 font-black text-ink ${o.length > 11 ? "text-lg leading-tight" : "text-2xl"}`}>{o}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

// ---------- Випробування на телефоні ----------

function Title({ emoji, text }: { emoji: string; text: string }) {
  return (
    <div className="flex flex-col items-center gap-1 text-center">
      <span className="text-5xl">{emoji}</span>
      <span className="font-display text-outline text-2xl font-black text-sun">{text}</span>
    </div>
  );
}

function TrialInput({ g, t, send, byId }: { g: NightPublic; t: NightTrialPrivate; send: Send; byId: Map<string, PlayerView> }) {
  const trial = (value: unknown) => send({ type: "trial", value });
  const now = useServerClock(g.serverNow);
  const [, tick] = useState(0);
  const inputAt = g.trial!.inputAt;
  const waiting = now() < inputAt;
  // Перемалювати, коли відкриється введення
  useEffect(() => {
    if (!waiting) return;
    const id = setTimeout(() => tick((n) => n + 1), Math.max(0, inputAt - now()) + 20);
    return () => clearTimeout(id);
  }, [waiting, inputAt]); // eslint-disable-line react-hooks/exhaustive-deps

  if (waiting && t.kind !== "spin" && t.kind !== "keys" && t.kind !== "broom")
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
        <motion.span animate={{ scale: [1, 1.2, 1] }} transition={{ repeat: Infinity, duration: 1 }} className="text-8xl">
          👀
        </motion.span>
        <p className="font-display text-outline text-3xl font-black text-sun">Дивіться на екран!</p>
        <p className="font-bold text-cream/70">Запам'ятовуйте — скоро треба буде відповісти</p>
      </div>
    );

  switch (t.kind) {
    case "candle":
      return (
        <div className="flex flex-1 flex-col justify-center gap-6">
          <Title emoji="🕯️" text="Рахуйте подумки до 7" />
          <BigButton onClick={() => trial({ t: now() })} className="bg-sun text-ink">
            💨 Задути!
          </BigButton>
        </div>
      );
    case "broom":
      return (
        <div className="flex flex-1 flex-col justify-center gap-6">
          <Title emoji="🧹" text="Дивіться на мітлу на екрані" />
          <BigButton disabled={waiting} onClick={() => trial({ t: now() })} className="bg-buoy text-white">
            ⬇️ Скинути!
          </BigButton>
        </div>
      );
    case "chest":
    case "paths": {
      const labels = t.kind === "chest" ? Array.from({ length: t.max ?? 5 }, (_, i) => `🧰 ${i + 1}`) : [...NIGHT_PATHS];
      return (
        <div className="flex flex-1 flex-col justify-center gap-4">
          <Title emoji={NIGHT_TRIALS[t.kind].emoji} text={t.kind === "chest" ? "Оберіть скриню" : "Оберіть стежку"} />
          <div className={`grid gap-3 ${t.kind === "chest" ? "grid-cols-3" : "grid-cols-1"}`}>
            {labels.map((l, i) => (
              <button key={i} data-opt={i} onClick={() => trial({ n: t.kind === "chest" ? i + 1 : i })} className="sticker bg-night-3 py-5 font-display text-2xl font-black active:scale-95">
                {l}
              </button>
            ))}
          </div>
        </div>
      );
    }
    case "mirror":
      return <MirrorInput onDone={(seq) => trial({ seq })} />;
    case "spiders":
      return <SpiderInput onDone={(cells) => trial({ cells })} />;
    case "fortune":
      return <NumberInput title={t.question?.text ?? "Твоє число"} unit={t.question?.unit ?? ""} decimal onDone={(n) => trial({ n })} />;
    case "cats":
      return <NumberInput title="Скільки було чорних котів?" unit="🐈‍⬛" onDone={(n) => trial({ n })} />;
    case "backwards":
      return <TextInput onDone={(text) => trial({ text })} />;
    case "court":
      return (
        <div className="flex flex-1 flex-col justify-center gap-4">
          <Title emoji="🐈‍⬛" text={t.options?.[0]?.id === "spare" ? `Що робимо з ${g.victims.map((id) => byId.get(id)?.name).join("")}?` : "Кого віддати коту?"} />
          {(t.options ?? []).map((o) => (
            <button key={o.id} data-opt={o.id} onClick={() => trial({ pick: o.id })} className="sticker bg-night-3 py-5 font-display text-2xl font-black active:scale-95">
              {byId.get(o.id)?.name ?? o.label}
            </button>
          ))}
        </div>
      );
    case "spin":
      return <SpinInput waiting={waiting} onCount={(n) => trial({ n })} />;
    case "keys":
      return <KeysInput waiting={waiting} onPress={(key) => trial({ key, t: now() })} />;
  }
}

function BigButton({ children, onClick, className, disabled }: { children: React.ReactNode; onClick: () => void; className: string; disabled?: boolean }) {
  return (
    <button
      data-big
      disabled={disabled}
      onPointerDown={() => {
        buzz(30);
        onClick();
      }}
      className={`sticker font-display h-56 w-full text-5xl font-black transition active:scale-95 disabled:opacity-40 ${className}`}
    >
      {children}
    </button>
  );
}

function MirrorInput({ onDone }: { onDone: (seq: number[]) => void }) {
  const [seq, setSeq] = useState<number[]>([]);
  const add = (i: number) => {
    buzz(15);
    const next = [...seq, i];
    setSeq(next);
    if (next.length === 5) onDone(next);
  };
  return (
    <div className="flex flex-1 flex-col justify-center gap-4">
      <Title emoji="🪞" text="Повторіть послідовність" />
      <div className="sticker flex h-16 items-center justify-center gap-2 bg-cream text-4xl">
        {Array.from({ length: 5 }, (_, i) => (
          <span key={i}>{seq[i] !== undefined ? NIGHT_MIRROR_SYMBOLS[seq[i]] : "·"}</span>
        ))}
      </div>
      <div className="grid grid-cols-3 gap-3">
        {NIGHT_MIRROR_SYMBOLS.map((s, i) => (
          <button key={i} data-mirror={i} onClick={() => add(i)} className="sticker bg-night-3 py-5 text-5xl active:scale-95">
            {s}
          </button>
        ))}
      </div>
      <button disabled={!seq.length} onClick={() => setSeq(seq.slice(0, -1))} className="btn-secondary">
        ⌫ Стерти
      </button>
    </div>
  );
}

function SpiderInput({ onDone }: { onDone: (cells: number[]) => void }) {
  const [cells, setCells] = useState<number[]>([]);
  const n = NIGHT_SPIDER_GRID;
  return (
    <div className="flex flex-1 flex-col justify-center gap-4">
      <Title emoji="🕷️" text="Де сиділи 4 павуки?" />
      <div className="grid aspect-square gap-2" style={{ gridTemplateColumns: `repeat(${n}, 1fr)` }}>
        {Array.from({ length: n * n }, (_, i) => {
          const on = cells.includes(i);
          return (
            <button
              key={i}
              data-spider={i}
              onClick={() => {
                buzz(12);
                setCells(on ? cells.filter((c) => c !== i) : cells.length < 4 ? [...cells, i] : cells);
              }}
              className={`sticker-sm text-3xl ${on ? "bg-sun" : "bg-night-3"}`}
            >
              {on ? "🕷️" : "🕸️"}
            </button>
          );
        })}
      </div>
      <button disabled={cells.length !== 4} onClick={() => onDone(cells)} className="btn-primary">
        Готово ({cells.length}/4)
      </button>
    </div>
  );
}

function NumberInput({ title, unit, decimal, onDone }: { title: string; unit: string; decimal?: boolean; onDone: (n: string) => void }) {
  const [v, setV] = useState("");
  return (
    <form
      className="flex flex-1 flex-col justify-center gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (v.trim()) onDone(v);
      }}
    >
      <p className="font-display text-center text-2xl font-black">{title}</p>
      <div className="flex items-center gap-3">
        <input
          autoFocus
          inputMode={decimal ? "decimal" : "numeric"}
          value={v}
          onChange={(e) => setV(e.target.value.replace(decimal ? /[^\d.,\-\s]/g : /\D/g, "").slice(0, 14))}
          className="input text-center text-3xl"
          placeholder="?"
        />
        {unit && <span className="font-display text-2xl font-black">{unit}</span>}
      </div>
      <button disabled={!v.trim()} className="btn-primary">
        Відповісти
      </button>
    </form>
  );
}

function TextInput({ onDone }: { onDone: (s: string) => void }) {
  const [v, setV] = useState("");
  return (
    <form
      className="flex flex-1 flex-col justify-center gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (v.trim()) onDone(v);
      }}
    >
      <Title emoji="🔁" text="Слово з екрана — навпаки" />
      <input autoFocus autoComplete="off" autoCorrect="off" spellCheck={false} value={v} onChange={(e) => setV(e.target.value.slice(0, 20))} className="input text-center text-3xl uppercase" placeholder="…" />
      <button disabled={!v.trim()} className="btn-primary">
        Готово
      </button>
    </form>
  );
}

function SpinInput({ waiting, onCount }: { waiting: boolean; onCount: (n: number) => void }) {
  const count = useRef(0);
  const sent = useRef(0);
  const [shown, setShown] = useState(0);
  useEffect(() => {
    const id = setInterval(() => {
      if (count.current !== sent.current) {
        sent.current = count.current;
        onCount(count.current);
      }
    }, 250);
    return () => clearInterval(id);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="flex flex-1 flex-col justify-center gap-6">
      <Title emoji="🧶" text={waiting ? "Приготуйтеся…" : "Крутіть! Тисніть часто!"} />
      <motion.button
        data-spin
        disabled={waiting}
        onPointerDown={() => {
          count.current++;
          setShown(count.current);
          buzz(8);
        }}
        animate={{ rotate: shown * 25 }}
        className="sticker font-display mx-auto flex h-64 w-64 items-center justify-center rounded-full bg-sun text-8xl disabled:opacity-40"
      >
        🧶
      </motion.button>
      <p className="font-display text-center text-5xl font-black">{shown}</p>
    </div>
  );
}

function KeysInput({ waiting, onPress }: { waiting: boolean; onPress: (k: number) => void }) {
  const [last, setLast] = useState<number | null>(null);
  return (
    <div className="flex flex-1 flex-col justify-center gap-4">
      <Title emoji="🗝️" text={waiting ? "Дивіться на ключі на екрані" : "Тисніть той, що світиться!"} />
      <div className="grid grid-cols-3 gap-3">
        {NIGHT_KEY_EMOJI.map((e, i) => (
          <button
            key={i}
            data-key={i}
            disabled={waiting}
            onPointerDown={() => {
              buzz(15);
              setLast(i);
              setTimeout(() => setLast((x) => (x === i ? null : x)), 250);
              onPress(i);
            }}
            className={`sticker flex aspect-square items-center justify-center text-6xl transition active:scale-90 disabled:opacity-40 ${last === i ? "bg-sun" : "bg-night-3"}`}
          >
            {e}
          </button>
        ))}
      </div>
    </div>
  );
}

// ---------- Фінал ----------

function FinalPicks({ g, priv, send, meId }: { g: NightPublic; priv: NightPrivate | null; send: Send; meId: string }) {
  const f = g.final!;
  const [picks, setPicks] = useState<number[]>(priv?.finalPicks ?? []);
  const done = g.done.includes(meId);
  const toggle = (i: number) => {
    if (done) return;
    buzz(12);
    const next = picks.includes(i) ? picks.filter((x) => x !== i) : [...picks, i];
    setPicks(next);
    send({ type: "final", picks: next });
  };
  return (
    <div className="flex flex-1 flex-col gap-3">
      <p className="font-display text-outline text-center text-2xl font-black text-sun">{f.category}</p>
      <p className="text-center text-sm font-bold text-cream/60">✅ влучне — крок уперед, ❌ хибне — крок назад</p>
      <div className="grid flex-1 grid-cols-2 gap-3">
        {f.words.map((w, i) => (
          <button
            key={i}
            data-word={i}
            onClick={() => toggle(i)}
            className={`sticker font-display px-2 py-4 text-xl font-black transition active:scale-95 ${picks.includes(i) ? "bg-mint text-ink" : "bg-night-3"} ${done ? "opacity-70" : ""}`}
          >
            {picks.includes(i) ? "✓ " : ""}
            {w}
          </button>
        ))}
      </div>
      <button data-run disabled={done} onClick={() => send({ type: "final", picks, done: true })} className="btn-primary">
        {done ? "Чекаємо на інших…" : `Біжимо! (${picks.length})`}
      </button>
    </div>
  );
}
