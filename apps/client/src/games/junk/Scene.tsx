import { useEffect, useRef, useState } from "react";
import type { Room } from "@colyseus/sdk";
import { GameMsg, JK_EVENT, JUNK, type JkFrame, type JkPublic } from "@vechirka/shared";
import { sfx } from "../../lib/sfx";
import { burst } from "../../lib/confetti";
import {
  colorOf,
  drawBuildZone,
  drawCargoIdle,
  drawCargoLive,
  drawGround,
  drawItemLive,
  drawItemStatic,
  drawSky,
  drawWater,
  setView,
  type Rect, drawWind } from "./draw";

const RENDER_DELAY = 50;
const WORLD: Rect = [0, 0, JUNK.w, JUNK.h];

interface Ev {
  t: number;
  type: number;
  x: number;
  y: number;
}

interface Bit {
  x: number;
  y: number;
  vx: number;
  vy: number;
  born: number;
  life: number;
  color: string;
  size: number;
}

function useFrames(room: Room) {
  const buf = useRef<JkFrame[]>([]);
  const offset = useRef<number | null>(null);
  const events = useRef<Ev[]>([]);
  useEffect(() => {
    const off = room.onMessage(GameMsg.Frame, (f: JkFrame) => {
      const sample = performance.now() - f.t;
      offset.current = offset.current === null ? sample : Math.min(offset.current + 0.05, sample);
      const list = buf.current;
      if (list.length && (f.t < list[list.length - 1].t || f.r !== list[list.length - 1].r)) list.length = 0;
      list.push(f);
      if (list.length > 40) list.shift();
      for (const [type, x, y] of f.e) events.current.push({ t: f.t, type, x: x / 100, y: y / 100 });
      (window as unknown as { __junk?: JkFrame }).__junk = f;
    });
    return () => off();
  }, [room]);
  return { buf, offset, events };
}

function around(list: JkFrame[], t: number) {
  if (!list.length) return null;
  let i = list.length - 1;
  while (i > 0 && list[i - 1].t > t) i--;
  const b = list[i];
  const a = i > 0 ? list[i - 1] : b;
  if (a === b || t >= b.t) return { a: b, b, k: 0 };
  return { a, b, k: Math.max(0, Math.min(1, (t - a.t) / Math.max(1, b.t - a.t))) };
}

/** Інтерполяція масиву [x, y, a] (кут — найкоротшим шляхом) або [x1, y1, x2, y2] */
function mix(a: number[] | undefined, b: number[], k: number, angleAt = 2) {
  if (!a || a.length !== b.length || !b.length) return b;
  return b.map((v, i) => {
    if (i === angleAt && b.length === 3) {
      let d = v - a[i];
      const tau = Math.PI * 200;
      while (d > tau / 2) d -= tau;
      while (d < -tau / 2) d += tau;
      return a[i] + d * k;
    }
    return a[i] + (v - a[i]) * k;
  });
}

/** Сцена на ТВ: до запуску — деталі на місцях з будівництва, під час перевірки — кадри фізики */
export function JunkScene({ room, g }: { room: Room; g: JkPublic }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const { buf, offset, events } = useFrames(room);
  const props = useRef(g);
  props.current = g;

  useEffect(() => {
    const el = canvas.current!;
    const ctx = el.getContext("2d")!;
    let raf = 0;
    const bits: Bit[] = [];
    const born = new Map<number, number>();

    const draw = () => {
      raf = requestAnimationFrame(draw);
      const g = props.current;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const cw = el.clientWidth;
      const ch = el.clientHeight;
      if (el.width !== Math.round(cw * dpr) || el.height !== Math.round(ch * dpr)) {
        el.width = Math.round(cw * dpr);
        el.height = Math.round(ch * dpr);
      }
      if (!el.width || !el.height) return;
      const now = performance.now();
      const s = cw / JUNK.w;
      setView(ctx, WORLD, s, dpr);
      const t = offset.current === null ? 0 : now - offset.current - RENDER_DELAY;
      const key = g.round * 10 + g.attempt;
      const live = (g.phase === "sim" || g.phase === "result") && buf.current.length > 0 && buf.current[0].r === key;
      const fr = live ? around(buf.current, t) : null;

      while (events.current.length && events.current[0].t <= t) {
        const ev = events.current.shift()!;
        if (t - ev.t > 600) continue;
        effect(ev, now);
      }

      drawSky(ctx, WORLD);
      const q = fr ? fr.b.q / 100 : 0;
      drawGround(ctx, g.level, q, now);
      if (g.phase === "build" || g.phase === "level") drawBuildZone(ctx, g.level.view);

      g.items.forEach((it, i) => {
        const color = colorOf(g.order, it.owner);
        if (fr) {
          const o = mix(fr.a.o[i], fr.b.o[i] ?? [], fr.k);
          drawItemLive(ctx, it, o, color, now);
          return;
        }
        // Нова деталь «вискакує»
        if (!born.has(it.id)) born.set(it.id, now);
        const age = (now - born.get(it.id)!) / 250;
        ctx.save();
        if (age < 1) {
          const c = it.b ? [(it.a[0] + it.b[0]) / 2, (it.a[1] + it.b[1]) / 2] : it.a;
          const k = 0.6 + 0.4 * Math.min(1, age) + Math.sin(Math.min(1, age) * Math.PI) * 0.15;
          ctx.translate(c[0], c[1]);
          ctx.scale(k, k);
          ctx.translate(-c[0], -c[1]);
        }
        drawItemStatic(ctx, it, color, now);
        ctx.restore();
      });

      // Найслабший вузол: що ближче до межі, то червоніше — саме час для «Скотчу»
      const st = g.phase === "sim" ? fr?.b.s : undefined;
      if (st && st[2] > 35) {
        const hot = Math.min(1, (st[2] - 35) / 55);
        ctx.strokeStyle = `rgba(255,${Math.round(197 * (1 - hot))},${Math.round(61 * (1 - hot))},${0.55 + 0.45 * Math.sin(now / (160 - hot * 90))})`;
        ctx.lineWidth = 0.12 + hot * 0.14;
        ctx.beginPath();
        ctx.arc(st[0] / 100, st[1] / 100, 0.6 + hot * 0.35, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Вантаж
      if (fr) {
        const c = fr.b.c.map((v, i) => mix(fr.a.c[i], v, fr.k).map((n) => n / 100));
        drawCargoLive(ctx, g.level, c, g.outcome?.reason === "hit");
      } else drawCargoIdle(ctx, g.level);

      drawWater(ctx, g.level, now);
      // Вітер: поки будують — ледь помітний, у симуляції — за силою поривів
      if (g.level.wind) drawWind(ctx, g.level, fr ? (fr.b.w ?? 0) / 10 : g.level.wind * 0.3, now);

      for (let i = bits.length - 1; i >= 0; i--) {
        const b = bits[i];
        const age = (now - b.born) / 1000;
        if (age > b.life) {
          bits.splice(i, 1);
          continue;
        }
        const x = b.x + b.vx * age;
        const y = b.y + b.vy * age - 5 * age * age;
        ctx.globalAlpha = 1 - age / b.life;
        ctx.fillStyle = b.color;
        ctx.fillRect(x - b.size / 2, y - b.size / 2, b.size, b.size * 0.5);
      }
      ctx.globalAlpha = 1;
      if (g.phase === "intro" || g.phase === "over") {
        ctx.fillStyle = "rgba(13,7,32,0.55)";
        ctx.fillRect(0, 0, JUNK.w, JUNK.h);
      }
    };

    const spray = (x: number, y: number, n: number, color: string, speed: number, size: number) => {
      const now = performance.now();
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2;
        const v = speed * (0.4 + Math.random() * 0.8);
        bits.push({ x, y, vx: Math.cos(a) * v, vy: Math.abs(Math.sin(a)) * v, born: now, life: 0.6 + Math.random() * 0.6, color, size });
      }
    };

    const effect = (ev: Ev, now: number) => {
      void now;
      switch (ev.type) {
        case JK_EVENT.crack:
          sfx.crack();
          spray(ev.x, ev.y, 14, "#c8874a", 4, 0.22);
          break;
        case JK_EVENT.tape:
          sfx.clank();
          spray(ev.x, ev.y, 18, "#d9d9d9", 3, 0.24);
          break;
        case JK_EVENT.splash:
          sfx.splash();
          spray(ev.x, ev.y, 26, "#91d5ff", 6, 0.25);
          break;
        case JK_EVENT.thud:
          sfx.post();
          spray(ev.x, ev.y - 0.6, 8, "#bfbfbf", 2, 0.15);
          break;
        case JK_EVENT.smash:
          sfx.crack();
          spray(ev.x, ev.y + 0.3, 22, "#fff1b8", 4, 0.2);
          spray(ev.x, ev.y + 0.3, 10, "#ffc53d", 3, 0.18);
          break;
        case JK_EVENT.win: {
          sfx.fanfare();
          const r = el.getBoundingClientRect();
          burst({ x: (r.left + (ev.x / JUNK.w) * r.width) / window.innerWidth, y: (r.top + (1 - ev.y / JUNK.h) * r.height) / window.innerHeight, power: 1 });
          break;
        }
      }
    };

    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [buf, offset, events]);

  return <canvas ref={canvas} className="block h-full w-full" data-testid="junk-scene" data-alb="junk-scene" />;
}

/** Останній кадр — для табло прогресу (оновлюється 10 разів на секунду) */
export function useLatestFrame(round: number) {
  const [f, setF] = useState<JkFrame | null>(null);
  useEffect(() => {
    const id = setInterval(() => {
      const fr = (window as unknown as { __junk?: JkFrame }).__junk ?? null;
      setF(fr && fr.r === round ? fr : null);
    }, 100);
    return () => clearInterval(id);
  }, [round]);
  return f;
}
