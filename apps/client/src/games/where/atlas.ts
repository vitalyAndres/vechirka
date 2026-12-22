/** Мапа «Де це?»: дані, камера й малювання. Проєкція Меркатора, увесь світ — квадрат 0..1 */
import { mercX, mercY, unmercLat, whereDecode, whereLon, type LatLon, type WhereBox, type WhereMapFile } from "@vechirka/shared";
import { serverUrl } from "../../lib/colyseus";

export type MapName = "world" | "ukraine" | "city";

export const INKS = { sea: "#a9d0d8", ink: "#1d2b33", border: "#8d7a56", other: "#d8d2c0", river: "#6faab8" };
/** Чотири відтінки паперового атласу: сусіди не зливаються */
const TINTS = ["#f4e7c3", "#ecd9ae", "#e3dfb4", "#f1dcc0", "#dcd9a8"];

interface Shape {
  id: string;
  path: Path2D;
  fill: string;
  quiet: boolean;
  box: [number, number, number, number];
}
export interface Atlas {
  shapes: Shape[];
  lakes: Path2D | null;
  rivers: [Path2D, Path2D] | null;
}

const loading = new Map<string, Promise<Atlas>>();
export function loadAtlas(name: MapName): Promise<Atlas> {
  // Під плитками вулиць лежить мапа України: видно, доки плитки вантажаться
  const file = name === "world" ? "world" : "ukraine";
  let p = loading.get(file);
  if (!p) {
    p = fetch(`${serverUrl()}/where/map/${file}`)
      .then((r) => (r.ok ? (r.json() as Promise<WhereMapFile>) : Promise.reject(new Error(`мапа: ${r.status}`))))
      .then(build);
    p.catch(() => loading.delete(file));
    loading.set(file, p);
  }
  return p;
}

function trace(path: Path2D, line: number[], close: boolean, box?: Shape["box"]) {
  for (let i = 0; i < line.length; i += 2) {
    const x = mercX(line[i]);
    const y = mercY(line[i + 1]);
    if (i) path.lineTo(x, y);
    else path.moveTo(x, y);
    if (box) {
      box[0] = Math.min(box[0], x);
      box[1] = Math.min(box[1], y);
      box[2] = Math.max(box[2], x);
      box[3] = Math.max(box[3], y);
    }
  }
  if (close) path.closePath();
}

function build(f: WhereMapFile): Atlas {
  const shapes = f.areas.map((a, i) => {
    const path = new Path2D();
    const box: Shape["box"] = [9, 9, -9, -9];
    for (const r of a.r) trace(path, whereDecode(r, f.q), true, box);
    const quiet = a.c === "сусід";
    return { id: a.id, path, box, quiet, fill: quiet ? INKS.other : a.id === "AQ" ? "#f7f5ec" : TINTS[(i * 7 + a.id.charCodeAt(0)) % TINTS.length] };
  });
  const lakes = f.lakes.length ? new Path2D() : null;
  for (const r of f.lakes) trace(lakes!, whereDecode(r, f.q), true);
  const rivers = f.rivers.length ? ([new Path2D(), new Path2D()] as [Path2D, Path2D]) : null;
  for (const [big, line] of f.rivers) trace(rivers![big ? 1 : 0], whereDecode(line, f.q), false);
  // Спершу сусіди, щоб кордон країни лягав зверху
  return { shapes: shapes.sort((a, b) => Number(b.quiet) - Number(a.quiet)), lakes, rivers };
}

// ---------- Камера ----------

export interface Cam {
  /** Центр і масштаб: скільки пікселів займає весь світ */
  x: number;
  y: number;
  k: number;
}

export function fitBox([w, s, e, n]: WhereBox, W: number, H: number, pad = 0): Cam {
  const x0 = mercX(w);
  const x1 = mercX(e);
  const y0 = mercY(n);
  const y1 = mercY(s);
  const k = Math.min((W - pad * 2) / Math.max(1e-7, x1 - x0), (H - pad * 2) / Math.max(1e-7, y1 - y0));
  return { x: (x0 + x1) / 2, y: (y0 + y1) / 2, k };
}

/** Межі, у які влазять усі точки; довготи рахуємо від першої, щоб не стрибати через лінію зміни дат */
export function boxOf(points: LatLon[], minSpan: number): WhereBox {
  const [la0, lo0] = points[0];
  let [w, s, e, n] = [lo0, la0, lo0, la0];
  for (const [la, lo] of points) {
    const x = lo0 + whereLon(lo - lo0);
    w = Math.min(w, x);
    e = Math.max(e, x);
    s = Math.min(s, la);
    n = Math.max(n, la);
  }
  const cx = (w + e) / 2;
  const cy = (s + n) / 2;
  const hw = Math.max(minSpan, e - w) / 2;
  const hh = Math.max(minSpan * 0.6, n - s) / 2;
  return [cx - hw, Math.max(-84, cy - hh), cx + hw, Math.min(84, cy + hh)];
}

export class View {
  cam: Cam = { x: 0.5, y: 0.4, k: 400 };
  w = 1;
  h = 1;
  flip = false;

  project = ([la, lo]: LatLon): [number, number] => {
    // Найближча до центра копія світу
    let dx = mercX(lo) - this.cam.x;
    dx -= Math.round(dx);
    const s = this.flip ? -1 : 1;
    return [this.w / 2 + s * dx * this.cam.k, this.h / 2 + s * (mercY(la) - this.cam.y) * this.cam.k];
  };
  unproject = (px: number, py: number): LatLon => {
    const s = this.flip ? -1 : 1;
    const x = this.cam.x + (s * (px - this.w / 2)) / this.cam.k;
    const y = this.cam.y + (s * (py - this.h / 2)) / this.cam.k;
    return [Math.max(-84, Math.min(84, unmercLat(Math.max(0, Math.min(1, y))))), whereLon(x * 360 - 180)];
  };
}

// ---------- Плитки OpenStreetMap ----------

const tiles = new Map<string, { img: HTMLImageElement; ok: boolean }>();
const TILE_MAX = 220;
function tile(z: number, x: number, y: number, onLoad: () => void) {
  const key = `${z}/${x}/${y}`;
  let t = tiles.get(key);
  if (!t) {
    if (tiles.size > TILE_MAX) tiles.delete(tiles.keys().next().value!);
    const img = new Image();
    t = { img, ok: false };
    const mine = t;
    img.onload = () => {
      mine.ok = true;
      onLoad();
    };
    img.src = `https://tile.openstreetmap.org/${key}.png`;
    tiles.set(key, t);
  }
  return t.ok ? t.img : null;
}

function drawTiles(ctx: CanvasRenderingContext2D, v: View, onLoad: () => void) {
  const { x, y, k } = v.cam;
  const z = Math.max(0, Math.min(18, Math.round(Math.log2(k / 256))));
  const n = 2 ** z;
  const size = k / n;
  const hw = v.w / 2 / k;
  const hh = v.h / 2 / k;
  for (let ty = Math.max(0, Math.floor((y - hh) * n)); ty <= Math.min(n - 1, Math.floor((y + hh) * n)); ty++)
    for (let tx = Math.floor((x - hw) * n); tx <= Math.floor((x + hw) * n); tx++) {
      const img = tile(z, ((tx % n) + n) % n, ty, onLoad);
      if (!img) continue;
      ctx.drawImage(img, v.w / 2 + (tx / n - x) * k, v.h / 2 + (ty / n - y) * k, size + 0.6, size + 0.6);
    }
}

// ---------- Малювання ----------

export function drawAtlas(ctx: CanvasRenderingContext2D, a: Atlas | null, v: View, dpr: number, opts: { city: boolean; glow: string | null; onTile: () => void }) {
  const { x, y, k } = v.cam;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = INKS.sea;
  ctx.fillRect(0, 0, v.w, v.h);
  const s = v.flip ? -1 : 1;
  const hw = v.w / 2 / k;
  const hh = v.h / 2 / k;
  if (a) {
    ctx.lineJoin = "round";
    for (let off = Math.floor(x - hw); off <= Math.floor(x + hw); off++) {
      ctx.setTransform(dpr * s * k, 0, 0, dpr * s * k, dpr * (v.w / 2 + s * (off - x) * k), dpr * (v.h / 2 - s * y * k));
      const seen = a.shapes.filter((c) => c.box[2] + off > x - hw && c.box[0] + off < x + hw && c.box[3] > y - hh && c.box[1] < y + hh);
      for (const c of seen) {
        ctx.fillStyle = c.fill;
        ctx.fill(c.path, "evenodd");
        ctx.lineWidth = (c.quiet ? 1 : 1.1) / k;
        ctx.strokeStyle = c.quiet ? "#b9b19a" : INKS.border;
        ctx.stroke(c.path);
      }
      ctx.lineCap = "round";
      ctx.strokeStyle = INKS.river;
      a.rivers?.forEach((r, big) => {
        ctx.lineWidth = (big ? 3.2 : 1.5) / k;
        ctx.stroke(r);
      });
      if (a.lakes) {
        ctx.fillStyle = INKS.sea;
        ctx.fill(a.lakes, "evenodd");
      }
      const hot = opts.glow && seen.find((c) => c.id === opts.glow);
      if (hot) {
        ctx.fillStyle = "#2f9e6b";
        ctx.fill(hot.path, "evenodd");
        ctx.lineWidth = 3 / k;
        ctx.strokeStyle = INKS.ink;
        ctx.stroke(hot.path);
      }
    }
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  if (opts.city) {
    if (v.flip) {
      ctx.translate(v.w, v.h);
      ctx.rotate(Math.PI);
    }
    drawTiles(ctx, v, opts.onTile);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
}

/** Мітка-крапля з аватаркою; вістря — точно в [x, y] */
export function drawPin(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string, face: string, alpha = 1) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(x, y);
  ctx.beginPath();
  ctx.ellipse(0, 0, r * 0.42, r * 0.16, 0, 0, 7);
  ctx.fillStyle = "rgba(20,34,43,.35)";
  ctx.fill();
  const cy = -r * 1.75;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(-r * 0.32, cy + r * 1.15, -r * 0.82, cy + r * 0.57);
  ctx.arc(0, cy, r, Math.PI * 0.81, Math.PI * 0.19);
  ctx.quadraticCurveTo(r * 0.32, cy + r * 1.15, 0, 0);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.lineWidth = Math.max(2, r * 0.16);
  ctx.strokeStyle = INKS.ink;
  ctx.stroke();
  ctx.font = `${r * 1.2}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = INKS.ink;
  ctx.fillText(face, 0, cy + r * 0.08);
  ctx.restore();
}

/** Прапорець: правильна відповідь (зелений) або підказка гіда (рожевий) */
export function drawFlag(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string, sign: string) {
  ctx.save();
  ctx.translate(x, y);
  ctx.lineJoin = "round";
  ctx.strokeStyle = INKS.ink;
  ctx.lineWidth = r * 0.22;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.36, 0, 7);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0, -r * 0.3);
  ctx.lineTo(0, -r * 3.4);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0, -r * 3.4);
  ctx.lineTo(r * 2.4, -r * 2.65);
  ctx.lineTo(0, -r * 1.7);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#fff";
  ctx.font = `900 ${r * 1.1}px Unbounded, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(sign, r * 0.78, -r * 2.55);
  ctx.restore();
}

/** Дуга великого кола: найкоротший шлях між точками, як летів би літак */
export function arc(a: LatLon, b: LatLon, steps = 40): LatLon[] {
  const R = Math.PI / 180;
  const v = ([la, lo]: LatLon) => [Math.cos(la * R) * Math.cos(lo * R), Math.cos(la * R) * Math.sin(lo * R), Math.sin(la * R)];
  const p = v(a);
  const q = v(b);
  const d = Math.acos(Math.max(-1, Math.min(1, p[0] * q[0] + p[1] * q[1] + p[2] * q[2])));
  if (d < 1e-4) return [a, b];
  return Array.from({ length: steps + 1 }, (_, i) => {
    const t = i / steps;
    const m = Math.sin((1 - t) * d) / Math.sin(d);
    const n = Math.sin(t * d) / Math.sin(d);
    const [x, y, z] = [0, 1, 2].map((j) => p[j] * m + q[j] * n);
    return [Math.atan2(z, Math.hypot(x, y)) / R, Math.atan2(y, x) / R] as LatLon;
  });
}

/** Лінія через кілька точок; там, де світ «загортається», розриваємо */
export function drawRoute(ctx: CanvasRenderingContext2D, v: View, pts: LatLon[], color: string, width: number, dash: number[] = []) {
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();
  let px = 0;
  pts.forEach((p, i) => {
    const [x, y] = v.project(p);
    if (i && Math.abs(x - px) < v.cam.k * 0.5) ctx.lineTo(x, y);
    else ctx.moveTo(x, y);
    px = x;
  });
  ctx.strokeStyle = INKS.ink;
  ctx.lineWidth = width + 3;
  ctx.setLineDash(dash);
  ctx.stroke();
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke();
  ctx.restore();
}
