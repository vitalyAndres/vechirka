import { useEffect, useRef, useState, type ReactNode } from "react";
import type { Room } from "@colyseus/sdk";
import { AVATARS, CLAW, CLAW_COLORS, CLAW_LOOKS, CLAW_TWISTS, GameMsg, type ClawPrivate, type ClawPublic } from "@vechirka/shared";
import { useGamePublic } from "../../lib/useGame";
import { buzz } from "../../lib/sfx";
import { useWakeLock } from "../../lib/useWakeLock";
import { Joystick } from "../../components/Joystick";
import { FinalPlayer } from "../Final";
import { Watch } from "../common";
import type { PlayerGameProps } from "../types";
import { ClawDoll, FingerDoll, ToyDoll } from "./Arena";
import { withClawBots } from "./ClawHost";
import { CAB } from "./paint";

type Priv<R extends ClawPrivate["role"]> = Extract<ClawPrivate, { role: R }>;

export function ClawPlayer({ room, state, players, me, priv }: PlayerGameProps<ClawPrivate>) {
  const g = useGamePublic<ClawPublic>(state);
  if (!g) return null;
  if (g.phase === "final") return <FinalPlayer players={players} me={me} room={room} awards={g.awards} />;
  if (!g.order.includes(me.id)) return <Watch room={room} emoji="🧸" title="Дивись на екран" text="Автомат уже замкнено — наступна гра твоя!" />;
  const byId = withClawBots(players, g);

  if (g.phase === "intro")
    return (
      <Center>
        <div className="flex items-end">
          <ToyDoll look={0} size={104} className="-mr-6" />
          <ToyDoll look={0} size={104} walk className="z-10 -mr-6" />
          <ToyDoll look={0} size={104} />
        </div>
        <h2 className="font-display text-3xl font-black">Котра з них ти?</h2>
        <p className="max-w-[32ch] text-lg leading-snug font-bold text-cream/75">Знатимеш лише ти: на телефоні буде мапа з твоєю точкою. На ТВ тебе видає тільки рух.</p>
      </Center>
    );
  if (g.phase === "roundEnd" && g.result) {
    const r = g.result;
    const op = g.op === me.id;
    const n = r.caught.length;
    const title = op ? (n ? `Живих у лотку: ${n}` : "Лоток порожній") : r.escaped.includes(me.id) ? "На волі!" : r.stayed.includes(me.id) ? "Ніхто не здогадався" : "Тепер ти чийсь приз";
    return (
      <Center>
        {op ? <ClawDoll size={150} open={n ? 0.4 : 1} /> : <ToyDoll look={priv?.role === "toy" ? priv.look : 0} size={150} className={priv?.role === "toy" ? "" : "hidden"} />}
        {!op && priv?.role === "finger" && <FingerDoll size={140} color={CLAW_COLORS[priv.color]} />}
        <h2 className="font-display text-3xl font-black">{title}</h2>
        <p className="font-display text-4xl font-black text-sun">+{r.gained[me.id] ?? 0}</p>
      </Center>
    );
  }
  if (!priv) return null;
  if (priv.role === "op") return <Operator room={room} g={g} priv={priv} />;
  if (priv.role === "finger") return <Finger room={room} g={g} priv={priv} head={AVATARS[me.avatar]?.emoji ?? "🙂"} />;
  return <Toy room={room} g={g} priv={priv} op={byId.get(g.op ?? "")?.name ?? ""} />;
}

const Center = ({ children }: { children: ReactNode }) => <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center">{children}</div>;

function Note({ art, title, text, className = "bg-night-2 text-cream" }: { art: ReactNode; title: ReactNode; text: string; className?: string }) {
  return (
    <div className={`sticker-sm flex items-center gap-3 py-2 pr-4 pl-2 ${className}`} data-testid="claw-note">
      {art}
      <div className="min-w-0 flex-1">
        <div className="font-display text-xl leading-tight font-black">{title}</div>
        <div className="mt-0.5 text-sm leading-snug font-bold">{text}</div>
      </div>
    </div>
  );
}

/** Кругла кнопка: спрацьовує від дотику, не чекаючи, поки палець підніметься */
function Push({ onPush, disabled, color, children, className = "w-[40%] max-w-[min(15rem,38dvh)]", testid }: { onPush: () => void; disabled?: boolean; color: string; children: ReactNode; className?: string; testid: string }) {
  const [down, setDown] = useState(false);
  return (
    <button
      data-testid={testid}
      disabled={disabled}
      onPointerDown={() => {
        setDown(true);
        buzz(14);
        onPush();
      }}
      onPointerUp={() => setDown(false)}
      onPointerLeave={() => setDown(false)}
      onPointerCancel={() => setDown(false)}
      onContextMenu={(e) => e.preventDefault()}
      className={`relative grid aspect-square touch-none place-items-center rounded-full border-[5px] border-ink text-white select-none ${disabled ? "opacity-45" : ""} ${down && !disabled ? "translate-y-1" : "shadow-[0_7px_0_var(--color-ink)]"} ${className}`}
      style={{ background: color }}
    >
      <span className="font-display px-2 text-center text-xl leading-tight font-black [text-shadow:0_2px_0_#14222b,1px_0_0_#14222b,-1px_0_0_#14222b,0_-1px_0_#14222b]">{children}</span>
    </button>
  );
}

/** Мапа автомата: великі ведмеді й ти. Більше цього ніхто не бачить */
function FloorMap({ g, priv }: { g: ClawPublic; priv: Priv<"toy"> }) {
  const color = CLAW_LOOKS[priv.look].color;
  return (
    <svg viewBox={`-12 -12 ${CLAW.w + 24} ${CLAW.h + 24}`} className="block w-full rounded-xl border-4 border-ink" style={{ background: CAB.floor }} data-testid="claw-map" data-x={priv.x} data-y={priv.y} role="img" aria-label="Мапа автомата">
      <path d={`M-12 ${CLAW.h - CLAW.chute.h}H${CLAW.chute.w}V${CLAW.h + 12}H-12Z`} fill="#2a1613" />
      <rect x={CLAW.w - 14} y={CLAW.door.y0} width={26} height={CLAW.door.y1 - CLAW.door.y0} fill={g.door ? "#2fa866" : CAB.steel2} stroke="#14222b" strokeWidth={8} />
      {g.bears.map(([x, y]) => (
        <g key={`${x}-${y}`} fill="#a8713f" stroke="#14222b" strokeWidth={9}>
          <circle cx={x - 52} cy={y - 62} r={24} />
          <circle cx={x + 52} cy={y - 62} r={24} />
          <ellipse cx={x} cy={y - 14} rx={CLAW.bearR} ry={62} />
        </g>
      ))}
      <g style={{ transform: `translate(${priv.x}px, ${priv.y}px)`, transition: "transform .11s linear" }}>
        <circle r={58} fill="none" stroke="#e5484d" strokeWidth={10} strokeDasharray="22 14" />
        <circle r={34} fill={color} stroke="#14222b" strokeWidth={11} />
      </g>
    </svg>
  );
}

function Toy({ room, g, priv, op }: { room: Room; g: ClawPublic; priv: Priv<"toy">; op: string }) {
  useWakeLock();
  const send = (t: string) => room.send(GameMsg.Action, { t });
  const prev = useRef(priv);
  useEffect(() => {
    const p = prev.current;
    if (!p.held && priv.held) buzz([220, 60, 220]);
    else if (p.held && !priv.held) buzz([40, 40, 40, 40, 160]);
    else if (priv.squeaks > p.squeaks) buzz([60, 40, 60]);
    else if (!p.danger && priv.danger) buzz(70);
    else if (priv.screws > p.screws) buzz([20, 30, 20]);
    prev.current = priv;
  }, [priv]);

  const look = CLAW_LOOKS[priv.look];
  if (priv.held) {
    const k = Math.min(1, priv.held[0] / priv.held[1]);
    return (
      <div className="flex min-h-0 flex-1 flex-col items-center justify-between gap-3 text-center select-none">
        <Note art={<ToyDoll look={priv.look} held size={84} />} title="Тебе вхопили!" text="Тисни щосили, поки клешня не довезла до лотка" className="w-full bg-buoy text-white" />
        <Push testid="claw-wriggle" onPush={() => send("press")} color="#e5484d" className="w-[78%] max-w-[min(22rem,46dvh)]">
          <span className="text-3xl">Борсайся!</span>
        </Push>
        <div className="h-9 w-full overflow-hidden rounded-full border-4 border-ink bg-night-2">
          <div className="h-full bg-sun transition-[width] duration-75" style={{ width: `${k * 100}%` }} />
        </div>
      </div>
    );
  }
  const hide = g.phase === "hide";
  const twist = g.twist && CLAW_TWISTS[g.twist];
  const note = hide
    ? { t: `Ти — ${look.name}`, s: twist ? `${twist.emoji} ${twist.title}. ${twist.text}` : `Штору закрито: ховайся, поки не бачать. За клешнею ${op}`, c: "bg-cream text-ink" }
    : priv.danger
      ? { t: "Клешня над тобою", s: "Не ворушись. Або тікай ривком, коли падатиме", c: "bg-buoy text-white" }
      : g.door
        ? { t: "Дверцята праворуч!", s: `Ще пролізе: ${g.spots}. Біжи й штовхайся`, c: "bg-lime text-ink" }
        : { t: `Ти — ${look.name}`, s: g.screws >= g.screwsNeed ? "Вихід заклинило. Стій і вдавай синтепон" : `Гвинтиків: ${g.screws} з ${g.screwsNeed}. Стоїш — ти просто іграшка`, c: "bg-night-2 text-cream" };
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 select-none">
      <Note art={<ToyDoll look={priv.look} size={76} />} title={note.t} text={note.s} className={note.c} />
      <FloorMap g={g} priv={priv} />
      <div className="flex min-h-0 flex-1 items-center justify-between gap-3">
        <Joystick room={room} color={look.color} label="" className="w-[54%] max-w-[min(18rem,40dvh)]" />
        <Push testid="claw-dash" onPush={() => send("press")} disabled={!priv.dashReady} color={look.color} className="w-[38%] max-w-[min(13rem,32dvh)]">
          Ривок
        </Push>
      </div>
    </div>
  );
}

function Finger({ room, g, priv, head }: { room: Room; g: ClawPublic; priv: Priv<"finger">; head: string }) {
  useWakeLock();
  const color = CLAW_COLORS[priv.color];
  const prev = useRef(priv.hits);
  useEffect(() => {
    if (priv.hits > prev.current) buzz([30, 30, 30, 30, 120]);
    prev.current = priv.hits;
  }, [priv.hits]);
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 select-none">
      <Note
        art={<FingerDoll color={color} size={84} />}
        title={priv.how === "out" ? "Ти на волі!" : "Ти по той бік скла"}
        text={priv.hits ? `Зданих друзів: ${priv.hits}. Совість мовчить` : "Тицяй пальцем, де ховаються інші: влучна підказка — бали. Можна й брехати"}
        className={priv.how === "out" ? "bg-lime text-ink" : "bg-night-2 text-cream"}
      />
      <div className="flex min-h-0 flex-1 items-center justify-between gap-3">
        <Joystick room={room} color={color} label={<span className="text-2xl">{head}</span>} className="w-[56%] max-w-[min(20rem,50dvh)]" />
        <Push testid="claw-point" onPush={() => room.send(GameMsg.Action, { t: "press" })} disabled={!priv.ready || g.phase !== "round"} color={color}>
          Тут!
        </Push>
      </div>
    </div>
  );
}

function Operator({ room, g, priv }: { room: Room; g: ClawPublic; priv: Priv<"op"> }) {
  useWakeLock();
  const prev = useRef(priv.look);
  useEffect(() => {
    if (prev.current === null && priv.look !== null) buzz([50, 40, 90]);
    prev.current = priv.look;
  }, [priv.look]);
  const hide = g.phase === "hide";
  const twist = g.twist && CLAW_TWISTS[g.twist];
  const free = priv.state === "free";
  const note = hide
    ? { t: "Ти за клешнею", s: twist ? `${twist.emoji} ${twist.title}. ${twist.text}` : "Іграшки ховаються. Шукай ту, що ворушиться чи краде гвинтики", c: "bg-cream text-ink" }
    : priv.look !== null
      ? { t: `Є ${CLAW_LOOKS[priv.look].name}!`, s: "Жива чи ні — побачимо в лотку. Живі борсаються", c: "bg-sun text-ink" }
      : g.coins <= 0
        ? { t: "Жетони скінчилися", s: "Далі лише сором", c: "bg-buoy text-white" }
        : { t: `Жетонів: ${g.coins}`, s: "Наведи коло на підозрілу іграшку й хапай. Ведмедя теж можна підняти", c: "bg-night-2 text-cream" };
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 select-none">
      <Note art={priv.look !== null ? <ToyDoll look={priv.look} held size={84} /> : <ClawDoll size={84} />} title={note.t} text={note.s} className={note.c} />
      <div className="flex min-h-0 flex-1 items-center justify-between gap-3">
        <Joystick room={room} color={CAB.gold} label="" className="w-[56%] max-w-[min(20rem,50dvh)]" />
        <div className="flex w-[40%] flex-col items-center gap-6">
          <Push testid="claw-drop" onPush={() => room.send(GameMsg.Action, { t: "press" })} disabled={hide || !free || g.coins <= 0} color={CAB.red} className="w-full max-w-[min(14rem,34dvh)]">
            <span className="text-2xl">Хапай!</span>
          </Push>
          <button
            data-testid="claw-bang"
            disabled={hide || g.bangs <= 0}
            onPointerDown={() => {
              buzz(40);
              room.send(GameMsg.Action, { t: "bang" });
            }}
            className="btn w-full bg-sun px-2 py-3 text-base text-ink disabled:opacity-45"
          >
            👊 Гупнути ×{g.bangs}
          </button>
        </div>
      </div>
    </div>
  );
}
