import {
  ALB_CONTACT_MS,
  PB_ARENAS,
  PB_BOSSES,
  PB_BOSS_ARENAS,
  PB_BOSS_HP,
  PB_COOP,
  PB_EVENT,
  PB_ITEMS,
  PB_ITEM_LIST,
  PB_NUDGE,
  PB_PLACE,
  PB_ROUNDS,
  PB_RULES,
  PB_TWISTS,
  PINBALL,
  getGame,
  pbBalls,
  pbCoopBalls,
  pbCells,
  pbLocal,
  pbWorld,
  type AlbPlan,
  type PbArenaId,
  type PbAward,
  type PbEffects,
  type PbFrame,
  type PbItem,
  type PbMode,
  type PbNote,
  type PbPhase,
  type PbPrivate,
  type PbPublic,
  type PbRule,
  type PbTwist,
} from "@vechirka/shared";
import type { GameContext, GameDefinition, GameInstance } from "../types.ts";
import { Field, type Ball, type FieldHit } from "./field.ts";

/** Тривалості, мс */
export const PB_TIMING = {
  intro: 12_000,
  /** Картка раунду; останні 3 с — відлік */
  roundIntro: 8000,
  play: 55_000,
  boss: 75_000,
  roundEnd: 7500,
  /** Останні секунди раунду: більше кульок */
  frenzy: 14_000,
  /** Нова кулька замість забитої */
  respawn: 900,
  itemFirst: 4000,
  itemEvery: 6500,
  /** Бос плюється кулькою */
  bossSpit: 6000,
};
const speed = Number(process.env.GAME_SPEED) || 1;
if (speed !== 1) for (const k of Object.keys(PB_TIMING) as (keyof typeof PB_TIMING)[]) PB_TIMING[k] /= speed;

export const PB_TICK = 1000 / 60;
/** Боти: чи відіб'є кульку, запізнення, скільки тримає кнопку (мс) */
export const PB_BOT = { skill: 0.7, late: 80, press: 170 };

const ARENAS = Object.keys(PB_ARENAS) as PbArenaId[];
const TWISTS = Object.keys(PB_TWISTS) as PbTwist[];
const ITEM_LIFE = 16;

interface Plan {
  rule: PbRule;
  arena: PbArenaId;
  twist: PbTwist | null;
  boss: number;
}

interface Stats {
  touches: number;
  goals: number;
  missed: number;
  items: number;
  bricks: number;
  damage: number;
  coins: number;
  booms: number;
  paint: number;
}

interface Hand {
  decided: boolean;
  pressAt: number;
  releaseAt: number;
}

export class PinballGame implements GameInstance {
  private phase: PbPhase = "intro";
  private timer: { endsAt: number; duration: number } | null = null;
  private cancelTimer: (() => void) | null = null;
  private stopLoop: (() => void) | null = null;
  private mode: PbMode = "mix";
  /** Місце за столом → гравець */
  seats: string[] = [];
  private plans: Plan[] = [];
  private index = -1;
  field: Field | null = null;
  private scores = new Map<string, number>();
  private total = new Map<string, number>();
  private items = new Map<string, PbItem | null>();
  private effects = new Map<string, PbEffects>();
  private nudgeAt = new Map<string, number>();
  private tiltUntil = new Map<string, number>();
  private stats = new Map<string, Stats>();
  private lastTouch = new Map<string, number>();
  private streak = new Map<string, number>();
  private hearts: { left: number; max: number } | null = null;
  private bossesDown = 0;
  private frenzy = false;
  /** Коли викидати нові кульки замість забитих */
  private pending: { at: number; bomb: boolean }[] = [];
  private nextItem = 0;
  private nextSpit = 0;
  private paint: (number | null)[] = [];
  private paintAt = 0;
  private notes: PbNote[] = [];
  private noteId = 0;
  private leader: string | null = null;
  private result: PbPublic["result"] = null;
  private awards: PbAward[] = [];
  private hands = new Map<number, Hand>();
  private botUseAt = new Map<string, number>();
  private startedAt = 0;
  private lastTick = 0;
  private odd = false;
  private dirty = false;
  private publishedAt = 0;
  private sentPriv = new Map<string, string>();

  constructor(private ctx: GameContext<PbPublic, PbPrivate>) {}

  start() {
    this.mode = (["mix", "battle", "coop", "sprint"] as const).find((m) => m === this.ctx.mode) ?? "mix";
    this.seats = this.shuffle(
      this.ctx
        .players()
        .slice(0, PINBALL.maxPlayers)
        .map((p) => p.id),
    );
    for (const id of this.seats) {
      this.stats.set(id, { touches: 0, goals: 0, missed: 0, items: 0, bricks: 0, damage: 0, coins: 0, booms: 0, paint: 0 });
      this.total.set(id, 0);
    }
    if (this.mode === "coop") {
      const max = PB_COOP.hearts(this.seats.length);
      this.hearts = { left: max, max };
    }
    this.plans = this.makePlans();
    this.startedAt = this.lastTick = this.ctx.now();
    this.setTable(this.plans[0]);
    this.enter("intro", PB_TIMING.intro, () => this.nextRound());
    this.stopLoop = this.ctx.every(PB_TICK, () => this.tick());
    for (const id of this.seats) this.sendPrivate(id);
  }

  dispose() {
    this.cancelTimer?.();
    this.stopLoop?.();
  }

  /** Альбатрос хапає кульку дзьобом, тримає й кидає */
  albatross(): AlbPlan | null {
    const f = this.field;
    if (this.phase !== "play" || !f || (this.timer && this.timer.endsAt - this.ctx.now() < 5000)) return null;
    const balls = f.balls.filter((b) => b.held === null && !b.bomb && !b.aim);
    if (!balls.length) return null;
    const b = balls[Math.floor(this.ctx.random() * balls.length)];
    b.held = f.time + (ALB_CONTACT_MS / 1000 + 0.9) * f.speed;
    return { kind: "grab", phone: null, el: "pinball-field", at: [b.x / PINBALL.w, b.y / PINBALL.h], say: "Западліст ловить кульку! Тримає… тримає… і кидає куди попало!" };
  }

  onAction(playerId: string, raw: unknown) {
    if (!raw || typeof raw !== "object") return;
    const a = raw as { t?: unknown; side?: unknown; on?: unknown };
    const seat = this.seats.indexOf(playerId);
    if (seat < 0 || !this.field) return;
    if (a.t === "nudge") this.nudge(seat);
    else if (a.t === "use") this.useItem(seat);
    else if (a.t === "flip" && (a.side === "l" || a.side === "r")) {
      const swapped = (this.effects.get(playerId)?.swap ?? 0) > this.ctx.now();
      const dir = (a.side === "l") !== swapped ? 1 : -1;
      // Поки кнопку тримали, «Плутанина» могла початися чи скінчитися — відпускаємо обидва
      if (a.on !== true) {
        this.field.press(seat, dir, false);
        if (this.swapTouched.has(seat)) this.field.press(seat, dir === 1 ? -1 : 1, false);
      } else this.field.press(seat, dir, this.phase === "play" || this.phase === "roundIntro");
    }
  }
  /** У кого в цьому раунді плутались кнопки */
  private swapTouched = new Set<number>();

  onConnectionChange(playerId: string) {
    const seat = this.seats.indexOf(playerId);
    if (seat >= 0) this.release(seat);
    this.publish();
  }

  // ---------- Раунди ----------

  private makePlans(): Plan[] {
    const total = PB_ROUNDS[this.mode];
    const rnd = () => this.ctx.random();
    const env = (name: string) => (process.env[name] ?? "").split(",").filter(Boolean);
    // PINBALL_RULE=paint,bomb PINBALL_ARENA=mill,ring PINBALL_TWIST=dark — задати раунди для перевірок
    const [fr, fa, ft] = [env("PINBALL_RULE"), env("PINBALL_ARENA"), env("PINBALL_TWIST")];
    let rules: PbRule[];
    if (this.mode === "coop") rules = Array(total).fill("boss");
    else if (this.mode === "battle") {
      const pool = this.shuffle<PbRule>(["goals", "bomb", "siege"]);
      rules = Array.from({ length: total }, (_, i) => pool[i % 3]);
    } else {
      // Перший раунд — прості голи; решта навперемін
      rules = ["goals", ...this.shuffle<PbRule>(["paint", "coins", "bomb", "siege", "boss"])].slice(0, total) as PbRule[];
    }
    if (fr.length) rules = rules.map((_, i) => (fr[i % fr.length] in PB_RULES ? (fr[i % fr.length] as PbRule) : "goals"));
    const arenas = this.shuffle(ARENAS);
    const bossArenas = this.shuffle(PB_BOSS_ARENAS);
    const twists = this.shuffle(TWISTS);
    const used = new Set<PbArenaId>();
    return rules.map((rule, i) => {
      const pool: PbArenaId[] = rule === "boss" ? bossArenas : rule === "siege" ? arenas.filter((a) => a !== "pegs" && a !== "tunnels") : arenas;
      let arena = pool.find((a) => !used.has(a)) ?? pool[i % pool.length];
      if (fa.length && pool.includes(fa[i % fa.length] as PbArenaId)) arena = fa[i % fa.length] as PbArenaId;
      used.add(arena);
      // Перший раунд — без фішки: спершу звикаємо до столу
      let twist: PbTwist | null = i > 0 && (i === rules.length - 1 || rnd() < 0.55) ? twists[i % twists.length] : null;
      if (ft.length) twist = ft[i % ft.length] in PB_TWISTS ? (ft[i % ft.length] as PbTwist) : null;
      return { rule, arena, twist, boss: this.mode === "coop" ? i : Math.floor(rnd() * PB_BOSSES.length) };
    });
  }

  private setTable(p: Plan) {
    const n = this.seats.length;
    const f = (this.field = new Field(n, p.arena, () => this.ctx.random(), p.rule));
    f.sway = p.twist === "sway";
    f.speed = p.twist === "turbo" ? 1.3 : 1;
    f.scale = p.twist === "giant" ? 1.65 : 1;
    if (p.rule === "siege") f.raiseBricks();
    if (p.rule === "boss") {
      const hp = PB_BOSS_HP(n, this.mode === "coop" ? p.boss : 0);
      f.boss = { x: f.table.c[0], y: f.table.c[1], hp, max: hp };
    }
    this.paint = p.rule === "paint" ? pbCells(n).map(() => null) : [];
  }

  private nextRound() {
    this.index++;
    const p = this.plans[this.index];
    this.setTable(p);
    this.scores = new Map(this.seats.map((id) => [id, 0]));
    this.items = new Map(this.seats.map((id) => [id, null]));
    this.effects = new Map(this.seats.map((id) => [id, {}]));
    this.nudgeAt.clear();
    this.tiltUntil.clear();
    this.streak.clear();
    this.swapTouched.clear();
    this.hands.clear();
    this.botUseAt.clear();
    this.pending = [];
    this.notes = [];
    this.leader = null;
    this.frenzy = false;
    this.result = null;
    this.enter("roundIntro", PB_TIMING.roundIntro, () => this.startPlay());
    this.sendAll();
  }

  private startPlay() {
    const f = this.field!;
    const p = this.plans[this.index];
    const now = this.ctx.now();
    this.seats.forEach((id) => this.lastTouch.set(id, now));
    this.nextItem = now + PB_TIMING.itemFirst;
    this.nextSpit = now + PB_TIMING.bossSpit;
    if (p.rule === "coins") for (let i = 0; i < 9 + this.seats.length; i++) this.dropCoin();
    const n = this.quota();
    const bombs = p.rule === "bomb" ? Math.max(1, Math.round(n / 2)) : 0;
    const order = this.shuffle(this.seats.map((_, i) => i));
    for (let i = 0; i < n; i++) f.spawn(order[i % order.length], i < bombs ? { fuse: this.fuse() } : {});
    this.enter("play", p.rule === "boss" ? PB_TIMING.boss : PB_TIMING.play, () => this.endRound());
    this.sendAll();
  }

  private fuse() {
    return 9 + this.ctx.random() * 5;
  }

  private endRound() {
    if (this.phase !== "play") return;
    const p = this.plans[this.index];
    const f = this.field!;
    const coop = this.mode === "coop";
    if (p.rule === "siege") this.seats.forEach((id, i) => this.add(id, f.bricksLeft(i)));
    const down = p.rule === "boss" ? f.boss!.hp <= 0 : null;
    const last = this.index === this.plans.length - 1;
    const rows = this.seats.map((id) => ({ id, place: 0, score: this.score(id), points: 0 })).sort((a, b) => b.score - a.score);
    rows.forEach((r, i) => (r.place = i && rows[i - 1].score === r.score ? rows[i - 1].place : i + 1));
    if (coop) {
      const alive = this.hearts!.left > 0;
      const pts = (down ? PB_COOP.boss : 0) + ((last || !alive) && alive ? this.hearts!.left * PB_COOP.heart : 0);
      for (const r of rows) r.points = pts;
    } else for (const r of rows) r.points = (PB_PLACE[r.place - 1] ?? 0) * (last ? 2 : 1);
    for (const r of rows) {
      this.ctx.addScore(r.id, r.points);
      this.total.set(r.id, (this.total.get(r.id) ?? 0) + r.points);
    }
    if (p.rule === "paint") for (const r of rows) this.stats.get(r.id)!.paint += r.score;
    this.result = { rows, won: down };
    this.seats.forEach((_, i) => this.release(i));
    f.balls = [];
    f.items = [];
    const over = last || (coop && this.hearts!.left <= 0);
    if (over) this.awards = this.computeAwards();
    this.enter("roundEnd", PB_TIMING.roundEnd, () => (over ? this.enter("final", null) : this.nextRound()));
    this.sendAll();
  }

  // ---------- Такт ----------

  private tick() {
    const now = this.ctx.now();
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTick) / 1000));
    this.lastTick = now;
    const f = this.field;
    if (!f) return;
    if (this.phase === "play" || this.phase === "roundIntro") {
      this.applyEffects(now);
      if (this.phase === "play") {
        this.supply(now);
        this.driveBots(now);
      }
      for (const h of f.step(dt)) if (this.phase === "play") this.onHit(h);
      if (this.phase === "play" && this.paint.length) this.brush();
    }
    if (this.dirty && now - this.publishedAt > 150) this.publish();
    this.odd = !this.odd;
    if (!this.odd) this.ctx.stream(this.frame(now));
  }

  private frame(now: number): PbFrame {
    const f = this.field!;
    const r = Math.round;
    const out: PbFrame = {
      t: r(now - this.startedAt),
      b: f.balls.map((b) => [
        b.id,
        r(b.x),
        r(b.y),
        b.owner ?? -1,
        (b.owner !== null && f.fire[b.owner] ? 1 : 0) | (b.bomb ? 2 : 0) | (b.aim ? 4 : 0),
        b.bomb ? r(Math.max(0, Math.min(1, (b.fuse - f.time) / b.fuseFull)) * 100) : 0,
      ]),
      f: f.flippers.map((q) => r(f.angle(q) * 100)),
      e: f.readEvents(),
    };
    const big = f.big.reduce((m, on, i) => m | (on ? 1 << i : 0), 0);
    if (big) out.s = big;
    if (f.arena.movers.length) out.m = f.arena.movers.map((_, i) => f.moverAt(i).slice(0, 2).map(r));
    if (f.arena.mill) out.r = r(((f.arena.mill[3] * f.time) % (Math.PI * 2)) * 100);
    if (f.boss) out.z = [r(f.boss.x), r(f.boss.y), Math.max(0, f.boss.hp)];
    if (f.bricks.length) out.k = f.up.map((u) => (u ? "1" : "0")).join("");
    if (f.coins.length) out.c = f.coins.map((c) => [c.x, c.y, c.v]);
    if (f.items.length) out.u = f.items.map((p) => [p.x, p.y, PB_ITEM_LIST.indexOf(p.kind)]);
    if (f.sway) out.g = f.swayNow().map((v) => r((v / 260) * 100)) as [number, number];
    if (this.paint.length && now - this.paintAt > 140) {
      this.paintAt = now;
      out.p = this.paint.map((o) => (o === null ? "." : String(o))).join("");
    }
    return out;
  }

  /** Кульки, фішки, монети й плювки боса за розкладом */
  private supply(now: number) {
    const f = this.field!;
    const p = this.plans[this.index];
    for (const q of this.pending.filter((q) => q.at <= now)) f.spawn(this.lonely(), q.bomb ? { fuse: this.fuse() } : {});
    this.pending = this.pending.filter((q) => q.at > now);
    if (!this.frenzy && this.timer && this.timer.endsAt - now <= PB_TIMING.frenzy && p.rule !== "boss") {
      this.frenzy = true;
      const extra = this.seats.length > 4 ? 3 : 2;
      for (let i = 0; i < extra; i++) this.pending.push({ at: now + i * 350, bomb: p.rule === "bomb" && i === 0 });
      this.note({ kind: "frenzy", who: null });
    }
    if (now >= this.nextItem) {
      const every = PB_TIMING.itemEvery / (p.twist === "gifts" ? 2 : 1);
      this.nextItem = now + every * (0.75 + this.ctx.random() * 0.5) * (this.seats.length > 4 ? 0.7 : 1);
      this.dropItem();
    }
    if (p.rule === "coins" && f.coins.length < 7 + this.seats.length && this.ctx.random() < 0.05) this.dropCoin();
    if (p.rule === "boss" && f.boss!.hp > 0 && now >= this.nextSpit) {
      this.nextSpit = now + PB_TIMING.bossSpit * (0.8 + this.ctx.random() * 0.4);
      if (f.balls.length < this.quota() + (this.mode === "coop" ? 1 : 3)) {
        const seat = this.mode === "coop" ? this.lonely() : Math.max(0, this.seats.indexOf(this.top() ?? ""));
        const s = f.side(seat);
        const a = Math.atan2(s.d[1], s.d[0]);
        f.spawn(seat, { from: [f.boss!.x + Math.cos(a) * (PINBALL.bossR + 20), f.boss!.y + Math.sin(a) * (PINBALL.bossR + 20)], speed: 330 });
        f.emit(PB_EVENT.bossSpit, f.boss!.x, f.boss!.y, seat);
        this.note({ kind: "bossSpit", who: this.seats[seat] });
      }
    }
  }

  /** Хто найдовше без кульки — тому й котимо нову */
  private lonely(): number {
    const open = this.seats.map((id, i) => ({ i, at: this.isOnline(id) ? (this.lastTouch.get(id) ?? 0) : Infinity }));
    // Кульки, що вже котяться до когось, рахуємо за дотик
    const f = this.field!;
    const coming = new Set(f.balls.map((b) => f.seatAt(b.x, b.y)));
    const best = open.sort((a, b) => (coming.has(a.i) ? 1 : 0) - (coming.has(b.i) ? 1 : 0) || a.at - b.at)[0];
    if (best && best.at !== Infinity) this.lastTouch.set(this.seats[best.i], this.ctx.now());
    return best?.i ?? 0;
  }

  private dropItem() {
    const f = this.field!;
    if (f.items.length >= (this.seats.length > 4 ? 4 : 3)) return;
    const coop = this.mode === "coop";
    const boss = this.plans[this.index].rule === "boss";
    const pool = PB_ITEM_LIST.filter((k) => !(coop && (k === "freeze" || k === "swap")) && !(k === "fire" && !boss && this.plans[this.index].rule === "paint"));
    // Частіше падає ближче до того, хто відстає
    const order = [...this.seats].sort((a, b) => this.score(a) - this.score(b));
    const seat = !coop && this.ctx.random() < 0.6 ? this.seats.indexOf(order[0]) : null;
    const [x, y] = f.freeSpot(seat);
    f.items.push({ x, y, kind: pool[Math.floor(this.ctx.random() * pool.length)], until: f.time + ITEM_LIFE });
  }

  private dropCoin() {
    const f = this.field!;
    const [x, y] = f.freeSpot();
    f.coins.push({ x, y, v: this.ctx.random() < 0.15 ? 3 : 1 });
  }

  /** Кульки лишають слід своєї фарби */
  private brush() {
    const f = this.field!;
    const cells = pbCells(this.seats.length);
    for (const b of f.balls) {
      if (b.owner === null || b.held !== null) continue;
      this.splat(b.x, b.y, f.scale > 1 ? 46 : 34, b.owner, cells);
    }
  }

  private splat(x: number, y: number, R: number, seat: number, cells = pbCells(this.seats.length)) {
    cells.forEach(([cx, cy], i) => {
      if (this.paint[i] === seat || Math.abs(cx - x) > R || Math.abs(cy - y) > R || (cx - x) ** 2 + (cy - y) ** 2 > R * R) return;
      this.paint[i] = seat;
      this.dirty = true;
    });
  }

  // ---------- Події столу ----------

  private onHit(h: FieldHit) {
    const f = this.field!;
    const p = this.plans[this.index];
    const by = h.ball.owner === null ? null : this.seats[h.ball.owner];
    const st = by ? this.stats.get(by)! : null;
    const x2 = h.ball.owner !== null && f.fire[h.ball.owner] ? 2 : 1;
    switch (h.kind) {
      case "touch": {
        const id = this.seats[h.seat];
        this.stats.get(id)!.touches++;
        this.lastTouch.set(id, this.ctx.now());
        this.sendPrivate(id);
        return;
      }
      case "coin":
        this.add(by!, h.value * x2);
        st!.coins += h.value * x2;
        f.emit(PB_EVENT.coin, h.ball.x, h.ball.y, h.ball.owner, h.value * x2);
        return;
      case "brick":
        this.add(by!, x2);
        st!.bricks++;
        if (h.left === 0) this.note({ kind: "wall", who: by, whom: this.seats[h.seat] });
        return;
      case "item":
        this.items.set(by!, h.item);
        this.botUseAt.set(by!, this.ctx.now() + 700 + this.ctx.random() * 3500);
        this.note({ kind: "item", who: by, item: h.item });
        this.sendPrivate(by!);
        return;
      case "boss": {
        const boss = f.boss!;
        if (boss.hp <= 0) return;
        const dmg = Math.min(boss.hp, x2);
        boss.hp -= dmg;
        this.add(by!, dmg);
        st!.damage += dmg;
        f.emit(PB_EVENT.boss, boss.x, boss.y, h.ball.owner, dmg);
        if (boss.hp > 0) return;
        this.add(by!, 5);
        this.bossesDown++;
        // Перемога над босом лікує
        if (this.hearts) this.hearts.left = Math.min(this.hearts.max, this.hearts.left + this.seats.length);
        f.emit(PB_EVENT.bossDown, boss.x, boss.y, h.ball.owner);
        this.note({ kind: "bossDown", who: by });
        this.endRound();
        return;
      }
      case "goal":
        this.pending.push({ at: this.ctx.now() + PB_TIMING.respawn, bomb: false });
        // Зайвих кульок («Трійня», плювки боса) не повертаємо
        if (f.balls.length + this.pending.length > this.quota()) this.pending.pop();
        this.onGoal(h.ball, h.seat, p.rule);
        return;
      case "boom":
        this.pending.push({ at: this.ctx.now() + PB_TIMING.respawn * 1.4, bomb: true });
        if (f.balls.length + this.pending.length > this.quota()) this.pending.pop();
        this.onBoom(h.ball, h.seat);
        return;
    }
  }

  /** Скільки кульок має бути на столі зараз */
  private quota() {
    const n = this.seats.length;
    return (this.mode === "coop" ? pbCoopBalls(n) : pbBalls(n)) + (this.frenzy ? (this.seats.length > 4 ? 3 : 2) : 0);
  }

  private onGoal(b: Ball, seat: number, rule: PbRule) {
    const f = this.field!;
    const victim = this.seats[seat];
    const by = b.owner === null || b.owner === seat ? null : this.seats[b.owner];
    const x2 = b.owner !== null && f.fire[b.owner] ? 2 : 1;
    this.stats.get(victim)!.missed++;
    this.streak.set(victim, 0);
    let gain = 0;
    if (by) {
      this.stats.get(by)!.goals++;
      const row = (this.streak.get(by) ?? 0) + 1;
      this.streak.set(by, row);
      if (rule === "goals" || rule === "siege") gain = 2 * x2;
      else if (rule === "bomb") gain = x2;
    }
    if (rule === "goals") this.add(victim, -1);
    if (rule === "coins") {
      const take = Math.min(this.scores.get(victim) ?? 0, 2 * x2);
      this.add(victim, -take);
      if (by) gain = take;
    }
    if (rule === "paint" && by) {
      const s = f.side(seat);
      this.splat(...pbWorld(s, (this.ctx.random() - 0.5) * s.half * 0.4, -s.depth * 0.3), 135, b.owner!);
    }
    if (by && gain) this.add(by, gain);
    const [x, y] = pbWorld(f.side(seat), 0, -PINBALL.inset);
    f.emit(PB_EVENT.goal, x, y, by ? b.owner : null, gain);
    if (this.hearts && !b.fresh) this.loseHeart(victim);
    else if (!this.hearts) {
      const row = by ? this.streak.get(by)! : 0;
      if (row >= 3 && row % 2 === 1) this.note({ kind: "streak", who: by, whom: victim });
      else if (by) this.note({ kind: "goal", who: by, whom: victim });
      else if (b.owner === seat) this.note({ kind: "own", who: victim });
    }
    this.sendPrivate(victim);
    if (by) this.sendPrivate(by);
  }

  private loseHeart(who: string) {
    const h = this.hearts!;
    h.left = Math.max(0, h.left - 1);
    this.dirty = true;
    this.note({ kind: "heart", who });
    if (h.left === 0) this.endRound();
  }

  private onBoom(b: Ball, seat: number | null) {
    const f = this.field!;
    const [x, y] = [b.x, b.y];
    const victim = seat === null ? null : this.seats[seat];
    const by = b.owner === null || b.owner === seat ? null : this.seats[b.owner];
    f.boom(x, y);
    f.emit(PB_EVENT.boom, x, y, by ? b.owner : null, victim ? 2 : 0);
    if (!victim) return;
    this.add(victim, -2);
    this.stats.get(victim)!.missed++;
    if (by) {
      this.add(by, 2 * (f.fire[b.owner!] ? 2 : 1));
      this.stats.get(by)!.booms++;
      this.sendPrivate(by);
    }
    this.note({ kind: "boom", who: by, whom: victim });
    this.sendPrivate(victim);
  }

  // ---------- Фішки ----------

  private useItem(seat: number) {
    const id = this.seats[seat];
    const kind = this.items.get(id);
    const f = this.field!;
    if (!kind || this.phase !== "play") return;
    const now = this.ctx.now();
    const until = now + PB_ITEMS[kind].seconds * 1000;
    const rival = this.top(id);
    let whom: string | null = null;
    if (kind === "shield" || kind === "big" || kind === "fire") this.effects.get(id)![kind] = until;
    else if (kind === "sniper") {
      this.effects.get(id)!.sniper = until;
      f.sniper[seat] = f.boss ? null : this.seats.indexOf(rival ?? "");
      if (f.sniper[seat] === -1) f.sniper[seat] = undefined;
    } else if (kind === "freeze") {
      if (!rival) return;
      whom = rival;
      this.effects.get(rival)!.freeze = until;
      this.sendPrivate(rival);
    } else if (kind === "swap") {
      this.seats.forEach((other, i) => {
        if (other === id) return;
        this.release(i);
        this.swapTouched.add(i);
        this.effects.get(other)!.swap = until;
        this.sendPrivate(other);
      });
    } else if (kind === "blast") f.blast(seat);
    else {
      // Трійня: ділиться своя кулька; нема своєї — та, що найближче до лузи
      const free = f.balls.filter((b) => !b.bomb && b.held === null);
      const b = free.find((q) => q.owner === seat) ?? free.sort((p, q) => this.away(p, seat) - this.away(q, seat))[0];
      if (!b) return;
      f.own(b, seat);
      for (const turn of [-0.45, 0.45]) {
        if (f.balls.length >= 11) break;
        const c = f.spawn(seat, { from: [b.x, b.y], owner: seat });
        c.vx = b.vx * Math.cos(turn) - b.vy * Math.sin(turn);
        c.vy = b.vx * Math.sin(turn) + b.vy * Math.cos(turn);
        c.cool = b.cool;
      }
      f.emit(PB_EVENT.split, b.x, b.y, seat);
    }
    this.items.set(id, null);
    this.stats.get(id)!.items++;
    this.note({ kind: "used", who: id, whom, item: kind });
    this.sendPrivate(id);
  }

  private away(b: Ball, seat: number) {
    const s = this.field!.side(seat);
    return Math.hypot(b.x - s.m[0], b.y - s.m[1]);
  }

  private applyEffects(now: number) {
    const f = this.field!;
    this.seats.forEach((id, i) => {
      const e = this.effects.get(id) ?? {};
      const on = (k: keyof PbEffects) => (e[k] ?? 0) > now;
      const before = Object.keys(e).length;
      for (const k of Object.keys(e) as (keyof PbEffects)[]) if (!on(k)) delete e[k];
      const tilt = (this.tiltUntil.get(id) ?? 0) > now;
      f.shut[i] = !!e.shield || !this.isOnline(id);
      f.big[i] = !!e.big;
      f.fire[i] = !!e.fire;
      f.stuck[i] = !!e.freeze || tilt;
      if (!e.sniper) f.sniper[i] = undefined;
      else if (f.sniper[i] === undefined) delete e.sniper;
      if (Object.keys(e).length !== before) {
        this.dirty = true;
        this.sendPrivate(id);
      }
    });
  }

  private release(seat: number) {
    this.field?.press(seat, 1, false);
    this.field?.press(seat, -1, false);
  }

  /** Штовхнути стіл; частіше, ніж дозволено, — TILT */
  private nudge(seat: number) {
    const id = this.seats[seat];
    const now = this.ctx.now();
    if (this.phase !== "play" || (this.tiltUntil.get(id) ?? 0) > now) return;
    if (now < (this.nudgeAt.get(id) ?? 0)) {
      this.tiltUntil.set(id, now + PB_NUDGE.tilt);
      this.nudgeAt.set(id, now + PB_NUDGE.tilt + PB_NUDGE.cooldown);
      this.note({ kind: "tilt", who: id });
    } else {
      this.field!.nudge(seat);
      this.nudgeAt.set(id, now + PB_NUDGE.cooldown);
    }
    this.sendPrivate(id);
  }

  // ---------- Боти ----------

  private driveBots(now: number) {
    const f = this.field!;
    const bots = new Set(this.ctx.players().filter((p) => p.bot).map((p) => this.seats.indexOf(p.id)));
    if (!bots.size) return;
    f.flippers.forEach((q, i) => {
      if (!bots.has(q.seat)) return;
      const hand = this.hands.get(i) ?? { decided: false, pressAt: 0, releaseAt: 0 };
      this.hands.set(i, hand);
      if (hand.releaseAt && now >= hand.releaseAt) {
        hand.releaseAt = 0;
        f.press(q.seat, q.dir, false);
      }
      if (hand.pressAt && now >= hand.pressAt) {
        hand.pressAt = 0;
        hand.releaseAt = now + PB_BOT.press;
        // Від «Плутанини» дістається і ботам
        const swapped = (this.effects.get(this.seats[q.seat])?.swap ?? 0) > now;
        f.press(q.seat, swapped && this.ctx.random() < 0.6 ? (-q.dir as 1 | -1) : q.dir, true);
        if (swapped) this.release(q.seat);
      }
      const s = f.side(q.seat);
      const len = f.flipLen(q.seat);
      // Кулька за мить торкнеться цього фліпера?
      const near = f.balls.some((b) => {
        const [lx, ly] = pbLocal(s, b.x, b.y);
        const vx = b.vx * s.u[0] + b.vy * s.u[1];
        const vy = b.vx * s.d[0] + b.vy * s.d[1];
        const dt = Math.max(0, (-PINBALL.inset - 5 - ly) / Math.max(60, vy));
        const x = (lx + vx * dt - -q.dir * f.table.gap) * q.dir;
        return vy > -40 && ly > -PINBALL.inset - 190 && ly < 0 && dt < 0.13 && x > 8 && x < len + 22;
      });
      if (!near) {
        hand.decided = false;
        return;
      }
      if (hand.decided) return;
      hand.decided = true;
      if (this.ctx.random() < PB_BOT.skill && !hand.pressAt && !hand.releaseAt) hand.pressAt = now + 10 + this.ctx.random() * PB_BOT.late;
    });
    for (const seat of bots) {
      const id = this.seats[seat];
      if (this.items.get(id) && now >= (this.botUseAt.get(id) ?? 0)) this.useItem(seat);
      // Кулька вже провалюється — бот інколи встигає штовхнути стіл
      const s = f.side(seat);
      const falling = f.balls.some((b) => {
        const [lx, ly] = pbLocal(s, b.x, b.y);
        return Math.abs(lx) < 45 && ly > -PINBALL.inset - 40 && ly < 0;
      });
      if (falling && now >= (this.nudgeAt.get(id) ?? 0) && this.ctx.random() < 0.06) this.nudge(seat);
    }
  }

  // ---------- Рахунок ----------

  private score(id: string): number {
    if (this.paint.length) {
      const seat = this.seats.indexOf(id);
      return Math.round((this.paint.filter((o) => o === seat).length / this.paint.length) * 1000) / 10;
    }
    return this.scores.get(id) ?? 0;
  }

  private add(id: string, n: number) {
    if (!n) return;
    this.scores.set(id, (this.scores.get(id) ?? 0) + n);
    this.dirty = true;
    const top = this.top();
    if (top && top !== this.leader) {
      const first = this.leader === null;
      this.leader = top;
      if (!first && this.mode !== "coop") this.note({ kind: "leader", who: top });
    }
  }

  /** Лідер раунду (крім except); на початку, поки всі рівні, — той, хто попереду в партії, інакше будь-хто */
  private top(except?: string): string | null {
    const list = this.seats.filter((id) => id !== except && this.isOnline(id));
    return list.sort((a, b) => this.score(b) - this.score(a) || (this.total.get(b) ?? 0) - (this.total.get(a) ?? 0))[0] ?? null;
  }

  private isOnline(id: string) {
    return this.ctx.players().some((p) => p.id === id && (p.connected || p.bot));
  }

  private note(n: Omit<PbNote, "id">) {
    this.notes = [...this.notes, { id: ++this.noteId, ...n }].slice(-6);
    this.dirty = true;
  }

  private computeAwards(): PbAward[] {
    const best = (key: keyof Stats, min: number) => {
      let top: [string, number] | null = null;
      for (const [id, s] of this.stats) if (s[key] >= min && (!top || s[key] > top[1])) top = [id, s[key]];
      return top;
    };
    const out: PbAward[] = [];
    const add = (id: string, key: keyof Stats, min: number, emoji: string, title: string, text: (n: number) => string) => {
      const t = best(key, min);
      if (t) out.push({ id, emoji, title, playerId: t[0], text: text(t[1]) });
    };
    add("goals", "goals", 3, "🥅", "Гроза чужих луз", (n) => `забитих кульок: ${n}`);
    add("missed", "missed", 4, "🚪", "Прохідний двір", (n) => `пропущених кульок: ${n}`);
    let wall: [string, number] | null = null;
    for (const [id, s] of this.stats) if (!wall || s.missed < wall[1]) wall = [id, s.missed];
    if (wall && this.seats.length > 2) out.push({ id: "wall", emoji: "🧤", title: "Залізна луза", playerId: wall[0], text: `пропущених кульок лише ${wall[1]}` });
    add("touches", "touches", 10, "🦾", "Невтомні фліпери", (n) => `відбитих кульок: ${n}`);
    add("booms", "booms", 2, "💣", "Подарунок з гнотом", (n) => `підкинутих бомб: ${n}`);
    add("damage", "damage", 5, "👹", "Гроза босів", (n) => `влучань у боса: ${n}`);
    add("bricks", "bricks", 5, "🧱", "Таран", (n) => `розбитих цеглин: ${n}`);
    add("items", "items", 3, "🎁", "Повні кишені", (n) => `використаних фішок: ${n}`);
    return out.slice(0, 6);
  }

  // ---------- Службове ----------

  private shuffle<T>(list: readonly T[]): T[] {
    const a = [...list];
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(this.ctx.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  private enter(phase: PbPhase, ms: number | null, then?: () => void) {
    this.cancelTimer?.();
    this.cancelTimer = null;
    this.phase = phase;
    this.timer = ms === null ? null : { endsAt: this.ctx.now() + ms, duration: ms };
    if (ms !== null && then) this.cancelTimer = this.ctx.schedule(ms, then);
    this.publish();
  }

  private publish() {
    this.dirty = false;
    this.publishedAt = this.ctx.now();
    const p = this.plans[Math.max(0, this.index)];
    this.ctx.setPublic({
      phase: this.phase,
      serverNow: this.ctx.now(),
      timer: this.timer,
      mode: this.mode,
      seats: this.seats,
      closed: this.seats.map((id) => !this.isOnline(id)),
      round: { number: Math.max(0, this.index) + 1, total: this.plans.length, rule: p.rule, arena: p.arena, twist: p.twist, boss: p.boss, final: this.mode !== "coop" && this.index === this.plans.length - 1 },
      scores: Object.fromEntries(this.seats.map((id) => [id, this.score(id)])),
      items: Object.fromEntries(this.items),
      effects: Object.fromEntries([...this.effects].map(([id, e]) => [id, { ...e }])),
      hearts: this.hearts && { ...this.hearts },
      frenzy: this.frenzy && this.phase === "play",
      notes: this.notes,
      result: this.result,
      bossesDown: this.bossesDown,
      awards: this.awards,
    });
  }

  private sendAll() {
    for (const id of this.seats) this.sendPrivate(id);
  }

  private sendPrivate(id: string) {
    const st = this.stats.get(id);
    if (!st) return;
    const view: PbPrivate = {
      seat: this.seats.indexOf(id),
      item: this.items.get(id) ?? null,
      nudgeAt: this.nudgeAt.get(id) ?? 0,
      tiltUntil: this.tiltUntil.get(id) ?? 0,
      effects: { ...this.effects.get(id) },
      touches: st.touches,
      missed: st.missed,
      scored: st.goals + st.booms,
    };
    const key = JSON.stringify(view);
    if (this.sentPriv.get(id) === key) return;
    this.sentPriv.set(id, key);
    this.ctx.setPrivate(id, view);
  }
}

export const pinballGame: GameDefinition = {
  info: getGame("pinball")!,
  create: (ctx) => new PinballGame(ctx),
};
