import { useEffect, useRef } from "react";
import type { Room } from "@colyseus/sdk";
import { GameMsg, PB_COLORS, PB_PAD, PB_EVENT, PB_GHOST, PINBALL, type PbFrame, type PbPublic } from "@vechirka/shared";
import { sfx } from "../../lib/sfx";

const RENDER_DELAY = 45;
export { PB_PAD } from "@vechirka/shared";

interface Ev {
  t: number;
  type: number;
  x: number;
  y: number;
}

/** Кадри від сервера, вирівняні за часом сервера (як у хокеї й танчиках) */
function useFrames(room: Room) {
  const buf = useRef<PbFrame[]>([]);
  const offset = useRef<number | null>(null);
  const events = useRef<Ev[]>([]);
  useEffect(() => {
    const off = room.onMessage(GameMsg.Frame, (f: PbFrame) => {
      const sample = performance.now() - f.t;
      offset.current = offset.current === null ? sample : Math.min(offset.current + 0.05, sample);
      const list = buf.current;
      if (list.length && f.t < list[list.length - 1].t) list.length = 0;
      list.push(f);
      if (list.length > 40) list.shift();
      for (const [type, x, y] of f.e) events.current.push({ t: f.t, type, x, y });
      (window as unknown as { __pinball?: PbFrame }).__pinball = f;
    });
    return () => off();
  }, [room]);
  return { buf, offset, events };
}

function around(list: PbFrame[], t: number) {
  if (!list.length) return null;
  let i = list.length - 1;
  while (i > 0 && list[i - 1].t > t) i--;
  const b = list[i];
  const a = i > 0 ? list[i - 1] : b;
  if (a === b || t >= b.t) return { a: b, b, k: 0 };
  return { a, b, k: Math.max(0, Math.min(1, (t - a.t) / Math.max(1, b.t - a.t))) };
}

const lerp = (a: number, b: number, k: number) => a + (b - a) * k;

type Geo = Pick<PbPublic, "w" | "h" | "walls" | "bumpers" | "targets" | "flippers" | "gates" | "ghosts" | "sectors">;

interface Flash {
  x: number;
  y: number;
  born: number;
  life: number;
  color: string;
  from: number;
  to: number;
  width: number;
}

export function PlayfieldCanvas({ room, geo, dim }: { room: Room; geo: Geo; dim?: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const { buf, offset, events } = useFrames(room);
  const props = useRef({ geo, dim });
  props.current = { geo, dim };

  useEffect(() => {
    const el = canvas.current!;
    const g = el.getContext("2d")!;
    let raf = 0;
    const flashes: Flash[] = [];
    const bumperHit = new Map<string, number>();
    const trails: { x: number; y: number }[][] = [];
    let lastFlip = 0;

    const draw = () => {
      raf = requestAnimationFrame(draw);
      const { geo, dim } = props.current;
      const W = geo.w || PINBALL.w;
      const H = geo.h || PINBALL.h;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const cw = el.clientWidth;
      const ch = el.clientHeight;
      if (el.width !== Math.round(cw * dpr) || el.height !== Math.round(ch * dpr)) {
        el.width = Math.round(cw * dpr);
        el.height = Math.round(ch * dpr);
      }
      if (!el.width || !el.height) return;
      const scale = el.width / (W + PB_PAD * 2);
      const now = performance.now();
      const t = offset.current === null ? 0 : now - offset.current - RENDER_DELAY;
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, el.width, el.height);
      g.setTransform(scale, 0, 0, scale, PB_PAD * scale, PB_PAD * scale);

      while (events.current.length && events.current[0].t <= t) {
        const ev = events.current.shift()!;
        if (t - ev.t > 500) continue;
        effect(ev, now);
      }

      drawBoard(g, geo, W, H);
      const fr = around(buf.current, t);
      const lit = fr ? fr.b.l : 0;
      // Цілі
      geo.targets.forEach(([x, y, r], i) => drawTarget(g, x, y, r, !!(lit & (1 << i)), now));
      // Бампери
      geo.bumpers.forEach(([x, y, r]) => drawBumper(g, x, y, r, now - (bumperHit.get(`${x},${y}`) ?? -1e9)));
      // Пружини закритих секторів
      geo.gates.forEach((on, i) => on && drawGate(g, geo, i, now));
      // Злі духи в секторах гравців, що вибули
      geo.ghosts?.forEach((on, i) => on && drawGhost(g, geo, i, now));
      // Фліпери
      if (fr) {
        geo.flippers.forEach(([x, y, , sector], i) => {
          const a = lerp(fr.a.f[i] ?? fr.b.f[i], fr.b.f[i], fr.k) / 100;
          drawFlipper(g, x, y, a, geo.ghosts?.[sector] ? PB_GHOST.color : (PB_COLORS[sector] ?? "#fff"), geo.gates[sector]);
        });
        // Кульки
        fr.b.b.forEach((bb, i) => {
          const ba = fr.a.b[i];
          const jump = !ba || Math.hypot(bb[0] - ba[0], bb[1] - ba[1]) > 80;
          const x = jump ? bb[0] : lerp(ba[0], bb[0], fr.k);
          const y = jump ? bb[1] : lerp(ba[1], bb[1], fr.k);
          const tr = (trails[i] ??= []);
          if (jump) tr.length = 0;
          tr.push({ x, y });
          if (tr.length > 7) tr.shift();
          drawBall(g, x, y, tr);
        });
        trails.length = fr.b.b.length;
      } else geo.flippers.forEach(([x, y, dir, sector]) => drawFlipper(g, x, y, dir === 1 ? PINBALL.flipperRest : Math.PI - PINBALL.flipperRest, PB_COLORS[sector], false));

      for (let i = flashes.length - 1; i >= 0; i--) {
        const f = flashes[i];
        const q = (now - f.born) / f.life;
        if (q >= 1) {
          flashes.splice(i, 1);
          continue;
        }
        g.globalAlpha = 1 - q;
        g.strokeStyle = f.color;
        g.lineWidth = f.width * (1 - q);
        g.beginPath();
        g.arc(f.x, f.y, lerp(f.from, f.to, 1 - (1 - q) * (1 - q)), 0, Math.PI * 2);
        g.stroke();
      }
      g.globalAlpha = 1;
      if (dim) {
        g.fillStyle = "rgba(13,7,32,0.55)";
        g.fillRect(-PB_PAD, -PB_PAD, W + PB_PAD * 2, H + PB_PAD * 2);
      }
    };

    const effect = (ev: Ev, now: number) => {
      switch (ev.type) {
        case PB_EVENT.bumper:
          bumperHit.set(`${ev.x},${ev.y}`, now);
          sfx.puck(0.7);
          flashes.push({ x: ev.x, y: ev.y, born: now, life: 300, color: "#ffc53d", from: 30, to: 60, width: 10 });
          break;
        case PB_EVENT.target:
          sfx.pop();
          flashes.push({ x: ev.x, y: ev.y, born: now, life: 400, color: "#fff1b8", from: 16, to: 46, width: 8 });
          break;
        case PB_EVENT.bank:
          sfx.ding();
          flashes.push({ x: ev.x, y: ev.y, born: now, life: 900, color: "#ffc53d", from: 20, to: 260, width: 18 });
          break;
        case PB_EVENT.flip:
          if (now - lastFlip > 60) {
            sfx.wall();
            lastFlip = now;
          }
          break;
        case PB_EVENT.drain:
          sfx.boing();
          flashes.push({ x: ev.x, y: ev.y, born: now, life: 700, color: "#ff4d4f", from: 20, to: 140, width: 16 });
          break;
        case PB_EVENT.save:
          sfx.join();
          flashes.push({ x: ev.x, y: ev.y, born: now, life: 700, color: "#95de64", from: 20, to: 140, width: 16 });
          break;
        case PB_EVENT.launch:
          sfx.whoosh();
          break;
        case PB_EVENT.gate:
          sfx.post();
          flashes.push({ x: ev.x, y: ev.y, born: now, life: 300, color: "#b37feb", from: 10, to: 40, width: 8 });
          break;
      }
    };

    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [buf, offset, events]);

  return <canvas ref={canvas} className="block h-full w-full" data-testid="playfield" data-alb="pinball-field" />;
}

function drawBoard(g: CanvasRenderingContext2D, geo: Geo, W: number, H: number) {
  // Поле
  const grad = g.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, "#2b1d52");
  grad.addColorStop(1, "#1b1035");
  g.fillStyle = grad;
  g.beginPath();
  g.moveTo(0, 220);
  g.lineTo(220, 0);
  g.lineTo(W - 220, 0);
  g.lineTo(W, 220);
  g.lineTo(W, H + PB_PAD);
  g.lineTo(0, H + PB_PAD);
  g.closePath();
  g.fill();
  // Зірочки-розмітка
  g.fillStyle = "rgba(255,248,236,0.05)";
  for (let x = 60; x < W; x += 80)
    for (let y = 60; y < H - 160; y += 80) {
      g.beginPath();
      g.arc(x + ((y / 80) % 2) * 40, y, 2.5, 0, Math.PI * 2);
      g.fill();
    }
  // Сектори: кольорова підсвітка зони кожного гравця
  const n = geo.sectors.length || 1;
  const S = W / n;
  for (let i = 0; i < n; i++) {
    const sg = g.createLinearGradient(0, PINBALL.flipperY - 260, 0, H);
    sg.addColorStop(0, "rgba(0,0,0,0)");
    sg.addColorStop(1, hexA(PB_COLORS[i], 0.35));
    g.fillStyle = sg;
    g.fillRect(i * S, PINBALL.flipperY - 260, S, H - PINBALL.flipperY + 260 + PB_PAD);
  }
  // Стіни
  g.lineCap = "round";
  for (const [x1, y1, x2, y2] of geo.walls) {
    g.strokeStyle = "#0d0720";
    g.lineWidth = 16;
    g.beginPath();
    g.moveTo(x1, y1);
    g.lineTo(x2, y2);
    g.stroke();
    g.strokeStyle = "#e6d5ff";
    g.lineWidth = 7;
    g.stroke();
  }
}

function hexA(hex: string, a: number) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

function drawBumper(g: CanvasRenderingContext2D, x: number, y: number, r: number, since: number) {
  const hot = since < 160;
  g.fillStyle = "rgba(0,0,0,0.35)";
  g.beginPath();
  g.arc(x + 4, y + 6, r + 4, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = hot ? "#fff1b8" : "#ff4d8d";
  g.strokeStyle = "#0d0720";
  g.lineWidth = 5;
  g.beginPath();
  g.arc(x, y, r + (hot ? 4 : 0), 0, Math.PI * 2);
  g.fill();
  g.stroke();
  g.fillStyle = hot ? "#ffc53d" : "#ffd6e7";
  g.beginPath();
  g.arc(x, y, r * 0.55, 0, Math.PI * 2);
  g.fill();
  g.stroke();
  g.fillStyle = "#0d0720";
  g.font = `900 ${r * 0.6}px Nunito, system-ui, sans-serif`;
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText("10", x, y + 1);
}

function drawTarget(g: CanvasRenderingContext2D, x: number, y: number, r: number, lit: boolean, now: number) {
  if (lit) {
    g.fillStyle = `rgba(255,197,61,${0.25 + 0.15 * Math.sin(now / 150 + x)})`;
    g.beginPath();
    g.arc(x, y, r + 12, 0, Math.PI * 2);
    g.fill();
  }
  g.fillStyle = lit ? "#ffc53d" : "#3b2873";
  g.strokeStyle = lit ? "#fff8ec" : "#7c5cc4";
  g.lineWidth = 4;
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.fill();
  g.stroke();
  g.fillStyle = lit ? "#0d0720" : "#7c5cc4";
  g.font = `${r}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`;
  g.textAlign = "center";
  g.textBaseline = "middle";
  if (lit) g.fillText("⭐", x, y + 1);
}

function drawFlipper(g: CanvasRenderingContext2D, x: number, y: number, a: number, color: string, locked: boolean) {
  const L = PINBALL.flipperLen;
  const R = PINBALL.flipperR;
  g.save();
  g.translate(x, y);
  g.rotate(a);
  g.fillStyle = "rgba(0,0,0,0.35)";
  g.beginPath();
  g.roundRect(-R + 3, -R + 6, L + R * 2, R * 2, R);
  g.fill();
  g.fillStyle = locked ? "#595959" : color;
  g.strokeStyle = "#0d0720";
  g.lineWidth = 4;
  g.beginPath();
  // Товстіший біля осі, тонший на кінці
  g.moveTo(0, -R - 3);
  g.lineTo(L, -R + 3);
  g.arc(L, 0, R - 3, -Math.PI / 2, Math.PI / 2);
  g.lineTo(0, R + 3);
  g.arc(0, 0, R + 3, Math.PI / 2, Math.PI * 1.5);
  g.closePath();
  g.fill();
  g.stroke();
  g.fillStyle = "#fff8ec";
  g.beginPath();
  g.arc(0, 0, 4, 0, Math.PI * 2);
  g.fill();
  g.restore();
}

function drawGate(g: CanvasRenderingContext2D, geo: Geo, sector: number, now: number) {
  const n = geo.sectors.length || 1;
  const cx = ((sector + 0.5) * PINBALL.w) / n;
  const y = PINBALL.flipperY + PINBALL.flipperLen * Math.sin(PINBALL.flipperRest) + 18;
  const x1 = cx - PINBALL.flipperGap;
  const x2 = cx + PINBALL.flipperGap;
  // Пружина-зигзаг
  g.strokeStyle = "#b37feb";
  g.lineWidth = 6;
  g.lineJoin = "round";
  g.beginPath();
  const steps = 12;
  for (let i = 0; i <= steps; i++) {
    const x = lerp(x1, x2, i / steps);
    const yy = y + (i % 2 ? -8 : 8) * (0.8 + 0.2 * Math.sin(now / 120));
    if (i === 0) g.moveTo(x, y);
    else g.lineTo(x, i === steps ? y : yy);
  }
  g.stroke();
}

function drawGhost(g: CanvasRenderingContext2D, geo: Geo, sector: number, now: number) {
  const n = geo.sectors.length || 1;
  const cx = ((sector + 0.5) * PINBALL.w) / n;
  const y = PINBALL.flipperY + 72 + Math.sin(now / 300 + sector) * 6;
  const x = cx + Math.sin(now / 700 + sector * 2) * 14;
  g.save();
  g.shadowColor = PB_GHOST.color;
  g.shadowBlur = 24;
  g.globalAlpha = 0.9;
  g.font = "56px serif";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText(PB_GHOST.emoji, x, y);
  g.restore();
}

function drawBall(g: CanvasRenderingContext2D, x: number, y: number, trail: { x: number; y: number }[]) {
  const r = PINBALL.ballR;
  for (let i = 0; i < trail.length - 1; i++) {
    g.globalAlpha = ((i + 1) / trail.length) * 0.25;
    g.fillStyle = "#e6f4ff";
    g.beginPath();
    g.arc(trail[i].x, trail[i].y, r * (0.4 + (i / trail.length) * 0.5), 0, Math.PI * 2);
    g.fill();
  }
  g.globalAlpha = 1;
  const grad = g.createRadialGradient(x - r / 3, y - r / 3, 2, x, y, r);
  grad.addColorStop(0, "#ffffff");
  grad.addColorStop(0.5, "#d9d9d9");
  grad.addColorStop(1, "#595959");
  g.fillStyle = grad;
  g.strokeStyle = "#0d0720";
  g.lineWidth = 2.5;
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.fill();
  g.stroke();
}
