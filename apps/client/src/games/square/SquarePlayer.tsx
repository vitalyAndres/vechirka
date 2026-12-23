import { useEffect, useRef, useState } from "react";
import type { Room } from "@colyseus/sdk";
import { AVATARS, GameMsg, SQ, SQ_CHARGES, SQ_SECTORS, SQ_WEIGHTS, type SqCharge, type SqPrivate, type SqPublic } from "@vechirka/shared";
import { Joystick } from "../../components/Joystick";
import { ReactionBar } from "../../components/Reactions";
import { buzz } from "../../lib/sfx";
import { useGamePublic } from "../../lib/useGame";
import { useWakeLock } from "../../lib/useWakeLock";
import { FinalPlayer } from "../Final";
import type { PlayerGameProps } from "../types";
import { WeightIcon } from "./Icons";
import { SqDoll } from "./Yard";

export function SquarePlayer({ room, state, players, me, priv }: PlayerGameProps<SqPrivate>) {
  useWakeLock();
  const g = useGamePublic<SqPublic>(state);
  if (!g) return null;
  if (g.phase === "final") return <FinalPlayer players={players} me={me} room={room} awards={g.awards} />;
  if (!priv) return null;
  const color = AVATARS[me.avatar]?.color ?? "#888888";
  const head = AVATARS[me.avatar]?.emoji ?? "🙂";

  if (g.phase === "intro")
    return (
      <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-2 text-center" data-testid="sq-phone-intro">
        <SqDoll size={150} pick={{ color, head, rank: priv.seat ?? -1 }} />
        <h2 className="font-display text-3xl font-black">{priv.seat === null ? "Поки що лавка" : `Ти ${SQ_SECTORS[priv.seat].title}`}</h2>
        <p className="max-w-[32ch] text-base leading-snug font-bold">Джойстик веде тебе і цілить. Тримай вагу, щоб зарядити м'яч, і відпусти, коли він поруч.</p>
        <div className="mt-1 flex gap-4">
          {SQ_CHARGES.map((k) => (
            <span key={k} className="flex flex-col items-center gap-1 text-sm font-black">
              <span className="grid h-14 w-14 place-items-center rounded-full border-4 border-ink" style={{ background: SQ_WEIGHTS[k].color }}>
                <WeightIcon kind={k} />
              </span>
              {SQ_WEIGHTS[k].title}
            </span>
          ))}
        </div>
      </div>
    );
  if (priv.seat === null) return <Bench room={room} g={g} priv={priv} color={color} head={head} />;
  return <Court room={room} g={g} priv={priv} seat={priv.seat} meId={me.id} color={color} head={head} />;
}

function Court({ room, g, priv, seat, meId, color, head }: { room: Room; g: SqPublic; priv: SqPrivate; seat: number; meId: string; color: string; head: string }) {
  const sector = SQ_SECTORS[seat];
  const prev = useRef(priv);
  useEffect(() => {
    const p = prev.current;
    if (priv.hits > p.hits) buzz([25, 20, 45]);
    else if (priv.hot && !p.hot) buzz(55);
    else if (priv.miss > p.miss) buzz([15, 30, 15]);
    prev.current = priv;
  }, [priv]);
  const out = g.phase === "point" && g.point?.loser === meId;
  useEffect(() => {
    if (out) buzz([200, 60, 260]);
  }, [out]);

  const live = g.phase === "rally";
  const gained = g.point?.gained[meId] ?? 0;
  const note =
    g.phase === "point"
      ? out
        ? { t: "Не вийшло!", s: g.bench.length ? "Посидь на лавці, там теж весело" : "Тепер ти Гімно. Далі тільки вгору", c: "#c62f28", ink: "#fff" }
        : { t: gained ? `+${gained}` : "Тримаєшся", s: g.point?.by === meId ? "Це твій удар усе вирішив" : "Стоїмо далі", c: "#2f7d46", ink: "#fff" }
      : priv.serve
        ? { t: "Подавай!", s: "Джойстиком ціль, вагу тримай і відпусти", c: "#ffd23f", ink: "#231a26" }
        : priv.hot
          ? { t: "М'яч твій!", s: "Один відскок, і бий", c: "#ffd23f", ink: "#231a26" }
          : { t: `Ти ${sector.title}`, s: sector.perk, c: "var(--color-night-2)", ink: "var(--color-cream)" };

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 select-none" data-testid="sq-phone" data-seat={seat}>
      <div className="sticker-sm flex items-center gap-2 py-1.5 pr-3 pl-1" style={{ background: note.c, color: note.ink }} data-testid="sq-note">
        <SqDoll size={78} pick={{ color, head, rank: seat, flags: out ? 8 : 0 }} className="-my-1 shrink-0" />
        <div className="min-w-0 flex-1">
          <div className="font-display text-2xl leading-tight font-black">{note.t}</div>
          <div className="text-sm leading-snug font-bold">{note.s}</div>
        </div>
      </div>
      <div className="flex min-h-0 flex-1 items-center justify-between gap-3">
        <Joystick room={room} color={color} label={<span className="text-2xl">{head}</span>} className="w-[58%] max-w-[min(20rem,52dvh)]" />
        <div className="flex h-[min(25rem,52dvh)] w-[37%] max-w-44 flex-col gap-2.5">
          {SQ_CHARGES.map((k) => (
            <ChargeButton key={k} room={room} kind={k} live={live} fav={sector.fav === k} miss={priv.miss} />
          ))}
        </div>
      </div>
    </div>
  );
}

/** Тримаєш — заряджаєш, відпускаєш — б'єш. Кнопка заповнюється знизу вгору */
function ChargeButton({ room, kind, live, fav, miss }: { room: Room; kind: SqCharge; live: boolean; fav: boolean; miss: number }) {
  const from = useRef(0);
  const [k, setK] = useState(0);
  const [down, setDown] = useState(false);
  const w = SQ_WEIGHTS[kind];

  const stop = () => {
    from.current = 0;
    setDown(false);
    setK(0);
  };
  const up = () => {
    if (!from.current) return;
    stop();
    room.send(GameMsg.Action, { t: "release" });
  };
  useEffect(() => {
    if (!down) return;
    let full = false;
    const id = setInterval(() => {
      const v = Math.min(1, ((performance.now() - from.current) / 1000 / SQ.charge) * (fav ? SQ.favMul : 1));
      setK(v);
      if (v >= 1 && !full) {
        full = true;
        buzz(20);
      }
    }, 40);
    return () => clearInterval(id);
  }, [down, fav]);
  // Перетримав і пшикнуло або розіграш скінчився — кнопка порожня, хоч палець ще на ній
  useEffect(stop, [miss, live]);
  useEffect(
    () => () => {
      if (from.current) room.send(GameMsg.Action, { t: "release" });
    },
    [room],
  );

  return (
    <button
      data-testid={`charge-${kind}`}
      disabled={!live}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        from.current = performance.now();
        setDown(true);
        buzz(10);
        room.send(GameMsg.Action, { t: "hold", k: kind });
      }}
      onPointerUp={up}
      onPointerCancel={up}
      onContextMenu={(e) => e.preventDefault()}
      className={`relative flex min-h-0 flex-1 touch-none flex-col items-center justify-center overflow-hidden rounded-2xl border-[5px] border-ink bg-[#d9d2c4] text-[#231a26] ${live ? "" : "opacity-55"} ${down ? "translate-y-1" : "shadow-[0_6px_0_var(--color-ink)]"}`}
    >
      <span className="absolute inset-x-0 bottom-0" style={{ height: `${26 + k * 74}%`, background: k >= 1 ? "#ff8a5c" : w.color, transition: "height .06s linear" }} />
      <WeightIcon kind={kind} className="relative h-10 w-10" />
      <span className="font-display relative text-base leading-tight font-black">{w.title}</span>
      {fav && <span className="relative text-xs leading-tight font-bold">удвічі швидше</span>}
    </button>
  );
}

function Bench({ room, g, priv, color, head }: { room: Room; g: SqPublic; priv: SqPrivate; color: string; head: string }) {
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3" data-testid="sq-bench">
      <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-2 text-center">
        <SqDoll size={72} pick={{ color, head, rank: -1 }} />
        <h2 className="font-display text-2xl leading-tight font-black">{priv.queue === 1 ? "Далі на поле виходиш ти" : `На лавці, черга: ${priv.queue}`}</h2>
        <p className="max-w-[30ch] text-base leading-snug font-bold">Свисни раз за розіграш, і м'яч у повітрі змінить вагу. Хтось дуже зрадіє.</p>
      </div>
      <button
        data-testid="sq-boo"
        disabled={!priv.boo}
        onClick={() => {
          buzz([30, 40, 60]);
          room.send(GameMsg.Action, { t: "boo" });
        }}
        className="sticker font-display shrink-0 bg-sun py-3 text-2xl font-black text-ink active:translate-y-1 disabled:opacity-50"
      >
        {priv.boo ? "Свиснути!" : g.phase === "rally" ? "Уже свиснуто" : "Чекай на подачу"}
      </button>
      <ReactionBar room={room} />
    </div>
  );
}
