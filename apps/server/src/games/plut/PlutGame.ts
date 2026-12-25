import {
  ALB_CONTACT_MS,
  PL_CELLS,
  PL_COLORS,
  PL_LIVES,
  PL_MAX_CALLS,
  PL_POINTS,
  PL_ROWS,
  getGame,
  plCol,
  plDist,
  plFree,
  plMode,
  plRow,
  type AlbPlan,
  type PlAsk,
  type PlAward,
  type PlCall,
  type PlPhase,
  type PlPublic,
  type PlSide,
  type PlTable,
  type PlTwist,
  type PlWhy,
} from "@vechirka/shared";
import type { GameContext, GameDefinition, GameInstance } from "../types.ts";
import { shuffle } from "../util.ts";

/** Тривалості, мс */
export const PL_TIMING = {
  intro: 15_000,
  /** Розсістися й покласти телефон */
  seat: 45_000,
  seatReady: 1800,
  /** «Руки над столом» перед першою командою */
  lead: 3500,
  /** Перші команди — поставити пальці */
  add: 8000,
  /** Далі переставляємо: від і до */
  slow: 7000,
  fast: 4000,
  /** Пауза після виконаної команди */
  gap: 900,
  /** Команди не частіше, ніж ведучий встигає їх вигукнути */
  span: 3000,
  spanBoth: 4600,
  /** Мережа й палець, що вже летить до тарілки */
  grace: 450,
  /** Телефон збив дотики: час повернути пальці й догнати команду */
  broken: 9000,
  after: 3500,
  /** Стіл щойно посипався */
  fall: 2800,
  result: 9000,
};
const speed = Number(process.env.GAME_SPEED) || 1;
if (speed !== 1) for (const k of Object.keys(PL_TIMING) as (keyof typeof PL_TIMING)[]) PL_TIMING[k] /= speed;

/** Скільки разів телефон може збитися, перш ніж стіл розійдеться нічиєю */
const MAX_BREAKS = 4;
/** На скільки тарілок розчепірюється пара пальців за різницею їхніх номерів */
const SPAN = [0, 4, 5.4, 6.5, 7];
const TWISTS: PlTwist[] = ["dark", "both", "swap", "rush"];
const SIDES = [0, 1] as const;

/** Для перевірок: PLUT_TWISTS=dark,both — лише ці підлянки, з першої ж перестановки */
const FORCED = (process.env.PLUT_TWISTS ?? "").split(",").filter((t): t is PlTwist => (TWISTS as string[]).includes(t));

interface Table extends PlTable {
  breaks: number;
  /** Після збою команда для цього столу триває довше */
  until: number;
}

interface Stat {
  held: number;
  slips: number;
  lifts: number;
  cooked: number;
  reach: number;
}

export class PlutGame implements GameInstance {
  readonly publicOnly = true;
  private phase: PlPhase = "intro";
  private timer: { endsAt: number; duration: number } | null = null;
  private cancelTimer: (() => void) | null = null;
  /** Ходи ботів і перевірки команди: усе, що скасовується разом із нею */
  private pending: (() => void)[] = [];
  private cancelNext: (() => void) | null = null;

  private ids: string[] = [];
  private round = 0;
  private board: number[] = [];
  private tables: Table[] = [];
  private chef: string | null = null;
  private call: PlCall | null = null;
  private callAt = 0;
  private callEnd = 0;
  private orders = new Map<string, number>();
  private lastSlot: [number, number] = [1, 1];

  private schedulePairs: { pairs: [string, string][]; bye: string | null }[] = [];
  private chefs = new Map<string, number>();
  private hosted = new Map<string, number>();
  private scores = new Map<string, number>();
  private stats = new Map<string, Stat>();
  private gained: Record<string, number> = {};
  private awards: PlAward[] = [];

  constructor(private ctx: GameContext<PlPublic, never>) {}

  private rnd = () => this.ctx.random();
  private get mode() {
    return plMode(this.ctx.mode);
  }
  private get mult() {
    return this.round === this.mode.rounds ? 2 : 1;
  }
  private player(id: string) {
    return this.ctx.players().find((p) => p.id === id);
  }
  private human(id: string) {
    const p = this.player(id);
    return !!p && !p.bot;
  }

  start() {
    this.ids = shuffle(this.ctx.players().map((p) => p.id), this.rnd);
    for (const id of this.ids) {
      this.stats.set(id, { held: 0, slips: 0, lifts: 0, cooked: 0, reach: 0 });
      this.scores.set(id, 0);
    }
    this.schedulePairs = this.circle();
    this.enter("intro", PL_TIMING.intro, () => this.seat());
  }

  dispose() {
    this.cancelTimer?.();
    this.cancelNext?.();
    this.drop();
  }

  // ---------- Хто з ким ----------

  /** Кругове жеребкування: пари не повторюються, доки всі не зіграють з усіма */
  private circle() {
    const seats: (string | null)[] = [...this.ids];
    if (seats.length % 2) seats.push(null);
    const n = seats.length;
    return Array.from({ length: Math.max(1, n - 1) }, () => {
      const pairs: [string, string][] = [];
      let bye: string | null = null;
      for (let i = 0; i < n / 2; i++) {
        const [a, b] = [seats[i], seats[n - 1 - i]];
        if (a && b) pairs.push([a, b]);
        else bye = a ?? b;
      }
      seats.splice(1, 0, seats.pop()!);
      return { pairs, bye };
    });
  }

  private pairUp(): { pairs: [string, string][]; bye: string | null } {
    // Вирішальний раунд: сідають рівні з рівними. У дуетах — лідери з останніми
    if (this.round > 1 && this.round === this.mode.rounds && this.ids.length > 3) {
      let order = [...this.ids].sort((a, b) => this.scores.get(b)! - this.scores.get(a)!);
      let bye: string | null = null;
      if (order.length % 2) {
        const least = Math.min(...order.map((id) => this.chefs.get(id) ?? 0));
        bye = order.filter((id) => (this.chefs.get(id) ?? 0) === least).at(-1)!;
        order = order.filter((id) => id !== bye);
      }
      const pairs: [string, string][] = [];
      while (order.length) pairs.push([order.shift()!, (this.mode.duet ? order.pop() : order.shift())!]);
      return { pairs, bye };
    }
    return this.schedulePairs[(this.round - 1) % this.schedulePairs.length];
  }

  private seat() {
    this.round++;
    this.gained = {};
    this.call = null;
    this.orders.clear();
    this.board = shuffle(Array.from({ length: PL_CELLS }, (_, i) => i % PL_COLORS.length), this.rnd);
    const { pairs, bye } = this.pairUp();
    this.chef = bye;
    if (bye) this.chefs.set(bye, (this.chefs.get(bye) ?? 0) + 1);
    this.tables = pairs.map((pair, id) => {
      const ids = this.round % 2 ? pair : ([pair[1], pair[0]] as [string, string]);
      // Телефон кладе той, чий лежав на столі рідше
      const own = ids.filter((p) => this.human(p) && this.player(p)!.connected).sort((a, b) => (this.hosted.get(a) ?? 0) - (this.hosted.get(b) ?? 0));
      const device = own[0] ?? ids.find((p) => this.human(p)) ?? null;
      return { id, ids, device, ready: !device, spots: [[], []], eaten: [], need: [false, false], lives: [PL_LIVES, PL_LIVES], calls: 0, broken: false, out: null, breaks: 0, until: 0 };
    });
    this.enter("seat", PL_TIMING.seat, () => this.begin());
    this.checkReady();
  }

  private checkReady() {
    if (this.phase !== "seat" || !this.tables.every((t) => t.ready)) return;
    if (this.timer!.endsAt - this.ctx.now() > PL_TIMING.seatReady) this.enter("seat", PL_TIMING.seatReady, () => this.begin());
  }

  private begin() {
    for (const t of this.tables) if (t.device) this.hosted.set(t.device, (this.hosted.get(t.device) ?? 0) + 1);
    this.enter("play", PL_TIMING.lead, () => this.nextCall());
  }

  // ---------- Команди ----------

  private live() {
    return this.tables.filter((t) => !t.out);
  }

  /** Хто замовляє колір: шеф і всі, чий стіл уже посипався */
  private isCook(id: string) {
    return this.phase === "play" && (this.chef === id || this.tables.some((t) => t.out && t.ids.includes(id)));
  }

  /** Наскільки важко дотягнутися: далеко від свого пальця, від свого краю й через чужі руки */
  private reach(t: Table, side: PlSide, ask: Omit<PlAsk, "color">, color: number) {
    const own = t.spots[side].filter((_, i) => i !== ask.slot);
    const edge = side === 0 ? PL_ROWS : -1;
    const wide = own.length ? SPAN[Math.abs(own[0].finger - ask.finger)] : 9;
    let best = { hard: 99, cell: -1, ok: false };
    for (const cell of plFree(t, this.board, color)) {
      const gap = own.length ? plDist(cell, own[0].cell) : 0;
      const crossed = t.spots[1 - side].filter((s) => (side === 0 ? plRow(s.cell) >= plRow(cell) : plRow(s.cell) <= plRow(cell)) && Math.abs(plCol(s.cell) - plCol(cell)) <= 1).length;
      const ok = gap <= wide;
      const hard = Math.abs(edge - plRow(cell)) + gap * 0.7 + crossed * 0.9 + (ok ? 0 : 20);
      if (hard < best.hard) best = { hard, cell, ok };
    }
    return best;
  }

  /** Який палець рухати цьому боку далі */
  private plan(side: PlSide, n: number, swap: boolean): Omit<PlAsk, "color"> {
    // Усі столи виконують ті самі команди, тож і пальці на них однакові
    const spots = this.live()[0].spots[side];
    if (spots.length < 2) {
      const used = spots[0]?.finger;
      // Двоє сусідів, безіменний і мізинець, поруч — уже тортури, а не гра
      const free = [0, 1, 2, 3, 4].filter((f) => f !== used && !(used !== undefined && used + f === 7));
      return { finger: free[Math.floor(this.rnd() * free.length)], slot: null };
    }
    const slot = this.rnd() < 0.7 ? 1 - this.lastSlot[side] : this.lastSlot[side];
    this.lastSlot[side] = slot;
    const was = spots[slot].finger;
    if (!swap) return { finger: was, slot };
    const other = spots[1 - slot].finger;
    const free = [0, 1, 2, 3, 4].filter((f) => f !== was && f !== other && f + other !== 7);
    return { finger: free[Math.floor(this.rnd() * free.length)], slot, was };
  }

  private color(side: PlSide, ask: Omit<PlAsk, "color">, n: number, not: number | null): { color: number; by: string[] } | null {
    const live = this.live();
    const all = PL_COLORS.map((_, color) => {
      const r = live.map((t) => this.reach(t, side, ask, color));
      return { color, open: r.every((x) => x.cell >= 0), ok: r.every((x) => x.ok), hard: r.reduce((s, x) => s + x.hard, 0) / r.length };
    }).filter((x) => x.open && x.color !== not);
    const list = all.some((x) => x.ok) ? all.filter((x) => x.ok) : all;
    if (!list.length) return null;
    list.sort((a, b) => a.hard - b.hard);
    // Замовлення: слово шефа вагоміше, далі більшість кухарів
    const votes = new Map<number, string[]>();
    for (const [id, c] of this.orders) if (list.some((x) => x.color === c)) votes.set(c, [...(votes.get(c) ?? []), id]);
    const weight = (ids: string[]) => ids.length + (this.chef && ids.includes(this.chef) ? 10 : 0) + this.rnd() * 0.5;
    const top = [...votes].map(([c, ids]) => ({ c, ids, w: weight(ids) })).sort((a, b) => b.w - a.w)[0];
    if (top) return { color: top.c, by: top.ids };
    // Інакше ТВ бере важчі кольори дедалі частіше
    const k = Math.min(1, n / 14) * 0.75 + this.rnd() * 0.45;
    return { color: list[Math.min(list.length - 1, Math.floor(Math.min(0.999, k) * list.length))].color, by: [] };
  }

  private nextCall() {
    this.cancelNext = null;
    if (!this.live().length) return;
    const n = (this.call?.n ?? 0) + 1;
    const side = ((n - 1) % 2) as PlSide;
    const moving = n > 4;
    let twist: PlTwist | null = null;
    if (moving && FORCED.length) twist = FORCED[n % FORCED.length];
    else if (moving && n >= (this.mode.wild ? 5 : 7) && !this.call?.twist && this.rnd() < (this.mode.wild ? 0.75 : 0.45)) twist = TWISTS[Math.floor(this.rnd() * TWISTS.length)];

    // Кольорів майже не лишилось — кухня наповнює тарілки знову
    const open = PL_COLORS.filter((_, c) => this.live().every((t) => plFree(t, this.board, c).length)).length;
    const refill = open < 2;
    if (refill) for (const t of this.live()) t.eaten = [];

    const asks: [PlAsk | null, PlAsk | null] = [null, null];
    const first = this.plan(side, n, twist === "swap");
    const got = this.color(side, first, n, null)!;
    asks[side] = { ...first, color: got.color };
    if (twist === "both") {
      const second = this.plan((1 - side) as PlSide, n, false);
      const orders = new Map(this.orders);
      this.orders.clear();
      const c = this.color((1 - side) as PlSide, second, n, got.color);
      for (const [k, v] of orders) this.orders.set(k, v);
      if (c) asks[1 - side] = { ...second, color: c.color };
      else twist = null;
    }
    this.call = { n, twist, asks, by: got.by, refill };
    this.orders.clear();
    this.callAt = this.ctx.now();
    const pace = PL_TIMING.slow + (PL_TIMING.fast - PL_TIMING.slow) * Math.min(1, (n - 5) / 13);
    let ms = moving ? pace * (this.mode.wild ? 0.85 : 1) : PL_TIMING.add;
    if (twist === "rush") ms *= 0.72;
    if (twist === "both") ms += PL_TIMING.add * 0.3;
    if (twist === "swap" || twist === "dark") ms += PL_TIMING.add * 0.12;
    this.callEnd = this.ctx.now() + ms;
    this.timer = { endsAt: this.callEnd, duration: ms };
    this.drop();
    for (const t of this.live()) {
      t.until = this.callEnd;
      for (const s of SIDES) {
        t.need[s] = !!asks[s];
        if (asks[s] && !this.human(t.ids[s])) this.botTurn(t, s, ms);
      }
      this.watch(t);
    }
    this.publish();
  }

  /** Хід бота: тягнеться до найближчої тарілки, а що далі й пізніше, то частіше ковзає */
  private botTurn(t: Table, s: PlSide, ms: number) {
    const { n } = this.call!;
    const ask = this.call!.asks[s]!;
    const r = this.reach(t, s, ask, ask.color);
    const risk = n <= 4 ? 0 : 0.02 + Math.max(0, n - 6) * 0.011 + Math.max(0, r.hard - 5) * 0.018 + (this.call!.twist ? 0.04 : 0);
    const at = ms * (0.22 + this.rnd() * 0.4);
    const fail = this.rnd() < risk;
    this.pending.push(
      this.ctx.schedule(at, () => {
        if (t.out || this.call?.n !== n) return;
        if (!fail) return this.put(t, s, r.cell);
        if (this.rnd() < 0.5) return; // просто не встигне
        const slot = ask.slot === null ? 0 : 1 - ask.slot;
        t.spots[s][slot].lost = true;
        this.publish();
        this.pending.push(this.ctx.schedule(PL_TIMING.gap, () => this.fail(t, s, "slip", t.spots[s][slot]?.finger ?? ask.finger)));
      }),
    );
  }

  /** Чекає кінця команди для столу (після збою він пізніше, ніж для решти) */
  private watch(t: Table) {
    const { n } = this.call!;
    const wait = t.until + PL_TIMING.grace - this.ctx.now();
    this.pending.push(
      this.ctx.schedule(Math.max(0, wait), () => {
        if (t.out || this.call?.n !== n) return;
        if (this.ctx.now() < t.until) return;
        if (t.broken) return this.fail(t, null, "void", null);
        const late = SIDES.filter((s) => t.need[s]);
        if (!late.length) return;
        if (late.length === 2) return this.fail(t, null, "late", null);
        this.fail(t, late[0], "late", this.call!.asks[late[0]]!.finger);
      }),
    );
  }

  private put(t: Table, s: PlSide, cell: number) {
    const ask = this.call?.asks[s];
    if (!ask || t.out || !t.need[s] || !plFree(t, this.board, ask.color).includes(cell)) return;
    const stat = this.stats.get(t.ids[s])!;
    const mate = t.spots[s].find((_, i) => i !== ask.slot);
    if (mate) stat.reach = Math.max(stat.reach, plDist(cell, mate.cell));
    if (ask.slot === null) t.spots[s].push({ finger: ask.finger, cell });
    else {
      t.eaten.push(t.spots[s][ask.slot].cell);
      t.spots[s][ask.slot] = { finger: ask.finger, cell };
    }
    t.need[s] = false;
    this.settle(t);
    this.publish();
    this.advance();
  }

  /** Стіл виконав команду повністю */
  private settle(t: Table) {
    if (t.need[0] || t.need[1] || t.out) return;
    t.calls++;
    for (const id of t.ids) this.stats.get(id)!.held++;
    if (this.call!.n >= PL_MAX_CALLS) this.close(t, null, "full", null);
  }

  /** Наступна команда, щойно всі столи впоралися */
  private advance() {
    if (this.phase !== "play" || !this.call) return;
    const live = this.live();
    if (!live.length) {
      if (this.cancelNext) this.cancelNext();
      this.timer = null;
      this.drop();
      this.cancelNext = this.ctx.schedule(PL_TIMING.fall, () => this.finish());
      return this.publish();
    }
    if (this.cancelNext || live.some((t) => t.need[0] || t.need[1] || t.broken)) return;
    const span = this.call.twist === "both" ? PL_TIMING.spanBoth : PL_TIMING.span;
    const at = Math.max(this.ctx.now() + PL_TIMING.gap, this.callAt + span);
    this.cancelNext = this.ctx.schedule(at - this.ctx.now(), () => this.nextCall());
  }

  // ---------- Хто посипався ----------

  private fail(t: Table, side: PlSide | null, why: PlWhy, finger: number | null) {
    if (t.out || this.phase !== "play") return;
    this.close(t, side, why, finger);
    // Чужа біда міняє справи й для решти: можливо, чекали лише на цей стіл
    if (this.cancelNext && !this.live().length) {
      this.cancelNext();
      this.cancelNext = null;
    }
    this.publish();
    this.advance();
  }

  private close(t: Table, side: PlSide | null, why: PlWhy, finger: number | null) {
    t.need = [false, false];
    t.broken = false;
    for (const spot of t.spots.flat()) delete spot.lost;
    t.out = { side, why, finger, color: this.call?.asks[side ?? 0]?.color ?? null, n: this.call?.n ?? 0 };
    const m = this.mult;
    for (const s of SIDES) {
      const id = t.ids[s];
      if (this.mode.duet) this.give(id, (t.calls * PL_POINTS.duetCall + (why === "full" ? PL_POINTS.duetFull : 0)) * m);
      else this.give(id, (t.calls * PL_POINTS.call + (side === null ? PL_POINTS.draw : side !== s ? PL_POINTS.win : 0)) * m);
    }
    if (side === null) return;
    this.stats.get(t.ids[side])!.slips++;
    for (const id of this.call?.by ?? []) {
      const points = id === this.chef ? Math.round(PL_POINTS.chef / this.tables.length / 10) * 10 : PL_POINTS.cook;
      this.give(id, points * m);
      this.stats.get(id)!.cooked++;
    }
  }

  private give(id: string, points: number) {
    if (!points) return;
    this.ctx.addScore(id, points);
    this.scores.set(id, (this.scores.get(id) ?? 0) + points);
    this.gained[id] = (this.gained[id] ?? 0) + points;
  }

  private finish() {
    this.cancelNext = null;
    // Шеф не сидить без діла: за кожну команду, яку витримав найміцніший стіл, — як усім
    if (this.chef) this.give(this.chef, Math.max(...this.tables.map((t) => t.calls)) * PL_POINTS.call * this.mult);
    if (this.mode.duet) {
      const best = Math.max(...this.tables.map((t) => t.calls));
      // Один стіл змагається лише з самим собою
      if (this.tables.length > 1 && best) for (const t of this.tables) if (t.calls === best) for (const id of t.ids) this.give(id, PL_POINTS.duetBest * this.mult);
    }
    this.enter("result", PL_TIMING.result, () => {
      if (this.round < this.mode.rounds) return this.seat();
      this.awards = this.computeAwards();
      this.enter("final", null);
    });
  }

  // ---------- Дії ----------

  onAction(playerId: string, raw: unknown) {
    if (!raw || typeof raw !== "object" || !this.ids.includes(playerId)) return;
    const a = raw as Record<string, unknown>;
    if (a.type === "order") {
      const c = Number(a.color);
      if (!this.isCook(playerId) || !Number.isInteger(c) || !PL_COLORS[c] || !this.live().length) return;
      this.orders.set(playerId, c);
      return this.publish();
    }
    const t = this.tables.find((x) => x.ids.includes(playerId));
    if (!t) return;
    if (this.phase === "seat") {
      if (a.type === "ready" && t.device === playerId && !t.ready) t.ready = true;
      else if (a.type === "device" && t.device !== playerId && !t.ready) t.device = playerId;
      else return;
      this.publish();
      return this.checkReady();
    }
    if (this.phase === "play" && t.device === playerId && !t.out) this.onTouch(t, a);
  }

  private onTouch(t: Table, a: Record<string, unknown>) {
    if (a.type === "break") {
      if (t.broken || !t.spots.flat().length) return;
      if (++t.breaks > MAX_BREAKS) return this.fail(t, null, "void", null);
      return this.hurt(t);
    }
    if (a.type === "restored") {
      if (!t.broken) return;
      t.broken = false;
      if (t.need[0] || t.need[1]) {
        t.until = Math.max(this.callEnd, this.ctx.now() + PL_TIMING.after);
        this.watch(t);
      }
      this.publish();
      return this.advance();
    }
    const s = a.side;
    if ((s !== 0 && s !== 1) || !this.human(t.ids[s])) return;
    if (a.type === "put") {
      if (a.n === this.call?.n) this.put(t, s, Number(a.cell));
      return;
    }
    const spot = t.spots[s][Number(a.slot)];
    if (!spot) return;
    if (a.type === "lift" && !spot.lost) {
      this.stats.get(t.ids[s])!.lifts++;
      if (t.lives[s] <= 0) return this.fail(t, s, "slip", spot.finger);
      t.lives[s]--;
      spot.lost = true;
      this.publish();
    }
    if (a.type === "back" && spot.lost) {
      delete spot.lost;
      this.publish();
    }
    if (a.type === "slip") this.fail(t, s, "slip", spot.finger);
  }

  /** Дотики зникли не з вини гравців: стіл має час зібратися */
  private hurt(t: Table) {
    t.broken = true;
    for (const spot of t.spots.flat()) delete spot.lost;
    t.until = this.ctx.now() + PL_TIMING.broken;
    if (this.cancelNext) {
      this.cancelNext();
      this.cancelNext = null;
    }
    if (this.call) this.watch(t);
    this.publish();
  }

  onConnectionChange(playerId: string) {
    const p = this.player(playerId);
    const t = this.tables.find((x) => x.ids.includes(playerId));
    if (!t || t.out || p?.connected || t.device !== playerId) return;
    if (this.phase === "seat" && !t.ready) {
      const mate = t.ids.find((id) => id !== playerId)!;
      if (this.human(mate) && this.player(mate)!.connected) t.device = mate;
      this.publish();
    }
    // Телефон на столі зник посеред раунду: чекаємо, як після збою
    if (this.phase === "play" && !t.broken && t.spots.flat().length) this.hurt(t);
  }

  /** «Пропустити» посеред раунду: столи розходяться нічиєю */
  hostSkip() {
    if (this.phase !== "play" || !this.live().length) return false;
    this.cancelTimer?.();
    this.cancelTimer = null;
    for (const t of this.live()) this.close(t, null, "stop", null);
    this.cancelNext?.();
    this.cancelNext = null;
    this.drop();
    this.finish();
    return true;
  }

  /** Западліст краде повну тарілку: одним місцем для пальця менше */
  albatross(): AlbPlan | null {
    if (this.phase !== "play" || !this.call || this.call.n < 3) return null;
    const t = shuffle(this.live(), this.rnd).find((x) => !x.broken);
    if (!t) return null;
    const colors = PL_COLORS.map((_, c) => plFree(t, this.board, c)).filter((l) => l.length > 2);
    if (!colors.length) return null;
    const list = colors[Math.floor(this.rnd() * colors.length)];
    const cell = list[Math.floor(this.rnd() * list.length)];
    this.ctx.schedule(ALB_CONTACT_MS, () => {
      if (t.out || t.spots.flat().some((s) => s.cell === cell) || t.eaten.includes(cell)) return;
      t.eaten.push(cell);
      this.publish();
    });
    return {
      kind: "grab",
      phone: null,
      el: `plut-${t.id}`,
      // На ТВ стіл лежить боком: Ложки ліворуч
      at: [(PL_ROWS - 0.5 - plRow(cell)) / PL_ROWS, (plCol(cell) + 0.5) / 4],
      say: `Западліст цупить ${PL_COLORS[this.board[cell]].food} просто зі столу! Пальці бережіть.`,
    };
  }

  // ---------- Спільне ----------

  private computeAwards(): PlAward[] {
    const out: PlAward[] = [];
    const taken = new Set<string>();
    const best = (key: keyof Stat, min: number): [string, number] | null => {
      const top = [...this.stats].map(([id, s]) => [id, s[key]] as [string, number]).filter(([id, v]) => v >= min && !taken.has(id)).sort((a, b) => b[1] - a[1])[0];
      if (top) taken.add(top[0]);
      return top ?? null;
    };
    const held = best("held", 5);
    if (held) out.push({ id: "held", emoji: "🗜️", title: "Залізна хватка", playerId: held[0], text: `витримано команд: ${held[1]}` });
    const cook = best("cooked", 1);
    if (cook) out.push({ id: "cook", emoji: "🧑‍🍳", title: "Підступне меню", playerId: cook[0], text: `замовлень, від яких посипались столи: ${cook[1]}` });
    const slip = best("slips", 2);
    if (slip) out.push({ id: "slip", emoji: "🧈", title: "Масляні пальці", playerId: slip[0], text: `зісковзувань: ${slip[1]}` });
    const reach = best("reach", 3.5);
    if (reach) out.push({ id: "reach", emoji: "🦑", title: "Гумова рука", playerId: reach[0], text: "найширше розчепірені пальці вечора" });
    const lift = best("lifts", 2);
    if (lift) out.push({ id: "lift", emoji: "💦", title: "На волосині", playerId: lift[0], text: `пальців у повітрі: ${lift[1]}` });
    return out;
  }

  private drop() {
    for (const c of this.pending) c();
    this.pending = [];
  }

  private enter(phase: PlPhase, ms: number | null, then?: () => void) {
    this.cancelTimer?.();
    this.cancelTimer = null;
    this.phase = phase;
    this.timer = ms === null ? null : { endsAt: this.ctx.now() + ms, duration: ms };
    if (ms !== null && then) this.cancelTimer = this.ctx.schedule(ms, then);
    this.publish();
  }

  private publish() {
    this.ctx.setPublic({
      phase: this.phase,
      serverNow: this.ctx.now(),
      timer: this.timer,
      duet: this.mode.duet,
      round: this.round,
      rounds: this.mode.rounds,
      mult: this.mult,
      board: this.board,
      tables: this.tables.map(({ breaks: _b, until: _u, ...t }) => t),
      call: this.call,
      chef: this.chef,
      orders: Object.fromEntries(this.orders),
      gained: this.phase === "result" ? this.gained : {},
      awards: this.awards,
    });
  }
}

export const plutGame: GameDefinition = {
  info: getGame("plut")!,
  create: (ctx) => new PlutGame(ctx),
};
