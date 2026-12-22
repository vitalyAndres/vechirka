import fs from "node:fs";
import path from "node:path";
import { mercX, mercY, whereDecode, whereInside, whereKm, type LatLon, type WhereMapFile } from "@vechirka/shared";

export const WHERE_DIR = path.resolve(import.meta.dirname, "../../../assets/where");

export interface Area {
  id: string;
  name: string;
  /** Материк (світ) або «сусід» (мапа України) */
  group: string;
  rings: number[][];
  /** Межі: захід, південь, схід, північ */
  box: [number, number, number, number];
}

const cache = new Map<string, Area[]>();

export function areas(map: "world" | "ukraine"): Area[] {
  let list = cache.get(map);
  if (!list) {
    const f = JSON.parse(fs.readFileSync(path.join(WHERE_DIR, `${map}.json`), "utf8")) as WhereMapFile;
    list = f.areas.map((a) => {
      const rings = a.r.map((r) => whereDecode(r, f.q));
      const box: Area["box"] = [180, 90, -180, -90];
      for (const r of rings)
        for (let i = 0; i < r.length; i += 2) {
          box[0] = Math.min(box[0], r[i]);
          box[1] = Math.min(box[1], r[i + 1]);
          box[2] = Math.max(box[2], r[i]);
          box[3] = Math.max(box[3], r[i + 1]);
        }
      return { id: a.id, name: a.n, group: a.c, rings, box };
    });
    cache.set(map, list);
  }
  return list;
}

/** Відстань до області, км: всередині — 0 */
export function areaKm(p: LatLon, a: Area): number {
  if (whereInside(p, a.rings)) return 0;
  let best = Infinity;
  const k = Math.max(0.05, Math.cos((p[0] * Math.PI) / 180));
  for (const r of a.rings)
    for (let i = 0; i + 3 < r.length; i += 2) {
      // Найближча точка відрізка — у місцевій площині, відстань — уже по кулі
      const dx = (r[i + 2] - r[i]) * k;
      const dy = r[i + 3] - r[i + 1];
      const len = dx * dx + dy * dy;
      let from = p[1] - r[i];
      if (from > 180) from -= 360;
      if (from < -180) from += 360;
      const t = len ? Math.max(0, Math.min(1, (from * k * dx + (p[0] - r[i + 1]) * dy) / len)) : 0;
      best = Math.min(best, whereKm(p, [r[i + 1] + dy * t, r[i] + (r[i + 2] - r[i]) * t]));
    }
  return best;
}

/** На чому стоїть мітка: область або null (вода). near — зважати й на берег не далі стількох км */
export function areaAt(map: "world" | "ukraine", p: LatLon, near = 0): Area | null {
  const list = areas(map);
  const hit = list.find((a) => p[1] >= a.box[0] && p[1] <= a.box[2] && p[0] >= a.box[1] && p[0] <= a.box[3] && whereInside(p, a.rings));
  if (hit || !near) return hit ?? null;
  const pad = near / 80;
  let best: Area | null = null;
  let km = near;
  for (const a of list) {
    if (p[1] < a.box[0] - pad * 2 || p[1] > a.box[2] + pad * 2 || p[0] < a.box[1] - pad || p[0] > a.box[3] + pad) continue;
    const d = areaKm(p, a);
    if (d < km) [best, km] = [a, d];
  }
  return best;
}

const ringArea = (r: number[]) => {
  let s = 0;
  for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) s += r[j] * r[i + 1] - r[i] * r[j + 1];
  return Math.abs(s / 2);
};

/** Точка всередині області, найдалі від її країв: туди ставимо відповідь */
export function areaHeart(a: Area): LatLon {
  const main = a.rings.reduce((x, y) => (ringArea(y) > ringArea(x) ? y : x));
  const xs = main.filter((_, i) => i % 2 === 0);
  const ys = main.filter((_, i) => i % 2 === 1);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  let best: LatLon = [main[1], main[0]];
  let far = -1;
  for (let i = 1; i < 24; i++)
    for (let j = 1; j < 24; j++) {
      const p: LatLon = [y0 + ((y1 - y0) * i) / 24, x0 + ((x1 - x0) * j) / 24];
      if (!whereInside(p, [main])) continue;
      let d = Infinity;
      for (let k = 0; k < main.length; k += 2) d = Math.min(d, (main[k] - p[1]) ** 2 + (main[k + 1] - p[0]) ** 2);
      if (d > far) [best, far] = [p, d];
    }
  return best;
}

/** Обрис для ТВ: 0..1000 по довшому боці, без дрібних і далеких островів */
export function areaShape(a: Area): { rings: number[][]; aspect: number } {
  const big = [...a.rings].sort((x, y) => ringArea(y) - ringArea(x));
  const top = ringArea(big[0]);
  const proj = big.filter((r) => ringArea(r) > top * 0.012).map((r) => r.map((v, i) => (i % 2 ? mercY(v) : mercX(v))));
  let [x0, y0, x1, y1] = [9, 9, -9, -9];
  for (const r of proj)
    for (let i = 0; i < r.length; i += 2) {
      x0 = Math.min(x0, r[i]);
      x1 = Math.max(x1, r[i]);
      y0 = Math.min(y0, r[i + 1]);
      y1 = Math.max(y1, r[i + 1]);
    }
  const k = 1000 / Math.max(x1 - x0, y1 - y0);
  const rings = proj.map((r) => {
    const out: number[] = [];
    for (let i = 0; i < r.length; i += 2) {
      const x = Math.round((r[i] - x0) * k);
      const y = Math.round((r[i + 1] - y0) * k);
      if (out.length && Math.abs(out[out.length - 2] - x) + Math.abs(out[out.length - 1] - y) < 3) continue;
      out.push(x, y);
    }
    return out;
  });
  return { rings: rings.filter((r) => r.length >= 6), aspect: (x1 - x0) / (y1 - y0) };
}
