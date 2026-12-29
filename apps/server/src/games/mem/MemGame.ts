import {
  getGame,
  MEM,
  MEM_GRADES,
  MEM_LEN,
  MEM_POINTS,
  MEM_TEMPLATES,
  memTemplate,
  WHERE,
  type AlbPlan,
  type MemAward,
  type MemKind,
  type MemPhase,
  type MemPrivate,
  type MemPublic,
  type MemView,
} from "@vechirka/shared";
import type { GameContext, GameDefinition, GameInstance } from "../types.ts";
import { albWordSteal } from "../albatross.ts";
import { unseen } from "../seen.ts";
import { cleanText, normalizeAnswer, shuffle, withAdult } from "../util.ts";
import { hidePhoto, showPhoto, stripJpeg } from "../where/photos.ts";
import { usesWord } from "../manual/ManualGame.ts";
import { MEM_BOT, MEM_BOT_ADULT, MEM_BOT_ING, MEM_INGREDIENTS, MEM_INGREDIENTS_ADULT } from "./content.ts";

/** Тривалості, мс */
export const MEM_TIMING = {
  intro: 19_000,
  snap: 90_000,
  own: 80_000,
  same: 70_000,
  strong: 90_000,
  /** Усі закоркували — ще мить і до зали */
  corked: 1500,
  /** Дегустація: база й за кожну літеру мему */
  taste: 17_000,
  letter: 75,
  /** Раніше не закриваємо: мем треба встигнути прочитати */
  least: 3000,
  voted: 700,
  pour: 6500,
  round: 11_000,
  cellar: 16_000,
  bot: 2000,
};
const speed = Number(process.env.GAME_SPEED) || 1;
if (speed !== 1) for (const k of Object.keys(MEM_TIMING) as (keyof typeof MEM_TIMING)[]) MEM_TIMING[k] /= speed;

interface Pot {
  tpl: string;
  url: string | null;
  texts: string[];
  swaps: number;
  ready: boolean;
}
interface Photo {
  by: string;
  url: string;
  used: boolean;
}
interface Taster {
  sum: number;
  n: number;
  match: number;
}

const tplKey = (id: string) => `mem:t:${id}`;
const ingKey = (w: string) => `mem:i:${memWord(w)}`;
/** Інгредієнт без основ: «борщ=борщ» → «борщ» */
export const memWord = (raw: string) => raw.split("=")[0];
const five = (n: number) => Math.round(n / 5) * 5;

export function memHas(text: string, raw: string): boolean {
  const [word, stems] = raw.split("=");
  if (!stems) return usesWord(text, word);
  const words = normalizeAnswer(text).split(" ");
  return stems.split(",").some((s) => words.some((w) => w.startsWith(s)));
}

export class MemGame implements GameInstance {
  private phase: MemPhase = "intro";
  private timer: MemPublic["timer"] = null;
  private cancelTimer: (() => void) | null = null;
  private side: (() => void)[] = [];
  private over = false;

  private ids: string[] = [];
  private kinds: MemKind[] = [];
  private round = 0;
  private pots = new Map<string, Pot>();
  private common: MemPublic["common"] = null;
  /** Як у списку, разом з основами */
  private ingredient: string | null = null;
  private photos: Photo[] = [];
  private snapped = new Set<string>();
  private errors = new Map<string, string>();
  private dealt = new Set<string>();
  private botUsed = new Set<string>();

  /** Меми варки в порядку подачі; автор тут завжди відомий */
  private memes: MemView[] = [];
  private at = 0;
  private votes = new Map<string, number>();
  private tasteFrom = 0;
  /** Наскільки мем до смаку ботам */
  private taste = 0.5;
  private results: MemView[] = [];
  private gained: Record<string, number> = {};
  private album: MemView[] = [];
  private awards: MemAward[] = [];
  private tasters = new Map<string, Taster>();
  private dry = new Map<string, number>();
  private spice = new Map<string, number>();
  private no = 0;
  private sent = new Map<string, string>();

  constructor(private ctx: GameContext<MemPublic, MemPrivate>) {}

  private rnd = () => this.ctx.random();
  private one = <T>(list: readonly T[]) => list[Math.floor(this.rnd() * list.length)];
  private get kind() {
    return this.kinds[this.round - 1] ?? "own";
  }
  private get mult() {
    return this.kind === "strong" ? 2 : 1;
  }

  start() {
    this.ids = this.ctx.players().slice(0, MEM.maxPlayers).map((p) => p.id);
    this.kinds = this.ctx.mode === "short" ? ["own", "strong"] : ["own", "same", "strong"];
    this.enter("intro", MEM_TIMING.intro, () => (this.ctx.mode === "photos" ? this.snap() : this.brew()));
  }

  dispose() {
    this.over = true;
    this.cancelTimer?.();
    this.side.forEach((f) => f());
    this.photos.forEach((p) => hidePhoto(p.url));
  }

  // ---------- Свої фото ----------

  private snap() {
    if (this.ids.every((id) => this.auto(id))) return this.brew();
    this.enter("snap", MEM_TIMING.snap, () => this.brew());
  }

  private addPhoto(id: string, img: unknown) {
    const n = this.photos.filter((p) => p.by === id).length;
    if (typeof img !== "string" || n >= MEM.photosEach) return;
    const bytes = img.length > WHERE.photoBytes * 1.4 ? null : stripJpeg(Buffer.from(img, "base64"));
    if (!bytes) {
      this.errors.set(id, "Це фото не відкрилось. Спробуй інше.");
      return this.publish();
    }
    this.errors.delete(id);
    this.photos.push({ by: id, url: showPhoto({ bytes }), used: false });
    if (n + 1 >= MEM.photosEach) this.snapped.add(id);
    this.publish();
    this.maybe();
  }

  // ---------- Варка ----------

  /** Наступний шаблон: спершу чуже фото, далі намальовані, яких ще не було */
  private draw(id: string | null, photo: boolean): { tpl: string; url: string | null } {
    if (photo) {
      const free = shuffle(this.photos.filter((p) => !p.used && p.by !== id), this.rnd);
      if (free.length) {
        // Знімки того, хто дав більше, йдуть першими — інакше в кінці лишаться лише свої
        const left = (by: string) => free.filter((p) => p.by === by).length;
        const pick = free.sort((a, b) => left(b.by) - left(a.by))[0];
        pick.used = true;
        return { tpl: "photo", url: pick.url };
      }
    }
    const busy = new Set([...this.pots.values()].map((p) => p.tpl));
    let pool = MEM_TEMPLATES.filter((t) => !this.dealt.has(t.id));
    if (!pool.length) pool = MEM_TEMPLATES.filter((t) => !busy.has(t.id));
    const t = shuffle(unseen(this.ctx.usedContent, pool, 1, this.rnd, (x) => tplKey(x.id)), this.rnd)[0];
    this.dealt.add(t.id);
    this.ctx.usedContent.add(tplKey(t.id));
    return { tpl: t.id, url: null };
  }

  private brew() {
    this.round++;
    this.pots.clear();
    this.memes = [];
    this.results = [];
    this.gained = {};
    this.at = 0;
    this.common = null;
    this.ingredient = null;
    this.errors.clear();
    const kind = this.kind;
    const photo = this.ctx.mode === "photos";
    if (kind === "same") this.common = this.draw(null, photo);
    if (kind === "strong") {
      const pool = withAdult(MEM_INGREDIENTS, MEM_INGREDIENTS_ADULT, this.ctx.adult, this.rnd, (w) => !this.ctx.usedContent.has(ingKey(w)));
      this.ingredient = shuffle(unseen(this.ctx.usedContent, pool, 1, this.rnd, ingKey), this.rnd)[0];
      this.ctx.usedContent.add(ingKey(this.ingredient));
    }
    // Живим фото дістаються раніше за ботів
    for (const id of shuffle(this.ids, this.rnd).sort((a, b) => Number(this.auto(a)) - Number(this.auto(b)))) {
      const t = this.common ?? this.draw(id, photo);
      this.pots.set(id, { ...t, texts: memTemplate(t.tpl)!.slots.map(() => ""), swaps: kind === "same" ? 0 : MEM.swaps, ready: false });
    }
    this.enter("brew", MEM_TIMING[kind], () => this.open());
    for (const id of this.ids)
      if (this.auto(id))
        this.later(MEM_TIMING.bot * (2 + this.rnd() * 6), () => {
          const pot = this.pots.get(id);
          if (this.phase !== "brew" || !pot || pot.ready || !this.auto(id)) return;
          pot.texts = this.botText(pot);
          pot.ready = true;
          this.publish();
          this.maybe();
        });
  }

  private botText(pot: Pot): string[] {
    const grown = this.ctx.adult ? (MEM_BOT_ADULT[pot.tpl] ?? []) : [];
    const list = [...grown, ...MEM_BOT[pot.tpl]];
    const key = (t: string[]) => `${pot.tpl}:${t.join("|")}`;
    const free = list.filter((t) => !this.botUsed.has(key(t)));
    const mine = free.filter((t) => grown.includes(t));
    let pick = this.one(mine.length && this.rnd() < 0.75 ? mine : free.length ? free : list);
    // Готові жарти скінчилися (спільна картинка, багато ботів) — верх від одного, низ від іншого
    for (let n = 0; n < 20 && this.botUsed.has(key(pick)); n++) pick = pick.map((_, i) => this.one(list)[i]);
    this.botUsed.add(key(pick));
    const texts = [...pick];
    if (this.ingredient && this.rnd() < 0.5) {
      const slots = memTemplate(pot.tpl)!.slots;
      const i = slots.length - 1;
      texts[i] = this.one(MEM_BOT_ING[slots[i].kind]).replace("{w}", memWord(this.ingredient));
    }
    return texts;
  }

  /** Усі живі впорались — таймер не тягнемо */
  private maybe() {
    if (this.phase === "snap") {
      const people = this.ids.filter((id) => !this.auto(id));
      if (people.every((id) => this.snapped.has(id))) this.shorten(MEM_TIMING.corked, () => this.brew());
    } else if (this.phase === "brew") {
      const wait = this.ids.filter((id) => this.online(id) && !this.pots.get(id)!.ready);
      if (!wait.length) this.shorten(MEM_TIMING.corked, () => this.open());
    } else if (this.phase === "taste") {
      const m = this.memes[this.at];
      if (this.ids.every((id) => id === m.author || !this.online(id) || this.votes.has(id)))
        this.shorten(Math.max(MEM_TIMING.voted, this.tasteFrom + this.readMs(m, MEM_TIMING.least) - this.ctx.now()), () => this.pour());
    }
  }

  private open() {
    const list = shuffle(this.ids.filter((id) => this.pots.get(id)!.texts.some(Boolean)), this.rnd);
    for (const id of this.ids) if (!list.includes(id)) this.dry.set(id, (this.dry.get(id) ?? 0) + 1);
    this.memes = list.map((id) => {
      const p = this.pots.get(id)!;
      return { n: ++this.no, tpl: p.tpl, url: p.url, texts: p.texts, author: id, grades: null, avg: 0, points: 0, best: false, used: false };
    });
    this.at = 0;
    if (this.memes.length) this.serve();
    else this.shelf();
  }

  // ---------- Дегустація ----------

  private readMs = (m: MemView, base: number) => base + MEM_TIMING.letter * m.texts.join(" ").length;

  private serve() {
    const m = this.memes[this.at];
    this.votes.clear();
    this.tasteFrom = this.ctx.now();
    this.taste = this.rnd();
    this.enter("taste", this.readMs(m, MEM_TIMING.taste), () => this.pour());
    for (const id of this.ids)
      if (id !== m.author && this.auto(id))
        this.later(this.readMs(m, MEM_TIMING.bot * (1 + this.rnd() * 1.5)), () => {
          if (this.phase === "taste" && !this.votes.has(id) && this.auto(id)) this.grade(id, Math.max(0, Math.min(3, Math.round(0.7 + this.taste * 2 + (this.rnd() - 0.5) * 1.8))));
        });
  }

  private grade(id: string, v: number) {
    if (this.votes.get(id) === v) return;
    this.votes.set(id, v);
    this.publish();
    this.maybe();
  }

  private gain(id: string, n: number) {
    this.gained[id] = (this.gained[id] ?? 0) + n;
  }

  private pour() {
    const m = this.memes[this.at];
    const vs = [...this.votes.values()];
    m.grades = Object.fromEntries(this.votes);
    m.avg = vs.length ? vs.reduce((a, b) => a + b, 0) / vs.length : 0;
    m.points = five((m.avg / 3) * MEM_POINTS.full) * this.mult;
    m.used = !!this.ingredient && memHas(m.texts.join(" "), this.ingredient);
    if (m.used) {
      m.points += MEM_POINTS.ingredient * this.mult;
      this.spice.set(m.author!, (this.spice.get(m.author!) ?? 0) + 1);
    }
    this.gain(m.author!, m.points);
    // Смак більшості: оцінка, яку поставили принаймні двоє й частіше за інші
    const count = MEM_GRADES.map((_, g) => vs.filter((v) => v === g).length);
    const top = Math.max(...count);
    for (const [id, v] of this.votes) {
      const t = this.tasters.get(id) ?? { sum: 0, n: 0, match: 0 };
      t.sum += v;
      t.n++;
      if (top >= 2 && count[v] === top) {
        t.match++;
        this.gain(id, MEM_POINTS.taste);
      }
      this.tasters.set(id, t);
    }
    this.enter("pour", MEM_TIMING.pour, () => {
      if (++this.at < this.memes.length) this.serve();
      else this.shelf();
    });
  }

  // ---------- Підсумки ----------

  private shelf() {
    this.results = [...this.memes].sort((a, b) => b.avg - a.avg || b.points - a.points);
    const top = this.results[0];
    if (top?.avg)
      for (const m of this.results.filter((x) => x.avg === top.avg)) {
        m.best = true;
        m.points += MEM_POINTS.best * this.mult;
        this.gain(m.author!, MEM_POINTS.best * this.mult);
      }
    this.album.push(...this.results);
    for (const [id, n] of Object.entries(this.gained)) this.ctx.addScore(id, n);
    this.enter("round", this.memes.length ? MEM_TIMING.round : MEM_TIMING.pour, () => (this.round < this.kinds.length ? this.brew() : this.cellar()));
  }

  private cellar() {
    this.album.sort((a, b) => b.avg - a.avg || Object.keys(b.grades ?? {}).length - Object.keys(a.grades ?? {}).length || a.n - b.n);
    this.awards = this.makeAwards();
    if (!this.album.length) return this.enter("final", null);
    this.enter("cellar", MEM_TIMING.cellar, () => this.enter("final", null));
  }

  private makeAwards(): MemAward[] {
    const out: MemAward[] = [];
    const num = (n: number) => (Math.round(n * 10) / 10).toString().replace(".", ",");
    const max = (score: (id: string) => number, least: number) => {
      const top = [...this.ids].sort((a, b) => score(b) - score(a))[0];
      return top && score(top) >= least ? top : null;
    };
    const add = (id: string, emoji: string, title: string, playerId: string | null | undefined, text: string) => playerId && out.push({ id, emoji, title, playerId, text });
    const best = this.album[0];
    if (best?.avg) add("star", "🏆", "Мем вечора", best.author, `Середня міцність — ${num(best.avg)} з 3`);
    const mean = (id: string) => {
      const own = this.album.filter((m) => m.author === id);
      return own.length ? own.reduce((s, m) => s + m.avg, 0) / own.length : 0;
    };
    const steady = max(mean, 1);
    add("steady", "🍺", "Стабільне бродіння", steady, `У середньому ${num(steady ? mean(steady) : 0)} за мем`);
    const t = (id: string) => this.tasters.get(id);
    const strict = max((id) => (t(id) && t(id)!.n > 2 ? 3 - t(id)!.sum / t(id)!.n : -1), 1.4);
    if (strict) add("strict", "🧊", "Язик з нержавійки", strict, `Середня оцінка іншим — ${num(t(strict)!.sum / t(strict)!.n)}`);
    const kind = max((id) => (t(id) && t(id)!.n > 2 ? t(id)!.sum / t(id)!.n : -1), 1.8);
    if (kind) add("kind", "💥", "Регоче навіть з етикетки", kind, `Середня оцінка іншим — ${num(t(kind)!.sum / t(kind)!.n)}`);
    const nose = max((id) => t(id)?.match ?? 0, 3);
    if (nose) add("nose", "👅", "Народний смак", nose, `${t(nose)!.match} разів оцінка збіглася з більшістю`);
    const dry = max((id) => this.dry.get(id) ?? 0, 2);
    if (dry) add("dry", "🏜️", "Сухий закон", dry, `Порожніх чанів: ${this.dry.get(dry)}`);
    const cook = max((id) => this.spice.get(id) ?? 0, 1);
    if (cook && this.spice.size === 1) add("cook", "🧪", "За рецептом", cook, "Лише тут знайшли таємний інгредієнт");
    // Одна нагорода на гравця, поки вистачає
    const seen = new Set<string>();
    return [...out.filter((a) => !seen.has(a.playerId) && seen.add(a.playerId)), ...out.filter((a, i) => out.findIndex((b) => b.playerId === a.playerId) !== i)].slice(0, 5);
  }

  // ---------- Дії ----------

  onAction(id: string, action: unknown) {
    if (this.over || !this.ids.includes(id) || typeof action !== "object" || !action) return;
    const a = action as { t?: unknown; [k: string]: unknown };
    if (this.phase === "snap") {
      if (a.t === "photo") this.addPhoto(id, a.img);
      else if (a.t === "enough" && !this.snapped.has(id)) {
        this.snapped.add(id);
        this.publish();
        this.maybe();
      }
      return;
    }
    if (this.phase === "brew") {
      const pot = this.pots.get(id)!;
      if (a.t === "text" && a.n === this.round && typeof a.i === "number" && typeof a.v === "string") {
        const slot = memTemplate(pot.tpl)!.slots[a.i];
        if (!slot) return;
        const v = cleanText(a.v, MEM_LEN[slot.kind]);
        if (pot.texts[a.i] === v) return;
        pot.texts = pot.texts.map((t, i) => (i === a.i ? v : t));
        if (!pot.texts.some(Boolean)) pot.ready = false;
        this.publish();
      } else if (a.t === "swap" && pot.swaps > 0 && !pot.ready) {
        const t = this.draw(id, this.ctx.mode === "photos");
        this.pots.set(id, { ...t, texts: memTemplate(t.tpl)!.slots.map(() => ""), swaps: pot.swaps - 1, ready: false });
        this.publish();
      } else if (a.t === "ready" && typeof a.on === "boolean" && pot.ready !== a.on && (!a.on || pot.texts.some(Boolean))) {
        pot.ready = a.on;
        this.publish();
        this.maybe();
      }
      return;
    }
    if (this.phase === "taste" && a.t === "grade") {
      const m = this.memes[this.at];
      if (a.n === m.n && m.author !== id && typeof a.v === "number" && Number.isInteger(a.v) && a.v >= 0 && a.v < MEM_GRADES.length) this.grade(id, a.v);
    }
  }

  onConnectionChange(id: string) {
    if (this.over || !this.ids.includes(id)) return;
    this.maybe();
    this.publish();
  }

  albatross(): AlbPlan | null {
    return this.phase === "brew" ? albWordSteal(this.ctx, this.timer, (id) => !!this.pots.get(id) && !this.pots.get(id)!.ready && this.pots.get(id)!.texts.some((t) => t.length > 5)) : null;
  }

  // ---------- Службове ----------

  private online(id: string) {
    return this.ctx.players().some((p) => p.id === id && p.connected);
  }
  private auto(id: string) {
    return this.ctx.players().every((p) => p.id !== id || p.bot);
  }
  private timeLeft() {
    return Math.max(0, (this.timer?.endsAt ?? 0) - this.ctx.now());
  }
  private later(ms: number, fn: () => void) {
    this.side.push(this.ctx.schedule(ms, () => !this.over && fn()));
  }
  private shorten(ms: number, then: () => void) {
    if (this.timeLeft() <= ms) return;
    this.cancelTimer?.();
    this.timer = { endsAt: this.ctx.now() + ms, duration: this.timer?.duration ?? ms };
    this.cancelTimer = this.ctx.schedule(ms, then);
    this.publish();
  }

  private enter(phase: MemPhase, ms: number | null, then?: () => void) {
    if (this.over) return;
    this.cancelTimer?.();
    this.cancelTimer = null;
    this.side.forEach((f) => f());
    this.side = [];
    this.phase = phase;
    this.timer = ms === null ? null : { endsAt: this.ctx.now() + ms, duration: ms };
    if (ms !== null && then) this.cancelTimer = this.ctx.schedule(ms, then);
    this.publish();
  }

  private done(): string[] {
    if (this.phase === "snap") return this.ids.filter((id) => this.snapped.has(id) || this.auto(id));
    if (this.phase === "brew") return this.ids.filter((id) => this.pots.get(id)?.ready);
    if (this.phase === "taste") {
      // Автор «оцінює» разом з першим голосом: інакше порожнє місце в ряду його видасть
      const author = this.memes[this.at].author!;
      return this.ids.filter((id) => this.votes.has(id) || (id === author && this.votes.size));
    }
    return [];
  }

  private publish() {
    if (this.over) return;
    const m = this.phase === "taste" || this.phase === "pour" ? this.memes[this.at] : null;
    this.ctx.setPublic({
      phase: this.phase,
      mode: this.ctx.mode ?? "",
      timer: this.timer,
      serverNow: this.ctx.now(),
      order: this.ids,
      round: this.round,
      rounds: this.kinds.length,
      kind: this.kind,
      mult: this.mult,
      ingredient: this.ingredient && memWord(this.ingredient),
      common: this.common,
      done: this.done(),
      brewed: this.phase === "brew" ? Object.fromEntries([...this.pots].map(([id, p]) => [id, p.texts.join("").length])) : {},
      photos: Object.fromEntries(this.ids.map((id) => [id, this.photos.filter((p) => p.by === id).length])),
      meme: m && (this.phase === "taste" ? { ...m, author: null, grades: null } : m),
      at: this.at,
      total: this.memes.length,
      results: this.phase === "round" ? this.results : [],
      gained: this.phase === "round" ? this.gained : {},
      album: this.phase === "cellar" || this.phase === "final" ? this.album : [],
      awards: this.awards,
    });
    for (const id of this.ids) this.sendPrivate(id);
  }

  private sendPrivate(id: string) {
    const p = this.phase === "brew" ? this.pots.get(id) : undefined;
    const view: MemPrivate = {
      tpl: p?.tpl ?? null,
      url: p?.url ?? null,
      texts: p?.texts ?? [],
      swaps: p?.swaps ?? 0,
      ready: p?.ready ?? false,
      mine: (this.phase === "taste" || this.phase === "pour") && this.memes[this.at]?.author === id,
      grade: this.phase === "taste" || this.phase === "pour" ? (this.votes.get(id) ?? null) : null,
      error: this.errors.get(id) ?? null,
    };
    const key = JSON.stringify(view);
    if (this.sent.get(id) === key) return;
    this.sent.set(id, key);
    this.ctx.setPrivate(id, view);
  }
}

export const memGame: GameDefinition = {
  info: getGame("mem")!,
  library: ({ adult }) => [...MEM_TEMPLATES.map((t) => tplKey(t.id)), ...(adult ? [...MEM_INGREDIENTS, ...MEM_INGREDIENTS_ADULT] : MEM_INGREDIENTS).map(ingKey)],
  create: (ctx) => new MemGame(ctx),
};
