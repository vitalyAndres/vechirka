import {
  PIE_BET_BOOM,
  PIE_BET_SAFE,
  PIE_CHERRY_POINTS,
  PIE_DEFUSE_POINTS,
  PIE_PEEK,
  PIE_PLACE_POINTS,
  PIE_PLAYABLE,
  PIE_SLICE_POINTS,
  getGame,
  type PieAction,
  type PieAward,
  type PieBet,
  type PieCardId,
  type PieLogItem,
  type PieMode,
  type PiePhase,
  type PiePlay,
  type PiePrivate,
  PIE_MORE_POINTS,
  type PiePublic,
  type PieSlice,
} from "@vechirka/shared";
import type { GameContext, GameDefinition, GameInstance } from "../types.ts";
import { shuffle } from "../util.ts";

/** Тривалості фаз, мс */
export const PIE_TIMING = {
  intro: 16_000,
  deal: 7000,
  turn: 20_000,
  /** «Гостра кухня» й «Кексик» */
  turnFast: 12_000,
  /** Їдока немає на зв'язку — кусає майже одразу */
  turnAway: 4000,
  /** Вікно для Відмовки; кожна Відмовка відкриває його знову */
  react: 3800,
  act: 2000,
  eat: 2100,
  slice: 1900,
  /** Скільки думати, чи брати ще шматочок */
  offer: 3400,
  defuse: 12_000,
  boom: 4800,
  roundEnd: 8000,
  /** Скільки лишається їдокові після «Бу!» */
  boo: 5000,
};

const speed = Number(process.env.GAME_SPEED) || 1;
if (speed !== 1) for (const k of Object.keys(PIE_TIMING) as (keyof typeof PIE_TIMING)[]) PIE_TIMING[k] /= speed;

interface Recipe {
  rounds: number;
  hand: number;
  /** Начинок (карт і вишень) у пирозі */
  fill: (n: number) => number;
  crackers: (n: number) => number;
  spareExt: (n: number) => number;
}

export const PIE_RECIPES: Record<PieMode, Recipe> = {
  classic: { rounds: 2, hand: 4, fill: (n) => Math.round(4 + n * 1.5), crackers: (n) => n - 1, spareExt: (n) => Math.ceil(n / 4) },
  hot: { rounds: 2, hand: 4, fill: (n) => Math.round(4 + n * 1.25), crackers: (n) => n - 1 + Math.ceil(n / 2), spareExt: (n) => Math.floor(n / 5) },
  quick: { rounds: 1, hand: 3, fill: (n) => 4 + n, crackers: (n) => n - 1, spareExt: () => 0 },
};

/** Частка вишеньок серед начинок */
const CHERRY_SHARE = 0.25;

/** Як часто трапляється кожна карта (вогнегасники кладемо окремо) */
const WEIGHTS: [PieCardId, number][] = [
  ["peek", 5],
  ["pass", 5],
  ["shuffle", 4],
  ["nope", 4],
  ["steal", 4],
  ["pepper", 3],
  ["spoon", 3],
];
const WEIGHT_SUM = WEIGHTS.reduce((a, [, w]) => a + w, 0);

/** Великій компанії вистачить одного пирога: він і так на десять хвилин */
export const PIE_BIG_TABLE = 6;

const LOG_MAX = 8;

interface Stats {
  defused: number;
  slices: number;
  cards: number;
  bets: number;
}

export class PieGame implements GameInstance {
  private phase: PiePhase = "intro";
  private mode: PieMode;
  private recipe: Recipe;
  private timer: { endsAt: number; duration: number } | null = null;
  private cancelTimer: (() => void) | null = null;

  private round = 0;
  private rounds = 1;
  private order: string[] = [];
  private out: string[] = [];
  private hands = new Map<string, PieCardId[]>();
  /** Пиріг: [0] — наступний шматок */
  private pie: PieSlice[] = [];
  private total = 0;
  /** Що кожен знає про верх пирога */
  private known = new Map<string, PieSlice[]>();

  private current: string | null = null;
  private eatsLeft = 0;
  private pepper: string | null = null;
  private play: PiePlay | null = null;
  private bite: { n: number; by: string; spoon: boolean; what: PieSlice; shown: boolean } | null = null;
  private bites = 0;
  private more = 0;
  private full = false;
  private gotCard: { player: string; card: PieCardId } | null = null;

  private bets = new Map<string, PieBet>();
  private betWinners: string[] = [];
  private booed = new Set<string>();
  private log: PieLogItem[] = [];

  private winner: string | null = null;
  private gained: Record<string, number> = {};
  private stats = new Map<string, Stats>();
  private awards: PieAward[] = [];

  constructor(private ctx: GameContext<PiePublic, PiePrivate>) {
    const m = ctx.mode;
    this.mode = m === "hot" || m === "quick" ? m : "classic";
    this.recipe = PIE_RECIPES[this.mode];
  }

  start() {
    this.order = shuffle(this.ctx.players(), this.ctx.random).map((p) => p.id);
    this.rounds = this.order.length >= PIE_BIG_TABLE ? 1 : this.recipe.rounds;
    this.enter("intro", PIE_TIMING.intro, () => this.startRound());
  }

  dispose() {
    this.cancelTimer?.();
    this.cancelTimer = null;
  }

  private enter(phase: PiePhase, duration: number | null, onTimeout?: () => void) {
    this.cancelTimer?.();
    this.cancelTimer = null;
    this.phase = phase;
    if (duration !== null && onTimeout) {
      this.timer = { endsAt: this.ctx.now() + duration, duration };
      this.cancelTimer = this.ctx.schedule(duration, onTimeout);
    } else this.timer = null;
    this.publish();
  }

  // ---------- Стіл ----------

  private player(id: string | null) {
    return this.ctx.players().find((p) => p.id === id);
  }

  private get alive(): string[] {
    return this.order.filter((id) => !this.out.includes(id));
  }

  private isAlive(id: string | null): id is string {
    return !!id && this.order.includes(id) && !this.out.includes(id);
  }

  private after(id: string | null): string | null {
    const from = id ? this.order.indexOf(id) : -1;
    for (let i = 1; i <= this.order.length; i++) {
      const c = this.order[(from + i) % this.order.length];
      if (c !== id && this.isAlive(c)) return c;
    }
    return null;
  }

  private hand(id: string): PieCardId[] {
    let h = this.hands.get(id);
    if (!h) this.hands.set(id, (h = []));
    return h;
  }

  /** Прибрати одну таку карту з руки; false — її там немає */
  private spend(id: string, card: PieCardId): boolean {
    const h = this.hand(id);
    const i = h.indexOf(card);
    if (i < 0) return false;
    h.splice(i, 1);
    return true;
  }

  private randomCard(): PieCardId {
    let r = this.ctx.random() * WEIGHT_SUM;
    for (const [id, w] of WEIGHTS) if ((r -= w) < 0) return id;
    return WEIGHTS[0][0];
  }

  private statsOf(id: string): Stats {
    let s = this.stats.get(id);
    if (!s) this.stats.set(id, (s = { defused: 0, slices: 0, cards: 0, bets: 0 }));
    return s;
  }

  private add(id: string, pts: number) {
    if (!this.player(id)) return;
    this.gained[id] = (this.gained[id] ?? 0) + pts;
    this.ctx.addScore(id, pts);
  }

  private note(item: PieLogItem) {
    this.log = [...this.log, item].slice(-LOG_MAX);
  }

  // ---------- Раунд ----------

  private startRound() {
    this.round++;
    // Новий пиріг починає той, хто з попереднього вибув першим
    const first = this.out[0] ?? null;
    const here = new Set(this.ctx.players().map((p) => p.id));
    this.order = this.order.filter((id) => here.has(id));
    // Гравці, що зайшли між пирогами, теж сідають за стіл
    for (const id of here) if (!this.order.includes(id)) this.order.push(id);
    if (first && this.order.includes(first)) {
      const i = this.order.indexOf(first);
      this.order = [...this.order.slice(i), ...this.order.slice(0, i)];
    }
    const n = this.order.length;
    const r = this.recipe;
    this.out = [];
    this.log = [];
    this.known.clear();
    this.bets.clear();
    this.betWinners = [];
    this.booed.clear();
    this.gained = {};
    this.winner = null;
    this.play = null;
    this.bite = null;
    this.pepper = null;
    this.gotCard = null;
    this.hands.clear();
    for (const id of this.order) this.hands.set(id, ["ext", ...Array.from({ length: r.hand }, () => this.randomCard())]);
    const fill = r.fill(n);
    const cherries = Math.round(fill * CHERRY_SHARE);
    this.pie = shuffle<PieSlice>(
      [
        ...Array.from({ length: r.crackers(n) }, () => "cracker" as const),
        ...Array.from({ length: r.spareExt(n) }, () => "ext" as const),
        ...Array.from({ length: cherries }, () => "cherry" as const),
        ...Array.from({ length: fill - cherries }, () => this.randomCard()),
      ],
      this.ctx.random,
    );
    this.total = this.pie.length;
    this.current = this.order[0] ?? null;
    this.eatsLeft = 1;
    this.enter("deal", PIE_TIMING.deal, () => this.toTurn());
  }

  /** Хід поточного їдока (або наступного, якщо своє вже з'їдено) */
  private toTurn() {
    // Хто зовсім вийшов із кімнати, того за столом уже нема
    for (const id of this.alive) if (!this.player(id)) this.knockOut(id);
    if (this.alive.length <= 1 || !this.pie.length) return this.endRound();
    if (!this.isAlive(this.current) || this.eatsLeft <= 0) {
      if (this.pepper === this.current) this.pepper = null;
      this.current = this.after(this.current);
      this.eatsLeft = 1;
    }
    this.play = null;
    this.bite = null;
    this.more = 0;
    const away = !this.player(this.current)?.connected;
    const fast = this.mode !== "classic";
    this.enter("turn", away ? PIE_TIMING.turnAway : fast ? PIE_TIMING.turnFast : PIE_TIMING.turn, () => this.takeBite(false));
  }

  // ---------- Карти ----------

  private playable(id: string): PieCardId[] {
    if (this.phase !== "turn" || id !== this.current || this.pepper === id) return [];
    const h = this.hand(id);
    return PIE_PLAYABLE.filter((c) => {
      if (!h.includes(c)) return false;
      if (c === "steal") return this.alive.some((o) => o !== id && this.hand(o).length > 0);
      if (c === "shuffle" || c === "spoon") return this.pie.length > 1;
      return true;
    });
  }

  private playCard(id: string, card: PieCardId, target?: string) {
    if (!this.playable(id).includes(card)) return;
    let aim: string | null = null;
    if (card === "steal") {
      if (!target || target === id || !this.isAlive(target) || !this.hand(target).length) return;
      aim = target;
    } else if (card === "pass" || card === "pepper") aim = this.after(id);
    this.spend(id, card);
    this.statsOf(id).cards++;
    this.gotCard = null;
    this.play = { by: id, card, target: aim, nopes: [] };
    this.enter("react", PIE_TIMING.react, () => this.resolve());
  }

  private canNope(id: string): boolean {
    if (this.phase !== "react" || !this.play || !this.isAlive(id) || !this.hand(id).includes("nope")) return false;
    // Скасовувати власну карту чи власну Відмовку немає сенсу
    const last = this.play.nopes[this.play.nopes.length - 1] ?? this.play.by;
    return last !== id;
  }

  private nope(id: string) {
    if (!this.canNope(id)) return;
    this.spend(id, "nope");
    this.statsOf(id).cards++;
    this.play!.nopes.push(id);
    this.enter("react", PIE_TIMING.react, () => this.resolve());
  }

  private resolve() {
    const p = this.play;
    if (!p) return this.toTurn();
    const cancelled = p.nopes.length % 2 === 1;
    this.note({ type: "card", by: p.by, card: p.card, target: p.target, cancelled });
    let next = () => this.toTurn();
    if (!cancelled) {
      switch (p.card) {
        case "peek":
          this.known.set(p.by, this.pie.slice(0, PIE_PEEK));
          break;
        case "shuffle":
          this.pie = shuffle(this.pie, this.ctx.random);
          this.known.clear();
          break;
        case "pass": {
          const to = this.isAlive(p.target) ? p.target : this.after(p.by);
          const plate = this.eatsLeft;
          next = () => {
            if (this.pepper === p.by) this.pepper = null;
            this.current = to;
            this.eatsLeft = plate + 1;
            this.toTurn();
          };
          break;
        }
        case "pepper":
          this.pepper = p.target;
          break;
        case "steal": {
          const h = p.target ? this.hand(p.target) : [];
          if (h.length) {
            const [card] = h.splice(Math.floor(this.ctx.random() * h.length), 1);
            this.hand(p.by).push(card);
            this.gotCard = { player: p.by, card };
          }
          break;
        }
        case "spoon":
          next = () => this.takeBite(true);
          break;
      }
    }
    this.enter("act", PIE_TIMING.act, next);
  }

  // ---------- Шматок ----------

  private takeBite(spoon: boolean) {
    const by = this.current;
    if (!this.isAlive(by) || !this.pie.length) return this.toTurn();
    const what = spoon ? this.pie.pop()! : this.pie.shift()!;
    for (const [id, k] of this.known) {
      if (!spoon) k.shift();
      // Ложкою з'їли шматок, про який хтось уже знав
      else if (k.length > this.pie.length) k.length = this.pie.length;
      if (!k.length) this.known.delete(id);
    }
    this.play = null;
    this.gotCard = null;
    this.betWinners = [];
    this.bite = { n: ++this.bites, by, spoon, what, shown: false };
    this.enter("eat", PIE_TIMING.eat, () => this.showBite());
  }

  private showBite() {
    const b = this.bite!;
    b.shown = true;
    this.settleBets(b.what === "cracker" ? "boom" : "safe");
    if (b.what === "cracker") {
      if (this.spend(b.by, "ext")) {
        this.statsOf(b.by).defused++;
        this.add(b.by, PIE_DEFUSE_POINTS);
        this.note({ type: "defuse", by: b.by });
        const away = !this.player(b.by)?.connected;
        return this.enter("defuse", away ? PIE_TIMING.act : PIE_TIMING.defuse, () => this.hide(Math.floor(this.ctx.random() * (this.pie.length + 1))));
      }
      this.note({ type: "boom", by: b.by });
      this.knockOut(b.by);
      return this.enter("boom", PIE_TIMING.boom, () => this.toTurn());
    }
    this.statsOf(b.by).slices++;
    if (b.what === "cherry") this.add(b.by, PIE_CHERRY_POINTS);
    else {
      this.add(b.by, PIE_SLICE_POINTS);
      this.hand(b.by).push(b.what);
      this.gotCard = { player: b.by, card: b.what };
    }
    this.note({ type: "slice", by: b.by, what: b.what === "cherry" ? "cherry" : "card" });
    this.full = false;
    if (this.more) this.add(b.by, PIE_MORE_POINTS[this.more - 1]);
    else this.eatsLeft--;
    this.enter("slice", this.canOffer() ? PIE_TIMING.offer : PIE_TIMING.slice, () => this.toTurn());
  }

  /** Своє з'їдено, петарда ще в пирозі — можна наважитися на ще один шматок за бали */
  private canOffer(): boolean {
    const b = this.bite;
    return !!b && !this.full && b.shown && b.what !== "cracker" && this.eatsLeft <= 0 && this.more < PIE_MORE_POINTS.length && this.pie.includes("cracker") && !!this.player(b.by)?.connected && this.isAlive(b.by);
  }

  private takeMore(id: string) {
    if (this.phase !== "slice" || this.bite?.by !== id || !this.canOffer()) return;
    this.more++;
    this.takeBite(false);
  }

  private hide(pos: number) {
    if (this.phase !== "defuse") return;
    const at = Math.max(0, Math.min(this.pie.length, Math.round(pos)));
    this.pie.splice(at, 0, "cracker");
    this.total = Math.max(this.total, this.pie.length);
    // Петарда десь у пирозі — усе підглянуте вже не точне
    this.known.clear();
    if (!this.more) this.eatsLeft--;
    this.toTurn();
  }

  private knockOut(id: string) {
    if (!this.isAlive(id)) return;
    this.out.push(id);
    this.hands.set(id, []);
    this.known.delete(id);
    if (this.pepper === id) this.pepper = null;
    if (id === this.current) this.eatsLeft = 0;
  }

  // ---------- Привиди кухні ----------

  private settleBets(result: PieBet) {
    this.betWinners = [];
    for (const [id, bet] of this.bets) {
      if (bet !== result) continue;
      this.betWinners.push(id);
      this.statsOf(id).bets++;
      this.add(id, result === "boom" ? PIE_BET_BOOM : PIE_BET_SAFE);
    }
    this.bets.clear();
  }

  private isGhost(id: string) {
    return this.out.includes(id) && !!this.player(id);
  }

  private get betting() {
    return this.phase === "turn" || this.phase === "react" || this.phase === "act" || this.phase === "eat";
  }

  private canBoo(id: string) {
    return this.phase === "turn" && this.isGhost(id) && !this.booed.has(id) && !!this.timer && this.timer.endsAt - this.ctx.now() > PIE_TIMING.boo;
  }

  private boo(id: string) {
    if (!this.canBoo(id) || !this.current) return;
    this.booed.add(id);
    this.note({ type: "boo", by: id, target: this.current });
    this.enter("turn", PIE_TIMING.boo, () => this.takeBite(false));
  }

  // ---------- Кінець раунду й гри ----------

  private endRound() {
    // Вижило кілька (пиріг скінчився) — перше місце ділять усі
    const alive = this.alive;
    this.winner = alive.length === 1 ? alive[0] : null;
    for (const id of alive) this.add(id, PIE_PLACE_POINTS[0]);
    [...this.out].reverse().forEach((id, i) => this.add(id, PIE_PLACE_POINTS[Math.min(alive.length + i, PIE_PLACE_POINTS.length - 1)]));
    this.current = null;
    this.play = null;
    this.bite = null;
    this.bets.clear();
    this.enter("roundEnd", PIE_TIMING.roundEnd, () => {
      if (this.round < this.rounds && this.ctx.players().length >= 2) this.startRound();
      else this.finish();
    });
  }

  private finish() {
    const top = (key: keyof Stats): [string, number] | null => {
      let best: [string, number] | null = null;
      for (const p of this.ctx.players()) {
        const v = this.stats.get(p.id)?.[key] ?? 0;
        if (v > 0 && (!best || v > best[1])) best = [p.id, v];
      }
      return best;
    };
    this.awards = [];
    const fireman = top("defused");
    if (fireman) this.awards.push({ id: "fireman", emoji: "🧯", title: "Пожежна охорона", playerId: fireman[0], text: `загашено петард: ${fireman[1]}` });
    const sweet = top("slices");
    if (sweet) this.awards.push({ id: "sweet", emoji: "🍰", title: "Бездонний шлунок", playerId: sweet[0], text: `з'їдено шматків: ${sweet[1]}` });
    const sharp = top("cards");
    if (sharp) this.awards.push({ id: "sharp", emoji: "🃏", title: "Кухонні інтриги", playerId: sharp[0], text: `зіграно карт: ${sharp[1]}` });
    const seer = top("bets");
    if (seer) this.awards.push({ id: "seer", emoji: "👻", title: "Віщий привид", playerId: seer[0], text: `вгадано шматків: ${seer[1]}` });
    this.enter("final", null);
  }

  // ---------- Дії ----------

  onAction(playerId: string, raw: unknown) {
    const a = raw as PieAction;
    if (!a || typeof a !== "object" || !this.player(playerId)) return;
    switch (a.type) {
      case "play":
        return this.playCard(playerId, a.card, typeof a.target === "string" ? a.target : undefined);
      case "eat":
        if (this.phase === "turn" && playerId === this.current) this.takeBite(false);
        return;
      case "enough":
        if (this.phase !== "slice" || this.bite?.by !== playerId || !this.canOffer()) return;
        this.full = true;
        return this.enter("slice", PIE_TIMING.slice / 3, () => this.toTurn());
      case "more":
        return this.takeMore(playerId);
      case "nope":
        return this.nope(playerId);
      case "hide":
        if (this.phase === "defuse" && playerId === this.bite?.by && typeof a.pos === "number" && Number.isFinite(a.pos)) this.hide(a.pos);
        return;
      case "bet":
        if (!this.betting || !this.isGhost(playerId) || (a.bet !== "boom" && a.bet !== "safe")) return;
        this.bets.set(playerId, a.bet);
        return this.publish();
      case "boo":
        return this.boo(playerId);
    }
  }

  onConnectionChange(playerId: string) {
    // Їдок зник або повернувся: таймер ходу відповідно
    if (this.phase === "turn" && playerId === this.current) return this.toTurn();
    this.publish();
  }

  // ---------- Стан ----------

  private publish() {
    const b = this.bite;
    const table = this.phase !== "intro" && this.phase !== "final";
    this.ctx.setPublic({
      phase: this.phase,
      mode: this.mode,
      timer: this.timer,
      serverNow: this.ctx.now(),
      round: this.round,
      totalRounds: this.rounds,
      order: this.order,
      out: this.out,
      current: table ? this.current : null,
      next: table && this.current ? this.after(this.current) : null,
      eatsLeft: this.eatsLeft,
      more: this.more,
      offer: this.phase === "slice" && this.canOffer() ? PIE_MORE_POINTS[this.more] : null,
      pepper: this.pepper,
      left: this.pie.length,
      total: this.total,
      // Поки шматок на виделці, петарда в ньому ще рахується: інакше число видало б її раніше часу
      crackers: this.pie.filter((s) => s === "cracker").length + (b && !b.shown && b.what === "cracker" ? 1 : 0),
      hands: Object.fromEntries(this.order.map((id) => [id, this.hand(id).length])),
      play: this.play,
      bite: b ? { n: b.n, by: b.by, spoon: b.spoon, what: !b.shown ? null : b.what === "cracker" || b.what === "cherry" ? b.what : "card" } : null,
      log: this.log,
      bets: [...this.bets.keys()],
      betWinners: this.betWinners,
      winner: this.winner,
      gained: this.phase === "roundEnd" || this.phase === "final" ? this.gained : {},
      awards: this.phase === "final" ? this.awards : [],
    });
    for (const p of this.ctx.players()) {
      const ghost = table && this.out.includes(p.id);
      this.ctx.setPrivate(p.id, {
        hand: table ? this.hand(p.id) : [],
        playable: this.playable(p.id),
        canEat: this.phase === "turn" && p.id === this.current,
        canMore: this.phase === "slice" && p.id === b?.by && this.canOffer(),
        canNope: this.canNope(p.id),
        known: this.known.get(p.id) ?? [],
        gotCard: this.gotCard?.player === p.id ? this.gotCard.card : null,
        hideMax: this.phase === "defuse" && p.id === b?.by ? this.pie.length : null,
        ghost,
        bet: this.bets.get(p.id) ?? null,
        canBoo: this.canBoo(p.id),
      });
    }
  }
}

export const pieGame: GameDefinition = {
  info: getGame("pie")!,
  create: (ctx) => new PieGame(ctx),
};
