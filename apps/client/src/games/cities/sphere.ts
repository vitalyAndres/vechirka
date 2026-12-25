/** Глобус «Міст»: ортографічна куля на canvas із кордонами «Де це?». Кордони ходять у кадрі як одиничні вектори */
import { whereDecode, type CitArea, type LatLon, type WhereMapFile } from "@vechirka/shared";
import { serverUrl } from "../../lib/colyseus";

export type Vec = [number, number, number];
const RAD = Math.PI / 180;

export const vec = ([la, lo]: LatLon): Vec => {
  const c = Math.cos(la * RAD);
  return [c * Math.cos(lo * RAD), c * Math.sin(lo * RAD), Math.sin(la * RAD)];
};
const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const norm = (a: Vec): Vec => {
  const l = Math.hypot(...a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
export const angle = (a: Vec, b: Vec) => Math.acos(Math.max(-1, Math.min(1, dot(a, b))));

/** Точка на дузі великого кола; для протилежних точок обираємо шлях через північ */
export function slerp(a: Vec, b: Vec, t: number): Vec {
  const w = angle(a, b);
  if (w < 1e-6) return b;
  if (w > Math.PI - 1e-3) return t < 0.5 ? slerp(a, [0, 0, 1], t * 2) : slerp([0, 0, 1], b, t * 2 - 1);
  const s = Math.sin(w);
  const x = Math.sin((1 - t) * w) / s;
  const y = Math.sin(t * w) / s;
  return [a[0] * x + b[0] * y, a[1] * x + b[1] * y, a[2] * x + b[2] * y];
}
export const mix = (list: [Vec, number][]): Vec => norm(list.reduce<Vec>((s, [v, k]) => [s[0] + v[0] * k, s[1] + v[1] * k, s[2] + v[2] * k], [0, 0, 0]));

// ---------- Дані ----------

interface Ring {
  full: Float32Array;
  low: Float32Array;
  mid: Vec;
  /** Кутовий радіус */
  r: number;
}
interface Land {
  id: string;
  rings: Ring[];
  quiet: boolean;
}
export interface GlobeData {
  world: Land[];
  lakes: Ring[];
  /** Області України */
  home: Land[];
  homeRivers: Ring[];
  dots: Record<string, [Vec, number, boolean][]>;
}

/** Відкидаємо точки, що ближчі за step радіан до попередньої */
function thin(p: Float32Array, step: number): Float32Array {
  const out: number[] = [p[0], p[1], p[2]];
  for (let i = 3; i < p.length; i += 3) {
    const k = out.length - 3;
    if (Math.hypot(p[i] - out[k], p[i + 1] - out[k + 1], p[i + 2] - out[k + 2]) >= step) out.push(p[i], p[i + 1], p[i + 2]);
  }
  return Float32Array.from(out);
}

function ring(line: number[], q: number): Ring {
  const g = whereDecode(line, q);
  const full = new Float32Array((g.length / 2) * 3);
  const s: Vec = [0, 0, 0];
  for (let i = 0; i < g.length; i += 2) {
    const v = vec([g[i + 1], g[i]]);
    full.set(v, (i / 2) * 3);
    for (let k = 0; k < 3; k++) s[k] += v[k];
  }
  const mid = norm(s);
  let r = 0;
  for (let i = 0; i < full.length; i += 3) r = Math.max(r, angle(mid, [full[i], full[i + 1], full[i + 2]]));
  return { full, low: thin(full, 0.007), mid, r };
}

const get = <T,>(url: string) => fetch(`${serverUrl()}${url}`).then((r) => (r.ok ? (r.json() as Promise<T>) : Promise.reject(new Error(`${url}: ${r.status}`))));
const lands = (f: WhereMapFile): Land[] => f.areas.map((a) => ({ id: a.id, quiet: a.c === "сусід", rings: a.r.map((r) => ring(r, f.q)) }));

let loading: Promise<GlobeData> | null = null;
export function loadGlobe(): Promise<GlobeData> {
  loading ??= Promise.all([get<WhereMapFile>("/where/map/world"), get<WhereMapFile>("/where/map/ukraine"), get<Record<string, number[][]>>("/cities/dots")]).then(([w, u, d]) => ({
    world: lands(w),
    lakes: w.lakes.map((l) => ring(l, w.q)),
    home: lands(u).filter((l) => !l.quiet),
    homeRivers: u.rivers.filter(([big]) => big).map(([, l]) => ring(l, u.q)),
    dots: Object.fromEntries(Object.entries(d).map(([ch, list]) => [ch, list.map(([la, lo, rare, ua]) => [vec([la, lo]), rare, !!ua] as [Vec, number, boolean])])),
  }));
  loading.catch(() => (loading = null));
  return loading;
}

// ---------- Камера ----------

export interface Cam {
  at: Vec;
  /** Радіус кулі, px */
  r: number;
}

export class Eye {
  x = 0;
  y = 0;
  w = 1;
  h = 1;
  /** Смуга зверху під панеллю платформи: підписи туди не лізуть */
  top = 0;
  r = 300;
  f: Vec = [1, 0, 0];
  e: Vec = [0, 1, 0];
  n: Vec = [0, 0, 1];

  aim(at: Vec, r: number) {
    this.f = at;
    this.r = r;
    const flat = Math.hypot(at[0], at[1]);
    if (flat > 1e-4) this.e = [-at[1] / flat, at[0] / flat, 0];
    this.n = [at[1] * this.e[2] - at[2] * this.e[1], at[2] * this.e[0] - at[0] * this.e[2], at[0] * this.e[1] - at[1] * this.e[0]];
  }
  /** Екранна точка; up — висота над поверхнею в радіусах; null — за кулею */
  see(v: Vec, up = 0): [number, number] | null {
    const k = 1 + up;
    const a = dot(v, this.e) * k;
    const b = dot(v, this.n) * k;
    if (dot(v, this.f) < 0 && a * a + b * b < 1) return null;
    return [this.x + a * this.r, this.y - b * this.r];
  }
}

export const INK = { sky: "#1b2836", sea: "#2f6f8d", sea2: "#1d4d69", land: "#f1e7d0", been: "#ffc814", edge: "#8a7d63", ink: "#16202b", line: "#ffffff" };

function trace(ctx: CanvasRenderingContext2D, eye: Eye, ring: Ring, low: boolean, open = false) {
  const p = low ? ring.low : ring.full;
  const { e, n, f, r, x, y } = eye;
  let out = true;
  for (let i = 0; i < p.length; i += 3) {
    let a = p[i] * e[0] + p[i + 1] * e[1] + p[i + 2] * e[2];
    let b = p[i] * n[0] + p[i + 1] * n[1] + p[i + 2] * n[2];
    if (p[i] * f[0] + p[i + 1] * f[1] + p[i + 2] * f[2] < 0) {
      // Те, що за обрієм, тулимо до краю диска
      const l = Math.hypot(a, b) || 1;
      a /= l;
      b /= l;
    }
    if (out) ctx.moveTo(x + a * r, y - b * r);
    else ctx.lineTo(x + a * r, y - b * r);
    out = false;
  }
  if (!open) ctx.closePath();
}

/** Чи видно кільце взагалі: спершу обрій, потім краї екрана */
function seen(eye: Eye, g: Ring): boolean {
  const d = angle(g.mid, eye.f);
  if (d - g.r > Math.PI / 2) return false;
  if (g.r * eye.r < 0.7) return false;
  const reach = Math.hypot(Math.max(eye.x, eye.w - eye.x), Math.max(eye.y, eye.h - eye.y)) / eye.r;
  return reach >= 1 || d - g.r < Math.asin(reach) + 0.02;
}

export function drawGlobe(ctx: CanvasRenderingContext2D, data: GlobeData | null, eye: Eye, o: { area: CitArea; visited: Set<string>; moving: boolean }) {
  const { x, y, r, w, h } = eye;
  ctx.clearRect(0, 0, w, h);
  const close = r > Math.hypot(w, h);
  if (!close) {
    // Повітря навколо кулі
    const air = ctx.createRadialGradient(x, y, r * 0.98, x, y, r * 1.12);
    air.addColorStop(0, "#9fd3e866");
    air.addColorStop(1, "#9fd3e800");
    ctx.fillStyle = air;
    ctx.beginPath();
    ctx.arc(x, y, r * 1.12, 0, 7);
    ctx.fill();
  }
  ctx.save();
  ctx.beginPath();
  if (close) ctx.rect(0, 0, w, h);
  else ctx.arc(x, y, r, 0, 7);
  ctx.fillStyle = INK.sea;
  ctx.fill();
  ctx.clip();
  // Сітка
  ctx.strokeStyle = "#ffffff1c";
  ctx.lineWidth = Math.max(1, h / 900);
  ctx.beginPath();
  const step = close ? 2 : 15;
  const line = (at: (t: number) => LatLon, from: number, to: number, d: number) => {
    let pen = false;
    for (let t = from; t <= to; t += d) {
      const p = eye.see(vec(at(t)));
      if (p) pen ? ctx.lineTo(...p) : ctx.moveTo(...p);
      pen = !!p;
    }
  };
  if (!close) {
    for (let lo = -180; lo < 180; lo += step) line((t) => [t, lo], -75, 75, 5);
    for (let la = -75; la <= 75; la += step) line((t) => [la, t], -180, 180, 5);
  }
  ctx.stroke();
  if (data) {
    const low = !close && r < 1100;
    ctx.lineJoin = "round";
    ctx.strokeStyle = INK.edge;
    ctx.lineWidth = Math.max(0.8, h / 1100);
    for (const l of data.world) {
      const vis = l.rings.filter((g) => seen(eye, g));
      if (!vis.length) continue;
      ctx.beginPath();
      for (const g of vis) trace(ctx, eye, g, low);
      ctx.fillStyle = o.area === "ukraine" ? (l.id === "UA" ? INK.land : "#c9c3b2") : o.visited.has(l.id) ? INK.been : INK.land;
      ctx.fill("evenodd");
      ctx.stroke();
    }
    if (o.area === "ukraine")
      for (const l of data.home) {
        ctx.beginPath();
        for (const g of l.rings) trace(ctx, eye, g, false);
        ctx.fillStyle = o.visited.has(l.id) ? INK.been : INK.land;
        ctx.fill("evenodd");
        ctx.stroke();
      }
    if (!o.moving || close) {
      ctx.fillStyle = INK.sea;
      ctx.beginPath();
      for (const g of data.lakes) if (seen(eye, g) && g.r * r > 2) trace(ctx, eye, g, low);
      ctx.fill();
    }
    if (o.area === "ukraine") {
      ctx.strokeStyle = "#4d90ad";
      ctx.lineWidth = h / 380;
      ctx.beginPath();
      for (const g of data.homeRivers) if (seen(eye, g)) trace(ctx, eye, g, false, true);
      ctx.stroke();
    }
  }
  if (!close) {
    // Нічний бік: м'яка тінь праворуч унизу
    const shade = ctx.createRadialGradient(x - r * 0.42, y - r * 0.46, r * 0.55, x - r * 0.2, y - r * 0.2, r * 1.32);
    shade.addColorStop(0, "#0b182600");
    shade.addColorStop(0.62, "#0b182640");
    shade.addColorStop(1, "#0b1826c8");
    ctx.fillStyle = shade;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  ctx.restore();
}

/** Вогники міст на потрібну літеру */
export function drawDots(ctx: CanvasRenderingContext2D, data: GlobeData | null, eye: Eye, letter: string, area: CitArea, alpha: number) {
  const list = data?.dots[letter];
  if (!list || alpha <= 0) return;
  const u = (eye.h - eye.top) / 100;
  for (const [v, rare, ua] of list) {
    if (area === "ukraine" && !ua) continue;
    const p = eye.see(v);
    if (!p || p[0] < 0 || p[1] < 0 || p[0] > eye.w || p[1] > eye.h) continue;
    const s = (area === "ukraine" ? [1, 0.85, 0.7, 0.55] : [0.62, 0.52, 0.4, 0.3])[rare - 1] * u;
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    ctx.arc(p[0], p[1], s + u * 0.16, 0, 7);
    ctx.fillStyle = INK.ink;
    ctx.fill();
    ctx.beginPath();
    ctx.arc(p[0], p[1], s, 0, 7);
    ctx.fillStyle = "#ff5b3a";
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

/** Висота дуги: далекі рейси піднімаються вище й визирають з-за обрію */
const lift = (w: number) => 0.012 + 0.2 * (w / Math.PI) ** 1.2;

export interface ArcStyle {
  color: string;
  width: number;
  dash?: number[];
  casing?: string;
  flat?: boolean;
}

/** Дуга від a до b, намальована до частки till; повертає вістря й напрямок */
export function drawArc(ctx: CanvasRenderingContext2D, eye: Eye, a: Vec, b: Vec, till: number, s: ArcStyle): { x: number; y: number; dir: number } | null {
  const w = angle(a, b);
  const up = s.flat ? 0.004 : lift(w);
  const n = Math.max(12, Math.min(90, Math.ceil(w * 40)));
  const pts: ([number, number] | null)[] = [];
  for (let i = 0; i <= n; i++) {
    const t = (i / n) * till;
    pts.push(eye.see(slerp(a, b, t), Math.sin(Math.PI * t) * up));
  }
  const go = () => {
    ctx.beginPath();
    let pen = false;
    for (const p of pts) {
      if (p) pen ? ctx.lineTo(...p) : ctx.moveTo(...p);
      pen = !!p;
    }
    ctx.stroke();
  };
  ctx.lineCap = s.dash ? "butt" : "round";
  ctx.lineJoin = "round";
  if (s.casing) {
    ctx.strokeStyle = s.casing;
    ctx.lineWidth = s.width * 1.9;
    go();
  }
  if (s.dash) ctx.setLineDash(s.dash);
  ctx.strokeStyle = s.color;
  ctx.lineWidth = s.width;
  go();
  ctx.setLineDash([]);
  const tip = pts[n];
  const back = pts[n - 1] ?? pts[n - 2];
  return tip && back ? { x: tip[0], y: tip[1], dir: Math.atan2(tip[1] - back[1], tip[0] - back[0]) } : null;
}

/** Літак згори, носом праворуч; s — довжина */
export function drawPlane(ctx: CanvasRenderingContext2D, x: number, y: number, dir: number, s: number, color: string) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(dir);
  ctx.scale(s / 20, s / 20);
  ctx.beginPath();
  ctx.moveTo(11, 0);
  ctx.quadraticCurveTo(9.5, -1.7, 6, -1.7);
  ctx.lineTo(3, -1.7);
  ctx.lineTo(-3, -10);
  ctx.lineTo(-5.6, -10);
  ctx.lineTo(-2.4, -1.6);
  ctx.lineTo(-7, -1.3);
  ctx.lineTo(-9, -4.4);
  ctx.lineTo(-10.8, -4.4);
  ctx.lineTo(-9.6, 0);
  ctx.lineTo(-10.8, 4.4);
  ctx.lineTo(-9, 4.4);
  ctx.lineTo(-7, 1.3);
  ctx.lineTo(-2.4, 1.6);
  ctx.lineTo(-5.6, 10);
  ctx.lineTo(-3, 10);
  ctx.lineTo(3, 1.7);
  ctx.lineTo(6, 1.7);
  ctx.quadraticCurveTo(9.5, 1.7, 11, 0);
  ctx.closePath();
  ctx.lineWidth = 3;
  ctx.lineJoin = "round";
  ctx.strokeStyle = INK.ink;
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.restore();
}

/** Підпис міста: табличка поруч із точкою, завжди в кадрі */
export function drawTag(ctx: CanvasRenderingContext2D, eye: Eye, p: [number, number], text: string, size: number, bg: string, fg: string, right: number) {
  ctx.font = `800 ${size}px "Golos Text Variable", system-ui, sans-serif`;
  const w = ctx.measureText(text).width + size * 0.9;
  const h = size * 1.5;
  const x = Math.max(4, Math.min(right - w - 4, p[0] - w / 2));
  const above = p[1] - h - size * 0.75;
  const y = above > eye.top + 4 ? above : p[1] + size * 0.75;
  ctx.fillStyle = bg;
  ctx.strokeStyle = INK.ink;
  ctx.lineWidth = size * 0.13;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, size * 0.22);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = fg;
  ctx.textBaseline = "middle";
  ctx.fillText(text, x + size * 0.45, y + h * 0.53);
}

export function drawStop(ctx: CanvasRenderingContext2D, p: [number, number], r: number, fill: string) {
  ctx.beginPath();
  ctx.arc(p[0], p[1], r * 1.45, 0, 7);
  ctx.fillStyle = INK.ink;
  ctx.fill();
  ctx.beginPath();
  ctx.arc(p[0], p[1], r, 0, 7);
  ctx.fillStyle = fill;
  ctx.fill();
}
