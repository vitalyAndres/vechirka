import { useEffect, useRef, useState, type FormEvent, type PointerEvent, type ReactNode } from "react";
import {
  GameMsg,
  PP_AWARD_MAX,
  PP_COMMENT_MAX,
  PP_FILL_MAX,
  PP_HUNCHES,
  PP_INK,
  PP_INKS,
  PP_PHOTOS,
  PP_POINTS,
  PP_QUESTION_MAX,
  PP_SOUNDS,
  type PPAction,
  type PPPrivate,
  type PPPublic,
  type PPSlide,
  type PPSound,
} from "@vechirka/shared";
import { useCountdown, useGamePublic } from "../../lib/useGame";
import { useWakeLock } from "../../lib/useWakeLock";
import { buzz } from "../../lib/sfx";
import { TimerBar } from "../../components/Timer";
import { Avatar } from "../../components/Avatar";
import type { PlayerView } from "../../lib/types";
import { FinalPlayer } from "../Final";
import { FitColumn, MiniScores, Watch } from "../common";
import type { PlayerGameProps } from "../types";
import { PickPhoto } from "../where/PhotoPin";
import { KIND_NAMES, Photo, Slide } from "./Slide";
import { Gauge } from "./hall";

interface Props {
  g: PPPublic;
  p: PPPrivate;
  me: string;
  send: (a: PPAction) => void;
  who: (id: string | null | undefined) => PlayerView | undefined;
  players: PlayerView[];
}

export function PowerpointerPlayer({ room, state, players, me, priv }: PlayerGameProps<PPPrivate>) {
  const g = useGamePublic<PPPublic>(state);
  useWakeLock();
  if (!g) return null;
  if (g.phase === "final") return <FinalPlayer players={players} me={me} room={room} awards={g.awards} />;
  if (!priv) return <Watch room={room} emoji="📽️" title="Сідай, де вільно" text="Конференція вже йде. До наступної встигнеш!" />;
  const who = (id: string | null | undefined) => players.find((x) => x.id === id);
  const props: Props = { g, p: priv, me: me.id, players, who, send: (a) => room.send(GameMsg.Action, a) };
  const speaker = who(g.speaker)?.name ?? "";
  switch (g.phase) {
    case "snap":
      return <Snap {...props} />;
    case "titles":
      return priv.slots.length ? <Titles {...props} /> : <Msg title="Зачекай" text="Інші вигадують теми" />;
    case "pick":
      if (priv.role === "speaker") return <Pick {...props} />;
      if (priv.role === "audience") return <Hunches {...props} />;
      return <Msg title="Ти асистент" text={`Підсовуватимеш слайди. На сцені ${speaker}, і вороття немає`} />;
    case "ready":
      if (priv.role === "speaker" && g.genre)
        return (
          <Msg title="Твій вихід">
            <p className="card px-4 py-3 text-xl leading-snug font-black">{g.title}</p>
            <p className="text-lg leading-snug font-bold">
              Ти {g.genre.role}. {g.genre.brief}
            </p>
          </Msg>
        );
      if (priv.role === "audience") return <Hunches {...props} />;
      return <Msg title="Готуй слайди" text={g.title ?? ""} />;
    case "present":
      if (priv.role === "speaker") return <OnStage {...props} />;
      if (priv.role === "assistant") return <Console key={g.talk} {...props} />;
      return <Hall key={g.talk} {...props} />;
    case "relayIntro":
      return <Msg title="Спільна доповідь" text="Коли твій вихід, поясни чужий слайд. Перше слово — «Отже»" />;
    case "relay":
      if (priv.role === "speaker") return <OnStage {...props} />;
      return <Hall key={`relay-${g.slideIndex}`} {...props} />;
    case "relayEnd": {
      const t = g.relay?.turns.find((x) => x.id === me.id);
      return <Msg title={t ? `+${t.points}` : "Оплески"} text="За спільну доповідь" />;
    }
    case "comments":
      return g.speaker === me.id ? <Protest {...props} /> : <Comment {...props} />;
    case "review":
      return <Review {...props} />;
    case "awardsWrite":
      return <AwardWrite {...props} />;
    case "awardsShow": {
      const mine = g.awards.filter((a) => a.playerId === me.id);
      return (
        <Msg title={mine.length ? `Нагород: ${mine.length}` : "Церемонія"} text={mine.length ? undefined : "Плескай і вдавай, що радієш за інших"}>
          {mine.map((a) => (
            <p key={a.id} className="card px-4 py-2 text-xl leading-snug font-black">
              {a.title}
            </p>
          ))}
        </Msg>
      );
    }
    default:
      return <Msg title="Займай місце" text="Правила на екрані. Кава після доповідей, якщо лишиться" />;
  }
}

/** Екран без дій: заголовок, рядок і, може, щось іще */
function Msg({ title, text, children }: { title: string; text?: string; children?: ReactNode }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center">
      <svg viewBox="0 0 120 90" className="w-40" aria-hidden>
        <g stroke="#1c1a17" strokeWidth="4" strokeLinejoin="round" strokeLinecap="round">
          <path d="M60 66V84M60 74L42 87M60 74L78 87" fill="none" stroke="currentColor" />
          <path d="M8 10H112V66H8Z" fill="#fbf7ea" />
          <path d="M4 6H116V14H4Z" fill="#a56f3e" />
          <path d="M20 54V40H32V54M40 54V30H52V54M60 54V44H72V54" fill="#ffd65a" strokeWidth="3" />
          <path d="M78 50L88 32 96 40 105 22" fill="none" stroke="#d8362a" />
        </g>
      </svg>
      <h2 className="font-display text-4xl leading-tight font-black text-balance">{title}</h2>
      {text && <p className="max-w-[28ch] text-lg leading-snug font-bold text-balance text-cream/80">{text}</p>}
      {children}
    </div>
  );
}

const Err = ({ p }: { p: PPPrivate }) => (p.error ? <p className="text-center font-bold text-buoy">{p.error}</p> : null);

// ---------- Підготовка ----------

function Snap({ g, p, me, send }: Props) {
  const n = g.photos[me] ?? 0;
  const [photo, setPhoto] = useState<{ base64: string; url: string } | null>(null);
  const [waiting, setWaiting] = useState(false);
  useEffect(() => {
    setPhoto(null);
    setWaiting(false);
  }, [n]);
  useEffect(() => {
    if (p.error) setWaiting(false);
  }, [p.error]);
  // Сервер міг не взяти фото (обрив зв'язку): за кілька секунд кнопка оживає
  useEffect(() => {
    if (!waiting) return;
    const id = setTimeout(() => setWaiting(false), 9000);
    return () => clearTimeout(id);
  }, [waiting]);
  if (g.done.includes(me)) return <Msg title={n ? `Здано фото: ${n}` : "Без фото так без фото"} text="Чекаємо решту. Свої знімки нікому не показуй" />;
  return (
    <FitColumn>
      <TimerBar timer={g.timer} serverNow={g.serverNow} />
      <p className="text-lg leading-snug font-bold">
        Фото {n + 1} з {PP_PHOTOS}. Щось, що важко пояснити. Пояснюватиме хтось інший
      </p>
      <PickPhoto url={photo?.url ?? null} onPick={setPhoto} className="min-h-0 flex-1" />
      <Err p={p} />
      <button
        className="btn-primary py-3 text-xl disabled:opacity-60"
        disabled={!photo || waiting}
        onClick={() => {
          send({ type: "photo", img: photo!.base64 });
          setWaiting(true);
        }}
        data-testid="pp-photo-send"
      >
        {waiting ? "Надсилаю…" : "Здати це фото"}
      </button>
      <button className="btn-sm bg-night-2 py-2.5 text-base" onClick={() => send({ type: "noPhoto" })} data-testid="pp-photo-done">
        {n ? "Досить фото" : "Без моїх фото"}
      </button>
    </FitColumn>
  );
}

function Titles({ g, p, send }: Props) {
  const [edit, setEdit] = useState<number | null>(null);
  const [text, setText] = useState("");
  const open = p.slots.find((s) => s.index === edit) ?? p.slots.find((s) => !s.fill) ?? null;
  useEffect(() => {
    setText(open?.fill ?? "");
  }, [open?.index]); // eslint-disable-line react-hooks/exhaustive-deps
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!open || !text.trim()) return;
    send({ type: "fill", index: open.index, text });
    setEdit(null);
    buzz([20, 40, 20]);
  };
  const line = (t: string, fill: string | null) => {
    const [a, b] = t.split("____");
    return (
      <>
        {a}
        <span className="rounded bg-[#ffd65a] px-1 text-[#1c1a17]">{fill || "______"}</span>
        {b}
      </>
    );
  };
  return (
    <div className="flex flex-1 flex-col gap-3">
      <TimerBar timer={g.timer} serverNow={g.serverNow} />
      {open ? (
        <form onSubmit={submit} className="flex flex-col gap-3">
          <p className="text-base font-bold">{open.kind === "title" ? `Тема ${open.index + 1} з 2. Захищати її буде хтось інший` : `Факт для чужого слайда. Покажуть — тобі +${PP_POINTS.fact}`}</p>
          <p className="card px-4 py-4 text-xl leading-snug font-black">{line(open.template, text.trim())}</p>
          <input data-alb="text" data-testid="pp-fill" className="input w-full text-xl" autoComplete="off" maxLength={PP_FILL_MAX} placeholder="Що в пропуску?" value={text} onChange={(e) => setText(e.target.value)} />
          <Err p={p} />
          <button className="btn-primary py-3 text-xl disabled:opacity-60" disabled={!text.trim()}>
            Записати
          </button>
        </form>
      ) : (
        <h2 className="font-display text-center text-2xl font-black">Готово. Чекаємо решту</h2>
      )}
      <div className="mt-1 flex flex-col gap-2">
        {p.slots
          .filter((s) => s.fill && s !== open)
          .map((s) => (
            <button key={s.index} className="btn-sm justify-start bg-night-2 px-3 py-2 text-left text-base leading-snug" onClick={() => setEdit(s.index)}>
              <span>{line(s.template, s.fill)}</span>
            </button>
          ))}
      </div>
    </div>
  );
}

function Pick({ g, p, send }: Props) {
  return (
    <FitColumn>
      <TimerBar timer={g.timer} serverNow={g.serverNow} />
      <h2 className="font-display text-2xl font-black">Обери свою ганьбу</h2>
      {p.titleOptions.map((o) => (
        <button key={o.id} className="btn-sm flex min-h-0 flex-1 flex-col items-start justify-center gap-1.5 overflow-hidden bg-night-2 px-4 py-2 text-left" onClick={() => send({ type: "pickTitle", id: o.id })} data-testid="pp-topic">
          <span className="text-lg leading-tight font-black">{o.text}</span>
          <span className="text-base leading-tight font-bold text-cream/80">
            {o.genre.title}: ти {o.genre.role}
          </span>
        </button>
      ))}
    </FitColumn>
  );
}

function Hunches({ g, p, send, who }: Props) {
  const mine = p.hunches.filter((h) => h.mine).length;
  return (
    <FitColumn>
      <TimerBar timer={g.timer} serverNow={g.serverNow} />
      <p className="text-lg leading-snug font-bold">
        На сцені {who(g.speaker)?.name}. Що точно прозвучить? Обери {PP_HUNCHES}, обрано {mine}
      </p>
      {p.hunches.map((h) => (
        <button
          key={h.id}
          className={`btn-sm min-h-0 flex-1 justify-start px-4 py-1.5 text-left text-lg leading-tight font-bold ${h.mine ? "bg-mint text-ink" : "bg-night-2"} ${!h.mine && mine >= PP_HUNCHES ? "opacity-50" : ""}`}
          aria-pressed={h.mine}
          onClick={() => send({ type: "hunch", id: h.id })}
          data-testid="pp-hunch"
        >
          {h.text}
        </button>
      ))}
    </FitColumn>
  );
}

// ---------- На сцені ----------

/** Скільки ще чекати до часу сервера at */
function useWait(at: number | null, serverNow: number) {
  const [on, setOn] = useState(true);
  useEffect(() => {
    const left = (at ?? 0) - serverNow;
    if (left <= 0) return setOn(false);
    setOn(true);
    const id = setTimeout(() => setOn(false), Math.min(left, 8000));
    return () => clearTimeout(id);
  }, [at]); // eslint-disable-line react-hooks/exhaustive-deps
  return on;
}

function OnStage({ g, p, send, who }: Props) {
  const wait = useWait(p.nextAt, g.serverNow);
  const relay = g.phase === "relay";
  const last = relay || g.slideIndex + 1 >= g.kinds.length;
  const key = `${g.phase}-${g.talk}-${g.slideIndex}`;
  const { seconds } = useCountdown(g.slideEndsAt ? { endsAt: g.slideEndsAt, duration: 1 } : null, g.serverNow);
  useEffect(() => buzz(60), [key]);
  if (!g.slide) return null;
  return (
    <FitColumn>
      <div className="flex items-baseline justify-between gap-3 text-base font-black">
        <span className="line-clamp-2 min-w-0 leading-tight">{relay ? g.title : `${g.genre?.title}: ти ${g.genre?.role}`}</span>
        <span className={`shrink-0 tabular-nums ${seconds <= 5 ? "text-buoy" : ""}`}>{seconds} с</span>
      </div>
      <Slide key={key} slide={g.slide} look={g.look} speaker={who(g.speaker)?.name} byName={who(g.slide.by)?.name} genre={g.genre?.title} className="shrink-0 rounded-lg" />
      <button className="card flex min-h-0 flex-1 flex-col justify-center gap-0.5 overflow-hidden px-4 py-1 text-left" onClick={() => send({ type: "cue" })} data-testid="pp-cue">
        <span className="text-sm leading-tight font-bold text-cream/75">{g.spot ? `Відповідає ${who(g.spot.id)?.name}, видихай` : "Суфлер. Торкнись, і скаже інше"}</span>
        <span className={`leading-tight font-black ${(p.cue ?? "").length > 34 ? "text-lg" : "text-xl"}`}>{p.cue}</span>
      </button>
      {!relay && (
        <div className="grid grid-cols-2 gap-2.5">
          <button className="btn-sm bg-night-2 px-2 py-2.5 text-base leading-tight disabled:opacity-40" disabled={!p.tools.toss || !!g.glitch} onClick={() => send({ type: "toss" })} data-testid="pp-toss">
            Питання в залу
          </button>
          <button className="btn-sm bg-night-2 px-2 py-2.5 text-base leading-tight disabled:opacity-40" disabled={!p.tools.glitch || !!g.spot} onClick={() => send({ type: "glitch" })} data-testid="pp-break">
            Зламати проєктор
          </button>
        </div>
      )}
      <button className="btn-primary py-4 text-2xl disabled:opacity-60" disabled={wait || !!g.glitch} onClick={() => send({ type: "next" })} data-testid="pp-next">
        {g.glitch ? "Проєктор думає…" : last ? "Уклонитись і втекти" : "Далі"}
      </button>
    </FitColumn>
  );
}

const SOUND_NAMES: Record<PPSound, string> = { claps: "Оплески", drum: "Дріб", tada: "Та-дам", fail: "Провал", bell: "Дзень", gasp: "Ох!" };

function Console({ g, p, send, who }: Props) {
  const [open, setOpen] = useState(true);
  const quiet = useWait(p.soundAt, g.serverNow);
  useEffect(() => {
    setOpen(true);
    if (p.optionsFor !== null) buzz([30, 30, 30]);
  }, [p.optionsFor]);
  useEffect(() => {
    if (p.chosen !== null) setOpen(false);
  }, [p.chosen]);
  const kind = p.optionsFor !== null ? g.kinds[p.optionsFor] : null;
  if (!g.slide) return null;
  if (kind && open)
    return (
      <FitColumn>
        <p className="text-lg leading-tight font-black">
          Що підсунути далі? <span className="font-bold text-cream/80">{KIND_NAMES[kind]}</span>
        </p>
        <div className={`min-h-0 flex-1 gap-2.5 ${kind === "picture" ? "grid grid-cols-2 grid-rows-[1.25fr_1fr]" : "flex flex-col"}`}>
          {p.options.map((o, i) => (
            <button
              key={i}
              className={`btn-sm min-h-0 min-w-0 flex-1 overflow-hidden ${kind === "picture" ? `p-0 ${i ? "" : p.options.length === 3 ? "col-span-2" : ""}` : "bg-night-2 px-3 py-1.5"} ${p.chosen === i ? "outline-4 outline-[#54b368]" : ""}`}
              onClick={() => {
                send({ type: "choose", index: i });
                setOpen(false);
                buzz(30);
              }}
              data-testid="pp-option"
            >
              <Option o={o} g={g} by={who(o.by)?.name} />
            </button>
          ))}
        </div>
        {p.chosen !== null && (
          <button className="btn-sm bg-night-2 py-2 text-base" onClick={() => setOpen(false)}>
            Назад до маркера
          </button>
        )}
      </FitColumn>
    );
  return (
    <FitColumn>
      <div className="flex items-center justify-between gap-2">
        <p className="min-w-0 text-lg leading-tight font-black">Малюй пальцем по слайду</p>
        {kind && (
          <button className="btn-sm shrink-0 bg-night-2 px-3 py-1.5 text-base" onClick={() => setOpen(true)} data-testid="pp-reopen">
            Змінити наступний
          </button>
        )}
      </div>
      <Marker key={`${g.talk}-${g.slideIndex}`} g={g} send={send} who={who} />
      <div className="grid min-h-0 flex-1 grid-cols-3 gap-2.5" style={{ maxHeight: 190 }}>
        {PP_SOUNDS.map((id) => (
          <button
            key={id}
            className="btn-sm bg-night-2 px-1 text-lg font-black disabled:opacity-45"
            disabled={quiet}
            onClick={() => {
              send({ type: "sound", id });
              buzz(25);
            }}
            data-testid="pp-sound"
          >
            {SOUND_NAMES[id]}
          </button>
        ))}
      </div>
      <p className="text-center text-base font-bold text-cream/80">{kind ? "Наступний слайд обрано" : "Далі обирати нема чого, шуми досхочу"}</p>
    </FitColumn>
  );
}

function Option({ o, g, by }: { o: PPSlide; g: PPPublic; by?: string }) {
  if (o.picture) return <Photo picture={o.picture} credit={false} contain={false} />;
  if (o.chart)
    return (
      <span className="flex h-full items-center gap-3 text-left">
        <Slide slide={o} look={g.look} className="w-[150px] shrink-0 rounded" />
        <span className="min-w-0 text-base leading-tight font-black">{o.chart.title}</span>
      </span>
    );
  return (
    <span className="flex h-full flex-col items-center justify-center gap-1 text-center text-xl leading-tight font-black text-balance">
      {o.text}
      {by && <span className="text-sm font-bold text-cream/80">від: {by}</span>}
    </span>
  );
}

/** Маркер: пальцем по слайду, шматками летить на ТВ */
function Marker({ g, send, who }: Pick<Props, "g" | "send" | "who">) {
  const [c, setC] = useState(0);
  const [lines, setLines] = useState<{ c: number; p: number[] }[]>([]);
  const box = useRef<HTMLDivElement>(null);
  const cur = useRef<number[] | null>(null);
  const sentAt = useRef(0);
  const at = (e: PointerEvent) => {
    const r = box.current!.getBoundingClientRect();
    return [Math.round(((e.clientX - r.left) / r.width) * 1000), Math.round(((e.clientY - r.top) / r.height) * 1000)];
  };
  const flush = (end: boolean) => {
    const p = cur.current;
    if (!p) return;
    if (p.length >= 4 || (end && p.length === 2)) send({ type: "ink", c, p: p.length === 2 ? [...p, p[0] + 1, p[1]] : p });
    sentAt.current = Date.now();
    // Наступний шматок починається з останньої точки: без щілин
    cur.current = end ? null : p.slice(-2);
  };
  return (
    <>
      <div
        ref={box}
        className="relative shrink-0 touch-none overflow-hidden rounded-lg select-none"
        data-testid="pp-marker"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          cur.current = at(e);
          sentAt.current = Date.now();
          setLines((l) => [...l, { c, p: cur.current!.slice() }]);
        }}
        onPointerMove={(e) => {
          if (!cur.current) return;
          const [x, y] = at(e);
          const [px, py] = cur.current.slice(-2);
          if (Math.abs(x - px) + Math.abs(y - py) < 8) return;
          cur.current.push(x, y);
          setLines((l) => [...l.slice(0, -1), { c, p: [...l[l.length - 1].p, x, y] }]);
          if (Date.now() - sentAt.current > 220 || cur.current.length >= PP_INK.points * 2) flush(false);
        }}
        onPointerUp={() => flush(true)}
        onPointerCancel={() => flush(true)}
      >
        <Slide slide={g.slide!} look={g.look} byName={who(g.slide!.by)?.name} speaker={who(g.speaker)?.name} genre={g.genre?.title} />
        <svg viewBox="0 0 1000 1000" preserveAspectRatio="none" className="absolute inset-0 h-full w-full" aria-hidden>
          {lines.map((l, i) => (
            <polyline key={i} points={l.p.join(" ")} fill="none" stroke={PP_INKS[l.c]} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
          ))}
        </svg>
      </div>
      <div className="flex items-center gap-2.5">
        {PP_INKS.map((x, i) => (
          <button key={x} className={`h-10 flex-1 rounded-lg border-3 ${c === i ? "border-cream" : "border-ink opacity-70"}`} style={{ background: x }} onClick={() => setC(i)} aria-label={["червоний", "синій", "чорний", "жовтий"][i]} aria-pressed={c === i} />
        ))}
        <button
          className="btn-sm h-10 bg-night-2 px-4 text-base"
          onClick={() => {
            setLines([]);
            send({ type: "wipe" });
          }}
        >
          Стерти
        </button>
      </div>
    </>
  );
}

// ---------- Зала ----------

const Thumb = ({ up }: { up: boolean }) =>
  up ? (
    <svg viewBox="0 0 60 44" className="w-20" aria-hidden>
      <g fill="#f3d2ac" stroke="#1c1a17" strokeWidth="3.5" strokeLinejoin="round">
        <path d="M27 40C10 40 4 26 10 10q3-5 6 0l2 9 2-10q3-4 6 0l1 12z" />
        <path d="M33 40C50 40 56 26 50 10q-3-5-6 0l-2 9-2-10q-3-4-6 0l-1 12z" />
        <path d="M30 2v6M20 2l2 4M40 2l-2 4" fill="none" stroke="#1c1a17" strokeLinecap="round" />
      </g>
    </svg>
  ) : (
    <svg viewBox="0 0 60 44" className="w-20" aria-hidden>
      <g stroke="#1c1a17" strokeWidth="3.5" strokeLinecap="round" fill="none">
        <circle cx="30" cy="23" r="18" fill="#ffd65a" />
        <path d="M18 19q4 3 8 0M34 19q4 3 8 0" />
        <ellipse cx="30" cy="31" rx="5" ry="6" fill="#a8281c" />
      </g>
    </svg>
  );

function Hall({ g, p, me, send, who }: Props) {
  const [ask, setAsk] = useState(false);
  const [text, setText] = useState("");
  const relay = g.phase === "relay";
  const mine = g.spot?.id === me;
  useEffect(() => {
    if (mine) buzz([80, 60, 80, 60, 200]);
  }, [mine]);
  const react = (up: boolean) => {
    send({ type: "react", up });
    buzz(up ? 25 : 60);
  };
  if (ask && p.canAsk)
    return (
      <form
        className="flex flex-1 flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (!text.trim()) return;
          send({ type: "ask", text });
          setAsk(false);
        }}
      >
        <h2 className="font-display text-2xl leading-tight font-black">Незручне питання: {who(g.speaker)?.name}</h2>
        <p className="text-base leading-snug font-bold text-cream/80">Якщо асистент поставить його на слайд, тобі +{PP_POINTS.question}</p>
        <input data-alb="text" data-testid="pp-ask-input" autoFocus className="input w-full text-xl" autoComplete="off" maxLength={PP_QUESTION_MAX} placeholder="А правда, що…" value={text} onChange={(e) => setText(e.target.value)} />
        <button className="btn-primary py-3 text-xl disabled:opacity-60" disabled={!text.trim()} data-testid="pp-ask-send">
          Підняти руку
        </button>
        <button type="button" className="btn-sm bg-night-2 py-2.5 text-base" onClick={() => setAsk(false)}>
          Передумати
        </button>
      </form>
    );
  return (
    <FitColumn>
      <div className="flex items-center gap-3">
        <Gauge meter={g.meter} boost={g.boost} className="w-24 shrink-0" />
        <p className={`min-w-0 text-lg leading-tight font-black ${mine ? "text-buoy" : ""}`} data-testid="pp-hall-note">
          {mine ? "Питання тобі! Відповідай уголос, уся зала чекає" : relay ? `${who(g.speaker)?.name} рятує спільну доповідь` : g.boost ? "Ажіотаж! Не зупиняйся" : `Говорить ${who(g.speaker)?.name}`}
        </p>
      </div>
      <div className="grid min-h-0 flex-1 grid-cols-2 gap-3">
        <button className="btn-sm flex min-h-0 flex-col items-center justify-center gap-1 bg-mint text-xl font-black text-ink active:scale-95" onPointerDown={() => react(true)} data-testid="pp-up">
          <Thumb up />
          Плескати
        </button>
        <button className="btn-sm flex min-h-0 flex-col items-center justify-center gap-1 bg-night-2 text-xl font-black active:scale-95" onPointerDown={() => react(false)} data-testid="pp-down">
          <Thumb up={false} />
          Позіхати
        </button>
      </div>
      {!relay && (
        <>
          {p.hunches.length > 0 && <p className="text-base leading-none font-bold text-cream/80">Почуєш — тисни, +{PP_POINTS.hunch}:</p>}
          {p.hunches.map((h) => (
            <button
              key={h.id}
              className={`btn-sm shrink-0 justify-start px-3 py-2 text-left text-base leading-tight font-bold ${h.hit ? "bg-mint text-ink line-through" : "bg-night-2"}`}
              disabled={h.hit}
              onClick={() => {
                send({ type: "heard", id: h.id });
                buzz([20, 30, 60]);
              }}
              data-testid="pp-heard-btn"
            >
              {h.text}
            </button>
          ))}
          <div className="grid grid-cols-2 gap-2.5">
            <button className="btn-sm bg-night-2 px-2 py-2.5 text-base leading-tight disabled:opacity-40" disabled={!p.canStand} onClick={() => send({ type: "stand" })} data-testid="pp-stand">
              {p.canStand ? "Встати й плескати" : "Овацію віддано"}
            </button>
            <button className="btn-sm bg-night-2 px-2 py-2.5 text-base leading-tight disabled:opacity-40" disabled={!p.canAsk} onClick={() => setAsk(true)} data-testid="pp-ask">
              {p.question ? "Питання подано" : "Поставити питання"}
            </button>
          </div>
        </>
      )}
    </FitColumn>
  );
}

// ---------- Після доповіді ----------

function Protest({ g, p, send, who }: Props) {
  return (
    <FitColumn>
      <TimerBar timer={g.timer} serverNow={g.serverNow} />
      <h2 className="font-display text-3xl font-black">Можна видихнути</h2>
      <p className="text-lg leading-snug font-bold">{g.heard.length ? (p.tools.protest ? "Зала каже, що чула ось це. Одне можна заперечити:" : "Протест прийнято. Решту доведеться визнати") : "Зала пише відгуки. На слові тебе не спіймали"}</p>
      <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto">
        {g.heard.map((h, i) => (
          <button key={i} className={`btn-sm shrink-0 bg-night-2 justify-start px-3 py-2 text-left text-base leading-snug font-bold ${h.struck ? "line-through opacity-50" : ""}`} disabled={!p.tools.protest} onClick={() => send({ type: "protest", index: i })} data-testid="pp-protest">
            {who(h.by)?.name}: {h.text}
          </button>
        ))}
      </div>
    </FitColumn>
  );
}

function Comment({ g, p, send, who }: Props) {
  const [text, setText] = useState("");
  const [again, setAgain] = useState(false);
  if (p.comment && !again)
    return (
      <Msg title="Відгук здано">
        <p className="card px-4 py-3 text-xl leading-snug font-black">{p.comment}</p>
        <button className="btn-sm bg-night-2 px-4 py-2 text-base" onClick={() => (setText(p.comment!), setAgain(true))}>
          Дописати жорсткіше
        </button>
      </Msg>
    );
  return (
    <form
      className="flex flex-1 flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (!text.trim()) return;
        send({ type: "comment", text });
        setAgain(false);
        buzz([20, 40, 20]);
      }}
    >
      <TimerBar timer={g.timer} serverNow={g.serverNow} />
      <h2 className="font-display text-2xl leading-tight font-black">Твій відгук. На сцені: {who(g.speaker)?.name}</h2>
      <p className="text-base leading-snug font-bold text-cream/80">{g.title}</p>
      <textarea data-alb="text" data-testid="pp-comment" className="input h-28 w-full resize-none text-xl leading-snug" maxLength={PP_COMMENT_MAX} placeholder="Що це взагалі було?" value={text} onChange={(e) => setText(e.target.value)} />
      <button className="btn-primary py-3 text-xl disabled:opacity-60" disabled={!text.trim()}>
        Здати відгук
      </button>
      <p className="text-center text-base font-bold text-cream/80">Найкращий обере спікер, автору +{PP_POINTS.favourite}</p>
    </form>
  );
}

function Review({ g, me, send, who, players }: Props) {
  const r = g.result;
  if (!r) return null;
  if (r.speaker === me && !r.favourite && r.comments.length)
    return (
      <FitColumn>
        <h2 className="font-display text-3xl font-black">+{r.total.toLocaleString("uk")}</h2>
        <p className="text-lg leading-snug font-bold">Який відгук найкращий? Автору +{PP_POINTS.favourite}</p>
        <div className="flex min-h-0 flex-1 flex-col gap-2">
          {r.comments.map((c) => (
            <button key={c.by} className={`btn-sm flex min-h-0 items-center justify-start gap-3 bg-night-2 px-3 text-left font-bold ${r.comments.length > 5 ? "flex-1 py-0 text-[14px] leading-[1.15]" : r.comments.length > 3 ? "flex-1 py-1 text-base leading-tight" : "shrink-0 py-2.5 text-lg leading-snug"}`} style={{ maxHeight: 96 }} onClick={() => send({ type: "favourite", by: c.by })} data-testid="pp-favourite">
              <Avatar avatar={who(c.by)?.avatar ?? 0} size={34} />
              <span className="min-w-0">{c.text}</span>
            </button>
          ))}
        </div>
      </FitColumn>
    );
  const heard = r.heard.filter((h) => h.by === me && !h.struck).length;
  const got = (r.speaker === me ? r.total : r.assistant === me ? r.assistantPoints : 0) + (heard ? heard * PP_POINTS.hunch + (heard >= PP_HUNCHES ? PP_POINTS.bingo : 0) : 0) + (r.favourite === me ? PP_POINTS.favourite : 0);
  return (
    <Msg title={got ? `+${got.toLocaleString("uk")}` : "Звіт на екрані"} text={r.favourite === me ? "Твій відгук визнано найкращим" : heard ? `Почуто фраз: ${heard}` : r.assistant === me ? "Половина слави спікера" : undefined}>
      <MiniScores players={players} />
    </Msg>
  );
}

function AwardWrite({ g, p, send, who }: Props) {
  const [name, setName] = useState("");
  const [to, setTo] = useState<string | null>(null);
  if (p.award)
    return (
      <Msg title="Диплом надруковано">
        <p className="card px-4 py-3 text-xl leading-snug font-black">
          {p.award.name}
          <span className="mt-1 block text-base font-bold">отримує {who(p.award.to)?.name}</span>
        </p>
      </Msg>
    );
  return (
    <form
      className="flex flex-1 flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (name.trim() && to) send({ type: "award", name, to });
      }}
    >
      <TimerBar timer={g.timer} serverNow={g.serverNow} />
      <h2 className="font-display text-2xl font-black">За що диплом?</h2>
      <input data-alb="text" data-testid="pp-award-name" className="input w-full text-xl" autoComplete="off" maxLength={PP_AWARD_MAX} placeholder="Найдовша пауза" value={name} onChange={(e) => setName(e.target.value)} />
      <p className="text-lg font-bold">Кому?</p>
      <div className="grid grid-cols-2 gap-2">
        {p.awardTargets.map((id) => (
          <button key={id} type="button" className={`btn-sm flex min-w-0 items-center gap-2 px-2 py-1.5 text-base font-bold ${to === id ? "bg-mint text-ink" : "bg-night-2"}`} aria-pressed={to === id} onClick={() => setTo(id)} data-testid="pp-award-to">
            <Avatar avatar={who(id)?.avatar ?? 0} size={32} />
            <span className="truncate">{who(id)?.name}</span>
          </button>
        ))}
      </div>
      <Err p={p} />
      <button className="btn-primary py-3 text-xl disabled:opacity-60" disabled={!name.trim() || !to} data-testid="pp-award-send">
        Вручити, +{PP_POINTS.award}
      </button>
    </form>
  );
}
