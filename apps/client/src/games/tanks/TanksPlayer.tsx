import { useEffect, useRef, useState, type PointerEvent } from "react";
import { AnimatePresence, motion } from "framer-motion";
import type { Room } from "@colyseus/sdk";
import { GameMsg, TANKS, TANKS_MODES, TANKS_POWERS, TANK_COLORS, TANK_COLOR_NAMES, type TanksPrivate, type TanksPublic } from "@vechirka/shared";
import { useGamePublic } from "../../lib/useGame";
import type { PlayerView } from "../../lib/types";
import { buzz } from "../../lib/sfx";
import { useWakeLock } from "../../lib/useWakeLock";
import { FinalPlayer } from "../Final";
import { Watch } from "../common";
import type { PlayerGameProps } from "../types";
import { withBots } from "./TanksHost";

export function TanksPlayer({ room, state, players, me, priv }: PlayerGameProps<TanksPrivate>) {
  const g = useGamePublic<TanksPublic>(state);
  if (!g) return null;
  if (g.phase === "final") return <FinalPlayer players={players} me={me} room={room} awards={g.awards} />;
  const color = g.colors[me.id];
  if (color === undefined || !priv) return <Watch room={room} emoji="👀" title="Дивись на екран" text="Танки вже на полі — наступна гра твоя!" />;

  const swatch = <TankBadge color={color} />;
  if (g.phase === "intro")
    return (
      <Watch room={room} emoji="🪖" title={`Твій танк — ${TANK_COLOR_NAMES[color]}`}>
        {swatch}
        <p className="text-lg font-bold text-cream/70">Джойстик — їхати, червона кнопка — стріляти. Снаряди відскакують від стін, тож обережно: свій рикошет теж влучає.</p>
        {g.bots.length > 0 && <p className="text-base font-bold text-cream/60">🤖 З вами воюють боти: {g.bots.map((b) => b.name).join(", ")}</p>}
      </Watch>
    );

  if (g.phase === "roundEnd") {
    const r = g.result;
    const gained = r?.gained[me.id] ?? 0;
    const won = r?.winner === me.id;
    return (
      <Watch
        room={room}
        emoji={won ? "🏆" : r?.survivors.includes(me.id) ? "😮‍💨" : "💥"}
        title={won ? "Раунд твій!" : r?.survivors.includes(me.id) ? "Вдалося вижити" : "Цей раунд — не твій"}
        text={gained ? `+${gained} балів за раунд` : g.round >= g.rounds ? "Рахуємо бали…" : "Наступний раунд за мить"}
      />
    );
  }

  return <Controller room={room} g={g} me={me} priv={priv} byId={withBots(players, g)} />;
}

function TankBadge({ color, small }: { color: number; small?: boolean }) {
  return (
    <span
      className={`inline-grid place-items-center rounded-xl border-[3px] border-ink ${small ? "h-9 w-9 text-xl" : "h-20 w-20 text-5xl"}`}
      style={{ background: TANK_COLORS[color] }}
    >
      🪖
    </span>
  );
}

function Controller({ room, g, me, priv, byId }: { room: Room; g: TanksPublic; me: PlayerView; priv: TanksPrivate; byId: Map<string, PlayerView> }) {
  useWakeLock();
  const color = TANK_COLORS[priv.color];
  // Вібрація: підбили / щит вберіг / бонус
  const prev = useRef(priv);
  useEffect(() => {
    const p = prev.current;
    if (p.alive && !priv.alive) buzz([200, 60, 300]);
    else if (p.shield && !priv.shield && priv.alive) buzz([40, 30, 40]);
    else if (!p.power && priv.power) buzz([20, 30, 20]);
    prev.current = priv;
  }, [priv]);

  const last = [...g.kills].reverse().find((x) => x.victim === me.id);
  const by = last && !last.self ? byId.get(last.killer ?? "")?.name : null;
  if (!priv.alive && priv.drone)
    return (
      <div className="flex min-h-0 flex-1 flex-col gap-3 select-none" data-testid="drone">
        <div className="sticker-sm bg-grape px-4 py-2 text-center text-cream">
          <div className="font-display text-lg leading-tight font-black">🛸 {last?.self ? "Власний рикошет!" : by ? `Влучання — ${by}!` : "Танк підбито!"} Тепер у тебе дрон</div>
          <div className="text-xs font-bold">Приціл — на ТВ. Бомба одна на раунд.</div>
        </div>
        <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-4">
          <Joystick room={room} color={color} label="🛸" />
          <FireButton room={room} disabled={!g.live} label="💣 Скинути бомбу!" />
        </div>
      </div>
    );
  if (!priv.alive) {
    const k = last;
    const killer = by;
    return (
      <Watch
        room={room}
        emoji={k?.self ? "🤦" : "💥"}
        title={k?.self ? "Власний рикошет!" : "Танк підбито"}
        text={
          (killer ? `Влучання — ${killer}${k!.bounces ? ` (рикошет ×${k!.bounces})` : ""}.` : "Буває!") +
          (k?.quip && k.quip.by !== me.id ? ` ${byId.get(k.quip.by)?.name}: «${k.quip.text}»` : "") +
          " Чекай наступного раунду."
        }
      />
    );
  }

  const power = priv.power ? TANKS_POWERS[priv.power] : null;
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 select-none">
      <div className="flex items-center gap-3">
        <TankBadge color={priv.color} small />
        <span className="font-display flex-1 text-lg font-black" style={{ color }}>
          {TANK_COLOR_NAMES[priv.color]} танк
        </span>
        {priv.shield && <span className="sticker-sm bg-[#5cdbd3] px-2 py-0.5 text-lg text-ink">🛡️</span>}
        <div className="flex gap-1" aria-label={`Снарядів: ${priv.ammo}`}>
          {Array.from({ length: TANKS.maxBullets }, (_, i) => (
            <span key={i} className={`h-4 w-4 rounded-full border-2 border-ink ${i < priv.ammo ? "bg-sun" : "bg-night-3"}`} />
          ))}
        </div>
      </div>
      <AnimatePresence>
        {power && (
          <motion.div
            key={priv.power}
            initial={{ scale: 0.6, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ opacity: 0, scale: 0.8 }}
            className="sticker-sm flex items-center gap-2 bg-sun px-3 py-1.5 text-ink"
          >
            <span className="text-2xl">{power.emoji}</span>
            <span className="text-sm font-bold">
              <b>{power.title}:</b> {power.text.toLowerCase()}
            </span>
          </motion.div>
        )}
      </AnimatePresence>
      {!g.live && (
        <div className="sticker bg-cream px-4 py-2 text-center font-display text-xl font-black text-ink">
          {g.mode ? `${TANKS_MODES[g.mode].emoji} ${TANKS_MODES[g.mode].title}! ${TANKS_MODES[g.mode].text}` : "Приготуйся… 3, 2, 1!"}
        </div>
      )}
      <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-4">
        <Joystick room={room} color={color} />
        <FireButton room={room} disabled={!g.live} />
      </div>
    </div>
  );
}

/** Джойстик: куди тягнеш — туди повертає й їде танк. Шле стан ~30 разів на секунду. */
function Joystick({ room, color, label = "🪖" }: { room: Room; color: string; label?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const joy = useRef({ x: 0, y: 0 });
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const active = useRef(false);

  useEffect(() => {
    const id = setInterval(() => {
      if (active.current) room.send(GameMsg.Action, { t: "joy", x: +joy.current.x.toFixed(3), y: +joy.current.y.toFixed(3) });
    }, 33);
    return () => {
      clearInterval(id);
      room.send(GameMsg.Action, { t: "joy", x: 0, y: 0 });
    };
  }, [room]);

  const move = (e: PointerEvent<HTMLDivElement>) => {
    const r = ref.current!.getBoundingClientRect();
    const rad = r.width / 2;
    let x = (e.clientX - r.left - rad) / (rad * 0.8);
    let y = (e.clientY - r.top - rad) / (rad * 0.8);
    const m = Math.hypot(x, y);
    if (m > 1) {
      x /= m;
      y /= m;
    }
    // Мертва зона в центрі
    if (m < 0.12) x = y = 0;
    joy.current = { x, y };
    setKnob({ x, y });
  };
  const release = () => {
    active.current = false;
    joy.current = { x: 0, y: 0 };
    setKnob({ x: 0, y: 0 });
    room.send(GameMsg.Action, { t: "joy", x: 0, y: 0 });
  };

  return (
    <div
      ref={ref}
      data-testid="joystick"
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        active.current = true;
        move(e);
      }}
      onPointerMove={(e) => active.current && move(e)}
      onPointerUp={release}
      onPointerCancel={release}
      className="relative aspect-square w-full max-w-[min(19rem,42dvh)] shrink touch-none rounded-full border-[5px] border-ink bg-night-2"
      style={{ maxHeight: "48vh" }}
    >
      <div className="absolute inset-[22%] rounded-full border-2 border-dashed border-cream/20" />
      <div className="absolute top-1/2 left-[8%] h-px w-[84%] bg-cream/15" />
      <div className="absolute top-[8%] left-1/2 h-[84%] w-px bg-cream/15" />
      {["▲", "▶", "▼", "◀"].map((a, i) => (
        <span
          key={a}
          className="absolute text-lg text-cream/30"
          style={{ left: `${50 + Math.sin((i * Math.PI) / 2) * 42}%`, top: `${50 - Math.cos((i * Math.PI) / 2) * 42}%`, transform: "translate(-50%,-50%)" }}
        >
          {a}
        </span>
      ))}
      <div
        className="absolute grid aspect-square w-[34%] -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-4 border-ink text-2xl shadow-lg"
        style={{ left: `${50 + knob.x * 40}%`, top: `${50 + knob.y * 40}%`, background: color }}
      >
        {label}
      </div>
    </div>
  );
}

/** Кнопка пострілу; якщо тримати — стріляє чергою */
function FireButton({ room, disabled, label = "💥 Вогонь!" }: { room: Room; disabled: boolean; label?: string }) {
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const [down, setDown] = useState(false);
  const fire = () => {
    room.send(GameMsg.Action, { t: "fire" });
    buzz(12);
  };
  const stop = () => {
    if (timer.current) clearInterval(timer.current);
    timer.current = null;
    setDown(false);
  };
  useEffect(() => stop, []);
  return (
    <button
      data-testid="fire"
      disabled={disabled}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        setDown(true);
        fire();
        timer.current = setInterval(fire, Math.round(TANKS.cooldown * 1000) + 30);
      }}
      onPointerUp={stop}
      onPointerCancel={stop}
      onContextMenu={(e) => e.preventDefault()}
      className={`sticker w-full max-w-[19rem] touch-none py-5 font-display ${label.length > 12 ? "text-2xl" : "text-4xl"} font-black text-white transition ${
        disabled ? "bg-night-3 opacity-60" : down ? "translate-y-1 bg-[#cf1322]" : "bg-buoy"
      }`}
    >
      {label}
    </button>
  );
}
