import { randomBytes } from "node:crypto";
import {
  ALB_CONTACT_MS,
  BLURRY,
  BLURRY_EFFECTS,
  BLURRY_TWISTS,
  WHERE,
  blurryPoints,
  getGame,
  type AlbPlan,
  type BlurryEffect,
  type BlurryFrame,
  type BlurryKind,
  type BlurryMode,
  type BlurryPhase,
  type BlurryPrivate,
  type BlurryPublic,
  type BlurryReveal,
  type BlurryRow,
  type BlurryState,
  type BlurryTwist,
} from "@vechirka/shared";
import { albHasTime } from "../albatross.ts";
import type { GameContext, GameDefinition, GameInstance } from "../types.ts";
import { cleanText, normalizeAnswer, shuffle } from "../util.ts";
import { hidePhoto, showPhoto, stripJpeg } from "../where/photos.ts";
import { blurryFile, blurryItems, type BlurryItem } from "./content.ts";
import { blurryRight } from "./judge.ts";
import { staleness } from "../seen.ts";

export const BLURRY_TIMING = {
  intro: 11_000,
  collect: 120_000,
  card: 3600,
  /** Скільки кадр проявляється і скільки ще висить чистим */
  show: 27_000,
  clear: 4000,
  /** Скільки часу на відповідь після «Знаю!» */
  type: 15_000,
  pick: 9000,
  peek: 3000,
  reveal: 7500,
  /** Є спірні відповіді: трохи довше, щоб решта встигла вирішити */
  dispute: 4500,
  allDone: 900,
};
const speed = Number(process.env.GAME_SPEED) || 1;
if (speed !== 1) for (const k of Object.keys(BLURRY_TIMING) as (keyof typeof BLURRY_TIMING)[]) BLURRY_TIMING[k] /= speed;

const EFFECTS = Object.keys(BLURRY_EFFECTS) as BlurryEffect[];
/** Логотип видає колір, картину — перший же відкритий кут: ховаємо їх тим, що справді ховає */
const FITS: Partial<Record<BlurryKind, BlurryEffect[]>> = {
  logo: ["heat", "zoom", "shuffle"],
  scene: ["pixel", "blur", "tiles", "peep", "shuffle", "heat"],
  photo: ["pixel", "blur", "zoom", "tiles", "peep", "shuffle", "heat"],
};
const TWISTS = Object.keys(BLURRY_TWISTS) as BlurryTwist[];

/** Кадр партії: з набору або з телефона */
interface Shot {
  id: string;
  kind: BlurryKind;
  answer: string;
  accept: string[];
  wrong: string[];
  w: number;
  h: number;
  credit: string;
  note: string;
  author: string | null;
  src(): string;
}

interface Answer {
  p: number;
  state: BlurryState;
  until: number;
  text: string;
  options: string[] | null;
  points: number;
  first: boolean;
  /** Хто проголосував зарахувати */
  yes: Set<string>;
  counted: boolean;
}

interface Stats {
  right: number;
  firsts: number;
  wrong: number;
  early: number;
  lastWrong: string;
  fogged: number;
}

export class BlurryGame implements GameInstance {
  private phase: BlurryPhase = "intro";
  private timer: BlurryPublic["timer"] = null;
  private cancelTimer: (() => void) | null = null;
  private frameTimers: (() => void)[] = [];

  private mode: BlurryMode = "mix";
  private members: string[] = [];
  private shots: Shot[] = [];
  private twists = new Map<number, BlurryTwist>();
  private effects: BlurryEffect[] = [];
  private round = 0;
  private shot: Shot | null = null;
  private frame: BlurryFrame | null = null;
  private t0 = 0;
  private hint: string | null = null;
  private hintLies = false;
  private fogBy: string | null = null;
  /** Час вийшов: нових «Знаю!» не беремо, чекаємо тих, хто дописує */
  private closed = false;
  private answers = new Map<string, Answer>();
  private reveal: BlurryReveal | null = null;
  private gained = new Map<string, number>();
  private peeks = new Map<string, number>();
  private peekUntil = new Map<string, number>();
  private fogs = new Set<string>();
  private stats = new Map<string, Stats>();
  private awards: BlurryPublic["awards"] = [];

  private uploads: Shot[] = [];
  private uploadCount = new Map<string, number>();
  private ready = new Set<string>();
  private urls: string[] = [];

  constructor(private ctx: GameContext<BlurryPublic, BlurryPrivate>) {}

  start() {
    this.members = this.ctx.players().map((p) => p.id);
    const m = this.ctx.mode;
    this.mode = m === "easy" || m === "photos" || m === "sprint" ? m : "mix";
    for (const id of this.members) {
      this.stats.set(id, { right: 0, firsts: 0, wrong: 0, early: 0, lastWrong: "", fogged: 0 });
      this.peeks.set(id, this.mode === "sprint" ? 1 : 2);
      this.fogs.add(id);
    }
    if (this.mode !== "photos") this.plan(this.pick(this.mode === "sprint" ? 6 : 10));
    this.enter("intro", BLURRY_TIMING.intro, () => (this.mode === "photos" ? this.enter("collect", BLURRY_TIMING.collect, () => this.planPhotos()) : this.next()));
  }

  dispose() {
    this.cancelTimer?.();
    this.clearFrame();
    for (const u of this.urls) hidePhoto(u);
    this.uploads = [];
  }

  // ---------- Добір кадрів ----------

  /** Спершу те, чого ще не було; роди чергуються */
  private pick(n: number): Shot[] {
    const rnd = () => this.ctx.random();
    const by = new Map<BlurryKind, BlurryItem[]>();
    for (const x of shuffle(blurryItems(), rnd)) by.set(x.kind, [...(by.get(x.kind) ?? []), x]);
    for (const list of by.values()) {
      const seen = staleness(this.ctx.usedContent, list, (x) => `blurry:${x.id}`);
      list.sort((a, b) => seen(a) - seen(b));
    }
    const easy = shuffle<BlurryKind>(["thing", "animal", "food"], rnd);
    const order: BlurryKind[] =
      n <= 6 ? [easy[0], ...shuffle<BlurryKind>(["art", "scene", "logo", easy[1]], rnd), "scene"] : [easy[0], ...shuffle<BlurryKind>(["art", "scene", "logo", easy[1], easy[2]], rnd), ...shuffle<BlurryKind>(["place", "art", easy[0]], rnd), "scene"];
    return order
      .slice(0, n)
      .map((k) => by.get(k)!.shift()!)
      .map((x) => this.itemShot(x));
  }

  private itemShot(x: BlurryItem): Shot {
    return {
      ...x,
      wrong: x.wrong ?? [],
      note: x.note ?? "",
      author: null,
      src: () => this.show({ file: blurryFile(x) }),
    };
  }

  private show(src: Parameters<typeof showPhoto>[0]) {
    const url = showPhoto(src);
    this.urls.push(url);
    return url;
  }

  private plan(shots: Shot[]) {
    this.shots = shots;
    const rnd = () => this.ctx.random();
    // Ефекти йдуть по колу, щоб сусідні кадри ховались по-різному
    const forcedFx = process.env.BLURRY_EFFECTS?.split(",").map((s) => s.trim() as BlurryEffect);
    let pool: BlurryEffect[] = [];
    this.effects = shots.map((s, i) => {
      const f = forcedFx?.[i];
      if (f && EFFECTS.includes(f)) return f;
      const ok = FITS[s.kind] ?? EFFECTS;
      const last = pool[0];
      let e = pool.slice(1).find((x) => ok.includes(x));
      if (!e) {
        pool = [last, ...shuffle(EFFECTS.filter((x) => x !== last), rnd)];
        e = pool.slice(1).find((x) => ok.includes(x))!;
      }
      pool = [e, ...pool.slice(1).filter((x) => x !== e)];
      return e;
    });
    this.twists.clear();
    const forced = process.env.BLURRY_TWISTS?.split(",").map((s) => s.trim() as BlurryTwist);
    if (forced) {
      forced.forEach((t, i) => TWISTS.includes(t) && this.fits(t, i) && this.twists.set(i + 1, t));
      return;
    }
    // Умови — приблизно в третині кадрів; перший і останній чисті (останній і так ×2)
    const slots = shuffle(Array.from({ length: Math.max(0, shots.length - 2) }, (_, i) => i + 2), rnd).slice(0, Math.round(shots.length / 3));
    let bag = shuffle(TWISTS, rnd);
    for (const s of slots) {
      const t = bag.find((x) => this.fits(x, s - 1));
      if (!t) continue;
      bag = bag.filter((x) => x !== t);
      this.twists.set(s, t);
    }
  }

  private fits(t: BlurryTwist, i: number) {
    const s = this.shots[i];
    if (!s) return false;
    // Підказка — про першу літеру: там, де обирають з варіантів, вона ні до чого
    if (t === "liar") return !this.choosing(s) && s.kind !== "photo";
    if (t === "flip") return s.kind !== "logo";
    return true;
  }

  private planPhotos() {
    const byAuthor = new Map<string, Shot[]>();
    for (const s of shuffle(this.uploads, () => this.ctx.random())) byAuthor.set(s.author!, [...(byAuthor.get(s.author!) ?? []), s]);
    const mine: Shot[] = [];
    for (let i = 0; mine.length < this.uploads.length; i++) for (const list of byAuthor.values()) if (list[i]) mine.push(list[i]);
    const shots = mine.slice(0, 12);
    // Мало своїх кадрів — вставляємо наші, щоб гра не скінчилась за хвилину
    const extra = this.pick(10).slice(0, Math.max(0, BLURRY.framesPhotos - shots.length));
    const all: Shot[] = [];
    while (shots.length || extra.length) {
      if (shots.length) all.push(shots.shift()!);
      if (extra.length) all.push(extra.shift()!);
    }
    this.plan(all);
    this.next();
  }

  // ---------- Перебіг ----------

  private get double() {
    return this.twist === "double" || this.last;
  }
  private get last() {
    return this.round === this.shots.length && this.round > 0;
  }
  private get twist() {
    return this.twists.get(this.round) ?? null;
  }
  private choosing(s = this.shot) {
    return !!s && (s.kind === "scene" || (this.mode === "easy" && s.kind !== "photo"));
  }

  private clearFrame() {
    for (const c of this.frameTimers) c();
    this.frameTimers = [];
    this.answers = new Map();
    this.peekUntil = new Map();
    this.gained = new Map();
    this.hint = null;
    this.hintLies = false;
    this.fogBy = null;
    this.closed = false;
    this.frame = null;
    this.reveal = null;
  }

  private next() {
    this.clearFrame();
    this.round++;
    this.shot = this.shots[this.round - 1] ?? null;
    if (!this.shot) return this.finish();
    this.ctx.usedContent.add(`blurry:${this.shot.id}`);
    this.frame = {
      src: this.shot.src(),
      w: this.shot.w,
      h: this.shot.h,
      kind: this.shot.kind,
      effect: this.effects[this.round - 1],
      seed: Math.floor(this.ctx.random() * 1e6),
    };
    // ТВ отримує адресу вже на картці: картинка встигає завантажитись
    this.enter("card", BLURRY_TIMING.card, () => this.open());
  }

  private open() {
    this.t0 = this.ctx.now();
    this.enter("show", BLURRY_TIMING.show + BLURRY_TIMING.clear, () => this.close());
    if (this.twist === "liar") this.after(BLURRY_TIMING.show * 0.3, () => this.giveHint());
    for (const p of this.ctx.players()) if (p.bot && this.canPlay(p.id)) this.planBot(p.id);
  }

  private after(ms: number, fn: () => void) {
    this.frameTimers.push(this.ctx.schedule(ms, fn));
  }

  private progress() {
    return Math.max(0, Math.min(1, (this.ctx.now() - this.t0) / BLURRY_TIMING.show));
  }

  private giveHint() {
    if (this.phase !== "show" || !this.shot) return;
    const first = (s: string) => normalizeAnswer(s).charAt(0).toLocaleUpperCase("uk");
    const truth = first(this.shot.answer);
    this.hintLies = this.ctx.random() < 0.5;
    const honest = new Set([this.shot.answer, ...this.shot.accept].map(first));
    const lies = [..."АБВГДЗКЛМНПРСТФХЧШ"].filter((c) => !honest.has(c));
    this.hint = `Починається на «${this.hintLies ? lies[Math.floor(this.ctx.random() * lies.length)] : truth}»`;
    this.publish();
  }

  private canPlay(id: string) {
    return this.members.includes(id) && id !== this.shot?.author;
  }

  /** Час вийшов: ще чекаємо лише тих, хто вже відповідає */
  private close() {
    this.closed = true;
    const until = Math.max(0, ...[...this.answers.values()].filter((a) => a.state === "typing").map((a) => a.until));
    const left = until - this.ctx.now();
    if (left <= 0) return this.judge();
    this.enter("show", left + 50, () => this.judge());
  }

  private know(id: string) {
    if (this.closed || !this.canPlay(id) || this.answers.has(id)) return;
    const p = this.progress();
    const choose = this.choosing();
    const ms = choose ? BLURRY_TIMING.pick : BLURRY_TIMING.type;
    const until = this.ctx.now() + ms;
    this.answers.set(id, { p, state: "typing", until, text: "", options: choose ? this.options() : null, points: 0, first: false, yes: new Set(), counted: false });
    this.peekUntil.delete(id);
    this.after(ms, () => {
      const a = this.answers.get(id);
      if (a?.state === "typing") this.settle(id, "");
    });
    this.publish();
    this.sendPrivate(id);
  }

  private options(): string[] {
    const s = this.shot!;
    const rnd = () => this.ctx.random();
    if (s.wrong.length) return shuffle([s.answer, ...s.wrong], rnd);
    const wrong = shuffle(
      blurryItems().filter((x) => x.kind === s.kind && x.id !== s.id && !blurryRight(x.answer, s.answer, s.accept) && !blurryRight(s.answer, x.answer, x.accept)),
      rnd,
    );
    return shuffle([s.answer, ...wrong.slice(0, 5).map((x) => x.answer)], rnd);
  }

  private settle(id: string, text: string) {
    const a = this.answers.get(id);
    if (!a || a.state !== "typing" || this.phase !== "show") return;
    const s = this.shot!;
    const st = this.stats.get(id)!;
    a.text = text;
    const right = a.options ? text === s.answer : blurryRight(text, s.answer, s.accept);
    if (right) {
      a.first = ![...this.answers.values()].some((x) => x.state === "right");
      a.state = "right";
      a.points = blurryPoints(a.p, this.double) + (a.first ? BLURRY.first * (this.double ? 2 : 1) : 0);
      st.right++;
      if (a.first) st.firsts++;
      if (a.p < 0.35) st.early++;
      this.give(id, a.points);
    } else {
      a.state = "wrong";
      st.wrong++;
      if (text) st.lastWrong = text;
    }
    this.publish();
    this.sendPrivate(id);
    this.checkDone();
  }

  private give(id: string, points: number) {
    if (!points) return;
    this.gained.set(id, (this.gained.get(id) ?? 0) + points);
    this.ctx.addScore(id, points);
  }

  private checkDone() {
    if (this.phase !== "show" || !this.timer) return;
    const must = this.ctx.players().filter((p) => p.connected && this.canPlay(p.id));
    const busy = [...this.answers.values()].some((a) => a.state === "typing");
    if (busy || !must.length || !must.every((p) => this.answers.has(p.id))) return;
    if (this.timer.endsAt - this.ctx.now() <= BLURRY_TIMING.allDone) return;
    this.closed = true;
    this.enter("show", BLURRY_TIMING.allDone, () => this.judge());
  }

  private judge() {
    for (const c of this.frameTimers) c();
    this.frameTimers = [];
    for (const [id, a] of this.answers) if (a.state === "typing") Object.assign(a, { state: "wrong" as const, text: a.text }), this.stats.get(id)!.wrong++;
    const s = this.shot!;
    let author: BlurryReveal["author"] = null;
    if (s.author) {
      const got = [...this.answers.values()].filter((a) => a.state === "right");
      const points = Math.min(BLURRY.authorMax, Math.round(got.reduce((n, a) => n + BLURRY.authorEach * (0.5 + 1.5 * a.p), got.length ? 80 : 0) / 10) * 10);
      author = { id: s.author, points };
      if (this.members.includes(s.author)) this.give(s.author, points);
    }
    this.reveal = { answer: s.answer, note: s.note, credit: s.credit, rows: [], author, lied: this.hint ? this.hintLies : null };
    this.rows();
    const dispute = this.reveal.rows.some((r) => r.appeal);
    this.enter("reveal", BLURRY_TIMING.reveal + (dispute ? BLURRY_TIMING.dispute : 0), () => this.next());
  }

  /** Хто може вирішувати про чужу відповідь: люди на зв'язку, крім того, хто відповідав */
  private jury(id: string) {
    return this.ctx.players().filter((p) => p.connected && !p.bot && p.id !== id && this.members.includes(p.id));
  }

  private rows() {
    if (!this.reveal) return;
    this.reveal.rows = [...this.answers]
      .map(([id, a]): BlurryRow => {
        const jury = this.jury(id).length;
        const open = !a.options && !!a.text && (a.state === "wrong" || a.counted) && jury > 0;
        return { id, p: a.p, text: a.text, right: a.state === "right", first: a.first, points: a.points, appeal: open ? { yes: a.yes.size, need: Math.floor(jury / 2) + 1, done: a.counted } : null };
      })
      .sort((x, y) => Number(y.right) - Number(x.right) || x.p - y.p);
  }

  private count(by: string, id: unknown) {
    if (this.phase !== "reveal" || typeof id !== "string") return;
    const a = this.answers.get(id);
    if (!a || a.options || !a.text || a.state !== "wrong" || !this.jury(id).some((p) => p.id === by)) return;
    if (!a.yes.delete(by)) a.yes.add(by);
    if (a.yes.size >= Math.floor(this.jury(id).length / 2) + 1) {
      a.state = "right";
      a.counted = true;
      a.points = blurryPoints(a.p, this.double);
      const st = this.stats.get(id)!;
      st.right++;
      st.wrong--;
      this.give(id, a.points);
      this.sendPrivate(id);
    }
    this.rows();
    this.publish();
    this.sendPrivate(by);
  }

  /** Відкат проявлення: кадр знову тане, а фаза довшає на стільки ж */
  private rollBack(part: number) {
    const now = this.ctx.now();
    const back = Math.min(part * BLURRY_TIMING.show, now - this.t0);
    this.t0 += back;
    this.enter("show", this.t0 + BLURRY_TIMING.show + BLURRY_TIMING.clear - now, () => this.close());
  }

  private fog(id: string) {
    const st = this.answers.get(id)?.state;
    if (this.closed || this.fogBy || !this.fogs.has(id) || !(st === "right" || st === "wrong") || this.progress() > 0.92) return;
    this.fogs.delete(id);
    this.fogBy = id;
    this.stats.get(id)!.fogged++;
    this.rollBack(BLURRY.fogBack);
  }

  private peek(id: string) {
    const left = this.peeks.get(id) ?? 0;
    if (this.closed || !left || !this.canPlay(id) || this.answers.has(id) || (this.peekUntil.get(id) ?? 0) > this.ctx.now()) return;
    this.peeks.set(id, left - 1);
    this.peekUntil.set(id, this.ctx.now() + BLURRY_TIMING.peek);
    this.sendPrivate(id);
  }

  private finish() {
    this.clearFrame();
    const add = (f: (s: Stats) => number, id: string, emoji: string, title: string, text: (n: number, s: Stats) => string, min = 1) => {
      let best: [string, number] | null = null;
      for (const [pid, s] of this.stats) if (f(s) >= min && (!best || f(s) > best[1])) best = [pid, f(s)];
      if (best) this.awards.push({ id, emoji, title, playerId: best[0], text: text(best[1], this.stats.get(best[0])!) });
    };
    add((s) => s.firsts, "eagle", "🦅", "Орлине око", (n) => `першість у кадрах: ${n}`);
    add((s) => s.early, "xray", "🩻", "Рентген", (n) => `вгадано майже наосліп: ${n}`);
    add((s) => s.right, "steady", "👓", "Окуляри не потрібні", (n) => `упізнано кадрів: ${n}`, 3);
    add((s) => (s.lastWrong ? s.wrong : 0), "dream", "🌀", "Бачить своє", (n, s) => `промахів: ${n}, серед них «${s.lastWrong}»`);
    add((s) => s.fogged, "fog", "💨", "Повелитель туману", () => "щоб решта теж помучилась");
    this.enter("final", null);
  }

  // ---------- Боти ----------

  private planBot(id: string) {
    const rnd = () => this.ctx.random();
    if (rnd() < 0.1) return;
    const p = Math.max(0.16, Math.min(1.02, 0.6 + (rnd() + rnd() + rnd() - 1.5) * 0.42));
    this.after(p * BLURRY_TIMING.show, () => {
      if (this.phase !== "show") return;
      this.know(id);
      const a = this.answers.get(id);
      if (!a) return;
      const sure = rnd() < 0.3 + 0.62 * a.p;
      const s = this.shot!;
      const others = blurryItems().filter((x) => x.kind === s.kind && x.id !== s.id);
      const miss = a.options ? a.options.filter((o) => o !== s.answer) : others.length ? others.map((x) => x.answer) : ["щось пухнасте", "капець", "табуретка"];
      const text = sure ? s.answer : miss[Math.floor(rnd() * miss.length)];
      this.after((a.options ? 0.25 + rnd() * 0.4 : 0.2 + rnd() * 0.35) * (a.until - this.ctx.now()), () => {
        this.settle(id, a.options ? text : text.replace(/[«»]/g, "").toLocaleLowerCase("uk"));
        if (rnd() < 0.12) this.after(BLURRY_TIMING.show * 0.05, () => this.fog(id));
      });
    });
  }

  // ---------- Дії гравців ----------

  onAction(id: string, raw: unknown) {
    if (!raw || typeof raw !== "object" || !this.members.includes(id)) return;
    const a = raw as { t?: unknown; text?: unknown; id?: unknown; img?: unknown; w?: unknown; h?: unknown };
    if (this.phase === "collect") {
      if (a.t === "photo") this.addPhoto(id, a);
      else if (a.t === "ready") {
        if (!this.ready.delete(id)) this.ready.add(id);
        this.publish();
        this.checkReady();
      }
    } else if (this.phase === "show") {
      if (a.t === "know") this.know(id);
      else if (a.t === "peek") this.peek(id);
      else if (a.t === "fog") this.fog(id);
      else if (a.t === "answer" && typeof a.text === "string") {
        const text = cleanText(a.text, BLURRY.answerMax + 40);
        const mine = this.answers.get(id);
        if (!text || (mine?.options && !mine.options.includes(text))) return;
        this.settle(id, text);
      }
    } else if (this.phase === "reveal" && a.t === "count") this.count(id, a.id);
  }

  private addPhoto(id: string, a: { img?: unknown; text?: unknown; w?: unknown; h?: unknown }) {
    const n = this.uploadCount.get(id) ?? 0;
    const text = cleanText(typeof a.text === "string" ? a.text : "", BLURRY.answerMax);
    const side = (v: unknown) => (typeof v === "number" && v >= 40 && v <= 4000 ? Math.round(v) : 0);
    const [w, h] = [side(a.w), side(a.h)];
    if (!text || !w || !h || n >= BLURRY.photosEach || typeof a.img !== "string" || a.img.length > WHERE.photoBytes * 1.4) return;
    const bytes = stripJpeg(Buffer.from(a.img, "base64"));
    if (!bytes) return;
    this.uploadCount.set(id, n + 1);
    // Можна дати кілька назв через кому або скісну: «пательня, сковорідка»
    const [answer, ...accept] = text.split(/[,/;]/).map((t) => t.trim()).filter(Boolean);
    if (!answer) return void this.uploadCount.set(id, n);
    const who = this.ctx.players().find((p) => p.id === id)?.name;
    this.uploads.push({ id: `up-${randomBytes(4).toString("hex")}`, kind: "photo", answer, accept, wrong: [], w, h, credit: who ? `Фото: ${who}` : "", note: "", author: id, src: () => this.show({ bytes }) });
    if (n + 1 >= BLURRY.photosEach) this.ready.add(id);
    this.publish();
    this.checkReady();
  }

  private checkReady() {
    if (this.phase !== "collect" || !this.timer) return;
    const people = this.ctx.players().filter((p) => p.connected && !p.bot && this.members.includes(p.id));
    if (people.length && people.every((p) => this.ready.has(p.id)) && this.timer.endsAt - this.ctx.now() > BLURRY_TIMING.allDone) this.enter("collect", BLURRY_TIMING.allDone, () => this.planPhotos());
  }

  onConnectionChange(id: string) {
    this.checkDone();
    this.checkReady();
    this.sendPrivate(id);
  }

  /** Западліст дихає на екран: кадр знову тане */
  albatross(): AlbPlan | null {
    if (this.phase !== "show" || this.closed || this.progress() < 0.25 || this.progress() > 0.8 || !albHasTime(this.ctx, this.timer, 5000)) return null;
    const round = this.round;
    this.ctx.schedule(ALB_CONTACT_MS, () => {
      if (this.phase === "show" && this.round === round && !this.closed) this.rollBack(0.16);
    });
    return { kind: "peck", phone: null, el: "blurry-frame", pecks: 2, say: "Западліст протирає екран. Дзьобом. Стало гірше." };
  }

  // ---------- Службове ----------

  private enter(phase: BlurryPhase, ms: number | null, then?: () => void) {
    this.cancelTimer?.();
    this.cancelTimer = null;
    this.phase = phase;
    this.timer = ms === null ? null : { endsAt: this.ctx.now() + ms, duration: ms };
    if (ms !== null && then) this.cancelTimer = this.ctx.schedule(ms, then);
    this.publish();
    for (const id of this.members) this.sendPrivate(id);
  }

  private publish() {
    const on = this.phase === "card" || this.phase === "show" || this.phase === "reveal";
    this.ctx.setPublic({
      phase: this.phase,
      mode: this.mode,
      serverNow: this.ctx.now(),
      timer: this.timer,
      round: this.round,
      total: this.shots.length,
      kind: on ? this.shot!.kind : null,
      effect: on ? this.frame!.effect : null,
      twist: on ? this.twist : null,
      final: on && this.last,
      frame: on ? this.frame : null,
      t0: this.t0,
      dur: BLURRY_TIMING.show,
      hint: this.phase === "show" ? this.hint : null,
      fog: this.phase === "show" ? this.fogBy : null,
      answers: this.phase === "show" ? [...this.answers].map(([id, a]) => ({ id, p: a.p, state: a.state })) : [],
      reveal: this.phase === "reveal" ? this.reveal : null,
      photos: Object.fromEntries(this.uploadCount),
      ready: [...this.ready],
      awards: this.awards,
    });
  }

  private sendPrivate(id: string) {
    if (!this.members.includes(id)) return;
    const a = this.answers.get(id);
    this.ctx.setPrivate(id, {
      round: this.round,
      role: this.shot?.author === id ? "author" : "player",
      state: a?.state ?? null,
      options: a?.state === "typing" ? a.options : null,
      until: a?.until ?? 0,
      stake: a ? blurryPoints(a.p, this.double) : 0,
      text: a?.text ?? "",
      peeks: this.peeks.get(id) ?? 0,
      peekUntil: this.peekUntil.get(id) ?? 0,
      fog: this.fogs.has(id),
      votes: this.phase === "reveal" ? [...this.answers].filter(([, x]) => x.yes.has(id)).map(([k]) => k) : [],
      gained: this.gained.get(id) ?? 0,
    });
  }
}

export const blurryGame: GameDefinition = {
  info: getGame("blurry")!,
  create: (ctx) => new BlurryGame(ctx),
  library: () => blurryItems().map((x) => `blurry:${x.id}`),
};
