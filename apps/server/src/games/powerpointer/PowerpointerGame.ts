import { albWordSteal } from "../albatross.ts";
import type { AlbPlan } from "@vechirka/shared";
import {
  PP_AWARD_MAX,
  PP_AWARD_POINTS,
  PP_BOOST_MAX,
  PP_COMMENT_MAX,
  PP_DOWN_POINTS,
  PP_FILL_MAX,
  PP_GRAPH_POINTS,
  PP_METER_MAX,
  PP_QUESTION_MAX,
  PP_QUESTION_POINTS,
  PP_SLIDES,
  PP_UP_POINTS,
  getGame,
  ppFillTitle,
  type PPAction,
  type PPAward,
  type PPImageData,
  type PPComment,
  type PPPhase,
  type PPPicture,
  type PPPrivate,
  type PPPublic,
  type PPResult,
  type PPRole,
  type PPSlide,
} from "@vechirka/shared";
import type { GameContext, GameDefinition, GameInstance } from "../types.ts";
import { cleanText, shuffle, withAdult } from "../util.ts";
import { hasImageFile, toPicture } from "./images.ts";
import {
  PP_TEMPLATES,
  PP_TEMPLATES_ADULT,
  PP_QUESTIONS,
  PP_TEXTS,
  PP_TEXTS_ADULT,
  type PPTemplate,
} from "./content.ts";
import { staleness, unseen } from "../seen.ts";

/** Тривалості, мс */
export const PP_TIMING = {
  intro: 13_000,
  titles: 80_000,
  pick: 15_000,
  ready: 4000,
  /** Мінімум на слайд, перш ніж спікер може гортати */
  slideMin: 2500,
  /** Слайд перегортається сам, якщо спікер мовчить */
  slideMax: 25_000,
  /** Спікер відключився — гортаємо швидше */
  slideAuto: 6000,
  tick: 250,
  sample: 500,
  comments: 30_000,
  reviewBase: 9000,
  reviewPerComment: 1500,
  awardsWrite: 45_000,
  awardsShowEach: 3500,
  awardsShowTail: 3000,
  allDoneGrace: 800,
  /** Вікно, у якому кожен глядач має натиснути «вгору», щоб почався ажіотаж */
  boostWindow: 3000,
  /** Не частіше за одне натискання на гравця */
  pressGap: 250,
};

const speed = Number(process.env.GAME_SPEED) || 1;
if (speed !== 1) for (const k of ["intro", "titles", "pick", "ready", "comments", "reviewBase", "reviewPerComment", "awardsWrite", "awardsShowEach", "awardsShowTail"] as const) PP_TIMING[k] /= speed;

/** Скільки заголовків пише кожен */
export const PP_TITLES_EACH = 3;
/** Скільки тем на вибір спікеру */
export const PP_TITLE_CHOICES = 3;
/** Скільки варіантів слайда в асистента */
export const PP_OPTIONS = 3;
/** Рівень залу на старті й «нейтраль», до якої він повільно повертається */
const METER_START = 50;
const METER_REST = 40;
const DECAY_PER_TICK = 0.6;

interface Title {
  id: string;
  author: string;
  text: string;
}

interface Slot {
  index: number;
  template: PPTemplate;
  fill: string | null;
}

export class PowerpointerGame implements GameInstance {
  private phase: PPPhase = "intro";
  private timer: { endsAt: number; duration: number } | null = null;
  private cancelTimer: (() => void) | null = null;
  private cancelTick: (() => void) | null = null;

  private order: { speaker: string; assistant: string }[] = [];
  private talk = 0;
  private slots = new Map<string, Slot[]>();
  private titles: Title[] = [];
  private usedTitles = new Set<string>();
  private titleOptions: Title[] = [];
  private title: Title | null = null;

  private slideIndex = 0;
  private slides: PPSlide[] = [];
  private slideAt = 0;
  private options: PPSlide[] = [];
  private optionsFor: number | null = null;
  private chosen: number | null = null;
  private cancelSlide: (() => void) | null = null;
  private texts: string[] = [];
  /** Питання із залу цьому спікеру: хто → що; і запас від гри */
  private asked = new Map<string, string>();
  private stock: string[] = [];
  /** Картинки з адмінки (схвалені, з увімкнених наборів); колода без повторів у межах гри */
  private images: { key: string; picture: PPPicture }[] = [];

  private meter = METER_START;
  private boost = false;
  private ups = 0;
  private downs = 0;
  private history: number[] = [];
  private lastSample = 0;
  private lastPress = new Map<string, number>();
  private lastUp = new Map<string, number>();
  private lastDown = 0;
  private peak = METER_START;

  private comments = new Map<string, string>();
  private result: PPResult | null = null;
  private results: PPResult[] = [];
  private awardsIn = new Map<string, { name: string; to: string }>();
  private awards: PPAward[] = [];
  private errors = new Map<string, string>();

  constructor(private ctx: GameContext<PPPublic, PPPrivate>) {}

  start() {
    const players = shuffle(this.ctx.players(), this.ctx.random);
    this.order = players.map((p, i) => ({ speaker: p.id, assistant: players[(i + 1) % players.length].id }));
    this.texts = this.oldLast(shuffle(withAdult(PP_TEXTS, PP_TEXTS_ADULT, this.ctx.adult, this.ctx.random, (t) => !this.ctx.usedContent.has(`text:${t}`)), this.ctx.random), (t) => `text:${t}`);
    this.stock = this.oldLast(shuffle(PP_QUESTIONS, this.ctx.random), (t) => `ask:${t}`);
    // Ті, що вже траплялися, — у кінець колоди, найсвіжіші останніми
    const all = shuffle(
      this.ctx
        .content<PPImageData>()
        .filter((c) => hasImageFile(c.data.id))
        .map((c) => ({ key: `img:${c.data.id}`, picture: toPicture(c.data) })),
      this.ctx.random,
    );
    this.images = this.oldLast(all, (i) => i.key);
    this.enter("intro", PP_TIMING.intro, () => this.startTitles());
  }

  dispose() {
    this.cancelTimer?.();
    this.cancelTimer = null;
    this.stopTalk();
  }

  private enter(phase: PPPhase, duration: number | null, onTimeout?: () => void) {
    this.cancelTimer?.();
    this.cancelTimer = null;
    this.phase = phase;
    if (duration !== null && onTimeout) {
      this.timer = { endsAt: this.ctx.now() + duration, duration };
      this.cancelTimer = this.ctx.schedule(duration, onTimeout);
    } else this.timer = null;
    this.publish();
  }

  private name(id: string) {
    return this.ctx.players().find((p) => p.id === id)?.name ?? "хтось";
  }

  private connected(id: string) {
    return this.ctx.players().some((p) => p.id === id && p.connected);
  }

  // ---------- Заголовки ----------

  private startTitles() {
    const pool = withAdult(PP_TEMPLATES, PP_TEMPLATES_ADULT, this.ctx.adult, this.ctx.random, (t) => !this.ctx.usedContent.has(t.id));
    const need = this.order.length * PP_TITLES_EACH;
    let deck = shuffle(unseen(this.ctx.usedContent, pool, need, this.ctx.random), this.ctx.random);
    while (deck.length < need) deck = [...deck, ...shuffle(pool, this.ctx.random)];
    let k = 0;
    for (const p of this.ctx.players()) {
      const mine: Slot[] = [];
      for (let i = 0; i < PP_TITLES_EACH; i++) {
        const template = deck[k++];
        this.ctx.usedContent.add(template.id);
        mine.push({ index: i, template, fill: null });
      }
      this.slots.set(p.id, mine);
    }
    this.enter("titles", PP_TIMING.titles, () => this.collectTitles());
  }

  private collectTitles() {
    this.titles = [];
    for (const [author, mine] of this.slots)
      for (const s of mine) {
        const fill = s.fill ?? s.template.fallback[Math.floor(this.ctx.random() * s.template.fallback.length)];
        this.titles.push({ id: `${author}-${s.index}`, author, text: ppFillTitle(s.template.text, fill) });
      }
    this.titles = shuffle(this.titles, this.ctx.random);
    this.startTalk(1);
  }

  // ---------- Виступ ----------

  private get current() {
    return this.order[this.talk - 1] ?? null;
  }

  private startTalk(n: number) {
    this.talk = n;
    this.title = null;
    this.result = null;
    this.comments.clear();
    this.asked.clear();
    const { speaker } = this.current!;
    // Чужі, ще не використані теми; якщо забракло — будь-які невикористані
    let pool = this.titles.filter((t) => t.author !== speaker && !this.usedTitles.has(t.id));
    if (pool.length < PP_TITLE_CHOICES) pool = [...pool, ...this.titles.filter((t) => !this.usedTitles.has(t.id) && !pool.includes(t))];
    if (!pool.length) pool = this.titles;
    this.titleOptions = shuffle(pool, this.ctx.random).slice(0, PP_TITLE_CHOICES);
    if (!this.connected(speaker)) return this.pickTitle(this.titleOptions[0].id);
    this.enter("pick", PP_TIMING.pick, () => this.pickTitle(this.titleOptions[Math.floor(this.ctx.random() * this.titleOptions.length)].id));
  }

  private pickTitle(id: string) {
    const t = this.titleOptions.find((o) => o.id === id);
    if (!t || this.phase === "ready") return;
    this.title = t;
    this.usedTitles.add(t.id);
    this.enter("ready", PP_TIMING.ready, () => this.startPresent());
  }

  private startPresent() {
    const { speaker } = this.current!;
    this.slides = PP_SLIDES.map(() => ({ kind: "greet" }));
    this.slides[0] = { kind: "greet", text: this.name(speaker) };
    this.slides[1] = { kind: "title", text: this.title!.text };
    this.slideIndex = 0;
    this.meter = METER_START;
    this.boost = false;
    this.ups = 0;
    this.downs = 0;
    this.history = [METER_START];
    this.peak = METER_START;
    this.lastPress.clear();
    this.lastUp.clear();
    this.lastDown = 0;
    this.lastSample = this.ctx.now();
    this.enter("present", null);
    this.showSlide(0);
    this.cancelTick = this.ctx.every(PP_TIMING.tick, () => this.tick());
  }

  private stopTalk() {
    this.cancelTick?.();
    this.cancelTick = null;
    this.cancelSlide?.();
    this.cancelSlide = null;
  }

  /** Наступний слайд, який обирає асистент (картинка чи текст), або null */
  private choosable(index: number) {
    const kind = PP_SLIDES[index];
    return kind === "picture" || kind === "text" || kind === "question" ? index : null;
  }

  private showSlide(index: number) {
    this.slideIndex = index;
    this.slideAt = this.ctx.now();
    this.cancelSlide?.();
    this.cancelSlide = this.ctx.schedule(this.connected(this.current!.speaker) ? PP_TIMING.slideMax : PP_TIMING.slideAuto, () => this.next());
    // Готуємо варіанти для наступного слайда
    const nextIdx = index + 1;
    this.optionsFor = nextIdx < PP_SLIDES.length ? this.choosable(nextIdx) : null;
    this.chosen = null;
    this.options = this.optionsFor !== null ? this.makeOptions(PP_SLIDES[this.optionsFor]) : [];
    this.publish();
  }

  /** Нове — на початок колоди, зігране — у кінець */
  private oldLast<T>(list: T[], key: (x: T) => string): T[] {
    const old = staleness(this.ctx.usedContent, list, key);
    return [...list].sort((a, b) => old(a) - old(b));
  }

  private takeText() {
    const t = this.texts.shift()!;
    this.texts.push(t);
    this.ctx.usedContent.add(`text:${t}`);
    return t;
  }

  private makeOptions(kind: PPSlide["kind"]): PPSlide[] {
    if (kind === "question") {
      const out: PPSlide[] = shuffle([...this.asked], this.ctx.random)
        .slice(0, PP_OPTIONS)
        .map(([by, text]) => ({ kind, text, by }));
      while (out.length < PP_OPTIONS) {
        const text = this.stock.shift()!;
        this.stock.push(text);
        this.ctx.usedContent.add(`ask:${text}`);
        out.push({ kind, text });
      }
      return out;
    }
    if (kind === "text") return Array.from({ length: PP_OPTIONS }, () => ({ kind, text: this.takeText() }));
    // Картинки: випадкові дивні фото з відкритої бібліотеки (або з вбудованого набору)
    // Картинки: лише відібрані в адмінці; беремо з початку колоди й переносимо в кінець
    const out: PPSlide[] = [];
    for (let i = 0; i < Math.min(PP_OPTIONS, this.images.length); i++) {
      const img = this.images.shift()!;
      this.images.push(img);
      this.ctx.usedContent.add(img.key);
      out.push({ kind, picture: img.picture });
    }
    // Картинок немає зовсім — замість картинки текстовий слайд
    return out.length ? out : [{ kind: "text", text: this.takeText() }];
  }

  private next() {
    if (this.phase !== "present") return;
    const nextIdx = this.slideIndex + 1;
    if (nextIdx >= PP_SLIDES.length) return this.endPresent();
    const kind = PP_SLIDES[nextIdx];
    if (kind === "thanks") this.slides[nextIdx] = { kind: "thanks" };
    else if (kind === "picture" || kind === "text" || kind === "question") {
      // Асистент промовчав: живе питання із залу краще за запасне
      const live = this.options.filter((o) => o.by).length;
      const pick = this.chosen ?? Math.floor(this.ctx.random() * (live || this.options.length));
      const slide = (this.slides[nextIdx] = this.options[pick] ?? this.makeOptions(kind)[0]);
      if (slide.by) this.ctx.addScore(slide.by, PP_QUESTION_POINTS);
    }
    this.showSlide(nextIdx);
  }

  private audience() {
    const c = this.current;
    return this.ctx.players().filter((p) => p.id !== c?.speaker && p.id !== c?.assistant);
  }

  private tick() {
    if (this.phase !== "present") return;
    const now = this.ctx.now();
    // Без реакцій зал поволі охолоняє до нейтралі
    if (this.meter > METER_REST) this.meter = Math.max(METER_REST, this.meter - DECAY_PER_TICK * (this.boost ? 2 : 1));
    else if (this.meter < METER_REST) this.meter = Math.min(METER_REST, this.meter + DECAY_PER_TICK / 2);
    if (this.boost && this.meter <= PP_METER_MAX * 0.85) this.boost = false;
    if (now - this.lastSample >= PP_TIMING.sample) {
      this.lastSample = now;
      this.history.push(Math.round(this.meter));
    }
    this.publish();
  }

  private react(playerId: string, up: boolean) {
    if (this.phase !== "present") return;
    if (!this.audience().some((p) => p.id === playerId)) return;
    const now = this.ctx.now();
    if (now - (this.lastPress.get(playerId) ?? -Infinity) < PP_TIMING.pressGap) return;
    this.lastPress.set(playerId, now);
    // Що більше глядачів, то менший внесок кожного натискання
    const n = Math.max(1, this.audience().filter((p) => p.connected).length);
    const step = 14 / Math.sqrt(n);
    if (up) {
      this.ups++;
      this.lastUp.set(playerId, now);
      this.meter = Math.min(this.boost ? PP_BOOST_MAX : PP_METER_MAX, this.meter + step);
      // Ажіотаж: шкала повна, і кожен глядач нещодавно тиснув «вгору», а «вниз» — ніхто
      const active = this.audience().filter((p) => p.connected);
      if (
        !this.boost &&
        this.meter >= PP_METER_MAX - 1 &&
        active.length > 0 &&
        active.every((p) => now - (this.lastUp.get(p.id) ?? -Infinity) <= PP_TIMING.boostWindow) &&
        now - this.lastDown > PP_TIMING.boostWindow
      )
        this.boost = true;
    } else {
      this.downs++;
      this.lastDown = now;
      if (this.boost) this.boost = false;
      this.meter = Math.max(0, Math.min(PP_METER_MAX, this.meter) - step * 1.2);
    }
    this.peak = Math.max(this.peak, this.meter);
    this.publish();
  }

  private endPresent() {
    this.stopTalk();
    this.history.push(Math.round(this.meter));
    const commenters = this.audience();
    if (!commenters.length) return this.review();
    this.enter("comments", PP_TIMING.comments, () => this.review());
  }

  private review() {
    const { speaker, assistant } = this.current!;
    const avg = this.history.reduce((s, v) => s + v, 0) / Math.max(1, this.history.length);
    const pressScore = Math.max(0, this.ups * PP_UP_POINTS - this.downs * PP_DOWN_POINTS);
    const graphScore = Math.round(avg * PP_GRAPH_POINTS);
    const total = pressScore + graphScore;
    const assistantPoints = Math.round(total / 2);
    const comments: PPComment[] = [...this.comments].map(([by, text]) => ({ by, text }));
    this.result = {
      speaker,
      assistant,
      title: this.title!.text,
      ups: this.ups,
      downs: this.downs,
      pressScore,
      graphScore,
      total,
      assistantPoints,
      peak: Math.round(this.peak),
      comments,
    };
    this.results.push(this.result);
    this.ctx.addScore(speaker, total);
    if (assistant !== speaker) this.ctx.addScore(assistant, assistantPoints);
    this.enter("review", PP_TIMING.reviewBase + comments.length * PP_TIMING.reviewPerComment, () => {
      if (this.talk < this.order.length) this.startTalk(this.talk + 1);
      else this.startAwards();
    });
  }

  // ---------- Нагороди ----------

  private startAwards() {
    this.awardsIn.clear();
    this.enter("awardsWrite", PP_TIMING.awardsWrite, () => this.showAwards());
  }

  private showAwards() {
    this.awards = [];
    for (const p of this.ctx.players()) {
      const a = this.awardsIn.get(p.id);
      if (!a || !this.ctx.players().some((x) => x.id === a.to)) continue;
      this.awards.push({ id: `aw-${p.id}`, emoji: "🏅", title: a.name, playerId: a.to, text: `від: ${p.name}`, from: p.id });
      this.ctx.addScore(a.to, PP_AWARD_POINTS);
    }
    if (!this.awards.length) return this.finish();
    this.enter("awardsShow", this.awards.length * PP_TIMING.awardsShowEach + PP_TIMING.awardsShowTail, () => this.finish());
  }

  private finish() {
    this.enter("final", null);
  }

  // ---------- Дії ----------

  onAction(playerId: string, raw: unknown) {
    const a = raw as PPAction;
    if (!a || typeof a !== "object" || !this.ctx.players().some((p) => p.id === playerId)) return;
    switch (a.type) {
      case "fill":
        if (typeof a.index === "number" && typeof a.text === "string") this.fill(playerId, a.index, a.text);
        break;
      case "pickTitle":
        if (this.phase === "pick" && this.current?.speaker === playerId && typeof a.id === "string") this.pickTitle(a.id);
        break;
      case "choose":
        if (this.phase === "present" && this.current?.assistant === playerId && typeof a.index === "number" && this.options[a.index]) {
          this.chosen = a.index;
          this.publish();
        }
        break;
      case "next":
        if (this.phase === "present" && this.current?.speaker === playerId && this.ctx.now() - this.slideAt >= PP_TIMING.slideMin) this.next();
        break;
      case "react":
        this.react(playerId, a.up === true);
        break;
      case "ask":
        if (typeof a.text === "string") this.ask(playerId, a.text);
        break;
      case "comment":
        if (typeof a.text === "string") this.comment(playerId, a.text);
        break;
      case "award":
        if (typeof a.name === "string" && typeof a.to === "string") this.award(playerId, a.name, a.to);
        break;
    }
  }

  private fill(playerId: string, index: number, raw: string) {
    const s = this.slots.get(playerId)?.[index];
    if (this.phase !== "titles" || !s) return;
    const text = cleanText(raw, PP_FILL_MAX).replace(/_+/g, "");
    if (!text) this.errors.set(playerId, "Напиши хоч щось 🙂");
    else {
      this.errors.delete(playerId);
      s.fill = text;
    }
    this.publish();
    this.checkAllDone();
  }

  /** Питання можна надіслати, поки слайд із ним ще не показано */
  private canAsk(playerId: string) {
    return (
      this.phase === "present" &&
      this.slideIndex < PP_SLIDES.indexOf("question") &&
      !this.asked.has(playerId) &&
      this.audience().some((p) => p.id === playerId)
    );
  }

  private ask(playerId: string, raw: string) {
    const text = cleanText(raw, PP_QUESTION_MAX);
    if (!text || !this.canAsk(playerId)) return;
    this.asked.set(playerId, text);
    // Асистент уже обирає — міняємо запасне питання на живе
    if (this.optionsFor !== null && PP_SLIDES[this.optionsFor] === "question") {
      const i = this.options.findIndex((o, k) => !o.by && k !== this.chosen);
      if (i >= 0) this.options = this.options.map((o, k) => (k === i ? { kind: "question", text, by: playerId } : o));
    }
    this.publish();
  }

  private comment(playerId: string, raw: string) {
    if (this.phase !== "comments" || !this.audience().some((p) => p.id === playerId)) return;
    const text = cleanText(raw, PP_COMMENT_MAX);
    if (!text) return;
    this.comments.set(playerId, text);
    this.publish();
    this.checkAllDone();
  }

  private award(playerId: string, raw: string, to: string) {
    if (this.phase !== "awardsWrite" || to === playerId || !this.ctx.players().some((p) => p.id === to)) return;
    const name = cleanText(raw, PP_AWARD_MAX);
    if (!name) {
      this.errors.set(playerId, "Назви нагороду 🙂");
      this.publish();
      return;
    }
    this.errors.delete(playerId);
    this.awardsIn.set(playerId, { name, to });
    this.publish();
    this.checkAllDone();
  }

  onConnectionChange() {
    this.checkAllDone();
    this.publish();
  }

  /** Западліст: перекошує слайд просто під час доповіді або підміняє слово в тексті на телефоні */
  albatross(): AlbPlan | null {
    if (this.phase === "present" && this.slideIndex > 0) {
      return {
        kind: "peck",
        phone: null,
        el: "pp-slide",
        at: [0.15 + this.ctx.random() * 0.7, 0.85],
        pecks: 2,
        say: `Западліст клює слайд, і той перекошується! ${this.name(this.current!.speaker)}, продовжуйте, ніби так і задумано.`,
      };
    }
    const { actors, done } = this.actorsAndDone();
    return albWordSteal(this.ctx, this.timer, (id) => actors.includes(id) && !done.includes(id));
  }

  private actorsAndDone(): { actors: string[]; done: string[] } {
    const players = this.ctx.players();
    if (this.phase === "titles") {
      const actors = players.map((p) => p.id);
      return { actors, done: actors.filter((id) => (this.slots.get(id) ?? []).every((s) => s.fill)) };
    }
    if (this.phase === "comments") {
      const actors = this.audience().map((p) => p.id);
      return { actors, done: actors.filter((id) => this.comments.has(id)) };
    }
    if (this.phase === "awardsWrite") {
      const actors = players.map((p) => p.id);
      return { actors, done: actors.filter((id) => this.awardsIn.has(id)) };
    }
    return { actors: [], done: [] };
  }

  private checkAllDone() {
    const next: Partial<Record<PPPhase, () => void>> = {
      titles: () => this.collectTitles(),
      comments: () => this.review(),
      awardsWrite: () => this.showAwards(),
    };
    const go = next[this.phase];
    if (!go) return;
    const { actors, done } = this.actorsAndDone();
    const active = actors.filter((id) => this.connected(id));
    if (!active.length || !active.every((id) => done.includes(id))) return;
    this.cancelTimer?.();
    this.cancelTimer = this.ctx.schedule(PP_TIMING.allDoneGrace, go);
  }

  // ---------- Стан ----------

  private roleOf(id: string): PPRole | null {
    const c = this.current;
    if (!c || !["pick", "ready", "present", "comments", "review"].includes(this.phase)) return null;
    return c.speaker === id ? "speaker" : c.assistant === id ? "assistant" : "audience";
  }

  private publish() {
    const { actors, done } = this.actorsAndDone();
    const c = this.current;
    const talking = ["pick", "ready", "present", "comments", "review"].includes(this.phase);
    this.ctx.setPublic({
      phase: this.phase,
      timer: this.timer,
      serverNow: this.ctx.now(),
      talk: this.talk,
      totalTalks: this.order.length,
      order: this.order,
      speaker: talking ? (c?.speaker ?? null) : null,
      assistant: talking ? (c?.assistant ?? null) : null,
      title: this.title && talking && this.phase !== "pick" ? this.title.text : null,
      slideIndex: this.slideIndex,
      slide: this.phase === "present" ? (this.slides[this.slideIndex] ?? null) : null,
      nextReady: this.chosen !== null,
      meter: Math.round(this.meter),
      meterMax: this.boost ? PP_BOOST_MAX : PP_METER_MAX,
      boost: this.boost,
      ups: this.ups,
      downs: this.downs,
      history: ["present", "comments", "review"].includes(this.phase) ? this.history : [],
      actors,
      done,
      result: this.phase === "review" ? this.result : null,
      results: this.results,
      awards: this.phase === "awardsShow" || this.phase === "final" ? this.awards : [],
    });
    for (const p of this.ctx.players()) {
      const role = this.roleOf(p.id);
      const mine = this.slots.get(p.id) ?? [];
      this.ctx.setPrivate(p.id, {
        role,
        slots: this.phase === "titles" ? mine.map((s) => ({ index: s.index, template: s.template.text, fill: s.fill })) : [],
        titleOptions: this.phase === "pick" && role === "speaker" ? this.titleOptions.map((t) => ({ id: t.id, text: t.text })) : [],
        options: this.phase === "present" && role === "assistant" ? this.options : [],
        optionsFor: this.phase === "present" && role === "assistant" ? this.optionsFor : null,
        chosen: role === "assistant" ? this.chosen : null,
        nextAt: this.phase === "present" && role === "speaker" ? this.slideAt + PP_TIMING.slideMin : null,
        comment: this.comments.get(p.id) ?? null,
        question: this.asked.get(p.id) ?? null,
        canAsk: this.canAsk(p.id),
        award: this.awardsIn.get(p.id) ?? null,
        awardTargets: this.phase === "awardsWrite" ? this.ctx.players().filter((x) => x.id !== p.id).map((x) => x.id) : [],
        error: this.errors.get(p.id) ?? null,
      });
    }
  }
}

export const powerpointerGame: GameDefinition = {
  info: getGame("powerpointer")!,
  create: (ctx) => new PowerpointerGame(ctx),
  library: ({ adult }) => [...PP_TEMPLATES, ...(adult ? PP_TEMPLATES_ADULT : [])].map((t) => t.id),
};
