import { useEffect, useRef, useState, type ReactNode } from "react";
import type { Room } from "@colyseus/sdk";
import { GameMsg, NIGHT, NIGHT_EVENT, NIGHT_FLAG, NIGHT_HOURS, NIGHT_SPIRIT_IDS, nightFurniture, nightSolids, type NightFrame, type NightHour, type NightRect, type NightSpirit } from "@vechirka/shared";
import { sfx } from "../../lib/sfx";
import { INK, setIceFont, text } from "../ice/paint";
import { el } from "../claw/paint";
import { FLAME, HUT, paintBlud, paintDoors, paintDraught, paintFlame, paintGapka, paintGhost, paintGuest, paintHerb, paintHut, paintMara, paintPot, paintRooster, paintUpyr, paintViy, paintZlyden } from "./paint";

/** Затримка відмальовування: буфер згладжує нерівномірний Wi-Fi */
const RENDER_DELAY = 50;
const { w: W, h: H } = NIGHT;
const VIEW = { x: -38, y: -38, w: W + 76, h: H + 76 };
const TAU = Math.PI * 2;
/** Гості трохи більші за своє коло: здалеку видно краще */
const GROW = 1.18;
const F = NIGHT_FLAG;
const ROOMS: NightRect[] = [
  [0, 0, 560, 450],
  [1240, 0, 560, 450],
  [0, 450, 560, 450],
  [1240, 450, 560, 450],
  [560, 0, 680, 900],
];

export interface Guest {
  id: string;
  name: string;
  color: string;
}
interface Ev {
  t: number;
  type: number;
  x: number;
  y: number;
  v: number;
}
interface Pt {
  x: number;
  y: number;
}

function useFrames(room: Room) {
  const buf = useRef<NightFrame[]>([]);
  const offset = useRef<number | null>(null);
  const events = useRef<Ev[]>([]);
  useEffect(
    () =>
      room.onMessage(GameMsg.Frame, (f: NightFrame) => {
        if (!f.p || !f.w) return;
        const sample = performance.now() - f.t;
        offset.current = offset.current === null ? sample : Math.min(offset.current + 0.05, sample);
        const list = buf.current;
        if (list.length && f.t < list[list.length - 1].t) list.length = 0;
        list.push(f);
        if (list.length > 40) list.shift();
        for (const [type, x, y, v] of f.e) events.current.push({ t: f.t, type, x, y, v });
        (window as unknown as { __night?: NightFrame }).__night = f;
      }),
    [room],
  );
  return { buf, offset, events };
}
function around(list: NightFrame[], t: number) {
  if (!list.length) return null;
  let i = list.length - 1;
  while (i > 0 && list[i - 1].t > t) i--;
  const b = list[i];
  const a = i > 0 ? list[i - 1] : b;
  if (a === b || t >= b.t) return { a: b, b, k: 0 };
  return { a, b, k: Math.max(0, Math.min(1, (t - a.t) / Math.max(1, b.t - a.t))) };
}
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
/** Далекий стрибок (Блуд, нове місце) не розтягуємо в ковзання */
const slide = (a: number, b: number, k: number) => (Math.abs(a - b) > 120 ? b : lerp(a, b, k));

// ---------- Світло ----------

/** Відстань, на якій промінь входить у прямокутник (або Infinity) */
function enters(x: number, y: number, dx: number, dy: number, r: NightRect) {
  const ix = 1 / (dx || 1e-9);
  const iy = 1 / (dy || 1e-9);
  const x1 = (r[0] - x) * ix;
  const x2 = (r[0] + r[2] - x) * ix;
  const y1 = (r[1] - y) * iy;
  const y2 = (r[1] + r[3] - y) * iy;
  const t0 = Math.max(Math.min(x1, x2), Math.min(y1, y2));
  const t1 = Math.min(Math.max(x1, x2), Math.max(y1, y2));
  return t1 >= t0 && t1 > 0 ? Math.max(0, t0) : Infinity;
}
/** Куди дістає світло з точки: багатокутник із тінями за стінами й меблями */
function lit(x: number, y: number, R: number, solids: { r: NightRect; deep: number }[]): Path2D {
  const near = solids.filter(({ r }) => r[0] < x + R && r[0] + r[2] > x - R && r[1] < y + R && r[1] + r[3] > y - R && !(x > r[0] && x < r[0] + r[2] && y > r[1] && y < r[1] + r[3]));
  const angles: number[] = [];
  for (let i = 0; i < 36; i++) angles.push((i / 36) * TAU - Math.PI);
  for (const { r } of near)
    for (const [cx, cy] of [
      [r[0], r[1]],
      [r[0] + r[2], r[1]],
      [r[0], r[1] + r[3]],
      [r[0] + r[2], r[1] + r[3]],
    ]) {
      const a = Math.atan2(cy - y, cx - x);
      angles.push(a - 0.0015, a, a + 0.0015);
    }
  angles.sort((a, b) => a - b);
  const p = new Path2D();
  angles.forEach((a, i) => {
    const dx = Math.cos(a);
    const dy = Math.sin(a);
    // За зовнішні стіни не світимо
    let d = Math.min(R, dx > 0 ? (W + 16 - x) / dx : dx < 0 ? (-16 - x) / dx : R, dy > 0 ? (H + 16 - y) / dy : dy < 0 ? (-16 - y) / dy : R);
    // Край стіни теж освітлений: пускаємо світло трохи вглиб
    for (const s of near) d = Math.min(d, enters(x, y, dx, dy, s.r) + s.deep);
    if (i) p.lineTo(x + dx * d, y + dy * d);
    else p.moveTo(x + dx * d, y + dy * d);
  });
  p.closePath();
  return p;
}

interface Props {
  room: Room;
  guests: Guest[];
  sets: number[];
  wish: number | null;
  /** Світанок: темрява тане */
  dawn: boolean;
  /** Кімната з правильною відповіддю */
  right: number | null;
  /** Написи поверх хати: місце рахується від її країв */
  children?: ReactNode;
}

export function Hut({ room, children, ...rest }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const { buf, offset, events } = useFrames(room);
  const props = useRef(rest);
  props.current = rest;
  const [field, setField] = useState({ left: 0, top: 0, width: 0, height: 0 });

  useEffect(() => {
    const cv = canvas.current!;
    const g = cv.getContext("2d")!;
    setIceFont(getComputedStyle(document.documentElement).getPropertyValue("--font-display"));
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let raf = 0;
    let back: { key: string; img: HTMLCanvasElement } | null = null;
    const dark = document.createElement("canvas");
    const dg = dark.getContext("2d")!;
    let solids: { r: NightRect; deep: number }[] = [];
    let solidKey = "";
    let dawn = 0;
    let shakeUntil = 0;
    let before = performance.now();
    const gait = new Map<number, { walk: number; face: number; x: number; y: number; run: number }>();
    const pops: { x: number; y: number; born: number; text: string; color: string }[] = [];
    const puffs: { x: number; y: number; born: number; dx: number; dy: number; r: number; color: string; life: number }[] = [];
    const rings: { x: number; y: number; born: number; r: number; color: string }[] = [];
    const flights: { a: Pt; b: Pt; born: number }[] = [];
    /** Коли котрий дух дмухнув */
    const boos = new Map<number, number>();
    let lastOut: (Pt & { at: number }) | null = null;

    const frame = box.current!;
    const measure = () => {
      const r = frame.getBoundingClientRect();
      const s = Math.min(r.width / VIEW.w, r.height / VIEW.h);
      setField({ left: (r.width - VIEW.w * s) / 2 - VIEW.x * s, top: (r.height - VIEW.h * s) / 2 - VIEW.y * s, width: W * s, height: H * s });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(frame);

    /** Крок і бік, куди дивиться: рахуємо з руху */
    const step = (key: number, x: number, y: number, dt: number) => {
      let m = gait.get(key);
      if (!m) gait.set(key, (m = { walk: 0, face: 1, x, y, run: 0 }));
      const [dx, dy] = [x - m.x, y - m.y];
      const d = Math.hypot(dx, dy);
      if (d < 120) {
        m.walk = d > 0.25 ? m.walk + d * 0.11 : m.walk * 0.8;
        if (Math.abs(dx) > 0.35) m.face = dx > 0 ? 1 : -1;
        m.run = lerp(m.run, d / Math.max(dt, 0.001) > 25 ? 1 : 0, 0.2);
      }
      m.x = x;
      m.y = y;
      return m;
    };
    const smoke = (x: number, y: number, n: number, color: string, v = 60) => {
      const now = performance.now();
      for (let i = 0; i < (calm ? Math.ceil(n / 3) : n); i++) {
        const a = Math.random() * TAU;
        puffs.push({ x, y, born: now, dx: Math.cos(a) * v * Math.random(), dy: Math.sin(a) * v * Math.random() - 45, r: 7 + Math.random() * 12, color, life: 700 + Math.random() * 600 });
      }
    };
    const play = (e: Ev) => {
      const now = performance.now();
      const E = NIGHT_EVENT;
      const pop = (s: string, color: string) => pops.push({ x: e.x, y: e.y - 128, born: now, text: s, color });
      switch (e.type) {
        case E.out:
          sfx.snuff();
          smoke(e.x + 20, e.y - 66, 12, "#9fb0a8");
          pop(["ФУХ", "ПШ-Ш", "ЗГАСЛО", "ТЕМНО"][Math.floor(Math.random() * 4)], "#cfe0dc");
          lastOut = { x: e.x, y: e.y - 60, at: now };
          break;
        case E.revive:
          sfx.chime();
          rings.push({ x: e.x, y: e.y - 40, born: now, r: 150, color: "#ffd06b" });
          if (lastOut && now - lastOut.at < 120) flights.push({ a: lastOut, b: { x: e.x, y: e.y - 60 }, born: now });
          break;
        case E.pick:
          sfx.pop();
          if (e.v === 9) pop("ЧАСНИК", "#fff6e4");
          break;
        case E.brew:
          sfx.plop();
          smoke(NIGHT.pot.x, NIGHT.pot.y - 20, 6 + e.v * 5, "#9bd35f", 110);
          break;
        case E.whistle:
          sfx.whoosh();
          break;
        case E.gust:
          sfx.puff();
          shakeUntil = now + 300;
          break;
        case E.spot:
          sfx.sneaky();
          pop("!", "#ff5a4a");
          break;
        case E.lift:
          sfx.creak();
          pops.push({ x: e.x, y: e.y - 160, born: now, text: "ПІДНІМІТЬ МЕНІ ПОВІКИ", color: "#ffe9a8" });
          break;
        case E.gaze:
          sfx.toll();
          shakeUntil = now + 500;
          break;
        case E.listen:
          sfx.heartbeat(0.35);
          pop("ТС-С-С", "#b5c09c");
          break;
        case E.rush:
          sfx.growl();
          break;
        case E.steal:
          sfx.squeak();
          pop("ЦАП!", "#ffcf5c");
          break;
        case E.back:
          sfx.pickup();
          pop("ВІДДАЙ!", "#ffd06b");
          break;
        case E.spin:
          sfx.whoosh();
          rings.push({ x: e.x, y: e.y - 30, born: now, r: 120, color: "#a9b77a" });
          pop("ДЕ Я?", "#dfe3c8");
          break;
        case E.garlic:
          sfx.shieldHit();
          pop("ЧАСНИК ТРИМАЄ", "#fff6e4");
          rings.push({ x: e.x, y: e.y - 30, born: now, r: 110, color: "#fff6e4" });
          break;
        case E.grab:
          sfx.squawk();
          smoke(e.x, e.y - 50, 9, "#c23a2a", 130);
          break;
        case E.slam:
          sfx.knock();
          shakeUntil = now + 350;
          break;
        case E.boo:
          boos.set(e.v, now);
          sfx.puff();
          smoke(e.x, e.y - 40, 6, "#cfe9f0", 120);
          break;
        case E.hot:
          sfx.hiss();
          pop("ПЕЧЕ!", "#ff9d4a");
          break;
        case E.spare:
          sfx.chime();
          rings.push({ x: e.x, y: e.y - 20, born: now, r: 180, color: "#ffd06b" });
          break;
      }
    };

    const draw = () => {
      raf = requestAnimationFrame(draw);
      const now = performance.now();
      const dt = Math.min(0.1, (now - before) / 1000);
      before = now;
      const { guests, sets, wish, right } = props.current;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const cw = Math.round(cv.clientWidth * dpr);
      const ch = Math.round(cv.clientHeight * dpr);
      if (!cw || !ch) return;
      if (cv.width !== cw || cv.height !== ch) [cv.width, cv.height] = [cw, ch];
      const s = Math.min(cw / VIEW.w, ch / VIEW.h);
      const ox = (cw - VIEW.w * s) / 2 - VIEW.x * s;
      const oy = (ch - VIEW.h * s) / 2 - VIEW.y * s;
      const key = `${cw}x${ch}-${sets.join()}`;
      if (back?.key !== key) {
        const img = document.createElement("canvas");
        [img.width, img.height] = [cw, ch];
        const b = img.getContext("2d")!;
        b.fillStyle = "#070a0e";
        b.fillRect(0, 0, cw, ch);
        b.setTransform(s, 0, 0, s, ox, oy);
        paintHut(b, sets);
        back = { key, img };
      }
      const t = offset.current === null ? 0 : now - offset.current - RENDER_DELAY;
      const at = around(buf.current, t);
      while (events.current.length && events.current[0].t <= t + 20) play(events.current.shift()!);

      const sk = `${sets.join()}-${at?.b.d ?? 0}`;
      if (sk !== solidKey) {
        solidKey = sk;
        const furniture = new Set(nightFurniture(sets).map((x) => x.at));
        solids = nightSolids(sets, !!at?.b.d).map((r) => ({ r, deep: furniture.has(r) ? 60 : 26 }));
      }

      g.setTransform(1, 0, 0, 1, 0, 0);
      g.drawImage(back.img, 0, 0);
      const jolt = !calm && now < shakeUntil ? 5 : 0;
      g.setTransform(s, 0, 0, s, ox + (Math.random() - 0.5) * jolt * s, oy + (Math.random() - 0.5) * jolt * s);
      g.lineJoin = g.lineCap = "round";
      dawn = props.current.dawn ? Math.min(1, dawn + dt / 2.6) : 0;

      const lights: { x: number; y: number; r: number; a: number; warm: string }[] = [{ x: NIGHT.pot.x, y: NIGHT.pot.y + 80, r: 250, a: 0.95, warm: "150,220,90" }, { x: 900, y: 170, r: 190, a: 0.8, warm: "255,130,50" }, { x: 945, y: 45, r: 170, a: 0.85, warm: "255,150,70" }];
      if (!at) return;
      const { a: A, b: B, k } = at;
      if (B.d) paintDoors(g);

      // ---------- Усе, що стоїть на підлозі: дальші спершу ----------
      const cast: { y: number; paint: () => void }[] = [];
      const over: (() => void)[] = [];
      const put = (x: number, y: number, paint: () => void, grow = GROW) =>
        cast.push({
          y,
          paint: () => {
            g.save();
            g.translate(x, y);
            g.scale(grow, grow);
            paint();
            g.restore();
          },
        });
      put(NIGHT.pot.x, NIGHT.pot.y, () => paintPot(g, now, calm), 1);
      cast.push({
        y: 20,
        paint: () => {
          g.save();
          g.translate(955, 52);
          paintGapka(g, now, !!B.s.length || !!B.w.length);
          g.restore();
        },
      });
      for (const [x, y, kind] of B.i) put(x, y, () => (g.translate(0, calm ? 0 : Math.sin(now / 420 + x) * 2.5), paintHerb(g, kind)), 1.05);

      const flicker = (n: number) => (calm ? 1 : 1 + Math.sin(now / 90 + n * 3) * 0.018 + Math.sin(now / 37 + n) * 0.014);
      const tag = (x: number, y: number, name: string, color: string) =>
        over.push(() => {
          const short = name.length > 11 ? `${name.slice(0, 10)}…` : name;
          text(g, short, x, y - 134, 24, color);
        });
      for (const p of B.p) {
        const q = A.p.find((z) => z[0] === p[0]) ?? p;
        const [n, , , fl, bag, breath] = p;
        const x = slide(q[1], p[1], k);
        const y = slide(q[2], p[2], k);
        const m = step(n, x, y, dt);
        const who = guests[n];
        const color = who?.color ?? "#888";
        if (fl & F.ghost) {
          const puff = Math.max(0, 1 - (now - (boos.get(n) ?? -9999)) / 450);
          put(x, y, () => ((g.globalAlpha = 0.82), paintGhost(g, color, now + n * 700, m.face, puff)));
          cast.push({ y: y + 0.5, paint: () => ((g.globalAlpha = 0.75), text(g, who?.name.slice(0, 11) ?? "", x, y - 128, 22, "#dfeef0"), (g.globalAlpha = 1)) });
          continue;
        }
        const covered = !!(fl & F.covered);
        const blink = fl & F.safe && !calm && Math.sin(now / 60) > 0.4;
        put(x, y, () => {
          if (blink) g.globalAlpha = 0.6;
          paintGuest(g, { color, walk: m.walk, face: m.face, covered, bag, garlic: !!(fl & F.garlic), t: now + n * 333, breath: breath / 100 });
        });
        const fx = x + FLAME.x * GROW * m.face;
        const fy = y + FLAME.y * GROW;
        if (covered) {
          lights.push({ x, y: y - 6, r: 92, a: 0.75, warm: "255,90,30" });
          over.push(() => el(g, fx, fy, 6, 7, "#ff8a3a", 0));
        } else {
          lights.push({ x, y: y - 6, r: NIGHT.light * flicker(n) * (1 - breath / 260), a: 1, warm: "255,170,70" });
          over.push(() => {
            g.save();
            g.translate(fx, fy);
            paintFlame(g, now + n * 333, false, GROW * (1 - breath / 180));
            g.restore();
          });
          tag(x, y, who?.name ?? "", "#fff6e4");
        }
      }
      for (const z of B.s) {
        const q = A.s.find((o) => o[1] === z[1]) ?? z;
        const kind = NIGHT_SPIRIT_IDS[z[0]];
        const x = slide(q[2], z[2], k);
        const y = slide(q[3], z[3], k);
        const [, n, , , state, val, extra] = z;
        const m = step(100 + n, x, y, dt);
        const v = val / 100;
        const glow = (px: number, py: number, r: number, c: string) => over.push(() => el(g, x + px * GROW, y + py * GROW, r, r * 1.15, c, 0));
        if (kind === "mara") {
          put(x, y, () => paintMara(g, now, state === 0 ? 0 : 1, m.face));
          const c = state === 0 ? "#dff4ee" : "#ff5a4a";
          glow(-7, -98 + Math.sin(now / 500) * 4, 4.2, c);
          glow(8, -98 + Math.sin(now / 500) * 4, 4.2, c);
        } else if (kind === "zlydni") {
          put(x, y, () => paintZlyden(g, now, n, state === 1 ? extra : -1, m.face), 1.2);
          glow(-5 * m.face, -27, 5, "#fff3c4");
          glow(9 * m.face, -27, 5, "#fff3c4");
        } else if (kind === "viy") {
          put(x, y, () => paintViy(g, now, state === 0 ? 0 : v), 1.12);
          if (state === 1 || state === 2) {
            const poly = lit(x, y - 4, 2200, solids);
            const power = state === 2 ? 1 : v * v * 0.55;
            over.unshift(() => {
              g.save();
              g.globalCompositeOperation = "lighter";
              g.fillStyle = `rgba(${state === 2 ? "255,40,20" : "200,90,30"},${(0.1 + power * 0.32).toFixed(3)})`;
              g.fill(poly);
              g.restore();
            });
            lights.push({ x, y: y - 4, r: state === 2 ? 1500 : 200 + v * 500, a: 0.35 + power * 0.5, warm: "0,0,0" });
          } else lights.push({ x, y, r: 130, a: 0.5, warm: "0,0,0" });
          if (state > 0)
            over.push(() => {
              for (const e of [-1, 1]) {
                el(g, x + e * 21 * 1.12, y - 72 * 1.12, 17, 15 * v, "#ffe9a8", 3);
                el(g, x + e * 21 * 1.12, y - 72 * 1.12, 8, 8 * v, "#e5251c", 0);
              }
            });
        } else if (kind === "upyr") {
          put(x, y, () => paintUpyr(g, now, state, state === 1 ? Math.min(1, v * 2.4) : 0, m.face), 1.12);
          lights.push({ x, y: y - 30, r: state === 1 ? 210 : 160, a: 0.85, warm: "0,0,0" });
          if (state === 1)
            over.push(() => {
              for (let i = 0; i < 4; i++) {
                const w = (v * 1.6 + i / 4) % 1;
                g.globalAlpha = 1 - w;
                el(g, x + 14 * m.face, y - 92, 520 * (1 - w) + 34, 400 * (1 - w) + 28, null, 0);
                g.strokeStyle = extra >= 0 ? "#ff5a4a" : "#c9d8a8";
                g.lineWidth = 5;
                g.stroke();
                g.globalAlpha = 1;
              }
            });
        } else if (kind === "double") {
          const who = guests[extra];
          put(x, y, () => paintGuest(g, { color: who?.color ?? "#888", walk: m.walk, face: m.face, bag: n % 3, t: 0, still: true }));
          lights.push({ x, y: y - 6, r: NIGHT.light, a: 1, warm: "255,170,70" });
          over.push(() => {
            g.save();
            g.translate(x + FLAME.x * GROW * m.face, y + FLAME.y * GROW);
            paintFlame(g, 0, true, GROW);
            g.restore();
          });
          tag(x, y, who?.name ?? "", "#fff6e4");
        } else if (kind === "blud") {
          put(x, y, () => paintBlud(g, calm ? 0 : now));
          lights.push({ x, y, r: 150, a: 0.55, warm: "120,150,60" });
          over.push(() => {
            g.save();
            g.setLineDash([26, 22]);
            g.lineDashOffset = calm ? 0 : now / 14;
            g.beginPath();
            g.arc(x, y, NIGHT.bludR, 0, TAU);
            g.strokeStyle = "rgba(190,205,120,.6)";
            g.lineWidth = 4;
            g.stroke();
            g.restore();
          });
        }
      }
      if (B.c.length) {
        const [x, y] = B.c;
        put(x, y, () => {
          el(g, 0, 2, 24, 9, "#8b979d", 4);
          g.fillStyle = HUT.wax;
          g.fillRect(-7, -32, 14, 34);
          g.strokeStyle = INK;
          g.lineWidth = 3.5;
          g.strokeRect(-7, -32, 14, 34);
          g.translate(0, -38);
          paintFlame(g, now, false, 1.5);
        });
        lights.push({ x, y, r: 165 * flicker(9), a: 0.95, warm: "255,190,90" });
      }
      if (B.r.length) {
        const [bx, by, held] = B.r;
        const ax = A.r.length ? A.r : B.r;
        const x = slide(ax[0], bx, k);
        const y = slide(ax[1], by, k);
        const m = step(999, x, y, dt);
        const holder = held ? B.p.find((p) => p[3] & F.rooster) : null;
        const hm = holder ? gait.get(holder[0]) : null;
        cast.push({
          y: y + 1,
          paint: () => {
            g.save();
            g.translate(x + (held ? -22 * (hm?.face ?? 1) : 0), y - (held ? 26 : 0));
            g.scale(1.25, 1.25);
            paintRooster(g, now, !!held, held ? (hm?.face ?? 1) : m.face, held ? 1 : m.run);
            g.restore();
          },
        });
        lights.push({ x, y: y - 10, r: held ? 230 : 210, a: 1, warm: "255,200,80" });
        if (held)
          over.push(() => {
            g.save();
            g.translate(x, y - 176 + (calm ? 0 : Math.sin(now / 160) * 6));
            g.beginPath();
            g.moveTo(-17, -16);
            g.lineTo(17, -16);
            g.lineTo(0, 8);
            g.closePath();
            g.fillStyle = "#ffd23f";
            g.fill();
            g.strokeStyle = INK;
            g.lineWidth = 5;
            g.stroke();
            g.restore();
          });
      }
      cast.sort((a, b) => a.y - b.y);
      for (const c of cast) c.paint();
      g.globalAlpha = 1;

      // ---------- Темрява з дірами від свічок ----------
      const ds = s * 0.5;
      const [dw, dh] = [Math.ceil(cw / 2), Math.ceil(ch / 2)];
      if (dark.width !== dw || dark.height !== dh) [dark.width, dark.height] = [dw, dh];
      dg.setTransform(1, 0, 0, 1, 0, 0);
      dg.globalCompositeOperation = "source-over";
      dg.clearRect(0, 0, dw, dh);
      dg.fillStyle = `rgba(7,10,20,${(0.9 * (1 - dawn)).toFixed(3)})`;
      dg.fillRect(0, 0, dw, dh);
      dg.setTransform(ds, 0, 0, ds, ox / 2, oy / 2);
      dg.globalCompositeOperation = "destination-out";
      const polys = lights.map((l) => lit(l.x, l.y, l.r, solids));
      lights.forEach((l, i) => {
        const gr = dg.createRadialGradient(l.x, l.y, 0, l.x, l.y, l.r);
        gr.addColorStop(0, `rgba(0,0,0,${l.a})`);
        gr.addColorStop(0.5, `rgba(0,0,0,${l.a * 0.86})`);
        gr.addColorStop(1, "rgba(0,0,0,0)");
        dg.fillStyle = gr;
        dg.fill(polys[i]);
      });
      if (right !== null) {
        dg.fillStyle = "rgba(0,0,0,.75)";
        dg.fillRect(...(ROOMS[right] as [number, number, number, number]));
      }
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.imageSmoothingEnabled = true;
      g.drawImage(dark, 0, 0, cw, ch);
      g.setTransform(s, 0, 0, s, ox, oy);
      // Тепле сяйво поверх
      g.globalCompositeOperation = "lighter";
      lights.forEach((l, i) => {
        if (l.warm === "0,0,0") return;
        const gr = g.createRadialGradient(l.x, l.y, 0, l.x, l.y, l.r * 0.8);
        gr.addColorStop(0, `rgba(${l.warm},${0.2 * l.a * (1 - dawn)})`);
        gr.addColorStop(1, `rgba(${l.warm},0)`);
        g.fillStyle = gr;
        g.fill(polys[i]);
      });
      g.globalCompositeOperation = "source-over";
      if (dawn) {
        // Сонце крізь двері: промені з правого верхнього кута
        g.fillStyle = `rgba(255,196,92,${0.2 * dawn})`;
        g.fillRect(-20, -20, W + 40, H + 40);
        g.fillStyle = `rgba(255,236,170,${0.17 * dawn})`;
        for (let i = 0; i < 6; i++) {
          const b = 1.75 + i * 0.22 + (calm ? 0 : Math.sin(now / 1800 + i) * 0.03);
          g.beginPath();
          g.moveTo(W + 60, -120);
          g.lineTo(W + 60 + Math.cos(b) * 2600, -120 + Math.sin(b) * 2600);
          g.lineTo(W + 60 + Math.cos(b + 0.11) * 2600, -120 + Math.sin(b + 0.11) * 2600);
          g.fill();
        }
      }

      // ---------- Поверх темряви ----------
      if (B.w.length) for (let i = 0; i < 5; i++) if (B.w[0] & (1 << i)) paintDraught(g, ROOMS[i], now, B.w[1] / 100, calm);
      for (const o of over) o();
      if (wish !== null) {
        g.save();
        g.translate(NIGHT.pot.x, NIGHT.pot.y - 104 + (calm ? 0 : Math.sin(now / 500) * 4));
        g.beginPath();
        g.roundRect(-40, -40, 80, 78, 22);
        g.moveTo(-10, 37);
        g.lineTo(0, 56);
        g.lineTo(12, 37);
        g.fillStyle = "#f6ecd0";
        g.fill();
        g.strokeStyle = INK;
        g.lineWidth = 5;
        g.stroke();
        g.fillRect(-9, 28, 20, 9);
        g.scale(1.2, 1.2);
        paintHerb(g, wish);
        g.restore();
      }
      for (let i = puffs.length - 1; i >= 0; i--) {
        const p = puffs[i];
        const z = Math.max(0, now - p.born) / p.life;
        if (z >= 1) {
          puffs.splice(i, 1);
          continue;
        }
        g.globalAlpha = (1 - z) * 0.75;
        el(g, p.x + p.dx * z, p.y + p.dy * z, p.r * (0.6 + z), p.r * (0.6 + z), p.color, 0);
      }
      for (let i = rings.length - 1; i >= 0; i--) {
        const r = rings[i];
        const z = Math.max(0, now - r.born) / 650;
        if (z >= 1) {
          rings.splice(i, 1);
          continue;
        }
        g.globalAlpha = 1 - z;
        g.beginPath();
        g.arc(r.x, r.y, r.r * z, 0, TAU);
        g.strokeStyle = r.color;
        g.lineWidth = 9 * (1 - z) + 1;
        g.stroke();
      }
      g.globalAlpha = 1;
      for (let i = flights.length - 1; i >= 0; i--) {
        const f = flights[i];
        const z = Math.max(0, now - f.born) / 480;
        if (z >= 1) {
          flights.splice(i, 1);
          continue;
        }
        g.save();
        g.translate(lerp(f.a.x, f.b.x, z), lerp(f.a.y, f.b.y, z) - Math.sin(z * Math.PI) * 60);
        paintFlame(g, now, false, 2.4);
        g.restore();
      }
      for (let i = pops.length - 1; i >= 0; i--) {
        const p = pops[i];
        const z = Math.max(0, now - p.born) / 1100;
        if (z >= 1) {
          pops.splice(i, 1);
          continue;
        }
        g.globalAlpha = z > 0.7 ? (1 - z) / 0.3 : 1;
        const half = p.text.length * 13;
        text(g, p.text, Math.max(half, Math.min(W - half, p.x)), Math.max(30, p.y - (calm ? 0 : z * 34)), p.text === "!" ? 84 : 36, p.color);
        g.globalAlpha = 1;
      }
    };
    raf = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, [buf, events, offset]);

  return (
    <div ref={box} className="absolute inset-0 bg-[#070a0e]">
      <canvas ref={canvas} className="block h-full w-full" data-testid="night-canvas" aria-hidden />
      <div data-alb="night-hut" className="pointer-events-none absolute" style={field} />
      <div className="pointer-events-none absolute" style={field}>
        {children}
      </div>
    </div>
  );
}

/** Хто приходить: портрет для картки години, телефона й правил */
export function Visitor({ kind, size = 150, className = "" }: { kind: NightHour | "guest" | "ghost" | "covered"; size?: number; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current!;
    const g = cv.getContext("2d")!;
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    cv.width = cv.height = size * dpr;
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let raf = 0;
    const tall: Partial<Record<typeof kind, number>> = { viy: 152, mara: 150, blud: 138, wind: 130, riddle: 130, rooster: 100, zlydni: 104 };
    const draw = () => {
      if (!calm) raf = requestAnimationFrame(draw);
      const t = calm ? 0 : performance.now();
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, cv.width, cv.height);
      const k = (size * dpr) / (tall[kind] ?? 126);
      g.setTransform(k, 0, 0, k, (size * dpr) / 2, size * dpr * 0.93);
      g.lineJoin = g.lineCap = "round";
      const cycle = (t / 2600) % 1;
      if (kind === "viy") paintViy(g, t, calm ? 0.6 : Math.max(0, Math.sin(cycle * Math.PI) * 1.2 - 0.1) > 1 ? 1 : Math.max(0, Math.sin(cycle * Math.PI) * 1.2 - 0.2));
      else if (kind === "mara") paintMara(g, t, 0.5 + Math.sin(t / 700) * 0.5, 1);
      else if (kind === "upyr") g.translate(-8, 0), paintUpyr(g, t, 1, 0.5 + Math.sin(t / 400) * 0.5, 1);
      else if (kind === "zlydni") paintZlyden(g, t, 0, 0, 1);
      else if (kind === "blud") g.translate(0, -14), paintBlud(g, t);
      else if (kind === "rooster") paintRooster(g, t, false, 1, 1);
      else if (kind === "ghost") paintGhost(g, "#5a9bd8", t, 1, Math.max(0, Math.sin(t / 500)));
      else if (kind === "double") {
        g.scale(0.82, 0.82);
        g.translate(-34, 0);
        paintGuest(g, { color: "#d8733f", walk: 0, face: 1, t });
        g.translate(68, 0);
        paintGuest(g, { color: "#d8733f", walk: 0, face: -1, t, still: true });
      } else if (kind === "wind") {
        paintGuest(g, { color: "#5a9bd8", walk: 0, face: 1, t, breath: 0.75 });
        g.strokeStyle = "#cfe9f0";
        g.lineWidth = 5;
        for (let i = 0; i < 4; i++) {
          const x = -62 + ((t / 6 + i * 31) % 40);
          g.beginPath();
          g.moveTo(x - 20, -92 + i * 24);
          g.quadraticCurveTo(x + 10, -100 + i * 24, x + 34, -90 + i * 24);
          g.stroke();
        }
      } else if (kind === "riddle") {
        g.scale(0.95, 0.95);
        g.translate(0, -52);
        paintPot(g, t, calm);
        text(g, "?", 0, 0, 74, "#ffe9a8");
      } else paintGuest(g, { color: "#d8733f", walk: 0, face: 1, t, covered: kind === "covered", bag: kind === "guest" ? 2 : 0 });
    };
    draw();
    return () => cancelAnimationFrame(raf);
  }, [kind, size]);
  return <canvas ref={ref} className={`shrink-0 ${className}`} style={{ width: size, height: size }} role="img" aria-label={kind in NIGHT_HOURS ? NIGHT_HOURS[kind as NightSpirit].title : "гість зі свічкою"} />;
}

/** Річ для котла окремо */
export function HerbIcon({ kind, size = 40, className = "" }: { kind: number; size?: number; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current!;
    const g = cv.getContext("2d")!;
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    cv.width = cv.height = size * dpr;
    const k = (size * dpr) / 58;
    g.setTransform(k, 0, 0, k, (size * dpr) / 2, (size * dpr) / 2);
    g.lineJoin = g.lineCap = "round";
    paintHerb(g, kind);
  }, [kind, size]);
  return <canvas ref={ref} className={`shrink-0 ${className}`} style={{ width: size, height: size }} aria-hidden />;
}
