import { useEffect, useRef, useState, type PointerEvent } from "react";
import { AnimatePresence, motion } from "framer-motion";
import type { Room } from "@colyseus/sdk";
import { AVATARS, BOARD, CHAPAEV_TWISTS, CHAPAEV_TWIST_FX, GameMsg, type ChapaevPublic, type ChapaevSeat } from "@vechirka/shared";
import { useGamePublic, useCountdown } from "../../lib/useGame";
import type { PlayerView } from "../../lib/types";
import { buzz } from "../../lib/sfx";
import { useWakeLock } from "../../lib/useWakeLock";
import { FinalPlayer } from "../Final";
import { Watch } from "../common";
import type { PlayerGameProps } from "../types";
import { seatColor } from "./Board";

const S = BOARD.size;
const R = BOARD.discR;
const CELL = S / BOARD.cells;
/** Відстань відтягування для повної сили, од. дошки */
const FULL_PULL = 340;
const DEAD_ZONE = 30;
const MIN_POWER = 0.08;

export function ChapaevPlayer({ room, state, players, me }: PlayerGameProps) {
  const g = useGamePublic<ChapaevPublic>(state);
  useWakeLock();
  const myTurn = g?.phase === "aim" && g.turn === me.id;
  // Вібрація: твій хід
  const turnKey = myTurn ? `${g!.shot}-${g!.round?.number}` : "";
  useEffect(() => {
    if (turnKey) buzz([40, 60, 40]);
  }, [turnKey]);

  if (!g) return null;
  if (g.phase === "final") return <FinalPlayer players={players} me={me} room={room} awards={g.awards} />;
  const seat = g.seats.find((s) => s.id === me.id);
  if (g.phase === "intro" || !seat) {
    return <Watch room={room} emoji="⚫" title="Чапаєв!" text="Коли настане твій хід — відтягни шашку на телефоні, як рогатку, і відпусти." />;
  }

  const byId = new Map(players.map((p) => [p.id, p]));
  const color = seatColor(seat);
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <div className="flex items-center gap-3">
        <span className="h-5 w-5 shrink-0 rounded-full border-[3px] border-ink" style={{ background: color }} />
        <span className="flex-1 text-sm font-bold text-cream/80">
          {seat.discs ? `Твої шашки: ${seat.discs}` : "Твої шашки збито 😵"}
        </span>
        {(g.wins[me.id] ?? 0) > 0 && <span className="font-black text-sun">🏆 {g.wins[me.id]}</span>}
      </div>
      <Banner g={g} me={me} byId={byId} seat={seat} />
      <div className="relative flex min-h-0 flex-1 items-start justify-center">
        <PhoneBoard key={`${g.round?.number}`} room={room} g={g} me={me} seat={seat} interactive={myTurn} avatars={new Map(players.map((p) => [p.id, p.avatar]))} />
      </div>
    </div>
  );
}

function Banner({ g, me, byId, seat }: { g: ChapaevPublic; me: PlayerView; byId: Map<string, PlayerView>; seat: ChapaevSeat }) {
  const { seconds } = useCountdown(g.phase === "aim" ? g.timer : null, g.serverNow);
  const turn = byId.get(g.turn ?? "");
  let text = "";
  let cls = "bg-night-2 text-cream";
  if (g.phase === "roundIntro") {
    text = `Раунд ${g.round?.number}! Шашки на місцях`;
    cls = "bg-sun text-ink";
  } else if (g.phase === "twist" && g.twist) {
    const t = CHAPAEV_TWISTS[g.twist.kind];
    text = g.twist.player === me.id ? `${t.emoji} ${t.sneaky ? "Підлянка" : "Фішечка"} для тебе: ${t.title}!` : `${t.emoji} ${t.title}! Б'є ${turn?.name ?? "…"}`;
    cls = t.sneaky ? "bg-buoy text-white" : "bg-grape text-cream";
  } else if (g.phase === "aim" && g.turn === me.id) {
    const t = g.twist ? CHAPAEV_TWISTS[g.twist.kind] : null;
    text = `${t ? `${t.emoji} ${t.title} · ` : "Твій хід! "}${seconds} с`;
    cls = "bg-sun text-ink";
  } else if (g.phase === "aim") text = `Б'є ${turn?.name ?? "…"}`;
  else if (g.phase === "rolling") text = g.last?.by === me.id ? "💨 Летить — дивись на екран!" : "💨 Дивись на екран!";
  else if (g.phase === "result" && g.last) {
    if (g.last.by === me.id) {
      text = g.last.knocked ? `🎯 Влучно! +${g.last.points}` : g.last.lost ? "🙃 Шашка за бортом" : "💨 Мимо";
      cls = g.last.knocked ? "bg-mint text-ink" : "bg-night-3 text-cream";
    } else if (g.last.eliminated.includes(me.id)) {
      text = "☠️ Тебе вибито";
      cls = "bg-buoy text-white";
    } else text = `${byId.get(g.last.by)?.name ?? ""}: ${g.last.knocked ? "збито!" : "мимо"}`;
  } else if (g.phase === "roundEnd") {
    text = g.roundWinner === me.id ? "🏆 Раунд твій!" : g.roundWinner ? `Раунд виграє ${byId.get(g.roundWinner)?.name ?? ""}` : "🤝 Нічия";
    cls = g.roundWinner === me.id ? "bg-sun text-ink" : "bg-night-3 text-cream";
  }
  if (!seat.discs && g.phase === "aim") text = `Ти вибув — вболівай! Б'є ${turn?.name ?? "…"}`;
  return (
    <AnimatePresence mode="wait">
      <motion.div
        key={text.replace(/\d+ с$/, "")}
        initial={{ y: -10, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        exit={{ opacity: 0 }}
        className={`sticker-sm px-4 py-2 text-center font-display text-lg font-black ${cls}`}
        data-testid="banner"
      >
        {text || " "}
      </motion.div>
    </AnimatePresence>
  );
}

interface Drag {
  disc: number;
  x: number;
  y: number;
  power: number;
  dx: number;
  dy: number;
}

/**
 * Дошка на телефоні, повернута так, щоб твої шашки були внизу (крок 90°, щоб дошка лишалась рівною).
 * Торкнись своєї шашки, тягни від цілі й відпусти.
 */
function PhoneBoard({
  room,
  g,
  me,
  seat,
  interactive,
  avatars,
}: {
  room: Room;
  g: ChapaevPublic;
  me: PlayerView;
  seat: ChapaevSeat;
  interactive: boolean;
  avatars: Map<string, number>;
}) {
  const deg = (seat.home * 180) / Math.PI;
  const rot = Math.round((90 - deg) / 90) * 90;
  const group = useRef<SVGGElement>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const lastSent = useRef(0);
  const seatOf = new Map(g.seats.map((s) => [s.id, s]));

  useEffect(() => {
    if (!interactive) setDrag(null);
  }, [interactive]);

  const toBoard = (e: PointerEvent) => {
    const el = group.current!;
    const m = el.getScreenCTM()!.inverse();
    const pt = new DOMPoint(e.clientX, e.clientY).matrixTransform(m);
    return { x: pt.x, y: pt.y };
  };

  const down = (e: PointerEvent<SVGSVGElement>) => {
    if (!interactive) return;
    const p = toBoard(e);
    let best: { id: number; d: number } | null = null;
    for (const d of g.discs) {
      if (!d.alive || d.owner !== me.id) continue;
      const dist = Math.hypot(d.x - p.x, d.y - p.y);
      if (dist < 160 && (!best || dist < best.d)) best = { id: d.id, d: dist };
    }
    if (!best) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    buzz(15);
    setDrag({ disc: best.id, x: p.x, y: p.y, power: 0, dx: 0, dy: -1 });
  };

  const move = (e: PointerEvent<SVGSVGElement>) => {
    if (!drag) return;
    const p = toBoard(e);
    const d = g.discs[drag.disc];
    const vx = d.x - p.x;
    const vy = d.y - p.y;
    const len = Math.hypot(vx, vy);
    const power = Math.min(1, Math.max(0, (len - DEAD_ZONE) / FULL_PULL));
    const next = { ...drag, x: p.x, y: p.y, power, dx: len ? vx / len : 0, dy: len ? vy / len : -1 };
    if (Math.floor(next.power * 10) !== Math.floor(drag.power * 10) && next.power > 0) buzz(5);
    setDrag(next);
    const now = performance.now();
    if (now - lastSent.current > 70 && len > 0) {
      lastSent.current = now;
      room.send(GameMsg.Action, { t: "aim", disc: drag.disc, dx: next.dx, dy: next.dy, power: Math.round(power * 100) / 100 });
    }
  };

  const up = () => {
    if (!drag) return;
    if (drag.power >= MIN_POWER) {
      room.send(GameMsg.Action, { t: "shoot", disc: drag.disc, dx: drag.dx, dy: drag.dy, power: drag.power });
      buzz(40);
    } else {
      room.send(GameMsg.Action, { t: "aim", disc: drag.disc, dx: drag.dx, dy: drag.dy, power: 0 });
    }
    setDrag(null);
  };

  const sel = drag ? g.discs[drag.disc] : null;
  const kind = interactive ? g.twist?.kind : undefined;
  // Куди насправді полетить шашка (з урахуванням підлянок)
  const flip = kind === "mirror" ? -1 : 1;
  const shown = drag ? { dx: drag.dx * flip, dy: drag.dy * flip, power: Math.min(kind === "weak" ? CHAPAEV_TWIST_FX.weak : 1, drag.power) } : null;
  const hint = kind === "mirror" ? "🙃 Тягни ДО цілі!" : kind === "weak" ? "🐌 Сила — до 50%" : "Торкнись своєї шашки й тягни назад";
  const myColor = seatColor(seat);
  return (
    <svg
      viewBox={`-30 -30 ${S + 60} ${S + 60 + 300}`}
      className={`max-h-full w-full touch-none select-none ${interactive ? "" : "opacity-80"}`}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={() => setDrag(null)}
      data-testid="phone-board"
      data-interactive={interactive ? "1" : "0"}
      data-twist={kind ?? ""}
    >
      <g ref={group} transform={`rotate(${rot} ${S / 2} ${S / 2})`}>
        <rect x={-24} y={-24} width={S + 48} height={S + 48} rx={30} fill="#5b3418" stroke="#0d0720" strokeWidth={8} />
        {Array.from({ length: 64 }, (_, i) => {
          const r = Math.floor(i / 8);
          const c = i % 8;
          return <rect key={i} x={c * CELL} y={r * CELL} width={CELL} height={CELL} fill={(r + c) % 2 ? "#a0623a" : "#f3d9a8"} />;
        })}
        {g.discs
          .filter((d) => d.alive)
          .map((d) => {
            const s = seatOf.get(d.owner);
            const mine = d.owner === me.id;
            return (
              <g key={d.id} data-disc={d.id} data-own={mine ? "1" : "0"}>
                {mine && interactive && (
                  <circle cx={d.x} cy={d.y} r={R + 16} fill={myColor} opacity={0.35}>
                    <animate attributeName="r" values={`${R + 8};${R + 22};${R + 8}`} dur="1.2s" repeatCount="indefinite" />
                  </circle>
                )}
                <circle cx={d.x} cy={d.y} r={R} fill={seatColor(s)} stroke="#0d0720" strokeWidth={mine ? 7 : 4} />
                <text x={d.x} y={d.y + 4} fontSize={R} textAnchor="middle" dominantBaseline="middle" transform={`rotate(${-rot} ${d.x} ${d.y})`}>
                  {AVATARS[avatars.get(d.owner) ?? -1]?.emoji ?? ""}
                </text>
              </g>
            );
          })}
        {g.twist?.kind === "ice" && <rect x={0} y={0} width={S} height={S} fill="#aae1ff" opacity={0.38} pointerEvents="none" />}
        {g.twist?.kind === "wind" && g.twist.wind && (
          <g pointerEvents="none" opacity={0.6} transform={`rotate(${(Math.atan2(g.twist.wind.y, g.twist.wind.x) * 180) / Math.PI} ${S / 2} ${S / 2})`}>
            {[-300, 0, 300].map((y) => (
              <g key={y}>
                <line x1={S / 2 - 150} y1={S / 2 + y} x2={S / 2 + 110} y2={S / 2 + y} stroke="#fff8ec" strokeWidth={14} strokeLinecap="round" />
                <polygon points={`${S / 2 + 160},${S / 2 + y} ${S / 2 + 100},${S / 2 + y - 36} ${S / 2 + 100},${S / 2 + y + 36}`} fill="#fff8ec" />
              </g>
            ))}
          </g>
        )}
        {drag && sel && shown && (
          <g pointerEvents="none">
            {/* Гумка рогатки */}
            <line x1={sel.x} y1={sel.y} x2={drag.x} y2={drag.y} stroke="#0d0720" strokeWidth={10} strokeLinecap="round" opacity={0.6} />
            {/* Куди полетить */}
            {shown.power > 0 && (
              <line
                x1={sel.x + shown.dx * (R + 6)}
                y1={sel.y + shown.dy * (R + 6)}
                x2={sel.x + shown.dx * (R + 60 + shown.power * 420)}
                y2={sel.y + shown.dy * (R + 60 + shown.power * 420)}
                stroke={shown.power > 0.8 ? "#ff4d4f" : shown.power > 0.5 ? "#ffc53d" : "#73d13d"}
                strokeWidth={14}
                strokeDasharray="26 16"
                strokeLinecap="round"
              />
            )}
          </g>
        )}
      </g>
      {/* Підказка — не обертаємо */}
      <text x={S / 2} y={S + 120} textAnchor="middle" fontSize={46} fontWeight={900} fill="#fff8ec" opacity={0.75} pointerEvents="none">
        {interactive ? (drag && shown ? `Сила ${Math.round(shown.power * 100)}% · відпусти!` : hint) : ""}
      </text>
    </svg>
  );
}
