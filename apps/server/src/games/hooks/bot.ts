import { HOOKS } from "@vechirka/shared";
import type { Job, Level } from "./levels.ts";
import type { Hand, HooksWorld } from "./world.ts";

/**
 * Бот-рука: бере найпотрібнішу річ із підказок замовлення й веде, куди треба.
 * Працює через ті самі джойстик і хват, що й телефон, — жодної магії.
 */
export class HookBot {
  private job: Job["thing"] | null = null;
  private jobAt: [number, number] | undefined;
  private thinkAt = 0;
  private jobs: Job[] = [];
  private restUntil = 0;
  /** Скільки вже тягнеться до речі — недосяжне кидаємо */
  private triedAt = 0;
  private aim: [number, number] = [0, 0];
  private stuck = { x: 0, y: 0, at: 0 };
  /** Головоломка: скільки ботів ділять роботу на всіх (0 — працюємо без перерв) */
  private lazy = 0;

  constructor(
    readonly id: string,
    private random: () => number,
    /** Жвавість: 1 — як навіжений, 0.5 — щоб людям теж лишилась робота */
    private pace = 0.5,
  ) {}

  reset(lazy = 0) {
    this.job = null;
    this.jobs = [];
    this.lazy = lazy;
    this.thinkAt = 0;
    this.restUntil = this.nap(12);
  }

  /** Перепочинок: думають люди, бот докладає по речі зрідка */
  private nap(base: number) {
    return this.lazy ? base + this.lazy * (4 + this.random() * 5) : 0;
  }

  update(w: HooksWorld, level: Level, others: HookBot[]) {
    const h = w.hands.find((x) => x.id === this.id);
    if (!h) return;
    const now = w.time;
    if (now >= this.thinkAt) {
      this.thinkAt = now + 0.12;
      this.jobs = level.jobs();
      this.choose(w, h, others);
    }
    const job = this.jobs.find((j) => j.thing === this.job && (!this.jobAt || !j.at || (j.at[0] === this.jobAt[0] && j.at[1] === this.jobAt[1]))) ?? this.jobs.find((j) => j.thing === this.job);
    if (!job || job.thing.gone) {
      h.want = false;
      this.job = null;
      this.goto(w, h, 5 + ((this.id.length * 7 + w.hands.indexOf(h) * 5) % 22), this.lazy ? 16.6 : 13, 0.4);
      return;
    }
    if (h.on) {
      // Кнопка чи важіль: тримаємо, скільки просять
      h.jx = h.jy = 0;
      h.want = h.on === job.thing && job.to(h) === "wait";
      if (!h.want) {
        this.restUntil = now + 0.3 / this.pace + this.nap(4);
        if (this.lazy) this.job = null;
      }
      return;
    }
    if (h.thing === job.thing) {
      const to = job.to(h);
      if (to === "drop") {
        h.want = false;
        this.restUntil = now + 0.35 / this.pace + this.nap(4);
        if (this.lazy) this.job = null;
        h.jx = h.jy = 0;
        return;
      }
      h.want = true;
      // Застрягло — відпускаємо й пробуємо інакше
      const at = h.thing.body.getPosition();
      if (to === "wait" || h.strain < 0.7 || Math.hypot(at.x - this.stuck.x, at.y - this.stuck.y) > 0.5) this.stuck = { x: at.x, y: at.y, at: now };
      else if (now - this.stuck.at > 3.5 && job.hands < 8) {
        h.want = false;
        this.job = null;
        this.restUntil = now + 0.6;
        return;
      }
      if (to === "wait") {
        h.jx = h.jy = 0;
        return;
      }
      this.goto(w, h, to[0], to[1], 1);
      return;
    }
    if (h.thing) {
      // Схопилось не те — відпускаємо й заходимо з іншого боку
      h.want = false;
      this.restUntil = now + 0.25;
      this.aim = this.pickAim(job);
      return;
    }
    // Йдемо до речі
    const p = job.thing.body.getWorldPoint({ x: this.aim[0], y: this.aim[1] });
    const d = this.goto(w, h, p.x, p.y, 1);
    h.want = d < 0.55 && now >= this.restUntil;
    if (now - this.triedAt > 5) {
      this.job = null;
      this.restUntil = now + 0.4;
    }
  }

  private choose(w: HooksWorld, h: Hand, others: HookBot[]) {
    const mine = h.thing && this.jobs.find((j) => j.thing === h.thing);
    if (mine) {
      // Зайві руки на речі, якій вистачає однієї, — відпускаємо
      const extra = w.holders(mine.thing).indexOf(h) >= Math.max(mine.hands, mine.at ? this.jobs.filter((j) => j.thing === mine.thing).length : 1);
      const at = mine.at;
      const clumsy = at && mine.hands < 3 && h.since < 0.3 && Math.min(...this.jobs.flatMap((j) => (j.thing === mine.thing && j.at ? [Math.hypot(j.at[0] - h.local.x, j.at[1] - h.local.y)] : []))) > 0.9;
      if (!extra && !clumsy) {
        this.job = h.thing;
        return;
      }
      this.job = null;
      h.want = false;
      this.restUntil = w.time + 0.5;
    }
    if (this.job && this.jobs.some((j) => j.thing === this.job)) return;
    this.job = null;
    // Комусь бракує рук — тут допомагаємо одразу, навіть коли відпочиваємо
    const help = (j: Job) => w.held(j.thing) && w.holders(j.thing).length < w.need(j.thing);
    const rest = w.time < this.restUntil;
    if (rest && !(this.lazy && this.jobs.some(help))) return;
    let best: Job | null = null;
    let bs = Infinity;
    for (const [i, j] of this.jobs.entries()) {
      if (rest && !help(j)) continue;
      const same = (b: HookBot) => b !== this && b.job === j.thing && (j.hands > 1 || !j.at || !b.jobAt || (b.jobAt[0] === j.at[0] && b.jobAt[1] === j.at[1]));
      const busy = others.filter(same).length;
      if (busy >= j.hands) continue;
      const p = j.thing.body.getPosition();
      const short = busy > 0 && busy < w.need(j.thing) ? -6 : 0;
      // Зв'язаний шнурком не тягне напарника на інший край
      const pal = w.partner(h);
      const s = Math.hypot(p.x - h.x, p.y - h.y) * 0.5 + (pal ? Math.hypot(p.x - pal.x, p.y - pal.y) * 0.8 : 0) + i * 1.1 + busy * 1.5 + short;
      if (s < bs) [bs, best] = [s, j];
    }
    if (!best) return;
    this.job = best.thing;
    this.jobAt = best.at;
    this.triedAt = this.stuck.at = w.time;
    this.aim = this.pickAim(best);
  }

  /** Трохи різні місця хвату, щоб руки не злипались */
  private pickAim(job: Job): [number, number] {
    const spread = job.at ? 0.12 : 0.2;
    if (job.grips) return job.grips[Math.floor(this.random() * job.grips.length)];
    const s = job.thing.shapes[Math.floor(this.random() * job.thing.shapes.length)];
    const c = job.at ?? ("c" in s ? [s.c[0], s.c[1]] : [avg(s.p, 0), avg(s.p, 1)]);
    return [c[0] + (this.random() - 0.5) * spread, c[1] + (this.random() - 0.5) * spread];
  }

  private goto(w: HooksWorld, h: Hand, x: number, y: number, power: number) {
    const dx = Math.max(0.4, Math.min(HOOKS.w - 0.4, x)) - h.x;
    const dy = Math.max(0.7, Math.min(HOOKS.h - 0.7, y)) - h.y;
    const d = Math.hypot(dx, dy);
    const v = Math.min(1, d / 1.4) * power * this.pace;
    h.jx = d > 0.02 ? (dx / d) * v * (w.twist === "mirror" ? -1 : 1) : 0;
    h.jy = d > 0.02 ? (dy / d) * v : 0;
    return d;
  }
}

const avg = (p: [number, number][], k: 0 | 1) => p.reduce((n, q) => n + q[k], 0) / p.length;
