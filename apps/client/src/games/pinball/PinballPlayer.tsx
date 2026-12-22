import { useEffect, useRef, useState, type PointerEvent } from "react";
import { motion } from "framer-motion";
import type { Room } from "@colyseus/sdk";
import {
  GameMsg,
  PB_COLORS,
  PB_COOP_BALLS,
  PB_GHOST,
  PB_LIVES,
  PB_MISSIONS, PB_MODES,
  PB_NUDGE,
  PB_POWERS,
  type PbMode,
  type PbPrivate,
  type PbPublic,
} from "@vechirka/shared";
import { useGamePublic } from "../../lib/useGame";
import { buzz } from "../../lib/sfx";
import { useWakeLock } from "../../lib/useWakeLock";
import { FinalPlayer } from "../Final";
import { Watch } from "../common";
import type { PlayerGameProps } from "../types";

const SECTOR_NAMES = ["червоний", "синій", "зелений", "жовтий"];
const POSITION = (i: number, n: number) => (n === 2 ? ["лівий", "правий"][i] : `${i + 1}-й зліва`);

export function PinballPlayer({ room, state, players, me, priv }: PlayerGameProps<PbPrivate>) {
  const g = useGamePublic<PbPublic>(state);
  if (!g) return null;
  if (g.phase === "final") return <FinalPlayer players={players} me={me} room={room} awards={g.awards} />;
  if (!priv) return <Watch room={room} emoji="👀" title="Дивись на екран" text="Поле на чотирьох максимум — наступна гра твоя!" />;
  const color = PB_COLORS[priv.sector];
  const where = `Твій сектор — ${SECTOR_NAMES[priv.sector]}, ${POSITION(priv.sector, g.sectors.length)}`;

  if (g.phase === "intro" || g.phase === "vote") return <VoteScreen room={room} g={g} priv={priv} where={where} color={color} />;

  if (g.phase === "over") {
    const won = g.result?.winner === me.id;
    return (
      <Watch
        room={room}
        emoji={g.mode === "coop" ? "🤝" : won ? "🏆" : "🕹️"}
        title={g.mode === "coop" ? `Команда: ${g.team.toLocaleString("uk")}` : won ? "Перемога!" : "Гру завершено"}
        text={g.mode === "versus" ? `Твої очки: ${(g.points[me.id] ?? 0).toLocaleString("uk")}` : "Кожен отримує командні бали"}
      />
    );
  }

  if (priv.out) return <Watch room={room} emoji={PB_GHOST.emoji} title="Життя скінчились" text={`Тепер у твоєму секторі грає ${PB_GHOST.name}: кульки не застрягнуть, але й очок нікому не дасть. Вболівай і дивись на екран!`} />;

  return <Flippers room={room} g={g} priv={priv} where={where} color={color} meId={me.id} />;
}

function VoteScreen({ room, g, priv, where, color }: { room: Room; g: PbPublic; priv: PbPrivate; where: string; color: string }) {
  const vote = (m: PbMode) => {
    buzz(15);
    room.send(GameMsg.Action, { t: "vote", mode: m });
  };
  return (
    <div className="flex flex-1 flex-col gap-4">
      <div className="sticker-sm flex items-center gap-3 bg-night-2 px-3 py-2">
        <span className="h-6 w-6 shrink-0 rounded-full border-[3px] border-ink" style={{ background: color }} />
        <span className="font-bold">{where}</span>
      </div>
      <div className="font-display text-outline text-center text-3xl font-black">Як граємо?</div>
      <div className="flex flex-col gap-3">
        {(Object.keys(PB_MODES) as PbMode[]).map((m) => (
          <button
            key={m}
            onClick={() => vote(m)}
            className={`sticker flex items-center gap-3 px-4 py-4 text-left transition ${priv.vote === m ? "bg-sun text-ink" : "bg-night-2"}`}
          >
            <span className="text-5xl">{PB_MODES[m].emoji}</span>
            <span>
              <span className="font-display block text-2xl font-black">
                {PB_MODES[m].title} {priv.vote === m && "✔"}
              </span>
              <span className="text-sm font-bold opacity-80">{PB_MODES[m].text}</span>
            </span>
          </button>
        ))}
      </div>
      {g.phase === "intro" && <p className="text-center text-sm font-bold text-cream/60">Голосування вже відкрите — можна обрати заздалегідь.</p>}
    </div>
  );
}

function Flippers({ room, g, priv, where, color, meId }: { room: Room; g: PbPublic; priv: PbPrivate; where: string; color: string; meId: string }) {
  useWakeLock();
  // Вібрація: кулька пропала в моєму секторі
  const last = g.notes[g.notes.length - 1];
  const seen = useRef(last?.id ?? 0);
  useEffect(() => {
    if (!last || last.id <= seen.current) return;
    seen.current = last.id;
    if (last.kind === "drain" && last.who === meId) buzz([200, 80, 200]);
    if (last.kind === "multiball" || last.kind === "bank" || last.kind === "wall" || last.kind === "missionDone" || last.kind === "frenzy") buzz([30, 40, 30]);
    if (last.kind === "power") buzz(last.who === meId ? [40, 30, 40, 30, 80] : 30);
    if (last.kind === "tilt" && last.who === meId) buzz([300, 100, 300]);
  }, [last, meId]);
  const now = useServerNow(g);
  const mine = (g.effects ?? []).filter((e) => e.until > now && (e.sector === null || e.sector === priv.sector) && e.kind !== "swap");
  const swapped = (g.effects ?? []).some((e) => e.kind === "swap" && e.until > now && e.sector !== null && e.sector !== priv.sector);
  const tilt = priv.tiltUntil > now;

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 select-none">
      <div className="flex items-center gap-3">
        <span className="h-6 w-6 shrink-0 rounded-full border-[3px] border-ink" style={{ background: color }} />
        <span className="flex-1 text-sm font-bold text-cream/80">{where}</span>
        {g.mode === "versus" ? (
          <span className="text-lg">
            {"❤️".repeat(priv.lives)}
            {"🖤".repeat(Math.max(0, PB_LIVES - priv.lives))}
          </span>
        ) : (
          <span className="font-display text-lg font-black">
            ×{g.mult} · {"⚪".repeat(Math.max(0, g.balls))}
            {"·".repeat(Math.max(0, PB_COOP_BALLS - g.balls))}
          </span>
        )}
      </div>
      {g.mode === "versus" ? (
        <div className="text-center font-display text-2xl font-black text-sun">{(g.points[meId] ?? 0).toLocaleString("uk")} очок</div>
      ) : (
        <div className="text-center font-display text-2xl font-black text-sun">Команда: {g.team.toLocaleString("uk")}</div>
      )}
      {g.mission && g.live && (
        <div className="sticker-sm bg-grape px-3 py-1.5 text-center font-black text-cream" data-testid="pb-mission">
          🎯 {PB_MISSIONS[g.mission.kind].title}: {g.mission.progress[g.mode === "coop" ? "team" : meId] ?? 0}/{g.mission.goal} · {Math.max(0, Math.ceil((g.mission.until - now) / 1000))} с
        </div>
      )}
      {!g.live && <div className="sticker bg-cream px-4 py-2 text-center font-display text-xl font-black text-ink">Приготуйся… кулька вже летить!</div>}
      {mine.length > 0 && (
        <div className="flex flex-wrap justify-center gap-2">
          {mine.map((e) => (
            <span key={`${e.kind}-${e.sector}`} className="sticker-sm bg-mint px-2 py-1 text-sm font-black text-ink">
              {PB_POWERS[e.kind].emoji} {PB_POWERS[e.kind].title} {Math.ceil((e.until - now) / 1000)}с
            </span>
          ))}
        </div>
      )}
      {swapped && (
        <motion.div animate={{ rotate: [-2, 2, -2] }} transition={{ repeat: Infinity, duration: 0.4 }} className="sticker bg-grape px-4 py-2 text-center font-display text-xl font-black text-white">
          🙃 Кнопки переплутані! Ліва керує правим
        </motion.div>
      )}
      {tilt && <div className="sticker bg-buoy px-4 py-2 text-center font-display text-2xl font-black text-white">⚠️ TILT! Фліпери заблоковано</div>}
      <div className="grid min-h-0 flex-1 grid-cols-2 gap-3">
        <FlipButton room={room} side="l" color={color} />
        <FlipButton room={room} side="r" color={color} />
      </div>
      <NudgeButton room={room} priv={priv} now={now} disabled={!g.live || tilt} />
      <p className="text-center text-xs font-bold text-cream/50">Тримай кнопку — фліпер лишається піднятим</p>
    </div>
  );
}

function useServerNow(g: PbPublic) {
  const [, tick] = useState(0);
  const offset = useRef(0);
  useEffect(() => {
    offset.current = g.serverNow - Date.now();
  }, [g.serverNow]);
  useEffect(() => {
    const id = setInterval(() => tick((n) => n + 1), 200);
    return () => clearInterval(id);
  }, []);
  return Date.now() + offset.current;
}

/** Трусонути стіл: підкидає кульки у своєму секторі. Натиснув до кінця перезарядки — TILT */
function NudgeButton({ room, priv, now, disabled }: { room: Room; priv: PbPrivate; now: number; disabled: boolean }) {
  const wait = Math.max(0, priv.nudgeAt - now);
  const ready = wait === 0;
  const fill = ready ? 1 : 1 - wait / PB_NUDGE.cooldown;
  return (
    <button
      data-testid="nudge"
      disabled={disabled}
      onClick={() => {
        buzz(ready ? [60, 30, 60] : 20);
        room.send(GameMsg.Action, { t: "nudge" });
      }}
      className={`sticker relative overflow-hidden px-4 py-3 font-display text-2xl font-black transition ${ready ? "bg-sun text-ink" : "bg-night-2 text-cream/70"} disabled:opacity-40`}
    >
      {!ready && <span className="absolute inset-y-0 left-0 bg-sun/25" style={{ width: `${Math.max(0, Math.min(1, fill)) * 100}%` }} />}
      <span className="relative">{ready ? "🫨 Трусонути стіл!" : <span className="text-lg">⏳ Трусонути через {Math.ceil(wait / 1000)} с</span>}</span>
    </button>
  );
}

function FlipButton({ room, side, color }: { room: Room; side: "l" | "r"; color: string }) {
  const [down, setDown] = useState(false);
  const pointers = useRef(new Set<number>());
  const send = (on: boolean) => room.send(GameMsg.Action, { t: "flip", side, on });
  useEffect(() => () => send(false), []); // eslint-disable-line react-hooks/exhaustive-deps
  const press = (e: PointerEvent<HTMLButtonElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    pointers.current.add(e.pointerId);
    if (!down) {
      setDown(true);
      send(true);
      buzz(10);
    }
  };
  const release = (e: PointerEvent<HTMLButtonElement>) => {
    pointers.current.delete(e.pointerId);
    if (pointers.current.size === 0) {
      setDown(false);
      send(false);
    }
  };
  return (
    <motion.button
      data-testid={`flip-${side}`}
      onPointerDown={press}
      onPointerUp={release}
      onPointerCancel={release}
      onContextMenu={(e) => e.preventDefault()}
      animate={{ scale: down ? 0.96 : 1, y: down ? 4 : 0 }}
      transition={{ duration: 0.05 }}
      className="sticker flex touch-none flex-col items-center justify-center gap-2 font-display text-3xl font-black text-ink"
      style={{ background: down ? "#fff8ec" : color }}
    >
      <span className="text-6xl">{side === "l" ? "◀" : "▶"}</span>
      {side === "l" ? "Лівий" : "Правий"}
    </motion.button>
  );
}
