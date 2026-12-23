import { shuffle } from "./util.ts";

/**
 * Пам'ять про зігране в одній грі: ключі йдуть від найдавніших до найсвіжіших.
 * Звичайний Set теж підходить (у тестах) — порядок додавання він береже.
 */
export class Seen extends Set<string> {
  private onAdd: ((key: string) => void) | null = null;
  private onDelete: ((key: string) => void) | null = null;

  constructor(keys: Iterable<string> = [], save?: { add: (key: string) => void; remove: (key: string) => void }) {
    super();
    for (const k of keys) super.add(k);
    this.onAdd = save?.add ?? null;
    this.onDelete = save?.remove ?? null;
  }

  /** Те, що трапилось знову, стає найсвіжішим */
  override add(key: string): this {
    super.delete(key);
    super.add(key);
    this.onAdd?.(key);
    return this;
  }

  override delete(key: string): boolean {
    const had = super.delete(key);
    if (had) this.onDelete?.(key);
    return had;
  }

  /** Забути все, не чіпаючи бази (її чистить сховище) */
  reset() {
    super.clear();
  }
}

const idOf = (x: unknown) => (typeof x === "string" ? x : String((x as { id: string }).id));

/**
 * З чого добирати: лише те, чого ще не було. Якщо свіжого менше, ніж треба, додаємо найдавніше —
 * тож учорашнє не вертається, поки є позавчорашнє. Рівно зі старого беремо найдавнішу третину,
 * щоб друге коло не йшло тим самим порядком.
 */
export function unseen<T>(seen: Set<string>, pool: T[], need: number, random: () => number, key: (x: T) => string = idOf): T[] {
  const fresh = pool.filter((x) => !seen.has(key(x)));
  if (fresh.length >= need) return fresh;
  const at = new Map([...seen].map((k, i) => [k, i]));
  const old = pool.filter((x) => seen.has(key(x))).sort((a, b) => at.get(key(a))! - at.get(key(b))!);
  const missing = need - fresh.length;
  const oldest = old.slice(0, Math.max(missing, Math.ceil(old.length / 3)));
  return fresh.length ? [...fresh, ...shuffle(oldest, random).slice(0, missing)] : oldest;
}

/** Для сортування: 0 — ще не було, 1 — було давно, 2 — недавно, 3 — щойно */
export function staleness<T>(seen: Set<string>, pool: T[], key: (x: T) => string = idOf): (x: T) => number {
  const mine = new Set(pool.map(key));
  const order = [...seen].filter((k) => mine.has(k));
  const at = new Map(order.map((k, i) => [k, 1 + Math.floor((i * 3) / order.length)]));
  return (x) => at.get(key(x)) ?? 0;
}
