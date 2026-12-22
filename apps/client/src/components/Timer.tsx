import { useEffect, useRef } from "react";
import { useCountdown } from "../lib/useGame";
import { sfx } from "../lib/sfx";

interface Props {
  timer: { endsAt: number; duration: number } | null;
  serverNow: number;
  size?: number;
  /** Тікати звуком в останні секунди (лише на ТВ) */
  sound?: boolean;
}

/** Круглий таймер-«бомба»: в останні 5 секунд червоніє, трясеться і тікає */
export function Timer({ timer, serverNow, size = 96, sound }: Props) {
  const { seconds, fraction, active } = useCountdown(timer, serverNow);
  const lastTick = useRef<number | null>(null);
  const urgent = active && seconds <= 5 && seconds > 0;

  useEffect(() => {
    if (!sound || !active || seconds === lastTick.current) return;
    lastTick.current = seconds;
    if (seconds <= 5 && seconds > 0) sfx.tickUrgent(seconds);
    else if (seconds <= 10 && seconds > 0) sfx.tick();
  }, [seconds, sound, active]);

  if (!active) return null;
  const r = 40;
  const c = 2 * Math.PI * r;
  return (
    <div className={`relative shrink-0 ${urgent ? "animate-shake" : ""}`} style={{ width: size, height: size }}>
      <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90 drop-shadow-[3px_4px_0_var(--color-ink)]">
        <circle cx="50" cy="50" r="46" fill="var(--color-ink)" />
        <circle cx="50" cy="50" r={r} fill={urgent ? "var(--color-buoy)" : "var(--surface-chip, var(--color-cream))"} />
        <circle
          cx="50"
          cy="50"
          r={r}
          fill="none"
          stroke={urgent ? "#8c1d22" : "var(--color-sun)"}
          strokeWidth="12"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - fraction)}
          style={{ transition: "stroke-dashoffset 0.2s linear" }}
        />
      </svg>
      <div
        className={`font-display absolute inset-0 flex items-center justify-center font-black ${urgent ? "text-white" : "text-ink"}`}
        style={{ fontSize: size * 0.34 }}
      >
        {seconds}
      </div>
    </div>
  );
}

/** Смуга часу (для фаз без поспіху) */
export function TimerBar({ timer, serverNow }: Props) {
  const { fraction, active } = useCountdown(timer, serverNow);
  if (!active) return null;
  return (
    <div className="h-4 w-full overflow-hidden rounded-full border-[3px] border-ink bg-night-2">
      <div className="h-full bg-sun transition-[width] duration-200 ease-linear" style={{ width: `${fraction * 100}%` }} />
    </div>
  );
}
