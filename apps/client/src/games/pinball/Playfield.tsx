import { useEffect, useRef } from "react";
import type { Room } from "@colyseus/sdk";
import {
  GameMsg,
  PB_ARENAS,
  PB_COLORS,
  PB_PAD,
  PB_EVENT,
  PB_GHOST,
  PB_PICKUP_R,
  PB_PORTAL_R,
  PB_POWER_LIST,
  PB_POWERS,
  PINBALL,
  type PbFrame,
  type PbPublic,
} from "@vechirka/shared";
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

type Geo = Pick<PbPublic, "w" | "h" | "walls" | "bumpers" | "targets" | "flippers" | "gates" | "ghosts" | "sectors"> &
  Partial<Pick<PbPublic, "arena" | "extras" | "effects">>;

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
    const kickHit = new Map<number, number>();
    const moverHit = new Map<number, number>();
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

      drawBoard(g, geo, W, H, now);
      const fr = around(buf.current, t);
      const lit = fr ? fr.b.l : 0;
      const ex = geo.extras;
      if (ex) {
        // Рогатки
        ex.kickers.forEach(([x1, y1, x2, y2], i) => drawKicker(g, x1, y1, x2, y2, now - (kickHit.get(i) ?? -1e9)));
        // Чорна діра
        if (ex.hole) drawHole(g, ex.hole[0], ex.hole[1], ex.hole[2], now);
        // Портали
        ex.portals.forEach(([x1, y1, x2, y2], i) => {
          const c = ["#13c2c2", "#f759ab"][i % 2];
          drawPortal(g, x1, y1, c, now, i);
          drawPortal(g, x2, y2, c, now, i + 0.5);
        });
        // Цеглини: маска з кадру; до першого кадру — усі цілі
        const k = fr?.b.k ?? -1;
        ex.bricks.forEach(([x, y, w, h], i) => (k & (1 << i) ? drawBrick(g, x, y, w, h, i) : null));
      }
      // Цілі
      geo.targets.forEach(([x, y, r], i) => drawTarget(g, x, y, r, !!(lit & (1 << i)), now));
      // Бампери
      geo.bumpers.forEach(([x, y, r]) => drawBumper(g, x, y, r, now - (bumperHit.get(`${x},${y}`) ?? -1e9)));
      // Рухомі бампери (планети або «санчата»)
      ex?.movers.forEach((m, i) => {
        const pa = fr?.a.m?.[i];
        const pb = fr?.b.m?.[i];
        const [x, y] = pb ? (pa ? [lerp(pa[0], pb[0], fr!.k), lerp(pa[1], pb[1], fr!.k)] : pb) : [m[0], m[1]];
        const since = now - (moverHit.get(i) ?? -1e9);
        if (geo.arena === "space") drawPlanet(g, x, y, m[2], i, since);
        else drawBumper(g, x, y, m[2], since);
      });
      // Бустери на полі
      fr?.b.u?.forEach(([x, y, kind]) => drawPickup(g, x, y, PB_POWERS[PB_POWER_LIST[kind]]?.emoji ?? "🎁", now));
      // Щити під фліперами
      geo.effects?.forEach((e) => {
        if (e.kind !== "shield") return;
        for (let i = 0; i < geo.sectors.length; i++) if (e.sector === null || e.sector === i) drawShield(g, geo, i, now);
      });
      // Пружини закритих секторів
      geo.gates.forEach((on, i) => on && drawGate(g, geo, i, now));
      // Злі духи в секторах гравців, що вибули
      geo.ghosts?.forEach((on, i) => on && drawGhost(g, geo, i, now));
      // Фліпери
      if (fr) {
        geo.flippers.forEach(([x, y, , sector], i) => {
          const a = lerp(fr.a.f[i] ?? fr.b.f[i], fr.b.f[i], fr.k) / 100;
          const len = (fr.b.s?.[i] ?? 100) / 100;
          drawFlipper(g, x, y, a, geo.ghosts?.[sector] ? PB_GHOST.color : (PB_COLORS[sector] ?? "#fff"), geo.gates[sector], len);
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
          drawBall(g, x, y, tr, bb[2] === 1, now);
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
        case PB_EVENT.bumper: {
          bumperHit.set(`${ev.x},${ev.y}`, now);
          const geoNow = props.current.geo;
          // Рухомий бампер: шукаємо найближчий у поточному кадрі
          const fr = buf.current[buf.current.length - 1];
          fr?.m?.forEach(([mx, my], i) => Math.hypot(mx - ev.x, my - ev.y) < 60 && moverHit.set(i, now));
          void geoNow;
          sfx.puck(0.7);
          flashes.push({ x: ev.x, y: ev.y, born: now, life: 300, color: "#ffc53d", from: 30, to: 60, width: 10 });
          break;
        }
        case PB_EVENT.kicker: {
          const ks = props.current.geo.extras?.kickers ?? [];
          ks.forEach(([x1, y1, x2, y2], i) => Math.hypot((x1 + x2) / 2 - ev.x, (y1 + y2) / 2 - ev.y) < 90 && kickHit.set(i, now));
          sfx.wall();
          flashes.push({ x: ev.x, y: ev.y, born: now, life: 250, color: "#ff85c0", from: 10, to: 40, width: 8 });
          break;
        }
        case PB_EVENT.brick:
          sfx.crack();
          flashes.push({ x: ev.x, y: ev.y, born: now, life: 400, color: "#ffd591", from: 20, to: 70, width: 10 });
          break;
        case PB_EVENT.portal:
          sfx.pop();
          flashes.push({ x: ev.x, y: ev.y, born: now, life: 450, color: "#87e8de", from: 10, to: 60, width: 9 });
          break;
        case PB_EVENT.hole:
          sfx.whoosh();
          flashes.push({ x: ev.x, y: ev.y, born: now, life: 900, color: "#9254de", from: 120, to: 10, width: 14 });
          break;
        case PB_EVENT.spit:
          sfx.boing();
          flashes.push({ x: ev.x, y: ev.y, born: now, life: 600, color: "#d3adf7", from: 10, to: 120, width: 12 });
          break;
        case PB_EVENT.power:
          sfx.pickup();
          flashes.push({ x: ev.x, y: ev.y, born: now, life: 700, color: "#95de64", from: 20, to: 130, width: 14 });
          break;
        case PB_EVENT.nudge:
          sfx.post();
          flashes.push({ x: ev.x, y: ev.y, born: now, life: 400, color: "#fff8ec", from: 30, to: 150, width: 6 });
          break;
        case PB_EVENT.shield:
          sfx.post();
          flashes.push({ x: ev.x, y: ev.y, born: now, life: 350, color: "#95de64", from: 10, to: 50, width: 8 });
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

function drawBoard(g: CanvasRenderingContext2D, geo: Geo, W: number, H: number, now: number) {
  const look = PB_ARENAS[geo.arena ?? "circus"];
  // Поле
  const grad = g.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, look.bg[0]);
  grad.addColorStop(1, look.bg[1]);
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
  // Розмітка: у космосі — мерехтливі зорі, у замку — кладка, деінде — крапочки
  if (geo.arena === "space") {
    for (let i = 0; i < 90; i++) {
      const x = (i * 197.3) % W;
      const y = (i * 131.7) % (H - 120);
      g.fillStyle = `rgba(230,244,255,${0.25 + 0.25 * Math.sin(now / 400 + i)})`;
      g.fillRect(x, y, 3, 3);
    }
  } else if (geo.arena === "castle") {
    g.strokeStyle = "rgba(255,213,145,0.06)";
    g.lineWidth = 2;
    for (let y = 40; y < H - 140; y += 40)
      for (let x = (y / 40) % 2 ? 0 : 40; x < W; x += 80) g.strokeRect(x, y, 80, 40);
  } else {
    g.fillStyle = "rgba(255,248,236,0.05)";
    for (let x = 60; x < W; x += 80)
      for (let y = 60; y < H - 160; y += 80) {
        g.beginPath();
        g.arc(x + ((y / 80) % 2) * 40, y, 2.5, 0, Math.PI * 2);
        g.fill();
      }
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
    g.strokeStyle = look.wall;
    g.lineWidth = 7;
    g.stroke();
  }
}

function drawKicker(g: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number, since: number) {
  const hot = since < 150;
  g.lineCap = "round";
  g.strokeStyle = "#0d0720";
  g.lineWidth = 18;
  g.beginPath();
  g.moveTo(x1, y1);
  g.lineTo(x2, y2);
  g.stroke();
  g.strokeStyle = hot ? "#fff1b8" : "#ff85c0";
  g.lineWidth = hot ? 12 : 9;
  g.stroke();
}

function drawHole(g: CanvasRenderingContext2D, x: number, y: number, R: number, now: number) {
  // Зона притягання — спіраль, що закручується
  g.save();
  g.translate(x, y);
  for (let k = 0; k < 3; k++) {
    g.strokeStyle = `rgba(146,84,222,${0.18 - k * 0.04})`;
    g.lineWidth = 6;
    g.beginPath();
    for (let a = 0; a < Math.PI * 4; a += 0.2) {
      const r = R * (1 - a / (Math.PI * 4));
      const t = a + now / 600 + (k * Math.PI * 2) / 3;
      a === 0 ? g.moveTo(Math.cos(t) * r, Math.sin(t) * r) : g.lineTo(Math.cos(t) * r, Math.sin(t) * r);
    }
    g.stroke();
  }
  const grad = g.createRadialGradient(0, 0, 4, 0, 0, 46);
  grad.addColorStop(0, "#000");
  grad.addColorStop(0.6, "#120338");
  grad.addColorStop(1, "rgba(146,84,222,0)");
  g.fillStyle = grad;
  g.beginPath();
  g.arc(0, 0, 46, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = "#d3adf7";
  g.lineWidth = 3;
  g.beginPath();
  g.arc(0, 0, 24, now / 300, now / 300 + Math.PI * 1.3);
  g.stroke();
  g.restore();
}

function drawPortal(g: CanvasRenderingContext2D, x: number, y: number, color: string, now: number, phase: number) {
  g.save();
  g.translate(x, y);
  g.fillStyle = hexA(color, 0.2);
  g.beginPath();
  g.arc(0, 0, PB_PORTAL_R + 8, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = color;
  g.lineWidth = 6;
  for (let k = 0; k < 2; k++) {
    g.beginPath();
    const a = now / 250 + phase * 3 + k * Math.PI;
    g.arc(0, 0, PB_PORTAL_R - k * 9, a, a + Math.PI * 1.2);
    g.stroke();
  }
  g.fillStyle = "#0d0720";
  g.beginPath();
  g.arc(0, 0, 9, 0, Math.PI * 2);
  g.fill();
  g.restore();
}

function drawBrick(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, i: number) {
  g.fillStyle = ["#d4380d", "#ad4e00", "#ad2102"][i % 3];
  g.strokeStyle = "#0d0720";
  g.lineWidth = 4;
  g.beginPath();
  g.roundRect(x, y, w, h, 4);
  g.fill();
  g.stroke();
  g.fillStyle = "rgba(255,213,145,0.35)";
  g.fillRect(x + 4, y + 4, w - 8, 4);
}

function drawPlanet(g: CanvasRenderingContext2D, x: number, y: number, r: number, i: number, since: number) {
  const hot = since < 160;
  const color = ["#ff7a45", "#36cfc9", "#ffc53d"][i % 3];
  g.fillStyle = "rgba(0,0,0,0.35)";
  g.beginPath();
  g.arc(x + 4, y + 6, r + 3, 0, Math.PI * 2);
  g.fill();
  const grad = g.createRadialGradient(x - r / 3, y - r / 3, 3, x, y, r + (hot ? 4 : 0));
  grad.addColorStop(0, hot ? "#fff" : "#fff8ec");
  grad.addColorStop(0.35, color);
  grad.addColorStop(1, "#0d0720");
  g.fillStyle = grad;
  g.strokeStyle = "#0d0720";
  g.lineWidth = 4;
  g.beginPath();
  g.arc(x, y, r + (hot ? 4 : 0), 0, Math.PI * 2);
  g.fill();
  g.stroke();
  // Кільце
  g.strokeStyle = hexA(color, 0.8);
  g.lineWidth = 3;
  g.beginPath();
  g.ellipse(x, y, r * 1.6, r * 0.45, -0.35, 0, Math.PI * 2);
  g.stroke();
}

function drawPickup(g: CanvasRenderingContext2D, x: number, y: number, emoji: string, now: number) {
  const k = 1 + 0.08 * Math.sin(now / 140);
  const yy = y + Math.sin(now / 300 + x) * 4;
  g.save();
  g.shadowColor = "#95de64";
  g.shadowBlur = 24;
  g.fillStyle = "#fff8ec";
  g.strokeStyle = "#0d0720";
  g.lineWidth = 4;
  g.beginPath();
  g.arc(x, yy, PB_PICKUP_R * k, 0, Math.PI * 2);
  g.fill();
  g.stroke();
  g.restore();
  g.strokeStyle = "#95de64";
  g.lineWidth = 3;
  g.setLineDash([6, 6]);
  g.beginPath();
  g.arc(x, yy, PB_PICKUP_R * k + 8, now / 400, now / 400 + Math.PI * 2);
  g.stroke();
  g.setLineDash([]);
  g.font = `${PB_PICKUP_R * 1.2}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`;
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText(emoji, x, yy + 2);
}

function drawShield(g: CanvasRenderingContext2D, geo: Geo, sector: number, now: number) {
  const n = geo.sectors.length || 1;
  const cx = ((sector + 0.5) * PINBALL.w) / n;
  const y = PINBALL.flipperY + PINBALL.flipperLen * Math.sin(PINBALL.flipperRest) + 18;
  g.save();
  g.shadowColor = "#95de64";
  g.shadowBlur = 18;
  g.strokeStyle = `rgba(149,222,100,${0.75 + 0.25 * Math.sin(now / 120)})`;
  g.lineWidth = 8;
  g.lineCap = "round";
  g.beginPath();
  g.moveTo(cx - PINBALL.flipperGap, y);
  g.quadraticCurveTo(cx, y + 14, cx + PINBALL.flipperGap, y);
  g.stroke();
  g.restore();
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

function drawFlipper(g: CanvasRenderingContext2D, x: number, y: number, a: number, color: string, locked: boolean, scale = 1) {
  const L = PINBALL.flipperLen * scale;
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

function drawBall(g: CanvasRenderingContext2D, x: number, y: number, trail: { x: number; y: number }[], fire = false, now = 0) {
  const r = PINBALL.ballR;
  for (let i = 0; i < trail.length - 1; i++) {
    g.globalAlpha = ((i + 1) / trail.length) * (fire ? 0.7 : 0.25);
    g.fillStyle = fire ? ["#ff4d4f", "#ff9c3a", "#ffc53d"][(i + Math.floor(now / 60)) % 3] : "#e6f4ff";
    g.beginPath();
    g.arc(trail[i].x, trail[i].y, r * (0.4 + (i / trail.length) * 0.5), 0, Math.PI * 2);
    g.fill();
  }
  g.globalAlpha = 1;
  const grad = g.createRadialGradient(x - r / 3, y - r / 3, 2, x, y, r);
  grad.addColorStop(0, "#ffffff");
  grad.addColorStop(0.5, fire ? "#ffc53d" : "#d9d9d9");
  grad.addColorStop(1, fire ? "#d4380d" : "#595959");
  g.fillStyle = grad;
  g.strokeStyle = "#0d0720";
  g.lineWidth = 2.5;
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.fill();
  g.stroke();
}
