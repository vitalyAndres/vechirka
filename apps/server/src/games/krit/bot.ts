import { krHatchAt, krRotate, krSpots, type KrAction, type KrCard, type KrCell } from "@vechirka/shared";
import type { Mine } from "./mine.ts";

export interface BotView {
  me: number;
  id: string;
  mole: boolean;
  mates: string[];
  others: string[];
  hand: KrCard[];
  mine: Mine;
  /** Що бот бачив за люками сам */
  known: Record<number, boolean>;
  claims: { who: string; hatch: number; yes: boolean }[];
  blocked: string[];
  left: number;
}

/** Бот тримає в голові підозри й копає (або вдає, що копає) */
export class KrBrain {
  sus = new Map<string, number>();
  constructor(private random: () => number, private wit = 0.6) {}

  reset() {
    this.sus.clear();
  }
  add(who: string, v: number) {
    // Половину ходів бот проґавив, а решту зрозумів по-своєму
    if (Math.abs(v) < 2 && this.random() < 0.5) return;
    v += (this.random() - 0.5) * 0.9;
    this.sus.set(who, (this.sus.get(who) ?? 0) + v * (0.6 + this.random() * 0.8));
  }
  of(who: string) {
    return this.sus.get(who) ?? 0;
  }
  /** Найпідозріліший із list, якщо підозри взагалі є */
  worst(list: string[], min = 0.6): string | null {
    const top = [...list].sort((a, b) => this.of(b) - this.of(a))[0];
    return top && this.of(top) >= min ? top : null;
  }

  /** Наскільки віримо, що згущик за кожним люком */
  belief(v: BotView): number[] {
    const p = [1, 1, 1];
    for (const c of v.claims) p[c.hatch] *= c.yes ? (this.of(c.who) > 1 ? 0.8 : 2.2) : this.of(c.who) > 1 ? 1.2 : 0.4;
    for (const [i, yes] of Object.entries(v.known)) {
      if (yes) return p.map((_, k) => (k === +i ? 1 : 0));
      p[+i] = 0;
    }
    v.mine.hatches.forEach((h, i) => h !== null && (p[i] = 0));
    const sum = p.reduce((a, b) => a + b, 0) || 1;
    return p.map((x) => x / sum);
  }

  /** Скільки ще копати, з огляду на віру. Менше — краще */
  cost(v: BotView, d: number[]) {
    const p = this.belief(v);
    // Спершу найімовірніше й найближче, далі решта
    return p.reduce((s, q, i) => s + q * Math.min(d[i], 16), 0) + 0.35 * Math.min(...d.map((x, i) => (p[i] > 0.05 ? x : 99)));
  }

  turn(v: BotView): KrAction {
    const { mine } = v;
    const now = this.cost(v, mine.distances());
    type Option = { a: KrAction; gain: number; dead: boolean; find: boolean };
    const options: Option[] = [];
    for (const c of v.hand) {
      if (c.kind !== "tile") continue;
      for (const s of krSpots(mine, c.e))
        for (const r of s.rs) {
          const cell: KrCell = { x: s.x, y: s.y, e: krRotate(c.e, r), dead: c.dead, by: v.me, n: 0 };
          options.push({ a: { t: "tile", card: c.id, x: s.x, y: s.y, r }, gain: now - this.cost(v, mine.distances(cell)), dead: c.dead, find: mine.finds.some((f) => f.x === s.x && f.y === s.y) });
        }
    }
    const jitter = () => this.random() * 0.12;
    const best = [...options].filter((o) => !o.dead).sort((a, b) => b.gain + (b.find ? 0.5 : 0) - a.gain - (a.find ? 0.5 : 0) + jitter())[0];
    const has = (k: KrCard["kind"]) => v.hand.find((c) => c.kind === k);
    const closed = mine.hatches.map((h, i) => (h === null && !(i in v.known) ? i : -1)).filter((i) => i >= 0);

    // ---------- Чесний ----------
    if (!v.mole) {
      const xray = has("xray");
      if (xray && closed.length > 1 && !Object.values(v.known).some(Boolean) && this.random() < 0.6) return { t: "xray", card: xray.id, hatch: closed[Math.floor(this.random() * closed.length)] };
      const blast = has("blast");
      if (blast) {
        const cut = this.cut(v, now, 1);
        if (cut && cut.gain > 1.2) return { t: "blast", card: blast.id, x: cut.x, y: cut.y };
      }
      const scold = has("scold");
      const bad = this.worst(v.others.filter((id) => !v.blocked.includes(id)), 1.1);
      if (scold && bad && this.random() < 0.7) return { t: "scold", card: scold.id, who: bad };
      if (best && best.gain > 0.2) return best.a;
      return { t: "drop", card: this.junk(v.hand, false) };
    }

    // ---------- Кріт ----------
    const near = Math.min(...mine.distances().filter((_, i) => mine.hatches[i] === null));
    const bold = near <= 3 ? 0.9 : near <= 5 ? 0.6 : 0.35;
    if (this.random() < bold) {
      const blast = has("blast");
      if (blast) {
        const cut = this.cut(v, now, -1);
        if (cut && cut.gain < -1) return { t: "blast", card: blast.id, x: cut.x, y: cut.y };
      }
      const harm = options.filter((o) => o.gain < -0.4).sort((a, b) => a.gain - b.gain);
      if (harm.length) return harm[Math.floor(this.random() * Math.min(2, harm.length))].a;
      const scold = has("scold");
      const prey = v.others.filter((id) => !v.mates.includes(id) && !v.blocked.includes(id));
      if (scold && prey.length) return { t: "scold", card: scold.id, who: prey[Math.floor(this.random() * prey.length)] };
    }
    // Вдає роботу: копає вбік або топчеться на місці
    const sly = options.filter((o) => !o.dead && o.gain > -0.4 && o.gain < 0.35).sort(() => this.random() - 0.5)[0];
    if (sly) return sly.a;
    const xray = has("xray");
    if (xray && closed.length) return { t: "xray", card: xray.id, hatch: closed[Math.floor(this.random() * closed.length)] };
    if (best && near > 4 && this.random() < 0.35) return best.a;
    return { t: "drop", card: this.junk(v.hand, true) };
  }

  /** Який тюбінг підірвати: side 1 — щоб відкрити дорогу, −1 — щоб перекрити */
  cut(v: BotView, now: number, side: 1 | -1): { x: number; y: number; gain: number } | null {
    let top: { x: number; y: number; gain: number } | null = null;
    for (const c of v.mine.cells) {
      if (c.by < 0 || krHatchAt(c.x, c.y) >= 0) continue;
      const gain = now - this.cost(v, v.mine.distances(undefined, c));
      if (!top || gain * side > top.gain * side) top = { x: c.x, y: c.y, gain };
    }
    return top;
  }

  /** Що не шкода викинути */
  private junk(hand: KrCard[], mole: boolean): number {
    const worth = (c: KrCard) => {
      const good = c.kind === "tile" ? (c.dead ? -1 : c.e === 15 ? 3 : c.e === 7 ? 2.5 : 1.5) : c.kind === "blast" ? 1.8 : 1.2;
      return (mole ? (c.kind === "blast" ? 5 : -good) : good) + this.random() * 0.5;
    };
    return [...hand].sort((a, b) => worth(a) - worth(b))[0].id;
  }

  /** Ніч крота: що завалити (null — тихо полежати) */
  hit(v: BotView): { x: number; y: number } | null {
    if (this.random() < 0.15) return null;
    const cut = this.cut(v, this.cost(v, v.mine.distances()), -1);
    return cut && cut.gain < -0.3 ? cut : null;
  }

  believe(who: string, mole: boolean, mates: string[]) {
    if (mole) return mates.includes(who) || this.random() < 0.45;
    return this.random() < 0.72 - Math.max(-0.2, Math.min(0.5, this.of(who) * 0.22));
  }

  get smart() {
    return this.random() < this.wit;
  }
}
