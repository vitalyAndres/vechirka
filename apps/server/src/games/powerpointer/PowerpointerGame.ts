import { albWordSteal } from "../albatross.ts";
import type { AlbPlan } from "@vechirka/shared";
import {
  PP_AWARD_MAX,
  PP_BOOST_MAX,
  PP_CHOSEN,
  PP_COMMENT_MAX,
  PP_FILL_MAX,
  PP_FX,
  PP_HUNCHES,
  PP_INK,
  PP_INKS,
  PP_LOOKS,
  PP_METER_MAX,
  PP_PHOTOS,
  PP_POINTS,
  PP_QUESTION_MAX,
  PP_SOUNDS,
  WHERE,
  getGame,
  ppFillTitle,
  type PPAction,
  type PPAward,
  type PPChart,
  type PPComment,
  type PPFx,
  type PPHeard,
  type PPImageData,
  type PPLook,
  type PPPhase,
  type PPPicture,
  type PPPrivate,
  type PPPublic,
  type PPResult,
  type PPRole,
  type PPSlide,
  type PPSlideKind,
  type PPStream,
} from "@vechirka/shared";
import type { GameContext, GameDefinition, GameInstance } from "../types.ts";
import { cleanText, shuffle, withAdult } from "../util.ts";
import { hidePhoto, showPhoto, stripJpeg } from "../where/photos.ts";
import { hasImageFile, toPicture } from "./images.ts";
import {
  PP_BOT_LINES,
  PP_CHANTS,
  PP_CHANTS_ADULT,
  PP_CHARTS,
  PP_CHARTS_ADULT,
  PP_CUES,
  PP_FACTS,
  PP_FACTS_ADULT,
  PP_GENRES,
  PP_GLITCHES,
  PP_HUNCH_ADULT,
  PP_HUNCH_LIST,
  PP_QUESTIONS,
  PP_QUESTIONS_ADULT,
  PP_RELAY_TITLES,
  PP_TEMPLATES,
  PP_TEMPLATES_ADULT,
  PP_TEXTS,
  PP_TEXTS_ADULT,
  type PPGenreDef,
  type PPTemplate,
} from "./content.ts";
import { staleness, unseen } from "../seen.ts";

/** Тривалості, мс */
export const PP_TIMING = {
  intro: 15_000,
  snap: 80_000,
  titles: 90_000,
  pick: 18_000,
  ready: 5000,
  /** Мінімум на слайд, перш ніж спікер може гортати */
  slideMin: 2500,
  /** Слайд перегортається сам, якщо спікер мовчить */
  slideMax: 25_000,
  /** У короткому режимі */
  slideShort: 17_000,
  /** Спікер відключився — гортаємо швидше */
  slideAuto: 6000,
  tick: 250,
  sample: 500,
  comments: 28_000,
  reviewBase: 13_000,
  reviewPerComment: 1500,
  /** Спікер обрав улюблений відгук — далі не чекаємо */
  reviewTail: 5000,
  relayIntro: 8000,
  relayTurn: 16_000,
  relayMin: 3500,
  relayEnd: 7500,
  awardsWrite: 45_000,
  awardsShowBest: 5500,
  awardsShowEach: 3500,
  awardsShowTail: 3000,
  allDoneGrace: 800,
  /** Питання в зал і технічні неполадки: скільки тривають і на стільки ж довший слайд */
  spot: 9000,
  glitch: 7000,
  /** Не частіше за одне натискання на гравця */
  pressGap: 250,
  soundGap: 4000,
  heardGap: 1500,
  /** Хто встав — плескає не втомлюючись */
  ovation: 6000,
};

const speed = Number(process.env.GAME_SPEED) || 1;
if (speed !== 1) for (const k of ["intro", "snap", "titles", "pick", "ready", "comments", "reviewBase", "reviewPerComment", "reviewTail", "relayIntro", "relayTurn", "relayEnd", "awardsWrite", "awardsShowBest", "awardsShowEach", "awardsShowTail"] as const) PP_TIMING[k] /= speed;

/** Скільки заголовків і фактів пише кожен */
export const PP_TITLES_EACH = 2;
export const PP_FACTS_EACH = 1;
/** Скільки тем на вибір спікеру */
export const PP_TITLE_CHOICES = 3;
/** Скільки варіантів слайда в асистента */
export const PP_OPTIONS = 3;
/** Скільки припущень на вибір у глядача */
export const PP_HUNCH_CHOICES = 6;
/** Від скількох гравців доповіді коротші */
export const PP_BRISK_FROM = 6;

/** Настрій глядача −1…1: крок кнопок і як швидко вистигає за тік */
const UP = 0.36;
const DOWN = 0.42;
const COOL = 0.03;

interface Title {
  id: string;
  author: string;
  text: string;
}

interface Slot {
  index: number;
  kind: "title" | "fact";
  template: PPTemplate;
  fill: string | null;
}

interface Shown {
  slide: PPSlide;
  look: PPLook;
  talk: number;
  speaker: string;
  assistant: string;
  title: string;
  sum: number;
  n: number;
}

interface Hunch {
  id: string;
  text: string;
  mine: boolean;
  hit: boolean;
}

const TALKING: PPPhase[] = ["pick", "ready", "present", "comments", "review"];
const LIVE: PPPhase[] = ["present", "relay"];

export class PowerpointerGame implements GameInstance {
  private phase: PPPhase = "intro";
  private timer: { endsAt: number; duration: number } | null = null;
  private cancelTimer: (() => void) | null = null;
  private cancelTick: (() => void) | null = null;

  private order: { speaker: string; assistant: string }[] = [];
  private talk = 0;
  private slots = new Map<string, Slot[]>();
  private titles: Title[] = [];
  private facts: Title[] = [];
  private fills: string[] = [];
  private usedTitles = new Set<string>();
  private titleOptions: (Title & { genre: PPGenreDef })[] = [];
  private title: Title | null = null;
  private genre: PPGenreDef | null = null;
  private genres: PPGenreDef[] = [];
  private looks: PPLook[] = [];
  private look: PPLook = "office";
  private fx: PPFx = "zoom";

  private kinds: PPSlideKind[] = [];
  private slideIndex = 0;
  private slide: PPSlide | null = null;
  private slideAt = 0;
  private slideEndsAt = 0;
  private options: PPSlide[] = [];
  private optionsFor: number | null = null;
  private chosen: number | null = null;
  private cancelSlide: (() => void) | null = null;
  private texts: string[] = [];
  private charts: PPChart[] = [];
  private chants: string[] = [];
  /** Питання із залу цьому спікеру: хто → що; і запас від гри */
  private asked = new Map<string, string>();
  private stock: string[] = [];
  /** Картинки з адмінки (схвалені, з увімкнених наборів); колода без повторів у межах гри */
  private images: { key: string; picture: PPPicture }[] = [];
  /** Фото гравців (режим «Свої фото») */
  private photos: { by: string; picture: PPPicture; used: number; shown?: boolean }[] = [];
  private noPhoto = new Set<string>();

  private mood = new Map<string, number>();
  private heldUntil = new Map<string, number>();
  private meter = 50;
  private heat = 0;
  private boost = false;
  private ups = 0;
  private downs = 0;
  private history: number[] = [];
  private marks: number[] = [];
  private lastSample = 0;
  private lastPress = new Map<string, number>();
  private lastDown = 0;
  private peak = 50;
  private standing: string[] = [];
  private spot: PPPublic["spot"] = null;
  private glitch: PPPublic["glitch"] = null;
  private tools = { toss: true, glitch: true, protest: true };
  private cue: string | null = null;
  private soundAt = 0;
  private ink = 0;
  private say: string | null = null;
  private hunches = new Map<string, Hunch[]>();
  private lastHeard = new Map<string, number>();
  private heard: PPHeard[] = [];
  private hits: Record<string, number> = {};
  private boos: Record<string, number> = {};

  private comments = new Map<string, string>();
  private result: PPResult | null = null;
  private results: PPResult[] = [];
  private shown: Shown[] = [];
  private relay: PPPublic["relay"] = null;
  private runners: string[] = [];
  private relaySlides: Shown[] = [];
  private best: PPPublic["best"] = null;
  private awardsIn = new Map<string, { name: string; to: string }>();
  private awards: PPAward[] = [];
  private errors = new Map<string, string>();

  constructor(private ctx: GameContext<PPPublic, PPPrivate>) {}

  private get rnd() {
    return this.ctx.random;
  }

  private any<T>(list: readonly T[]): T {
    return list[Math.floor(this.rnd() * list.length)];
  }

  private get short() {
    return this.ctx.mode === "short";
  }

  start() {
    const players = shuffle(this.ctx.players(), this.rnd);
    this.order = players.map((p, i) => ({ speaker: p.id, assistant: players[(i + 1) % players.length].id }));
    const deck = (base: string[], grown: string[], key: string) =>
      this.oldLast(shuffle(withAdult(base, grown, this.ctx.adult, this.rnd, (t) => !this.ctx.usedContent.has(`${key}:${t}`)), this.rnd), (t) => `${key}:${t}`);
    this.texts = deck(PP_TEXTS, PP_TEXTS_ADULT, "text");
    this.stock = deck(PP_QUESTIONS, PP_QUESTIONS_ADULT, "ask");
    this.chants = deck(PP_CHANTS, PP_CHANTS_ADULT, "chant");
    this.charts = this.oldLast(
      shuffle(withAdult(PP_CHARTS, PP_CHARTS_ADULT, this.ctx.adult, this.rnd, (c) => !this.ctx.usedContent.has(`chart:${c.title}`)), this.rnd),
      (c) => `chart:${c.title}`,
    );
    const genres = PP_GENRES.filter((g) => !g.adult || this.ctx.adult);
    this.genres = this.oldLast(shuffle(genres, this.rnd), (g) => `genre:${g.id}`);
    this.looks = shuffle([...PP_LOOKS], this.rnd);
    // Ті, що вже траплялися, — у кінець колоди, найсвіжіші останніми
    const all = shuffle(
      this.ctx
        .content<PPImageData>()
        .filter((c) => hasImageFile(c.data.id))
        .map((c) => ({ key: `img:${c.data.id}`, picture: toPicture(c.data) })),
      this.rnd,
    );
    this.images = this.oldLast(all, (i) => i.key);
    this.enter("intro", PP_TIMING.intro, () => (this.ctx.mode === "photos" ? this.enter("snap", PP_TIMING.snap, () => this.startTitles()) : this.startTitles()));
  }

  dispose() {
    this.cancelTimer?.();
    this.cancelTimer = null;
    this.stopTalk();
    this.photos.forEach((p) => hidePhoto(p.picture.url!));
    this.photos = [];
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

  private player(id: string | null | undefined) {
    return this.ctx.players().find((p) => p.id === id);
  }

  private name(id: string) {
    return this.player(id)?.name ?? "хтось";
  }

  private connected(id: string) {
    return !!this.player(id)?.connected;
  }

  private send(e: PPStream) {
    this.ctx.stream(e);
  }

  // ---------- Фото й заголовки ----------

  private photosOf(id: string) {
    return this.photos.filter((p) => p.by === id).length;
  }

  private addPhoto(id: string, img: unknown) {
    if (typeof img !== "string" || this.photosOf(id) >= PP_PHOTOS) return;
    const bytes = img.length > WHERE.photoBytes * 1.4 ? null : stripJpeg(Buffer.from(img, "base64"));
    if (!bytes) {
      this.errors.set(id, "Це фото не відкривається. Спробуй інше");
      return this.publish();
    }
    this.errors.delete(id);
    const url = showPhoto({ bytes });
    this.photos.push({ by: id, picture: { type: "photo", id: url.split("/").pop()!, title: "Фото з телефона", credit: "", url }, used: 0 });
    this.publish();
    this.checkAllDone();
  }

  private startTitles() {
    const take = (base: PPTemplate[], grown: PPTemplate[], need: number) => {
      const pool = withAdult(base, grown, this.ctx.adult, this.rnd, (t) => !this.ctx.usedContent.has(t.id));
      let deck = shuffle(unseen(this.ctx.usedContent, pool, need, this.rnd), this.rnd);
      while (deck.length < need) deck = [...deck, ...shuffle(pool, this.rnd)];
      return deck;
    };
    const n = this.order.length;
    const titles = take(PP_TEMPLATES, PP_TEMPLATES_ADULT, n * PP_TITLES_EACH);
    const facts = take(PP_FACTS, PP_FACTS_ADULT, n * PP_FACTS_EACH);
    for (const p of this.ctx.players()) {
      const mine: Slot[] = [];
      for (let i = 0; i < PP_TITLES_EACH + PP_FACTS_EACH; i++) {
        const kind = i < PP_TITLES_EACH ? "title" : "fact";
        const template = (kind === "title" ? titles : facts).shift()!;
        this.ctx.usedContent.add(template.id);
        mine.push({ index: i, kind, template, fill: null });
      }
      this.slots.set(p.id, mine);
    }
    this.enter("titles", PP_TIMING.titles, () => this.collectTitles());
  }

  private collectTitles() {
    this.titles = [];
    this.facts = [];
    this.fills = [];
    for (const [author, mine] of this.slots)
      for (const s of mine) {
        const fill = s.fill ?? this.any(s.template.fallback);
        if (s.fill) this.fills.push(s.fill);
        // Дописане грою автора не має: за нього не платять
        (s.kind === "title" ? this.titles : this.facts).push({ id: `${author}-${s.index}`, author: s.kind === "fact" && !s.fill ? "" : author, text: ppFillTitle(s.template.text, fill) });
      }
    this.titles = shuffle(this.titles, this.rnd);
    this.facts = shuffle(this.facts, this.rnd);
    this.fills = shuffle(this.fills, this.rnd);
    this.startTalk(1);
  }

  // ---------- Виступ ----------

  private get current() {
    return this.order[this.talk - 1] ?? null;
  }

  /** Хто на сцені просто зараз */
  private get onStage(): string | null {
    if (this.phase === "relay") return this.runners[this.relay?.at ?? 0] ?? null;
    return TALKING.includes(this.phase) ? (this.current?.speaker ?? null) : null;
  }

  private startTalk(n: number) {
    this.talk = n;
    this.title = null;
    this.genre = null;
    this.result = null;
    this.comments.clear();
    this.asked.clear();
    this.heard = [];
    this.tools = { toss: true, glitch: true, protest: true };
    this.look = this.looks[(n - 1) % this.looks.length];
    const { speaker } = this.current!;
    // Чужі, ще не використані теми; забракло — дописує гра, а як і цього мало, йдуть свої
    let pool = shuffle(this.titles.filter((t) => t.author !== speaker && !this.usedTitles.has(t.id)), this.rnd);
    while (pool.length < PP_TITLE_CHOICES) {
      const tpl = this.any(unseen(this.ctx.usedContent, PP_TEMPLATES, 1, this.rnd));
      this.ctx.usedContent.add(tpl.id);
      pool = [...pool, { id: `game-${n}-${pool.length}`, author: "", text: ppFillTitle(tpl.text, this.any(tpl.fallback)) }];
    }
    this.titleOptions = pool.slice(0, PP_TITLE_CHOICES).map((t) => {
      const genre = this.genres.shift()!;
      this.genres.push(genre);
      return { ...t, genre };
    });
    this.dealHunches();
    if (!this.connected(speaker)) return this.pickTitle(this.titleOptions[0].id);
    this.enter("pick", PP_TIMING.pick, () => this.pickTitle(this.any(this.titleOptions).id));
  }

  private dealHunches() {
    this.hunches.clear();
    const pool = withAdult(PP_HUNCH_LIST, PP_HUNCH_ADULT, this.ctx.adult, this.rnd);
    for (const p of this.audience()) this.hunches.set(p.id, shuffle(pool, this.rnd).slice(0, PP_HUNCH_CHOICES).map((text, i) => ({ id: `h${i}`, text, mine: false, hit: false })));
  }

  private pickTitle(id: string) {
    const t = this.titleOptions.find((o) => o.id === id);
    if (!t || this.phase === "ready") return;
    this.title = t;
    this.genre = t.genre;
    this.usedTitles.add(t.id);
    // Цей жанр сьогодні вже був
    if (this.genres.length > PP_TITLE_CHOICES) this.genres = this.genres.filter((g) => g !== t.genre);
    this.ctx.usedContent.add(`genre:${t.genre.id}`);
    this.enter("ready", PP_TIMING.ready, () => this.startPresent());
  }

  private resetHall() {
    this.mood.clear();
    this.heldUntil.clear();
    this.lastPress.clear();
    this.meter = 50;
    this.heat = 0;
    this.boost = false;
    this.lastDown = 0;
  }

  private startPresent() {
    // Чуйка мовчала — ставимо замість неї
    for (const [id, list] of this.hunches) {
      for (const h of list) if (list.filter((x) => x.mine).length < PP_HUNCHES) h.mine = true;
      this.hunches.set(id, list.filter((h) => h.mine));
    }
    const brisk = this.short || this.order.length >= PP_BRISK_FROM;
    this.kinds = ["title", ...(brisk ? this.genre!.brisk : this.genre!.slides), "thanks"];
    this.resetHall();
    this.ups = 0;
    this.downs = 0;
    this.history = [50];
    this.marks = [];
    this.peak = 50;
    this.standing = [];
    this.lastSample = this.ctx.now();
    this.lastHeard.clear();
    this.phase = "present";
    this.enter("present", null);
    this.showSlide(0, { kind: "title", text: this.title!.text });
    this.cancelTick = this.ctx.every(PP_TIMING.tick, () => this.tick());
  }

  private stopTalk() {
    this.cancelTick?.();
    this.cancelTick = null;
    this.cancelSlide?.();
    this.cancelSlide = null;
    this.spot = null;
    this.glitch = null;
    this.say = null;
  }

  private armSlide(at: number) {
    this.cancelSlide?.();
    this.slideEndsAt = at;
    this.cancelSlide = this.ctx.schedule(Math.max(0, at - this.ctx.now()), () => (this.phase === "relay" ? this.nextRunner() : this.next()));
  }

  private showSlide(index: number, slide: PPSlide) {
    this.slideIndex = index;
    this.slide = slide;
    this.slideAt = this.ctx.now();
    this.fx = this.any(PP_FX.filter((f) => f !== this.fx));
    this.ink = 0;
    this.marks.push(this.history.length - 1);
    const c = this.current!;
    this.shown.push({ slide, look: this.look, talk: this.talk, speaker: c.speaker, assistant: c.assistant, title: this.title!.text, sum: 0, n: 0 });
    this.speakUp(slide.kind);
    this.armSlide(this.slideAt + (!this.connected(c.speaker) ? PP_TIMING.slideAuto : this.short ? PP_TIMING.slideShort : PP_TIMING.slideMax));
    // Готуємо варіанти для наступного слайда
    const kind = this.kinds[index + 1];
    this.optionsFor = kind && PP_CHOSEN.includes(kind) ? index + 1 : null;
    this.chosen = null;
    this.options = this.optionsFor !== null ? this.makeOptions(kind) : [];
    this.publish();
  }

  /** Репліка бота й підказка суфлера до нового слайда */
  private speakUp(kind: PPSlideKind | "relay") {
    this.cue = this.any(PP_CUES[kind]);
    const who = this.onStage;
    this.say = who && this.player(who)?.bot ? this.botLine(kind) : null;
  }

  private botLine(kind: keyof typeof PP_BOT_LINES) {
    return this.any(PP_BOT_LINES[kind])
      .replaceAll("{t}", `«${this.title?.text ?? ""}»`)
      .replaceAll("{a}", this.name(this.current?.assistant ?? ""));
  }

  /** Нове — на початок колоди, зігране — у кінець */
  private oldLast<T>(list: T[], key: (x: T) => string): T[] {
    const old = staleness(this.ctx.usedContent, list, key);
    return [...list].sort((a, b) => old(a) - old(b));
  }

  /** Зверху колоди — і вниз */
  private draw<T>(deck: T[], key: (x: T) => string): T {
    const x = deck.shift()!;
    deck.push(x);
    this.ctx.usedContent.add(key(x));
    return x;
  }

  private takeText(): PPSlide {
    return { kind: "text", text: this.draw(this.texts, (t) => `text:${t}`) };
  }

  /** Підписи-зірочки стають словами гравців, «@» — ім'ям */
  private fillChart(c: PPChart): PPChart {
    const names = shuffle(this.ctx.players().map((p) => p.name), this.rnd);
    const word = () => {
      const w = this.fills.shift();
      if (!w) return this.any(["щось липке", "воно", "дивні звуки", "борщ", "сусід"]);
      this.fills.push(w);
      return w;
    };
    const put = (t: string) => t.replace("*", word).replace("@", () => names.shift() ?? "хтось");
    return { ...c, title: put(c.title), parts: c.parts.map((p) => ({ ...p, t: put(p.t) })) };
  }

  private makeOptions(kind: PPSlideKind): PPSlide[] {
    const { speaker, assistant } = this.current!;
    if (kind === "question") {
      const out: PPSlide[] = shuffle([...this.asked], this.rnd)
        .slice(0, PP_OPTIONS)
        .map(([by, text]) => ({ kind, text, by }));
      while (out.length < PP_OPTIONS) out.push({ kind, text: this.draw(this.stock, (t) => `ask:${t}`) });
      return out;
    }
    if (kind === "text") {
      // Одне місце — для факту, який написали гравці: не спікер і не сам асистент
      const i = this.facts.findIndex((f) => f.author !== speaker && f.author !== assistant);
      const fact = i >= 0 ? this.facts.splice(i, 1)[0] : null;
      const out = Array.from({ length: PP_OPTIONS - (fact ? 1 : 0) }, () => this.takeText());
      if (fact) out.push({ kind, text: fact.text, ...(fact.author ? { by: fact.author } : {}) });
      return shuffle(out, this.rnd);
    }
    if (kind === "chart") return Array.from({ length: PP_OPTIONS }, () => ({ kind, chart: this.fillChart(this.draw(this.charts, (c) => `chart:${c.title}`)) }));
    if (kind === "chant") return Array.from({ length: PP_OPTIONS }, () => ({ kind, text: this.draw(this.chants, (t) => `chant:${t}`) }));
    // Картинки: чужі фото з телефонів, яких ще не показували, решта — відібране в адмінці; з початку колоди й у кінець
    const out: PPSlide[] = shuffle(this.photos.filter((p) => p.by !== speaker && !p.shown), this.rnd)
      .sort((a, b) => a.used - b.used)
      .slice(0, PP_OPTIONS - 1)
      .map((p) => {
        p.used++;
        return { kind, picture: p.picture, by: p.by };
      });
    for (let i = Math.min(PP_OPTIONS - out.length, this.images.length); i > 0; i--) out.push({ kind, picture: this.draw(this.images, (x) => x.key).picture });
    // Картинок немає зовсім — замість картинки текстовий слайд
    return out.length ? shuffle(out, this.rnd) : [this.takeText()];
  }

  private next() {
    if (this.phase !== "present") return;
    this.spot = null;
    this.glitch = null;
    const i = this.slideIndex + 1;
    if (i >= this.kinds.length) return this.endPresent();
    const kind = this.kinds[i];
    if (kind === "thanks") return this.showSlide(i, { kind, text: this.genre!.close });
    // Асистент промовчав: написане гравцями краще за запасне
    const live = this.options.flatMap((o, k) => (o.by ? [k] : []));
    const slide = this.options[this.chosen ?? (live.length ? this.any(live) : Math.floor(this.rnd() * this.options.length))] ?? this.makeOptions(kind)[0];
    if (slide.by && slide.kind !== "picture") this.ctx.addScore(slide.by, slide.kind === "question" ? PP_POINTS.question : PP_POINTS.fact);
    const photo = this.photos.find((p) => p.picture === slide.picture);
    if (photo) photo.shown = true;
    this.showSlide(i, slide);
  }

  /** Глядачі виступу; в естафеті — усі, крім того, хто на сцені */
  private audience() {
    const c = this.current;
    if (["relayIntro", "relay", "relayEnd"].includes(this.phase)) return this.ctx.players().filter((p) => p.id !== this.onStage);
    return this.ctx.players().filter((p) => p.id !== c?.speaker && p.id !== c?.assistant);
  }

  private isViewer(id: string) {
    return this.audience().some((p) => p.id === id);
  }

  private tick() {
    if (!LIVE.includes(this.phase)) return;
    const now = this.ctx.now();
    const seen = `${Math.round(this.meter)}${this.boost}${JSON.stringify(this.crowd())}`;
    const hall = this.audience().filter((p) => p.connected);
    // Без реакцій кожен поволі вистигає до байдужості
    for (const [id, m] of this.mood) {
      if ((this.heldUntil.get(id) ?? 0) > now) this.mood.set(id, 1);
      else this.mood.set(id, Math.abs(m) <= COOL ? 0 : m - Math.sign(m) * COOL);
    }
    const moods = hall.map((p) => this.mood.get(p.id) ?? 0);
    const avg = moods.length ? moods.reduce((s, m) => s + m, 0) / moods.length : 0;
    // Ажіотаж: у захваті вся зала до останнього, і шкала повзе понад норму
    const wild = moods.length > 0 && moods.every((m) => m >= 0.6) && now - this.lastDown > 3000;
    this.boost = wild && (this.boost || moods.every((m) => m >= 0.85));
    this.heat = this.boost ? Math.min(PP_BOOST_MAX - PP_METER_MAX, this.heat + 1.6) : Math.max(0, this.heat - 5);
    const target = 50 + 50 * avg + this.heat;
    this.meter += (target - this.meter) * 0.4;
    this.peak = Math.max(this.peak, this.meter);
    const s = this.shown.at(-1);
    if (this.phase === "present" && s) {
      s.sum += this.meter;
      s.n++;
    }
    if (now - this.lastSample >= PP_TIMING.sample) {
      this.lastSample = now;
      this.history.push(Math.round(this.meter));
    }
    let changed = false;
    if (this.spot && this.spot.until <= now) {
      this.spot = null;
      changed = true;
    }
    if (this.glitch && this.glitch.until <= now) {
      this.glitch = null;
      changed = true;
    }
    if (changed || seen !== `${Math.round(this.meter)}${this.boost}${JSON.stringify(this.crowd())}`) this.publish();
  }

  private crowd(): Record<string, number> {
    return Object.fromEntries(this.audience().map((p) => [p.id, Math.round((this.mood.get(p.id) ?? 0) * 2)]));
  }

  private react(id: string, up: boolean) {
    if (!LIVE.includes(this.phase) || !this.isViewer(id)) return;
    const now = this.ctx.now();
    if (now - (this.lastPress.get(id) ?? -Infinity) < PP_TIMING.pressGap) return;
    this.lastPress.set(id, now);
    const m = this.mood.get(id) ?? 0;
    if (up) {
      this.ups++;
      this.mood.set(id, Math.min(1, m + UP));
    } else {
      this.downs++;
      this.lastDown = now;
      this.boost = false;
      this.boos[id] = (this.boos[id] ?? 0) + 1;
      this.heldUntil.delete(id);
      this.mood.set(id, Math.max(-1, m - DOWN));
    }
    this.send({ t: "react", by: id, up });
    this.publish();
  }

  private stand(id: string) {
    if (this.phase !== "present" || !this.isViewer(id) || this.standing.includes(id)) return;
    this.standing.push(id);
    this.mood.set(id, 1);
    this.heldUntil.set(id, this.ctx.now() + PP_TIMING.ovation);
    this.send({ t: "stand", by: id });
    this.publish();
  }

  private toss() {
    const who = this.audience().filter((p) => p.connected);
    if (!this.tools.toss || !who.length || this.glitch) return;
    this.tools.toss = false;
    // Живі люди відповідають цікавіше за ботів
    const live = who.filter((p) => !p.bot);
    const p = this.any(live.length ? live : who);
    this.spot = { id: p.id, until: this.ctx.now() + PP_TIMING.spot, ...(p.bot ? { say: this.botLine("answer") } : {}) };
    this.armSlide(this.slideEndsAt + PP_TIMING.spot);
    this.publish();
  }

  private breakDown() {
    if (!this.tools.glitch || this.spot) return;
    this.tools.glitch = false;
    this.glitch = { text: this.any(PP_GLITCHES), until: this.ctx.now() + PP_TIMING.glitch };
    this.armSlide(this.slideEndsAt + PP_TIMING.glitch);
    this.publish();
  }

  private hear(id: string, h: string) {
    const mine = this.hunches.get(id)?.find((x) => x.id === h);
    const now = this.ctx.now();
    if (this.phase !== "present" || !this.isViewer(id) || !mine || mine.hit || now - (this.lastHeard.get(id) ?? -Infinity) < PP_TIMING.heardGap) return;
    mine.hit = true;
    this.lastHeard.set(id, now);
    this.heard.push({ by: id, text: mine.text });
    this.publish();
  }

  private endPresent() {
    this.stopTalk();
    this.boost = false;
    this.history.push(Math.round(this.meter));
    this.enter("comments", PP_TIMING.comments, () => this.review());
  }

  private review() {
    const { speaker, assistant } = this.current!;
    const avg = this.history.reduce((s, v) => s + v, 0) / Math.max(1, this.history.length);
    const graphScore = Math.round(avg * PP_POINTS.graph);
    const ovationScore = this.standing.length * PP_POINTS.ovation;
    const total = graphScore + ovationScore;
    const comments: PPComment[] = [...this.comments].map(([by, text]) => ({ by, text }));
    const top = this.topSlide(this.shown.filter((s) => s.talk === this.talk));
    this.result = {
      speaker,
      assistant,
      title: this.title!.text,
      ups: this.ups,
      downs: this.downs,
      avg: Math.round(avg),
      graphScore,
      ovations: [...this.standing],
      ovationScore,
      total,
      assistantPoints: Math.round(total / 2),
      peak: Math.round(this.peak),
      comments,
      favourite: null,
      heard: this.heard,
      marks: [...this.marks],
      best: top?.slide ?? null,
    };
    this.results.push(this.result);
    this.ctx.addScore(speaker, total);
    if (assistant !== speaker) this.ctx.addScore(assistant, this.result.assistantPoints);
    for (const by of new Set(this.heard.map((h) => h.by))) {
      const n = this.heard.filter((h) => h.by === by && !h.struck).length;
      this.hits[by] = (this.hits[by] ?? 0) + n;
      if (n) this.ctx.addScore(by, n * PP_POINTS.hunch + (n >= PP_HUNCHES ? PP_POINTS.bingo : 0));
    }
    this.enter("review", PP_TIMING.reviewBase + comments.length * PP_TIMING.reviewPerComment, () => this.afterReview());
  }

  private favourite(by: string) {
    const r = this.result;
    if (this.phase !== "review" || !r || r.favourite || !r.comments.some((c) => c.by === by)) return;
    r.favourite = by;
    this.ctx.addScore(by, PP_POINTS.favourite);
    const left = this.timer!.endsAt - this.ctx.now();
    this.enter("review", Math.min(left, PP_TIMING.reviewTail), () => this.afterReview());
  }

  private afterReview() {
    if (this.talk < this.order.length) return this.startTalk(this.talk + 1);
    if (this.short) return this.startAwards();
    this.startRelay();
  }

  /** Найгучніше зустріли; титул і подяку не рахуємо */
  private topSlide(list: Shown[]) {
    const lvl = (s: Shown) => s.sum / Math.max(1, s.n);
    return list.filter((s) => PP_CHOSEN.includes(s.slide.kind) && s.n > 0).sort((a, b) => lvl(b) - lvl(a))[0] ?? null;
  }

  // ---------- Спільна доповідь ----------

  private startRelay() {
    this.runners = shuffle(this.ctx.players().filter((p) => p.connected).map((p) => p.id), this.rnd);
    // Слайди вечора дістаються не тим, хто про них уже говорив; спершу картинки й діаграми
    let pool = shuffle(this.shown.filter((s) => s.slide.kind === "picture" || s.slide.kind === "chart"), this.rnd);
    if (pool.length < this.runners.length) pool = [...pool, ...shuffle(this.shown.filter((s) => s.slide.kind === "text"), this.rnd)];
    this.relaySlides = this.runners.map((id) => {
      let i = pool.findIndex((s) => s.speaker !== id);
      if (i < 0) i = 0;
      return pool.splice(i, 1)[0] ?? this.shown[0];
    });
    this.title = { id: "relay", author: "", text: this.any(PP_RELAY_TITLES) };
    this.relay = { at: 0, total: this.runners.length, turns: [] };
    this.slide = null;
    if (!this.runners.length) return this.startAwards();
    this.enter("relayIntro", PP_TIMING.relayIntro, () => {
      this.phase = "relay";
      this.enter("relay", null);
      this.runner(0);
      this.cancelTick = this.ctx.every(PP_TIMING.tick, () => this.tick());
    });
  }

  private runner(at: number) {
    this.relay!.at = at;
    this.resetHall();
    this.history = [50];
    this.lastSample = this.ctx.now();
    const s = this.relaySlides[at];
    this.slide = s.slide;
    this.look = s.look;
    this.fx = this.any(PP_FX.filter((f) => f !== this.fx));
    this.slideIndex = at;
    this.slideAt = this.ctx.now();
    this.speakUp("relay");
    this.armSlide(this.slideAt + (this.connected(this.runners[at]) ? PP_TIMING.relayTurn : PP_TIMING.relayMin));
    this.publish();
  }

  private nextRunner() {
    if (this.phase !== "relay" || !this.relay) return;
    const id = this.runners[this.relay.at];
    // Перші секунди шкала лише розганяється — їх не рахуємо
    const h = this.history.length > 5 ? this.history.slice(3) : this.history;
    const points = Math.round((h.reduce((s, v) => s + v, 0) / h.length) * PP_POINTS.relay);
    this.relay.turns.push({ id, points });
    this.ctx.addScore(id, points);
    if (this.relay.at + 1 < this.runners.length) return this.runner(this.relay.at + 1);
    this.stopTalk();
    this.boost = false;
    this.enter("relayEnd", PP_TIMING.relayEnd, () => this.startAwards());
  }

  // ---------- Нагороди ----------

  private startAwards() {
    this.awardsIn.clear();
    this.enter("awardsWrite", PP_TIMING.awardsWrite, () => this.showAwards());
  }

  private showAwards() {
    this.awards = [];
    const top = this.topSlide(this.shown);
    if (top) {
      this.best = { slide: top.slide, look: top.look, speaker: top.speaker, assistant: top.assistant, title: top.title, level: Math.round(top.sum / top.n) };
      this.ctx.addScore(top.speaker, PP_POINTS.best);
      if (top.assistant !== top.speaker) this.ctx.addScore(top.assistant, PP_POINTS.best);
    }
    for (const p of this.ctx.players()) {
      const a = this.awardsIn.get(p.id);
      if (!a || !this.player(a.to)) continue;
      this.awards.push({ id: `aw-${p.id}`, emoji: "🏅", title: a.name, playerId: a.to, text: `від: ${p.name}`, from: p.id });
      this.ctx.addScore(a.to, PP_POINTS.award);
    }
    if (!this.awards.length && !this.best) return this.finish();
    this.enter("awardsShow", (this.best ? PP_TIMING.awardsShowBest : 0) + this.awards.length * PP_TIMING.awardsShowEach + PP_TIMING.awardsShowTail, () => this.finish());
  }

  private finish() {
    const top = (o: Record<string, number>) => Object.entries(o).filter(([id, n]) => n > 0 && this.player(id)).sort((a, b) => b[1] - a[1])[0];
    const ear = top(this.hits);
    const boo = top(this.boos);
    if (this.best) this.awards.push({ id: "best", emoji: "🖼️", title: "Слайд вечора", playerId: this.best.speaker, text: `рівень зали ${this.best.level}`, from: "" });
    if (ear) this.awards.push({ id: "ear", emoji: "👂", title: "Найгостріше вухо", playerId: ear[0], text: `почуто: ${ear[1]}`, from: "" });
    if (boo && boo[1] >= 5) this.awards.push({ id: "boo", emoji: "🥱", title: "Гроза доповідачів", playerId: boo[0], text: `позіхань: ${boo[1]}`, from: "" });
    this.enter("final", null);
  }

  // ---------- Дії ----------

  onAction(playerId: string, raw: unknown) {
    const a = raw as PPAction;
    if (!a || typeof a !== "object" || !this.player(playerId)) return;
    const speaking = LIVE.includes(this.phase) && this.onStage === playerId;
    const assisting = this.phase === "present" && this.current?.assistant === playerId;
    const now = this.ctx.now();
    switch (a.type) {
      case "photo":
        if (this.phase === "snap") this.addPhoto(playerId, a.img);
        break;
      case "noPhoto":
        if (this.phase === "snap") {
          this.noPhoto.add(playerId);
          this.publish();
          this.checkAllDone();
        }
        break;
      case "fill":
        if (typeof a.index === "number" && typeof a.text === "string") this.fill(playerId, a.index, a.text);
        break;
      case "pickTitle":
        if (this.phase === "pick" && this.current?.speaker === playerId && typeof a.id === "string") this.pickTitle(a.id);
        break;
      case "hunch": {
        const list = this.hunches.get(playerId);
        const h = list?.find((x) => x.id === a.id);
        if (!h || (this.phase !== "pick" && this.phase !== "ready")) break;
        if (h.mine || list!.filter((x) => x.mine).length < PP_HUNCHES) h.mine = !h.mine;
        this.publish();
        break;
      }
      case "heard":
        if (typeof a.id === "string") this.hear(playerId, a.id);
        break;
      case "choose":
        if (assisting && typeof a.index === "number" && this.options[a.index]) {
          this.chosen = a.index;
          this.publish();
        }
        break;
      case "sound":
        if (!assisting || !PP_SOUNDS.includes(a.id) || now < this.soundAt) break;
        this.soundAt = now + PP_TIMING.soundGap;
        this.send({ t: "sound", id: a.id });
        this.publish();
        break;
      case "ink": {
        if (!assisting || !Array.isArray(a.p) || a.p.length < 2 || this.ink >= PP_INK.strokes) break;
        const p = a.p.slice(0, PP_INK.points * 2).map((x) => (Number.isFinite(x) ? Math.round(Math.max(0, Math.min(1000, x))) : 0));
        const c = PP_INKS[a.c] ? a.c : 0;
        this.send({ t: "ink", s: `${this.talk}-${this.slideIndex}`, id: ++this.ink, c, p: p.slice(0, p.length & ~1) });
        break;
      }
      case "wipe":
        if (assisting) this.send({ t: "wipe" });
        break;
      case "next":
        if (!speaking || this.glitch) break;
        if (this.phase === "relay") {
          if (now - this.slideAt >= PP_TIMING.relayMin) this.nextRunner();
        } else if (now - this.slideAt >= PP_TIMING.slideMin) this.next();
        break;
      case "cue":
        if (speaking) {
          const list = PP_CUES[this.phase === "relay" ? "relay" : this.slide!.kind];
          this.cue = this.any(list.filter((c) => c !== this.cue));
          this.publish();
        }
        break;
      case "toss":
        if (speaking && this.phase === "present") this.toss();
        break;
      case "glitch":
        if (speaking && this.phase === "present") this.breakDown();
        break;
      case "react":
        this.react(playerId, a.up === true);
        break;
      case "stand":
        this.stand(playerId);
        break;
      case "ask":
        if (typeof a.text === "string") this.ask(playerId, a.text);
        break;
      case "comment":
        if (typeof a.text === "string") this.comment(playerId, a.text);
        break;
      case "protest": {
        const h = this.heard[a.index];
        if (this.phase !== "comments" || this.current?.speaker !== playerId || !h || !this.tools.protest) break;
        this.tools.protest = false;
        h.struck = true;
        this.publish();
        break;
      }
      case "favourite":
        if (this.current?.speaker === playerId && typeof a.by === "string") this.favourite(a.by);
        break;
      case "award":
        if (typeof a.name === "string" && typeof a.to === "string") this.award(playerId, a.name, a.to);
        break;
    }
  }

  private fill(playerId: string, index: number, raw: string) {
    const s = this.slots.get(playerId)?.[index];
    if (this.phase !== "titles" || !s) return;
    const text = cleanText(raw, PP_FILL_MAX).replace(/[_*@]+/g, "").trim();
    if (!text) this.errors.set(playerId, "Напиши хоч щось");
    else {
      this.errors.delete(playerId);
      s.fill = text;
    }
    this.publish();
    this.checkAllDone();
  }

  /** Питання можна надіслати, поки слайд із ним ще не показано */
  private canAsk(id: string) {
    const at = this.kinds.indexOf("question");
    return this.phase === "present" && this.slideIndex < at && !this.asked.has(id) && this.isViewer(id);
  }

  private ask(playerId: string, raw: string) {
    const text = cleanText(raw, PP_QUESTION_MAX);
    if (!text || !this.canAsk(playerId)) return;
    this.asked.set(playerId, text);
    // Асистент уже обирає — міняємо запасне питання на живе
    if (this.optionsFor !== null && this.kinds[this.optionsFor] === "question") {
      const i = this.options.findIndex((o, k) => !o.by && k !== this.chosen);
      if (i >= 0) this.options = this.options.map((o, k) => (k === i ? { kind: "question", text, by: playerId } : o));
    }
    this.publish();
  }

  /** Відгуки пишуть усі, крім спікера: асистент теж має що сказати */
  private comment(playerId: string, raw: string) {
    if (this.phase !== "comments" || this.current?.speaker === playerId) return;
    const text = cleanText(raw, PP_COMMENT_MAX);
    if (!text) return;
    this.comments.set(playerId, text);
    this.publish();
    this.checkAllDone();
  }

  private award(playerId: string, raw: string, to: string) {
    if (this.phase !== "awardsWrite" || to === playerId || !this.player(to)) return;
    const name = cleanText(raw, PP_AWARD_MAX);
    if (!name) {
      this.errors.set(playerId, "Назви нагороду");
      this.publish();
      return;
    }
    this.errors.delete(playerId);
    this.awardsIn.set(playerId, { name, to });
    this.publish();
    this.checkAllDone();
  }

  onConnectionChange(id: string) {
    // Спікер зник посеред слайда — довго не чекаємо
    if (this.onStage === id && LIVE.includes(this.phase) && !this.connected(id)) this.armSlide(Math.min(this.slideEndsAt, this.ctx.now() + PP_TIMING.slideAuto));
    this.checkAllDone();
    this.publish();
  }

  hostSkip() {
    if (this.phase === "present") this.next();
    else if (this.phase === "relay") this.nextRunner();
    else return false;
    return true;
  }

  /** Западліст: перекошує слайд просто під час доповіді або підміняє слово в тексті на телефоні */
  albatross(): AlbPlan | null {
    if (this.phase === "present" && this.slideIndex > 0) {
      return {
        kind: "peck",
        phone: null,
        el: "pp-slide",
        at: [0.15 + this.rnd() * 0.7, 0.85],
        pecks: 2,
        say: `Западліст клює слайд, і той перекошується! ${this.name(this.current!.speaker)}, продовжуйте, ніби так і задумано.`,
      };
    }
    const { actors, done } = this.actorsAndDone();
    return albWordSteal(this.ctx, this.timer, (id) => actors.includes(id) && !done.includes(id));
  }

  private actorsAndDone(): { actors: string[]; done: string[] } {
    const all = this.ctx.players().map((p) => p.id);
    const some = (actors: string[], ok: (id: string) => boolean) => ({ actors, done: actors.filter(ok) });
    switch (this.phase) {
      case "snap":
        return some(
          this.ctx.players().filter((p) => !p.bot).map((p) => p.id),
          (id) => this.noPhoto.has(id) || this.photosOf(id) >= PP_PHOTOS,
        );
      case "titles":
        return some(all, (id) => (this.slots.get(id) ?? []).every((s) => s.fill));
      case "comments":
        return some(all.filter((id) => id !== this.current?.speaker), (id) => this.comments.has(id));
      case "awardsWrite":
        return some(all, (id) => this.awardsIn.has(id));
      default:
        return { actors: [], done: [] };
    }
  }

  private checkAllDone() {
    const next: Partial<Record<PPPhase, () => void>> = {
      snap: () => this.startTitles(),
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
    if (this.phase === "relay") return this.onStage === id ? "speaker" : "audience";
    if (!c || !TALKING.includes(this.phase)) return null;
    return c.speaker === id ? "speaker" : c.assistant === id ? "assistant" : "audience";
  }

  private publish() {
    const { actors, done } = this.actorsAndDone();
    const c = this.current;
    const talking = TALKING.includes(this.phase);
    const live = LIVE.includes(this.phase);
    const relaying = ["relayIntro", "relay", "relayEnd"].includes(this.phase);
    const g = this.genre;
    this.ctx.setPublic({
      phase: this.phase,
      mode: this.ctx.mode ?? "",
      adult: !!this.ctx.adult,
      timer: this.timer,
      serverNow: this.ctx.now(),
      talk: this.talk,
      totalTalks: this.order.length,
      order: this.order,
      speaker: this.onStage,
      assistant: talking ? (c?.assistant ?? null) : null,
      genre: talking && g ? { id: g.id, title: g.title, role: g.role, brief: g.brief } : null,
      title: (talking && this.phase !== "pick") || relaying ? (this.title?.text ?? null) : null,
      look: this.look,
      fx: this.fx,
      slideIndex: this.slideIndex,
      kinds: talking ? this.kinds : [],
      slide: live ? this.slide : null,
      slideEndsAt: live ? this.slideEndsAt : null,
      nextReady: this.chosen !== null,
      meter: Math.round(this.meter),
      boost: this.boost,
      ups: this.ups,
      downs: this.downs,
      crowd: live ? this.crowd() : {},
      standing: talking ? this.standing : [],
      spot: this.spot,
      glitch: this.glitch,
      heard: talking && this.phase !== "pick" ? this.heard : [],
      say: this.say,
      history: this.phase === "comments" || this.phase === "review" ? this.history : [],
      actors,
      done,
      photos: this.ctx.mode === "photos" ? Object.fromEntries(this.ctx.players().map((p) => [p.id, this.photosOf(p.id)])) : {},
      result: this.phase === "review" ? this.result : null,
      results: this.results,
      relay: relaying ? this.relay : null,
      best: this.phase === "awardsShow" ? this.best : null,
      awards: this.phase === "awardsShow" || this.phase === "final" ? this.awards : [],
    });
    for (const p of this.ctx.players()) {
      const role = this.roleOf(p.id);
      const mine = this.slots.get(p.id) ?? [];
      const assist = this.phase === "present" && role === "assistant";
      const speaks = live && role === "speaker";
      this.ctx.setPrivate(p.id, {
        role,
        slots: this.phase === "titles" ? mine.map((s) => ({ index: s.index, kind: s.kind, template: s.template.text, fill: s.fill })) : [],
        titleOptions:
          this.phase === "pick" && role === "speaker"
            ? this.titleOptions.map(({ id, text, genre }) => ({ id, text, genre: { id: genre.id, title: genre.title, role: genre.role, brief: genre.brief } }))
            : [],
        options: assist ? this.options : [],
        optionsFor: assist ? this.optionsFor : null,
        chosen: role === "assistant" ? this.chosen : null,
        soundAt: assist ? this.soundAt : 0,
        nextAt: speaks ? this.slideAt + (this.phase === "relay" ? PP_TIMING.relayMin : PP_TIMING.slideMin) : null,
        cue: speaks ? this.cue : null,
        tools: this.tools,
        hunches: ["pick", "ready", "present"].includes(this.phase) && role === "audience" ? (this.hunches.get(p.id) ?? []) : [],
        canStand: this.phase === "present" && role === "audience" && !this.standing.includes(p.id),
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
