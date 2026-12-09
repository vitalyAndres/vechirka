import { useEffect, useState } from "react";

/** Число, що «докручується» від from до to */
export function CountUp({ from, to, duration = 1200, delay = 0 }: { from: number; to: number; duration?: number; delay?: number }) {
  const [value, setValue] = useState(from);
  useEffect(() => {
    let raf = 0;
    const start = performance.now() + delay;
    const step = (now: number) => {
      const t = Math.min(1, Math.max(0, (now - start) / duration));
      const eased = 1 - Math.pow(1 - t, 3);
      setValue(Math.round(from + (to - from) * eased));
      if (t < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [from, to, duration, delay]);
  return <>{value.toLocaleString("uk")}</>;
}
