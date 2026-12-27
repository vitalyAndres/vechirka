import { useEffect, useRef, useState } from "react";
import type { Room } from "@colyseus/sdk";
import { CLAW, CLAW_COLORS, CLAW_EVENT, CLAW_FLAG, CLAW_LOOKS, GameMsg, type ClawFrame, type ClawTwist } from "@vechirka/shared";
import { sfx } from "../../lib/sfx";
import { stagePad } from "../../lib/stage";
import { INK, setIceFont, text } from "../ice/paint";
import { CAB, el, paintBear, paintCabinet, paintClaw, paintFinger, paintFist, paintScrew, paintToy, path, Sprites } from "./paint";

/** Затримка відмальовування: буфер згладжує нерівномірний Wi-Fi */
const RENDER_DELAY = 50;
const { w: W, h: H } = CLAW;
/** Що видно: підлога, задня стінка з рейкою клешні й нижня рама */
const VIEW = { x: -70, y: -262, w: W + 140, h: H + 262 + 44 };
const TAU = Math.PI * 2;
/** Іграшки трохи більші за своє коло: здалеку видно краще */
const GROW = 1.14;

interface Ev {
  t: number;
  type: number;
  x: number;
  y: number;
  v: number;
}
interface Bit {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  born: number;
  life: number;
  size: number;
  color: string;
}

function useFrames(room: Room) {
  const buf = useRef<ClawFrame[]>([]);
  const offset = useRef<number | null>(null);
  const events = useRef<Ev[]>([]);
  useEffect(
    () =>
      room.onMessage(GameMsg.Frame, (f: ClawFrame) => {
        if (!f.c) return;
        const sample = performance.now() - f.t;
        offset.current = offset.current === null ? sample : Math.min(offset.current + 0.05, sample);
        const list = buf.current;
        if (list.length && (f.t < list[list.length - 1].t || f.r !== list[list.length - 1].r)) list.length = 0;
        list.push(f);
        if (list.length > 40) list.shift();
        for (const [type, x, y, v] of f.e) events.current.push({ t: f.t, type, x, y, v });
        (window as unknown as { __claw?: ClawFrame }).__claw = f;
      }),
    [room],
  );
  return { buf, offset, events };
}

function around(list: ClawFrame[], t: number) {
  if (!list.length) return null;
  let i = list.length - 1;
  while (i > 0 && list[i - 1].t > t) i--;
  const b = list[i];
  const a = i > 0 ? list[i - 1] : b;
  if (a === b || t >= b.t) return { a: b, b, k: 0 };
  return { a, b, k: Math.max(0, Math.min(1, (t - a.t) / Math.max(1, b.t - a.t))) };
}
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const oneOf = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)];

interface Props {
  room: Room;
  twist: ClawTwist | null;
  /** Штору закрито: іграшки ховаються */
  curtain: boolean;
  /** Гвинтики в дверцятах: вкручено й усього */
  screws: [number, number];
  /** Після раунду — хто ким був: номер іграшки → ім'я */
  names: Map<number, string>;
}

export function ClawArena({ room, ...rest }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const { buf, offset, events } = useFrames(room);
  const props = useRef(rest);
  props.current = rest;
  /** Де на екрані підлога автомата — туди прилітає альбатрос */
  const [field, setField] = useState({ left: 0, top: 0, width: 0, height: 0 });

  useEffect(() => {
    const cv = canvas.current!;
    const g = cv.getContext("2d")!;
    setIceFont(getComputedStyle(cv).getPropertyValue("--font-display"));
    let pad = { top: 0, bottom: 0 };
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let raf = 0;
    let back: { key: string; img: HTMLCanvasElement } | null = null;
    const sprites = new Sprites();
    let shut = props.current.curtain ? 1 : 0;
    let before = performance.now();
    let shakeUntil = 0;
    let fistAt = -9999;
    let sway = 0;
    let lastCx = 0;
    const bits: Bit[] = [];
    const pops: { x: number; y: number; born: number; text: string; color: string }[] = [];
    const rings: { x: number; y: number; born: number; r: number; color: string }[] = [];

    const frame = box.current!;
    const measure = () => {
      const r = frame.getBoundingClientRect();
      pad = stagePad(frame);
      const free = r.height - pad.top - pad.bottom;
      const s = Math.min(r.width / VIEW.w, free / VIEW.h);
      setField({ left: (r.width - VIEW.w * s) / 2 - VIEW.x * s, top: pad.top + (free - VIEW.h * s) / 2 - VIEW.y * s, width: W * s, height: H * s });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(frame);

    const fluff = (x: number, y: number, n: number, colors: string[], v = 220, up = 260) => {
      const now = performance.now();
      if (calm) n = Math.ceil(n / 3);
      for (let i = 0; i < n; i++) {
        const a = Math.random() * TAU;
        const s = v * (0.3 + Math.random() * 0.7);
        bits.push({ x, y, z: 14, vx: Math.cos(a) * s, vy: Math.sin(a) * s * 0.6, vz: up * (0.5 + Math.random()), born: now, life: 500 + Math.random() * 500, size: 5 + Math.random() * 7, color: colors[i % colors.length] });
      }
    };
    const play = (e: Ev) => {
      const now = performance.now();
      const pop = (s: string, color = "#fff", dy = -120) => pops.push({ x: e.x, y: e.y + dy, born: now, text: s, color });
      const E = CLAW_EVENT;
      switch (e.type) {
        case E.drop:
          sfx.whoosh();
          break;
        case E.empty:
          sfx.clank();
          pop(oneOf(["КЛАЦ", "ПОВІТРЯ", "МИМО", "НІЧОГО"]), "#f6e8c8");
          break;
        case E.grab:
          sfx.pop();
          fluff(e.x, e.y, 7, ["#fffaf0"]);
          break;
        case E.bear:
          sfx.creak();
          fluff(e.x, e.y - 60, 12, ["#fffaf0"], 260);
          break;
        case E.fall:
          sfx.thud(0.5);
          fluff(e.x, e.y, 6, ["#fffaf0"], 160, 120);
          break;
        case E.chute:
          sfx.plop();
          break;
        case E.squeak:
          sfx.squeak();
          pop(oneOf(["ПИ-И!", "ОЙ!", "ПИСЬ!", "МАМО!"]), "#ffd23f");
          rings.push({ x: e.x, y: e.y - 40, born: now, r: 110, color: "#ffd23f" });
          break;
        case E.screw:
          sfx.pickup();
          fluff(e.x, e.y - 10, 6, [CAB.gold, CAB.steel], 150);
          break;
        case E.door:
          sfx.clank();
          setTimeout(() => sfx.horn(), 160);
          pops.push({ x: W - 190, y: e.y - 150, born: now, text: "ДВЕРЦЯТА!", color: "#9dffb8" });
          break;
        case E.escape:
          sfx.join();
          pops.push({ x: W - 150, y: e.y - 110, born: now, text: oneOf(["ВТЕЧА!", "ПРОЩАВАЙТЕ!", "НА ВОЛЮ!"]), color: "#9dffb8" });
          break;
        case E.shut:
          sfx.clank();
          sfx.thud(1);
          shakeUntil = now + 200;
          pops.push({ x: W - 190, y: e.y - 150, born: now, text: "ЗАКЛИНИЛО", color: "#ff9b8a" });
          break;
        case E.bang:
          sfx.boom();
          fistAt = now;
          shakeUntil = now + 480;
          if (!e.v) pops.push({ x: W / 2, y: 220, born: now, text: "…ТИХО", color: "#f6e8c8" });
          break;
        case E.dash:
          fluff(e.x, e.y, 5, ["#fffaf0", "#e7d9b8"], 130, 90);
          break;
        case E.bump:
          sfx.thud(0.7);
          pop("ШТУРХ!", "#ffd23f");
          break;
        case E.mark:
          sfx.tick();
          rings.push({ x: e.x, y: e.y, born: now, r: CLAW.markR, color: CLAW_COLORS[e.v] ?? "#fff" });
          break;
        case E.fan:
          sfx.whoosh();
          break;
        case E.thump:
          sfx.thud(1);
          shakeUntil = Math.max(shakeUntil, now + 160);
          fluff(e.x, e.y, 12, ["#fffaf0"], 280, 150);
          break;
      }
    };

    const door = (open: boolean, left: number, total: number, now: number) => {
      const { y0, y1 } = CLAW.door;
      const h = y1 - y0;
      g.save();
      g.translate(W + 2, y0 - 34);
      const d = `M0 0H42V${h + 40}H0Z`;
      if (open) {
        path(g, d, "#fff3c4", 7);
        const k = calm ? 0 : (now / 420) % 1;
        for (let i = 0; i < 3; i++) path(g, `M${8 + k * 10} ${40 + i * 70}l16 16-16 16`, null, 8, "#2fa866");
      } else {
        path(g, d, CAB.steel, 7);
        path(g, `M8 10H34V${h + 30}H8Z`, null, 3, CAB.steel2);
        const per = Math.min(24, (h + 10) / total);
        for (let i = 0; i < total; i++) el(g, 21, 24 + i * per, 7, 7, i < left ? CAB.gold : "#4d565b", 3);
      }
      g.restore();
    };

    const draw = () => {
      raf = requestAnimationFrame(draw);
      const { twist, curtain, screws, names } = props.current;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const cw = Math.round(cv.clientWidth * dpr);
      const ch = Math.round(cv.clientHeight * dpr);
      if (!cw || !ch) return;
      if (cv.width !== cw || cv.height !== ch) {
        cv.width = cw;
        cv.height = ch;
      }
      const now = performance.now();
      const dt = Math.min(0.05, (now - before) / 1000);
      before = now;
      const free = ch - (pad.top + pad.bottom) * dpr;
      const scale = Math.min(cw / VIEW.w, free / VIEW.h);
      const ox = (cw - VIEW.w * scale) / 2 - VIEW.x * scale;
      const oy = pad.top * dpr + (free - VIEW.h * scale) / 2 - VIEW.y * scale;
      /** Верх автомата, видний з-під панелі */
      const yb = (pad.top * dpr - oy) / scale;
      const x0 = -ox / scale;
      const x1 = (cw - ox) / scale;
      const y0 = -oy / scale;
      const y1 = (ch - oy) / scale;

      const t = offset.current === null ? 0 : now - offset.current - RENDER_DELAY;
      const pair = around(buf.current, t);
      while (events.current.length && events.current[0].t <= t) {
        const e = events.current.shift()!;
        // За шторою нічого не видно й не чути
        if (!curtain || e.type === CLAW_EVENT.bang) play(e);
      }

      g.setTransform(scale, 0, 0, scale, ox, oy);
      g.lineJoin = g.lineCap = "round";
      if (!calm && now < shakeUntil) {
        const j = ((shakeUntil - now) / 480) * 15;
        g.translate(Math.sin(now / 16) * j, Math.cos(now / 21) * j);
      }
      const key = `${cw}x${ch}${twist === "foam"}`;
      if (back?.key !== key) {
        const img = document.createElement("canvas");
        const pad = 24;
        img.width = Math.ceil((x1 - x0 + pad * 2) * scale);
        img.height = Math.ceil((y1 - y0 + pad * 2) * scale);
        const c = img.getContext("2d")!;
        c.setTransform(scale, 0, 0, scale, (pad - x0) * scale, (pad - y0) * scale);
        paintCabinet(c, x0 - pad, x1 + pad, y0 - pad, y1 + pad, twist === "foam");
        back = { key, img };
      }
      g.drawImage(back.img, x0 - 24, y0 - 24, back.img.width / scale, back.img.height / scale);
      const F = pair?.b;
      if (!F || !pair) return;
      const { a: A, k } = pair;

      // ---------- Вентилятор на стінці ----------
      if (twist === "fan") {
        const on = F.g.length > 0;
        for (const fx of [300, W - 300]) {
          el(g, fx, -96, 74, 74, CAB.dark, 6);
          g.save();
          g.translate(fx, -96);
          g.rotate(calm ? 0 : now / (on ? 45 : 900));
          for (let i = 0; i < 4; i++) (g.rotate(TAU / 4), el(g, 0, -34, 17, 32, CAB.cream, 4, 0.35));
          el(g, 0, 0, 13, 13, CAB.gold, 4);
          g.restore();
        }
        if (on) {
          g.strokeStyle = "rgba(255,255,255,.75)";
          g.lineWidth = 6;
          for (let i = 0; i < 16; i++) {
            const y = 40 + i * 38;
            const p = ((now * 1.5 + i * 331) % (W + 500)) - 250;
            const x = F.g[0] > 0 ? p : W - p;
            g.beginPath();
            g.moveTo(x - 90, y);
            g.quadraticCurveTo(x, y - 14, x + 90, y + 4);
            g.stroke();
          }
        }
      }
      door(F.d === 1, screws[1] - screws[0], screws[1], now);

      // ---------- Клешня: рейка, трос, приціл ----------
      const C = F.c.map((v, i) => lerp(A.c[i], v, k));
      const [cx, cy, alt, open] = C;
      const vx = (cx - lastCx) / Math.max(0.001, dt);
      lastCx = cx;
      sway += ((calm ? 0 : Math.max(-0.22, Math.min(0.22, -vx / 2400))) - sway) * Math.min(1, dt * 7);
      const holds = F.k.find((q) => q[5] & CLAW_FLAG.held);
      const bearUp = F.b.find((b) => b[3] > 0 && F.c[4] === 1 && Math.abs(b[1] - F.c[0]) < 4);
      const top = cy - (alt / 100) * 190 - (holds ? 60 : bearUp ? 178 : 0);
      if (!curtain) {
        g.fillStyle = "rgba(20,34,43,.3)";
        g.beginPath();
        g.ellipse(cx, cy, 44, 26, 0, 0, TAU);
        g.fill();
        g.save();
        g.strokeStyle = F.c[4] ? "#e5484d" : "#fff";
        g.lineWidth = 5;
        g.setLineDash([16, 12]);
        g.lineDashOffset = -now / 40;
        g.beginPath();
        g.ellipse(cx, cy, CLAW.grabR + 8, (CLAW.grabR + 8) * CLAW.flat, 0, 0, TAU);
        g.stroke();
        g.restore();
      }

      // ---------- Усе, що стоїть: за глибиною ----------
      const items: { y: number; draw: () => void }[] = [];
      const shadow = (x: number, y: number, r: number, z: number) => {
        g.fillStyle = `rgba(20,34,43,${0.26 - Math.min(0.16, z / 1200)})`;
        g.beginPath();
        g.ellipse(x, y, r, r * 0.42, 0, 0, TAU);
        g.fill();
      };
      const prevK = new Map(A.k.map((q) => [q[0], q]));
      const heads: { x: number; y: number; n: number; squeak: boolean }[] = [];
      for (const q of F.k) {
        const p = prevK.get(q[0]) ?? q;
        const x = lerp(p[1], q[1], k);
        const y = lerp(p[2], q[2], k);
        const z = lerp(p[3], q[3], k);
        const f = q[5];
        const held = !!(f & CLAW_FLAG.held);
        heads.push({ x, y: y - z - 128, n: q[0], squeak: !!(f & CLAW_FLAG.squeak) });
        items.push({
          y: held ? H + 40 : y,
          draw: () => {
            shadow(x, y, 30, z);
            g.save();
            g.translate(x, y - z);
            g.scale(GROW, GROW);
            if (held || f & CLAW_FLAG.stun) paintToy(g, { look: q[4], held, left: !!(f & CLAW_FLAG.left), stun: !held, t: now });
            else {
              // Хода вперевалку — та сама картинка, лише хитається
              const w = f & CLAW_FLAG.walk && !calm ? now / 75 + q[0] : 0;
              g.translate(0, -Math.abs(Math.sin(w)) * 6);
              g.rotate(Math.sin(w) * 0.13);
              if (f & CLAW_FLAG.left) g.scale(-1, 1);
              sprites.draw(g, scale * GROW, `t${q[4]}`, 62, 132, (c) => paintToy(c, { look: q[4] }));
            }
            g.restore();
          },
        });
      }
      const prevB = new Map(A.b.map((q) => [q[0], q]));
      for (const q of F.b) {
        const p = prevB.get(q[0]) ?? q;
        const [x, y, z] = [lerp(p[1], q[1], k), lerp(p[2], q[2], k), lerp(p[3], q[3], k)];
        items.push({
          y: q === bearUp ? H + 39 : y + 18,
          draw: () => {
            shadow(x, y, 96, z);
            g.save();
            g.translate(x, y - z + 16);
            if (q === bearUp && !calm) g.rotate(Math.sin(now / 160) * 0.06);
            sprites.draw(g, scale, `b${q[0]}-${q[4]}`, 118, 245, (c) => paintBear(c, q[0], q[4]));
            g.restore();
          },
        });
      }
      const screwAt = (x: number, y: number) => {
        g.save();
        g.translate(x, y - 4 - (calm ? 0 : Math.abs(Math.sin(now / 280 + x)) * 8));
        g.scale(1.15, 1.15);
        paintScrew(g, calm ? 400 : now + x * 7);
        g.restore();
      };
      for (const [, x, y] of F.s) items.push({ y, draw: () => (shadow(x, y + 2, 16, 0), screwAt(x, y)) });
      items.sort((a, b) => a.y - b.y).forEach((i) => i.draw());

      // Темрява: ліхтар на клешні
      if (twist === "dark" && !curtain && !names.size) {
        g.save();
        g.beginPath();
        g.rect(-40, y0 - 30, W + 80, H + 54 - y0);
        g.moveTo(cx + CLAW.lamp, cy - 30);
        g.ellipse(cx, cy - 30, CLAW.lamp, CLAW.lamp * 0.78, 0, 0, TAU);
        g.fillStyle = "rgba(9,16,22,.95)";
        g.fill("evenodd");
        g.restore();
        for (const [, x, y] of F.s) if (Math.hypot(x - cx, (y - cy) / 0.78) > CLAW.lamp) (g.save(), (g.globalAlpha = 0.6), screwAt(x, y), g.restore());
        if (F.d) door(true, 0, 1, now);
      }

      // Клешня — над усіма
      const rail = yb + 26;
      path(g, `M-40 ${rail}H${W + 40}`, null, 20);
      path(g, `M-40 ${rail}H${W + 40}`, null, 10, CAB.steel2);
      path(g, `M${cx - 46} ${rail - 16}h92v32h-92z`, CAB.gold, 5);
      if (!curtain) {
        const hx = cx + Math.sin(sway) * 146;
        const hy = top - Math.cos(sway) * 146;
        path(g, `M${cx} ${rail + 16}Q${cx} ${(rail + hy) / 2} ${hx} ${Math.max(rail + 16, hy)}`, null, 9);
        path(g, `M${cx} ${rail + 16}Q${cx} ${(rail + hy) / 2} ${hx} ${Math.max(rail + 16, hy)}`, null, 3.5, CAB.steel);
        g.save();
        g.translate(cx, top);
        paintClaw(g, open / 100, now, sway);
        g.restore();
      }

      // ---------- Ефекти ----------
      for (let i = rings.length - 1; i >= 0; i--) {
        const r = rings[i];
        const q = (now - r.born) / 550;
        if (q >= 1) {
          rings.splice(i, 1);
          continue;
        }
        g.globalAlpha = 1 - q;
        el(g, r.x, r.y, r.r * (0.3 + q * 0.7), r.r * 0.72 * (0.3 + q * 0.7), null, 0);
        g.strokeStyle = r.color;
        g.lineWidth = 9 * (1 - q) + 2;
        g.stroke();
        g.globalAlpha = 1;
      }
      for (let i = bits.length - 1; i >= 0; i--) {
        const b = bits[i];
        const s = (now - b.born) / 1000;
        if (s * 1000 > b.life) {
          bits.splice(i, 1);
          continue;
        }
        el(g, b.x + b.vx * s, b.y + b.vy * s - Math.max(0, b.z + b.vz * s - 420 * s * s), b.size, b.size * 0.85, b.color, 2.5);
      }
      for (const h of heads) {
        if (h.squeak) {
          path(g, `M${h.x - 20} ${h.y - 34}h40v32h-14l-6 10-6-10h-14z`, "#ffd23f", 5);
          text(g, "!", h.x, h.y - 17, 26, INK, null);
        }
        const name = names.get(h.n);
        // Задній ряд накриває картка з підсумком — там ім'я під ногами
        if (name) text(g, name, h.x, h.y < 60 ? h.y + 152 : h.y + 2, 28, "#fff");
      }

      // ---------- Пальці на склі ----------
      if (!curtain) {
        const prevM = new Map(A.m.map((q) => [q[0], q]));
        for (const q of F.m) {
          const col = CLAW_COLORS[q[0]] ?? "#fff";
          if (q[3]) {
            g.globalAlpha = 0.35 + (q[3] / 100) * 0.65;
            g.save();
            g.strokeStyle = INK;
            g.lineWidth = 11;
            g.beginPath();
            g.ellipse(q[4], q[5], 62, 46, 0, 0, TAU);
            g.stroke();
            g.strokeStyle = col;
            g.lineWidth = 6;
            g.stroke();
            g.restore();
            text(g, "ТУТ!", q[4], q[5] - 74, 26, col);
            g.globalAlpha = 1;
          }
          const p = prevM.get(q[0]) ?? q;
          g.save();
          g.translate(lerp(p[1], q[1], k), lerp(p[2], q[2], k));
          paintFinger(g, col, Math.max(0, (q[3] - 88) / 12));
          g.restore();
        }
      }
      for (let i = pops.length - 1; i >= 0; i--) {
        const p = pops[i];
        const q = (now - p.born) / 950;
        if (q >= 1) {
          pops.splice(i, 1);
          continue;
        }
        g.globalAlpha = q > 0.7 ? (1 - q) / 0.3 : 1;
        text(g, p.text, Math.max(120, Math.min(W - 120, p.x)), Math.max(yb + 120, p.y - q * 34), 42 * Math.min(1, 0.6 + q * 4), p.color);
        g.globalAlpha = 1;
      }

      // ---------- Штора ----------
      shut += ((curtain ? 1 : 0) - shut) * (calm ? 1 : Math.min(1, dt * 7));
      if (shut > 0.01) {
        const bottom = y0 + (H + 24 - y0) * shut;
        g.save();
        g.beginPath();
        g.rect(-40, y0, W + 80, bottom - y0);
        g.clip();
        for (let i = 0; i < 24; i++) {
          g.fillStyle = i % 2 ? CAB.cream : CAB.red;
          g.fillRect(-40 + i * 80, y0, 81, bottom - y0);
          g.fillStyle = "rgba(20,34,43,.13)";
          g.fillRect(-40 + i * 80 + 54, y0, 26, bottom - y0);
        }
        g.restore();
        for (let i = 0; i < 24; i++) path(g, `M${-40 + i * 80} ${bottom - 4}a40 26 0 0 0 80 0z`, i % 2 ? CAB.cream : CAB.red, 5);
        path(g, `M-40 ${bottom - 4}H${W + 40}`, null, 5);
      }
      // Відблиск скла
      g.fillStyle = "rgba(255,255,255,.07)";
      for (const [gx, gw] of [[190, 90], [330, 34], [1330, 130]]) {
        g.beginPath();
        g.moveTo(gx + 300, y0);
        g.lineTo(gx + 300 + gw, y0);
        g.lineTo(gx + gw, H + 20);
        g.lineTo(gx, H + 20);
        g.fill();
      }

      // ---------- Кулак ----------
      const hit = (now - fistAt) / 420;
      if (F.q || hit < 1) {
        const q = F.q / 100;
        const x = hit < 1 ? x0 + 210 - hit * 480 : x0 + 125 - Math.sin(Math.min(1, q * 1.2) * Math.PI * 0.5) * 60 + (calm ? 0 : Math.sin(now / 24) * 4 * q);
        g.save();
        g.translate(x, 250);
        g.scale(1.5, 1.5);
        paintFist(g);
        g.restore();
        if (F.q) text(g, "ЗАМРИ!", W / 2, 150, 84 + Math.sin(now / 60) * 4, "#ffd23f");
      }
    };
    raf = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, [buf, events, offset]);

  return (
    <div ref={box} className="tv-pad" style={{ background: CAB.red }}>
      <canvas ref={canvas} data-testid="claw-canvas" aria-hidden />
      <div data-alb="claw-arena" className="pointer-events-none absolute" style={field} />
    </div>
  );
}

/** Іграшка (чи великий ведмідь) окремо: телефон, правила, підсумок */
export function ToyDoll({ look, held = false, walk = false, bear = false, size = 120, className = "" }: { look: number; held?: boolean; walk?: boolean; bear?: boolean; size?: number; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current!;
    const g = cv.getContext("2d")!;
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    cv.width = cv.height = size * dpr;
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let raf = 0;
    const draw = () => {
      if (!calm && (held || walk)) raf = requestAnimationFrame(draw);
      const now = calm ? 0 : performance.now();
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, cv.width, cv.height);
      const k = (size * dpr) / (bear ? 262 : 138);
      g.setTransform(k, 0, 0, k, (size * dpr) / 2, size * dpr * 0.95);
      if (bear) paintBear(g, look, 2);
      else paintToy(g, { look, held, walk: walk ? now / 110 : 0, t: now });
    };
    draw();
    return () => cancelAnimationFrame(raf);
  }, [look, held, walk, bear, size]);
  return <canvas ref={ref} className={`shrink-0 ${className}`} style={{ width: size, height: size }} role="img" aria-label={bear ? "ведмідь" : CLAW_LOOKS[look].name} />;
}
export function ClawDoll({ size = 120, open = 1, className = "" }: { size?: number; open?: number; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current!;
    const g = cv.getContext("2d")!;
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    cv.width = cv.height = size * dpr;
    const k = (size * dpr) / 172;
    g.setTransform(k, 0, 0, k, (size * dpr) / 2, size * dpr * 0.93);
    paintClaw(g, open, 0, 0);
  }, [size, open]);
  return <canvas ref={ref} className={`shrink-0 ${className}`} style={{ width: size, height: size }} aria-hidden />;
}
export function FingerDoll({ color, size = 120, className = "" }: { color: string; size?: number; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current!;
    const g = cv.getContext("2d")!;
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    cv.width = cv.height = size * dpr;
    const k = (size * dpr) / 172;
    g.setTransform(k, 0, 0, k, size * dpr * 0.34, size * dpr * 0.16);
    paintFinger(g, color, 0);
  }, [color, size]);
  return <canvas ref={ref} className={`shrink-0 ${className}`} style={{ width: size, height: size }} aria-hidden />;
}
