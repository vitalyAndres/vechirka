import { useEffect, useRef, useState, type ReactNode } from "react";
import type { Room } from "@colyseus/sdk";
import { AVATARS, GameMsg, NIGHT, NIGHT_DOORS, NIGHT_HERBS, NIGHT_HOURS, NIGHT_WALLS, type NightPrivate, type NightPublic, type NightWarn } from "@vechirka/shared";
import { useGamePublic } from "../../lib/useGame";
import { buzz } from "../../lib/sfx";
import { useWakeLock } from "../../lib/useWakeLock";
import { Joystick } from "../../components/Joystick";
import { FinalPlayer } from "../Final";
import { Watch } from "../common";
import type { PlayerGameProps } from "../types";
import { HerbIcon, Visitor } from "./Hut";
import { guestsOf } from "./NightHost";

type Living = Extract<NightPrivate, { alive: true }>;
type Dead = Extract<NightPrivate, { alive: false }>;

export function NightPlayer({ room, state, players, me, priv }: PlayerGameProps<NightPrivate>) {
  const g = useGamePublic<NightPublic>(state);
  useWakeLock();
  if (!g) return null;
  if (g.phase === "final") return <FinalPlayer players={players} me={me} room={room} awards={g.awards} />;
  if (!g.order.includes(me.id)) return <Watch room={room} emoji="🕯️" title="Дивись на екран" text="Свічок уже не лишилось — наступна ніч твоя!" />;
  const color = AVATARS[me.avatar]?.color ?? "#d8733f";

  if (g.phase === "intro")
    return (
      <Center>
        <div className="flex items-end">
          <Visitor kind="guest" size={130} />
          <Visitor kind="covered" size={130} />
        </div>
        <h2 className="font-display text-3xl font-black">Бережи вогник</h2>
        <p className="max-w-[32ch] text-lg leading-snug font-bold text-cream/75">Джойстик — іти, кнопка — затулити свічку долонею. Себе шукай на ТВ за іменем.</p>
      </Center>
    );
  if (g.phase === "after" || g.phase === "crow") {
    const crow = g.phase === "crow";
    const mine = g.holder === me.id;
    return (
      <Center>
        <Visitor kind={crow ? "rooster" : g.alive[me.id] ? "guest" : "ghost"} size={150} />
        <h2 className="font-display text-3xl font-black">{crow ? (mine ? "Півень твій!" : g.alive[me.id] ? "Свічка догоріла до ранку" : "Світає. Духам пора") : g.alive[me.id] ? "Вогник ще твій" : "Свічка згасла"}</h2>
        <p className="font-display text-4xl font-black text-sun">+{g.gained[me.id] ?? 0}</p>
      </Center>
    );
  }
  if (!priv) return null;
  return priv.alive ? <Alive room={room} g={g} priv={priv} color={color} /> : <Ghost room={room} g={g} priv={priv} color={color} colors={guestsOf(g, players).map((x) => x.color)} />;
}

const Center = ({ children }: { children: ReactNode }) => <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center">{children}</div>;

const WARN: Record<Exclude<NightWarn, null>, { t: string; s: string }> = {
  cover: { t: "Протяг! Затуляй!", s: "Або тікай у сусідню кімнату" },
  hide: { t: "Вій тебе бачить", s: "За стіну чи меблі, швидко" },
  freeze: { t: "Завмри!", s: "Він слухає кроки" },
  seen: { t: "Мара йде до тебе", s: "Затули свічку й відійди вбік" },
  cold: { t: "Холод по спині", s: "Поруч дух. Затули вогник" },
  spun: { t: "Блуд крутить", s: "Ліво — це право, верх — це низ" },
};

function Note({ art, title, text, className = "bg-night-2 text-cream" }: { art?: ReactNode; title: ReactNode; text: ReactNode; className?: string }) {
  return (
    <div className={`sticker-sm flex min-h-[4.75rem] items-center gap-3 py-2 pr-4 pl-3 ${className}`} data-testid="night-note">
      {art}
      <div className="min-w-0 flex-1">
        <div className="font-display text-xl leading-tight font-black">{title}</div>
        <div className="mt-0.5 text-sm leading-snug font-bold">{text}</div>
      </div>
    </div>
  );
}

/** Кнопка, яку тримають: спрацьовує від дотику, відпускається, хоч би де опинився палець */
function Hold({ onDown, onUp, disabled, color, children, testid }: { onDown: () => void; onUp?: () => void; disabled?: boolean; color: string; children: ReactNode; testid: string }) {
  const [down, setDown] = useState(false);
  const on = useRef(false);
  const release = () => {
    if (!on.current) return;
    on.current = false;
    setDown(false);
    onUp?.();
  };
  const last = useRef(onUp);
  last.current = onUp;
  useEffect(() => () => void (on.current && last.current?.()), []);
  return (
    <button
      data-testid={testid}
      disabled={disabled}
      onPointerDown={(e) => {
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          // Палець уже підняли
        }
        on.current = true;
        setDown(true);
        buzz(14);
        onDown();
      }}
      onPointerUp={release}
      onPointerCancel={release}
      onLostPointerCapture={release}
      onContextMenu={(e) => e.preventDefault()}
      className={`relative grid aspect-square w-[40%] max-w-[min(15rem,38dvh)] touch-none place-items-center overflow-hidden rounded-full border-[5px] border-ink text-white select-none ${disabled ? "opacity-45" : ""} ${down && !disabled ? "translate-y-1" : "shadow-[0_7px_0_var(--color-ink)]"}`}
      style={{ background: color }}
    >
      {children}
    </button>
  );
}
const Caption = ({ children }: { children: ReactNode }) => (
  <span className="font-display relative text-center text-[clamp(.95rem,4.5vw,1.35rem)] leading-tight font-black [text-shadow:0_2px_0_#14222b,1px_0_0_#14222b,-1px_0_0_#14222b,0_-1px_0_#14222b]">{children}</span>
);

/** Що написати, коли просто зараз нічого не загрожує */
function plainNote(g: NightPublic, priv: Living): { t: ReactNode; s: ReactNode } {
  if (g.phase === "enter") return { t: g.kinds.map((k) => NIGHT_HOURS[k].title).join(" + "), s: g.kinds.map((k) => NIGHT_HOURS[k].tip).join(". ") };
  if (priv.rooster) return { t: "Півень у тебе!", s: "Тікай. Затулити свічку не вийде: руки зайняті" };
  if (g.kinds.includes("rooster")) return { t: "Лови півня!", s: g.holder ? "Торкнись того, хто його тримає" : "Він утомлюється: чекай, поки стане" };
  if (g.wish !== null) return { t: priv.bag.length >= NIGHT.bag ? "Торба повна — до котла" : `Котел просить: ${NIGHT_HERBS[g.wish].name}`, s: priv.garlic ? "Часник урятує один раз" : NIGHT_HOURS[g.kinds[0]].tip };
  return { t: "Тихо", s: "Поки що" };
}

function Alive({ room, g, priv, color }: { room: Room; g: NightPublic; priv: Living; color: string }) {
  const prev = useRef(priv);
  useEffect(() => {
    const p = prev.current;
    if (priv.warn !== p.warn && priv.warn) buzz(priv.warn === "cold" ? [30, 90, 30] : [90, 50, 90]);
    else if (priv.bag.length > p.bag.length) buzz(18);
    else if (priv.rooster && !p.rooster) buzz([40, 30, 40, 30, 120]);
    prev.current = priv;
  }, [priv]);
  const send = (on: boolean) => room.send(GameMsg.Action, { t: "cover", on });
  const w = priv.warn && WARN[priv.warn];
  const note = w ?? null;
  const plain = plainNote(g, priv);
  if (g.riddle) return <RiddleLiving room={room} g={g} color={color} alive />;
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 select-none">
      <Note title={note?.t ?? plain.t} text={note?.s ?? plain.s} className={note ? (priv.warn === "cold" || priv.warn === "spun" ? "bg-grape text-cream" : "bg-buoy text-white") : "bg-night-2 text-cream"} />
      {!g.kinds.includes("rooster") && (
        <div className="flex h-14 items-center justify-center gap-2" data-testid="night-bag">
          {[0, 1, 2].map((i) => (
            <span key={i} className={`sticker-sm grid h-14 w-14 place-items-center ${priv.bag[i] === undefined ? "bg-night-3 opacity-60" : priv.bag[i] === g.wish ? "bg-lime" : "bg-cream"}`}>
              {priv.bag[i] !== undefined && <HerbIcon kind={priv.bag[i]} size={42} />}
            </span>
          ))}
          {priv.garlic && (
            <span className="sticker-sm ml-2 grid h-14 w-14 place-items-center bg-grape">
              <HerbIcon kind={9} size={42} />
            </span>
          )}
        </div>
      )}
      <div className="flex min-h-0 flex-1 items-center justify-between gap-3">
        <Joystick room={room} color={color} label="" className="w-[57%] max-w-[min(20rem,48dvh)]" />
        <Hold testid="night-cover" onDown={() => send(true)} onUp={() => send(false)} disabled={priv.rooster} color="#33241a">
          {/* Жар долоні: що менше лишилось терпіти, то вище підіймається */}
          <span className="absolute inset-x-0 bottom-0 bg-[#e8622c] transition-[height] duration-150" style={{ height: `${100 - priv.palm}%` }} />
          <Caption>{priv.covered ? "Пече…" : "Затулити"}</Caption>
        </Hold>
      </div>
    </div>
  );
}

/** Загадка: відповіді розкладено так само, як кімнати на ТВ */
function RiddleLiving({ room, g, color, alive }: { room: Room; g: NightPublic; color: string; alive: boolean }) {
  const r = g.riddle!;
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 select-none">
      <Note title={r.text} text={r.correct !== null ? `Правильно: ${r.options[r.correct]}` : alive ? "Біжи в кімнату з відповіддю" : "Угадаєш — оживеш"} className={r.correct !== null ? "bg-lime text-ink" : "bg-night-2 text-cream"} />
      <div className="grid grid-cols-2 gap-x-10 gap-y-2" data-testid="night-options">
        {r.options.map((o, i) => (
          <div key={i} className={`sticker-sm grid min-h-12 place-items-center px-2 py-1 text-center text-sm leading-tight font-black ${r.correct === i ? "bg-lime text-ink" : "bg-cream text-ink"} ${r.correct !== null && r.correct !== i ? "opacity-40" : ""}`}>
            {o}
          </div>
        ))}
      </div>
      <div className="flex min-h-0 flex-1 items-center justify-center">
        <Joystick room={room} color={color} label="" className="w-[66%] max-w-[min(18rem,42dvh)]" />
      </div>
    </div>
  );
}

function Ghost({ room, g, priv, color, colors }: { room: Room; g: NightPublic; priv: Dead; color: string; colors: string[] }) {
  const prev = useRef(priv.reach);
  useEffect(() => {
    if (priv.reach && !prev.current && priv.ready) buzz([40, 30, 40]);
    prev.current = priv.reach;
  }, [priv.reach, priv.ready]);
  // Щойно згасло — про це має сказати рука, а не око
  useEffect(() => buzz([260, 80, 120]), []);
  if (g.riddle) return <RiddleLiving room={room} g={g} color={color} alive={false} />;
  const note =
    g.phase === "enter"
      ? { t: "Ти — дух", s: "Крізь стіни можна. Відбери свічку в живого" }
      : priv.spare
        ? { t: "Горить нічия свічка!", s: "Доторкнись першим — і оживеш" }
        : priv.reach
          ? { t: priv.ready ? "Дмухай!" : "Набери повітря", s: "Живий зовсім поруч" }
          : { t: "Ти — дух", s: "Підкрадись до чийогось вогника й дмухни. Затулений не згасне" };
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 select-none">
      <Note title={note.t} text={note.s} className={priv.reach && priv.ready ? "bg-lime text-ink" : priv.spare ? "bg-sun text-ink" : "bg-night-2 text-cream"} />
      <GhostMap priv={priv} color={color} colors={colors} />
      <div className="flex min-h-0 flex-1 items-center justify-between gap-3">
        <Joystick room={room} color={color} label="" className="w-[57%] max-w-[min(18rem,40dvh)]" />
        <Hold testid="night-blow" onDown={() => room.send(GameMsg.Action, { t: "blow" })} disabled={!priv.ready || g.phase !== "hour"} color="#4f8c9b">
          <Caption>Дмухнути</Caption>
        </Hold>
      </div>
    </div>
  );
}

/** Дух бачить те, чого не видно на ТВ: себе й усі живі вогники */
function GhostMap({ priv, color, colors }: { priv: Dead; color: string; colors: string[] }) {
  return (
    <svg viewBox={`-14 -14 ${NIGHT.w + 28} ${NIGHT.h + 28}`} className="block w-full rounded-xl border-4 border-ink" style={{ background: "#17232b" }} data-testid="night-map" data-x={priv.x} data-y={priv.y} role="img" aria-label="Мапа хати">
      {NIGHT_WALLS.map(([x, y, w, h], i) => (
        <rect key={i} x={x} y={y} width={w} height={h} fill="#8a6240" />
      ))}
      {NIGHT_DOORS.map(([x, y, w, h], i) => (
        <rect key={i} x={x + 8} y={y + 8} width={w - 16} height={h - 16} fill="#2b3a44" />
      ))}
      <circle cx={NIGHT.pot.x} cy={NIGHT.pot.y} r={56} fill="#2d4a2b" stroke="#5e9e3f" strokeWidth={12} />
      {priv.spare && (
        <g transform={`translate(${priv.spare[0]} ${priv.spare[1]})`}>
          <circle r={95} fill="#ffd06b" opacity={0.3} />
          <path d="M0 -66Q44 -6 24 32Q0 52 -24 32Q-44 -6 0 -66z" fill="#ffd06b" stroke="#14222b" strokeWidth={9} />
        </g>
      )}
      {priv.lights.map(([n, x, y]) => (
        <g key={n} style={{ transform: `translate(${x}px, ${y}px)`, transition: "transform .11s linear" }}>
          <circle r={62} fill="#f2902b" opacity={0.28} />
          <path d="M0 -46Q30 -4 17 22Q0 36 -17 22Q-30 -4 0 -46z" fill="#f2902b" stroke="#14222b" strokeWidth={7} />
          <circle cy={42} r={17} fill={colors[n]} stroke="#14222b" strokeWidth={6} />
        </g>
      ))}
      <g style={{ transform: `translate(${priv.x}px, ${priv.y}px)`, transition: "transform .11s linear" }}>
        <circle r={NIGHT.blowR} fill="none" stroke={priv.ready ? "#bfe9f4" : "#5d7a85"} strokeWidth={8} strokeDasharray="24 16" />
        <path d="M-34 38V-6Q-34 -46 0 -46Q34 -46 34 -6V38L17 24L0 38L-17 24z" fill={color} stroke="#fff" strokeWidth={9} strokeLinejoin="round" />
      </g>
    </svg>
  );
}
