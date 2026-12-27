import {
  ALB_CONTACT_MS,
  WG_KINDS,
  WG_POINTS,
  WG_RUN_ITEMS,
  WG_TRAIN,
  getGame,
  type AlbPlan,
  type QuizQuestionData,
  type WgAward,
  type WgKind,
  type WgPhase,
  type WgPrivate,
  type WgPublic,
  type WgRunner,
} from "@vechirka/shared";
import type { GameContext, GameDefinition, GameInstance } from "../types.ts";
import { staleness, unseen } from "../seen.ts";
import { shuffle } from "../util.ts";
import { WG_QUESTIONS } from "./content.ts";
import { WG_SORTS, type WgSort } from "./sorts.ts";
import { Doors, WG_TRIAL_CLASSES, type Trial } from "./trials.ts";

/** Тривалості, мс */
export const WG_TIMING = {
  intro: 15_000,
  ask: 20_000,
  reveal: 5500,
  /** Провідниця кличе у вагон і каже правило */
  brief: 9000,
  /** Перше правило втечі довше: воно одне на всю гру */
  briefRun: 13_000,
  verdict: 5200,
  run: 12_000,
  step: 8500,
  exit: 8000,
};
const speed = Number(process.env.GAME_SPEED) || 1;
if (speed !== 1) for (const k of Object.keys(WG_TIMING) as (keyof typeof WG_TIMING)[]) WG_TIMING[k] /= speed;

/** Скільки питань до втечі */
export const wgStations = (mode: string | undefined) => (mode === "short" ? 4 : 7);
/** Темрява їсть вагони дедалі швидше */
export const wgDark = (wave: number) => [1, 2, 3, 3, 3][Math.min(4, wave - 1)];
const WAVES = 9;

interface Question {
  category: string;
  text: string;
  options: string[];
  correct: number;
}
interface Stats {
  right: number;
  survived: number;
  bets: number;
  knocks: number;
  swaps: number;
  sorted: number;
}
interface Runner extends WgRunner {
  sides: (0 | 1 | null)[];
  sentAt: number;
  right: number | null;
}

export class WagonGame implements GameInstance {
  private phase: WgPhase = "intro";
  private timer: { endsAt: number; duration: number } | null = null;
  private cancelTimer: (() => void) | null = null;

  private ids: string[] = [];
  private dead = new Set<string>();
  private station = 0;
  private stations = 7;
  private back: string[] = [];
  private question: Question | null = null;
  private picks = new Map<string, { i: number; at: number }>();
  /** Скільки станцій поспіль минулося без помилок */
  private calm = 0;
  private who: string[] = [];
  private why: WgPublic["why"] = null;
  private plan: WgKind[] = [];
  private trial: Trial | null = null;
  private trialEnds: (() => void)[] = [];
  private bets = new Map<string, string>();
  private knocked = new Set<string>();
  private knocks: { id: number; by: string }[] = [];
  private lost: string[] = [];
  private marks: Record<string, string> = {};
  private firstLost: string | null = null;

  private wave = 0;
  private sort: { pair: [string, string]; items: string[]; sides: (0 | 1)[] } | null = null;
  runners = new Map<string, Runner>();
  private dark = 0;
  private swaps: { ghost: string; victim: string }[] = [];
  private eaten: string[] = [];
  private ticket: string | null = null;
  private winner: string | null = null;

  private lampOut = 0;
  private gained = new Map<string, number>();
  private scored = new Map<string, number>();
  private stats = new Map<string, Stats>();
  private awards: WgAward[] = [];
  private sent = new Map<string, string>();

  constructor(private ctx: GameContext<WgPublic, WgPrivate>) {}

  start() {
    this.ids = this.ctx.players().map((p) => p.id);
    for (const id of this.ids) {
      this.stats.set(id, { right: 0, survived: 0, bets: 0, knocks: 0, swaps: 0, sorted: 0 });
      this.scored.set(id, 0);
    }
    this.stations = Number(process.env.WG_STATIONS) || wgStations(this.ctx.mode);
    // WG_PLAN=doors,feet — які вагони й у якому порядку (для перевірок)
    const forced = (process.env.WG_PLAN ?? "").split(",").filter((k): k is WgKind => (WG_KINDS as string[]).includes(k));
    this.plan = forced;
    this.enter("intro", WG_TIMING.intro, () => this.nextStation());
  }

  dispose() {
    this.cancelTimer?.();
    this.closeTrial();
  }

  // ---------- Дії ----------

  onAction(id: string, raw: unknown) {
    if (!raw || typeof raw !== "object" || !this.ids.includes(id)) return;
    const a = raw as Record<string, unknown>;
    switch (a.t) {
      case "answer":
        return this.answer(id, a.i);
      case "bet":
        return this.bet(id, a.id);
      case "trap":
        if (this.phase === "trial" && this.trial instanceof Doors) this.trial.trap(id, Number(a.i));
        return;
      case "knock":
        if (this.phase !== "trial" || !this.dead.has(id) || this.who.includes(id) || this.knocked.has(id)) return;
        this.knocked.add(id);
        this.stats.get(id)!.knocks++;
        this.knocks = [...this.knocks, { id: (this.knocks.at(-1)?.id ?? 0) + 1, by: id }].slice(-4);
        return this.publish();
      case "side":
        return this.toss(id, a.n, a.side);
      default:
        if (this.phase === "trial" && this.who.includes(id)) this.trial?.act(id, a);
    }
  }

  onConnectionChange(id: string) {
    if (this.phase === "trial") this.trial?.gone(id);
  }

  /** Западліст видовбує лампу: кілька секунд у вагоні темно, питання лишається тільки в телефонах */
  albatross(): AlbPlan | null {
    if (this.phase !== "ask" || !this.timer || this.timer.endsAt - this.ctx.now() < 9000) return null;
    const st = this.station;
    this.ctx.schedule(ALB_CONTACT_MS, () => {
      if (this.station !== st || this.phase !== "ask") return;
      this.lampOut++;
      this.publish();
    });
    return { kind: "peck", phone: null, el: "wg-lamp", at: [0.5, 0.06], pecks: 3, say: "Западліст видовбав лампу! Далі їдемо при свічках. Свічок нема." };
  }

  // ---------- Станції й питання ----------

  private get living() {
    return this.ids.filter((id) => !this.dead.has(id));
  }
  private auto(id: string) {
    const p = this.ctx.players().find((q) => q.id === id);
    return !p || !p.connected || !!p.bot;
  }
  private rnd = () => this.ctx.random();
  private better = (a: string, b: string) => this.scored.get(b)! - this.scored.get(a)!;

  private nextStation() {
    this.station++;
    this.gained = new Map();
    this.who = [];
    this.why = null;
    this.lost = [];
    this.marks = {};
    this.back = [];
    // Перевізнику потрібні пасажири: коли всі загинули зарано, квитки повертаються найкращим
    if (!this.living.length) {
      this.back = [...this.ids].sort(this.better).slice(0, Math.max(1, Math.floor(this.ids.length / 2)));
      for (const id of this.back) this.dead.delete(id);
    }
    this.picks.clear();
    this.question = this.pickQuestion();
    this.enter("ask", WG_TIMING.ask, () => this.reveal());
    const q = this.question;
    for (const id of this.ids)
      if (this.auto(id)) this.later((3000 + this.rnd() * 9000) / speed, () => this.phase === "ask" && this.question === q && this.answer(id, this.rnd() < 0.55 ? q.correct : Math.floor(this.rnd() * 4)));
  }

  private pickQuestion(): Question {
    const seen = this.ctx.usedContent;
    const stored = this.ctx.content<QuizQuestionData>();
    const builtIn = WG_QUESTIONS.map((q) => ({ id: q.id, data: { category: q.category, text: q.text, answer: q.answer, wrong: q.wrong, note: "" } }));
    const have = new Set(stored.map((c) => c.id));
    const fromDb = stored.filter((c) => !seen.has(c.id));
    const pool = fromDb.length ? fromDb : unseen(seen, [...stored, ...builtIn.filter((b) => !have.has(b.id))], 1, this.rnd);
    const c = pool[Math.floor(this.rnd() * pool.length)];
    seen.add(c.id);
    const options = shuffle([c.data.answer, ...c.data.wrong.slice(0, 3)], this.rnd);
    return { category: c.data.category, text: c.data.text, options, correct: options.indexOf(c.data.answer) };
  }

  private answer(id: string, i: unknown) {
    if (this.phase !== "ask" || this.picks.has(id) || !Number.isInteger(i) || (i as number) < 0 || (i as number) > 3) return;
    this.picks.set(id, { i: i as number, at: this.ctx.now() });
    if (this.picks.size === this.ids.length) this.reveal();
    else this.publish();
  }

  private reveal() {
    const q = this.question!;
    const ok = (id: string) => this.picks.get(id)?.i === q.correct;
    for (const id of this.ids)
      if (ok(id)) {
        this.stats.get(id)!.right++;
        this.give(id, WG_POINTS.right);
      }
    this.who = this.living.filter((id) => !ok(id));
    this.why = this.who.length ? "wrong" : null;
    const fast = this.living.filter(ok).sort((a, b) => this.picks.get(a)!.at - this.picks.get(b)!.at);
    if (this.ctx.mode === "wild" && fast.length > 1) {
      if (!this.who.length) this.why = "slow";
      this.who.push(fast.at(-1)!);
    }
    if (this.who.length) this.calm = 0;
    else if (++this.calm >= 2) {
      // Двічі поспіль ніхто не помилився: підозріло
      this.calm = 0;
      this.who = [...this.living];
      this.why = "check";
    }
    this.enter("reveal", WG_TIMING.reveal, () => (this.who.length ? this.brief() : this.afterStation()));
  }

  private afterStation() {
    const enough = this.station >= Math.ceil(this.stations * 0.6);
    if (this.station >= this.stations || (enough && this.living.length <= 1)) this.briefRun();
    else this.nextStation();
  }

  // ---------- Випробування ----------

  private nextKind(): WgKind {
    if (!this.plan.length) {
      const old = staleness(this.ctx.usedContent, [...WG_KINDS], (k) => `trial:${k}`);
      this.plan = shuffle([...WG_KINDS], this.rnd).sort((a, b) => old(a) - old(b));
    }
    const k = this.plan.shift()!;
    this.ctx.usedContent.add(`trial:${k}`);
    return k;
  }

  private brief() {
    this.closeTrial();
    this.bets.clear();
    // Далі рахуємо лише здобуте у вагоні: бали за відповідь уже показано
    this.gained = new Map();
    this.knocked.clear();
    this.knocks = [];
    const kind = this.nextKind();
    const open = this.trialEnds;
    const alive = () => this.trialEnds === open;
    this.trial = new WG_TRIAL_CLASSES[kind]({
      ids: this.who,
      watchers: this.ids.filter((id) => !this.who.includes(id)),
      random: this.rnd,
      now: () => this.ctx.now(),
      step: (ms, fn) => alive() && this.enter("trial", ms, fn),
      later: (ms, fn) => void open.push(this.ctx.schedule(ms, () => alive() && fn())),
      every: (ms, fn) => void open.push(this.ctx.every(ms, () => alive() && fn())),
      publish: () => alive() && this.publish(),
      tell: () => alive() && this.tellAll(),
      auto: (id) => this.auto(id),
      end: (dead, marks) => alive() && this.verdict(dead, marks),
      speed,
    });
    for (const id of this.ids)
      if (!this.who.includes(id) && this.auto(id)) this.later((1500 + this.rnd() * 6000) / speed, () => this.bet(id, this.rnd() < 0.2 ? "none" : this.who[Math.floor(this.rnd() * this.who.length)]));
    this.enter("brief", WG_TIMING.brief, () => this.trial!.start());
  }

  private closeTrial() {
    for (const stop of this.trialEnds) stop();
    this.trialEnds = [];
  }

  /** Ставки приймають, доки все щойно почалося */
  private get betting() {
    if (this.phase === "brief") return !!this.trial;
    return this.phase === "trial" && this.ctx.now() - this.trialAt < 7000 / speed;
  }
  private trialAt = 0;

  private bet(id: string, on: unknown) {
    if (!this.betting || this.who.includes(id) || (on !== "none" && !this.who.includes(on as string))) return;
    this.bets.set(id, on as string);
    this.publish();
  }

  private verdict(dead: string[], marks: Record<string, string>) {
    this.closeTrial();
    this.lost = dead;
    this.marks = marks;
    for (const id of this.who) {
      if (dead.includes(id)) {
        this.dead.add(id);
        this.firstLost ??= id;
      } else {
        this.stats.get(id)!.survived++;
        this.give(id, WG_POINTS.survive);
      }
    }
    for (const [id, on] of this.bets)
      if (on === "none" ? !dead.length : dead.includes(on)) {
        this.stats.get(id)!.bets++;
        this.give(id, WG_POINTS.bet);
      }
    const kind = this.trial!.kind;
    const extra = kind === "doors" ? this.who.length * 1300 : kind === "glass" ? 2500 : kind === "tunnel" ? 2500 : kind === "candle" ? 1500 : 0;
    this.enter("verdict", WG_TIMING.verdict + extra / speed, () => {
      this.trial = null;
      this.afterStation();
    });
  }

  // ---------- Утеча ----------

  private briefRun() {
    this.trial = null;
    this.who = [];
    this.lost = [];
    this.marks = {};
    this.question = null;
    this.gained = new Map();
    this.ticket = null;
    if (!this.living.length) this.dead.delete((this.ticket = [...this.ids].sort(this.better)[0]));
    const places = [5, 4, 4, 3];
    this.living.sort(this.better).forEach((id, i) => this.runners.set(id, this.runner(places[Math.min(i, 3)])));
    for (const id of this.ids) if (this.dead.has(id)) this.runners.set(id, this.runner(1));
    this.enter("brief", WG_TIMING.briefRun, () => this.nextWave());
  }
  private runner = (at: number): Runner => ({ at, step: 0, sides: [], sentAt: 0, right: null });

  private pickSort(): WgSort {
    const seen = this.ctx.usedContent;
    const pool = unseen(seen, WG_SORTS.filter((s) => this.ctx.adult || !s.adult), 1, this.rnd);
    const s = pool[Math.floor(this.rnd() * pool.length)];
    seen.add(s.id);
    return s;
  }

  private nextWave() {
    this.wave++;
    this.swaps = [];
    this.eaten = [];
    this.ticket = null;
    const s = this.pickSort();
    const nLeft = 1 + Math.floor(this.rnd() * (WG_RUN_ITEMS - 1));
    const take = (a: string[], n: number, side: 0 | 1) => shuffle(a, this.rnd).slice(0, n).map((t) => ({ t, side }));
    const items = shuffle([...take(s.left, nLeft, 0), ...take(s.right, WG_RUN_ITEMS - nLeft, 1)], this.rnd);
    this.sort = { pair: [s.a, s.b], items: items.map((x) => x.t), sides: items.map((x) => x.side) };
    for (const r of this.runners.values()) Object.assign(r, { sides: Array(WG_RUN_ITEMS).fill(null), sentAt: 0, right: null, step: 0 });
    this.enter("run", WG_TIMING.run, () => this.settle());
    const wave = this.wave;
    for (const id of this.ids)
      if (this.auto(id)) {
        const skill = 0.62 + ((this.ids.indexOf(id) * 37) % 20) / 100;
        for (let n = 0; n < WG_RUN_ITEMS; n++)
          this.later((2200 + n * 1500 + this.rnd() * 900) / speed, () => this.wave === wave && this.phase === "run" && this.toss(id, n, this.rnd() < skill ? this.sort!.sides[n] : 1 - this.sort!.sides[n]));
      }
  }

  private toss(id: string, n: unknown, side: unknown) {
    const r = this.runners.get(id);
    if (this.phase !== "run" || !r || (side !== 0 && side !== 1) || n !== r.sides.indexOf(null)) return;
    r.sides[n as number] = side;
    if (!r.sides.includes(null)) {
      r.sentAt = this.ctx.now();
      if ([...this.runners.values()].every((x) => x.sentAt)) return this.settle();
      return this.publish();
    }
    this.tellAll();
  }

  private settle() {
    const now = this.ctx.now();
    for (const [id, r] of this.runners) {
      r.right = r.sides.filter((s, i) => s === this.sort!.sides[i]).length;
      r.step = this.dead.has(id) ? r.right : Math.max(0, r.right - 1);
      r.at += r.step;
      r.sentAt ||= now + 1;
      this.stats.get(id)!.sorted += r.right;
      if (r.right) this.give(id, r.right * WG_POINTS.sort);
    }
    const ahead = (a: string, b: string) => this.runners.get(b)!.at - this.runners.get(a)!.at || this.runners.get(a)!.sentAt - this.runners.get(b)!.sentAt;
    const out = this.living.filter((id) => this.runners.get(id)!.at >= WG_TRAIN).sort(ahead)[0];
    if (out) return this.arrive(out);
    // Духи наздоганяють: кожен забирає квиток у найдальшого, кого дістав
    const spared = new Set<string>();
    for (const g of this.ids.filter((id) => this.dead.has(id)).sort(ahead)) {
      const gr = this.runners.get(g)!;
      const v = this.living.filter((id) => !spared.has(id) && this.runners.get(id)!.at <= gr.at).sort(ahead)[0];
      if (!v) continue;
      const vr = this.runners.get(v)!;
      gr.at = vr.at;
      vr.at -= 2;
      this.dead.delete(g);
      this.dead.add(v);
      spared.add(g);
      this.stats.get(g)!.swaps++;
      this.swaps.push({ ghost: g, victim: v });
    }
    this.dark += wgDark(this.wave);
    for (const id of this.living)
      if (this.runners.get(id)!.at <= this.dark) {
        this.dead.add(id);
        this.eaten.push(id);
      }
    if (!this.living.length) {
      // Останній квиток не горить: він летить до найближчого безбілетника. Щойно з'їдений його вже не спіймає
      const ghosts = this.ids.filter((id) => !this.eaten.includes(id));
      this.ticket = (ghosts.length ? ghosts : [...this.ids]).sort((a, b) => ahead(a, b) || this.better(a, b))[0];
      this.dead.delete(this.ticket);
      const r = this.runners.get(this.ticket)!;
      r.at = Math.max(r.at, this.dark + 2);
      if (r.at >= WG_TRAIN) return this.arrive(this.ticket);
    }
    const last = Math.min(...this.living.map((id) => this.runners.get(id)!.at));
    for (const id of this.ids) if (this.dead.has(id)) Object.assign(this.runners.get(id)!, { at: Math.max(this.dark - 1, Math.min(last - 1, this.runners.get(id)!.at)) });
    this.enter("step", WG_TIMING.step, () => (this.wave >= WAVES ? this.finishRun(this.living.sort(ahead)[0]) : this.nextWave()));
  }

  /** Локомотив! Але останнє сортування теж показуємо, перон зачекає. На локомотиві стоїть лише хтось один */
  private arrive(id: string) {
    for (const [x, r] of this.runners) r.at = x === id ? WG_TRAIN : Math.min(WG_TRAIN - 1, r.at);
    this.enter("step", WG_TIMING.step, () => this.finishRun(id));
  }

  private finishRun(id: string) {
    this.winner = id;
    this.runners.get(id)!.at = Math.max(WG_TRAIN, this.runners.get(id)!.at);
    const best = Math.max(...this.ids.filter((x) => x !== id).map((x) => this.scored.get(x)!));
    // Хто зійшов, той і виграв: виплата завжди виводить на перше місце
    this.give(id, Math.max(WG_POINTS.escape, best - this.scored.get(id)! + 50));
    this.awards = this.computeAwards();
    this.enter("exit", WG_TIMING.exit, () => this.enter("final", null));
  }

  private computeAwards(): WgAward[] {
    const out: WgAward[] = [{ id: "out", emoji: "🎫", title: "Квиток в один кінець", playerId: this.winner!, text: "єдина жива душа на пероні" }];
    const add = (key: keyof Stats, min: number, emoji: string, title: string, text: (n: number) => string) => {
      let top: [string, number] | null = null;
      for (const [id, s] of this.stats) if (s[key] >= min && (!top || s[key] > top[1])) top = [id, s[key]];
      if (top) out.push({ id: key, emoji, title, playerId: top[0], text: text(top[1]) });
    };
    add("survived", 2, "🧄", "Живучість", (n) => `пережито вагонів: ${n}`);
    add("swaps", 1, "👻", "Чужий квиток", (n) => `відібрано в живих: ${n}`);
    add("bets", 2, "🔮", "Ворожка з третього купе", (n) => `вгадано вироків: ${n}`);
    add("right", 3, "📖", "Знає забагато", (n) => `правильних відповідей: ${n}`);
    if (this.firstLost) out.push({ id: "first", emoji: "🪦", title: "Перша зупинка", playerId: this.firstLost, text: "далі — без квитка" });
    add("knocks", 2, "🖐️", "Гупало", (n) => `ударів у шибку: ${n}`);
    const seen = new Map<string, number>();
    return out.filter((a) => {
      const n = (seen.get(a.playerId) ?? 0) + 1;
      seen.set(a.playerId, n);
      return n <= 2;
    }).slice(0, 5);
  }

  // ---------- Службове ----------

  private give(id: string, pts: number) {
    this.ctx.addScore(id, pts);
    this.gained.set(id, (this.gained.get(id) ?? 0) + pts);
    this.scored.set(id, this.scored.get(id)! + pts);
  }

  private later(ms: number, fn: () => void) {
    this.ctx.schedule(ms, fn);
  }

  private enter(phase: WgPhase, ms: number | null, then?: () => void) {
    this.cancelTimer?.();
    this.cancelTimer = null;
    if (phase === "trial" && this.phase !== "trial") {
      this.trialAt = this.ctx.now();
      this.later(7000 / speed + 20, () => this.phase === "trial" && this.publish());
    }
    this.phase = phase;
    this.timer = ms === null ? null : { endsAt: this.ctx.now() + ms, duration: ms };
    if (ms !== null && then) this.cancelTimer = this.ctx.schedule(ms, then);
    this.publish();
  }

  private publish() {
    const q = this.question;
    const told = this.phase !== "ask";
    const s = this.sort;
    this.ctx.setPublic({
      phase: this.phase,
      serverNow: this.ctx.now(),
      timer: this.timer,
      order: this.ids,
      alive: Object.fromEntries(this.ids.map((id) => [id, !this.dead.has(id)])),
      station: this.station,
      stations: this.stations,
      back: this.back,
      question: q && (this.phase === "ask" || this.phase === "reveal") ? { category: q.category, text: q.text, options: q.options, correct: told ? q.correct : null, picks: told ? Object.fromEntries([...this.picks].map(([id, p]) => [id, p.i])) : {} } : null,
      done: this.phase === "ask" ? [...this.picks.keys()] : this.phase === "trial" ? [...(this.trial?.done ?? [])] : this.phase === "run" ? this.ids.filter((id) => this.runners.get(id)!.sentAt) : [],
      who: this.phase === "ask" ? [] : this.who,
      why: this.phase === "ask" ? null : this.why,
      trial: this.trial && (this.phase === "brief" || this.phase === "trial" || this.phase === "verdict") ? this.trial.view() : null,
      bets: this.bets.size,
      betting: this.betting,
      knocks: this.knocks,
      dead: this.phase === "verdict" ? this.lost : [],
      marks: this.phase === "verdict" ? this.marks : {},
      run: this.runners.size
        ? {
            wave: this.wave,
            pair: s?.pair ?? ["", ""],
            items: s?.items ?? [],
            sides: this.phase === "run" ? null : (s?.sides ?? null),
            at: Object.fromEntries([...this.runners].map(([id, r]) => [id, { at: r.at, step: r.step }])),
            dark: this.dark,
            swaps: this.swaps,
            eaten: this.eaten,
            ticket: this.ticket,
          }
        : null,
      winner: this.winner,
      lampOut: this.lampOut,
      gained: Object.fromEntries(this.gained),
      awards: this.awards,
    });
    this.tellAll();
  }

  private tellAll() {
    for (const id of this.ids) {
      const inTrial = this.who.includes(id);
      const r = this.runners.get(id);
      const view: WgPrivate = {
        alive: !this.dead.has(id),
        pick: this.picks.get(id)?.i ?? null,
        me: this.trial && inTrial && this.phase === "trial" ? this.trial.mine(id) : null,
        bet: this.bets.get(id) ?? null,
        trap: this.trial instanceof Doors ? (this.trial.traps.get(id) ?? null) : null,
        knock: this.phase === "trial" && !inTrial && this.dead.has(id) && !this.knocked.has(id),
        run: r ? { sides: r.sides, sent: !!r.sentAt, right: this.phase === "run" ? null : r.right } : null,
      };
      const key = JSON.stringify(view);
      if (this.sent.get(id) === key) continue;
      this.sent.set(id, key);
      this.ctx.setPrivate(id, view);
    }
  }
}

export const wagonGame: GameDefinition = {
  info: getGame("wagon")!,
  library: ({ stored }) => stored(),
  create: (ctx) => new WagonGame(ctx),
};
