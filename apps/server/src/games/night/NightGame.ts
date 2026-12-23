import { albOptionSteal } from "../albatross.ts";
import type { AlbPlan } from "@vechirka/shared";
import {
  NIGHT_DIRS,
  NIGHT_FLAMES,
  NIGHT_GHOST_STEPS,
  NIGHT_HAUNT_MS,
  NIGHT_POINTS,
  NIGHT_QUIZ,
  NIGHT_ROOMS,
  NIGHT_SPARKS,
  NIGHT_STEPS,
  NIGHT_YARD_TURNS,
  getGame,
  isNightQuiz,
  nightDistances,
  type NightAward,
  type NightDir,
  type NightDoorFamily,
  type NightOmen,
  type NightPhase,
  type NightPrivate,
  type NightPublic,
  type NightRoomKind,
  type NightTrialPrivate,
  type NightVerdict,
  type NightYardFrame,
  type QuizQuestionData,
} from "@vechirka/shared";
import type { GameContext, GameDefinition, GameInstance } from "../types.ts";
import { shuffle } from "../util.ts";
import { CLOSER_QUESTIONS } from "../closer/content.ts";
import { NIGHT_FINAL_CATEGORIES, NIGHT_QUESTIONS } from "./content.ts";
import { NIGHT_WHISPERS } from "./scenes.ts";
import { makeTrial, type Trial, type TrialOutcome } from "./trials.ts";
import { makeYard, moveYard, type Yard } from "./yard.ts";
import { staleness, unseen } from "../seen.ts";

const strangerKey = (c: { category: string }) => `stranger:${c.category}`;

/** Тривалості фаз, мс (самі випробування мають власний час — вони на реакцію) */
export const NIGHT_TIMING = {
  intro: 15_000,
  doors: 12_000,
  /** Найменше; довге правило й прикмета додають часу, щоб устигли прочитати й дослухати */
  enter: 7000,
  riddle: 17_000,
  dark: 24_000,
  stranger: 12_000,
  reveal: 4800,
  verdict: 8500,
  yardIntro: 15_000,
  plan: 14_000,
  /** Скільки триває один крок ходи; після ходи — ще пауза */
  step: 800,
  moveTail: 1300,
  allDoneGrace: 700,
  haunt: NIGHT_HAUNT_MS,
};

const speed = Number(process.env.GAME_SPEED) || 1;
if (speed !== 1) for (const k of Object.keys(NIGHT_TIMING) as (keyof typeof NIGHT_TIMING)[]) NIGHT_TIMING[k] /= speed;

export const NIGHT_HOURS = 7;
/** На якій годині можлива прикмета і з якою ймовірністю */
const OMEN_FROM = 2;
const OMEN_CHANCE = 0.55;

interface Question {
  category: string;
  text: string;
  options: string[];
  correct: number;
}

interface Stats {
  correct: number;
  passed: number;
  burned: number;
  revived: number;
  swaps: number;
  lanterns: number;
  diedAt: number | null;
  /** Двійник, якого не викрили */
  fooled: boolean;
}

const newStats = (): Stats => ({ correct: 0, passed: 0, burned: 0, revived: 0, swaps: 0, lanterns: 0, diedAt: null, fooled: false });

export class NightGame implements GameInstance {
  private phase: NightPhase = "intro";
  private timer: { endsAt: number; duration: number } | null = null;
  private cancelTimer: (() => void) | null = null;
  private cancelGrace: (() => void) | null = null;
  private cancelStage: (() => void) | null = null;
  private cancelTick: (() => void) | null = null;

  private flames: Record<string, number> = {};
  private sparks: Record<string, number> = {};
  private garlic = new Set<string>();
  private gained: Record<string, number> = {};

  private hour = 0;
  private deck: Record<NightDoorFamily, NightRoomKind[]>;
  private doors: NightRoomKind[] = [];
  private votes = new Map<string, number>();
  private opened: number | null = null;
  private whispers = new Map<string, string>();
  private room: NightRoomKind | null = null;
  private omen: NightOmen | null = null;
  private omens: NightOmen[] = [];
  private marked: string | null = null;

  private strangers = NIGHT_FINAL_CATEGORIES;
  private question: Question | null = null;
  private round = 0;
  private answers = new Map<string, number>();
  private answeredMs = new Map<string, number>();
  private askedAt = 0;
  private hits: Record<string, number> = {};
  /** Дух → жертва й до якого часу варіанти закриті */
  private haunts = new Map<string, { target: string; until: number }>();

  private trial: Trial | null = null;
  private verdict: NightVerdict | null = null;

  private yard: Yard | null = null;
  private turn = 0;
  private plans = new Map<string, NightDir[]>();
  private planned = new Set<string>();
  private frames: NightYardFrame[] = [];
  private moveAt = 0;

  private stats = new Map<string, Stats>();
  private awards: NightAward[] = [];

  constructor(
    private ctx: GameContext<NightPublic, NightPrivate>,
    /** Для тестів і показу: які кімнати й у якому порядку (незалежно від голосування) */
    private forced: NightRoomKind[] = [],
    private hours = NIGHT_HOURS,
    private withOmens = true,
  ) {
    this.deck = this.newDeck();
  }

  private newDeck(): Record<NightDoorFamily, NightRoomKind[]> {
    const all = shuffle(Object.keys(NIGHT_ROOMS) as NightRoomKind[], this.ctx.random);
    const of = (f: NightDoorFamily) => all.filter((k) => NIGHT_ROOMS[k].family === f);
    return { mind: of("mind"), skill: of("skill"), fate: of("fate") };
  }

  start() {
    for (const p of this.ctx.players()) {
      this.stats.set(p.id, newStats());
      this.flames[p.id] = NIGHT_FLAMES;
      this.sparks[p.id] = 0;
    }
    const old = staleness(this.ctx.usedContent, NIGHT_FINAL_CATEGORIES, strangerKey);
    this.strangers = shuffle(NIGHT_FINAL_CATEGORIES, this.ctx.random).sort((a, b) => old(a) - old(b));
    this.omens = shuffle<NightOmen>(["owl", "cat", "eye"], this.ctx.random);
    this.enter("intro", NIGHT_TIMING.intro, () => this.nextHour());
  }

  dispose() {
    this.cancelTimer?.();
    this.cancelGrace?.();
    this.cancelStage?.();
    this.cancelTick?.();
  }

  // ---------- Хто є хто ----------

  private ids() {
    return this.ctx.players().map((p) => p.id);
  }

  private isGhost = (id: string) => (this.flames[id] ?? 0) <= 0;

  private living() {
    return this.ids().filter((id) => !this.isGhost(id));
  }

  /** Хто грає в кімнаті: усі на зв'язку (якщо раптом нікого — усі) */
  private present() {
    const on = this.ctx.players().filter((p) => p.connected).map((p) => p.id);
    return on.length ? on : this.ids();
  }

  private pick<T>(list: readonly T[]): T {
    return list[Math.floor(this.ctx.random() * list.length)];
  }

  // ---------- Година: двері ----------

  private nextHour() {
    this.hour++;
    this.trial = null;
    this.verdict = null;
    this.question = null;
    this.room = null;
    this.opened = null;
    this.omen = null;
    this.marked = null;
    this.gained = {};
    this.votes.clear();
    if (this.hour > this.hours) return this.startYard();
    const families: NightDoorFamily[] = ["mind", "skill", "fate"];
    this.doors = shuffle(
      families.map((f) => {
        if (!this.deck[f].length) this.deck[f] = this.newDeck()[f];
        return this.deck[f][0];
      }),
      this.ctx.random,
    );
    this.whispers = new Map(this.ids().map((id) => [id, this.whisperFor(id)]));
    this.enter("doors", NIGHT_TIMING.doors, () => this.openDoor());
  }

  /** Живим — моторошна дрібниця, духам — правда про одні з дверей: вони вже всюди були */
  private whisperFor(id: string): string {
    if (this.isGhost(id)) {
      const i = Math.floor(this.ctx.random() * this.doors.length);
      return `За ${["першими", "другими", "третіми"][i]} дверима — «${NIGHT_ROOMS[this.doors[i]].title}». Живі цього не знають.`;
    }
    const others = this.ctx.players().filter((p) => p.id !== id);
    return this.pick(NIGHT_WHISPERS).replace("{n}", others.length ? this.pick(others).name : "Гапка");
  }

  private openDoor() {
    const tally = this.doors.map((_, i) => [...this.votes.values()].filter((v) => v === i).length);
    const max = Math.max(...tally);
    this.opened = this.pick(tally.flatMap((n, i) => (n === max ? [i] : [])));
    const kind = this.forced[this.hour - 1] ?? this.doors[this.opened];
    for (const f of Object.keys(this.deck) as NightDoorFamily[]) this.deck[f] = this.deck[f].filter((k) => k !== kind);
    this.room = kind;
    if (this.withOmens && this.hour >= OMEN_FROM && this.ctx.random() < OMEN_CHANCE) {
      this.omen = this.omens[this.hour % this.omens.length];
      if (this.omen === "eye") this.marked = this.pick(this.living());
    }
    const words = NIGHT_ROOMS[kind].rule.length * 55 + (this.omen ? 3500 : 0);
    this.enter("enter", Math.max(NIGHT_TIMING.enter, NIGHT_TIMING.enter * 0.45 + words / speed), () => this.runRoom());
  }

  private runRoom() {
    const kind = this.room!;
    this.gained = {};
    if (isNightQuiz(kind)) {
      this.round = 0;
      this.hits = {};
      this.answeredMs.clear();
      return this.nextQuestion();
    }
    this.trial = makeTrial(kind, this.present(), {
      now: () => this.ctx.now(),
      random: this.ctx.random,
      ghost: this.isGhost,
      fortune: () => {
        const q = this.pick(unseen(this.ctx.usedContent, CLOSER_QUESTIONS, 1, this.ctx.random, (x) => `fortune:${x.id}`));
        this.ctx.usedContent.add(`fortune:${q.id}`);
        return { text: q.text, unit: q.unit, answer: q.answer };
      },
    });
    this.trial.begin();
    this.runTrial();
  }

  // ---------- Питання ----------

  private pickQuestion(): Question {
    const seen = this.ctx.usedContent;
    const stored = this.ctx.content<QuizQuestionData>();
    const fromDb = stored.filter((c) => !seen.has(c.id));
    const builtIn = NIGHT_QUESTIONS.map((q) => ({
      id: q.id,
      data: { category: q.category, text: q.text, answer: q.answer, wrong: q.wrong, note: "" },
    }));
    // Нових з адмінки нема — беремо вбудовані, а далі — найдавніші
    const have = new Set(stored.map((c) => c.id));
    const pool = fromDb.length ? fromDb : unseen(seen, [...stored, ...builtIn.filter((b) => !have.has(b.id))], 1, this.ctx.random);
    const c = this.pick(pool);
    this.ctx.usedContent.add(c.id);
    const options = shuffle([c.data.answer, ...c.data.wrong.slice(0, 3)], this.ctx.random);
    return { category: c.data.category, text: c.data.text, options, correct: options.indexOf(c.data.answer) };
  }

  private strangerQuestion(): Question {
    const cat = this.strangers.shift()!;
    this.strangers.push(cat);
    this.ctx.usedContent.add(strangerKey(cat));
    const odd = this.pick(cat.no);
    const options = shuffle([odd, ...shuffle(cat.yes, this.ctx.random).slice(0, 3)], this.ctx.random);
    return { category: "Одне слово тут чуже", text: cat.category, options, correct: options.indexOf(odd) };
  }

  private nextQuestion() {
    const kind = this.room;
    if (!kind || !isNightQuiz(kind)) return;
    if (this.round >= NIGHT_QUIZ[kind].rounds) return this.endQuiz();
    this.round++;
    this.question = kind === "stranger" ? this.strangerQuestion() : this.pickQuestion();
    this.answers.clear();
    this.haunts.clear();
    this.askedAt = this.ctx.now();
    this.enter("question", NIGHT_TIMING[kind], () => this.endQuestion());
  }

  private endQuestion() {
    const q = this.question!;
    const wrong = new Set<string>();
    for (const id of this.ids()) {
      if (this.answers.get(id) !== q.correct) {
        wrong.add(id);
        continue;
      }
      this.hits[id] = (this.hits[id] ?? 0) + 1;
      this.stats.get(id)!.correct++;
      this.award(id, this.isGhost(id) ? NIGHT_POINTS.ghostAnswer : NIGHT_POINTS.answer);
    }
    for (const [g, h] of this.haunts) if (wrong.has(h.target)) this.award(g, NIGHT_POINTS.haunt);
    this.enter("reveal", NIGHT_TIMING.reveal, () => this.nextQuestion());
  }

  private endQuiz() {
    const kind = this.room;
    if (!kind || !isNightQuiz(kind)) return;
    const { need, rounds } = NIGHT_QUIZ[kind];
    const who = this.present();
    const hits = (id: string) => this.hits[id] ?? 0;
    const top = Math.max(...who.map(hits));
    // Найкращий — найбільше влучань, а серед рівних найшвидший
    const best = who.filter((id) => hits(id) === top && top > 0).sort((a, b) => (this.answeredMs.get(a) ?? 0) - (this.answeredMs.get(b) ?? 0))[0] ?? null;
    this.question = null;
    this.judgeRoom({ losers: who.filter((id) => hits(id) < need), results: Object.fromEntries(who.map((id) => [id, `${hits(id)} з ${rounds}`])), best }, who);
  }

  // ---------- Випробування ----------

  private runTrial() {
    const t = this.trial!;
    this.enter("trial", t.endsAt - this.ctx.now(), () => this.stageOver());
    // Показ закінчився — ховаємо підказки з екрана й відкриваємо введення
    if (t.inputAt > this.ctx.now()) this.cancelStage = this.ctx.schedule(t.inputAt - this.ctx.now(), () => this.refresh());
    if (t.tickMs)
      this.cancelTick = this.ctx.every(t.tickMs, () => {
        t.tick();
        this.refresh();
        this.checkTrialDone();
      });
  }

  private stageOver() {
    const t = this.trial!;
    if (t.next()) return this.runTrial();
    this.judgeRoom(t.resolve(), t.players);
  }

  private checkTrialDone() {
    const t = this.trial;
    if (t?.earlyEnd && this.phase === "trial") this.maybeAllDone(t.actors(), t.submitted.size, () => this.stageOver());
  }

  // ---------- Чиї вогники гаснуть ----------

  private judgeRoom(o: TrialOutcome, who: string[]) {
    const burned: Record<string, number> = {};
    const saved: string[] = [];
    const revived: string[] = [];
    const passed = o.passed ?? who.filter((id) => !o.losers.includes(id));
    const wasLiving = this.living();
    let pardoned: string | null = null;

    for (const id of o.losers.filter((x) => !this.isGhost(x))) {
      if (this.garlic.delete(id)) {
        saved.push(id);
        continue;
      }
      const cost = this.omen === "cat" || (this.omen === "eye" && this.marked === id) ? 2 : 1;
      burned[id] = Math.min(cost, this.flames[id]);
    }
    // Гапці потрібен хтось живий, щоб було кого лякати: якщо гаснуть усі — одного вона милує
    if (wasLiving.every((id) => (burned[id] ?? 0) >= this.flames[id])) {
      pardoned = this.pick(wasLiving);
      burned[pardoned] = this.flames[pardoned] - 1;
      if (!burned[pardoned]) delete burned[pardoned];
    }
    for (const [id, n] of Object.entries(burned)) {
      this.flames[id] -= n;
      this.stats.get(id)!.burned += n;
    }
    const died = wasLiving.filter((id) => this.isGhost(id));
    for (const id of died) {
      this.sparks[id] = 0;
      this.stats.get(id)!.diedAt ??= this.hour;
    }

    for (const id of passed) {
      const ghost = !wasLiving.includes(id);
      this.stats.get(id)!.passed++;
      this.award(id, (ghost ? NIGHT_POINTS.ghostPass : NIGHT_POINTS.pass) * (this.omen === "eye" && this.marked === id ? 3 : 1));
      if (!ghost) continue;
      this.sparks[id]++;
      if (this.sparks[id] < NIGHT_SPARKS) continue;
      this.sparks[id] = 0;
      this.flames[id] = 1;
      this.stats.get(id)!.revived++;
      revived.push(id);
    }
    if (this.room === "double" && o.best) this.stats.get(o.best)!.fooled = true;
    const garlic = o.best && !this.isGhost(o.best) && !this.garlic.has(o.best) ? o.best : null;
    if (garlic) this.garlic.add(garlic);

    this.verdict = { passed, burned, saved, died, revived, pardoned, garlic, results: o.results, note: o.note };
    this.enter("verdict", NIGHT_TIMING.verdict, () => this.nextHour());
  }

  // ---------- Подвір'я ----------

  private startYard() {
    this.hour = this.hours;
    this.yard = makeYard(
      this.living(),
      this.ids().filter((id) => this.isGhost(id)),
      this.ctx.random,
    );
    this.enter("yardIntro", NIGHT_TIMING.yardIntro, () => this.nextTurn());
  }

  private nextTurn() {
    const y = this.yard!;
    if (this.turn >= NIGHT_YARD_TURNS || !this.living().some((id) => y.pos[id])) return this.finish();
    this.turn++;
    this.plans.clear();
    this.planned.clear();
    this.frames = [];
    this.gained = {};
    this.enter("plan", NIGHT_TIMING.plan, () => this.move());
  }

  private move() {
    const y = this.yard!;
    // Ближче до світанку Мара поспішає
    const start: NightYardFrame = { pos: { ...y.pos }, mara: y.mara, flames: { ...this.flames }, events: [] };
    const steps = moveYard(y, this.plans, { flames: this.flames, garlic: this.garlic }, this.turn > NIGHT_YARD_TURNS / 2 ? 3 : 2);
    this.frames = [start, ...steps];
    this.gained = {};
    for (const e of this.frames.flatMap((f) => f.events)) {
      if (e.t === "gate") this.award(e.id, NIGHT_POINTS.gate[y.out.indexOf(e.id)] ?? NIGHT_POINTS.gate[NIGHT_POINTS.gate.length - 1]);
      if (e.t === "lantern") {
        this.stats.get(e.id)!.lanterns++;
        this.award(e.id, NIGHT_POINTS.lantern);
      }
      if (e.t === "swap") {
        this.stats.get(e.ghost)!.swaps++;
        this.stats.get(e.id)!.diedAt ??= this.hours + 1;
        this.award(e.ghost, NIGHT_POINTS.swap);
      }
      if (e.t === "hit") {
        this.stats.get(e.id)!.burned++;
        if (e.dead) this.stats.get(e.id)!.diedAt ??= this.hours + 1;
      }
    }
    this.moveAt = this.ctx.now();
    this.enter("move", NIGHT_TIMING.step * NIGHT_STEPS + NIGHT_TIMING.moveTail, () => this.nextTurn());
  }

  private maraDistance(id: string): number | null {
    const y = this.yard;
    if (!y || this.phase !== "plan" || this.isGhost(id) || !y.pos[id]) return null;
    const [mx, my] = y.mara;
    const d = nightDistances(y.cells, y.pos[id])[my][mx];
    return d >= 0 && d <= 6 ? d : null;
  }

  private finish() {
    this.gained = {};
    for (const id of this.living()) if (this.yard!.pos[id]) this.award(id, NIGHT_POINTS.outside);
    this.awards = this.computeAwards();
    this.enter("final", null);
  }

  private computeAwards(): NightAward[] {
    const out: NightAward[] = [];
    const s = [...this.stats];
    const best = (key: "correct" | "passed" | "revived" | "swaps" | "lanterns", min: number) =>
      s.filter(([, v]) => v[key] >= min).sort((a, b) => b[1][key] - a[1][key])[0];
    const first = this.yard?.out[0];
    if (first) out.push({ id: "gate", emoji: "🐓", title: "До перших півнів", playerId: first, text: "за воротами раніше за всіх" });
    const whole = s.filter(([, v]) => v.burned === 0);
    if (whole.length === 1) out.push({ id: "whole", emoji: "🕯️", title: "Незгасна свічка", playerId: whole[0][0], text: "жодного вогника не втрачено" });
    const back = best("revived", 1);
    if (back) out.push({ id: "back", emoji: "👻", title: "Туди й назад", playerId: back[0], text: `повернень із того світу: ${back[1].revived}` });
    const thief = best("swaps", 1);
    if (thief) out.push({ id: "thief", emoji: "🫳", title: "Чуже життя", playerId: thief[0], text: `забрано чужих свічок: ${thief[1].swaps}` });
    const fool = s.find(([, v]) => v.fooled);
    if (fool) out.push({ id: "double", emoji: "🎭", title: "Хто це був?", playerId: fool[0], text: "двійник, якого ніхто не викрив" });
    const sage = best("correct", 3);
    if (sage) out.push({ id: "sage", emoji: "📜", title: "Знає забагато", playerId: sage[0], text: `правильних відповідей: ${sage[1].correct}` });
    const dead = s.filter(([, v]) => v.diedAt !== null).sort((a, b) => a[1].diedAt! - b[1].diedAt!)[0];
    if (dead && dead[1].diedAt! <= this.hours) out.push({ id: "first", emoji: "🕸️", title: "Перша жертва", playerId: dead[0], text: `свічка згасла на ${dead[1].diedAt}-й годині` });
    const brave = best("passed", 4);
    if (brave) out.push({ id: "brave", emoji: "🧄", title: "Міцні нерви", playerId: brave[0], text: `кімнат пройдено: ${brave[1].passed}` });
    return out.slice(0, 6);
  }

  // ---------- Дії гравців ----------

  /** Западліст ховає варіант відповіді з телефона (у темряві варіантів на телефоні немає — нема що красти) */
  albatross(): AlbPlan | null {
    const q = this.question;
    if (this.phase !== "question" || !q || this.room === "dark") return null;
    return albOptionSteal(
      this.ctx,
      this.timer,
      (id) => this.stats.has(id) && !this.answers.has(id),
      () => q.options,
    );
  }

  onAction(playerId: string, raw: unknown) {
    if (!raw || typeof raw !== "object" || !this.stats.has(playerId)) return;
    const a = raw as Record<string, unknown>;

    if (a.type === "door" && this.phase === "doors") {
      const index = Number(a.index);
      if (!Number.isInteger(index) || index < 0 || index >= this.doors.length) return;
      this.votes.set(playerId, index);
      this.refresh();
      return this.maybeAllDone(this.ids(), this.votes.size, () => this.openDoor());
    }

    if (a.type === "answer" && this.phase === "question") {
      const index = Number(a.index);
      if (this.hauntOf(playerId)) return;
      if (this.answers.has(playerId) || !Number.isInteger(index) || index < 0 || index > 3) return;
      this.answers.set(playerId, index);
      this.answeredMs.set(playerId, (this.answeredMs.get(playerId) ?? 0) + this.ctx.now() - this.askedAt);
      this.refresh();
      return this.maybeAllDone(this.ids(), this.answers.size, () => this.endQuestion());
    }

    if (a.type === "haunt" && typeof a.target === "string") {
      if (!this.hauntable(playerId).includes(a.target)) return;
      this.haunts.set(playerId, { target: a.target, until: this.ctx.now() + NIGHT_TIMING.haunt });
      return this.refresh();
    }

    if (a.type === "trial" && this.phase === "trial" && this.trial?.canAct(playerId)) {
      this.trial.act(playerId, a.value);
      this.refresh();
      return this.checkTrialDone();
    }

    if (a.type === "plan" && this.phase === "plan" && this.yard?.pos[playerId] && !this.planned.has(playerId)) {
      const max = this.isGhost(playerId) ? NIGHT_GHOST_STEPS : NIGHT_STEPS;
      const steps = (Array.isArray(a.steps) ? a.steps : []).filter((s): s is NightDir => typeof s === "string" && Object.hasOwn(NIGHT_DIRS, s)).slice(0, max);
      this.plans.set(playerId, steps);
      if (a.done) this.planned.add(playerId);
      this.refresh();
      return this.maybeAllDone(Object.keys(this.yard.pos), this.planned.size, () => this.move());
    }
  }

  /** Кого дух ще може налякати: живих, що думають і яких ніхто не лякав. Раз за питання */
  private hauntable(id: string): string[] {
    if (this.phase !== "question" || !this.isGhost(id) || this.haunts.has(id)) return [];
    const taken = new Set([...this.haunts.values()].map((h) => h.target));
    return this.ctx
      .players()
      .filter((p) => p.connected && !this.isGhost(p.id) && !this.answers.has(p.id) && !taken.has(p.id))
      .map((p) => p.id);
  }

  private hauntOf(id: string): { by: string; until: number } | null {
    for (const [by, h] of this.haunts) if (h.target === id && this.ctx.now() < h.until) return { by, until: h.until };
    return null;
  }

  onConnectionChange() {
    if (this.phase === "doors") this.maybeAllDone(this.ids(), this.votes.size, () => this.openDoor());
    if (this.phase === "question") this.maybeAllDone(this.ids(), this.answers.size, () => this.endQuestion());
    if (this.phase === "plan") this.maybeAllDone(Object.keys(this.yard!.pos), this.planned.size, () => this.move());
    this.checkTrialDone();
    this.refresh();
  }

  /** Коли всі підключені з `who` зробили хід — завершуємо раніше */
  private maybeAllDone(who: string[], count: number, finish: () => void) {
    const connected = this.ctx.players().filter((p) => p.connected && who.includes(p.id)).length;
    if (connected > 0 && count >= connected && !this.cancelGrace) this.cancelGrace = this.ctx.schedule(NIGHT_TIMING.allDoneGrace, finish);
  }

  // ---------- Службове ----------

  private award(id: string, pts: number) {
    if (!pts) return;
    const sum = pts * (this.omen === "owl" && !this.yard ? 2 : 1);
    this.gained[id] = (this.gained[id] ?? 0) + sum;
    this.ctx.addScore(id, sum);
  }

  private enter(phase: NightPhase, ms: number | null, then?: () => void) {
    this.cancelTimer?.();
    this.cancelTimer = null;
    this.cancelGrace?.();
    this.cancelGrace = null;
    this.cancelStage?.();
    this.cancelStage = null;
    this.cancelTick?.();
    this.cancelTick = null;
    this.phase = phase;
    this.timer = ms === null ? null : { endsAt: this.ctx.now() + ms, duration: ms };
    if (ms !== null && then) this.cancelTimer = this.ctx.schedule(ms, then);
    this.refresh();
  }

  private refresh() {
    this.publish();
    this.sendPrivates();
  }

  private done(): string[] {
    if (this.phase === "doors") return [...this.votes.keys()];
    if (this.phase === "question") return [...this.answers.keys()];
    if (this.phase === "trial") return [...(this.trial?.submitted ?? [])];
    if (this.phase === "plan") return [...this.planned];
    return [];
  }

  private publish() {
    const q = this.question;
    const kind = this.room;
    const showQ = (this.phase === "question" || this.phase === "reveal") && q && kind && isNightQuiz(kind);
    const t = this.trial;
    const showTrial = t && (this.phase === "trial" || this.phase === "verdict");
    const stage = this.phase === "verdict" ? "result" : t && this.ctx.now() >= t.inputAt ? "input" : "show";
    const y = this.yard;
    this.ctx.setPublic({
      phase: this.phase,
      timer: this.timer,
      serverNow: this.ctx.now(),
      hour: this.hour,
      hours: this.hours,
      flames: { ...this.flames },
      sparks: { ...this.sparks },
      garlic: [...this.garlic],
      doors: this.phase === "doors" || this.phase === "enter" ? this.doors.map((k) => ({ sound: NIGHT_ROOMS[k].sound })) : [],
      votes: this.phase === "doors" || this.phase === "enter" ? Object.fromEntries(this.votes) : {},
      opened: this.opened,
      room: this.room,
      omen: this.omen,
      marked: this.marked,
      question: showQ
        ? {
            number: this.round,
            total: NIGHT_QUIZ[kind].rounds,
            category: q.category,
            text: q.text,
            options: q.options,
            correct: this.phase === "reveal" ? q.correct : null,
          }
        : null,
      hits: this.hits,
      done: this.done(),
      picks: this.phase === "reveal" ? Object.fromEntries(this.answers) : {},
      gained: this.gained,
      haunts: showQ ? [...this.haunts].map(([g, h]) => [g, h.target]) : [],
      trial: showTrial ? { kind: t.kind, inputAt: t.inputAt, endsAt: t.endsAt, ...t.tv(stage) } : null,
      verdict: this.phase === "verdict" ? this.verdict : null,
      yard: y
        ? {
            cells: y.cells,
            gate: y.gate,
            turn: this.turn,
            turns: NIGHT_YARD_TURNS,
            pos: y.pos,
            mara: y.mara,
            lanterns: y.lanterns,
            out: y.out,
            flash: this.turn % 3 === 1,
            frames: this.phase === "move" ? this.frames : [],
            moveAt: this.moveAt,
            stepMs: NIGHT_TIMING.step,
          }
        : null,
      awards: this.awards,
    });
  }

  private sendPrivates() {
    const t = this.trial;
    for (const p of this.ctx.players()) {
      let trial: NightTrialPrivate | null = null;
      if (t && this.phase === "trial") {
        trial = {
          kind: t.kind,
          role: t.players.includes(p.id) ? "player" : "watch",
          submitted: t.submitted.has(p.id),
          ...(t.players.includes(p.id) ? t.phone(p.id) : {}),
        };
      }
      this.ctx.setPrivate(p.id, {
        answer: this.answers.get(p.id) ?? null,
        vote: this.votes.get(p.id) ?? null,
        whisper: this.phase === "doors" ? (this.whispers.get(p.id) ?? null) : null,
        trial,
        plan: this.plans.get(p.id) ?? [],
        near: this.maraDistance(p.id),
        canHaunt: this.phase === "question" && this.isGhost(p.id) && !this.haunts.has(p.id) ? this.hauntable(p.id) : null,
        haunted: this.phase === "question" ? this.hauntOf(p.id) : null,
      });
    }
  }
}

function forcedFromEnv(): NightRoomKind[] {
  return (process.env.NIGHT_ROOMS ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter((s): s is NightRoomKind => s in NIGHT_ROOMS);
}

export const nightGame: GameDefinition = {
  info: getGame("night")!,
  // NIGHT_ROOMS=hide,hush — які кімнати відкривати (показ, перевірка); NIGHT_HOURS=4 — скільки годин; NIGHT_OMENS=none — без прикмет
  create: (ctx) => new NightGame(ctx, forcedFromEnv(), Number(process.env.NIGHT_HOURS) || NIGHT_HOURS, process.env.NIGHT_OMENS !== "none"),
  library: ({ stored }) => stored(),
};
