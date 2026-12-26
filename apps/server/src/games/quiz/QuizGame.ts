import {
  ALB_CONTACT_MS,
  ALB_STEAL_SECONDS,
  type AlbPlan,
  FLASH_THEMES,
  QUIZ_BETS,
  QUIZ_JOKERS,
  QUIZ_KITE_FRIED,
  QUIZ_STREAK_MAX,
  QUIZ_STREAK_STEP,
  QUIZ_TWISTS,
  STROOP_COLORS,
  getGame,
  quizKitePoints,
  type QuizAward,
  type QuizBetLevel,
  type QuizJoker,
  type QuizPhase,
  type QuizPrivate,
  type QuizPublic,
  type QuizQuestionData,
  type QuizRevealView,
  type QuizRoundKind,
  type QuizTrapKind,
  type QuizTrapResult,
  type QuizTrapView,
  type QuizTwist,
  type StroopColor,
} from "@vechirka/shared";
import type { GameContext, GameDefinition, GameInstance } from "../types.ts";
import { shuffle } from "../util.ts";
import { QUIZ_QUESTIONS } from "./content.ts";
import { CROWD_EXTRAS, CROWD_QUESTIONS, CROWD_QUESTIONS_ADULT } from "./crowd.ts";
import { unseen } from "../seen.ts";

/** Тривалості, мс */
export const QUIZ_TIMING = {
  intro: 9000,
  roundIntro: 4000,
  trapIntro: 7000,
  twist: 4200,
  bet: 10_000,
  question: 12_000,
  /** Питання з фішечками, що заважають, — трохи довше */
  questionHard: 15_000,
  memoryShow: 4000,
  reveal: 7000,
  /** Пауза «Увага!» перед пасткою */
  trapReady: 1500,
  flashItem: 750,
  /** Після зникнення цілі ще приймаємо натискання (затримка мережі) */
  flashGrace: 250,
  stroop: 3500,
  /** Змій: блискавка б'є між kiteMin і kiteMax */
  kiteMin: 2600,
  kiteMax: 12_000,
  trapReveal: 5000,
  scores: 6500,
  allDoneGrace: 700,
};

const speed = Number(process.env.GAME_SPEED) || 1;
if (speed !== 1) for (const k of Object.keys(QUIZ_TIMING) as (keyof typeof QUIZ_TIMING)[]) QUIZ_TIMING[k] /= speed;

export const QUIZ_POINTS = {
  base: 500,
  speedBonus: 500,
  theft: 300,
  flash: [500, 400, 320, 260, 220, 200, 200, 200],
  flashEarly: -300,
  stroopBase: 200,
  stroopSpeed: 300,
  stroopWrong: -200,
  /** Збіг із більшістю в питанні про компанію */
  crowd: 800,
};

const HARD_TWISTS: QuizTwist[] = ["runaway", "fog", "memory"];

interface Round {
  kind: QuizRoundKind;
  title: string;
  multiplier: number;
  steps: Step[];
}

type Step = { type: "question"; twist: QuizTwist | null; crowd?: boolean } | { type: "trap"; kind: QuizTrapKind };

interface Question {
  id: string;
  data: QuizQuestionData;
  options: string[];
  /** −1 — питання про компанію: правильне визначить більшість */
  correct: number;
}

interface Answer {
  option: number;
  at: number;
}

interface TrapState {
  view: QuizTrapView;
  /** flash: вікно, коли натискати правильно */
  window?: { from: number; to: number };
  presses: Map<string, { at: number; result: "ok" | "early" | "late" | "wrong" | "fried" }>;
  /** Змій: коли вдарить блискавка (телефонам про це не кажемо) */
  strikeAt?: number;
}

const round10 = (n: number) => Math.round(n / 10) * 10;

/** Скільки фішечок у грі: частіше дві, іноді одна чи три */
export function pickTwists(random: () => number): QuizTwist[] {
  const r = random();
  const count = r < 0.2 ? 1 : r < 0.7 ? 2 : 3;
  return shuffle(Object.keys(QUIZ_TWISTS) as QuizTwist[], random).slice(0, count);
}

export class QuizGame implements GameInstance {
  private phase: QuizPhase = "intro";
  private timer: { endsAt: number; duration: number } | null = null;
  private cancelTimer: (() => void) | null = null;
  private cancelGrace: (() => void) | null = null;

  private rounds: Round[] = [];
  private roundIdx = -1;
  private stepIdx = -1;
  private questions: Question[] = [];
  private qNext = 0;
  private twists: QuizTwist[] = [];

  private question: Question | null = null;
  private twist: QuizTwist | null = null;
  private multiplier = 1;
  private questionStart = 0;
  private hideAt: number | null = null;
  private handicapped: string[] = [];
  private orders = new Map<string, number[]>();
  private answers = new Map<string, Answer>();
  private bets = new Map<string, QuizBetLevel>();
  private streaks = new Map<string, number>();
  private jokersUsed = new Map<string, Set<QuizJoker>>();
  /** Підказки на поточне питання: ✂️ — прибрані варіанти, 👀 — хто підглядає */
  private cuts = new Map<string, number[]>();
  private peeking = new Set<string>();
  private reveal: QuizRevealView | null = null;

  private trap: TrapState | null = null;
  private trapResult: QuizTrapResult | null = null;
  private trapInRound = 0;
  private usedThemes = new Set<string>();

  private scores = new Map<string, number>();
  private gained: Record<string, number> = {};
  private last = new Map<string, { points: number; correct: boolean }>();
  private stats = new Map<string, { correct: number; time: number; early: number; fried: number; allIn: boolean }>();
  /** Найвище піднятий і змотаний змій за гру */
  private kiteBest = { id: "", points: 0 };
  private awards: QuizAward[] = [];

  constructor(
    private ctx: GameContext<QuizPublic, QuizPrivate>,
    /** Для тестів: задати фішечки замість випадкових */
    private forcedTwists?: QuizTwist[],
  ) {}

  // ---------- Підготовка ----------

  start() {
    for (const p of this.ctx.players()) {
      this.scores.set(p.id, 0);
      this.stats.set(p.id, { correct: 0, time: 0, early: 0, fried: 0, allIn: false });
    }
    this.twists = this.forcedTwists ?? pickTwists(this.ctx.random);
    this.rounds = this.plan();
    this.questions = this.pickQuestions(this.rounds.reduce((n, r) => n + r.steps.filter((s) => s.type === "question" && !s.crowd).length, 0));
    this.enter("intro", QUIZ_TIMING.intro, () => this.nextRound());
  }

  /** Раунди й місця для фішечок */
  private plan(): Round[] {
    const r = this.ctx.random;
    // Змій — завжди наостанок: на ньому найбільше галасу
    const trapKinds = (): Step[] => [...shuffle<QuizTrapKind>(["flash", "stroop"], r), "kite" as const].map((kind) => ({ type: "trap", kind }));
    const q = (n: number): Step[] => Array.from({ length: n }, () => ({ type: "question", twist: null }));
    const rounds: Round[] = [
      { kind: "quiz", title: "Раунд 1", multiplier: 1, steps: q(5) },
      { kind: "trap", title: "Пастка!", multiplier: 1, steps: trapKinds() },
      { kind: "quiz", title: "Раунд 2", multiplier: 2, steps: q(5) },
      { kind: "trap", title: "Ще одна пастка!", multiplier: 1, steps: trapKinds() },
      { kind: "final", title: "Фінальне питання", multiplier: 3, steps: q(1) },
    ];
    // По одному питанню про саму компанію в кожному раунді
    const crowd = [2 + Math.floor(r() * 3), 1 + Math.floor(r() * 4)];
    rounds[0].steps[crowd[0]] = { type: "question", twist: null, crowd: true };
    rounds[2].steps[crowd[1]] = { type: "question", twist: null, crowd: true };
    // Перше питання гри — завжди звичайне: хай усі звикнуть
    const slots = [
      ...[1, 2, 3, 4].filter((i) => i !== crowd[0]).map((i) => ({ round: 0, step: i })),
      ...[0, 1, 2, 3, 4].filter((i) => i !== crowd[1]).map((i) => ({ round: 2, step: i })),
    ];
    const free = shuffle(slots, r);
    for (const t of this.twists) {
      if (t === "bet") {
        rounds[4].steps[0] = { type: "question", twist: "bet" };
        continue;
      }
      // Тягар лідера — лише коли вже є лідер (раунд 2)
      const i = free.findIndex((s) => t !== "leader" || s.round === 2);
      if (i < 0) continue;
      const [slot] = free.splice(i, 1);
      rounds[slot.round].steps[slot.step] = { type: "question", twist: t };
    }
    return rounds;
  }

  private pickQuestions(need: number): Question[] {
    const seen = this.ctx.usedContent;
    const stored = this.ctx.content<QuizQuestionData>();
    const texts = new Set(stored.map((c) => c.data.text));
    const builtIn = QUIZ_QUESTIONS.filter((q) => !texts.has(q.text)).map((q) => ({
      id: q.id,
      data: { category: q.category, text: q.text, answer: q.answer, wrong: q.wrong, note: "" },
    }));
    const fresh = stored.filter((c) => !seen.has(c.id));
    // Спершу нові з адмінки; забракло — додаємо вбудовані, а далі — найдавніші
    const pool = fresh.length >= need ? fresh : unseen(seen, [...stored, ...builtIn], need, this.ctx.random);
    return shuffle(pool, this.ctx.random).slice(0, need).map((c) => {
      const options = shuffle([c.data.answer, ...c.data.wrong.slice(0, 3)], this.ctx.random);
      return { id: c.id, data: c.data, options, correct: options.indexOf(c.data.answer) };
    });
  }

  /** «Хто з вас…»: варіанти — самі гравці, а бракує — сторонні підозрювані */
  private crowdQuestion(): Question {
    const r = this.ctx.random;
    const pool = this.ctx.adult ? [...CROWD_QUESTIONS_ADULT, ...CROWD_QUESTIONS_ADULT, ...CROWD_QUESTIONS] : CROWD_QUESTIONS;
    const fresh = unseen(this.ctx.usedContent, [...new Set(pool)], 1, r);
    const list = pool.filter((x) => fresh.includes(x));
    const text = list[Math.floor(r() * list.length)];
    const names = shuffle(this.ctx.players().map((p) => p.name), r).slice(0, 4);
    const extras = shuffle(CROWD_EXTRAS, r).slice(0, 4 - names.length);
    return { id: text, data: { category: "Про вас", text, answer: "", wrong: [], note: "" }, options: [...shuffle(names, r), ...extras], correct: -1 };
  }

  dispose() {
    this.cancelTimer?.();
    this.cancelGrace?.();
  }

  // ---------- Перебіг ----------

  private get round() {
    return this.rounds[this.roundIdx];
  }

  private nextRound() {
    this.roundIdx++;
    this.stepIdx = -1;
    this.trapInRound = 0;
    if (this.roundIdx >= this.rounds.length) return this.finish();
    const trap = this.round.kind === "trap";
    this.enter("roundIntro", trap ? QUIZ_TIMING.trapIntro : QUIZ_TIMING.roundIntro, () => this.nextStep());
  }

  private nextStep() {
    this.stepIdx++;
    const step = this.round.steps[this.stepIdx];
    if (!step) {
      // Рахунок — після кожної пастки (тобто двічі за гру); фінал — одразу до підсумків
      if (this.round.kind === "trap") return this.enter("scores", QUIZ_TIMING.scores, () => this.nextRound());
      return this.nextRound();
    }
    if (step.type === "trap") return this.startTrap(step.kind);
    this.prepareQuestion(step.twist, !!step.crowd);
  }

  private prepareQuestion(twist: QuizTwist | null, crowd: boolean) {
    this.question = crowd ? this.crowdQuestion() : (this.questions[this.qNext++] ?? null);
    if (this.question) this.ctx.usedContent.add(this.question.id);
    if (!this.question) return this.nextStep();
    this.twist = twist;
    this.handicapped = [];
    if (twist === "leader") {
      const top = Math.max(...this.scores.values());
      this.handicapped = top > 0 ? [...this.scores].filter(([, s]) => s === top).map(([id]) => id) : [];
      if (!this.handicapped.length) this.twist = null;
    }
    this.answers.clear();
    this.cuts.clear();
    this.peeking.clear();
    this.bets.clear();
    this.reveal = null;
    this.multiplier = this.round.multiplier * (this.twist === "golden" ? 3 : 1);
    if (this.twist === "bet") this.multiplier = 2;
    if (!this.twist) return this.askQuestion();
    this.enter("twist", QUIZ_TIMING.twist, () => (this.twist === "bet" ? this.enter("bet", QUIZ_TIMING.bet, () => this.askQuestion()) : this.askQuestion()));
  }

  /** Альбатрос: хто без якого варіанта лишився */
  private stolen = new Map<string, number>();

  albatross(): AlbPlan | null {
    const q = this.question;
    if (this.phase !== "question" || !q || !this.timer || this.twist === "runaway") return null;
    // Має лишитися досить часу, щоб украдене встигло повернутися
    if (this.timer.endsAt - this.ctx.now() < ALB_CONTACT_MS + ALB_STEAL_SECONDS * 1000 + 3000) return null;
    const victims = this.ctx.players().filter((p) => p.connected && !this.answers.has(p.id) && !this.stolen.has(p.id));
    if (!victims.length) return null;
    const v = victims[Math.floor(this.ctx.random() * victims.length)];
    const option = Math.floor(this.ctx.random() * 4);
    const qid = q;
    this.ctx.schedule(ALB_CONTACT_MS, () => {
      if (this.question !== qid || this.phase !== "question") return;
      this.stolen.set(v.id, option);
      this.sendPrivates();
      this.ctx.schedule(ALB_STEAL_SECONDS * 1000, () => {
        if (this.stolen.get(v.id) !== option) return;
        this.stolen.delete(v.id);
        this.sendPrivates();
      });
    });
    return {
      kind: "grab",
      phone: v.id,
      el: `quiz-opt-${option}`,
      loot: q.options[option],
      say: `Западліст цупить варіант відповіді прямо з телефона! Тримайся, ${v.name}!`,
    };
  }

  private askQuestion() {
    this.stolen.clear();
    const players = this.ctx.players();
    this.orders.clear();
    for (const p of players) this.orders.set(p.id, this.twist === "shuffle" ? shuffle([0, 1, 2, 3], this.ctx.random) : [0, 1, 2, 3]);
    const duration = this.twist && HARD_TWISTS.includes(this.twist) ? QUIZ_TIMING.questionHard : QUIZ_TIMING.question;
    this.questionStart = this.ctx.now();
    this.hideAt = this.twist === "memory" ? this.questionStart + QUIZ_TIMING.memoryShow : null;
    this.enter("question", duration, () => this.endQuestion());
  }

  private endQuestion() {
    this.cancelGrace?.();
    this.cancelGrace = null;
    const q = this.question!;
    if (q.correct < 0) return this.endCrowd();
    const duration = this.timer?.duration ?? QUIZ_TIMING.question;
    const endsAt = this.timer?.endsAt ?? this.ctx.now();
    const gained: Record<string, number> = {};
    const picks: Record<string, number> = {};
    let fastest: { id: string; at: number } | null = null;
    const leaderBefore = this.uniqueLeader();

    for (const p of this.ctx.players()) {
      const a = this.answers.get(p.id);
      if (a) picks[p.id] = a.option;
      const correct = a?.option === q.correct;
      const bet = this.bets.get(p.id) ?? 1;
      let pts = 0;
      if (a && correct) {
        const frac = Math.max(0, Math.min(1, (endsAt - a.at) / duration));
        pts = round10((QUIZ_POINTS.base + QUIZ_POINTS.speedBonus * frac) * this.multiplier * (this.twist === "bet" ? QUIZ_BETS[bet].win : 1));
        const st = this.stats.get(p.id)!;
        st.correct++;
        st.time += a.at - this.questionStart;
        if (this.twist === "bet" && bet === 3) st.allIn = true;
        if (!fastest || a.at < fastest.at) fastest = { id: p.id, at: a.at };
        const streak = (this.streaks.get(p.id) ?? 0) + 1;
        this.streaks.set(p.id, streak);
        // Серія гріє, але не множиться: наздогнати лідера має бути реально
        pts += Math.min(QUIZ_STREAK_MAX, (streak - 1) * QUIZ_STREAK_STEP);
      } else if (this.twist === "bet") {
        pts = QUIZ_BETS[bet].lose;
      }
      if (!correct) this.streaks.set(p.id, 0);
      if (pts) gained[p.id] = pts;
      this.last.set(p.id, { points: pts, correct: !!correct });
    }

    let theft: QuizRevealView["theft"] = null;
    if (this.twist === "theft" && fastest) {
      const victim = leaderBefore && leaderBefore !== fastest.id ? leaderBefore : null;
      const amount = victim ? Math.min(QUIZ_POINTS.theft, Math.max(0, this.scores.get(victim) ?? 0)) : QUIZ_POINTS.theft;
      if (amount > 0) {
        theft = { from: victim, to: fastest.id, amount };
        gained[fastest.id] = (gained[fastest.id] ?? 0) + amount;
        if (victim) gained[victim] = (gained[victim] ?? 0) - amount;
        const l = this.last.get(fastest.id)!;
        l.points += amount;
      }
    }

    for (const [id, pts] of Object.entries(gained)) this.award(id, pts);
    this.reveal = {
      correct: q.correct,
      right: [q.correct],
      picks,
      gained,
      fastest: fastest?.id ?? null,
      streaks: Object.fromEntries([...this.streaks].filter(([, n]) => n >= 2)),
      jokers: Object.fromEntries([...[...this.peeking].map((id) => [id, "peek"] as const), ...[...this.cuts.keys()].map((id) => [id, "half"] as const)]),
      theft,
      bets: Object.fromEntries(this.bets),
    };
    this.enter("reveal", QUIZ_TIMING.reveal, () => this.nextStep());
  }

  /** Питання про компанію: бали тим, хто збігся з більшістю. Швидкість не рахується — тут думають про людей */
  private endCrowd() {
    const count = [0, 0, 0, 0];
    for (const a of this.answers.values()) count[a.option]++;
    const max = Math.max(...count);
    const right = max >= 2 ? [0, 1, 2, 3].filter((i) => count[i] === max) : [];
    const picks: Record<string, number> = {};
    const gained: Record<string, number> = {};
    for (const p of this.ctx.players()) {
      const a = this.answers.get(p.id);
      if (a) picks[p.id] = a.option;
      const ok = !!a && right.includes(a.option);
      if (ok) gained[p.id] = QUIZ_POINTS.crowd * this.multiplier;
      this.last.set(p.id, { points: gained[p.id] ?? 0, correct: ok });
    }
    for (const [id, pts] of Object.entries(gained)) this.award(id, pts);
    this.reveal = { correct: right[0] ?? -1, right, picks, gained, fastest: null, streaks: {}, jokers: Object.fromEntries([...this.peeking].map((id) => [id, "peek"] as const)), theft: null, bets: {} };
    this.enter("reveal", QUIZ_TIMING.reveal, () => this.nextStep());
  }

  // ---------- Пастки ----------

  private startTrap(kind: QuizTrapKind) {
    this.trapInRound++;
    const r = this.ctx.random;
    const now = this.ctx.now();
    const startAt = now + QUIZ_TIMING.trapReady;
    let duration: number;
    if (kind === "flash") {
      const themes = FLASH_THEMES.filter((t) => !this.usedThemes.has(t.id));
      const theme = (themes.length ? themes : FLASH_THEMES)[Math.floor(r() * (themes.length || FLASH_THEMES.length))];
      this.usedThemes.add(theme.id);
      // Друга пастка швидша
      const itemMs = QUIZ_TIMING.flashItem * (this.roundIdx > 2 ? 0.8 : 1);
      const before = 3 + Math.floor(r() * 5);
      const after = 1 + Math.floor(r() * 2);
      const items: string[] = [];
      for (let i = 0; i < before + 1 + after; i++) {
        if (i === before) {
          items.push(theme.target);
          continue;
        }
        let d: string;
        do d = theme.decoys[Math.floor(r() * theme.decoys.length)];
        while (d === items[items.length - 1]);
        items.push(d);
      }
      const sequence = items.map((item, i) => ({ at: Math.round(i * itemMs), item }));
      const targetAt = startAt + before * itemMs;
      this.trap = {
        view: { kind: "flash", theme: theme.id, target: theme.target, hint: theme.hint, sequence, itemMs: Math.round(itemMs), startAt },
        window: { from: targetAt, to: targetAt + itemMs + QUIZ_TIMING.flashGrace },
        presses: new Map(),
      };
      duration = QUIZ_TIMING.trapReady + items.length * itemMs + 400;
    } else if (kind === "kite") {
      const full = QUIZ_TIMING.kiteMax;
      const strike = QUIZ_TIMING.kiteMin + r() * (full - QUIZ_TIMING.kiteMin);
      this.trap = { view: { kind: "kite", startAt, fullMs: full }, strikeAt: startAt + strike, presses: new Map() };
      duration = QUIZ_TIMING.trapReady + strike;
    } else {
      const colors = Object.keys(STROOP_COLORS) as StroopColor[];
      const word = colors[Math.floor(r() * colors.length)];
      const others = colors.filter((c) => c !== word);
      const ink = others[Math.floor(r() * others.length)];
      this.trap = { view: { kind: "stroop", word, ink, startAt }, presses: new Map() };
      duration = QUIZ_TIMING.trapReady + QUIZ_TIMING.stroop;
    }
    this.trapResult = null;
    this.enter("trap", duration, () => this.endTrap(kind === "kite"));
    // Таймер на екрані видав би, коли вдарить: для змія його не показуємо
    if (kind === "kite") {
      this.timer = null;
      this.publish();
    }
  }

  /** struck — змія б'є блискавка. Вирішує таймер, а не годинник: той може відстати на мить, і жадібних не зачепило б */
  private endTrap(struck = false) {
    this.cancelGrace?.();
    this.cancelGrace = null;
    const trap = this.trap!;
    const gained: Record<string, number> = {};
    if (struck) for (const p of this.ctx.players()) if (p.connected && !trap.presses.has(p.id)) trap.presses.set(p.id, { at: trap.strikeAt!, result: "fried" });
    const ok = [...trap.presses].filter(([, p]) => p.result === "ok").sort((a, b) => (trap.view.kind === "kite" ? b[1].at - a[1].at : a[1].at - b[1].at));
    const failed = [...trap.presses].filter(([, p]) => p.result === "early" || p.result === "wrong" || p.result === "fried").map(([id]) => id);
    const late = [...trap.presses].filter(([, p]) => p.result === "late").map(([id]) => id);
    const v = trap.view;
    ok.forEach(([id, p], i) => {
      if (v.kind === "flash") gained[id] = QUIZ_POINTS.flash[Math.min(i, QUIZ_POINTS.flash.length - 1)];
      else if (v.kind === "kite") gained[id] = quizKitePoints((p.at - v.startAt) / v.fullMs);
      else {
        const frac = Math.max(0, 1 - (p.at - v.startAt) / QUIZ_TIMING.stroop);
        gained[id] = round10(QUIZ_POINTS.stroopBase + QUIZ_POINTS.stroopSpeed * frac);
      }
    });
    for (const id of failed) {
      gained[id] = v.kind === "flash" ? QUIZ_POINTS.flashEarly : v.kind === "kite" ? QUIZ_KITE_FRIED : QUIZ_POINTS.stroopWrong;
      if (v.kind === "flash") this.stats.get(id)!.early++;
    }
    if (v.kind === "kite") {
      for (const id of failed) this.stats.get(id)!.fried++;
      if (ok.length && this.kiteBest.points < gained[ok[0][0]]) this.kiteBest = { id: ok[0][0], points: gained[ok[0][0]] };
    }
    for (const p of this.ctx.players()) this.last.set(p.id, { points: gained[p.id] ?? 0, correct: (gained[p.id] ?? 0) > 0 });
    for (const [id, pts] of Object.entries(gained)) this.award(id, pts);
    this.trapResult = { order: ok.map(([id]) => id), failed, late, gained, struckAt: struck ? Math.round(trap.strikeAt! - trap.view.startAt) : null };
    this.enter("trapReveal", QUIZ_TIMING.trapReveal, () => this.nextStep());
  }

  // ---------- Дії гравців ----------

  onAction(playerId: string, raw: unknown) {
    if (!raw || typeof raw !== "object" || !this.scores.has(playerId)) return;
    const a = raw as Record<string, unknown>;
    const now = this.ctx.now();

    if (a.t === "answer" && this.phase === "question") {
      const option = Number(a.option);
      if (this.answers.has(playerId) || !Number.isInteger(option) || option < 0 || option > 3) return;
      // Украденого варіанта на телефоні немає — і натиснути його не можна
      if (this.stolen.get(playerId) === option || this.cuts.get(playerId)?.includes(option)) return;
      this.answers.set(playerId, { option, at: now });
      this.afterInput(() => this.endQuestion(), this.answers.size);
      return;
    }

    if (a.t === "joker" && this.phase === "question") {
      const joker = a.joker as QuizJoker;
      const used = this.jokersUsed.get(playerId) ?? new Set<QuizJoker>();
      if (!Object.hasOwn(QUIZ_JOKERS, String(joker)) || used.has(joker) || this.answers.has(playerId)) return;
      // Половинити нічого: правильного варіанта ще немає
      if (joker === "half" && this.question!.correct < 0) return;
      used.add(joker);
      this.jokersUsed.set(playerId, used);
      if (joker === "peek") this.peeking.add(playerId);
      else {
        const wrong = shuffle([0, 1, 2, 3].filter((i) => i !== this.question!.correct), this.ctx.random);
        this.cuts.set(playerId, wrong.slice(0, 2));
      }
      this.sendPrivates();
      return;
    }

    if (a.t === "bet" && this.phase === "bet") {
      const level = Number(a.level) as QuizBetLevel;
      if (!(level in QUIZ_BETS)) return;
      this.bets.set(playerId, level);
      this.afterInput(() => this.askQuestion(), this.bets.size);
      return;
    }

    if (this.phase !== "trap" || !this.trap || this.trap.presses.has(playerId)) return;
    const v = this.trap.view;
    if (a.t === "press" && v.kind === "flash") {
      const w = this.trap.window!;
      const result = now < w.from ? "early" : now <= w.to ? "ok" : "late";
      this.trap.presses.set(playerId, { at: now, result });
    } else if (a.t === "color" && v.kind === "stroop") {
      if (now < v.startAt) return;
      this.trap.presses.set(playerId, { at: now, result: a.color === v.ink ? "ok" : "wrong" });
      this.afterInput(() => this.endTrap(), this.trap.presses.size);
    } else if (a.t === "press" && v.kind === "kite") {
      if (now < v.startAt || now >= this.trap.strikeAt!) return;
      this.trap.presses.set(playerId, { at: now, result: "ok" });
      this.afterInput(() => this.endTrap(), this.trap.presses.size);
    } else return;
    this.publish();
    this.sendPrivates();
  }

  /** Після відповіді: оновлюємо стан; коли відповіли всі підключені — завершуємо раніше */
  private afterInput(finish: () => void, count: number) {
    this.publish();
    this.sendPrivates();
    const connected = this.ctx.players().filter((p) => p.connected).length;
    if (count >= connected && !this.cancelGrace) this.cancelGrace = this.ctx.schedule(QUIZ_TIMING.allDoneGrace, finish);
  }

  onConnectionChange() {
    const counts: Partial<Record<QuizPhase, number>> = { question: this.answers.size, bet: this.bets.size };
    const n = counts[this.phase];
    if (n === undefined) return;
    const connected = this.ctx.players().filter((p) => p.connected).length;
    if (n >= connected && connected > 0 && !this.cancelGrace)
      this.cancelGrace = this.ctx.schedule(QUIZ_TIMING.allDoneGrace, () => (this.phase === "bet" ? this.askQuestion() : this.endQuestion()));
  }

  // ---------- Підсумки ----------

  private finish() {
    this.awards = this.computeAwards();
    this.enter("final", null);
  }

  private computeAwards(): QuizAward[] {
    const out: QuizAward[] = [];
    const entries = [...this.stats];
    const erudite = entries.filter(([, s]) => s.correct > 0).sort((a, b) => b[1].correct - a[1].correct)[0];
    if (erudite) out.push({ id: "erudite", emoji: "🧠", title: "Ерудит", playerId: erudite[0], text: `${erudite[1].correct} правильних` });
    const fast = entries
      .filter(([, s]) => s.correct >= 3)
      .map(([id, s]) => [id, s.time / s.correct] as const)
      .sort((a, b) => a[1] - b[1])[0];
    if (fast) out.push({ id: "lightning", emoji: "⚡", title: "Блискавка", playerId: fast[0], text: `у середньому ${(fast[1] / 1000).toFixed(1)} с` });
    const early = entries.filter(([, s]) => s.early > 0).sort((a, b) => b[1].early - a[1].early)[0];
    if (early) out.push({ id: "impatient", emoji: "🙈", title: "Нетерплячка", playerId: early[0], text: `зарано натиснуто: ${early[1].early}` });
    if (this.kiteBest.id) out.push({ id: "kite", emoji: "🪁", title: "Володар вітрів", playerId: this.kiteBest.id, text: `змій на ${this.kiteBest.points} балів` });
    const fried = entries.filter(([, s]) => s.fried >= 2)[0];
    if (fried) out.push({ id: "fried", emoji: "⚡", title: "Громовідвід", playerId: fried[0], text: `ударів блискавки: ${fried[1].fried}` });
    const allIn = entries.find(([, s]) => s.allIn);
    if (allIn) out.push({ id: "allin", emoji: "🎰", title: "Ва-банк!", playerId: allIn[0], text: "поставили все — і вгадали" });
    return out;
  }

  // ---------- Службове ----------

  private award(id: string, pts: number) {
    this.scores.set(id, (this.scores.get(id) ?? 0) + pts);
    this.gained[id] = (this.gained[id] ?? 0) + pts;
    this.ctx.addScore(id, pts);
  }

  private uniqueLeader(): string | null {
    const list = [...this.scores].sort((a, b) => b[1] - a[1]);
    if (!list.length || list[0][1] <= 0 || (list[1] && list[1][1] === list[0][1])) return null;
    return list[0][0];
  }

  private enter(phase: QuizPhase, ms: number | null, then?: () => void) {
    this.cancelTimer?.();
    this.cancelTimer = null;
    this.cancelGrace?.();
    this.cancelGrace = null;
    // Рахунок раунду обнуляємо, коли починається новий відрізок після екрана рахунку
    if (phase === "roundIntro" && this.rounds[this.roundIdx - 1]?.kind === "trap") this.gained = {};
    this.phase = phase;
    this.timer = ms === null ? null : { endsAt: this.ctx.now() + ms, duration: ms };
    if (ms !== null && then) this.cancelTimer = this.ctx.schedule(ms, then);
    this.publish();
    this.sendPrivates();
  }

  private done(): string[] {
    if (this.phase === "question") return [...this.answers.keys()];
    if (this.phase === "bet") return [...this.bets.keys()];
    if (this.phase === "trap") return [...(this.trap?.presses.keys() ?? [])];
    return [];
  }

  private publish() {
    const q = this.question;
    const showQ = this.phase === "question" || this.phase === "reveal" || this.phase === "twist" || this.phase === "bet";
    const showTrap = this.phase === "trap" || this.phase === "trapReveal";
    const roundInfo = this.round ?? this.rounds[0];
    this.ctx.setPublic({
      phase: this.phase,
      serverNow: this.ctx.now(),
      timer: this.timer,
      round: {
        kind: roundInfo?.kind ?? "quiz",
        number: Math.max(1, this.roundIdx + 1),
        title: roundInfo?.title ?? "",
        multiplier: roundInfo?.multiplier ?? 1,
      },
      twist: showQ ? this.twist : null,
      question:
        q && (this.phase === "question" || this.phase === "reveal")
          ? {
              index: this.stepIdx + 1,
              total: this.round.steps.length,
              category: q.data.category,
              text: q.data.text,
              options: q.options,
              multiplier: this.multiplier,
              twist: this.twist,
              hideAt: this.hideAt,
              handicapped: this.handicapped,
              crowd: q.correct < 0,
            }
          : null,
      reveal: this.phase === "reveal" ? this.reveal : null,
      trap: showTrap ? (this.trap?.view ?? null) : null,
      trapIndex: showTrap ? { index: this.trapInRound, total: this.round.steps.length } : null,
      trapResult: this.phase === "trapReveal" ? this.trapResult : null,
      pulled:
        showTrap && this.trap?.view.kind === "kite"
          ? Object.fromEntries([...this.trap.presses].filter(([, p]) => p.result === "ok").map(([id, p]) => [id, Math.round(p.at - this.trap!.view.startAt)]))
          : {},
      done: this.done(),
      gained: this.gained,
      awards: this.awards,
    });
  }

  private sendPrivates() {
    const counts = [0, 1, 2, 3].map((i) => [...this.answers.values()].filter((a) => a.option === i).length);
    for (const p of this.ctx.players()) {
      const press = this.trap?.presses.get(p.id);
      const used = this.jokersUsed.get(p.id);
      this.ctx.setPrivate(p.id, {
        order: this.orders.get(p.id) ?? [0, 1, 2, 3],
        handicap: this.phase === "question" && this.handicapped.includes(p.id),
        pick: this.answers.get(p.id)?.option ?? null,
        stolen: this.phase === "question" ? (this.stolen.get(p.id) ?? null) : null,
        jokers: (Object.keys(QUIZ_JOKERS) as QuizJoker[]).filter((j) => !used?.has(j) && !(j === "half" && this.phase === "question" && this.question && this.question.correct < 0)),
        cut: this.phase === "question" ? (this.cuts.get(p.id) ?? []) : [],
        peek: this.phase === "question" && this.peeking.has(p.id) ? counts : null,
        streak: this.streaks.get(p.id) ?? 0,
        pressed: this.phase === "trap" || this.phase === "trapReveal" ? (press?.result ?? "none") : "none",
        bet: this.bets.get(p.id) ?? null,
        last: this.phase === "reveal" || this.phase === "trapReveal" ? (this.last.get(p.id) ?? null) : null,
      });
    }
  }
}

function forcedFromEnv(): QuizTwist[] | undefined {
  const raw = process.env.QUIZ_TWISTS;
  if (!raw) return undefined;
  return raw.split(",").map((s) => s.trim()).filter((s): s is QuizTwist => s in QUIZ_TWISTS);
}

export const quizGame: GameDefinition = {
  info: getGame("quiz")!,
  // QUIZ_TWISTS=runaway,memory — увімкнути конкретні фішечки (демонстрація, перевірка)
  create: (ctx) => new QuizGame(ctx, forcedFromEnv()),
  library: ({ stored, adult }) => [...stored(), ...CROWD_QUESTIONS, ...(adult ? CROWD_QUESTIONS_ADULT : [])],
};
