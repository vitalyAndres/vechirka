import { useEffect, useRef } from "react";
import type { G } from "../ice/paint";

/** Нерухомий малюнок із гри для карток і телефона. box — що видно: [x, y, ширина, висота] */
export function Doll({ paint, box, size, className = "", label }: { paint: (g: G) => void; box: [number, number, number, number]; size: number; className?: string; label?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [x, y, w, h] = box;
  const width = Math.round((size * w) / h);
  useEffect(() => {
    const cv = ref.current!;
    const g = cv.getContext("2d")!;
    const k = (Math.min(3, window.devicePixelRatio || 1) * size) / h;
    cv.width = Math.round(w * k);
    cv.height = Math.round(h * k);
    g.setTransform(k, 0, 0, k, -x * k, -y * k);
    g.clearRect(x, y, w, h);
    paint(g);
  });
  return <canvas ref={ref} className={`shrink-0 ${className}`} style={{ width, height: size }} {...(label ? { role: "img", "aria-label": label } : { "aria-hidden": true })} />;
}
