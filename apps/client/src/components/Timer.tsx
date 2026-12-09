import { useCountdown } from "../lib/useGame";

interface Props {
  timer: { endsAt: number; duration: number } | null;
  serverNow: number;
  size?: number;
}

/** Круглий таймер */
export function Timer({ timer, serverNow, size = 96 }: Props) {
  const { seconds, fraction, active } = useCountdown(timer, serverNow);
  if (!active) return null;
  const r = 42;
  const c = 2 * Math.PI * r;
  const urgent = seconds <= 5;
  return (
    <div className="relative" style={{ width: size, height: size }}>
      <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90">
        <circle cx="50" cy="50" r={r} fill="var(--color-night-2)" stroke="var(--color-night-3)" strokeWidth="10" />
        <circle
          cx="50"
          cy="50"
          r={r}
          fill="none"
          stroke={urgent ? "var(--color-buoy)" : "var(--color-sun)"}
          strokeWidth="10"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - fraction)}
          style={{ transition: "stroke-dashoffset 0.2s linear" }}
        />
      </svg>
      <div
        className={`absolute inset-0 flex items-center justify-center font-black ${urgent ? "animate-pulse text-buoy" : ""}`}
        style={{ fontSize: size * 0.36 }}
      >
        {seconds}
      </div>
    </div>
  );
}

/** Тонка смуга часу (для фаз без поспіху) */
export function TimerBar({ timer, serverNow }: Props) {
  const { fraction, active } = useCountdown(timer, serverNow);
  if (!active) return null;
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-night-3">
      <div className="h-full rounded-full bg-sun transition-[width] duration-200 ease-linear" style={{ width: `${fraction * 100}%` }} />
    </div>
  );
}
