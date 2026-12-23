import { albOptionSteal, albWordSteal } from "../albatross.ts";
import type { AlbPlan } from "@vechirka/shared";
import {
  MANUAL_BEST_BONUS,
  MANUAL_GIFT_BONUS,
  MANUAL_GIFT_MAX,
  MANUAL_STEP_MAX,
  MANUAL_VOTE_POINTS,
  MANUAL_WORD_BONUS,
  getGame,
  type ManualAction,
  type ManualAward,
  type ManualGift,
  type ManualPhase,
  type ManualPrivate,
  type ManualPublic,
  type ManualStepResult,
  type ManualStepView,
  type ManualTopic,
} from "@vechirka/shared";
import type { GameContext, GameDefinition, GameInstance } from "../types.ts";
import { cleanText, normalizeAnswer, shuffle, withAdult } from "../util.ts";
import {
  MANUAL_FILLERS,
  MANUAL_FILLERS_ADULT,
  MANUAL_LABELS,
  MANUAL_TOPICS,
  MANUAL_TOPICS_ADULT,
  MANUAL_WORDS,
  MANUAL_WORDS_ADULT,
} from "./content.ts";
import { unseen } from "../seen.ts";

/** Тривалості фаз, мс */
export const MANUAL_TIMING = {
  intro: 11_000,
  roundIntro: 5000,
  gift: 16_000,
  /** На один крок; хто пише два — має вдвічі більше */
  write: 60_000,
  vote: 30_000,
  result: 10_000,
  scores: 6000,
  allDoneGrace: 800,
  /** Читання: пауза перед кроком і ~75 мс на літеру */
  readLead: 1500,
  readStepGap: 1200,
  readPerChar: 75,
  readTail: 2500,
};

const speed = Number(process.env.GAME_SPEED) || 1;
if (speed !== 1) for (const k of Object.keys(MANUAL_TIMING) as (keyof typeof MANUAL_TIMING)[]) MANUAL_TIMING[k] /= speed;

export const MANUAL_ROUNDS = 3;
const MULTIPLIERS = [1, 1, 2];

interface Step {
  index: number;
  author: string;
  word: string;
  giver: string | null;
  label: string;
  text: string | null;
  auto: boolean;
}

/** Чи згадано слово: шукаємо основу (без двох останніх літер) — щоб «бегемота», «бегемотом» теж рахувалися */
export function usesWord(text: string, word: string): boolean {
  const t = normalizeAnswer(text);
  const w = normalizeAnswer(word);
  const stem = w.length > 5 ? w.slice(0, w.length - 2) : w.length > 3 ? w.slice(0, w.length - 1) : w;
  return t.split(" ").some((x) => x.startsWith(stem));
}

export class ManualGame implements GameInstance {
  private phase: ManualPhase = "intro";
  private round = 0;
  private topics: ManualTopic[] | null = null;
  private timer: { endsAt: number; duration: number } | null = null;
  private cancelTimer: (() => void) | null = null;

  private topic: ManualTopic | null = null;
  private steps: Step[] = [];
  private stepAt: number[] = [];
  /** Хто кому підкидає слово (з другого раунду) */
  private gifts = new Map<string, ManualGift>();
  private votes = new Map<string, number[]>();
  private results: ManualStepResult[] = [];
  private gained: Record<string, number> = {};
  private errors = new Map<string, string>();
  private stats = new Map<string, { votes: number; words: number; best: number }>();
  private awards: ManualAward[] = [];

  constructor(private ctx: GameContext<ManualPublic, ManualPrivate>) {}

  start() {
    this.enter("intro", MANUAL_TIMING.intro, () => this.startRound(1));
  }

  dispose() {
    this.cancelTimer?.();
    this.cancelTimer = null;
  }

  private enter(phase: ManualPhase, duration: number | null, onTimeout?: () => void) {
    this.cancelTimer?.();
    this.cancelTimer = null;
    this.phase = phase;
    if (duration !== null && onTimeout) {
      this.timer = { endsAt: this.ctx.now() + duration, duration };
      this.cancelTimer = this.ctx.schedule(duration, onTimeout);
    } else this.timer = null;
    this.publish();
  }

  private get multiplier() {
    return MULTIPLIERS[this.round - 1] ?? 1;
  }

  private takeTopic(): ManualTopic {
    const all = (this.topics ??= withAdult(MANUAL_TOPICS, MANUAL_TOPICS_ADULT, this.ctx.adult, this.ctx.random, (t) => !this.ctx.usedContent.has(t.id)));
    const fresh = unseen(this.ctx.usedContent, all, 1, this.ctx.random);
    const t = fresh[Math.floor(this.ctx.random() * fresh.length)];
    this.ctx.usedContent.add(t.id);
    return t;
  }

  // ---------- Раунд ----------

  private startRound(round: number) {
    this.round = round;
    this.topic = this.takeTopic();
    this.gained = {};
    this.results = [];
    this.votes.clear();
    this.errors.clear();
    const players = shuffle(this.ctx.players(), this.ctx.random);
    // У малій компанії кожен пише по два кроки — інструкція не має бути куцою
    const perPlayer = players.length <= 4 ? 2 : 1;
    const authors = Array.from({ length: players.length * perPlayer }, (_, i) => players[i % players.length].id);
    const words = shuffle(withAdult(MANUAL_WORDS, MANUAL_WORDS_ADULT, this.ctx.adult, this.ctx.random), this.ctx.random);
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
    this.gifts.clear();
    const write = () => {
      this.applyGifts();
      this.enter("write", MANUAL_TIMING.write * perPlayer, () => this.startRead());
    };
    if (round === 1) return this.enter("roundIntro", MANUAL_TIMING.roundIntro, write);
    // Далі слова обирає компанія: кожен підкидає «свиню» наступному по колу
    const spare = words.slice(authors.length);
    players.forEach((p, i) =>
      this.gifts.set(p.id, {
        to: players[(i + 1) % players.length].id,
        options: [0, 1, 2].map((k) => (spare.length ? spare : words)[(i * 3 + k) % (spare.length || words.length)]),
        picked: null,
      }),
    );
    this.afterGift = write;
    this.enter("roundIntro", MANUAL_TIMING.roundIntro, () => this.enter("gift", MANUAL_TIMING.gift, write));
  }

  private afterGift: () => void = () => {};

  /** Підкинуте слово замінює секретне в першому кроці адресата */
  private applyGifts() {
    for (const [giver, g] of this.gifts) {
      const step = this.steps.find((s) => s.author === g.to);
      if (!step || !g.picked) continue;
      step.word = g.picked;
      step.giver = giver;
    }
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

  /** Під час читання: який крок звучить зараз — за нього можна засміятися */
  laughable() {
    if (this.phase !== "read" || !this.timer) return null;
    const elapsed = this.ctx.now() - (this.timer.endsAt - this.timer.duration);
    const step = this.steps[this.stepAt.filter((t) => elapsed >= t).length - 1];
    return step && !step.auto ? { key: `manual-${this.round}-${step.index}`, authors: [step.author] } : null;
  }

  private startRead() {
    const fillers = shuffle(withAdult(MANUAL_FILLERS, MANUAL_FILLERS_ADULT, this.ctx.adult, this.ctx.random), this.ctx.random);
    let f = 0;
    for (const s of this.steps)
      if (!s.text) {
        s.text = fillers[f++ % fillers.length];
        s.auto = true;
      }
    this.stepAt = [];
    let t = MANUAL_TIMING.readLead;
    for (const s of this.steps) {
      this.stepAt.push(Math.round(t));
      t += MANUAL_TIMING.readStepGap + (s.text!.length + 12) * MANUAL_TIMING.readPerChar;
    }
    this.enter("read", Math.round(t + MANUAL_TIMING.readTail), () => this.startVote());
  }

  // ---------- Голосування ----------

  private get votesEach() {
    return this.ctx.players().length >= 5 ? 2 : 1;
  }

  /** За які кроки гравець може голосувати: не свої і не дописані грою */
  private votable(playerId: string) {
    return this.steps.filter((s) => s.author !== playerId && !s.auto).map((s) => s.index);
  }

  private votesFor(playerId: string) {
    return Math.min(this.votesEach, this.votable(playerId).length);
  }

  private startVote() {
    this.votes.clear();
    if (!this.ctx.players().some((p) => this.votesFor(p.id) > 0)) return this.showResults();
    this.enter("vote", MANUAL_TIMING.vote, () => this.showResults());
  }

  private showResults() {
    const mult = this.multiplier;
    const voters = new Map<number, string[]>();
    for (const [v, list] of this.votes) for (const i of list) voters.set(i, [...(voters.get(i) ?? []), v]);
    const max = Math.max(0, ...this.steps.map((s) => voters.get(s.index)?.length ?? 0));
    this.results = this.steps.map((s) => {
      const vs = voters.get(s.index) ?? [];
      const best = max > 0 && vs.length === max;
      const used = !s.auto && usesWord(s.text!, s.word);
      const points = s.auto ? 0 : vs.length * MANUAL_VOTE_POINTS * mult + (best ? MANUAL_BEST_BONUS * mult : 0) + (used ? (s.giver ? MANUAL_GIFT_BONUS : MANUAL_WORD_BONUS) * mult : 0);
      if (!s.auto && !used && s.giver) this.gained[s.giver] = (this.gained[s.giver] ?? 0) + MANUAL_GIFT_BONUS * mult;
      if (!s.auto) {
        const st = this.statsOf(s.author);
        st.votes += vs.length;
        if (used) st.words++;
        if (best) st.best++;
        if (points) this.gained[s.author] = (this.gained[s.author] ?? 0) + points;
      }
      return { ...this.view(s), giver: s.giver, voters: vs, points, best };
    });
    this.enter("result", MANUAL_TIMING.result, () => this.showScores());
  }

  private showScores() {
    for (const [id, pts] of Object.entries(this.gained)) this.ctx.addScore(id, pts);
    this.enter("scores", MANUAL_TIMING.scores, () => {
      if (this.round < MANUAL_ROUNDS) this.startRound(this.round + 1);
      else this.finish();
    });
  }

  private statsOf(id: string) {
    let st = this.stats.get(id);
    if (!st) this.stats.set(id, (st = { votes: 0, words: 0, best: 0 }));
    return st;
  }

  private finish() {
    const top = (key: "votes" | "words" | "best") => {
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
    if (words) this.awards.push({ id: "words", emoji: "🔤", title: "Майстер вплітання", playerId: words[0], text: `секретних слів: ${words[1]}` });
    const best = top("best");
    if (best) this.awards.push({ id: "best", emoji: "📜", title: "Головний технолог", playerId: best[0], text: `найабсурдніших кроків: ${best[1]}` });
    this.enter("final", null);
  }

  // ---------- Дії ----------

  onAction(playerId: string, raw: unknown) {
    const a = raw as ManualAction;
    if (!a || typeof a !== "object" || !this.ctx.players().some((p) => p.id === playerId)) return;
    if (a.type === "step" && typeof a.text === "string" && typeof a.index === "number") this.write(playerId, a.index, a.text);
    else if (a.type === "gift" && typeof a.word === "string") this.pickGift(playerId, a.word);
    else if (a.type === "vote" && typeof a.index === "number") this.vote(playerId, a.index);
  }

  private write(playerId: string, index: number, raw: string) {
    const s = this.steps[index];
    if (this.phase !== "write" || !s || s.author !== playerId) return;
    const text = cleanText(raw, MANUAL_STEP_MAX);
    if (!text) this.errors.set(playerId, "Напиши хоч щось 🙂");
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

  /** Западліст: підміняє слово в кроці, що пишеться, або ховає крок на голосуванні */
  albatross(): AlbPlan | null {
    const { actors, done } = this.actorsAndDone();
    const busy = (id: string) => actors.includes(id) && !done.includes(id);
    if (this.phase === "write") return albWordSteal(this.ctx, this.timer, busy);
    if (this.phase === "vote")
      return albOptionSteal(
        this.ctx,
        this.timer,
        busy,
        () => this.steps.map((s) => s.text ?? ""),
        (id, i) => this.votable(id).includes(this.steps[i].index) && !(this.votes.get(id) ?? []).includes(this.steps[i].index),
      );
    return null;
  }

  private actorsAndDone() {
    const players = this.ctx.players();
    if (this.phase === "gift") {
      const actors = players.filter((p) => this.gifts.has(p.id)).map((p) => p.id);
      return { actors, done: actors.filter((id) => this.gifts.get(id)!.picked) };
    }
    if (this.phase === "write") {
      const actors = players.filter((p) => this.steps.some((s) => s.author === p.id)).map((p) => p.id);
      return { actors, done: actors.filter((id) => this.steps.every((s) => s.author !== id || s.text)) };
    }
    if (this.phase === "vote") {
      const actors = players.filter((p) => this.votesFor(p.id) > 0).map((p) => p.id);
      return { actors, done: actors.filter((id) => (this.votes.get(id)?.length ?? 0) >= this.votesFor(id)) };
    }
    return { actors: [], done: [] };
  }

  private checkAllDone() {
    const next: Partial<Record<ManualPhase, () => void>> = { gift: () => this.afterGift(), write: () => this.startRead(), vote: () => this.showResults() };
    const go = next[this.phase];
    if (!go) return;
    const { actors, done } = this.actorsAndDone();
    const connected = new Set(this.ctx.players().filter((p) => p.connected).map((p) => p.id));
    const active = actors.filter((id) => connected.has(id));
    if (!active.length || !active.every((id) => done.includes(id))) return;
    this.cancelTimer?.();
    this.cancelTimer = this.ctx.schedule(MANUAL_TIMING.allDoneGrace, go);
  }

  // ---------- Стан ----------

  private view(s: Step): ManualStepView {
    return { index: s.index, text: s.text ?? "", author: s.auto ? null : s.author, word: s.word, used: !s.auto && !!s.text && usesWord(s.text, s.word), giver: this.phase === "result" ? s.giver : null, auto: s.auto };
  }

  private publish() {
    const { actors, done } = this.actorsAndDone();
    const show = this.phase === "read" || this.phase === "vote" || this.phase === "result";
    this.ctx.setPublic({
      phase: this.phase,
      round: this.round,
      totalRounds: MANUAL_ROUNDS,
      multiplier: this.multiplier,
      timer: this.timer,
      serverNow: this.ctx.now(),
      topic: this.phase === "intro" || this.phase === "final" ? null : this.topic,
      stepCount: this.steps.length,
      actors,
      done,
      // Під час читання й голосування не видаємо авторів
      steps: show ? this.steps.map((s) => ({ ...this.view(s), author: this.phase === "result" ? this.view(s).author : null })) : [],
      stepAt: this.phase === "read" ? this.stepAt : [],
      votesEach: this.votesEach,
      results: this.phase === "result" ? this.results : [],
      gained: this.phase === "scores" ? this.gained : {},
      awards: this.phase === "final" ? this.awards : [],
    });
    for (const p of this.ctx.players()) {
      const mine = this.steps.filter((s) => s.author === p.id);
      this.ctx.setPrivate(p.id, {
        slots:
          this.phase === "write"
            ? mine.map((s) => ({ index: s.index, total: this.steps.length, label: s.label, word: s.word, gifted: !!s.giver, text: s.text }))
            : [],
        mine: mine.map((s) => s.index),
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
  library: ({ adult }) => [...MANUAL_TOPICS, ...(adult ? MANUAL_TOPICS_ADULT : [])].map((t) => t.id),
};
