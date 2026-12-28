import { KR, KR_DIRS, KR_DUDS, krFrontier, krHatchAt, krInside, krKey, krReach, type KrCard, type KrCell, type KrFind, type KrFindKind, type KrMine } from "@vechirka/shared";
import { shuffle } from "../util.ts";

/** Шахта одного раунду: що під землею, що викопано */
export class Mine implements KrMine {
  cells: KrCell[] = [{ x: KR.start.x, y: KR.start.y, e: 15, dead: false, by: -1, n: 0 }];
  rocks: [number, number][] = [];
  finds: KrFind[] = [];
  hatches: (number | null)[] = [null, null, null];
  /** Що насправді за люками: −1 — згущик */
  readonly inside: number[];
  private cardId = 0;

  constructor(private random: () => number, finds = true) {
    const duds = shuffle(KR_DUDS.map((_, i) => i), random);
    this.inside = shuffle([-1, duds[0], duds[1]], random);
    // Брили й знахідки — не впритул до депо й не просто над люками
    const spots = shuffle(
      Array.from({ length: KR.w * KR.h }, (_, i) => ({ x: i % KR.w, y: Math.floor(i / KR.w) })).filter(
        ({ x, y }) => y > 0 && Math.hypot(x - KR.start.x, y) > 1.5 && krHatchAt(x, y) < 0 && krHatchAt(x, y + 1) < 0,
      ),
      random,
    );
    const far = (p: { x: number; y: number }) => [...this.rocks.map(([x, y]) => ({ x, y })), ...this.finds].every((q) => Math.abs(q.x - p.x) + Math.abs(q.y - p.y) > 1);
    for (const p of spots) {
      if (this.rocks.length >= 6) break;
      if (!far(p)) continue;
      this.rocks.push([p.x, p.y]);
      if (this.distances().some((d) => d > 10)) this.rocks.pop();
    }
    if (!finds) return;
    const kinds: KrFindKind[] = ["chest", "chest", "chest", "coffee", "map"];
    for (const p of spots) {
      if (!kinds.length) break;
      if (p.y < 5 && far(p)) this.finds.push({ ...p, kind: kinds.pop()! });
    }
  }

  at(x: number, y: number) {
    return this.cells.find((c) => c.x === x && c.y === y);
  }

  /** Скільки ще тюбінгів щонайменше до кожного люка (99 — ніяк) */
  distances(extra?: KrCell, without?: KrCell): number[] {
    const cells = this.cells.filter((c) => c !== without);
    if (extra) cells.push(extra);
    const m: KrMine = { cells, rocks: this.rocks, hatches: this.hatches };
    const blocked = new Set([...cells.map((c) => krKey(c.x, c.y)), ...this.rocks.map(([x, y]) => krKey(x, y))]);
    const dist = new Map<number, number>();
    const queue: number[] = [];
    const out = [99, 99, 99];
    // Рукав уже дивиться просто в люк
    const reach = krReach(m);
    for (const c of cells) {
      if (c.dead || !reach.has(krKey(c.x, c.y))) continue;
      for (const d of KR_DIRS) {
        const h = c.e & d.b ? krHatchAt(c.x + d.x, c.y + d.y) : -1;
        if (h >= 0) out[h] = 0;
      }
    }
    for (const k of krFrontier(m).keys()) {
      dist.set(k, 1);
      queue.push(k);
    }
    while (queue.length) {
      const k = queue.shift()!;
      const [x, y] = [k % KR.w, Math.floor(k / KR.w)];
      for (const d of KR_DIRS) {
        const [nx, ny] = [x + d.x, y + d.y];
        if (!krInside(nx, ny)) continue;
        const h = krHatchAt(nx, ny);
        if (h >= 0) {
          out[h] = Math.min(out[h], dist.get(k)!);
          if (this.hatches[h] === null) continue;
        }
        const q = krKey(nx, ny);
        if (dist.has(q) || blocked.has(q) || h >= 0) continue;
        dist.set(q, dist.get(k)! + 1);
        queue.push(q);
      }
    }
    return out;
  }

  /** Кладе тюбінг; повертає знахідку й люк, до якого докопалися */
  place(cell: KrCell): { find: KrFind | null; opened: number | null } {
    this.cells.push(cell);
    const i = this.finds.findIndex((f) => f.x === cell.x && f.y === cell.y);
    const find = i < 0 ? null : this.finds.splice(i, 1)[0];
    return { find, opened: this.open() };
  }

  remove(x: number, y: number) {
    const i = this.cells.findIndex((c) => c.x === x && c.y === y && c.by >= 0);
    if (i < 0) return false;
    this.cells.splice(i, 1);
    return true;
  }

  private open(): number | null {
    const reach = krReach(this);
    for (const c of this.cells) {
      if (c.dead || !reach.has(krKey(c.x, c.y))) continue;
      for (const d of KR_DIRS) {
        const h = c.e & d.b ? krHatchAt(c.x + d.x, c.y + d.y) : -1;
        if (h < 0 || this.hatches[h] !== null) continue;
        this.hatches[h] = this.inside[h];
        return h;
      }
    }
    return null;
  }

  get won() {
    return this.hatches.includes(-1);
  }

  draw(): KrCard {
    const id = ++this.cardId;
    let r = this.random() * DECK_SUM;
    for (const [w, card] of DECK) if ((r -= w) < 0) return { id, ...card } as KrCard;
    return { id, kind: "tile", e: 5, dead: false };
  }
}

type Face = { kind: "tile"; e: number; dead: boolean } | { kind: "blast" } | { kind: "scold" } | { kind: "xray" };
/** Вага картки в колоді. 5 — пряма, 3 — ріг, 7 — трійник, 15 — хрест */
const DECK: [number, Face][] = [
  [17, { kind: "tile", e: 5, dead: false }],
  [17, { kind: "tile", e: 3, dead: false }],
  [13, { kind: "tile", e: 7, dead: false }],
  [7, { kind: "tile", e: 15, dead: false }],
  [5, { kind: "tile", e: 5, dead: true }],
  [5, { kind: "tile", e: 3, dead: true }],
  [4, { kind: "tile", e: 7, dead: true }],
  [3, { kind: "tile", e: 15, dead: true }],
  [8, { kind: "blast" }],
  [9, { kind: "scold" }],
  [8, { kind: "xray" }],
];
const DECK_SUM = DECK.reduce((n, [w]) => n + w, 0);
