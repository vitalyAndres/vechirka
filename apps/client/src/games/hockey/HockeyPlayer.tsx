import { useEffect, useRef, useState, type PointerEvent } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { GameMsg, RINK, type HockeyPrivate, type HockeyPublic, type HockeySide } from "@vechirka/shared";
import type { Room } from "@colyseus/sdk";
import { useGamePublic } from "../../lib/useGame";
import type { PlayerView } from "../../lib/types";
import { buzz } from "../../lib/sfx";
import { FinalPlayer } from "../Final";
import { Watch } from "../common";
import type { PlayerGameProps } from "../types";
import { SIDE_COLOR, SIDE_NAME } from "./Rink";
import { tiltBlocker, useTilt, type TiltStatus } from "./useTilt";

type Mode = "touch" | "tilt";
const MODE_KEY = "vk.hockey.mode";

export function HockeyPlayer({ room, state, players, me, priv }: PlayerGameProps<HockeyPrivate>) {
  const g = useGamePublic<HockeyPublic>(state);
  const [mode, setModeState] = useState<Mode>(() => (localStorage.getItem(MODE_KEY) === "tilt" ? "tilt" : "touch"));
  const tilt = useTilt();
  const setMode = (m: Mode) => {
    localStorage.setItem(MODE_KEY, m);
    setModeState(m);
    if (m === "tilt") void tilt.enable();
    else tilt.disable();
  };
  // Режим нахилу з минулого разу: увімкнеться після першого дотику (вимога iOS)
  const wantsTilt = mode === "tilt" && tilt.status === "off";

  if (!g) return null;
  if (g.phase === "final") return <FinalPlayer players={players} me={me} room={room} awards={g.awards} />;

  const byId = new Map(players.map((p) => [p.id, p]));
  // Приватний стан може прийти раніше за публічний — без матчу показуємо очікування
  const side = g.match ? (priv?.side ?? null) : null;

  if (!side) {
    const m = g.match;
    const vs = m ? `${byId.get(m.left)?.name ?? "?"} проти ${byId.get(m.right)?.name ?? "?"}` : undefined;
    return (
      <Watch
        room={room}
        emoji={g.phase === "intro" ? "🏒" : priv?.queuePos === 1 ? "🔥" : "👀"}
        title={g.phase === "intro" ? "Аерохокей!" : priv?.queuePos === 1 ? "Наступний виклик — твій!" : priv?.queuePos ? `Твоє місце в черзі: ${priv.queuePos}` : "Дивись на екран"}
        text={g.phase === "intro" ? "Обери, як керуватимеш битою:" : vs}
      >
        <ModePicker mode={mode} setMode={setMode} status={tilt.status} />
      </Watch>
    );
  }

  return (
    <Controller
      room={room}
      g={g}
      me={me}
      side={side}
      hits={priv?.hits ?? 0}
      mode={mode}
      setMode={setMode}
      tilt={tilt}
      wantsTilt={wantsTilt}
      opponent={byId.get(side === "left" ? g.match!.right : g.match!.left)}
    />
  );
}

const TILT_TEXT: Partial<Record<TiltStatus, string>> = {
  insecure: "Нахил працює лише через захищене з'єднання (https). Зараз гра відкрита по http — керуй пальцем.",
  nosensor: "Цей пристрій не передає нахил. Керуй пальцем.",
  denied: "Доступ до датчика руху заборонено. Дозволь його в налаштуваннях браузера або керуй пальцем.",
};

function ModePicker({ mode, setMode, status }: { mode: Mode; setMode: (m: Mode) => void; status: TiltStatus }) {
  const blocked = tiltBlocker();
  const problem = TILT_TEXT[status] ?? (blocked ? TILT_TEXT[blocked] : undefined);
  return (
    <div className="flex w-full flex-col gap-2">
      <div className="grid grid-cols-2 gap-2">
        {(
          [
            ["touch", "👆", "Палець"],
            ["tilt", "📱", "Нахил"],
          ] as const
        ).map(([m, e, label]) => (
          <button
            key={m}
            onClick={() => {
              buzz(15);
              setMode(m);
            }}
            className={`sticker-sm flex flex-col items-center gap-0.5 py-2 font-black transition ${mode === m ? "bg-sun text-ink" : "bg-night-2"} ${
              m === "tilt" && blocked ? "opacity-50" : ""
            }`}
          >
            <span className="text-2xl">{e}</span>
            {label}
          </button>
        ))}
      </div>
      {mode === "tilt" && problem && <p className="text-sm font-bold text-tangerine">{problem}</p>}
    </div>
  );
}

function Controller({
  room,
  g,
  me,
  side,
  hits,
  mode,
  setMode,
  tilt,
  wantsTilt,
  opponent,
}: {
  room: Room;
  g: HockeyPublic;
  me: PlayerView;
  side: HockeySide;
  hits: number;
  mode: Mode;
  setMode: (m: Mode) => void;
  tilt: ReturnType<typeof useTilt>;
  wantsTilt: boolean;
  opponent?: PlayerView;
}) {
  useWakeLock();
  // Вібрація на удар
  const lastHits = useRef(hits);
  useEffect(() => {
    if (hits > lastHits.current) buzz(25);
    lastHits.current = hits;
  }, [hits]);
  // Вібрація на гол
  const goalKey = g.phase === "goal" || g.phase === "matchEnd" ? `${g.match?.number}-${g.match?.score.join(":")}` : "";
  useEffect(() => {
    if (!goalKey || !g.lastGoal) return;
    buzz(g.lastGoal.side === side ? [60, 40, 60, 40, 120] : [250]);
  }, [goalKey]); // eslint-disable-line react-hooks/exhaustive-deps

  // Нахил: шлемо джойстик ~30 разів на секунду
  const tiltOn = mode === "tilt" && tilt.status === "on";
  useEffect(() => {
    if (!tiltOn) return;
    const id = setInterval(() => room.send(GameMsg.Action, { t: "joy", ...tilt.joy.current }), 33);
    return () => clearInterval(id);
  }, [tiltOn, room, tilt.joy]);

  const banner = bannerFor(g, side, me, opponent);

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <div className="flex items-center gap-3">
        <span className="h-4 w-4 shrink-0 rounded-full border-2 border-ink" style={{ background: SIDE_COLOR[side] }} />
        <span className="flex-1 text-sm font-bold text-cream/80">
          Ти — {SIDE_NAME[side]}, ворота {side === "left" ? "зліва" : "справа"}
        </span>
        <div className="flex overflow-hidden rounded-xl border-2 border-ink text-sm font-black">
          {(
            [
              ["touch", "👆"],
              ["tilt", "📱"],
            ] as const
          ).map(([m, e]) => (
            <button key={m} onClick={() => setMode(m)} className={`px-3 py-1 ${mode === m ? "bg-sun text-ink" : "bg-night-2"}`} aria-label={m === "touch" ? "Палець" : "Нахил"}>
              {e}
            </button>
          ))}
        </div>
      </div>

      <div className="relative flex min-h-0 flex-1 items-center justify-center">
        {mode === "touch" || tilt.status !== "on" ? (
          mode === "tilt" ? (
            <TiltSetup status={tilt.status} wantsTilt={wantsTilt} enable={tilt.enable} />
          ) : (
            <TouchPad room={room} side={side} />
          )
        ) : (
          <TiltPad tilt={tilt} side={side} />
        )}
        <AnimatePresence>
          {banner && (
            <motion.div
              key={banner.text}
              initial={{ y: -20, opacity: 0, scale: 0.9 }}
              animate={{ y: 0, opacity: 1, scale: 1 }}
              exit={{ opacity: 0 }}
              className={`sticker pointer-events-none absolute top-3 right-3 left-3 px-4 py-3 text-center font-display text-xl font-black ${banner.className}`}
            >
              {banner.text}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}

function bannerFor(g: HockeyPublic, side: HockeySide, me: PlayerView, opponent?: PlayerView) {
  const vs = opponent ? ` проти ${opponent.name}` : "";
  switch (g.phase) {
    case "matchIntro":
      return { text: `Приготуйся${vs}! 🏒`, className: "bg-sun text-ink" };
    case "goal":
      return g.lastGoal?.side === side
        ? { text: g.lastGoal.own ? "Автогол суперника! 🙃" : "ГОЛ! 🎉 +100", className: "bg-mint text-ink" }
        : { text: "Пропущено 😬", className: "bg-buoy text-white" };
    case "paused":
      return { text: "⏸ Пауза: чекаємо на гравця", className: "bg-night-3 text-cream" };
    case "matchEnd":
      return g.winner === me.id ? { text: "🏆 Перемога! Ти лишаєшся на полі", className: "bg-sun text-ink" } : { text: "Поразка 😢 Ти в кінці черги", className: "bg-night-3 text-cream" };
    default:
      return null;
  }
}

/**
 * Половина поля в тій самій орієнтації, що на ТВ.
 * Де торкаєшся — туди їде бита.
 */
function TouchPad({ room, side }: { room: Room; side: HockeySide }) {
  const ref = useRef<HTMLDivElement>(null);
  const [dot, setDot] = useState<{ x: number; y: number } | null>(null);
  const pending = useRef<{ x: number; y: number } | null>(null);
  const lastSent = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const flush = () => {
    timer.current = null;
    if (!pending.current) return;
    lastSent.current = performance.now();
    room.send(GameMsg.Action, { t: "pos", ...pending.current });
    pending.current = null;
  };

  const onPointer = (e: PointerEvent<HTMLDivElement>) => {
    if (e.type === "pointermove" && e.buttons === 0 && e.pointerType === "mouse") return;
    const r = ref.current!.getBoundingClientRect();
    const fx = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
    const fy = Math.min(1, Math.max(0, (e.clientY - r.top) / r.height));
    setDot({ x: fx, y: fy });
    const half = RINK.w / 2;
    pending.current = { x: Math.round((side === "left" ? 0 : half) + fx * half), y: Math.round(fy * RINK.h) };
    // Не частіше ~40 разів на секунду
    const wait = 25 - (performance.now() - lastSent.current);
    if (wait <= 0) flush();
    else timer.current ??= setTimeout(flush, wait);
  };

  const color = SIDE_COLOR[side];
  const goalH = (RINK.goal / RINK.h) * 100;
  return (
    <div
      ref={ref}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        onPointer(e);
      }}
      onPointerMove={onPointer}
      className="relative max-h-full w-full touch-none overflow-hidden rounded-[28px] border-[5px] border-ink select-none"
      style={{
        aspectRatio: `${RINK.w / 2} / ${RINK.h}`,
        background: "linear-gradient(#f4fbff, #dcefff)",
        maxWidth: "100%",
      }}
      data-testid="touchpad"
    >
      {/* ворота */}
      <div
        className="absolute w-3"
        style={{ [side === "left" ? "left" : "right"]: 0, top: `${50 - goalH / 2}%`, height: `${goalH}%`, background: color }}
      />
      {/* центральна лінія */}
      <div className="absolute top-0 bottom-0 w-1.5 bg-grape/40" style={{ [side === "left" ? "right" : "left"]: 0 }} />
      <div
        className="absolute aspect-square w-[45%] rounded-full border-[5px] border-grape/30"
        style={{ top: "50%", [side === "left" ? "right" : "left"]: 0, transform: `translate(${side === "left" ? "50%" : "-50%"}, -50%)` }}
      />
      {!dot && (
        <div className="absolute inset-x-0 top-[12%] p-6 text-center font-display text-lg font-black text-ink/45">
          Веди пальцем —<br />бита на ТВ повторює рух
        </div>
      )}
      {dot && (
        <div
          className="absolute aspect-square w-[14%] -translate-x-1/2 -translate-y-1/2 rounded-full border-4 border-ink"
          style={{ left: `${dot.x * 100}%`, top: `${dot.y * 100}%`, background: color }}
        />
      )}
    </div>
  );
}

function TiltSetup({ status, wantsTilt, enable }: { status: TiltStatus; wantsTilt: boolean; enable: () => void }) {
  const problem = TILT_TEXT[status] ?? TILT_TEXT[tiltBlocker() ?? "off"];
  return (
    <div className="card flex flex-col items-center gap-4 text-center">
      <div className="text-6xl">📱</div>
      {problem ? (
        <p className="font-bold text-tangerine">{problem}</p>
      ) : status === "asking" ? (
        <p className="font-bold">Дозволь доступ до руху у вікні браузера…</p>
      ) : (
        <>
          <p className="font-bold">
            {wantsTilt ? "Торкнись, щоб увімкнути нахил." : "Тримай телефон перед собою, як тацю."} Нахиляй — і бита покотиться.
          </p>
          <button className="btn-primary" onClick={enable}>
            Увімкнути нахил
          </button>
        </>
      )}
    </div>
  );
}

function TiltPad({ tilt, side }: { tilt: ReturnType<typeof useTilt>; side: HockeySide }) {
  const [pos, setPos] = useState({ x: 0, y: 0 });
  useEffect(() => {
    let raf = 0;
    const loop = () => {
      setPos({ ...tilt.joy.current });
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [tilt.joy]);
  return (
    <div className="flex w-full flex-col items-center gap-5">
      <div className="relative aspect-square w-[78%] rounded-full border-[5px] border-ink bg-night-2">
        <div className="absolute inset-[30%] rounded-full border-2 border-dashed border-cream/20" />
        <div className="absolute top-1/2 left-0 h-px w-full bg-cream/15" />
        <div className="absolute top-0 left-1/2 h-full w-px bg-cream/15" />
        <div
          className="absolute aspect-square w-[22%] -translate-x-1/2 -translate-y-1/2 rounded-full border-4 border-ink"
          style={{ left: `${50 + pos.x * 39}%`, top: `${50 + pos.y * 39}%`, background: SIDE_COLOR[side] }}
        />
      </div>
      <button
        className="btn-secondary"
        onClick={() => {
          tilt.calibrate();
          buzz(20);
        }}
      >
        🎯 Тримаю зручно — це нуль
      </button>
      <p className="text-center text-sm text-cream/60">Нахил вправо — бита вправо. Верхній край від себе — бита вгору.</p>
    </div>
  );
}

/** Екран не гасне, поки граєш */
function useWakeLock() {
  useEffect(() => {
    let lock: { release: () => Promise<void> } | null = null;
    let alive = true;
    const nav = navigator as Navigator & { wakeLock?: { request: (t: "screen") => Promise<{ release: () => Promise<void> }> } };
    const get = () =>
      nav.wakeLock
        ?.request("screen")
        .then((l) => {
          if (alive) lock = l;
          else void l.release();
        })
        .catch(() => {});
    void get();
    const onVis = () => document.visibilityState === "visible" && get();
    document.addEventListener("visibilitychange", onVis);
    return () => {
      alive = false;
      document.removeEventListener("visibilitychange", onVis);
      void lock?.release().catch(() => {});
    };
  }, []);
}

