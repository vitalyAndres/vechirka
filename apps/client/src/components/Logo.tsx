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
      <circle cx="50" cy="50" r="36" fill="none" stroke="#FFF8EC" strokeWidth="22" />
      <circle
        cx="50"
        cy="50"
        r="36"
        fill="none"
        stroke="#FF4D4F"
        strokeWidth="22"
        strokeDasharray="28.27 28.27"
        transform="rotate(-22.5 50 50)"
      />
      <circle cx="50" cy="50" r="47" fill="none" stroke="#1B1035" strokeOpacity=".25" strokeWidth="2" />
      <circle cx="50" cy="50" r="25" fill="none" stroke="#1B1035" strokeOpacity=".25" strokeWidth="2" />
    </svg>
  );
}

export function Logo({ size = "md" }: { size?: "sm" | "md" | "lg" }) {
  const buoy = { sm: 36, md: 64, lg: 120 }[size];
  const text = { sm: "text-xl", md: "text-3xl", lg: "text-6xl" }[size];
  return (
    <div className="flex items-center gap-3 select-none">
      <Buoy size={buoy} spin={size === "lg"} />
      <div className={`${text} leading-none font-black tracking-tight`}>
        <div className="text-cream">Рятівник</div>
        <div className="-rotate-2 text-sun">вечірки</div>
      </div>
    </div>
  );
}
