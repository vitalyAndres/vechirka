import { TSYT, TSYT_MAPS, tsytY } from "@vechirka/shared";
import { body, moveBody, type Around, type Feel } from "./body.ts";

/** Перехід між поверхнями: звідки стрибати, куди цілити */
export interface Leg {
  from: number;
  to: number;
  how: "jump" | "drop" | "rope";
  /** Де відштовхнутись і над чим сідати */
  x: number;
  tx: number;
  rope: number;
  cost: number;
}
export const steer = (x: number, tx: number) => Math.max(-1, Math.min(1, (tx - x) / 40));

/** Люстра гойдається: на неї боти не розраховують, туди ходять люди */
const still = (map: number, i: number) => !TSYT_MAPS[map].plats[i].swing;

function build(map: number, carry: boolean): Leg[] {
  const m = TSYT_MAPS[map];
  const a: Around = { map: m, time: 0, breath: 0 };
  const feel: Feel = { carry, speed: carry ? 0.8 : 1, jump: 1, slick: false };
  const out: Leg[] = [];
  const clamp = (v: number, i: number) => Math.max(m.plats[i].x0 + (i ? 8 : 40), Math.min(m.plats[i].x1 - (i ? 8 : 40), v));
  for (let from = 0; from < m.plats.length; from++)
    for (let to = 0; to < m.plats.length; to++) {
      if (from === to || !still(map, from) || !still(map, to)) continue;
      const B = m.plats[to];
      let best: Leg | null = null;
      const xs = new Set<number>();
      for (const d of [-230, -180, -120, -70, -30, 0]) xs.add(clamp(B.x0 + d, from)).add(clamp(B.x1 - d, from));
      xs.add(clamp((B.x0 + B.x1) / 2, from));
      for (const x of xs)
        for (const how of ["jump", "drop"] as const) {
          if (how === "drop" && !from) continue;
          const tx = Math.max(B.x0 + 22, Math.min(B.x1 - 22, x));
          const b = body(x, tsytY(m.plats[from], x, 0), from);
          if (how === "jump") b.buffer = 0.1;
          else {
            b.on = -1;
            b.through = from;
            b.y += 3;
          }
          let hit: number | null = null;
          let t = 0;
          for (; t < 3 && hit === null; t += 1 / 60) hit = moveBody(b, { x: steer(b.x, tx), y: 0, hold: true }, a, feel, 1 / 60);
          // Сів на край — іншим разом промахнеться
          if (hit === null || b.on !== to || (to && (b.x < B.x0 + 3 || b.x > B.x1 - 3))) continue;
          const cost = t + (hit > 300 ? (hit - 300) / 300 : 0) + 0.25 + Math.abs(x - tx) / 500;
          if (!best || cost < best.cost) best = { from, to, how, x, tx, rope: -1, cost };
        }
      if (best) out.push(best);
    }
  m.ropes.forEach(([x, y0, y1], rope) => {
    m.plats.forEach((A, from) => {
      if (!still(map, from) || x < A.x0 - 4 || x > A.x1 + 4) return;
      const ay = tsytY(A, x, 0);
      if (ay < y0 + 40 || ay - y1 > 110) return;
      m.plats.forEach((B, to) => {
        const gap = Math.max(B.x0 - x, x - B.x1);
        if (to === from || !to || !still(map, to) || gap > 75 || B.y < y0 || B.y > ay - 60) return;
        out.push({ from, to, how: "rope", x, tx: Math.max(B.x0 + 22, Math.min(B.x1 - 22, x)), rope, cost: 1 + (ay - B.y) / (TSYT.climb * (carry ? 0.75 : 1)) });
      });
    });
  });
  return out;
}

const cache = new Map<string, Leg[]>();
export function legs(map: number, carry: boolean) {
  const key = `${map}${carry}`;
  let l = cache.get(key);
  if (!l) cache.set(key, (l = build(map, carry)));
  return l;
}

/** Найшвидша дорога від поверхні до поверхні; null — не дістатися */
export function route(map: number, carry: boolean, from: number, to: number, x: number, skip?: (l: Leg) => boolean): Leg[] | null {
  if (from === to) return [];
  const all = legs(map, carry);
  const cost = new Map<number, number>([[from, 0]]);
  const via = new Map<number, Leg>();
  const at = new Map<number, number>([[from, x]]);
  const open = new Set([from]);
  while (open.size) {
    const n = [...open].sort((p, q) => cost.get(p)! - cost.get(q)!)[0];
    open.delete(n);
    if (n === to) break;
    for (const l of all) {
      if (l.from !== n || skip?.(l)) continue;
      const c = cost.get(n)! + l.cost + Math.abs(at.get(n)! - l.x) / (TSYT.speed * 0.7);
      if (c >= (cost.get(l.to) ?? Infinity)) continue;
      cost.set(l.to, c);
      via.set(l.to, l);
      at.set(l.to, l.tx);
      open.add(l.to);
    }
  }
  if (!via.has(to)) return null;
  const path: Leg[] = [];
  for (let n = to; n !== from; ) {
    const l = via.get(n)!;
    path.unshift(l);
    n = l.from;
  }
  return path;
}
