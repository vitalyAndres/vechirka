import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { GameMsg, TR, TR_POINTS, TR_TEAMS, trExhibit, type TrAction, type TrGuideView, type TrMateView, type TrPrivate, type TrPublic, type TrVisitorView } from "@vechirka/shared";
import { useCountdown, useGamePublic } from "../../lib/useGame";
import { buzz } from "../../lib/sfx";
import { useWakeLock } from "../../lib/useWakeLock";
import { TimerBar } from "../../components/Timer";
import { FinalPlayer } from "../Final";
import { Watch } from "../common";
import type { PlayerGameProps } from "../types";
import { Exhibit } from "./exhibits";
import { Guide, Visitor, type Mood } from "./people";
import { finalTeams, wordsText } from "./TourHost";

interface Props {
  g: TrPublic;
  me: string;
  name: (id: string | null | undefined) => string;
  send: (a: TrAction) => void;
}
/** Підстави на телефоні відкриваємо після того, як їх покаже ТВ */
const TV_MS = 5200;

export function TourPlayer({ room, state, players, me, priv }: PlayerGameProps<TrPrivate>) {
  const g = useGamePublic<TrPublic>(state);
  useWakeLock();
  const myTurn = !!g && ((g.phase === "prep" && g.guides.includes(me.id)) || (g.phase === "talk" && g.talker === me.id));
  useEffect(() => {
    if (myTurn) buzz([60, 40, 120]);
  }, [myTurn]);
  if (!g) return null;
  if (g.phase === "final") return <FinalPlayer players={players} me={me} room={room} awards={g.awards} teams={finalTeams(g)} />;
  const i = g.order.indexOf(me.id);
  if (i < 0 || !priv) return <Watch room={room} emoji="🏛️" title="Дивись на екран" text="Екскурсія вже йде. Слухай гіда: щось у цій історії зайве!" />;
  const p: Props = { g, me: me.id, name: (id) => players.find((q) => q.id === id)?.name ?? "Хтось", send: (a) => room.send(GameMsg.Action, a) };
  const gv = priv.guide;
  const v = priv.visitor;
  const mate = priv.mate;

  if (g.phase === "intro" && g.teams) return <TeamPick {...p} i={i} />;
  if (g.phase === "intro" || (!gv && !v))
    return (
      <Center>
        <Figure guide i={i} size={230} />
        <h2 className="font-display text-3xl leading-tight font-black">Уніформа вже чекає</h2>
        <p className="max-w-[30ch] text-lg leading-snug font-bold text-cream/75">Коли настане твоя черга вести, таємні слова прийдуть на цей екран</p>
      </Center>
    );
  switch (g.phase) {
    case "prep":
      return gv ? <Ready {...p} v={gv} /> : <Ask {...p} v={v!} mate={mate} />;
    case "talk":
      return gv ? <Speak {...p} v={gv} i={i} /> : mate ? <Help {...p} v={mate} /> : <Listen {...p} v={v!} />;
    case "guess":
      return gv || mate ? <Poker {...p} v={(gv ?? mate)!} /> : <Guess key={g.tour} {...p} v={v!} />;
    case "check":
      return <Check key={g.tour} {...p} v={mate ? null : v} i={i} />;
    case "score": {
      const gain = g.result?.gained[me.id] ?? 0;
      const r = g.reveal;
      // У командах аркуш спільний: рахуємо все, що вписали свої
      const caught = r ? [...new Set(g.teams ? Object.values(r.picks).flat() : r.picks[me.id])].filter((w) => r.secret.includes(w) && r.said.includes(w)).length : 0;
      return (
        <Center>
          <Figure guide={!!gv} i={i} size={210} mood={gain >= 80 ? "joy" : "ok"} />
          <p className="font-display text-5xl font-black text-sun" data-testid="tour-gain">
            +{gain}
          </p>
          {g.teams && <TeamTag t={teamOf(g, me.id)} />}
          <p className="max-w-[30ch] text-lg font-bold text-cream/80">
            {gv || mate ? `Непоміченими лишилися: ${g.result?.hidden} з ${g.result?.total}` : `Упізнано підстав: ${caught} з ${g.k}`}
          </p>
        </Center>
      );
    }
    default:
      return null;
  }
}

const Center = ({ children }: { children: ReactNode }) => <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center">{children}</div>;

const Figure = ({ guide, i, size, mood }: { guide?: boolean; i: number; size: number; mood?: Mood }) => (
  <svg viewBox={guide ? "-120 -290 290 300" : "-120 -190 240 210"} style={{ height: size }} aria-hidden>
    {guide ? <Guide i={i} mood={mood} /> : <Visitor i={i} mood={mood ?? "ok"} />}
  </svg>
);

const Title = ({ children }: { children: ReactNode }) => <h2 className="font-display text-xl leading-tight font-black">{children}</h2>;

// ---------- Команди ----------

const teamOf = (g: TrPublic, id: string) => Math.max(0, g.teams?.members.findIndex((t) => t.includes(id)) ?? 0);

const TeamTag = ({ t }: { t: number }) => (
  <span className="rounded-lg border-[3px] border-ink px-3 py-0.5 text-lg font-black text-[#1b1626]" style={{ background: TR_TEAMS[t].color }}>
    {TR_TEAMS[t].title}
  </span>
);

/** Перед початком можна перейти до інших */
function TeamPick({ g, me, name, send, i }: Props & { i: number }) {
  const [asked, setAsked] = useState(false);
  const t = teamOf(g, me);
  const from = useRef(t);
  useEffect(() => {
    if (from.current !== t) setAsked(false);
    from.current = t;
  }, [t]);
  return (
    <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-3 text-center" data-testid="tour-team" data-team={t}>
      <Figure guide i={i} size={150} />
      <h2 className="font-display text-2xl leading-tight font-black">Твоя команда</h2>
      <TeamTag t={t} />
      <p className="max-w-[30ch] text-base leading-snug font-bold text-cream/80">{g.teams!.members[t].filter((q) => q !== me).map(name).join(", ")}</p>
      <p className="max-w-[32ch] text-base leading-snug font-bold text-cream/75">Коли ведуть свої, допомагай ховати слова. Коли суперники, лови їхні підстави гуртом</p>
      <button className="btn min-h-12 bg-night-2 px-4 text-lg" aria-pressed={asked} onClick={() => (buzz(14), setAsked(!asked), send({ t: "team" }))} data-testid="tour-team-swap">
        {asked ? "Чекаємо, хто поміняється" : `Перейти в «${TR_TEAMS[1 - t].title}»`}
      </button>
    </div>
  );
}

// ---------- Гід ----------

function Ready({ g, me, name, send, v }: Props & { v: TrGuideView }) {
  const [swap, setSwap] = useState(false);
  const ex = trExhibit(v.options[v.chosen])!;
  const mates = g.guides.length > 1;
  if (v.ready)
    return (
      <Center>
        <Exhibit id={ex.id} className="h-52" />
        <h2 className="font-display text-2xl leading-tight font-black">{ex.title}</h2>
        <Words list={v.secret} />
        <p className="text-lg font-bold text-cream/75">Зала обирає питання. Повтори слова подумки</p>
      </Center>
    );
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2" data-testid="tour-ready">
      <Title>{mates ? "Ви ведете разом" : "Ця екскурсія твоя"}</Title>
      <TimerBar timer={g.timer} serverNow={g.serverNow} />
      <div className="sticker flex gap-2 bg-night-2 p-2">
        <div className="flex w-28 shrink-0 flex-col items-center gap-1">
          <Exhibit id={ex.id} className="h-26" />
          {v.lead && (
            <button className="btn min-h-10 w-full bg-night px-1 py-1 text-sm" onClick={() => (buzz(10), send({ t: "exhibit", i: 1 - v.chosen }))} data-testid="tour-other">
              Інший
            </button>
          )}
        </div>
        <div className="min-w-0 text-left">
          <p className="leading-tight font-black text-sun">{ex.title}</p>
          {ex.facts.map((f) => (
            <p key={f} className="mt-1 text-[13px] leading-[1.15] font-semibold text-cream/85">
              {f}
            </p>
          ))}
        </div>
      </div>
      <div className="flex items-center justify-between gap-2">
        <p className="text-base leading-tight font-black">{swap ? "Яке слово замінити?" : "Встав непомітно:"}</p>
        {v.swap && (
          <button className="btn min-h-9 bg-night-2 px-3 py-1 text-sm" aria-pressed={swap} onClick={() => (buzz(10), setSwap(!swap))} data-testid="tour-swap">
            {swap ? "Не треба" : "Замінити одне"}
          </button>
        )}
      </div>
      <Words list={v.secret} onPick={swap && v.swap ? (w) => (buzz(20), send({ t: "swap", w }), setSwap(false)) : undefined} />
      <p className="text-base leading-tight font-black text-cream/80">Приманки, кажи голосно:</p>
      <Words list={v.bait} bait />
      {g.mates.length > 0 && <p className="text-sm font-bold text-cream/70">Свої в залі: {g.mates.map(name).join(", ")}. Вони бачать твої слова й позначатимуть сказане</p>}
      {mates && <p className="text-sm font-bold text-cream/70">Поруч: {g.guides.filter((q) => q !== me).map(name).join(", ")}. Слова в кожного свої, і це таємниця</p>}
      <button className="btn mt-auto min-h-13 py-1.5 bg-sun px-3 text-xl text-ink" onClick={() => (buzz([20, 30, 50]), send({ t: "ready" }))} data-testid="tour-go">
        Готово, відкривайте!
      </button>
    </div>
  );
}

function Words({ list, bait, onPick }: { list: string[]; bait?: boolean; onPick?: (w: string) => void }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {list.map((w) => (
        <button key={w} type="button" disabled={!onPick} onClick={() => onPick?.(w)} className={`sticker-sm px-2.5 py-1 text-lg leading-tight font-black disabled:opacity-100 ${bait ? "bg-night-2 text-cream" : `bg-sun text-ink ${onPick ? "animate-wiggle" : ""}`}`} data-testid={bait ? "tour-bait" : "tour-secret"}>
          {w}
        </button>
      ))}
    </div>
  );
}

/** Гід говорить: слова — кнопки, щоб позначати сказане */
function Speak({ g, me, name, send, v, i }: Props & { v: TrGuideView; i: number }) {
  const mine = g.talker === me;
  const solo = g.guides.length === 1;
  const { fraction, seconds } = useCountdown(g.timer, g.serverNow);
  const passed = g.timer ? (1 - fraction) * g.timer.duration : 0;
  // Сервер відпускає раніше, ніж здається, тому кнопка чекає із запасом
  const free = passed > Math.min(17_000, (g.timer?.duration ?? 0) * 0.36);
  const ex = trExhibit(g.exhibit);
  const all = v.secret.every((w) => v.said.includes(w));
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2.5" data-testid="tour-speak" data-mine={mine}>
      <div className="flex items-center justify-between gap-2">
        <Title>{mine ? "Розповідай уголос!" : `Говорить ${name(g.talker)}`}</Title>
        <span className="font-display text-2xl font-black text-sun tabular-nums">{seconds}</span>
      </div>
      <p className="text-base leading-tight font-bold text-cream/80">Слово прозвучало — торкни його</p>
      <SaidButtons v={v} send={send} />
      {g.question ? (
        <div className="sticker bg-cream px-3 py-2 text-ink" data-testid="tour-asked">
          <p className="text-sm font-black">{name(g.question.who)} питає:</p>
          <p className={`leading-tight font-black ${g.question.text.length > 40 ? "text-base" : "text-xl"}`}>{g.question.text}</p>
        </div>
      ) : (
        <div className="flex items-center gap-2">
          <svg viewBox="-60 -290 130 300" className="h-24 shrink-0" aria-hidden>
            <Guide i={i} mood="talk" point={false} />
          </svg>
          <div>
            <p className="text-sm font-black text-cream/70">Якщо забракне слів:</p>
            <p className="text-base leading-tight font-bold">{ex?.facts[Math.min(2, Math.floor((1 - fraction) * 3))]}</p>
          </div>
        </div>
      )}
      {solo && (
        <button className={`btn mt-auto min-h-13 py-1.5 px-3 text-lg ${all ? "bg-sun text-ink" : "bg-night-2"}`} disabled={!free} onClick={() => (buzz([20, 30, 50]), send({ t: "end" }))} data-testid="tour-end">
          {free ? "Дякую за увагу!" : "Ще трохи порозповідай"}
        </button>
      )}
    </div>
  );
}

/** Свій у залі: гід говорить, а позначає хто встиг */
function Help({ g, name, send, v }: Props & { v: TrMateView }) {
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2.5" data-testid="tour-help">
      <TimerBar timer={g.timer} serverNow={g.serverNow} />
      <Title>{name(g.talker)} розповідає, а ти прикриваєш</Title>
      <p className="text-base leading-tight font-bold text-cream/80">Слово прозвучало — торкни його</p>
      <SaidButtons v={v} send={send} />
      <p className="mt-auto text-base leading-snug font-bold text-cream/75">Кивай і дивуйся. На приманках можна й охнути, а на підставах краще не ворушитися</p>
    </div>
  );
}

function SaidButtons({ v, send }: { v: TrMateView; send: Props["send"] }) {
  const Btn = ({ w, bait }: { w: string; bait?: boolean }) => {
    const on = v.said.includes(w);
    return (
      <button
        aria-pressed={on}
        className={`btn relative flex min-h-11 w-full items-center justify-center py-1 gap-1.5 px-1.5 leading-tight ${bait ? (w.length > 9 ? "text-xs" : w.length > 7 ? "text-sm" : "text-base") : w.length > 16 ? "text-base" : "text-xl"} ${on ? "bg-lime text-ink" : bait ? "bg-night-2" : "bg-sun text-ink"}`}
        onClick={() => (buzz(on ? 10 : 25), send({ t: "said", w, on: !on }))}
        data-testid={bait ? "tour-say-bait" : "tour-say"}
      >
        {on && (
          <svg viewBox="0 0 20 16" className={bait ? "absolute top-0.5 right-1 h-2.5" : "h-3.5 shrink-0"} aria-hidden>
            <path d="M2 8l5 6L18 2" fill="none" stroke="currentColor" strokeWidth={4} strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        )}
        <span className="min-w-0 break-words">{w}</span>
      </button>
    );
  };
  return (
    <>
      <div className="flex flex-col gap-2">
        {v.secret.map((w) => (
          <Btn key={w} w={w} />
        ))}
      </div>
      <p className="text-sm leading-none font-black text-cream/70">Приманки</p>
      <div className="grid auto-cols-fr grid-flow-col gap-1.5">
        {v.bait.map((w) => (
          <Btn key={w} w={w} bait />
        ))}
      </div>
    </>
  );
}

function Poker({ g, send, v }: Props & { v: TrMateView }) {
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3" data-testid="tour-poker">
      <Title>{g.teams ? "Суперники вписують здогадки" : "Зала вписує здогадки"}. Тримай обличчя!</Title>
      <TimerBar timer={g.timer} serverNow={g.serverNow} />
      <p className="text-lg leading-snug font-bold text-cream/80">Перевір, чи позначено все, що прозвучало:</p>
      <SaidButtons v={v} send={send} />
      <p className="mt-auto text-base font-bold text-cream/70">Не сказане слово балів не дасть. Позначиш зайве — зала заперечить</p>
    </div>
  );
}

// ---------- Відвідувач ----------

function Ask({ g, name, send, v, mate }: Props & { v: TrVisitorView; mate: TrMateView | null }) {
  const [text, setText] = useState("");
  const own = text.trim().length > 2;
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2.5" data-testid="tour-ask">
      <Title>{mate ? "Допоможи своєму гідові" : "Питання для гіда наосліп"}</Title>
      <TimerBar timer={g.timer} serverNow={g.serverNow} />
      {mate ? (
        <div className="flex flex-col gap-1">
          <Words list={mate.secret} />
          <p className="text-base leading-snug font-bold text-cream/80">Це таємні слова твого гіда. Постав питання, яке до них підведе</p>
        </div>
      ) : (
      <p className="text-base leading-snug font-bold text-cream/80">Екскурсію {g.guides.length > 1 ? "ведуть" : "веде"} {g.guides.map(name).join(", ")}. Що під простирадлом, ніхто не знає, тож питай що завгодно</p>
      )}
      {v.questions.map((q, i) => (
        <button key={q} aria-pressed={v.asked === q} className={`btn px-3 leading-tight ${mate ? "min-h-12 py-1 text-base" : "min-h-14 py-2 text-lg"} ${v.asked === q ? "bg-sun text-ink" : "bg-night-2"}`} onClick={() => (buzz(14), send({ t: "ask", i }))} data-testid="tour-question-option">
          {q}
        </button>
      ))}
      <form
        className="mt-1 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (own) (buzz(20), send({ t: "ask", text }), setText(""));
        }}
      >
        <input value={text} onChange={(e) => setText(e.target.value)} maxLength={70} placeholder="Або своє питання" className="sticker-sm min-w-0 flex-1 bg-cream px-3 py-2 text-lg font-bold text-ink placeholder:text-ink/50" data-testid="tour-own" />
        <button className="btn min-h-12 bg-sun px-4 text-lg text-ink" disabled={!own}>
          Спитати
        </button>
      </form>
      {v.asked && <p className={`mt-auto text-center leading-tight font-black text-sun ${mate ? "truncate text-base" : "text-lg"}`} data-testid="tour-asked-ok">{v.questions.includes(v.asked) ? "Питання записано" : `Записано: ${v.asked}`}</p>}
    </div>
  );
}

function Listen({ g, name, send, v }: Props & { v: TrVisitorView }) {
  const [hit, setHit] = useState(0);
  const off = v.alarms === 0;
  return (
    <div className="flex min-h-0 flex-1 flex-col items-center gap-3 text-center" data-testid="tour-listen">
      <TimerBar timer={g.timer} serverNow={g.serverNow} />
      <Title>{name(g.talker)} розповідає. Слухай, що тут зайве</Title>
      <button
        type="button"
        disabled={off}
        onClick={() => (buzz([30, 30, 60]), setHit(hit + 1), send({ t: "alarm" }))}
        className="my-auto w-full touch-manipulation transition-transform select-none active:scale-95 disabled:opacity-50"
        data-testid="tour-alarm"
      >
        <svg viewBox="-120 -130 240 250" className="w-full" style={{ height: "min(320px, calc(100dvh - 415px))" }} aria-hidden>
          <g stroke="#1b1626" strokeWidth={6} strokeLinejoin="round">
            <path d="M-112 74C-112 116 112 116 112 74V44H-112Z" fill="#6b3a2c" />
            <ellipse cx="0" cy="44" rx="112" ry="40" fill="#d9a441" />
            <path d="M-88 34C-88 76 88 76 88 34V6H-88Z" fill="#8f2430" />
            <ellipse cx="0" cy="2" rx="88" ry="62" fill="#e0454f" />
            <path d="M-62-18C-48-40-22-48 4-48" fill="none" stroke="#fff" strokeWidth={9} strokeLinecap="round" opacity={0.6} />
          </g>
          <text x="0" y="16" fontSize="64" fontWeight={900} textAnchor="middle" fill="#fff" stroke="#1b1626" strokeWidth={11} paintOrder="stroke" fontFamily="'Unbounded Variable', sans-serif">
            ?!
          </text>
        </svg>
      </button>
      <h3 className={`font-display leading-tight font-black ${off ? "text-2xl" : "text-3xl"}`}>{off ? "Тривоги скінчились" : "Підозріло!"}</h3>
      <div className="flex gap-2" aria-label={`Лишилось: ${v.alarms}`}>
        {Array.from({ length: TR.alarms }, (_, i) => (
          <span key={i} className={`h-5 w-5 rounded-full border-[3px] border-ink ${i < v.alarms ? "bg-buoy" : "bg-night-2"}`} />
        ))}
      </div>
      <p className="max-w-[34ch] text-base leading-snug font-bold text-cream/75">Тисни, щойно почуєш дивне слово. Впишеш його потім — ще +{TR_POINTS.hot}{g.teams ? ". Тривоги спільні на команду" : ""}</p>
    </div>
  );
}

const CLAPS = ["Гроші назад", "Було непогано", "Ще раз на біс!"];

/** Рядок для здогадки. Пише одразу на сервер, тож кінець часу нічого не з'їсть; чуже видно, доки сам тут не пишеш */
function Slot({ n, value, by, busy, last, twin, onWrite, onNext, onHold }: { n: number; value: string; by?: string; /** Хто інший зараз тут пише */ busy?: string; last: boolean; twin: boolean; onWrite: (text: string) => void; onNext: () => void; onHold?: (on: boolean) => void }) {
  const [text, setText] = useState(value);
  const own = useRef({ focus: false, dirty: false, timer: 0 });
  useEffect(() => {
    if (!own.current.focus || busy) setText(value);
  }, [value, busy]);
  const flush = (t: string) => {
    clearTimeout(own.current.timer);
    if (own.current.dirty) onWrite(t);
    own.current.dirty = false;
  };
  return (
    <label className="sticker-sm flex min-h-13 items-center gap-2 bg-cream pr-2.5 pl-3 text-ink" data-busy={!!busy}>
      <span className="font-display text-xl font-black text-ink/45">{n}</span>
      <input
        value={text}
        readOnly={!!busy}
        maxLength={TR.guess}
        placeholder={busy ? "" : "Підставне слово"}
        autoComplete="off"
        autoCapitalize="none"
        enterKeyHint={last ? "done" : "next"}
        className="min-w-0 flex-1 bg-transparent py-2 text-xl font-black outline-none placeholder:font-bold placeholder:text-ink/40"
        onFocus={() => ((own.current.focus = true), onHold?.(true))}
        onBlur={() => {
          own.current.focus = false;
          if (own.current.dirty) flush(text);
          else setText(value);
          onHold?.(false);
        }}
        onChange={(e) => {
          const t = e.target.value;
          // Рядок встиг звільнитися, доки думалося, — займаємо знову
          if (!own.current.dirty) onHold?.(true);
          setText(t);
          own.current.dirty = true;
          clearTimeout(own.current.timer);
          own.current.timer = window.setTimeout(() => flush(t), 180);
        }}
        onKeyDown={(e) => {
          if (e.key !== "Enter") return;
          e.preventDefault();
          flush(text);
          onNext();
        }}
        data-testid="tour-slot"
      />
      {busy ? <span className="shrink-0 truncate text-sm font-black text-ink/60">пише {busy}</span> : twin ? <span className="shrink-0 text-sm font-black text-[#b3261e]">уже є</span> : by && <span className="max-w-24 shrink-0 truncate text-sm font-black text-ink/60">{by}</span>}
    </label>
  );
}

function Guess({ g, me, name, send, v }: Props & { v: TrVisitorView }) {
  const form = useRef<HTMLFormElement>(null);
  const team = !!g.teams;
  const key = (w: string) => w.trim().toLocaleLowerCase("uk");
  const filled = v.sheet.filter(Boolean).length;
  const submit = (e: FormEvent) => {
    e.preventDefault();
    (document.activeElement as HTMLElement | null)?.blur();
    buzz([20, 30, 50]);
    send({ t: "lock", on: !v.locked });
  };
  const next = (i: number) => {
    const all = form.current?.querySelectorAll("input");
    if (all?.[i + 1]) all[i + 1].focus();
    else all?.[i]?.blur();
  };
  if (v.locked && !team)
    return (
      <div className="flex min-h-0 flex-1 flex-col gap-3" data-testid="tour-clap">
        <Title>Як тобі екскурсія?</Title>
        <TimerBar timer={g.timer} serverNow={g.serverNow} />
        {CLAPS.map((c, i) => (
          <button key={c} aria-pressed={v.clap === i} className={`btn flex min-h-20 items-center gap-4 px-4 text-xl ${v.clap === i ? "bg-sun text-ink" : "bg-night-2"}`} onClick={() => (buzz(14), send({ t: "clap", v: i }))}>
            <Hands n={i} />
            {c}
          </button>
        ))}
        <p className="mt-auto text-center text-lg font-bold text-cream/75">{v.clap === null ? "Гід отримає бали за оплески" : "Чекаємо решту зали"}</p>
      </div>
    );
  const wait = g.visitors.filter((q) => !g.mates.includes(q) && !g.done.includes(q) && q !== me);
  return (
    <form ref={form} onSubmit={submit} className="flex min-h-0 flex-1 flex-col gap-2.5" data-testid="tour-guess">
      <Title>Впиши {wordsText(g.k)}</Title>
      <TimerBar timer={g.timer} serverNow={g.serverNow} />
      {v.sheet.map((w, i) => (
        <Slot
          key={i}
          n={i + 1}
          value={w}
          by={team && v.by[i] && v.by[i] !== me ? name(v.by[i]) : undefined}
          busy={v.hold[i] && v.hold[i] !== me ? name(v.hold[i]) : undefined}
          onHold={team ? (on) => send({ t: "hold", i, on }) : undefined}
          last={i === v.sheet.length - 1}
          twin={!!w && v.sheet.findIndex((x) => key(x) === key(w)) < i}
          onWrite={(text) => send({ t: "write", i, text })}
          onNext={() => next(i)}
        />
      ))}
      <p className="text-base leading-snug font-bold text-cream/75">{team ? "Аркуш один на всю команду, радьтеся пошепки. " : ""}Спроб рівно {g.k}. Відмінок не має значення</p>
      <div className="mt-auto flex flex-col gap-2">
        {v.locked && wait.length > 0 && <p className="text-center text-base leading-tight font-bold text-cream/75">Чекаємо: {wait.map(name).join(", ")}</p>}
        <button className={`btn min-h-13 px-3 py-1.5 text-xl ${v.locked ? "bg-night-2" : "bg-sun text-ink"}`} data-testid="tour-lock" data-on={v.locked}>
          {v.locked ? "Ще подумаю" : filled === g.k ? "Це підстави!" : filled ? `Здати ${filled} з ${g.k}` : "Не маю здогадок"}
        </button>
      </div>
    </form>
  );
}

/** Долоні: чим тепліше приймають, тим ширше плескають */
const Hands = ({ n }: { n: number }) => (
  <svg viewBox="-36 -34 72 66" className="h-14 shrink-0" aria-hidden>
    <g stroke="#1b1626" strokeWidth={4.5} strokeLinejoin="round" strokeLinecap="round">
      {n === 0 ? (
        <path d="M-10 26V-2L-16-4C-24-4-24-14-14-14H-4V-24C-4-32 8-32 8-24V-10C22-12 24-4 22 6L18 26Z" fill="#f3c9a4" transform="rotate(180 2 0)" />
      ) : (
        <>
          <path d="M-26 22L-22-10C-20-22-10-22-10-12L-8 4L2 20Z" fill="#f3c9a4" transform="rotate(16)" />
          <path d="M26 22L22-10C20-22 10-22 10-12L8 4L-2 20Z" fill="#e2a67c" transform="rotate(-16)" />
          {n === 2 && <path d="M0-22V-32M-20-20L-27-28M20-20L27-28" stroke="#ffd15c" strokeWidth={6} />}
        </>
      )}
    </g>
  </svg>
);

function Check({ g, send, v, i }: Props & { v: TrVisitorView | null; i: number }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    // На прискореному сервері фаза коротша, тож і чекаємо менше
    const id = setTimeout(() => setOpen(true), Math.min(TV_MS, (g.timer?.duration ?? TV_MS) * 0.4));
    return () => clearTimeout(id);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const r = g.reveal;
  if (!open || !r)
    return (
      <Center>
        <Figure guide={!v} i={i} size={220} mood="nervous" />
        <h2 className="font-display text-3xl leading-tight font-black">Дивись на екран</h2>
      </Center>
    );
  const claimed = Object.keys(r.by).map(Number).filter((w) => r.said.includes(w) || r.denied.includes(w));
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3" data-testid="tour-check">
      <Title>{v ? "Усе це справді прозвучало?" : g.teams ? "Суперники перевіряють, чи все прозвучало" : "Зала перевіряє, чи все прозвучало"}</Title>
      <TimerBar timer={g.timer} serverNow={g.serverNow} />
      <div className="flex flex-col gap-2">
        {claimed.map((w) => {
          const no = v ? v.denied.includes(w) : r.denied.includes(w);
          return (
            <div key={w} className="flex min-h-11 items-center gap-2">
              <span className={`min-w-0 flex-1 truncate text-lg font-black ${r.secret.includes(w) ? "text-sun" : "text-cream/80"} ${no ? "line-through" : ""}`}>{g.words[w]}</span>
              {v && (
                <button aria-pressed={no} className={`btn min-h-10 px-3 py-1 text-base ${no ? "bg-buoy text-white" : "bg-night-2"}`} onClick={() => (buzz(14), send({ t: "deny", w }))} data-testid="tour-deny">
                  Не було!
                </button>
              )}
            </div>
          );
        })}
        {!claimed.length && <p className="text-lg font-bold text-cream/75">Жодного зі своїх слів гід так і не сказав</p>}
      </div>
      {v && (
        <button className="btn mt-auto min-h-13 py-1.5 bg-sun px-3 text-xl text-ink" disabled={v.fair} onClick={() => (buzz(20), send({ t: "fair" }))} data-testid="tour-fair">
          {v.fair ? "Чекаємо решту…" : "Так, усе чесно"}
        </button>
      )}
    </div>
  );
}
