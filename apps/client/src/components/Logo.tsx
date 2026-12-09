/** Логотип: рятувальний круг + назва. */
export function Buoy({ size = 64, spin = false }: { size?: number; spin?: boolean }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      className={spin ? "animate-[spin_12s_linear_infinite]" : undefined}
      aria-hidden
    >
      <circle cx="50" cy="52" r="38" fill="none" stroke="#0D0720" strokeWidth="26" />
      <circle cx="50" cy="48" r="36" fill="none" stroke="#FFF8EC" strokeWidth="22" />
      <circle
        cx="50"
        cy="48"
        r="36"
        fill="none"
        stroke="#FF4D4F"
        strokeWidth="22"
        strokeDasharray="28.27 28.27"
        transform="rotate(-22.5 50 48)"
      />
      <circle cx="50" cy="48" r="47" fill="none" stroke="#0D0720" strokeWidth="3" />
      <circle cx="50" cy="48" r="25" fill="none" stroke="#0D0720" strokeWidth="3" />
      <path d="M30 26 Q36 20 44 19" stroke="#fff" strokeOpacity=".7" strokeWidth="4" fill="none" strokeLinecap="round" />
    </svg>
  );
}

export function Logo({ size = "md" }: { size?: "sm" | "md" | "lg" }) {
  const buoy = { sm: 40, md: 64, lg: 120 }[size];
  const text = { sm: "text-lg", md: "text-2xl", lg: "text-5xl" }[size];
  return (
    <div className="flex items-center gap-3 select-none">
      <Buoy size={buoy} spin={size === "lg"} />
      <div className={`${text} font-display leading-[0.95] font-black`}>
        <div className="text-outline text-cream">Рятівник</div>
        <div className="text-outline -rotate-3 text-sun">вечірки</div>
      </div>
    </div>
  );
}
