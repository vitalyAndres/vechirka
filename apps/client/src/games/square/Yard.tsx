import { useEffect, useRef, useState } from "react";
import type { Room } from "@colyseus/sdk";
import { GameMsg, SQ, SQ_EVENT as E, SQ_FLAG as F, SQ_SECTORS, sqCenter, type SqFrame, type SqPublic } from "@vechirka/shared";
import { sfx } from "../../lib/sfx";
import { Camera } from "./camera";
import { BALL_COLORS, CHALK, INK, el, noise, paintBall, paintDoll, paintYard, setFont, text, type Doll, type G } from "./paint";

/** Затримка відмальовування: буфер згладжує нерівномірний Wi-Fi */
const RENDER_DELAY = 50;

export interface SqFigure {
  name: string;
  color: string;
  head: string;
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
  r: number;
  color: string;
}
interface Pop {
  x: number;
  y: number;
  z: number;
  born: number;
  text: string;
  color: string;
}
type Ev = { t: number; type: number; x: number; y: number; v: number; seat: number };

function useFrames(room: Room) {
  const buf = useRef<SqFrame[]>([]);
  const offset = useRef<number | null>(null);
  const events = useRef<Ev[]>([]);
  useEffect(
    () =>
      room.onMessage(GameMsg.Frame, (f: SqFrame) => {
        if (!f.p || !f.q) return;
        const sample = performance.now() - f.t;
        offset.current = offset.current === null ? sample : Math.min(offset.current + 0.05, sample);
        const list = buf.current;
        if (list.length && (f.t < list[list.length - 1].t || f.r !== list[list.length - 1].r)) list.length = 0;
        list.push(f);
        if (list.length > 40) list.shift();
        for (const [type, x, y, v, seat] of f.e) events.current.push({ t: f.t, type, x: x / 100, y: y / 100, v: v / 100, seat });
        (window as unknown as { __square?: SqFrame }).__square = f;
      }),
    [room],
  );
  return { buf, offset, events };
}

const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const oneOf = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)];

interface Props {
  room: Room;
  g: SqPublic;
  figures: Map<string, SqFigure>;
}

export function Yard({ room, ...rest }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const { buf, offset, events } = useFrames(room);
  const props = useRef(rest);
  props.current = rest;
  /** Де на екрані сектори — туди прилітає альбатрос */
  const [spots, setSpots] = useState<{ left: number; top: number; width: number; height: number }[]>([]);

  useEffect(() => {
    const cv = canvas.current!;
    const g = cv.getContext("2d")!;
    const frame = box.current!;
    setFont(getComputedStyle(document.documentElement).getPropertyValue("--font-display"));
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const cam = new Camera();
    let back: { key: string; img: HTMLCanvasElement } | null = null;
    const shade = document.createElement("canvas");
    let raf = 0;
    let bits: Bit[] = [];
    let pops: Pop[] = [];
    let scars: { x: number; y: number; born: number; seed: number }[] = [];
    let trail: { x: number; y: number; z: number; born: number; kind: number }[] = [];
    const shown = new Map<string, { x: number; y: number; run: number }>();
    const squash = new Map<number, number>();
    let shakeUntil = 0;
    let round = -1;
    let last = performance.now();

    const measure = () => {
      const r = frame.getBoundingClientRect();
      const dpr = Math.min(1.5, devicePixelRatio || 1);
      cv.width = shade.width = Math.max(2, Math.round(r.width * dpr));
      cv.height = shade.height = Math.max(2, Math.round(r.height * dpr));
      cam.resize(cv.width, cv.height);
      back = null;
      setSpots(
        SQ_SECTORS.map((_, i) => {
          const c = sqCenter(i);
          const p = cam.at(c.x, c.y);
          return { left: (p.x - p.s) / dpr, top: (p.y - p.s * 0.6) / dpr, width: (p.s * 2) / dpr, height: (p.s * 1.2) / dpr };
        }),
      );
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(frame);

    const spray = (x: number, y: number, z: number, n: number, colors: string[], v: number, r: number) => {
      const now = performance.now();
      for (let i = 0; i < (calm ? n / 3 : n); i++) {
        const a = Math.random() * Math.PI * 2;
        const s = v * (0.3 + Math.random() * 0.7);
        bits.push({ x, y, z, vx: Math.cos(a) * s, vy: Math.sin(a) * s, vz: v * (0.4 + Math.random()), born: now, life: 420 + Math.random() * 420, r: r * (0.5 + Math.random()), color: oneOf(colors) });
      }
    };
    const pop = (x: number, y: number, z: number, s: string, color: string) => pops.push({ x, y, z, born: performance.now(), text: s, color });

    const play = (e: Ev) => {
      const now = performance.now();
      switch (e.type) {
        case E.hit:
          sfx.kick(e.v);
          spray(e.x, e.y, 1, 6, [CHALK, SQ_SECTORS[e.seat]?.color ?? CHALK], 2.4, 0.07);
          break;
        case E.sharp:
          sfx.ding();
          pop(e.x, e.y, 2.7, "ТОЧНО!", "#ffd23f");
          break;
        case E.bounce:
          for (const id of squash.keys()) squash.set(id, 1);
          if (e.v === 2) {
            sfx.boom();
            shakeUntil = now + 260;
            scars.push({ x: e.x, y: e.y, born: now, seed: Math.random() * 99 });
            spray(e.x, e.y, 0.1, 16, ["#8a8490", "#5d5866", CHALK], 3.6, 0.11);
            pop(e.x, e.y, 0.9, oneOf(["ГЕП!", "БАБАХ!", "ГУП!"]), "#dfe6ec");
          } else if (e.v === 1) {
            sfx.puff();
            spray(e.x, e.y, 0.2, 9, ["#fff", "#f3efe2"], 1.5, 0.09);
          } else if (e.v === 3) {
            sfx.spring();
            pop(e.x, e.y, 0.9, "ДЗИНЬ!", "#c9f27a");
          } else sfx.thud(0.4);
          break;
        case E.leap:
          pop(e.x, e.y, 1.7, "ДО СУСІДА!", "#c9f27a");
          break;
        case E.dead:
          sfx.wrong();
          spray(e.x, e.y, 0.2, 14, [CHALK, "#e5484d"], 3, 0.09);
          pop(e.x, e.y, 1.2, oneOf(["ПРОҐАВЛЕНО!", "МИМО!", "ЕХ!", "НУ ХТО ТАК ГРАЄ!"]), "#ff8a7a");
          break;
        case E.miss:
          sfx.whoosh();
          pop(e.x, e.y, 2.5, "мимо", "#cfc7da");
          break;
        case E.fizz:
          sfx.hiss();
          pop(e.x, e.y, 2.6, "ПШИК!", "#ff8a7a");
          break;
        case E.puddle:
          sfx.plop();
          spray(e.x, e.y, 0.1, 10, ["#8a5a2c", "#6b431d"], 2.2, 0.1);
          break;
        case E.boo:
          sfx.whistle();
          pop(e.x, e.y, 1.8, "СВИСТ ІЗ ЛАВКИ!", "#8fd8ff");
          break;
        case E.second:
          sfx.glass();
          pop(0, -8, 4.2, "ЩЕ ОДИН!", "#ffd23f");
          break;
      }
    };

    const quad = (x1: number, y1: number, x2: number, y2: number) => {
      const p = [cam.at(x1, y1), cam.at(x2, y1), cam.at(x2, y2), cam.at(x1, y2)];
      g.beginPath();
      p.forEach((q, i) => (i ? g.lineTo(q.x, q.y) : g.moveTo(q.x, q.y)));
      g.closePath();
    };
    const flat = (x: number, y: number, r: number) => {
      const p = cam.at(x, y);
      g.beginPath();
      g.ellipse(p.x, p.y, r * p.s, r * p.s * 0.6, 0, 0, Math.PI * 2);
      return p;
    };

    const draw = () => {
      raf = requestAnimationFrame(draw);
      const now = performance.now();
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const { g: game, figures } = props.current;
      const { twist, phase } = game;
      const key = `${cv.width}x${cv.height}-${twist}`;
      if (back?.key !== key) {
        const img = document.createElement("canvas");
        img.width = cv.width;
        img.height = cv.height;
        paintYard(img.getContext("2d")!, cam, twist);
        back = { key, img };
      }
      g.setTransform(1, 0, 0, 1, 0, 0);
      if (now < shakeUntil && !calm) g.translate((Math.random() - 0.5) * cam.h * 0.012, (Math.random() - 0.5) * cam.h * 0.012);
      g.drawImage(back.img, 0, 0);

      const list = buf.current;
      const f = list[list.length - 1];
      if (!f) return;
      if (f.r !== round) {
        round = f.r;
        scars = [];
        trail = [];
        squash.clear();
      }
      const t = now - (offset.current ?? 0) - RENDER_DELAY;
      const ready = events.current.filter((e) => e.t <= t || e.t < f.t - 1500);
      events.current = events.current.filter((e) => !ready.includes(e));
      ready.forEach(play);
      let i = list.length - 1;
      while (i > 0 && list[i - 1].t > t) i--;
      const b = list[i];
      const a = i > 0 ? list[i - 1] : b;
      const k = t >= b.t ? 1 : Math.max(0, Math.min(1, (t - a.t) / Math.max(1, b.t - a.t)));
      const live = phase === "rally";

      // Чий м'яч — сектор світиться
      const seats = new Set(b.b.filter((x) => x[6] > 0).map((x) => x[7]));
      if (live)
        for (const s of seats) {
          const { sx, sy, color } = SQ_SECTORS[s];
          quad(0, 0, sx * 5, sy * 5);
          g.globalAlpha = 0.3 + (calm ? 0 : Math.sin(now / 110) * 0.09);
          g.fillStyle = color;
          g.fill();
          g.globalAlpha = 1;
        }
      // Тріщини від свинцю
      scars = scars.filter((s) => now - s.born < 9000);
      for (const s of scars) {
        const p = cam.at(s.x, s.y);
        g.globalAlpha = Math.min(1, (9000 - (now - s.born)) / 1500);
        g.strokeStyle = "#2f2a36";
        g.lineWidth = p.s * 0.07;
        g.beginPath();
        for (let n = 0; n < 7; n++) {
          const an = (n / 7) * Math.PI * 2 + s.seed;
          const r = p.s * (0.45 + noise(s.seed + n) * 0.6);
          g.moveTo(p.x, p.y);
          g.lineTo(p.x + Math.cos(an) * r * 0.55, p.y + Math.sin(an + 0.25) * r * 0.33);
          g.lineTo(p.x + Math.cos(an + 0.15) * r, p.y + Math.sin(an + 0.15) * r * 0.6);
        }
        g.stroke();
        g.globalAlpha = 1;
      }
      // Липкі плями
      for (const [x, y, left] of b.q) {
        g.globalAlpha = Math.min(1, left / 18);
        const p = flat(x / 100, y / 100, SQ.puddle);
        g.fillStyle = "#6b431d";
        g.fill();
        for (let n = 0; n < 6; n++) {
          const an = n * 1.05 + x;
          el(g, p.x + Math.cos(an) * p.s * 0.95, p.y + Math.sin(an) * p.s * 0.55, p.s * (0.2 + noise(n + x) * 0.2), p.s * 0.17, "#6b431d", 0);
        }
        el(g, p.x - p.s * 0.2, p.y - p.s * 0.12, p.s * 0.55, p.s * 0.24, "#8a5a2c", 0);
        g.globalAlpha = 1;
      }

      // Позначки: куди впаде м'яч і скільки лишилось
      const balls = b.b.map((q) => {
        const o = a.b.find((z) => z[8] === q[8]) ?? q;
        const m = (n: number) => lerp(o[n], q[n], k) / 100;
        return { id: q[8], x: m(0), y: m(1), z: m(2), kind: q[3], mx: m(4), my: m(5), left: q[6], seat: q[7] };
      });
      const held = b.p[3]?.[3] & F.serve;
      for (const q of balls) {
        if (!live || !q.left) continue;
        const c = q.kind < 0 ? "#cbb9e8" : BALL_COLORS[q.kind];
        flat(q.mx, q.my, 0.38);
        g.fillStyle = c;
        g.globalAlpha = 0.85;
        g.fill();
        g.globalAlpha = 1;
        g.lineWidth = cam.h * 0.004;
        g.strokeStyle = INK;
        g.stroke();
        const p = flat(q.mx, q.my, 0.42 + Math.min(1.7, q.left / 900));
        g.lineWidth = p.s * 0.13;
        g.strokeStyle = INK;
        g.stroke();
        g.lineWidth = p.s * 0.07;
        g.strokeStyle = c;
        g.stroke();
      }

      // Фігури: далекі раніше
      const items: { y: number; draw: () => void }[] = [];
      const tags: (() => void)[] = [];
      const flying: (() => void)[] = [];
      game.seats.forEach((id, s) => {
        const cur = b.p[s];
        const old = a.p[s] ?? cur;
        const fig = figures.get(id);
        if (!cur || !fig) return;
        let x = lerp(old[0], cur[0], k) / 100;
        let y = lerp(old[1], cur[1], k) / 100;
        const was = shown.get(id);
        // Після розіграшу всі пішки розходяться по нових місцях
        if (was && !live) {
          const d = Math.hypot(x - was.x, y - was.y);
          const go = Math.min(1, (dt * 6.5) / (d || 1));
          x = lerp(was.x, x, go);
          y = lerp(was.y, y, go);
        }
        const v = was ? Math.hypot(x - was.x, y - was.y) / Math.max(dt, 0.001) : 0;
        const run = lerp(was?.run ?? 0, Math.min(1, v / 4.5), 0.25);
        shown.set(id, { x, y, run });
        tags.push(() => {
          const p = cam.at(x, y);
          text(g, fig.name.length > 13 ? `${fig.name.slice(0, 12)}…` : fig.name, p.x, p.y + p.s * 0.38, cam.h * 0.031);
        });
        items.push({
          y,
          draw: () => {
            const p = cam.at(x, y);
            g.save();
            g.translate(p.x, p.y);
            g.scale(p.s / 100, p.s / 100);
            g.globalAlpha = 0.3;
            el(g, 0, 0, 46, 20, "#0b0610", 0);
            g.globalAlpha = 1;
            // Під ногами — коло свого кольору
            el(g, 0, 0, 52, 24, null, 11);
            el(g, 0, 0, 52, 24, null, 6, fig.color);
            g.scale(1.12, 1.12);
            const doll: Doll = {
              color: fig.color,
              head: fig.head,
              rank: s,
              flags: live || phase === "point" ? cur[3] : 0,
              face: cur[2] / 100,
              run,
              now: calm ? 0 : now,
              charge: live ? cur[4] / 100 : 0,
              weight: game.mode === "secret" ? "#cbb9e8" : BALL_COLORS[cur[5]],
            };
            paintDoll(g, doll);
            g.restore();
          },
        });
      });
      for (const id of shown.keys()) if (!game.seats.includes(id)) shown.delete(id);
      const big = twist === "big" ? 1.75 : 1;
      for (const q of balls) {
        if (!squash.has(q.id)) squash.set(q.id, 0);
        const sq = squash.get(q.id)! * Math.max(0, 1 - dt * 9);
        squash.set(q.id, sq);
        if (live && q.left && !calm) trail.push({ x: q.x, y: q.y, z: q.z, born: now, kind: q.kind });
        flying.push(() => {
          const lift = 0.3 * big;
          const p = cam.at(q.x, q.y, q.z + lift);
          const gr = cam.at(q.x, q.y);
          if (!held || q.left) {
            // Тінь і ниточка до землі: видно висоту
            flat(q.x, q.y, (0.34 * big) / (1 + q.z * 0.12));
            g.fillStyle = "#0b061088";
            g.fill();
            if (q.z > 0.9) {
              g.setLineDash([gr.s * 0.09, gr.s * 0.13]);
              g.strokeStyle = "#ffffff88";
              g.lineWidth = gr.s * 0.035;
              g.beginPath();
              g.moveTo(gr.x, gr.y);
              g.lineTo(p.x, p.y);
              g.stroke();
              g.setLineDash([]);
            }
          }
          g.save();
          g.translate(p.x, p.y);
          paintBall(g, q.kind, 0.34 * big * p.s, calm ? 0.4 : now / (q.kind === 2 ? 900 : q.kind === 1 ? 420 : 170), sq);
          g.restore();
        });
      }
      trail = trail.filter((q) => now - q.born < 260);
      for (const q of trail) {
        const p = cam.at(q.x, q.y, q.z + 0.3);
        const age = (now - q.born) / 260;
        g.globalAlpha = 0.3 * (1 - age);
        el(g, p.x, p.y, p.s * 0.26 * (1 - age * 0.7) * big, p.s * 0.26 * (1 - age * 0.7) * big, q.kind < 0 ? "#cbb9e8" : BALL_COLORS[q.kind], 0);
      }
      g.globalAlpha = 1;
      items.sort((m, n) => m.y - n.y).forEach((q) => q.draw());
      // Імена й м'ячі поверх усіх: за капелюхом сусіда їх не загубиш
      tags.forEach((q) => q());
      flying.forEach((q) => q());

      // Крейдяний пил, пір'я, грудки
      bits = bits.filter((q) => now - q.born < q.life);
      for (const q of bits) {
        q.x += q.vx * dt;
        q.y += q.vy * dt;
        q.z = Math.max(0, q.z + q.vz * dt);
        q.vz -= 9 * dt;
        const p = cam.at(q.x, q.y, q.z);
        el(g, p.x, p.y, q.r * p.s * (1 - (now - q.born) / q.life / 2), q.r * p.s * (1 - (now - q.born) / q.life / 2), q.color, 0);
      }
      if (twist === "night") dark(balls, now);
      if (twist === "rain" && !calm) rain(now);
      if (twist === "wind" && !calm) leaves(now, b.w);
      pops = pops.filter((q) => now - q.born < 950);
      for (const q of pops) {
        const age = (now - q.born) / 950;
        const p = cam.at(q.x, q.y, q.z + (calm ? 0 : age * 0.7));
        g.globalAlpha = Math.min(1, (1 - age) * 3);
        const s = calm ? 1 : Math.min(1, age * 9) * (1 + Math.max(0, 0.25 - age));
        text(g, q.text, Math.max(cam.w * 0.12, Math.min(cam.w * 0.88, p.x)), Math.max(cam.h * 0.06, p.y), cam.h * 0.046 * s, q.color);
      }
      g.globalAlpha = 1;
    };

    const sg: G = shade.getContext("2d")!;
    /** Ліхтар згорів: темрява з дірками навколо м'яча й людей */
    const dark = (balls: { x: number; y: number; z: number }[], now: number) => {
      sg.globalCompositeOperation = "source-over";
      sg.clearRect(0, 0, shade.width, shade.height);
      sg.fillStyle = "#070817ea";
      sg.fillRect(0, 0, shade.width, shade.height);
      sg.globalCompositeOperation = "destination-out";
      const hole = (x: number, y: number, z: number, r: number) => {
        const p = cam.at(x, y, z);
        const q = sg.createRadialGradient(p.x, p.y, 0, p.x, p.y, r * p.s);
        q.addColorStop(0, "#000");
        q.addColorStop(0.55, "#000c");
        q.addColorStop(1, "#0000");
        sg.fillStyle = q;
        sg.fillRect(p.x - r * p.s, p.y - r * p.s, r * 2 * p.s, r * 2 * p.s);
      };
      for (const q of balls) hole(q.x, q.y, q.z + 0.3, 2.3 + (calm ? 0 : Math.sin(now / 90) * 0.08));
      for (const q of shown.values()) hole(q.x, q.y, 0.9, 1.75);
      g.drawImage(shade, 0, 0);
    };
    const rain = (now: number) => {
      g.strokeStyle = "#cfe0f566";
      g.lineWidth = cam.h * 0.0022;
      g.beginPath();
      for (let n = 0; n < 70; n++) {
        const x = noise(n) * cam.w * 1.1;
        const y = ((noise(n + 200) + (now / 1000) * (1.2 + noise(n + 400) * 0.6)) % 1.15) * cam.h - cam.h * 0.08;
        g.moveTo(x, y);
        g.lineTo(x - cam.h * 0.008, y + cam.h * 0.04);
      }
      g.stroke();
    };
    const leaves = (now: number, w: [number, number]) => {
      for (let n = 0; n < 16; n++) {
        const life = (noise(n + 50) + (now / 1000) * (0.16 + noise(n) * 0.12)) % 1;
        const side = noise(n + 80) * 18 - 9;
        const x = (w[0] / 100) * (life * 24 - 12) - (w[1] / 100) * side;
        const y = (w[1] / 100) * (life * 24 - 12) + (w[0] / 100) * side;
        if (y > 9 || y < -12) continue;
        const p = cam.at(x, y, 0.5 + Math.sin(now / 300 + n * 2) * 0.35 + noise(n + 9) * 1.4);
        g.save();
        g.translate(p.x, p.y);
        g.rotate(now / 260 + n);
        el(g, 0, 0, p.s * 0.2, p.s * 0.09, n % 3 ? "#e0a13a" : "#c9582f", p.s * 0.03);
        g.restore();
      }
    };

    raf = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, [buf, offset, events]);

  return (
    <div ref={box} className="absolute inset-0 overflow-hidden">
      <canvas ref={canvas} className="h-full w-full" data-testid="sq-yard" />
      {spots.map((s, i) => (
        <div key={i} data-alb={`sq-sector-${i}`} className="pointer-events-none absolute" style={s} />
      ))}
    </div>
  );
}

/** Одна картинка для правил, підсумків і телефона */
export function SqDoll({ size = 140, pick, className = "" }: { size?: number; pick: Doll | { ball: number }; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const key = JSON.stringify(pick);
  useEffect(() => {
    const cv = ref.current!;
    const k = Math.min(2, devicePixelRatio || 1);
    cv.width = cv.height = size * k;
    const g = cv.getContext("2d")!;
    const p = JSON.parse(key) as Doll | { ball: number };
    if ("ball" in p) {
      g.setTransform(k, 0, 0, k, (size * k) / 2, (size * k) / 2);
      paintBall(g, p.ball, size * 0.29, 0.5);
      return;
    }
    const s = (size * k) / 275;
    g.setTransform(s, 0, 0, s, (size * k) / 2, 258 * s);
    paintDoll(g, p);
  }, [key, size]);
  return <canvas ref={ref} className={className} style={{ width: size, height: size }} aria-hidden />;
}
