import { useEffect, useRef } from "react";
import type { Room } from "@colyseus/sdk";
import { AVATARS, GameMsg, TANKS, TANKS_BLAST, TANKS_EVENT, TANKS_PAD, TANKS_POWERS, TANKS_POWER_LIST, TANK_COLORS, type TanksFrame, type TanksMode, type TanksWall } from "@vechirka/shared";
import { sfx } from "../../lib/sfx";
import { stageDpr } from "../../lib/stage";

/** Затримка відмальовування: буфер згладжує нерівномірний Wi-Fi */
const RENDER_DELAY = 50;
/** Відступ навколо лабіринту */
export const ARENA_PAD = TANKS_PAD;
const EMOJI_FONT = `"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`;

export interface ArenaTank {
  color: number;
  name: string;
  avatar: number | null;
  /** Емодзі замість аватарки (боти) */
  emoji?: string;
}

interface Ev {
  t: number;
  type: number;
  x: number;
  y: number;
}

/** Кадри від сервера, вирівняні за часом сервера (як у хокеї) */
function useFrames(room: Room) {
  const buf = useRef<TanksFrame[]>([]);
  const offset = useRef<number | null>(null);
  const events = useRef<Ev[]>([]);
  useEffect(() => {
    const off = room.onMessage(GameMsg.Frame, (f: TanksFrame) => {
      const now = performance.now();
      const sample = now - f.t;
      offset.current = offset.current === null ? sample : Math.min(offset.current + 0.05, sample);
      const list = buf.current;
      if (list.length && f.t < list[list.length - 1].t) list.length = 0;
      list.push(f);
      if (list.length > 40) list.shift();
      for (const [type, x, y] of f.e) events.current.push({ t: f.t, type, x, y });
      (window as unknown as { __tanks?: TanksFrame }).__tanks = f;
    });
    return () => off();
  }, [room]);
  return { buf, offset, events };
}

/** Два кадри навколо моменту t і частка між ними */
function around(list: TanksFrame[], t: number): { a: TanksFrame; b: TanksFrame; k: number } | null {
  if (!list.length) return null;
  let i = list.length - 1;
  while (i > 0 && list[i - 1].t > t) i--;
  const b = list[i];
  const a = i > 0 ? list[i - 1] : b;
  if (a === b || t >= b.t) return { a: b, b, k: 0 };
  return { a, b, k: Math.max(0, Math.min(1, (t - a.t) / Math.max(1, b.t - a.t))) };
}

const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
function lerpAngle(a: number, b: number, k: number) {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return a + d * k;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  born: number;
  life: number;
  color: string;
  size: number;
}
interface Ring {
  x: number;
  y: number;
  born: number;
  life: number;
  color: string;
  from: number;
  to: number;
  width: number;
}

export function ArenaCanvas({
  room,
  w,
  h,
  walls,
  tanks,
  mode,
  dim,
}: {
  room: Room;
  w: number;
  h: number;
  walls: TanksWall[];
  tanks: ArenaTank[];
  mode?: TanksMode | null;
  /** Притемнити поле (заставки поверх) */
  dim?: boolean;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const { buf, offset, events } = useFrames(room);
  const props = useRef({ w, h, walls, tanks, mode, dim });
  props.current = { w, h, walls, tanks, mode, dim };

  useEffect(() => {
    const el = canvas.current!;
    const g = el.getContext("2d")!;
    let raf = 0;
    const particles: Particle[] = [];
    const rings: Ring[] = [];
    const trails = new Map<number, { x: number; y: number }[]>();
    let lastRicochet = 0;
    // «Темна ніч»: окреме полотно з дірками від фар
    const dark = document.createElement("canvas");
    let floor: { key: string; img: HTMLCanvasElement } | null = null;

    const draw = () => {
      raf = requestAnimationFrame(draw);
      const { w: W, h: H, walls, tanks, mode, dim } = props.current;
      if (!W || !H) return;
      const dpr = stageDpr();
      const cw = el.clientWidth;
      const ch = el.clientHeight;
      if (el.width !== Math.round(cw * dpr) || el.height !== Math.round(ch * dpr)) {
        el.width = Math.round(cw * dpr);
        el.height = Math.round(ch * dpr);
        floor = null;
      }
      if (!el.width || !el.height) return;
      const scale = el.width / (W + ARENA_PAD * 2);
      const now = performance.now();
      const t = offset.current === null ? 0 : now - offset.current - RENDER_DELAY;

      // Підлога зі стінами малюється раз на лабіринт
      const key = `${el.width}x${el.height}:${walls.length}:${walls[walls.length - 1]?.join(",")}:${walls[0]?.join(",")}:${W}`;
      if (!floor || floor.key !== key) floor = { key, img: renderFloor(el.width, el.height, scale, W, H, walls) };
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, el.width, el.height);
      g.drawImage(floor.img, 0, 0);
      g.setTransform(scale, 0, 0, scale, ARENA_PAD * scale, ARENA_PAD * scale);

      // Події, що «настали» для глядача
      while (events.current.length && events.current[0].t <= t) {
        const ev = events.current.shift()!;
        if (t - ev.t > 500) continue; // застарілі (вкладка спала) — пропускаємо
        spawnEffect(ev, now);
      }

      const fr = around(buf.current, t);
      if (fr) {
        const { a, b, k } = fr;
        // Ящики з бонусами
        for (const [x, y, p] of b.c) drawCrate(g, x, y, p, now);
        for (const [x, y, armed] of b.m ?? []) drawMine(g, x, y, !!armed, now);
        // Танки: спершу підбиті (під живими)
        const list = b.k.map((kb, i) => {
          const ka = a.k[i] && a.k[i][0] === kb[0] ? a.k[i] : kb;
          const jump = Math.hypot(kb[1] - ka[1], kb[2] - ka[2]) > 60;
          const kk = jump ? 1 : k;
          return {
            color: kb[0],
            x: lerp(ka[1], kb[1], kk),
            y: lerp(ka[2], kb[2], kk),
            a: lerpAngle(ka[3] / 100, kb[3] / 100, kk),
            flags: kb[4],
          };
        });
        for (const tk of list) if (!(tk.flags & 1)) drawWreck(g, tk.x, tk.y, tk.a, now);
        for (const tk of list) if (tk.flags & 1) drawTank(g, tk, tanks.find((x) => x.color === tk.color), now);
        // Снаряди
        const prev = new Map(a.b.map((x) => [x[0], x]));
        const seen = new Set<number>();
        for (const bb of b.b) {
          const ba = prev.get(bb[0]);
          const x = ba && Math.hypot(bb[1] - ba[1], bb[2] - ba[2]) < 40 ? lerp(ba[1], bb[1], k) : bb[1];
          const y = ba && Math.hypot(bb[1] - ba[1], bb[2] - ba[2]) < 40 ? lerp(ba[2], bb[2], k) : bb[2];
          seen.add(bb[0]);
          let tr = trails.get(bb[0]);
          if (!tr) trails.set(bb[0], (tr = []));
          tr.push({ x, y });
          if (tr.length > 6) tr.shift();
          drawBullet(g, x, y, bb[3], tr, TANK_COLORS[bb[4]] ?? "#1b1035");
        }
        for (const id of trails.keys()) if (!seen.has(id)) trails.delete(id);
        if (mode === "night" && !dim) {
          dark.width = el.width;
          dark.height = el.height;
          const n = dark.getContext("2d")!;
          n.fillStyle = "rgba(10,6,28,0.95)";
          n.fillRect(0, 0, dark.width, dark.height);
          n.globalCompositeOperation = "destination-out";
          n.setTransform(scale, 0, 0, scale, ARENA_PAD * scale, ARENA_PAD * scale);
          const hole = (x: number, y: number, r: number) => {
            const gr = n.createRadialGradient(x, y, r * 0.35, x, y, r);
            gr.addColorStop(0, "#000");
            gr.addColorStop(1, "transparent");
            n.fillStyle = gr;
            n.beginPath();
            n.arc(x, y, r, 0, Math.PI * 2);
            n.fill();
          };
          for (const tk of list) {
            if (!(tk.flags & 1)) continue;
            hole(tk.x, tk.y, 80);
            hole(tk.x + Math.cos(tk.a) * 70, tk.y + Math.sin(tk.a) * 70, 75);
          }
          for (const bb of b.b) hole(bb[1], bb[2], 34);
          for (const r of rings) hole(r.x, r.y, r.to * 1.6);
          g.save();
          g.setTransform(1, 0, 0, 1, 0, 0);
          g.drawImage(dark, 0, 0);
          g.restore();
        }
        for (const [x, y, left] of b.s ?? []) drawBomb(g, x, y, left / 100, now);
        for (const [color, x, y] of b.d ?? []) drawDrone(g, x, y, TANK_COLORS[color] ?? "#fff", now);
        // Імена над танками
        for (const tk of list) if (tk.flags & 1) drawTag(g, tk.x, tk.y, tanks.find((x) => x.color === tk.color));
      }

      // Ефекти
      for (let i = rings.length - 1; i >= 0; i--) {
        const r = rings[i];
        const q = (now - r.born) / r.life;
        if (q >= 1) {
          rings.splice(i, 1);
          continue;
        }
        g.globalAlpha = 1 - q;
        g.strokeStyle = r.color;
        g.lineWidth = r.width * (1 - q);
        g.beginPath();
        g.arc(r.x, r.y, lerp(r.from, r.to, 1 - (1 - q) * (1 - q)), 0, Math.PI * 2);
        g.stroke();
      }
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        const q = (now - p.born) / p.life;
        if (q >= 1) {
          particles.splice(i, 1);
          continue;
        }
        const s = (now - p.born) / 1000;
        const x = p.x + p.vx * s * (1 - q / 2);
        const y = p.y + p.vy * s * (1 - q / 2);
        g.globalAlpha = 1 - q;
        g.fillStyle = p.color;
        g.beginPath();
        g.arc(x, y, p.size * (1 - q * 0.5), 0, Math.PI * 2);
        g.fill();
      }
      g.globalAlpha = 1;

      if (dim) {
        g.fillStyle = "rgba(13,7,32,0.55)";
        g.fillRect(-ARENA_PAD, -ARENA_PAD, W + ARENA_PAD * 2, H + ARENA_PAD * 2);
      }
    };

    const spawnEffect = (ev: Ev, now: number) => {
      const burstOf = (n: number, colors: string[], speed: number, life: number, size: number) => {
        for (let i = 0; i < n; i++) {
          const ang = Math.random() * Math.PI * 2;
          const v = speed * (0.3 + Math.random() * 0.7);
          particles.push({ x: ev.x, y: ev.y, vx: Math.cos(ang) * v, vy: Math.sin(ang) * v, born: now, life: life * (0.6 + Math.random() * 0.6), color: colors[i % colors.length], size });
        }
      };
      switch (ev.type) {
        case TANKS_EVENT.fire:
          sfx.shot();
          rings.push({ x: ev.x, y: ev.y, born: now, life: 160, color: "#fff1b8", from: 4, to: 16, width: 6 });
          break;
        case TANKS_EVENT.bounce:
          if (now - lastRicochet > 45) {
            sfx.ricochet();
            lastRicochet = now;
          }
          burstOf(4, ["#fff8ec", "#ffc53d"], 120, 220, 2.2);
          break;
        case TANKS_EVENT.boom:
          sfx.boom();
          rings.push({ x: ev.x, y: ev.y, born: now, life: 500, color: "#ff7a45", from: 10, to: 70, width: 14 });
          rings.push({ x: ev.x, y: ev.y, born: now, life: 700, color: "#fff1b8", from: 4, to: 45, width: 8 });
          burstOf(26, ["#ff4d4f", "#ffc53d", "#ff9c3a", "#3b2873", "#595959"], 240, 900, 5);
          break;
        case TANKS_EVENT.shield:
          sfx.shieldHit();
          rings.push({ x: ev.x, y: ev.y, born: now, life: 450, color: "#5cdbd3", from: TANKS.tankR + 4, to: TANKS.tankR + 30, width: 8 });
          break;
        case TANKS_EVENT.crack:
          sfx.wall();
          burstOf(16, ["#2b1d52", "#8d7cc4", "#fff8ec"], 170, 700, 5);
          break;
        case TANKS_EVENT.pickup:
          sfx.pickup();
          burstOf(14, ["#ffc53d", "#fff8ec", "#95de64"], 160, 600, 3);
          break;
      }
    };

    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [buf, offset, events]);

  return <canvas ref={canvas} className="block h-full w-full" data-testid="arena" data-alb="tanks-arena" />;
}

/** Підлога, сітка й стіни — в окреме полотно */
function renderFloor(pw: number, ph: number, scale: number, W: number, H: number, walls: TanksWall[]) {
  const c = document.createElement("canvas");
  c.width = pw;
  c.height = ph;
  const g = c.getContext("2d")!;
  g.setTransform(scale, 0, 0, scale, ARENA_PAD * scale, ARENA_PAD * scale);
  // Пісок
  const grad = g.createLinearGradient(0, 0, W, H);
  grad.addColorStop(0, "#f6e7c8");
  grad.addColorStop(1, "#e9d3a6");
  g.fillStyle = grad;
  g.beginPath();
  g.roundRect(-ARENA_PAD / 2, -ARENA_PAD / 2, W + ARENA_PAD, H + ARENA_PAD, 18);
  g.fill();
  // Ледь помітна сітка клітинок
  g.strokeStyle = "rgba(122,86,32,0.09)";
  g.lineWidth = 2;
  for (let x = TANKS.cell; x < W; x += TANKS.cell) {
    g.beginPath();
    g.moveTo(x, 0);
    g.lineTo(x, H);
    g.stroke();
  }
  for (let y = TANKS.cell; y < H; y += TANKS.cell) {
    g.beginPath();
    g.moveTo(0, y);
    g.lineTo(W, y);
    g.stroke();
  }
  // Плямки, щоб не було пласко (детерміновані — від розміру)
  let seed = W * 7 + H;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  g.fillStyle = "rgba(122,86,32,0.07)";
  for (let i = 0; i < (W * H) / 9000; i++) {
    g.beginPath();
    g.arc(rnd() * W, rnd() * H, 3 + rnd() * 9, 0, Math.PI * 2);
    g.fill();
  }
  // Тінь стін
  g.fillStyle = "rgba(60,36,8,0.22)";
  for (const [x, y, w, h] of walls) {
    g.beginPath();
    g.roundRect(x + 3, y + 5, w, h, 4);
    g.fill();
  }
  // Стіни
  g.fillStyle = "#2b1d52";
  for (const [x, y, w, h] of walls) {
    g.beginPath();
    g.roundRect(x, y, w, h, 4);
    g.fill();
  }
  g.fillStyle = "rgba(255,255,255,0.12)";
  for (const [x, y, w, h] of walls) {
    g.fillRect(x + 1.5, y + 1.5, Math.max(0, w - 3), Math.min(2.5, h - 3));
  }
  return c;
}

function drawTank(g: CanvasRenderingContext2D, tk: { color: number; x: number; y: number; a: number; flags: number }, who: ArenaTank | undefined, now: number) {
  const R = TANKS.tankR;
  const color = TANK_COLORS[tk.color] ?? "#fff";
  // Турбо: вогник позаду
  if (tk.flags & 4) {
    g.save();
    g.translate(tk.x, tk.y);
    g.rotate(tk.a);
    const f = 0.7 + 0.3 * Math.sin(now / 40);
    g.fillStyle = "#ffc53d";
    g.beginPath();
    g.moveTo(-R, -6);
    g.lineTo(-R - 16 * f, 0);
    g.lineTo(-R, 6);
    g.fill();
    g.restore();
  }
  g.save();
  g.translate(tk.x, tk.y);
  // Тінь
  g.fillStyle = "rgba(60,36,8,0.25)";
  g.beginPath();
  g.ellipse(3, 5, R * 1.05, R * 0.95, 0, 0, Math.PI * 2);
  g.fill();
  g.rotate(tk.a);
  // Гусениці
  g.fillStyle = "#1b1035";
  g.beginPath();
  g.roundRect(-R, -R, R * 2, R * 0.55, 4);
  g.roundRect(-R, R * 0.45, R * 2, R * 0.55, 4);
  g.fill();
  g.strokeStyle = "rgba(255,255,255,0.25)";
  g.lineWidth = 1.5;
  for (let i = -R + 4; i < R; i += 6) {
    g.beginPath();
    g.moveTo(i, -R + 1);
    g.lineTo(i, -R * 0.45 - 1);
    g.moveTo(i, R * 0.45 + 1);
    g.lineTo(i, R - 1);
    g.stroke();
  }
  // Корпус
  g.fillStyle = color;
  g.strokeStyle = "#1b1035";
  g.lineWidth = 3;
  g.beginPath();
  g.roundRect(-R * 0.85, -R * 0.62, R * 1.7, R * 1.24, 5);
  g.fill();
  g.stroke();
  // Гармата
  g.fillStyle = "#1b1035";
  g.beginPath();
  g.roundRect(0, -3.5, R * 1.45, 7, 2);
  g.fill();
  g.fillStyle = color;
  g.beginPath();
  g.roundRect(2, -1.8, R * 1.3, 3.6, 1.5);
  g.fill();
  // Башта
  g.rotate(-tk.a);
  g.fillStyle = color;
  g.beginPath();
  g.arc(0, 0, R * 0.55, 0, Math.PI * 2);
  g.fill();
  g.stroke();
  const face = who?.emoji ?? (who?.avatar != null ? AVATARS[who.avatar]?.emoji : null);
  if (face) {
    g.font = `${R * 0.7}px ${EMOJI_FONT}`;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(face, 0, 1.5);
  }
  g.restore();
  // Щит
  if (tk.flags & 2) {
    const p = 0.5 + 0.5 * Math.sin(now / 180);
    g.strokeStyle = `rgba(92,219,211,${0.55 + p * 0.35})`;
    g.lineWidth = 3.5;
    g.beginPath();
    g.arc(tk.x, tk.y, R + 7 + p * 2, 0, Math.PI * 2);
    g.stroke();
    g.fillStyle = "rgba(92,219,211,0.12)";
    g.fill();
  }
}

function drawWreck(g: CanvasRenderingContext2D, x: number, y: number, a: number, now: number) {
  const R = TANKS.tankR;
  g.save();
  g.translate(x, y);
  g.rotate(a + 0.3);
  g.fillStyle = "rgba(27,16,53,0.55)";
  g.beginPath();
  g.roundRect(-R * 0.9, -R * 0.8, R * 1.8, R * 1.6, 5);
  g.fill();
  g.fillStyle = "rgba(27,16,53,0.8)";
  g.beginPath();
  g.arc(0, 0, R * 0.5, 0, Math.PI * 2);
  g.fill();
  g.restore();
  // Димок
  for (let i = 0; i < 3; i++) {
    const q = ((now / 1400 + i / 3) % 1 + 1) % 1;
    g.fillStyle = `rgba(89,89,89,${0.35 * (1 - q)})`;
    g.beginPath();
    g.arc(x + Math.sin(q * 6 + i) * 5, y - q * 34, 5 + q * 9, 0, Math.PI * 2);
    g.fill();
  }
}

function drawTag(g: CanvasRenderingContext2D, x: number, y: number, who: ArenaTank | undefined) {
  if (!who) return;
  g.font = `900 13px Nunito, system-ui, sans-serif`;
  g.textAlign = "center";
  g.textBaseline = "middle";
  const label = who.name.length > 20 ? who.name.slice(0, 19) + "…" : who.name;
  const w = g.measureText(label).width + 10;
  const ty = y - TANKS.tankR - 16;
  g.fillStyle = "rgba(27,16,53,0.78)";
  g.beginPath();
  g.roundRect(x - w / 2, ty - 9, w, 18, 9);
  g.fill();
  g.fillStyle = TANK_COLORS[who.color] ?? "#fff";
  g.fillText(label, x, ty + 0.5);
}

/** Снаряд кольору танка, що його випустив; темна обвідка — щоб жовтий і зелений видно на піску */
function drawBullet(g: CanvasRenderingContext2D, x: number, y: number, r: number, trail: { x: number; y: number }[], color: string) {
  const big = r > TANKS.bulletR + 1;
  for (let i = 0; i < trail.length - 1; i++) {
    g.globalAlpha = ((i + 1) / trail.length) * 0.45;
    g.fillStyle = color;
    g.beginPath();
    g.arc(trail[i].x, trail[i].y, r * (0.4 + (i / trail.length) * 0.5), 0, Math.PI * 2);
    g.fill();
  }
  g.globalAlpha = 1;
  g.fillStyle = color;
  g.strokeStyle = "#1b1035";
  g.lineWidth = big ? 3 : 1.8;
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.fill();
  g.stroke();
}

function drawMine(g: CanvasRenderingContext2D, x: number, y: number, armed: boolean, now: number) {
  g.fillStyle = "rgba(60,36,8,0.25)";
  g.beginPath();
  g.ellipse(x + 2, y + 4, 13, 11, 0, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = "#3b2873";
  g.strokeStyle = "#1b1035";
  g.lineWidth = 3;
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    g.beginPath();
    g.moveTo(x + Math.cos(a) * 9, y + Math.sin(a) * 9);
    g.lineTo(x + Math.cos(a) * 15, y + Math.sin(a) * 15);
    g.stroke();
  }
  g.beginPath();
  g.arc(x, y, 11, 0, Math.PI * 2);
  g.fill();
  g.stroke();
  g.fillStyle = armed && Math.sin(now / 130 + x) > 0 ? "#ff4d4f" : "#7a2a2c";
  g.beginPath();
  g.arc(x, y, 4, 0, Math.PI * 2);
  g.fill();
}

/** Бомба з дрона: коло влучання стискається до вибуху */
function drawBomb(g: CanvasRenderingContext2D, x: number, y: number, left: number, now: number) {
  const R = TANKS_BLAST.bombR;
  g.fillStyle = `rgba(255,77,79,${0.16 + 0.14 * Math.sin(now / 60)})`;
  g.strokeStyle = "#ff4d4f";
  g.lineWidth = 4;
  g.beginPath();
  g.arc(x, y, R, 0, Math.PI * 2);
  g.fill();
  g.stroke();
  g.beginPath();
  g.arc(x, y, R * left, 0, Math.PI * 2);
  g.stroke();
  g.font = `${18 + left * 26}px ${EMOJI_FONT}`;
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillStyle = "#1b1035";
  g.fillText("💣", x, y);
}

/** Дрон підбитого гравця — приціл його кольору */
function drawDrone(g: CanvasRenderingContext2D, x: number, y: number, color: string, now: number) {
  g.save();
  g.translate(x, y);
  g.globalAlpha = 0.95;
  for (const [w, c] of [
    [7, "#1b1035"],
    [3.5, color],
  ] as const) {
    g.strokeStyle = c;
    g.lineWidth = w;
    g.beginPath();
    g.arc(0, 0, 20, 0, Math.PI * 2);
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2 + now / 900;
      g.moveTo(Math.cos(a) * 13, Math.sin(a) * 13);
      g.lineTo(Math.cos(a) * 28, Math.sin(a) * 28);
    }
    g.stroke();
  }
  g.fillStyle = "#1b1035";
  g.font = `17px ${EMOJI_FONT}`;
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText("🛸", 0, 1);
  g.restore();
}

function drawCrate(g: CanvasRenderingContext2D, x: number, y: number, p: number, now: number) {
  const power = TANKS_POWER_LIST[p];
  if (!power) return;
  const bob = Math.sin(now / 300 + x) * 2;
  const s = 30;
  g.save();
  g.translate(x, y + bob);
  g.rotate(Math.sin(now / 700 + y) * 0.08);
  g.fillStyle = "rgba(255,197,61,0.25)";
  g.beginPath();
  g.arc(0, 0, s * 0.85 + Math.sin(now / 200) * 2, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = "#fff8ec";
  g.strokeStyle = "#1b1035";
  g.lineWidth = 3;
  g.beginPath();
  g.roundRect(-s / 2, -s / 2, s, s, 7);
  g.fill();
  g.stroke();
  g.font = `${s * 0.62}px ${EMOJI_FONT}`;
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText(TANKS_POWERS[power].emoji, 0, 1.5);
  g.restore();
}
