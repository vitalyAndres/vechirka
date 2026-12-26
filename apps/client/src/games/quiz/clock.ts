import { useEffect, useRef, useState } from "react";

/** Час сервера на клієнті: оцінка зсуву за serverNow з останнього оновлення стану; на паузі стоїть */
export function useServerClock(serverNow: number, paused = false) {
  const offset = useRef<number | null>(null);
  if (offset.current === null) offset.current = serverNow - Date.now();
  useEffect(() => {
    offset.current = serverNow - Date.now();
  }, [serverNow, paused]);
  return () => (paused ? serverNow : Date.now() + offset.current!);
}

/** Перемальовування з кожним кадром (поки active) */
export function useFrame(active: boolean) {
  const [, setN] = useState(0);
  useEffect(() => {
    if (!active) return;
    let raf = 0;
    const loop = () => {
      setN((n) => (n + 1) % 1_000_000);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [active]);
}
