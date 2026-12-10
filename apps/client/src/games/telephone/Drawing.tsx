import { useEffect, useRef } from "react";
import { TEL_COLORS, TEL_H, TEL_W, TEL_WIDTHS, type TelDrawing, type TelStroke } from "@vechirka/shared";

/** Намалювати штрихи (лише перші limit точок, якщо задано) на полотні розміру w×h у CSS-пікселях */
export function paint(ctx: CanvasRenderingContext2D, drawing: TelDrawing, w: number, limit = Infinity) {
  const k = w / TEL_W;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, w, TEL_H * k);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  let left = limit;
  for (const s of drawing) {
    if (left <= 0) break;
    const n = Math.min(s.p.length / 2, left);
    left -= n;
    strokePath(ctx, s, k, n);
  }
}

export function strokePath(ctx: CanvasRenderingContext2D, s: TelStroke, k: number, n = s.p.length / 2) {
  ctx.strokeStyle = TEL_COLORS[s.c];
  ctx.fillStyle = TEL_COLORS[s.c];
  ctx.lineWidth = TEL_WIDTHS[s.w] * k;
  if (n === 1) {
    ctx.beginPath();
    ctx.arc(s.p[0] * k, s.p[1] * k, (TEL_WIDTHS[s.w] * k) / 2, 0, Math.PI * 2);
    ctx.fill();
    return;
  }
  ctx.beginPath();
  ctx.moveTo(s.p[0] * k, s.p[1] * k);
  for (let i = 1; i < n; i++) ctx.lineTo(s.p[i * 2] * k, s.p[i * 2 + 1] * k);
  ctx.stroke();
}

/** Полотно з чіткістю під щільність екрана; повертає контекст у CSS-пікселях */
export function useCanvas(onSize: (ctx: CanvasRenderingContext2D, w: number) => void) {
  const ref = useRef<HTMLCanvasElement>(null);
  const cb = useRef(onSize);
  cb.current = onSize;
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const fit = () => {
      const w = el.clientWidth;
      if (!w) return;
      const dpr = window.devicePixelRatio || 1;
      el.width = Math.round(w * dpr);
      el.height = Math.round(((w * TEL_H) / TEL_W) * dpr);
      const ctx = el.getContext("2d")!;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      cb.current(ctx, w);
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return ref;
}

/** Готовий малюнок; animateMs — відтворити, як його малювали */
export function Drawing({ drawing, animateMs = 0, className = "" }: { drawing: TelDrawing; animateMs?: number; className?: string }) {
  const state = useRef({ ctx: null as CanvasRenderingContext2D | null, w: 0 });
  const total = drawing.reduce((s, x) => s + x.p.length / 2, 0);
  // Стан гри перечитується при кожній зміні (лайки) — не перезапускаємо анімацію, якщо малюнок той самий
  const sig = `${drawing.length}:${total}:${drawing[0]?.p.slice(0, 4).join(",") ?? ""}`;
  const latest = useRef(drawing);
  latest.current = drawing;
  const ref = useCanvas((ctx, w) => {
    state.current = { ctx, w };
    paint(ctx, drawing, w);
  });
  useEffect(() => {
    const { ctx, w } = state.current;
    if (!ctx) return;
    const drawing = latest.current;
    if (!animateMs || !total) {
      paint(ctx, drawing, w);
      return;
    }
    const t0 = performance.now();
    let raf = 0;
    const frame = (t: number) => {
      const f = Math.min(1, (t - t0) / animateMs);
      paint(state.current.ctx!, drawing, state.current.w, Math.ceil(total * f));
      if (f < 1) raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [sig, animateMs]); // eslint-disable-line react-hooks/exhaustive-deps
  return <canvas ref={ref} className={`block aspect-[4/3] w-full rounded-xl bg-white ${className}`} />;
}
