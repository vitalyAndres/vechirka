import { useEffect, useRef, useState } from "react";
import type { Room } from "@colyseus/sdk";
import { GameMsg, ICE, ICE_EVENT, ICE_FLAG, ICE_POWER_LIST, type IceFrame, type IceTwist } from "@vechirka/shared";
import { sfx } from "../../lib/sfx";
import { stagePad } from "../../lib/stage";
import { INK, PALETTES, paintBalls, paintBoot, paintCrowd, paintFish, paintPie, paintSamovar, paintShadow, paintShore, paintSkater, paintSwimmer, setIceFont, text, type G, type Pose } from "./paint";

/** Затримка відмальовування: буфер згладжує нерівномірний Wi-Fi */
const RENDER_DELAY = 50;
/** Що видно: поле плюс смужка берега вгорі */
const VIEW = { x: 0, y: -84, w: ICE.w, h: ICE.h + 84 };
/** Фігури трохи більші за своє коло: здалеку видно краще */
const GROW = 1.18;
/** Товщина криги */
const THICK = 26;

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
  button?: boolean;
}
interface Pop {
  x: number;
  y: number;
  born: number;
  text: string;
  color: string;
}

function useFrames(room: Room) {
  const buf = useRef<IceFrame[]>([]);
  const offset = useRef<number | null>(null);
  const events = useRef<Ev[]>([]);
  useEffect(
    () =>
      room.onMessage(GameMsg.Frame, (f: IceFrame) => {
        if (!f.k) return;
        const sample = performance.now() - f.t;
        offset.current = offset.current === null ? sample : Math.min(offset.current + 0.05, sample);
        const list = buf.current;
        if (list.length && (f.t < list[list.length - 1].t || f.r !== list[list.length - 1].r)) list.length = 0;
        list.push(f);
        if (list.length > 40) list.shift();
        for (const [type, x, y, v] of f.e) events.current.push({ t: f.t, type, x, y, v });
        (window as unknown as { __ice?: IceFrame }).__ice = f;
      }),
    [room],
  );
  return { buf, offset, events };
}

function around(list: IceFrame[], t: number) {
  if (!list.length) return null;
  let i = list.length - 1;
  while (i > 0 && list[i - 1].t > t) i--;
  const b = list[i];
  const a = i > 0 ? list[i - 1] : b;
  if (a === b || t >= b.t) return { a: b, b, k: 0 };
  return { a, b, k: Math.max(0, Math.min(1, (t - a.t) / Math.max(1, b.t - a.t))) };
}
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const turn = (a: number, b: number, k: number) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;
const oneOf = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)];
/** Стале «випадкове» число для уламка чи хвилі */
const noise = (n: number) => Math.abs(Math.sin(n * 12.9898 + 4.1) * 43758.5453) % 1;

function trace(g: G, p: number[], dy = 0, k = 1, cx = 0, cy = 0) {
  g.beginPath();
  for (let i = 0; i < p.length; i += 2) {
    const x = cx + (p[i] - cx) * k;
    const y = cy + (p[i + 1] - cy) * k + dy;
    if (i) g.lineTo(x, y);
    else g.moveTo(x, y);
  }
  g.closePath();
}
const mid = (p: number[]) => {
  let x = 0;
  let y = 0;
  for (let i = 0; i < p.length; i += 2) {
    x += p[i];
    y += p[i + 1];
  }
  return [x / (p.length / 2), y / (p.length / 2)];
};

export interface IceFigure {
  name: string;
  color: string;
  head: string;
}

interface Props {
  room: Room;
  plates: number[][];
  figures: IceFigure[];
  twist: IceTwist | null;
  /** Хто щойно виграв раунд — над ним корона */
  winner: number | null;
  /** Поверх картинки — картка: притемнюємо */
  dim: boolean;
}

export function IceArena({ room, ...rest }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const { buf, offset, events } = useFrames(room);
  const props = useRef(rest);
  props.current = rest;
  /** Де на екрані саме поле гри — туди прилітає альбатрос */
  const [field, setField] = useState({ left: 0, top: 0, width: 0, height: 0 });

  useEffect(() => {
    const cv = canvas.current!;
    const g = cv.getContext("2d")!;
    setIceFont(getComputedStyle(cv).getPropertyValue("--font-display"));
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let raf = 0;
    let pad = { top: 0, bottom: 0 };
    let cache: { key: string; img: HTMLCanvasElement } | null = null;
    let shore: { key: string; img: HTMLCanvasElement } | null = null;
    let shown = "";
    let platesRef: number[][] | null = null;
    const sinking: { p: number[]; born: number }[] = [];
    const bits: Bit[] = [];
    const pops: Pop[] = [];
    const rings: { x: number; y: number; born: number; r: number }[] = [];
    const last = new Map<number, { x: number; y: number; vx: number; vy: number; t: number }>();
    let fish: { x: number; y: number; born: number } | null = null;
    let fishAngle = 0;
    let shakeUntil = 0;
    let bumpAt = 0;
    let crackAt = 0;

    const frame = box.current!;
    const measure = () => {
      const r = frame.getBoundingClientRect();
      pad = stagePad(frame);
      const free = r.height - pad.top - pad.bottom;
      const s = Math.min(r.width / VIEW.w, free / VIEW.h);
      setField({ left: (r.width - ICE.w * s) / 2, top: pad.top + (free - VIEW.h * s) / 2 - VIEW.y * s, width: ICE.w * s, height: ICE.h * s });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(frame);

    const spray = (x: number, y: number, n: number, colors: string[], v: number, size: number, up: number) => {
      if (calm) n = Math.ceil(n / 3);
      const now = performance.now();
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2;
        const s = v * (0.3 + Math.random() * 0.7);
        bits.push({ x, y, z: 8, vx: Math.cos(a) * s, vy: Math.sin(a) * s * 0.6, vz: up * (0.5 + Math.random()), born: now, life: 500 + Math.random() * 450, size: size * (0.5 + Math.random() * 0.8), color: colors[i % colors.length] });
      }
    };
    const play = (e: Ev) => {
      const now = performance.now();
      const fig = props.current.figures[e.v];
      const pop = (s: string, color: string, dy = -110) => pops.push({ x: e.x, y: e.y + dy, born: now, text: s, color });
      switch (e.type) {
        case ICE_EVENT.bump: {
          const k = Math.min(1, e.v / 750);
          if (now - bumpAt > 60) sfx.thud(k);
          bumpAt = now;
          if (e.v > 230) spray(e.x, e.y - 30, 4 + k * 10, ["#fff", "#fbf1dd"], 260, 9, 160);
          if (e.v > 480) {
            shakeUntil = now + 240;
            rings.push({ x: e.x, y: e.y - 34, born: now, r: 90 });
          }
          if (e.v > 620) pop(oneOf(["БАЦ!", "ГУП!", "ХРЯСЬ!", "ТОВК!"]), "#ffd23f");
          break;
        }
        case ICE_EVENT.button: {
          sfx.pop();
          const a = Math.random() * Math.PI * 2;
          bits.push({ x: e.x, y: e.y, z: 44, vx: Math.cos(a) * 190, vy: Math.sin(a) * 90, vz: 330, born: now, life: 1300, size: 13, color: fig?.color ?? "#fff", button: true });
          break;
        }
        case ICE_EVENT.splash:
          sfx.plop();
          spray(e.x, e.y, 26, ["#fff", "#bfe6ee", "#e8fbff"], 260, 12, 430);
          rings.push({ x: e.x, y: e.y, born: now, r: 130 });
          pop(oneOf(["ПЛЮХ!", "БУЛЬ!", "ОЙ, ХОЛОДНО!", "ШУБОВСТЬ!", "МАМО!"]), "#dff6ff", -70);
          break;
        case ICE_EVENT.crack:
          if (now - crackAt > 260) sfx.iceCrack();
          crackAt = now;
          break;
        case ICE_EVENT.sink:
          spray(e.x, e.y + 20, 5, ["#fff", "#d5eef2"], 120, 8, 120);
          break;
        case ICE_EVENT.throw:
          sfx.whoosh();
          break;
        case ICE_EVENT.puff:
          sfx.puff();
          spray(e.x, e.y - 30, 14, ["#fff"], 210, 10, 150);
          break;
        case ICE_EVENT.pickup:
          sfx.pickup();
          break;
        case ICE_EVENT.steam:
          sfx.hiss();
          spray(e.x, e.y, 24, ["#fff", "#f3f7f7"], 200, 26, 260);
          pop("ЧАЮ?", "#ffb657", -60);
          break;
        case ICE_EVENT.fish:
          sfx.boom();
          sfx.splash();
          fish = { x: e.x, y: e.y, born: now };
          shakeUntil = now + 420;
          spray(e.x, e.y, 34, ["#fff", "#cfe9f2", "#9cc7d6"], 420, 15, 520);
          rings.push({ x: e.x, y: e.y, born: now, r: 190 });
          break;
        case ICE_EVENT.back:
          sfx.join();
          pop(oneOf(["Я НАЗАД!", "СУХЕНЬКО!", "НЕ СУМУВАЛИ?"]), "#9dffb8", -120);
          break;
        case ICE_EVENT.dash:
          if (e.v > 35) sfx.whoosh();
          break;
      }
    };

    /** Цілі уламки малюємо раз і кешуємо, поки нічого не зламалося */
    const ice = (state: string, plates: number[][], scale: number, key: string) => {
      if (cache?.key === key) return cache.img;
      const pal = PALETTES[props.current.twist ?? "day"];
      const img = document.createElement("canvas");
      img.width = Math.ceil(ICE.w * scale);
      img.height = Math.ceil((ICE.h + 60) * scale);
      const c = img.getContext("2d")!;
      c.scale(scale, scale);
      const solid = plates.filter((_, i) => state[i] === "0");
      c.lineJoin = c.lineCap = "round";
      // Туша навколо й товща криги
      c.strokeStyle = c.fillStyle = INK;
      c.lineWidth = 11;
      for (const d of [0, THICK]) for (const p of solid) (trace(c, p, d), c.stroke(), c.fill());
      c.fillStyle = c.strokeStyle = pal.side;
      c.lineWidth = 2;
      for (let d = THICK; d > 0; d -= 4) for (const p of solid) (trace(c, p, d), c.fill(), d === THICK && c.stroke());
      // Світла смужка по нижньому краю
      c.strokeStyle = pal.wave;
      c.globalAlpha = 0.35;
      c.lineWidth = 3;
      for (const p of solid) (trace(c, p, THICK * 0.55), c.stroke());
      c.globalAlpha = 1;
      c.strokeStyle = INK;
      c.lineWidth = 7;
      for (const p of solid) (trace(c, p), c.stroke());
      c.fillStyle = c.strokeStyle = pal.ice;
      c.lineWidth = 2;
      for (const p of solid) (trace(c, p), c.fill(), c.stroke());
      plates.forEach((p, i) => {
        if (state[i] !== "0") return;
        const [mx, my] = mid(p);
        c.save();
        trace(c, p);
        c.clip();
        // Стики між уламками ледь видно
        c.strokeStyle = pal.crack;
        c.globalAlpha = 0.38;
        c.lineWidth = 3;
        c.stroke();
        // Подряпини від підошов і снігові латки
        c.globalAlpha = 0.5;
        c.strokeStyle = pal.worn;
        c.lineWidth = 3.5;
        for (let n = 0; n < 3; n++) {
          const a = -0.5 + noise(i * 7 + n) * 0.5;
          const x = mx - 40 + noise(i * 3 + n) * 80;
          const y = my - 32 + noise(i * 5 + n * 2) * 64;
          const l = 10 + noise(i + n * 9) * 24;
          c.beginPath();
          c.moveTo(x, y);
          c.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
          c.stroke();
        }
        c.globalAlpha = 1;
        if (props.current.twist === "glaze") {
          c.fillStyle = "#fff";
          c.globalAlpha = 0.75;
          c.beginPath();
          c.moveTo(mx - 34, my + 26);
          c.lineTo(mx + 14, my - 30);
          c.lineTo(mx + 28, my - 30);
          c.lineTo(mx - 20, my + 26);
          c.fill();
        } else if (noise(i * 11) > 0.6) {
          c.fillStyle = "#fff";
          c.beginPath();
          c.ellipse(mx + 8, my - 6, 26 + noise(i) * 18, 11 + noise(i * 2) * 7, 0.1, 0, Math.PI * 2);
          c.fill();
        }
        c.restore();
      });
      cache = { key, img };
      return img;
    };

    const draw = () => {
      raf = requestAnimationFrame(draw);
      const { plates, figures, twist, winner, dim } = props.current;
      const pal = PALETTES[twist ?? "day"];
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const cw = Math.round(cv.clientWidth * dpr);
      const ch = Math.round(cv.clientHeight * dpr);
      if (!cw || !ch) return;
      if (cv.width !== cw || cv.height !== ch) {
        cv.width = cw;
        cv.height = ch;
      }
      const now = performance.now();
      const free = ch - (pad.top + pad.bottom) * dpr;
      const scale = Math.min(cw / VIEW.w, free / VIEW.h);
      const ox = (cw - VIEW.w * scale) / 2;
      const oy = pad.top * dpr + (free - VIEW.h * scale) / 2 - VIEW.y * scale;
      const x0 = -ox / scale;
      const x1 = (cw - ox) / scale;
      const y0 = -oy / scale;
      const y1 = (ch - oy) / scale;

      const t = offset.current === null ? 0 : now - offset.current - RENDER_DELAY;
      const pair = around(buf.current, t);
      while (events.current.length && events.current[0].t <= t) play(events.current.shift()!);
      const F = pair?.b;
      const state = F && F.p.length === plates.length ? F.p : "0".repeat(plates.length);
      if (platesRef !== plates) {
        // Нова крижина (новий раунд): нічого з минулого не доживає
        if (platesRef?.length !== plates.length || platesRef?.[0]?.join() !== plates[0]?.join()) {
          shown = "";
          sinking.length = 0;
          last.clear();
          fish = null;
        }
        platesRef = plates;
      }
      if (shown !== state) {
        if (shown.length === state.length) for (let i = 0; i < state.length; i++) if (state[i] === "2" && shown[i] !== "2") sinking.push({ p: plates[i], born: now });
        shown = state;
      }

      g.setTransform(scale, 0, 0, scale, ox, oy);
      g.lineJoin = g.lineCap = "round";
      if (!calm && now < shakeUntil) {
        const j = ((shakeUntil - now) / 400) * 13;
        g.translate(Math.sin(now / 17) * j, Math.cos(now / 23) * j);
      }

      // ---------- Вода ----------
      g.fillStyle = pal.water;
      g.fillRect(x0 - 20, y0 - 20, x1 - x0 + 40, y1 - y0 + 40);
      g.strokeStyle = pal.deep;
      g.lineWidth = 16;
      for (let i = 0; i < 26; i++) {
        const y = 70 + ((i * 97) % 860);
        const x = x0 + ((noise(i) * (x1 - x0) + now * 0.006 * (1 + noise(i + 3))) % (x1 - x0));
        g.beginPath();
        g.moveTo(x - 70, y);
        g.quadraticCurveTo(x - 35, y - 12, x, y);
        g.quadraticCurveTo(x + 35, y + 12, x + 70, y);
        g.stroke();
      }
      g.strokeStyle = pal.wave;
      g.lineWidth = 4;
      for (let i = 0; i < 44; i++) {
        const y = 60 + ((i * 61) % 880);
        const x = x0 + ((noise(i + 50) * (x1 - x0) + now * 0.011) % (x1 - x0));
        const s = 12 + noise(i) * 16;
        const lift = Math.sin(now / 700 + i) * 3;
        g.globalAlpha = 0.35 + noise(i + 9) * 0.4;
        g.beginPath();
        g.moveTo(x - s, y + lift);
        g.quadraticCurveTo(x, y - 8 + lift, x + s, y + lift);
        g.stroke();
      }
      g.globalAlpha = 1;
      if (pal.sky === "night") {
        // Місячна доріжка
        g.fillStyle = pal.glow;
        for (let i = 0; i < 13; i++) {
          const w = 20 + noise(i + 20) * 60 + Math.sin(now / 500 + i) * 8;
          g.globalAlpha = 0.5;
          g.beginPath();
          g.ellipse(250 + (noise(i) - 0.5) * 70, 60 + i * 66, w, 4.5, 0, 0, Math.PI * 2);
          g.fill();
        }
        g.globalAlpha = 1;
      }
      const shoreKey = `${cw}x${ch} ${twist}`;
      if (shore?.key !== shoreKey) {
        const img = document.createElement("canvas");
        img.width = Math.ceil((x1 - x0 + 60) * scale);
        img.height = Math.ceil((60 - y0 + 30) * scale);
        const c = img.getContext("2d")!;
        c.setTransform(scale, 0, 0, scale, (30 - x0) * scale, (30 - y0) * scale);
        paintShore(c, x0 - 30, x1 + 30, y0 - 30, pal);
        shore = { key: shoreKey, img };
      }
      g.drawImage(shore.img, x0 - 30, y0 - 30, shore.img.width / scale, shore.img.height / scale);
      paintCrowd(g, pal, calm ? 0 : now);

      // ---------- Крижина ----------
      // Нахил: афінно хилимо все, що стоїть на льоду
      const lx = pair ? lerp(pair.a.l[0], pair.b.l[0], pair.k) / 100 : 0;
      const ly = pair ? lerp(pair.a.l[1], pair.b.l[1], pair.k) / 100 : 0;
      const sway = calm ? 0 : Math.sin(now / 1100) * 2.5;
      const lean = (x: number, y: number): [number, number] => [x, y + (x - ICE.cx) * lx * 0.085 + (y - ICE.cy) * ly * 0.12 + sway];
      g.save();
      g.transform(1, lx * 0.085, 0, 1 + ly * 0.12, 0, -ICE.cx * lx * 0.085 - ICE.cy * ly * 0.12 + sway);

      // Тоне відламане
      for (let i = sinking.length - 1; i >= 0; i--) {
        const s = sinking[i];
        const k = (now - s.born) / 1300;
        if (k >= 1) {
          sinking.splice(i, 1);
          continue;
        }
        const [mx, my] = mid(s.p);
        g.globalAlpha = (1 - k) * 0.95;
        trace(g, s.p, k * 46, 1 - k * 0.22, mx, my);
        g.fillStyle = k < 0.18 ? pal.worn : pal.side;
        g.fill();
        g.strokeStyle = INK;
        g.lineWidth = 4 * (1 - k);
        g.stroke();
        g.globalAlpha = (1 - k) * 0.8;
        trace(g, s.p, 6, 0.95 + k * 0.3, mx, my);
        g.strokeStyle = "#fff";
        g.lineWidth = 5 * (1 - k);
        g.stroke();
        g.globalAlpha = 1;
      }

      const px = Math.min(2, scale);
      g.drawImage(ice(state, plates, px, `${state}|${px.toFixed(3)}|${twist}|${plates[0]?.slice(0, 4).join()}`), 0, 0, ICE.w, Math.ceil((ICE.h + 60) * px) / px);

      // Тріснуті — живі: хитаються й темнішають
      plates.forEach((p, i) => {
        if (state[i] !== "1") return;
        const [mx, my] = mid(p);
        const j = calm ? 0 : Math.sin(now / 38 + i) * 2.2;
        const pulse = 0.5 + Math.sin(now / 90 + i) * 0.5;
        g.save();
        g.translate(j, Math.abs(j) * 0.8 + 3);
        g.lineJoin = "round";
        for (const d of [THICK - 6, 0]) {
          trace(g, p, d, 0.955, mx, my);
          g.fillStyle = d ? pal.side : pal.worn;
          g.strokeStyle = INK;
          g.lineWidth = 7;
          g.stroke();
          g.fill();
        }
        g.globalAlpha = pulse * 0.3;
        g.fillStyle = pal.side;
        trace(g, p, 0, 0.955, mx, my);
        g.fill();
        g.globalAlpha = 1;
        // Блискавка-тріщина крізь уламок
        g.beginPath();
        for (let n = 0; n < p.length; n += Math.max(4, Math.floor(p.length / 6) * 2)) {
          g.moveTo(mx + (noise(i + n) - 0.5) * 12, my + (noise(i * 2 + n) - 0.5) * 12);
          const ex = mx + (p[n] - mx) * 0.88;
          const ey = my + (p[n + 1] - my) * 0.88;
          g.lineTo((mx + ex) / 2 + (noise(i * 3 + n) - 0.5) * 22, (my + ey) / 2 + (noise(i * 5 + n) - 0.5) * 22);
          g.lineTo(ex, ey);
        }
        g.strokeStyle = pal.water;
        g.lineWidth = 6;
        g.stroke();
        g.restore();
      });

      // Тінь великої риби просвічує крізь лід
      if (pair && F!.f.length) {
        const [bx, by, bk] = F!.f;
        const A = pair.a.f.length ? pair.a.f : F!.f;
        const fx = lerp(A[0], bx, pair.k);
        const fy = lerp(A[1], by, pair.k);
        const near = 1 - bk / 100;
        const move = Math.hypot(bx - A[0], by - A[1]);
        if (move > 1.5) fishAngle = turn(fishAngle, Math.atan2(by - A[1], bx - A[0]), 0.2);
        g.save();
        g.translate(fx, fy);
        g.globalAlpha = 0.28 + near * 0.3;
        g.fillStyle = "#0a1a2a";
        paintShadow(g, fishAngle, calm ? 0 : now, 0.8 + near * 0.5);
        if (near > 0.45) {
          g.globalAlpha = 0.5 + Math.sin(now / 60) * 0.4;
          g.strokeStyle = "#ff4d3d";
          g.lineWidth = 6;
          g.setLineDash([22, 16]);
          g.lineDashOffset = -now / 20;
          g.beginPath();
          g.ellipse(0, 0, 125, 96, 0, 0, Math.PI * 2);
          g.stroke();
          g.setLineDash([]);
        }
        g.restore();
      }
      // Коло навколо самовара: тут зараз буде дірка
      for (const [sx, sy, left] of F?.s ?? []) {
        g.globalAlpha = 0.22 + (1 - left / 100) * 0.3;
        g.fillStyle = "#ff7a45";
        g.beginPath();
        g.ellipse(sx, sy, ICE.samovarR, ICE.samovarR * 0.86, 0, 0, Math.PI * 2);
        g.fill();
        g.globalAlpha = 1;
      }
      g.restore();

      // ---------- Усе, що стоїть і плаває: за глибиною ----------
      const items: { y: number; draw: () => void }[] = [];
      for (const [cx, cy, idx] of F?.c ?? []) {
        const [x, y] = lean(cx, cy);
        const hop = calm ? 0 : Math.abs(Math.sin(now / 260 + cx)) * 9;
        items.push({
          y,
          draw: () => {
            g.fillStyle = "rgba(20,34,43,.22)";
            g.beginPath();
            g.ellipse(x, y + 4, 24, 9, 0, 0, Math.PI * 2);
            g.fill();
            g.save();
            g.translate(x, y - 6 - hop);
            g.scale(1.15, 1.15);
            const k = ICE_POWER_LIST[idx];
            if (k === "pie") paintPie(g);
            else if (k === "boots") paintBoot(g);
            else if (k === "balls") paintBalls(g);
            else (g.scale(0.75, 0.75), paintSamovar(g, 1, now));
            g.restore();
          },
        });
      }
      for (const [sx, sy, left] of F?.s ?? []) {
        const [x, y] = lean(sx, sy);
        items.push({ y, draw: () => (g.save(), g.translate(x, y), g.scale(1.25, 1.25), paintSamovar(g, left / 100, now), g.restore()) });
      }
      for (const [bx, by, h] of F?.b ?? []) {
        items.push({
          y: by,
          draw: () => {
            g.fillStyle = "rgba(20,34,43,.25)";
            g.beginPath();
            g.ellipse(bx, by, 10, 5, 0, 0, Math.PI * 2);
            g.fill();
            g.beginPath();
            g.arc(bx, by - 26 - h, 12, 0, Math.PI * 2);
            g.fillStyle = "#fff";
            g.fill();
            g.strokeStyle = INK;
            g.lineWidth = 3.5;
            g.stroke();
          },
        });
      }
      const names: { x: number; y: number; s: string; color: string; wet: boolean }[] = [];
      if (pair)
        pair.b.k.forEach((B, i) => {
          const A = pair.a.k[i] ?? B;
          const fig = figures[i];
          if (!fig) return;
          // Витягли на лід — це стрибок, а не ковзання через усе поле
          const hop = Math.hypot(B[0] - A[0], B[1] - A[1]) > 90;
          const wx = hop ? B[0] : lerp(A[0], B[0], pair.k);
          const wy = hop ? B[1] : lerp(A[1], B[1], pair.k);
          const wet = !!(B[3] & ICE_FLAG.swim);
          const prev = last.get(i);
          let vx = prev?.vx ?? 0;
          let vy = prev?.vy ?? 0;
          if (prev && now > prev.t) {
            const dt = (now - prev.t) / 1000;
            vx += (Math.max(-900, Math.min(900, (wx - prev.x) / dt)) - vx) * 0.18;
            vy += (Math.max(-900, Math.min(900, (wy - prev.y) / dt)) - vy) * 0.18;
          }
          last.set(i, { x: wx, y: wy, vx, vy, t: now });
          const pose: Pose = { color: fig.color, head: fig.head, a: turn(A[2] / 100, B[2] / 100, pair.k), buttons: B[5], flags: B[3], charge: B[4] / 100, vx: calm ? 0 : vx, vy: calm ? 0 : vy, t: now + i * 377 };
          const [x, y] = wet ? [wx, wy] : lean(wx, wy);
          items.push({
            y,
            draw: () => {
              if (wet && B[3] & ICE_FLAG.rescue) {
                // Мотузка з криги: зараз витягнуть
                const d = Math.hypot(ICE.cx - x, ICE.cy - y) || 1;
                const ex = x + ((ICE.cx - x) / d) * 120;
                const ey = y + ((ICE.cy - y) / d) * 120;
                for (const [w, c] of [[10, INK], [5, "#e9c98a"]] as const) {
                  g.beginPath();
                  g.moveTo(x, y);
                  g.quadraticCurveTo((x + ex) / 2, (y + ey) / 2 + 16 + Math.sin(now / 120) * 5, ex, ey);
                  g.strokeStyle = c;
                  g.lineWidth = w;
                  g.stroke();
                }
              }
              g.save();
              if (!wet) {
                g.fillStyle = "rgba(20,34,43,.26)";
                g.beginPath();
                g.ellipse(x, y + 5, 34, 13, 0, 0, Math.PI * 2);
                g.fill();
                if (pose.charge > 0) {
                  // Розгін: дуга навколо ніг і стрілка, куди полетить
                  const c = pose.charge;
                  g.strokeStyle = INK;
                  g.lineWidth = 13;
                  g.beginPath();
                  g.ellipse(x, y + 3, 42, 19, 0, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * c);
                  g.stroke();
                  g.strokeStyle = c > 0.95 ? "#ff4d3d" : "#ffd23f";
                  g.lineWidth = 7;
                  g.stroke();
                  const l = 60 + c * 80;
                  const [ux, uy] = [Math.cos(pose.a), Math.sin(pose.a)];
                  g.fillStyle = fig.color;
                  g.strokeStyle = INK;
                  g.lineWidth = 5;
                  g.beginPath();
                  g.moveTo(x + ux * (l + 26), y + uy * (l + 26));
                  g.lineTo(x + ux * l - uy * 17, y + uy * l + ux * 17);
                  g.lineTo(x + ux * l + uy * 17, y + uy * l - ux * 17);
                  g.closePath();
                  g.stroke();
                  g.fill();
                }
                if (B[3] & ICE_FLAG.ram && !calm) {
                  g.strokeStyle = "#fff";
                  g.lineWidth = 6;
                  g.globalAlpha = 0.85;
                  const m = Math.hypot(vx, vy) || 1;
                  for (const s of [-1, 0, 1]) {
                    const bx = x - (vx / m) * 34 - (vy / m) * s * 18;
                    const by = y - 34 - (vy / m) * 34 + (vx / m) * s * 18;
                    g.beginPath();
                    g.moveTo(bx, by);
                    g.lineTo(bx - (vx / m) * (30 + noise(s + 2) * 34), by - (vy / m) * (30 + noise(s + 2) * 34));
                    g.stroke();
                  }
                  g.globalAlpha = 1;
                }
                if (B[3] & ICE_FLAG.fresh) g.globalAlpha = 0.55 + Math.sin(now / 60) * 0.35;
              }
              g.translate(x, y);
              g.scale(GROW, GROW);
              if (wet) paintSwimmer(g, pose);
              else paintSkater(g, pose);
              g.restore();
              if (winner === i) {
                g.save();
                g.translate(x, y - (wet ? 100 : 160) + (calm ? 0 : Math.sin(now / 200) * 5));
                g.beginPath();
                g.moveTo(-26, 14);
                for (const [qx, qy] of [[-32, -18], [-13, -3], [0, -26], [13, -3], [32, -18], [26, 14]]) g.lineTo(qx, qy);
                g.closePath();
                g.fillStyle = "#ffd23f";
                g.fill();
                g.strokeStyle = INK;
                g.lineWidth = 5;
                g.stroke();
                g.restore();
              }
            },
          });
          names.push({ x, y: y + (wet ? 42 : 34), s: fig.name, color: fig.color, wet });
        });
      if (fish) {
        const k = (now - fish.born) / 1000;
        if (k > 1) fish = null;
        else {
          const f = fish;
          items.push({ y: f.y + 20, draw: () => (g.save(), g.translate(f.x, f.y + 34), g.scale(1.25, 1.25), paintFish(g, Math.sin(Math.min(1, k) * Math.PI) ** 0.6, now), g.restore()) });
        }
      }
      items.sort((a, b) => a.y - b.y).forEach((i) => i.draw());

      // ---------- Бризки, кільця, написи ----------
      for (let i = rings.length - 1; i >= 0; i--) {
        const r = rings[i];
        const k = (now - r.born) / 520;
        if (k >= 1) {
          rings.splice(i, 1);
          continue;
        }
        g.globalAlpha = 1 - k;
        g.strokeStyle = "#fff";
        g.lineWidth = 9 * (1 - k) + 1;
        g.beginPath();
        g.ellipse(r.x, r.y, r.r * (0.25 + k * 0.75), r.r * (0.25 + k * 0.75) * 0.55, 0, 0, Math.PI * 2);
        g.stroke();
      }
      g.globalAlpha = 1;
      for (let i = bits.length - 1; i >= 0; i--) {
        const b = bits[i];
        const s = (now - b.born) / 1000;
        const k = (now - b.born) / b.life;
        if (k >= 1) {
          bits.splice(i, 1);
          continue;
        }
        const x = b.x + b.vx * s;
        const y = b.y + b.vy * s - Math.max(0, b.z + b.vz * s - 520 * s * s);
        g.beginPath();
        if (b.button) {
          g.ellipse(x, y, b.size, b.size * Math.abs(Math.cos(now / 70)) + 2, 0.4, 0, Math.PI * 2);
          g.fillStyle = "#3a2a1c";
          g.fill();
          g.strokeStyle = "#ffd23f";
          g.lineWidth = 3;
          g.stroke();
        } else {
          g.arc(x, y, b.size * (1 - k * 0.7), 0, Math.PI * 2);
          g.fillStyle = b.color;
          g.globalAlpha = Math.min(1, (1 - k) * 2);
          g.fill();
          g.globalAlpha = 1;
        }
      }
      for (const n of names) {
        g.globalAlpha = n.wet ? 0.8 : 1;
        text(g, n.s.length > 22 ? n.s.slice(0, 21) + "…" : n.s, n.x, n.y, n.wet ? 19 : 23, "#fff");
      }
      g.globalAlpha = 1;

      // Сніг; у вітрюган — косі смуги туди, куди несе
      const wx = pair ? lerp(pair.a.w[0], pair.b.w[0], pair.k) / 100 : 0;
      const wy = pair ? lerp(pair.a.w[1], pair.b.w[1], pair.k) / 100 : 0;
      const windy = twist === "wind";
      const W = x1 - x0;
      const Hh = y1 - y0;
      g.strokeStyle = g.fillStyle = "#fff";
      drift.x += windy ? wx * 26 : 0.5;
      drift.y += windy ? wy * 26 + 0.6 : 1.1;
      const count = calm ? 24 : windy ? 90 : 56;
      for (let i = 0; i < count; i++) {
        const d = 0.6 + noise(i + 70) * 0.8;
        const x = x0 + ((((noise(i) * W + drift.x * d) % W) + W) % W);
        const y = y0 + ((((noise(i + 200) * Hh + drift.y * d) % Hh) + Hh) % Hh);
        g.globalAlpha = 0.85;
        if (windy && Math.hypot(wx, wy) > 0.15) {
          g.lineWidth = 3 * d;
          g.beginPath();
          g.moveTo(x, y);
          g.lineTo(x - wx * 60 * d, y - wy * 60 * d);
          g.stroke();
        } else {
          g.beginPath();
          g.arc(x, y, 3.4 * d, 0, Math.PI * 2);
          g.fill();
        }
      }
      g.globalAlpha = 1;
      for (let i = pops.length - 1; i >= 0; i--) {
        const p = pops[i];
        const k = (now - p.born) / 1000;
        if (k >= 1) {
          pops.splice(i, 1);
          continue;
        }
        g.save();
        g.translate(Math.max(110, Math.min(ICE.w - 110, p.x)), Math.max(0, p.y - k * 44));
        const s = k < 0.15 ? 0.5 + k * 4 : 1.1 - Math.min(0.1, (k - 0.15) * 0.6);
        g.scale(s, s);
        g.rotate(-0.07);
        g.globalAlpha = k > 0.7 ? (1 - k) / 0.3 : 1;
        text(g, p.text, 0, 0, 38, p.color);
        g.restore();
      }
      if (dim) {
        g.setTransform(1, 0, 0, 1, 0, 0);
        g.fillStyle = "rgba(12,24,32,.42)";
        g.fillRect(0, 0, cw, ch);
      }
    };
    const drift = { x: 0, y: 0 };
    raf = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, [buf, offset, events]);

  return (
    <div ref={box} className="tv-pad">
      <canvas ref={canvas} data-testid="ice-canvas" />
      <div data-alb="ice-arena" className="pointer-events-none absolute" style={field} />
    </div>
  );
}

/** Маленька фігура для карток і телефона: той самий малюнок, що й на ТВ */
export function IceDoll({ color, head, buttons = 3, charge = 0, flags = 0, a = 0.6, size = 96, className = "" }: { color: string; head: string; buttons?: number; charge?: number; flags?: number; a?: number; size?: number; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current!;
    const g = cv.getContext("2d")!;
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    cv.width = cv.height = size * dpr;
    let raf = 0;
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const draw = () => {
      if (!calm) raf = requestAnimationFrame(draw);
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, cv.width, cv.height);
      const k = (size * dpr) / 150;
      g.setTransform(k, 0, 0, k, (size * dpr) / 2, size * dpr * 0.88);
      const pose: Pose = { color, head, a, buttons, flags, charge, vx: 0, vy: 0, t: calm ? 0 : performance.now() };
      if (flags & ICE_FLAG.swim) (g.translate(0, -24), g.scale(1.35, 1.35), paintSwimmer(g, pose));
      else paintSkater(g, pose);
    };
    draw();
    return () => cancelAnimationFrame(raf);
  }, [color, head, buttons, charge, flags, a, size]);
  return <canvas ref={ref} className={`shrink-0 ${className}`} style={{ width: size, height: size }} aria-hidden />;
}
