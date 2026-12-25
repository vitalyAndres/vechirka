import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  GM_CHIPS,
  GM_HIT,
  GM_POINTS,
  GM_TEXT_MAX,
  GameMsg,
  gmHasNumber,
  gmLabel,
  gmMin,
  gmSnap,
  hasInk,
  type GmAction,
  type GmPrivate,
  type GmPublic,
  type TelDrawing,
} from "@vechirka/shared";
import type { Room } from "@colyseus/sdk";
import { Avatar } from "../../components/Avatar";
import { Timer } from "../../components/Timer";
import { buzz } from "../../lib/sfx";
import { useGamePublic } from "../../lib/useGame";
import type { PlayerView } from "../../lib/types";
import { MiniScores, Watch } from "../common";
import { FinalPlayer } from "../Final";
import { Sketchpad } from "../telephone/Sketchpad";
import { useAutoSubmit } from "../telephone/TelephonePlayer";
import type { PlayerGameProps } from "../types";
import { cap, Degree, DegreeBar, ends, Flask, IconEye, IconNose, question, taskLine } from "./parts";
import { gmV, gmY, Vessel } from "./Vessel";
import "./gradus.css";

type Send = (a: GmAction) => void;
interface P {
  g: GmPublic;
  priv: GmPrivate;
  send: Send;
}

const Art = ({ done = true, color = "#de432f" }) => (
  <div className="w-24">
    <Flask color={color} done={done} />
  </div>
);

export function GradusPlayer({ room, state, players, me, priv }: PlayerGameProps<GmPrivate>) {
  const g = useGamePublic<GmPublic>(state);
  if (!g) return null;
  const send: Send = (a) => room.send(GameMsg.Action, a);
  switch (g.phase) {
    case "intro":
      return <Watch room={room} emoji={<Art done={false} />} title="Градус маразму" text="Намалюй або напиши рівно на свій таємний градус, а інші вгадають, на який саме" />;
    case "roundIntro":
      return <Watch room={room} emoji={<Art done={false} color={g.info?.mix ? "#2b9c90" : undefined} />} title={g.info!.mult > 1 ? "Фінал: гібрид ×2" : `Раунд ${g.round}: ${g.info!.title}`} text={g.info!.text} />;
    case "make":
      if (!priv?.task) return <Watch room={room} emoji={<Art done={false} />} title="Зачекай трохи" />;
      if (priv.submitted) return <Watch room={room} emoji={<Art />} title="Закорковано!" text={`Готово: ${g.done.length} з ${players.length}. Нікому не кажи свій градус`} />;
      return g.info!.medium === "draw" ? <Draw key={priv.key} g={g} priv={priv} send={send} /> : <Write key={priv.key} g={g} priv={priv} send={send} />;
    case "guess":
      if (!priv) return null;
      return g.work?.author === me.id ? <Mine g={g} priv={priv} send={send} players={players} /> : <Guess key={priv.key} g={g} priv={priv} send={send} />;
    case "pour":
      return <Watch room={room} emoji={<Art done={false} />} title="Ллється!" text="Дивись на екран" />;
    case "result":
      return <Result g={g} me={me} room={room} />;
    case "scores":
      return (
        <Watch room={room} emoji={<Art />} title="Хто скільки накапав">
          <MiniScores players={players} />
        </Watch>
      );
    case "final":
      return <FinalPlayer players={players} me={me} room={room} awards={g.awards} />;
  }
}

// ---------- Робота ----------

function Task({ g, priv }: Omit<P, "send">) {
  const t = priv.task!;
  const info = g.info!;
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-stretch gap-2.5">
        <Degree info={info} target={t.target} className="min-w-[4.4rem]" />
        <div className="flex min-w-0 flex-1 flex-col justify-center" data-testid="gm-task">
          <div className="gm-d text-[1.02rem] leading-tight">{t.other ? `${cap(t.what)} ${t.target}%, ${t.other} ${100 - t.target}%` : `${info.medium === "draw" ? "Намалюй" : "Напиши"} ${t.what}`}</div>
          <div className="text-sm leading-tight">{t.other ? "Одна істота з двох частин" : `Градус ${t.trait}`}</div>
        </div>
        <Timer timer={g.timer} serverNow={g.serverNow} size={48} />
      </div>
      <DegreeBar task={t} info={info} target={t.target} />
    </div>
  );
}

/** Одна заміна завдання на раунд */
const Swap = ({ priv, send }: { priv: GmPrivate; send: Send }) =>
  priv.canSwap ? (
    <button type="button" className="gm-btn gm-d shrink-0 !bg-[var(--gw)] !px-3 !text-sm !leading-tight !text-[var(--gi)]" data-testid="gm-swap" onClick={() => send({ type: "swap" })}>
      Інше
      <br />
      завдання
    </button>
  ) : null;

/** Аркуш менший там, де екран низький: кнопка «Готово» має лишатися на виду */
const sheetWidth = () => Math.max(200, ((window.innerHeight - 456) * 4) / 3);

const Err = ({ text }: { text: string | null }) => {
  useEffect(() => {
    if (text) buzz([60, 40, 60]);
  }, [text]);
  return text ? <div className="rounded-xl bg-[var(--gr)] px-3 py-1.5 text-center text-sm font-bold text-white">{text}</div> : null;
};

function Draw({ g, priv, send }: P) {
  const drawing = useRef<TelDrawing>(priv.draft?.drawing ?? []);
  const last = useRef(0);
  const [ink, setInk] = useState(hasInk(drawing.current));
  useAutoSubmit(g, () => hasInk(drawing.current) && send({ type: "submit", drawing: drawing.current }));
  return (
    <div className="gm gm-ph">
      <Task g={g} priv={priv} />
      <Sketchpad
        padWidth={sheetWidth()}
        initial={priv.draft?.drawing}
        onChange={(d) => {
          drawing.current = d;
          setInk(hasInk(d));
          // Чернетка на сервер — не частіше ніж раз на секунду
          if (Date.now() - last.current < 1000) return;
          last.current = Date.now();
          send({ type: "draft", drawing: d });
        }}
      />
      <Err text={priv.error} />
      <div className="mt-auto flex gap-2">
      <Swap priv={priv} send={send} />
      <button
        type="button"
        className="gm-btn gm-d flex-1"
        disabled={!ink}
        data-testid="gm-send"
        onClick={() => {
          buzz(30);
          send({ type: "submit", drawing: drawing.current });
        }}
      >
        Готово
      </button>
      </div>
    </div>
  );
}

function Write({ g, priv, send }: P) {
  const [text, setText] = useState(priv.draft?.text ?? "");
  const t = text.trim();
  const bad = gmHasNumber(t);
  const timer = useRef<number | undefined>(undefined);
  const submit = () => {
    clearTimeout(timer.current);
    if (t) send({ type: "submit", text: t });
  };
  useAutoSubmit(g, () => !bad && submit());
  return (
    <form
      className="gm gm-ph"
      onSubmit={(e) => {
        e.preventDefault();
        buzz(30);
        submit();
      }}
    >
      <Task g={g} priv={priv} />
      <textarea
        className="gm-input"
        data-alb="text"
        data-testid="gm-text"
        maxLength={GM_TEXT_MAX}
        placeholder={priv.task!.other ? "Опиши, що вийшло" : "Пиши тут"}
        value={text}
        onChange={(e) => {
          const v = e.target.value.replace(/\n/g, " ");
          setText(v);
          clearTimeout(timer.current);
          timer.current = window.setTimeout(() => send({ type: "draft", text: v }), 500);
        }}
        onKeyDown={(e) => {
          if (e.key !== "Enter") return;
          e.preventDefault();
          if (!bad) submit();
        }}
      />
      <Err text={bad ? "Без цифр і відсотків: хай здогадуються" : priv.error} />
      <div className="flex gap-2">
        <Swap priv={priv} send={send} />
        <button className="gm-btn gm-d flex-1" disabled={!t || bad} data-testid="gm-send">
          Готово
        </button>
      </div>
    </form>
  );
}

// ---------- Вгадування ----------

function Head({ g, children }: { g: GmPublic; children?: ReactNode }) {
  const t = g.work!.task;
  return (
    <div className="flex items-center gap-2">
      <div className="min-w-0 flex-1">
        <div className="gm-d text-lg leading-tight">{question(t)}</div>
        <div className="line-clamp-2 text-sm leading-tight">{children ?? (g.work!.text ? `«${g.work!.text}»` : taskLine(t, g.info!))}</div>
      </div>
      <Timer timer={g.timer} serverNow={g.serverNow} size={48} />
    </div>
  );
}

function Ends({ g, at }: { g: GmPublic; at: number | null }) {
  const e = ends(g.work!.task, at);
  const pill = "gm-pill pointer-events-none absolute left-1/2 -translate-x-1/2 px-2.5 text-xs whitespace-nowrap";
  return (
    <>
      <span className={`${pill} top-1`} style={e.topStyle}>{e.top}</span>
      <span className={`${pill} bottom-1`} style={e.bottomStyle}>{e.bottom}</span>
    </>
  );
}

function Guess({ g, priv, send }: P) {
  const { scale, mix, mult } = g.info!;
  const locked = !!priv.guess?.locked;
  const [at, setAt] = useState<number | null>(priv.guess?.at ?? null);
  const [sure, setSure] = useState(priv.guess?.sure ?? false);
  const glass = useRef<HTMLDivElement>(null);
  const goal = useRef(50);
  const shown = useRef(at ?? 3);
  goal.current = at ?? 3;
  const level = useRef(() => (shown.current += (goal.current - shown.current) * 0.22)).current;
  const last = useRef({ at: at ?? -1, t: 0, timer: 0 });

  const move = (v: number) => {
    if (locked) return;
    const next = gmSnap(v, scale);
    if (next === at) return;
    setAt(next);
    buzz(6);
    // Авторові видно, куди схиляюся: шлемо не частіше ніж 5 разів на секунду
    clearTimeout(last.current.timer);
    const push = () => {
      last.current.t = Date.now();
      send({ type: "lean", at: next });
    };
    if (Date.now() - last.current.t > 200) push();
    else last.current.timer = window.setTimeout(push, 200);
  };
  useEffect(() => () => clearTimeout(last.current.timer), []);
  const touch = (e: React.PointerEvent) => {
    const r = glass.current!.getBoundingClientRect();
    move(gmV(((e.clientY - r.top) / r.height) * 100));
  };
  return (
    <div className="gm gm-ph">
      <Head g={g} />
      <div
        ref={glass}
        className="gm-glass touch-none"
        data-testid="gm-glass"
        role="slider"
        aria-label="Градус"
        aria-valuemin={gmMin(scale)}
        aria-valuemax={100}
        aria-valuenow={at ?? gmMin(scale)}
        tabIndex={0}
        onKeyDown={(e) => {
          const d = e.key === "ArrowUp" ? 1 : e.key === "ArrowDown" ? -1 : 0;
          if (d) move((at ?? 50) + d * (scale === "ten" ? 10 : 5));
        }}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          touch(e);
        }}
        onPointerMove={(e) => e.buttons && touch(e)}
      >
        <div className="absolute inset-0">
          <Vessel level={level} other={mix ? level : undefined} scale={0.55} />
        </div>
        <Ends g={g} at={at} />
        <div className="pointer-events-none absolute inset-0 grid place-items-center">
          {at === null ? (
            <span className="gm-box gm-d px-4 py-2 text-center text-lg leading-tight">Проведи пальцем угору</span>
          ) : (
            <span className="gm-d gm-poster text-7xl" data-testid="gm-value">
              {gmLabel(at, scale)}
            </span>
          )}
        </div>
      </div>
      {!locked && (
        <button
          type="button"
          className="gm-sure"
          data-on={sure}
          aria-pressed={sure}
          disabled={!priv.chips}
          style={{ opacity: priv.chips ? 1 : 0.5 }}
          data-testid="gm-sure"
          onClick={() => {
            buzz(sure ? 15 : [20, 30, 40]);
            setSure(!sure);
          }}
        >
          <span className="h-9 w-9 shrink-0">
            <IconNose />
          </span>
          <span className="min-w-0 flex-1 leading-tight">
            <b className="gm-d block text-[0.95rem]">Ставлю на чуйку</b>
            <span className="text-sm">
              Влучу: +{GM_POINTS.sure * mult}, промах: −{GM_POINTS.fine * mult}
            </span>
          </span>
          <span className="flex gap-1">
            {Array.from({ length: GM_CHIPS }, (_, i) => (
              <i key={i} className="gm-chip" data-spent={i >= priv.chips - (sure ? 1 : 0)} />
            ))}
          </span>
        </button>
      )}
      <button
        type="button"
        className="gm-btn gm-d"
        disabled={at === null || locked}
        data-testid="gm-lock"
        onClick={() => {
          clearTimeout(last.current.timer);
          buzz(35);
          send({ type: "guess", at: at!, sure });
        }}
      >
        {locked ? (priv.guess?.sure ? "Чуйка в грі!" : "Позначку поставлено") : "Фіксую"}
      </button>
    </div>
  );
}

/** Автор бачить, хто куди схиляється, і мусить мовчати */
function Mine({ g, priv, players }: P & { players: PlayerView[] }) {
  const t = priv.task;
  const target = t?.target ?? 0;
  const { mix, scale } = g.info!;
  const level = useRef(() => target).current;
  const lean = priv.lean ?? [];
  if (!t) return null;
  return (
    <div className="gm gm-ph">
      <Head g={g}>Це твоє! Обличчя кам'яне, жодних підказок</Head>
      <div className="gm-glass" data-testid="gm-lean">
        <div className="absolute inset-0">
          <Vessel level={level} other={mix ? level : undefined} scale={0.55} />
        </div>
        <Ends g={g} at={target} />
        <span className="gm-pill gm-d absolute left-2 -translate-y-1/2 px-2.5 text-lg" style={{ top: `${gmY(target)}%`, background: "var(--gy)" }}>
          {gmLabel(target, scale)}
        </span>
        {lean.map((l) => {
          const p = players.find((x) => x.id === l.id);
          // Сусідні позначки розводимо в боки
          const col = lean.filter((x) => Math.abs(x.at - l.at) < 13 && x.id < l.id).length;
          return (
            <span key={l.id} className="absolute -translate-y-1/2 transition-[top] duration-200" style={{ top: `${gmY(l.at)}%`, right: 10 + col * 36, borderRadius: 99, boxShadow: l.locked ? "0 0 0 4px #f8ecd2" : "none" }}>
              {p && <Avatar avatar={p.avatar} size={34} dimmed={!l.locked} />}
            </span>
          );
        })}
      </div>
      <p className="text-center text-sm">Що точніше вгадають, то більше балів тобі</p>
    </div>
  );
}

function Result({ g, me, room }: { g: GmPublic; me: PlayerView; room: Room }) {
  const mine = g.work?.author === me.id;
  const q = g.guesses.find((x) => x.id === me.id);
  const points = mine ? g.authorPoints : (q?.points ?? 0);
  const off = q ? Math.abs(q.at - g.target!) : 0;
  const { scale } = g.info!;
  const good = mine ? points >= 500 : points > 0;
  useEffect(() => {
    if (q?.bonus) buzz(q.bonus > 0 ? [30, 40, 30, 40, 120] : 200);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const title = !mine && !q ? "Без позначки" : points < 0 ? `−${-points}` : `+${points}`;
  const text = mine
    ? points >= 700 * g.info!.mult
      ? "Тебе зрозуміли з пів погляду"
      : points
        ? "Стільки в середньому заробив зал"
        : "Ніхто не зрозумів. Митець випередив час"
    : !q
      ? "Наступного разу проведи пальцем по колбі"
      : off <= GM_HIT
        ? q.bonus > 0
          ? "Точно в ціль, і чуйка зіграла!"
          : "Точно в ціль!"
        : `Твоя позначка: ${gmLabel(q.at, scale)}, а було ${gmLabel(g.target!, scale)}${q.bonus < 0 ? ". Чуйка підвела" : ""}`;
  return (
    <Watch room={room} emoji={mine ? <div className="h-24 w-24"><IconEye /></div> : <Art done={good} color={good ? "#2b9c90" : "#8b7f6c"} />} title={title} text={text} />
  );
}
