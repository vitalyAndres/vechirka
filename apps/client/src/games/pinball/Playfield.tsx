import { useEffect, useRef } from "react";
import type { Room } from "@colyseus/sdk";
import {
  GameMsg,
  PB_ARENAS,
  PB_BOSSES,
  PB_COLORS,
  PB_EVENT,
  PB_ITEMS,
  PB_ITEM_LIST,
  PB_RULES,
  PINBALL,
  pbArena,
  pbBricks,
  pbButtons,
  pbCells,
  pbTable,
  pbWorld,
  type PbArenaId,
  type PbEvent,
  type PbFrame,
  type PbPt,
  type PbPublic,
  type PbTable,
} from "@vechirka/shared";
import { sfx } from "../../lib/sfx";
import { stageDpr } from "../../lib/stage";

const RENDER_DELAY = 45;
const INK = "#15121c";
const STEEL = "#dfe3ea";
const EMOJI = '"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
type G = CanvasRenderingContext2D;

/** Кадри від сервера, вирівняні за часом сервера */
function useFrames(room: Room) {
  const buf = useRef<PbFrame[]>([]);
  const offset = useRef<number | null>(null);
  const events = useRef<{ t: number; e: PbEvent }[]>([]);
  const paint = useRef("");
  useEffect(() => {
    const off = room.onMessage(GameMsg.Frame, (f: PbFrame) => {
      const sample = performance.now() - f.t;
      offset.current = offset.current === null ? sample : Math.min(offset.current + 0.05, sample);
      const list = buf.current;
      if (list.length && f.t < list[list.length - 1].t) list.length = 0;
      list.push(f);
      if (list.length > 40) list.shift();
      if (f.p) paint.current = f.p;
      for (const e of f.e) events.current.push({ t: f.t, e });
      (window as unknown as { __pinball?: PbFrame }).__pinball = f;
    });
    return () => off();
  }, [room]);
  return { buf, offset, events, paint };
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
const mix = (p?: number[], q?: number[], k = 0): PbPt => (q ? (p ? [lerp(p[0], q[0], k), lerp(p[1], q[1], k)] : [q[0], q[1]]) : [0, 0]);

interface Ring { x: number; y: number; born: number; life: number; color: string; from: number; to: number; width: number }
interface Bit { x: number; y: number; vx: number; vy: number; born: number; life: number; color: string; r: number }
interface Pop { x: number; y: number; born: number; text: string; color: string; size: number }

export function PlayfieldCanvas({ room, g }: { room: Room; g: PbPublic }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const { buf, offset, events, paint } = useFrames(room);
  const view = useRef(g);
  view.current = g;
  const roundKey = g.round?.number;
  useEffect(() => {
    paint.current = "";
  }, [roundKey, paint]);

  useEffect(() => {
    const el = canvas.current!;
    const c = el.getContext("2d")!;
    const back = document.createElement("canvas");
    const night = document.createElement("canvas");
    let backKey = "";
    let raf = 0;
    const rings: Ring[] = [];
    const bits: Bit[] = [];
    const pops: Pop[] = [];
    const hot = new Map<string, number>();
    const pocket = new Map<number, { at: number; color: string }>();
    const trails = new Map<number, PbPt[]>();
    const lastSound = new Map<string, number>();
    let shake = 0;
    let bossHit = 0;

    const play = (name: string, gap: number, fn: () => void) => {
      const now = performance.now();
      if (now - (lastSound.get(name) ?? 0) < gap) return;
      lastSound.set(name, now);
      fn();
    };
    const colorOf = (seat: number) => PB_COLORS[seat] ?? STEEL;
    const burst = (x: number, y: number, color: string, n: number, v: number, r = 6) => {
      if (calm()) return;
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2;
        const s = v * (0.35 + Math.random() * 0.65);
        bits.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, born: performance.now(), life: 350 + Math.random() * 350, color, r: r * (0.5 + Math.random() * 0.7) });
      }
    };
    const ring = (x: number, y: number, color: string, from: number, to: number, life: number, width: number) => rings.push({ x, y, color, from, to, life, width, born: performance.now() });

    const effect = ([type, x, y, seat, value]: PbEvent) => {
      const now = performance.now();
      const color = colorOf(seat);
      const E = PB_EVENT;
      switch (type) {
        case E.flip:
          return play("flip", 55, () => sfx.wall());
        case E.bumper:
          hot.set(near(x, y), now);
          ring(x, y, color, 24, 56, 280, 8);
          return play("bumper", 50, () => sfx.puck(0.75));
        case E.peg:
          return play("peg", 60, () => sfx.cup());
        case E.mill:
          return play("mill", 90, () => sfx.knock());
        case E.spring:
          ring(x, y, STEEL, 8, 38, 240, 7);
          return play("spring", 90, () => sfx.boing());
        case E.shield:
          ring(x, y, color, 10, 60, 320, 9);
          return play("shield", 90, () => sfx.shieldHit());
        case E.goal: {
          const own = seat < 0;
          const t = pbTable(view.current.seats.length);
          const k = t.seats.findIndex((i) => Math.hypot(t.sides[i].m[0] - x, t.sides[i].m[1] - y) < 80);
          pocket.set(k, { at: now, color: own ? "#ffffff" : color });
          ring(x, y, own ? STEEL : color, 20, 150, 600, 16);
          burst(x, y, own ? STEEL : color, own ? 8 : 26, 420);
          if (value > 0) pops.push({ x, y: y - 20, born: now, text: `+${value}`, color, size: 58 });
          if (!own && !calm()) shake = now + 160;
          return play("goal", 90, () => (own ? sfx.plop() : sfx.ding()));
        }
        case E.spawn:
          ring(x, y, STEEL, 34, 10, 300, 6);
          return play("spawn", 120, () => sfx.pop());
        case E.coin:
          pops.push({ x, y, born: now, text: `+${value}`, color: "#ffd84d", size: 34 });
          return play("coin", 60, () => sfx.coin());
        case E.brick:
          burst(x, y, color, 12, 300, 8);
          return play("brick", 60, () => sfx.crack());
        case E.boss:
          bossHit = now;
          pops.push({ x: x + (Math.random() - 0.5) * 90, y: y - 70, born: now, text: `−${value}`, color, size: 46 });
          burst(x, y, color, 8, 340);
          return play("boss", 80, () => sfx.thud(0.9));
        case E.bossSpit:
          bossHit = now;
          return play("bossSpit", 200, () => sfx.cannon());
        case E.bossDown:
          for (let i = 0; i < 4; i++) ring(x, y, ["#ffd84d", "#ffffff", color, "#ff8126"][i], 30, 220 + i * 90, 700 + i * 150, 20);
          burst(x, y, "#ffd84d", 60, 700, 10);
          if (!calm()) shake = now + 500;
          return play("bossDown", 500, () => sfx.boom());
        case E.item:
          ring(x, y, color, 20, 110, 500, 12);
          return play("item", 60, () => sfx.pickup());
        case E.portal:
          ring(x, y, "#ffffff", 8, 52, 380, 7);
          return play("portal", 120, () => sfx.whoosh());
        case E.hole:
          ring(x, y, "#9fd4ee", 110, 10, 600, 10);
          return play("hole", 120, () => sfx.whoosh());
        case E.spit:
          ring(x, y, "#9fd4ee", 10, 100, 400, 10);
          return play("spit", 120, () => sfx.spring());
        case E.boom:
          ring(x, y, "#ffb347", 20, 220, 550, 26);
          ring(x, y, "#ffffff", 10, 130, 350, 14);
          burst(x, y, "#ff8126", 40, 620, 10);
          if (value > 0) pops.push({ x, y: y - 24, born: now, text: "−2", color: "#ffffff", size: 60 });
          if (!calm()) shake = now + 420;
          return play("boom", 200, () => sfx.boom());
        case E.nudge:
          ring(x, y, color, 40, 170, 350, 7);
          if (!calm()) shake = now + 140;
          return play("nudge", 120, () => sfx.thud(0.7));
        case E.blast:
          for (let i = 0; i < 3; i++) ring(x, y, "#ffffff", 20 + i * 30, 230 + i * 40, 420 + i * 90, 7);
          return play("blast", 200, () => sfx.puff());
        case E.snipe:
          ring(x, y, color, 10, 80, 350, 10);
          return play("snipe", 100, () => sfx.shot());
        case E.split:
          ring(x, y, color, 10, 90, 380, 10);
          return play("split", 100, () => sfx.surprise());
      }
    };
    const near = (x: number, y: number) => `${Math.round(x / 8)},${Math.round(y / 8)}`;

    const draw = () => {
      raf = requestAnimationFrame(draw);
      const v = view.current;
      const n = v.seats.length;
      if (!v.round || n < 2) return;
      const { arena, rule } = v.round;
      const boss = rule === "boss";
      const dpr = stageDpr();
      const w = Math.round(el.clientWidth * dpr);
      const h = Math.round(el.clientHeight * dpr);
      if (!w || !h) return;
      if (el.width !== w || el.height !== h) [el.width, el.height] = [w, h];
      const scale = w / PINBALL.w;
      const now = performance.now();
      const t = offset.current === null ? 0 : now - offset.current - RENDER_DELAY;
      const table = pbTable(n);
      const parts = pbArena(n, arena, rule);
      const key = `${w}x${h}/${n}/${arena}/${boss}`;
      if (key !== backKey) {
        backKey = key;
        [back.width, back.height] = [w, h];
        const b = back.getContext("2d")!;
        b.setTransform(scale, 0, 0, scale, 0, 0);
        drawTable(b, table, arena);
        (window as unknown as { __pinballTable?: PbTable }).__pinballTable = table;
      }
      while (events.current.length && events.current[0].t <= t) {
        const q = events.current.shift()!;
        if (t - q.t < 500) effect(q.e);
      }
      const fr = around(buf.current, t);
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.clearRect(0, 0, w, h);
      if (shake > now) c.translate(Math.sin(now / 13) * 5 * scale, Math.cos(now / 17) * 5 * scale);
      // Хитавиця: стіл видно нахиленим
      if (fr?.b.g) c.translate((fr.b.g[0] / 100) * 9 * scale, (fr.b.g[1] / 100) * 9 * scale);
      c.drawImage(back, 0, 0);
      c.transform(scale, 0, 0, scale, 0, 0);

      if (rule === "paint" && paint.current) drawPaint(c, table, paint.current);
      // Лузи, що спалахують від гола
      for (const [seat, p] of pocket) {
        const q = (now - p.at) / 700;
        if (q >= 1 || seat < 0) pocket.delete(seat);
        else drawApron(c, table, seat, p.color, 1 - q);
      }
      if (parts.hole) drawHole(c, parts.hole, now);
      parts.portals.forEach(([x1, y1, x2, y2], i) => {
        const col = ["#7ee0c6", "#ffb0d0", "#ffd98a", "#a8c8ff"][i % 4];
        drawPortal(c, x1, y1, col, now);
        drawPortal(c, x2, y2, col, now);
      });
      if (fr?.b.k) drawBricks(c, n, fr.b.k);
      fr?.b.c?.forEach(([x, y, val]) => drawCoin(c, x, y, val, now));
      parts.pegs.forEach(([x, y, r]) => drawPeg(c, x, y, r));
      parts.bumpers.forEach(([x, y, r]) => drawBumper(c, x, y, r, now - (hot.get(near(x, y)) ?? -1e9)));
      parts.movers.forEach((m, i) => {
        const [x, y] = fr?.b.m ? mix(fr.a.m?.[i], fr.b.m[i], fr.k) : [m[0], m[1]];
        const since = Math.min(...[...hot].filter(([k]) => Math.hypot(Number(k.split(",")[0]) * 8 - x, Number(k.split(",")[1]) * 8 - y) < 60).map(([, at]) => now - at), 1e9);
        drawBumper(c, x, y, m[2], since, true);
      });
      if (parts.mill) drawMill(c, parts.mill, (fr?.b.r ?? 0) / 100);
      fr?.b.u?.forEach(([x, y, kind]) => drawItem(c, x, y, PB_ITEMS[PB_ITEM_LIST[kind]].emoji, now));

      // Фліпери
      table.seats.forEach((k, seat) => {
        const s = table.sides[k];
        const { axis, first } = pbButtons(s);
        const id = v.seats[seat];
        const e = v.effects[id] ?? {};
        const live = (until?: number) => !!until;
        if (v.closed[seat] || live(e.shield)) drawShield(c, table, seat, v.closed[seat] ? "#9aa0ad" : PB_COLORS[seat], now);
        for (const [j, dir] of [1, -1].entries()) {
          const [x, y] = pbWorld(s, -dir * table.gap, -PINBALL.inset);
          const phi = Math.atan2(s.u[1], s.u[0]);
          const rest = phi + (dir === 1 ? PINBALL.rest : Math.PI - PINBALL.rest);
          const a = fr ? lerp(fr.a.f[seat * 2 + j] ?? fr.b.f[seat * 2 + j], fr.b.f[seat * 2 + j], fr.k) / 100 : rest;
          const isFirst = (dir === 1) === (first === "l");
          const len = table.flipLen * ((fr?.b.s ?? 0) & (1 << seat) ? 1.24 : 1);
          drawFlipper(c, x, y, a, len, live(e.freeze) ? "#bfe6f5" : v.closed[seat] ? "#7b7f89" : PB_COLORS[seat], axis === "x" ? (isFirst ? Math.PI : 0) : isFirst ? -Math.PI / 2 : Math.PI / 2);
        }
        if (live(e.freeze)) label(c, "🧊", ...pbWorld(s, 0, -PINBALL.inset - 34), 40);
        if (live(e.swap)) label(c, "🙃", ...pbWorld(s, 0, -PINBALL.inset - 34), 40);
        if (live(e.sniper)) label(c, "🎯", ...pbWorld(s, 0, -PINBALL.inset - 34), 40);
      });

      if (boss && fr?.b.z) {
        const z = fr.b.z;
        const [x, y] = mix(fr.a.z, z, fr.k);
        if (z[2] > 0) drawBoss(c, x, y, PB_BOSSES[v.round.boss].look, now, now - bossHit);
      }

      const R = PINBALL.ballR * (v.round.twist === "giant" ? 1.65 : 1);
      const lights: PbPt[] = [];
      const alive = new Set<number>();
      fr?.b.b.forEach(([id, bx, by, owner, flags, fuse]) => {
        const p = fr.a.b.find((q) => q[0] === id);
        const jump = !p || Math.hypot(bx - p[1], by - p[2]) > 90;
        const [x, y] = jump ? [bx, by] : [lerp(p[1], bx, fr.k), lerp(p[2], by, fr.k)];
        alive.add(id);
        lights.push([x, y]);
        let tr = trails.get(id);
        if (!tr) trails.set(id, (tr = []));
        if (jump) tr.length = 0;
        tr.push([x, y]);
        if (tr.length > 12) tr.shift();
        drawBall(c, x, y, flags & 2 ? PINBALL.bombR * (R / PINBALL.ballR) : R, tr, owner, flags, fuse, now);
      });
      for (const id of trails.keys()) if (!alive.has(id)) trails.delete(id);

      if (v.round.twist === "dark" && v.phase === "play") {
        const m = Math.round(w / 2);
        if (night.width !== m) [night.width, night.height] = [m, Math.round(h / 2)];
        const q = night.getContext("2d")!;
        q.globalCompositeOperation = "source-over";
        q.setTransform(1, 0, 0, 1, 0, 0);
        q.clearRect(0, 0, night.width, night.height);
        q.setTransform(m / PINBALL.w, 0, 0, m / PINBALL.w, 0, 0);
        q.beginPath();
        table.sides.forEach((s, i) => (i ? q.lineTo(...s.b) : q.moveTo(...s.b)));
        q.closePath();
        q.fillStyle = "rgba(8,7,14,0.88)";
        q.fill();
        q.globalCompositeOperation = "destination-out";
        const hole = (x: number, y: number, r: number) => {
          const gr = q.createRadialGradient(x, y, r * 0.35, x, y, r);
          gr.addColorStop(0, "#000");
          gr.addColorStop(1, "rgba(0,0,0,0)");
          q.fillStyle = gr;
          q.fillRect(x - r, y - r, r * 2, r * 2);
        };
        lights.forEach(([x, y]) => hole(x, y, 160));
        if (boss && fr?.b.z) hole(fr.b.z[0], fr.b.z[1], 165);
        table.seats.forEach((k) => hole(...pbWorld(table.sides[k], 0, -PINBALL.inset), 165));
        c.drawImage(night, 0, 0, PINBALL.w, PINBALL.h);
      }

      for (let i = rings.length - 1; i >= 0; i--) {
        const f = rings[i];
        // Кадр міг початися трохи раніше, ніж з'явилося кільце: від'ємний радіус зупинив би малювання
        const q = Math.max(0, (now - f.born) / f.life);
        if (q >= 1) {
          rings.splice(i, 1);
          continue;
        }
        c.globalAlpha = 1 - q;
        c.strokeStyle = f.color;
        c.lineWidth = f.width * (1 - q) + 1;
        c.beginPath();
        c.arc(f.x, f.y, lerp(f.from, f.to, 1 - (1 - q) ** 2), 0, Math.PI * 2);
        c.stroke();
      }
      for (let i = bits.length - 1; i >= 0; i--) {
        const f = bits[i];
        const age = now - f.born;
        if (age >= f.life) {
          bits.splice(i, 1);
          continue;
        }
        const s = (age / 1000) * (1 - (age / f.life) * 0.4);
        c.globalAlpha = 1 - (age / f.life) ** 2;
        c.fillStyle = f.color;
        c.beginPath();
        c.arc(f.x + f.vx * s, f.y + f.vy * s, f.r, 0, Math.PI * 2);
        c.fill();
      }
      for (let i = pops.length - 1; i >= 0; i--) {
        const f = pops[i];
        const q = (now - f.born) / 950;
        if (q >= 1) {
          pops.splice(i, 1);
          continue;
        }
        c.globalAlpha = q < 0.7 ? 1 : (1 - q) / 0.3;
        c.font = `900 ${f.size * (q < 0.12 ? 0.7 + q * 2.5 : 1)}px Nunito, system-ui, sans-serif`;
        c.textAlign = "center";
        c.textBaseline = "middle";
        c.lineJoin = "round";
        c.lineWidth = 10;
        c.strokeStyle = INK;
        const y = Math.max(40, f.y - q * 56);
        c.strokeText(f.text, f.x, y);
        c.fillStyle = f.color;
        c.fillText(f.text, f.x, y);
      }
      c.globalAlpha = 1;
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [buf, offset, events, paint]);

  return <canvas ref={canvas} className="block h-full w-full" data-testid="playfield" data-alb="pinball-field" role="img" aria-label={g.round ? `${PB_RULES[g.round.rule].title}, арена ${PB_ARENAS[g.round.arena].title}` : "Стіл"} />;
}

// ---------- Стіл ----------

function shade(hex: string, k: number) {
  const n = parseInt(hex.slice(1), 16);
  const to = k > 0 ? 255 : 0;
  const q = Math.abs(k);
  const ch = [16, 8, 0].map((s) => Math.round(((n >> s) & 255) * (1 - q) + to * q));
  return `rgb(${ch.join(",")})`;
}

function path(g: G, pts: PbPt[], close = true) {
  g.beginPath();
  pts.forEach((p, i) => (i ? g.lineTo(...p) : g.moveTo(...p)));
  if (close) g.closePath();
}

/** Нерухоме: грані пагорба, горизонталі, лузи, борти */
export function drawTable(g: G, t: PbTable, arena: PbArenaId) {
  const look = PB_ARENAS[arena];
  const outer = t.sides.map((s) => s.b);
  g.lineJoin = "round";
  g.lineCap = "round";
  // Борт
  path(g, outer);
  g.strokeStyle = INK;
  g.lineWidth = 34;
  g.stroke();
  g.strokeStyle = look.rim;
  g.lineWidth = 24;
  g.stroke();
  // Грані: світло падає згори ліворуч
  t.sides.forEach((s) => {
    path(g, [t.c, s.a, s.b]);
    g.fillStyle = shade(look.felt, -(s.d[0] * 0.55 + s.d[1] * 0.83) * 0.13);
    g.fill();
    g.strokeStyle = g.fillStyle;
    g.lineWidth = 1;
    g.stroke();
  });
  // Горизонталі — видно, що це пагорб
  g.strokeStyle = look.line;
  for (const q of [0.2, 0.38, 0.55, 0.71]) {
    path(g, outer.map(([x, y]): PbPt => [t.c[0] + (x - t.c[0]) * q, t.c[1] + (y - t.c[1]) * q]));
    g.lineWidth = 3;
    g.stroke();
  }
  // Лузи й глухі стіни
  t.sides.forEach((s, k) => {
    const right = t.corners[k];
    const left = t.corners[(k + 1) % t.sides.length];
    if (s.seat === null) {
      path(g, [s.a, left, right, s.b]);
      g.fillStyle = shade(look.felt, -0.35);
      g.fill();
      // Пружина
      const [ax, ay] = left;
      const [bx, by] = right;
      const steps = Math.max(6, Math.round(Math.hypot(bx - ax, by - ay) / 26));
      g.strokeStyle = INK;
      g.lineWidth = 15;
      path(g, [left, right], false);
      g.stroke();
      g.strokeStyle = look.rim;
      g.lineWidth = 8;
      g.stroke();
      g.strokeStyle = shade(look.felt, 0.35);
      g.lineWidth = 5;
      g.beginPath();
      for (let i = 0; i <= steps; i++) {
        const q = i / steps;
        const o = i % 2 ? 26 : 12;
        g[i ? "lineTo" : "moveTo"](lerp(ax, bx, q) + s.d[0] * o, lerp(ay, by, q) + s.d[1] * o);
      }
      g.stroke();
      return;
    }
    const pl = pbWorld(s, -t.gap, -PINBALL.inset);
    const pr = pbWorld(s, t.gap, -PINBALL.inset);
    const color = PB_COLORS[s.seat];
    for (const poly of [[s.a, left, pl, pbWorld(s, -t.gap, 0)], [s.b, right, pr, pbWorld(s, t.gap, 0)]]) {
      path(g, poly);
      g.fillStyle = color;
      g.fill();
    }
    // Сама луза
    path(g, [pl, pr, pbWorld(s, t.gap, 0), pbWorld(s, -t.gap, 0)]);
    g.fillStyle = shade(look.felt, -0.6);
    g.fill();
    for (const line of [[left, pl], [pr, right]] as [PbPt, PbPt][]) {
      path(g, line, false);
      g.strokeStyle = INK;
      g.lineWidth = 15;
      g.stroke();
      g.strokeStyle = look.rim;
      g.lineWidth = 8;
      g.stroke();
    }
  });
  t.corners.forEach(([x, y]) => drawPeg(g, x, y, 12));
}

function drawApron(g: G, t: PbTable, seat: number, color: string, k: number) {
  const i = t.seats[seat];
  const s = t.sides[i];
  path(g, [s.a, t.corners[(i + 1) % t.sides.length], pbWorld(s, -t.gap, -PINBALL.inset), pbWorld(s, t.gap, -PINBALL.inset), t.corners[i], s.b]);
  g.globalAlpha = k * 0.85;
  g.fillStyle = color;
  g.fill();
  g.globalAlpha = 1;
}

/** Фарба: клітинки зливаються в плями, бо кола трохи більші за клітинку */
function drawPaint(g: G, t: PbTable, paint: string) {
  const cells = pbCells(t.seats.length);
  g.save();
  path(g, t.sides.flatMap((s, k) => (s.seat === null ? [t.corners[k], t.corners[(k + 1) % t.sides.length]] : [t.corners[k], pbWorld(s, t.gap, -PINBALL.inset), pbWorld(s, -t.gap, -PINBALL.inset), t.corners[(k + 1) % t.sides.length]])));
  g.clip();
  g.globalAlpha = 0.9;
  for (let seat = 0; seat < t.seats.length; seat++) {
    const ch = String(seat);
    if (!paint.includes(ch)) continue;
    g.beginPath();
    cells.forEach(([x, y], i) => {
      if (paint[i] !== ch) return;
      const r = 27 + ((i * 7) % 5);
      g.moveTo(x + r, y);
      g.arc(x, y, r, 0, Math.PI * 2);
    });
    g.fillStyle = PB_COLORS[seat];
    g.fill();
  }
  g.restore();
}

// ---------- Деталі ----------

function disc(g: G, x: number, y: number, r: number, fill: string, line = INK, width = 4) {
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.fillStyle = fill;
  g.fill();
  if (width) {
    g.strokeStyle = line;
    g.lineWidth = width;
    g.stroke();
  }
}

function label(g: G, text: string, x: number, y: number, size: number) {
  g.font = `${size}px ${EMOJI}`;
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillStyle = "#fff";
  g.fillText(text, x, y + size * 0.06);
}

function drawPeg(g: G, x: number, y: number, r: number) {
  disc(g, x + 3, y + 4, r + 2, "rgba(0,0,0,.35)", INK, 0);
  disc(g, x, y, r, "#f3ead6", INK, 4);
  disc(g, x - r * 0.25, y - r * 0.25, r * 0.3, "#fff", INK, 0);
}

function drawBumper(g: G, x: number, y: number, r: number, since: number, moving = false) {
  const q = Math.max(0, 1 - since / 200);
  const R = r + q * 6;
  disc(g, x + 5, y + 8, r + 5, "rgba(0,0,0,.35)", INK, 0);
  disc(g, x, y, R, q > 0 ? "#fff3c4" : moving ? "#ffb52e" : "#f4493f", INK, 5);
  disc(g, x, y, R * 0.66, "#fbf3df", INK, 0);
  // Спиці, щоб видно було, що це механізм
  g.strokeStyle = moving ? "#c97a00" : "#a92620";
  g.lineWidth = 4;
  g.beginPath();
  for (let k = 0; k < 3; k++) {
    const a = (k * Math.PI) / 3 + x * 0.01;
    g.moveTo(x - Math.cos(a) * R * 0.5, y - Math.sin(a) * R * 0.5);
    g.lineTo(x + Math.cos(a) * R * 0.5, y + Math.sin(a) * R * 0.5);
  }
  g.stroke();
  disc(g, x, y, R * 0.24, INK, INK, 0);
}

function drawMill(g: G, [x, y, len, , arms]: [number, number, number, number, number], a0: number) {
  g.lineCap = "round";
  for (const [color, width, off] of [["rgba(0,0,0,.35)", 24, 7], [INK, 26, 0], ["#f1c453", 17, 0]] as const) {
    g.strokeStyle = color;
    g.lineWidth = width;
    g.beginPath();
    for (let k = 0; k < arms; k++) {
      const a = a0 + (k * 2 * Math.PI) / arms;
      g.moveTo(x + off, y + off);
      g.lineTo(x + Math.cos(a) * len + off, y + Math.sin(a) * len + off);
    }
    g.stroke();
  }
  disc(g, x, y, 24, "#b4452f", INK, 5);
  disc(g, x, y, 7, INK, INK, 0);
}

function drawHole(g: G, [x, y, R]: [number, number, number], now: number) {
  g.save();
  g.translate(x, y);
  g.lineCap = "round";
  for (let k = 0; k < 4; k++) {
    g.beginPath();
    for (let a = 0; a < 5.2; a += 0.25) {
      const r = R * (1 - a / 6.2);
      const t = a * 1.25 + now / 420 + (k * Math.PI) / 2;
      g[a ? "lineTo" : "moveTo"](Math.cos(t) * r, Math.sin(t) * r);
    }
    g.strokeStyle = `rgba(159,212,238,${0.5 - k * 0.07})`;
    g.lineWidth = 7 - k;
    g.stroke();
  }
  disc(g, 0, 0, 32, "#06131d", "#9fd4ee", 5);
  g.restore();
}

function drawPortal(g: G, x: number, y: number, color: string, now: number) {
  const r = PINBALL.portalR;
  disc(g, x, y, r + 5, color, INK, 5);
  disc(g, x, y, r - 4, "#1a0f08", INK, 0);
  g.strokeStyle = color;
  g.lineWidth = 4;
  g.beginPath();
  g.arc(x, y, r * 0.5, now / 260, now / 260 + 4);
  g.stroke();
}

function drawBricks(g: G, n: number, up: string) {
  pbBricks(n).forEach(([x1, y1, x2, y2, seat], i) => {
    if (up[i] !== "1") return;
    g.lineCap = "round";
    g.strokeStyle = INK;
    g.lineWidth = 25;
    path(g, [[x1, y1], [x2, y2]], false);
    g.stroke();
    g.strokeStyle = PB_COLORS[seat];
    g.lineWidth = 17;
    g.stroke();
    g.strokeStyle = "rgba(255,255,255,.45)";
    g.lineWidth = 4;
    const [px, py] = [(y2 - y1) / 12, -(x2 - x1) / 12];
    path(g, [[x1 + px * 0.6, y1 + py * 0.6], [x2 + px * 0.6, y2 + py * 0.6]], false);
    g.stroke();
  });
}

function drawCoin(g: G, x: number, y: number, v: number, now: number) {
  const r = PINBALL.coinR * (v > 1 ? 1.3 : 1);
  const turn = calm() ? 1 : Math.abs(Math.cos(now / 480 + x));
  g.save();
  g.translate(x, y);
  g.scale(0.35 + 0.65 * turn, 1);
  disc(g, 0, 0, r, v > 1 ? "#ffb52e" : "#ffd84d", INK, 4);
  disc(g, 0, 0, r * 0.55, v > 1 ? "#fff0a8" : "#ffeb99", INK, 0);
  g.restore();
}

function drawItem(g: G, x: number, y: number, emoji: string, now: number) {
  const r = PINBALL.itemR;
  const k = calm() ? 0 : Math.sin(now / 240 + x) * 3;
  disc(g, x + 4, y + 8, r, "rgba(0,0,0,.35)", INK, 0);
  g.save();
  g.translate(x, y + k);
  g.rotate(Math.PI / 4);
  g.beginPath();
  g.roundRect(-r * 0.86, -r * 0.86, r * 1.72, r * 1.72, 9);
  g.fillStyle = "#fdf6e6";
  g.fill();
  g.strokeStyle = INK;
  g.lineWidth = 5;
  g.stroke();
  g.restore();
  label(g, emoji, x, y + k, r * 1.25);
}

function drawShield(g: G, t: PbTable, seat: number, color: string, now: number) {
  const s = t.sides[t.seats[seat]];
  const a = pbWorld(s, -t.gap - 6, 2);
  const b = pbWorld(s, t.gap + 6, 2);
  const m = pbWorld(s, 0, 2 - 16 - Math.sin(now / 130) * 3);
  g.lineCap = "round";
  for (const [col, w] of [[INK, 18], ["#fff", 11], [color, 5]] as const) {
    g.strokeStyle = col;
    g.lineWidth = w;
    g.beginPath();
    g.moveTo(...a);
    g.quadraticCurveTo(...m, ...b);
    g.stroke();
  }
}

function drawFlipper(g: G, x: number, y: number, a: number, L: number, color: string, mark: number) {
  const R = PINBALL.flipperR;
  const shape = () => {
    g.beginPath();
    g.moveTo(0, -R - 5);
    g.lineTo(L, -R + 2);
    g.arc(L, 0, R - 2, -Math.PI / 2, Math.PI / 2);
    g.lineTo(0, R + 5);
    g.arc(0, 0, R + 5, Math.PI / 2, Math.PI * 1.5);
    g.closePath();
  };
  g.save();
  g.translate(x + 4, y + 7);
  g.rotate(a);
  shape();
  g.fillStyle = "rgba(0,0,0,.35)";
  g.fill();
  g.restore();
  g.save();
  g.translate(x, y);
  g.rotate(a);
  shape();
  g.fillStyle = color;
  g.fill();
  g.strokeStyle = INK;
  g.lineWidth = 5;
  g.stroke();
  g.strokeStyle = "rgba(255,255,255,.55)";
  g.lineWidth = 3;
  g.beginPath();
  g.moveTo(16, -2);
  g.lineTo(L - 8, -1);
  g.stroke();
  g.rotate(-a);
  // Стрілка — така сама, як на кнопці телефона
  g.rotate(mark);
  g.beginPath();
  g.moveTo(8, 0);
  g.lineTo(-5, -7);
  g.lineTo(-5, 7);
  g.closePath();
  g.fillStyle = "#fff";
  g.fill();
  g.strokeStyle = INK;
  g.lineWidth = 2;
  g.stroke();
  g.restore();
}

function drawBall(g: G, x: number, y: number, r: number, trail: PbPt[], owner: number, flags: number, fuse: number, now: number) {
  const color = PB_COLORS[owner] ?? STEEL;
  const fire = !!(flags & 1);
  const bomb = !!(flags & 2);
  const aim = !!(flags & 4);
  g.lineCap = "round";
  for (let i = 1; i < trail.length; i++) {
    const q = i / trail.length;
    g.globalAlpha = q * (fire || aim ? 0.95 : 0.55);
    g.strokeStyle = fire ? (i % 2 ? "#ff8126" : "#ffd84d") : color;
    g.lineWidth = r * 1.7 * q;
    g.beginPath();
    g.moveTo(...trail[i - 1]);
    g.lineTo(...trail[i]);
    g.stroke();
  }
  g.globalAlpha = 1;
  if (bomb) {
    const hurry = fuse < 35;
    const blink = hurry && Math.floor(now / 110) % 2 === 0;
    disc(g, x, y, r + 7, blink ? "#ffffff" : color, INK, 4);
    disc(g, x, y, r, blink ? "#f4493f" : "#23202b", INK, 0);
    g.strokeStyle = hurry ? "#ffd84d" : "#ff8126";
    g.lineWidth = 5;
    g.beginPath();
    g.arc(x, y, r * 0.6, -Math.PI / 2, -Math.PI / 2 + (Math.PI * 2 * fuse) / 100);
    g.stroke();
    const [sx, sy] = [x + r * 0.9, y - r * 1.1];
    disc(g, sx, sy, 5 + Math.random() * 5, "#ffd84d", "#ff8126", 3);
    return;
  }
  if (fire) disc(g, x, y, r + 6, "#ffd84d", "#ff8126", 5);
  disc(g, x, y, r + 1, "#fff", INK, 4);
  disc(g, x, y, r - 3.5, color, INK, 0);
  disc(g, x - r * 0.3, y - r * 0.32, r * 0.3, "rgba(255,255,255,.9)", INK, 0);
}

// ---------- Боси ----------

export function drawBoss(g: G, x: number, y: number, look: "dumpling" | "pumpkin" | "pot", now: number, since: number) {
  const R = PINBALL.bossR;
  const hurt = Math.max(0, 1 - since / 220);
  const still = calm();
  const sq = still ? 0 : Math.sin(now / 260) * 0.03 + hurt * 0.12;
  g.save();
  g.translate(x, y);
  g.beginPath();
  g.ellipse(6, 12, R + 6, R + 2, 0, 0, Math.PI * 2);
  g.fillStyle = "rgba(0,0,0,.35)";
  g.fill();
  g.scale(1 + sq, 1 - sq);
  g.lineJoin = "round";
  g.strokeStyle = INK;
  g.lineWidth = 7;
  const flash = hurt > 0.5;
  if (look === "dumpling") {
    // Защипи по краю
    g.beginPath();
    for (let k = 0; k <= 18; k++) {
      const a = (k / 18) * Math.PI * 2;
      const r = R + (k % 2 ? 9 : -3);
      g[k ? "lineTo" : "moveTo"](Math.cos(a) * r, Math.sin(a) * r);
    }
    g.closePath();
    g.fillStyle = flash ? "#fff" : "#e8cf9d";
    g.fill();
    g.stroke();
    disc(g, 0, 2, R * 0.82, flash ? "#fff" : "#f8e8c4", INK, 0);
  } else if (look === "pumpkin") {
    g.fillStyle = "#4d8b31";
    g.beginPath();
    g.roundRect(-10, -R - 20, 20, 34, 6);
    g.fill();
    g.stroke();
    for (const [dx, w] of [[-38, 40], [38, 40], [0, 46]] as const) {
      g.beginPath();
      g.ellipse(dx, 0, w, R, 0, 0, Math.PI * 2);
      g.fillStyle = flash ? "#fff" : dx ? "#e96a14" : "#ff8a2b";
      g.fill();
      g.stroke();
    }
  } else {
    // Каструля згори збоку: вушка, кришка підстрибує
    for (const s of [-1, 1]) {
      g.beginPath();
      g.roundRect(s * R - 14, -12, 28, 30, 10);
      g.fillStyle = "#8f1f1c";
      g.fill();
      g.stroke();
    }
    g.beginPath();
    g.roundRect(-R + 4, -R * 0.55, R * 2 - 8, R * 1.45, 26);
    g.fillStyle = flash ? "#fff" : "#d7352e";
    g.fill();
    g.stroke();
    const lid = still ? 0 : Math.abs(Math.sin(now / 170)) * 9;
    g.beginPath();
    g.ellipse(0, -R * 0.56, R - 4, 20, 0, 0, Math.PI * 2);
    g.fillStyle = "#b3264b";
    g.fill();
    g.stroke();
    g.beginPath();
    g.ellipse(0, -R * 0.62 - lid, R - 8, 19, 0, Math.PI, Math.PI * 2);
    g.fillStyle = "#e9e3d6";
    g.fill();
    g.stroke();
    disc(g, 0, -R * 0.9 - lid, 9, "#23202b", INK, 0);
  }
  // Обличчя: сердиті брови, рот відкривається від удару
  const [ex, ey] = [26, -8];
  for (const s of [-1, 1]) {
    disc(g, s * ex, ey, 14, "#fff", INK, 5);
    disc(g, s * ex + Math.cos(now / 700) * 4, ey + 3, 6, INK, INK, 0);
    g.beginPath();
    g.moveTo(s * (ex + 18), ey - 24);
    g.lineTo(s * (ex - 14), ey - 14);
    g.lineWidth = 8;
    g.stroke();
  }
  g.beginPath();
  g.ellipse(0, 34, 24, 8 + hurt * 12, 0, 0, Math.PI * 2);
  g.fillStyle = "#5a1020";
  g.fill();
  g.lineWidth = 5;
  g.stroke();
  g.fillStyle = "#fff";
  g.fillRect(-14, 28 - hurt * 8, 9, 8);
  g.fillRect(6, 28 - hurt * 8, 9, 8);
  g.restore();
}
