import { TSYT } from "@vechirka/shared";
import { SLICK } from "./body.ts";
import { route, steer, type Leg } from "./route.ts";
import type { Cheese, Mouse, TsytWorld } from "./world.ts";

/** Скільки мишей уже котить голову чи мчить до лиха, і який сир уже чийсь */
export interface Plans {
  cheese: Set<number>;
  wheel: number;
  helper: string | null;
}
type Goal = { on: number; x: number; push?: Cheese; y?: number };

/** Миша-бот: шукає дорогу меблями, під хропіння біжить, у тиші йде навшпиньки, перестрибує мишоловки */
export class MouseBrain {
  private target: number | null = null;
  private legs: Leg[] = [];
  private air: Leg | null = null;
  private stillAt = 0;
  private watched = false;
  private stuck = 0;
  private last = { x: 0, y: 0 };
  private detour = 0;
  private side = 1;
  private hush = 0;
  private hop = 0;
  private planAt = 0;
  private planned = "";
  private airT = 0;

  constructor(
    readonly id: string,
    private random: () => number,
    private skill = 0.6,
  ) {}

  reset() {
    this.stillAt = this.stuck = this.detour = this.hush = this.hop = this.planAt = this.airT = 0;
    this.target = this.air = null;
    this.legs = [];
    this.watched = false;
    this.planned = "";
  }

  update(w: TsytWorld, plans: Plans) {
    const m = w.get(this.id);
    if (!m || m.stun > 0) return this.idle(m);
    const b = m.b;
    if (w.mood === "wake" || w.mood === "look") {
      // Реакція: більшість завмирає одразу, інколи хтось робить зайвий крок
      if (!this.watched) this.stillAt = w.time + 0.25 + this.random() * (this.random() < 0.12 * (1.6 - this.skill) ? 2.2 : 0.7);
      this.watched = true;
      if (w.time >= this.stillAt && b.on !== -1) return this.idle(m);
    } else this.watched = false;
    if (w.cat?.angry === m.id && Math.abs(w.cat.x - b.x) < 260 && b.y > TSYT.floor - 60 && this.random() < 0.95) return this.idle(m);

    // У повітрі: тягнемо туди, куди цілились
    if (b.on === -1 && !m.rides) {
      this.airT += 1 / 60;
      const l = this.air;
      const hopping = this.hop > w.time;
      m.joy = { x: l && l.how !== "rope" ? steer(b.x, l.tx) : l ? steer(b.x, l.x) : hopping ? this.side : 0, y: l?.how === "rope" && l.rope >= 0 ? -1 : 0 };
      m.hold = !hopping || this.airT < 0.1 ? true : b.vy > 0;
      return;
    }
    this.airT = 0;
    if (m.rides) {
      m.joy = { x: this.side, y: 0 };
      if (this.random() < 0.05) w.jump(m, true);
      return;
    }
    m.hold = false;

    const goal = this.goal(w, m, plans);
    if (!goal) return this.idle(m);

    // На мотузці — догори, тоді вбік
    if (b.on === -2) {
      const l = this.air?.how === "rope" ? this.air : null;
      const to = l ? w.map.plats[l.to] : null;
      if (!to || !l) {
        m.joy = { x: this.side, y: 0 };
        return;
      }
      if (b.y > to.y - 6) m.joy = { x: 0, y: -1 };
      else {
        m.joy = { x: Math.sign(l.tx - b.x), y: 0 };
        this.air = { ...l, rope: -1, how: "jump" };
      }
      return;
    }
    this.air = null;

    // Застрягли — відступити й спробувати інакше
    if (Math.hypot(b.x - this.last.x, b.y - this.last.y) > 14) {
      this.last = { x: b.x, y: b.y };
      this.stuck = 0;
    } else this.stuck += 1 / 60;
    if (this.stuck > 1.6 && !goal.push) {
      this.stuck = 0;
      this.detour = w.time + 0.45;
      this.side = this.random() < 0.5 ? -1 : 1;
      this.target = null;
      this.planAt = 0;
    }
    if (w.time < this.detour) {
      m.joy = { x: this.side * 0.5, y: 0 };
      return;
    }

    const key = `${goal.on}:${m.carry !== null}:${b.on}`;
    if (w.time > this.planAt || key !== this.planned) {
      this.planAt = w.time + 1.5;
      this.planned = key;
      // Люстра гойдається — з неї просто зіскакуємо
      this.legs = route(w.opts.map, m.carry !== null, b.on, goal.on, b.x) ?? [];
      if (!this.legs.length && b.on !== goal.on) {
        m.joy = { x: this.random() < 0.5 ? 1 : -1, y: 0 };
        this.detour = w.time + 0.3;
        return;
      }
    }
    const leg = this.legs[0];
    if (leg && leg.from === b.on) {
      const slick = w.twist === "soap";
      if (Math.abs(b.x - leg.x) > (slick ? 14 : 9)) return this.walk(w, m, leg.x);
      if (Math.abs(b.vx) > 45) return void (m.joy = { x: slick ? -Math.sign(b.vx) : 0, y: 0 });
      // Гупнути краще під хропіння, але вічно не чекаємо
      this.air = leg;
      this.side = Math.sign(leg.tx - leg.x) || 1;
      if (leg.how === "drop") {
        m.joy = { x: 0, y: 1 };
        m.hold = true;
        return;
      }
      if (leg.how === "rope" && b.y - 26 < w.map.ropes[leg.rope][2]) {
        m.joy = { x: 0, y: -1 };
        return;
      }
      m.joy = { x: leg.how === "rope" ? 0 : steer(b.x, leg.tx), y: leg.how === "rope" ? -1 : 0 };
      w.jump(m, true);
      return;
    }
    if (goal.push) {
      const c = goal.push;
      const from = c.x + TSYT.wheelR + 14;
      if (b.x < c.x) {
        // Перестрибнути голову сиру
        this.side = 1;
        if (c.x - b.x > 100) return this.walk(w, m, c.x - 80);
        this.air = { from: b.on, to: b.on, how: "jump", x: b.x, tx: Math.min(c.x + 110, w.map.plats[b.on].x1 - 12), rope: -1, cost: 0 };
        m.joy = { x: 1, y: 0 };
        return w.jump(m, true);
      }
      if (b.x > from + 12) return this.walk(w, m, from);
      m.joy = { x: this.calm(w) ? -0.62 : -1, y: 0 };
      return;
    }
    if (Math.abs(b.x - goal.x) > (w.twist === "soap" ? 16 : 8)) return this.walk(w, m, goal.x);
    // Стоїмо під сиром, а він вище
    if (goal.y !== undefined && goal.y < b.y - 60) return w.jump(m, true);
    this.idle(m);
  }

  private idle(m: Mouse | undefined) {
    if (!m) return;
    m.joy = { x: 0, y: 0 };
    m.hold = false;
  }

  /** Чи варто зараз тихіше: помічає тишу не одразу */
  private calm(w: TsytWorld) {
    const quiet = w.ear < 0.5;
    if (quiet) this.hush = w.time + 0.12 + (1 - this.skill) * 0.75;
    return w.time > this.hush;
  }

  private walk(w: TsytWorld, m: Mouse, x: number) {
    const b = m.b;
    const dir = Math.sign(x - b.x) || 1;
    this.side = dir;
    let k = this.calm(w) ? 0.52 : 1;
    if (Math.abs(x - b.x) < 45) k = Math.min(k, 0.45);
    const ahead = (q: number) => (q - b.x) * dir;
    const p = w.map.plats[b.on];
    const room = dir > 0 ? p.x1 - b.x : b.x - p.x0;
    const bars = [...w.traps.filter((t) => !t.sprung && t.on === b.on).map((t) => t.x), ...w.things.bells.filter((q) => q[0] === b.on).map((q) => q[1]), ...w.pans.filter((q) => q.on === b.on).map((q) => q.x)];
    for (const q of bars) {
      const d = ahead(q);
      if (d < 12 || d > 74 || Math.abs(x - b.x) < d - 20) continue;
      // Не завжди помічає; біля краю стрибати нікуди
      if (this.random() > 0.05 + this.skill * 0.12 && d > 44) continue;
      if (room > d + 60 && this.random() < 0.6 + this.skill * 0.38) {
        this.hop = w.time + 1.2;
        this.air = null;
        m.joy = { x: dir, y: 0 };
        return w.jump(m, true);
      }
      k = Math.min(k, 0.45);
    }
    for (const [on, a, c] of w.things.creaks) if (on === b.on && b.x > a - 30 && b.x < c + 30 && this.random() < this.skill) k = Math.min(k, 0.52);
    const wheel = w.cheese.find((c) => c.kind === 1 && c.on === b.on && ahead(c.x) > 0 && ahead(c.x) < 80);
    if (wheel && Math.abs(x - b.x) > 60) {
      this.air = { from: b.on, to: b.on, how: "jump", x: b.x, tx: wheel.x + dir * 110, rope: -1, cost: 0 };
      m.joy = { x: dir, y: 0 };
      return w.jump(m, true);
    }
    // На натертій підлозі гальмує заздалегідь: цілить туди, куди доїде
    if (w.twist === "soap") {
      const e = x - (b.x + b.vx / SLICK);
      m.joy = { x: Math.max(-1, Math.min(1, e / 30)) * (e * dir > 0 ? k : 1), y: 0 };
      return;
    }
    m.joy = { x: dir * k, y: 0 };
  }

  private goal(w: TsytWorld, m: Mouse, plans: Plans): Goal | null {
    if (m.carry !== null) {
      this.target = null;
      return { on: 0, x: 40 };
    }
    const t = w.trouble;
    if (t && plans.helper === m.id) {
      if (t.kind === "fly") return { on: 2, x: 966 };
      if (t.kind === "alarm") return { on: t.on, x: t.x };
      const o = w.get(t.who!);
      if (o && o.b.on >= 0) return { on: o.b.on, x: o.b.x };
    }
    const pick = (c: Cheese): Goal => (c.kind === 1 ? { on: c.on, x: c.x + 60, push: c } : { on: c.on, x: c.x });
    const ok = (c: Cheese) => !c.held && c.on >= 0 && !w.map.plats[c.on].swing && c.kind !== 3;
    let c = w.cheese.find((q) => q.n === this.target && ok(q));
    if (!c) {
      const cost = (q: Cheese) => {
        if (q.kind === 1 && plans.wheel >= Math.min(3, Math.ceil(w.mice.length / 2))) return Infinity;
        if (q.kind !== 1 && plans.cheese.has(q.n)) return Infinity;
        const r = route(w.opts.map, false, Math.max(0, m.b.on), q.on, m.b.x);
        if (!r) return Infinity;
        const d = r.reduce((s, l) => s + l.cost, 0) + Math.abs((r.length ? r[r.length - 1].tx : m.b.x) - q.x) / 200;
        return (d + (q.kind === 1 ? 2 : q.x / 400) + this.random() * 3) / (q.kind === 1 ? (plans.wheel ? 3 : 1.6) : q.kind === 2 ? 1.7 : 1);
      };
      const best = w.cheese.filter(ok).map((q) => ({ q, v: cost(q) })).filter((q) => q.v < Infinity).sort((a, z) => a.v - z.v)[0];
      c = best?.q;
      this.target = c?.n ?? null;
    }
    if (!c) return null;
    if (c.kind === 1) plans.wheel++;
    else plans.cheese.add(c.n);
    return pick(c);
  }
}
