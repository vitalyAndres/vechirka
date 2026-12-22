import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { LatLon, WhereBox } from "@vechirka/shared";
import { View, drawAtlas, fitBox, loadAtlas, type Atlas, type Cam, type MapName } from "./atlas";

export interface AtlasMapProps {
  map: MapName;
  /** Куди мапа дивиться спочатку і куди повертає кнопка «вся мапа» */
  box: WhereBox;
  flip?: boolean;
  /** Є — мапу можна рухати, а дотик ставить мітку */
  onTap?: (at: LatLon) => void;
  /** Малює поверх мапи; true — кадри йдуть далі (анімація) */
  paint?: (ctx: CanvasRenderingContext2D, v: View, now: number) => boolean | void;
  /** Камера за часом: ТВ-розкриття */
  camera?: (now: number, v: View) => Cam | null;
  glow?: string | null;
  className?: string;
  testid?: string;
}

const LIMIT: Record<MapName, number> = { world: 256 * 2 ** 6.5, ukraine: 256 * 2 ** 10, city: 256 * 2 ** 18.4 };

/** Мапа без підписів: тягнеш — їде, двома пальцями — ближче, торкаєшся — мітка */
export function AtlasMap({ map, box, flip = false, onTap, paint, camera, glow = null, className = "", testid }: AtlasMapProps) {
  const wrap = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const view = useRef(new View());
  const atlas = useRef<Atlas | null>(null);
  const [failed, setFailed] = useState(false);
  const frame = useRef(0);
  const live = useRef({ paint, camera, glow, onTap, map });
  live.current = { paint, camera, glow, onTap, map };
  view.current.flip = flip;

  const redraw = useRef(() => {
    if (frame.current) return;
    frame.current = requestAnimationFrame(() => {
      frame.current = 0;
      const ctx = canvas.current?.getContext("2d");
      if (!ctx) return;
      const v = view.current;
      const l = live.current;
      const now = performance.now();
      const cam = l.camera?.(now, v);
      if (cam) v.cam = cam;
      const dpr = canvas.current!.width / v.w;
      drawAtlas(ctx, atlas.current, v, dpr, { city: l.map === "city", glow: l.glow, onTile: redraw.current });
      if (l.paint?.(ctx, v, now)) redraw.current();
    });
  });

  const home = useRef(() => {});
  home.current = () => {
    const v = view.current;
    v.cam = fitBox(box, v.w, v.h);
    // Світ заввишки з мапу: порожнього моря над полюсами не показуємо
    if (map === "world") v.cam.k = Math.max(v.cam.k, onTap ? v.h * 1.25 : v.w);
    redraw.current();
  };

  useLayoutEffect(() => {
    const el = wrap.current!;
    let first = true;
    const measure = () => {
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) return;
      const v = view.current;
      v.w = el.clientWidth;
      v.h = el.clientHeight;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.current!.width = Math.round(v.w * dpr);
      canvas.current!.height = Math.round(v.h * dpr);
      if (first) home.current();
      first = false;
      redraw.current();
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => {
      ro.disconnect();
      cancelAnimationFrame(frame.current);
      frame.current = 0;
    };
  }, []);

  const key = `${map}|${box.join()}`;
  useEffect(() => {
    home.current();
    let on = true;
    let retry = 0;
    const get = () =>
      loadAtlas(map).then(
        (a) => {
          if (!on) return;
          atlas.current = a;
          setFailed(false);
          redraw.current();
        },
        () => {
          if (!on) return;
          setFailed(true);
          retry = window.setTimeout(get, 2500);
        },
      );
    get();
    return () => {
      on = false;
      clearTimeout(retry);
    };
  }, [key]);

  // Кожен рендер міг змінити мітки
  useEffect(() => redraw.current());

  // ---------- Пальці ----------
  const fingers = useRef(new Map<number, { x: number; y: number }>());
  const tap = useRef<{ x: number; y: number; t: number; moved: boolean } | null>(null);

  const zoom = (f: number, px = view.current.w / 2, py = view.current.h / 2) => {
    const v = view.current;
    const s = flip ? -1 : 1;
    const min = map === "world" ? v.h : Math.min(fitBox(box, v.w, v.h).k * 0.6, 4000);
    const k = Math.max(min, Math.min(LIMIT[map], v.cam.k * f));
    const ox = (s * (px - v.w / 2)) / v.cam.k;
    const oy = (s * (py - v.h / 2)) / v.cam.k;
    v.cam = { x: v.cam.x + ox - (s * (px - v.w / 2)) / k, y: v.cam.y + oy - (s * (py - v.h / 2)) / k, k };
    settle();
  };
  const settle = () => {
    const v = view.current;
    v.cam.x -= Math.floor(v.cam.x);
    const hh = Math.min(0.5, v.h / 2 / v.cam.k);
    v.cam.y = Math.max(hh, Math.min(1 - hh, v.cam.y));
    redraw.current();
  };
  const spot = (e: React.PointerEvent) => {
    const r = canvas.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  const wheel = useRef((_e: WheelEvent) => {});
  wheel.current = (e) => {
    e.preventDefault();
    const r = canvas.current!.getBoundingClientRect();
    zoom(Math.exp(-e.deltaY * 0.0016), e.clientX - r.left, e.clientY - r.top);
  };
  const active = !!onTap;
  useEffect(() => {
    const c = canvas.current;
    if (!c || !active) return;
    const h = (e: WheelEvent) => wheel.current(e);
    c.addEventListener("wheel", h, { passive: false });
    return () => c.removeEventListener("wheel", h);
  }, [active]);

  const hands = active && {
    onPointerDown: (e: React.PointerEvent) => {
      (e.target as Element).setPointerCapture?.(e.pointerId);
      const p = spot(e);
      fingers.current.set(e.pointerId, p);
      tap.current = fingers.current.size === 1 ? { ...p, t: performance.now(), moved: false } : null;
    },
    onPointerMove: (e: React.PointerEvent) => {
      const was = fingers.current.get(e.pointerId);
      if (!was) return;
      const p = spot(e);
      const v = view.current;
      const s = flip ? -1 : 1;
      if (tap.current && !tap.current.moved) {
        if (Math.hypot(p.x - tap.current.x, p.y - tap.current.y) < 9) return;
        tap.current.moved = true;
      }
      if (fingers.current.size === 1) {
        v.cam.x -= (s * (p.x - was.x)) / v.cam.k;
        v.cam.y -= (s * (p.y - was.y)) / v.cam.k;
        fingers.current.set(e.pointerId, p);
        settle();
      } else if (fingers.current.size === 2) {
        const other = [...fingers.current].find(([id]) => id !== e.pointerId)![1];
        const d0 = Math.hypot(was.x - other.x, was.y - other.y);
        const d1 = Math.hypot(p.x - other.x, p.y - other.y);
        const [mx, my] = [(p.x + other.x) / 2, (p.y + other.y) / 2];
        v.cam.x -= (s * (p.x - was.x)) / 2 / v.cam.k;
        v.cam.y -= (s * (p.y - was.y)) / 2 / v.cam.k;
        fingers.current.set(e.pointerId, p);
        if (d0 > 4) zoom(d1 / d0, mx, my);
      }
    },
    onPointerUp: (e: React.PointerEvent) => {
      fingers.current.delete(e.pointerId);
      const t = tap.current;
      tap.current = null;
      if (t && !t.moved && performance.now() - t.t < 700) live.current.onTap?.(view.current.unproject(t.x, t.y));
    },
    onPointerCancel: (e: React.PointerEvent) => {
      fingers.current.delete(e.pointerId);
      tap.current = null;
    },
  };

  return (
    <div ref={wrap} className={`relative overflow-hidden ${className}`} data-testid={testid}>
      <canvas ref={canvas} className="absolute inset-0 h-full w-full touch-none select-none" {...(hands || {})} />
      {active && (
        <div className="absolute right-2 bottom-2 flex flex-col gap-1.5">
          {(
            [
              ["+", "Ближче", () => zoom(1.8)],
              ["−", "Далі", () => zoom(1 / 1.8)],
              ["⤢", "Уся мапа", () => home.current()],
            ] as const
          ).map(([sign, label, go]) => (
            <button key={sign} type="button" aria-label={label} onClick={go} className="grid h-11 w-11 place-items-center rounded-xl border-[3px] border-[#1d2b33] bg-white text-2xl leading-none font-black text-[#1d2b33] active:bg-[#f4e7c3]">
              {sign}
            </button>
          ))}
        </div>
      )}
      {map === "city" && <span className="pointer-events-none absolute bottom-0 left-0 bg-white/80 px-1.5 text-[11px] text-[#1d2b33]">© OpenStreetMap contributors</span>}
      {failed && <span className="absolute inset-x-4 top-4 rounded-lg bg-white px-3 py-2 text-center text-sm font-bold text-[#1d2b33]">Мапа не завантажилась, пробую ще раз…</span>}
    </div>
  );
}
