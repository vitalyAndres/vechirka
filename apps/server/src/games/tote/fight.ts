import { TT, TT_BOTS, TT_FLAG, TT_HIT, TT_ITEM_LIST, TT_TASTY, type TtArena, type TtBotId, type TtFrame, type TtHit, type TtItem } from "@vechirka/shared";

/** Крок бою: 30 на секунду. Той самий для екрана й для коефіцієнтів, інакше вони брехали б */
export const FIGHT_STEP = 1 / 30;
/** Відтоді всі б'ють дедалі дужче, а в кінці перемагає цілий */
const HEAT = 26;
/** Загальна сила ударів: від неї залежить, скільки триває бій */
const POWER = 0.27;
/** Поправка на бійця. Підібрано прогоном тисяч боїв: фаворити й аутсайдери є, безнадійних немає */
export const MIGHT: Record<TtBotId, number> = { pan: 1.4, saw: 1.47, flip: 0.87, match: 0.52, pea: 0.8, top: 1.38, ram: 0.55, plug: 1.5, cactus: 1.08, roach: 1.14 };
export const FIGHT_LIMIT = 44;

export interface Fighter {
  i: number;
  bot: TtBotId;
  x: number;
  y: number;
  vx: number;
  vy: number;
  z: number;
  vz: number;
  /** Кут, куди б'є */
  dir: number;
  face: 1 | -1;
  hp: number;
  max: number;
  /** До якого часу діє кожен стан */
  stun: number;
  burn: number;
  burnBy: number;
  rage: number;
  bribed: number;
  slip: number;
  held: number;
  dash: number;
  cd: number;
  /** Коли почався останній замах: для екрана */
  swing: number;
  target: number;
  think: number;
  /** Хто востаннє зачепив і коли: щоб знати, чия заслуга */
  by: number;
  byAt: number;
  nail: number;
  /** Форма дня: наскільки дужче чи слабше б'є саме сьогодні. Цього не знає ніхто */
  form: number;
  /** Повернеться на підлогу в іншому місці */
  away: boolean;
  out: number | null;
}
interface Item {
  id: number;
  kind: TtItem;
  x: number;
  y: number;
  born: number;
  /** Хто кинув; −1 — ніхто */
  seat: number;
  until: number;
  hp: number;
}
interface Pea {
  x: number;
  y: number;
  vx: number;
  vy: number;
  from: number;
  until: number;
}
export type FightNews =
  | { kind: "out"; who: number; by: number; pit: boolean }
  | { kind: "item"; item: TtItem; seat: number; who: number; damage: number }
  | { kind: "press"; who: number }
  | { kind: "toss"; who: number; by: number };

const LAST: Record<TtItem, number> = { can: 9, magnet: 3.2, wrench: 14, oil: 9, energy: 14, dummy: 7, bribe: 14 };
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

export class Fight {
  time = 0;
  fighters: Fighter[];
  items: Item[] = [];
  private peas: Pea[] = [];
  private events: TtHit[] = [];
  private news: FightNews[] = [];
  private nextId = 1;
  private press: { x: number; y: number; at: number } | null = null;
  private nextPress = 4;
  done = false;

  constructor(
    bots: { bot: TtBotId; health: number }[],
    readonly arena: TtArena,
    private rnd: () => number,
    /** Прогін для коефіцієнтів: без подій */
    private quiet = false,
  ) {
    const spots = [[190, 150], [1010, 490], [1010, 150], [190, 490]];
    this.fighters = bots.map(({ bot, health }, i) => {
      const s = TT_BOTS[bot];
      const [x, y] = spots[i];
      return { i, bot, x, y, vx: 0, vy: 0, z: 0, vz: 0, dir: x < 600 ? 0 : Math.PI, face: x < 600 ? 1 : -1, hp: s.hp * health, max: s.hp, stun: 0, burn: 0, burnBy: -1, rage: 0, bribed: 0, slip: 0, held: 0, dash: 0, cd: 0.8 + rnd() * 0.8, swing: -9, target: -1, think: 0, by: -1, byAt: -9, nail: 0, form: 0.68 + rnd() * 0.7, away: false, out: null };
    });
  }

  private emit(type: number, x: number, y: number, who = -1, value = 0) {
    if (!this.quiet && this.events.length < 50) this.events.push([type, Math.round(x), Math.round(y), who, Math.round(value)]);
  }
  readNews() {
    return this.news.splice(0);
  }
  get alive() {
    return this.fighters.filter((f) => f.out === null);
  }
  /** Місця: хто вилетів пізніше, той вище */
  places(): number[] {
    const order = [...this.fighters].sort((a, b) => (b.out ?? 1e9) - (a.out ?? 1e9) || b.hp / b.max - a.hp / a.max);
    return this.fighters.map((f) => order.indexOf(f) + 1);
  }

  toss(kind: TtItem, x: number, y: number, seat: number) {
    this.items.push({ id: this.nextId++, kind, x: clamp(x, 40, TT.w - 40), y: clamp(y, 40, TT.h - 40), born: this.time, seat, until: this.time + TT.fall + LAST[kind], hp: 45 });
  }

  /** Дзьоб підняв бійця й кинув деінде */
  snatch(i: number, sec: number) {
    const f = this.fighters[i];
    f.held = this.time + sec;
    f.vx = f.vy = 0;
    f.away = true;
  }

  step() {
    if (this.done) return;
    const dt = FIGHT_STEP;
    this.time += dt;
    for (const f of this.fighters) if (f.out === null) this.drive(f, dt);
    this.bump();
    this.flyPeas(dt);
    this.runItems(dt);
    if (this.arena === "press") this.runPress();
    for (const f of this.fighters) {
      if (f.out !== null) continue;
      if (f.burn > this.time) this.hurt(f, 3 * dt, f.burnBy);
      if (this.arena === "pit" && f.z <= 0 && f.held < this.time) {
        const p = TT.pit;
        if (((f.x - p.x) / (p.rx - 12)) ** 2 + ((f.y - p.y) / (p.ry - 12)) ** 2 < 1) {
          this.emit(TT_HIT.fall, f.x, f.y, f.i);
          this.kill(f, true);
        }
      }
    }
    if (this.time > FIGHT_LIMIT && this.alive.length > 1) {
      const weakest = [...this.alive].sort((a, b) => a.hp / a.max - b.hp / b.max)[0];
      this.kill(weakest, false);
    }
    if (this.alive.length <= 1) this.done = true;
  }

  // ---------- Розум і рух ----------

  private drive(f: Fighter, dt: number) {
    const s = TT_BOTS[f.bot];
    f.cd -= dt;
    // Політ після підкидання
    if (f.z > 0 || f.vz > 0) {
      f.vz -= 900 * dt;
      f.z = Math.max(0, f.z + f.vz * dt);
      if (f.z === 0) {
        f.vz = 0;
        this.emit(TT_HIT.bang, f.x, f.y, f.i, 4);
        this.hurt(f, 4 * this.heat, f.by);
      }
    }
    if (f.held > this.time) return;
    if (f.away) {
      f.away = false;
      f.x = this.rnd() < 0.5 ? 130 : TT.w - 130;
      f.y = 100 + this.rnd() * (TT.h - 200);
      f.z = 150;
    }
    const frozen = f.stun > this.time || f.z > 0;
    let ax = 0;
    let ay = 0;
    const speed = s.speed * (f.rage > this.time ? 1.6 : 1);
    if (!frozen) {
      if ((f.think -= dt) <= 0) this.choose(f);
      const goal = this.goal(f);
      if (goal) {
        const dx = goal.x - f.x;
        const dy = goal.y - f.y;
        const d = Math.hypot(dx, dy) || 1;
        f.dir = Math.atan2(dy, dx);
        if (Math.abs(dx) > 14) f.face = dx > 0 ? 1 : -1;
        const keep = goal.keep;
        const way = d < keep - 30 ? -0.8 : d > keep ? 1 : 0;
        ax = (dx / d) * way;
        ay = (dy / d) * way;
        // Кружляють, а не стоять стовпом
        const side = f.i % 2 ? 1 : -1;
        ax += (-dy / d) * 0.28 * side;
        ay += (dx / d) * 0.28 * side;
        // Публіка любить, коли б'ються посередині
        ax += ((TT.w / 2 - f.x) / 600) * 0.55;
        ay += ((TT.h / 2 - f.y) / 320) * 0.45;
      }
      if (this.arena === "pit") {
        const px = f.x - TT.pit.x;
        const py = (f.y - TT.pit.y) * 1.35;
        const pd = Math.hypot(px, py) || 1;
        if (pd < 215) {
          const k = (215 - pd) / 60;
          ax += (px / pd) * k * 1.3 - (py / pd) * 0.5;
          ay += (py / pd) * k * 1.3 + (px / pd) * 0.5;
        }
      }
    }
    const slip = f.slip > this.time;
    const grip = slip ? 0.7 : f.dash > this.time ? 0.4 : frozen ? 3 : 5;
    const len = Math.max(1, Math.hypot(ax, ay));
    if (f.dash <= this.time) {
      f.vx += ((ax / len) * speed - f.vx) * Math.min(1, grip * dt);
      f.vy += ((ay / len) * speed - f.vy) * Math.min(1, grip * dt);
    }
    if (this.arena === "wheel") {
      const wx = f.x - TT.wheel.x;
      const wy = f.y - TT.wheel.y;
      if (Math.hypot(wx, wy) < TT.wheel.r && f.z <= 0) {
        f.x += (-wy * 0.95 + wx * 0.3) * dt;
        f.y += (wx * 0.95 + wy * 0.3) * dt;
      }
    }
    f.x += f.vx * dt;
    f.y += f.vy * dt;
    this.walls(f);
    if (!frozen && f.bribed <= this.time) this.attack(f, dt);
  }

  private walls(f: Fighter) {
    const r = TT_BOTS[f.bot].r;
    let hit = 0;
    if (f.x < r || f.x > TT.w - r) {
      hit = Math.abs(f.vx);
      f.x = clamp(f.x, r, TT.w - r);
      f.vx *= -0.5;
    }
    if (f.y < r || f.y > TT.h - r) {
      hit = Math.max(hit, Math.abs(f.vy));
      f.y = clamp(f.y, r, TT.h - r);
      f.vy *= -0.5;
    }
    if (hit > 90 && this.arena === "nails" && f.nail < this.time) {
      f.nail = this.time + 0.7;
      this.emit(TT_HIT.nails, f.x, f.y, f.i, 6);
      this.hurt(f, 6 * this.heat, f.by);
    }
    if (hit > 330) {
      f.dash = 0;
      f.stun = Math.max(f.stun, this.time + 0.35);
      this.emit(TT_HIT.clang, f.x, f.y, f.i);
    }
  }

  private choose(f: Fighter) {
    f.think = 0.5 + this.rnd() * 0.5;
    let best = Infinity;
    f.target = -1;
    for (const q of this.fighters) {
      if (q === f || q.out !== null) continue;
      const v = Math.hypot(q.x - f.x, q.y - f.y) + (q.hp / q.max) * 170 + this.rnd() * 260;
      if (v < best) {
        best = v;
        f.target = q.i;
      }
    }
  }

  private landed(it: Item) {
    return this.time - it.born >= TT.fall;
  }

  private goal(f: Fighter): { x: number; y: number; keep: number } | null {
    for (const it of this.items) {
      if (!this.landed(it)) continue;
      const d = Math.hypot(it.x - f.x, it.y - f.y);
      if (it.kind === "dummy" && d < 520) return { x: it.x, y: it.y, keep: f.bot === "pea" ? 230 : 58 };
      if (TT_TASTY.includes(it.kind) && d < 380 && !(it.kind === "wrench" && f.hp > f.max * 0.95)) return { x: it.x, y: it.y, keep: 0 };
    }
    const q = this.fighters[f.target];
    if (!q || q.out !== null) return null;
    const reach = TT_BOTS[f.bot].r + TT_BOTS[q.bot].r;
    if (f.bribed > this.time) return { x: q.x, y: q.y, keep: 520 };
    return { x: q.x, y: q.y, keep: f.bot === "pea" ? 300 : f.bot === "match" ? 120 : f.bot === "ram" ? (f.cd > 0.5 ? 260 : 60) : reach - 6 };
  }

  // ---------- Зброя ----------

  private get heat() {
    return 1 + Math.max(0, this.time - HEAT) / 9;
  }

  private near(f: Fighter, range: number): Fighter | null {
    let best: Fighter | null = null;
    let bd = range;
    for (const q of this.fighters) {
      if (q === f || q.out !== null || q.held > this.time) continue;
      const d = Math.hypot(q.x - f.x, q.y - f.y) - TT_BOTS[q.bot].r - TT_BOTS[f.bot].r;
      if (d < bd) {
        bd = d;
        best = q;
      }
    }
    return best;
  }

  private push(q: Fighter, from: { x: number; y: number }, power: number) {
    const d = Math.hypot(q.x - from.x, q.y - from.y) || 1;
    const m = TT_BOTS[q.bot].mass;
    q.vx += ((q.x - from.x) / d) * (power / m);
    q.vy += ((q.y - from.y) / d) * (power / m);
  }

  private attack(f: Fighter, dt: number) {
    const k = POWER * MIGHT[f.bot] * f.form * this.heat * (f.rage > this.time ? 1.5 : 1);
    const T = TT_HIT;
    // Опудало теж приймає удари
    const dummy = this.items.find((it) => it.kind === "dummy" && this.landed(it) && Math.hypot(it.x - f.x, it.y - f.y) < 105);
    if (dummy && f.bot !== "pea") {
      if (f.cd <= 0) {
        f.cd = 0.7;
        f.swing = this.time;
        dummy.hp -= 14;
        this.emit(T.decoy, dummy.x, dummy.y, f.i);
      }
      return;
    }
    const hit = (q: Fighter, dmg: number, type: number, knock = 0, stun = 0) => {
      if (q.bot === "roach" && this.rnd() < 0.3) {
        this.emit(T.dodge, q.x, q.y, q.i);
        return false;
      }
      this.emit(type, q.x, q.y, q.i, dmg * k);
      if (knock) this.push(q, f, knock);
      if (stun) q.stun = Math.max(q.stun, this.time + stun);
      this.hurt(q, dmg * k, f.i);
      // Кактус колеться у відповідь
      if (q.bot === "cactus" && f.bot !== "pea" && f.bot !== "match" && f.out === null) this.hurt(f, dmg * k * 0.3, q.i);
      return true;
    };
    switch (f.bot) {
      case "saw": {
        const q = this.near(f, 20);
        if (!q) return;
        f.swing = this.time;
        if (f.cd <= 0) {
          f.cd = 0.3;
          hit(q, 6.6, T.cut, 40);
        }
        return;
      }
      case "pan": {
        const q = f.cd <= 0 ? this.near(f, 34) : null;
        if (!q) return;
        f.cd = 1.7;
        f.swing = this.time;
        hit(q, 21, T.bang, 240, 0.65);
        return;
      }
      case "flip": {
        const q = f.cd <= 0 ? this.near(f, 24) : null;
        if (!q) return;
        f.cd = 1.8;
        f.swing = this.time;
        if (hit(q, 14, T.toss, 480) && q.z === 0) {
          q.vz = 430 / Math.sqrt(TT_BOTS[q.bot].mass);
          q.z = 1;
          this.news.push({ kind: "toss", who: q.i, by: f.i });
        }
        return;
      }
      case "match": {
        const q = this.near(f, 135);
        if (!q) return;
        f.swing = this.time;
        if (f.cd <= 0) {
          f.cd = 0.28;
          if (hit(q, 4.6, T.burn)) {
            q.burn = this.time + 1.8;
            q.burnBy = f.i;
          }
        }
        return;
      }
      case "pea": {
        const q = this.fighters[f.target];
        const at = this.items.find((it) => it.kind === "dummy" && this.landed(it)) ?? (q?.out === null ? q : null);
        if (f.cd > 0 || !at || Math.hypot(at.x - f.x, at.y - f.y) > 520) return;
        f.cd = 0.42;
        f.swing = this.time;
        const a = Math.atan2(at.y - f.y, at.x - f.x) + (this.rnd() - 0.5) * 0.22;
        this.peas.push({ x: f.x + Math.cos(a) * 40, y: f.y + Math.sin(a) * 40, vx: Math.cos(a) * 640, vy: Math.sin(a) * 640, from: f.i, until: this.time + 1.1 });
        this.emit(T.swing, f.x, f.y, f.i);
        return;
      }
      case "top": {
        const q = f.cd <= 0 ? this.near(f, 14) : null;
        if (!q) return;
        f.cd = 0.85;
        f.swing = this.time;
        hit(q, 15, T.spin, 420);
        this.push(f, q, 260);
        return;
      }
      case "ram": {
        if (f.dash > this.time) {
          const q = this.near(f, 12);
          if (!q) return;
          f.dash = 0;
          f.vx *= 0.2;
          f.vy *= 0.2;
          hit(q, 22, T.ram, 560, 0.4);
          return;
        }
        const q = this.fighters[f.target];
        if (f.cd > 0 || !q || q.out !== null) return;
        const d = Math.hypot(q.x - f.x, q.y - f.y);
        if (d > 420) return;
        f.cd = 2.3;
        f.dash = this.time + 0.62;
        f.swing = this.time;
        f.vx = ((q.x - f.x) / d) * 720;
        f.vy = ((q.y - f.y) / d) * 720;
        this.emit(T.swing, f.x, f.y, f.i);
        return;
      }
      case "plug": {
        if (f.cd > 0 || !this.near(f, 60)) return;
        f.cd = 1.5;
        f.swing = this.time;
        this.emit(T.zap, f.x, f.y, f.i, 150);
        for (const q of this.fighters) if (q !== f && q.out === null && Math.hypot(q.x - f.x, q.y - f.y) < 165) hit(q, 19, T.zap, 60, 0.4);
        return;
      }
      case "cactus": {
        const q = f.cd <= 0 ? this.near(f, 18) : null;
        if (!q) return;
        f.cd = 0.95;
        f.swing = this.time;
        hit(q, 9, T.prick, 160);
        return;
      }
      case "roach": {
        const q = f.cd <= 0 ? this.near(f, 16) : null;
        if (!q) return;
        f.cd = 0.42;
        f.swing = this.time;
        hit(q, 7.6, T.bite, 30);
      }
    }
    void dt;
  }

  private hurt(f: Fighter, dmg: number, by: number) {
    if (f.out !== null) return;
    f.hp -= dmg;
    if (by >= 0 && by !== f.i) {
      f.by = by;
      f.byAt = this.time;
    }
    if (f.hp <= 0) this.kill(f, false);
  }

  private kill(f: Fighter, pit: boolean) {
    if (f.out !== null) return;
    f.out = this.time + f.i * 1e-6;
    f.hp = 0;
    this.emit(TT_HIT.out, f.x, f.y, f.i);
    this.news.push({ kind: "out", who: f.i, by: this.time - f.byAt < 5 ? f.by : -1, pit });
  }

  private bump() {
    const list = this.alive;
    for (let i = 0; i < list.length; i++)
      for (let j = i + 1; j < list.length; j++) {
        const p = list[i];
        const q = list[j];
        if (p.z > 30 || q.z > 30 || p.held > this.time || q.held > this.time) continue;
        const R = TT_BOTS[p.bot].r + TT_BOTS[q.bot].r;
        const d = Math.hypot(q.x - p.x, q.y - p.y) || 0.01;
        if (d >= R) continue;
        const nx = (q.x - p.x) / d;
        const ny = (q.y - p.y) / d;
        const mp = TT_BOTS[p.bot].mass;
        const mq = TT_BOTS[q.bot].mass;
        const k = (R - d) / (mp + mq);
        p.x -= nx * k * mq;
        p.y -= ny * k * mq;
        q.x += nx * k * mp;
        q.y += ny * k * mp;
      }
    // Затиснуті в куті не вилазять за огорожу
    for (const f of list) {
      const r = TT_BOTS[f.bot].r;
      f.x = clamp(f.x, r, TT.w - r);
      f.y = clamp(f.y, r, TT.h - r);
    }
  }

  private flyPeas(dt: number) {
    this.peas = this.peas.filter((p) => {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.until < this.time || p.x < 0 || p.x > TT.w || p.y < 0 || p.y > TT.h) return false;
      const dummy = this.items.find((it) => it.kind === "dummy" && this.landed(it) && Math.hypot(it.x - p.x, it.y - p.y) < 40);
      if (dummy) {
        dummy.hp -= 6;
        this.emit(TT_HIT.decoy, dummy.x, dummy.y, p.from);
        return false;
      }
      const q = this.fighters.find((f) => f.i !== p.from && f.out === null && f.z < 60 && Math.hypot(f.x - p.x, f.y - p.y) < TT_BOTS[f.bot].r + 6);
      if (!q) return true;
      const f = this.fighters[p.from];
      const dmg = 5.6 * POWER * MIGHT.pea * f.form * this.heat * (f.rage > this.time ? 1.5 : 1);
      this.emit(TT_HIT.pea, q.x, q.y, q.i, dmg);
      this.push(q, { x: p.x - p.vx, y: p.y - p.vy }, 50);
      this.hurt(q, dmg, p.from);
      return false;
    });
  }

  private runItems(dt: number) {
    for (const it of this.items) {
      const age = this.time - it.born;
      if (age < TT.fall) continue;
      if (age - dt < TT.fall) this.emit(TT_HIT.land, it.x, it.y, -1, TT_ITEM_LIST.indexOf(it.kind));
      const by = (r: number) => this.alive.find((f) => f.z < 40 && f.held < this.time && Math.hypot(f.x - it.x, f.y - it.y) < TT_BOTS[f.bot].r + r);
      switch (it.kind) {
        case "can":
          if (by(20) || it.until < this.time) this.boom(it);
          break;
        case "magnet":
          if (age - dt < TT.fall) this.news.push({ kind: "item", item: "magnet", seat: it.seat, who: -1, damage: 0 });
          for (const f of this.alive) {
            const d = Math.hypot(it.x - f.x, it.y - f.y);
            if (d > 480 || d < 30) continue;
            f.vx += ((it.x - f.x) / d) * 1050 * dt;
            f.vy += ((it.y - f.y) / d) * 1050 * dt;
          }
          break;
        case "oil":
          for (const f of this.alive)
            if (f.z <= 0 && Math.hypot(f.x - it.x, f.y - it.y) < 105) {
              if (f.slip < this.time) this.push(f, { x: f.x - f.vx, y: f.y - f.vy }, 190);
              f.slip = this.time + 0.5;
            }
          break;
        case "wrench":
        case "energy":
        case "bribe": {
          const f = by(24);
          if (!f) break;
          it.until = 0;
          if (it.kind === "wrench") {
            f.hp = Math.min(f.max, f.hp + f.max * 0.35);
            this.emit(TT_HIT.heal, f.x, f.y, f.i);
          } else if (it.kind === "energy") {
            f.rage = this.time + 6;
            this.emit(TT_HIT.rage, f.x, f.y, f.i);
          } else {
            f.bribed = this.time + 5;
            this.emit(TT_HIT.bribe, f.x, f.y, f.i);
          }
          this.news.push({ kind: "item", item: it.kind, seat: it.seat, who: f.i, damage: 0 });
          break;
        }
        case "dummy":
          if (it.hp <= 0) {
            it.until = 0;
            this.news.push({ kind: "item", item: "dummy", seat: it.seat, who: -1, damage: 0 });
          }
      }
    }
    this.items = this.items.filter((it) => it.until >= this.time || (it.kind === "can" && it.until > 0));
  }

  private boom(it: Item) {
    it.until = 0;
    this.emit(TT_HIT.boom, it.x, it.y);
    let worst = -1;
    let sum = 0;
    let most = 0;
    for (const f of this.alive) {
      const d = Math.hypot(f.x - it.x, f.y - it.y);
      if (d > 190) continue;
      const dmg = 34 * (1 - d / 280);
      f.z = Math.max(f.z, 1);
      f.vz = 260;
      this.push(f, it, 620 * (1 - d / 260));
      if (dmg > most) {
        most = dmg;
        worst = f.i;
      }
      sum += dmg;
      this.hurt(f, dmg, -1);
    }
    this.news.push({ kind: "item", item: "can", seat: it.seat, who: worst, damage: sum });
  }

  private runPress() {
    if (!this.press && this.time > this.nextPress && this.alive.length) {
      const list = this.alive;
      const f = list[Math.floor(this.rnd() * list.length)];
      this.press = { x: clamp(f.x + (this.rnd() - 0.5) * 180, 110, TT.w - 110), y: clamp(f.y + (this.rnd() - 0.5) * 140, 100, TT.h - 100), at: this.time + 1.2 };
    }
    if (!this.press || this.time < this.press.at) return;
    const { x, y } = this.press;
    this.press = null;
    this.nextPress = this.time + 2.4 + this.rnd() * 2;
    this.emit(TT_HIT.press, x, y);
    for (const f of this.alive) {
      if (Math.hypot(f.x - x, f.y - y) > TT.pressR + 10) continue;
      f.stun = this.time + 0.9;
      this.news.push({ kind: "press", who: f.i });
      this.hurt(f, 18 * this.heat, -1);
    }
  }

  frame(t: number): TtFrame {
    const r = Math.round;
    const F = TT_FLAG;
    const on = (at: number, flag: number) => (at > this.time ? flag : 0);
    return {
      t: r(t),
      b: this.fighters.map((f) => [
        r(f.x),
        r(f.y),
        r(f.z),
        f.face,
        r((f.hp / f.max) * 1000) / 10,
        on(f.stun, F.stun) | on(f.burn, F.burn) | on(f.rage, F.rage) | on(f.bribed, F.bribed) | on(f.slip, F.slip) | on(f.held, F.held) | on(f.dash, F.dash) | (f.out !== null ? F.out : 0),
        r(clamp(1 - (this.time - f.swing) / 0.35, 0, 1) * 100),
      ]),
      p: this.peas.map((p) => [r(p.x), r(p.y)]),
      i: this.items.map((it) => [it.id, TT_ITEM_LIST.indexOf(it.kind), r(it.x), r(it.y), r(clamp(1 - (this.time - it.born) / TT.fall, 0, 1) * 100)]),
      s: this.press ? [r(this.press.x), r(this.press.y), r(clamp((this.press.at - this.time) / 1.2, 0, 1) * 100)] : null,
      a: r((this.time * 0.95 * 180) / Math.PI) % 360,
      e: this.events.splice(0),
    };
  }
}

/** Прокручує бій без глядачів і повертає, як часто хто перемагає */
export function winShares(bots: { bot: TtBotId; health: number }[], arena: TtArena, rnd: () => number, runs: number): number[] {
  const wins = bots.map(() => 0);
  for (let k = 0; k < runs; k++) {
    const f = new Fight(bots, arena, rnd, true);
    while (!f.done) f.step();
    wins[f.places().indexOf(1)]++;
  }
  return wins.map((w) => w / runs);
}
/** Коефіцієнт: що рідше перемагає, то дорожче. Крок 0,1 для фаворитів і 0,5 для аутсайдерів */
export function oddsFor(share: number): number {
  const raw = 0.95 / Math.max(0.05, share);
  const step = raw < 3 ? 0.1 : 0.5;
  return Math.max(1.3, Math.min(8, Math.round(Math.round(raw / step) * step * 10) / 10));
}
