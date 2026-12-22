import { useEffect, useRef, useState, type PointerEvent } from "react";
import { motion } from "framer-motion";
import type { Room } from "@colyseus/sdk";
import {
  GameMsg,
  PB_BOSSES,
  PB_COLORS,
  PB_COLOR_NAMES,
  PB_ITEMS,
  PB_NUDGE,
  PB_RULES,
  PINBALL,
  pbButtons,
  pbTable,
  pbWhere,
  pbWorld,
  type PbItem,
  type PbPrivate,
  type PbPublic,
} from "@vechirka/shared";
import { useGamePublic } from "../../lib/useGame";
import { buzz } from "../../lib/sfx";
import { useWakeLock } from "../../lib/useWakeLock";
import { FinalPlayer } from "../Final";
import { Watch } from "../common";
import type { PlayerGameProps } from "../types";

export function PinballPlayer({ room, state, players, me, priv }: PlayerGameProps<PbPrivate>) {
  const g = useGamePublic<PbPublic>(state);
  useWakeLock();
  if (!g?.round) return null;
  if (g.phase === "final") return <FinalPlayer players={players} me={me} room={room} awards={g.awards} />;
  if (!priv || priv.seat < 0) return <Watch room={room} emoji="👀" title="Дивись на екран" text="За столом вісім місць, і всі зайняті. Наступна гра — твоя!" />;
  if (g.phase === "intro" || g.phase === "roundIntro") return <Place g={g} priv={priv} />;
  if (g.phase === "roundEnd") return <Result room={room} g={g} meId={me.id} />;
  return <Pult room={room} g={g} priv={priv} meId={me.id} />;
}

/** Де моя луза: малюнок столу, кольорове — моє */
function MiniTable({ n, seat, size }: { n: number; seat: number; size: string }) {
  const t = pbTable(n);
  const poly = t.sides.map((s) => s.b.join(",")).join(" ");
  return (
    <svg viewBox={`60 20 ${PINBALL.w - 120} ${PINBALL.h - 40}`} className={size} role="img" aria-label={`Твоє місце ${pbWhere(t.sides[t.seats[seat]])}`}>
      <polygon points={poly} fill="var(--color-night-3)" stroke="var(--color-ink)" strokeWidth={26} strokeLinejoin="round" />
      {t.seats.map((k, i) => {
        const s = t.sides[k];
        const mine = i === seat;
        return <polygon key={i} points={[s.a, s.b, mine ? t.c : pbWorld(s, 0, -s.depth * 0.18)].map((p) => p.join(",")).join(" ")} fill={PB_COLORS[i]} opacity={mine ? 1 : 0.4} />;
      })}
      <circle cx={t.c[0]} cy={t.c[1]} r={26} fill="var(--color-cream)" stroke="var(--color-ink)" strokeWidth={10} />
    </svg>
  );
}

function Place({ g, priv }: { g: PbPublic; priv: PbPrivate }) {
  const t = pbTable(g.seats.length);
  const s = t.sides[t.seats[priv.seat]];
  const r = g.round!;
  return (
    <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-4 text-center" data-testid="pb-place" data-seat={priv.seat}>
      <MiniTable n={g.seats.length} seat={priv.seat} size="w-full max-w-[320px]" />
      <div>
        <div className="font-display text-3xl leading-tight font-black">Твоя луза {pbWhere(s)}</div>
        <div className="text-lg font-bold text-cream/75">Колір — {PB_COLOR_NAMES[priv.seat]}</div>
      </div>
      {g.phase === "roundIntro" ? (
        <div className="sticker w-full max-w-sm bg-sun px-4 py-3 text-ink">
          <div className="font-display text-2xl leading-tight font-black">
            {PB_RULES[r.rule].emoji} {r.rule === "boss" ? PB_BOSSES[r.boss].name : PB_RULES[r.rule].title}
          </div>
          <div className="text-base leading-snug font-bold">{PB_RULES[r.rule].text}</div>
        </div>
      ) : (
        <p className="max-w-sm text-lg font-bold text-cream/80">Дві великі кнопки — два фліпери. Стрілки на кнопках такі самі, як на столі.</p>
      )}
    </div>
  );
}

function Result({ room, g, meId }: { room: Room; g: PbPublic; meId: string }) {
  const row = g.result?.rows.find((r) => r.id === meId);
  if (!row) return null;
  if (g.mode === "coop")
    return <Watch room={room} emoji={g.result!.won ? "🎉" : "💔"} title={g.result!.won ? "Боса здолано!" : "Бос сильніший"} text={row.points ? `Кожному +${row.points}` : "Цього разу без балів"} />;
  return <Watch room={room} emoji={row.place === 1 ? "🏆" : row.place <= 3 ? "👏" : "🕹️"} title={row.place === 1 ? "Раунд твій!" : `${row.place}-е місце`} text={`+${row.points} балів`} />;
}

function Pult({ room, g, priv, meId }: { room: Room; g: PbPublic; priv: PbPrivate; meId: string }) {
  const now = useServerNow(g);
  const t = pbTable(g.seats.length);
  const { axis, first } = pbButtons(t.sides[t.seats[priv.seat]]);
  const second = first === "l" ? "r" : "l";
  const color = PB_COLORS[priv.seat];
  // Вібрація: удар, пропущена, забита
  const seen = useRef(priv);
  useEffect(() => {
    const p = seen.current;
    seen.current = priv;
    if (priv.missed > p.missed) buzz([180, 60, 180]);
    else if (priv.scored > p.scored) buzz([30, 40, 30, 40, 90]);
    else if (priv.item && priv.item !== p.item) buzz([40, 30, 40]);
    else if (priv.touches > p.touches) buzz(22);
  }, [priv]);
  const on = (k: "freeze" | "swap" | "sniper") => (priv.effects[k] ?? 0) > now;
  const tilt = priv.tiltUntil > now;
  const score = g.scores[meId] ?? 0;
  const place = 1 + Object.values(g.scores).filter((s) => s > score).length;
  const status = tilt
    ? "TILT! Фліпери заблоковано"
    : on("freeze")
      ? "🧊 Фліпери замерзли!"
      : on("swap")
        ? "🙃 Кнопки навпаки!"
        : on("sniper")
          ? "🎯 Удар полетить точно в ціль"
          : "";
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 select-none" data-testid="pb-pult" data-seat={priv.seat}>
      <div className="flex items-center gap-3">
        <MiniTable n={g.seats.length} seat={priv.seat} size="w-20 shrink-0" />
        <div className="min-w-0 flex-1 leading-tight">
          <div className="truncate font-display text-xl font-black">{g.round!.rule === "boss" ? PB_BOSSES[g.round!.boss].name : PB_RULES[g.round!.rule].title}</div>
          <div className="text-sm font-bold text-cream/70">{g.hearts ? `Спільних сердець: ${g.hearts.left}` : `${place}-е місце`}</div>
        </div>
        <div className="font-display text-4xl font-black tabular-nums" data-testid="pb-score">
          {String(score).replace("-", "−").replace(".", ",")}
          {g.round!.rule === "paint" && <span className="text-2xl">%</span>}
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <ItemButton room={room} priv={priv} />
        <NudgeButton room={room} priv={priv} now={now} disabled={tilt} />
      </div>
      <div className={`grid h-9 place-items-center rounded-lg text-center font-display text-lg font-black ${status ? (on("sniper") && !tilt ? "bg-sun text-ink" : "bg-buoy text-white") : "text-cream/50"}`}>
        {status || <span className="text-sm font-bold">Бий, коли кулька на фліпері</span>}
      </div>
      <div className={`grid min-h-0 flex-1 gap-3 ${axis === "x" ? "grid-cols-2" : "grid-rows-2"}`}>
        <FlipButton room={room} side={first} at={axis === "x" ? "left" : "up"} color={color} dead={tilt || on("freeze")} />
        <FlipButton room={room} side={second} at={axis === "x" ? "right" : "down"} color={color} dead={tilt || on("freeze")} />
      </div>
    </div>
  );
}

function useServerNow(g: PbPublic) {
  const [, tick] = useState(0);
  const offset = useRef(g.serverNow - Date.now());
  useEffect(() => {
    offset.current = g.serverNow - Date.now();
  }, [g.serverNow]);
  useEffect(() => {
    const id = setInterval(() => tick((n) => n + 1), 200);
    return () => clearInterval(id);
  }, []);
  return Date.now() + offset.current;
}

/** Що станеться, коли натиснеш: двома-трьома словами */
const SHORT: Record<PbItem, string> = {
  shield: "зачинити лузу",
  triple: "три кульки замість однієї",
  fire: "твої кульки ×2",
  freeze: "заморозити лідера",
  swap: "усім кнопки навпаки",
  sniper: "удар точно в ціль",
  big: "майже без щілини",
  blast: "здути кульки геть",
};

function ItemButton({ room, priv }: { room: Room; priv: PbPrivate }) {
  const item = priv.item ? PB_ITEMS[priv.item] : null;
  return (
    <button
      data-testid="pb-item"
      disabled={!item}
      onPointerDown={() => {
        if (!item) return;
        buzz([20, 30, 60]);
        room.send(GameMsg.Action, { t: "use" });
      }}
      className={`sticker flex h-[80px] touch-none items-center gap-2 px-2.5 text-left ${item ? "bg-sun text-ink" : "bg-night-2 text-cream/50"}`}
    >
      <span className="text-3xl">{item?.emoji ?? "🎁"}</span>
      <span className="min-w-0 leading-tight">
        <span className="block text-sm leading-tight font-black">{item ? item.title : "Фішки нема"}</span>
        <span className="block text-[11px] leading-tight font-bold">{item ? SHORT[priv.item!] : "зачепи кулькою"}</span>
      </span>
    </button>
  );
}

/** Штовхнути стіл: відкидає кульки від своєї лузи. До кінця перезарядки — TILT */
function NudgeButton({ room, priv, now, disabled }: { room: Room; priv: PbPrivate; now: number; disabled: boolean }) {
  const wait = Math.max(0, priv.nudgeAt - now);
  const ready = wait === 0;
  return (
    <button
      data-testid="nudge"
      disabled={disabled}
      onPointerDown={() => {
        if (disabled) return;
        buzz(ready ? [60, 30, 60] : 20);
        room.send(GameMsg.Action, { t: "nudge" });
      }}
      className={`sticker relative h-[80px] touch-none overflow-hidden px-3 font-display font-black ${ready ? "bg-cream text-ink" : "bg-night-2 text-cream/70"} disabled:opacity-40`}
    >
      {!ready && <span className="absolute inset-y-0 left-0 bg-cream/20" style={{ width: `${Math.max(0, 1 - wait / PB_NUDGE.cooldown) * 100}%` }} />}
      <span className="relative text-lg leading-tight">{ready ? "Штовхнути стіл" : `Зачекай ${Math.ceil(wait / 1000)} с`}</span>
    </button>
  );
}

const TURN = { left: 180, right: 0, up: -90, down: 90 };
const NAME = { left: "Лівий фліпер", right: "Правий фліпер", up: "Верхній фліпер", down: "Нижній фліпер" };

function FlipButton({ room, side, at, color, dead }: { room: Room; side: "l" | "r"; at: keyof typeof TURN; color: string; dead: boolean }) {
  const [down, setDown] = useState(false);
  const pointers = useRef(new Set<number>());
  const send = (on: boolean) => room.send(GameMsg.Action, { t: "flip", side, on });
  useEffect(() => () => send(false), []); // eslint-disable-line react-hooks/exhaustive-deps
  const press = (e: PointerEvent<HTMLButtonElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    pointers.current.add(e.pointerId);
    if (down) return;
    setDown(true);
    send(true);
    buzz(8);
  };
  const release = (e: PointerEvent<HTMLButtonElement>) => {
    pointers.current.delete(e.pointerId);
    if (pointers.current.size) return;
    setDown(false);
    send(false);
  };
  return (
    <motion.button
      data-testid={`flip-${side}`}
      aria-label={NAME[at]}
      onPointerDown={press}
      onPointerUp={release}
      onPointerCancel={release}
      onContextMenu={(e) => e.preventDefault()}
      animate={{ y: down ? 5 : 0 }}
      transition={{ duration: 0.04 }}
      className={`sticker grid min-h-0 touch-none place-items-center ${dead ? "opacity-50 grayscale" : ""}`}
      style={{ background: down ? "#fff" : color }}
    >
      <svg viewBox="-50 -50 100 100" className="h-24 max-h-[70%] w-24" aria-hidden>
        <path d="M34 0L-22 -34V34Z" transform={`rotate(${TURN[at]})`} fill={down ? color : "#fff"} stroke="#15121c" strokeWidth={7} strokeLinejoin="round" />
      </svg>
    </motion.button>
  );
}
