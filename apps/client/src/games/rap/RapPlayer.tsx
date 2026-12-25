import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { motion } from "framer-motion";
import {
  GameMsg,
  RAP_BEATS,
  RAP_BRAVE_BONUS,
  RAP_CROWD_LEVEL,
  RAP_FACT_MAX,
  RAP_FEAT_POINTS,
  RAP_GROOVE_WINDOW,
  RAP_LINE_MAX,
  RAP_OHO_POINTS,
  RAP_WORD_MAX,
  rapLineText,
  rapRhymes,
  type RapMode,
  type RapPrivate,
  type RapPublic,
} from "@vechirka/shared";
import { useGamePublic } from "../../lib/useGame";
import { Timer } from "../../components/Timer";
import { buzz } from "../../lib/sfx";
import { FinalPlayer } from "../Final";
import { MiniScores, Watch } from "../common";
import type { PlayerGameProps } from "../types";
import { Cap, Crown, Mic, Pen, Vinyl } from "./art";
import { currentBar, useElapsed, useTick } from "./flow";
import { ROUND_ART } from "./RapHost";
import "./rap.css";

type Send = (action: object) => void;

const ART = "h-28 w-28";

export function RapPlayer({ room, state, players, me, priv }: PlayerGameProps<RapPrivate>) {
  const g = useGamePublic<RapPublic>(state);
  if (!g) return null;
  const send: Send = (action) => room.send(GameMsg.Action, action);
  const myNick = g.nicks[me.id];

  switch (g.phase) {
    case "nick":
      if (!myNick && priv?.nickOptions) return <NickPicker g={g} priv={priv} send={send} />;
      if (priv?.facts) return <Dossier key={priv.facts.map((f) => f.id).join()} g={g} priv={priv} send={send} />;
      return <Watch room={room} emoji={<Cap className="h-24 w-36" />} title={myNick ? `Ти — ${myNick}` : "Зачекай"} text="Інші ще готуються до виходу" />;
    case "roundIntro": {
      const Art = ROUND_ART[g.roundInfo?.kind ?? "blind"];
      const mine = g.battles.find((b) => b.includes(me.id));
      const against = g.roundInfo?.kind === "battle" && mine ? mine.filter((id) => id !== me.id).map((id) => g.nicks[id]) : [];
      return (
        <Watch
          room={room}
          emoji={<Art className={ART} />}
          title={`Раунд ${g.round}: ${g.roundInfo?.title ?? ""}`}
          text={against.length ? `Проти тебе ${against.join(" і ")}` : g.roundInfo?.text}
        />
      );
    }
    case "write":
      if (priv?.blanks.length) return <Blind g={g} priv={priv} send={send} />;
      if (priv?.tasks.length) return <Rhymes key={`${g.round}-${g.step}`} g={g} priv={priv} send={send} />;
      return <Watch room={room} emoji={<Pen className={ART} />} title="Зачекай трохи" text="Інші пишуть" />;
    case "stage":
    case "perform":
      return <OnStage g={g} meId={me.id} paused={!!state.paused} ohoLeft={priv?.ohoLeft ?? 0} send={send} />;
    case "vote":
      if (!g.actors.includes(me.id)) return <Watch room={room} emoji={<Mic className={ART} />} title="Зал вирішує" text="Двоє зі сцени не голосують" />;
      return <Vote g={g} priv={priv} send={send} />;
    case "result": {
      const r = g.results.find((x) => x.author === me.id);
      if (!r) return <Watch room={room} emoji={<Mic className={ART} />} title="Є переможець!" text="Дивись на екран" />;
      const extra = [r.rhyme && "рима", r.oho && "«Ого!»", r.crowd && "зал у ритмі", r.brave && "живий звук"].filter(Boolean).join(", ");
      return (
        <Watch
          room={room}
          emoji={r.winner ? <Crown className="h-24 w-32" /> : <Vinyl className={ART} />}
          title={`+${r.points.toLocaleString("uk")}`}
          text={`${r.winner ? "Перемога за тобою" : `Голосів: ${r.voters.length}`}${extra ? ` · Бонуси: ${extra}` : ""}`}
        />
      );
    }
    case "scores":
      return (
        <Watch room={room} emoji={<Vinyl className={ART} />} title="Рахунок">
          <MiniScores players={players} />
        </Watch>
      );
    case "final":
      return <FinalPlayer players={players} me={me} room={room} awards={g.awards} />;
    default:
      return <Watch room={room} emoji={<Mic className={ART} />} title="Дивись на екран" text="Зараз пояснимо правила — і почнемо!" />;
  }
}

function Top({ g, title, children }: { g: RapPublic; title: string; children?: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <div className="min-w-0">
        <div className="font-display text-xl leading-tight font-black">{title}</div>
        {children && <div className="text-sm font-bold text-cream/70">{children}</div>}
      </div>
      <Timer timer={g.timer} serverNow={g.serverNow} size={52} />
    </div>
  );
}

const useErrorBuzz = (error: string | null) =>
  useEffect(() => {
    if (error) buzz([60, 40, 60]);
  }, [error]);

// ---------- Псевдонім ----------

function NickPicker({ g, priv, send }: { g: RapPublic; priv: RapPrivate; send: Send }) {
  const opts = priv.nickOptions!;
  const [prefix, setPrefix] = useState(opts.prefixes[0].id);
  const [suffix, setSuffix] = useState(opts.suffixes[0]);
  // Нові варіанти після перемішування — обираємо перші з них
  useEffect(() => {
    if (!opts.prefixes.some((p) => p.id === prefix)) setPrefix(opts.prefixes[0].id);
    if (!opts.suffixes.includes(suffix)) setSuffix(opts.suffixes[0]);
  }, [opts.prefixes.map((p) => p.id).join(), opts.suffixes.join()]); // eslint-disable-line react-hooks/exhaustive-deps
  useErrorBuzz(priv.error);
  const text = `${opts.prefixes.find((p) => p.id === prefix)?.text ?? ""} ${suffix}`;
  const taken = priv.takenNicks.includes(text);

  return (
    <div className="flex flex-1 flex-col gap-3">
      <Top g={g} title="Обери псевдонім" />
      <motion.div
        key={text}
        initial={{ scale: 0.85, rotate: -3 }}
        animate={{ scale: 1, rotate: -1 }}
        className={`sticker px-4 py-2 text-center ${taken ? "bg-night-3 text-cream/60" : "bg-sun text-ink"}`}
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
        <button type="button" className="btn-secondary px-4" onClick={() => send({ type: "reroll" })} aria-label="Інші варіанти">
          <svg viewBox="0 0 24 24" className="h-7 w-7" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M3 7h4l10 10h4M3 17h4l3-3M14 10l3-3h4M18 4l3 3-3 3M18 14l3 3-3 3" />
          </svg>
        </button>
        <button className="btn-primary flex-1 py-3 text-2xl" disabled={taken} onClick={() => send({ type: "nick", prefix, suffix })} data-testid="nick-ok">
          Це я!
        </button>
      </div>
    </div>
  );
}

function Half({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="mb-1 text-sm font-black tracking-wide text-cream/60 uppercase">{title}</div>
      <div className="flex flex-wrap gap-1.5">{children}</div>
    </div>
  );
}

function Pill({ on, onClick, children, testid }: { on: boolean; onClick: () => void; children: React.ReactNode; testid?: string }) {
  return (
    <button
      onClick={onClick}
      data-testid={testid}
      className={`sticker-sm px-2.5 py-1 text-base font-black transition active:translate-y-0.5 ${on ? "bg-pink text-ink" : "bg-night-2 text-cream"}`}
    >
      {children}
    </button>
  );
}

// ---------- Досьє ----------

function Dossier({ g, priv, send }: { g: RapPublic; priv: RapPrivate; send: Send }) {
  const facts = priv.facts!;
  const [text, setText] = useState(() => facts.map(() => ""));
  const empty = text.every((t) => !t.trim());
  return (
    <form
      className="flex flex-1 flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        send({ type: "facts", facts: text });
      }}
    >
      <Top g={g} title="Досьє">
        Зізнавайся: у батлі це почує суперник
      </Top>
      {facts.map((f, i) => (
        <Field key={f.id} q={f.q} hint={f.hint} value={text[i]} max={RAP_FACT_MAX} testid={`fact-${i}`} last={i === facts.length - 1} onChange={(v) => setText((t) => t.map((x, k) => (k === i ? v : x)))} />
      ))}
      <p className="text-center text-sm font-bold text-cream/60">Можна вигадати, а можна й промовчати</p>
      <button className="btn-primary mt-auto py-3 text-xl" data-testid="facts-ok">
        {empty ? "Мовчу як риба" : "Зізнаюсь"}
      </button>
    </form>
  );
}

function Field({ q, hint, value, max, onChange, testid, last }: { q: string; hint: string; value: string; max: number; onChange: (v: string) => void; testid: string; last?: boolean }) {
  return (
    <label className="sticker-sm flex flex-col gap-0.5 bg-night-2 px-3 py-1.5">
      <span className="flex flex-wrap items-baseline justify-between gap-x-2">
        <span className="font-display text-xl leading-tight font-black text-sun">{q}</span>
        <span className="text-sm font-bold text-cream/60">{hint}</span>
      </span>
      <input data-alb="text" className="input" value={value} maxLength={max} autoComplete="off" enterKeyHint={last ? "done" : "next"} data-testid={testid} onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}

// ---------- «Наосліп»: слова, фіт, голос і біт ----------

function Blind({ g, priv, send }: { g: RapPublic; priv: RapPrivate; send: Send }) {
  const [words, setWords] = useState<string[]>(() => priv.blanks.map((b) => b.value ?? ""));
  const editing = !priv.verse;
  const [guest, setGuest] = useState("");
  const [noFeat, setNoFeat] = useState(false);
  useErrorBuzz(priv.error);

  // Питання по одному: на екрані телефону лишається місце для клавіатури
  const [at, setAt] = useState(0);
  const last = at === priv.blanks.length - 1;
  useEffect(() => {
    if (editing) setAt(0);
  }, [editing]);

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!words[at]?.trim()) return;
    if (!last) return setAt(at + 1);
    const empty = words.findIndex((w) => !w.trim());
    if (empty >= 0) setAt(empty);
    else send({ type: "words", words });
  }

  if (editing) {
    const b = priv.blanks[at];
    return (
      <form onSubmit={submit} className="flex flex-1 flex-col gap-3">
        <Top g={g} title={`Слово ${at + 1} з ${priv.blanks.length}`}>
          {priv.rivalNick ? `Це дис. Ціль: ${priv.rivalNick}` : "Відповідай саме на питання — тоді все зійдеться"}
        </Top>
        <div className="flex gap-1.5">
          {words.map((w, i) => (
            <button key={i} type="button" aria-label={`Слово ${i + 1}`} onClick={() => setAt(i)} className="flex-1 py-1.5">
              <span className={`block h-2.5 rounded-full ${i === at ? "bg-sun" : w.trim() ? "bg-mint" : "bg-night-3"}`} />
            </button>
          ))}
        </div>
        <label className="sticker flex flex-col gap-2 bg-night-2 p-4">
          <span className="font-display text-3xl leading-tight font-black text-sun">{b.q}</span>
          <span className="text-lg font-bold text-cream/70">{b.hint}</span>
          <input
            data-alb="text"
            className="input"
            value={words[at] ?? ""}
            maxLength={RAP_WORD_MAX}
            autoComplete="off"
            enterKeyHint={last ? "done" : "next"}
            data-testid={`blank-${at}`}
            data-total={priv.blanks.length}
            onChange={(e) => setWords((ws) => ws.map((x, k) => (k === at ? e.target.value : x)))}
          />
        </label>
        {priv.error && <div className="text-center font-bold text-buoy">{priv.error}</div>}
        <div className="flex gap-2">
          {at > 0 && (
            <button type="button" className="btn-ghost px-4 py-3" onClick={() => setAt(at - 1)}>
              Назад
            </button>
          )}
          <button className="btn-primary flex-1 py-3 text-xl" disabled={!words[at]?.trim()} data-testid={last ? "words-ok" : "words-next"}>
            {last ? "Скласти трек" : "Далі"}
          </button>
        </div>
      </form>
    );
  }

  const f = priv.feat;
  if (f && !f.word && !noFeat && !priv.mode)
    return (
      <form
        className="flex flex-1 flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (guest.trim()) send({ type: "feat", word: guest });
        }}
      >
        <Top g={g} title="Твій трек готовий" />
        <div className="sticker -rotate-1 bg-pink p-4 text-ink">
          <div className="font-display text-2xl font-black">{f.diss ? "Диверсія!" : "Тебе кличуть на фіт!"}</div>
          <p className="mt-1 font-bold">
            {f.diss ? (
              <>
                <b>{f.nick}</b> пише дис на тебе. Підміни там одне слово!
              </>
            ) : (
              <>
                Підміни одне слово в треку <b>{f.nick}</b>. На сцені буде сюрприз.
              </>
            )}
          </p>
        </div>
        <Field q={f.q} hint={f.hint} value={guest} max={RAP_WORD_MAX} testid="feat-input" last onChange={setGuest} />
        <p className="text-center text-sm font-bold text-cream/60">+{RAP_FEAT_POINTS} тобі за кожен голос за цей трек</p>
        <div className="mt-auto flex gap-2">
          <button type="button" className="btn-ghost px-4 py-3" data-testid="feat-skip" onClick={() => setNoFeat(true)}>
            Без мене
          </button>
          <button className="btn-primary flex-1 py-3 text-xl" disabled={!guest.trim()} data-testid="feat-ok">
            Підмінити
          </button>
        </div>
      </form>
    );

  return (
    <div className="flex flex-1 flex-col gap-3" data-testid="verse">
      <Top g={g} title={`«${priv.verse!.title}»`}>
        Текст побачиш на сцені
      </Top>
      <Label>Біт</Label>
      <div className="-mt-1 flex flex-wrap gap-1.5 [&_button]:text-sm">
        {RAP_BEATS.map((b) => (
          <Pill key={b.id} on={priv.beat === b.id} onClick={() => send({ type: "beat", beat: b.id })} testid={`beat-${b.id}`}>
            {b.title}
          </Pill>
        ))}
      </div>
      <Label>{priv.mode ? "Хто читає (можна передумати)" : "Хто читає?"}</Label>
      <VoicePick mode={priv.mode} onPick={(mode) => send({ type: "mode", mode })} />
      <button className="btn-ghost mt-auto py-2 text-lg" onClick={() => send({ type: "edit" })}>
        Змінити слова
      </button>
    </div>
  );
}

const Label = ({ children }: { children: ReactNode }) => <div className="text-sm font-black tracking-wide text-cream/60 uppercase">{children}</div>;

function VoicePick({ mode, onPick, small }: { mode: RapMode | null; onPick: (m: RapMode) => void; small?: boolean }) {
  const options = [
    ["self", "Мій голос", `+${RAP_BRAVE_BONUS} за сміливість`],
    ["tts", "Голос гри", "читає ведучий"],
  ] as const;
  return (
    <div className="grid grid-cols-2 gap-2.5">
      {options.map(([id, title, text]) => (
        <button
          key={id}
          type="button"
          aria-pressed={mode === id}
          className={`sticker-sm flex flex-col items-center justify-center text-center ${small ? "px-2 py-1" : "gap-1 p-3"} ${mode === id ? "bg-sun text-ink" : "bg-night-2 text-cream"}`}
          onClick={() => onPick(id)}
          data-testid={`mode-${id}`}
        >
          {!small && (id === "self" ? <Mic className="h-11 w-11" /> : <Vinyl className="h-11 w-11" />)}
          <span className="font-display text-base leading-tight font-black">{title}</span>
          <span className="text-xs font-bold opacity-75">{text}</span>
        </button>
      ))}
    </div>
  );
}

// ---------- Сайфер і батл: допиши рядок у риму ----------

function Rhymes({ g, priv, send }: { g: RapPublic; priv: RapPrivate; send: Send }) {
  const battle = g.roundInfo?.kind === "battle";
  const [draft, setDraft] = useState(() => priv.tasks.map((t) => ({ pick: t.pick, text: t.text ?? "" })));
  const [mode, setMode] = useState<RapMode>(priv.mode ?? "tts");
  // Чи відкрито форму: після відправлення показуємо написане, але дозволяємо виправити
  const [open, setOpen] = useState(() => priv.tasks.some((t) => !t.text));
  const sent = priv.tasks.every((t) => t.text);
  useErrorBuzz(priv.error);
  useEffect(() => {
    if (sent) setOpen(false);
  }, [sent]);
  const set = (i: number, patch: Partial<{ pick: number; text: string }>) => setDraft((d) => d.map((x, k) => (k === i ? { ...x, ...patch } : x)));

  if (!open)
    return (
      <div className="flex flex-1 flex-col gap-3">
        <Top g={g} title="Записано!">
          {battle ? "Чекаємо на решту" : "Тримай обличчя: ніхто не знає, де твій рядок"}
        </Top>
        {priv.tasks.map((t, i) => (
          <div key={i} className="sticker bg-cream p-4 text-ink">
            <div className="font-bold opacity-70">{t.options[t.pick].text}</div>
            <div className="mt-1 text-lg font-black">{t.text}</div>
          </div>
        ))}
        <button className="btn-ghost mt-auto py-2 text-lg" onClick={() => setOpen(true)} data-testid="lines-edit">
          Переписати
        </button>
      </div>
    );

  return (
    <form
      className="flex flex-1 flex-col gap-2.5"
      onSubmit={(e) => {
        e.preventDefault();
        send({ type: "lines", lines: draft, ...(battle ? { mode } : {}) });
        if (sent) setOpen(false);
      }}
    >
      <Top g={g} title={!battle ? "Допиши в риму" : g.step === 1 ? "Твій дис" : "Твоя відповідь"}>
        {battle ? `Ціль: ${priv.rivalNick}` : "Хто автор — поки таємниця"}
      </Top>
      {priv.heard && (
        <div className="rounded-xl border-l-4 border-pink bg-night-2 px-3 py-2 text-sm font-bold" data-testid="heard">
          <span className="text-pink">{priv.heard.nick}</span>
          {priv.heard.lines.map((l, i) => (
            <div key={i}>{rapLineText(l)}</div>
          ))}
        </div>
      )}
      {priv.tasks.map((t, i) => {
        const d = draft[i];
        const o = t.options[d.pick];
        const ok = rapRhymes(d.text, o.ends, o.text);
        return (
          <div key={i} className="flex flex-col gap-1.5">
            {t.options.map((x, k) => (
              <button
                key={x.id}
                type="button"
                disabled={t.options.length === 1}
                onClick={() => set(i, { pick: k })}
                data-testid={`opener-${i}-${k}`}
                className={`sticker-sm px-3 py-1.5 text-left leading-snug font-black ${k === d.pick ? `bg-cream text-ink ${priv.heard ? "text-sm" : ""}` : "bg-night-2 text-sm text-cream/80"}`}
              >
                {x.text}
              </button>
            ))}
            <input data-alb="text" className="input !py-2.5" value={d.text} maxLength={RAP_LINE_MAX} autoComplete="off" placeholder="…а далі твоє" enterKeyHint="done" data-testid={`line-${i}`} onChange={(e) => set(i, { text: e.target.value })} />
            <div className="flex flex-wrap items-center gap-1.5">
              <span className={`rounded-md px-2 py-0.5 text-sm font-black ${ok ? "bg-mint text-ink" : "bg-night-3 text-cream/60"}`} data-testid={`rhyme-${i}`} data-ok={ok}>
                {ok ? "Рима є!" : "Рима?"}
              </span>
              {o.hints.slice(0, priv.heard ? 3 : priv.tasks.length > 1 ? 4 : 6).map((h) => (
                <button key={h} type="button" className="rounded-md border border-cream/30 px-1.5 py-0.5 text-sm font-bold text-cream/85" onClick={() => set(i, { text: `${d.text.trim()} ${h}`.trim().slice(0, RAP_LINE_MAX) })}>
                  {h}
                </button>
              ))}
            </div>
          </div>
        );
      })}
      {/* Голос обрано разом із дисом: відповідь читає той самий */}
      {battle && !priv.heard && <VoicePick small mode={mode} onPick={setMode} />}
      {priv.error && <div className="text-center font-bold text-buoy">{priv.error}</div>}
      <button className="btn-primary mt-auto py-2.5 text-xl" disabled={draft.some((d) => !d.text.trim())} data-testid="lines-ok">
        {battle ? "Кинути рядок" : "Готово"}
      </button>
    </form>
  );
}

// ---------- Виступ ----------

function OnStage({ g, meId, paused, ohoLeft, send }: { g: RapPublic; meId: string; paused: boolean; ohoLeft: number; send: Send }) {
  const p = g.performance;
  const elapsed = useElapsed(g, paused);
  const live = g.phase === "perform";
  useTick(live, 100);
  if (!p) return null;
  const mine = p.performers.includes(meId);
  const cur = live ? currentBar(p, elapsed()) : -1;
  const oho = p.kind === "battle" && (!mine || p.performers.length > 2);

  return (
    <div className="flex flex-1 flex-col gap-3">
      {mine ? <Prompter p={p} meId={meId} cur={cur} live={live} beat={Math.floor(elapsed() / p.beatMs)} /> : <Pad key={`${g.round}-${p.index}`} g={g} meId={meId} live={live && !paused} elapsed={elapsed} send={send} />}
      {oho && (
        <button
          className="btn-primary py-3 text-2xl"
          disabled={!live || ohoLeft <= 0}
          data-testid="oho"
          onClick={() => {
            buzz([20, 30, 40]);
            send({ type: "oho" });
          }}
        >
          Ого! <span className="text-base">{ohoLeft > 0 ? `лишилось ${ohoLeft}, +${RAP_OHO_POINTS} за панч` : "уже все роздано"}</span>
        </button>
      )}
    </div>
  );
}

/** Свій вихід: суфлер із рядком, який читати зараз, і двома наступними */
function Prompter({ p, meId, cur, live, beat }: { p: NonNullable<RapPublic["performance"]>; meId: string; cur: number; live: boolean; beat: number }) {
  const self = p.bars.find((b) => b.by === meId)?.mode === "self";
  const next = p.bars.findIndex((b, i) => i >= Math.max(0, cur) && b.by === meId);
  const speaking = cur >= 0 && p.bars[cur].by === meId;
  if (!self)
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center">
        <Vinyl className={`${ART} ${live ? "motion-safe:animate-spin [animation-duration:4s]" : ""}`} />
        <div className="font-display text-3xl font-black text-sun">Твій вихід</div>
        <p className="text-lg font-bold text-cream/70">Читає гра. Приймай овації</p>
      </div>
    );
  return (
    <div className="flex flex-1 flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <div className="font-display text-2xl font-black text-sun">{!live ? "Твій вихід!" : cur < 0 ? "Готуйся…" : speaking ? "Читай!" : "Слухай, скоро ти"}</div>
        <span className="mc-dots text-xl">
          {[0, 1, 2, 3].map((k) => (
            <i key={k} data-on={live && beat % 4 === k} />
          ))}
        </span>
      </div>
      <div className="sticker flex flex-1 flex-col gap-3 bg-cream p-4 text-ink" data-testid="prompter">
        {next < 0 ? (
          <div className="m-auto font-display text-2xl font-black">Усе! Твоя частина готова</div>
        ) : (
          p.bars
            .map((b, i) => ({ b, i }))
            .filter(({ b, i }) => i >= next && b.by === meId)
            .slice(0, 4)
            .map(({ b, i }) => (
              <div key={i} className={`leading-snug transition-all ${i === cur ? "text-2xl font-black" : "text-lg font-bold opacity-55"}`}>
                {rapLineText(b.line)}
              </div>
            ))
        )}
      </div>
    </div>
  );
}

/** Плескай у долю. Телефон міряє, наскільки дотик близько до удару, і підлаштовується під затримку телевізора */
function Pad({ g, meId, live, elapsed, send }: { g: RapPublic; meId: string; live: boolean; elapsed: () => number; send: Send }) {
  const p = g.performance!;
  const ring = useRef<HTMLSpanElement>(null);
  const [hit, setHit] = useState<{ ok: boolean; n: number } | null>(null);
  /** Звичне запізнення дотиків, у долях: звук ТВ доходить не миттєво */
  const bias = useRef(0);
  const mine = g.groove[meId] ?? 0;
  useEffect(() => {
    if (!live) return;
    let raf = 0;
    const loop = () => {
      const beat = elapsed() / p.beatMs;
      const f = beat - Math.floor(beat);
      if (ring.current) {
        ring.current.style.transform = `scale(${1.75 - f * 0.75})`;
        ring.current.style.opacity = String(0.15 + f * 0.85);
      }
      raf = requestAnimationFrame(loop);
    };
    loop();
    return () => cancelAnimationFrame(raf);
  }, [live, p.beatMs]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!hit) return;
    const id = setTimeout(() => setHit(null), 220);
    return () => clearTimeout(id);
  }, [hit]);

  function tap() {
    if (!live) return;
    const beat = elapsed() / p.beatMs;
    const off = beat - Math.round(beat);
    const ok = Math.abs(off - bias.current) <= RAP_GROOVE_WINDOW;
    if (Math.abs(off) < 0.42) bias.current = Math.min(0.24, Math.max(-0.12, bias.current * 0.8 + off * 0.2));
    if (ok) {
      send({ type: "groove" });
      buzz(18);
    }
    setHit({ ok, n: (hit?.n ?? 0) + 1 });
  }

  const title = p.kind === "cypher" ? `Сайфер, коло ${p.index}` : p.performers.map((id) => g.nicks[id]).join(" проти ");
  return (
    <>
      <div className="text-center">
        <div className="font-display text-xl leading-tight font-black text-sun">{title}</div>
        <div className="text-base font-bold text-cream/70">{live ? "Плескай у долю, коли коло стискається" : "Зараз почнеться. Готуй долоні"}</div>
      </div>
      <button type="button" className="mc-pad" data-testid="groove" data-hit={hit ? (hit.ok ? "yes" : "no") : ""} onPointerDown={tap}>
        <span ref={ring} className="mc-ring" />
        <span className="mc-core">{hit ? (hit.ok ? "У ритм!" : "Повз") : "Плескай"}</span>
      </button>
      <div>
        <div className="flex justify-between text-sm font-black">
          <span>Твій ритм</span>
          <span>{mine >= RAP_CROWD_LEVEL ? "бонус твій!" : `${mine}%`}</span>
        </div>
        <div className="relative mt-1 h-4 overflow-hidden rounded-md bg-night-3">
          <div className={`h-full transition-[width] ${mine >= RAP_CROWD_LEVEL ? "bg-mint" : "bg-sun"}`} style={{ width: `${mine}%` }} />
          <span className="absolute top-0 h-full w-0.5 bg-cream" style={{ left: `${RAP_CROWD_LEVEL}%` }} />
        </div>
      </div>
    </>
  );
}

// ---------- Голосування ----------

function Vote({ g, priv, send }: { g: RapPublic; priv: RapPrivate | null; send: Send }) {
  const own = priv?.own ?? [];
  const votes = priv?.myVotes ?? [];
  const kind = g.roundInfo?.kind;
  const need = Math.min(g.votesEach, g.ballot.filter((b) => !own.includes(b.id)).length);
  return (
    <div className={`flex flex-1 flex-col ${g.ballot.length > 6 ? "gap-1.5" : "gap-2.5"}`}>
      <Top g={g} title={kind === "blind" ? "Чий трек найкращий?" : kind === "cypher" ? "Чия рима найкраща?" : "Хто бере батл?"}>
        {need > 1 ? `Голосів: ${votes.length} з ${need}` : kind === "cypher" ? g.opener : "Один голос"}
      </Top>
      {g.ballot.map((b, i) => {
        // Свого варіанта в списку немає: за себе не голосують
        if (own.includes(b.id)) return null;
        const on = votes.includes(b.id);
        const lines = kind === "cypher" ? b.lines : kind === "battle" ? [b.lines[1], b.lines[3]].filter(Boolean) : [];
        return (
          <button
            key={b.id}
            onClick={() => {
              buzz(20);
              send({ type: "vote", id: b.id });
            }}
            data-vote={b.id}
            data-alb={`opt-${i}`}
            aria-pressed={on}
            className={`sticker-sm flex flex-col items-start px-3 text-left text-ink ${g.ballot.length > 6 ? "py-1" : "gap-0.5 py-2"} ${on ? "bg-sun" : "bg-cream"}`}
          >
            {b.author && <span className="font-display w-full truncate text-lg leading-tight font-black">{g.nicks[b.author]}</span>}
            {b.title && <span className="text-sm font-bold opacity-70">«{b.title}»</span>}
            {lines.map((l, k) => (
              <span key={k} className="leading-snug font-bold">
                {rapLineText(l)}
              </span>
            ))}
          </button>
        );
      })}
    </div>
  );
}
