import { knifeBounds, knifeClip, knifeCube, type KnifeFace, type KnifePlane } from "@vechirka/shared";

/** Для очей кубик має зняті фаски: на рахунок об'єму вони не впливають. Бік 6 — фаска */
const C = 0.055;
const R = Math.SQRT1_2;
const EDGES: KnifePlane[] = [];
for (const s of [-1, 1])
  for (const t of [-1, 1]) for (const n of [[s, t, 0], [s, 0, t], [0, s, t]]) EDGES.push([n[0] * R, n[1] * R, n[2] * R, (1 - C) * R]);
const SOFT = EDGES.reduce((b, e) => knifeClip(b, e).map((f) => (f.side < 0 ? { ...f, side: 6 } : f)), knifeCube());

export const softBody = (cuts: KnifePlane[]): KnifeFace[] => cuts.reduce(knifeClip, SOFT);
export const flip = (p: KnifePlane): KnifePlane => [-p[0], -p[1], -p[2], -p[3]];
/** Де в тіла середина й низ: сервер возить саме їх */
export function anchor(cuts: KnifePlane[]) {
  const b = knifeBounds(cuts.reduce(knifeClip, knifeCube()));
  return { x: (b.x0 + b.x1) / 2, y: b.y0, top: b.y1 - b.y0 };
}
