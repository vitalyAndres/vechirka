import { albOptionSteal, albWordSteal } from "../albatross.ts";
import type { AlbPlan } from "@vechirka/shared";
import {
  AD_ACTORS,
  AD_CASHBACK,
  AD_FINE_MAX,
  AD_FORMATS,
  AD_GENRES,
  AD_HIT_BILLS,
  AD_MUSIC,
  AD_PER_AD,
  AD_PROBLEM_MAX,
  AD_PRODUCT_MAX,
  AD_RATE,
  AD_SHORT_FROM,
  AD_SLOGAN_MAX,
  AD_VOICES,
  AD_WALLET,
  AD_WORD_MAX,
  adReplaceWord,
  adShowPlan,
  getAdGenre,
  getGame,
  type AdAction,
  type AdAward,
  type AdCast,
  type AdCredit,
  type AdDraft,
  type AdPay,
  type AdPhase,
  type AdPrivate,
  type AdPublic,
  type AdRelayStep,
  type AdResult,
  type AdRole,
  type AdShowPlan,
  type AdView,
} from "@vechirka/shared";
import type { GameContext, GameDefinition, GameInstance } from "../types.ts";
import { cleanText, shuffle, withAdult } from "../util.ts";
import {
  AD_AUDIENCES,
  AD_AUDIENCES_ADULT,
  AD_FILLERS,
  AD_FILLERS_ADULT,
  AD_FINE_FILLERS,
  AD_PROBLEMS,
  AD_PROBLEMS_ADULT,
  AD_PRODUCTS,
  AD_PRODUCTS_ADULT,
} from "./content.ts";
import { staleness } from "../seen.ts";

const speed = Number(process.env.GAME_SPEED) || 1;

/** Тривалості фаз, мс */
export const AD_TIMING = {
  intro: 12_000,
  roundIntro: 6000,
  /** Один крок естафети; останній довший — треба ще зняти ролик */
  relay: 40_000,
  relayLast: 50_000,
  invent: 30_000,
  write: 80_000,
  finale: 65_000,
  edit: 25_000,
  sale: 18_000,
  result: 13_000,
  scores: 6000,
  allDoneGrace: 800,
  /** Пауза після ролика: ще можна кинути купюру */
  showGap: 1800,
  showGapShort: 900,
};
if (speed !== 1) for (const k of Object.keys(AD_TIMING) as (keyof typeof AD_TIMING)[]) AD_TIMING[k] /= speed;

const MULTIPLIERS = [1, 1, 2];
const REROLLS = 1;
const upperFirst = (s: string) => s.charAt(0).toLocaleUpperCase("uk") + s.slice(1);

/** Майбутній ролик: хто над ним працює і що вже готово */
interface Job {
  product: string;
  audience: string;
  /** Хто вигадав продукт і править слоган */
  client: string | null;
  /** Чи продукт справді вигадав замовник */
  invented: boolean;
  rerolls: number;
  /** Хто пише: в естафеті — троє по черзі, інакше — один автор */
  crew: string[];
  problem: string;
  slogan: string;
  fine: string;
  cast: AdCast | null;
  genre: string | null;
  edit: { word: number; from: string } | null;
  /** Що зроблено насправді, а не дописано грою */
  wrote: Set<AdRole>;
}

type Deck = "products" | "audiences" | "problems" | "slogans" | "fines";

export class AdGame implements GameInstance {
  private phase: AdPhase = "intro";
  private round = 0;
  private step: AdRelayStep = 0;
  private timer: { endsAt: number; duration: number } | null = null;
  private cancelTimer: (() => void) | null = null;

  private decks: Record<Deck, string[]> = { products: [], audiences: [], problems: [], slogans: [], fines: [] };
  /** Ролики раунду; гравець пише jobs[jobOf(гравець)] */
  private jobs: Job[] = [];
  private inventions = new Map<string, { ideas: string[]; product: string | null }>();
  private drafts = new Map<string, AdDraft>();
  private ideas = new Map<string, string[]>();
  private genres = new Map<string, string[]>();
  private edits = new Map<string, { word: number | null; to: string }>();
  private errors = new Map<string, string>();

  private ads: AdView[] = [];
  private showIndex = 0;
  private plan: AdShowPlan | null = null;
  private wallet = new Map<string, number>();
  private spent = new Map<string, Record<number, number>>();
  /** Розпродаж: гаманець закрито */
  private left = new Set<string>();
  private pays: AdPay[] = [];
  private payId = 0;

  private results: AdResult[] = [];
  private gained: Record<string, number> = {};
  /** Найкасовіші продукти вечора: хіт повертається у фіналі */
  private brands: { product: string; cash: number }[] = [];
  private stats = new Map<string, { money: number; hits: number; spent: number; edits: number }>();
  private awards: AdAward[] = [];

  constructor(private ctx: GameContext<AdPublic, AdPrivate>) {}

  start() {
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

  private get format() {
    return AD_FORMATS[this.round - 1] ?? "relay";
  }

  private get multiplier() {
    return MULTIPLIERS[this.round - 1] ?? 1;
  }

  /** Наступна картка колоди (колода тасується знову, коли скінчилась) */
  private draw(kind: Deck): string {
    const base: Record<Deck, [string[], string[]]> = {
      products: [AD_PRODUCTS, AD_PRODUCTS_ADULT],
      audiences: [AD_AUDIENCES, AD_AUDIENCES_ADULT],
      problems: [AD_PROBLEMS, AD_PROBLEMS_ADULT],
      slogans: [AD_FILLERS, AD_FILLERS_ADULT],
      fines: [AD_FINE_FILLERS, []],
    };
    const deck = this.decks[kind];
    const key = (text: string) => `${kind}:${text}`;
    if (!deck.length) {
      const list = shuffle(withAdult(...base[kind], this.ctx.adult, this.ctx.random, (x) => !this.ctx.usedContent.has(key(x))), this.ctx.random);
      const old = staleness(this.ctx.usedContent, list, key);
      deck.push(...list.sort((a, b) => old(a) - old(b)));
    }
    const card = deck.shift()!;
    this.ctx.usedContent.add(key(card));
    return card;
  }

  private pick<T>(a: readonly T[]) {
    return a[Math.floor(this.ctx.random() * a.length)];
  }

  private randomCast(): AdCast {
    return { voice: this.pick(AD_VOICES).id, music: this.pick(AD_MUSIC).id, actor: this.pick(AD_ACTORS).id };
  }

  // ---------- Раунд ----------

  private startRound(round: number) {
    this.round = round;
    this.step = 0;
    this.gained = {};
    this.results = [];
    this.ads = [];
    this.pays = [];
    this.inventions.clear();
    this.edits.clear();
    const ids = shuffle(this.ctx.players().map((p) => p.id), this.ctx.random);
    const n = ids.length;
    // Хіт вечора повертається: у фіналі всі продають той самий продукт
    const hit = [...this.brands].sort((a, b) => b.cash - a.cash)[0]?.product;
    const shared = this.format === "finale" ? (hit ?? this.draw("products")) : null;
    this.jobs = ids.map((id, i) => ({
      product: shared ?? this.draw("products"),
      audience: shared ? "" : this.draw("audiences"),
      client: this.format === "client" ? ids[(i + n - 1) % n] : null,
      invented: false,
      rerolls: this.format === "relay" ? REROLLS : 0,
      crew: this.format === "relay" ? [0, 1, 2].map((k) => ids[(i + k) % n]) : [id],
      problem: "",
      slogan: "",
      fine: "",
      cast: null,
      genre: null,
      edit: null,
      wrote: new Set(),
    }));
    this.genres.clear();
    if (shared) {
      const pool = shuffle(AD_GENRES.map((g) => g.id), this.ctx.random);
      ids.forEach((id, i) => this.genres.set(id, [pool[i % pool.length], pool[(i + n) % pool.length]]));
    }
    this.enter("roundIntro", AD_TIMING.roundIntro, () => (this.format === "relay" ? this.startRelay(0) : this.format === "client" ? this.startInvent() : this.startWrite()));
  }

  /** Над чим гравець працює зараз */
  private jobOf(id: string): Job | undefined {
    return this.jobs.find((j) => (this.format === "relay" ? j.crew[this.step] === id : j.crew[0] === id));
  }

  private prepareWriting(kinds: Deck[]) {
    this.drafts.clear();
    this.errors.clear();
    this.ideas.clear();
    for (const p of this.ctx.players()) if (this.jobOf(p.id)) this.ideas.set(p.id, kinds.map((k) => this.draw(k)));
  }

  private startRelay(step: AdRelayStep) {
    this.step = step;
    this.prepareWriting(step === 0 ? ["problems", "problems"] : step === 1 ? ["slogans", "slogans"] : ["fines", "fines"]);
    this.enter("relay", step === 2 ? AD_TIMING.relayLast : AD_TIMING.relay, () => this.endRelay());
  }

  private endRelay() {
    const role = (["problem", "slogan", "fine"] as const)[this.step];
    for (const j of this.jobs) {
      const d = this.drafts.get(j.crew[this.step]);
      if (d) j.wrote.add(role);
      j[role] = d?.[role] || this.draw(role === "problem" ? "problems" : role === "slogan" ? "slogans" : "fines");
      if (this.step === 2) j.cast = d ? { voice: d.voice, music: d.music, actor: d.actor } : this.randomCast();
    }
    if (this.step < 2) this.startRelay((this.step + 1) as AdRelayStep);
    else this.startShow();
  }

  /** Другий раунд: продукти вигадують самі гравці — кожен для наступного по колу */
  private startInvent() {
    this.errors.clear();
    for (const j of this.jobs) this.inventions.set(j.client!, { ideas: [this.draw("products"), this.draw("products")], product: null });
    this.enter("invent", AD_TIMING.invent, () => this.startWrite());
  }

  private startWrite() {
    for (const j of this.jobs) {
      const inv = j.client ? this.inventions.get(j.client) : null;
      if (inv?.product) {
        j.product = inv.product;
        j.invented = true;
      }
    }
    this.prepareWriting(this.format === "finale" ? ["slogans", "slogans"] : ["problems", "problems", "problems"]);
    this.enter("write", this.format === "finale" ? AD_TIMING.finale : AD_TIMING.write, () => this.endWrite());
  }

  private endWrite() {
    for (const j of this.jobs) {
      const id = j.crew[0];
      const d = this.drafts.get(id);
      if (d) j.wrote.add("author");
      j.problem = d?.problem || this.draw("problems");
      j.slogan = d?.slogan || this.draw("slogans");
      j.fine = d ? d.fine : this.draw("fines");
      j.genre = this.format === "finale" ? (d?.genre ?? this.genres.get(id)?.[0] ?? AD_GENRES[0].id) : null;
      const g = getAdGenre(j.genre);
      j.cast = { ...this.randomCast(), ...(d ? { voice: d.voice, music: d.music, actor: d.actor } : {}), ...(g ? { voice: g.voice, music: g.music } : {}) };
    }
    if (this.format === "client") this.enter("edit", AD_TIMING.edit, () => this.endEdit());
    else this.startShow();
  }

  private endEdit() {
    for (const j of this.jobs) {
      const e = this.edits.get(j.client!);
      const r = e && e.word !== null ? adReplaceWord(j.slogan, e.word, e.to) : null;
      if (!r) continue;
      j.slogan = r.slogan;
      j.edit = { word: e!.word!, from: r.from };
      j.wrote.add("client");
    }
    this.startShow();
  }

  // ---------- Рекламна пауза ----------

  private creditsOf(j: Job): AdCredit[] {
    if (this.format === "relay") return (["problem", "slogan", "fine"] as const).flatMap((role, k) => (j.wrote.has(role) ? [{ id: j.crew[k], role, rate: AD_RATE.relay }] : []));
    const out: AdCredit[] = [];
    if (j.wrote.has("author")) out.push({ id: j.crew[0], role: "author", rate: AD_RATE.author });
    if (j.client && (j.invented || j.wrote.has("client"))) out.push({ id: j.client, role: "client", rate: AD_RATE.client });
    return out;
  }

  private startShow() {
    // Ролик, до якого ніхто не доклав рук, в ефір не йде
    this.ads = shuffle(this.jobs, this.ctx.random)
      .map((j) => ({ j, credits: this.creditsOf(j) }))
      .filter((x) => x.credits.length)
      .map(({ j, credits }, index) => ({
        index,
        product: j.product,
        audience: j.audience,
        problem: j.problem,
        slogan: j.slogan,
        edit: j.edit,
        fine: j.fine,
        ...j.cast!,
        genre: j.genre,
        short: this.jobs.length >= AD_SHORT_FROM,
        cash: 0,
        credits,
      }));
    this.wallet.clear();
    this.spent.clear();
    this.left.clear();
    for (const p of this.ctx.players()) this.wallet.set(p.id, AD_WALLET);
    if (!this.ads.length) return this.showScores();
    this.showAd(0);
  }

  private showAd(index: number) {
    this.showIndex = index;
    this.plan = adShowPlan(this.ads[index], speed);
    this.enter("show", this.plan.end + (this.ads[index].short ? AD_TIMING.showGapShort : AD_TIMING.showGap), () => (index + 1 < this.ads.length ? this.showAd(index + 1) : this.startSale()));
  }

  /** За власний ролик платити не можна; учасникам естафети — можна, але собі з того нічого не капне */
  private closedFor(id: string, ad: AdView) {
    return !ad.credits.some((c) => c.id !== id) || ad.credits.some((c) => c.id === id && c.role === "author");
  }

  private payable(id: string, index: number) {
    const ad = this.ads[index];
    return !!ad && (this.wallet.get(id) ?? 0) > 0 && (this.spent.get(id)?.[index] ?? 0) < AD_PER_AD && !this.closedFor(id, ad);
  }

  private canBuyMore(id: string) {
    return !this.left.has(id) && this.ads.some((a) => this.payable(id, a.index));
  }

  private startSale() {
    this.plan = null;
    if (!this.ctx.players().some((p) => p.connected && this.canBuyMore(p.id))) return this.showResults();
    this.enter("sale", AD_TIMING.sale, () => this.showResults());
  }

  private pay(id: string, index: number) {
    if (this.phase === "show" ? index !== this.showIndex : this.phase !== "sale" || this.left.has(id)) return;
    if (!this.payable(id, index)) return;
    this.wallet.set(id, this.wallet.get(id)! - 1);
    const mine = this.spent.get(id) ?? {};
    mine[index] = (mine[index] ?? 0) + 1;
    this.spent.set(id, mine);
    this.ads[index].cash++;
    this.pays = [...this.pays, { n: ++this.payId, by: id, ad: index }].slice(-16);
    this.statsOf(id).spent++;
    this.publish();
    this.checkAllDone();
  }

  private showResults() {
    const mult = this.multiplier;
    const max = Math.max(0, ...this.ads.map((a) => a.cash));
    const gain = (id: string, pts: number) => {
      if (pts) this.gained[id] = (this.gained[id] ?? 0) + pts;
    };
    this.results = this.ads.map((a) => {
      const buyers: Record<string, number> = {};
      for (const [id, s] of this.spent) if (s[a.index]) buyers[id] = s[a.index];
      const hit = max > 0 && a.cash === max;
      for (const c of a.credits) {
        const bills = a.cash - (buyers[c.id] ?? 0);
        const pts = (bills + (hit && bills ? AD_HIT_BILLS : 0)) * c.rate * mult;
        gain(c.id, pts);
        const st = this.statsOf(c.id);
        st.money += pts;
        if (hit && bills) st.hits++;
        if (c.role === "client" && a.edit) st.edits += bills;
      }
      if (hit) for (const [id, n] of Object.entries(buyers)) gain(id, n * AD_CASHBACK * mult);
      return { ...a, buyers, hit };
    });
    for (const a of this.ads) this.brands.push({ product: a.product, cash: a.cash });
    this.enter("result", AD_TIMING.result, () => this.showScores());
  }

  private showScores() {
    for (const [id, pts] of Object.entries(this.gained)) this.ctx.addScore(id, pts);
    this.enter("scores", AD_TIMING.scores, () => {
      if (this.round < AD_FORMATS.length) this.startRound(this.round + 1);
      else this.finish();
    });
  }

  private statsOf(id: string) {
    let st = this.stats.get(id);
    if (!st) this.stats.set(id, (st = { money: 0, hits: 0, spent: 0, edits: 0 }));
    return st;
  }

  private finish() {
    const top = (key: "money" | "hits" | "spent" | "edits") => {
      let w: [string, number] | null = null;
      for (const p of this.ctx.players()) {
        const v = this.stats.get(p.id)?.[key] ?? 0;
        if (v > 0 && (!w || v > w[1])) w = [p.id, v];
      }
      return w;
    };
    this.awards = [];
    const money = top("money");
    if (money) this.awards.push({ id: "money", emoji: "💼", title: "Рекламний геній", playerId: money[0], text: `зароблено на рекламі: ${money[1]}` });
    const hits = top("hits");
    if (hits) this.awards.push({ id: "hits", emoji: "🏆", title: "Золотий джингл", playerId: hits[0], text: `хітів продажів: ${hits[1]}` });
    const edits = top("edits");
    if (edits) this.awards.push({ id: "editor", emoji: "🖍️", title: "Замовник завжди правий", playerId: edits[0], text: `купюр за правку: ${edits[1]}` });
    const spender = top("spent");
    if (spender) this.awards.push({ id: "spender", emoji: "💸", title: "Транжира вечора", playerId: spender[0], text: `купюр спущено: ${spender[1]}` });
    this.enter("final", null);
  }

  // ---------- Дії ----------

  onAction(playerId: string, raw: unknown) {
    const a = raw as AdAction;
    if (!a || typeof a !== "object" || !this.ctx.players().some((p) => p.id === playerId)) return;
    if (a.type === "reroll") this.reroll(playerId);
    else if (a.type === "invent" && typeof a.product === "string") this.invent(playerId, a.product);
    else if (a.type === "submit") this.submit(playerId, a);
    else if (a.type === "edit") this.editWord(playerId, a.word, String(a.to ?? ""));
    else if (a.type === "pay" && Number.isInteger(a.index)) this.pay(playerId, a.index);
    else if (a.type === "leave" && this.phase === "sale") {
      this.left.add(playerId);
      this.publish();
      this.checkAllDone();
    }
  }

  private fail(playerId: string, text: string) {
    this.errors.set(playerId, text);
    this.publish();
  }

  private reroll(playerId: string) {
    const j = this.jobOf(playerId);
    if (this.phase !== "relay" || this.step !== 0 || !j || j.rerolls <= 0 || this.drafts.has(playerId)) return;
    j.rerolls--;
    j.product = this.draw("products");
    j.audience = this.draw("audiences");
    this.publish();
  }

  private invent(playerId: string, raw: string) {
    const inv = this.inventions.get(playerId);
    if (this.phase !== "invent" || !inv) return;
    const product = cleanText(raw, AD_PRODUCT_MAX);
    if (!product) return this.fail(playerId, "Назви хоч щось. Гірше вже не буде 🙂");
    this.errors.delete(playerId);
    inv.product = upperFirst(product);
    this.publish();
    this.checkAllDone();
  }

  private submit(playerId: string, a: Partial<AdDraft>) {
    if ((this.phase !== "write" && this.phase !== "relay") || !this.jobOf(playerId)) return;
    const text = (t: unknown, max: number) => upperFirst(cleanText(String(t ?? ""), max));
    const problem = text(a.problem, AD_PROBLEM_MAX);
    const slogan = text(a.slogan, AD_SLOGAN_MAX);
    const fine = text(a.fine, AD_FINE_MAX);
    // Що саме обов'язкове, залежить від кроку
    if (this.phase === "relay" ? !(this.step === 0 ? problem : this.step === 1 ? slogan : fine) : !slogan) {
      return this.fail(playerId, this.phase === "relay" && this.step === 0 ? "Без біди немає реклами 🙂" : "Порожній кадр в ефір не пустять 🙂");
    }
    this.errors.delete(playerId);
    const offered = this.genres.get(playerId) ?? [];
    this.drafts.set(playerId, {
      problem,
      slogan,
      fine,
      voice: AD_VOICES.find((v) => v.id === a.voice)?.id ?? AD_VOICES[0].id,
      music: AD_MUSIC.find((m) => m.id === a.music)?.id ?? AD_MUSIC[0].id,
      actor: AD_ACTORS.find((x) => x.id === a.actor)?.id ?? AD_ACTORS[0].id,
      genre: offered.find((g) => g === a.genre) ?? offered[0] ?? null,
    });
    this.publish();
    this.checkAllDone();
  }

  private editWord(playerId: string, word: number | null, raw: string) {
    const j = this.jobs.find((x) => x.client === playerId);
    if (this.phase !== "edit" || !j) return;
    if (word === null) this.edits.set(playerId, { word: null, to: "" });
    else {
      const to = cleanText(raw, AD_WORD_MAX);
      if (!Number.isInteger(word) || !adReplaceWord(j.slogan, word, to)) return this.fail(playerId, "Обери слово і напиши, що має бути замість нього");
      this.edits.set(playerId, { word, to });
    }
    this.errors.delete(playerId);
    this.publish();
    this.checkAllDone();
  }

  onConnectionChange() {
    this.checkAllDone();
    this.publish();
  }

  /** Западліст: висмикує слово з тексту або ховає ролик на розпродажі */
  albatross(): AlbPlan | null {
    const { actors, done } = this.actorsAndDone();
    const busy = (id: string) => actors.includes(id) && !done.includes(id);
    if (this.phase === "write" || this.phase === "relay") return albWordSteal(this.ctx, this.timer, busy);
    if (this.phase === "sale")
      return albOptionSteal(
        this.ctx,
        this.timer,
        busy,
        () => this.ads.map((a) => a.product),
        (id, i) => this.payable(id, i),
      );
    return null;
  }

  private actorsAndDone() {
    const ids = this.ctx.players().map((p) => p.id);
    const of = (can: (id: string) => boolean, ready: (id: string) => boolean) => {
      const actors = ids.filter(can);
      return { actors, done: actors.filter(ready) };
    };
    if (this.phase === "invent") return of((id) => this.inventions.has(id), (id) => !!this.inventions.get(id)!.product);
    if (this.phase === "write" || this.phase === "relay") return of((id) => !!this.jobOf(id), (id) => this.drafts.has(id));
    if (this.phase === "edit") return of((id) => this.jobs.some((j) => j.client === id), (id) => this.edits.has(id));
    if (this.phase === "sale") return of(() => true, (id) => !this.canBuyMore(id));
    return { actors: [], done: [] };
  }

  private checkAllDone() {
    const next: Partial<Record<AdPhase, () => void>> = {
      relay: () => this.endRelay(),
      invent: () => this.startWrite(),
      write: () => this.endWrite(),
      edit: () => this.endEdit(),
      sale: () => this.showResults(),
    };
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

  private publish() {
    const { actors, done } = this.actorsAndDone();
    const phase = this.phase;
    const onAir = phase === "show" || phase === "sale" || phase === "result";
    const writing = phase === "relay" || phase === "write" || phase === "edit";
    this.ctx.setPublic({
      phase,
      round: this.round,
      totalRounds: AD_FORMATS.length,
      format: this.format,
      step: this.step,
      multiplier: this.multiplier,
      timer: this.timer,
      serverNow: this.ctx.now(),
      products: writing || (phase === "roundIntro" && this.format === "finale") ? [...new Set(this.jobs.map((j) => j.product))] : [],
      // Хто автор, не видаємо до результатів
      ads: onAir ? this.ads.map((a) => (phase === "result" ? a : { ...a, credits: [] })) : [],
      showIndex: this.showIndex,
      plan: phase === "show" ? this.plan : null,
      pays: onAir ? this.pays : [],
      actors,
      done,
      results: phase === "result" ? this.results : [],
      gained: phase === "scores" ? this.gained : {},
      awards: phase === "final" ? this.awards : [],
    });
    for (const p of this.ctx.players()) {
      const job = phase === "relay" || phase === "write" ? this.jobOf(p.id) : undefined;
      const inv = phase === "invent" ? this.inventions.get(p.id) : undefined;
      const editing = phase === "edit" ? this.jobs.find((j) => j.client === p.id) : undefined;
      const edit = this.edits.get(p.id);
      this.ctx.setPrivate(p.id, {
        brief: job ? { product: job.product, audience: job.audience, client: job.invented ? job.client : null, rerolls: phase === "relay" && this.step === 0 ? job.rerolls : 0 } : null,
        before: job && phase === "relay" ? { ...(this.step > 0 ? { problem: job.problem } : {}), ...(this.step > 1 ? { slogan: job.slogan } : {}) } : {},
        draft: job ? (this.drafts.get(p.id) ?? null) : null,
        ideas: job ? (this.ideas.get(p.id) ?? []) : [],
        genres: phase === "write" ? (this.genres.get(p.id) ?? []) : [],
        invention: inv ? { product: inv.product, ideas: inv.ideas } : null,
        edit: editing ? { product: editing.product, words: editing.slogan.split(/\s+/).filter(Boolean), word: edit?.word ?? null, to: edit?.to ?? "", sent: !!edit } : null,
        mine: onAir ? this.ads.filter((a) => a.credits.some((c) => c.id === p.id)).map((a) => a.index) : [],
        closed: onAir ? this.ads.filter((a) => this.closedFor(p.id, a)).map((a) => a.index) : [],
        wallet: onAir ? (this.wallet.get(p.id) ?? 0) : 0,
        spent: onAir ? (this.spent.get(p.id) ?? {}) : {},
        error: this.errors.get(p.id) ?? null,
      });
    }
  }
}

export const adGame: GameDefinition = {
  info: getGame("ad")!,
  create: (ctx) => new AdGame(ctx),
};
