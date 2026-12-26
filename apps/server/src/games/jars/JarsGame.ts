import {
  ALB_CONTACT_MS,
  JAR,
  JARS,
  getGame,
  jarFits,
  jarPoints,
  jarSame,
  jarSort,
  jarStacks,
  jarWild,
  type AlbPlan,
  type GranMood,
  type JarAction,
  type JarEvent,
  type JarMode,
  type JarPhase,
  type JarPrivate,
  type JarPublic,
  type JarTaste,
} from "@vechirka/shared";
import { albHasTime, albPick } from "../albatross.ts";
import type { GameContext, GameDefinition, GameInstance } from "../types.ts";
import { shuffle } from "../util.ts";
import { jarBotPlay, jarBotTaste } from "./bot.ts";

/** Тривалості, мс */
export const JAR_TIMING = {
  intro: 17_000,
  deal: 4000,
  move: 20_000,
  /** Ставити нічого: лише взяти банку */
  stuck: 7000,
  /** Узята банка пасує: поставити чи лишити */
  drawn: 7000,
  /** «Остання!»: скільки чекаємо, і коли починають ловити */
  shout: 4200,
  lag: 1300,
  /** Того, хто відключився, довго не чекаємо */
  away: 2500,
  /** Банка летить */
  fly: 850,
  /** Летить багато банок, або про хід треба прочитати */
  big: 1700,
  gran: 5200,
  round: 9000,
};
const speed = Number(process.env.GAME_SPEED) || 1;
if (speed !== 1) for (const k of Object.keys(JAR_TIMING) as (keyof typeof JAR_TIMING)[]) JAR_TIMING[k] /= speed;

/** Раунд, що тягнеться без кінця, зупиняємо: виграє найпорожніша полиця */
const MAX_LAPS = 22;
const MIN_MOVES = 90;
const TASTES: JarTaste[] = [0, 1, 2, 3];

export interface JarPlayer {
  id: string;
  hand: number[];
  /** Остання банка, і про неї сказано */
  last: boolean;
  stats: { given: number; taken: number; jumps: number; catches: number; fines: number; wins: number };
}

export class JarsGame implements GameInstance {
  readonly mode: JarMode;
  readonly seats: JarPlayer[] = [];
  private phase: JarPhase = "intro";
  private timer: JarPublic["timer"] = null;
  private cancel: (() => void) | null = null;
  private extra: (() => void)[] = [];
  private round = 0;
  private stock: number[] = [];
  /** Стіл: верхня — остання */
  private pile: number[] = [];
  private taste: JarTaste = 0;
  private at = 0;
  private dir: 1 | -1 = 1;
  private owed = 0;
  private drawn: number | null = null;
  /** Банки летять: ходити ще не можна */
  private busy = false;
  private event: JarEvent | null = null;
  private eventN = 0;
  private shout: { id: string; catch: boolean } | null = null;
  private gran: JarPublic["gran"] = null;
  private hurry = 0;
  /** Ходів у раунді; ходів від останнього виходу бабусі */
  private moves = 0;
  private calm = 0;
  private lastMood: GranMood | null = null;
  private board: JarPublic["board"] = [];
  private awards: JarPublic["awards"] = [];

  constructor(private ctx: GameContext<JarPublic, JarPrivate>) {
    this.mode = ctx.mode === "calm" || ctx.mode === "wild" ? ctx.mode : "main";
  }

  start() {
    for (const p of shuffle(this.ctx.players(), this.ctx.random).slice(0, JAR.maxPlayers))
      this.seats.push({ id: p.id, hand: [], last: false, stats: { given: 0, taken: 0, jumps: 0, catches: 0, fines: 0, wins: 0 } });
    this.enter("intro", JAR_TIMING.intro, () => this.deal());
  }

  dispose() {
    this.stopTimers();
  }

  private stopTimers() {
    this.cancel?.();
    this.cancel = null;
    for (const f of this.extra) f();
    this.extra = [];
  }
  private get me() {
    return this.seats[this.at];
  }
  private player(id: string) {
    return this.ctx.players().find((p) => p.id === id);
  }
  private seat(id: string) {
    return this.seats.find((s) => s.id === id);
  }
  /** Місце за steps ходів звідси */
  private ahead(steps = 1, from = this.at) {
    const n = this.seats.length;
    return (((from + steps * this.dir) % n) + n) % n;
  }
  private get top() {
    return this.pile[this.pile.length - 1];
  }

  private enter(phase: JarPhase, ms: number | null, then?: () => void) {
    this.stopTimers();
    this.busy = false;
    this.phase = phase;
    this.timer = ms === null ? null : { endsAt: this.ctx.now() + ms, duration: ms };
    if (ms !== null && then) this.cancel = this.ctx.schedule(ms, then);
    this.publish();
  }
  /** Пауза на політ банок: годинника не видно, кнопок нема */
  private pause(ms: number, then: () => void) {
    this.stopTimers();
    this.busy = true;
    this.timer = null;
    this.cancel = this.ctx.schedule(ms, () => {
      this.busy = false;
      then();
    });
    this.publish();
  }
  private later(ms: number, fn: () => void) {
    this.extra.push(this.ctx.schedule(ms, fn));
  }
  private isBot(id: string) {
    return !!this.player(id)?.bot;
  }

  // ---------- Комора ----------

  /** Дістати банки; комора порожня — вертаємо в неї все, що під верхньою банкою на столі */
  private pull(n: number): number[] {
    const out: number[] = [];
    while (out.length < n) {
      if (!this.stock.length) {
        this.stock = shuffle(this.pile.slice(0, -1), this.ctx.random);
        this.pile = this.pile.slice(-1);
        if (!this.stock.length) break;
      }
      out.push(this.stock.pop()!);
    }
    return out;
  }
  private give(s: JarPlayer, n: number): number[] {
    const got = this.pull(n);
    s.hand = jarSort([...s.hand, ...got]);
    s.stats.taken += got.length;
    if (s.hand.length > 1) s.last = false;
    return got;
  }
  private say(kind: JarEvent["kind"], by: string, more: Partial<JarEvent> = {}) {
    this.event = { n: ++this.eventN, kind, by, to: null, jar: null, count: 0, jump: false, ...more };
  }

  private deal() {
    this.round++;
    this.stock = shuffle(JARS.map((_, i) => i), this.ctx.random);
    this.pile = [];
    this.dir = 1;
    Object.assign(this, { owed: 0, drawn: null, shout: null, gran: null, hurry: 0, moves: 0, calm: 0, event: null, board: [] });
    for (const s of this.seats) Object.assign(s, { hand: jarSort(this.stock.splice(-JAR.hand(this.seats.length))), last: false });
    // Першою на столі стоїть звичайна банка з числом
    const i = this.stock.findIndex((c) => typeof JARS[c].n === "number");
    this.pile = this.stock.splice(i, 1);
    this.taste = JARS[this.top].taste!;
    // Другий раунд відкриває той, у кого в першому лишилось найбільше
    this.at = this.round === 1 ? Math.floor(this.ctx.random() * this.seats.length) : this.at;
    this.enter("deal", JAR_TIMING.deal, () => this.toMove());
  }

  // ---------- Хід ----------

  private playable(s: JarPlayer): number[] {
    if (this.owed) return this.mode === "calm" ? [] : s.hand.filter((c) => jarStacks(c, this.top));
    if (this.drawn !== null) return [this.drawn];
    return s.hand.filter((c) => jarFits(c, this.top, this.taste));
  }

  private toMove() {
    if (this.moves >= Math.max(MIN_MOVES, MAX_LAPS * this.seats.length)) return this.toRound(null);
    const every = this.mode === "calm" ? Infinity : this.mode === "wild" ? Math.max(5, this.seats.length) : Math.max(8, this.seats.length * 2);
    if (!this.owed && this.calm >= every) return this.toGran();
    this.drawn = null;
    this.wait();
  }

  /** Чекаємо на того, чий хід */
  private wait() {
    const s = this.me;
    const can = this.playable(s);
    let ms = this.drawn !== null ? JAR_TIMING.drawn : can.length ? JAR_TIMING.move : JAR_TIMING.stuck;
    if (this.hurry > 0) ms /= 2;
    if (!this.player(s.id)?.connected) ms = Math.min(ms, JAR_TIMING.away);
    this.enter("play", ms, () => (this.drawn !== null ? this.keep() : this.take()));
    if (this.isBot(s.id))
      this.later((900 + this.ctx.random() * 1300) / speed, () => {
        if (!can.length) return this.take();
        // Узяту банку без смаку часом варто притримати
        if (this.drawn !== null && jarWild(this.drawn) && s.hand.length > 3 && this.ctx.random() < 0.6) return this.keep();
        this.botPlay(s, can);
      });
    // Боти теж уміють лізти без черги
    for (const b of this.seats) {
      const j = b !== s && this.isBot(b.id) ? this.jumps(b) : [];
      if (j.length && this.ctx.random() < 0.45) this.later((500 + this.ctx.random() * 900) / speed, () => this.play(b, j[0], undefined, true));
    }
  }

  private botPlay(s: JarPlayer, can: number[]) {
    const c = jarBotPlay(can, s.hand, this.seats[this.ahead()].hand.length, Math.max(...this.seats.map((x) => x.hand.length)), this.ctx.random);
    this.play(s, c, jarBotTaste(s.hand.filter((x) => x !== c), this.ctx.random));
  }

  /** Чим можна влізти не в свою чергу: точно така сама банка */
  private jumps(s: JarPlayer): number[] {
    if (this.mode !== "wild" || this.phase !== "play" || this.busy || this.owed || s === this.me || jarWild(this.top)) return [];
    return s.hand.filter((c) => jarSame(c, this.top));
  }

  private play(s: JarPlayer, jar: number, taste?: JarTaste, jump = false) {
    if (jump) {
      this.at = this.seats.indexOf(s);
      s.stats.jumps++;
    }
    this.drawn = null;
    s.hand = s.hand.filter((c) => c !== jar);
    this.pile.push(jar);
    this.taste = JARS[jar].taste ?? taste ?? jarBotTaste(s.hand, this.ctx.random);
    this.moves++;
    this.calm++;
    if (this.hurry > 0) this.hurry--;
    const kind = JARS[jar].n;
    let step = 1;
    let big = false;
    let to: string | null = null;
    let count = 0;
    if (kind === "turn") {
      this.dir = -this.dir as 1 | -1;
      // Удвох перекрут повертає хід тому ж
      if (this.seats.length === 2) step = 2;
    } else if (kind === "skip") {
      to = this.seats[this.ahead()].id;
      step = 2;
      big = true;
    } else if (kind === "two" || kind === "gran") {
      this.owed += kind === "two" ? 2 : 4;
      s.stats.given += kind === "two" ? 2 : 4;
      to = this.seats[this.ahead()].id;
      count = this.owed;
      big = kind === "gran";
    }
    // Полиця порожня: раунд скінчено, хоч би що було на етикетці
    if (!s.hand.length) {
      this.say("play", s.id, { to, jar, count, jump });
      return this.pause(JAR_TIMING.big, () => this.toRound(s));
    }
    if (kind === "treat") {
      for (const x of this.seats) if (x !== s) count += this.give(x, 1).length;
      s.stats.given += count;
      big = true;
    } else if (kind === "draft") {
      const hands = this.seats.map((x) => x.hand);
      const n = this.seats.length;
      this.seats.forEach((x, i) => (x.hand = hands[(((i - this.dir) % n) + n) % n]));
      for (const x of this.seats) x.last = x.hand.length === 1;
      big = true;
    }
    this.say("play", s.id, { to, jar, count, jump });
    const next = () => {
      this.at = this.ahead(step);
      this.toMove();
    };
    this.pause(big ? JAR_TIMING.big : JAR_TIMING.fly, () => (s.hand.length === 1 && kind !== "draft" ? this.toShout(s, next) : next()));
  }

  /** Узяти: борг цілком або одну банку */
  private take() {
    const s = this.me;
    const owed = this.owed;
    const got = this.give(s, owed || 1);
    this.owed = 0;
    this.moves++;
    this.calm++;
    if (this.hurry > 0) this.hurry--;
    this.say("take", s.id, { count: got.length });
    const next = () => {
      this.at = this.ahead();
      this.toMove();
    };
    if (!owed && got.length && jarFits(got[0], this.top, this.taste))
      return this.pause(JAR_TIMING.fly, () => {
        this.drawn = got[0];
        this.wait();
      });
    this.pause(got.length > 2 ? JAR_TIMING.big : JAR_TIMING.fly, next);
  }

  private keep() {
    this.say("keep", this.me.id);
    this.drawn = null;
    this.at = this.ahead();
    this.toMove();
  }

  // ---------- «Остання!» ----------

  private then: (() => void) | null = null;
  private toShout(s: JarPlayer, next: () => void) {
    this.shout = { id: s.id, catch: false };
    this.then = next;
    this.enter("shout", JAR_TIMING.shout, () => this.endShout("safe", s.id));
    this.later(JAR_TIMING.lag, () => {
      if (!this.shout) return;
      this.shout.catch = true;
      this.publish();
    });
    if (this.isBot(s.id)) this.later((600 + this.ctx.random() * 1700) / speed, () => this.endShout("safe", s.id));
    // Хто відключився, того не ловимо
    if (!this.player(s.id)?.connected) this.later(JAR_TIMING.lag * 0.9, () => this.endShout("safe", s.id));
    for (const b of this.seats)
      if (b !== s && this.isBot(b.id) && this.ctx.random() < 0.55) this.later(JAR_TIMING.lag + (500 + this.ctx.random() * 2200) / speed, () => this.endShout("caught", b.id));
  }

  private endShout(how: "safe" | "caught", by: string) {
    const s = this.shout && this.seat(this.shout.id);
    const next = this.then;
    if (!s || !next) return;
    this.shout = null;
    this.then = null;
    if (how === "caught") {
      this.give(s, JAR.fine);
      s.stats.fines++;
      this.seat(by)!.stats.catches++;
      this.say("caught", s.id, { to: by, count: JAR.fine });
    } else {
      s.last = true;
      this.say("safe", s.id);
    }
    this.phase = "play";
    this.pause(how === "caught" ? JAR_TIMING.big : JAR_TIMING.fly, next);
  }

  // ---------- Бабуся ----------

  private toGran() {
    this.calm = 0;
    const by = [...this.seats].sort((a, b) => a.hand.length - b.hand.length);
    const least = by[0];
    const most = by[by.length - 1];
    const eaters = (t: JarTaste) => this.seats.filter((s) => s.hand.length > 1 && s.hand.some((c) => JARS[c].taste === t));
    const food = TASTES.filter((t) => eaters(t).length);
    const moods: GranMood[] = ["season", "hurry"];
    if (food.length) moods.push("eat", "eat");
    if (by[1].hand.length > least.hand.length) moods.push("gift");
    if (most.hand.length - least.hand.length >= 5) moods.push("share");
    const mood = albPick(this.ctx, moods.filter((m) => m !== this.lastMood))!;
    this.lastMood = mood;
    const g: NonNullable<JarPublic["gran"]> = { mood, taste: null, a: null, b: null };
    if (mood === "eat") {
      g.taste = albPick(this.ctx, food)!;
      for (const s of eaters(g.taste)) {
        const c = s.hand.find((x) => JARS[x].taste === g.taste)!;
        s.hand = s.hand.filter((x) => x !== c);
        // З'їдена банка йде під стіл: ще повернеться в комору
        this.pile.unshift(c);
        s.last = s.hand.length === 1;
      }
    } else if (mood === "season") {
      g.taste = albPick(
        this.ctx,
        TASTES.filter((t) => t !== this.taste),
      )!;
      this.taste = g.taste;
    } else if (mood === "gift") {
      g.a = least.id;
      this.give(least, 2);
    } else if (mood === "share") {
      g.a = most.id;
      g.b = least.id;
      const two = shuffle(most.hand, this.ctx.random).slice(0, 2);
      most.hand = most.hand.filter((c) => !two.includes(c));
      least.hand = jarSort([...least.hand, ...two]);
      least.last = false;
    } else this.hurry = this.seats.length;
    this.gran = g;
    this.enter("gran", JAR_TIMING.gran, () => {
      this.gran = null;
      this.toMove();
    });
  }

  // ---------- Дії ----------

  onAction(id: string, raw: unknown) {
    const a = raw as JarAction | null;
    const s = this.seat(id);
    if (!a || typeof a !== "object" || this.busy || !s) return;
    if (this.phase === "shout" && this.shout) {
      if (a.t === "shout" && id === this.shout.id) this.endShout("safe", id);
      else if (a.t === "catch" && id !== this.shout.id && this.shout.catch) this.endShout("caught", id);
      return;
    }
    if (this.phase !== "play") return;
    if (a.t === "play") {
      const taste = TASTES.includes(a.taste as JarTaste) ? a.taste : undefined;
      if (s === this.me && this.playable(s).includes(a.jar)) {
        // Банка без смаку чекає, поки смак оберуть
        if (jarWild(a.jar) && taste === undefined && s.hand.length > 1) return;
        this.play(s, a.jar, taste);
      } else if (this.jumps(s).includes(a.jar)) this.play(s, a.jar, undefined, true);
    } else if (s === this.me) {
      if (a.t === "take" && this.drawn === null) this.take();
      else if (a.t === "keep" && this.drawn !== null) this.keep();
    }
  }

  onConnectionChange(id: string) {
    // Чий хід, той зник: не змушуємо решту чекати весь годинник
    const left = this.timer ? this.timer.endsAt - this.ctx.now() : 0;
    if (!this.busy && this.phase === "play" && this.me?.id === id && !this.player(id)?.connected && left > JAR_TIMING.away) return this.wait();
    this.publish();
  }

  // ---------- Кінець ----------

  private toRound(winner: JarPlayer | null) {
    Object.assign(this, { owed: 0, drawn: null, hurry: 0, shout: null });
    if (winner) winner.stats.wins++;
    const left = this.seats.map((s) => s.hand.length);
    const pts = jarPoints(left, this.round);
    this.board = this.seats.map((s, i) => ({ id: s.id, left: left[i], points: pts[i] })).sort((a, b) => a.left - b.left);
    for (const b of this.board) if (b.points) this.ctx.addScore(b.id, b.points);
    this.at = left.indexOf(Math.max(...left));
    this.enter("round", JAR_TIMING.round, () => (this.round < JAR.top.length ? this.deal() : this.finish()));
  }

  private finish() {
    const add = (k: keyof JarPlayer["stats"], min: number, emoji: string, title: string, text: (n: number) => string) => {
      const top = [...this.seats].sort((a, b) => b.stats[k] - a.stats[k])[0];
      if (top.stats[k] >= min) this.awards.push({ id: k, emoji, title, playerId: top.id, text: text(top.stats[k]) });
    };
    add("given", 4, "🥄", "Щедра добавка", (n) => `банок підкинуто іншим: ${n}`);
    add("taken", 6, "🫙", "Запаси на зиму", (n) => `банок узято з комори: ${n}`);
    add("catches", 1, "👂", "Чуйне вухо", (n) => `спіймано мовчунів: ${n}`);
    add("jumps", 2, "🐇", "Без черги", (n) => `влізань зі своєю банкою: ${n}`);
    if (this.awards.length < 3) add("fines", 1, "🤐", "Рот на кришці", (n) => `забуто крикнути «Остання!»: ${n}`);
    this.enter("final", null);
  }

  // ---------- Альбатрос ----------

  /** Цупить банку з чиєїсь полиці: шкода й подарунок водночас */
  albatross(): AlbPlan | null {
    if (this.phase !== "play" || this.busy || !albHasTime(this.ctx, this.timer, 800)) return null;
    const s = albPick(
      this.ctx,
      this.seats.filter((x) => x.hand.length > 3 && x !== this.me),
    );
    if (!s) return null;
    this.ctx.schedule(ALB_CONTACT_MS, () => {
      if (this.phase !== "play" || s.hand.length < 3) return;
      const c = albPick(this.ctx, s.hand)!;
      s.hand = s.hand.filter((x) => x !== c);
      this.pile.unshift(c);
      this.publish();
    });
    return { kind: "grab", phone: null, el: `jar-shelf-${s.id}`, loot: "🫙", say: `Птах поцупив банку з полиці! ${this.player(s.id)?.name ?? ""}: на одну менше, і навіть не соромно.` };
  }

  // ---------- Стан ----------

  private publish() {
    const live = !this.busy && this.phase === "play";
    this.ctx.setPublic({
      phase: this.phase,
      mode: this.mode,
      adult: !!this.ctx.adult,
      timer: this.timer,
      serverNow: this.ctx.now(),
      round: this.round,
      rounds: JAR.top.length,
      seats: this.seats.map((s) => ({ id: s.id, hand: s.hand.length, last: s.last && s.hand.length === 1 })),
      dir: this.dir,
      turn: this.phase === "play" || this.phase === "deal" ? this.me.id : null,
      top: this.top ?? null,
      under: this.pile.slice(-4, -1),
      taste: this.taste,
      owed: this.owed,
      stock: this.stock.length,
      event: this.event,
      shout: this.shout,
      gran: this.gran,
      hurry: this.hurry,
      board: this.board,
      awards: this.awards,
    });
    for (const s of this.seats) {
      const mine = live && s === this.me;
      this.ctx.setPrivate(s.id, {
        hand: s.hand,
        can: mine ? this.playable(s) : [],
        step: this.shout ? (this.shout.id === s.id ? "shout" : this.shout.catch ? "catch" : null) : !mine ? null : this.drawn !== null ? "drawn" : this.owed ? "answer" : "move",
        drawn: mine ? this.drawn : null,
        jump: this.jumps(s),
      });
    }
  }
}

export const jarsGame: GameDefinition = { info: getGame("jars")!, create: (ctx) => new JarsGame(ctx) };
