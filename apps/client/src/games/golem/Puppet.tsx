import { useEffect, useRef } from "react";
import type { GolemBeast } from "@vechirka/shared";
import { FINE, MOVES, SMALL, drawBeast, sprite, stand, type Pose, type Sprite } from "./sprites";
import { useSheets } from "./sheets";

const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

export type Direct = (now: number, body: Sprite[]) => Pose & { after?: (ctx: CanvasRenderingContext2D, at: ReturnType<typeof stand>) => void };

/**
 * Потвора на полотні. direct — режисер: що робити в цю мить; без нього вона просто танцює (seed — з якого руху почати),
 * still — застигла (мініатюра для телефона).
 */
export function Puppet({ beast, direct, seed = 0, still = false, slice, room, className = "" }: { beast: GolemBeast; direct?: Direct; seed?: number; still?: boolean; slice?: number; room?: number; className?: string }) {
  const list = useSheets(beast.parts);
  const ref = useRef<HTMLCanvasElement>(null);
  const act = useRef(direct);
  act.current = direct;
  useEffect(() => {
    const el = ref.current;
    if (!el || !list) return;
    const body = list.map((d, i) => sprite(beast.parts[i], d, i, still ? SMALL : FINE));
    const ctx = el.getContext("2d")!;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    let [w, h] = [0, 0];
    let id = 0;
    const frame = (now: number) => {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      const at = stand(body, w, h, room);
      const pose = act.current?.(now, body) ?? (still ? STILL : dance(now, seed, beast.seams));
      // Тінь
      ctx.fillStyle = "rgba(20,34,43,.22)";
      ctx.beginPath();
      ctx.ellipse(at.x, at.floor + 3, 330 * at.k, 46 * at.k, 0, 0, Math.PI * 2);
      ctx.fill();
      drawBeast(ctx, body, at, pose, slice);
      if ("after" in pose) (pose as ReturnType<Direct>).after?.(ctx, at);
      if (!still) id = requestAnimationFrame(frame);
    };
    const fit = () => {
      w = el.clientWidth;
      h = el.clientHeight;
      el.width = Math.round(w * dpr);
      el.height = Math.round(h * dpr);
      if (still && w) frame(0);
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    if (!still) id = requestAnimationFrame(frame);
    return () => {
      ro.disconnect();
      cancelAnimationFrame(id);
    };
  }, [list, still, seed]); // eslint-disable-line react-hooks/exhaustive-deps
  return <canvas ref={ref} className={`block ${className}`} data-testid="golem-puppet" data-ready={list ? 1 : 0} />;
}

const STILL: Pose = { t: 0, move: null, gain: 0, hold: [1, 1], shift: [null, null, null] };

/** Танець: рухи міняються що чотири секунди */
export function dance(now: number, seed: number, seams: [number, number], gain = 1): Pose {
  const t = now / 1000;
  const k = t / 4;
  const f = k % 1;
  // На зміні руху завмирає, щоб не смикнутися
  const ease = Math.min(1, f * 8, (1 - f) * 8);
  return {
    t,
    move: MOVES[(Math.floor(k) + seed) % MOVES.length],
    gain: gain * (calm() ? 0.25 : 1) * ease,
    hold: [seams[0] / 100, seams[1] / 100],
    shift: [null, null, null],
  };
}
