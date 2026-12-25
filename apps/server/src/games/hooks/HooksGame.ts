import {
  ALB_CONTACT_MS,
  HK_COLORS,
  HK_POINTS,
  HK_SHIFTS,
  HK_TWIST_LIST,
  HOOKS,
  getGame,
  hkOrder,
  HK_ORDERS,
  hkPlan,
  hkStars,
  type AlbPlan,
  type HkAward,
  type HkFrame,
  type HkNoteKind,
  type HkOrder,
  type HkPhase,
  type HkPrivate,
  type HkPublic,
  type HkResult,
  type HkScene,
  type HkTwist,
} from "@vechirka/shared";
import type { GameContext, GameDefinition, GameInstance } from "../types.ts";
import { HookBot } from "./bot.ts";
import { HK_LEVELS, type Level } from "./levels.ts";
import { HooksWorld, type Hand } from "./world.ts";
import { staleness } from "../seen.ts";

/** Тривалості, мс (сама фізика йде в реальному часі) */
export const HK_TIMING = {
  intro: 11_000,
  /** Замовник пояснює, чого хоче */
  brief: 7000,
  /** … плюс умова зміни */
  twist: 2500,
  result: 7500,
  over: 7000,
  /** Не частіше, ніж раз на стільки ведучий коментує роботу */
  note: 9000,
};
const speed = Number(process.env.GAME_SPEED) || 1;
if (speed !== 1) for (const k of Object.keys(HK_TIMING) as (keyof typeof HK_TIMING)[]) HK_TIMING[k] /= speed;

export const HK_TICK = 1000 / 60;

/** Що накопичується за зміну — для нагород */
interface Stats {
  work: number;
  drops: number;
  slips: number;
  loud: number;
  idle: number;
  hooks: number;
}

export class HooksGame implements GameInstance {
  private phase: HkPhase = "intro";
  private timer: { endsAt: number; duration: number } | null = null;
  private cancelTimer: (() => void) | null = null;
  private stopLoop: (() => void) | null = null;

  private ids: string[] = [];
  private bots: HookBot[] = [];
  /** Замовлення цієї зміни. Можна задати наперед (тести, HOOKS_LEVELS=sofa,piano) */
  plan: HkOrder[] = [];
  private twists: (HkTwist | null)[] = [];
  private round = 0;
  world: HooksWorld | null = null;
  level: Level | null = null;
  private builtFor = 2;
  private progress = 0;
  private workStarted = 0;
  private scene: HkScene | null = null;
  private sceneV = -1;
  private pairs: [number, number][] = [];
  private result: HkResult | null = null;
  private history: HkResult[] = [];
  private awards: HkAward[] = [];
  private note: HkPublic["note"] = null;
  private noteAt = 0;
  private noted = new Set<string>();
  private stats = new Map<string, Stats>();
  private startedAt = 0;
  private lastTick = 0;
  private frameOdd = false;
  private sentPriv = new Map<string, string>();

  constructor(private ctx: GameContext<HkPublic, HkPrivate>) {}

  start() {
    const players = this.ctx.players().slice(0, 8);
    this.ids = players.map((p) => p.id);
    for (const id of this.ids) this.stats.set(id, { work: 0, drops: 0, slips: 0, loud: 0, idle: 0, hooks: 0 });
    this.bots = players.filter((p) => p.bot).map((p) => new HookBot(p.id, () => this.ctx.random(), 0.42 + this.ctx.random() * 0.2));
    if (!this.plan.length) this.plan = this.makePlan();
    this.twists = this.makeTwists();
    this.startedAt = this.lastTick = this.ctx.now();
    this.enter("intro", HK_TIMING.intro, () => this.startOrder(0));
    this.stopLoop = this.ctx.every(HK_TICK, () => this.tick());
    this.sendAll();
  }

  dispose() {
    this.cancelTimer?.();
    this.stopLoop?.();
  }

  onAction(playerId: string, raw: unknown) {
    const h = this.world?.hands.find((x) => x.id === playerId);
    if (!h || !raw || typeof raw !== "object") return;
    const a = raw as { t?: unknown; x?: unknown; y?: unknown; on?: unknown };
    if (a.t === "joy") {
      const x = Number(a.x);
      const y = Number(a.y);
      if (!Number.isFinite(x) || !Number.isFinite(y)) return;
      const k = 1 / Math.max(1, Math.hypot(x, y));
      h.jx = x * k;
      // На телефоні вниз — це плюс, у світі плюс — угору
      h.jy = -y * k;
    } else if (a.t === "grab") h.want = a.on === true;
  }

  onConnectionChange(playerId: string) {
    const h = this.world?.hands.find((x) => x.id === playerId);
    if (h) {
      h.jx = h.jy = 0;
      h.want = false;
    }
    this.crew();
  }

  /** Западліст клює річ, з якою зараз морочаться, — усі гаки зіскакують */
  albatross(): AlbPlan | null {
    const w = this.world;
    if (this.phase !== "work" || !w || this.progress > 0.9) return null;
    const busy = w.things.filter((t) => t.grab && w.held(t));
    const t = busy[Math.floor(this.ctx.random() * busy.length)];
    if (!t) return null;
    const p = t.body.getPosition();
    this.ctx.schedule(ALB_CONTACT_MS, () => {
      if (this.world !== w || this.phase !== "work" || t.gone) return;
      for (const h of w.holders(t)) w.release(h, true);
    });
    return {
      kind: "peck",
      phone: null,
      el: "hooks-arena",
      at: [Math.max(0.05, Math.min(0.95, p.x / HOOKS.w)), Math.max(0.05, Math.min(0.95, 1 - p.y / HOOKS.h))],
      pecks: 3,
      say: "Западліст клює просто по гаках! Усе випустили. Хапайте знову!",
    };
  }

  // ---------- Зміна ----------

  private makePlan() {
    const forced = (process.env.HOOKS_LEVELS ?? "")
      .split(",")
      .map((id) => hkOrder(id.trim()))
      .filter((o): o is HkOrder => !!o);
    if (forced.length) return forced;
    const plan = hkPlan(HK_SHIFTS[this.ctx.mode ?? ""] ?? HK_SHIFTS.shift, () => this.ctx.random(), staleness(this.ctx.usedContent, HK_ORDERS.map((o) => o.id), (id) => `hooks:${id}`), this.ctx.mode === "brain");
    return plan;
  }

  /** Перші два замовлення — без вигадок, далі через одне — з умовою; останнє — завжди з умовою */
  private makeTwists() {
    // HOOKS_TWISTS=none — без умов, HOOKS_TWISTS=butter,moon — лише ці й на кожному замовленні (для перевірок)
    const env = process.env.HOOKS_TWISTS?.split(",").filter((t): t is HkTwist => (HK_TWIST_LIST as string[]).includes(t));
    let bag: HkTwist[] = [];
    return this.plan.map((o, i) => {
      if (env ? !env.length : i < 2 || (i % 2 === 1 && i !== this.plan.length - 1)) return null;
      const fits = (t: HkTwist) => (!!env || !o.no?.includes(t)) && !(t === "tied" && this.ids.length < 2);
      if (!bag.some(fits)) bag = [...(env ?? HK_TWIST_LIST)];
      const list = bag.filter(fits);
      const t = list[Math.floor(this.ctx.random() * list.length)] ?? null;
      bag = bag.filter((x) => x !== t);
      return t;
    });
  }

  private startOrder(i: number) {
    this.round = i;
    const order = this.plan[i];
    this.ctx.usedContent.add(`hooks:${order.id}`);
    const twist = this.twists[i];
    const w = new HooksWorld(twist, () => this.ctx.random());
    const online = this.ids.filter((id) => this.isOnline(id)).length;
    this.builtFor = Math.max(2, online);
    w.hard = Number(process.env.HOOKS_HARD ?? Math.round((2 * i) / Math.max(1, this.plan.length - 1)));
    this.world = w;
    this.level = HK_LEVELS[order.id](w, this.builtFor);
    this.ids.forEach((id, k) => w.addHand(id, k, this.ids.length, this.bots.some((b) => b.id === id)));
    this.pairs = [];
    if (twist === "tied") for (let k = 0; k + 1 < this.ids.length; k += 2) this.pairs.push([k, k + 1]);
    w.pairs = this.pairs;
    // У головоломках боти лише помагають: інакше вони розв'язали б усе самі, бо знають відповідь
    // HOOKS_LAZY=off — боти працюють на повну й при людях (для перевірок)
    const people = process.env.HOOKS_LAZY !== "off" && this.ids.some((id) => !this.bots.some((b) => b.id === id));
    for (const b of this.bots) b.reset(order.brain && people ? this.bots.length : 0);
    this.progress = 0;
    this.result = null;
    this.note = null;
    this.noted.clear();
    this.noteAt = 0;
    this.crew();
    this.enter("brief", HK_TIMING.brief + (twist ? HK_TIMING.twist : 0), () => this.startWork());
    this.sendAll();
  }

  private startWork() {
    this.world!.open = true;
    this.workStarted = this.ctx.now();
    this.noteAt = this.ctx.now() + HK_TIMING.note;
    this.enter("work", (this.plan[this.round].time * 1000) / speed, () => this.finish(false));
  }

  private finish(ok: boolean) {
    if (this.phase !== "work") return;
    const w = this.world!;
    const order = this.plan[this.round];
    const now = this.ctx.now();
    const total = this.timer?.duration ?? 1;
    const left = Math.max(0, (this.timer?.endsAt ?? now) - now);
    const stars = ok ? hkStars(left / total) : 0;
    const mult = this.round === this.plan.length - 1 && this.plan.length > 1 ? HK_POINTS.finalMult : 1;
    const points = Math.round((ok ? HK_POINTS.done + HK_POINTS.star * stars : Math.min(1, this.progress) * HK_POINTS.partial) * mult);
    // «Золотий гак» — за корисну роботу, а не за розмахування порожньою рукою
    let best: Hand | null = null;
    for (const h of w.hands) if (h.work > 2 && (!best || h.work > best.work)) best = h;
    for (const h of w.hands) {
      const s = this.stats.get(h.id)!;
      s.work += h.work;
      s.drops += h.drops;
      s.slips += h.slips;
      s.loud = Math.max(s.loud, h.loud);
      if (points) this.ctx.addScore(h.id, points);
      h.want = false;
      h.jx = h.jy = 0;
    }
    if (best && ok) {
      this.stats.get(best.id)!.hooks++;
      this.ctx.addScore(best.id, HK_POINTS.hook * mult);
    }
    w.open = false;
    this.result = { order: order.id, ok, stars, progress: ok ? 1 : this.progress, took: Math.round((now - this.workStarted) / 100) / 10, points, best: ok ? (best?.id ?? null) : null };
    this.history = [...this.history, this.result];
    this.enter("result", HK_TIMING.result, () => {
      if (this.round + 1 < this.plan.length) this.startOrder(this.round + 1);
      else this.endGame();
    });
    this.sendAll();
  }

  private endGame() {
    this.world = null;
    this.level = null;
    this.scene = null;
    this.awards = this.computeAwards();
    this.enter("over", HK_TIMING.over, () => this.enter("final", null));
    this.sendAll();
  }

  private computeAwards(): HkAward[] {
    const out: HkAward[] = [];
    const give = (key: keyof Stats, min: number, a: Omit<HkAward, "playerId" | "text">, text: (n: number) => string) => {
      // Кожному — щонайбільше одна нагорода, щоб вистачило всім
      const free = [...this.stats].filter(([id, s]) => s[key] >= min && !out.some((x) => x.playerId === id)).sort((x, y) => y[1][key] - x[1][key])[0];
      if (free) out.push({ ...a, playerId: free[0], text: text(free[1][key]) });
    };
    give("hooks", 1, { id: "hook", emoji: "🪝", title: "Золотий гак" }, (n) => `найбільше роботи в замовленнях: ${n}`);
    give("work", 8, { id: "jack", emoji: "💪", title: "Живий домкрат" }, () => "тягне за себе, за сусіда й за того хлопця");
    give("drops", 2, { id: "drops", emoji: "🫳", title: "Руки-дірки" }, (n) => `кинуто з висоти: ${n}`);
    give("loud", 45, { id: "loud", emoji: "💥", title: "Гучний вхід" }, () => "найгучніший гуркіт зміни");
    give("idle", 25, { id: "idle", emoji: "🧘", title: "Духовний наставник" }, (n) => `секунд без діла: ${Math.round(n)}`);
    give("slips", 3, { id: "slips", emoji: "🧈", title: "Масляний магнат" }, (n) => `вислизнуло з рук: ${n}`);
    return out;
  }

  // ---------- Крок ----------

  private tick() {
    const now = this.ctx.now();
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTick) / 1000));
    this.lastTick = now;
    const w = this.world;
    const level = this.level;
    if (!w || !level) return;
    if (this.phase === "work") {
      for (const b of this.bots) b.update(w, level, this.bots);
      for (const h of w.hands) if (!h.away) this.stats.get(h.id)!.idle += h.thing || h.on || Math.hypot(h.jx, h.jy) > 0.1 ? 0 : dt;
    }
    w.step(dt, (d) => {
      const p = level.step(d);
      if (this.phase === "work") this.progress = p;
    });
    if (this.phase === "work") {
      this.watch(now);
      if (this.progress >= 1) this.finish(true);
    }
    if (w.version !== this.sceneV || !this.scene) this.publish();
    // Кадри на ТВ — 30 разів на секунду
    this.frameOdd = !this.frameOdd;
    if (this.frameOdd) return;
    this.streamFrame(w, level, now);
    this.sendAll();
  }

  private streamFrame(w: HooksWorld, level: Level, now: number) {
    const r = Math.round;
    const hold = level.hold?.() ?? null;
    const short = w.things.flatMap((t): [number, number, number][] => {
      const n = w.holders(t).length;
      return n && n < w.need(t) ? [[t.id, n, w.need(t)]] : [];
    });
    const frame: HkFrame = {
      t: r(now - this.startedAt),
      r: this.round,
      o: w.snapshot(),
      h: w.hands.map((h) => {
        const a = h.thing || h.on ? w.anchor(h) : h;
        return [r(h.x * 100), r(h.y * 100), h.away ? 3 : h.thing || h.on ? 2 : h.want ? 1 : 0, r(a.x * 100), r(a.y * 100), r(h.strain * 100)];
      }),
      ...(short.length ? { g: short } : {}),
      p: r(this.progress * 1000),
      ...(level.count ? { n: level.count() } : {}),
      k: hold === null || this.phase !== "work" ? -1 : r(hold * 100),
      ...(level.extra ? { x: level.extra() } : {}),
      e: w.takeEvents(),
    };
    this.ctx.stream(frame);
  }

  /** Ведучий підглядає, хто як працює */
  private watch(now: number) {
    if (now < this.noteAt) return;
    const w = this.world!;
    const say = (kind: HkNoteKind, who: string | null) => {
      const key = `${kind}:${who}`;
      if (this.noted.has(key)) return false;
      this.noted.add(key);
      this.note = { id: (this.note?.id ?? this.round * 100) + 1, kind, who };
      this.noteAt = now + HK_TIMING.note;
      this.publish();
      return true;
    };
    for (const h of w.hands) {
      if (h.away) continue;
      if (h.thing && h.strain > 0.95 && h.since > 2.5 && w.holders(h.thing).length < w.need(h.thing)) {
        if (say("heavy", h.id)) return;
      }
      if (h.drops >= 3 && say("drops", h.id)) return;
      if (h.idle > (this.plan[this.round].brain ? 25 : 11) && !this.bots.some((b) => b.id === h.id) && say("idle", h.id)) return;
      // Двоє тягнуть одне й те саме в різні боки
      const foe = h.thing && w.holders(h.thing).find((o) => o !== h && h.strain > 0.8 && o.strain > 0.8 && (h.x - w.anchor(h).x) * (o.x - w.anchor(o).x) < -0.6);
      if (foe && h.since > 1.5 && foe.since > 1.5 && say("tug", h.id)) return;
    }
    if (this.progress >= 0.5 && this.progress < 1) say("half", null);
  }

  // ---------- Службове ----------

  private isOnline(id: string) {
    return this.ctx.players().some((p) => p.id === id && p.connected);
  }

  /** Хтось зник — решта рук стає сильнішою, щоб замовлення не застрягло */
  private crew() {
    const w = this.world;
    if (!w) return;
    for (const h of w.hands) h.away = !this.isOnline(h.id);
    w.power = Math.max(1, this.builtFor / Math.max(1, w.hands.filter((h) => !h.away).length));
  }

  private enter(phase: HkPhase, ms: number | null, then?: () => void) {
    this.cancelTimer?.();
    this.cancelTimer = null;
    this.phase = phase;
    this.timer = ms === null ? null : { endsAt: this.ctx.now() + ms, duration: ms };
    if (ms !== null && then) this.cancelTimer = this.ctx.schedule(ms, then);
    this.publish();
  }

  private publish() {
    const w = this.world;
    if (w) {
      this.scene = w.scene();
      this.sceneV = w.version;
    }
    const order = this.phase === "intro" || this.phase === "over" || this.phase === "final" ? null : this.plan[this.round];
    this.ctx.setPublic({
      phase: this.phase,
      serverNow: this.ctx.now(),
      timer: this.timer,
      round: this.round,
      rounds: this.plan.length,
      order: order?.id ?? null,
      twist: order ? this.twists[this.round] : null,
      scene: this.scene,
      hands: this.ids.map((id, i) => ({ id, color: i % HK_COLORS.length })),
      pairs: this.pairs,
      result: this.result,
      history: this.history,
      note: this.note,
      awards: this.awards,
    });
  }

  private sendAll() {
    for (const id of this.ids) this.sendPrivate(id);
  }

  private sendPrivate(id: string) {
    const w = this.world;
    const h = w?.hands.find((x) => x.id === id);
    const t = h?.thing ?? h?.on;
    const view: HkPrivate = {
      color: this.ids.indexOf(id) % HK_COLORS.length,
      hold: w && t ? { name: t.name, look: t.look, hands: t.press ? 1 : w.holders(t).length, need: t.press ? 1 : w.need(t) } : null,
      slips: h?.slips ?? 0,
    };
    const key = JSON.stringify(view);
    if (this.sentPriv.get(id) === key) return;
    this.sentPriv.set(id, key);
    this.ctx.setPrivate(id, view);
  }
}

export const hooksGame: GameDefinition = {
  info: getGame("hooks")!,
  create: (ctx) => new HooksGame(ctx),
  library: () => HK_ORDERS.map((o) => `hooks:${o.id}`),
};
