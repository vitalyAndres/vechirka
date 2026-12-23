import {
  ALB_CONTACT_MS,
  DAN,
  DAN_POINTS,
  danBeats,
  danValue,
  getGame,
  type AlbPlan,
  type DanAction,
  type DanAnswer,
  type DanAward,
  type DanGapView,
  type DanKnot,
  type DanLog,
  type DanMode,
  type DanPhase,
  type DanPrivate,
  type DanPublic,
  type DanRow,
  type DanTwist,
} from "@vechirka/shared";
import { albHasTime, albPick } from "../albatross.ts";
import type { GameContext, GameDefinition, GameInstance } from "../types.ts";
import { cleanText, shuffle, withAdult } from "../util.ts";
import { DAN_GROWN, DAN_STORIES, danSearch, type DanQ, type DanStory } from "./stories.ts";
import { unseen } from "../seen.ts";

const danKey = (s: { id: string }) => `dan-${s.id}`;

/** Тривалості, мс */
export const DAN_TIMING = {
  intro: 12_000,
  /** Історію ще й читають уголос: стільки на кожну літеру */
  letter: 72,
  story: 4000,
  /** Оповідач читає розгадку (може натиснути «Готово» раніше) */
  brief: 40_000,
  ask: 28_000,
  answer: 2900,
  answerLetter: 38,
  solver: 24_000,
  solve: 32_000,
  talk: 300_000,
  /** Скільки чекаємо на запитання вголос, перш ніж черга піде далі */
  turn: 45_000,
  said: 1900,
  claim: 60_000,
  /** Після хибної версії */
  claimWait: 25_000,
  tally: 9000,
  grace: 700,
};
const speed = Number(process.env.GAME_SPEED) || 1;
if (speed !== 1) for (const k of Object.keys(DAN_TIMING) as (keyof typeof DAN_TIMING)[]) DAN_TIMING[k] /= speed;

const TWISTS: DanTwist[] = (process.env.DANETKI_TWISTS?.split(",").filter((t) => t === "liar" || t === "hush") as DanTwist[] | undefined) ?? ["liar", "hush"];

/** Скільки хвиль запитань: щоб історія мала з десяток-півтора запитань за будь-якої компанії */
export const danWaves = (players: number) => (players <= 2 ? 5 : players === 3 ? 4 : players <= 5 ? 3 : 2);

interface Seat {
  id: string;
  hand: DanQ[];
  found: { text: string; cards: DanQ[] } | null;
  picked: DanQ | null;
  whisper: boolean;
  whisperLeft: boolean;
  notes: DanPrivate["notes"];
  /** Розгадка: варіанти в особистому порядку і вибране */
  gaps: { order: number[]; pick: number | null }[] | null;
  value: number;
  until: number | null;
  locked: boolean;
  claimAt: number;
  gained: number;
  stats: { asked: number; knots: number; skips: number; best: number; whole: number; claims: number };
}

export class DanetkiGame implements GameInstance {
  private mode: DanMode;
  private phase: DanPhase = "intro";
  private timer: DanPublic["timer"] = null;
  private cancel: (() => void) | null = null;
  /** Дрібні відкладені справи поточної історії: боти, черга в розмові */
  private extra: (() => void)[] = [];
  private seats = new Map<string, Seat>();
  private order: string[] = [];
  private stories: DanStory[] = [];
  private twists: (DanTwist | null)[] = [];
  private keepers: string[] = [];
  private round = 0;
  private wave = 0;
  private waves = 3;
  private log: DanLog[] = [];
  /** Правда про кожен запис: на випадок шепоту, брехні й «на вушко» */
  private real: { q: string | null; a: DanAnswer }[] = [];
  private knots: DanKnot[] = [];
  private asked = new Set<string>();
  private queue: { q: DanQ; by: string[]; whisper: boolean }[] = [];
  private liarDone = false;
  // Розмова з оповідачем
  private asker: string | null = null;
  private current: DanQ | null = null;
  private claimer: string | null = null;
  private questionsLeft = 0;
  private talkEnds = 0;
  private talkLeft = 0;
  private said = false;
  private solvedBy: string | null = null;
  /** Коли ведучий дочитає історію */
  private readUntil = 0;
  private rows: DanRow[] = [];
  private awards: DanAward[] = [];

  constructor(private ctx: GameContext<DanPublic, DanPrivate>) {
    this.mode = ctx.mode === "keeper" || ctx.mode === "short" ? ctx.mode : "main";
  }

  start() {
    const players = shuffle(this.ctx.players(), this.ctx.random);
    this.order = players.map((p) => p.id);
    for (const id of this.order)
      this.seats.set(id, { id, hand: [], found: null, picked: null, whisper: false, whisperLeft: true, notes: [], gaps: null, value: 0, until: null, locked: false, claimAt: 0, gained: 0, stats: { asked: 0, knots: 0, skips: 0, best: 0, whole: 0, claims: 0 } });
    const people = players.filter((p) => !p.bot).map((p) => p.id);
    const able = people.length ? people : this.order;
    const rounds = this.mode === "short" ? 2 : this.mode === "main" ? 4 : able.length === 1 ? 2 : able.length === 2 ? 4 : Math.min(5, able.length);
    this.keepers = this.mode === "keeper" ? Array.from({ length: rounds }, (_, i) => able[i % able.length]) : [];
    const pool = withAdult(DAN_STORIES, DAN_GROWN, this.ctx.adult, this.ctx.random, (s) => !this.ctx.usedContent.has(danKey(s)));
    this.stories = shuffle(unseen(this.ctx.usedContent, pool, rounds, this.ctx.random, danKey), this.ctx.random).slice(0, rounds);
    // Умови — лише коли веде застосунок: перша історія проста, остання й так подвійна
    const twists = shuffle(TWISTS, this.ctx.random);
    this.twists = this.stories.map((_, i) => (this.mode === "main" && i > 0 && i < rounds - 1 ? (twists[i - 1] ?? null) : null));
    this.enter("intro", DAN_TIMING.intro, () => this.toStory(1));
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

  private get story() {
    return this.stories[this.round - 1];
  }
  private get twist() {
    return this.twists[this.round - 1] ?? null;
  }
  private get mult() {
    return this.round === this.stories.length ? DAN_POINTS.finalMult : 1;
  }
  private get keeper() {
    return this.keepers[this.round - 1] ?? null;
  }
  private player(id: string | null) {
    return this.ctx.players().find((p) => p.id === id);
  }
  /** Хто зараз справді грає: на зв'язку й не оповідач */
  private active() {
    return this.order.filter((id) => id !== this.keeper && this.player(id)?.connected);
  }
  private give(id: string, points: number) {
    const seat = this.seats.get(id);
    if (!seat || !points) return;
    const p = Math.round(points * this.mult);
    seat.gained += p;
    this.ctx.addScore(id, p);
  }

  private enter(phase: DanPhase, ms: number | null, then?: () => void) {
    this.cancel?.();
    this.cancel = null;
    this.phase = phase;
    this.timer = ms === null ? null : { endsAt: this.ctx.now() + ms, duration: ms };
    if (ms !== null && then) this.cancel = this.ctx.schedule(ms, then);
    this.publish();
  }

  // ---------- Історія ----------

  private toStory(round: number) {
    if (round > this.stories.length) return this.finish();
    this.clearExtra();
    this.round = round;
    // Розказану історію вдруге не загадаєш; а до яких не дійшли, ті лишаються новими
    this.ctx.usedContent.add(danKey(this.story));
    this.wave = 0;
    this.waves = danWaves(this.order.length);
    this.log = [];
    this.real = [];
    this.knots = this.story.knots.map(() => ({ text: null, by: [] }));
    this.asked.clear();
    this.queue = [];
    this.liarDone = false;
    this.asker = this.claimer = this.solvedBy = null;
    this.current = null;
    this.said = false;
    this.questionsLeft = DAN.questions;
    this.rows = [];
    for (const s of this.seats.values()) Object.assign(s, { hand: [], found: null, picked: null, whisper: false, notes: [], gaps: null, value: 0, until: null, locked: false, claimAt: 0, gained: 0 });
    const read = DAN_TIMING.story + this.story.text.length * DAN_TIMING.letter;
    this.readUntil = this.ctx.now() + read;
    if (!this.keeper) return this.enter("story", read, () => this.toAsk());
    // Оповідачеві ще й розгадку прочитати
    this.enter("story", Math.max(read, DAN_TIMING.brief), () => this.toTalk());
    if (this.player(this.keeper)?.bot) this.later(read, () => this.phase === "story" && this.toTalk());
  }

  // ---------- Веде застосунок ----------

  private toAsk() {
    this.clearExtra();
    if (this.wave >= this.waves || this.knots.every((k) => k.text)) return this.toSolve();
    this.wave++;
    const left = this.story.questions.filter((q) => !this.asked.has(q.id));
    const askers = this.active().filter((id) => !this.seats.get(id)!.locked);
    if (!left.length || (!askers.length && [...this.seats.values()].some((s) => s.locked))) return this.toSolve();
    for (const s of this.seats.values()) {
      s.picked = null;
      s.whisper = false;
      s.found = null;
      s.hand = s.locked ? [] : this.deal();
    }
    this.enter("ask", DAN_TIMING.ask, () => this.endAsk());
    for (const id of askers) if (this.player(id)?.bot) this.botAsk(id);
  }

  /** Рука: картки з відомих на цю хвилю рівнів, серед них щонайменше одна справді корисна */
  private deal(): DanQ[] {
    const level = Math.min(this.wave + (this.waves <= 2 ? 1 : 0), 3);
    const all = this.story.questions.filter((q) => !this.asked.has(q.id));
    let pool = shuffle(all.filter((q) => q.level <= level), this.ctx.random);
    if (pool.length < DAN.hand) pool = [...pool, ...shuffle(all.filter((q) => q.level > level), this.ctx.random)];
    const useful = pool.filter((q) => q.knot !== null && !this.knots[q.knot].text);
    const hand = [...useful.slice(0, this.wave > 1 ? 2 : 1)];
    for (const q of pool) if (hand.length < DAN.hand && !hand.includes(q)) hand.push(q);
    return shuffle(hand, this.ctx.random);
  }

  private endAsk() {
    // Хтось саме складає розгадку: відповіді не повинні прозвучати раніше, ніж час на неї вийде
    const wait = Math.max(0, ...[...this.seats.values()].filter((s) => s.gaps && !s.locked && s.until).map((s) => s.until! - this.ctx.now()));
    if (wait > 0) {
      this.cancel?.();
      this.timer = { endsAt: this.ctx.now() + wait, duration: DAN_TIMING.solver };
      this.cancel = this.ctx.schedule(wait + 20, () => this.endAsk());
      return this.publish();
    }
    this.clearExtra();
    const byQ = new Map<string, { q: DanQ; by: string[]; whisper: boolean }>();
    for (const id of shuffle(this.order, this.ctx.random)) {
      const s = this.seats.get(id)!;
      if (!s.picked) continue;
      // Пошепки питають окремо: чужа гучна картка не видасть відповіді, а своя не дублює чужу
      const key = s.whisper ? `${s.picked.id}-${id}` : s.picked.id;
      const e = byQ.get(key) ?? { q: s.picked, by: [], whisper: s.whisper };
      e.by.push(id);
      byQ.set(key, e);
    }
    // Влучні запитання — наприкінці хвилі
    this.queue = [...byQ.values()].sort((a, b) => Number(a.q.knot !== null) - Number(b.q.knot !== null));
    this.nextAnswer();
  }

  private nextAnswer() {
    const e = this.queue.shift();
    if (!e) return this.toAsk();
    const { q, by, whisper } = e;
    this.asked.add(q.id);
    let a = q.a;
    if (this.twist === "liar" && !this.liarDone && !whisper && q.knot === null && a !== "skip" && (this.wave === this.waves || this.ctx.random() < 0.35)) {
      this.liarDone = true;
      a = a === "yes" ? "no" : "yes";
    }
    const hush = whisper || this.twist === "hush";
    this.real.push({ q: q.text, a: q.a });
    this.log.push({ n: this.log.length + 1, q: whisper ? null : q.text, a: hush ? null : a, by, knot: null, whisper: whisper || undefined });
    const entry = this.log[this.log.length - 1];
    for (const id of by) {
      const s = this.seats.get(id)!;
      s.stats.asked++;
      if (q.a === "skip") s.stats.skips++;
      if (whisper) s.whisperLeft = false;
      if (hush) s.notes.push({ q: q.text, a, knot: q.knot === null ? null : this.story.knots[q.knot] });
    }
    if (q.knot !== null && !this.knots[q.knot].by.length) {
      this.openKnot(q.knot, by, hush);
      entry.knot = q.knot;
    }
    this.enter("answer", DAN_TIMING.answer + (entry.q ?? "").length * DAN_TIMING.answerLetter, () => this.nextAnswer());
  }

  private openKnot(i: number, by: string[], hush = false) {
    // «На вушко»: усі бачать, хто розв'язав, але не що саме
    this.knots[i] = { text: hush ? null : this.story.knots[i], by };
    for (const id of by) {
      this.give(id, DAN_POINTS.knot);
      this.seats.get(id)!.stats.knots++;
    }
  }

  private openGaps(s: Seat, value: number, until: number) {
    s.gaps = this.story.gaps.map((g) => ({ order: shuffle(g.options.map((_, i) => i), this.ctx.random), pick: null }));
    s.value = value;
    s.until = until;
    s.picked = null;
  }

  private toSolve() {
    this.clearExtra();
    const left = this.order.map((id) => this.seats.get(id)!).filter((s) => !s.locked);
    if (!left.some((s) => this.player(s.id)?.connected)) return this.toTruth();
    // Зізнаємося в брехні до того, як складати розгадку
    this.log.forEach((l, i) => {
      if (l.a && l.a !== this.real[i].a) Object.assign(l, { lie: true, a: this.real[i].a });
    });
    this.wave = this.waves + 1;
    const until = this.ctx.now() + DAN_TIMING.solve;
    for (const s of left) this.openGaps(s, danValue(this.wave, this.waves), until);
    this.enter("solve", DAN_TIMING.solve, () => this.toTruth());
    for (const s of left) if (this.player(s.id)?.bot) this.botSolve(s, 3000 + this.ctx.random() * 9000);
  }

  private lock(s: Seat) {
    if (s.locked || !s.gaps) return;
    s.locked = true;
    s.until = null;
    this.publish();
    if (this.phase === "ask") this.checkAsk();
    else if (this.phase === "solve" && this.active().every((id) => this.seats.get(id)!.locked)) this.soon(() => this.toTruth());
  }

  /** Усі зробили своє: даємо мить побачити це й рухаємось далі */
  private soon(fn: () => void) {
    this.cancel?.();
    this.cancel = this.ctx.schedule(DAN_TIMING.grace, fn);
  }

  private checkAsk() {
    if (this.phase === "ask" && this.active().every((id) => this.seats.get(id)!.locked || this.seats.get(id)!.picked)) this.soon(() => this.endAsk());
  }

  // ---------- Веде хтось із гравців ----------

  private toTalk() {
    this.clearExtra();
    if (!this.player(this.keeper)?.connected) return this.toTruth();
    this.talkEnds = this.ctx.now() + DAN_TIMING.talk;
    this.nextAsker();
  }

  private nextAsker() {
    this.said = false;
    this.current = null;
    this.clearExtra();
    if (this.questionsLeft <= 0 || this.knots.every((k) => k.text)) return this.toTruth();
    const list = this.active();
    if (!list.length) return this.toTruth();
    const all = this.order.filter((id) => id !== this.keeper);
    const from = this.asker ? all.indexOf(this.asker) : -1;
    for (let i = 1; i <= all.length; i++) {
      const id = all[(from + i) % all.length];
      if (!list.includes(id)) continue;
      this.asker = id;
      break;
    }
    const s = this.seats.get(this.asker!)!;
    this.wave = Math.min(3, 1 + Math.floor(this.log.length / 6));
    s.hand = this.deal();
    s.found = null;
    this.resumeTalk();
    const id = this.asker!;
    this.later(DAN_TIMING.turn, () => this.phase === "talk" && this.asker === id && !this.said && this.nextAsker());
    if (this.player(id)?.bot) this.later(2500 + this.ctx.random() * 3000, () => this.askAloud(id, this.pickForBot(s)?.id ?? ""));
  }

  private resumeTalk() {
    const left = Math.max(500, this.talkEnds - this.ctx.now());
    this.enter("talk", left, () => this.toTruth());
    if (this.timer) this.timer.duration = DAN_TIMING.talk;
    this.publish();
  }

  private askAloud(id: string, qid: string) {
    if (this.phase !== "talk" || this.asker !== id || this.said || this.current) return;
    const q = this.story.questions.find((x) => x.id === qid && !this.asked.has(x.id));
    if (!q) return;
    this.current = q;
    this.publish();
    // Оповідач-бот знає лише картки
    if (this.player(this.keeper)?.bot) this.later(1500, () => (q.knot !== null && !this.knots[q.knot].text ? this.say(null, q.knot) : this.say(q.a, null)));
  }

  /** Відповідь оповідача: «так/ні/неважливо» або одразу розв'язаний вузлик */
  private say(a: DanAnswer | null, knot: number | null) {
    if (this.phase !== "talk" || !this.asker) return;
    const s = this.seats.get(this.asker)!;
    if (this.said) {
      // Мить після відповіді ще можна додати вузлик
      if (knot === null || this.knots[knot]?.text !== null) return;
      const last = this.log[this.log.length - 1];
      if (last.knot === null) last.knot = knot;
    } else {
      if (knot !== null && this.knots[knot]?.text !== null) return;
      const answer: DanAnswer = a ?? (this.current?.a === "no" ? "no" : "yes");
      this.log.push({ n: this.log.length + 1, q: this.current?.text ?? null, a: answer, by: [this.asker], knot });
      this.real.push({ q: this.current?.text ?? null, a: answer });
      if (this.current) this.asked.add(this.current.id);
      s.stats.asked++;
      if (answer === "skip") s.stats.skips++;
      this.questionsLeft--;
      this.said = true;
      this.later(DAN_TIMING.said, () => this.phase === "talk" && this.nextAsker());
    }
    if (knot !== null) {
      this.openKnot(knot, [this.asker]);
      this.give(this.keeper!, DAN_POINTS.keeperKnot);
    }
    this.publish();
  }

  private claim(id: string) {
    const s = this.seats.get(id)!;
    if (this.phase !== "talk" || id === this.keeper || this.ctx.now() < s.claimAt) return;
    this.clearExtra();
    this.claimer = id;
    this.talkLeft = this.talkEnds - this.ctx.now();
    this.enter("claim", DAN_TIMING.claim, () => this.judge(false));
  }

  private judge(ok: boolean) {
    if (this.phase !== "claim" || !this.claimer) return;
    const s = this.seats.get(this.claimer)!;
    this.talkEnds = this.ctx.now() + this.talkLeft;
    if (ok) {
      this.solvedBy = this.claimer;
      s.stats.claims++;
      this.give(this.claimer, DAN_POINTS.claim);
      this.give(this.keeper!, DAN_POINTS.keeperSolved);
      return this.toTruth();
    }
    s.claimAt = this.ctx.now() + DAN_TIMING.claimWait;
    this.claimer = null;
    this.nextAsker();
  }

  // ---------- Розгадка ----------

  private toTruth() {
    this.clearExtra();
    this.log.forEach((l, i) => {
      const lie = l.a !== null && l.a !== this.real[i].a;
      Object.assign(l, { q: this.real[i].q, a: this.real[i].a, lie: l.lie || lie || undefined });
    });
    if (this.mode !== "keeper")
      for (const s of this.seats.values()) {
        const right = this.rightOf(s);
        this.give(s.id, right * s.value + (right === DAN.gaps ? DAN_POINTS.whole : 0));
        if (right === DAN.gaps) {
          s.stats.whole++;
          s.stats.best = Math.max(s.stats.best, s.value);
        }
      }
    this.rows = this.order.map((id) => {
      const s = this.seats.get(id)!;
      return { id, right: this.rightOf(s), value: s.value, gained: s.gained };
    });
    this.rows.sort((a, b) => b.gained - a.gained);
    this.enter("truth", danBeats(this.story.truth).total / speed, () => {
      this.enter("tally", DAN_TIMING.tally, () => this.toStory(this.round + 1));
    });
  }

  private rightOf(s: Seat) {
    return (s.gaps ?? []).filter((g) => g.pick !== null && g.order[g.pick] === 0).length;
  }

  private finish() {
    const best = (key: keyof Seat["stats"], min = 1) => {
      let top: Seat | null = null;
      for (const s of this.seats.values()) if (s.stats[key] >= min && (!top || s.stats[key] > top.stats[key])) top = s;
      return top;
    };
    const add = (id: string, emoji: string, title: string, s: Seat | null, text: (s: Seat) => string) => s && this.awards.push({ id, emoji, title, playerId: s.id, text: text(s) });
    add("knots", "🧶", "Розплутує все", best("knots", 2), (s) => `розв'язаних вузликів: ${s.stats.knots}`);
    if (this.mode === "keeper") add("claim", "🔎", "Нюх на правду", best("claims"), (s) => `зарахованих версій: ${s.stats.claims}`);
    else {
      add("early", "⚡", "Здогад на льоту", best("best", danValue(this.waves, this.waves)), () => "повна розгадка ще до кінця запитань");
      add("whole", "🔎", "Нюх на правду", best("whole"), (s) => `повних розгадок: ${s.stats.whole}`);
    }
    add("skip", "🤷", "Не про те", best("skips", 2), (s) => `запитань про неважливе: ${s.stats.skips}`);
    this.enter("final", null);
  }

  // ---------- Боти ----------

  private pickForBot(s: Seat): DanQ | null {
    const hand = s.hand.filter((q) => !this.asked.has(q.id));
    const useful = hand.filter((q) => q.knot !== null && !this.knots[q.knot].by.length);
    return albPick(this.ctx, useful.length && this.ctx.random() < 0.45 ? useful : hand);
  }

  private botAsk(id: string) {
    this.later(2500 + this.ctx.random() * 9000, () => {
      const s = this.seats.get(id)!;
      if (this.phase !== "ask" || s.locked) return;
      const open = this.knots.filter((k) => k.by.length).length;
      if (open >= 3 && this.ctx.random() < 0.35) {
        this.openGaps(s, danValue(this.wave, this.waves), this.ctx.now() + DAN_TIMING.solver);
        this.publish();
        return this.botSolve(s, 4000 + this.ctx.random() * 6000);
      }
      s.picked = this.pickForBot(s);
      this.publish();
      this.checkAsk();
    });
  }

  private botSolve(s: Seat, ms: number) {
    const sure = 0.3 + 0.14 * this.knots.filter((k) => k.by.length).length;
    this.later(ms / speed, () => {
      if (s.locked || !s.gaps) return;
      for (const g of s.gaps) {
        const right = g.order.indexOf(0);
        g.pick = this.ctx.random() < sure ? right : (right + 1 + Math.floor(this.ctx.random() * (g.order.length - 1))) % g.order.length;
      }
      this.lock(s);
    });
  }

  // ---------- Дії ----------

  onAction(id: string, raw: unknown) {
    const a = raw as DanAction;
    const s = this.seats.get(id);
    if (!s || !a || typeof a !== "object") return;
    const talking = this.phase === "talk" && id === this.asker && !this.said;
    switch (a.t) {
      case "find": {
        if (typeof a.text !== "string" || !(talking || (this.phase === "ask" && !s.locked && !s.gaps))) return;
        const text = cleanText(a.text, DAN.findMax);
        s.found = text ? { text, cards: danSearch(this.story, text, this.asked, DAN.hand) } : null;
        return this.sendPrivate(s);
      }
      case "ask": {
        if (typeof a.q !== "string") return;
        const known = [...s.hand, ...(s.found?.cards ?? [])].find((q) => q.id === a.q && !this.asked.has(q.id));
        if (!known) return;
        if (talking) return this.askAloud(id, known.id);
        if (this.phase !== "ask" || s.locked || s.gaps) return;
        s.picked = known;
        s.whisper = a.whisper === true && s.whisperLeft && this.twist !== "hush";
        this.publish();
        return this.checkAsk();
      }
      case "solve":
        if (this.phase !== "ask" || s.gaps || s.locked) return;
        this.openGaps(s, danValue(this.wave, this.waves), this.ctx.now() + DAN_TIMING.solver);
        this.later(DAN_TIMING.solver, () => this.lock(s));
        return this.publish();
      case "pick": {
        const g = s.gaps?.[a.gap];
        if (!g || s.locked || !Number.isInteger(a.option) || a.option < 0 || a.option >= g.order.length) return;
        g.pick = a.option;
        return this.sendPrivate(s);
      }
      case "lock":
        if (s.gaps?.every((g) => g.pick !== null)) this.lock(s);
        return;
      case "ready":
        if (this.phase !== "story" || id !== this.keeper || s.locked) return;
        // Історію ведучий дочитує в будь-якому разі
        s.locked = true;
        this.later(Math.max(0, this.readUntil - this.ctx.now()), () => this.phase === "story" && this.toTalk());
        return this.publish();
      case "say":
        if (id === this.keeper && !this.said && (a.a === "yes" || a.a === "no" || a.a === "skip")) this.say(a.a, null);
        return;
      case "knot":
        if (id === this.keeper && Number.isInteger(a.i) && this.knots[a.i]) this.say(null, a.i);
        return;
      case "pass":
        if (talking || (this.phase === "talk" && id === this.keeper && !this.said)) this.nextAsker();
        return;
      case "claim":
        return this.claim(id);
      case "judge":
        if (id === this.keeper && typeof a.ok === "boolean") this.judge(a.ok);
        return;
    }
  }

  onConnectionChange() {
    if (this.keeper && (this.phase === "talk" || this.phase === "claim") && !this.player(this.keeper)?.connected) return this.toTruth();
    if (this.phase === "talk" && !this.said && !this.player(this.asker)?.connected) return this.nextAsker();
    if (this.phase === "claim" && !this.player(this.claimer)?.connected) return this.judge(false);
    if (this.phase === "solve" && this.active().every((id) => this.seats.get(id)!.locked)) return this.toTruth();
    this.checkAsk();
    this.publish();
  }

  albatross(): AlbPlan | null {
    if (this.phase !== "ask" || !albHasTime(this.ctx, this.timer, 5000)) return null;
    const i = albPick(
      this.ctx,
      this.log.map((_, i) => i).filter((i) => i >= this.log.length - 5 && this.log[i].a !== null && !this.log[i].eaten && this.log[i].knot === null),
    );
    if (i === null) return null;
    const round = this.round;
    this.ctx.schedule(ALB_CONTACT_MS, () => {
      if (this.round !== round || !this.log[i]) return;
      this.log[i].eaten = true;
      this.publish();
    });
    return { kind: "peck", phone: null, el: `dan-log-${this.log[i].n}`, pecks: 3, say: "Западліст з'їв відповідь. Хто не запам'ятав, той сам винен." };
  }

  // ---------- Стан ----------

  private publish() {
    const st = this.round ? this.story : null;
    const on = !!st && this.phase !== "final";
    const over = this.phase === "truth" || this.phase === "tally";
    this.ctx.setPublic({
      phase: this.phase,
      mode: this.mode,
      timer: this.timer,
      serverNow: this.ctx.now(),
      order: this.order,
      round: this.round,
      rounds: this.stories.length,
      double: on && this.mult > 1,
      twist: on ? this.twist : null,
      story: on ? { id: st.id, title: st.title, text: st.text, hue: st.hue, scene: st.scene } : null,
      wave: Math.min(this.wave, this.waves),
      waves: this.waves,
      // З'їдену відповідь ховаємо до самої розгадки
      log: on ? this.log.map((l) => (l.eaten && !over ? { ...l, q: null, a: null } : over ? { ...l, eaten: undefined } : l)) : [],
      knots: on ? (over ? this.knots.map((k, i) => ({ ...k, text: st.knots[i] })) : this.knots) : [],
      asked: this.phase === "ask" ? this.order.filter((id) => this.seats.get(id)!.picked) : [],
      solving: this.order.filter((id) => this.seats.get(id)!.gaps && !this.seats.get(id)!.locked),
      locked: this.order.filter((id) => id !== this.keeper && this.seats.get(id)!.locked),
      keeper: on ? this.keeper : null,
      asker: this.phase === "talk" ? this.asker : null,
      current: this.phase === "talk" ? (this.current?.text ?? null) : null,
      claimer: this.phase === "claim" ? this.claimer : null,
      questionsLeft: this.questionsLeft,
      truth:
        on && over
          ? {
              beats: st.truth,
              scene: st.reveal,
              gaps: st.gaps.map((g, i) => ({ ask: g.ask, right: g.options[0], who: this.order.filter((id) => ((x) => x && x.pick !== null && x.order[x.pick] === 0)(this.seats.get(id)!.gaps?.[i])) })),
              solvedBy: this.solvedBy,
            }
          : null,
      rows: over ? this.rows : [],
      awards: this.awards,
    });
    for (const s of this.seats.values()) this.sendPrivate(s);
  }

  private sendPrivate(s: Seat) {
    const card = (q: DanQ) => ({ id: q.id, text: q.text });
    const playing = this.phase === "ask" || (this.phase === "talk" && s.id === this.asker);
    const gaps: DanGapView[] | null = s.gaps && (this.phase === "ask" || this.phase === "solve") ? s.gaps.map((g, i) => ({ ask: this.story.gaps[i].ask, options: g.order.map((o) => this.story.gaps[i].options[o]), pick: g.pick })) : null;
    this.ctx.setPrivate(s.id, {
      hand: playing ? s.hand.map(card) : [],
      found: playing && s.found ? { text: s.found.text, cards: s.found.cards.map(card) } : null,
      picked: this.phase === "ask" && s.picked ? card(s.picked) : null,
      whisper: s.whisper,
      whisperLeft: s.whisperLeft && this.twist !== "hush",
      notes: s.notes,
      gaps,
      value: s.gaps ? s.value : danValue(this.wave, this.waves),
      until: s.until,
      locked: s.locked,
      secret: this.round && s.id === this.keeper && this.phase !== "final" ? { truth: this.story.truth, knots: this.story.knots, hint: this.current?.a ?? null } : null,
      claimAt: s.claimAt,
      gained: s.gained,
    });
  }
}

export const danetkiGame: GameDefinition = {
  info: getGame("danetki")!,
  create: (ctx) => new DanetkiGame(ctx),
  library: ({ adult }) => [...DAN_STORIES, ...(adult ? DAN_GROWN : [])].map(danKey),
};
