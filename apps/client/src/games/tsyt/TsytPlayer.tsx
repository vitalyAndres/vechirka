import { useEffect, useRef, useState, type ReactNode } from "react";
import { GameMsg, TSYT_COLORS, TSYT_SENSES, TSYT_TWISTS, type TsytAction, type TsytPrivate, type TsytPublic } from "@vechirka/shared";
import { useGamePublic } from "../../lib/useGame";
import { buzz, sfx } from "../../lib/sfx";
import { useWakeLock } from "../../lib/useWakeLock";
import { carryUrl } from "../../lib/carry";
import { Joystick } from "../../components/Joystick";
import { FinalPlayer } from "../Final";
import { Watch } from "../common";
import { micAllowed } from "../reverse/mic";
import { useSecurePort } from "../reverse/MicChoice";
import type { PlayerGameProps } from "../types";
import type { PlayerView } from "../../lib/types";
import { Doll } from "./Doll";
import { useEar } from "./ear";
import { paintMouse, paintSlipper } from "./paint";

/** Телефони хрюкають один за одним, мс */
const GAP = 1000;

export function TsytPlayer({ room, state, players, me, priv }: PlayerGameProps<TsytPrivate>) {
  const g = useGamePublic<TsytPublic>(state);
  const send = (a: TsytAction) => room.send(GameMsg.Action, a);
  const mine = !!g?.order.includes(me.id);
  const [mic, setMic] = useState<"off" | "on" | "no">(() => (g?.phones.includes(me.id) && micAllowed() ? "on" : "off"));
  useEar({
    on: mic === "on" && mine,
    phase: g?.phase ?? null,
    report: (ok) => {
      send({ t: "mic", ok });
      if (!ok) setMic("no");
    },
    send: (v) => send({ t: "ear", v }),
  });

  // Телефон хрюкає вголос — на те й розрахунок
  const prank = g?.phase === "night" ? g.prank : null;
  const heard = useRef(prank?.id ?? 0);
  useEffect(() => {
    if (!prank || prank.id === heard.current) return;
    heard.current = prank.id;
    const i = prank.kind === "phones" ? (prank.who ?? []).indexOf(me.id) : -1;
    if (i < 0 || !prank.sound) return;
    const play = sfx[prank.sound] as () => void;
    const id = setTimeout(() => (play(), buzz([60, 40, 90])), i * GAP);
    return () => clearTimeout(id);
  }, [prank, me.id]);

  if (!g) return null;
  if (g.phase === "final") return <FinalPlayer players={players} me={me} room={room} awards={g.awards} />;
  if (!mine) return <Watch room={room} emoji="🤫" title="Дивись на екран" text="І не смійся вголос: велетень чує й тебе. Наступна гра твоя!" />;
  const color = TSYT_COLORS[g.order.indexOf(me.id) % 8];
  const micRow = <Mic g={g} me={me} code={state.code} mic={mic} ask={() => setMic("on")} />;

  if (g.phase === "night" && priv) return <Night g={g} priv={priv} color={color} room={room} send={send} />;
  if (g.phase === "morning") {
    const r = g.results[g.results.length - 1];
    const won = !!r && r.cheese >= r.quota;
    return (
      <Center>
        <Mouse color={color} size={170} carry={won ? 2 : -1} />
        <h2 className="font-display text-3xl font-black">{won ? "Комора повна!" : r?.how === "up" ? "Велетень устав…" : "Сиру замало"}</h2>
        <p className="text-lg font-bold text-cream/75">Твоя здобич: {priv?.brought ?? 0}</p>
        <p className="font-display text-4xl font-black text-sun">+{r?.gained[me.id] ?? 0}</p>
        {g.night < g.nights && !g.deaf && <Sense g={g} send={send} />}
      </Center>
    );
  }
  if (g.phase === "hush" || g.phase === "shout")
    return (
      <Center>
        <Mouse color={color} size={190} freeze={g.phase === "hush"} />
        <h2 className="font-display text-5xl font-black text-sun">{g.phase === "hush" ? "Цить!" : "СИ-И-ИР!"}</h2>
        <p className="max-w-[26ch] text-xl leading-snug font-bold">{g.phase === "hush" ? "Помовч. І не дихай комусь у мікрофон" : "Кричи на весь голос. Далі вже не можна"}</p>
      </Center>
    );
  if (g.phase === "prep") {
    const t = g.twist && TSYT_TWISTS[g.twist];
    return (
      <Center>
        <Mouse color={color} size={130} />
        <h2 className="font-display text-3xl font-black">{t ? t.title : "Твоя миша — ось ця"}</h2>
        <p className="max-w-[32ch] text-lg leading-snug font-bold text-cream/75">{t ? t.text : "Джойстик водить. Легенько торкнешся — підеш навшпиньки й не загримиш каструлями"}</p>
        {!g.deaf && <Sense g={g} send={send} />}
      </Center>
    );
  }
  return (
    <Center>
      <Mouse color={color} size={g.phase === "ears" ? 120 : 150} carry={0} />
      <h2 className="font-display text-3xl leading-tight font-black">{g.phase === "ears" ? "Чим велетень чутиме?" : "Твоя миша — ось ця"}</h2>
      {g.phase === "intro" && <p className="max-w-[32ch] text-lg leading-snug font-bold text-cream/75">Винось сир і не шуми. Справжнім голосом теж!</p>}
      {micRow}
      {g.phase === "ears" && g.tv !== "ok" && !g.phones.length && (
        <button className="btn w-full bg-night-2 px-4 py-3 text-lg" data-testid="tsyt-noears" onClick={() => send({ t: "noears" })}>
          Грати без мікрофона
        </button>
      )}
    </Center>
  );
}

const Center = ({ children }: { children: ReactNode }) => <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center">{children}</div>;

export const Mouse = ({ color, size, carry = -1, freeze = false }: { color: string; size: number; carry?: number; freeze?: boolean }) => (
  <Doll size={size} box={[-78, carry < 0 ? -118 : -165, 146, carry < 0 ? 126 : 173]} paint={(g) => paintMouse(g, { color, walk: 0, left: false, carry, stun: false, freeze, turbo: false, t: 0 })} label="твоя миша" />
);

/** Телефон теж може слухати: що ближче вухо до сміху, то чесніше */
function Mic({ g, me, code, mic, ask }: { g: TsytPublic; me: PlayerView; code: string; mic: "off" | "on" | "no"; ask: () => void }) {
  const port = useSecurePort();
  if (g.phones.includes(me.id)) return <p className="sticker-sm bg-lime px-4 py-2 text-base font-black text-ink">Твій телефон слухає</p>;
  if (micAllowed())
    return (
      <div className="flex w-full flex-col gap-2">
        <button className={`btn w-full px-4 py-3 text-lg text-ink ${g.tv === "ok" ? "bg-cream" : "bg-sun"}`} data-testid="tsyt-mic" disabled={mic === "on"} onClick={ask}>
          {mic === "on" ? "Дозволь мікрофон…" : g.tv === "ok" ? "Хай слухає й мій телефон" : "Хай слухає мій телефон"}
        </button>
        {mic === "no" && <p className="text-base font-bold text-cream/75">Браузер не дає мікрофон. Дозволь його в налаштуваннях сайту й натисни ще раз.</p>}
      </div>
    );
  if (g.tv === "ok") return <p className="text-base font-bold text-cream/75">Велетень слухає мікрофон біля екрана</p>;
  if (!port || g.phase !== "ears") return null;
  return (
    <div className="flex w-full flex-col gap-2">
      <p className="text-base leading-snug font-bold text-cream/75">Мікрофон працює лише на захищеній сторінці. Браузер попередить про сертифікат: це ваш власний комп'ютер, погоджуйся.</p>
      <a className="btn w-full bg-sun px-4 py-3 text-lg text-ink" data-testid="tsyt-secure" href={carryUrl(port, code, me.name)}>
        Перейти й увімкнути
      </a>
    </div>
  );
}

function Sense({ g, send }: { g: TsytPublic; send: (a: TsytAction) => void }) {
  return (
    <div className="mt-1 flex w-full flex-col gap-1.5">
      <span className="text-base font-bold text-cream/75">Слух велетня — один на всіх</span>
      <div className="grid grid-cols-3 gap-2">
        {TSYT_SENSES.map((s, i) => (
          <button key={s} data-testid={`tsyt-sense-${i}`} aria-pressed={g.sense === i} onClick={() => send({ t: "sense", v: i })} className={`btn min-h-14 px-1 py-2 text-[15px] leading-tight ${g.sense === i ? "bg-sun text-ink" : "bg-night-2"}`}>
            {s}
          </button>
        ))}
      </div>
    </div>
  );
}

function Night({ g, priv, color, room, send }: { g: TsytPublic; priv: TsytPrivate; color: string; room: PlayerGameProps["room"]; send: (a: TsytAction) => void }) {
  useWakeLock();
  const alert = priv.mood === "wake" || priv.mood === "look";
  const prev = useRef(priv);
  useEffect(() => {
    const p = prev.current;
    if (p.mood !== priv.mood && priv.mood === "wake") buzz([260, 80, 260]);
    else if (!p.stun && priv.stun) buzz([40, 40, 200]);
    else if (p.brought < priv.brought) buzz([20, 30, 60]);
    else if (!p.task && priv.task) buzz([50, 50, 50, 50, 50]);
    else if (p.carry < 0 && priv.carry >= 0) buzz(25);
    prev.current = priv;
  }, [priv]);

  const [title, text, cls] =
    priv.mood === "up"
      ? ["Він устав!", "Тікати вже нікуди", "bg-buoy text-white"]
      : alert && priv.nest
        ? ["Сиди в капці", "Тут тебе не видно. Аби лиш не сміятися", "bg-lime text-ink"]
        : alert
          ? ["ЗАВМРИ!", "Не рухай мишу й не смійся", "bg-buoy text-white"]
          : priv.stun
            ? ["Щиглик!", "Зараз отямишся в норі", "bg-night-2 text-cream"]
            : priv.carry === 1
              ? ["Котиш голову сиру", priv.helpers > 1 ? `Котите разом: ${priv.helpers}` : "Самотужки повільно. Клич когось — пошепки", "bg-sun text-ink"]
              : priv.carry >= 0
                ? [priv.carry === 2 ? "Золотий сир!" : "Є шматок!", "Неси в нору ліворуч", "bg-sun text-ink"]
                : priv.nest
                  ? ["Ти в капці", "Тут не видно й не чути ніг", "bg-lime text-ink"]
                  : priv.turbo
                    ? ["Ноги самі несуть", "Нагорода за шепіт: біжи!", "bg-lime text-ink"]
                    : ["Сир праворуч", "Повільно — тихо. Біля каструль навшпиньки", "bg-night-2 text-cream"];
  const loud = priv.noise > 1;
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 select-none">
      <div className={`sticker-sm flex items-center gap-3 pr-4 pl-2 ${priv.task ? "py-1" : "min-h-24 py-2"} ${cls}`} data-testid="tsyt-note" data-mood={priv.mood}>
        {priv.nest ? <Doll size={priv.task ? 46 : 66} box={[-100, -96, 208, 136]} paint={(c) => paintSlipper(c, true, 400)} className="-mr-2" /> : <Mouse color={color} size={priv.task ? 50 : 76} carry={priv.carry === 1 ? -1 : priv.carry} freeze={alert} />}
        <div className="min-w-0 flex-1">
          <div className={`font-display leading-tight font-black ${alert && !priv.nest ? "text-3xl" : priv.task ? "text-lg" : "text-xl"}`}>{title}</div>
          {!priv.task && <div className="mt-0.5 text-[15px] leading-snug font-bold">{text}</div>}
        </div>
        <div className="shrink-0 text-center">
          <div className="font-display text-2xl leading-none font-black tabular-nums">{priv.brought}</div>
          <div className="text-xs font-bold">сиру</div>
        </div>
      </div>
      {!g.deaf && (
        <div className="flex items-center gap-2" aria-label="Шум у кімнаті">
          <span className="text-sm font-black">{loud ? "Гучно!" : "Шум"}</span>
          <div className="relative h-4 flex-1 overflow-hidden rounded-full border-[3px] border-ink bg-night-2">
            <div className="h-full transition-[width] duration-75" style={{ width: `${Math.min(100, (priv.noise / 1.2) * 100)}%`, background: loud ? "#e5484d" : "#6cc3a0" }} />
            <i className="absolute inset-y-0 w-[3px] bg-sun" style={{ left: `${100 / 1.2}%` }} />
          </div>
        </div>
      )}
      {priv.task && <Whisper task={priv.task} send={send} />}
      <div className="flex min-h-0 flex-1 items-center justify-between gap-3">
        <Joystick room={room} color={color} label="" className={`w-[56%] ${priv.task ? "max-w-[min(18rem,32dvh)]" : "max-w-[min(20rem,48dvh)]"}`} />
        <Push onPush={() => send({ t: "press" })} disabled={priv.stun || (priv.carry < 0 && !priv.dashReady)} color={color} small={!!priv.task}>
          {priv.carry >= 0 ? "Кинути" : "Шусть!"}
        </Push>
      </div>
    </div>
  );
}

function Push({ onPush, disabled, color, children, small }: { onPush: () => void; disabled: boolean; color: string; children: ReactNode; small: boolean }) {
  const [down, setDown] = useState(false);
  const up = () => setDown(false);
  return (
    <button
      data-testid="tsyt-press"
      disabled={disabled}
      onPointerDown={() => {
        setDown(true);
        buzz(14);
        onPush();
      }}
      onPointerUp={up}
      onPointerLeave={up}
      onPointerCancel={up}
      onContextMenu={(e) => e.preventDefault()}
      className={`relative grid aspect-square w-[38%] touch-none place-items-center rounded-full border-[5px] border-ink text-white select-none ${small ? "max-w-[min(12rem,24dvh)]" : "max-w-[min(14rem,34dvh)]"} ${disabled ? "opacity-45" : ""} ${down && !disabled ? "translate-y-1" : "shadow-[0_7px_0_var(--color-ink)]"}`}
      style={{ background: color }}
    >
      <span className="font-display px-1 text-center text-xl leading-tight font-black [text-shadow:0_2px_0_#14222b,1px_0_0_#14222b,-1px_0_0_#14222b,0_-1px_0_#14222b]">{children}</span>
    </button>
  );
}

/** «Прошепочи»: тримати кнопку, поки шепочеш. Зареготав хтось — починай спочатку */
function Whisper({ task, send }: { task: NonNullable<TsytPrivate["task"]>; send: (a: TsytAction) => void }) {
  const [on, setOn] = useState(false);
  const hold = (v: boolean) => {
    if (v === on) return;
    setOn(v);
    send({ t: "hold", on: v });
  };
  // Завдання змінилось чи зникло просто під пальцем
  const latest = useRef(send);
  latest.current = send;
  useEffect(() => {
    setOn(false);
    return () => latest.current({ t: "hold", on: false });
  }, [task.id]);
  return (
    <div className="sticker-sm flex flex-col gap-2 bg-cream p-3 text-ink" data-testid="tsyt-task">
      <div className="flex items-baseline justify-between gap-2 text-sm font-black">
        <span>{task.kind === "say" ? "Прошепочи всім:" : "Зроби мовчки:"}</span>
        <span className="tabular-nums">{Math.ceil(task.left)} с</span>
      </div>
      <p className="font-display text-xl leading-tight font-black text-balance">{task.kind === "say" ? `«${task.text}»` : task.text}</p>
      <button
        data-testid="tsyt-hold"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture?.(e.pointerId);
          buzz(14);
          hold(true);
        }}
        onPointerUp={() => hold(false)}
        onPointerCancel={() => hold(false)}
        onContextMenu={(e) => e.preventDefault()}
        className={`relative touch-none overflow-hidden rounded-xl border-4 border-ink px-3 py-2.5 text-lg font-black select-none ${task.loud ? "bg-buoy text-white" : "bg-white"}`}
      >
        <span className="absolute inset-y-0 left-0 bg-lime" style={{ width: `${task.done * 100}%` }} />
        <span className="relative">{task.loud ? "Загучно! Спочатку" : on ? "Тримай…" : task.kind === "say" ? "Тримай і шепочи" : "Тримай і роби"}</span>
      </button>
    </div>
  );
}
