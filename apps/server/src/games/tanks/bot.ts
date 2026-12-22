import { TANKS } from "@vechirka/shared";
import type { Arena, Tank } from "./arena.ts";

const C = TANKS.cell;
/** Як часто бот «думає» (шукає постріл і маршрут), мс */
const THINK = [180, 320] as const;

const norm = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/**
 * Бот-танк. Уміє:
 * - шукати постріл, що влучить у суперника, зокрема через рикошети (уявні постріли arena.trace);
 * - їхати лабіринтом до найближчого суперника (пошук шляху по клітинках);
 * - іноді ухилятися від снарядів, що летять на нього;
 * - іноді нервово стріляти навмання — і ловити власні рикошети (так смішніше).
 */
export class TankBot {
  private thinkAt = 0;
  /** Кут, у який цілимось, і коли можна стріляти (затримка реакції) */
  private aim: { a: number; fireAt: number } | null = null;
  private dodge: { x: number; y: number; until: number } | null = null;
  private wander: { x: number; y: number; until: number } | null = null;
  private goal: { x: number; y: number } | null = null;
  private stuck = { x: 0, y: 0, at: 0 };

  constructor(
    readonly id: string,
    private random: () => number,
    /** 0…1: точність і реакція */
    private skill = 0.7,
  ) {}

  /** Новий раунд — забуваємо все */
  reset() {
    this.thinkAt = 0;
    this.aim = this.dodge = this.wander = this.goal = null;
    this.stuck = { x: 0, y: 0, at: 0 };
  }

  /** Один крок: виставляє джойстик танка; true — час стріляти */
  update(arena: Arena, now: number): boolean {
    const t = arena.tanks.get(this.id);
    if (!t || !t.alive) return false;
    if (now >= this.thinkAt) this.think(arena, t, now);

    if (this.dodge && now < this.dodge.until) {
      t.joy = { x: this.dodge.x, y: this.dodge.y };
      return false;
    }
    this.dodge = null;

    if (this.aim) {
      const diff = norm(this.aim.a - t.a);
      if (Math.abs(diff) > 0.05) {
        // Розвертаємось майже на місці
        t.joy = { x: Math.cos(this.aim.a) * 0.2, y: Math.sin(this.aim.a) * 0.2 };
        return false;
      }
      t.joy = { x: 0, y: 0 };
      if (now < this.aim.fireAt || t.cooldown > 0) return false;
      this.aim = null;
      this.thinkAt = now + 250 + this.random() * 250;
      return true;
    }

    if (this.wander && now < this.wander.until) {
      t.joy = { x: this.wander.x, y: this.wander.y };
      return false;
    }
    this.wander = null;

    if (this.goal) {
      const dx = this.goal.x - t.x;
      const dy = this.goal.y - t.y;
      const d = Math.hypot(dx, dy);
      t.joy = d < 4 ? { x: 0, y: 0 } : { x: dx / d, y: dy / d };
      // Застрягли (впираємось у кут) — трохи поїздимо навмання
      if (now - this.stuck.at > 900) {
        if (Math.hypot(t.x - this.stuck.x, t.y - this.stuck.y) < 6 && d > 10) {
          const a = this.random() * Math.PI * 2;
          this.wander = { x: Math.cos(a), y: Math.sin(a), until: now + 450 };
        }
        this.stuck = { x: t.x, y: t.y, at: now };
      }
    } else t.joy = { x: 0, y: 0 };
    return false;
  }

  /** Бот-гравець без танка веде дрон до найближчого суперника; true — час скидати */
  fly(arena: Arena): boolean {
    const t = arena.tanks.get(this.id);
    if (!t?.drone) return false;
    const { x, y } = t.drone;
    const near = [...arena.tanks.values()].filter((o) => o.alive).sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y))[0];
    if (!near) return false;
    const d = Math.hypot(near.x - x, near.y - y);
    t.joy = d < 8 ? { x: 0, y: 0 } : { x: (near.x - x) / d, y: (near.y - y) / d };
    return d < 25;
  }

  private think(arena: Arena, t: Tank, now: number) {
    this.thinkAt = now + THINK[0] + this.random() * (THINK[1] - THINK[0]);
    const enemies = [...arena.tanks.values()].filter((o) => o.alive && o.id !== this.id);
    if (!enemies.length) {
      this.aim = null;
      this.goal = null;
      return;
    }

    // 1. Ухиляємось від снаряда, що летить на нас
    if (!this.dodge && this.random() < 0.35 + this.skill * 0.4) {
      for (const b of arena.bullets) {
        const rx = t.x - b.x;
        const ry = t.y - b.y;
        const v = Math.hypot(b.vx, b.vy);
        const along = (rx * b.vx + ry * b.vy) / v;
        if (along < 0 || along > 130) continue;
        const across = (rx * b.vy - ry * b.vx) / v;
        if (Math.abs(across) > TANKS.tankR + b.r + 8) continue;
        if (b.owner === this.id && !b.armed) continue;
        const side = across >= 0 ? 1 : -1;
        this.dodge = { x: (b.vy / v) * side, y: (-b.vx / v) * side, until: now + 350 };
        this.aim = null;
        return;
      }
    }

    // Міну лишаємо, щойно хтось поруч
    if (t.power === "mine" && !this.aim && enemies.some((o) => Math.hypot(o.x - t.x, o.y - t.y) < C * 2)) {
      this.aim = { a: t.a, fireAt: now };
      return;
    }

    // 2. Шукаємо постріл
    const canShoot = arena.ammo(this.id) > 0 || (t.power !== null && t.power !== "mine");
    if (canShoot && !this.aim) {
      // Нервовий постріл навмання — рідко, але саме з них найсмішніші самострели
      if (this.random() < 0.04 * (1.3 - this.skill)) {
        this.aim = { a: t.a, fireAt: now };
        return;
      }
      const tries: number[] = enemies.map((o) => Math.atan2(o.y - t.y, o.x - t.x));
      const N = 20;
      const base = this.random() * ((Math.PI * 2) / N);
      for (let i = 0; i < N; i++) tries.push(base + (i * Math.PI * 2) / N);
      let best: number | null = null;
      for (const a of tries) {
        const hit = arena.trace(this.id, a);
        if (!hit || hit === this.id) continue;
        if (best === null || Math.abs(norm(a - t.a)) < Math.abs(norm(best - t.a))) best = a;
      }
      if (best !== null) {
        const err = (this.random() - 0.5) * 0.12 * (1 - this.skill);
        this.aim = { a: best + err, fireAt: now + 120 + this.random() * 380 * (1.2 - this.skill) };
        return;
      }
    }

    // 3. Їдемо до найближчого суперника (або ящика, якщо він ближче)
    this.goal = this.route(arena, t, enemies);
  }

  /** Наступна точка маршруту: центр сусідньої клітинки на найкоротшому шляху */
  private route(arena: Arena, t: Tank, enemies: Tank[]): { x: number; y: number } | null {
    const cols = Math.round(arena.w / C);
    const rows = Math.round(arena.h / C);
    const cell = (x: number, y: number) => [Math.max(0, Math.min(cols - 1, Math.floor(x / C))), Math.max(0, Math.min(rows - 1, Math.floor(y / C)))];
    const [sc, sr] = cell(t.x, t.y);
    const targets = new Set<string>();
    for (const o of enemies) targets.add(cell(o.x, o.y).join());
    for (const c of arena.crates) targets.add(cell(c.x, c.y).join());
    // Пошук у ширину
    const prev = new Map<string, string | null>([[`${sc},${sr}`, null]]);
    const q: [number, number][] = [[sc, sr]];
    let found: string | null = null;
    while (q.length) {
      const [c, r] = q.shift()!;
      const key = `${c},${r}`;
      if (targets.has(key) && key !== `${sc},${sr}`) {
        found = key;
        break;
      }
      for (const [x, y] of [
        [c + 1, r],
        [c - 1, r],
        [c, r + 1],
        [c, r - 1],
      ]) {
        if (x < 0 || y < 0 || x >= cols || y >= rows || prev.has(`${x},${y}`) || !arena.passable(c, r, x, y)) continue;
        prev.set(`${x},${y}`, key);
        q.push([x, y]);
      }
    }
    if (!found) {
      // Суперник у тій самій клітинці — просто до нього
      const o = enemies[0];
      return { x: o.x, y: o.y };
    }
    let step = found;
    while (prev.get(step) && prev.get(step) !== `${sc},${sr}`) step = prev.get(step)!;
    const [c, r] = step.split(",").map(Number);
    return { x: (c + 0.5) * C, y: (r + 0.5) * C };
  }
}
