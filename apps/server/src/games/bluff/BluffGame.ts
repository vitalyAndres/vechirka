import { albOptionSteal, albWordSteal } from "../albatross.ts";
import type { AlbPlan } from "@vechirka/shared";
import {
  BLUFF_LIE_MAX,
  BLUFF_SURE_FINE,
  BLUFF_SURE_TOKENS,
  getGame,
  type BluffAction,
  type BluffAward,
  type BluffQuestionData,
  type BluffPersonalResult,
  type BluffOption,
  type BluffPhase,
  type BluffPrivate,
  type BluffPublic,
  type BluffRevealStep,
} from "@vechirka/shared";
import type { GameContext, GameDefinition, GameInstance } from "../types.ts";
import { cleanText, normalizeAnswer, shuffle } from "../util.ts";
import { BLUFF_QUESTIONS, type BluffQuestion } from "./content.ts";

/** Тривалості фаз, мс. Винесені окремо, щоб тести могли їх змінювати. */
export const BLUFF_TIMING = {
  intro: 8000,
  roundIntro: 3500,
  write: 45_000,
  choose: 20_000,
  revealStep: 4500,
  revealTruth: 5500,
  scores: 6000,
  /** Пауза після того, як усі відповіли, перед наступною фазою */
  allDoneGrace: 800,
};

// Прискорення для локальних тестів: GAME_SPEED=4 робить усі паузи вчетверо коротшими.
const speed = Number(process.env.GAME_SPEED) || 1;
if (speed !== 1) for (const k of Object.keys(BLUFF_TIMING) as (keyof typeof BLUFF_TIMING)[]) BLUFF_TIMING[k] /= speed;

/** Питань у кожному раунді; множник очок = номер раунду */
export const BLUFF_ROUNDS = [3, 3, 1];
export const POINTS_TRUTH = 1000;
export const POINTS_FOOLED = 500;
/** Мінімум варіантів у фазі вибору (дорівнюємо «брехнею від гри») */
const MIN_OPTIONS = 4;
const TRUTH_ID = "truth";

interface Option extends BluffOption {
  isTruth: boolean;
  authors: string[];
  norm: string;
}

export class BluffGame implements GameInstance {
  private phase: BluffPhase = "intro";
  private questions: BluffQuestion[] = [];
  private qIndex = -1;
  private timer: { endsAt: number; duration: number } | null = null;
  private cancelTimer: (() => void) | null = null;

  private lies = new Map<string, string>(); // playerId → текст брехні
  private choices = new Map<string, string>(); // playerId → optionId
  /** Хто цього разу певен, і скільки печаток уже витрачено */
  private sure = new Set<string>();
  private sureUsed = new Map<string, number>();
  private errors = new Map<string, string>();
  private options: Option[] = [];
  private reveal: { steps: BluffRevealStep[]; current: number } | null = null;
  private gained: Record<string, number> = {};
  private results = new Map<string, BluffPersonalResult>();
  /** Статистика за гру для нагород */
  private stats = new Map<string, { fooled: number; truths: number; gotFooled: number }>();
  private awards: BluffAward[] = [];

  constructor(private ctx: GameContext<BluffPublic, BluffPrivate>) {}

  // ---------- Життєвий цикл ----------

  start() {
    this.questions = this.pickQuestions();
    for (const q of this.questions) this.ctx.usedContent.add(q.id);
    this.enter("intro", BLUFF_TIMING.intro, () => this.nextQuestion());
  }

  dispose() {
    this.cancelTimer?.();
    this.cancelTimer = null;
  }

  private pickQuestions(): BluffQuestion[] {
    const total = BLUFF_ROUNDS.reduce((a, b) => a + b, 0);
    const fromStore: BluffQuestion[] = this.ctx.content<BluffQuestionData>().map(({ id, data }) => ({ id, ...data }));
    // Якщо в базі замало питань — доповнюємо вбудованим набором.
    const all = fromStore.length >= total ? fromStore : [...fromStore, ...BLUFF_QUESTIONS.filter((q) => !fromStore.some((s) => s.id === q.id))];
    const fresh = all.filter((q) => !this.ctx.usedContent.has(q.id));
    // Якщо свіжих питань забракло — починаємо набір спочатку.
    const pool = fresh.length >= total ? fresh : all;
    if (pool === all) for (const q of all) this.ctx.usedContent.delete(q.id);
    return shuffle(pool, this.ctx.random).slice(0, total);
  }

  private get round(): number {
    let n = this.qIndex;
    for (let r = 0; r < BLUFF_ROUNDS.length; r++) {
      if (n < BLUFF_ROUNDS[r]) return r + 1;
      n -= BLUFF_ROUNDS[r];
    }
    return BLUFF_ROUNDS.length;
  }

  private isFirstInRound(): boolean {
    let n = this.qIndex;
    for (const count of BLUFF_ROUNDS) {
      if (n === 0) return true;
      if (n < count) return false;
      n -= count;
    }
    return false;
  }

  private get question(): BluffQuestion | undefined {
    return this.questions[this.qIndex];
  }

  /** Перехід у фазу з таймером */
  private enter(phase: BluffPhase, duration: number | null, onTimeout?: () => void) {
    this.cancelTimer?.();
    this.cancelTimer = null;
    this.phase = phase;
    if (duration !== null && onTimeout) {
      this.timer = { endsAt: this.ctx.now() + duration, duration };
      this.cancelTimer = this.ctx.schedule(duration, onTimeout);
    } else {
      this.timer = null;
    }
    this.publish();
  }

  private nextQuestion() {
    this.qIndex++;
    if (this.qIndex >= this.questions.length) return this.finish();
    this.lies.clear();
    this.choices.clear();
    this.sure.clear();
    this.errors.clear();
    this.options = [];
    this.reveal = null;
    this.gained = {};
    this.results.clear();
    if (this.isFirstInRound() && this.qIndex > 0) {
      this.enter("roundIntro", BLUFF_TIMING.roundIntro, () => this.startWrite());
    } else {
      this.startWrite();
    }
  }

  private startWrite() {
    this.enter("write", BLUFF_TIMING.write, () => this.startChoose());
  }

  private startChoose() {
    const q = this.question!;
    const byNorm = new Map<string, Option>();
    let n = 0;
    for (const [playerId, text] of this.lies) {
      const norm = normalizeAnswer(text);
      const existing = byNorm.get(norm);
      if (existing) existing.authors.push(playerId);
      else byNorm.set(norm, { id: `l${n++}`, text, isTruth: false, authors: [playerId], norm });
    }
    const truth: Option = { id: TRUTH_ID, text: q.answer, isTruth: true, authors: [], norm: normalizeAnswer(q.answer) };
    const options: Option[] = [...byNorm.values(), truth];

    // Доповнюємо «брехнею від гри», щоб було з чого обирати.
    const taken = new Set(options.map((o) => o.norm));
    for (const decoy of shuffle(q.decoys, this.ctx.random)) {
      if (options.length >= MIN_OPTIONS) break;
      const norm = normalizeAnswer(decoy);
      if (taken.has(norm)) continue;
      taken.add(norm);
      options.push({ id: `h${n++}`, text: decoy, isTruth: false, authors: [], norm });
    }

    this.options = shuffle(options, this.ctx.random);
    this.enter("choose", BLUFF_TIMING.choose, () => this.startReveal());
  }

  private startReveal() {
    const mult = this.round;
    const choosersOf = (id: string) => [...this.choices].filter(([, opt]) => opt === id).map(([pid]) => pid);

    const lieSteps: BluffRevealStep[] = [];
    for (const o of this.options) {
      if (o.isTruth) continue;
      const choosers = choosersOf(o.id);
      if (choosers.length === 0) continue; // нікого не обдурила — не показуємо
      const points: Record<string, number> = {};
      const sure = choosers.filter((id) => this.sure.has(id));
      // Штраф певних, але обдурених, дістається авторам брехні
      for (const a of o.authors) points[a] = POINTS_FOOLED * mult * choosers.length + Math.round((BLUFF_SURE_FINE * mult * sure.length) / o.authors.length);
      for (const id of sure) points[id] = (points[id] ?? 0) - BLUFF_SURE_FINE * mult;
      lieSteps.push({ optionId: o.id, text: o.text, isTruth: false, authors: o.authors, choosers, sure, points });
    }
    // Від найменш до найбільш успішної брехні — для інтриги.
    lieSteps.sort((a, b) => a.choosers.length - b.choosers.length);

    const truthChoosers = choosersOf(TRUTH_ID);
    const truthPoints: Record<string, number> = {};
    for (const p of truthChoosers) truthPoints[p] = POINTS_TRUTH * mult * (this.sure.has(p) ? 2 : 1);
    const steps = [
      ...lieSteps,
      { optionId: TRUTH_ID, text: this.question!.answer, isTruth: true, authors: [], choosers: truthChoosers, sure: truthChoosers.filter((id) => this.sure.has(id)), points: truthPoints },
    ];

    this.gained = {};
    for (const s of steps) for (const [pid, pts] of Object.entries(s.points)) this.gained[pid] = (this.gained[pid] ?? 0) + pts;

    this.results.clear();
    for (const p of this.ctx.players()) {
      const pickedId = this.choices.get(p.id);
      const picked = this.options.find((o) => o.id === pickedId);
      const mine = this.options.find((o) => o.authors.includes(p.id));
      const fooledCount = mine ? choosersOf(mine.id).length : 0;
      const result: BluffPersonalResult = {
        gained: this.gained[p.id] ?? 0,
        foundTruth: picked?.isTruth === true,
        pickedAuthors: picked && !picked.isTruth ? picked.authors : [],
        pickedHouse: !!picked && !picked.isTruth && picked.authors.length === 0,
        sure: this.sure.has(p.id),
        fooledCount,
      };
      this.results.set(p.id, result);
      const st = this.statsOf(p.id);
      st.fooled += fooledCount;
      if (result.foundTruth) st.truths++;
      if (picked && !picked.isTruth) st.gotFooled++;
    }

    this.reveal = { steps, current: 0 };
    this.showRevealStep();
  }

  private showRevealStep() {
    const r = this.reveal!;
    const step = r.steps[r.current];
    const duration = step.isTruth ? BLUFF_TIMING.revealTruth : BLUFF_TIMING.revealStep;
    this.enter("reveal", duration, () => {
      if (r.current < r.steps.length - 1) {
        r.current++;
        this.showRevealStep();
      } else {
        this.showScores();
      }
    });
  }

  private showScores() {
    for (const [pid, pts] of Object.entries(this.gained)) this.ctx.addScore(pid, pts);
    this.enter("scores", BLUFF_TIMING.scores, () => this.nextQuestion());
  }

  private statsOf(id: string) {
    let st = this.stats.get(id);
    if (!st) this.stats.set(id, (st = { fooled: 0, truths: 0, gotFooled: 0 }));
    return st;
  }

  private finish() {
    const best = (key: "fooled" | "truths" | "gotFooled") => {
      let winner: [string, number] | null = null;
      for (const p of this.ctx.players()) {
        const v = this.stats.get(p.id)?.[key] ?? 0;
        if (v > 0 && (!winner || v > winner[1])) winner = [p.id, v];
      }
      return winner;
    };
    const times = (n: number) => `${n} ${n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? "рази" : "разів"}`;
    this.awards = [];
    const liar = best("fooled");
    if (liar) this.awards.push({ id: "liar", emoji: "🤥", title: "Головний брехун", playerId: liar[0], text: `обдурено гравців: ${liar[1]}` });
    const det = best("truths");
    if (det) this.awards.push({ id: "detective", emoji: "🔍", title: "Детектив", playerId: det[0], text: `правду знайдено ${times(det[1])}` });
    const gull = best("gotFooled");
    if (gull) this.awards.push({ id: "gullible", emoji: "🐑", title: "Найдовірливіше серце", playerId: gull[0], text: `повірено в брехню ${times(gull[1])}` });
    this.enter("final", null);
  }

  // ---------- Дії гравців ----------

  onAction(playerId: string, raw: unknown) {
    const action = raw as BluffAction;
    if (!action || typeof action !== "object") return;
    if (!this.ctx.players().some((p) => p.id === playerId)) return;

    if (action.type === "lie" && this.phase === "write" && typeof action.text === "string") {
      this.submitLie(playerId, action.text);
    } else if (action.type === "choose" && this.phase === "choose" && typeof action.optionId === "string") {
      this.submitChoice(playerId, action.optionId, action.sure === true);
    }
  }

  private submitLie(playerId: string, rawText: string) {
    const text = cleanText(rawText, BLUFF_LIE_MAX);
    const q = this.question!;
    this.errors.delete(playerId);
    if (!text) {
      this.errors.set(playerId, "Напиши хоч щось 🙂");
    } else if ([q.answer, ...q.accept].some((a) => normalizeAnswer(a) === normalizeAnswer(text))) {
      this.errors.set(playerId, "Це правда! Вигадай щось інше 🤫");
    } else {
      this.lies.set(playerId, text);
    }
    this.publish();
    this.checkAllDone();
  }

  private sureLeft(id: string) {
    return BLUFF_SURE_TOKENS - (this.sureUsed.get(id) ?? 0);
  }

  /** Смішна брехня під час розкриття теж приносить бали — за сміх залу */
  laughable() {
    const step = this.phase === "reveal" ? this.reveal?.steps[this.reveal.current] : undefined;
    return step && step.authors.length ? { key: `bluff-${this.qIndex}-${step.optionId}`, authors: step.authors } : null;
  }

  private submitChoice(playerId: string, optionId: string, sure: boolean) {
    if (this.choices.has(playerId)) return;
    const option = this.options.find((o) => o.id === optionId);
    if (!option || option.authors.includes(playerId)) return;
    this.choices.set(playerId, optionId);
    if (sure && this.sureLeft(playerId) > 0) {
      this.sure.add(playerId);
      this.sureUsed.set(playerId, (this.sureUsed.get(playerId) ?? 0) + 1);
    }
    this.publish();
    this.checkAllDone();
  }

  onConnectionChange() {
    this.checkAllDone();
    this.publish();
  }

  /** Коли всі підключені гравці відповіли — не чекаємо таймера. */
  private checkAllDone() {
    if (this.phase !== "write" && this.phase !== "choose") return;
    const active = this.ctx.players().filter((p) => p.connected);
    if (active.length === 0) return;
    const done = this.phase === "write" ? this.lies : this.choices;
    if (!active.every((p) => done.has(p.id))) return;
    const next = this.phase === "write" ? () => this.startChoose() : () => this.startReveal();
    this.cancelTimer?.();
    this.cancelTimer = this.ctx.schedule(BLUFF_TIMING.allDoneGrace, next);
  }

  // ---------- Публікація стану ----------

  /** Западліст: під час письма підміняє слово, під час вибору ховає чужий варіант */
  albatross(): AlbPlan | null {
    if (this.phase === "write") return albWordSteal(this.ctx, this.timer, (id) => !this.lies.has(id));
    if (this.phase === "choose")
      return albOptionSteal(
        this.ctx,
        this.timer,
        (id) => !this.choices.has(id),
        () => this.options.map((o) => o.text),
        (id, i) => !this.options[i].authors.includes(id),
      );
    return null;
  }

  private publish() {
    const q = this.question;
    const showQuestion = q && this.phase !== "intro" && this.phase !== "roundIntro" && this.phase !== "final";
    const done =
      this.phase === "write" ? [...this.lies.keys()] : this.phase === "choose" ? [...this.choices.keys()] : [];

    this.ctx.setPublic({
      phase: this.phase,
      round: this.phase === "intro" ? 1 : this.round,
      totalRounds: BLUFF_ROUNDS.length,
      multiplier: this.phase === "intro" ? 1 : this.round,
      questionNumber: Math.max(1, this.qIndex + 1),
      totalQuestions: this.questions.length,
      question: showQuestion ? { text: q.text, category: q.category } : null,
      timer: this.timer,
      done,
      options:
        this.phase === "choose" || this.phase === "reveal" ? this.options.map(({ id, text }) => ({ id, text })) : [],
      reveal: this.phase === "reveal" && this.reveal ? { ...this.reveal, answer: q!.answer } : null,
      gained: this.phase === "scores" ? this.gained : {},
      awards: this.phase === "final" ? this.awards : [],
      serverNow: this.ctx.now(),
    });

    for (const p of this.ctx.players()) {
      const mine = this.options.find((o) => o.authors.includes(p.id));
      this.ctx.setPrivate(p.id, {
        myLie: this.lies.get(p.id) ?? null,
        myOptionId: mine?.id ?? null,
        myChoice: this.choices.get(p.id) ?? null,
        sureLeft: this.sureLeft(p.id),
        sure: this.sure.has(p.id),
        error: this.errors.get(p.id) ?? null,
        result: this.phase === "reveal" || this.phase === "scores" ? (this.results.get(p.id) ?? null) : null,
      });
    }
  }
}

export const bluffGame: GameDefinition = {
  info: getGame("bluff")!,
  create: (ctx) => new BluffGame(ctx),
};
