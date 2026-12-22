import { albOptionSteal } from "../albatross.ts";
import type { AlbPlan } from "@vechirka/shared";
import {
  NIGHT_ALIVE_START,
  NIGHT_HAUNT_MS,
  NIGHT_POINTS,
  NIGHT_TRACK,
  NIGHT_TRIALS,
  getGame,
  type NightAward,
  type NightFinalPublic,
  type NightPhase,
  type NightPrivate,
  type NightPublic,
  type NightTrialKind,
  type NightTrialPrivate,
  type QuizQuestionData,
} from "@vechirka/shared";
import type { GameContext, GameDefinition, GameInstance } from "../types.ts";
import { shuffle } from "../util.ts";
import { CLOSER_QUESTIONS } from "../closer/content.ts";
import { NIGHT_FINAL_CATEGORIES, NIGHT_QUESTIONS } from "./content.ts";
import { TRIAL_KINDS, makeTrial, type Trial, type TrialOutcome } from "./trials.ts";

/** Тривалості фаз, мс (самі випробування мають власний час — вони на реакцію) */
export const NIGHT_TIMING = {
  intro: 13_000,
  question: 20_000,
  reveal: 6000,
  trialIntro: 9000,
  trialResult: 7500,
  calm: 5000,
  finalIntro: 14_000,
  finalRound: 15_000,
  finalReveal: 6500,
  allDoneGrace: 700,
  haunt: NIGHT_HAUNT_MS,
};

const speed = Number(process.env.GAME_SPEED) || 1;
if (speed !== 1) for (const k of Object.keys(NIGHT_TIMING) as (keyof typeof NIGHT_TIMING)[]) NIGHT_TIMING[k] /= speed;

export const NIGHT_QUESTION_COUNT = 9;
export const NIGHT_FINAL_ROUNDS = 8;

interface Question {
  id: string;
  data: QuizQuestionData;
  options: string[];
  correct: number;
}

interface Stats {
  correct: number;
  ghostCorrect: number;
  survived: number;
  diedAt: number | null;
}

export class NightGame implements GameInstance {
  private phase: NightPhase = "intro";
  private timer: { endsAt: number; duration: number } | null = null;
  private cancelTimer: (() => void) | null = null;
  private cancelGrace: (() => void) | null = null;
  private cancelStage: (() => void) | null = null;

  private questions: Question[] = [];
  private qIdx = -1;
  private answers = new Map<string, number>();
  private picks: Record<string, number> = {};
  private gained: Record<string, number> = {};
  private ghosts = new Set<string>();
  /** Дух → жертва й до якого часу варіанти закриті */
  private haunts = new Map<string, { target: string; until: number }>();

  private trialQueue: NightTrialKind[] = [];
  private trial: Trial | null = null;
  private outcome: TrialOutcome | null = null;
  private victims: string[] = [];
  private losers: string[] = [];
  private pardoned: string | null = null;

  private final: NightFinalPublic | null = null;
  private finalCats = NIGHT_FINAL_CATEGORIES;
  private finalCorrect: number[] = [];
  private finalPicks = new Map<string, number[]>();
  private finalDone = new Set<string>();

  private stats = new Map<string, Stats>();
  private awards: NightAward[] = [];

  constructor(
    private ctx: GameContext<NightPublic, NightPrivate>,
    /** Для тестів і показу: порядок випробувань */
    forcedTrials?: NightTrialKind[],
    private questionCount = NIGHT_QUESTION_COUNT,
  ) {
    const rest = shuffle(
      TRIAL_KINDS.filter((k) => !forcedTrials?.includes(k)),
      ctx.random,
    );
    this.trialQueue = [...(forcedTrials ?? []), ...rest];
  }

  start() {
    for (const p of this.ctx.players()) this.stats.set(p.id, { correct: 0, ghostCorrect: 0, survived: 0, diedAt: null });
    this.questions = this.pickQuestions(this.questionCount);
    this.finalCats = shuffle(NIGHT_FINAL_CATEGORIES, this.ctx.random);
    this.enter("intro", NIGHT_TIMING.intro, () => this.nextQuestion());
  }

  dispose() {
    this.cancelTimer?.();
    this.cancelGrace?.();
    this.cancelStage?.();
  }

  private pickQuestions(need: number): Question[] {
    const fromDb = this.ctx.content<QuizQuestionData>().filter((c) => !this.ctx.usedContent.has(c.id));
    const builtIn = NIGHT_QUESTIONS.map((q) => ({
      id: q.id,
      data: { category: q.category, text: q.text, answer: q.answer, wrong: q.wrong, note: "" },
    }));
    let pool = shuffle(fromDb, this.ctx.random);
    if (pool.length < need) {
      const seen = new Set(pool.map((p) => p.data.text));
      const fresh = builtIn.filter((b) => !this.ctx.usedContent.has(b.id) && !seen.has(b.data.text));
      pool = [...pool, ...shuffle(fresh, this.ctx.random)];
    }
    // Усе вже траплялося — починаємо коло спочатку
    if (pool.length < need) pool = shuffle([...this.ctx.content<QuizQuestionData>(), ...builtIn], this.ctx.random);
    return pool.slice(0, need).map((c) => {
      this.ctx.usedContent.add(c.id);
      const options = shuffle([c.data.answer, ...c.data.wrong.slice(0, 3)], this.ctx.random);
      return { id: c.id, data: c.data, options, correct: options.indexOf(c.data.answer) };
    });
  }

  // ---------- Питання ----------

  private get question() {
    return this.questions[this.qIdx] ?? null;
  }

  private nextQuestion() {
    this.qIdx++;
    this.trial = null;
    this.outcome = null;
    this.victims = [];
    this.losers = [];
    if (!this.question) return this.startFinal();
    this.answers.clear();
    this.haunts.clear();
    this.picks = {};
    this.gained = {};
    this.enter("question", NIGHT_TIMING.question, () => this.endQuestion());
  }

  private endQuestion() {
    const q = this.question!;
    this.picks = Object.fromEntries(this.answers);
    this.gained = {};
    const wrong: string[] = [];
    for (const p of this.ctx.players()) {
      const ok = this.answers.get(p.id) === q.correct;
      const ghost = this.ghosts.has(p.id);
      if (ok) {
        const st = this.stats.get(p.id)!;
        st.correct++;
        if (ghost) st.ghostCorrect++;
        this.award(p.id, ghost ? NIGHT_POINTS.ghost : NIGHT_POINTS.alive);
      } else if (!ghost && p.connected) wrong.push(p.id);
    }
    for (const [g, h] of this.haunts) if (wrong.includes(h.target)) this.award(g, NIGHT_POINTS.haunt);
    this.victims = wrong;
    this.enter("reveal", NIGHT_TIMING.reveal, () => (this.victims.length ? this.startTrial() : this.enter("calm", NIGHT_TIMING.calm, () => this.nextQuestion())));
  }

  // ---------- Випробування ----------

  private startTrial() {
    const kind = this.trialQueue.shift() ?? TRIAL_KINDS[Math.floor(this.ctx.random() * TRIAL_KINDS.length)];
    this.trial = makeTrial(kind, this.victims, {
      now: () => this.ctx.now(),
      random: this.ctx.random,
      everyone: this.ctx.players().map((p) => p.id),
      fortune: () => {
        const q = CLOSER_QUESTIONS[Math.floor(this.ctx.random() * CLOSER_QUESTIONS.length)];
        return { text: q.text, unit: q.unit, answer: q.answer };
      },
    });
    this.outcome = null;
    this.enter("trialIntro", NIGHT_TIMING.trialIntro, () => this.runTrial());
  }

  private runTrial() {
    const t = this.trial!;
    t.begin();
    this.enter("trial", t.endsAt - this.ctx.now(), () => this.endTrial());
    // Показ закінчився — ховаємо підказки з екрана й відкриваємо введення
    if (t.showMs > 0) this.cancelStage = this.ctx.schedule(t.showMs, () => this.refresh());
  }

  private endTrial() {
    const t = this.trial!;
    this.outcome = t.resolve();
    // Гапці потрібен хтось живий, щоб було кого лякати: якщо гинуть усі живі — одного вона милує
    const alive = this.ctx.players().filter((p) => !this.ghosts.has(p.id));
    if (this.outcome.losers.length && alive.every((p) => this.outcome!.losers.includes(p.id))) {
      const tried = this.outcome.losers.filter((id) => t.submitted.has(id));
      const pool = tried.length ? tried : this.outcome.losers;
      const lucky = pool[Math.floor(this.ctx.random() * pool.length)];
      this.outcome.losers = this.outcome.losers.filter((id) => id !== lucky);
      this.pardoned = lucky;
      const who = this.ctx.players().find((p) => p.id === lucky)?.name ?? "";
      this.outcome.note = [this.outcome.note, `Гапка змилувалась — ${who} лишається серед живих`].filter(Boolean).join(". ");
    } else this.pardoned = null;
    this.losers = this.outcome.losers;
    this.gained = {};
    for (const id of t.players) {
      if (this.losers.includes(id)) {
        this.ghosts.add(id);
        this.stats.get(id)!.diedAt = this.qIdx;
      } else if (id !== this.pardoned) {
        this.stats.get(id)!.survived++;
        this.award(id, NIGHT_POINTS.survive);
      }
    }
    this.enter("trialResult", NIGHT_TIMING.trialResult, () => this.nextQuestion());
  }

  // ---------- Фінал: утеча до млина ----------

  private startFinal() {
    const pos: Record<string, number> = {};
    for (const p of this.ctx.players()) pos[p.id] = this.ghosts.has(p.id) ? 0 : NIGHT_ALIVE_START;
    this.final = { round: 0, category: "", words: [], correct: null, picks: {}, moves: {}, grabs: [], pos, winner: null };
    this.gained = {};
    this.enter("finalIntro", NIGHT_TIMING.finalIntro, () => this.finalRound());
  }

  private finalRound() {
    const f = this.final!;
    const cat = this.finalCats[f.round % this.finalCats.length];
    f.round++;
    const yes = 2 + Math.floor(this.ctx.random() * 3);
    const words = shuffle(
      [...shuffle(cat.yes, this.ctx.random).slice(0, yes).map((w) => ({ w, ok: true })), ...shuffle(cat.no, this.ctx.random).slice(0, 6 - yes).map((w) => ({ w, ok: false }))],
      this.ctx.random,
    );
    f.category = cat.category;
    f.words = words.map((x) => x.w);
    this.finalCorrect = words.flatMap((x, i) => (x.ok ? [i] : []));
    f.correct = null;
    f.picks = {};
    f.moves = {};
    f.grabs = [];
    this.finalPicks.clear();
    this.finalDone.clear();
    this.enter("finalRound", NIGHT_TIMING.finalRound, () => this.endFinalRound());
  }

  private endFinalRound() {
    const f = this.final!;
    f.correct = this.finalCorrect;
    f.picks = Object.fromEntries(this.finalPicks);
    const before = { ...f.pos };
    for (const p of this.ctx.players()) {
      const picks = this.finalPicks.get(p.id) ?? [];
      const move = picks.reduce((s, i) => s + (this.finalCorrect.includes(i) ? 1 : -1), 0);
      f.moves[p.id] = move;
      f.pos[p.id] = Math.max(0, Math.min(NIGHT_TRACK, f.pos[p.id] + move));
    }
    // Дух, що наздогнав живого (був позаду — тепер поруч чи попереду), краде в нього крок
    const grabbed = new Set<string>();
    for (const g of this.ctx.players().filter((p) => this.ghosts.has(p.id))) {
      const victim = this.ctx
        .players()
        .filter((p) => !this.ghosts.has(p.id) && !grabbed.has(p.id) && before[g.id] < before[p.id] && f.pos[g.id] >= f.pos[p.id] && f.pos[p.id] < NIGHT_TRACK)
        .sort((a, b) => f.pos[b.id] - f.pos[a.id])[0];
      if (!victim) continue;
      grabbed.add(victim.id);
      f.pos[victim.id] = Math.max(0, f.pos[victim.id] - 1);
      f.pos[g.id] = Math.min(NIGHT_TRACK, f.pos[g.id] + 1);
      f.grabs.push([g.id, victim.id]);
    }
    const top = Math.max(...Object.values(f.pos));
    if (top >= NIGHT_TRACK || f.round >= NIGHT_FINAL_ROUNDS) {
      const leaders = this.ctx.players().filter((p) => f.pos[p.id] === top);
      // Нічия: вище той, хто більше пройшов за останній раунд, далі — живі
      leaders.sort((a, b) => (f.moves[b.id] ?? 0) - (f.moves[a.id] ?? 0) || Number(this.ghosts.has(a.id)) - Number(this.ghosts.has(b.id)));
      f.winner = leaders[0]?.id ?? null;
    }
    this.enter("finalReveal", NIGHT_TIMING.finalReveal, () => (f.winner ? this.finish() : this.finalRound()));
  }

  private finish() {
    const f = this.final!;
    this.gained = {};
    for (const p of this.ctx.players()) this.award(p.id, p.id === f.winner ? NIGHT_POINTS.winner : f.pos[p.id] * NIGHT_POINTS.perStep);
    this.awards = this.computeAwards();
    this.enter("final", null);
  }

  private computeAwards(): NightAward[] {
    const out: NightAward[] = [];
    const s = [...this.stats];
    const best = (key: keyof Stats, min = 1) => s.filter(([, v]) => (v[key] as number) >= min).sort((a, b) => (b[1][key] as number) - (a[1][key] as number))[0];
    const enc = best("correct", 3);
    if (enc) out.push({ id: "encyclopedia", emoji: "📜", title: "Енциклопедія", playerId: enc[0], text: `${enc[1].correct} правильних відповідей` });
    const lives = best("survived", 2);
    if (lives) out.push({ id: "lives", emoji: "🐈‍⬛", title: "Дев'ять життів", playerId: lives[0], text: `пережито випробувань: ${lives[1].survived}` });
    const ghost = best("ghostCorrect", 2);
    if (ghost) out.push({ id: "ghost", emoji: "👻", title: "Неспокійний дух", playerId: ghost[0], text: `${ghost[1].ghostCorrect} правильних уже духом` });
    const first = s.filter(([, v]) => v.diedAt !== null).sort((a, b) => a[1].diedAt! - b[1].diedAt!)[0];
    if (first && first[1].diedAt! <= 2) out.push({ id: "first", emoji: "🕸️", title: "Перша жертва", playerId: first[0], text: `дух уже з ${first[1].diedAt! + 1}-го питання` });
    const untouched = s.filter(([id, v]) => !this.ghosts.has(id) && v.survived === 0);
    if (untouched.length === 1) out.push({ id: "untouched", emoji: "🛡️", title: "Недоторканність", playerId: untouched[0][0], text: "жодного випробування за ніч" });
    return out;
  }

  // ---------- Дії гравців ----------

  /** Западліст ховає варіант відповіді з телефона — серед ночі ще й птах шкодить */
  albatross(): AlbPlan | null {
    const q = this.question;
    if (this.phase !== "question" || !q) return null;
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

    if (a.type === "answer" && this.phase === "question") {
      const index = Number(a.index);
      if (this.hauntOf(playerId)) return;
      if (this.answers.has(playerId) || !Number.isInteger(index) || index < 0 || index > 3) return;
      this.answers.set(playerId, index);
      this.refresh();
      return this.maybeAllDone(
        this.ctx.players().map((p) => p.id),
        this.answers.size,
        () => this.endQuestion(),
      );
    }

    if (a.type === "haunt" && typeof a.target === "string") {
      if (!this.hauntable(playerId).includes(a.target)) return;
      this.haunts.set(playerId, { target: a.target, until: this.ctx.now() + NIGHT_TIMING.haunt });
      return this.refresh();
    }

    if (a.type === "trial" && this.phase === "trial" && this.trial?.canAct(playerId)) {
      this.trial.act(playerId, a.value);
      this.refresh();
      if (this.trial.earlyEnd) this.maybeAllDone(this.trial.actors(), this.trial.submitted.size, () => this.endTrial());
      return;
    }

    if (a.type === "final" && this.phase === "finalRound" && !this.finalDone.has(playerId)) {
      const words = this.final!.words.length;
      const picks = Array.isArray(a.picks) ? [...new Set(a.picks.map((x) => Math.round(Number(x))))].filter((i) => i >= 0 && i < words) : [];
      this.finalPicks.set(playerId, picks);
      if (a.done) this.finalDone.add(playerId);
      this.refresh();
      return this.maybeAllDone(
        this.ctx.players().map((p) => p.id),
        this.finalDone.size,
        () => this.endFinalRound(),
      );
    }
  }

  /** Кого дух ще може налякати: живих, що думають і яких ніхто не лякав. Раз за питання */
  private hauntable(id: string): string[] {
    if (this.phase !== "question" || !this.ghosts.has(id) || this.haunts.has(id)) return [];
    const taken = new Set([...this.haunts.values()].map((h) => h.target));
    return this.ctx
      .players()
      .filter((p) => p.connected && !this.ghosts.has(p.id) && !this.answers.has(p.id) && !taken.has(p.id))
      .map((p) => p.id);
  }

  private hauntOf(id: string): { by: string; until: number } | null {
    for (const [by, h] of this.haunts) if (h.target === id && this.ctx.now() < h.until) return { by, until: h.until };
    return null;
  }

  /** Ставка залу: хто переживе випробування (у «Котячому суді» вирішує сам зал — там без ставок) */
  wager() {
    const t = this.trial;
    if (!t || t.kind === "court" || !["trialIntro", "trial", "trialResult"].includes(this.phase)) return null;
    const bettors = this.ctx.players().map((p) => p.id).filter((id) => !t.players.includes(id));
    if (!bettors.length) return null;
    const solo = t.players.length === 1;
    const lost = (id: string) => this.losers.includes(id);
    return {
      key: `night-${this.qIdx}`,
      title: solo ? `${this.ctx.players().find((p) => p.id === t.players[0])?.name ?? "?"}: виживе чи ні?` : "Хто переживе випробування?",
      options: solo
        ? [
            { id: "live", label: "Виживе", emoji: "💪" },
            { id: "die", label: "Стане духом", emoji: "👻" },
          ]
        : t.players.map((id) => ({ id, label: this.ctx.players().find((p) => p.id === id)?.name ?? "?", playerId: id })),
      bettors,
      points: NIGHT_POINTS.bet,
      open: this.phase === "trialIntro",
      timer: this.phase === "trialIntro" ? this.timer : null,
      result: this.phase !== "trialResult" ? null : solo ? [lost(t.players[0]) ? "die" : "live"] : t.players.filter((id) => !lost(id)),
    };
  }

  onConnectionChange() {
    if (this.phase === "question") this.maybeAllDone(this.ctx.players().map((p) => p.id), this.answers.size, () => this.endQuestion());
    if (this.phase === "finalRound") this.maybeAllDone(this.ctx.players().map((p) => p.id), this.finalDone.size, () => this.endFinalRound());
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
    this.gained[id] = (this.gained[id] ?? 0) + pts;
    this.ctx.addScore(id, pts);
  }

  private enter(phase: NightPhase, ms: number | null, then?: () => void) {
    this.cancelTimer?.();
    this.cancelTimer = null;
    this.cancelGrace?.();
    this.cancelGrace = null;
    this.cancelStage?.();
    this.cancelStage = null;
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
    if (this.phase === "question") return [...this.answers.keys()];
    if (this.phase === "trial") return [...(this.trial?.submitted ?? [])];
    if (this.phase === "finalRound") return [...this.finalDone];
    return [];
  }

  private trialStage() {
    const t = this.trial!;
    if (this.phase === "trialResult") return "result" as const;
    return this.phase === "trial" && this.ctx.now() >= t.inputAt ? ("input" as const) : ("show" as const);
  }

  private publish() {
    const q = this.question;
    const showQ = this.phase === "question" || this.phase === "reveal";
    const t = this.trial;
    const showTrial = t && (this.phase === "trialIntro" || this.phase === "trial" || this.phase === "trialResult");
    const stage = showTrial ? this.trialStage() : "show";
    this.ctx.setPublic({
      phase: this.phase,
      timer: this.timer,
      serverNow: this.ctx.now(),
      ghosts: [...this.ghosts],
      question:
        q && showQ
          ? {
              number: this.qIdx + 1,
              total: this.questions.length,
              category: q.data.category,
              text: q.data.text,
              options: q.options,
              correct: this.phase === "reveal" ? q.correct : null,
            }
          : null,
      done: this.done(),
      picks: this.phase === "reveal" ? this.picks : {},
      gained: this.gained,
      trial: showTrial
        ? {
            kind: t.kind,
            inputAt: this.phase === "trialIntro" ? 0 : t.inputAt,
            endsAt: this.phase === "trialIntro" ? 0 : t.endsAt,
            ...(this.phase === "trialIntro" ? {} : t.tv(stage)),
            ...(this.phase === "trialResult" && this.outcome ? { results: this.outcome.results, note: this.outcome.note } : {}),
          }
        : null,
      haunts: this.phase === "question" || this.phase === "reveal" ? [...this.haunts].map(([g, h]) => [g, h.target]) : [],
      victims: this.victims,
      losers: this.phase === "trialResult" ? this.losers : [],
      pardoned: this.phase === "trialResult" ? this.pardoned : null,
      final: this.final,
      awards: this.awards,
    });
  }

  private sendPrivates() {
    const t = this.trial;
    for (const p of this.ctx.players()) {
      let trial: NightTrialPrivate | null = null;
      if (t && (this.phase === "trialIntro" || this.phase === "trial" || this.phase === "trialResult")) {
        trial = {
          kind: t.kind,
          role: t.players.includes(p.id) ? "player" : "watch",
          submitted: t.submitted.has(p.id),
          ...t.phone(p.id),
        };
      }
      this.ctx.setPrivate(p.id, {
        answer: this.answers.get(p.id) ?? null,
        trial,
        finalPicks: this.finalPicks.get(p.id) ?? [],
        canHaunt: this.phase === "question" && this.ghosts.has(p.id) && !this.haunts.has(p.id) ? this.hauntable(p.id) : null,
        haunted: this.phase === "question" ? this.hauntOf(p.id) : null,
      });
    }
  }
}

function forcedFromEnv(): NightTrialKind[] | undefined {
  const raw = process.env.NIGHT_TRIALS;
  if (!raw) return undefined;
  return raw
    .split(",")
    .map((s) => s.trim())
    .filter((s): s is NightTrialKind => s in NIGHT_TRIALS);
}

export const nightGame: GameDefinition = {
  info: getGame("night")!,
  // NIGHT_TRIALS=broom,keys — порядок випробувань (показ, перевірка); NIGHT_QUESTIONS=4 — скільки питань
  create: (ctx) => new NightGame(ctx, forcedFromEnv(), Number(process.env.NIGHT_QUESTIONS) || NIGHT_QUESTION_COUNT),
};
