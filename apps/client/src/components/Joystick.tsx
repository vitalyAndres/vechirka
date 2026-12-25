import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from "react";
import type { Room } from "@colyseus/sdk";
import { GameMsg } from "@vechirka/shared";

/** Наскільки палець може заїхати за край, перш ніж центр поїде за ним (1 — край) */
const SLACK = 1.15;

/**
 * Джойстик: куди тягнеш — туди й рухається. Шле стан ~30 разів на секунду.
 * Дивляться на ТВ, а не на телефон, тож палець сповзає за край. Центр тоді їде слідом:
 * щойно палець рушить назад — рука теж рушить назад, а не липне до стелі чи підлоги.
 */
export function Joystick({ room, color, label = "🪖", className = "w-full max-w-[min(19rem,42dvh)]" }: { room: Room; color: string; label?: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const joy = useRef({ x: 0, y: 0 });
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const active = useRef(false);
  /** Чий палець веде і де зараз центр (зсув від середини, px) */
  const finger = useRef<number | null>(null);
  const center = useRef({ x: 0, y: 0 });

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
    // Висоту може обмежити екран, тож рахуємо її окремо: інакше центр не там, де намальовано
    const reach = (Math.min(r.width, r.height) / 2) * 0.8;
    const c = center.current;
    let x = (e.clientX - r.left - r.width / 2 - c.x) / reach;
    let y = (e.clientY - r.top - r.height / 2 - c.y) / reach;
    const far = Math.hypot(x, y);
    if (far > SLACK) {
      const k = 1 - SLACK / far;
      c.x += x * k * reach;
      c.y += y * k * reach;
      x *= 1 - k;
      y *= 1 - k;
    }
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
    finger.current = null;
    center.current = { x: 0, y: 0 };
    joy.current = { x: 0, y: 0 };
    setKnob({ x: 0, y: 0 });
    room.send(GameMsg.Action, { t: "joy", x: 0, y: 0 });
  };

  return (
    <div
      ref={ref}
      data-testid="joystick"
      onPointerDown={(e) => {
        // Другий палець на джойстику не перехоплює першого
        if (finger.current !== null) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        finger.current = e.pointerId;
        active.current = true;
        move(e);
      }}
      onPointerMove={(e) => e.pointerId === finger.current && move(e)}
      onPointerUp={(e) => e.pointerId === finger.current && release()}
      onPointerCancel={(e) => e.pointerId === finger.current && release()}
      onLostPointerCapture={(e) => e.pointerId === finger.current && release()}
      className={`relative aspect-square shrink touch-none rounded-full border-[5px] border-ink bg-night-2 ${className}`}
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
