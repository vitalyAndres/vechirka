import { GOLF, GOLF_SUMO, GOLF_TWIST_FX, golfArena, golfCourse, golfPinAt, golfRingPoints, pointInPoly, type GolfCourse, type GolfPublic, type Pt } from "@vechirka/shared";
import { simulateStroke, type StrokeOptions } from "./physics.ts";

/** Відстань до точки в обхід стін і води (сітка 25 од; портали — переходи). 1e6 — пішки не дійти */
export function golfPath(c: GolfCourse, to: Pt): (x: number, y: number) => number {
  const S = 25;
  const W = Math.ceil(GOLF.width / S);
  const H = Math.ceil(GOLF.height / S);
  const near = (x: number, y: number, [x1, y1, x2, y2]: [number, number, number, number]) => {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const k = Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / (dx * dx + dy * dy || 1)));
    return Math.hypot(x - x1 - dx * k, y - y1 - dy * k) < 20;
  };
  const free = new Uint8Array(W * H);
  for (let j = 0; j < H; j++)
    for (let i = 0; i < W; i++) {
      const x = i * S + S / 2;
      const y = j * S + S / 2;
      const wet = !pointInPoly(x, y, c.shape) || (c.water ?? []).some((w) => pointInPoly(x, y, w)) || (c.wells ?? []).some((w) => w.pit && Math.hypot(w.x - x, w.y - y) < w.r + GOLF.ballR);
      free[j * W + i] = wet || (c.walls ?? []).some((w) => near(x, y, w)) ? 0 : 1;
    }
  const cell = (x: number, y: number) => Math.max(0, Math.min(H - 1, Math.floor(y / S))) * W + Math.max(0, Math.min(W - 1, Math.floor(x / S)));
  const jumps = (c.portals ?? []).flatMap((p) => [
    [cell(...p.a), cell(...p.b)],
    [cell(...p.b), cell(...p.a)],
  ]);
  const d = new Float64Array(W * H).fill(Infinity);
  d[cell(...to)] = 0;
  const q = [cell(...to)];
  for (let head = 0; head < q.length; head++) {
    const u = q[head];
    const i = u % W;
    const j = (u - i) / W;
    const go = (v: number, w: number) => {
      if (!free[v] || d[u] + w >= d[v] - 1e-6) return;
      d[v] = d[u] + w;
      q.push(v);
    };
    for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) if ((di || dj) && i + di >= 0 && i + di < W && j + dj >= 0 && j + dj < H) go(u + di + dj * W, Math.hypot(di, dj) * S);
    for (const [a, b] of jumps) if (a === u) go(b, 0);
  }
  return (x, y) => {
    const v = d[cell(x, y)];
    return Number.isFinite(v) ? v + Math.hypot(to[0] - x, to[1] - y) * 0.02 : 1e6;
  };
}

const paths = new Map<string, (x: number, y: number) => number>();
const pathTo = (c: GolfCourse, key: string, to: Pt) => {
  const k = `${c.id}|${key}`;
  let f = paths.get(k);
  if (!f) {
    if (paths.size > 60) paths.clear();
    paths.set(k, (f = golfPath(c, to)));
  }
  return f;
};

/** Удар бота: приміряється кілька разів у симуляції й б'є найкращим із побаченого — з тремтінням руки */
export function golfBotShot(pub: GolfPublic, me: string, rnd: () => number, tries = 22): { dx: number; dy: number; power: number } | null {
  const i = pub.balls.findIndex((b) => b.id === me);
  if (i < 0 || !pub.hole) return null;
  const course = golfArena(golfCourse(pub.hole.course), pub.shrink ?? 1);
  const gone = new Set(pub.gone ?? []);
  const kind = pub.twist?.kind;
  const opts: StrokeOptions = {
    clock: pub.clock,
    pin: pub.pin,
    coins: pub.coins,
    gone,
    friction: (kind === "ice" ? GOLF_TWIST_FX.ice : 1) * (course.rule === "sumo" ? GOLF_SUMO.friction : 1),
    wind: kind === "wind" && pub.twist?.wind ? { x: pub.twist.wind.x * GOLF_TWIST_FX.wind, y: pub.twist.wind.y * GOLF_TWIST_FX.wind } : undefined,
    wallBounce: kind === "bouncy" ? GOLF_TWIST_FX.bouncy : undefined,
  };
  const pin = golfPinAt(course, pub.clock, pub.pin);
  const gate = (course.gates ?? []).findIndex((_, k) => !gone.has(`g${k}`));
  const goal: Pt = !course.rule && gate >= 0 ? course.gates![gate].button : pin;
  const far = course.rule ? null : pathTo(course, `${Math.round(goal[0] / 25)},${Math.round(goal[1] / 25)}`, goal);
  const b = pub.balls[i];
  // «Сумо»: ціль — найближчий чужий м'яч
  const foe = pub.balls.filter((o) => o.id !== me && !o.out).sort((p, q) => Math.hypot(p.x - b.x, p.y - b.y) - Math.hypot(q.x - b.x, q.y - b.y))[0];
  const aimAt: Pt = course.rule === "sumo" && foe ? [foe.x, foe.y] : goal;
  const base = Math.atan2(aimAt[1] - b.y, aimAt[0] - b.x);
  const reach = Math.sqrt(2 * GOLF.friction * Math.hypot(aimAt[0] - b.x, aimAt[1] - b.y)) / GOLF.maxSpeed;
  let best = { a: base, power: Math.max(0.2, Math.min(1, reach * 1.1)), score: Infinity };
  for (let t = 0; t < tries; t++) {
    const a = t < tries / 2 ? base + (rnd() - 0.5) * 0.7 : rnd() * Math.PI * 2;
    const power = t < tries / 3 ? Math.max(0.15, Math.min(1, reach * (0.95 + rnd() * 0.4))) : 0.2 + rnd() * 0.8;
    const v = power * GOLF.maxSpeed * (course.rule === "sumo" ? GOLF_SUMO.power : 1);
    const start = pub.balls.map((o, k) => ({ x: o.x, y: o.y, active: !o.holed && !o.out, vx: k === i ? Math.cos(a) * v : 0, vy: k === i ? Math.sin(a) * v : 0 }));
    const r = simulateStroke(course, start, opts);
    const p = r.pos[i];
    let score: number;
    if (course.rule === "sumo") score = (r.water[i] >= 0 ? 1000 : 0) - r.water.filter((w, k) => k !== i && w >= 0).length * 400 + Math.hypot(p.x - course.hole[0], p.y - course.hole[1]) * 0.5;
    else if (course.rule === "coins") score = -r.coins[i] * 100 + (r.water[i] >= 0 ? 200 : 0);
    else if (course.rule === "target") score = r.water[i] >= 0 ? 2000 : Math.hypot(p.x - pin[0], p.y - pin[1]) - golfRingPoints(Math.hypot(p.x - pin[0], p.y - pin[1]));
    else if (r.holed[i] >= 0) score = -1000;
    else if (r.water[i] >= 0) score = 2e6;
    else if (gate >= 0 && r.fx.some((f) => f.id === `g${gate}`)) score = -500;
    else score = far!(p.x, p.y);
    if (score < best.score) best = { a, power, score };
  }
  const a = best.a + (rnd() - 0.5) * 0.09;
  return { dx: Math.cos(a), dy: Math.sin(a), power: Math.max(0.1, Math.min(1, best.power * (0.94 + rnd() * 0.12))) };
}
