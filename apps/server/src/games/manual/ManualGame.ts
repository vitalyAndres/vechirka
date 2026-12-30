import { albOptionSteal, albWordSteal } from "../albatross.ts";
import type { AlbPlan } from "@vechirka/shared";
import {
  MANUAL_FAULT_MAX,
  MANUAL_GIFT_MAX,
  MANUAL_GUESS_MAX,
  MANUAL_POINTS,
  MANUAL_SECRET_MAX,
  MANUAL_STEP_MAX,
  getGame,
  type ManualAction,
  type ManualAward,
  type ManualFaultView,
  type ManualGift,
  type ManualKind,
  type ManualPhase,
  type ManualPrivate,
  type ManualPublic,
  type ManualSecretView,
  type ManualStepView,
  type ManualTopic,
} from "@vechirka/shared";
import type { GameContext, GameDefinition, GameInstance } from "../types.ts";
import { cleanText, closeEnough, normalizeAnswer, shuffle, withAdult } from "../util.ts";
import {
  MANUAL_FILLERS,
  MANUAL_FILLERS_ADULT,
  MANUAL_LABELS,
  MANUAL_PROBLEMS,
  MANUAL_PROBLEMS_ADULT,
  MANUAL_SECRETS,
  MANUAL_SECRETS_ADULT,
  MANUAL_SOLUTIONS,
  MANUAL_SOLUTIONS_ADULT,
  MANUAL_TOPICS,
  MANUAL_TOPICS_ADULT,
  MANUAL_WORDS,
  MANUAL_WORDS_ADULT,
  type ManualSecret,
} from "./content.ts";
import { unseen } from "../seen.ts";

/** Тривалості фаз, мс */
export const MANUAL_TIMING = {
  intro: 12_000,
  roundIntro: 6500,
  gift: 20_000,
  /** На один крок; хто пише два — має вдвічі більше */
  write: 60_000,
  problem: 40_000,
  solution: 45_000,
  vote: 30_000,
  result: 11_000,
  describe: 90_000,
  /** На один прилад; у великій компанії — менше */
  guess: 36_000,
  guessCrowd: 28_000,
  reveal: 6500,
  scores: 6000,
  allDoneGrace: 800,
  guessGap: 700,
  /** Читання: пауза перед кроком і ~75 мс на літеру */
  readLead: 1500,
  readStepGap: 1200,
  readPerChar: 75,
  readTail: 2500,
};

const speed = Number(process.env.GAME_SPEED) || 1;
if (speed !== 1) for (const k of Object.keys(MANUAL_TIMING) as (keyof typeof MANUAL_TIMING)[]) MANUAL_TIMING[k] /= speed;

export const MANUAL_PLANS: Record<string, ManualKind[]> = {
  main: ["steps", "faults", "secret"],
  steps: ["steps", "steps", "steps"],
  secret: ["secret", "secret"],
};

interface Step {
  index: number;
  author: string;
  word: string;
  giver: string | null;
  label: string;
  text: string | null;
  auto: boolean;
}

interface Fault {
  index: number;
  problemBy: string;
  solutionBy: string;
  problem: string | null;
  solution: string | null;
  /** Хто не встиг: ці рядки дописала гра */
  autoProblem: boolean;
  autoSolution: boolean;
}

interface Riddle {
  author: string;
  thing: ManualSecret;
  steps: string[];
  auto: boolean;
}

/** Чи згадано слово: шукаємо основу (без двох останніх літер) — щоб «бегемота», «бегемотом» теж рахувалися */
export function usesWord(text: string, word: string): boolean {
  const t = normalizeAnswer(text);
  const w = normalizeAnswer(word);
  const stem = w.length > 5 ? w.slice(0, w.length - 2) : w.length > 3 ? w.slice(0, w.length - 1) : w;
  return t.split(" ").some((x) => x.startsWith(stem));
}

/** Чи вгадано прилад: назва або її варіант, можна серед інших слів («мабуть, парасолька») */
export function guessesThing(guess: string, thing: ManualSecret): boolean {
  const words = normalizeAnswer(guess).split(" ");
  return [thing.title, ...(thing.alt ?? [])].some((name) => {
    if (closeEnough(guess, name)) return true;
    const n = normalizeAnswer(name).split(" ").length;
    return words.length <= 6 && words.some((_, i) => i + n <= words.length && closeEnough(words.slice(i, i + n).join(" "), name));
  });
}

/** Заборонене слово, якщо воно трапилося в описі */
export function bannedWord(text: string, thing: ManualSecret): string | null {
  return normalizeAnswer(text).split(" ").find((w) => thing.ban.some((stem) => w.startsWith(stem))) ?? null;
}

export class ManualGame implements GameInstance {
  private phase: ManualPhase = "intro";
  private plan: ManualKind[];
  private round = 0;
  private timer: { endsAt: number; duration: number } | null = null;
  private cancelTimer: (() => void) | null = null;
  private cancelHints: (() => void)[] = [];

  private topic: ManualTopic | null = null;
  private steps: Step[] = [];
  private faults: Fault[] = [];
  private stepAt: number[] = [];
  /** Хто кому підкидає слово */
  private gifts = new Map<string, ManualGift>();
  private votes = new Map<string, number[]>();
  private results = new Map<number, { voters: string[]; points: number; best: boolean }>();
  private things = new Map<string, ManualSecret>();
  private described = new Map<string, string[]>();
  private riddles: Riddle[] = [];
  private riddleIndex = 0;
  private shown = 0;
  private guessed: { playerId: string; points: number }[] = [];
  private misses: { id: number; playerId: string; text: string }[] = [];
  private lastGuess = new Map<string, number>();
  private missId = 0;
  private gained: Record<string, number> = {};
  private errors = new Map<string, string>();
  private stats = new Map<string, { votes: number; words: number; best: number; guess: number }>();
  private awards: ManualAward[] = [];

  constructor(private ctx: GameContext<ManualPublic, ManualPrivate>) {
    this.plan = MANUAL_PLANS[ctx.mode ?? ""] ?? MANUAL_PLANS.main;
  }

  start() {
    this.enter("intro", MANUAL_TIMING.intro, () => this.startRound(1));
  }

  dispose() {
    this.cancelTimer?.();
    this.cancelTimer = null;
    this.dropHints();
  }

  private dropHints() {
    for (const off of this.cancelHints) off();
    this.cancelHints = [];
  }

  private enter(phase: ManualPhase, duration: number | null, onTimeout?: () => void) {
    this.cancelTimer?.();
    this.cancelTimer = null;
    this.phase = phase;
    this.errors.clear();
    if (duration !== null && onTimeout) {
      this.timer = { endsAt: this.ctx.now() + duration, duration };
      this.cancelTimer = this.ctx.schedule(duration, onTimeout);
    } else this.timer = null;
    this.publish();
  }

  private get kind(): ManualKind {
    return this.plan[Math.max(0, this.round - 1)];
  }

  private rnd<T>(list: readonly T[]): T {
    return list[Math.floor(this.ctx.random() * list.length)];
  }

  private pool<T>(regular: T[], grown: T[]): T[] {
    return shuffle(withAdult(regular, grown, this.ctx.adult, this.ctx.random), this.ctx.random);
  }

  /** Матеріал, якого компанія ще не бачила */
  private take<T extends { id: string }>(regular: T[], grown: T[], n: number): T[] {
    const all = withAdult(regular, grown, this.ctx.adult, this.ctx.random, (t) => !this.ctx.usedContent.has(t.id));
    const picked: T[] = [];
    for (let i = 0; i < n; i++) {
      const fresh = unseen(this.ctx.usedContent, all.filter((t) => !picked.includes(t)), 1, this.ctx.random);
      const t = fresh[Math.floor(this.ctx.random() * fresh.length)];
      this.ctx.usedContent.add(t.id);
      picked.push(t);
    }
    return picked;
  }

  /** У малій компанії кожен пише по два рядки: інакше читати нічого */
  private get perPlayer() {
    return this.ctx.players().length <= 4 ? 2 : 1;
  }

  // ---------- Раунд ----------

  private startRound(round: number) {
    this.round = round;
    this.gained = {};
    this.results.clear();
    this.votes.clear();
    this.gifts.clear();
    this.steps = this.kind === "faults" ? this.steps : [];
    this.faults = [];
    this.stepAt = [];
    if (this.kind === "steps") return this.setupSteps();
    if (this.kind === "faults") {
      // Ламається те, що щойно зібрали: тема лишається
      this.topic ??= this.take(MANUAL_TOPICS, MANUAL_TOPICS_ADULT, 1)[0];
      return this.setupFaults();
    }
    this.topic = null;
    this.setupSecret();
  }

  // ---------- Кроки наосліп ----------

  private setupSteps() {
    this.topic = this.take(MANUAL_TOPICS, MANUAL_TOPICS_ADULT, 1)[0];
    const players = shuffle(this.ctx.players(), this.ctx.random);
    const per = this.perPlayer;
    const authors = Array.from({ length: players.length * per }, (_, i) => players[i % players.length].id);
    const words = this.pool(MANUAL_WORDS, MANUAL_WORDS_ADULT);
    const middle = shuffle(MANUAL_LABELS.middle, this.ctx.random);
    this.steps = authors.map((author, index) => ({
      index,
      author,
      word: words[index % words.length],
      giver: null,
      label: index === 0 ? MANUAL_LABELS.first : index === authors.length - 1 ? MANUAL_LABELS.last : middle[index % middle.length],
      text: null,
      auto: false,
    }));
    // Слова обирає компанія: кожен підкидає «свиню» наступному по колу
    const spare = words.slice(authors.length);
    players.forEach((p, i) =>
      this.gifts.set(p.id, {
        to: players[(i + 1) % players.length].id,
        options: [0, 1, 2].map((k) => (spare.length ? spare : words)[(i * 3 + k) % (spare.length || words.length)]),
        picked: null,
      }),
    );
    this.enter("roundIntro", MANUAL_TIMING.roundIntro, () => this.enter("gift", MANUAL_TIMING.gift, () => this.endGift()));
  }

  /** Підкинуте слово замінює секретне в першому кроці адресата */
  private endGift() {
    for (const [giver, g] of this.gifts) {
      const step = this.steps.find((s) => s.author === g.to);
      if (!step || !g.picked) continue;
      step.word = g.picked;
      step.giver = giver;
    }
    this.enter("write", MANUAL_TIMING.write * this.perPlayer, () => this.readSteps());
  }

  private pickGift(playerId: string, raw: string) {
    const gift = this.gifts.get(playerId);
    if (this.phase !== "gift" || !gift) return;
    // Своє слово — теж можна, але одне й без пробілів: інакше його ніхто не вплете
    const word = cleanText(raw, MANUAL_GIFT_MAX).toLocaleLowerCase("uk");
    if (!/^[\p{L}][\p{L}'’ʼ-]{2,}$/u.test(word)) this.errors.set(playerId, "Одне слово, від трьох літер, без пробілів");
    else {
      this.errors.delete(playerId);
      gift.picked = word;
    }
    this.publish();
    this.checkAllDone();
  }

  private readSteps() {
    const fillers = this.pool(MANUAL_FILLERS, MANUAL_FILLERS_ADULT);
    let f = 0;
    for (const s of this.steps)
      if (!s.text) {
        s.text = fillers[f++ % fillers.length];
        s.auto = true;
      }
    this.startRead(this.steps.map((s) => s.text!));
  }

  // ---------- Можливі несправності ----------

  private setupFaults() {
    const players = shuffle(this.ctx.players(), this.ctx.random);
    const n = players.length;
    this.faults = Array.from({ length: n * this.perPlayer }, (_, index) => {
      const turn = Math.floor(index / n);
      return {
        index,
        problemBy: players[index % n].id,
        // Другу біду ремонтує вже інший сусід
        solutionBy: players[((index % n) + 1 + turn) % n].id,
        problem: null,
        solution: null,
        autoProblem: false,
        autoSolution: false,
      };
    });
    this.enter("roundIntro", MANUAL_TIMING.roundIntro, () => this.enter("problem", MANUAL_TIMING.problem * (this.perPlayer > 1 ? 1.5 : 1), () => this.endProblem()));
  }

  private endProblem() {
    const own = this.pool(MANUAL_PROBLEMS, MANUAL_PROBLEMS_ADULT);
    let i = 0;
    for (const f of this.faults)
      if (!f.problem) {
        f.problem = own[i++ % own.length];
        f.autoProblem = true;
      }
    this.enter("solution", MANUAL_TIMING.solution * (this.perPlayer > 1 ? 1.5 : 1), () => this.endSolution());
  }

  private endSolution() {
    const own = this.pool(MANUAL_SOLUTIONS, MANUAL_SOLUTIONS_ADULT);
    let i = 0;
    for (const f of this.faults)
      if (!f.solution) {
        f.solution = own[i++ % own.length];
        f.autoSolution = true;
      }
    this.faults = shuffle(this.faults, this.ctx.random).map((f, index) => ({ ...f, index }));
    this.startRead(this.faults.flatMap((f) => [f.problem!, f.solution!]));
  }

  private writeFault(playerId: string, index: number, raw: string) {
    const f = this.faults[index];
    if (!f) return;
    const text = cleanText(raw, MANUAL_FAULT_MAX);
    if (this.phase === "problem" && f.problemBy === playerId) {
      if (text) f.problem = text;
    } else if (this.phase === "solution" && f.solutionBy === playerId) {
      if (text) f.solution = text;
    } else return;
    if (text) this.errors.delete(playerId);
    else this.errors.set(playerId, "Напиши хоч щось");
    this.publish();
    this.checkAllDone();
  }

  // ---------- Читання й голосування ----------

  private startRead(texts: string[]) {
    this.stepAt = [];
    let t = MANUAL_TIMING.readLead;
    for (const s of texts) {
      this.stepAt.push(Math.round(t));
      t += MANUAL_TIMING.readStepGap + (s.length + 12) * MANUAL_TIMING.readPerChar;
    }
    this.enter("read", Math.round(t + MANUAL_TIMING.readTail), () => this.startVote());
  }

  /** Під час читання: який рядок звучить зараз — за нього можна засміятися */
  laughable() {
    if (this.phase !== "read" || !this.timer) return null;
    const elapsed = this.ctx.now() - (this.timer.endsAt - this.timer.duration);
    const i = this.stepAt.filter((t) => elapsed >= t).length - 1;
    if (this.kind === "faults") {
      const f = this.faults[Math.floor(i / 2)];
      if (!f) return null;
      const authors = [f.autoProblem ? null : f.problemBy, i % 2 && !f.autoSolution ? f.solutionBy : null].filter((x): x is string => !!x);
      return authors.length ? { key: `manual-${this.round}-f${i}`, authors } : null;
    }
    const step = this.steps[i];
    return step && !step.auto ? { key: `manual-${this.round}-${step.index}`, authors: [step.author] } : null;
  }

  private get votesEach() {
    return this.ctx.players().length >= 5 ? 2 : 1;
  }

  /** За які рядки гравець може голосувати: не свої і не дописані грою */
  private votable(playerId: string) {
    return this.kind === "faults"
      ? this.faults.filter((f) => f.problemBy !== playerId && f.solutionBy !== playerId && !(f.autoProblem && f.autoSolution)).map((f) => f.index)
      : this.steps.filter((s) => s.author !== playerId && !s.auto).map((s) => s.index);
  }

  private votesFor(playerId: string) {
    return Math.min(this.votesEach, this.votable(playerId).length);
  }

  private startVote() {
    this.votes.clear();
    if (!this.ctx.players().some((p) => this.votesFor(p.id) > 0)) return this.showResults();
    this.enter("vote", MANUAL_TIMING.vote, () => this.showResults());
  }

  private give(id: string, points: number) {
    if (points) this.gained[id] = (this.gained[id] ?? 0) + points;
  }

  private showResults() {
    const voters = new Map<number, string[]>();
    for (const [v, list] of this.votes) for (const i of list) voters.set(i, [...(voters.get(i) ?? []), v]);
    const max = Math.max(0, ...[...voters.values()].map((v) => v.length));
    this.results.clear();
    const add = (index: number, count: (n: number, best: boolean) => number) => {
      const vs = voters.get(index) ?? [];
      const best = max > 0 && vs.length === max;
      this.results.set(index, { voters: vs, points: count(vs.length, best), best });
    };
    if (this.kind === "faults")
      for (const f of this.faults)
        add(f.index, (n, best) => {
          const points = n * MANUAL_POINTS.faultVote + (best ? MANUAL_POINTS.faultBest : 0);
          for (const [id, auto] of [[f.problemBy, f.autoProblem], [f.solutionBy, f.autoSolution]] as const)
            if (!auto) {
              this.give(id, points);
              this.statsOf(id).votes += n;
              if (best) this.statsOf(id).best++;
            }
          return points;
        });
    else
      for (const s of this.steps)
        add(s.index, (n, best) => {
          if (s.auto) return 0;
          const used = usesWord(s.text!, s.word);
          if (!used && s.giver) this.give(s.giver, MANUAL_POINTS.gift);
          const st = this.statsOf(s.author);
          st.votes += n;
          if (used) st.words++;
          if (best) st.best++;
          const points = n * MANUAL_POINTS.vote + (best ? MANUAL_POINTS.best : 0) + (used ? (s.giver ? MANUAL_POINTS.gift : MANUAL_POINTS.word) : 0);
          this.give(s.author, points);
          return points;
        });
    this.enter("result", MANUAL_TIMING.result, () => this.showScores());
  }

  // ---------- Прилад без назви ----------

  private setupSecret() {
    const players = shuffle(this.ctx.players(), this.ctx.random);
    const things = this.take(MANUAL_SECRETS, MANUAL_SECRETS_ADULT, players.length);
    this.things = new Map(players.map((p, i) => [p.id, things[i]]));
    this.described.clear();
    this.riddles = [];
    this.enter("roundIntro", MANUAL_TIMING.roundIntro, () => this.enter("describe", MANUAL_TIMING.describe, () => this.endDescribe()));
  }

  private describe(playerId: string, raw: string[]) {
    const thing = this.things.get(playerId);
    if (this.phase !== "describe" || !thing) return;
    const steps = raw.slice(0, 3).map((t) => (typeof t === "string" ? cleanText(t, MANUAL_SECRET_MAX) : ""));
    const bad = steps.map((s) => bannedWord(s, thing)).find((w) => w);
    if (steps.length < 3 || steps.some((s) => s.length < 2)) this.errors.set(playerId, "Потрібні всі три кроки");
    else if (bad) this.errors.set(playerId, `Слово «${bad}» заборонене`);
    else {
      this.errors.delete(playerId);
      this.described.set(playerId, steps);
    }
    this.publish();
    this.checkAllDone();
  }

  private endDescribe() {
    this.riddles = [...this.things].map(([author, thing]) => ({ author, thing, steps: this.described.get(author) ?? thing.steps, auto: !this.described.has(author) }));
    this.startGuess(0);
  }

  private startGuess(index: number) {
    this.riddleIndex = index;
    this.guessed = [];
    this.misses = [];
    this.lastGuess.clear();
    this.shown = 1;
    this.dropHints();
    const total = this.ctx.players().length >= 6 ? MANUAL_TIMING.guessCrowd : MANUAL_TIMING.guess;
    this.enter("guess", total, () => this.reveal());
    this.cancelHints = [0.3, 0.6].map((k, i) =>
      this.ctx.schedule(total * k, () => {
        this.shown = i + 2;
        this.publish();
      }),
    );
    this.planBots(total, this.riddles[index]);
  }

  /** Бот не вміє читати між рядками, тож гра сама вирішує, коли йому осяйнути */
  private planBots(total: number, riddle: Riddle) {
    const plan = (at: number, id: string, text: string) => this.cancelHints.push(this.ctx.schedule(total * at, () => this.guess(id, text)));
    for (const p of this.ctx.players()) {
      if (!p.bot || p.id === riddle.author) continue;
      const wrong = this.rnd(MANUAL_SECRETS);
      if (this.ctx.random() < 0.6 && wrong !== riddle.thing) plan(0.12 + this.ctx.random() * 0.3, p.id, wrong.title);
      if (this.ctx.random() < 0.6) plan(0.45 + this.ctx.random() * 0.5, p.id, riddle.thing.title);
    }
  }

  private guess(playerId: string, raw: string) {
    const r = this.riddles[this.riddleIndex];
    if (this.phase !== "guess" || !r || r.author === playerId || this.guessed.some((g) => g.playerId === playerId)) return;
    const now = this.ctx.now();
    if (now - (this.lastGuess.get(playerId) ?? -Infinity) < MANUAL_TIMING.guessGap) return;
    const text = cleanText(raw, MANUAL_GUESS_MAX);
    if (!text) return;
    this.lastGuess.set(playerId, now);
    if (guessesThing(text, r.thing)) {
      const points = MANUAL_POINTS.guess[this.shown - 1];
      this.guessed.push({ playerId, points });
      this.give(playerId, points);
      this.statsOf(playerId).guess++;
      if (!r.auto) this.give(r.author, MANUAL_POINTS.secretAuthor);
    } else {
      this.misses.push({ id: this.missId++, playerId, text });
      if (this.misses.length > 10) this.misses.shift();
    }
    this.publish();
    this.checkAllDone();
  }

  private reveal() {
    this.dropHints();
    this.shown = 3;
    this.enter("reveal", MANUAL_TIMING.reveal, () => (this.riddleIndex + 1 < this.riddles.length ? this.startGuess(this.riddleIndex + 1) : this.showScores()));
  }

  // ---------- Рахунок і фінал ----------

  private showScores() {
    for (const [id, pts] of Object.entries(this.gained)) this.ctx.addScore(id, pts);
    this.enter("scores", MANUAL_TIMING.scores, () => {
      if (this.round < this.plan.length) this.startRound(this.round + 1);
      else this.finish();
    });
  }

  private statsOf(id: string) {
    let st = this.stats.get(id);
    if (!st) this.stats.set(id, (st = { votes: 0, words: 0, best: 0, guess: 0 }));
    return st;
  }

  private finish() {
    const top = (key: "votes" | "words" | "best" | "guess") => {
      let w: [string, number] | null = null;
      for (const p of this.ctx.players()) {
        const v = this.stats.get(p.id)?.[key] ?? 0;
        if (v > 0 && (!w || v > w[1])) w = [p.id, v];
      }
      return w;
    };
    this.awards = [];
    const absurd = top("votes");
    if (absurd) this.awards.push({ id: "absurd", emoji: "🤪", title: "Генератор абсурду", playerId: absurd[0], text: `голосів: ${absurd[1]}` });
    const words = top("words");
    if (words) this.awards.push({ id: "words", emoji: "🔤", title: "Майстер вплітання", playerId: words[0], text: `слів вплетено: ${words[1]}` });
    const best = top("best");
    if (best) this.awards.push({ id: "best", emoji: "📜", title: "Головний технолог", playerId: best[0], text: `найкращих рядків: ${best[1]}` });
    const guess = top("guess");
    if (guess) this.awards.push({ id: "guess", emoji: "🔧", title: "Читає креслення", playerId: guess[0], text: `приладів упізнано: ${guess[1]}` });
    this.enter("final", null);
  }

  // ---------- Дії ----------

  onAction(playerId: string, raw: unknown) {
    const a = raw as ManualAction;
    if (!a || typeof a !== "object" || !this.ctx.players().some((p) => p.id === playerId)) return;
    if (a.type === "step" && typeof a.text === "string" && typeof a.index === "number") this.write(playerId, a.index, a.text);
    else if (a.type === "gift" && typeof a.word === "string") this.pickGift(playerId, a.word);
    else if (a.type === "vote" && typeof a.index === "number") this.vote(playerId, a.index);
    else if (a.type === "fault" && typeof a.text === "string" && typeof a.index === "number") this.writeFault(playerId, a.index, a.text);
    else if (a.type === "describe" && Array.isArray(a.steps)) this.describe(playerId, a.steps);
    else if (a.type === "guess" && typeof a.text === "string") this.guess(playerId, a.text);
  }

  private write(playerId: string, index: number, raw: string) {
    const s = this.steps[index];
    if (this.phase !== "write" || !s || s.author !== playerId) return;
    const text = cleanText(raw, MANUAL_STEP_MAX);
    if (!text) this.errors.set(playerId, "Напиши хоч щось");
    else {
      this.errors.delete(playerId);
      s.text = text;
    }
    this.publish();
    this.checkAllDone();
  }

  private vote(playerId: string, index: number) {
    if (this.phase !== "vote" || !this.votable(playerId).includes(index)) return;
    const mine = this.votes.get(playerId) ?? [];
    const limit = this.votesFor(playerId);
    if (mine.includes(index)) this.votes.set(playerId, mine.filter((i) => i !== index));
    else if (mine.length < limit) this.votes.set(playerId, [...mine, index]);
    else if (limit === 1) this.votes.set(playerId, [index]);
    else return;
    this.publish();
    this.checkAllDone();
  }

  onConnectionChange() {
    this.checkAllDone();
    this.publish();
  }

  /** Западліст: підміняє слово в тексті, що пишеться, або ховає рядок на голосуванні */
  albatross(): AlbPlan | null {
    const { actors, done } = this.actorsAndDone();
    const busy = (id: string) => actors.includes(id) && !done.includes(id);
    if (["write", "problem", "solution"].includes(this.phase)) return albWordSteal(this.ctx, this.timer, busy);
    if (this.phase === "vote") {
      const rows = this.kind === "faults" ? this.faults.map((f) => ({ index: f.index, text: f.problem! })) : this.steps.map((s) => ({ index: s.index, text: s.text ?? "" }));
      return albOptionSteal(
        this.ctx,
        this.timer,
        busy,
        () => rows.map((r) => r.text),
        (id, i) => this.votable(id).includes(rows[i].index) && !(this.votes.get(id) ?? []).includes(rows[i].index),
      );
    }
    return null;
  }

  private actorsAndDone(): { actors: string[]; done: string[] } {
    const ids = this.ctx.players().map((p) => p.id);
    const some = (actors: string[], ok: (id: string) => boolean) => ({ actors, done: actors.filter(ok) });
    switch (this.phase) {
      case "gift":
        return some(ids.filter((id) => this.gifts.has(id)), (id) => !!this.gifts.get(id)!.picked);
      case "write":
        return some(ids.filter((id) => this.steps.some((s) => s.author === id)), (id) => this.steps.every((s) => s.author !== id || !!s.text));
      case "problem":
        return some(ids.filter((id) => this.faults.some((f) => f.problemBy === id)), (id) => this.faults.every((f) => f.problemBy !== id || !!f.problem));
      case "solution":
        return some(ids.filter((id) => this.faults.some((f) => f.solutionBy === id)), (id) => this.faults.every((f) => f.solutionBy !== id || !!f.solution));
      case "vote":
        return some(ids.filter((id) => this.votesFor(id) > 0), (id) => (this.votes.get(id)?.length ?? 0) >= this.votesFor(id));
      case "describe":
        return some(ids.filter((id) => this.things.has(id)), (id) => this.described.has(id));
      case "guess": {
        const author = this.riddles[this.riddleIndex]?.author;
        return some(ids.filter((id) => id !== author), (id) => this.guessed.some((g) => g.playerId === id));
      }
      default:
        return { actors: [], done: [] };
    }
  }

  private checkAllDone() {
    const next: Partial<Record<ManualPhase, () => void>> = {
      gift: () => this.endGift(),
      write: () => this.readSteps(),
      problem: () => this.endProblem(),
      solution: () => this.endSolution(),
      vote: () => this.showResults(),
      describe: () => this.endDescribe(),
      guess: () => this.reveal(),
    };
    const go = next[this.phase];
    if (!go || !this.timer) return;
    const { actors, done } = this.actorsAndDone();
    const connected = new Set(this.ctx.players().filter((p) => p.connected).map((p) => p.id));
    const active = actors.filter((id) => connected.has(id));
    if (!active.length || !active.every((id) => done.includes(id))) return;
    this.cancelTimer?.();
    this.cancelTimer = this.ctx.schedule(Math.min(MANUAL_TIMING.allDoneGrace, Math.max(0, this.timer.endsAt - this.ctx.now())), go);
  }

  // ---------- Стан ----------

  private stepView(s: Step): ManualStepView {
    const open = this.phase === "result";
    const r = open ? this.results.get(s.index) : undefined;
    return {
      index: s.index,
      text: s.text ?? "",
      author: open && !s.auto ? s.author : null,
      word: s.word,
      used: !s.auto && !!s.text && usesWord(s.text, s.word),
      giver: open ? s.giver : null,
      auto: s.auto,
      voters: r?.voters ?? [],
      points: r?.points ?? 0,
      best: r?.best ?? false,
    };
  }

  private faultView(f: Fault): ManualFaultView {
    const open = this.phase === "result";
    const r = open ? this.results.get(f.index) : undefined;
    return {
      index: f.index,
      problem: f.problem ?? "",
      solution: f.solution ?? "",
      problemBy: open && !f.autoProblem ? f.problemBy : null,
      solutionBy: open && !f.autoSolution ? f.solutionBy : null,
      auto: f.autoProblem && f.autoSolution,
      voters: r?.voters ?? [],
      points: r?.points ?? 0,
      best: r?.best ?? false,
    };
  }

  private secretView(): ManualSecretView | null {
    const r = this.riddles[this.riddleIndex];
    if (!r || (this.phase !== "guess" && this.phase !== "reveal")) return null;
    return {
      index: this.riddleIndex,
      total: this.riddles.length,
      author: r.author,
      auto: r.auto,
      steps: r.steps.slice(0, this.shown),
      totalSteps: r.steps.length,
      worth: MANUAL_POINTS.guess[this.shown - 1],
      guessed: this.guessed,
      misses: this.misses,
      answer: this.phase === "reveal" ? r.thing.title : null,
      authorPoints: r.auto ? 0 : this.guessed.length * MANUAL_POINTS.secretAuthor,
    };
  }

  private publish() {
    const { actors, done } = this.actorsAndDone();
    const show = this.phase === "read" || this.phase === "vote" || this.phase === "result";
    const steps = this.kind === "steps";
    this.ctx.setPublic({
      phase: this.phase,
      kind: this.kind,
      plan: this.plan,
      round: this.round,
      totalRounds: this.plan.length,
      timer: this.timer,
      serverNow: this.ctx.now(),
      topic: this.phase === "intro" || this.phase === "final" ? null : this.topic,
      stepCount: steps ? this.steps.length : this.faults.length,
      actors,
      done,
      steps: show && steps ? this.steps.map((s) => this.stepView(s)) : [],
      faults: show && this.kind === "faults" ? this.faults.map((f) => this.faultView(f)) : [],
      stepAt: this.phase === "read" ? this.stepAt : [],
      secret: this.secretView(),
      votesEach: this.votesEach,
      gained: this.phase === "scores" ? this.gained : {},
      awards: this.phase === "final" ? this.awards : [],
    });
    for (const p of this.ctx.players()) {
      const mine = this.steps.filter((s) => s.author === p.id);
      const thing = this.kind === "secret" && this.phase === "describe" ? this.things.get(p.id) : undefined;
      this.ctx.setPrivate(p.id, {
        slots: this.phase === "write" ? mine.map((s) => ({ index: s.index, total: this.steps.length, label: s.label, word: s.word, gifted: !!s.giver, text: s.text })) : [],
        faults:
          this.phase === "problem"
            ? this.faults.filter((f) => f.problemBy === p.id).map((f) => ({ index: f.index, problem: null, text: f.problem }))
            : this.phase === "solution"
              ? this.faults.filter((f) => f.solutionBy === p.id).map((f) => ({ index: f.index, problem: f.problem, text: f.solution }))
              : [],
        secret: thing ? { title: thing.title, banned: thing.ban, steps: this.described.get(p.id) ?? null } : null,
        mine: this.kind === "faults" ? this.faults.filter((f) => f.problemBy === p.id || f.solutionBy === p.id).map((f) => f.index) : mine.map((s) => s.index),
        myVotes: this.votes.get(p.id) ?? [],
        gift: this.phase === "gift" ? (this.gifts.get(p.id) ?? null) : null,
        error: this.errors.get(p.id) ?? null,
      });
    }
  }
}

export const manualGame: GameDefinition = {
  info: getGame("manual")!,
  create: (ctx) => new ManualGame(ctx),
  library: ({ mode, adult }) => {
    const plan = MANUAL_PLANS[mode] ?? MANUAL_PLANS.main;
    return [
      ...(plan.includes("steps") ? [...MANUAL_TOPICS, ...(adult ? MANUAL_TOPICS_ADULT : [])] : []),
      ...(plan.includes("secret") ? [...MANUAL_SECRETS, ...(adult ? MANUAL_SECRETS_ADULT : [])] : []),
    ].map((t) => t.id);
  },
};
