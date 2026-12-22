import { useEffect, useState, type FormEvent } from "react";
import { motion } from "framer-motion";
import { GameMsg, RAP_BRAVE_BONUS, RAP_FEAT_POINTS, RAP_WORD_MAX, type RapPrivate, type RapPublic } from "@vechirka/shared";
import { useGamePublic } from "../../lib/useGame";
import { Timer } from "../../components/Timer";
import { buzz } from "../../lib/sfx";
import { FinalPlayer } from "../Final";
import { MiniScores, Watch } from "../common";
import type { PlayerGameProps } from "../types";
import { VerseLine, currentLine, usePhaseClock } from "./RapHost";

type Send = (action: object) => void;

export function RapPlayer({ room, state, players, me, priv }: PlayerGameProps<RapPrivate>) {
  const g = useGamePublic<RapPublic>(state);
  if (!g) return null;
  const send: Send = (action) => room.send(GameMsg.Action, action);
  const myNick = g.nicks[me.id];

  switch (g.phase) {
    case "nick":
      if (myNick || !priv?.nickOptions)
        return (
          <Watch room={room} emoji="🧢" title={myNick ? `Ти — ${myNick}` : "Зачекай"} text="Чекаємо, поки інші оберуть псевдоніми" />
        );
      return <NickPicker g={g} priv={priv} send={send} />;
    case "roundIntro":
      return <Watch room={room} emoji={g.roundInfo?.emoji ?? "🎤"} title={`Раунд ${g.round}: ${g.roundInfo?.title ?? ""}`} text={g.roundInfo?.text} />;
    case "write":
      if (!priv?.blanks.length) return <Watch room={room} emoji="⏳" title="Зачекай трохи" text="Інші пишуть треки" />;
      return <Write g={g} priv={priv} send={send} />;
    case "stage":
    case "perform":
      return <OnStage g={g} meId={me.id} send={send} />;
    case "vote":
      if (!g.actors.includes(me.id)) return <Watch room={room} emoji="🗳️" title="Голосують інші" />;
      return <Vote g={g} meId={me.id} myVotes={priv?.myVotes ?? []} send={send} />;
    case "result": {
      const r = g.results.find((x) => x.author === me.id);
      return (
        <Watch
          room={room}
          emoji={r?.winner ? "👑" : r?.voters.length ? "🎉" : "🫡"}
          title={r ? `+${r.points.toLocaleString("uk")}` : "Результати"}
          text={r ? (r.winner ? "Твій трек — хіт раунду!" : `Голосів: ${r.voters.length}`) : undefined}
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

// ---------- Псевдонім ----------

function NickPicker({ g, priv, send }: { g: RapPublic; priv: RapPrivate; send: Send }) {
  const opts = priv.nickOptions!;
  const [prefix, setPrefix] = useState(opts.prefixes[0].id);
  const [suffix, setSuffix] = useState(opts.suffixes[0]);
  // Нові варіанти після «🎲» — обираємо перші з них
  useEffect(() => {
    if (!opts.prefixes.some((p) => p.id === prefix)) setPrefix(opts.prefixes[0].id);
    if (!opts.suffixes.includes(suffix)) setSuffix(opts.suffixes[0]);
  }, [opts.prefixes.map((p) => p.id).join(), opts.suffixes.join()]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (priv.error) buzz([60, 40, 60]);
  }, [priv.error]);
  const text = `${opts.prefixes.find((p) => p.id === prefix)?.text ?? ""} ${suffix}`;
  const taken = priv.takenNicks.includes(text);

  return (
    <div className="flex flex-1 flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <div className="font-display text-xl font-black">Обери псевдонім 🧢</div>
        <Timer timer={g.timer} serverNow={g.serverNow} size={56} />
      </div>
      <motion.div
        key={text}
        initial={{ scale: 0.85, rotate: -3 }}
        animate={{ scale: 1, rotate: -1 }}
        className={`sticker px-4 py-4 text-center ${taken ? "bg-night-3 text-cream/60" : "bg-sun text-ink"}`}
        data-testid="nick-preview"
      >
        <div className="font-display text-3xl font-black">{text}</div>
        {taken && <div className="text-sm font-bold">вже зайнято — обери інше</div>}
      </motion.div>
      <Half title="Атрибут репера">
        {opts.prefixes.map((p) => (
          <Pill key={p.id} on={p.id === prefix} onClick={() => setPrefix(p.id)} testid={`prefix-${p.id}`}>
            {p.text}
          </Pill>
        ))}
      </Half>
      <Half title="Щось дивне">
        {opts.suffixes.map((s) => (
          <Pill key={s} on={s === suffix} onClick={() => setSuffix(s)} testid={`suffix-${s}`}>
            {s}
          </Pill>
        ))}
      </Half>
      {priv.error && <div className="text-center font-bold text-buoy">{priv.error}</div>}
      <div className="mt-auto flex gap-3">
        <button className="btn-secondary px-4 text-2xl" onClick={() => send({ type: "reroll" })} aria-label="Інші варіанти">
          🎲
        </button>
        <button className="btn-primary flex-1 py-3 text-2xl" disabled={taken} onClick={() => send({ type: "nick", prefix, suffix })} data-testid="nick-ok">
          Це я! 🎤
        </button>
      </div>
    </div>
  );
}

function Half({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="mb-2 text-sm font-black tracking-wide text-cream/60 uppercase">{title}</div>
      <div className="flex flex-wrap gap-2">{children}</div>
    </div>
  );
}

function Pill({ on, onClick, children, testid }: { on: boolean; onClick: () => void; children: React.ReactNode; testid?: string }) {
  return (
    <button
      onClick={onClick}
      data-testid={testid}
      className={`sticker-sm px-3 py-2 text-lg font-black transition active:translate-y-0.5 ${on ? "bg-pink text-ink" : "bg-night-2 text-cream"}`}
    >
      {children}
    </button>
  );
}

// ---------- Слова і вибір голосу ----------

function Write({ g, priv, send }: { g: RapPublic; priv: RapPrivate; send: Send }) {
  const [words, setWords] = useState<string[]>(() => priv.blanks.map((b) => b.value ?? ""));
  const editing = !priv.verse;
  const [guest, setGuest] = useState("");
  const [noFeat, setNoFeat] = useState(false);
  useEffect(() => {
    if (priv.error) buzz([60, 40, 60]);
  }, [priv.error]);
  useEffect(() => {
    if (!editing) buzz([20, 40, 20]);
  }, [editing]);

  function submit(e: FormEvent) {
    e.preventDefault();
    send({ type: "words", words });
  }

  const header = (
    <div className="flex items-center justify-between gap-3">
      <div>
        <div className="font-display text-2xl font-black">{editing ? "Впиши слова ✍️" : "Твій трек готовий 🔥"}</div>
        {priv.rivalNick && (
          <div className="text-sm font-bold text-cream/70">
            Суперник: <span className="text-pink">{priv.rivalNick}</span> 🥊
          </div>
        )}
      </div>
      <Timer timer={g.timer} serverNow={g.serverNow} size={56} />
    </div>
  );

  if (!editing && priv.feat && !priv.feat.word && !noFeat && !priv.mode)
    return (
      <form
        className="flex flex-1 flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (guest.trim()) send({ type: "feat", word: guest });
        }}
      >
        {header}
        <div className="sticker -rotate-1 bg-pink p-4 text-ink">
          <div className="font-display text-2xl font-black">{priv.feat.diss ? "Диверсія! 😈" : "Тебе кличуть на фіт! 🤝"}</div>
          <p className="mt-1 font-bold">
            {priv.feat.diss ? (
              <>
                <b>{priv.feat.nick}</b> пише дис на тебе. Підміни там одне слово!
              </>
            ) : (
              <>
                Підміни одне слово в треку <b>{priv.feat.nick}</b>. Автор дізнається лише на сцені.
              </>
            )}
          </p>
        </div>
        <label className="sticker-sm flex flex-col gap-1 bg-night-2 p-3">
          <span className="flex items-baseline justify-between gap-2">
            <span className="font-display text-2xl font-black text-sun">{priv.feat.q}</span>
            <span className="text-sm font-bold text-cream/60">{priv.feat.hint}</span>
          </span>
          <input
            data-alb="text"
            className="input"
            value={guest}
            maxLength={RAP_WORD_MAX}
            autoComplete="off"
            enterKeyHint="done"
            data-testid="feat-input"
            onChange={(e) => setGuest(e.target.value)}
          />
        </label>
        <p className="text-center text-sm font-bold text-cream/60">+{RAP_FEAT_POINTS * g.multiplier} тобі за кожен голос залу за цей трек</p>
        <div className="mt-auto flex gap-2">
          <button type="button" className="btn-ghost px-4 py-3" data-testid="feat-skip" onClick={() => setNoFeat(true)}>
            Без мене
          </button>
          <button className="btn-primary flex-1 py-3 text-xl" disabled={!guest.trim()} data-testid="feat-ok">
            Підмінити 🎤
          </button>
        </div>
      </form>
    );

  if (editing)
    return (
      <form onSubmit={submit} className="flex flex-1 flex-col gap-3">
        {header}
        <p className="text-sm font-bold text-cream/60">Вірша не видно — лише питання. Відповідай у тій формі, яку просить питання.</p>
        {priv.blanks.map((b, i) => (
          <label key={i} className="sticker-sm flex flex-col gap-1 bg-night-2 p-3">
            <span className="flex items-baseline justify-between gap-2">
              <span className="font-display text-2xl font-black text-sun">{b.q}</span>
              <span className="text-sm font-bold text-cream/60">{b.hint}</span>
            </span>
            <input
              data-alb="text"
              className="input"
              value={words[i] ?? ""}
              maxLength={RAP_WORD_MAX}
              autoComplete="off"
              enterKeyHint={i === priv.blanks.length - 1 ? "done" : "next"}
              data-testid={`blank-${i}`}
              onChange={(e) => setWords((w) => w.map((x, k) => (k === i ? e.target.value : x)))}
            />
          </label>
        ))}
        {priv.error && <div className="text-center font-bold text-buoy">{priv.error}</div>}
        <button className="btn-primary sticky bottom-3 mt-auto py-3 text-2xl" disabled={words.some((w) => !w.trim())} data-testid="words-ok">
          Скласти трек 🎶
        </button>
      </form>
    );

  return (
    <div className="flex flex-1 flex-col gap-3">
      {header}
      <motion.div
        initial={{ scale: 0.8, rotate: -4 }}
        animate={{ scale: 1, rotate: -1 }}
        className="sticker flex flex-col items-center gap-1 bg-cream p-5 text-center text-ink"
        data-testid="verse"
      >
        <div className="text-5xl">💿</div>
        <div className="font-display text-2xl font-black text-grape">«{priv.verse!.title}»</div>
        <div className="text-sm font-bold opacity-70">Трек складено! Що вийшло — сюрприз, текст з'явиться на сцені.</div>
      </motion.div>
      <div className="text-center font-display text-xl font-black">{priv.mode ? "Можна передумати, поки інші пишуть" : "Хто зачитає?"}</div>
      <div className="grid grid-cols-2 gap-3">
        <button
          className={`sticker flex flex-col items-center gap-1 p-3 text-ink ${priv.mode === "self" ? "bg-sun ring-4 ring-cream" : "bg-cream/80"}`}
          onClick={() => send({ type: "mode", mode: "self" })}
          data-testid="mode-self"
        >
          <span className="text-4xl">🎤</span>
          <span className="font-display text-lg font-black">Зачитаю я</span>
          <span className="text-xs font-bold">+{RAP_BRAVE_BONUS * g.multiplier} за сміливість</span>
        </button>
        <button
          className={`sticker flex flex-col items-center gap-1 p-3 text-ink ${priv.mode === "tts" ? "bg-sky ring-4 ring-cream" : "bg-cream/80"}`}
          onClick={() => send({ type: "mode", mode: "tts" })}
          data-testid="mode-tts"
        >
          <span className="text-4xl">🤖</span>
          <span className="font-display text-lg font-black">Хай читає гра</span>
          <span className="text-xs font-bold">голосом ведучого</span>
        </button>
      </div>
      <button className="btn-ghost mt-auto py-2 text-lg" onClick={() => send({ type: "edit" })}>
        ✏️ Змінити слова
      </button>
    </div>
  );
}

// ---------- Виступ ----------

function OnStage({ g, meId, send }: { g: RapPublic; meId: string; send: Send }) {
  const p = g.performance;
  const [taps, setTaps] = useState(0);
  const key = `${g.round}-${p?.index}-${g.phase}`;
  const elapsed = usePhaseClock(g, key);
  useEffect(() => setTaps(0), [p?.index, g.round]);
  if (!p) return null;
  const nick = g.nicks[p.author] ?? "";

  if (p.author === meId) {
    // Свій трек — суфлер з поточним рядком
    const cur = g.phase === "perform" ? currentLine(p, elapsed) : -1;
    return (
      <div className="flex flex-1 flex-col gap-3">
        <div className="font-display text-center text-3xl font-black text-sun">
          {g.phase === "stage" ? "Твій вихід! 🎤" : p.mode === "self" ? "Читай! 🎤" : "Гра читає твій трек 😎"}
        </div>
        {p.mode === "self" ? (
          <div className="sticker flex flex-col gap-1 bg-cream p-4 text-xl font-bold text-ink" data-testid="prompter">
            {p.lines.map((l, i) => (
              <div key={i} className={`transition ${i === cur ? "scale-[1.03] opacity-100" : i < cur ? "opacity-40" : "opacity-70"}`}>
                {i === cur && "▶ "}
                <VerseLine line={l} active={i <= cur} />
              </div>
            ))}
          </div>
        ) : (
          <p className="text-center text-lg font-bold text-cream/70">Слухай і насолоджуйся реакцією залу</p>
        )}
        <div className="mt-auto text-center text-2xl font-black">🔥 {p.hype}</div>
      </div>
    );
  }

  return (
    <div className="flex flex-1 flex-col items-center gap-4 text-center">
      <div className="text-lg font-bold text-cream/70">{g.phase === "stage" ? "Зараз на сцені" : "На сцені"}</div>
      <div className="font-display text-outline text-4xl font-black text-pink">{nick}</div>
      <div className="text-lg font-bold text-cream/70">Качає? Тисни!</div>
      <motion.button
        whileTap={{ scale: 0.85, rotate: -8 }}
        className="sticker my-auto flex h-56 w-56 items-center justify-center rounded-full bg-buoy text-8xl"
        data-testid="hype"
        onClick={() => {
          setTaps((t) => t + 1);
          buzz(15);
          send({ type: "hype" });
        }}
      >
        🔥
      </motion.button>
      <div className="text-xl font-black">Твоїх вогників: {taps}</div>
    </div>
  );
}

// ---------- Голосування ----------

function Vote({ g, meId, myVotes, send }: { g: RapPublic; meId: string; myVotes: string[]; send: Send }) {
  const others = g.ballot.filter((b) => b.author !== meId).length;
  const need = Math.min(g.votesEach, others);
  return (
    <div className="flex flex-1 flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <div>
          <div className="font-display text-2xl font-black">Найсмішніший трек? 🗳️</div>
          <div className="text-sm font-bold text-cream/70">
            Голосів: {myVotes.length}/{need}
          </div>
        </div>
        <Timer timer={g.timer} serverNow={g.serverNow} size={56} />
      </div>
      {g.ballot.map((b, i) => {
        const mine = b.author === meId;
        const on = myVotes.includes(b.author);
        return (
          <button
            key={b.author}
            disabled={mine}
            onClick={() => {
              buzz(20);
              send({ type: "vote", author: b.author });
            }}
            data-vote={b.author}
            data-alb={`opt-${i}`}
            className={`sticker flex flex-col items-start gap-1 p-3 text-left ${mine ? "bg-night-3 opacity-50" : on ? "bg-sun text-ink ring-4 ring-cream" : "bg-cream text-ink"}`}
          >
            <span className="font-display flex w-full items-center justify-between text-xl font-black">
              <span className="truncate">{g.nicks[b.author]}</span>
              <span>{mine ? "твій" : on ? "✔" : ""}</span>
            </span>
            <span className="text-sm font-bold opacity-70">«{b.title}»</span>
          </button>
        );
      })}
    </div>
  );
}
