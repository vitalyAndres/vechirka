import {
  ALB_CONTACT_MS,
  EYE,
  EYE_BETS,
  EYE_FOOD,
  EYE_TWISTS,
  EYE_VESSELS,
  eyeClean,
  eyeJudge,
  eyeLeft,
  eyeRevealPlan,
  eyeRope,
  eyeScrap,
  eyeSolve,
  eyeWedge,
  getGame,
  type AlbPlan,
  type EyeKind,
  type EyeMode,
  type EyePhase,
  type EyePrivate,
  type EyePublic,
  type EyeResult,
  type EyeTask,
  type EyeTwist,
} from "@vechirka/shared";
import type { GameContext, GameDefinition, GameInstance } from "../types.ts";
import { albHasTime, albVictim } from "../albatross.ts";
import { shuffle } from "../util.ts";
import { staleness } from "../seen.ts";

export const EYE_TIMING = {
  intro: 9000,
  twist: 5000,
  work: 30_000,
  split: 40_000,
  rush: 10_000,
  allDone: 1000,
  scores: 6500,
};
const speed = Number(process.env.GAME_SPEED) || 1;
if (speed !== 1) for (const k of Object.keys(EYE_TIMING) as (keyof typeof EYE_TIMING)[]) EYE_TIMING[k] /= speed;

const TWISTS = Object.keys(EYE_TWISTS) as EyeTwist[];
/** З чого складається вечеря: різні завдання не йдуть поспіль */
const MENUS: Record<EyeMode, EyeKind[][]> = {
  mix: [
    ["cut", "pour", "guess", "cut", "rope", "split", "pour", "cut"],
    ["cut", "rope", "pour", "guess", "cut", "split", "cut", "pour"],
    ["cut", "pour", "split", "cut", "guess", "pour", "rope", "cut"],
  ],
  knife: [["cut", "cut", "split", "cut", "rope", "cut", "split", "cut"]],
  wild: [["cut", "pour", "split", "guess", "cut", "rope", "pour", "cut"]],
};

interface Hand {
  v: number[] | null;
  bet: number;
  locked: boolean;
}
interface Stats {
  errs: number[];
  /** Сума відхилень зі знаком: щедра рука чи жаба */
  lean: number;
  exact: number;
  bets: number;
  spilled: number;
}

export class EyeGame implements GameInstance {
  private phase: EyePhase = "intro";
  private timer: EyePublic["timer"] = null;
  private cancelTimer: (() => void) | null = null;
  private roundTimers: (() => void)[] = [];
  private mode: EyeMode = "mix";
  private members: string[] = [];
  private round = 0;
  private menu: EyeKind[] = [];
  private twists = new Map<number, EyeTwist>();
  private twist: EyeTwist | null = null;
  private task: EyeTask | null = null;
  private target = 0;
  private darkAt: number | null = null;
  private hands = new Map<string, Hand>();
  private reveal: EyePublic["reveal"] = null;
  private gained = new Map<string, number>();
  private stats = new Map<string, Stats>();
  private awards: EyePublic["awards"] = [];
  private served = new Set<string>();

  constructor(private ctx: GameContext<EyePublic, EyePrivate>) {}

  start() {
    this.members = this.ctx.players().map((p) => p.id);
    for (const id of this.members) this.stats.set(id, { errs: [], lean: 0, exact: 0, bets: 0, spilled: 0 });
    const m = this.ctx.mode;
    this.mode = m === "knife" || m === "wild" ? m : "mix";
    this.menu = this.pick(MENUS[this.mode]);
    const forcedMenu = process.env.EYE_KINDS?.split(",") as EyeKind[] | undefined;
    if (forcedMenu) this.menu = this.menu.map((_, i) => forcedMenu[i % forcedMenu.length]);
    this.planTwists();
    this.enter("intro", EYE_TIMING.intro, () => this.nextRound());
  }

  dispose() {
    this.cancelTimer?.();
    for (const c of this.roundTimers) c();
  }

  private r = () => this.ctx.random();
  private pick<T>(list: readonly T[]): T {
    return list[Math.floor(this.r() * list.length)];
  }

  // ---------- Меню ----------

  private planTwists() {
    const forced = process.env.EYE_TWISTS?.split(",").map((t) => t.trim() as EyeTwist);
    if (forced) return forced.forEach((t, i) => TWISTS.includes(t) && this.fits(t, this.menu[i + 1]) && this.twists.set(i + 2, t));
    const all = this.menu.map((_, i) => i + 1).slice(1);
    const slots = this.mode === "wild" ? all : shuffle(all, this.r).slice(0, 4).sort((a, b) => a - b);
    let pool = shuffle(TWISTS, this.r);
    for (const s of slots) {
      let t = pool.find((x) => this.fits(x, this.menu[s - 1]));
      if (!t) {
        pool = shuffle(TWISTS, this.r);
        t = pool.find((x) => this.fits(x, this.menu[s - 1]) && this.twists.get(s - 1) !== x)!;
      }
      pool = pool.filter((x) => x !== t);
      this.twists.set(s, t);
    }
  }

  private fits(t: EyeTwist, kind: EyeKind | undefined) {
    if (!kind) return false;
    if (t === "spin") return kind === "cut" || kind === "split" || kind === "guess";
    if (t === "shaky") return kind === "cut" || kind === "rope";
    return true;
  }

  /** Некругле число подалі від половини та чверті: їх бачить кожен */
  private percent(lo: number, hi: number): number {
    for (;;) {
      const p = lo + Math.floor(this.r() * (hi - lo + 1));
      if ([25, 33, 50, 67, 75].every((x) => Math.abs(p - x) > 1) && Math.abs(p - 50) > 3) return p;
    }
  }

  /** Спершу те, чого ще не подавали; далі — що було найдавніше */
  private serve(list: string[], group: string): string {
    const old = staleness(this.ctx.usedContent, list, (x) => `eye:${group}:${x}`);
    const seen = (x: string) => Number(this.served.has(x)) * 10 + old(x);
    const id = shuffle(list, this.r).sort((a, b) => seen(a) - seen(b))[0];
    this.served.add(id);
    this.ctx.usedContent.add(`eye:${group}:${id}`);
    return id;
  }

  private cook(kind: EyeKind): { task: EyeTask; target: number } {
    const food = Object.keys(EYE_FOOD);
    const target = this.percent(13, 88);
    if (kind === "cut") {
      const id = this.serve([...food, "scrap", "scrap2"], "food");
      const it = EYE_FOOD[id];
      const rings = it?.rings ?? [eyeScrap(this.r)];
      return { target, task: { kind, item: it ? id : "scrap", title: `Відріж ${target}% ${it?.gen ?? "оцього"}`, target, rings } };
    }
    if (kind === "pour") {
      const id = this.serve(Object.keys(EYE_VESSELS), "vessel");
      return { target, task: { kind, item: id, title: `Налий рівно ${target}%`, target, rings: EYE_VESSELS[id].rings, flow: Math.round(17 + this.r() * 22) } };
    }
    if (kind === "rope") {
      const form = Math.floor(this.r() * 3);
      const item = form === 1 ? "shoelace" : "sausage";
      return { target, task: { kind, item, title: `Відріж ${target}% ${item === "sausage" ? "ковбаси" : "шнурка"}`, target, rings: [], path: eyeRope(form, this.r) } };
    }
    if (kind === "split") {
      const parts = this.r() < 0.6 ? 3 : 4;
      const id = this.serve(["pizza", "melon", "heart", "pear", "egg", "cloud", "star", "scrap"], "split");
      const it = EYE_FOOD[id];
      const rings = it?.rings ?? [eyeScrap(this.r)];
      // Ножі сходяться не посередині — інакше досить поділити кути
      const a = this.r() * 6.28;
      const c: [number, number] = [Math.round(500 + Math.cos(a) * 95), Math.round((id === "melon" ? 480 : 520) + Math.sin(a) * 95)];
      return { target: Math.round(1000 / parts) / 10, task: { kind, item: it ? id : "scrap", title: `Поділи ${it?.acc ?? "оце"} на ${parts} рівні частини`, target: Math.round(1000 / parts) / 10, rings, parts, center: c } };
    }
    if (this.r() < 0.5) {
      const n = 42 + Math.floor(this.r() * 26);
      const green = Math.round((n * target) / 100);
      const peas = shuffle(Array.from({ length: n }, (_, i) => (i < green ? "1" : "0")), this.r).join("");
      return { target: Math.round((green / n) * 1000) / 10, task: { kind, item: "peas", title: "Скільки відсотків горошин зелені?", target: null, rings: [], peas } };
    }
    const id = this.serve([...food, "scrap"], "food");
    const rings = EYE_FOOD[id]?.rings ?? [eyeScrap(this.r)];
    return { target, task: { kind, item: EYE_FOOD[id] ? id : "scrap", title: "Скільки відсотків зафарбовано?", target: null, rings, paint: eyeSolve(rings, Math.floor(this.r() * 360), target).map(Math.round) as EyeTask["paint"] } };
  }

  // ---------- Перебіг ----------

  private nextRound() {
    for (const c of this.roundTimers) c();
    this.roundTimers = [];
    this.reveal = null;
    this.task = null;
    this.darkAt = null;
    this.hands = new Map();
    this.round++;
    const kind = this.menu[this.round - 1];
    if (!kind) return this.finish();
    this.twist = this.twists.get(this.round) ?? null;
    const dish = this.cook(kind);
    const go = () => {
      this.task = dish.task;
      this.target = dish.task.paint ? Math.round(eyeLeft(dish.task.rings, dish.task.paint) * 10) / 10 : dish.target;
      this.work();
    };
    if (this.twist) this.enter("twist", EYE_TIMING.twist, go);
    else go();
  }

  private work() {
    const ms = this.twist === "rush" ? EYE_TIMING.rush : this.task!.kind === "split" ? EYE_TIMING.split : EYE_TIMING.work;
    if (this.twist === "dark") this.darkAt = this.ctx.now() + EYE.light;
    this.enter("work", ms, () => this.judge());
    for (const p of this.ctx.players()) if (p.bot && this.members.includes(p.id)) this.roundTimers.push(this.ctx.schedule(ms * (0.2 + this.r() * 0.5), () => this.botHand(p.id)));
  }

  /** Бот бачить не краще за людей: похибка здебільшого 2–10 пунктів */
  private botHand(id: string) {
    const t = this.task;
    if (this.phase !== "work" || !t || this.hands.get(id)?.locked) return;
    const off = (this.r() + this.r() + this.r() - 1.5) * (this.twist ? 22 : 15);
    const want = Math.max(3, Math.min(97, this.target + off));
    let v: number[];
    if (t.kind === "cut") v = eyeSolve(t.rings, this.r() * 360, want);
    else if (t.kind === "rope") v = [want / 100];
    else if (t.kind === "split") {
      // Чесно міряє перші частини, решту лишає на совість
      const from = this.r() * 360;
      v = [from];
      for (let i = 1; i < t.parts!; i++) {
        const need = 100 / t.parts! + (this.r() - 0.5) * 16;
        let a = 0;
        while (a < 350 && eyeWedge(t.rings, t.center!, v[i - 1], v[i - 1] + a) < need) a += 3;
        v.push(v[i - 1] + a);
      }
    } else v = [want];
    const clean = eyeClean(t, v);
    if (!clean) return;
    this.hands.set(id, { v: clean, bet: this.r() < 0.35 ? 1 : this.r() < 0.12 ? 2 : 0, locked: true });
    this.publish();
    this.checkDone();
  }

  private done = () => [...this.hands].filter(([, h]) => h.locked).map(([id]) => id);

  private checkDone() {
    if (this.phase !== "work" || !this.timer) return;
    const here = this.ctx.players().filter((p) => p.connected && this.members.includes(p.id));
    const done = this.done();
    if (!here.length || !here.every((p) => done.includes(p.id))) return;
    if (this.timer.endsAt - this.ctx.now() > EYE_TIMING.allDone) this.enter("work", EYE_TIMING.allDone, () => this.judge());
  }

  private judge() {
    for (const c of this.roundTimers) c();
    this.roundTimers = [];
    const t = this.task!;
    const here = this.members.filter((id) => this.ctx.players().some((p) => p.id === id));
    const rows = here.map((id) => {
      const h = this.hands.get(id);
      const res = h?.v ? eyeJudge(t, this.target, h.v) : null;
      return { id, h, v: h?.v ?? null, got: res?.got ?? [], err: res?.err ?? Infinity };
    });
    rows.sort((a, b) => a.err - b.err);
    const results: EyeResult[] = rows.map((r) => {
      const place = rows.findIndex((x) => x.err === r.err);
      const spilled = t.kind === "pour" && (r.got[0] ?? 0) > 100;
      let points = !r.v || spilled ? 0 : place === 0 ? EYE.best : Math.round((EYE.rest * Math.exp(-r.err / EYE.fade)) / 10) * 10;
      if (r.v && r.err <= EYE.exactErr) points += EYE.exact;
      if (this.twist === "rush") points = Math.round((points * 1.5) / 10) * 10;
      const bet = r.h?.bet ?? 0;
      const b = EYE_BETS[bet];
      const betWon = bet && r.v ? r.err <= b.err : null;
      if (betWon !== null) points += betWon ? b.win : -b.lose;
      const s = this.stats.get(r.id)!;
      if (r.v) {
        s.errs.push(r.err);
        if (t.kind !== "split") s.lean += r.got[0] - this.target;
        if (r.err <= EYE.exactErr) s.exact++;
        if (betWon) s.bets++;
        if (spilled) s.spilled++;
      }
      return { id: r.id, v: r.v, got: r.got, err: r.v ? r.err : 100, place, points, bet, betWon };
    });
    this.reveal = { target: this.target, results };
    this.darkAt = null;
    const plan = eyeRevealPlan(results.length);
    this.ctx.schedule(plan.last / speed, () => {
      for (const r of results) {
        if (!r.points) continue;
        this.ctx.addScore(r.id, r.points);
        this.gained.set(r.id, (this.gained.get(r.id) ?? 0) + r.points);
      }
    });
    this.enter("reveal", plan.total / speed, () => this.afterReveal());
  }

  private afterReveal() {
    if (this.round >= this.menu.length) return this.finish();
    if (this.round % EYE.scoresEvery) return this.nextRound();
    this.enter("scores", EYE_TIMING.scores, () => {
      this.gained = new Map();
      this.nextRound();
    });
  }

  private finish() {
    this.task = null;
    this.reveal = null;
    this.twist = null;
    const avg = (s: Stats) => s.errs.reduce((a, b) => a + b, 0) / Math.max(1, s.errs.length);
    const n = (x: number) => (Math.round(x * 10) / 10).toLocaleString("uk");
    const top = (score: (s: Stats) => number, min: number) => {
      let best: [string, number] | null = null;
      for (const [id, s] of this.stats) if (s.errs.length > 1 && score(s) >= min && (!best || score(s) > best[1])) best = [id, score(s)];
      return best;
    };
    const add = (hit: [string, number] | null, id: string, emoji: string, title: string, text: (x: number) => string) => hit && this.awards.push({ id, emoji, title, playerId: hit[0], text: text(hit[1]) });
    add(top((s) => 100 - avg(s), 0), "eye", "📐", "Лінійка замість ока", (x) => `похибка в середньому ${n(100 - x)} пункта`);
    add(top((s) => s.exact, 1), "exact", "⚖️", "Аптекарські ваги", (x) => `розрізів тютелька в тютельку: ${x}`);
    add(top((s) => s.lean / s.errs.length, 3), "generous", "🍲", "Щедра рука", (x) => `зайвого на порцію: ${n(x)}%`);
    add(top((s) => -s.lean / s.errs.length, 3), "greedy", "🐸", "Жаба душить", (x) => `недоклали на порцію: ${n(x)}%`);
    add(top((s) => s.spilled, 1), "spill", "🧽", "Швабра в подарунок", (x) => `перелито через край: ${x}`);
    add(top((s) => avg(s), 9), "axe", "🪓", "Сокира, а не ніж", (x) => `похибка в середньому ${n(x)} пункта`);
    this.enter("final", null);
  }

  // ---------- Дії ----------

  onAction(id: string, raw: unknown) {
    if (this.phase !== "work" || !this.task || !raw || typeof raw !== "object" || !this.members.includes(id)) return;
    const a = raw as { t?: unknown; v?: unknown; bet?: unknown };
    const h = this.hands.get(id) ?? { v: null, bet: 0, locked: false };
    if (h.locked) return;
    const v = a.v === undefined ? null : eyeClean(this.task, a.v);
    if (a.t === "set") {
      if (!v) return;
      // Налите назад не виллєш
      if (this.task.kind === "pour" && h.v && v[0] < h.v[0]) return;
      h.v = v;
    } else if (a.t === "bet") {
      if (!Number.isInteger(a.bet) || !EYE_BETS[a.bet as number]) return;
      h.bet = a.bet as number;
    } else if (a.t === "lock") {
      if (v && !(this.task.kind === "pour" && h.v && v[0] < h.v[0])) h.v = v;
      if (!h.v) return;
      h.locked = true;
    } else return;
    this.hands.set(id, h);
    this.sendPrivate(id);
    if (a.t !== "lock") return;
    this.publish();
    this.checkDone();
  }

  onConnectionChange() {
    this.checkDone();
  }

  /** Западліст смикає стіл: розріз, що ще не зафіксовано, з'їжджає */
  albatross(): AlbPlan | null {
    const t = this.task;
    if (this.phase !== "work" || !t || this.twist === "rush" || !albHasTime(this.ctx, this.timer, 6000)) return null;
    const v = albVictim(this.ctx, (id) => {
      const h = this.hands.get(id);
      return !!h?.v && !h.locked;
    });
    if (!v) return null;
    const round = this.round;
    this.ctx.schedule(ALB_CONTACT_MS, () => {
      const h = this.hands.get(v.id);
      if (this.phase !== "work" || this.round !== round || !h?.v || h.locked) return;
      const k = this.r() < 0.5 ? -1 : 1;
      if (t.kind === "cut") {
        const d = k * (60 + this.r() * 70);
        const [x1, y1, x2, y2] = h.v;
        const l = Math.hypot(x2 - x1, y2 - y1);
        h.v = [x1 - ((y2 - y1) / l) * d, y1 + ((x2 - x1) / l) * d, x2 - ((y2 - y1) / l) * d, y2 + ((x2 - x1) / l) * d];
      } else if (t.kind === "split") h.v = h.v.map((x, i) => (i ? x : (x + k * 28 + 360) % 360));
      else if (t.kind === "rope") h.v = [Math.max(0.02, Math.min(0.98, h.v[0] + k * 0.09))];
      else h.v = [Math.min(t.kind === "pour" ? 108 : 100, t.kind === "pour" ? h.v[0] + 7 : Math.max(0, h.v[0] + k * 9))];
      this.sendPrivate(v.id);
    });
    return { kind: "peck", phone: v.id, el: "eye-board", pecks: 2, say: `Западліст дзьобає порцію! ${v.name}, перевір, де тепер твій ніж.` };
  }

  // ---------- Службове ----------

  private enter(phase: EyePhase, ms: number | null, then?: () => void) {
    this.cancelTimer?.();
    this.cancelTimer = null;
    this.phase = phase;
    this.timer = ms === null ? null : { endsAt: this.ctx.now() + ms, duration: ms };
    if (ms !== null && then) this.cancelTimer = this.ctx.schedule(ms, then);
    this.publish();
    for (const id of this.members) this.sendPrivate(id);
  }

  private publish() {
    this.ctx.setPublic({
      phase: this.phase,
      mode: this.mode,
      serverNow: this.ctx.now(),
      timer: this.timer,
      round: this.round,
      total: this.menu.length,
      twist: this.twist,
      task: this.task,
      darkAt: this.darkAt,
      done: this.done(),
      reveal: this.phase === "reveal" ? this.reveal : null,
      gained: Object.fromEntries(this.gained),
      awards: this.awards,
    });
  }

  private sendPrivate(id: string) {
    const h = this.hands.get(id);
    this.ctx.setPrivate(id, { round: this.round, v: h?.v ?? null, bet: h?.bet ?? 0, locked: h?.locked ?? false });
  }
}

export const eyeGame: GameDefinition = { info: getGame("eye")!, create: (ctx) => new EyeGame(ctx) };
