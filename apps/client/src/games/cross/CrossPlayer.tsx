import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { CW, cwCell, cwClean, cwName, cwSame, cwSquares, GameMsg, type CwAction, type CwMine, type CwPrivate, type CwPublic } from "@vechirka/shared";
import { Avatar } from "../../components/Avatar";
import { ReactionBar } from "../../components/Reactions";
import { buzz } from "../../lib/sfx";
import { useCountdown, useGamePublic } from "../../lib/useGame";
import type { PlayerView } from "../../lib/types";
import { FinalPlayer } from "../Final";
import type { PlayerGameProps } from "../types";
import { mark } from "./CrossHost";
import "./cross.css";

interface Props {
  g: CwPublic;
  priv: CwPrivate;
  me: PlayerView;
  players: PlayerView[];
  send: (a: CwAction) => void;
}
const up = (s: string) => s.toLocaleUpperCase("uk");

export function CrossPlayer({ room, state, players, me, priv }: PlayerGameProps<CwPrivate>) {
  const g = useGamePublic<CwPublic>(state);
  if (!g) return null;
  if (g.phase === "final") return <FinalPlayer players={players} me={me} room={room} awards={g.awards} />;
  if (!priv) return <div className="cw cw-ph" />;
  const send = (a: CwAction) => {
    buzz(15);
    room.send(GameMsg.Action, a);
  };
  const p: Props = { g, priv, me, players, send };
  const quiet = g.phase === "intro" || g.phase === "proof" || g.phase === "print" || g.phase === "unmask";
  return (
    <div className="cw cw-ph" data-testid="cw-phone" data-phase={g.phase}>
      <Body {...p} />
      {quiet && (
        <div className="mt-auto">
          <ReactionBar room={room} />
        </div>
      )}
    </div>
  );
}

function Body(p: Props) {
  const { g, priv, me } = p;
  switch (g.phase) {
    case "intro":
      return <Middle title="Нічна зміна" text="Скоро тут будуть твої підказки до кросворда. А може, і ще дещо." />;
    case "role":
      return priv.spy ? (
        <Middle title="Ти диверсант">
          <p>Зіпсуй номер і не попадися. Кнопка «Підглянути» покаже тобі правильні відповіді, готові підробки й чужі слова, де можна підмінити літеру.</p>
          <p>Сперечайся, обурюйся, шукай винного разом з усіма.</p>
        </Middle>
      ) : (
        <Middle title="Ти редактор">
          <p>Впиши свої слова правильно й придивляйся, у кого вони дивні. Не знаєш відповіді, читай підказку вголос.</p>
          <p>{g.mode === "paranoia" ? "Диверсантів може бути двоє, один або жодного." : "Один із вас диверсант."}</p>
        </Middle>
      );
    case "work":
      return <Work key={`${g.issue}-${g.part}`} {...p} />;
    case "desk":
      return <Desk {...p} />;
    case "proof": {
      const pr = g.proofs[g.proofs.length - 1];
      return <Middle title={pr.ok ? "Правильно" : "Помилка"} text={`${up(pr.text)}, ${cwName(g.words[pr.i])}. ${pr.ok ? "Це слово вже ніхто не змінить." : "Хто знає правильне, хай впише першим."}`} />;
    }
    case "vote":
      return <Vote {...p} />;
    case "print":
      return <Middle title="Номер у друці" text="Дивись на екран: зараз спливуть усі помилки." />;
    case "unmask": {
      const r = g.result;
      if (!r) return null;
      const spy = r.spies.includes(me.id);
      return (
        <Middle title={`+${r.points[me.id] ?? 0}`} big>
          <p>{spy ? (r.accused === me.id ? "Тебе викрито. Але частину номера зіпсовано." : "Ніхто не здогадується. Чиста робота.") : r.spies.length && r.spies.includes(r.votes[me.id] ?? "") ? `Твоя підозра влучна: +${CW.catch}.` : r.accused === me.id && !r.spies.length ? `Компенсація за наклеп: +${CW.slander}.` : "Правильні слова в друці принесли бали."}</p>
        </Middle>
      );
    }
    default:
      return null;
  }
}

function Middle({ title, text, children, big }: { title: string; text?: string; children?: ReactNode; big?: boolean }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center">
      <h2 className="cw-h" style={{ fontSize: big ? 60 : 32 }}>
        {title}
      </h2>
      {text && <p>{text}</p>}
      {children}
    </div>
  );
}

function Clock({ g }: { g: CwPublic }) {
  const { seconds } = useCountdown(g.timer, g.serverNow);
  return (
    <b className="shrink-0 text-2xl tabular-nums" style={{ color: seconds <= 10 ? "#c02a17" : undefined }}>
      {seconds}
    </b>
  );
}

// ---------- Робота ----------

function Work({ g, priv, me, send }: Props) {
  const empty = priv.mine.find((m) => !g.words[m.i].text);
  const [pick, setPick] = useState<number | null>(null);
  const [secret, setSecret] = useState(false);
  const done = g.done.includes(me.id);
  const cur = priv.mine.find((m) => m.i === pick) ?? empty ?? priv.mine[0];
  return (
    <>
      <div className="flex items-start gap-2">
        <div className="flex flex-1 flex-wrap gap-1.5">
          {priv.mine.map((m) => {
            const w = g.words[m.i];
            return (
              <button key={m.i} className="cw-tab" data-cur={m.i === cur?.i || undefined} data-on={!!w.text || undefined} data-hot={!w.owner || undefined} onClick={() => setPick(m.i)} data-testid={`cw-tab-${m.i}`}>
                {w.lock ? "✓" : ""}
                {mark(w)}
              </button>
            );
          })}
        </div>
        <Clock g={g} />
      </div>
      {cur ? <Entry key={cur.i} g={g} m={cur} spy={priv.spy} secret={secret} setSecret={setSecret} send={send} next={() => setPick(null)} /> : <Middle title="Усе вписано" text="Допоможи іншим розгадати їхнє." />}
      {priv.spy && secret && <Smudge g={g} priv={priv} me={me} send={send} />}
      {done && !secret && <p className="text-center text-[15px]">Глянь на екран: де плями, там хтось помиляється. Або не помиляється.</p>}
      {/* Відкрита шухляда займає весь малий екран */}
      <button className="cw-ready" hidden={priv.spy && secret} data-on={done || undefined} onClick={() => send({ t: "ready", on: !done })} data-testid="cw-ready">
        {done ? "Здано. Натисни, щоб повернутись" : empty ? "Здаю як є" : "Здаю роботу"}
      </button>
    </>
  );
}

/** Що видно в клітинках слова від сусідів */
function useNeighbours(g: CwPublic, i: number) {
  return useMemo(() => {
    const squares = new Map(cwSquares(g.words.filter((_, k) => k !== i)).map((s) => [`${s.x},${s.y}`, s.letters[0] ?? null]));
    return Array.from({ length: g.words[i].len }, (_, k) => squares.get(cwCell(g.words[i], k).join()) ?? null);
  }, [g.words, i]);
}

function Entry({ g, m, spy, secret, setSecret, send, next }: { g: CwPublic; m: CwMine; spy: boolean; secret: boolean; setSecret: (v: boolean) => void; send: Props["send"]; next: () => void }) {
  const w = g.words[m.i];
  const [text, setText] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const near = useNeighbours(g, m.i);
  const typed = cwClean(text);
  const ok = typed.length === w.len;
  const put = (t: string) => {
    send({ t: "write", i: m.i, text: t });
    setText("");
    next();
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (ok) put(typed);
  };
  const base = typed || w.text || "";
  const hinted = Object.keys(m.hints).length > 0;
  return (
    <>
      <div className="cw-clue">
        <span>
          {cwName(w)}, літер: {w.len}
          {!w.owner && !w.text ? ". Гарячий рядок!" : ""}
        </span>
        <p data-testid="cw-clue">{m.clue}</p>
      </div>
      <div className="cw-boxes" onClick={() => input.current?.focus()}>
        {near.map((n, k) => {
          const mine = base[k];
          const ghost = m.hints[k] ?? n;
          return (
            <i key={k} data-ghost={(!mine && !!ghost) || undefined} data-clash={(!!mine && !!ghost && !cwSame(mine, ghost)) || undefined} data-cross={n ? "" : undefined}>
              {up(mine ?? ghost ?? "")}
            </i>
          );
        })}
      </div>
      {w.lock ? (
        <p className="text-center font-semibold">Коректор підтвердив: це слово правильне.</p>
      ) : (
        <>
          <form onSubmit={submit} className={secret ? "hidden" : "flex gap-2"}>
            <input
              ref={input}
              className="cw-input"
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder={w.text ? "Переписати" : "Твоє слово"}
              maxLength={w.len + 4}
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
              enterKeyHint="send"
              data-testid="cw-input"
            />
            <button className="cw-go" disabled={!ok} data-testid="cw-send">
              {typed && !ok ? `${typed.length} з ${w.len}` : "Вписати"}
            </button>
          </form>
          {spy ? (
            <>
              <button className="cw-soft" onClick={() => setSecret(!secret)} data-testid="cw-secret">
                {secret ? "Сховати" : "Підглянути"}
              </button>
              {secret && (
                <div className="cw-secret" data-testid="cw-drawer">
                  <p>
                    Правильно: <b>{up(m.answer ?? "")}</b>
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {m.fakes?.map((f) => (
                      <button key={f.text} className="cw-fake" onClick={() => put(f.text)} data-testid="cw-fake">
                        <b>{up(f.text)}</b>
                        <small>{f.loud ? "ламає сусіда" : "без плям"}</small>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </>
          ) : (
            w.owner && (
              <button className="cw-soft" disabled={hinted} onClick={() => send({ t: "hint", i: m.i })} data-testid="cw-hint">
                {hinted ? "Літеру підглянуто: слово за пів ціни" : "Підглянути"}
              </button>
            )
          )}
        </>
      )}
    </>
  );
}

function Smudge({ g, priv, me, send }: { g: CwPublic; priv: CwPrivate; me: PlayerView; send: Props["send"] }) {
  const [i, setI] = useState<number | null>(null);
  const { seconds } = useCountdown(priv.smudgeAt ? { endsAt: priv.smudgeAt, duration: 1 } : null, g.serverNow);
  const list = g.words.map((w, k) => ({ w, k })).filter(({ w }) => w.text && !w.lock && w.by !== me.id);
  const w = i === null ? null : g.words[i];
  return (
    <div className="cw-secret min-h-0">
      <p>{seconds > 0 ? `Підмінити чужу літеру можна за ${seconds} с` : w?.text ? "Торкнись літери, яку зіпсувати" : list.length ? "Підміни літеру в чужому слові:" : "Чужих слів ще нема"}</p>
      {seconds <= 0 &&
        (w?.text ? (
          <div className="cw-boxes">
            {[...w.text].map((ch, k) => (
              <button key={k} onClick={() => (send({ t: "smudge", i: i!, at: k }), setI(null))} data-testid="cw-smudge-at">
                {up(ch)}
              </button>
            ))}
          </div>
        ) : (
          <div className="flex min-h-0 flex-wrap gap-1.5 overflow-y-auto">
            {list.map(({ w: x, k }) => (
              <button key={k} className="cw-fake" onClick={() => setI(k)} data-testid="cw-smudge">
                <b>{up(x.text!)}</b>
              </button>
            ))}
          </div>
        ))}
    </div>
  );
}

// ---------- Голосування ----------

function Desk({ g, priv, players, send }: Props) {
  const who = (id: string | null) => players.find((p) => p.id === id)?.name ?? "";
  return (
    <>
      <div className="flex items-center justify-between gap-2">
        <h2 className="cw-h text-xl">Що перевірити коректорові?</h2>
        <Clock g={g} />
      </div>
      <div className="grid min-h-0 grid-cols-2 gap-1.5 overflow-y-auto pb-1">
        {g.words.map((w, i) =>
          w.text ? (
            <button key={i} className="cw-pick" data-on={priv.vote === String(i) || undefined} onClick={() => send({ t: "pick", i })} data-testid="cw-pick">
              <b>
                {mark(w)} {up(w.text)}
              </b>
              <small>{who(w.by)}</small>
            </button>
          ) : null,
        )}
      </div>
    </>
  );
}

function Vote({ g, priv, me, players, send }: Props) {
  return (
    <>
      <div className="flex items-center justify-between gap-2">
        <h2 className="cw-h text-xl">Хто псує номер?</h2>
        <Clock g={g} />
      </div>
      <div className="flex min-h-0 flex-col gap-1.5 overflow-y-auto pb-1">
        {players
          .filter((p) => p.id !== me.id && g.order.includes(p.id))
          .map((p) => (
            <button key={p.id} className="cw-who" data-on={priv.vote === p.id || undefined} onClick={() => send({ t: "accuse", id: p.id })} data-testid="cw-accuse">
              <Avatar avatar={p.avatar} size={34} />
              <b className="truncate">{p.name}</b>
            </button>
          ))}
        {g.mode === "paranoia" && (
          <button className="cw-who" data-on={priv.vote === "none" || undefined} onClick={() => send({ t: "accuse", id: null })} data-testid="cw-accuse-none">
            <b>Нікого: усі чесні</b>
          </button>
        )}
      </div>
    </>
  );
}
