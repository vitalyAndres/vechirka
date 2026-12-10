import { useEffect, useRef } from "react";
import { motion } from "framer-motion";
import {
  GameMsg,
  SH_WAND_BY_ID,
  applyWand,
  curseCount,
  formLabel,
  sameForm,
  totalCurses,
  wandTargets,
  type ShAction,
  type ShPublic,
  type ShWand,
} from "@vechirka/shared";
import type { Room } from "@colyseus/sdk";
import { useCountdown, useGamePublic } from "../../lib/useGame";
import type { PlayerView } from "../../lib/types";
import { buzz } from "../../lib/sfx";
import { FinalPlayer } from "../Final";
import { Watch } from "../common";
import type { PlayerGameProps } from "../types";
import { Creature } from "./Creature";

const curses = (n: number) => (n % 10 >= 1 && n % 10 <= 4 && (n % 100 < 11 || n % 100 > 14) ? "закляття" : "заклять");
const send = (room: Room, a: ShAction) => room.send(GameMsg.Action, a);

export function ShproterPlayer({ room, state, players, me }: PlayerGameProps) {
  const g = useGamePublic<ShPublic>(state);
  useBuzz(g, me.id);
  if (!g) return null;
  if (g.phase === "final") return <FinalPlayer players={players} me={me} room={room} awards={g.awards} />;
  const myForm = g.forms[me.id];
  const wand = SH_WAND_BY_ID[g.wands[me.id]];
  if (!myForm) return <Watch room={room} emoji="🧙" title="Гарі Шпротер" text="Ця гра почалася без тебе — дивись на екран і підказуй!" />;
  if (g.phase === "intro")
    return (
      <Watch room={room} emoji="🪄" title="Гарі Шпротер" text="Усіх зачаровано! Скоро отримаєш чарівну паличку.">
        <Creature avatar={me.avatar} form={myForm} size={90} />
      </Watch>
    );
  if (g.phase === "lesson") return <Learn g={g} me={me} wand={wand} />;
  if (g.phase === "cleared")
    return <Watch room={room} emoji="🎉" title="Усіх розчакловано!" text={`+${g.result?.bonus ?? 0} балів кожному`} />;
  if (g.phase === "failed") return <Watch room={room} emoji="⌛" title="Час вийшов" text="Наступний урок буде кращим. Мабуть." />;
  if (g.phase === "cast") return <Cast room={room} g={g} me={me} players={players} wand={wand} />;
  return null;
}

/** Вібрація, коли телефон перетворили */
function useBuzz(g: ShPublic | null, id: string) {
  const last = useRef(0);
  useEffect(() => {
    const ev = g?.events.at(-1);
    if (!ev || ev.n === last.current) return;
    last.current = ev.n;
    if (ev.changed.includes(id)) buzz([40, 30, 80]);
  }, [g, id]);
}

function WandCard({ wand, compact }: { wand: ShWand; compact?: boolean }) {
  return (
    <motion.div
      initial={{ rotate: -8, scale: 0.8 }}
      animate={{ rotate: -1.5, scale: 1 }}
      transition={{ type: "spring", damping: 10 }}
      className={`sticker text-ink ${compact ? "flex items-center gap-3 px-3 py-2" : "flex flex-col items-center gap-1 p-4 text-center"}`}
      style={{ background: "linear-gradient(135deg, #ffe7a3, #c4a3ff)" }}
    >
      <div className={compact ? "text-4xl" : "text-6xl"}>{wand.emoji}</div>
      <div className={compact ? "min-w-0" : ""}>
        <div className={`font-display font-black ${compact ? "text-xl leading-tight" : "text-3xl"}`}>🪄 {wand.name}</div>
        <div className={`font-bold ${compact ? "text-sm" : "text-lg"}`}>{wand.desc}</div>
        {!compact && <div className="mt-1 text-base italic opacity-75">{wand.joke}</div>}
      </div>
    </motion.div>
  );
}

function Learn({ g, me, wand }: { g: ShPublic; me: PlayerView; wand?: ShWand }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
      <div className="font-display text-outline text-2xl font-black text-sun">{g.lessonTitle}</div>
      <div className="font-bold text-cream/70">Твоя паличка на цей урок:</div>
      {wand && <WandCard wand={wand} />}
      <div className="flex items-center gap-2">
        <Creature avatar={me.avatar} form={g.forms[me.id]} size={64} />
        <div className="text-left text-sm font-bold text-cream/70">
          Ти зараз:
          <br />
          <span className="text-cream">{formLabel(g.forms[me.id])}</span>
        </div>
      </div>
      <p className="text-sm text-cream/60">Подивись на ТВ, у кого які палички, і домовляйтеся вголос!</p>
    </div>
  );
}

function Cast({ room, g, me, players, wand }: { room: Room; g: ShPublic; me: PlayerView; players: PlayerView[]; wand?: ShWand }) {
  const { seconds } = useCountdown(g.timer, g.serverNow);
  const done = g.acted.includes(me.id);
  const last = g.events.at(-1);
  const ids = players.filter((p) => g.forms[p.id]).map((p) => p.id);

  if (done || !wand) {
    const passed = g.passed.includes(me.id);
    return (
      <Watch room={room} emoji={passed ? "💤" : "✨"} title={passed ? "Раунд пропущено" : "Чари випущено!"} text={`Раунд ${g.round} з ${g.rounds}. Чекаємо на інших…`}>
        <Creature avatar={me.avatar} form={g.forms[me.id]} size={80} />
        {last && <p className="sticker-sm bg-night-2 px-3 py-2 text-sm font-bold">{last.text}</p>}
      </Watch>
    );
  }

  const total = totalCurses(g.forms);
  const targets = wandTargets(wand, me.id, ids);
  const options = targets.length ? targets : [null];
  const hint = g.hint?.caster === me.id ? g.hint : null;

  return (
    <div className="flex flex-1 flex-col gap-3">
      <div className="flex items-center justify-between text-sm font-bold text-cream/70">
        <span>
          Раунд {g.round} з {g.rounds} · заклять: {total}
        </span>
        <span className={seconds <= 10 ? "text-buoy" : ""}>⏱ {seconds} с</span>
      </div>
      <WandCard wand={wand} compact />
      <div className="font-display text-xl font-black">{targets.length ? "На кого чаклуємо?" : "Махнути паличкою?"}</div>
      <div className="flex flex-col gap-2">
        {options.map((target) => {
          const p = target ? players.find((x) => x.id === target) : null;
          const after = wand.effect.k === "undo" ? null : applyWand(g.forms, wand, me.id, target, g.firstId);
          const gain = after ? total - totalCurses(after) : 0;
          const changes = after ? ids.filter((id) => !sameForm(g.forms[id], after[id])) : [];
          const shown = target ?? me.id;
          const recommended = hint && hint.target === target;
          let label: string;
          let tone: string;
          if (wand.effect.k === "undo") {
            label = g.canUndo ? "⏪ Скасує останні чари" : "Нічого скасовувати";
            tone = g.canUndo ? "bg-sky" : "bg-night-3 text-cream/60";
          } else if (!changes.length) {
            label = "💨 Пшик — не подіє";
            tone = "bg-night-3 text-cream/60";
          } else if (gain > 0) {
            label = `✨ мінус ${gain} ${curses(gain)}`;
            tone = "bg-mint";
          } else if (gain < 0) {
            label = `😈 плюс ${-gain} ${curses(-gain)}`;
            tone = "bg-pink";
          } else {
            label = "🔄 закляття переїдуть";
            tone = "bg-sky";
          }
          return (
            <button
              key={target ?? "none"}
              data-testid="sh-target"
              data-gain={gain}
              data-target={target ?? ""}
              className={`sticker flex items-center gap-3 px-3 py-2 text-left text-ink transition active:scale-95 ${tone} ${recommended ? "ring-4 ring-[#c4a3ff]" : ""}`}
              onClick={() => {
                buzz(30);
                send(room, { t: "cast", target });
              }}
            >
              <div className="-my-2 shrink-0">
                <Creature avatar={players.find((x) => x.id === shown)?.avatar ?? me.avatar} form={(after ?? g.forms)[shown]} size={44} still />
              </div>
              <div className="min-w-0 flex-1">
                <div className="font-display truncate text-lg font-black">
                  {p ? (p.id === me.id ? `${p.name} (це ти)` : p.name) : "Усі гравці"}
                  {p && p.id === g.firstId && " №1"}
                </div>
                <div className="text-sm font-bold">
                  {label}
                  {recommended && " · 🔮 куля радить!"}
                </div>
              </div>
              {target && <div className="text-xs font-bold opacity-60">{curseCount(g.forms[target])}→{after ? curseCount(after[target]) : "?"}</div>}
            </button>
          );
        })}
      </div>
      <button data-testid="sh-pass" className="btn-secondary mt-auto" onClick={() => send(room, { t: "pass" })}>
        💤 Пропустити раунд
      </button>
    </div>
  );
}
