/** Крижина: нерівний контур, розбитий на уламки (комірки Вороного). Уламки тріскають від країв до середини. */

export type Pt = [number, number];

export interface Plate {
  /** Середина уламка */
  x: number;
  y: number;
  poly: Pt[];
  /** 0 — цілий, 1 — тріснув, 2 — потонув */
  state: 0 | 1 | 2;
  /** Коли тріскає і коли тоне, с від початку раунду */
  crackAt: number;
  goneAt: number;
}

export interface Floe {
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  rim: Pt[];
  plates: Plate[];
}

/** Лишає частину многокутника, ближчу до a, ніж до b */
function clipCloser(poly: Pt[], a: Pt, b: Pt): Pt[] {
  const mx = (a[0] + b[0]) / 2;
  const my = (a[1] + b[1]) / 2;
  const nx = b[0] - a[0];
  const ny = b[1] - a[1];
  const side = (p: Pt) => (p[0] - mx) * nx + (p[1] - my) * ny;
  const out: Pt[] = [];
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i];
    const q = poly[(i + 1) % poly.length];
    const sp = side(p);
    const sq = side(q);
    if (sp <= 0) out.push(p);
    if (sp <= 0 !== sq <= 0) {
      const k = sp / (sp - sq);
      out.push([p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k]);
    }
  }
  return out;
}

export function inside(poly: Pt[], x: number, y: number): boolean {
  let hit = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i];
    const [xj, yj] = poly[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
}

function area(poly: Pt[]) {
  let s = 0;
  for (let i = 0; i < poly.length; i++) {
    const [x1, y1] = poly[i];
    const [x2, y2] = poly[(i + 1) % poly.length];
    s += x1 * y2 - x2 * y1;
  }
  return Math.abs(s / 2);
}

export function makeFloe(cx: number, cy: number, rx: number, ry: number, random: () => number): Floe {
  // Контур: еліпс із кількома хвилями й дрібними зазубринами
  const waves = [2, 3, 5].map((n) => ({ n, a: (0.05 + random() * 0.03) / Math.sqrt(n), p: random() * Math.PI * 2 }));
  const rim: Pt[] = Array.from({ length: 34 }, (_, i) => {
    const a = (i / 34) * Math.PI * 2;
    const k = 1 + waves.reduce((s, w) => s + Math.sin(a * w.n + w.p) * w.a, 0) + (random() - 0.5) * 0.06;
    return [cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k];
  });
  // Зерна уламків: шестикутна сітка, розхитана випадком
  const step = 112;
  const seeds: Pt[] = [];
  for (let row = -6; row <= 6; row++)
    for (let col = -8; col <= 8; col++) {
      const x = cx + (col + (row & 1 ? 0.5 : 0)) * step + (random() - 0.5) * step * 0.62;
      const y = cy + row * step * 0.86 + (random() - 0.5) * step * 0.62;
      if (inside(rim, x, y)) seeds.push([x, y]);
    }
  const plates: Plate[] = [];
  for (const s of seeds) {
    let poly = rim;
    for (const o of seeds) if (o !== s && Math.hypot(o[0] - s[0], o[1] - s[1]) < step * 3.2) poly = clipCloser(poly, s, o);
    if (poly.length >= 3 && area(poly) > 600) plates.push({ x: s[0], y: s[1], poly, state: 0, crackAt: Infinity, goneAt: Infinity });
  }
  return { cx, cy, rx, ry, rim, plates };
}

/** Розклад танення: від країв до середини. chaos — наскільки порядок випадковий (0…1) */
export function scheduleMelt(floe: Floe, duration: number, crackTime: number, chaos: number, random: () => number) {
  const key = (p: Plate) => Math.hypot((p.x - floe.cx) / floe.rx, (p.y - floe.cy) / floe.ry) + (random() - 0.5) * chaos;
  const order = floe.plates.map((p) => ({ p, k: key(p) })).sort((a, b) => b.k - a.k);
  const n = order.length;
  const first = duration * 0.1;
  const last = duration - 1.5;
  order.forEach(({ p }, i) => {
    p.goneAt = first + (last - first) * Math.pow(i / Math.max(1, n - 1), 0.92);
    p.crackAt = p.goneAt - crackTime;
  });
}
