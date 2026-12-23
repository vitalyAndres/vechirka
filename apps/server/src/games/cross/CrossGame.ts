import {
  ALB_CONTACT_MS,
  CW,
  CW_PLAN,
  cwBlots,
  cwClean,
  cwSame,
  getGame,
  type AlbPlan,
  type CwAction,
  type CwLine,
  type CwMode,
  type CwPhase,
  type CwPrivate,
  type CwPublic,
  type CwWord,
} from "@vechirka/shared";
import { albHasTime, albPick } from "../albatross.ts";
import { unseen } from "../seen.ts";
import type { GameContext, GameDefinition, GameInstance } from "../types.ts";
import { shuffle } from "../util.ts";
import { crossingsOf, dealWords, makeFakes, makeLayout, swapLetter } from "./layout.ts";
import { CW_GROWN, CW_WORDS, cwKey, type CwEntry } from "./words.ts";

/** Тривалості, мс */
export const CW_TIMING = {
  intro: 14_000,
  role: 7500,
  desk: 28_000,
  proof: 8500,
  vote: 28_000,
  printBase: 3600,
  printWord: 620,
  unmask: 12_000,
  /** Лишився хтось один — довго не чекаємо */
  last: 12_000,
  grace: 900,
  /** Перша підміна літери й пауза між ними */
  smudgeFirst: 18_000,
  smudge: 40_000,
};
const speed = Number(process.env.GAME_SPEED) || 1;
if (speed !== 1) for (const k of Object.keys(CW_TIMING) as (keyof typeof CW_TIMING)[]) CW_TIMING[k] /= speed;
/** Для перевірок: human — диверсантом завжди людина, bot — завжди бот */
const forced = process.env.CROSS_SPY;

export const cwCount = (players: number, mode: CwMode) => (mode === "blitz" ? Math.max(8, Math.min(14, players * 2)) : [10, 10, 10, 10, 12, 13, 14, 15, 16][players] ?? 16);

/** Слово разом із таємним: відповідь і хто що з ним робив */
interface Word extends CwWord {
  entry: CwEntry;
  cross: number[];
  fakes: { text: string; loud: boolean }[];
  /** Що вписала людина, якщо потім літеру підмінили */
  clean: string | null;
}

interface Seat {
  id: string;
  spy: boolean;
  hints: Map<number, Record<number, string>>;
  smudgeAt: number;
  smudged: number;
  done: boolean;
  /** Бали за помилки, надіслані коректорові */
  sharp: number;
  /** undefined — ще не голосує; null — «нікого» */
  vote: string | number | null | undefined;
  stats: { right: number; caught: number; escapes: number; smudges: number; rescued: number; hints: number };
}

export class CrossGame implements GameInstance {
  private mode: CwMode;
  private phase: CwPhase = "intro";
  private timer: CwPublic["timer"] = null;
  private cancel: (() => void) | null = null;
  private extra: (() => void)[] = [];
  private seats = new Map<string, Seat>();
  private order: string[] = [];
  private issue = 0;
  private part: 1 | 2 = 1;
  private words: Word[] = [];
  private cols = 1;
  private rows = 1;
  private wasSpy: string[] = [];
  private queue: number[] = [];
  private proofs: CwPublic["proofs"] = [];
  private lines: CwLine[] = [];
  private result: CwPublic["result"] = null;
  private bird: number | null = null;
  private awards: CwPublic["awards"] = [];

  constructor(private ctx: GameContext<CwPublic, CwPrivate>) {
    this.mode = ctx.mode === "paranoia" || ctx.mode === "blitz" ? ctx.mode : "main";
  }

  start() {
    this.order = shuffle(this.ctx.players(), this.ctx.random).map((p) => p.id);
    for (const id of this.order)
      this.seats.set(id, { id, spy: false, hints: new Map(), smudgeAt: 0, smudged: 0, done: false, sharp: 0, vote: undefined, stats: { right: 0, caught: 0, escapes: 0, smudges: 0, rescued: 0, hints: 0 } });
    this.enter("intro", CW_TIMING.intro, () => this.toRole());
  }

  dispose() {
    this.cancel?.();
    this.cancel = null;
    this.clearExtra();
  }
  private clearExtra() {
    for (const c of this.extra) c();
    this.extra = [];
  }
  private later(ms: number, fn: () => void) {
    this.extra.push(this.ctx.schedule(ms, fn));
  }
  private player(id: string | null) {
    return this.ctx.players().find((p) => p.id === id);
  }
  private active() {
    return this.order.filter((id) => this.player(id)?.connected);
  }
  private bots() {
    return this.order.filter((id) => this.player(id)?.bot);
  }
  private get plan() {
    return CW_PLAN[this.mode];
  }

  private enter(phase: CwPhase, ms: number | null, then?: () => void) {
    this.cancel?.();
    this.cancel = null;
    this.phase = phase;
    this.timer = ms === null ? null : { endsAt: this.ctx.now() + ms, duration: ms };
    if (ms !== null && then) this.cancel = this.ctx.schedule(ms, then);
    this.publish();
  }
  /** Скоротити фазу: таймер на екранах теж зменшиться */
  private hurry(ms: number, then: () => void) {
    if (!this.timer || this.timer.endsAt - this.ctx.now() <= ms) return;
    this.cancel?.();
    this.timer = { endsAt: this.ctx.now() + ms, duration: this.timer.duration };
    this.cancel = this.ctx.schedule(ms, then);
    this.publish();
  }

  // ---------- Новий номер ----------

  /** Скільки диверсантів: у «Параної» цього не знає ніхто */
  private spyCount() {
    if (this.mode !== "paranoia") return 1;
    const r = this.ctx.random();
    if (this.order.length < 5) return r < 0.3 ? 0 : 1;
    return r < 0.25 ? 0 : r < 0.72 ? 1 : 2;
  }

  private pickSpies() {
    let n = this.spyCount();
    const bots = new Set(this.bots());
    const spies: string[] = [];
    while (n-- > 0) {
      const all = this.active().filter((id) => !spies.includes(id));
      let pool = all.filter((id) => !this.wasSpy.includes(id));
      if (!pool.length) pool = all;
      if (forced) pool = all.filter((id) => bots.has(id) === (forced === "bot"));
      // Людям цікавіше: боти стають диверсантами втричі рідше
      const bag = pool.flatMap((id) => (bots.has(id) ? [id] : [id, id, id]));
      const id = albPick(this.ctx, bag);
      if (id) spies.push(id);
    }
    this.wasSpy.push(...spies);
    for (const s of this.seats.values()) s.spy = spies.includes(s.id);
  }

  private setUp() {
    const rnd = () => this.ctx.random();
    const used = this.ctx.usedContent;
    const pool = this.ctx.adult ? [...unseen(used, CW_GROWN, 22, rnd, cwKey).slice(0, 22), ...shuffle(unseen(used, CW_WORDS, 40, rnd, cwKey), rnd).slice(0, 40)] : unseen(used, CW_WORDS, 90, rnd, cwKey);
    const l = makeLayout(pool, cwCount(this.order.length, this.mode), rnd);
    const near = crossingsOf(l.words);
    const deal = dealWords(near, shuffle(this.order, rnd), rnd);
    this.cols = l.cols;
    this.rows = l.rows;
    this.words = l.words.map((p, i) => {
      const cross = near[i].map((q) => q[1]);
      return { n: p.n, dir: p.dir, x: p.x, y: p.y, len: p.e.word.length, owner: deal[i], text: null, by: null, clue: null, lock: false, entry: p.e, cross, fakes: makeFakes(p.e.word, cross, rnd), clean: null };
    });
    for (const w of this.words) used.add(cwKey(w.entry));
  }

  private toRole() {
    this.issue++;
    this.part = 1;
    this.proofs = [];
    this.lines = [];
    this.result = null;
    this.bird = null;
    for (const s of this.seats.values()) Object.assign(s, { hints: new Map(), smudged: 0, done: false, sharp: 0, vote: undefined });
    this.setUp();
    this.pickSpies();
    this.enter("role", CW_TIMING.role, () => this.toWork(1));
  }

  // ---------- Робота ----------

  private toWork(part: 1 | 2) {
    this.clearExtra();
    this.part = part;
    for (const s of this.seats.values()) {
      s.done = false;
      s.smudgeAt = this.ctx.now() + (part === 1 ? CW_TIMING.smudgeFirst : CW_TIMING.smudgeFirst / 2);
    }
    const ms = ((part === 1 ? this.plan.first : this.plan.second) * 1000) / speed;
    if (part === 1) this.freeLost();
    this.enter("work", ms, () => this.afterWork());
    this.botWork(ms);
  }
  private afterWork() {
    this.clearExtra();
    if (this.part === 1 && this.plan.proof && this.words.some((w) => w.text)) this.toDesk();
    else this.toVote();
  }

  /** Слова того, хто вийшов, дописує хто завгодно */
  private freeLost() {
    for (const w of this.words) if (w.owner && !w.text && !this.player(w.owner)?.connected) this.open(w);
  }
  private open(w: Word) {
    w.owner = null;
    w.clue = w.entry.clue;
  }
  private canWrite(id: string, w: Word) {
    if (this.phase !== "work" || w.lock) return false;
    return w.owner ? w.owner === id : !w.text || w.by === id;
  }
  private right(w: Word) {
    return !!w.text && cwSame(w.text, w.entry.word);
  }

  private write(id: string, w: Word, text: string) {
    w.text = text;
    w.by = id;
    w.clean = null;
    this.publish();
  }

  private smudge(s: Seat, w: Word, at: number) {
    if (!w.text || w.lock || w.by === s.id) return;
    let next = swapLetter(w.text, at);
    // Випадково виправити чужу помилку диверсантові не дамо
    if (cwSame(next[at], w.entry.word[at])) next = w.text.slice(0, at) + (w.text[at] === "о" ? "е" : "о") + w.text.slice(at + 1);
    w.clean ??= w.text;
    w.text = next;
    s.smudged++;
    s.stats.smudges++;
    s.smudgeAt = this.ctx.now() + CW_TIMING.smudge;
    this.publish();
  }

  private checkDone(then: () => void) {
    const on = this.active();
    const left = on.filter((id) => !this.seats.get(id)!.done);
    if (!on.length) return;
    if (!left.length) this.hurry(CW_TIMING.grace, then);
    else if (left.length === 1 && on.length > 2) this.hurry(CW_TIMING.last, then);
  }

  // ---------- Летючка й коректор ----------

  private toDesk() {
    this.resetVotes();
    this.enter("desk", CW_TIMING.desk, () => this.toProof());
    for (const id of this.bots()) this.later((4000 + this.ctx.random() * 11_000) / speed, () => this.phase === "desk" && this.botPick(id));
  }
  private resetVotes() {
    for (const s of this.seats.values()) Object.assign(s, { done: false, vote: undefined });
  }

  private toProof() {
    this.clearExtra();
    const count = new Map<number, number>();
    for (const s of this.seats.values()) if (typeof s.vote === "number") count.set(s.vote, (count.get(s.vote) ?? 0) + 1);
    const blots = new Set(cwBlots(this.words).flatMap((q) => q.at.map((a) => a[0])));
    // Ніхто не голосує — коректор сам бере слово з плямою
    this.queue = shuffle(this.words.map((_, i) => i).filter((i) => this.words[i].text), this.ctx.random)
      .sort((a, b) => (count.get(b) ?? 0) - (count.get(a) ?? 0) || Number(blots.has(b)) - Number(blots.has(a)))
      .filter((i, k) => !k || count.has(i))
      .slice(0, this.order.length >= 6 ? 2 : 1);
    this.nextProof();
  }
  private nextProof() {
    const i = this.queue.shift();
    if (i === undefined) {
      // Чого й досі нема, того підказку читають усі
      for (const w of this.words) if (!w.text) this.open(w);
      return this.toWork(2);
    }
    const w = this.words[i];
    const ok = this.right(w);
    this.proofs.push({ i, ok, text: w.text!, by: w.by, smudged: !ok && !!w.clean && cwSame(w.clean, w.entry.word) });
    if (ok) w.lock = true;
    else {
      // Бали — аж після викриття: інакше рахунок підкаже, хто тут чесний
      for (const s of this.seats.values()) if (s.vote === i) s.sharp += CW.proof;
      Object.assign(w, { text: null, by: null, clean: null });
      this.open(w);
    }
    this.enter("proof", CW_TIMING.proof, () => this.nextProof());
  }

  // ---------- Голосування, друк, викриття ----------

  private toVote() {
    this.resetVotes();
    this.enter("vote", CW_TIMING.vote, () => this.toPrint());
    for (const id of this.bots()) this.later((4000 + this.ctx.random() * 12_000) / speed, () => this.phase === "vote" && this.botAccuse(id));
  }

  private toPrint() {
    this.clearExtra();
    this.lines = this.words.map((w, i) => ({ i, ok: this.right(w), text: w.text, answer: w.entry.word, by: w.by }));
    this.enter("print", CW_TIMING.printBase + this.words.length * CW_TIMING.printWord, () => this.toUnmask());
  }

  private toUnmask() {
    const spies = this.order.filter((id) => this.seats.get(id)!.spy);
    const votes: Record<string, string | null> = {};
    const count = new Map<string | null, number>();
    for (const s of this.seats.values()) {
      if (s.vote === undefined || typeof s.vote === "number") continue;
      votes[s.id] = s.vote;
      count.set(s.vote, (count.get(s.vote) ?? 0) + 1);
    }
    const top = [...count].sort((a, b) => b[1] - a[1]);
    // Нічия — редакція не змогла домовитись
    const accused = top.length && top[0][1] !== top[1]?.[1] ? top[0][0] : null;
    const caught = !!accused && spies.includes(accused);
    const points: Record<string, number> = Object.fromEntries(this.order.map((id) => [id, 0]));
    const bad = this.lines.filter((l) => !l.ok);
    const share = bad.length / this.lines.length;
    for (const s of this.seats.values()) {
      if (s.spy) {
        points[s.id] += Math.min(CW.spoilMax, bad.reduce((a, l) => a + (l.text ? CW.wrong : CW.empty), 0));
        if (s.id !== accused) {
          points[s.id] += this.plan.escape;
          s.stats.escapes++;
        }
        continue;
      }
      for (const l of this.lines)
        if (l.ok && l.by === s.id) {
          points[s.id] += s.hints.get(l.i) ? CW.hinted : CW.word;
          s.stats.right++;
          if (!this.words[l.i].owner) s.stats.rescued++;
        }
      points[s.id] += s.sharp;
      points[s.id] += share <= CW.cleanShare ? CW.clean : share <= CW.fairShare ? CW.fair : 0;
      if (s.id in votes && (votes[s.id] === null ? this.mode === "paranoia" && !spies.length : spies.includes(votes[s.id]!))) {
        points[s.id] += CW.catch;
        s.stats.caught++;
      }
      if (accused === s.id && !spies.length) points[s.id] += CW.slander;
    }
    for (const [id, n] of Object.entries(points)) if (n) this.ctx.addScore(id, n);
    this.result = { spies, accused, caught, votes, smudges: spies.reduce((a, id) => a + this.seats.get(id)!.smudged, 0), points };
    this.enter("unmask", CW_TIMING.unmask, () => (this.issue < this.plan.issues ? this.toRole() : this.finish()));
  }

  private finish() {
    const add = (id: string, emoji: string, title: string, key: keyof Seat["stats"], min: number, text: (n: number) => string) => {
      let top: Seat | null = null;
      for (const s of this.seats.values()) if (s.stats[key] >= min && (!top || s.stats[key] > top.stats[key])) top = s;
      if (top) this.awards.push({ id, emoji, title, playerId: top.id, text: text(top.stats[key]) });
    };
    add("pen", "🖋️", "Золоте перо", "right", 2, (n) => `правильних слів у друці: ${n}`);
    add("nose", "🕵️", "Нюх редактора", "caught", 2, (n) => `влучних підозр: ${n}`);
    add("ghost", "🥸", "Чисті руки", "escapes", 1, () => "номер зіпсовано, а доказів нема");
    add("smudge", "🖤", "Чорнильна душа", "smudges", 2, (n) => `підмінених літер: ${n}`);
    add("rescue", "🧯", "Гарячий рядок", "rescued", 1, (n) => `врятованих чужих слів: ${n}`);
    this.enter("final", null);
  }

  // ---------- Дії ----------

  onAction(id: string, raw: unknown) {
    const a = raw as CwAction | null;
    const s = this.seats.get(id);
    if (!a || typeof a !== "object" || !s) return;
    const w = "i" in a ? this.words[Number(a.i)] : undefined;
    switch (a.t) {
      case "write": {
        if (!w || typeof a.text !== "string" || !this.canWrite(id, w)) return;
        const text = cwClean(a.text.slice(0, 40));
        if (text.length === w.len && text !== w.text) this.write(id, w, text);
        return;
      }
      case "hint": {
        const i = Number(a.i);
        if (!w || s.spy || w.owner !== id || !this.canWrite(id, w) || s.hints.has(i)) return;
        // Відкриваємо літеру, якої ще не видно з сусідів
        const free = [...w.entry.word].map((_, k) => k).filter((k) => !w.cross.includes(k));
        const at = albPick(this.ctx, free.length ? free : w.cross)!;
        s.hints.set(i, { [at]: w.entry.word[at] });
        s.stats.hints++;
        return this.sendPrivate(s);
      }
      case "ready":
        if (this.phase !== "work" || s.done === !!a.on) return;
        s.done = !!a.on;
        this.publish();
        return this.checkDone(() => this.afterWork());
      case "smudge": {
        const at = Number(a.at);
        if (!w || !s.spy || this.phase !== "work" || this.ctx.now() < s.smudgeAt || !Number.isInteger(at) || at < 0 || at >= w.len) return;
        return this.smudge(s, w, at);
      }
      case "pick":
        if (this.phase !== "desk" || !w?.text) return;
        return this.cast(s, Number(a.i), () => this.toProof());
      case "accuse":
        if (this.phase !== "vote" || a.id === id) return;
        if (a.id === null ? this.mode !== "paranoia" : !this.seats.has(a.id)) return;
        return this.cast(s, a.id, () => this.toPrint());
    }
  }
  private cast(s: Seat, vote: string | number | null, then: () => void) {
    s.vote = vote;
    s.done = true;
    this.publish();
    // Коли голосують усі, довго не чекаємо, але передумати можна
    if (this.active().every((id) => this.seats.get(id)!.done)) this.hurry(CW_TIMING.grace * 2, then);
  }

  onConnectionChange() {
    if (this.phase === "work") {
      this.freeLost();
      this.checkDone(() => this.afterWork());
    }
    this.publish();
  }

  // ---------- Боти ----------

  private botWork(ms: number) {
    const r = () => this.ctx.random();
    for (const id of this.bots()) {
      const s = this.seats.get(id)!;
      const list = this.words.map((_, i) => i).filter((i) => this.words[i].owner === id);
      const todo = this.part === 1 ? list : list.filter((i) => this.blotted(i));
      const slot = (ms * 0.8) / Math.max(1, todo.length);
      todo.forEach((i, k) =>
        this.later(slot * (k + 0.25 + r() * 0.6), () => {
          const w = this.words[i];
          if (!this.canWrite(id, w)) return;
          // На летючці всі дивилися на плями: чесні частіше перевіряють себе
          if (this.part === 2 && (s.spy || r() < 0.35)) return;
          const wrong = s.spy ? r() < 0.55 : this.part === 1 && r() < 0.1;
          const text = wrong ? (r() < 0.6 ? w.fakes[0] : (albPick(this.ctx, w.fakes) ?? w.fakes[0])).text : w.entry.word;
          this.write(id, w, text);
        }),
      );
      this.later(ms * (0.82 + r() * 0.08), () => this.onAction(id, { t: "ready", on: true }));
      if (s.spy) for (const t of [0.45, 0.8]) this.later(Math.max(ms * t, CW_TIMING.smudgeFirst + 500), () => r() < 0.75 && this.botSmudge(s));
      // Чуже слово з загалу боти беруть пізно й не завжди: спершу люди
      this.later(ms * (0.5 + r() * 0.3), () => {
        const i = albPick(this.ctx, this.words.map((_, k) => k).filter((k) => !this.words[k].owner && !this.words[k].text));
        if (i !== null && r() < 0.5) this.write(id, this.words[i], s.spy && r() < 0.6 ? this.words[i].fakes[0].text : this.words[i].entry.word);
      });
    }
  }
  private blotted(i: number) {
    return cwBlots(this.words).some((q) => q.at.some((a) => a[0] === i));
  }
  private botSmudge(s: Seat) {
    if (this.phase !== "work" || this.ctx.now() < s.smudgeAt) return;
    const w = albPick(this.ctx, this.words.filter((x) => !x.lock && x.by !== s.id && this.right(x)));
    if (w) this.smudge(s, w, Math.floor(this.ctx.random() * w.len));
  }
  private botPick(id: string) {
    const s = this.seats.get(id)!;
    const all = this.words.map((_, i) => i).filter((i) => this.words[i].text);
    const strange = all.filter((i) => this.blotted(i) && this.words[i].by !== id);
    const pool = s.spy ? all.filter((i) => this.right(this.words[i])) : strange;
    const i = albPick(this.ctx, pool.length ? pool : all);
    if (i !== null) this.onAction(id, { t: "pick", i });
  }
  private botAccuse(id: string) {
    const heat = new Map(this.order.filter((x) => x !== id).map((x) => [x, this.ctx.random() * 1.6]));
    const add = (who: string | null, n: number) => who && heat.has(who) && heat.set(who, heat.get(who)! + n);
    for (const p of this.proofs) if (!p.ok) add(p.by, p.smudged ? -1 : 2);
    for (const q of cwBlots(this.words)) for (const [i] of q.at) add(this.words[i].by, 0.7);
    const [who, n] = [...heat].sort((a, b) => b[1] - a[1])[0];
    this.onAction(id, { t: "accuse", id: this.mode === "paranoia" && n < 1.5 && !this.seats.get(id)!.spy ? null : who });
  }

  // ---------- Альбатрос ----------

  albatross(): AlbPlan | null {
    if (this.phase !== "work" || !albHasTime(this.ctx, this.timer, 14_000 / speed)) return null;
    const i = albPick(this.ctx, this.words.map((_, k) => k).filter((k) => this.words[k].text && !this.words[k].lock));
    if (i === null) return null;
    const { issue, part } = this;
    this.ctx.schedule(ALB_CONTACT_MS, () => {
      const w = this.words[i];
      if (this.issue !== issue || this.part !== part || this.phase !== "work" || !w.text) return;
      if (w.by) this.seats.get(w.by)!.done = false;
      Object.assign(w, { text: null, by: null, clean: null });
      this.bird = i;
      this.publish();
    });
    return { kind: "peck", phone: null, el: `cw-word-${i}`, pecks: 3, say: "Птах видзьобує ціле слово зі шпальти! Впишіть його ще раз." };
  }

  // ---------- Стан ----------

  private publish() {
    this.ctx.setPublic({
      phase: this.phase,
      mode: this.mode,
      timer: this.timer,
      serverNow: this.ctx.now(),
      order: this.order,
      issue: this.issue,
      issues: this.plan.issues,
      part: this.part,
      cols: this.cols,
      rows: this.rows,
      // Лише те, що видно на шпальті: відповіді й підміни лишаються на сервері
      words: this.words.map(({ n, dir, x, y, len, owner, text, by, clue, lock }) => ({ n, dir, x, y, len, owner, text, by, clue, lock })),
      done: this.order.filter((id) => this.seats.get(id)!.done),
      proofs: this.proofs,
      lines: this.lines,
      result: this.result,
      bird: this.bird,
      awards: this.awards,
    });
    for (const s of this.seats.values()) this.sendPrivate(s);
  }

  private sendPrivate(s: Seat) {
    this.ctx.setPrivate(s.id, {
      spy: s.spy,
      mine: this.words.flatMap((w, i) => {
        const open = !w.owner && (!w.text || w.by === s.id);
        if (w.owner !== s.id && !open) return [];
        return [{ i, clue: w.entry.clue, hints: s.hints.get(i) ?? {}, ...(s.spy ? { answer: w.entry.word, fakes: w.fakes } : {}) }];
      }),
      vote: s.vote === undefined ? null : s.vote === null ? "none" : String(s.vote),
      smudgeAt: s.spy ? s.smudgeAt : null,
      smudged: s.smudged,
    });
  }
}

export const crossGame: GameDefinition = {
  info: getGame("cross")!,
  library: ({ adult }) => [...CW_WORDS, ...(adult ? CW_GROWN : [])].map(cwKey),
  create: (ctx) => new CrossGame(ctx),
};
