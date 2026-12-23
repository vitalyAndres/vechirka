import {
  NOISE_FX,
  NOISE_MAX_MS,
  NOISE_POINTS,
  NOISE_THAT,
  getGame,
  type AlbPlan,
  type NoiseAction,
  type NoiseAward,
  type NoiseFx,
  type NoiseKind,
  type NoisePhase,
  type NoisePlay,
  type NoisePrivate,
  type NoisePublic,
  type NoiseRec,
  type RevClip,
  type RevDevice,
} from "@vechirka/shared";
import type { GameContext, GameDefinition, GameInstance } from "../types.ts";
import { albOptionSteal } from "../albatross.ts";
import { RATE, clean, type Pcm } from "../reverse/dsp.ts";
import { closeDoor, closeStudio, dropClip, openDoor, openStudio, putClip } from "../reverse/tapes.ts";
import { staleness } from "../seen.ts";
import { shuffle } from "../util.ts";
import { NOISE_DUET, NOISE_SOLO, THAT_DUET, THAT_SOLO, type NoiseItem } from "./content.ts";
import { applyFx, grunt, mix } from "./fx.ts";

const SPEED = Number(process.env.GAME_SPEED) || 1;
const t = (ms: number) => Math.round(ms / SPEED);

export const NOISE_TIMING = {
  intro: t(12_000),
  roundIntro: t(6500),
  pick: t(18_000),
  rec: t(30_000),
  /** Запис готовий: ефект, переписати чи пустити */
  keep: t(14_000),
  upload: 7000,
  /** Скільки думати після того, як запис прозвучав двічі */
  think: t(12_000),
  live: t(18_000),
  reveal: t(9500),
  best: t(5000),
  gap: 700,
  grace: t(800),
};

/** Раунди за режимом; повна гра в малій компанії довша на одне коло */
export function noisePlan(mode: string | undefined, n: number): NoiseKind[] {
  if (mode === "quick") return ["solo"];
  if (mode === "duets") return ["duet", "duet"];
  return n <= 5 ? ["solo", "duet", "solo"] : ["solo", "duet"];
}

/** Як часто серед двох карток трапляється «те саме», і скільки разів за гру воно може бути правдою */
const THAT_CHANCE = 0.22;
const THAT_MAX = 2;

interface Stats {
  heard: number;
  hits: number;
  filth: number;
  fooled: number;
  right: number;
}

export class NoiseGame implements GameInstance {
  private phase: NoisePhase = "intro";
  private round = 0;
  private plan: NoiseKind[];
  private kind: NoiseKind = "solo";
  private casts: string[][] = [];
  private turn = 0;
  private timer: NoisePublic["timer"] = null;
  private pending = new Set<() => void>();
  private finishing = false;
  private over = false;

  private studio: string;
  private tv: NoisePublic["tv"] = "unknown";
  private phones = new Set<string>();
  private want = new Map<string, RevDevice>();

  private cards: NoiseItem[] = [];
  private secret: NoiseItem | null = null;
  private thats = 0;
  private met = new Set<string>();
  private fx: NoiseFx = "none";
  private rec: NoiseRec | null = null;
  private recStop: (() => void) | null = null;
  private fresh: Pcm | null = null;
  private clip: RevClip | null = null;
  private play: NoisePlay | null = null;
  private playId = 0;
  private urls: string[] = [];

  private options: string[] = [];
  private answers = new Map<string, { i: number; worth: number }>();
  private reveal: NoisePublic["reveal"] = null;
  private asked = 0;
  private filthy = 0;
  private stats = new Map<string, Stats>();
  private top: { cast: string[]; text: string; fooled: number; clip: RevClip } | null = null;
  private awards: NoiseAward[] = [];

  constructor(private ctx: GameContext<NoisePublic, NoisePrivate>) {
    this.plan = noisePlan(ctx.mode, ctx.players().length);
    this.studio = openStudio((ok) => this.onTv(ok));
  }

  start() {
    this.enter("intro", NOISE_TIMING.intro, () => this.startRound());
  }

  dispose() {
    this.over = true;
    this.clearTimers();
    if (this.rec) closeDoor(this.rec.key);
    closeStudio(this.studio);
    this.urls.forEach(dropClip);
    this.urls = [];
  }

  // ---------- Дрібні помічники ----------

  private clearTimers() {
    for (const stop of this.pending) stop();
    this.pending.clear();
    this.recStop = null;
  }

  private later(ms: number, fn: () => void) {
    const stop = this.ctx.schedule(ms, () => {
      this.pending.delete(stop);
      fn();
    });
    this.pending.add(stop);
    return () => {
      stop();
      this.pending.delete(stop);
    };
  }

  private enter(phase: NoisePhase, ms: number | null, next?: () => void) {
    this.clearTimers();
    this.finishing = false;
    this.phase = phase;
    this.timer = ms === null ? null : { endsAt: this.ctx.now() + ms, duration: ms };
    if (ms !== null && next) this.later(ms, next);
    this.publish();
  }

  private player(id: string | undefined) {
    return this.ctx.players().find((p) => p.id === id);
  }
  private here() {
    return this.ctx.players().filter((p) => p.connected || p.bot);
  }
  private get cast() {
    return this.casts[this.turn] ?? [];
  }
  private get mult() {
    return this.plan.length > 1 && this.round === this.plan.length ? 2 : 1;
  }
  private statsOf(id: string) {
    let s = this.stats.get(id);
    if (!s) this.stats.set(id, (s = { heard: 0, hits: 0, filth: 0, fooled: 0, right: 0 }));
    return s;
  }
  private emit(clip: RevClip) {
    this.play = { id: ++this.playId, clip, rate: 1 };
    this.publish();
  }

  // ---------- Мікрофони ----------

  private deviceOf(id: string): RevDevice | null {
    const phone = this.phones.has(id);
    if (this.want.get(id) === "tv" && this.tv === "ok") return "tv";
    if (phone) return "phone";
    return this.tv === "ok" ? "tv" : null;
  }

  private onTv(ok: boolean) {
    if (this.over) return;
    this.tv = ok ? "ok" : "no";
    this.recheck();
    this.publish();
  }

  /** Мікрофон з'явився або зник: виступ іде далі з тим, що є */
  private recheck() {
    const r = this.rec;
    if (!r || r.state === "done") return;
    const device = this.deviceOf(r.by) ?? "live";
    if (device === r.device) return;
    if (r.state !== "ready") this.recFail("lost");
    r.device = device;
  }

  // ---------- Раунд ----------

  private startRound() {
    this.round++;
    this.kind = this.plan[this.round - 1];
    this.casts = this.kind === "solo" ? shuffle(this.here(), this.ctx.random).map((p) => [p.id]) : this.makePairs();
    this.turn = -1;
    this.reveal = null;
    this.play = null;
    this.enter("roundIntro", NOISE_TIMING.roundIntro, () => this.nextTurn());
  }

  /** Пари без повторів, поки можна; зайвий виходить із тим, хто вже виступив */
  private makePairs(): string[][] {
    const all = shuffle(this.here(), this.ctx.random).map((p) => p.id);
    const line = [...all];
    const key = (a: string, b: string) => [a, b].sort().join("|");
    const out: string[][] = [];
    while (line.length) {
      const a = line.shift()!;
      const pool = line.length ? line : all.filter((x) => x !== a);
      if (!pool.length) break;
      const b = pool.find((x) => !this.met.has(key(a, x))) ?? pool[0];
      if (line.length) line.splice(line.indexOf(b), 1);
      this.met.add(key(a, b));
      out.push([a, b]);
    }
    return out;
  }

  private nextTurn(): void {
    this.closeRec();
    this.play = null;
    this.clip = null;
    this.secret = null;
    this.reveal = null;
    this.options = [];
    this.answers.clear();
    this.fx = "none";
    this.turn++;
    if (this.turn >= this.casts.length) return this.round < this.plan.length ? this.startRound() : this.toBest();
    const on = this.cast.filter((id) => this.here().some((p) => p.id === id));
    if (!on.length || this.here().length - on.length < 1) return this.nextTurn();
    // Кнопку тримає людина, і бажано та, що має мікрофон
    const rank = (id: string) => (this.player(id)?.bot ? 0 : this.deviceOf(id) ? 2 : 1);
    this.casts[this.turn] = [...on].sort((a, b) => rank(b) - rank(a));
    this.cards = this.deal();
    this.enter("pick", NOISE_TIMING.pick, () => this.chose(0));
    if (this.player(this.cast[0])?.bot) this.later(t(1500 + this.ctx.random() * 1500), () => this.chose(Math.floor(this.ctx.random() * 2)));
  }

  /** Дві картки з різних груп; інколи одна з них — «те саме» */
  private deal(): NoiseItem[] {
    // Удвох біля дверей лишився один — то вже не сцена
    const duo = this.cast.length > 1;
    const pool = duo ? NOISE_DUET : NOISE_SOLO;
    const old = staleness(this.ctx.usedContent, pool);
    const line = shuffle(pool, this.ctx.random).sort((a, b) => old(a) - old(b));
    const first = line[0];
    const second = line.find((c) => c.group !== first.group && old(c) <= old(line[1]) + 0.5) ?? line[1];
    const out = [first, second];
    if (this.thats < THAT_MAX && this.ctx.random() < THAT_CHANCE) out[Math.floor(this.ctx.random() * 2)] = duo ? THAT_DUET : THAT_SOLO;
    return out;
  }

  private chose(i: number) {
    if (this.phase !== "pick" || !this.cards[i]) return;
    const s = (this.secret = this.cards[i]);
    if (s.text === NOISE_THAT) this.thats++;
    else this.ctx.usedContent.add(s.id);
    this.startRec();
  }

  // ---------- Виступ ----------

  private startRec() {
    const by = this.cast[0];
    this.rec = { key: openDoor((x) => this.onSound(x)), by, device: this.deviceOf(by) ?? "live", state: "ready", redo: 1, error: null, clip: null };
    this.enter("rec", NOISE_TIMING.rec, () => this.recTimeout());
    if (this.player(by)?.bot) {
      const x = this.cast.length > 1 ? mix(grunt(this.ctx.random), grunt(this.ctx.random)) : grunt(this.ctx.random);
      this.later(t(1500 + this.ctx.random() * 1000), () => {
        if (this.rec?.state !== "ready") return;
        this.recOn();
        this.later((x.length / RATE) * 1000, () => this.onSound(x));
      });
    }
  }

  private recTimeout() {
    const r = this.rec;
    if (r?.state === "on") this.recOff();
    // Плівка ще в дорозі
    if (this.rec?.state === "busy") return void this.later(NOISE_TIMING.upload, () => this.phase === "rec" && this.nextTurn());
    // У живому виступі recOff уже перейшов до вгадування
    if (this.phase === "rec" && this.rec?.state === "ready") this.nextTurn();
  }

  private closeRec() {
    this.recStop?.();
    this.recStop = null;
    if (this.rec) closeDoor(this.rec.key);
    this.rec = null;
    this.fresh = null;
  }

  private recOn() {
    const r = this.rec!;
    r.state = "on";
    r.error = null;
    this.recStop = this.later(NOISE_MAX_MS, () => this.recOff());
    this.publish();
  }

  private recOff() {
    const r = this.rec;
    if (r?.state !== "on") return;
    this.recStop?.();
    // Записувати нічим: зала вже все почула вухами
    if (r.device === "live") return this.toGuess();
    r.state = "busy";
    this.recStop = this.later(NOISE_TIMING.upload, () => this.recFail("lost"));
    this.publish();
  }

  private recFail(error: "quiet" | "lost") {
    const r = this.rec;
    if (!r) return;
    this.recStop?.();
    closeDoor(r.key);
    r.key = openDoor((x) => this.onSound(x));
    r.state = "ready";
    r.error = error;
    this.publish();
  }

  private onSound(x: Pcm) {
    const r = this.rec;
    if (this.over || !r || (r.state !== "on" && r.state !== "busy")) return;
    const bot = !!this.player(r.by)?.bot;
    let y = bot ? x : clean(x);
    if (!y) return this.recFail("quiet");
    // Напарник-бот підвиває під запис
    if (!bot && this.player(this.cast[1])?.bot) y = mix(y, grunt(this.ctx.random, Math.min(5, Math.max(1.5, y.length / RATE))));
    this.fresh = y;
    if (bot) this.fx = (Object.keys(NOISE_FX) as NoiseFx[])[Math.floor(this.ctx.random() * 5)];
    r.state = "done";
    r.clip = this.save(y);
    const ms = bot ? t(900) : NOISE_TIMING.keep;
    this.clearTimers();
    this.timer = { endsAt: this.ctx.now() + ms, duration: ms };
    this.later(ms, () => this.toGuess());
    this.publish();
  }

  private save(x: Pcm) {
    const c = putClip(x);
    this.urls.push(c.url);
    return c;
  }

  // ---------- Вгадуємо ----------

  private toGuess() {
    const s = this.secret!;
    this.clip = this.fresh ? (this.fx === "none" ? this.rec!.clip : this.save(applyFx(this.fresh, this.fx))) : null;
    this.closeRec();
    this.options = this.makeOptions(s);
    const c = this.clip;
    const ms = c ? NOISE_TIMING.gap * 2 + c.ms * 2 + NOISE_TIMING.think : NOISE_TIMING.live;
    this.enter("guess", ms, () => this.toReveal());
    if (c) {
      this.later(NOISE_TIMING.gap, () => this.emit(c));
      this.later(NOISE_TIMING.gap * 2 + c.ms, () => this.emit(c));
    }
    this.checkDone();
  }

  /** Правда, двоє схожих на слух, двоє інших і «те саме» останнім */
  private makeOptions(s: NoiseItem): string[] {
    const pool = shuffle(s.roles ? NOISE_DUET : NOISE_SOLO, this.ctx.random).filter((x) => x.id !== s.id);
    const near = pool.filter((x) => x.group === s.group).slice(0, 2);
    const far = pool.filter((x) => x.group !== s.group).slice(0, 5 - near.length);
    const real = s.text === NOISE_THAT ? [] : [s];
    return [...shuffle([...real, ...near, ...far].slice(0, 5), this.ctx.random).map((x) => x.text), NOISE_THAT];
  }

  private worth() {
    if (!this.timer) return NOISE_POINTS.slow;
    const left = Math.max(0, Math.min(1, (this.timer.endsAt - this.ctx.now()) / this.timer.duration));
    return Math.round((NOISE_POINTS.slow + (NOISE_POINTS.fast - NOISE_POINTS.slow) * left) / 10) * 10;
  }

  private guessers() {
    return this.ctx
      .players()
      .map((p) => p.id)
      .filter((id) => !this.cast.includes(id));
  }

  private toReveal() {
    const right = this.options.indexOf(this.secret!.text);
    const that = this.options.length - 1;
    const guesses: Record<string, number> = {};
    const gained: Record<string, number> = {};
    const give = (id: string, pts: number) => {
      if (!pts) return;
      gained[id] = (gained[id] ?? 0) + pts * this.mult;
    };
    let fooled = 0;
    let hits = 0;
    for (const [id, a] of this.answers) {
      guesses[id] = a.i;
      this.asked++;
      const st = this.statsOf(id);
      if (a.i === that) {
        this.filthy++;
        st.filth++;
      }
      if (a.i === right) {
        hits++;
        st.right++;
        give(id, a.worth);
      } else if (a.i === that) fooled++;
    }
    for (const id of this.cast) {
      give(id, hits * NOISE_POINTS.hit + fooled * NOISE_POINTS.that);
      const st = this.statsOf(id);
      st.heard++;
      st.hits += hits;
      st.fooled += fooled;
    }
    for (const [id, pts] of Object.entries(gained)) this.ctx.addScore(id, pts);
    // Найпідозріліший запис вечора почуємо ще раз
    if (this.clip && (!this.top || fooled > this.top.fooled)) this.top = { cast: [...this.cast], text: this.secret!.text, fooled, clip: this.clip };
    this.play = null;
    this.reveal = { right, that, guesses, gained, fx: this.clip ? this.fx : "none" };
    this.enter("reveal", NOISE_TIMING.reveal, () => this.nextTurn());
  }

  // ---------- Фінал ----------

  private toBest() {
    this.turn = Math.max(0, this.casts.length - 1);
    const top = this.top;
    if (!top?.fooled) return this.toFinal();
    this.enter("best", NOISE_TIMING.best + top.clip.ms + NOISE_TIMING.gap, () => this.toFinal());
    this.later(NOISE_TIMING.best * 0.6, () => this.emit(top.clip));
  }

  private toFinal() {
    this.play = null;
    const add = (id: string, emoji: string, title: string, key: keyof Stats, text: (n: number) => string) => {
      const best = this.ctx
        .players()
        .map((p) => ({ id: p.id, n: this.stats.get(p.id)?.[key] ?? 0 }))
        .sort((x, y) => y.n - x.n)[0];
      if (best?.n) this.awards.push({ id, emoji, title, playerId: best.id, text: text(best.n) });
    };
    this.awards = [];
    add("right", "👂", "Вухо під дверима", "right", (n) => `правильних відповідей: ${n}`);
    add("fooled", "🔞", "Голос із-за стінки", "fooled", (n) => `подумали про те саме: ${n}`);
    add("filth", "🧠", "Брудна фантазія", "filth", (n) => `«те саме» в думках: ${n}`);
    add("hits", "🎭", "Заслужений стогін", "hits", (n) => `звук упізнали: ${n}`);
    this.enter("final", null);
  }

  // ---------- Дії ----------

  onAction(id: string, raw: unknown) {
    const a = raw as NoiseAction;
    if (!a || typeof a !== "object" || !this.player(id)) return;
    const r = this.rec;
    const mine = !!r && r.by === id;
    switch (a.type) {
      case "mic":
        if (a.ok === true) this.phones.add(id);
        else this.phones.delete(id);
        this.recheck();
        return this.publish();
      case "device":
        if (a.device !== "tv" && a.device !== "phone") return;
        this.want.set(id, a.device);
        if (r?.state === "ready") this.recheck();
        return this.publish();
      case "card":
        if (this.phase === "pick" && id === this.cast[0]) this.chose(Number(a.i));
        return;
      case "rec":
        if (!mine) return;
        if (a.on === true && r.state === "ready") this.recOn();
        else if (a.on === false) this.recOff();
        return;
      case "redo":
        if (!mine || r.state !== "done" || r.redo < 1) return;
        r.redo--;
        r.clip = null;
        this.fresh = null;
        closeDoor(r.key);
        r.key = openDoor((x) => this.onSound(x));
        r.state = "ready";
        r.device = this.deviceOf(id) ?? "live";
        return this.enter("rec", NOISE_TIMING.rec, () => this.recTimeout());
      case "fx":
        if (!mine || r.state !== "done" || !Object.hasOwn(NOISE_FX, String(a.fx))) return;
        this.fx = a.fx;
        return this.publish();
      case "send":
        if (mine && r.state === "done") this.toGuess();
        return;
      case "pass":
        if (mine && r.state === "ready") this.nextTurn();
        return;
      case "level":
        if (mine && r.state === "on" && typeof a.v === "number" && Number.isFinite(a.v)) this.ctx.stream({ level: Math.max(0, Math.min(1, a.v)) });
        return;
      case "answer": {
        const i = Number(a.i);
        if (this.phase !== "guess" || this.answers.has(id) || !this.options[i] || !this.guessers().includes(id)) return;
        this.answers.set(id, { i, worth: this.worth() });
        this.publish();
        return this.checkDone();
      }
    }
  }

  onConnectionChange() {
    if (this.over) return;
    const gone = (id: string) => !this.here().some((p) => p.id === id);
    if ((this.phase === "pick" || (this.phase === "rec" && this.rec?.state !== "done")) && gone(this.cast[0])) {
      // Напарник лишився — починає хід заново
      if (this.cast.length > 1 && !gone(this.cast[1])) this.turn--;
      return this.nextTurn();
    }
    this.publish();
    this.checkDone();
  }

  private checkDone() {
    if (this.phase !== "guess" || this.finishing || !this.timer) return;
    const on = this.guessers().filter((id) => this.player(id)?.connected);
    if (!on.length || !on.every((id) => this.answers.has(id))) return;
    this.finishing = true;
    const left = Math.max(0, Math.min(NOISE_TIMING.grace, this.timer.endsAt - this.ctx.now()));
    this.later(left, () => this.phase === "guess" && this.toReveal());
  }

  laughable() {
    const live = this.phase === "rec" && !!this.rec && this.rec.state !== "ready";
    if (!live && this.phase !== "guess") return null;
    return { key: `noise-${this.round}-${this.turn}`, authors: this.cast };
  }

  /** Ховає варіант відповіді (кнопка з data-alb="opt-…") */
  albatross(): AlbPlan | null {
    if (this.phase !== "guess" || this.finishing) return null;
    return albOptionSteal(
      this.ctx,
      this.timer,
      (id) => this.guessers().includes(id) && !this.answers.has(id),
      () => this.options,
    );
  }

  // ---------- Стан ----------

  private publish() {
    const guess = this.phase === "guess";
    const top = this.phase === "best" ? this.top : null;
    this.ctx.setPublic({
      phase: this.phase,
      kind: this.kind,
      round: this.round,
      totalRounds: this.plan.length,
      multiplier: this.mult,
      timer: this.timer,
      serverNow: this.ctx.now(),
      studio: this.studio,
      tv: this.tv,
      phones: [...this.phones],
      cast: this.cast,
      turn: Math.max(0, this.turn),
      turns: this.casts.length,
      rec: this.rec,
      play: this.play,
      options: this.options,
      worth: this.worth(),
      actors: guess ? this.guessers() : [],
      done: guess ? [...this.answers.keys()] : [],
      filth: this.asked ? Math.round((this.filthy / this.asked) * 100) : null,
      reveal: this.phase === "reveal" ? this.reveal : null,
      best: top && { cast: top.cast, text: top.text, fooled: top.fooled },
      awards: this.awards,
    });
    const show = (c: NoiseItem) => ({ id: c.id, text: c.text, tip: c.tip, ...(c.roles ? { roles: c.roles } : {}) });
    for (const { id } of this.ctx.players()) {
      const at = this.cast.indexOf(id);
      const s = at >= 0 && this.secret ? this.secret : null;
      this.ctx.setPrivate(id, {
        cards: this.phase === "pick" && at === 0 ? this.cards.map(show) : [],
        secret: s && show(s),
        role: s?.roles && this.cast.length > 1 ? s.roles[at] : null,
        fx: this.fx,
        answer: this.answers.get(id)?.i ?? null,
        device: this.deviceOf(id),
      });
    }
  }
}

export const noiseGame: GameDefinition = {
  info: getGame("noise")!,
  create: (ctx) => new NoiseGame(ctx),
};
