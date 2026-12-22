import { useEffect, useRef, useState } from "react";
import type { Room } from "@colyseus/sdk";
import { AVATARS, GameMsg, ICE, ICE_COLORS, ICE_COLOR_NAMES, ICE_FLAG, ICE_POWERS, ICE_TWISTS, type IcePrivate, type IcePublic } from "@vechirka/shared";
import { useGamePublic } from "../../lib/useGame";
import { buzz } from "../../lib/sfx";
import { useWakeLock } from "../../lib/useWakeLock";
import { Joystick } from "../../components/Joystick";
import { FinalPlayer } from "../Final";
import { Watch } from "../common";
import type { PlayerGameProps } from "../types";
import { IceDoll } from "./Arena";
import { withIceBots } from "./IceHost";

export function IcePlayer({ room, state, players, me, priv }: PlayerGameProps<IcePrivate>) {
  const g = useGamePublic<IcePublic>(state);
  if (!g) return null;
  if (g.phase === "final") return <FinalPlayer players={players} me={me} room={room} awards={g.awards} />;
  if (!priv || !g.order.includes(me.id)) return <Watch room={room} emoji="🧊" title="Дивись на екран" text="Крижина вже зайнята — наступна гра твоя!" />;
  const color = ICE_COLORS[priv.color];
  const head = AVATARS[me.avatar]?.emoji ?? "🙂";

  if (g.phase === "intro")
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center">
        <IceDoll color={color} head={head} size={190} />
        <h2 className="font-display text-3xl font-black">Твій кожух — {ICE_COLOR_NAMES[priv.color]}</h2>
        <p className="max-w-[32ch] text-lg leading-snug font-bold text-cream/75">Джойстик веде. Кнопку тримай, щоб розігнатися, і відпусти, щоб урізатися. Триматися подалі від води — на твій розсуд.</p>
      </div>
    );
  if (g.phase === "roundEnd" && g.result) {
    const r = g.result;
    const won = r.winner === me.id;
    const best = withIceBots(players, g).get(r.winner)?.name;
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center">
        <IceDoll color={color} head={head} size={170} buttons={priv.buttons} flags={won || priv.dry ? 0 : ICE_FLAG.swim} />
        <h2 className="font-display text-3xl font-black">{won ? "Льодина твоя!" : r.second === me.id ? "Друге місце. Мокре" : "Цього разу — купання"}</h2>
        {!won && <p className="text-lg font-bold text-cream/75">Льодину забирає {best}</p>}
        <p className="font-display text-4xl font-black text-sun">+{r.gained[me.id] ?? 0}</p>
      </div>
    );
  }
  return <Controller room={room} g={g} priv={priv} color={color} head={head} />;
}

function Controller({ room, g, priv, color, head }: { room: Room; g: IcePublic; priv: IcePrivate; color: string; head: string }) {
  useWakeLock();
  const prev = useRef(priv);
  useEffect(() => {
    const p = prev.current;
    if (p.dry && !priv.dry) buzz([200, 60, 300]);
    else if (!p.dry && priv.dry) buzz([30, 40, 30, 40, 80]);
    else if (priv.buttons < p.buttons) buzz([90, 30, 60]);
    else if (priv.hits > p.hits) buzz(45);
    else if (!p.power && priv.power) buzz([20, 30, 20]);
    prev.current = priv;
  }, [priv]);

  const twist = g.twist && ICE_TWISTS[g.twist];
  const power = priv.power && ICE_POWERS[priv.power];
  const note = !g.live
    ? { t: twist ? `${twist.emoji} ${twist.title}` : "Приготуйся", s: twist ? twist.text : `Твій кожух — ${ICE_COLOR_NAMES[priv.color]}. Знайди себе на ТВ`, c: "bg-cream text-ink" }
    : !priv.dry
      ? priv.rescue
        ? { t: "Шубовсть! Тебе вже тягнуть", s: "Поки крига міцна, з води рятують. Сніжку можна кинути вже зараз", c: "bg-cream text-ink" }
        : priv.canReturn
          ? { t: "Збий когось сніжкою", s: "Хтось шубовсне у воду — і його місце на льоду твоє", c: "bg-sun text-ink" }
          : { t: "Просто мстися", s: "Назад уже не можна, а от сніжок скільки завгодно", c: "bg-night-2 text-cream" }
      : power
        ? { t: `${power.emoji} ${power.title}`, s: power.text, c: "bg-lime text-ink" }
        : priv.buttons === 0
          ? { t: "Кожух навстіж!", s: "Від наступного удару летітимеш далеко. Тримайся середини", c: "bg-buoy text-white" }
          : { t: "Тримай і відпускай", s: "Повний розгін — і чужі ґудзики летять у воду", c: "bg-night-2 text-cream" };

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 select-none">
      <div className={`sticker-sm flex items-center gap-3 py-2 pr-4 pl-2 ${note.c}`} data-testid="ice-note">
        <IceDoll color={color} head={head} buttons={priv.buttons} flags={priv.dry ? 0 : ICE_FLAG.swim} size={84} />
        <div className="min-w-0 flex-1">
          <div className="font-display text-xl leading-tight font-black">{note.t}</div>
          <div className="mt-0.5 text-sm leading-snug font-bold">{note.s}</div>
        </div>
      </div>
      <div className="flex min-h-0 flex-1 items-center justify-between gap-3">
        <Joystick room={room} color={color} label={<span className="text-2xl">{head}</span>} className="w-[56%] max-w-[min(20rem,52dvh)]" />
        <ShoveButton room={room} live={g.live} priv={priv} color={color} />
      </div>
    </div>
  );
}

/** Велика кругла кнопка: на льоду — розгін, з бонусом чи у воді — кидок */
function ShoveButton({ room, live, priv, color }: { room: Room; live: boolean; priv: IcePrivate; color: string }) {
  const [down, setDown] = useState(false);
  const [k, setK] = useState(0);
  const [wait, setWait] = useState(false);
  const from = useRef(0);
  const throws = !priv.dry || priv.power === "balls";
  const dash = priv.dry && !throws && priv.power !== "samovar";

  const up = () => {
    if (!from.current) return;
    from.current = 0;
    setDown(false);
    setK(0);
    room.send(GameMsg.Action, { t: "release" });
  };
  const press = () => {
    from.current = performance.now();
    setDown(true);
    room.send(GameMsg.Action, { t: "hold" });
    buzz(12);
    if (!priv.dry && !wait) {
      setWait(true);
      setTimeout(() => setWait(false), ICE.throwCooldown * 1000);
    }
  };
  useEffect(() => {
    if (!down || !dash) return setK(0);
    let full = false;
    const id = setInterval(() => {
      const v = Math.min(1, (performance.now() - from.current) / 1000 / ICE.chargeTime);
      setK(v);
      if (v >= 1 && !full) {
        full = true;
        buzz(25);
      }
    }, 40);
    return () => clearInterval(id);
  }, [down, dash]);
  // Збили чи впали посеред розгону — кнопка починає з нуля
  useEffect(() => {
    if (from.current) from.current = performance.now();
  }, [priv.hits, priv.dry]);
  useEffect(
    () => () => {
      if (from.current) room.send(GameMsg.Action, { t: "release" });
    },
    [room],
  );

  const label = priv.power === "samovar" && priv.dry ? "Став самовар" : throws ? (priv.dry ? `Сніжка ×${priv.balls}` : wait ? "Ліплю…" : "Сніжка!") : k >= 1 ? "Відпускай!" : down ? "Розгін…" : "Тримай";
  return (
    <button
      data-testid="shove"
      disabled={!live}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        press();
      }}
      onPointerUp={up}
      onPointerCancel={up}
      onContextMenu={(e) => e.preventDefault()}
      className={`relative grid aspect-square w-[40%] max-w-[min(15rem,40dvh)] touch-none place-items-center overflow-hidden rounded-full border-[5px] border-ink text-white ${live ? "" : "opacity-50"} ${down ? "translate-y-1" : "shadow-[0_7px_0_var(--color-ink)]"}`}
      style={{ background: "#33434d" }}
    >
      {/* Заповнюється знизу вгору, поки тримаєш */}
      <span className="absolute inset-x-0 bottom-0" style={{ height: dash ? `${22 + k * 78}%` : wait && !priv.dry ? "0%" : "100%", background: k >= 1 ? "#e5484d" : color, transition: wait ? "none" : "height .06s linear" }} />
      <span className="font-display relative px-2 text-center text-xl leading-tight font-black [text-shadow:0_2px_0_#14222b,1px_0_0_#14222b,-1px_0_0_#14222b,0_-1px_0_#14222b]">{label}</span>
    </button>
  );
}
