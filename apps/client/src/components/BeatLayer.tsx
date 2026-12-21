import { useEffect, useRef } from "react";
import { useReducedMotion } from "framer-motion";
import { BEAT_BANDS, onBeat } from "../lib/beat";

/** Смуги дзеркально: баси посередині, верхи по краях */
const BARS = Array.from({ length: BEAT_BANDS * 2 }, (_, i) => (i < BEAT_BANDS ? BEAT_BANDS - 1 - i : i - BEAT_BANDS));

/**
 * Світло в такт музиці (ТВ, святкові теми): спалах знизу на кожен удар баса й тонкий «еквалайзер» уздовж краю.
 * Значення пишемо прямо в стилі (змінна --beat на сцені й transform смужок) — без перерендерів React.
 */
export function BeatLayer() {
  const ref = useRef<HTMLDivElement>(null);
  const bars = useRef<(HTMLSpanElement | null)[]>([]);
  const reduce = useReducedMotion();
  useEffect(() => {
    const scene = ref.current?.parentElement;
    if (reduce || !scene) return;
    const off = onBeat((f) => {
      scene.style.setProperty("--beat", f.beat.toFixed(3));
      BARS.forEach((band, i) => {
        const el = bars.current[i];
        if (el) el.style.transform = `scaleY(${(0.03 + f.bands[band] * 0.97).toFixed(3)})`;
      });
    });
    return () => {
      off();
      scene.style.removeProperty("--beat");
    };
  }, [reduce]);
  return (
    <div ref={ref} className="absolute inset-0" data-testid="beat-layer">
      <div className="beat-glow absolute inset-0" />
      <div className="beat-bars absolute inset-x-[6vw] bottom-0 flex h-[11vh] items-end gap-[0.45vw]">
        {BARS.map((_, i) => (
          <span
            key={i}
            ref={(el) => {
              bars.current[i] = el;
            }}
            className="beat-bar h-full flex-1"
          />
        ))}
      </div>
    </div>
  );
}
