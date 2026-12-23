import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import type { Room } from "@colyseus/sdk";
import { GameMsg, REV_KINDS, REV_OWN_MAX, type RevClip, type RevPrivate, type RevPublic } from "@vechirka/shared";
import { Avatar } from "../../components/Avatar";
import { ReactionBar } from "../../components/Reactions";
import { carryUrl } from "../../lib/carry";
import { serverUrl } from "../../lib/colyseus";
import { buzz } from "../../lib/sfx";
import type { PlayerView } from "../../lib/types";
import { useCountdown, useGamePublic } from "../../lib/useGame";
import { FinalPlayer } from "../Final";
import type { PlayerGameProps } from "../types";
import { askMic, micAllowed, useRecorder } from "./mic";
import { playClip, type Sound } from "./player";
import "./reverse.css";

interface Props {
  g: RevPublic;
  priv: RevPrivate;
  me: PlayerView;
  code: string;
  byId: Map<string, PlayerView>;
  send: (a: object) => void;
}

export function ReversePlayer({ room, state, players, me, priv }: PlayerGameProps<RevPrivate>) {
  const g = useGamePublic<RevPublic>(state);
  const send = useCallback((a: object) => room.send(GameMsg.Action, a), [room]);
  const broken = useCallback(() => send({ type: "mic", ok: false }), [send]);
  const mine = g?.rec?.by === me.id;
  const tap = useRecorder(g?.rec ?? null, "phone", mine, broken);
  if (!g) return null;
  if (g.phase === "final") return <FinalPlayer players={players} me={me} room={room} awards={g.awards.map((a) => ({ ...a, id: a.title }))} />;
  const props: Props = { g, priv: priv ?? { picks: null, answer: null, vote: null, device: null }, me, code: state.code, byId: new Map(players.map((p) => [p.id, p])), send };
  return (
    <div className="rv rv-ph" data-testid="reverse-phone" data-phase={g.phase}>
      <Screen {...props} mine={mine} room={room} level={() => tap.current?.level ?? 0} />
    </div>
  );
}

function Screen(p: Props & { mine: boolean; room: Room; level: () => number }) {
  const { g, me, byId, mine, room } = p;
  const name = (id: string | null) => byId.get(id ?? "")?.name ?? "?";
  if (mine && g.rec) return <Booth {...p} />;
  switch (g.phase) {
    case "intro":
      return (
        <Quiet room={room} title="Готуй язик" text="Фраза звучатиме задом наперед. Твоя справа — повторити її так, щоб після перевертання вийшли слова.">
          <MicChoice {...p} />
        </Quiet>
      );
    case "mic":
      return (
        <Quiet room={room} title="Мікрофон" text={g.tv === "unknown" ? "Екран зараз питає дозвіл на мікрофон. Можна писати й на свій телефон." : "Екран не має мікрофона, тож пишемо на телефон."}>
          <MicChoice {...p} open />
        </Quiet>
      );
    case "card":
      return (
        <Quiet room={room} title={g.author === me.id ? "Фраза за тобою" : g.performers.includes(me.id) ? "Повторюєш ти" : REV_KINDS[g.kind].title} text={g.author === me.id ? "Зараз обереш фразу й скажеш її вголос." : g.performers.includes(me.id) ? "Слухай уважно: треба повторити саме те, що почуєш." : REV_KINDS[g.kind].text}>
          {(g.author === me.id || g.performers.includes(me.id)) && <MicChoice {...p} />}
        </Quiet>
      );
    case "write":
      return g.author === me.id ? <Write {...p} /> : <Quiet room={room} title={`Обирає ${name(g.author)}`} text="Скоро почуєш це навпаки." />;
    case "say":
      return <Quiet room={room} title={`Каже ${name(g.author)}`} text="Запам'ятовуй: далі буде складніше." />;
    case "listen":
      return <Quiet room={room} title="Слухай" text={g.performers.includes(me.id) ? "Лови не слова, а звуки: де довго, де коротко, де шипить. Скоро твоя черга." : g.author === me.id ? "Ось так твоя фраза звучить навпаки." : g.kind === "parrot" ? "Фраза та сама, лише задом наперед." : "Спробуй упізнати фразу вже зараз."} />;
    case "rec":
      return <Quiet room={room} title={`Повторює ${name(g.rec?.by ?? null)}`} text={g.performers.indexOf(me.id) > g.turn ? "Твоя черга ще буде. Повторюй подумки." : "Сміятися тихо: мікрофон чутливий."} />;
    case "flip":
      return g.options.length ? <Guess {...p} /> : <Quiet room={room} title="Перевертаємо" text="Слухай, що з цього вийшло." />;
    case "vote":
      return <Vote {...p} />;
    case "reveal": {
      const pts = g.reveal?.gained[me.id] ?? 0;
      const sim = g.takes.find((x) => x.by === me.id)?.sim;
      const guess = g.reveal?.guesses[me.id];
      return (
        <Quiet room={room} title={pts ? `+${pts}` : "Цього разу нуль"} text={g.text ? `Це «${g.text}»` : "Фрази не чути"}>
          {guess !== undefined && <p className="rv-s text-center font-bold">{guess === g.reveal?.right ? "Відповідь правильна" : `Твій варіант: «${g.options[guess]}»`}</p>}
          {sim !== null && sim !== undefined && <p className="rv-t">Схожість {sim}%</p>}
        </Quiet>
      );
    }
    case "hits":
      return <Quiet room={room} title="Хіт-парад" text="Згадуємо найкраще. Або найгірше." />;
    default:
      return null;
  }
}

function Quiet({ room, title, text, children }: { room: Room; title: string; text: string; children?: ReactNode }) {
  return (
    <>
      <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
        <MiniReels />
        <h2 className="rv-t">{title}</h2>
        <p className="rv-lead rv-s max-w-[17rem]">{text}</p>
        {children}
      </div>
      <ReactionBar room={room} />
    </>
  );
}

function MiniReels() {
  return (
    <svg viewBox="0 0 150 70" className="rv-reels w-36" aria-hidden>
      <path d="M35 58L55 66H95L115 58" fill="none" stroke="#54290f" strokeWidth="3" />
      {[35, 115].map((x) => (
        <g key={x} style={{ transformOrigin: `${x}px 34px`, animation: "rv-spin 5s linear infinite reverse" }} className="motion-reduce:!animate-none">
          <circle cx={x} cy="34" r="31" fill="#2b2f2f" />
          <circle cx={x} cy="34" r="22" fill="#6d3f22" />
          {[0, 120, 240].map((a) => (
            <path key={a} d={`M${x - 5} 28L${x - 8} 5H${x + 8}L${x + 5} 28Z`} fill="#d9dbd2" transform={`rotate(${a} ${x} 34)`} />
          ))}
          <circle cx={x} cy="34" r="9" fill="#d9dbd2" />
          <circle cx={x} cy="34" r="3.5" fill="#2b2f2f" />
        </g>
      ))}
    </svg>
  );
}

const IOS = /iPhone|iPad/.test(navigator.userAgent);

/** На що писати: мікрофон екрана чи власний телефон */
function MicChoice({ g, me, code, priv, send, open }: Props & { open?: boolean }) {
  const [asked, setAsked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [denied, setDenied] = useState(false);
  const port = useSecurePort();
  const ready = g.phones.includes(me.id);
  if (micAllowed()) {
    if (ready && g.tv === "ok")
      return (
        <div className="grid w-full grid-cols-2 gap-2">
          {(["phone", "tv"] as const).map((d) => (
            <button key={d} className="rv-btn" data-kind="soft" data-on={priv.device === d ? true : undefined} onClick={() => send({ type: "device", device: d })}>
              {d === "phone" ? "Мій телефон" : "Мікрофон екрана"}
            </button>
          ))}
        </div>
      );
    if (ready) return <p className="rv-s font-bold">Мікрофон телефона готовий</p>;
    return (
      <>
        <button
          className="rv-btn"
          data-kind={g.tv === "ok" ? "soft" : "go"}
          data-testid="rev-mic"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            const ok = await askMic();
            setBusy(false);
            setDenied(!ok);
            send({ type: "mic", ok });
          }}
        >
          Писати на свій телефон
        </button>
        {denied && <p className="rv-s">Браузер не дає мікрофон. Дозволь його в налаштуваннях сайту й натисни ще раз.</p>}
      </>
    );
  }
  if (!port) return g.tv === "ok" ? <p className="rv-s font-bold">Говоритимеш у мікрофон біля екрана</p> : null;
  if (!asked && !open)
    return (
      <>
        {g.tv === "ok" && <p className="rv-s font-bold">Говоритимеш у мікрофон біля екрана</p>}
        <button className="text-[15px] font-bold underline underline-offset-4" onClick={() => setAsked(true)}>
          Хочу писати на свій телефон
        </button>
      </>
    );
  return (
    <div className="rv-help flex w-full flex-col gap-2 rounded-xl bg-[#fff6e0] p-3 text-left">
      <p className="rv-s">
        Мікрофон працює лише на захищеній сторінці. Браузер попередить про сертифікат, бо це ваш власний комп'ютер. Натисни {IOS ? <><b>«Показати подробиці»</b>, далі <b>«відвідати цей веб-сайт»</b></> : <><b>«Додатково»</b>, далі <b>«Перейти на сайт»</b></>}. Гра не перерветься.
      </p>
      <a className="rv-btn" data-kind="go" data-testid="rev-secure" href={carryUrl(port, code, me.name)}>
        Перейти й писати
      </a>
    </div>
  );
}

let portCache: number | null | undefined;
function useSecurePort() {
  const [port, setPort] = useState<number | null>(portCache ?? null);
  useEffect(() => {
    if (portCache !== undefined || location.protocol === "https:") return;
    fetch(`${serverUrl()}/join-info`)
      .then((r) => r.json())
      .then((d: { securePort?: number | null }) => setPort((portCache = d.securePort ?? null)))
      .catch(() => {});
  }, []);
  return port;
}

function Write({ priv, send, g }: Props) {
  const [text, setText] = useState("");
  const { seconds } = useCountdown(g.timer, g.serverNow);
  const ok = text.trim().length >= 3;
  return (
    <>
      <Top title="Що скажеш?" seconds={seconds} />
      <div className="flex flex-col gap-2">
        {priv.picks?.map((t, i) => (
          <button key={t} className="rv-btn !justify-start !text-left" data-kind="soft" data-testid="rev-pick" onClick={() => (buzz(15), send({ type: "pick", i }))}>
            {t}
          </button>
        ))}
      </div>
      <form
        className="mt-auto flex flex-col gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (ok) send({ type: "own", text });
        }}
      >
        <label className="rv-s font-bold" htmlFor="rev-own">
          Або своя, коротка
        </label>
        <input id="rev-own" value={text} maxLength={REV_OWN_MAX} onChange={(e) => setText(e.target.value)} placeholder="Два-чотири слова" autoComplete="off" className="w-full rounded-xl border-2 border-[#b59f74] bg-[#fffaf0] px-3 py-3 text-lg font-bold text-[#221611] placeholder:text-[#a08a68]" />
        <button className="rv-btn" data-kind="go" disabled={!ok}>
          Скажу це
        </button>
      </form>
    </>
  );
}

function Top({ title, seconds }: { title: string; seconds: number }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <h2 className="rv-t">{title}</h2>
      <span className="rounded-md bg-[#221611] px-2 py-0.5 text-xl font-extrabold tabular-nums" style={{ color: seconds <= 5 ? "#ff8a5c" : "#f0e4c8" }}>
        {seconds}
      </span>
    </div>
  );
}

/** Кабінка запису: велика червона кнопка */
function Booth({ g, send, level }: Props & { level: () => number }) {
  const r = g.rec!;
  const { seconds } = useCountdown(g.timer, g.serverNow);
  const saying = g.phase === "say";
  const btn = useRef<HTMLButtonElement>(null);
  const [held, setHeld] = useState(false);
  const pressed = useRef(0);
  const sent = useRef(false);
  const on = held || r.state === "on";

  // Своя черга — телефон озивається
  useEffect(() => buzz([60, 60, 60]), []);
  // Плівка скінчилась або запис пішов далі
  useEffect(() => {
    if (r.state !== "on" && r.state !== "ready") {
      setHeld(false);
      sent.current = false;
    }
  }, [r.state]);
  useEffect(() => {
    if (r.state !== "on") return;
    let last = 0;
    const id = setInterval(() => {
      const v = r.device === "phone" ? level() : 0.35 + Math.random() * 0.3;
      btn.current?.style.setProperty("--lvl", v.toFixed(2));
      if (r.device === "phone" && (last = 1 - last)) send({ type: "level", v: Number(v.toFixed(2)) });
    }, 60);
    return () => clearInterval(id);
  }, [r.state, r.device]); // eslint-disable-line react-hooks/exhaustive-deps

  const begin = () => {
    if (r.state !== "ready" || sent.current) return;
    sent.current = true;
    pressed.current = performance.now();
    setHeld(true);
    buzz(25);
    send({ type: "rec", on: true });
  };
  const end = () => {
    if (!sent.current) return;
    sent.current = false;
    setHeld(false);
    buzz(15);
    send({ type: "rec", on: false });
  };
  /** Відпустили після короткого дотику — лишаємо писати, доки торкнуться вдруге */
  const release = () => {
    if (sent.current && performance.now() - pressed.current > 380) end();
  };

  if (r.state === "done")
    return (
      <>
        <Top title="Записано" seconds={seconds} />
        <Wave clip={r.clip} />
        <p className="rv-s">{saying ? "Зараз усі почують це навпаки." : "Що з цього вийде, дізнаємось, коли запишуться всі."}</p>
        <div className="mt-auto flex flex-col gap-3">
          <button className="rv-btn" data-kind="go" data-testid="rev-send" onClick={() => send({ type: "send" })}>
            Лишаємо так
          </button>
          {r.redo > 0 && (
            <button className="rv-btn" data-kind="soft" onClick={() => send({ type: "redo" })}>
              Переписати, один раз
            </button>
          )}
        </div>
      </>
    );
  const wrong = r.error === "quiet" ? "Нічого не чути. Говори ближче й голосніше." : r.error === "lost" ? "Запис загубився. Спробуй ще раз." : null;
  return (
    <>
      <Top title={saying ? "Скажи свою фразу" : "Повтори, що чуєш"} seconds={seconds} />
      <p className="rv-s" style={wrong ? { color: "#a92c10", fontWeight: 700 } : undefined}>
        {wrong ?? (r.device === "phone" ? "Говори в телефон." : "Говори в мікрофон біля екрана.")}
      </p>
      <div className="flex flex-1 items-center justify-center py-3">
        <button
          ref={btn}
          className="rv-rec"
          data-on={on}
          data-testid="rev-rec"
          disabled={r.state === "busy"}
          onPointerDown={(e) => {
            if (sent.current) return end();
            e.currentTarget.setPointerCapture?.(e.pointerId);
            begin();
          }}
          onPointerUp={release}
          onPointerCancel={release}
          onContextMenu={(e) => e.preventDefault()}
          onKeyDown={(e) => {
            if ((e.key === " " || e.key === "Enter") && !e.repeat) (e.preventDefault(), sent.current ? end() : begin());
          }}
        >
          {r.state === "busy" ? "Хвильку…" : on ? "Говори!" : <>Тримай<br />і говори</>}
        </button>
      </div>
      {!saying && (
        <div className="grid grid-cols-2 gap-2">
          {[false, true].map((slow) => (
            <button key={String(slow)} className="rv-btn" data-testid={slow ? "rev-slow" : "rev-again"} disabled={r.state !== "ready" || r.replays < 1} onClick={() => (buzz(12), send({ type: "replay", slow }))}>
              <Back />
              {slow ? "Повільно" : "Ще раз"}
            </button>
          ))}
        </div>
      )}
      <div className="flex items-center justify-between text-[14px] font-semibold text-[#59443a]">
        <span>{saying ? "До шести секунд" : `Прослухати ще: ${r.replays}`}</span>
        <button className="px-1 py-2 underline underline-offset-4" disabled={r.state !== "ready"} onClick={() => send({ type: "pass" })}>
          {saying ? "Хай каже диктор" : "Пропустити хід"}
        </button>
      </div>
    </>
  );
}

const Back = () => (
  <svg viewBox="0 0 20 20" width="16" height="16" aria-hidden>
    <path d="M11 3v14L1 10zM20 3v14L10 10z" fill="currentColor" />
  </svg>
);

function Wave({ clip }: { clip: RevClip | null }) {
  const p = clip?.peaks ?? [];
  return (
    <svg viewBox="0 0 288 90" className="w-full rounded-xl bg-[#0f2422]" aria-hidden>
      {p.map((v, i) => (
        <rect key={i} x={i * 4 + 0.7} width="2.6" y={45 - v * 0.38 - 1} height={v * 0.76 + 2} rx="1" fill="#ffb52e" />
      ))}
    </svg>
  );
}

function Guess({ g, priv, send }: Props) {
  const { seconds } = useCountdown(g.timer, g.serverNow);
  return (
    <>
      <Top title="Що це за фраза?" seconds={seconds} />
      <p className="rv-s">{priv.answer === null ? `Зараз відповідь коштує ${g.worth}. Далі дешевше.` : "Відповідь прийнято. Слухай далі."}</p>
      <div className="flex flex-1 flex-col justify-center gap-2">
        {g.options.map((t, i) => (
          <button key={t} className="rv-btn !min-h-[46px] !justify-start !py-2 !text-left" data-kind="soft" data-on={priv.answer === null ? undefined : priv.answer === i} data-testid="rev-option" disabled={priv.answer !== null && priv.answer !== i} onClick={() => priv.answer === null && (buzz(20), send({ type: "answer", i }))}>
            {t}
          </button>
        ))}
      </div>
    </>
  );
}

function Vote({ g, me, priv, byId, send }: Props) {
  const { seconds } = useCountdown(g.timer, g.serverNow);
  const sound = useRef<Sound | null>(null);
  const [now, setNow] = useState<string | null>(null);
  useEffect(() => () => sound.current?.stop(), []);
  const hear = async (id: string, clip: RevClip | null) => {
    sound.current?.stop();
    if (!clip) return;
    setNow(id);
    const s = await playClip(clip);
    sound.current = s;
    setTimeout(() => setNow((x) => (x === id && sound.current === s ? null : x)), clip.ms + 100);
  };
  return (
    <>
      <Top title="Чия касета найкраща?" seconds={seconds} />
      <div className="flex flex-1 flex-col justify-center gap-2.5">
        {g.takes.map((x) => {
          const p = byId.get(x.by);
          const own = x.by === me.id;
          return (
            <div key={x.by} className="flex gap-2">
              <button className="rv-btn !min-w-0 flex-1 !justify-start !text-left" data-kind="soft" data-testid="rev-vote" data-on={priv.vote === x.by ? true : undefined} disabled={own} onClick={() => (buzz(20), send({ type: "vote", id: x.by }))}>
                <Avatar avatar={p?.avatar ?? 0} size={34} />
                <span className="min-w-0 [overflow-wrap:anywhere]">{own ? "Твоя" : p?.name}</span>
              </button>
              <button className="rv-btn !w-14 !px-0" aria-label={`Послухати: ${p?.name}`} onClick={() => void hear(x.by, x.flip)}>
                <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden>
                  {now === x.by ? <path d="M3 3h5v14H3zM12 3h5v14h-5z" fill="currentColor" /> : <path d="M4 2v16l14-8z" fill="currentColor" />}
                </svg>
              </button>
            </div>
          );
        })}
      </div>
    </>
  );
}
