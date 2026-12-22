import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  GameMsg,
  NIGHT_FLAMES,
  NIGHT_GHOST_STEPS,
  NIGHT_HIDEOUTS,
  NIGHT_KEY_EMOJI,
  NIGHT_MIRROR_SYMBOLS,
  NIGHT_OMENS,
  NIGHT_PATHS,
  NIGHT_POINTS,
  NIGHT_ROOMS,
  NIGHT_SPARKS,
  NIGHT_SPIDER_GRID,
  NIGHT_STEPS,
  type NightAction,
  type NightDir,
  type NightPrivate,
  type NightPublic,
  type NightTrialPrivate,
} from "@vechirka/shared";
import { useGamePublic } from "../../lib/useGame";
import { buzz } from "../../lib/sfx";
import { ReactionBar } from "../../components/Reactions";
import { FinalPlayer } from "../Final";
import type { PlayerGameProps } from "../types";
import type { PlayerView } from "../../lib/types";
import { useServerClock } from "../quiz/clock";
import { Candle, Defs, Door, Eyes, Face, Hideout, Rune } from "./art";
import { YardMap } from "./Yard";
import "./night.css";

type Send = (a: NightAction) => void;
type ById = Map<string, PlayerView>;

export function NightPlayer({ room, state, players, me, priv }: PlayerGameProps<NightPrivate>) {
  const g = useGamePublic<NightPublic>(state);
  if (!g) return null;
  if (g.phase === "final") return <FinalPlayer players={players} me={me} room={room} awards={g.awards} />;
  // Поки на ТВ триває хода, телефон не виказує, чим вона скінчиться
  const before = g.phase === "move" ? g.yard?.frames[0]?.flames : undefined;
  const flames = before ?? g.flames;
  const send: Send = (a) => room.send(GameMsg.Action, a);
  const ghost = !flames[me.id];
  const byId: ById = new Map(players.map((p) => [p.id, p]));
  const busy = g.phase === "question" || g.phase === "plan" || g.phase === "trial" || g.phase === "doors";
  return (
    <>
    <div className="nt-night" aria-hidden />
    <div className="nt nt-ph" data-ghost={ghost}>
      <Defs />
      <Status g={g} me={me} ghost={ghost} flames={flames[me.id] ?? 0} />
      <Screen g={g} me={me} ghost={ghost} byId={byId} players={players} priv={priv} send={send} />
      {!busy && <ReactionBar room={room} />}
    </div>
    </>
  );
}

interface ScreenProps {
  g: NightPublic;
  me: PlayerView;
  ghost: boolean;
  byId: ById;
  players: PlayerView[];
  priv: NightPrivate | null;
  send: Send;
}

function Status({ g, me, ghost, flames }: { g: NightPublic; me: PlayerView; ghost: boolean; flames: number }) {
  return (
    <div className="nt-s flex shrink-0 items-center justify-between" data-testid="night-status">
      <span className="flex items-center gap-1.5 font-bold">
        {ghost ? (
          <span style={{ color: "#b9d2c8" }}>
            {g.yard ? "Ти дух" : `Ти дух. Іскор: ${g.sparks[me.id] ?? 0} з ${NIGHT_SPARKS}`}
          </span>
        ) : (
          Array.from({ length: Math.max(NIGHT_FLAMES, flames) }, (_, i) => (
            <svg key={i} viewBox="0 0 20 30" className="h-6 w-4" aria-hidden>
              <path d="M10 1C19 13 18 22 10 28C2 22 1 13 10 1z" fill={i < flames ? "#f2a93b" : "none"} stroke={i < flames ? "#ffdf9c" : "#4b5a55"} strokeWidth="1.500" />
            </svg>
          ))
        )}
      </span>
      <span className="nt-dim">{g.garlic.includes(me.id) ? "Є часник" : g.marked === me.id && g.phase !== "doors" ? "На тебе хтось дивиться" : ""}</span>
    </div>
  );
}

/** Спокійний екран: малюнок, думка, пояснення */
function Note({ art, title, text, children }: { art?: ReactNode; title: string; text?: ReactNode; children?: ReactNode }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
      {art}
      <p className="nt-h2">{title}</p>
      {text && <p className="nt-p nt-dim max-w-xs">{text}</p>}
      {children}
    </div>
  );
}

const Watching = ({ red }: { red?: boolean }) => (
  <svg viewBox="0 0 80 40" className="w-44" aria-hidden>
    <Eyes x={40} y={20} s={1.7} red={red} />
  </svg>
);

function Screen(props: ScreenProps) {
  const { g, me, ghost, byId, priv, send } = props;
  switch (g.phase) {
    case "intro":
      return <Note art={<Candle flames={3} size={34} />} title="Це твоя свічка" text="Три помилки — і вона згасне. Дивись на великий екран, Гапка все пояснить." />;

    case "doors":
      return (
        <div className="flex flex-1 flex-col gap-3">
          {priv?.whisper && (
            <p className="nt-paper nt-p px-5 py-4 text-center font-bold italic" data-testid="whisper">
              {priv.whisper}
            </p>
          )}
          <p className="nt-s nt-dim text-center">{priv?.whisper ? "Це шепнули тільки тобі. Куди йдемо?" : "Куди йдемо?"}</p>
          <div className="grid flex-1 grid-cols-3 items-center gap-2">
            {g.doors.map((d, i) => (
              <button
                key={i}
                data-door={i}
                onClick={() => {
                  buzz(20);
                  send({ type: "door", index: i });
                }}
                className="flex flex-col items-center gap-2 rounded-lg px-1 py-3 transition active:scale-95"
                style={{ background: priv?.vote === i ? "#f2a93b38" : undefined, outline: priv?.vote === i ? "2px solid #f2a93b" : undefined }}
              >
                <Door number={["I", "II", "III"][i]} width={17} />
                <span className="nt-s leading-snug italic" style={{ fontSize: "0.78rem", minHeight: "4.2em" }}>
                  {d.sound}
                </span>
              </button>
            ))}
          </div>
        </div>
      );

    case "enter": {
      const info = NIGHT_ROOMS[g.room!];
      const mine = g.omen === "eye" && g.marked === me.id;
      return (
        <Note art={mine ? <Watching red /> : <Door open eyes width={24} />} title={info.title} text={info.rule}>
          {g.omen && (
            <p className="nt-s nt-red max-w-xs font-bold">
              {mine ? "Дивляться на тебе. Встоїш — потрійні бали, схибиш — мінус два вогники." : `${NIGHT_OMENS[g.omen].title}. ${g.omen === "eye" ? `Цього разу — ${byId.get(g.marked!)?.name}.` : NIGHT_OMENS[g.omen].text}`}
            </p>
          )}
        </Note>
      );
    }

    case "question":
      return <Asking {...props} />;

    case "reveal": {
      const ok = priv?.answer === g.question?.correct;
      return <Note art={<Candle flames={ok ? 3 : 0} size={26} />} title={ok ? `Правильно. +${g.gained[me.id] ?? 0}` : priv?.answer == null ? "Мовчання теж відповідь" : "Не те"} text={ok ? undefined : `Правильно: ${g.question?.options[g.question.correct ?? 0]}`} />;
    }

    case "trial":
      return <TrialScreen {...props} />;

    case "verdict": {
      const v = g.verdict!;
      const lost = v.burned[me.id] ?? 0;
      const [title, text] = v.died.includes(me.id)
        ? ["Свічка згасла", "Тепер ти дух. Грай далі: дві вдалі кімнати, і ти знову серед живих."]
        : v.revived.includes(me.id)
          ? ["Ти знову серед живих", "Вогник один. Бережи його."]
          : v.saved.includes(me.id)
            ? ["Часник уберіг", "Більше його немає."]
            : v.pardoned === me.id
              ? ["Гапка змилувалась", "Хтось же мусить лишитися живим."]
              : lost
                ? [lost > 1 ? "Мінус два вогники" : "Мінус вогник", v.results[me.id]]
                : v.passed.includes(me.id)
                  ? [`+${g.gained[me.id] ?? 0}`, v.garlic === me.id ? "Найкращий результат. Тобі дістався часник: він урятує вогник один раз." : v.results[me.id]]
                  : [ghost ? "Не вийшло" : "Обійшлося", v.results[me.id]];
      return <Note art={<Candle flames={g.flames[me.id] ?? 0} size={34} />} title={title} text={text} />;
    }

    case "yardIntro":
      return (
        <Note
          art={ghost ? <Face p={me} size={22} ghost /> : <Candle flames={g.flames[me.id]} size={34} />}
          title={ghost ? "Полюй на живих" : "До воріт і не озирайся"}
          text={ghost ? "Ти ходиш крізь стіни по два кроки. Наздожени живого — і забереш його свічку." : "Три кроки за хід. Телефон б'ється, мов серце, коли Мара поруч."}
        />
      );

    case "plan":
      return g.yard!.pos[me.id] ? <Planner key={g.yard!.turn} {...props} /> : <Outside g={g} me={me} />;

    case "move":
      return g.yard!.frames[0]?.pos[me.id] ? <Moved g={g} me={me} /> : <Outside g={g} me={me} />;
  }
  return null;
}

// ---------- Питання ----------

function Asking({ g, me, ghost, byId, priv, send }: ScreenProps) {
  const q = g.question!;
  const now = useServerClock(g.serverNow);
  const until = priv?.haunted?.until ?? 0;
  const [, wake] = useState(0);
  useEffect(() => {
    if (!until) return;
    buzz([80, 40, 120]);
    const id = setTimeout(() => wake((n) => n + 1), Math.max(0, until - now()) + 30);
    return () => clearTimeout(id);
  }, [until]); // eslint-disable-line react-hooks/exhaustive-deps

  const haunt = !!priv?.canHaunt?.length && (
    <div className="flex shrink-0 flex-col gap-2" data-testid="haunt">
      <span className="nt-s nt-dim">Налякай живого: варіанти зникнуть на мить. Схибить — тобі +{NIGHT_POINTS.haunt}</span>
      <div className="flex flex-wrap gap-2">
        {priv.canHaunt.map((id) => (
          <button
            key={id}
            className="nt-plank nt-btn min-h-11 py-1 text-base"
            onClick={() => {
              buzz([30, 40, 80]);
              send({ type: "haunt", target: id });
            }}
          >
            {byId.get(id)?.name}
          </button>
        ))}
      </div>
    </div>
  );

  if (priv?.answer != null)
    return (
      <div className="flex flex-1 flex-col gap-3">
        <Note art={<Watching />} title="Почули" text={`Твоя відповідь — ${g.room === "dark" ? "той знак" : `«${q.options[priv.answer]}»`}. Чекаємо решту.`} />
        {haunt}
      </div>
    );
  if (until && now() < until)
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-5 text-center" data-testid="haunted">
        <div className="nt-shake">
          <Watching red />
        </div>
        <p className="nt-h2">Бу</p>
        <p className="nt-p nt-dim">{byId.get(priv!.haunted!.by)?.name} дихає тобі в потилицю. Зараз минеться.</p>
      </div>
    );
  const dark = g.room === "dark";
  return (
    <div className="flex flex-1 flex-col gap-3">
      <p className="nt-p text-center font-bold">{dark ? "Прочитай варіанти на ТВ, поки світить ліхтар" : q.text}</p>
      <div className={`grid flex-1 gap-2.5 ${dark ? "grid-cols-2" : "grid-cols-1"}`}>
        {q.options.map((o, i) => (
          <button
            key={i}
            data-answer={i}
            data-alb={dark ? undefined : `opt-${i}`}
            onClick={() => {
              buzz(25);
              send({ type: "answer", index: i });
            }}
            className={`nt-plank nt-btn ${dark ? "justify-center" : ""}`}
            aria-label={dark ? `Знак ${i + 1}` : undefined}
          >
            <Rune i={i} size={dark ? 13 : 5} />
            {!dark && <span className="min-w-0">{o}</span>}
          </button>
        ))}
      </div>
      {!ghost && g.hits[me.id] ? <p className="nt-s nt-dim text-center">Уже вгадано: {g.hits[me.id]}</p> : null}
      {haunt}
    </div>
  );
}

// ---------- Випробування на телефоні ----------

function TrialScreen(props: ScreenProps) {
  const { g, priv, send, byId, me } = props;
  const t = priv?.trial;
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

  if (!t || t.role === "watch") return <Note art={<Watching red={g.trial!.stage === "search"} />} title={g.trial!.stage === "search" ? "Не дихай" : "Дивись на екран"} text={g.trial!.stage === "search" ? "Воно ходить хатою." : undefined} />;
  const live = ["spin", "keys", "hush"].includes(t.kind);
  if (t.arrived) return <Note art={<Door open width={24} />} title="Ти за дверима" text="Не грюкай ними. Інші ще йдуть." />;
  if (t.submitted && !live) return <Note art={<Watching />} title="Готово" text="Чекаємо решту." />;
  if (waiting && !live && t.kind !== "broom") return <Note art={<Watching />} title="Дивись на екран" text="Запам'ятовуй: зараз спитають." />;
  return (
    <div data-night-input={t.kind} data-stage={g.trial!.stage} className={`flex flex-1 flex-col justify-center ${(t.options?.length ?? 0) > 5 ? "gap-2" : "gap-4"}`}>
      <TrialInput key={`${t.kind}-${g.trial!.stage ?? ""}`} g={g} t={t} me={me} waiting={waiting} now={now} send={(value) => send({ type: "trial", value })} byId={byId} />
    </div>
  );
}

const Ask = ({ children }: { children: ReactNode }) => <p className="nt-h2 text-center">{children}</p>;

function TrialInput({ g, t, waiting, now, send, byId }: { g: NightPublic; t: NightTrialPrivate; me: PlayerView; waiting: boolean; now: () => number; send: (v: unknown) => void; byId: ById }) {
  switch (t.kind) {
    case "candle":
      return (
        <>
          <Ask>Рівно сім секунд</Ask>
          <BigButton onPress={() => send({ t: now() })}>Зараз</BigButton>
        </>
      );
    case "broom":
      return (
        <>
          <Ask>Дивись на мітлу на екрані</Ask>
          <BigButton disabled={waiting} onPress={() => send({ t: now() })}>
            Скинути
          </BigButton>
        </>
      );
    case "chest":
      return (
        <>
          <Ask>Котра скриня?</Ask>
          <div className="grid grid-cols-3 gap-2.5">
            {Array.from({ length: t.max ?? 6 }, (_, i) => (
              <Pick key={i} onPick={() => send({ n: i + 1 })} center>
                <span className="nt-h2">{i + 1}</span>
              </Pick>
            ))}
          </div>
        </>
      );
    case "paths":
      return (
        <>
          <Ask>Якою стежкою?</Ask>
          {NIGHT_PATHS.map((p, i) => (
            <Pick key={p} onPick={() => send({ n: i })} center>
              <span className="nt-h3">{p}</span>
            </Pick>
          ))}
        </>
      );
    case "hide":
      return (
        <>
          {t.role === "ghost" ? (
            <p className="nt-p text-center">Живі ховаються. Ти чуєш їхній подих. Куди його повести?</p>
          ) : (
            t.hint && (
              <p className="nt-paper nt-p px-5 py-3.5 text-center font-bold italic" data-testid="hint">
                {t.hint.safe ? `Сюди воно не загляне само: ${NIGHT_HIDEOUTS[t.hint.place].toLowerCase()}.` : `Туди воно піде напевно: ${NIGHT_HIDEOUTS[t.hint.place].toLowerCase()}.`}
              </p>
            )
          )}
          <div className="grid grid-cols-2 gap-2.5">
            {NIGHT_HIDEOUTS.slice(0, t.max).map((name, i) => (
              <Pick key={name} onPick={() => send({ n: i })}>
                <Hideout i={i} size={8} />
                <span className="text-base">{name}</span>
              </Pick>
            ))}
          </div>
          {t.role !== "ghost" && <p className="nt-s nt-dim text-center">Де тісно, там шепочуть, і воно це почує.</p>}
        </>
      );
    case "court":
      return (
        <>
          <Ask>Кого віддати коту?</Ask>
          <People ids={t.options ?? []} byId={byId} onPick={(pick) => send({ pick })} />
        </>
      );
    case "double":
      return g.trial!.stage === "write" ? (
        <WordInput word={t.word ?? ""} onDone={(text) => send({ text })} />
      ) : (
        <>
          <p className="nt-s nt-dim text-center">
            Твоє слово: <b style={{ color: "var(--wax)" }}>{t.word}</b>
          </p>
          {(t.options?.length ?? 0) > 5 ? <p className="nt-h3 text-center">Хто двійник?</p> : <Ask>Хто двійник?</Ask>}
          <People ids={t.options ?? []} byId={byId} onPick={(pick) => send({ pick })} notes={new Map(g.trial!.double?.entries.map((e) => [e.id, e.text]))} />
        </>
      );
    case "mirror":
      return <MirrorInput onDone={(seq) => send({ seq })} />;
    case "spiders":
      return <SpiderInput onDone={(cells) => send({ cells })} />;
    case "fortune":
      return <FieldInput title={t.question?.text ?? "Твоє число"} unit={t.question?.unit} mode="decimal" onDone={(n) => send({ n })} />;
    case "cats":
      return <FieldInput title="Скільки було чорних котів?" mode="numeric" onDone={(n) => send({ n })} />;
    case "backwards":
      return <FieldInput title="Слово з екрана задом наперед" mode="text" onDone={(text) => send({ text })} />;
    case "spin":
      return <SpinInput waiting={waiting} onCount={(n) => send({ n })} />;
    case "keys":
      return <KeysInput waiting={waiting} onPress={(key) => send({ key, t: now() })} />;
    case "hush":
      return <HushInput waiting={waiting} g={g} onHold={(hold) => send({ hold })} />;
  }
}

function Pick({ children, onPick, center, small }: { children: ReactNode; onPick: () => void; center?: boolean; small?: boolean }) {
  return (
    <button
      data-opt
      className={`nt-plank nt-btn ${center ? "justify-center" : ""} ${small ? "min-h-11 py-1 text-base" : ""}`}
      onClick={() => {
        buzz(25);
        onPick();
      }}
    >
      {children}
    </button>
  );
}

function People({ ids, byId, onPick, notes }: { ids: string[]; byId: ById; onPick: (id: string) => void; notes?: Map<string, string> }) {
  return (
    <div className={`flex flex-col ${ids.length > 5 ? "gap-1.5" : "gap-2"}`}>
      {ids.map((id) => (
        <Pick key={id} onPick={() => onPick(id)} small={ids.length > 5}>
          <Face p={byId.get(id)} size={ids.length > 5 ? 6.4 : 8} />
          <span className="min-w-0 flex-1 truncate">{byId.get(id)?.name}</span>
          {notes && <span className="nt-s nt-flame max-w-[48%] truncate italic">{notes.get(id)}</span>}
        </Pick>
      ))}
    </div>
  );
}

function BigButton({ children, onPress, disabled }: { children: ReactNode; onPress: () => void; disabled?: boolean }) {
  return (
    <button
      data-big
      disabled={disabled}
      onPointerDown={() => {
        buzz(30);
        onPress();
      }}
      className="nt-btn nt-go nt-h2 h-56 w-full"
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
    <>
      <Ask>Що показало дзеркало?</Ask>
      <div className="flex h-14 items-center justify-center gap-3 rounded-full text-3xl" style={{ background: "#ffffff10" }}>
        {Array.from({ length: 5 }, (_, i) => (
          <span key={i}>{seq[i] !== undefined ? NIGHT_MIRROR_SYMBOLS[seq[i]] : "·"}</span>
        ))}
      </div>
      <div className="grid grid-cols-3 gap-2.5">
        {NIGHT_MIRROR_SYMBOLS.map((s, i) => (
          <button key={i} data-mirror={i} onClick={() => seq.length < 5 && add(i)} className="nt-plank nt-btn justify-center py-4 text-5xl">
            {s}
          </button>
        ))}
      </div>
      <button disabled={!seq.length} onClick={() => setSeq(seq.slice(0, -1))} className="nt-p nt-dim min-h-11 self-center px-6 underline disabled:opacity-30">
        Стерти останній
      </button>
    </>
  );
}

function SpiderInput({ onDone }: { onDone: (cells: number[]) => void }) {
  const [cells, setCells] = useState<number[]>([]);
  const n = NIGHT_SPIDER_GRID;
  return (
    <>
      <Ask>Де сиділи павуки?</Ask>
      <div className="grid aspect-square w-full max-w-sm gap-1.5 self-center" style={{ gridTemplateColumns: `repeat(${n}, 1fr)` }}>
        {Array.from({ length: n * n }, (_, i) => {
          const on = cells.includes(i);
          return (
            <button
              key={i}
              data-spider={i}
              aria-label={`Клітинка ${i + 1}`}
              onClick={() => {
                buzz(12);
                setCells(on ? cells.filter((c) => c !== i) : cells.length < 4 ? [...cells, i] : cells);
              }}
              className="nt-plank flex items-center justify-center rounded-sm text-3xl"
              style={on ? { background: "#f2a93b" } : undefined}
            >
              {on && "🕷️"}
            </button>
          );
        })}
      </div>
      <button data-ready disabled={cells.length !== 4} onClick={() => onDone(cells)} className="nt-btn nt-go">
        Готово, {cells.length} з 4
      </button>
    </>
  );
}

function FieldInput({ title, unit, mode, onDone }: { title: string; unit?: string; mode: "decimal" | "numeric" | "text"; onDone: (v: string) => void }) {
  const [v, setV] = useState("");
  const clean = (s: string) => (mode === "text" ? s.slice(0, 20) : s.replace(mode === "decimal" ? /[^\d.,\-\s]/g : /\D/g, "").slice(0, 14));
  return (
    <form
      className="flex flex-col gap-5"
      onSubmit={(e) => {
        e.preventDefault();
        if (v.trim()) onDone(v);
      }}
    >
      <Ask>{title}</Ask>
      <div className="flex items-center gap-3">
        <input autoFocus inputMode={mode} autoComplete="off" autoCorrect="off" spellCheck={false} value={v} onChange={(e) => setV(clean(e.target.value))} className={`nt-field ${mode === "text" ? "uppercase" : ""}`} aria-label={title} />
        {unit && <span className="nt-p shrink-0 font-bold">{unit}</span>}
      </div>
      <button data-ready disabled={!v.trim()} className="nt-btn nt-go">
        Готово
      </button>
    </form>
  );
}

function WordInput({ word, onDone }: { word: string; onDone: (s: string) => void }) {
  const [v, setV] = useState("");
  const low = (s: string) => s.toLocaleLowerCase("uk").replace(/[^а-щьюяєіїґ]/g, "");
  const w = low(word);
  const same = low(v).includes(w.slice(0, Math.max(3, Math.min(5, w.length - 1))));
  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (v.trim() && !same) onDone(v);
      }}
    >
      <div className="nt-paper px-5 py-4 text-center">
        <p className="nt-s nt-dim font-bold">Твоє слово. Нікому не показуй</p>
        <p className="nt-h2" data-testid="double-word">{word}</p>
      </div>
      <p className="nt-p text-center">Напиши асоціацію. Може, в усіх інших слово не таке.</p>
      <input autoFocus autoComplete="off" value={v} maxLength={28} onChange={(e) => setV(e.target.value)} className="nt-field" aria-label="Асоціація" />
      <p className="nt-s nt-red min-h-5 text-center font-bold">{same ? "Саме слово писати не можна" : ""}</p>
      <button data-ready disabled={!v.trim() || same} className="nt-btn nt-go">
        Покласти на стіл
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
    <>
      <Ask>{waiting ? "Приготуйся" : "Крути!"}</Ask>
      <button
        data-spin
        disabled={waiting}
        onPointerDown={() => {
          count.current++;
          setShown(count.current);
          buzz(8);
        }}
        className="mx-auto touch-manipulation disabled:opacity-40"
        aria-label="Крутити прядку"
      >
        <svg viewBox="-60 -60 120 120" className="h-64 w-64" style={{ transform: `rotate(${shown * 25}deg)`, transition: "transform .12s" }}>
          <circle r="52" fill="#38281c" stroke="#a5834f" strokeWidth="8" />
          <circle r="13" fill="#f2a93b" />
          {Array.from({ length: 8 }, (_, i) => (
            <path key={i} d="M0 13V48" stroke="#a5834f" strokeWidth="4" transform={`rotate(${i * 45})`} />
          ))}
        </svg>
      </button>
      <p className="nt-h2 text-center tabular-nums">{shown}</p>
    </>
  );
}

function KeysInput({ waiting, onPress }: { waiting: boolean; onPress: (k: number) => void }) {
  const [last, setLast] = useState<number | null>(null);
  return (
    <>
      <Ask>{waiting ? "Дивись на екран" : "Тисни той, що спалахнув"}</Ask>
      <div className="grid grid-cols-3 gap-2.5">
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
            className="nt-plank nt-btn aspect-square justify-center text-5xl"
            style={last === i ? { background: "#f2a93b" } : undefined}
          >
            {e}
          </button>
        ))}
      </div>
    </>
  );
}

function HushInput({ waiting, g, onHold }: { waiting: boolean; g: NightPublic; onHold: (hold: boolean) => void }) {
  const [hold, setHold] = useState(false);
  const holding = useRef(false);
  const set = (v: boolean) => {
    if (holding.current === v) return;
    holding.current = v;
    setHold(v);
    if (v) buzz(12);
    onHold(v);
  };
  useEffect(() => {
    const off = () => set(false);
    window.addEventListener("blur", off);
    document.addEventListener("visibilitychange", off);
    return () => {
      window.removeEventListener("blur", off);
      document.removeEventListener("visibilitychange", off);
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <>
      <p className="nt-p text-center">Тримай, щоб іти. Скрипнуло — відпускай. Очі на великому екрані.</p>
      <button
        data-hush
        disabled={waiting}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          set(true);
        }}
        onPointerUp={() => set(false)}
        onPointerCancel={() => set(false)}
        onContextMenu={(e) => e.preventDefault()}
        className="nt-plank nt-btn min-h-0 w-full flex-1 touch-none justify-center select-none"
        style={hold ? { background: "linear-gradient(180deg,#f4bd62,#b86c17)", color: "#1d1206" } : undefined}
      >
        <span className="nt-h2">{waiting ? "Зачекай" : hold ? "Ідеш" : "Стоїш"}</span>
      </button>
      <p className="nt-s nt-dim text-center">Дійшли: {g.done.length}</p>
    </>
  );
}

// ---------- Подвір'я ----------

const ARROWS: { d: NightDir; label: string; area: string; turn: number }[] = [
  { d: "u", label: "Вгору", area: "1 / 2", turn: 0 },
  { d: "l", label: "Ліворуч", area: "2 / 1", turn: -90 },
  { d: "r", label: "Праворуч", area: "2 / 3", turn: 90 },
  { d: "d", label: "Вниз", area: "2 / 2", turn: 180 },
];

function Planner({ g, me, ghost, players, priv, send }: ScreenProps) {
  const [plan, setPlan] = useState<NightDir[]>(priv?.plan ?? []);
  const max = ghost ? NIGHT_GHOST_STEPS : NIGHT_STEPS;
  const done = g.done.includes(me.id);
  const near = priv?.near ?? null;
  // Серце: що ближче Мара, то частіше
  useEffect(() => {
    if (near === null) return;
    const beat = () => buzz([45, 90, 45]);
    beat();
    const id = setInterval(beat, 420 + near * 260);
    return () => clearInterval(id);
  }, [near]);
  const change = (next: NightDir[]) => {
    buzz(12);
    setPlan(next);
    send({ type: "plan", steps: next });
  };
  return (
    <div className="flex flex-1 flex-col gap-3" data-testid="planner">
      <YardMap yard={g.yard!} me={me} plan={plan} ghost={ghost} players={players} flames={g.flames} />
      <p className={`nt-p text-center font-bold ${near !== null && near <= 3 ? "nt-red" : "nt-dim"}`} data-testid="near">
        {done ? "Чекаємо решту" : near !== null ? (near <= 3 ? "Мара зовсім поруч" : "Мара десь близько") : ghost ? "Перехопи живого: він піде до воріт" : "Мари не чути"}
      </p>
      <div className="mt-auto grid grid-cols-3 gap-2">
        {ARROWS.map((a) => (
          <button key={a.d} data-dir={a.d} disabled={done || plan.length >= max} aria-label={a.label} onClick={() => change([...plan, a.d])} className="nt-plank nt-btn min-h-12 justify-center py-1" style={{ gridArea: a.area }}>
            <svg viewBox="0 0 24 24" className="h-8 w-8" style={{ transform: `rotate(${a.turn}deg)` }} aria-hidden>
              <path d="M12 3l9 11h-6v7H9v-7H3z" fill="currentColor" />
            </svg>
          </button>
        ))}
        <button disabled={done || !plan.length} onClick={() => change(plan.slice(0, -1))} className="nt-s nt-dim font-bold disabled:opacity-30" style={{ gridArea: "1 / 3" }}>
          Стерти крок
        </button>
        <span className="nt-h3 flex items-center justify-center tabular-nums" style={{ gridArea: "1 / 1" }}>
          {plan.length} з {max}
        </span>
      </div>
      <button data-go disabled={done} onClick={() => send({ type: "plan", steps: plan, done: true })} className="nt-btn nt-go">
        {done ? "Чекаємо" : plan.length ? "Іти" : "Стояти тихо"}
      </button>
    </div>
  );
}

function Outside({ g, me }: { g: NightPublic; me: PlayerView }) {
  const n = g.yard!.out.indexOf(me.id);
  return <Note art={<Candle flames={g.flames[me.id]} size={34} />} title="За ворітьми" text={`Місце на виході: ${n + 1}. +${NIGHT_POINTS.gate[n]}. Можна видихнути й дивитись, як ідуть інші.`} />;
}

function Moved({ g, me }: { g: NightPublic; me: PlayerView }) {
  const events = g.yard!.frames.flatMap((f) => f.events);
  // Новини — лише коли хода на ТВ добігла кінця
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const id = setTimeout(() => setReady(true), g.yard!.stepMs * NIGHT_STEPS);
    return () => clearTimeout(id);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const hit = events.find((e) => e.t === "hit" && e.id === me.id);
  const lost = events.find((e) => e.t === "swap" && e.id === me.id);
  const got = events.find((e) => e.t === "swap" && e.ghost === me.id);
  const light = events.some((e) => e.t === "lantern" && e.id === me.id);
  const saved = events.some((e) => e.t === "garlic" && e.id === me.id);
  useEffect(() => {
    if (ready && (hit || lost)) buzz([200, 80, 300]);
  }, [ready]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!ready) return <Note art={<Watching />} title="Крок… крок…" text="Дивись на екран." />;
  if (g.yard!.out.includes(me.id)) return <Outside g={g} me={me} />;
  if (got) return <Note art={<Candle flames={g.flames[me.id]} size={34} />} title="Ти знову серед живих" text="Чужа свічка тепер твоя. Біжи до воріт!" />;
  if (lost) return <Note art={<Watching />} title="Твою свічку забрали" text="Тепер ти дух. Забери чиюсь і повернися." />;
  if (hit) return <Note art={<Candle flames={g.flames[me.id]} size={34} />} title={g.flames[me.id] ? "Мара торкнулась тебе" : "Свічка згасла"} text={g.flames[me.id] ? "Мінус вогник." : "Тепер ти дух. Полюй на живих."} />;
  if (saved) return <Note art={<Candle flames={g.flames[me.id]} size={34} />} title="Часник допоміг" text="Більше його немає." />;
  if (light) return <Note art={<Candle flames={3} size={34} />} title={`+${NIGHT_POINTS.lantern}`} text="Знайдено забуту свічку." />;
  return <Note art={<Watching />} title="Тихо" text="Поки що." />;
}
