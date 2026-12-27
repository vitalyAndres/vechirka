import { useEffect, useRef } from "react";
import type { Room } from "@colyseus/sdk";
import { GameMsg, MOVE, MV_EVENT, mvItem, mvSpan, type MvFrame, type MvPublic } from "@vechirka/shared";
import { sfx } from "../../lib/sfx";
import { stagePad } from "../../lib/stage";
import { skinOf } from "../plut/parts";
import type { PlayerView } from "../../lib/types";
import { drawBridge, drawChute, drawLine, drawPiers, drawSky, drawStreet, drawThing, drawTruckBack, drawTruckFront, INK, text } from "./paint";

/** Затримка показу: згладжує нерівномірний Wi-Fi */
const DELAY = 60;

interface Bit { x: number; y: number; vx: number; vy: number; born: number; life: number; size: number; color: string }
interface Pop { x: number; y: number; born: number; text: string; color: string }

/** Скільки проїхали за ms мілісекунд дороги: спершу розганяємось */
const road = (ms: number) => {
  const s = Math.max(0, ms - 1300) / 1000;
  return s < 1.5 ? 3 * s * s : 6.75 + (s - 1.5) * 9;
};

export function Scene({ room, g, byId }: { room: Room; g: MvPublic; byId: Map<string, PlayerView> }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const arena = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const props = useRef({ g, byId });
  props.current = { g, byId };

  useEffect(() => {
    const cv = canvas.current!;
    const c = cv.getContext("2d")!;
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let buf: MvFrame[] = [];
    let offset: number | null = null;
    let events: { t: number; e: MvFrame["e"][number] }[] = [];
    const bits: Bit[] = [];
    const pops: Pop[] = [];
    let shake = 0;
    let soundAt = 0;
    const off = room.onMessage(GameMsg.Frame, (f: MvFrame) => {
      const sample = performance.now() - f.t;
      offset = offset === null ? sample : Math.min(offset + 0.05, sample);
      const last = buf[buf.length - 1];
      if (last && (f.t < last.t || f.r !== last.r)) buf = [];
      buf.push(f);
      if (buf.length > 40) buf.shift();
      for (const e of f.e) events.push({ t: f.t, e });
      (window as unknown as { __move?: MvFrame }).__move = f;
    });

    const spray = (x: number, y: number, n: number, colors: string[], v: number, size: number, up = 3) => {
      const now = performance.now();
      for (let i = 0; i < (calm ? n / 3 : n); i++) {
        const a = Math.random() * Math.PI * 2;
        const s = v * (0.3 + Math.random() * 0.7);
        bits.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s + up, born: now, life: 500 + Math.random() * 600, size: size * (0.5 + Math.random() * 0.8), color: colors[i % colors.length] });
      }
    };
    const play = ([type, X, Y, f]: MvFrame["e"][number]) => {
      const x = X / 100;
      const y = Y / 100;
      const now = performance.now();
      const pop = (t: string, color: string) => pops.push({ x, y: Math.max(y, MOVE.ground + 1.2), born: now, text: t, color });
      switch (type) {
        case MV_EVENT.land:
          if (now - soundAt > 60) sfx.thud(Math.min(1, 0.25 + f / 60));
          soundAt = now;
          spray(x, y - 0.6, 5, ["#fff6e2", "#dcb27a"], 2.5, 0.16);
          break;
        case MV_EVENT.cut:
          if (f) {
            sfx.whoosh();
            pop("Кидаю!", "#ffd23f");
          }
          break;
        case MV_EVENT.crack:
          sfx.crack();
          spray(x, y, 9, ["#bfe8f5", "#fff"], 4, 0.14);
          pop("Дзень!", "#bfe8f5");
          break;
        case MV_EVENT.break:
          sfx.crack();
          sfx.wrong();
          spray(x, y, 26, ["#bfe8f5", "#fff", "#f2a9b8", "#ffd23f"], 7, 0.17, 5);
          pop("Вщент!", "#ff8f7d");
          shake = now + 260;
          break;
        case MV_EVENT.smash:
        case MV_EVENT.lost:
          (f > 40 ? sfx.boom : sfx.thud)();
          if (type === MV_EVENT.smash) sfx.crack();
          spray(x, y, 18, type === MV_EVENT.smash ? ["#bfe8f5", "#fff", "#a8623a"] : ["#a8623a", "#dba566", "#fff6e2"], 6, 0.2, 6);
          pop("Випало!", "#ff8f7d");
          shake = now + 200 + f * 2;
          break;
        case MV_EVENT.honk:
          sfx.squawk();
          pop("Га!", "#fff");
          break;
        case MV_EVENT.bump:
          sfx.thud(1);
          shake = now + 320;
          break;
      }
    };

    let bar = 0;
    const measure = () => (bar = stagePad(box.current!).top);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(box.current!);
    let raf = 0;
    const loop = () => {
      raf = requestAnimationFrame(loop);
      const { g, byId } = props.current;
      const dpr = Math.min(2, devicePixelRatio || 1);
      const [w, h] = [cv.clientWidth, cv.clientHeight];
      if (!w || !h) return;
      if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) {
        cv.width = Math.round(w * dpr);
        cv.height = Math.round(h * dpr);
      }
      const now = performance.now();
      const t = now / 1000;
      const k = Math.min(w / MOVE.w, (h - bar) / MOVE.h);
      const ox = (w - MOVE.w * k) / 2;
      const x0 = -ox / k;
      const x1 = MOVE.w - x0;
      const y1 = h / k;
      const a = arena.current!.style;
      a.left = `${ox}px`;
      a.width = `${MOVE.w * k}px`;
      a.height = `${MOVE.h * k}px`;

      const at = offset === null ? 0 : now - offset - DELAY;
      let i = buf.length - 1;
      while (i > 0 && buf[i - 1].t > at) i--;
      const B = buf[i];
      const A = i > 0 ? buf[i - 1] : B;
      const live = !!B && B.r === g.round && (g.phase === "load" || g.phase === "drive" || g.phase === "bill");
      const q = !B || A === B ? 1 : Math.max(0, Math.min(1, (at - A.t) / Math.max(1, B.t - A.t)));
      events = events.filter((e) => {
        if (e.t > at) return true;
        if (at - e.t < 600) play(e.e);
        return false;
      });
      const ride = live && B.d && g.phase !== "load" ? B.d : null;
      const ms = ride ? (A.d ? A.d[0] + (ride[0] - A.d[0]) * q : ride[0]) : 0;
      const go = ride ? road(ms) : 0;
      const dark = g.twist === "dark" && g.phase === "load";

      c.setTransform(dpr * k, 0, 0, -dpr * k, dpr * ox, dpr * h);
      if (now < shake && !calm) c.translate((Math.random() - 0.5) * 0.22, (Math.random() - 0.5) * 0.22);
      drawSky(c, x0 - 1, x1 + 1, y1, go, g.twist === "dark");
      c.save();
      // Похила вулиця й спільний нахил кузова: сцена хилиться навколо машини
      const tilt = -Math.atan2(g.slope, 14) - (ride ? (ride[1] / 100) * 0.045 : 0);
      if (tilt) {
        c.translate(15, MOVE.ground);
        c.rotate(tilt);
        c.translate(-15, -MOVE.ground);
      }
      drawStreet(c, x0 - 4, x1 + 4, go, t);
      const bx = ride && ride[3] < 90_000 ? (A.d && A.d[3] < 90_000 ? A.d[3] + (ride[3] - A.d[3]) * q : ride[3]) / 100 : null;
      if (bx !== null) drawPiers(c, bx, g.line);
      drawTruckBack(c);
      const defs = new Map(g.things.map((x) => [x.id, x]));
      const flying: { x: number; y: number }[] = [];
      if (live) {
        const prev = new Map(A.o.map((o) => [o[0], o]));
        for (const o of B.o) {
          const d = defs.get(o[0]);
          if (!d) continue;
          const p = prev.get(o[0]) ?? o;
          const x = (p[1] + (o[1] - p[1]) * q) / 100;
          const y = (p[2] + (o[2] - p[2]) * q) / 100;
          const ang = (p[3] + (o[3] - p[3]) * q) / 1000;
          const cols = d.by.map((id) => skinOf(byId.get(id)?.avatar));
          if (d.state === "fly") {
            flying.push({ x, y });
            drawChute(c, d.kind, x, y, ang, g.scale, cols, d.by.map((id) => byId.get(id)?.name ?? ""), t);
          }
          c.save();
          c.translate(x, y);
          c.rotate(ang);
          c.scale(g.scale, g.scale);
          drawThing(c, d.kind, t + d.id, d.cracks, d.state === "fly");
          // Наліпка власника
          if (d.state !== "fly") {
            const s0 = mvItem(d.kind).shapes[0];
            const [sx, sy] = "c" in s0 ? s0.c : [0, 1].map((n) => s0.p.reduce((m, v) => m + v[n], 0) / s0.p.length);
            c.beginPath();
            c.arc(sx, sy, 0.27, 0, 7);
            c.fillStyle = cols[0];
            c.fill();
            c.lineWidth = 0.09;
            c.strokeStyle = "#fff";
            c.stroke();
          }
          c.restore();
        }
      }
      drawTruckFront(c, go / 0.95, "ПР 1987 ДЗ");
      if (g.phase === "load") drawLine(c, g.line, t);
      if (bx !== null) drawBridge(c, bx, g.line);
      if (dark) {
        // Світло лишилось тільки біля того, що летить
        c.save();
        c.beginPath();
        c.rect(x0 - 8, -6, x1 - x0 + 16, y1 + 14);
        for (const f of flying) {
          c.moveTo(f.x + 3.7, f.y + 1.1);
          c.arc(f.x, f.y + 1.1, 3.7, 0, Math.PI * 2, true);
        }
        c.fillStyle = "#0c0f24f0";
        c.fill("evenodd");
        c.restore();
      }
      for (let n = bits.length - 1; n >= 0; n--) {
        const b = bits[n];
        const s = (now - b.born) / 1000;
        if (now - b.born > b.life) {
          bits.splice(n, 1);
          continue;
        }
        c.globalAlpha = 1 - (now - b.born) / b.life;
        c.fillStyle = b.color;
        const y = b.y + b.vy * s - 8 * s * s;
        c.fillRect(b.x + b.vx * s - b.size, y - b.size, b.size * 2, b.size * 2);
      }
      c.globalAlpha = 1;
      for (let n = pops.length - 1; n >= 0; n--) {
        const p = pops[n];
        const s = (now - p.born) / 1100;
        if (s > 1) {
          pops.splice(n, 1);
          continue;
        }
        c.globalAlpha = Math.min(1, (1 - s) * 2.5);
        text(c, p.text, Math.max(x0 + 2, Math.min(x1 - 2, p.x)), p.y + 1 + s * 1.4, 1.05, p.color, INK);
      }
      c.globalAlpha = 1;
      c.restore();
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      off();
    };
  }, [room]);

  return (
    <div ref={box} className="tv-pad">
      <canvas ref={canvas} data-testid="move-canvas" />
      <div ref={arena} className="pointer-events-none absolute bottom-0" data-alb="move-arena" />
    </div>
  );
}

/** Річ окремим малюнком: для карток і телефона */
export function ThingPic({ kind, className = "", a = 0, px = 160, shadow }: { kind: string; className?: string; a?: number; px?: number; shadow?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current!.getContext("2d")!;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, px, px);
    if (shadow) {
      c.fillStyle = shadow;
      c.beginPath();
      c.arc(px / 2, px / 2, px * 0.47, 0, 7);
      c.fill();
    }
    const [l, r, d, u] = mvSpan(mvItem(kind), a);
    const k = (px * (shadow ? 0.7 : 0.92)) / Math.max(l + r, d + u, 2.4);
    c.translate(px / 2 - ((r - l) / 2) * k, px / 2 + ((u - d) / 2) * k);
    c.scale(k, -k);
    c.rotate(a);
    drawThing(c, kind, 0.4);
  }, [kind, a, px, shadow]);
  return <canvas ref={ref} width={px} height={px} className={`block ${className}`} />;
}
