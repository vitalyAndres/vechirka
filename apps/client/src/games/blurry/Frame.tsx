import { useEffect, useRef, useState } from "react";
import type { BlurryPublic } from "@vechirka/shared";
import { serverUrl } from "../../lib/colyseus";
import { drawVeil } from "./veil";

const calmNow = () => typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Скільки проявилось просто зараз (годинник сервера) */
export function useProgress(g: BlurryPublic, paused: boolean) {
  const offset = useRef(0);
  const frozen = useRef<number | null>(null);
  useEffect(() => {
    offset.current = g.serverNow - Date.now();
  }, [g.serverNow]);
  useEffect(() => {
    frozen.current = paused ? Date.now() + offset.current : null;
  }, [paused]);
  return () => {
    const now = frozen.current ?? Date.now() + offset.current;
    if (g.phase === "card") return 0;
    if (g.phase !== "show") return 1;
    return Math.max(0, Math.min(1, (now - g.t0) / g.dur));
  };
}

/** Кадр під завісою. ahead — на скільки далі видно (підглядання), clear — показати як є */
export function Frame({ g, paused, ahead = 0, clear = false, className = "", testid }: { g: BlurryPublic; paused: boolean; ahead?: number; clear?: boolean; className?: string; testid?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [size, setSize] = useState<[number, number]>([0, 0]);
  const progress = useProgress(g, paused);
  const live = useRef({ g, progress, ahead, clear });
  live.current = { g, progress, ahead, clear };
  const f = g.frame;

  useEffect(() => {
    if (!f) return;
    let on = true;
    const im = new Image();
    im.src = serverUrl() + f.src;
    im.decode().then(
      () => on && setImg(im),
      () => on && setImg(im.complete && im.naturalWidth ? im : null),
    );
    return () => {
      on = false;
      setImg(null);
    };
  }, [f?.src]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const el = box.current!;
    const fit = () => {
      if (!f) return;
      const k = Math.min(el.clientWidth / f.w, el.clientHeight / f.h);
      setSize([Math.round(f.w * k), Math.round(f.h * k)]);
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, [f?.src]); // eslint-disable-line react-hooks/exhaustive-deps

  const [w, h] = size;
  useEffect(() => {
    const c = canvas.current;
    if (!c || !img || !f || !w) return;
    const k = Math.min(devicePixelRatio || 1, 1500 / w);
    c.width = Math.round(w * k);
    c.height = Math.round(h * k);
    const ctx = c.getContext("2d")!;
    const calm = calmNow();
    let raf = 0;
    let last = -1;
    const tick = (ms: number) => {
      raf = requestAnimationFrame(tick);
      if (ms - last < 32) return;
      last = ms;
      const { g: s, progress: read, ahead: a, clear: open } = live.current;
      const p = read();
      // «Спалах»: на самому початку кадр на мить видно цілком
      const flash = s.twist === "blink" && s.phase === "show" && !s.fog && p * s.dur < Math.min(420, s.dur * 0.04);
      drawVeil(ctx, img, f.effect, f.seed, open || flash ? 1 : Math.min(1, p + (p < 1 ? a : 0)), ms / 1000, c.width, c.height, calm);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [img, w, h]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div ref={box} className={`grid min-h-0 min-w-0 place-items-center ${className}`}>
      <div className="sticker relative overflow-hidden !rounded-xl bg-[#1b1428]" style={{ width: w || undefined, height: h || undefined }} data-testid={testid} data-ready={img ? 1 : 0}>
        <canvas ref={canvas} className="block h-full w-full" style={g.twist === "flip" && g.phase !== "reveal" ? { transform: "rotate(180deg)" } : undefined} />
        {g.reveal?.credit && <span className="absolute right-2 bottom-2 max-w-[calc(100%-1rem)] truncate rounded-md bg-[#14101d]/80 px-2 py-0.5 text-sm font-bold text-white">{g.reveal.credit}</span>}
      </div>
    </div>
  );
}
