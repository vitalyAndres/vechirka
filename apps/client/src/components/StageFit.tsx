import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";

/** Поле найбільшого розміру з пропорціями ratio, що вміщається в наявне місце. Міряємо власні розміри, а не вікно: каркас TvStage масштабує все через zoom */
export function StageFit({ ratio, children, over, below = 0, className = "items-center justify-center" }: { ratio: number; /** Скільки місця під полем лишити карткам, якщо поле невисоке */ below?: number; children: ReactNode; /** Картки поверх усього місця, не лише поля */ over?: ReactNode; className?: string }) {
  const outer = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0, free: 0 });
  useLayoutEffect(() => {
    const el = outer.current!;
    const measure = () => {
      const w = Math.min(el.clientWidth, el.clientHeight * ratio);
      setSize({ w, h: w / ratio, free: el.clientHeight - w / ratio });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [ratio]);
  return (
    <div ref={outer} className={`relative flex h-full min-h-0 min-w-0 flex-1 ${className}`}>
      <div className="relative shrink-0" style={{ width: size.w, height: size.h, marginBottom: Math.min(below, size.free) }}>
        {size.w > 0 && children}
      </div>
      {over}
    </div>
  );
}

/** Стовпчик посередині сцени: якщо не вміщається по висоті, стискається */
export function StageColumn({ children, className = "" }: { children: ReactNode; className?: string }) {
  const outer = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const [k, setK] = useState(1);
  useLayoutEffect(() => {
    const measure = () => setK(Math.min(1, outer.current!.clientHeight / Math.max(1, inner.current!.offsetHeight)));
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(outer.current!);
    ro.observe(inner.current!);
    return () => ro.disconnect();
  }, []);
  return (
    <div ref={outer} className="flex h-full min-h-0 w-full items-center justify-center">
      <div ref={inner} className={`flex shrink-0 flex-col items-center ${className}`} style={k < 1 ? { transform: `scale(${k})` } : undefined}>
        {children}
      </div>
    </div>
  );
}

/** Малює нерухоме тло. Висота завжди 720 одиниць, ширина w — за пропорціями екрана, bar — низ панелі */
export type Paint = (c: CanvasRenderingContext2D, w: number, bar: number) => void;
export const STAGE_H = 720;

/** Тло гри на весь екран: малюється раз і перемальовується, коли змінився розмір екрана або id */
export function Backdrop({ paint, id = "" }: { paint: Paint; id?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const draw = useRef(paint);
  draw.current = paint;
  useEffect(() => {
    const el = ref.current!;
    const c = el.getContext("2d")!;
    const fit = () => {
      const dpr = Math.min(2, devicePixelRatio || 1);
      if (!el.clientWidth || !el.clientHeight) return;
      el.width = Math.round(el.clientWidth * dpr);
      el.height = Math.round(el.clientHeight * dpr);
      const k = el.height / STAGE_H;
      c.setTransform(k, 0, 0, k, 0, 0);
      c.lineJoin = c.lineCap = "round";
      draw.current(c, el.width / k, (parseFloat(getComputedStyle(el.parentElement!).paddingTop) || 0) * (dpr / k));
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, [id]);
  return (
    <div className="tv-pad">
      <canvas ref={ref} aria-hidden />
    </div>
  );
}
