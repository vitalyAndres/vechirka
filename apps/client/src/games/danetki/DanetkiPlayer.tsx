import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { DAN_ANSWERS, DAN_TWISTS, GameMsg, type DanAction, type DanAnswer, type DanCard, type DanPrivate, type DanPublic } from "@vechirka/shared";
import { ReactionBar } from "../../components/Reactions";
import { buzz } from "../../lib/sfx";
import { useCountdown, useGamePublic } from "../../lib/useGame";
import type { PlayerView } from "../../lib/types";
import { FinalPlayer } from "../Final";
import type { PlayerGameProps } from "../types";
import "./danetki.css";

interface Props {
  g: DanPublic;
  priv: DanPrivate;
  me: PlayerView;
  name: (id: string | null | undefined) => string;
  send: (a: DanAction) => void;
}

export function DanetkiPlayer({ room, state, players, me, priv }: PlayerGameProps<DanPrivate>) {
  const g = useGamePublic<DanPublic>(state);
  if (!g) return null;
  if (g.phase === "final") return <FinalPlayer players={players} me={me} room={room} awards={g.awards} />;
  if (!priv) return <div className="dn dn-ph" />;
  const send = (a: DanAction) => {
    buzz(15);
    room.send(GameMsg.Action, a);
  };
  const p: Props = { g, priv, me, name: (id) => players.find((x) => x.id === id)?.name ?? "?", send };
  const quiet = ["intro", "answer", "truth", "tally"].includes(g.phase) || (g.phase === "story" && g.keeper !== me.id) || (g.phase === "solve" && priv.locked);
  return (
    <div className="dn dn-ph" data-testid="dan-phone">
      <Screen {...p} />
      {quiet && (
        <div className="mt-auto">
          <ReactionBar room={room} />
        </div>
      )}
    </div>
  );
}

function Screen(p: Props) {
  const { g, priv, me, name } = p;
  if (g.keeper === me.id && g.phase !== "intro" && g.phase !== "tally") return <Keeper {...p} />;
  switch (g.phase) {
    case "intro":
      return <Middle title="Данетки" text={g.mode === "keeper" ? "Хтось один знатиме розгадку. Решта питає вголос і чекає на «так» чи «ні»." : "Слухай історію. Потім обирай запитання й лови, що в ній не сходиться."} />;
    case "story":
      return <Middle title={g.story?.title ?? ""} text={g.twist ? `${DAN_TWISTS[g.twist].title}. ${DAN_TWISTS[g.twist].text}.` : g.keeper ? `Веде ${name(g.keeper)}. Вигадуй перше запитання.` : "Слухай і шукай, що тут дивне."} />;
    case "ask":
      if (priv.gaps && !priv.locked) return <Solve {...p} />;
      if (priv.locked) return <Middle title="Розгадку складено" text="Назад дороги нема. Стеж, чи відповіді на твоєму боці.">{<Picks priv={priv} />}</Middle>;
      return <Ask key={g.wave} {...p} />;
    case "answer":
      return <Answered {...p} />;
    case "solve":
      return priv.gaps && !priv.locked ? (
        <Solve {...p} />
      ) : (
        <Middle title="Розгадку складено" text="Чекаємо на решту.">
          <Picks priv={priv} />
        </Middle>
      );
    case "talk":
      return g.asker === me.id ? <MyTurn key={g.log.length} {...p} /> : <Listening {...p} />;
    case "claim":
      return g.claimer === me.id ? <Middle title="Розповідай!" text={`Уголос і повністю: що сталося й чому. Судить ${name(g.keeper)}.`} /> : <Middle title={`${name(g.claimer)} має версію`} text="Слухай. Раптом хибна — твоя буде кращою." />;
    case "truth":
      return <Middle title="Насправді…" text="Дивись на ТВ." />;
    default: {
      const r = g.rows.find((x) => x.id === me.id);
      return (
        <Middle title={r?.gained ? `+${r.gained}` : "Цього разу нуль"} big={!!r?.gained} text={g.keeper ? (g.truth?.solvedBy === me.id ? "Твою версію зараховано." : g.truth?.solvedBy ? `Розгадку розповідає ${name(g.truth.solvedBy)}.` : "Розгадку ніхто не розповів.") : `Частин розгадки складено правильно: ${r?.right ?? 0} з 3.`} />
      );
    }
  }
}

function Middle({ title, text, big, children }: { title: string; text?: string; big?: boolean; children?: ReactNode }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center">
      <h2 className="dn-h" style={{ fontSize: big ? 58 : 30 }}>
        {title}
      </h2>
      {text && <p className="dn-s max-w-xs">{text}</p>}
      {children}
    </div>
  );
}

function Clock({ until, g, size = 26 }: { until?: number | null; g: DanPublic; size?: number }) {
  const { seconds, active } = useCountdown(until ? { endsAt: until, duration: 1 } : g.timer, g.serverNow);
  if (!active) return null;
  return (
    <span className="dn-h shrink-0 tabular-nums" style={{ fontSize: size, color: seconds <= 5 ? "#ff8a6b" : "#f2b04b" }}>
      {seconds >= 100 ? `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}` : seconds}
    </span>
  );
}

function Top({ title, g, until }: { title: string; g: DanPublic; until?: number | null }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <h2 className="dn-h min-w-0 truncate pb-1">{title}</h2>
      <Clock g={g} until={until} />
    </div>
  );
}

/** Рука й пошук запитань; pick — куди йде вибране */
function Hand({ priv, send, pick, picked }: { priv: DanPrivate; send: Props["send"]; pick: (c: DanCard) => void; picked?: string }) {
  const [text, setText] = useState("");
  const found = priv.found;
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (text.trim()) send({ t: "find", text });
    (document.activeElement as HTMLElement | null)?.blur();
  };
  const reset = () => {
    setText("");
    send({ t: "find", text: "" });
  };
  // Нічого не знайшлося — рука лишається на місці
  const cards = found?.cards.length ? found.cards : priv.hand;
  return (
    <>
      <form onSubmit={submit} className="flex gap-2">
        <input className="dn-input" value={text} onChange={(e) => setText(e.target.value)} maxLength={40} placeholder="Слово: ніч, гроші, кіт…" enterKeyHint="search" data-testid="dan-find" />
        {found?.cards.length ? (
          <button type="button" className="dn-go shrink-0" data-soft style={{ width: 96, minHeight: 46 }} onClick={reset} data-testid="dan-reset">
            Картки
          </button>
        ) : (
          <button type="submit" className="dn-go shrink-0" data-soft disabled={!text.trim()} style={{ width: 96, minHeight: 46 }}>
            Шукати
          </button>
        )}
      </form>
      {found && !found.cards.length && <p className="dn-s text-center">Про «{found.text}» запитання нема. Спробуй інше слово.</p>}
      <div className="flex flex-col gap-2">
        {cards.map((c) => (
          <button key={c.id} className="dn-card" data-on={picked === c.id} onClick={() => pick(c)} data-testid="dan-card">
            {c.text}
          </button>
        ))}
      </div>
    </>
  );
}

function Ask(p: Props) {
  const { g, priv, send } = p;
  const [whisper, setWhisper] = useState(false);
  const [sure, setSure] = useState(false);
  const pick = (c: DanCard) => send({ t: "ask", q: c.id, whisper: whisper && priv.whisperLeft });
  return (
    <>
      <Top title={priv.picked ? "Запитання є" : "Твоє запитання"} g={g} />
      <Hand priv={priv} send={send} pick={pick} picked={priv.picked?.id} />
      {priv.whisperLeft && (
        <button
          className="dn-opt flex items-center gap-3 text-left"
          data-on={whisper}
          onClick={() => {
            setWhisper(!whisper);
            if (priv.picked) send({ t: "ask", q: priv.picked.id, whisper: !whisper });
          }}
          data-testid="dan-whisper"
        >
          <span className="text-xl">{whisper ? "☑" : "☐"}</span>
          <span>Пошепки: відповідь побачиш лише ти. Один раз на гру</span>
        </button>
      )}
      <Notes priv={priv} />
      <div className="mt-auto">
        {sure ? (
          <div className="flex flex-col gap-2">
            <p className="dn-s text-center">Час піде одразу, і питати цієї історії вже не вийде.</p>
            <div className="flex gap-2">
              <button className="dn-go" data-soft onClick={() => setSure(false)}>
                Ще подумаю
              </button>
              <button className="dn-go" onClick={() => send({ t: "solve" })} data-testid="dan-solve-yes">
                Складаю
              </button>
            </div>
          </div>
        ) : (
          <button className="dn-go" onClick={() => setSure(true)} data-testid="dan-solve">
            Знаю розгадку · {priv.value} за частину
          </button>
        )}
      </div>
    </>
  );
}

/** Відповіді, які чуєш лише ти */
function Notes({ priv }: { priv: DanPrivate }) {
  if (!priv.notes.length) return null;
  return (
    <div className="flex flex-col gap-1.5" data-testid="dan-notes">
      <div className="text-sm font-bold" style={{ color: "#f2b04b" }}>
        Це знаєш лише ти
      </div>
      {priv.notes.slice(-3).map((n) => (
        <div key={n.q} className="flex items-center gap-2 text-[15px] leading-tight">
          <span className="dn-ans" data-a={n.a}>
            {DAN_ANSWERS[n.a]}
          </span>
          <span className="min-w-0 flex-1">
            {n.q}
            {n.knot && <b style={{ color: "#ff9d85" }}> {n.knot}</b>}
          </span>
        </div>
      ))}
    </div>
  );
}

function Answered({ g, priv, me, name }: Props) {
  const l = g.log[g.log.length - 1];
  const mine = !!l?.by.includes(me.id);
  // Штамп на телефоні лягає не раніше, ніж на ТВ
  const [ready, setReady] = useState(false);
  const { fraction } = useCountdown(g.timer, g.serverNow);
  const passed = g.timer ? (1 - fraction) * g.timer.duration : 0;
  const wait = Math.min(500 + (l?.q ?? "").length * 62, (g.timer?.duration ?? 0) - 1500);
  const now = passed >= wait;
  const buzzed = useRef(0);
  useEffect(() => {
    setReady(now);
    if (now && mine && l && buzzed.current !== l.n) {
      buzzed.current = l.n;
      buzz(40);
    }
  }, [now, mine, l]);
  if (!l) return <Middle title="Відповіді" />;
  const secret = mine ? priv.notes[priv.notes.length - 1] : undefined;
  const a = l.a ?? secret?.a;
  return (
    <Middle title={mine ? "Твоє запитання" : `Питає ${l.by.map((id) => name(id)).join(", ")}`} text={l.q ?? secret?.q ?? "Пошепки. Не для твоїх вух."}>
      <div className="flex h-24 items-center">{ready && a && <span className="dn-stamp dn-slam dn-slip" data-a={a} style={{ fontSize: a === "skip" ? 36 : 46 }} data-testid="dan-stamp">{DAN_ANSWERS[a]}</span>}</div>
      {ready && mine && l.knot !== null && <p className="dn-h" style={{ color: "#f2b04b" }}>Вузлик твій! {secret?.knot ?? ""}</p>}
    </Middle>
  );
}

function Solve({ g, priv, send }: Props) {
  const full = priv.gaps!.every((x) => x.pick !== null);
  return (
    <>
      <Top title="Розгадка" g={g} until={priv.until} />
      {priv.gaps!.map((x, i) => (
        <div key={x.ask} className="flex flex-col gap-1.5" data-testid="dan-gap">
          <div className="text-[15px] font-bold" style={{ color: "#f2b04b" }}>
            {x.ask}
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {x.options.map((o, k) => (
              <button key={o} className="dn-opt" data-on={x.pick === k} onClick={() => send({ t: "pick", gap: i, option: k })}>
                {o}
              </button>
            ))}
          </div>
        </div>
      ))}
      <button className="dn-go mt-auto" disabled={!full} onClick={() => send({ t: "lock" })} data-testid="dan-lock">
        {full ? "Готово, це розгадка" : `По ${priv.value} за кожну правильну частину`}
      </button>
    </>
  );
}

function Picks({ priv }: { priv: DanPrivate }) {
  return (
    <div className="flex w-full flex-col gap-2">
      {priv.gaps?.map((x) => (
        <div key={x.ask} className="dn-card text-center">
          <div className="text-[13px] opacity-70">{x.ask}</div>
          {x.pick === null ? "—" : x.options[x.pick]}
        </div>
      ))}
    </div>
  );
}

// ---------- Коли веде хтось із гравців ----------

function ClaimButton({ g, priv, send }: Props) {
  const { seconds } = useCountdown(priv.claimAt > g.serverNow ? { endsAt: priv.claimAt, duration: 1 } : null, g.serverNow);
  return (
    <button className="dn-go" disabled={seconds > 0} onClick={() => send({ t: "claim" })} data-testid="dan-claim">
      {seconds > 0 ? `Нова версія за ${seconds} с` : "Знаю розгадку!"}
    </button>
  );
}

function MyTurn(p: Props) {
  const { g, priv, send, name } = p;
  const [bank, setBank] = useState(false);
  if (g.current) return <Middle title="Чекай на відповідь" text={g.current} />;
  return (
    <>
      <Top title="Питай уголос!" g={g} />
      {bank ? (
        <Hand priv={priv} send={send} pick={(c) => send({ t: "ask", q: c.id })} />
      ) : (
        <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
          <p className="dn-s max-w-xs" style={{ fontSize: 18 }}>
            Так, щоб відповісти можна було лише «так», «ні» або «неважливо». Відповідає {name(g.keeper)}.
          </p>
          <button className="dn-go" data-soft onClick={() => setBank(true)} data-testid="dan-bank">
            Не знаю, що питати
          </button>
        </div>
      )}
      <div className="mt-auto flex gap-2">
        <button className="dn-go" data-soft style={{ width: "34%" }} onClick={() => send({ t: "pass" })}>
          Пас
        </button>
        <ClaimButton {...p} />
      </div>
    </>
  );
}

function Listening(p: Props) {
  const { g, name } = p;
  return (
    <>
      <Middle title={`Питає ${name(g.asker)}`} text={g.current ?? "Слухай і думай над своїм запитанням."} />
      <ClaimButton {...p} />
    </>
  );
}

const SAY: DanAnswer[] = ["yes", "no", "skip"];

function Keeper(p: Props) {
  const { g, priv, name, send } = p;
  const s = priv.secret;
  if (!s) return <Middle title="Ти ведеш" />;
  const truth = (
    <div className="dn-card" style={{ fontSize: g.phase === "story" ? 17 : 14, fontWeight: 600, lineHeight: 1.32 }} data-testid="dan-secret">
      {s.truth.join(" ")}
    </div>
  );
  if (g.phase === "story")
    return (
      <>
        <Top title="Цю історію ведеш ти" g={g} />
        <p className="dn-s">Розгадка лише для тебе. Прочитай і нікому не показуй.</p>
        {truth}
        <p className="dn-s">Відповідай «так», «ні» або «неважливо». Коли хтось влучить в один із цих фактів, торкнись його:</p>
        <ul className="dn-s list-disc pl-5" style={{ color: "#f2b04b" }}>
          {s.knots.map((k) => (
            <li key={k}>{k}</li>
          ))}
        </ul>
        <button className="dn-go mt-auto" disabled={priv.locked} onClick={() => send({ t: "ready" })} data-testid="dan-ready">
          {priv.locked ? "Ведучий дочитує історію…" : "Готово, питайте"}
        </button>
      </>
    );
  if (g.phase === "claim")
    return (
      <>
        <Top title={`Версія: ${name(g.claimer)}`} g={g} />
        {truth}
        <p className="dn-s">Дріб'язок не рахуй. Головне, щоб збіглося, що сталося й чому.</p>
        <div className="mt-auto flex gap-2">
          <button className="dn-say flex-1" style={{ background: "var(--no)" }} onClick={() => send({ t: "judge", ok: false })} data-testid="dan-judge-no">
            Не те
          </button>
          <button className="dn-say flex-1" style={{ background: "var(--yes)" }} onClick={() => send({ t: "judge", ok: true })} data-testid="dan-judge-yes">
            Зараховую
          </button>
        </div>
      </>
    );
  if (g.phase !== "talk") return <Middle title="Насправді…" text="Тепер знають усі. Дивись на ТВ." />;
  return (
    <>
      <Top title={`Питає ${name(g.asker)}`} g={g} />
      {g.current && (
        <p className="dn-s" style={{ color: "#fff", fontWeight: 700, fontSize: 17 }}>
          {g.current} {s.hint && <span style={{ color: "#f2b04b" }}>Підказка: {DAN_ANSWERS[s.hint].toLowerCase()}</span>}
        </p>
      )}
      <div className="grid grid-cols-[1fr_1fr_1.35fr] gap-2">
        {SAY.map((a) => (
          <button key={a} className="dn-say" style={{ background: `var(--${a})`, fontSize: a === "skip" ? 18 : 24 }} onClick={() => send({ t: "say", a })} data-testid={`dan-say-${a}`}>
            {DAN_ANSWERS[a]}
          </button>
        ))}
      </div>
      <p className="dn-s" style={{ fontSize: 14 }}>
        Запитання влучило у вузлик? Торкнись його замість «так»:
      </p>
      <div className="grid grid-cols-2 gap-1.5">
        {s.knots.map((k, i) => (
          <button key={k} className="dn-card" style={{ fontSize: 14, minHeight: 46, padding: "4px 9px 6px" }} disabled={!!g.knots[i]?.text} onClick={() => send({ t: "knot", i })} data-testid="dan-knot">
            {g.knots[i]?.text ? "✔ " : ""}
            {k}
          </button>
        ))}
      </div>
      {truth}
      <button className="dn-go mt-auto" data-soft style={{ minHeight: 42 }} onClick={() => send({ t: "pass" })}>
        Передати чергу далі
      </button>
    </>
  );
}
