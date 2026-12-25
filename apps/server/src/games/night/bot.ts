import { NIGHT, NIGHT_ROOM_CENTERS, nightRoom } from "@vechirka/shared";
import { GARLIC, type NightWorld, type Person, type Spirit, type Vec } from "./world.ts";

const dist = (a: Vec, b: Vec) => Math.hypot(a.x - b.x, a.y - b.y);

/** Що бот знає про загадку: у котру кімнату він вирішив бігти */
export interface BotRiddle {
  key: string;
  correct: number;
}

/**
 * Нічний гість без людини: зве на поміч око, а не код. Бачить нечисть лише близько або на світлі,
 * інколи прогавлює попередження й панікує — щоб і з ботами свічки гасли по-людськи.
 */
export class NightBrain {
  private skill: number;
  private goal: Vec | null = null;
  private think = 0;
  private wobble = 0;
  /** Кидок монети на кожну загрозу — один раз */
  private rolls = new Map<string, boolean>();
  private riddle: { key: string; room: number; at: number } | null = null;
  private blowAt = 0;

  constructor(
    readonly id: string,
    private rnd: () => number,
  ) {
    this.skill = 0.55 + rnd() * 0.35;
  }

  reset() {
    this.goal = null;
    this.rolls.clear();
    this.riddle = null;
    this.blowAt = 0;
  }
  private lucky(key: string, k = 1) {
    let v = this.rolls.get(key);
    if (v === undefined) this.rolls.set(key, (v = this.rnd() < this.skill * k + (1 - k) * 0.5));
    return v;
  }

  update(w: NightWorld, riddle: BotRiddle | null) {
    const p = w.get(this.id);
    if (!p) return;
    this.wobble += (this.rnd() - 0.5) * 0.2;
    this.wobble *= 0.96;
    p.hold = false;
    const go = (to: Vec | null, k = 1) => {
      if (!to || dist(p, to) < 12) return void (p.joy = { x: 0, y: 0 });
      const d = p.alive ? w.toward(p, to) : { x: (to.x - p.x) / dist(p, to), y: (to.y - p.y) / dist(p, to) };
      const a = Math.atan2(d.y, d.x) + this.wobble;
      const m = Math.min(1, Math.hypot(d.x, d.y)) * k;
      p.joy = { x: Math.cos(a) * m, y: Math.sin(a) * m };
    };
    if (riddle) return this.answer(w, p, riddle, go);
    if (!w.live) return go(this.stroll(w, p, 260), 0.6);
    if (!p.alive) return this.haunt(w, p, go);
    if (this.dodge(w, p, go)) return;

    const r = w.rooster;
    if (r) {
      if (r.by === this.id) return go(this.escape(w, p, [...w.living.filter((q) => q !== p), ...w.spirits]));
      return go(r);
    }
    // Збирає зілля: що ближче й що просить котел — то охочіше
    const full = p.bag.length >= NIGHT.bag || (p.bag.length > 0 && (dist(p, NIGHT.pot) < 330 || !w.items.length));
    if (full) return go({ x: NIGHT.pot.x, y: NIGHT.pot.y });
    if ((this.think -= 1) <= 0 || !this.goal || !w.items.some((i) => dist(i, this.goal!) < 4)) {
      this.think = 90 + this.rnd() * 60;
      const best = w.items
        .filter((i) => i.kind !== GARLIC || !p.garlic)
        .map((i) => ({ i, v: w.far(p, i) * (i.kind === w.wish ? 0.65 : 1) * (0.7 + this.rnd() * 0.6) }))
        .sort((a, b) => a.v - b.v)[0];
      this.goal = best ? { x: best.i.x, y: best.i.y } : null;
    }
    go(this.goal ?? this.stroll(w, p, 300));
  }

  /** Рятує свічку. true — на решту цього разу не до того */
  private dodge(w: NightWorld, p: Person, go: (to: Vec | null, k?: number) => void): boolean {
    const g = w.gust;
    if (g && g.phase !== "rest" && g.mask & (1 << nightRoom(p.x, p.y)) && this.lucky(`gust-${Math.floor(w.time / 3)}`, 0.9)) {
      if (g.phase === "blow" || g.t < 0.35) p.hold = true;
      return false;
    }
    for (const s of w.spirits) {
      const d = dist(s, p);
      if (s.kind === "viy" && (s.state === 1 || s.state === 2) && this.lucky(`viy-${s.n}-${Math.round((w.time - s.t) * 2)}`)) {
        if (w.sees(s, p) || s.state === 2) {
          go(w.sees(s, p) ? this.shelter(w, p, s) : null);
          return true;
        }
        go(null);
        return true;
      }
      if (s.kind === "upyr") {
        if (s.state === 1 && d < 900 && s.t > 0.3 && this.lucky(`upyr-${Math.round((w.time - s.t) * 2)}`)) {
          go(null);
          return true;
        }
        if (d < 190) {
          go(this.escape(w, p, [s]));
          return true;
        }
      }
      if (s.kind === "mara" && s.state > 0 && s.who === p.id && w.rooster?.by !== p.id) {
        // Затулити, щойно підійде ближче, а доти — тікати
        if (d < 260 && p.palm > 0.2 && this.lucky(`mara-${Math.floor(w.time / 4)}`)) p.hold = true;
        go(this.escape(w, p, [s]));
        return true;
      }
      if (s.kind === "mara" && p.covered && d < 260) {
        p.hold = true;
        go(this.escape(w, p, [s]));
        return true;
      }
      if (s.kind === "double" && d < 170 && this.lucky(`double-${s.n}-${Math.floor(w.time / 5)}`, 0.8)) {
        go(this.escape(w, p, [s]));
        return true;
      }
      if (s.kind === "blud" && d < 150) {
        // Ноги самі несуть навпаки — тягне в інший бік
        const to = this.escape(w, p, [s]);
        const v = w.toward(p, to);
        p.joy = this.rnd() < this.skill ? { x: -v.x, y: -v.y } : v;
        return true;
      }
      if (s.kind === "zlydni" && !p.bag.length && p.breath > 0.35) {
        p.hold = true;
        go(this.escape(w, p, [s]));
        return true;
      }
    }
    // Холодний подих зовсім поруч: хтось мертвий уже набирає повітря
    if (w.people.some((q) => !q.alive && q.cd <= 0.2 && dist(q, p) < 150) && p.palm > 0.25 && this.lucky(`cold-${Math.floor(w.time / 3)}`, 0.7)) p.hold = true;
    return false;
  }

  private haunt(w: NightWorld, p: Person, go: (to: Vec | null, k?: number) => void) {
    const prey = w.living.filter((q) => q.safe <= 0.6).sort((a, b) => dist(a, p) - dist(b, p))[0];
    if (w.spare && (!prey || dist(w.spare, p) < dist(prey, p) * 1.4)) return go(w.spare);
    if (!prey) return go(this.stroll(w, p, 300));
    const d = dist(prey, p);
    if (d < NIGHT.blowR - 8 && p.cd <= 0) {
      if (!this.blowAt) this.blowAt = w.time + 0.15 + this.rnd() * 0.7;
      if (w.time >= this.blowAt) {
        this.blowAt = 0;
        if (!prey.covered || this.rnd() < 0.3) w.blow(p);
      }
    } else this.blowAt = 0;
    go({ x: prey.x + prey.joy.x * 50, y: prey.y + prey.joy.y * 50 }, d < 60 ? 0.5 : 0.92);
  }

  private answer(w: NightWorld, p: Person, r: BotRiddle, go: (to: Vec | null, k?: number) => void) {
    if (w.slammed) return go(null);
    if (this.riddle?.key !== r.key) this.riddle = { key: r.key, room: this.rnd() < this.skill * 0.8 ? r.correct : Math.floor(this.rnd() * 4), at: w.time + 0.8 + this.rnd() * 4 };
    if (w.time < this.riddle.at) return go(this.stroll(w, p, 200), 0.5);
    const [x, y] = NIGHT_ROOM_CENTERS[this.riddle.room];
    const seat = p.n * 2.4;
    go({ x: x + (x < 900 ? -1 : 1) * 60 + Math.cos(seat) * 45, y: y + (y < 450 ? -190 : 190) + Math.sin(seat) * 30 });
  }

  private stroll(w: NightWorld, p: Person, far: number) {
    if (!this.goal || dist(this.goal, p) < 40 || this.rnd() < 0.004) this.goal = w.spot([p], far);
    return this.goal;
  }

  /** Куди тікати: туди, де далі від усіх, але куди ще можна добігти раніше за них */
  private escape(w: NightWorld, p: Person, from: (Vec | Spirit)[]): Vec {
    const near = from.filter((s) => dist(s, p) < 700);
    if (!near.length) return p;
    let best: Vec = p;
    let bestV = -Infinity;
    for (let k = 0; k < 18; k++) {
      const a = (k / 18) * Math.PI * 2;
      const R = k % 2 ? 130 : 260;
      const q = { x: p.x + Math.cos(a) * R, y: p.y + Math.sin(a) * R };
      if (!w.clear(q.x, q.y, NIGHT.r) || !w.sees(p, q, 14)) continue;
      const v = Math.min(...near.map((s) => dist(s, q) - dist(s, p) * 0.3)) + Math.min(120, 900 - Math.hypot(q.x - 900, (q.y - 450) * 2)) * 0.25;
      if (v > bestV) [best, bestV] = [q, v];
    }
    return best;
  }

  /** Найближче місце, якого Вій не побачить */
  private shelter(w: NightWorld, p: Person, s: Vec): Vec {
    let best: Vec = p;
    let bestD = Infinity;
    for (let k = 0; k < 40; k++) {
      const a = (k / 10) * Math.PI * 2;
      const R = 70 + Math.floor(k / 10) * 85;
      const q = { x: p.x + Math.cos(a) * R, y: p.y + Math.sin(a) * R };
      if (!w.clear(q.x, q.y, NIGHT.r) || w.sees(s, q)) continue;
      const d = w.far(p, q);
      if (d < bestD) [best, bestD] = [q, d];
    }
    return best;
  }
}
