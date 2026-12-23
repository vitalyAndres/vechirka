import { albHasTime, albVictim } from "../albatross.ts";
import { ALB_CONTACT_MS, type AlbPlan } from "@vechirka/shared";
import {
  CLOSER_MAX,
  CLOSER_MODES,
  CLOSER_POINTS,
  getGame,
  isPercentQuestion,
  median,
  type CloserMode,
  type CloserAward,
  type CloserPhase,
  type CloserPrivate,
  type CloserPublic,
  type CloserQuestionData,
  type CloserQuestionView,
  type CloserRevealView,
  type CloserTwist,
} from "@vechirka/shared";
import type { GameContext, GameDefinition, GameInstance } from "../types.ts";
import { shuffle } from "../util.ts";
import { CLOSER_QUESTIONS } from "./content.ts";
import { unseen } from "../seen.ts";

/** Тривалості, мс */
export const CLOSER_TIMING = {
  intro: 9000,
  /** Голосування за режим */
  vote: 12_000,
  twist: 4500,
  /** Аутсайдер обирає жертву */
  sabotage: 12_000,
  /** Показати, кого обрали */
  sabotageShown: 2500,
  question: 25_000,
  blitz: 10_000,
  /** Усі відповіли — коротка пауза перед розкриттям */
  allDone: 1500,
  /** Усі відповіді на екрані: на чию ставимо? */
  bets: 10_000,
  reveal: 10_000,
  scores: 6000,
};

const speed = Number(process.env.GAME_SPEED) || 1;
if (speed !== 1) for (const k of Object.keys(CLOSER_TIMING) as (keyof typeof CLOSER_TIMING)[]) CLOSER_TIMING[k] /= speed;

export const CLOSER_TOTAL = 9;
/** Рахунок показуємо після кожного третього питання */
export const CLOSER_SCORES_EVERY = 3;
export const CLOSER_TWIST_COUNT = 3;
const ALL_TWISTS: CloserTwist[] = ["golden", "spy", "blitz", "theft", "compass", "sabotage", "sniper"];
/** Ці фішечки мають сенс, лише коли вже є рахунок */
const NEEDS_SCORE: CloserTwist[] = ["theft", "sabotage"];

/**
 * Розклад фішечок: на яких питаннях що трапиться.
 * Не на першому питанні й не двічі поспіль. CLOSER_TWISTS=spy,theft — примусово (для перевірок), з другого питання поспіль.
 */
export function planTwists(random: () => number, forced = process.env.CLOSER_TWISTS): Map<number, CloserTwist> {
  const plan = new Map<number, CloserTwist>();
  if (forced) {
    // Невідомі назви (наприклад «none») — питання без фішечки
    forced
      .split(",")
      .slice(0, CLOSER_TOTAL - 1)
      .forEach((t, i) => ALL_TWISTS.includes(t.trim() as CloserTwist) && plan.set(i + 2, t.trim() as CloserTwist));
    return plan;
  }
  const twists = shuffle(ALL_TWISTS, random).slice(0, CLOSER_TWIST_COUNT);
  // Позиції 2…9 без сусідніх
  let slots: number[] = [];
  for (let attempt = 0; attempt < 50; attempt++) {
    const s = shuffle(
      Array.from({ length: CLOSER_TOTAL - 1 }, (_, i) => i + 2),
      random,
    )
      .slice(0, CLOSER_TWIST_COUNT)
      .sort((a, b) => a - b);
    if (s.every((v, i) => i === 0 || v - s[i - 1] > 1)) {
      slots = s;
      break;
    }
  }
  if (!slots.length) slots = [3, 6, 9].slice(0, CLOSER_TWIST_COUNT);
  // Крадіжку й підлянку — подалі від початку
  twists.sort((a, b) => Number(NEEDS_SCORE.includes(a)) - Number(NEEDS_SCORE.includes(b)));
  slots.forEach((slot, i) => plan.set(slot, twists[i]));
  return plan;
}

/** Підсумок одного питання: переможці, місця, бали */
export function judge(
  answer: number,
  guesses: Map<string, number>,
  opts: { twist: CloserTwist | null; playerCount: number },
): { winners: string[]; exact: string[]; burned: boolean; places: Map<string, number>; points: Map<string, number> } {
  const diffs = [...guesses].map(([id, v]) => [id, Math.abs(v - answer)] as const);
  const distinct = [...new Set(diffs.map(([, d]) => d))].sort((a, b) => a - b);
  const places = new Map<string, number>();
  for (const [id, d] of diffs) places.set(id, distinct.indexOf(d) + 1);
  const winners = diffs.filter(([, d]) => d === distinct[0]).map(([id]) => id);
  const exact = diffs.filter(([, d]) => d < 1e-9).map(([id]) => id);
  const big = opts.twist === "golden" || opts.twist === "sniper";
  const burned =
    opts.twist === "sniper" && winners.length > 0 && distinct[0] > Math.abs(answer) * CLOSER_POINTS.sniperTolerance + 1e-9;
  const points = new Map<string, number>();
  for (const [id] of diffs) {
    const place = places.get(id)!;
    let p = 0;
    if (place === 1) p = burned ? 0 : CLOSER_POINTS.crown * (big ? 2 : 1);
    else if (opts.playerCount >= 3 && place === 2) p = CLOSER_POINTS.second;
    else if (opts.playerCount >= 3 && place === 3) p = CLOSER_POINTS.third;
    points.set(id, p);
  }
  return { winners, exact, burned, places, points };
}

interface Card {
  id: string;
  data: CloserQuestionData;
}

interface Stats {
  crowns: number;
  exact: number;
  /** Найбільша відносна помилка */
  worstMiss: number;
}

export class CloserGame implements GameInstance {
  private phase: CloserPhase = "intro";
  private timer: { endsAt: number; duration: number } | null = null;
  private cancelTimer: (() => void) | null = null;
  private cancelCompass: (() => void) | null = null;

  private index = 0;
  private plan = new Map<number, CloserTwist>();
  private twist: CloserTwist | null = null;
  private card: Card | null = null;
  private guesses = new Map<string, number>();
  private compass: CloserQuestionView["compass"] = null;
  private saboteur: string | null = null;
  private victim: string | null = null;
  private keypad: number[] | null = null;
  private reveal: CloserRevealView | null = null;
  private score = new Map<string, number>();
  private crowns = new Map<string, number>();
  private gained = new Map<string, number>();
  private stats = new Map<string, Stats>();
  private last = new Map<string, CloserPrivate["last"]>();
  private awards: CloserAward[] = [];
  private used = new Set<string>();
  private lastCategory = "";
  private mode: CloserMode | null = null;
  private votes = new Map<string, CloserMode>();
  /** CLOSER_MODE=stat|wunder — режим без жеребу (для перевірок); читаємо на старті */
  private forcedMode: CloserMode | null = null;

  constructor(private ctx: GameContext<CloserPublic, CloserPrivate>) {}

  start() {
    for (const p of this.ctx.players()) {
      this.score.set(p.id, 0);
      this.crowns.set(p.id, 0);
      this.stats.set(p.id, { crowns: 0, exact: 0, worstMiss: 0 });
    }
    this.plan = planTwists(() => this.ctx.random());
    const forced = process.env.CLOSER_MODE;
    this.forcedMode = forced && forced in CLOSER_MODES ? (forced as CloserMode) : null;
    this.enter("intro", CLOSER_TIMING.intro, () => this.enter("vote", CLOSER_TIMING.vote, () => this.chooseMode()));
  }

  dispose() {
    this.cancelTimer?.();
    this.cancelCompass?.();
  }

  onAction(playerId: string, raw: unknown) {
    if (!raw || typeof raw !== "object" || !this.score.has(playerId)) return;
    const a = raw as { t?: unknown; value?: unknown; target?: unknown };
    if (a.t === "guess") return this.guess(playerId, a.value);
    if (a.t === "vote") return this.vote(playerId, (raw as { mode?: unknown }).mode);
    if (a.t === "sabotage" && this.phase === "sabotage" && playerId === this.saboteur && !this.victim) {
      if (typeof a.target !== "string" || a.target === playerId || !this.score.has(a.target)) return;
      this.setVictim(a.target);
    }
  }

  onConnectionChange() {
    if (this.phase === "question") this.checkAllDone();
  }

  // ---------- Перебіг ----------

  /** Голос за режим: можна ще на вступі; проголосували всі — не чекаємо таймера */
  private vote(playerId: string, mode: unknown) {
    if ((this.phase !== "intro" && this.phase !== "vote") || typeof mode !== "string" || !(mode in CLOSER_MODES)) return;
    this.votes.set(playerId, mode as CloserMode);
    this.publish();
    this.sendPrivate(playerId);
    if (this.phase === "vote" && this.online().every((p) => this.votes.has(p.id))) this.enter("vote", 1200, () => this.chooseMode());
  }

  /** Більшість голосів; нічия чи без голосів — жереб. CLOSER_MODE=stat — примусово (для перевірок) */
  private chooseMode() {
    if (this.forcedMode) this.mode = this.forcedMode;
    else {
      const count = (m: CloserMode) => [...this.votes.values()].filter((v) => v === m).length;
      const modes = Object.keys(CLOSER_MODES) as CloserMode[];
      const top = Math.max(...modes.map(count));
      const best = modes.filter((m) => count(m) === top);
      this.mode = best[Math.floor(this.ctx.random() * best.length)];
    }
    this.nextQuestion();
  }

  private nextQuestion() {
    this.index++;
    this.twist = this.plan.get(this.index) ?? null;
    this.card = null;
    this.reveal = null;
    this.saboteur = null;
    this.victim = null;
    this.keypad = null;
    if (this.twist) this.enter("twist", CLOSER_TIMING.twist, () => (this.twist === "sabotage" ? this.startSabotage() : this.ask()));
    else this.ask();
  }

  private online() {
    return this.ctx.players().filter((p) => p.connected && this.score.has(p.id));
  }

  /** Підлянка: останній за рахунком обирає жертву */
  private startSabotage() {
    const online = this.online();
    if (online.length < 2) return this.ask();
    const min = Math.min(...online.map((p) => this.score.get(p.id)!));
    const lowest = online.filter((p) => this.score.get(p.id) === min);
    this.saboteur = lowest[Math.floor(this.ctx.random() * lowest.length)].id;
    this.enter("sabotage", CLOSER_TIMING.sabotage, () => {
      // Не встиг обрати — жертвою стає лідер
      const others = online.filter((p) => p.id !== this.saboteur);
      const top = others.sort((a, b) => this.score.get(b.id)! - this.score.get(a.id)!)[0];
      this.setVictim(top.id);
    });
  }

  private setVictim(id: string) {
    this.victim = id;
    this.keypad = this.shuffledKeypad();
    this.enter("sabotage", CLOSER_TIMING.sabotageShown, () => this.ask());
  }

  private shuffledKeypad() {
    const digits = [1, 2, 3, 4, 5, 6, 7, 8, 9, 0];
    let out = digits;
    // Перемішуємо, доки хоч щось не стоїть на своєму місці (щоб точно заплутати)
    for (let i = 0; i < 10 && out.filter((d, j) => d === digits[j]).length > 2; i++) out = shuffle(digits, () => this.ctx.random());
    return out;
  }

  private ask() {
    this.card = this.draw();
    this.guesses = new Map();
    this.compass = null;
    const ms = this.twist === "blitz" ? CLOSER_TIMING.blitz : CLOSER_TIMING.question;
    this.enter("question", ms, () => this.askBets());
    if (this.twist === "compass") {
      this.cancelCompass = this.ctx.schedule(ms / 2, () => {
        this.cancelCompass = null;
        if (this.phase !== "question" || !this.card) return;
        const m = median([...this.guesses.values()]);
        if (m === null) return;
        const a = this.card.data.answer;
        this.compass = { direction: a > m ? "higher" : a < m ? "lower" : "exact", median: m };
        this.publish();
      });
    }
  }

  private guess(playerId: string, raw: unknown) {
    if (this.phase !== "question" || !this.card) return;
    const v = typeof raw === "number" ? raw : Number.NaN;
    if (!Number.isFinite(v) || Math.abs(v) > CLOSER_MAX) return;
    // «Статист»: лише від 0 до 100
    if (this.mode === "stat" && (v < 0 || v > 100)) return;
    this.guesses.set(playerId, Math.round(v * 10_000) / 10_000);
    this.publish();
    this.sendPrivate(playerId);
    this.checkAllDone();
  }

  /** Западліст дописує нуль до вже надісланої відповіді: тепер вона вдесятеро більша. Можна виправити */
  albatross(): AlbPlan | null {
    if (this.phase !== "question" || !this.card || !albHasTime(this.ctx, this.timer, 6000)) return null;
    const v = albVictim(this.ctx, (id) => {
      const g = this.guesses.get(id);
      return g !== undefined && g !== 0 && Math.abs(g * 10) <= this.maxGuess();
    });
    if (!v) return null;
    const card = this.card;
    this.ctx.schedule(ALB_CONTACT_MS, () => {
      const g = this.guesses.get(v.id);
      if (this.phase !== "question" || this.card !== card || g === undefined || Math.abs(g * 10) > this.maxGuess()) return;
      this.guesses.set(v.id, g * 10);
      this.publish();
      this.sendPrivate(v.id);
    });
    return {
      kind: "peck",
      phone: v.id,
      el: "number",
      fx: "digit",
      pecks: 2,
      say: `${v.name}, Западліст дописує нуль до вашої відповіді! Встигнете виправити?`,
    };
  }

  /** Найбільша можлива відповідь у цьому режимі */
  private maxGuess() {
    return this.mode === "stat" ? 100 : CLOSER_MAX;
  }

  private checkAllDone() {
    // На «шпигунах» і «компасі» можна передумати до кінця — не обриваємо
    if (this.twist === "spy" || this.twist === "compass") return;
    const online = this.online();
    if (!online.length || !online.every((p) => this.guesses.has(p.id))) return;
    if (this.timer && this.timer.endsAt - this.ctx.now() > CLOSER_TIMING.allDone) this.enter("question", CLOSER_TIMING.allDone, () => this.askBets());
  }

  /** Перш ніж показати правду — ставки: на чию відповідь поставиш? Коли відповіді однакові, нема з чого обирати */
  private askBets() {
    if (new Set(this.guesses.values()).size < 2) return this.endQuestion();
    this.enter("bets", CLOSER_TIMING.bets, () => this.endQuestion());
  }

  wager() {
    if (!this.card || (this.phase !== "bets" && this.phase !== "reveal") || new Set(this.guesses.values()).size < 2) return null;
    // Правда з'являється на екрані не одразу — і ставка теж
    const shown = this.phase === "reveal" && !!this.timer && this.timer.endsAt - this.ctx.now() <= this.timer.duration * 0.72;
    const values = [...new Set(this.guesses.values())].sort((a, b) => a - b);
    const who = (v: number) => [...this.guesses].filter(([, x]) => x === v).map(([id]) => id);
    const key = (v: number) => `v${v}`;
    return {
      key: `closer-${this.index}`,
      title: "Чия відповідь найближча?",
      options: values.map((v) => ({ id: key(v), label: `${v.toLocaleString("uk")}${this.card!.data.unit ? ` ${this.card!.data.unit}` : ""}`, playerId: who(v)[0] })),
      bettors: [...this.score.keys()],
      points: CLOSER_POINTS.bet,
      open: this.phase === "bets",
      timer: this.timer,
      result: shown && this.reveal ? [...new Set(this.reveal.winners.map((id) => key(this.guesses.get(id)!)))] : null,
    };
  }

  /** Поставили всі — не чекаємо */
  onWager(done: string[]) {
    if (this.phase !== "bets" || !this.timer || this.timer.endsAt - this.ctx.now() <= CLOSER_TIMING.allDone) return;
    if (this.online().every((p) => done.includes(p.id))) this.enter("bets", CLOSER_TIMING.allDone, () => this.endQuestion());
  }

  private endQuestion() {
    if (!this.card) return;
    this.cancelCompass?.();
    this.cancelCompass = null;
    const answer = this.card.data.answer;
    const res = judge(answer, this.guesses, { twist: this.twist, playerCount: this.score.size });
    const gained = new Map(res.points);

    let theft: CloserRevealView["theft"] = null;
    if (this.twist === "theft" && res.winners.length && !res.burned) {
      const ranked = [...this.score].sort((a, b) => b[1] - a[1]);
      const leader = ranked[0];
      if (leader && leader[1] > 0 && !res.winners.includes(leader[0])) {
        const amount = Math.min(CLOSER_POINTS.theft, leader[1]);
        theft = { from: leader[0], to: res.winners[0], amount };
        gained.set(leader[0], (gained.get(leader[0]) ?? 0) - amount);
        gained.set(res.winners[0], (gained.get(res.winners[0]) ?? 0) + amount);
      }
    }

    for (const [id, pts] of gained) {
      if (!pts) continue;
      this.ctx.addScore(id, pts);
      this.score.set(id, (this.score.get(id) ?? 0) + pts);
      this.gained.set(id, (this.gained.get(id) ?? 0) + pts);
    }
    if (!res.burned) for (const id of res.winners) this.crowns.set(id, (this.crowns.get(id) ?? 0) + 1);

    for (const [id, v] of this.guesses) {
      const st = this.stats.get(id);
      if (!st) continue;
      if (!res.burned && res.winners.includes(id)) st.crowns++;
      if (res.exact.includes(id)) st.exact++;
      const rel = Math.abs(v - answer) / Math.max(Math.abs(answer), 1);
      st.worstMiss = Math.max(st.worstMiss, rel);
    }
    for (const id of this.score.keys()) {
      const v = this.guesses.get(id);
      this.last.set(id, {
        index: this.index,
        crown: !res.burned && res.winners.includes(id),
        points: gained.get(id) ?? 0,
        diff: v === undefined ? null : Math.abs(v - answer),
        place: res.places.get(id) ?? null,
      });
    }

    this.reveal = {
      index: this.index,
      answer,
      unit: this.card.data.unit,
      note: this.card.data.note,
      guesses: Object.fromEntries(this.guesses),
      winners: res.winners,
      exact: res.exact,
      gained: Object.fromEntries(gained),
      burned: res.burned,
      theft,
      median: median([...this.guesses.values()]),
    };
    this.enter("reveal", CLOSER_TIMING.reveal, () => this.afterReveal());
  }

  private afterReveal() {
    if (this.index >= CLOSER_TOTAL) return this.finish();
    if (this.index % CLOSER_SCORES_EVERY === 0) {
      this.enter("scores", CLOSER_TIMING.scores, () => {
        this.gained = new Map();
        this.nextQuestion();
      });
      return;
    }
    this.nextQuestion();
  }

  private finish() {
    this.awards = this.computeAwards();
    this.card = null;
    this.enter("final", null);
  }

  private computeAwards(): CloserAward[] {
    const best = (key: keyof Stats, min: number) => {
      let top: [string, number] | null = null;
      for (const [id, s] of this.stats) if (s[key] >= min && (!top || s[key] > top[1])) top = [id, s[key]];
      return top;
    };
    const out: CloserAward[] = [];
    const crowns = best("crowns", 1);
    if (crowns) out.push({ id: "crowns", emoji: "👑", title: "Найточніше око", playerId: crowns[0], text: `корон: ${crowns[1]}` });
    const exact = best("exact", 1);
    if (exact) out.push({ id: "exact", emoji: "🎯", title: "В яблучко", playerId: exact[0], text: `точних відповідей: ${exact[1]}` });
    const miss = best("worstMiss", 2);
    if (miss)
      out.push({
        id: "miss",
        emoji: "🌌",
        title: "Пальцем у небо",
        playerId: miss[0],
        text: `найбільший промах: ×${Math.round(miss[1] + 1).toLocaleString("uk")}`,
      });
    return out;
  }

  /** Питання: спершу схвалені з адмінки, потім вбудовані; без повторів у кімнаті; категорія — не як минула */
  private draw(): Card {
    const fromDb = this.ctx.content<CloserQuestionData>();
    const builtIn = CLOSER_QUESTIONS.map(({ id, ...data }) => ({ id, data }));
    const all: Card[] = [...fromDb, ...builtIn];
    const seenText = new Set<string>();
    const unique = all.filter((c) => {
      const k = c.data.text.toLocaleLowerCase("uk");
      if (seenText.has(k)) return false;
      seenText.add(k);
      return true;
    });
    // «Статист» — лише відсоткові питання (якщо раптом їх немає зовсім — усі)
    const fit = this.mode === "stat" ? unique.filter((c) => isPercentQuestion(c.data)) : unique;
    const source = fit.length ? fit : unique;
    let pool = unseen(this.ctx.usedContent, source.filter((c) => !this.used.has(c.id)), 1, this.ctx.random);
    if (!pool.length) pool = source;
    // Схвалені з бази — першими, поки є невикористані
    const dbIds = new Set(fromDb.map((c) => c.id));
    const db = pool.filter((c) => dbIds.has(c.id));
    if (db.length) pool = db;
    const otherCat = pool.filter((c) => c.data.category !== this.lastCategory);
    if (otherCat.length) pool = otherCat;
    const pick = pool[Math.floor(this.ctx.random() * pool.length)];
    this.used.add(pick.id);
    this.ctx.usedContent.add(pick.id);
    this.lastCategory = pick.data.category;
    return pick;
  }

  // ---------- Службове ----------

  private enter(phase: CloserPhase, ms: number | null, then?: () => void) {
    this.cancelTimer?.();
    this.cancelTimer = null;
    this.phase = phase;
    const now = this.ctx.now();
    this.timer = ms === null ? null : { endsAt: now + ms, duration: ms };
    if (ms !== null && then) this.cancelTimer = this.ctx.schedule(ms, then);
    this.publish();
    for (const id of this.score.keys()) this.sendPrivate(id);
  }

  private publish() {
    const c = this.card;
    this.ctx.setPublic({
      phase: this.phase,
      mode: this.mode,
      votes: Object.fromEntries(this.votes),
      serverNow: this.ctx.now(),
      timer: this.timer,
      index: this.index,
      total: CLOSER_TOTAL,
      twist: this.twist,
      question:
        c && (this.phase === "question" || this.phase === "bets" || this.phase === "reveal")
          ? {
              index: this.index,
              total: CLOSER_TOTAL,
              category: c.data.category,
              text: c.data.text,
              unit: c.data.unit,
              twist: this.twist,
              compass: this.compass,
            }
          : null,
      done: this.phase === "question" ? [...this.guesses.keys()] : [],
      live: this.phase === "bets" || (this.twist === "spy" && this.phase === "question") ? Object.fromEntries(this.guesses) : null,
      saboteur: this.saboteur,
      victim: this.victim,
      reveal: this.phase === "reveal" ? this.reveal : null,
      crowns: Object.fromEntries(this.crowns),
      gained: Object.fromEntries(this.gained),
      awards: this.awards,
    });
  }

  private sendPrivate(id: string) {
    this.ctx.setPrivate(id, {
      vote: this.votes.get(id) ?? null,
      qKey: this.card ? `q${this.index}` : null,
      myGuess: this.phase === "question" || this.phase === "bets" || this.phase === "reveal" ? this.guesses.get(id) ?? null : null,
      keypad: id === this.victim && (this.phase === "question" || this.phase === "sabotage") ? this.keypad : null,
      saboteur: id === this.saboteur,
      last: this.last.get(id) ?? null,
    });
  }
}

export const closerGame: GameDefinition = {
  info: getGame("closer")!,
  create: (ctx) => new CloserGame(ctx),
  library: ({ stored }) => stored(),
};
