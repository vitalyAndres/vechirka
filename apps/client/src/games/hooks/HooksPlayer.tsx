import { useEffect, useRef, useState } from "react";
import type { Room } from "@colyseus/sdk";
import { GameMsg, HK_COLORS, HK_TWISTS, hkOrder, type HkPrivate, type HkPublic } from "@vechirka/shared";
import { useGamePublic } from "../../lib/useGame";
import { buzz } from "../../lib/sfx";
import { useWakeLock } from "../../lib/useWakeLock";
import { Joystick } from "../../components/Joystick";
import { FinalPlayer } from "../Final";
import { Watch } from "../common";
import type { PlayerGameProps } from "../types";

export function HooksPlayer({ room, state, players, me, priv }: PlayerGameProps<HkPrivate>) {
  const g = useGamePublic<HkPublic>(state);
  if (!g) return null;
  if (g.phase === "final") return <FinalPlayer players={players} me={me} room={room} awards={g.awards} />;
  if (!priv || !g.hands.some((h) => h.id === me.id)) return <Watch room={room} emoji="👀" title="Дивись на екран" text="Бригада вже на зміні — наступна гра твоя!" />;
  const color = HK_COLORS[priv.color];
  const order = hkOrder(g.order);

  if (g.phase === "intro")
    return (
      <Watch room={room} emoji="🪝" title="Твоя рука — оця">
        <Glove color={color} />
        <p className="text-lg font-bold text-cream/70">Знайди її на ТВ за іменем і кольором. Джойстик — вести, «Хапай» — тримати. Важке самотужки не піднімеш: кричи й клич інших.</p>
      </Watch>
    );
  if (g.phase === "over") {
    const stars = g.history.reduce((n, r) => n + r.stars, 0);
    return <Watch room={room} emoji="🧰" title="Зміну закрито" text={`Зірок за зміну: ${stars} з ${g.rounds * 3}. Рахуємо, хто що впустив…`} />;
  }
  if (!order) return null;
  if (g.phase === "brief") {
    const twist = g.twist && HK_TWISTS[g.twist];
    return (
      <div className="flex min-h-0 flex-1 flex-col justify-center gap-4">
        <div className="sticker bg-cream p-5 text-ink">
          <div className="text-sm font-black tracking-wide text-ink/60 uppercase">
            Замовлення {g.round + 1} з {g.rounds}
          </div>
          <h2 className="font-display mt-1 text-2xl leading-tight font-black">
            {order.emoji} {order.title}
          </h2>
          <p className="mt-3 border-t-2 border-dashed border-ink/40 pt-3 text-lg leading-snug font-bold">💡 {order.tip}</p>
        </div>
        {twist && (
          <div className="sticker bg-grape p-4 text-cream" data-testid="phone-twist">
            <div className="font-display text-xl font-black">
              {twist.emoji} {twist.title}
            </div>
            <p className="mt-1 text-base font-bold">{twist.text}</p>
          </div>
        )}
      </div>
    );
  }
  if (g.phase === "result" && g.result) {
    const r = g.result;
    const best = r.best === me.id;
    return (
      <Watch
        room={room}
        emoji={best ? "🪝" : r.ok ? "🎉" : "🫠"}
        title={best ? "Золотий гак — твій!" : r.ok ? `Виконано! ${"★".repeat(r.stars)}` : "Не встигли"}
        text={`+${r.points} усім${best ? ` і +100 за найкориснішу руку` : ""}`}
      />
    );
  }
  return <Controller room={room} g={g} priv={priv} color={color} />;
}

/** Рукавиця в кольорі гравця */
function Glove({ color, closed, size = 120 }: { color: string; closed?: boolean; size?: number }) {
  const finger = closed ? ["M34 62v14", "M50 64v16", "M66 62v14"] : ["M33 60l-9 26", "M50 62v30", "M67 60l9 26"];
  const thumb = closed ? "M72 46l12 12-10 10" : "M72 44l20 8";
  return (
    <svg viewBox="0 0 110 104" width={size} height={size} className="mx-auto" aria-hidden>
      <g fill="none" stroke="var(--color-ink)" strokeWidth="24" strokeLinecap="round" strokeLinejoin="round">
        {[...finger, thumb].map((d) => (
          <path key={d} d={d} />
        ))}
      </g>
      <rect x="22" y="26" width="56" height="42" rx="18" fill="#fff" stroke="var(--color-ink)" strokeWidth="9" />
      <g fill="none" stroke="#fff" strokeWidth="15" strokeLinecap="round" strokeLinejoin="round">
        {[...finger, thumb].map((d) => (
          <path key={d} d={d} />
        ))}
      </g>
      <rect x="24" y="28" width="52" height="38" rx="16" fill="#fff" />
      <rect x="24" y="8" width="52" height="22" rx="8" fill={color} stroke="var(--color-ink)" strokeWidth="6" />
    </svg>
  );
}

/** Це не носять, а смикають */
const LEVERS = new Set(["lamp", "bell"]);

function Controller({ room, g, priv, color }: { room: Room; g: HkPublic; priv: HkPrivate; color: string }) {
  useWakeLock();
  const order = hkOrder(g.order)!;
  const twist = g.twist && HK_TWISTS[g.twist];
  const hold = priv.hold;
  const prev = useRef(priv);
  useEffect(() => {
    const p = prev.current;
    if (priv.slips > p.slips) buzz([60, 40, 60, 40, 60]);
    else if (!p.hold && priv.hold) buzz(35);
    else if (p.hold && priv.hold && p.hold.hands < p.hold.need && priv.hold.hands >= priv.hold.need) buzz([20, 30, 20]);
    prev.current = priv;
  }, [priv]);
  const lacking = hold ? Math.max(0, hold.need - hold.hands) : 0;

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 select-none">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
        <span className="font-display text-lg leading-tight font-black">
          {order.emoji} {order.title}
        </span>
        {twist && <span className="sticker-sm bg-grape px-2 py-0.5 text-sm font-black text-cream">{twist.emoji} {twist.title}</span>}
      </div>
      <div className={`sticker-sm flex min-h-20 items-center gap-3 px-4 py-2 ${lacking ? "bg-sun text-ink" : hold ? "bg-lime text-ink" : "bg-night-2 text-cream"}`} data-testid="hooks-hold">
        {hold ? (
          <div className="min-w-0 flex-1">
            <div className="font-display truncate text-xl font-black">{hold.name}</div>
            <div className="text-base font-bold">
              {hold.look === "lever" ? "Тримай! Відпустиш — двері зачиняться" : LEVERS.has(hold.look) ? "Клац!" : lacking ? `Важко! Клич ще: ${lacking}` : hold.need > 1 ? "Рук вистачає — несіть!" : "Тримаєш. Відпустиш кнопку — впустиш"}
            </div>
          </div>
        ) : (
          <p className="text-base leading-snug font-bold">💡 {order.tip}</p>
        )}
        {hold && hold.need > 1 && (
          <span className="font-display shrink-0 text-3xl font-black">
            {hold.hands}/{hold.need}
          </span>
        )}
      </div>
      <div className="flex min-h-0 flex-1 items-center justify-between gap-3">
        <Joystick room={room} color={color} label="🖐️" className="w-[56%] max-w-[min(20rem,52dvh)]" />
        <GrabButton room={room} color={color} holds={!!hold} />
      </div>
    </div>
  );
}

/** Тримаєш кнопку — рука тримає річ */
function GrabButton({ room, color, holds }: { room: Room; color: string; holds: boolean }) {
  const [down, setDown] = useState(false);
  const send = (on: boolean) => room.send(GameMsg.Action, { t: "grab", on });
  useEffect(
    () => () => {
      room.send(GameMsg.Action, { t: "grab", on: false });
    },
    [room],
  );
  const stop = () => {
    setDown(false);
    send(false);
  };
  return (
    <button
      data-testid="grab"
      aria-pressed={down}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        setDown(true);
        send(true);
        buzz(12);
      }}
      onPointerUp={stop}
      onPointerCancel={stop}
      onContextMenu={(e) => e.preventDefault()}
      className={`sticker grid aspect-square w-[40%] max-w-[min(15rem,42dvh)] touch-none place-items-center !rounded-full p-1 transition-transform ${down ? "translate-y-1 scale-95" : ""}`}
      style={{ background: color }}
    >
      <span className="flex flex-col items-center">
        <Glove color={color} closed={down} size={64} />
        <span className="font-display text-base font-black text-white [text-shadow:0_2px_0_var(--color-ink)]">{holds ? "Тримай!" : down ? "Хапаю…" : "Хапай"}</span>
      </span>
    </button>
  );
}
