import { GOLEM, TEL_H, golemEnds, type TelDrawing, type TelStroke } from "@vechirka/shared";

type Pt = [number, number];
const line = (c: number, w: number, ...pts: Pt[]): TelStroke => ({ c, w, p: pts.flat().map(Math.round) });
const oval = (c: number, w: number, x: number, y: number, rx: number, ry = rx, from = 0, to = 1): TelStroke =>
  line(c, w, ...Array.from({ length: 25 }, (_, i): Pt => {
    const a = (from + ((to - from) * i) / 24) * Math.PI * 2;
    return [x + Math.cos(a) * rx, y + Math.sin(a) * ry];
  }));
/** Зафарбувати між двома стінками товстим пензлем */
const fill = (c: number, l: (y: number) => number, r: (y: number) => number, y0: number, y1: number): TelStroke => {
  const pts: Pt[] = [];
  for (let y = y0 + 30, k = 0; y < y1 - 20; y += 44, k++) {
    const [a, b] = [l(y) + 36, r(y) - 36];
    if (b > a) pts.push(...(k % 2 ? ([[b, y], [a, y]] as Pt[]) : ([[a, y], [b, y]] as Pt[])));
  }
  return line(c, 3, ...(pts.length ? pts : ([[500, (y0 + y1) / 2]] as Pt[])));
};

/**
 * Частина тіла від асистента: за бота й за тих, хто не встиг. above — попередня частина, до якої треба причепитися;
 * slip — наскільки повз (у одиницях малюнка).
 */
export function doodlePart(part: number, above: TelDrawing | null, r: () => number, slip = 0): TelDrawing {
  const color = () => 1 + Math.floor(r() * 7);
  const wob = (n: number) => (r() - 0.5) * 2 * n;
  const bottom = TEL_H;
  const c = color();
  const c2 = color();
  const ends = (above && golemEnds(above)) ?? [430, 570];
  const off = wob(slip);
  let [l, rr] = [Math.max(120, ends[0] + 6 + off), Math.min(880, ends[1] - 6 + off)];
  if (rr - l < 60) [l, rr] = [(l + rr) / 2 - 40, (l + rr) / 2 + 40];
  if (part === 0) {
    const [rx, ry] = [170 + r() * 100, 170 + r() * 60];
    const cy = 390;
    const chin = cy + ry * 0.93;
    const out: TelDrawing = [
      fill(c, (y) => 500 - rx * Math.sqrt(Math.max(0, 1 - ((y - cy) / ry) ** 2)), (y) => 500 + rx * Math.sqrt(Math.max(0, 1 - ((y - cy) / ry) ** 2)), cy - ry, cy + ry),
      oval(0, 1, 500, cy, rx, ry),
      line(0, 1, [440, chin], [436, bottom]),
      line(0, 1, [560, chin], [564, bottom]),
    ];
    const eyes = 1 + Math.floor(r() * 3);
    for (let i = 0; i < eyes; i++) {
      const x = 500 + (i - (eyes - 1) / 2) * 130;
      out.push(oval(9, 3, x, cy - 50, 16), oval(0, 0, x, cy - 50, 44), oval(0, 2, x + wob(14), cy - 46, 5));
    }
    const mouth = r();
    if (mouth < 0.4) out.push(oval(0, 1, 500, cy + 50, 90, 60, 0.05, 0.45));
    else if (mouth < 0.7) out.push(line(0, 1, [410, cy + 90], [450, cy + 70], [490, cy + 100], [530, cy + 70], [590, cy + 95]));
    else out.push(oval(1, 2, 500, cy + 90, 40, 28));
    const top = cy - ry;
    const hat = r();
    if (hat < 0.3) out.push(line(c2, 3, [400, top + 10], [600, top + 10]), line(c2, 3, [450, top - 40], [450, top - 90], [550, top - 90], [550, top - 40]));
    else if (hat < 0.6) for (let i = 0; i < 7; i++) out.push(line(c2, 1, [420 + i * 26, top + 14], [400 + i * 32 + wob(20), top - 80 - r() * 40]));
    else out.push(line(c2, 2, [500 - rx * 0.8, top + 70], [500 - rx, top - 70], [500 - rx * 0.35, top + 10]), line(c2, 2, [500 + rx * 0.8, top + 70], [500 + rx, top - 70], [500 + rx * 0.35, top + 10]));
    return out;
  }
  if (part === 1) {
    const sh = 170 + r() * 90;
    const hip = 110 + r() * 60;
    const y0 = 130;
    const left = (y: number) => 500 - sh + ((sh - hip) * (y - y0)) / (bottom - y0);
    const right = (y: number) => 500 + sh - ((sh - hip) * (y - y0)) / (bottom - y0);
    const up = r() < 0.5 ? -1 : 1;
    const out: TelDrawing = [
      fill(c, left, right, y0, bottom - 20),
      line(0, 1, [l, 0], [l, 70], [500 - sh, y0], [500 - hip, bottom]),
      line(0, 1, [rr, 0], [rr, 70], [500 + sh, y0], [500 + hip, bottom]),
      line(0, 2, [500 - sh, y0 + 40], [500 - sh - 110, y0 + 170], [500 - sh - 120, y0 + 170 + up * 160]),
      line(0, 2, [500 + sh, y0 + 40], [500 + sh + 110, y0 + 170], [500 + sh + 120, y0 + 170 - up * 160]),
    ];
    const deco = r();
    if (deco < 0.4) for (let i = 0; i < 4; i++) out.push(oval(9, 2, 500, 220 + i * 120, 10));
    else if (deco < 0.7) out.push(oval(c2, 2, 500, 420, 70), oval(c2, 1, 500, 420, 24));
    else out.push(line(c2, 3, [500, 150], [500, 330]), line(c2, 3, [450, 300], [500, 400], [550, 300]));
    return out;
  }
  const mid = (l + rr) / 2;
  const long = 560 + r() * 90;
  const leg = (x0: number, x1: number, dir: number): TelStroke[] => {
    const foot = 90 + r() * 70;
    return [
      line(c, 3, [(x0 + x1) / 2, 120], [(x0 + x1) / 2 + dir * 40, long - 40]),
      line(0, 1, [x0, 0], [x0 + dir * 30, long], [x0 + dir * 30 + (dir < 0 ? -foot : 0), long + 60], [x1 + dir * 50 + (dir > 0 ? foot : 0), long + 60], [x1 + dir * 50, long], [x1, dir < 0 ? 150 : 0]),
    ];
  };
  const out = [...leg(l, mid - 12, -1), ...leg(mid + 12, rr, 1).map((s) => ({ ...s, p: [...s.p] }))];
  // Внутрішня стінка правої ноги починається від кроку, а не від пояса
  out[3].p[0] = Math.round(mid + 12);
  out[3].p[1] = 150;
  out.push(line(0, 1, [mid - 12, 150], [mid + 12, 150]), line(c2, 2, [l, GOLEM.band + 40], [rr, GOLEM.band + 40]));
  return out;
}
