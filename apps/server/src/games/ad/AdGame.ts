import { albOptionSteal, albWordSteal } from "../albatross.ts";
import type { AlbPlan } from "@vechirka/shared";
import {
  AD_BEST_BONUS,
  AD_FINE_MAX,
  AD_MASCOTS,
  AD_MUSIC,
  AD_SLOGAN_MAX,
  AD_VOICES,
  AD_VOTE_POINTS,
  adShowPlan,
  getGame,
  type AdAction,
  type AdAward,
  type AdDraft,
  type AdPhase,
  type AdPrivate,
  type AdPublic,
  type AdResult,
  type AdShowPlan,
  type AdView,
} from "@vechirka/shared";
import type { GameContext, GameDefinition, GameInstance } from "../types.ts";
import { cleanText, shuffle, withAdult } from "../util.ts";
import { AD_AUDIENCES, AD_AUDIENCES_ADULT, AD_FILLERS, AD_FINE_FILLERS, AD_PRODUCTS, AD_PRODUCTS_ADULT } from "./content.ts";

const speed = Number(process.env.GAME_SPEED) || 1;

/** Тривалості фаз, мс */
export const AD_TIMING = {
  intro: 12_000,
  roundIntro: 5000,
  write: 100_000,
  vote: 35_000,
  result: 12_000,
  scores: 6000,
  allDoneGrace: 800,
  /** Пауза між роликами */
  showGap: 1200,
};
if (speed !== 1) for (const k of Object.keys(AD_TIMING) as (keyof typeof AD_TIMING)[]) AD_TIMING[k] /= speed;

export const AD_ROUNDS = 2;
const MULTIPLIERS = [1, 2];
const REROLLS = 1;

interface Brief {
  product: string;
  audience: string;
  rerolls: number;
}

interface Ad extends AdView {
  author: string;
}

export class AdGame implements GameInstance {
  private phase: AdPhase = "intro";
  private round = 0;
  private timer: { endsAt: number; duration: number } | null = null;
  private cancelTimer: (() => void) | null = null;

  private products: string[] = [];
  private audiences: string[] = [];
  private briefs = new Map<string, Brief>();
  private drafts = new Map<string, AdDraft>();
  private ads: Ad[] = [];
  private showIndex = 0;
  private plan: AdShowPlan | null = null;
  private votes = new Map<string, number[]>();
  private results: AdResult[] = [];
  private gained: Record<string, number> = {};
  private errors = new Map<string, string>();
  private stats = new Map<string, { votes: number; best: number }>();
  private awards: AdAward[] = [];

  constructor(private ctx: GameContext<AdPublic, AdPrivate>) {}

  start() {
    const r = this.ctx.random;
    this.products = shuffle(withAdult(AD_PRODUCTS, AD_PRODUCTS_ADULT, this.ctx.adult, r), r);
    this.audiences = shuffle(withAdult(AD_AUDIENCES, AD_AUDIENCES_ADULT, this.ctx.adult, r), r);
    this.enter("intro", AD_TIMING.intro, () => this.startRound(1));
  }

  dispose() {
    this.cancelTimer?.();
    this.cancelTimer = null;
  }

  private enter(phase: AdPhase, duration: number | null, onTimeout?: () => void) {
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

  /** Наступний продукт і аудиторія з колоди (колода тасується знову, коли скінчилась) */
  private draw(): { product: string; audience: string } {
    const take = (deck: string[], base: () => string[]) => {
      if (!deck.length) deck.push(...shuffle(base(), this.ctx.random));
      return deck.shift()!;
    };
    return {
      product: take(this.products, () => withAdult(AD_PRODUCTS, AD_PRODUCTS_ADULT, this.ctx.adult, this.ctx.random)),
      audience: take(this.audiences, () => withAdult(AD_AUDIENCES, AD_AUDIENCES_ADULT, this.ctx.adult, this.ctx.random)),
    };
  }

  // ---------- Раунд ----------

  private startRound(round: number) {
    this.round = round;
    this.gained = {};
    this.results = [];
    this.ads = [];
    this.votes.clear();
    this.errors.clear();
    this.drafts.clear();
    this.briefs.clear();
    for (const p of this.ctx.players()) this.briefs.set(p.id, { ...this.draw(), rerolls: REROLLS });
    this.enter("roundIntro", AD_TIMING.roundIntro, () => this.enter("write", AD_TIMING.write, () => this.startShow()));
  }

  private startShow() {
    const pick = <T,>(a: T[]) => a[Math.floor(this.ctx.random() * a.length)];
    const ads: Ad[] = [];
    for (const p of this.ctx.players()) {
      const b = this.briefs.get(p.id);
      if (!b) continue;
      const d = this.drafts.get(p.id);
      ads.push({
        index: 0,
        product: b.product,
        audience: b.audience,
        slogan: d?.slogan ?? pick(AD_FILLERS),
        fine: d ? d.fine : pick(AD_FINE_FILLERS),
        voice: d?.voice ?? pick(AD_VOICES).id,
        music: d?.music ?? pick(AD_MUSIC).id,
        mascot: d?.mascot ?? pick(AD_MASCOTS),
        author: p.id,
        auto: !d,
      });
    }
    this.ads = shuffle(ads, this.ctx.random).map((a, index) => ({ ...a, index }));
    if (!this.ads.length) return this.showScores();
    this.showAd(0);
  }

  private showAd(index: number) {
    this.showIndex = index;
    this.plan = adShowPlan(this.ads[index], speed);
    this.enter("show", this.plan.end + AD_TIMING.showGap, () => (index + 1 < this.ads.length ? this.showAd(index + 1) : this.startVote()));
  }

  // ---------- Голосування ----------

  private get votesEach() {
    return this.ctx.players().length >= 5 ? 2 : 1;
  }

  private votable(playerId: string) {
    return this.ads.filter((a) => a.author !== playerId && !a.auto).map((a) => a.index);
  }

  private votesFor(playerId: string) {
    return Math.min(this.votesEach, this.votable(playerId).length);
  }

  private startVote() {
    this.plan = null;
    this.votes.clear();
    if (!this.ctx.players().some((p) => this.votesFor(p.id) > 0)) return this.showResults();
    this.enter("vote", AD_TIMING.vote, () => this.showResults());
  }

  private showResults() {
    const mult = this.multiplier;
    const voters = new Map<number, string[]>();
    for (const [v, list] of this.votes) for (const i of list) voters.set(i, [...(voters.get(i) ?? []), v]);
    const max = Math.max(0, ...this.ads.map((a) => voters.get(a.index)?.length ?? 0));
    this.results = this.ads.map((a) => {
      const vs = voters.get(a.index) ?? [];
      const best = max > 0 && vs.length === max;
      const points = a.auto ? 0 : (vs.length * AD_VOTE_POINTS + (best ? AD_BEST_BONUS : 0)) * mult;
      if (!a.auto) {
        const st = this.statsOf(a.author);
        st.votes += vs.length;
        if (best) st.best++;
        if (points) this.gained[a.author] = (this.gained[a.author] ?? 0) + points;
      }
      return { ...this.view(a, true), voters: vs, points, best };
    });
    this.enter("result", AD_TIMING.result, () => this.showScores());
  }

  private showScores() {
    for (const [id, pts] of Object.entries(this.gained)) this.ctx.addScore(id, pts);
    this.enter("scores", AD_TIMING.scores, () => {
      if (this.round < AD_ROUNDS) this.startRound(this.round + 1);
      else this.finish();
    });
  }

  private statsOf(id: string) {
    let st = this.stats.get(id);
    if (!st) this.stats.set(id, (st = { votes: 0, best: 0 }));
    return st;
  }

  private finish() {
    const top = (key: "votes" | "best") => {
      let w: [string, number] | null = null;
      for (const p of this.ctx.players()) {
        const v = this.stats.get(p.id)?.[key] ?? 0;
        if (v > 0 && (!w || v > w[1])) w = [p.id, v];
      }
      return w;
    };
    this.awards = [];
    const votes = top("votes");
    if (votes) this.awards.push({ id: "votes", emoji: "📺", title: "Рекламний геній", playerId: votes[0], text: `голосів: ${votes[1]}` });
    const best = top("best");
    if (best) this.awards.push({ id: "best", emoji: "🏆", title: "Золотий джингл", playerId: best[0], text: `найкращих роликів: ${best[1]}` });
    this.enter("final", null);
  }

  // ---------- Дії ----------

  onAction(playerId: string, raw: unknown) {
    const a = raw as AdAction;
    if (!a || typeof a !== "object" || !this.ctx.players().some((p) => p.id === playerId)) return;
    if (a.type === "reroll") this.reroll(playerId);
    else if (a.type === "submit") this.submit(playerId, a);
    else if (a.type === "vote" && typeof a.index === "number") this.vote(playerId, a.index);
  }

  private reroll(playerId: string) {
    const b = this.briefs.get(playerId);
    if (this.phase !== "write" || !b || b.rerolls <= 0 || this.drafts.has(playerId)) return;
    this.briefs.set(playerId, { ...this.draw(), rerolls: b.rerolls - 1 });
    this.publish();
  }

  private submit(playerId: string, a: Partial<AdDraft>) {
    if (this.phase !== "write" || !this.briefs.has(playerId)) return;
    const slogan = cleanText(String(a.slogan ?? ""), AD_SLOGAN_MAX);
    if (!slogan) {
      this.errors.set(playerId, "Без слогана реклама не працює 🙂");
      this.publish();
      return;
    }
    this.errors.delete(playerId);
    this.drafts.set(playerId, {
      slogan,
      fine: cleanText(String(a.fine ?? ""), AD_FINE_MAX),
      voice: AD_VOICES.find((v) => v.id === a.voice)?.id ?? AD_VOICES[0].id,
      music: AD_MUSIC.find((m) => m.id === a.music)?.id ?? AD_MUSIC[0].id,
      mascot: AD_MASCOTS.includes(String(a.mascot)) ? String(a.mascot) : AD_MASCOTS[0],
    });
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

  /** Западліст: висмикує слово зі слогана або ховає ролик на голосуванні */
  albatross(): AlbPlan | null {
    const { actors, done } = this.actorsAndDone();
    const busy = (id: string) => actors.includes(id) && !done.includes(id);
    if (this.phase === "write") return albWordSteal(this.ctx, this.timer, busy);
    if (this.phase === "vote")
      return albOptionSteal(
        this.ctx,
        this.timer,
        busy,
        () => this.ads.map((a) => a.product),
        (id, i) => this.votable(id).includes(i) && !(this.votes.get(id) ?? []).includes(i),
      );
    return null;
  }

  private actorsAndDone() {
    const players = this.ctx.players();
    if (this.phase === "write") {
      const actors = players.filter((p) => this.briefs.has(p.id)).map((p) => p.id);
      return { actors, done: actors.filter((id) => this.drafts.has(id)) };
    }
    if (this.phase === "vote") {
      const actors = players.filter((p) => this.votesFor(p.id) > 0).map((p) => p.id);
      return { actors, done: actors.filter((id) => (this.votes.get(id)?.length ?? 0) >= this.votesFor(id)) };
    }
    return { actors: [], done: [] };
  }

  private checkAllDone() {
    const next: Partial<Record<AdPhase, () => void>> = { write: () => this.startShow(), vote: () => this.showResults() };
    const go = next[this.phase];
    if (!go) return;
    const { actors, done } = this.actorsAndDone();
    const connected = new Set(this.ctx.players().filter((p) => p.connected).map((p) => p.id));
    const active = actors.filter((id) => connected.has(id));
    if (!active.length || !active.every((id) => done.includes(id))) return;
    this.cancelTimer?.();
    this.cancelTimer = this.ctx.schedule(AD_TIMING.allDoneGrace, go);
  }

  // ---------- Стан ----------

  private view(a: Ad, withAuthor: boolean): AdView {
    return { ...a, author: withAuthor && !a.auto ? a.author : null };
  }

  private publish() {
    const { actors, done } = this.actorsAndDone();
    const show = this.phase === "show" || this.phase === "vote" || this.phase === "result";
    this.ctx.setPublic({
      phase: this.phase,
      round: this.round,
      totalRounds: AD_ROUNDS,
      multiplier: this.multiplier,
      timer: this.timer,
      serverNow: this.ctx.now(),
      ads: show ? this.ads.map((a) => this.view(a, this.phase === "result")) : [],
      showIndex: this.showIndex,
      plan: this.phase === "show" ? this.plan : null,
      actors,
      done,
      votesEach: this.votesEach,
      results: this.phase === "result" ? this.results : [],
      gained: this.phase === "scores" ? this.gained : {},
      awards: this.phase === "final" ? this.awards : [],
    });
    for (const p of this.ctx.players()) {
      const b = this.briefs.get(p.id);
      this.ctx.setPrivate(p.id, {
        brief: this.phase === "write" && b ? { ...b } : null,
        draft: this.drafts.get(p.id) ?? null,
        mine: this.ads.find((a) => a.author === p.id)?.index ?? null,
        myVotes: this.votes.get(p.id) ?? [],
        error: this.errors.get(p.id) ?? null,
      });
    }
  }
}

export const adGame: GameDefinition = {
  info: getGame("ad")!,
  create: (ctx) => new AdGame(ctx),
};
