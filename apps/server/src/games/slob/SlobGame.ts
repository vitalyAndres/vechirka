import {
  ALB_CONTACT_MS,
  SLOB,
  getGame,
  slobBeats,
  slobDeck,
  slobFits,
  slobPoints,
  slobRank,
  slobSort,
  slobSuit,
  slobWord,
  type AlbPlan,
  type SlobAction,
  type SlobCard,
  type SlobEvent,
  type SlobMode,
  type SlobPhase,
  type SlobPrivate,
  type SlobPublic,
  type SlobSuit,
} from "@vechirka/shared";
import { albHasTime, albPick } from "../albatross.ts";
import type { GameContext, GameDefinition, GameInstance, HallWager } from "../types.ts";
import { shuffle } from "../util.ts";
import { slobBotMove, slobBotPut } from "./bot.ts";

/** Тривалості, мс */
export const SLOB_TIMING = {
  intro: 16_000,
  deal: 4200,
  /** Час потягнути карту й час обрати, куди її класти */
  pull: 7000,
  put: 12_000,
  /** Карта лягає сама, коли обирати нема з чого */
  fly: 1100,
  trump: 6000,
  /** Хід у другому етапі */
  move: 25_000,
  /** Крити нічим: довго думати нема над чим */
  stuck: 7000,
  /** Того, хто відключився, довго не чекаємо */
  away: 2500,
  /** Побита стопка мить лежить на столі */
  sweep: 1500,
  /** Пауза після ходу, щоб карта долетіла */
  gap: 750,
  loser: 6500,
};
const speed = Number(process.env.GAME_SPEED) || 1;
if (speed !== 1) for (const k of Object.keys(SLOB_TIMING) as (keyof typeof SLOB_TIMING)[]) SLOB_TIMING[k] /= speed;

/** Стільки кіл поспіль самі лише «забираю» — і крити стає обов'язково, інакше партія не скінчиться ніколи */
const LAZY_LAPS = 4;
const MAX_LAPS = 10;

export interface SlobPlayer {
  id: string;
  closed: SlobCard[];
  /** Які із закритих засвітив альбатрос */
  seen: SlobCard[];
  stack: SlobCard[];
  hand: SlobCard[];
  /** Найменше карт, що було в руках у цій половині гри */
  low: number;
  place: number | null;
  stats: { gifts: number; got: number; takes: number; beats: number };
}

export class SlobGame implements GameInstance {
  private mode: SlobMode;
  private phase: SlobPhase = "intro";
  private timer: SlobPublic["timer"] = null;
  private cancel: (() => void) | null = null;
  private botTimer: (() => void) | null = null;
  readonly seats: SlobPlayer[] = [];
  private stock: SlobCard[] = [];
  private at = 0;
  private drawn: SlobCard | null = null;
  private lastDrawer = 0;
  private trump: SlobSuit | null = null;
  private trumpCard: SlobCard | null = null;
  private pile: { card: SlobCard; by: string }[] = [];
  private swept = false;
  private discard = 0;
  /** Карта летить: ходити ще не можна */
  private busy = false;
  /** Ходів від останнього «бито» і ходів, відколи нічия рука не меншала */
  private idle = 0;
  private stale = 0;
  private event: SlobEvent | null = null;
  private eventN = 0;
  private places = 0;
  private loser: string | null = null;
  private awards: SlobPublic["awards"] = [];

  constructor(private ctx: GameContext<SlobPublic, SlobPrivate>) {
    this.mode = ctx.mode === "d52" ? "d52" : "d36";
  }

  start() {
    const deck = shuffle(slobDeck(this.mode), this.ctx.random);
    for (const p of shuffle(this.ctx.players(), this.ctx.random).slice(0, SLOB.maxPlayers))
      this.seats.push({ id: p.id, closed: [], seen: [], stack: [], hand: [], low: Infinity, place: null, stats: { gifts: 0, got: 0, takes: 0, beats: 0 } });
    // Здавач — перше місце. По дві закриті, потім по одній відкритій
    for (let k = 0; k < SLOB.closed; k++) for (const s of this.fromLeft()) s.closed.push(deck.pop()!);
    for (const s of this.fromLeft()) s.stack.push(deck.pop()!);
    this.stock = deck;
    this.enter("intro", SLOB_TIMING.intro, () =>
      this.enter("deal", SLOB_TIMING.deal, () => {
        this.at = 1 % this.seats.length;
        this.toPull();
      }),
    );
  }

  dispose() {
    this.cancel?.();
    this.botTimer?.();
    this.cancel = this.botTimer = null;
  }

  private fromLeft() {
    return [...this.seats.slice(1), this.seats[0]];
  }
  private get me() {
    return this.seats[this.at];
  }
  private player(id: string) {
    return this.ctx.players().find((p) => p.id === id);
  }
  private active() {
    return this.seats.filter((s) => s.place === null);
  }

  private enter(phase: SlobPhase, ms: number | null, then?: () => void) {
    this.cancel?.();
    this.botTimer?.();
    this.cancel = this.botTimer = null;
    this.phase = phase;
    this.timer = ms === null ? null : { endsAt: this.ctx.now() + ms, duration: ms };
    if (ms !== null && then) this.cancel = this.ctx.schedule(ms, then);
    this.publish();
  }
  /** Коротка пауза на політ карти: годинника не видно, кнопок нема */
  private pause(ms: number, then: () => void) {
    this.busy = true;
    this.cancel?.();
    this.botTimer?.();
    this.botTimer = null;
    this.timer = null;
    this.cancel = this.ctx.schedule(ms, () => {
      this.busy = false;
      then();
    });
    this.publish();
  }
  private bot(ms: number, fn: () => void) {
    if (this.player(this.me.id)?.bot) this.botTimer = this.ctx.schedule(ms / speed, fn);
  }
  private wait(ms: number) {
    return this.player(this.me.id)?.connected ? ms : Math.min(ms, SLOB_TIMING.away);
  }

  // ---------- Перший етап: стопки ----------

  private toPull() {
    this.enter("draw", this.wait(SLOB_TIMING.pull), () => this.pull());
    this.bot(700 + this.ctx.random() * 700, () => this.pull());
  }

  /** Куди лягає карта: на будь-яку стопку, яку вона продовжує, а якщо таких нема — на свою */
  private targets(): SlobPlayer[] {
    if (this.drawn === null) return [];
    const fit = this.seats.filter((s) => slobFits(this.drawn!, s.stack[s.stack.length - 1]));
    return fit.length ? fit : [this.me];
  }

  private pull() {
    this.drawn = this.stock.pop()!;
    if (!this.stock.length) {
      this.trumpCard = this.drawn;
      this.lastDrawer = this.at;
    }
    const to = this.targets();
    if (to.length === 1) return this.pause(SLOB_TIMING.fly, () => this.put(to[0]));
    this.enter("draw", this.wait(SLOB_TIMING.put), () => this.put(slobBotPut(this.drawn!, to, this.me, this.ctx.random)));
    this.bot(1500 + this.ctx.random() * 1200, () => this.put(slobBotPut(this.drawn!, to, this.me, this.ctx.random)));
  }

  private put(to: SlobPlayer) {
    const card = this.drawn!;
    const gift = to !== this.me;
    this.drawn = null;
    to.stack.push(card);
    if (gift) {
      this.me.stats.gifts++;
      to.stats.got++;
    }
    this.event = { n: ++this.eventN, kind: gift ? "gift" : "own", by: this.me.id, to: to.id, card, after: null };
    this.pause(SLOB_TIMING.gap, () => {
      if (!this.stock.length) return this.toTrump();
      this.at = (this.at + 1) % this.seats.length;
      this.toPull();
    });
  }

  private toTrump() {
    const suit = slobSuit(this.trumpCard!);
    this.trump = suit === 0 ? null : suit;
    for (const s of this.seats) {
      s.hand = slobSort(s.stack, this.trump);
      s.stack = [];
    }
    this.at = this.firstMover();
    this.event = null;
    this.enter("trump", SLOB_TIMING.trump, () => this.toMove());
  }

  /** Найменший козир у руках; без козирів — той, хто взяв останню карту з колоди */
  private firstMover(): number {
    if (this.trump === null) return this.lastDrawer;
    let best = this.lastDrawer;
    let low = Infinity;
    this.seats.forEach((s, i) => {
      for (const c of s.hand)
        if (slobSuit(c) === this.trump && slobRank(c) < low) {
          low = slobRank(c);
          best = i;
        }
    });
    return best;
  }

  // ---------- Другий етап: розіграш ----------

  private top() {
    return this.pile.length ? this.pile[this.pile.length - 1].card : null;
  }
  private playable(s: SlobPlayer): SlobCard[] {
    const top = this.top();
    return top === null ? s.hand : s.hand.filter((c) => slobBeats(c, top, this.trump));
  }
  /** Скільки карт поспіль дають «бито»: по одній від кожного, а коли довго ніяк — що коло, то на одну менше */
  private need() {
    const n = this.active().length;
    return Math.max(2, Math.min(n, SLOB.sweep) - Math.floor(this.idle / Math.max(1, n)));
  }
  private mustBeat() {
    return this.idle >= LAZY_LAPS * this.active().length;
  }

  private toMove() {
    const can = this.playable(this.me);
    const auto = () => {
      const c = slobBotMove(this.me.hand, this.playable(this.me), this.top(), this.trump, () => 1);
      if (c === null) this.take();
      else this.play(c);
    };
    this.enter("play", this.wait(can.length ? SLOB_TIMING.move : SLOB_TIMING.stuck), auto);
    this.bot(1300 + this.ctx.random() * 1500, () => {
      const c = slobBotMove(this.me.hand, this.playable(this.me), this.top(), this.trump, this.mustBeat() ? () => 1 : this.ctx.random);
      if (c === null) this.take();
      else this.play(c);
    });
  }

  private nextActive() {
    for (let i = 1; i <= this.seats.length; i++) {
      const k = (this.at + i) % this.seats.length;
      if (this.seats[k].place === null) return k;
    }
    return this.at;
  }

  private play(card: SlobCard) {
    const s = this.me;
    const lead = !this.pile.length;
    if (!lead) s.stats.beats++;
    const need = this.need();
    s.hand = s.hand.filter((c) => c !== card);
    this.pile.push({ card, by: s.id });
    const swept = this.pile.length >= need;
    const after = this.refill(s);
    this.idle = swept || after ? 0 : this.idle + 1;
    this.stale = swept || after || s.hand.length < s.low ? 0 : this.stale + 1;
    s.low = Math.min(s.low, s.hand.length || Infinity);
    this.event = { n: ++this.eventN, kind: lead ? "lead" : "beat", by: s.id, to: null, card, after };
    if (this.active().length <= 1) return this.pause(SLOB_TIMING.sweep, () => this.toLoser(this.active()[0] ?? null));
    this.swept = swept;
    this.pause(swept ? SLOB_TIMING.sweep : SLOB_TIMING.gap, () => {
      if (swept) {
        // Бито: далі заходить той, хто побив останнім (або наступний, якщо карт уже нема)
        this.discard += this.pile.length;
        this.pile = [];
        this.swept = false;
        if (s.place !== null) this.at = this.nextActive();
      } else this.at = this.nextActive();
      this.toMove();
    });
  }

  /** Руки порожні: спершу в гру йдуть дві закриті карти, а коли й тих нема — вільно */
  private refill(s: SlobPlayer): SlobEvent["after"] {
    if (s.hand.length) return null;
    if (s.closed.length) {
      s.hand = slobSort(s.closed, this.trump);
      s.closed = [];
      s.seen = [];
      s.low = Infinity;
      return "closed";
    }
    s.place = ++this.places;
    this.ctx.addScore(s.id, slobPoints(s.place, this.seats.length));
    return "out";
  }

  private take() {
    const s = this.me;
    const { card } = this.pile.pop()!;
    s.hand = slobSort([...s.hand, card], this.trump);
    s.stats.takes++;
    this.idle++;
    this.stale++;
    this.event = { n: ++this.eventN, kind: "take", by: s.id, to: null, card, after: null };
    this.pause(SLOB_TIMING.gap, () => {
      if (this.stale >= MAX_LAPS * this.active().length) {
        // Карти ходять по колу й нікого не меншає: програє найповніша рука
        const load = (x: SlobPlayer) => x.hand.length + x.closed.length;
        const rest = this.active().sort((a, b) => load(a) - load(b));
        for (const x of rest.slice(0, -1)) {
          x.place = ++this.places;
          this.ctx.addScore(x.id, slobPoints(x.place, this.seats.length));
        }
        return this.toLoser(rest[rest.length - 1]);
      }
      this.at = this.nextActive();
      this.toMove();
    });
  }

  // ---------- Дії ----------

  onAction(id: string, raw: unknown) {
    const a = raw as SlobAction | null;
    if (!a || typeof a !== "object" || this.busy || this.me?.id !== id) return;
    if (this.phase === "draw") {
      if (a.t === "pull" && this.drawn === null) this.pull();
      else if (a.t === "put" && this.drawn !== null) {
        const to = this.targets().find((s) => s.id === a.to);
        if (to) this.put(to);
      }
    } else if (this.phase === "play") {
      const can = this.playable(this.me);
      if (a.t === "play" && can.includes(a.card)) this.play(a.card);
      else if (a.t === "take" && this.pile.length && !(this.mustBeat() && can.length)) this.take();
    }
  }

  onConnectionChange(id: string) {
    // Чий хід, той зник: не змушуємо решту чекати весь годинник
    const left = this.timer ? this.timer.endsAt - this.ctx.now() : 0;
    if (!this.busy && this.me?.id === id && !this.player(id)?.connected && (this.phase === "draw" || this.phase === "play") && left > SLOB_TIMING.away) {
      if (this.phase === "play") this.toMove();
      else if (this.drawn === null) this.toPull();
      else {
        const to = this.targets();
        this.enter("draw", SLOB_TIMING.away, () => this.put(slobBotPut(this.drawn!, to, this.me, this.ctx.random)));
      }
      return;
    }
    this.publish();
  }

  /** Хто вже вільний, той ставить, хто лишиться з картами */
  wager(): HallWager | null {
    if (this.phase !== "play" && this.phase !== "loser") return null;
    const free = this.seats.filter((s) => s.place !== null).map((s) => s.id);
    if (!free.length || this.seats.length < 4) return null;
    const left = this.active();
    return {
      key: "slob-loser",
      title: "Хто лишиться з картами?",
      options: this.seats.filter((s) => s.place === null || this.phase === "loser").map((s) => ({ id: s.id, label: this.player(s.id)?.name ?? "?", emoji: "" })),
      bettors: free,
      points: SLOB.bet,
      open: this.phase === "play" && left.length > 2,
      timer: null,
      quiet: true,
      result: this.phase === "loser" ? (this.loser ? [this.loser] : []) : null,
    };
  }

  // ---------- Кінець ----------

  private toLoser(s: SlobPlayer | null) {
    this.loser = s?.id ?? null;
    if (s) s.place = this.seats.length;
    this.swept = false;
    this.enter("loser", SLOB_TIMING.loser, () => this.finish());
  }

  private finish() {
    const add = (id: string, emoji: string, title: string, playerId: string | undefined, text: string) => playerId && this.awards.push({ id, emoji, title, playerId, text });
    const best = (k: keyof SlobPlayer["stats"], min: number) => {
      const top = [...this.seats].sort((a, b) => b.stats[k] - a.stats[k])[0];
      return top.stats[k] >= min ? top : undefined;
    };
    const word = slobWord(!!this.ctx.adult);
    const loser = this.seats.find((s) => s.id === this.loser);
    add("loser", "🃏", word, loser?.id, "звання чесно здобуте, картами підтверджене");
    const kind = best("gifts", 2);
    add("gifts", "🎁", "Щедра рука", kind?.id, `карт підкинуто сусідам: ${kind?.stats.gifts}`);
    const greedy = best("takes", 3);
    add("takes", "🧲", "Усе в дім", greedy?.id, `карт забрано зі столу: ${greedy?.stats.takes}`);
    const hero = best("beats", 3);
    add("beats", "🥊", "Кроє не дивлячись", hero?.id, `побитих карт: ${hero?.stats.beats}`);
    this.enter("final", null);
  }

  // ---------- Альбатрос ----------

  /** Перевертає чиюсь закриту карту: тепер її бачать усі */
  albatross(): AlbPlan | null {
    if ((this.phase !== "draw" && this.phase !== "play") || (this.timer && !albHasTime(this.ctx, this.timer, 500))) return null;
    const s = albPick(
      this.ctx,
      this.seats.filter((x) => x.closed.length > x.seen.length),
    );
    if (!s) return null;
    this.ctx.schedule(ALB_CONTACT_MS, () => {
      const card = s.closed.find((c) => !s.seen.includes(c));
      if (card === undefined || (this.phase !== "draw" && this.phase !== "play")) return;
      s.seen.push(card);
      this.publish();
    });
    return { kind: "peck", phone: null, el: `slob-closed-${s.id}`, pecks: 2, say: `Птах перевернув закриту карту! ${this.player(s.id)?.name ?? ""}: таємниці більше нема.` };
  }

  // ---------- Стан ----------

  private publish() {
    const live = !this.busy && (this.phase === "draw" || this.phase === "play");
    this.ctx.setPublic({
      phase: this.phase,
      mode: this.mode,
      adult: !!this.ctx.adult,
      timer: this.timer,
      serverNow: this.ctx.now(),
      dealer: this.seats[0].id,
      seats: this.seats.map((s) => ({ id: s.id, closed: s.closed.map((c) => (s.seen.includes(c) || this.phase === "loser" ? c : null)), stack: s.stack, hand: s.hand.length, place: s.place })),
      turn: ["draw", "trump", "play"].includes(this.phase) ? this.me.id : null,
      stock: this.stock.length,
      drawn: this.drawn,
      targets: this.targets().map((s) => s.id),
      trump: this.trump,
      // Під час першого етапу остання карта ще летить: козир оголосять згодом
      trumpCard: ["trump", "play", "loser", "final"].includes(this.phase) ? this.trumpCard : null,
      pile: this.pile,
      need: this.need(),
      swept: this.swept,
      discard: this.discard,
      event: this.event,
      loser: this.loser,
      leftover: this.phase === "loser" ? this.seats.filter((s) => s.id === this.loser).flatMap((s) => [...s.hand, ...s.closed]) : [],
      awards: this.awards,
    });
    for (const s of this.seats) {
      const mine = live && s === this.me;
      const play = this.phase === "play";
      const can = mine && play ? this.playable(s) : [];
      this.ctx.setPrivate(s.id, {
        hand: s.hand,
        can,
        step: !mine ? null : play ? (this.pile.length ? "beat" : "lead") : this.drawn === null ? "pull" : "put",
        forced: mine && play && this.pile.length > 0 && can.length > 0 && this.mustBeat(),
      });
    }
  }
}

export const slobGame: GameDefinition = { info: getGame("slob")!, create: (ctx) => new SlobGame(ctx) };
