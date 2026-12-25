import {
  ALB_CONTACT_MS,
  NIGHT,
  NIGHT_HOURS,
  NIGHT_POINTS,
  getGame,
  nightClock,
  nightRoom,
  type AlbPlan,
  type NightAward,
  type NightHour,
  type NightLog,
  type NightPhase,
  type NightPrivate,
  type NightPublic,
  type NightSpirit,
  type QuizQuestionData,
} from "@vechirka/shared";
import type { GameContext, GameDefinition, GameInstance } from "../types.ts";
import { unseen } from "../seen.ts";
import { shuffle } from "../util.ts";
import { NightBrain } from "./bot.ts";
import { NIGHT_QUESTIONS } from "./content.ts";
import { NightWorld, type NightHappening } from "./world.ts";

/** Тривалості, мс */
export const NIGHT_TIMING = {
  intro: 14_000,
  /** Б'є годинник: хто приходить і як від нього рятуватись */
  enter: 7000,
  hour: 45_000,
  rooster: 55_000,
  /** Загадка: прочитати й добігти */
  ask: 15_000,
  tell: 4500,
  after: 4500,
  crow: 6000,
};
const speed = Number(process.env.GAME_SPEED) || 1;
if (speed !== 1) for (const k of Object.keys(NIGHT_TIMING) as (keyof typeof NIGHT_TIMING)[]) NIGHT_TIMING[k] /= speed;

export const NIGHT_TICK = 1000 / 60;
const RIDDLES = 3;

interface Stats {
  lit: number;
  swaps: number;
  brewed: number;
  outs: number;
  right: number;
  hold: number;
  covered: number;
  robbed: number;
  best: number;
}
interface Question {
  category: string;
  text: string;
  options: string[];
  correct: number;
}

/** Ніч за годинами. NIGHT_PLAN=wind,mara+blud,riddle,rooster — задати свою (для перевірок) */
export function nightPlan(mode: string | undefined, rnd: () => number, env = process.env.NIGHT_PLAN): NightHour[][] {
  if (env)
    return env.split(",").map((h) => h.split("+").filter((k): k is NightHour => k in NIGHT_HOURS));
  const easy = shuffle<NightHour>(["mara", "zlydni"], rnd);
  const hard = shuffle<NightHour>(["viy", "upyr", "double"], rnd);
  if (mode === "short") return [[easy[0]], ["riddle"], [hard[0]], ["rooster"]];
  const last: NightHour[] = rnd() < 0.5 ? ["blud", easy[1]] : ["wind", easy[1]];
  return [["wind"], [easy[0]], mode === "wild" ? [hard[2]] : ["riddle"], [hard[0]], [hard[1]], last, ["rooster"]];
}

export class NightGame implements GameInstance {
  private phase: NightPhase = "intro";
  private timer: { endsAt: number; duration: number } | null = null;
  private cancelTimer: (() => void) | null = null;
  private stopLoop: (() => void) | null = null;

  private ids: string[] = [];
  private brains = new Map<string, NightBrain>();
  plan: NightHour[][] = [];
  hour = 0;
  world!: NightWorld;
  private log: NightLog[] = [];
  private logId = 0;
  private gained = new Map<string, number>();
  private question: Question | null = null;
  private asked = 0;
  private told = false;
  private picks: Record<string, number> = {};
  private stats = new Map<string, Stats>();
  private scored = new Map<string, number>();
  /** Дробові секунди з півнем: бали нараховуються цілими */
  private held = new Map<string, number>();
  private awards: NightAward[] = [];
  private firstOut: string | null = null;
  private lastTick = 0;
  private startedAt = 0;
  private ticks = 0;
  private sentPriv = new Map<string, string>();

  constructor(private ctx: GameContext<NightPublic, NightPrivate>) {}

  start() {
    const rnd = () => this.ctx.random();
    this.ids = this.ctx.players().map((p) => p.id);
    for (const id of this.ids) {
      this.stats.set(id, { lit: 0, swaps: 0, brewed: 0, outs: 0, right: 0, hold: 0, covered: 0, robbed: 0, best: 0 });
      this.brains.set(id, new NightBrain(id, rnd));
    }
    this.plan = nightPlan(this.ctx.mode, rnd);
    this.world = new NightWorld(this.ids, rnd);
    this.startedAt = this.lastTick = this.ctx.now();
    this.enter("intro", NIGHT_TIMING.intro, () => this.nextHour());
    this.stopLoop = this.ctx.every(NIGHT_TICK, () => this.tick());
  }

  dispose() {
    this.cancelTimer?.();
    this.stopLoop?.();
  }

  onAction(playerId: string, raw: unknown) {
    const p = this.world.get(playerId);
    if (!p || !raw || typeof raw !== "object" || !this.moving) return;
    const a = raw as { t?: unknown; x?: unknown; y?: unknown; on?: unknown };
    if (a.t === "joy") {
      const x = Number(a.x);
      const y = Number(a.y);
      if (!Number.isFinite(x) || !Number.isFinite(y)) return;
      const k = 1 / Math.max(1, Math.hypot(x, y));
      p.joy = { x: x * k, y: y * k };
    } else if (a.t === "cover") p.hold = a.on === true;
    else if (a.t === "blow" && this.phase === "hour") this.world.blow(p);
  }

  onConnectionChange(playerId: string) {
    const p = this.world.get(playerId);
    if (p) Object.assign(p, { joy: { x: 0, y: 0 }, hold: false });
  }

  /** Западліст вибиває шибку: у тій кімнаті за мить дмухне */
  albatross(): AlbPlan | null {
    const w = this.world;
    if (this.phase !== "hour" || !w.live || (w.gust && w.gust.phase !== "rest") || !this.timer || this.timer.endsAt - this.ctx.now() < 7000) return null;
    const room = Math.floor(this.ctx.random() * 4);
    const left = room === 0 || room === 2;
    const hour = this.hour;
    this.ctx.schedule(ALB_CONTACT_MS, () => {
      if (this.hour !== hour || this.phase !== "hour") return;
      w.draught(room);
    });
    return { kind: "peck", phone: null, el: "night-hut", at: [left ? 0.02 : 0.98, room < 2 ? 0.25 : 0.75], pecks: 3, say: "Западліст вибив Гапці шибку! Зараз потягне — затуляйте свічки." };
  }

  // ---------- Ніч ----------

  private get kinds(): NightHour[] {
    return this.plan[this.hour - 1] ?? [];
  }
  private get moving() {
    return this.phase === "enter" || this.phase === "hour" || this.phase === "after";
  }
  private auto(id: string) {
    const p = this.ctx.players().find((q) => q.id === id);
    return !p || !p.connected || !!p.bot;
  }

  private nextHour() {
    this.hour++;
    const k = this.kinds;
    const w = this.world;
    const riddle = k.includes("riddle");
    const rooster = k.includes("rooster");
    this.log = [];
    this.gained = new Map();
    this.question = null;
    this.asked = 0;
    this.told = false;
    w.prepare(!riddle && !rooster, rooster);
    this.relight();
    for (const b of this.brains.values()) b.reset();
    this.enter("enter", NIGHT_TIMING.enter, () => {
      if (riddle) this.ask();
      else {
        const spirits = k.filter((x): x is NightSpirit => x !== "riddle" && x !== "rooster");
        w.begin(rooster ? [...spirits, "mara"] : spirits);
        this.enter("hour", rooster ? NIGHT_TIMING.rooster : NIGHT_TIMING.hour, () => this.endHour());
      }
    });
  }

  /** Щогодини Гапка запалює згаслі свічки, доки живих не стане бодай дві третини: спершу найбіднішим */
  private relight() {
    const w = this.world;
    const need = Math.max(2, Math.ceil(this.ids.length * 0.66));
    const dead = w.people.filter((p) => !p.alive).sort((a, b) => (this.scored.get(a.id) ?? 0) - (this.scored.get(b.id) ?? 0));
    while (w.living.length < need && dead.length) w.revive(dead.shift()!);
  }

  private ask() {
    this.asked++;
    this.told = false;
    this.picks = {};
    this.question = this.pickQuestion();
    this.world.slam(false);
    this.world.begin([], true);
    this.enter("hour", NIGHT_TIMING.ask, () => this.tell());
  }

  private tell() {
    const w = this.world;
    const q = this.question!;
    this.told = true;
    w.slam(true);
    for (const p of w.people) this.picks[p.id] = nightRoom(p.x, p.y);
    const right = w.people.filter((p) => this.picks[p.id] === q.correct);
    const alone = right.length === 1 && w.people.length > 2;
    for (const p of w.people) {
      const ok = this.picks[p.id] === q.correct;
      if (ok) {
        this.stats.get(p.id)!.right++;
        this.give(p.id, (p.alive ? NIGHT_POINTS.right : NIGHT_POINTS.rightGhost) + (alone ? NIGHT_POINTS.alone : 0));
        if (!p.alive) w.revive(p);
      } else if (p.alive) {
        p.safe = 0;
        w.extinguish(p, "riddle");
        this.onOut(p.id);
      }
    }
    this.enter("hour", NIGHT_TIMING.tell, () => (this.asked >= RIDDLES ? this.endHour() : this.ask()));
  }

  private pickQuestion(): Question {
    const seen = this.ctx.usedContent;
    const rnd = () => this.ctx.random();
    const stored = this.ctx.content<QuizQuestionData>();
    const fromDb = stored.filter((c) => !seen.has(c.id));
    const builtIn = NIGHT_QUESTIONS.map((q) => ({ id: q.id, data: { category: q.category, text: q.text, answer: q.answer, wrong: q.wrong, note: "" } }));
    // Нових з адмінки нема — беремо вбудовані, а далі — найдавніші
    const have = new Set(stored.map((c) => c.id));
    const pool = fromDb.length ? fromDb : unseen(seen, [...stored, ...builtIn.filter((b) => !have.has(b.id))], 1, rnd);
    const c = pool[Math.floor(rnd() * pool.length)];
    seen.add(c.id);
    const options = shuffle([c.data.answer, ...c.data.wrong.slice(0, 3)], rnd);
    return { category: c.data.category, text: c.data.text, options, correct: options.indexOf(c.data.answer) };
  }

  private endHour() {
    const w = this.world;
    w.live = false;
    w.slam(false);
    // Годинник б'є — і нечисті як не було
    w.gust = null;
    w.spirits = [];
    const crow = this.kinds.includes("rooster");
    for (const p of w.living) this.give(p.id, crow ? NIGHT_POINTS.crowAlive : NIGHT_POINTS.alive);
    if (crow && w.rooster?.by) this.give(w.rooster.by, NIGHT_POINTS.crowHolder);
    if (this.hour >= this.plan.length) {
      this.awards = this.computeAwards();
      this.enter("crow", NIGHT_TIMING.crow, () => this.enter("final", null));
    } else this.enter("after", NIGHT_TIMING.after, () => this.nextHour());
  }

  private tick() {
    const now = this.ctx.now();
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTick) / 1000));
    this.lastTick = now;
    const w = this.world;
    if (this.phase === "final") return;
    if (this.moving) {
      const q = this.question;
      const riddle = this.phase === "hour" && q ? { key: `${this.hour}-${this.asked}`, correct: q.correct } : null;
      for (const [id, b] of this.brains) if (this.auto(id)) b.update(w, riddle);
      let dirty = false;
      for (const h of w.step(dt)) dirty = this.onHappening(h) || dirty;
      if (w.live) for (const p of w.living) {
        const s = this.stats.get(p.id)!;
        s.lit += dt;
        if (p.covered) s.covered += dt;
      }
      if (dirty || this.stale()) this.publish();
    }
    this.ticks++;
    if (this.ticks % 2) return;
    this.ctx.stream(w.frame(now - this.startedAt));
    if (this.ticks % 4 === 0) for (const id of this.ids) this.sendPrivate(id);
  }

  /** Торби, бажання котла чи півень змінились — ТВ має знати */
  private shown = "";
  private stale() {
    const w = this.world;
    const key = `${w.wish}|${w.rooster?.by}|${w.people.map((p) => (p.alive ? p.bag.length : "x")).join()}`;
    if (key === this.shown) return false;
    this.shown = key;
    return true;
  }

  private give(id: string, pts: number) {
    this.ctx.addScore(id, pts);
    this.gained.set(id, (this.gained.get(id) ?? 0) + pts);
    this.scored.set(id, (this.scored.get(id) ?? 0) + pts);
  }
  private say(e: Omit<NightLog, "id">) {
    this.log.push({ id: this.logId++, ...e });
  }
  private onOut(id: string) {
    this.stats.get(id)!.outs++;
    this.firstOut ??= id;
  }

  private onHappening(h: NightHappening): boolean {
    const st = this.stats.get(h.who)!;
    switch (h.kind) {
      case "hold": {
        const t = (this.held.get(h.who) ?? 0) + h.dt;
        const whole = Math.floor(t);
        this.held.set(h.who, t - whole);
        st.hold += h.dt;
        if (whole) this.give(h.who, whole * NIGHT_POINTS.hold);
        return whole > 0;
      }
      case "out":
        this.onOut(h.who);
        this.say(this.world.living.length ? { kind: "out", who: h.who, by: h.by } : { kind: "dark", who: h.who, by: h.by });
        return true;
      case "swap":
        this.onOut(h.from);
        st.swaps++;
        this.give(h.who, NIGHT_POINTS.swap);
        this.say({ kind: "swap", who: h.who, from: h.from });
        return true;
      case "spare":
        this.say({ kind: "spare", who: h.who });
        return true;
      case "brew":
        st.brewed += h.n;
        st.best = Math.max(st.best, h.n);
        this.give(h.who, NIGHT_POINTS.brew[h.n - 1] + h.wish * NIGHT_POINTS.wish);
        this.say({ kind: "brew", who: h.who, n: h.n });
        return true;
      case "steal":
        st.robbed++;
        this.say({ kind: "steal", who: h.who, n: st.robbed });
        return true;
      case "rooster":
        this.say({ kind: "rooster", who: h.who, from: h.from ?? undefined });
        return true;
      case "garlic":
        this.say({ kind: "garlic", who: h.who, by: h.by });
        return true;
      default:
        this.say({ kind: h.kind, who: h.who });
        return true;
    }
  }

  private computeAwards(): NightAward[] {
    const out: NightAward[] = [];
    const add = (key: keyof Stats, min: number, emoji: string, title: string, text: (n: number) => string) => {
      let top: [string, number] | null = null;
      for (const [id, s] of this.stats) if (s[key] >= min && (!top || s[key] > top[1])) top = [id, s[key]];
      if (top) out.push({ id: key, emoji, title, playerId: top[0], text: text(top[1]) });
    };
    add("hold", 5, "🐓", "Півняча няня", (n) => `секунд із півнем у руках: ${Math.round(n)}`);
    add("swaps", 2, "👻", "Чуже життя", (n) => `забрано чужих свічок: ${n}`);
    add("lit", 60, "🕯️", "Незгасна свічка", (n) => `секунд при своєму вогнику: ${Math.round(n)}`);
    add("brewed", 6, "🍄", "Учень відьми", (n) => `речей у котлі: ${n}`);
    add("right", 2, "🧠", "Знає забагато", (n) => `правильних кімнат: ${n}`);
    add("covered", 6, "🖐️", "Смажена долоня", (n) => `секунд над вогнем: ${Math.round(n)}`);
    add("robbed", 3, "🧺", "Годувальник злиднів", (n) => `речей витягнуто з торби: ${n}`);
    add("outs", 3, "💨", "Свічка на вітрі", (n) => `скільки разів гасло: ${n}`);
    if (this.firstOut) out.push({ id: "first", emoji: "🪦", title: "Перша жертва", playerId: this.firstOut, text: "ніч навіть не встигла початись" });
    // Кожному щонайбільше дві відзнаки, усього — п'ять
    const seen = new Map<string, number>();
    return out.filter((a) => {
      const n = (seen.get(a.playerId) ?? 0) + 1;
      seen.set(a.playerId, n);
      return n <= 2;
    }).slice(0, 5);
  }

  // ---------- Службове ----------

  private enter(phase: NightPhase, ms: number | null, then?: () => void) {
    this.cancelTimer?.();
    this.cancelTimer = null;
    this.phase = phase;
    if (!this.moving) for (const p of this.world.people) Object.assign(p, { joy: { x: 0, y: 0 }, hold: false });
    this.timer = ms === null ? null : { endsAt: this.ctx.now() + ms, duration: ms };
    if (ms !== null && then) this.cancelTimer = this.ctx.schedule(ms, then);
    this.publish();
  }

  private publish() {
    const w = this.world;
    const q = this.question;
    this.ctx.setPublic({
      phase: this.phase,
      serverNow: this.ctx.now(),
      timer: this.timer,
      hour: this.hour,
      hours: this.plan.length,
      clock: nightClock(Math.max(1, this.hour), 29 - this.plan.length),
      kinds: this.kinds,
      order: this.ids,
      alive: Object.fromEntries(w.people.map((p) => [p.id, p.alive])),
      bags: Object.fromEntries(w.people.map((p) => [p.id, p.bag.length])),
      sets: w.sets,
      wish: w.wish,
      gained: Object.fromEntries(this.gained),
      riddle: q && this.phase === "hour" ? { n: this.asked, of: RIDDLES, category: q.category, text: q.text, options: q.options, correct: this.told ? q.correct : null, picks: this.told ? this.picks : {} } : null,
      holder: w.rooster?.by ?? null,
      log: this.log.slice(-4),
      awards: this.awards,
    });
  }

  private sendPrivate(id: string) {
    const w = this.world;
    const p = w.get(id)!;
    const R = Math.round;
    const view: NightPrivate = p.alive
      ? { alive: true, palm: R(p.palm * 20) * 5, covered: p.covered, bag: p.bag, garlic: p.garlic, warn: this.phase === "hour" ? w.warn(p) : null, rooster: w.rooster?.by === id }
      : {
          alive: false,
          x: R(p.x),
          y: R(p.y),
          ready: p.cd <= 0,
          reach: w.living.some((q) => Math.hypot(q.x - p.x, q.y - p.y) < NIGHT.blowR),
          lights: w.living.map((q) => [q.n, R(q.x), R(q.y)]),
          spare: w.spare ? [R(w.spare.x), R(w.spare.y)] : null,
        };
    const key = JSON.stringify(view);
    if (this.sentPriv.get(id) === key) return;
    this.sentPriv.set(id, key);
    this.ctx.setPrivate(id, view);
  }
}

export const nightGame: GameDefinition = {
  info: getGame("night")!,
  library: ({ mode, stored }) => (mode === "wild" ? [] : stored()),
  create: (ctx) => new NightGame(ctx),
};
