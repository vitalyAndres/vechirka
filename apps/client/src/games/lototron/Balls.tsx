import { useEffect, useRef } from "react";
import type { Room } from "@colyseus/sdk";
import { GameMsg, LT, LT_COLORS, LT_HIT, type LtFrame, type LtHit } from "@vechirka/shared";
import { sfx } from "../../lib/sfx";
import { stageDpr } from "../../lib/stage";
import { INK } from "./Board";

const RENDER_DELAY = 45;
const calmNow = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;

interface Ring { x: number; y: number; born: number; life: number; color: string; to: number }
interface Bit { x: number; y: number; vx: number; vy: number; born: number; life: number; color: string; r: number }
interface Pop { x: number; y: number; born: number; text: string; color: string; size: number }

/** Кульки й іскри поверх поля. Кадри приходять від сервера тридцять разів на секунду, проміжки домальовуємо самі */
export function BallsCanvas({ room, onShake, onPull }: { room: Room; onShake: () => void; onPull: (on: boolean) => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const cb = useRef({ onShake, onPull });
  cb.current = { onShake, onPull };

  useEffect(() => {
    const el = canvas.current!;
    const c = el.getContext("2d")!;
    const face = '"Unbounded Variable", "Rubik Variable", system-ui, sans-serif';
    const frames: LtFrame[] = [];
    let queue: { t: number; e: LtHit }[] = [];
    let offset: number | null = null;
    let rings: Ring[] = [];
    let bits: Bit[] = [];
    let pops: Pop[] = [];
    const trails = new Map<number, [number, number][]>();
    const heard = new Map<string, number>();
    let raf = 0;
    let pull = -1;
    let arrived = 0;

    const off = room.onMessage(GameMsg.Frame, (f: LtFrame) => {
      const sample = performance.now() - f.t;
      offset = offset === null ? sample : Math.min(offset + 0.05, sample);
      if (frames.length && f.t < frames[frames.length - 1].t) frames.length = 0;
      frames.push(f);
      if (frames.length > 40) frames.shift();
      for (const e of f.e) queue.push({ t: f.t, e });
      arrived = performance.now();
      (window as unknown as { __lototron?: LtFrame }).__lototron = f;
    });

    const play = (name: string, gap: number, fn: () => void) => {
      const now = performance.now();
      if (now - (heard.get(name) ?? 0) < gap) return;
      heard.set(name, now);
      fn();
    };
    const spark = (x: number, y: number, color: string, n: number, v: number) => {
      if (calmNow()) return;
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2;
        const s = v * (0.3 + Math.random() * 0.7);
        bits.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, born: performance.now(), life: 300 + Math.random() * 300, color, r: 4 + Math.random() * 5 });
      }
    };
    const ring = (x: number, y: number, color: string, to: number, life = 320) => rings.push({ x, y, color, to, life, born: performance.now() });
    const pop = (x: number, y: number, text: string, color: string, size: number) => {
      const born = performance.now();
      const edge = text.length * size * 0.42 + 8;
      const at = Math.max(edge, Math.min(LT.w - edge, x));
      // Поруч щойно вискочив інший напис — стаємо над ним
      for (let i = 0; i < 5; i++) {
        const near = pops.find((p) => born - p.born < 700 && Math.abs(p.x - at) < 110 && Math.abs(p.y - y) < 40);
        if (!near) break;
        y = near.y - 46;
      }
      pops.push({ x: at, y, text, color, size, born });
    };
    const signed = (n: number) => (n < 0 ? `−${-n}` : `+${n}`);

    const effect = ([type, x, y, seat, value]: LtHit) => {
      const color = LT_COLORS[seat] ?? "#fff";
      const H = LT_HIT;
      switch (type) {
        case H.peg:
          return play("peg", 38, () => sfx.pin(x / LT.w));
        case H.ball:
          return play("ball", 90, () => sfx.wall());
        case H.drop:
          return play("drop", 70, () => sfx.pop());
        case H.spring:
          ring(x, y, "#fff", 70, 240);
          return play("spring", 90, () => sfx.boing());
        case H.portal:
          ring(x, y, "#b98cff", 60);
          return play("portal", 140, () => sfx.whoosh());
        case H.spit:
          ring(x, y, color, 56);
          spark(x, y, color, 5, 260);
          return play("spit", 140, () => sfx.plop());
        case H.split:
          ring(x, y, color, 70);
          return play("split", 90, () => sfx.squeak());
        case H.paint:
          ring(x, y, color, 80);
          spark(x, y, color, 14, 340);
          return play("paint", 90, () => sfx.splash());
        case H.toll:
          pop(x, y - 40, `+${value}`, color, 36);
          return play("toll", 70, () => sfx.coin());
        case H.glue:
          ring(x, y, color, 48);
          return play("glue", 160, () => sfx.peck());
        case H.dice:
          pop(x, y - 44, value < 0 ? "навиворіт!" : `×${value}`, value > 0 ? "#ffd23f" : "#ff8d7a", value < 0 ? 34 : 46);
          return play("dice", 90, () => (value > 0 ? sfx.ding() : sfx.knock()));
        case H.nudge:
        case H.quake:
          if (!calmNow()) cb.current.onShake();
          return play("nudge", 90, () => (sfx.thud(type === H.quake ? 0.7 : 1)));
        case H.mystery:
          ring(x, y, "#ffd23f", 110, 500);
          return play("mystery", 90, () => sfx.surprise());
        case H.thief:
          pop(x, y - 44, signed(value), color, 50);
          ring(x, y, color, 90, 420);
          return play("thief", 90, () => sfx.sneaky());
        case H.pocket: {
          pop(x, y - 44, value ? signed(value) : "0", value < 0 ? "#ff8d7a" : color, value >= 150 ? 74 : 46);
          if (value >= 150) {
            ring(x, y, color, 190, 600);
            ring(x, y, "#ffd23f", 130, 480);
            spark(x, y, "#ffd23f", 34, 640);
            return play("jackpot", 150, () => sfx.fanfare());
          }
          return value > 0 ? play("good", 60, () => sfx.ding()) : play("bad", 120, () => sfx.plop());
        }
      }
    };

    const draw = () => {
      raf = requestAnimationFrame(draw);
      const dpr = stageDpr();
      const w = Math.round(el.clientWidth * dpr);
      const h = Math.round(el.clientHeight * dpr);
      if (!w || !h) return;
      if (el.width !== w || el.height !== h) [el.width, el.height] = [w, h];
      const now = performance.now();
      const calm = calmNow();
      c.setTransform(w / LT.w, 0, 0, w / LT.w, 0, 0);
      c.clearRect(0, 0, LT.w, LT.h);
      const t = offset === null ? 0 : now - offset - RENDER_DELAY;
      const due = queue.filter((q) => q.t <= t);
      if (due.length) {
        queue = queue.filter((q) => q.t > t);
        for (const q of due) effect(q.e);
      }
      // Залп скінчився: останній кадр не висить на полі
      if (frames.length && now - arrived < 400) {
        let i = frames.length - 1;
        while (i > 0 && frames[i - 1].t > t) i--;
        const b = frames[i];
        const a = i > 0 ? frames[i - 1] : b;
        const k = a === b ? 1 : Math.max(0, Math.min(1, (t - a.t) / Math.max(1, b.t - a.t)));
        if (b.m !== pull) cb.current.onPull(!!(pull = b.m));
        const before = new Map(a.b.map((q) => [q[0], q]));
        const seen = new Set<number>();
        for (const [id, x1, y1, seat, mult, gold] of b.b) {
          const q = before.get(id);
          // Нора переносить миттєво: не протягуємо кульку через усе поле
          const far = !q || Math.hypot(q[1] - x1, q[2] - y1) > 90;
          const x = far ? x1 : lerp(q[1], x1, k);
          const y = far ? y1 : lerp(q[2], y1, k);
          seen.add(id);
          const trail = trails.get(id) ?? [];
          if (far) trail.length = 0;
          trail.push([x, y]);
          if (trail.length > 9) trail.shift();
          trails.set(id, trail);
          const color = LT_COLORS[seat];
          if (!calm && trail.length > 2) {
            c.lineCap = "round";
            for (let j = 1; j < trail.length; j++) {
              c.globalAlpha = (j / trail.length) * 0.4;
              c.strokeStyle = gold ? "#ffd23f" : color;
              c.lineWidth = (j / trail.length) * LT.ballR * 1.5;
              c.beginPath();
              c.moveTo(...trail[j - 1]);
              c.lineTo(...trail[j]);
              c.stroke();
            }
            c.globalAlpha = 1;
          }
          if (gold) {
            c.beginPath();
            for (let j = 0; j < 16; j++) {
              const r = j % 2 ? LT.ballR + 3 : LT.ballR + 11;
              const an = (j / 16) * Math.PI * 2 + (calm ? 0 : now / 500);
              c.lineTo(x + Math.cos(an) * r, y + Math.sin(an) * r);
            }
            c.closePath();
            c.fillStyle = "#ffd23f";
            c.strokeStyle = INK;
            c.lineWidth = 3;
            c.fill();
            c.stroke();
          }
          c.beginPath();
          c.arc(x, y, LT.ballR, 0, Math.PI * 2);
          c.fillStyle = mult === 0 ? "#8d8a93" : color;
          c.fill();
          c.lineWidth = 4.5;
          c.strokeStyle = INK;
          c.stroke();
          if (mult === 1) {
            c.beginPath();
            c.arc(x - 5, y - 5, 4, 0, Math.PI * 2);
            c.fillStyle = "#ffffffcc";
            c.fill();
          } else {
            c.font = `900 20px ${face}`;
            c.textAlign = "center";
            c.textBaseline = "middle";
            c.lineWidth = 5;
            c.strokeStyle = INK;
            const label = mult < 0 ? "−" : mult === 0 ? "0" : `×${mult}`;
            c.strokeText(label, x, y + 1);
            c.fillStyle = "#fff";
            c.fillText(label, x, y + 1);
          }
        }
        for (const id of trails.keys()) if (!seen.has(id)) trails.delete(id);
      }
      rings = rings.filter((r) => now - r.born < r.life);
      for (const r of rings) {
        const k = (now - r.born) / r.life;
        c.globalAlpha = 1 - k;
        c.strokeStyle = r.color;
        c.lineWidth = 9 * (1 - k) + 2;
        c.beginPath();
        c.arc(r.x, r.y, 14 + (r.to - 14) * k, 0, Math.PI * 2);
        c.stroke();
      }
      bits = bits.filter((b) => now - b.born < b.life);
      for (const b of bits) {
        const s = (now - b.born) / 1000;
        c.globalAlpha = 1 - (now - b.born) / b.life;
        c.fillStyle = b.color;
        c.beginPath();
        c.arc(b.x + b.vx * s, b.y + b.vy * s + 500 * s * s, b.r, 0, Math.PI * 2);
        c.fill();
      }
      pops = pops.filter((p) => now - p.born < 950);
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.lineJoin = "round";
      for (const p of pops) {
        const k = (now - p.born) / 950;
        c.globalAlpha = k > 0.7 ? (1 - k) / 0.3 : 1;
        c.font = `900 ${p.size}px ${face}`;
        c.lineWidth = p.size * 0.24;
        c.strokeStyle = INK;
        const y = p.y - (calm ? 0 : k * 46);
        c.strokeText(p.text, p.x, y);
        c.fillStyle = p.color;
        c.fillText(p.text, p.x, y);
      }
      c.globalAlpha = 1;
    };
    raf = requestAnimationFrame(draw);
    return () => {
      off();
      cancelAnimationFrame(raf);
    };
  }, [room]);

  return <canvas ref={canvas} className="pointer-events-none absolute inset-0 h-full w-full" />;
}
