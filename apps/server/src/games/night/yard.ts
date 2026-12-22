/** Фінал «До перших півнів»: темне подвір'я. Чиста логіка — без таймерів і гравців кімнати */
import {
  NIGHT_DIRS,
  NIGHT_GHOST_STEPS,
  NIGHT_STEPS,
  NIGHT_YARD_H as H,
  NIGHT_YARD_W as W,
  nightDistances,
  nightFree,
  type NightCell,
  type NightDir,
  type NightPos,
  type NightYardEvent,
  type NightYardFrame,
} from "@vechirka/shared";

export interface Yard {
  cells: string[];
  gate: NightPos;
  /** Куди потрапляють нові духи */
  grave: NightPos;
  mara: NightPos;
  lanterns: NightPos[];
  pos: Record<string, NightPos>;
  out: string[];
}

export interface YardFolk {
  flames: Record<string, number>;
  garlic: Set<string>;
}

const same = (a: NightPos, b: NightPos) => a[0] === b[0] && a[1] === b[1];
const GATE: NightPos = [W - 1, (H - 1) / 2];

/** Карта: перешкоди врозкид, але від кожної вільної клітинки можна дійти до воріт */
export function makeYard(living: string[], ghosts: string[], random: () => number): Yard {
  const rnd = (n: number) => Math.floor(random() * n);
  let cells: string[] = [];
  for (let attempt = 0; attempt < 60; attempt++) {
    // Після багатьох невдач ставимо менше перешкод — тож карта знайдеться завжди
    const density = Math.max(0, 0.3 - attempt * 0.006);
    const kinds: NightCell[] = ["t", "g", "h", "f", "t"];
    cells = Array.from({ length: H }, (_, y) =>
      Array.from({ length: W }, (_, x) => (x < 2 || x > W - 3 || random() > density ? "." : y < 2 && x > 5 && x < 9 ? "g" : kinds[rnd(kinds.length)])).join(""),
    );
    const d = nightDistances(cells, GATE);
    if (cells.every((r, y) => [...r].every((c, x) => c !== "." || d[y][x] >= 0)) && d[(H - 1) / 2][0] <= W + 4) break;
  }
  const free: NightPos[] = cells.flatMap((r, y) => [...r].flatMap((c, x) => (c === "." ? [[x, y] as NightPos] : [])));
  const near = (x: number, y: number) => free.reduce((best, p) => (Math.abs(p[0] - x) + Math.abs(p[1] - y) < Math.abs(best[0] - x) + Math.abs(best[1] - y) ? p : best));
  const pos: Record<string, NightPos> = {};
  const row = (i: number, n: number) => Math.round(((i + 0.5) * H) / Math.max(1, n) - 0.5);
  living.forEach((id, i) => (pos[id] = [0, Math.min(H - 1, Math.max(0, row(i, living.length)))]));
  const grave = near(7, 0);
  ghosts.forEach((id, i) => (pos[id] = [6 + (i % 3), i < 3 ? 0 : H - 1]));
  const spots = free.filter(([x]) => x >= 3 && x <= W - 4);
  const lanterns: NightPos[] = [];
  while (lanterns.length < 5 && spots.length) lanterns.push(spots.splice(rnd(spots.length), 1)[0]);
  return { cells, gate: GATE, grave, mara: near(W - 5, rnd(2) ? 1 : H - 2), lanterns, pos, out: [] };
}

/** Мара йде до найближчого живого найкоротшою стежкою */
function maraStep(y: Yard, living: string[]): NightPos {
  const d = nightDistances(y.cells, y.mara);
  const prey = living.map((id) => y.pos[id]).sort((a, b) => d[a[1]][a[0]] - d[b[1]][b[0]])[0];
  if (!prey) return y.mara;
  const to = nightDistances(y.cells, prey);
  let best = y.mara;
  for (const [dx, dy] of Object.values(NIGHT_DIRS)) {
    const [nx, ny] = [y.mara[0] + dx, y.mara[1] + dy];
    if (nightFree(y.cells, nx, ny) && to[ny][nx] >= 0 && to[ny][nx] < to[best[1]][best[0]]) best = [nx, ny];
  }
  return best;
}

/** Після нападу Мара тане й з'являється якнайдалі від живих (але не біля самих воріт) */
function maraFlee(y: Yard, living: string[]): NightPos {
  const maps = living.map((id) => nightDistances(y.cells, y.pos[id]));
  let best = y.mara;
  let far = -1;
  y.cells.forEach((r, yy) =>
    [...r].forEach((c, x) => {
      if (c !== "." || x > W - 4) return;
      const d = maps.length ? Math.min(...maps.map((m) => m[yy][x])) : 0;
      if (d > far) [far, best] = [d, [x, yy]];
    }),
  );
  return best;
}

/**
 * Один хід: усі йдуть одночасно, крок за кроком. Дух на одній клітинці з живим (або назустріч)
 * забирає його свічку; Мара гасить вогник. Часник відвертає одне лихо. Міняє yard і folk.
 */
export function moveYard(y: Yard, plans: Map<string, NightDir[]>, folk: YardFolk, maraSteps: number): NightYardFrame[] {
  const frames: NightYardFrame[] = [];
  /** Кому вже дісталося цього ходу — далі стоять */
  const halted = new Set<string>();
  for (let step = 0; step < NIGHT_STEPS; step++) {
    const events: NightYardEvent[] = [];
    const before = { ...y.pos };
    for (const id of Object.keys(y.pos)) {
      const ghost = folk.flames[id] <= 0;
      const dir = step < (ghost ? NIGHT_GHOST_STEPS : NIGHT_STEPS) ? plans.get(id)?.[step] : undefined;
      if (!dir || halted.has(id)) continue;
      const [x, yy] = y.pos[id];
      const [dx, dy] = NIGHT_DIRS[dir];
      if (nightFree(y.cells, x + dx, yy + dy, ghost)) y.pos[id] = [x + dx, yy + dy];
    }
    const living = () => Object.keys(y.pos).filter((id) => folk.flames[id] > 0);
    const repel = (id: string) => {
      if (!folk.garlic.delete(id)) return false;
      events.push({ t: "garlic", id });
      return true;
    };

    for (const id of living()) {
      const i = y.lanterns.findIndex((l) => same(l, y.pos[id]));
      if (i < 0) continue;
      y.lanterns.splice(i, 1);
      events.push({ t: "lantern", id });
    }
    for (const id of living()) {
      if (!same(y.pos[id], y.gate)) continue;
      y.out.push(id);
      delete y.pos[id];
      events.push({ t: "gate", id });
    }
    for (const g of Object.keys(y.pos).filter((id) => folk.flames[id] <= 0 && !halted.has(id))) {
      const prey = living().find((id) => !halted.has(id) && (same(y.pos[id], y.pos[g]) || (same(y.pos[id], before[g]) && same(y.pos[g], before[id]))));
      if (!prey) continue;
      halted.add(g);
      if (repel(prey)) continue;
      halted.add(prey);
      folk.flames[g] = folk.flames[prey];
      folk.flames[prey] = 0;
      y.pos[g] = y.pos[prey];
      y.pos[prey] = y.grave;
      events.push({ t: "swap", ghost: g, id: prey });
    }
    const hit = () => living().filter((id) => same(y.pos[id], y.mara));
    let victims = hit();
    if (!victims.length && step < maraSteps) {
      y.mara = maraStep(y, living());
      victims = hit();
    }
    for (const id of victims) {
      halted.add(id);
      if (repel(id)) continue;
      folk.flames[id]--;
      const dead = folk.flames[id] <= 0;
      if (dead) y.pos[id] = y.grave;
      events.push({ t: "hit", id, dead });
    }
    frames.push({ pos: { ...y.pos }, mara: y.mara, flames: { ...folk.flames }, events });
    // Утікає вже після кадру: на екрані видно, де саме вона вхопила
    if (victims.length) y.mara = maraFlee(y, living());
  }
  return frames;
}
