import {
  WG_CANDLE,
  WG_COATS,
  WG_FEET,
  WG_HATS,
  WG_ITEMS,
  WG_LAMPS,
  WG_PUSH,
  WG_SIGNS,
  WG_STILL,
  WG_TEA,
  WG_THINGS,
  wgAlike,
  wgCart,
  type WgKind,
  type WgLook,
  type WgMark,
  type WgMine,
  type WgStroke,
  type WgTrialView,
} from "@vechirka/shared";
import { shuffle } from "../util.ts";

/** Що гра дає випробуванню */
export interface WgHost {
  ids: string[];
  /** Хто лишився в купе й заважає */
  watchers: string[];
  random: () => number;
  now: () => number;
  /** Наступний крок: ставить таймер на ТВ; попередній забувається */
  step: (ms: number, fn: () => void) => void;
  /** Щось станеться трохи згодом (боти); з кінцем випробування забувається */
  later: (ms: number, fn: () => void) => void;
  every: (ms: number, fn: () => void) => void;
  publish: () => void;
  /** Лише приватні пульти: ТВ про це не знає */
  tell: () => void;
  /** Кого веде сервер */
  auto: (id: string) => boolean;
  end: (dead: string[], marks: Record<string, string>) => void;
  /** Прискорення для перевірок */
  speed: number;
}

const int = (r: () => number, a: number, b: number) => a + Math.floor(r() * (b - a + 1));
const pick = <T>(r: () => number, a: T[]) => a[Math.floor(r() * a.length)];
export const plural = (n: number, one: string, few: string, many: string) => {
  const [d, h] = [n % 10, n % 100];
  return `${n} ${d === 1 && h !== 11 ? one : d >= 2 && d <= 4 && (h < 12 || h > 14) ? few : many}`;
};

/**
 * Спільний вирок: згубили — кінець; нікого не згубили — кінець найгіршому. Усі однакові — усі живі.
 * Одинак змагається з планкою.
 */
export function judge(ids: string[], score: (id: string) => number, solo: number, fatal: string[] = []): string[] {
  if (fatal.length) return fatal;
  if (ids.length === 1) return score(ids[0]) < solo ? [ids[0]] : [];
  const all = ids.map(score);
  const low = Math.min(...all);
  return low === Math.max(...all) ? [] : ids.filter((id) => score(id) === low);
}

export abstract class Trial {
  abstract readonly kind: WgKind;
  done = new Set<string>();
  constructor(protected h: WgHost) {}
  abstract start(): void;
  abstract view(): WgTrialView;
  abstract mine(id: string): WgMine;
  abstract act(id: string, a: Record<string, unknown>): void;
  /** Гравець зник: відпустити все, що тримає */
  gone(_id: string) {}
  protected bots(ms: [number, number], fn: (id: string) => void) {
    for (const id of this.h.ids) if (this.h.auto(id)) this.h.later((ms[0] + this.h.random() * (ms[1] - ms[0])) / this.h.speed, () => fn(id));
  }
  protected ms(n: number) {
    return n / this.h.speed;
  }
  protected index(a: Record<string, unknown>, n: number) {
    const i = Number(a.i);
    return Number.isInteger(i) && i >= 0 && i < n ? i : null;
  }
}

// ---------- Тамбур ----------

export class Doors extends Trial {
  readonly kind = "doors" as const;
  private n = Math.min(6, Math.max(4, this.h.ids.length + 2));
  picks = new Map<string, number>();
  private ears = new Map<string, number>();
  /** Хто з глядачів які двері спорожнив */
  traps = new Map<string, number>();
  private own: number[] = [];
  private voids: number[] | null = null;

  start() {
    const r = this.h.random;
    this.own = shuffle(Array.from({ length: this.n }, (_, i) => i), r).slice(0, 2);
    for (const id of this.h.watchers) if (this.h.auto(id)) this.h.later(this.ms(1500 + r() * 6000), () => this.trap(id, int(r, 0, this.n - 1)));
    this.bots([2500, 9500], (id) => {
      const ear = int(r, 0, this.n - 1);
      this.act(id, { t: "ear", i: ear });
      let to = ear;
      if (this.empty().includes(ear)) do to = int(r, 0, this.n - 1); while (to === ear);
      this.act(id, { t: "pick", i: to });
    });
    this.h.step(this.ms(14_000), () => this.finish());
  }
  /** Порожні двері: обрані глядачами, а бракує — додає Провідниця. Одні завжди ведуть у вагон */
  empty(): number[] {
    const votes = new Map<number, number>();
    for (const d of this.traps.values()) votes.set(d, (votes.get(d) ?? 0) + 1);
    const out = [...votes].sort((a, b) => b[1] - a[1]).map(([d]) => d).slice(0, this.n - 1);
    for (const d of this.own) if (out.length < 2 && !out.includes(d)) out.push(d);
    return out.sort((a, b) => a - b);
  }
  trap(id: string, d: number) {
    if (this.voids || !this.h.watchers.includes(id) || d < 0 || d >= this.n) return false;
    this.traps.set(id, d);
    // Хто слухає, той чує одразу
    this.h.publish();
    return true;
  }
  act(id: string, a: Record<string, unknown>) {
    const i = this.index(a, this.n);
    if (i === null || this.voids) return;
    if (a.t === "ear") {
      if (this.ears.has(id)) return;
      this.ears.set(id, i);
      return this.h.tell();
    }
    if (a.t !== "pick") return;
    this.picks.set(id, i);
    this.done.add(id);
    this.h.publish();
  }
  private finish() {
    this.voids = this.empty();
    // Хто не обрав, того виносить у найближчі
    for (const id of this.h.ids) if (!this.picks.has(id)) this.picks.set(id, int(this.h.random, 0, this.n - 1));
    const dead = this.h.ids.filter((id) => this.voids!.includes(this.picks.get(id)!));
    this.h.end(dead, Object.fromEntries(this.h.ids.map((id) => [id, `двері ${this.picks.get(id)! + 1}`])));
  }
  view(): WgTrialView {
    return { kind: "doors", doors: this.n, traps: this.voids?.length ?? Math.max(2, new Set(this.traps.values()).size), voids: this.voids, picks: this.voids && Object.fromEntries(this.picks) };
  }
  mine(id: string): WgMine {
    const ear = this.ears.get(id) ?? null;
    return { kind: "doors", pick: this.picks.get(id) ?? null, ear, wind: ear !== null && this.empty().includes(ear) };
  }
}

// ---------- Плацкарт ----------

export class Feet extends Trial {
  readonly kind = "feet" as const;
  private slots = Math.max(5, this.h.ids.length);
  private path: [number, number][] = [];
  private t0 = 0;
  private at = new Map<string, number>();
  private legs = new Map<string, { hold: boolean; up: boolean; force: number; cramp: boolean; out: number; since: number }>();
  private caught = new Map<string, number>();
  private over = false;
  private len = 24_000;

  start() {
    const r = this.h.random;
    const seats = shuffle(Array.from({ length: this.slots }, (_, i) => i), r);
    this.h.ids.forEach((id, i) => {
      this.at.set(id, seats[i]);
      this.legs.set(id, { hold: false, up: false, force: 1, cramp: false, out: 0, since: 0 });
    });
    // Візок: їде, вагається, вертається. Що далі, то жвавіше
    let [t, x] = [2500, -1.6];
    this.path = [[0, x], [t, x]];
    while (t < this.len) {
      const k = t / this.len;
      const to = int(r, -1, this.slots) + (r() - 0.5) * 0.4;
      if (Math.abs(to - x) < 1) continue;
      t += (Math.abs(to - x) * (620 - 300 * k)) / (0.75 + r() * 0.5);
      x = to;
      this.path.push([Math.round(t), x]);
      if (r() < 0.45) this.path.push([Math.round((t += 250 + r() * 700)), x]);
    }
    this.t0 = this.h.now();
    let last = this.t0;
    this.h.every(33, () => {
      const now = this.h.now();
      const dt = ((now - last) / 1000) * this.h.speed;
      last = now;
      this.tick((now - this.t0) * this.h.speed, dt);
    });
    this.h.step(this.ms(this.len), () => this.finish());
  }
  private tick(t: number, dt: number) {
    if (this.over) return;
    const x = wgCart(this.path, t);
    const soon = wgCart(this.path, t + 260);
    let show = false;
    let tell = false;
    for (const [id, l] of this.legs) {
      if (this.caught.has(id)) continue;
      const seat = this.at.get(id)!;
      if (this.h.auto(id)) {
        const near = Math.min(Math.abs(x - seat), Math.abs(soon - seat)) < 0.85;
        // Боти деколи ловлять ґав
        if (near !== l.hold && this.h.random() < (near ? 0.3 : 0.12)) l.hold = near;
      }
      const up = l.hold && !l.cramp && l.force > 0;
      if (up) {
        l.force = Math.max(0, l.force - dt / WG_FEET.hold);
        if (!l.force) {
          l.cramp = true;
          tell = true;
        }
      } else {
        l.force = Math.min(1, l.force + dt / WG_FEET.rest);
        if (l.cramp && l.force > WG_FEET.back) {
          l.cramp = false;
          tell = true;
        }
      }
      if (up !== l.up) {
        l.up = up;
        l.since = t;
        show = true;
      }
      if (!l.up) l.out += dt;
      // Ноги зникають не миттю: на обидва рухи є мить
      if (!l.up && t - l.since > 90 && Math.abs(x - seat) < WG_FEET.reach) {
        this.caught.set(id, Math.round(t));
        show = true;
      }
    }
    if (show) this.h.publish();
    else if (tell || Math.floor(t / 400) !== Math.floor((t - dt * 1000) / 400)) this.h.tell();
    if (this.legs.size === this.caught.size) this.finish();
  }
  act(id: string, a: Record<string, unknown>) {
    const l = this.legs.get(id);
    if (a.t === "legs" && l) l.hold = a.up === true;
  }
  override gone(id: string) {
    const l = this.legs.get(id);
    if (l) l.hold = false;
  }
  private finish() {
    if (this.over) return;
    this.over = true;
    const s = (id: string) => Math.round(this.legs.get(id)!.out * 10) / 10;
    // Одинакові досить не дати себе зачепити
    const dead = judge(this.h.ids, s, 0, [...this.caught.keys()]);
    this.h.end(dead, Object.fromEntries(this.h.ids.map((id) => [id, this.caught.has(id) ? "зачепило" : `${s(id).toFixed(1).replace(".", ",")} с у проході`])));
  }
  view(): WgTrialView {
    return {
      kind: "feet",
      slots: this.slots,
      path: this.path,
      at: Object.fromEntries(this.at),
      up: Object.fromEntries([...this.legs].map(([id, l]) => [id, l.up])),
      caught: Object.fromEntries(this.caught),
      out: this.over ? Object.fromEntries([...this.legs].map(([id, l]) => [id, Math.round(l.out * 10) / 10])) : null,
    };
  }
  mine(id: string): WgMine {
    const l = this.legs.get(id)!;
    return { kind: "feet", up: l.up, force: Math.round(l.force * 20) / 20, cramp: l.cramp, caught: this.caught.has(id) };
  }
}

// ---------- Темна шибка ----------

export function someone(r: () => number): WgLook {
  return { hat: int(r, 0, WG_HATS - 1), beard: r() < 0.5 ? 0 : int(r, 1, 2), glasses: r() < 0.35, scarf: r() < 0.45, item: r() < 0.45 ? 0 : int(r, 1, WG_ITEMS - 1), coat: int(r, 0, WG_COATS.length - 1) };
}
/** Відображення, що бреше: одна помітна відмінність або порожньо */
export function liar(look: WgLook, r: () => number): WgLook | null {
  const other = (n: number, not: number) => (not + int(r, 1, n - 1)) % n;
  switch (int(r, 0, 5)) {
    case 0:
      return null;
    case 1:
      return { ...look, hat: other(WG_HATS, look.hat) };
    case 2:
      return { ...look, beard: other(3, look.beard) };
    case 3:
      return { ...look, glasses: !look.glasses };
    case 4:
      return { ...look, item: other(WG_ITEMS, look.item) };
    default:
      return { ...look, scarf: !look.scarf };
  }
}

export class Mirror extends Trial {
  readonly kind = "mirror" as const;
  private round = 0;
  private people: WgLook[] = [];
  private wrong = 0;
  private twin: WgLook | null = null;
  private found = false;
  private picks = new Map<string, number>();
  private hits = new Map<string, number>(this.h.ids.map((id) => [id, 0]));
  private speedy = new Map<string, number>(this.h.ids.map((id) => [id, 0]));
  private shownAt = 0;

  start() {
    this.next();
  }
  private next() {
    const r = this.h.random;
    this.round++;
    this.found = false;
    this.picks.clear();
    this.done.clear();
    this.people = Array.from({ length: 8 }, () => someone(r));
    this.wrong = int(r, 0, 7);
    this.twin = liar(this.people[this.wrong], r);
    this.shownAt = this.h.now();
    this.bots([3500, 9000], (id) => this.act(id, { t: "pick", i: r() < 0.62 ? this.wrong : int(r, 0, 7) }));
    this.h.step(this.ms(12_000 - this.round * 1000), () => this.tell());
  }
  private tell() {
    this.found = true;
    // Мовчанка не краща за помилку
    for (const id of this.h.ids) if (!this.picks.has(id)) this.speedy.set(id, this.speedy.get(id)! + 15_000);
    this.h.step(this.ms(2600), () => {
      if (this.round < 3) return this.next();
      // Однакове число знахідок розсудить швидкість — але лише коли хтось таки схибив
      const s = (id: string) => this.hits.get(id)!;
      const all = this.h.ids.every((id) => s(id) === 3);
      const dead = all ? [] : judge(this.h.ids, (id) => s(id) * 100_000 - this.speedy.get(id)!, 200_000 - 60_000);
      this.h.end(dead, Object.fromEntries(this.h.ids.map((id) => [id, `${s(id)} з 3`])));
    });
  }
  act(id: string, a: Record<string, unknown>) {
    const i = this.index(a, 8);
    if (a.t !== "pick" || i === null || this.found || this.picks.has(id)) return;
    this.picks.set(id, i);
    this.done.add(id);
    if (i === this.wrong) {
      this.hits.set(id, this.hits.get(id)! + 1);
      this.speedy.set(id, this.speedy.get(id)! + Math.min(15_000, (this.h.now() - this.shownAt) * this.h.speed));
    } else this.speedy.set(id, this.speedy.get(id)! + 15_000);
    if (this.done.size === this.h.ids.length) this.tell();
    else this.h.publish();
  }
  view(): WgTrialView {
    return { kind: "mirror", round: this.round, of: 3, people: this.people, wrong: this.wrong, twin: this.twin, found: this.found, picks: this.found ? Object.fromEntries(this.picks) : null, hits: Object.fromEntries(this.hits) };
  }
  mine(id: string): WgMine {
    return { kind: "mirror", pick: this.picks.get(id) ?? null };
  }
}

// ---------- Зустрічний ----------

const MARKS: Record<WgMark, { what: string; is: (l: WgLook) => boolean; make: (l: WgLook) => WgLook; not: (l: WgLook) => WgLook }> = {
  hat: { what: "циліндрів", is: (l) => l.hat === 4, make: (l) => ({ ...l, hat: 4 }), not: (l) => (l.hat === 4 ? { ...l, hat: 1 } : l) },
  umbrella: { what: "парасольок", is: (l) => l.item === 2, make: (l) => ({ ...l, item: 2 }), not: (l) => (l.item === 2 ? { ...l, item: 1 } : l) },
  cat: { what: "котів", is: (l) => l.item === 3, make: (l) => ({ ...l, item: 3 }), not: (l) => (l.item === 3 ? { ...l, item: 0 } : l) },
  beard: { what: "бородатих", is: (l) => l.beard === 2, make: (l) => ({ ...l, beard: 2 }), not: (l) => (l.beard === 2 ? { ...l, beard: 0 } : l) },
  glasses: { what: "окулярів", is: (l) => l.glasses, make: (l) => ({ ...l, glasses: true }), not: (l) => ({ ...l, glasses: false }) },
  suitcase: { what: "валіз", is: (l) => l.item === 1, make: (l) => ({ ...l, item: 1 }), not: (l) => (l.item === 1 ? { ...l, item: 0 } : l) },
};
export const markOf = (m: WgMark) => MARKS[m];

export class Oncoming extends Trial {
  readonly kind = "oncoming" as const;
  private stage: "watch" | "answer" | "told" = "watch";
  private mark: WgMark = "cat";
  private windows: WgLook[][] = [];
  private answer = 0;
  private picks = new Map<string, number>();
  private readonly len = 14_000;

  start() {
    const r = this.h.random;
    this.mark = pick(r, Object.keys(MARKS) as WgMark[]);
    const m = MARKS[this.mark];
    this.answer = int(r, 4, 9);
    const count = 15;
    const crowd = Array.from({ length: count }, () => int(r, 1, 3));
    const total = crowd.reduce((a, b) => a + b, 0);
    const chosen = new Set(shuffle(Array.from({ length: total }, (_, i) => i), r).slice(0, this.answer));
    let k = 0;
    this.windows = crowd.map((n) => Array.from({ length: n }, () => (chosen.has(k++) ? m.make(someone(r)) : m.not(someone(r)))));
    this.h.step(this.ms(this.len), () => {
      this.stage = "answer";
      this.bots([1500, 6500], (id) => this.act(id, { t: "pick", i: Math.max(0, this.answer + int(r, -2, 2)) }));
      this.h.step(this.ms(11_000), () => this.tell());
    });
  }
  private tell() {
    this.stage = "told";
    for (const id of this.h.ids) if (!this.picks.has(id)) this.picks.set(id, 0);
    const off = (id: string) => Math.abs(this.picks.get(id)! - this.answer);
    const dead = judge(this.h.ids, (id) => -off(id), -1);
    this.h.end(dead, Object.fromEntries(this.h.ids.map((id) => [id, `${this.picks.get(id)} — ${off(id) ? `мимо на ${off(id)}` : "точно"}`])));
  }
  act(id: string, a: Record<string, unknown>) {
    const i = this.index(a, 31);
    if (a.t !== "pick" || i === null || this.stage !== "answer" || this.picks.has(id)) return;
    this.picks.set(id, i);
    this.done.add(id);
    if (this.done.size === this.h.ids.length) this.tell();
    else this.h.publish();
  }
  view(): WgTrialView {
    const told = this.stage === "told";
    return { kind: "oncoming", step: this.stage, what: MARKS[this.mark].what, mark: this.mark, windows: this.windows, ms: this.len, answer: told ? this.answer : null, picks: told ? Object.fromEntries(this.picks) : null };
  }
  mine(id: string): WgMine {
    return { kind: "oncoming", pick: this.picks.get(id) ?? null };
  }
}

// ---------- Тунель ----------

export class Tunnel extends Trial {
  readonly kind = "tunnel" as const;
  private enter = 4500;
  private inside = 0;
  private t0 = 0;
  private over = false;
  private pulls = new Map<string, number>();

  start() {
    const r = this.h.random;
    this.inside = int(r, 50, 95) * 100;
    this.t0 = this.h.now();
    for (const id of this.h.ids) if (this.h.auto(id)) this.h.later(this.ms(Math.max(this.enter + 300, this.enter + this.inside * (0.76 + r() * 0.42))), () => this.act(id, { t: "pull" }));
    this.h.step(this.ms(this.enter + this.inside + 1800), () => this.finish());
  }
  act(id: string, a: Record<string, unknown>) {
    const t = (this.h.now() - this.t0) * this.h.speed - this.enter;
    if (a.t !== "pull" || this.over || this.pulls.has(id) || t < 0) return;
    this.pulls.set(id, Math.round(t));
    this.done.add(id);
    // Хто вже смикнув — видно, але потяг їде далі: решті не підказуємо
    this.h.publish();
  }
  private finish() {
    this.over = true;
    const off = (id: string) => (this.pulls.has(id) ? Math.abs(this.pulls.get(id)! - this.inside) : 60_000);
    const dead = judge(this.h.ids, (id) => -off(id), -900);
    const say = (id: string) => {
      const p = this.pulls.get(id);
      if (p === undefined) return "рука не піднялась";
      const d = (p - this.inside) / 1000;
      return Math.abs(d) < 0.1 ? "секунда в секунду" : `${d < 0 ? "зарано" : "запізно"} на ${Math.abs(d).toFixed(1).replace(".", ",")} с`;
    };
    this.h.end(dead, Object.fromEntries(this.h.ids.map((id) => [id, say(id)])));
  }
  view(): WgTrialView {
    return { kind: "tunnel", enter: this.enter, inside: this.inside, pulls: this.over ? Object.fromEntries(this.pulls) : null };
  }
  mine(id: string): WgMine {
    return { kind: "tunnel", pulled: this.pulls.has(id) };
  }
}

// ---------- Запітніле вікно ----------

/** З телефона приходить будь-що: беремо лише скінченні точки, не більше ніж треба */
export function cleanStrokes(raw: unknown): WgStroke[] | null {
  if (!Array.isArray(raw)) return null;
  let left = 700;
  const out: WgStroke[] = [];
  for (const s of raw.slice(0, 24)) {
    if (!Array.isArray(s)) return null;
    const line: WgStroke = [];
    for (const p of s) {
      if (left-- <= 0) break;
      if (!Array.isArray(p) || !Number.isFinite(p[0]) || !Number.isFinite(p[1])) return null;
      const c = (v: number) => Math.round(Math.min(1, Math.max(0, v)) * 1000) / 1000;
      line.push([c(p[0]), c(p[1])]);
    }
    if (line.length) out.push(line);
  }
  return out;
}

export class Glass extends Trial {
  readonly kind = "glass" as const;
  private stage: "show" | "draw" | "told" = "show";
  private sign = pick(this.h.random, Object.keys(WG_SIGNS));
  private drawn = new Map<string, WgStroke[]>();

  start() {
    const r = this.h.random;
    this.h.step(this.ms(5500), () => {
      this.stage = "draw";
      this.bots([5000, 12_000], (id) => {
        const shake = 0.02 + r() * 0.07;
        const all = WG_SIGNS[this.sign].strokes;
        const kept = all.length > 1 && r() < 0.35 ? all.slice(0, -1) : all;
        const [dx, dy] = [(r() - 0.5) * shake, (r() - 0.5) * shake];
        this.act(id, { t: "draw", strokes: kept.map((s) => s.map(([x, y], i) => [x + dx + Math.sin(i / 2 + dx * 90) * shake * 0.7, y + dy + Math.cos(i / 3 + dy * 70) * shake * 0.7])) });
      });
      this.h.step(this.ms(16_000), () => this.tell());
    });
  }
  private score(id: string) {
    const d = this.drawn.get(id);
    return d ? wgAlike(d, WG_SIGNS[this.sign].strokes) : 0;
  }
  private tell() {
    // Хто не встиг натиснути «Готово», того малюнок уже тут: телефон надсилає його сам. Мить на дорогу
    if (this.stage === "told") return;
    this.stage = "told";
    const dead = judge(this.h.ids, (id) => this.score(id), 55);
    this.h.end(dead, Object.fromEntries(this.h.ids.map((id) => [id, `схоже на ${this.score(id)}%`])));
  }
  act(id: string, a: Record<string, unknown>) {
    if (a.t !== "draw" || this.stage !== "draw" || this.done.has(id)) return;
    const s = cleanStrokes(a.strokes);
    if (!s) return;
    this.drawn.set(id, s);
    // Чернетка йде щоразу, як піднято палець; остаточно — кнопкою
    if (a.draft === true) return;
    this.done.add(id);
    if (this.done.size === this.h.ids.length) this.tell();
    else this.h.publish();
  }
  view(): WgTrialView {
    return { kind: "glass", step: this.stage, sign: this.sign, drawn: this.stage === "told" ? Object.fromEntries(this.h.ids.map((id) => [id, { strokes: this.drawn.get(id) ?? [], score: this.score(id) }])) : null };
  }
  mine(id: string): WgMine {
    return { kind: "glass", sent: this.done.has(id) };
  }
}

// ---------- Чай ----------

export class Tea extends Trial {
  readonly kind = "tea" as const;
  private step = 0;
  private told = false;
  private cups = new Map(this.h.ids.map((id) => [id, { left: Array<boolean>(WG_TEA).fill(true), bad: int(this.h.random, 0, WG_TEA - 1), last: null as number | null, drunk: 0, out: false, dead: false, pick: null as number | null }]));

  start() {
    this.next();
  }
  private get inn() {
    return this.h.ids.filter((id) => !this.cups.get(id)!.out && !this.cups.get(id)!.dead);
  }
  private next() {
    const r = this.h.random;
    if (this.step >= WG_TEA - 1 || !this.inn.length) return this.finish();
    this.step++;
    this.told = false;
    this.done = new Set(this.h.ids.filter((id) => !this.inn.includes(id)));
    for (const c of this.cups.values()) c.pick = null;
    const least = Math.min(...this.h.ids.map((id) => this.cups.get(id)!.drunk));
    this.bots([1200, 5200], (id) => {
      const c = this.cups.get(id)!;
      if (c.out || c.dead) return;
      const free = c.left.flatMap((x, i) => (x ? [i] : []));
      const enough = this.h.ids.length === 1 ? c.drunk >= 3 : c.drunk > least && c.drunk >= 2;
      this.act(id, { t: "pick", i: enough && r() < 0.6 ? -1 : r() < 0.12 && c.drunk > 1 ? -1 : pick(r, free) });
    });
    this.h.step(this.ms(9000), () => this.pour());
  }
  private pour() {
    this.told = true;
    for (const id of this.inn) {
      const c = this.cups.get(id)!;
      c.last = null;
      if (c.pick === null || c.pick < 0) {
        c.out = true;
        continue;
      }
      c.left[c.pick] = false;
      c.last = c.pick;
      if (c.pick === c.bad) c.dead = true;
      else c.drunk++;
    }
    this.h.step(this.ms(3000), () => this.next());
  }
  private finish() {
    const c = (id: string) => this.cups.get(id)!;
    const dead = judge(this.h.ids, (id) => c(id).drunk, 3, this.h.ids.filter((id) => c(id).dead));
    this.h.end(dead, Object.fromEntries(this.h.ids.map((id) => [id, c(id).dead ? "це був не чай" : plural(c(id).drunk, "склянка", "склянки", "склянок")])));
  }
  act(id: string, a: Record<string, unknown>) {
    const c = this.cups.get(id);
    const i = Number(a.i);
    if (a.t !== "pick" || !c || this.told || this.done.has(id) || !Number.isInteger(i) || i < -1 || i >= WG_TEA || (i >= 0 && !c.left[i])) return;
    // Перший ковток обов'язковий: інакше стіл порожній, а Провідниця ображена
    if (i < 0 && !c.drunk) return;
    c.pick = i;
    this.done.add(id);
    if (this.done.size === this.h.ids.length) this.pour();
    else this.h.publish();
  }
  view(): WgTrialView {
    return { kind: "tea", step: this.step, told: this.told, cups: Object.fromEntries([...this.cups].map(([id, c]) => [id, { left: [...c.left], last: this.told ? c.last : null, drunk: c.drunk, out: c.out, dead: c.dead }])) };
  }
  mine(id: string): WgMine {
    const c = this.cups.get(id)!;
    return { kind: "tea", left: [...c.left], drunk: c.drunk, out: c.out, pick: c.pick, dead: c.dead };
  }
}

// ---------- Семафор ----------

export class Signals extends Trial {
  readonly kind = "signals" as const;
  private stage: "play" | "input" | "told" = "play";
  private seq: number[] = [];
  private level = 0;
  private inn = [...this.h.ids];
  private fell: string[] = [];
  private got = new Map<string, number[]>();
  private far = new Map<string, number>(this.h.ids.map((id) => [id, 0]));
  private beat = 620;
  static readonly MAX = 5;

  start() {
    this.next();
  }
  private next() {
    const r = this.h.random;
    this.level++;
    this.stage = "play";
    this.fell = [];
    this.done.clear();
    this.got.clear();
    // Щоразу нова низка: стару вже вивчили
    this.seq = [];
    while (this.seq.length < this.level + 2) {
      const c = int(r, 0, WG_LAMPS.length - 1);
      if (this.seq.length > 1 && this.seq.at(-1) === c && this.seq.at(-2) === c) continue;
      this.seq.push(c);
    }
    this.beat = 700 - this.level * 50;
    this.h.step(this.ms(700 + this.seq.length * this.beat), () => {
      this.stage = "input";
      const n = this.seq.length;
      for (const id of this.inn)
        if (this.h.auto(id)) {
          const bad = r() < 0.05 + this.level * 0.09 ? int(r, 0, n - 1) : -1;
          this.seq.forEach((c, k) => this.h.later(this.ms(900 + k * 550 + r() * 200), () => this.act(id, { t: "lamp", i: k === bad ? (c + 1) % 4 : c })));
        }
      this.h.step(this.ms(3000 + n * 1100), () => this.tell());
    });
  }
  act(id: string, a: Record<string, unknown>) {
    const i = this.index(a, WG_LAMPS.length);
    if (a.t !== "lamp" || i === null || this.stage !== "input" || !this.inn.includes(id) || this.done.has(id)) return;
    const g = this.got.get(id) ?? [];
    this.got.set(id, g);
    g.push(i);
    const wrong = this.seq[g.length - 1] !== i;
    if (!wrong && g.length < this.seq.length) return this.h.tell();
    if (wrong) this.fell.push(id);
    else this.far.set(id, this.level);
    this.done.add(id);
    if (this.done.size >= this.inn.length) this.tell();
    else this.h.publish();
  }
  private tell() {
    if (this.stage === "told") return;
    this.stage = "told";
    for (const id of this.inn) if (!this.done.has(id)) this.fell.push(id);
    this.inn = this.inn.filter((id) => !this.fell.includes(id));
    this.h.step(this.ms(2400), () => {
      // Далі нема чого: хтось уже гірший за решту, усі збились або пройдено все
      const over = !this.inn.length || this.level >= Signals.MAX || (this.fell.length > 0 && this.h.ids.length > 1);
      if (!over) return this.next();
      const dead = judge(this.h.ids, (id) => this.far.get(id)!, 3);
      this.h.end(dead, Object.fromEntries(this.h.ids.map((id) => [id, this.far.get(id) ? plural(this.far.get(id)! + 2, "вогонь", "вогні", "вогнів") : "жодного разу"])));
    });
  }
  view(): WgTrialView {
    return { kind: "signals", step: this.stage, seq: this.seq, level: this.level, inn: this.inn, fell: this.fell, beat: this.beat };
  }
  mine(id: string): WgMine {
    return { kind: "signals", got: this.got.get(id) ?? [], inn: this.inn.includes(id), need: this.stage === "input" ? this.seq.length : 0 };
  }
}

// ---------- Коридор ----------

export class Still extends Trial {
  readonly kind = "still" as const;
  private look: "back" | "turn" | "face" = "back";
  private since = 0;
  private until = 2600;
  /** Обернулась не до кінця: лякає */
  private feint = false;
  private t = 0;
  private legs = new Map(this.h.ids.map((id) => [id, { hold: false, at: 0, home: false, react: 0 }]));
  private caught = new Map<string, number>();
  private over = false;

  start() {
    const t0 = this.h.now();
    let last = t0;
    this.h.every(33, () => {
      const now = this.h.now();
      const dt = (now - last) * this.h.speed;
      last = now;
      this.tick((now - t0) * this.h.speed, dt);
    });
    this.h.step(this.ms(WG_STILL.len), () => this.finish());
  }
  private turnTo(t: number) {
    const r = this.h.random;
    const k = t / WG_STILL.len;
    this.since = t;
    if (this.look === "back") {
      this.look = "turn";
      this.feint = r() < 0.22;
      this.until = t + WG_STILL.turn;
      for (const l of this.legs.values()) l.react = 180 + r() * 560;
    } else if (this.look === "turn" && !this.feint) {
      this.look = "face";
      this.until = t + 1200 + r() * 1300;
    } else {
      this.look = "back";
      this.until = t + 1500 + r() * (2600 - 900 * k);
      for (const l of this.legs.values()) l.react = 200 + r() * 500;
    }
  }
  private tick(t: number, dt: number) {
    if (this.over) return;
    this.t = t;
    let show = false;
    if (t >= this.until) {
      this.turnTo(t);
      show = true;
    }
    for (const [id, l] of this.legs) {
      if (l.home || this.caught.has(id)) continue;
      const was = l.hold;
      if (this.h.auto(id)) l.hold = this.look === "back" ? t - this.since > l.react : this.look === "turn" ? was && t - this.since < l.react : was && t - this.since + WG_STILL.turn < l.react;
      if (l.hold !== was) show = true;
      if (!l.hold) continue;
      l.at = Math.min(1, l.at + dt / WG_STILL.walk);
      if (this.look === "face" && t - this.since > WG_STILL.grace) {
        this.caught.set(id, Math.round(t));
        this.done.add(id);
        show = true;
      } else if (l.at >= 1) {
        l.home = true;
        this.done.add(id);
        show = true;
      }
    }
    if (show) this.h.publish();
    else if (Math.floor(t / 300) !== Math.floor((t - dt) / 300)) this.h.tell();
    if (this.done.size === this.h.ids.length) {
      this.over = true;
      this.h.later(this.ms(900), () => this.finish());
    }
  }
  act(id: string, a: Record<string, unknown>) {
    const l = this.legs.get(id);
    if (a.t !== "go" || !l || l.hold === (a.on === true) || l.home || this.caught.has(id) || this.over) return;
    l.hold = a.on === true;
    this.h.publish();
  }
  override gone(id: string) {
    this.act(id, { t: "go", on: false });
  }
  private finish() {
    this.over = true;
    const at = (id: string) => Math.round(this.legs.get(id)!.at * 100);
    const dead = judge(this.h.ids, at, 100, [...this.caught.keys()]);
    this.h.end(dead, Object.fromEntries(this.h.ids.map((id) => [id, this.caught.has(id) ? "зайвий крок" : at(id) >= 100 ? "за дверима" : `${at(id)}% шляху`])));
  }
  view(): WgTrialView {
    return {
      kind: "still",
      look: this.look,
      since: Math.round(this.since),
      stamp: Math.round(this.t),
      at: Object.fromEntries([...this.legs].map(([id, l]) => [id, Math.round(l.at * 1000) / 1000])),
      go: Object.fromEntries([...this.legs].map(([id, l]) => [id, l.hold && !l.home && !this.caught.has(id)])),
      caught: Object.fromEntries(this.caught),
    };
  }
  mine(id: string): WgMine {
    const l = this.legs.get(id)!;
    return { kind: "still", at: Math.round(l.at * 20) / 20, caught: this.caught.has(id), home: l.home };
  }
}

// ---------- Свічка ----------

export class Candle extends Trial {
  readonly kind = "candle" as const;
  private lit = false;
  private t0 = 0;
  private burn = int(this.h.random, 60, WG_CANDLE.max / 100 - 5) * 100;
  private on = new Set<string>();
  private held = new Map<string, number>();
  private grabbed: string[] = [];
  private over = false;

  start() {
    const r = this.h.random;
    this.bots([600, 2500], (id) => this.act(id, { t: "touch", on: true }));
    this.h.step(this.ms(WG_CANDLE.ready), () => {
      this.lit = true;
      this.t0 = this.h.now();
      for (const id of this.h.ids) if (!this.on.has(id)) this.held.set(id, 0);
      if (!this.on.size) return this.finish();
      for (const id of this.on) if (this.h.auto(id)) this.h.later(this.ms(3500 + r() * 8500), () => this.act(id, { t: "touch", on: false }));
      this.h.later(this.ms(this.burn), () => this.dark());
      // Таймер — до найдовшого, що може бути: справжнього кінця ніхто не знає
      this.h.step(this.ms(WG_CANDLE.max), () => this.finish());
    });
  }
  private dark() {
    if (this.over) return;
    this.grabbed = [...this.on];
    for (const id of this.on) this.held.set(id, this.burn);
    this.finish();
  }
  act(id: string, a: Record<string, unknown>) {
    if (a.t !== "touch" || this.over) return;
    if (!this.lit) {
      if (a.on === true) this.on.add(id);
      else this.on.delete(id);
      return this.h.publish();
    }
    if (a.on === true || !this.on.delete(id)) return;
    this.held.set(id, Math.round(((this.h.now() - this.t0) * this.h.speed) / 100) * 100);
    // ТВ мовчить: хто відпустив першим, стане видно потім
    if (this.on.size) this.h.tell();
    else this.finish();
  }
  override gone(id: string) {
    this.act(id, { t: "touch", on: false });
  }
  private finish() {
    if (this.over) return;
    this.over = true;
    const s = (id: string) => this.held.get(id) ?? 0;
    const dead = judge(this.h.ids, s, WG_CANDLE.solo, this.grabbed);
    this.h.end(dead, Object.fromEntries(this.h.ids.map((id) => [id, this.grabbed.includes(id) ? "схопило за руку" : s(id) ? `${(s(id) / 1000).toFixed(1).replace(".", ",")} с` : "палець так і не торкнувся"])));
  }
  view(): WgTrialView {
    return { kind: "candle", lit: this.lit, out: this.over ? this.burn : null, held: this.over ? Object.fromEntries(this.held) : null, grabbed: this.grabbed };
  }
  mine(id: string): WgMine {
    return { kind: "candle", on: this.on.has(id), out: this.lit && !this.on.has(id) };
  }
}

// ---------- Валіза ----------

const CASE_SLOTS = 12;
export class Case extends Trial {
  readonly kind = "case" as const;
  private step: "show" | "ask" | "told" = "show";
  private round = 0;
  private items: number[] = [];
  private options: number[] = [];
  private lost = { slot: 0, item: 0 };
  private picks = new Map<string, number>();
  private hits = new Map<string, number>(this.h.ids.map((id) => [id, 0]));
  private speedy = new Map<string, number>(this.h.ids.map((id) => [id, 0]));
  private shownAt = 0;

  start() {
    this.next();
  }
  private next() {
    const r = this.h.random;
    this.round++;
    this.step = "show";
    this.picks.clear();
    this.done.clear();
    const all = shuffle(WG_THINGS.map((_, i) => i), r);
    const n = 5 + this.round * 2;
    const slots = shuffle(Array.from({ length: CASE_SLOTS }, (_, i) => i), r).slice(0, n);
    this.items = Array(CASE_SLOTS).fill(-1);
    slots.forEach((s, i) => (this.items[s] = all[i]));
    this.lost = { slot: slots[0], item: all[0] };
    // Решти варіантів у валізі не було зовсім: підглянути відповідь на ТВ не вийде
    this.options = shuffle([all[0], ...all.slice(n, n + 5)], r);
    this.h.step(this.ms(5000 + this.round * 700), () => {
      this.step = "ask";
      this.items = this.items.map((x, i) => (i === this.lost.slot ? -1 : x));
      this.shownAt = this.h.now();
      this.bots([2200, 6500], (id) => this.act(id, { t: "pick", i: r() < 0.6 ? this.options.indexOf(this.lost.item) : int(r, 0, 5) }));
      this.h.step(this.ms(10_000), () => this.tell());
    });
  }
  private tell() {
    this.step = "told";
    for (const id of this.h.ids) if (!this.picks.has(id)) this.speedy.set(id, this.speedy.get(id)! + 15_000);
    this.h.step(this.ms(2600), () => {
      if (this.round < 3) return this.next();
      const s = (id: string) => this.hits.get(id)!;
      const all = this.h.ids.every((id) => s(id) === 3);
      const dead = all ? [] : judge(this.h.ids, (id) => s(id) * 100_000 - this.speedy.get(id)!, 200_000 - 60_000);
      this.h.end(dead, Object.fromEntries(this.h.ids.map((id) => [id, `${s(id)} з 3`])));
    });
  }
  act(id: string, a: Record<string, unknown>) {
    const i = this.index(a, 6);
    if (a.t !== "pick" || i === null || this.step !== "ask" || this.picks.has(id)) return;
    this.picks.set(id, i);
    this.done.add(id);
    const ok = this.options[i] === this.lost.item;
    if (ok) this.hits.set(id, this.hits.get(id)! + 1);
    this.speedy.set(id, this.speedy.get(id)! + (ok ? Math.min(15_000, (this.h.now() - this.shownAt) * this.h.speed) : 15_000));
    if (this.done.size === this.h.ids.length) this.tell();
    else this.h.publish();
  }
  view(): WgTrialView {
    const told = this.step === "told";
    return { kind: "case", step: this.step, round: this.round, of: 3, items: this.items, options: this.step === "show" ? [] : this.options, gone: told ? this.lost : null, picks: told ? Object.fromEntries(this.picks) : null };
  }
  mine(id: string): WgMine {
    return { kind: "case", pick: this.picks.get(id) ?? null };
  }
}

// ---------- Гості ----------

/** Як сильно пхають двері, частка за секунду */
export const pushForce = (sec: number, surge: boolean) => 0.1 + sec * 0.0135 + (surge ? 0.22 : 0);
export class Push extends Trial {
  readonly kind = "push" as const;
  private len = this.h.ids.length > 1 ? WG_PUSH.len : WG_PUSH.solo;
  private hands = new Map(this.h.ids.map((id) => [id, { gap: 0.12, side: -1, at: -1e9, pace: 5.5 + this.h.random() * 3 }]));
  private surge = false;
  private nextSurge = 2800;
  private broken: string | null = null;
  private over = false;

  start() {
    const t0 = this.h.now();
    let last = t0;
    this.h.every(33, () => {
      const now = this.h.now();
      const dt = ((now - last) * this.h.speed) / 1000;
      last = now;
      this.tick((now - t0) * this.h.speed, dt);
    });
    this.h.step(this.ms(this.len), () => this.finish());
  }
  private tick(t: number, dt: number) {
    if (this.over) return;
    const was = this.surge;
    if (t >= this.nextSurge) {
      this.surge = !this.surge;
      this.nextSurge = t + (this.surge ? 700 : 1900 + this.h.random() * 1500);
    }
    const f = pushForce(t / 1000, this.surge);
    for (const [id, p] of this.hands) {
      if (this.h.auto(id)) p.gap -= p.pace * WG_PUSH.tap * dt;
      p.gap = Math.max(0, p.gap + f * dt);
    }
    const [id, worst] = [...this.hands].sort((a, b) => b[1].gap - a[1].gap)[0];
    if (worst.gap >= 1) {
      this.broken = id;
      return this.finish();
    }
    if (was !== this.surge || Math.floor(t / 200) !== Math.floor((t - dt * 1000) / 200)) this.h.publish();
  }
  act(id: string, a: Record<string, unknown>) {
    const p = this.hands.get(id);
    if (a.t !== "push" || !p || this.over || (a.side !== 0 && a.side !== 1) || a.side === p.side) return;
    const now = this.h.now();
    // Швидше за людину — не рахуємо
    if (now - p.at < 40) return;
    p.at = now;
    p.side = a.side;
    p.gap = Math.max(0, p.gap - WG_PUSH.tap * this.h.speed);
  }
  private finish() {
    if (this.over) return;
    this.over = true;
    const g = (id: string) => Math.round(this.hands.get(id)!.gap * 100);
    const dead = this.h.ids.length === 1 && !this.broken ? [] : judge(this.h.ids, (id) => -g(id), 0, this.broken ? [this.broken] : []);
    this.h.end(dead, Object.fromEntries(this.h.ids.map((id) => [id, id === this.broken ? "двері навстіж" : g(id) < 4 ? "двері на замку" : `щілина ${g(id)}%`])));
  }
  view(): WgTrialView {
    return { kind: "push", gap: Object.fromEntries([...this.hands].map(([id, p]) => [id, Math.min(1, Math.round(p.gap * 100) / 100)])), surge: this.surge, broken: this.broken };
  }
  mine(id: string): WgMine {
    return { kind: "push", gap: Math.min(1, Math.round(this.hands.get(id)!.gap * 20) / 20) };
  }
}

// ---------- Табло ----------

/** Слова без інших перестановок у словнику: правильна відповідь одна */
export const WG_WORDS: string[][] = [
  ["хрест", "мумія", "голка", "потяг", "перон", "шепіт", "мавка", "дзвін", "рейки", "зілля"],
  ["відьма", "отрута", "стукіт", "чаклун", "пастка", "ворона", "кістка", "свічка", "крипта", "сокира", "гадюка", "ланцюг", "тунель", "валіза", "вокзал", "ліхтар", "квиток", "привид", "могила", "лялька", "полиця"],
  ["темрява", "примара", "цвинтар", "безодня", "кинджал", "мотузка", "русалка", "семафор", "станція", "пасажир", "самовар", "дрезина", "сутінки"],
];
export class Board extends Trial {
  readonly kind = "board" as const;
  private step: "spell" | "told" = "spell";
  private round = 0;
  private word = "";
  private letters: string[] = [];
  private misses = new Map<string, number>();
  private hits = new Map<string, number>(this.h.ids.map((id) => [id, 0]));
  private speedy = new Map<string, number>(this.h.ids.map((id) => [id, 0]));
  private shownAt = 0;

  start() {
    this.next();
  }
  private next() {
    const r = this.h.random;
    this.word = pick(r, WG_WORDS[this.round]);
    this.round++;
    this.step = "spell";
    this.done.clear();
    this.misses.clear();
    // Літера на своєму місці — зависока підказка: лишаємо щонайбільше одну
    const same = (a: string[]) => a.filter((c, i) => c === this.word[i]).length;
    this.letters = shuffle([...this.word], r);
    for (let i = 0; i < 60 && same(this.letters) > 1; i++) this.letters = shuffle([...this.word], r);
    this.shownAt = this.h.now();
    this.bots([5000, 15_000], (id) => r() < 0.72 && this.solve(id));
    this.h.step(this.ms(14_000 + this.round * 2000), () => this.tell());
  }
  private solve(id: string) {
    if (this.step !== "spell" || this.done.has(id)) return;
    this.done.add(id);
    this.hits.set(id, this.hits.get(id)! + 1);
    this.speedy.set(id, this.speedy.get(id)! + Math.min(25_000, (this.h.now() - this.shownAt) * this.h.speed));
    if (this.done.size === this.h.ids.length) this.tell();
    else this.h.publish();
  }
  private tell() {
    this.step = "told";
    for (const id of this.h.ids) if (!this.done.has(id)) this.speedy.set(id, this.speedy.get(id)! + 25_000);
    this.h.step(this.ms(2800), () => {
      if (this.round < 3) return this.next();
      const s = (id: string) => this.hits.get(id)!;
      const all = this.h.ids.every((id) => s(id) === 3);
      const dead = all ? [] : judge(this.h.ids, (id) => s(id) * 100_000 - this.speedy.get(id)!, 200_000 - 76_000);
      this.h.end(dead, Object.fromEntries(this.h.ids.map((id) => [id, `${plural(s(id), "слово", "слова", "слів")} з 3`])));
    });
  }
  act(id: string, a: Record<string, unknown>) {
    const n = this.word.length;
    if (a.t !== "spell" || this.step !== "spell" || this.done.has(id) || !Array.isArray(a.order) || a.order.length !== n) return;
    const o = a.order as unknown[];
    if (new Set(o).size !== n || !o.every((i) => Number.isInteger(i) && (i as number) >= 0 && (i as number) < n)) return;
    if (o.map((i) => this.letters[i as number]).join("") === this.word) return this.solve(id);
    this.misses.set(id, (this.misses.get(id) ?? 0) + 1);
    this.h.tell();
  }
  view(): WgTrialView {
    const told = this.step === "told";
    return { kind: "board", step: this.step, round: this.round, of: 3, letters: this.letters, word: told ? this.word : null, got: [...this.done] };
  }
  mine(id: string): WgMine {
    return { kind: "board", solved: this.done.has(id), misses: this.misses.get(id) ?? 0 };
  }
}

// ---------- Портрети ----------

export class Faces extends Trial {
  readonly kind = "faces" as const;
  static readonly OF = 14;
  private looks = Array.from({ length: 6 }, () => ({ ...someone(this.h.random), item: 0 }));
  private winks = new Set(shuffle([3, 4, 5, 6, 7, 8, 9, 10, 11, 12], this.h.random).slice(0, 3));
  private n = -1;
  private open: { n: number; i: number; wink: boolean } | null = null;
  private last = { n: -1, i: -1, wink: false, till: 0 };
  private hold = 0;
  private marks = new Map<string, "ok" | "bad">();
  private score = new Map<string, number>(this.h.ids.map((id) => [id, 0]));
  private over = false;
  private get most() {
    return Faces.OF - this.winks.size;
  }

  start() {
    // Розклад складено наперед: крок один, а погляди — всередині нього
    const r = this.h.random;
    let t = 1600;
    let was = -1;
    for (let n = 0; n < Faces.OF; n++) {
      const hold = 1650 - n * 50;
      const i = (was + int(r, 1, 5) + 6) % 6;
      was = i;
      this.h.later(this.ms(t), () => this.wake(n, i, hold));
      t += hold + 350 + r() * 650;
    }
    this.h.step(this.ms(t + 500), () => this.finish());
  }
  private wake(n: number, i: number, hold: number) {
    const r = this.h.random;
    const wink = this.winks.has(n);
    this.n = n;
    this.hold = hold;
    this.open = { n, i, wink };
    this.last = { n, i, wink, till: this.h.now() + this.ms(hold + 250) };
    this.marks.clear();
    this.done.clear();
    this.bots([450, 1150], (id) => r() < (wink ? 0.22 : 0.8) && this.act(id, { t: "shut", i }));
    this.h.later(this.ms(hold), () => {
      this.open = null;
      this.h.publish();
    });
    this.h.publish();
  }
  act(id: string, a: Record<string, unknown>) {
    const i = this.index(a, 6);
    if (a.t !== "shut" || i === null || this.over || this.marks.has(id) || this.h.now() > this.last.till) return;
    const ok = i === this.last.i && !this.last.wink;
    this.marks.set(id, ok ? "ok" : "bad");
    this.score.set(id, this.score.get(id)! + (ok ? 1 : -1));
    if (ok) this.done.add(id);
    this.h.publish();
  }
  private finish() {
    this.over = true;
    const s = (id: string) => this.score.get(id)!;
    this.h.end(judge(this.h.ids, s, 7), Object.fromEntries(this.h.ids.map((id) => [id, `${Math.max(0, s(id))} з ${this.most}`])));
  }
  view(): WgTrialView {
    return { kind: "faces", looks: this.looks, open: this.open, hold: this.hold, of: this.most, score: this.over ? Object.fromEntries(this.score) : null };
  }
  mine(id: string): WgMine {
    return { kind: "faces", n: this.n, mark: this.marks.get(id) ?? null, score: this.score.get(id)! };
  }
}

export const WG_TRIAL_CLASSES: Record<WgKind, new (h: WgHost) => Trial> = {
  doors: Doors,
  feet: Feet,
  mirror: Mirror,
  oncoming: Oncoming,
  tunnel: Tunnel,
  glass: Glass,
  tea: Tea,
  signals: Signals,
  still: Still,
  candle: Candle,
  case: Case,
  push: Push,
  board: Board,
  faces: Faces,
};
