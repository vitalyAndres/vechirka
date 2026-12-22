import {
  ALB_CONTACT_MS,
  type AlbPlan,
  SEA_BOUNTY_FROM,
  SEA_CARDS,
  SEA_DIRS,
  SEA_EVENTS,
  SEA_FLARE,
  SEA_FLEET,
  SEA_HAND_MAX,
  SEA_LAST_CAP,
  SEA_MERCHANT,
  SEA_MOVES,
  SEA_MOVE_STEPS,
  SEA_POINTS,
  SEA_SUPPLY_EVERY,
  SEA_REROLLS,
  getGame,
  seaArea,
  seaCanPlace,
  seaPattern,
  seaShipCells,
  seaSize,
  type SeaAward,
  type SeaCardKind,
  type SeaCell,
  type SeaEventKind,
  type SeaMerchant,
  type SeaMode,
  type SeaPhase,
  type SeaPrivate,
  type SeaPublic,
  type SeaShip,
  type SeaShotResult,
  type SeaShotView,
} from "@vechirka/shared";
import type { GameContext, GameDefinition, GameInstance } from "../types.ts";
import { shuffle } from "../util.ts";

/** Тривалості фаз, мс */
export const SEA_TIMING = {
  intro: 12_000,
  place: 40_000,
  event: 5000,
  aim: 22_000,
  /** Залп: усі снаряди злітають разом, а падають від нудних до драматичних */
  flight: 1100,
  gapMiss: 130,
  gapFind: 380,
  gapHit: 600,
  gapSunk: 1100,
  /** Після останнього снаряда — роздивитися */
  after: 2600,
  allDoneGrace: 600,
};

const speed = Number(process.env.SEA_SPEED ?? process.env.GAME_SPEED) || 1;
if (speed !== 1) for (const k of Object.keys(SEA_TIMING) as (keyof typeof SEA_TIMING)[]) SEA_TIMING[k] /= speed;

export const SEA_ROUNDS = 12;
const CARD_KINDS = Object.keys(SEA_CARDS) as SeaCardKind[];
const EVENT_KINDS = Object.keys(SEA_EVENTS) as SeaEventKind[];

interface Aim {
  cell: number;
  card: SeaCardKind | null;
  cell2?: number;
  vertical?: boolean;
  target: string | null;
  /** Привид (флот потоплено) стріляє двічі */
  ghost?: boolean;
}

interface Stats {
  shots: number;
  hits: number;
  mines: number;
  cards: number;
  friendly: number;
  kraken: number;
  merchant: number;
  ghost: number;
}

export class SeaGame implements GameInstance {
  private phase: SeaPhase = "intro";
  private timer: { endsAt: number; duration: number } | null = null;
  private cancelTimer: (() => void) | null = null;
  private cancelGrace: (() => void) | null = null;

  readonly size: number;
  private ids: string[] = [];
  private colors: Record<string, number> = {};
  fleets = new Map<string, SeaShip[]>();
  /** Що лежить у морі (окрім кораблів) */
  objects = new Map<number, "mine" | "treasure">();
  cells: SeaCell[];
  private owners: Record<number, string> = {};
  private sunk: { owner: string; cells: number[] }[] = [];
  hands = new Map<string, SeaCardKind[]>();
  shields = new Set<string>();
  private rerolls = new Map<string, number>();
  private ready = new Set<string>();

  round = 0;
  mode: SeaMode | null = null;
  private votes = new Map<string, SeaMode>();
  private supply = false;
  merchant: SeaMerchant | null = null;
  /** Хто хоч раз влучив у цього купця — той у долі, коли він піде на дно */
  private merchantHitters = new Set<string>();
  private bounty: string | null = null;
  private flareArea: number[] = [];
  private nudged = new Set<string>();
  event: SeaEventKind | null = null;
  private lastEvent: SeaEventKind | null = null;
  private kraken: number[] = [];
  aims = new Map<string, Aim>();
  /** «Маневри»: обрані цього раунду, скільки лишилось, чим закінчились */
  moves = new Map<string, { cell: number; dir: number }>();
  private movesLeft = new Map<string, number>();
  private moved = new Map<string, NonNullable<SeaPrivate["moved"]>>();
  private streaks = new Map<string, number>();
  private shots: SeaShotView[] = [];
  private inked = new Set<string>();
  private whirled = new Set<string>();
  private nextInk = new Set<string>();
  private nextWhirl = new Set<string>();
  private radar = new Map<string, { center: number; count: number; round: number }[]>();

  private stats = new Map<string, Stats>();
  private awards: SeaAward[] = [];

  constructor(
    private ctx: GameContext<SeaPublic, SeaPrivate>,
    private totalRounds = SEA_ROUNDS,
    /** Для тестів і показу: події по раундах */
    private forcedEvents?: (SeaEventKind | null)[],
  ) {
    this.size = seaSize(ctx.players().length);
    this.cells = Array(this.size * this.size).fill("");
  }

  start() {
    this.ctx.players().forEach((p, i) => {
      this.ids.push(p.id);
      this.colors[p.id] = i;
      this.hands.set(p.id, []);
      this.rerolls.set(p.id, SEA_REROLLS);
      this.radar.set(p.id, []);
      this.movesLeft.set(p.id, SEA_MOVES);
      this.stats.set(p.id, { shots: 0, hits: 0, mines: 0, cards: 0, friendly: 0, kraken: 0, merchant: 0, ghost: 0 });
    });
    for (const id of this.ids) this.fleets.set(id, this.placeFleet(id));
    // Кожен починає з однією фішечкою (не падлянкою), щоб одразу було чим здивувати
    const starters = CARD_KINDS.filter((k) => !SEA_CARDS[k].nasty);
    for (const id of this.ids) this.hands.get(id)!.push(starters[Math.floor(this.ctx.random() * starters.length)]);
    this.enter("intro", SEA_TIMING.intro, () => this.enter("place", SEA_TIMING.place, () => this.startBattle()));
  }

  dispose() {
    this.cancelTimer?.();
    this.cancelGrace?.();
  }

  // ---------- Розстановка ----------

  private shipAt(cell: number): { owner: string; ship: SeaShip } | null {
    for (const [owner, ships] of this.fleets) for (const ship of ships) if (ship.cells.includes(cell)) return { owner, ship };
    return null;
  }

  private neighbors8(cell: number) {
    return seaArea(this.size, cell).filter((c) => c !== cell);
  }

  /** Розставити флот гравця на вільних клітинках (свої кораблі не торкаються один одного) */
  placeFleet(owner: string, sizes = SEA_FLEET): SeaShip[] {
    const taken = new Set<number>();
    for (const [o, ships] of this.fleets) if (o !== owner) for (const s of ships) s.cells.forEach((c) => taken.add(c));
    for (const c of this.objects.keys()) taken.add(c);
    this.cells.forEach((v, c) => v && taken.add(c));
    return this.placeShips(sizes, taken);
  }

  private placeShips(sizes: number[], taken: Set<number>): SeaShip[] {
    const n = this.size;
    const mine = new Set<number>();
    const out: SeaShip[] = [];
    for (const len of sizes) {
      let placed: number[] | null = null;
      for (let attempt = 0; attempt < 600 && !placed; attempt++) {
        const strict = attempt < 450;
        const vertical = this.ctx.random() < 0.5;
        const r = Math.floor(this.ctx.random() * (vertical ? n - len + 1 : n));
        const c = Math.floor(this.ctx.random() * (vertical ? n : n - len + 1));
        const cells = Array.from({ length: len }, (_, i) => (vertical ? (r + i) * n + c : r * n + c + i));
        if (cells.some((x) => taken.has(x) || mine.has(x))) continue;
        if (strict && cells.some((x) => this.neighbors8(x).some((y) => mine.has(y)))) continue;
        placed = cells;
      }
      if (!placed) continue;
      placed.forEach((x) => mine.add(x));
      out.push({ cells: placed, hits: [] });
    }
    return out;
  }

  /** Скільки раундів максимум у поточному режимі */
  private get limit() {
    return this.mode === "last" ? SEA_LAST_CAP : this.totalRounds;
  }

  private startBattle() {
    // Режим — за більшістю голосів; нічия — жереб; ніхто не голосував — звичайна партія
    const last = [...this.votes.values()].filter((m) => m === "last").length;
    const rounds = this.votes.size - last;
    this.mode = last > rounds ? "last" : rounds > last ? "rounds" : this.votes.size ? (this.ctx.random() < 0.5 ? "last" : "rounds") : "rounds";
    this.settle();
    // Скарби й міни — на вільних клітинках
    const free = shuffle(
      this.cells.map((_, i) => i).filter((c) => !this.shipAt(c)),
      this.ctx.random,
    );
    const n = this.ids.length;
    const treasures = n * 2 + 3;
    const mines = Math.max(2, n);
    free.slice(0, treasures).forEach((c) => this.objects.set(c, "treasure"));
    free.slice(treasures, treasures + mines).forEach((c) => this.objects.set(c, "mine"));
    this.nextRound();
  }

  /**
   * Розставляючи, гравці не бачать чужих кораблів, тож можуть стати на ту саму клітинку.
   * Перед боєм такі кораблі розсуває: хто перший за жеребом — стоїть, решту зносить на найближче вільне місце.
   */
  settle() {
    const taken = new Set<number>();
    const n = this.size;
    for (const id of shuffle([...this.ids], this.ctx.random)) {
      const ships = this.fleets.get(id)!;
      ships.forEach((ship, i) => {
        if (ship.cells.some((c) => taken.has(c))) {
          const len = ship.cells.length;
          const vertical = len > 1 && ship.cells[1] - ship.cells[0] === n;
          const [r0, c0] = [Math.floor(ship.cells[0] / n), ship.cells[0] % n];
          const far = (c: number) => Math.abs(Math.floor(c / n) - r0) + Math.abs((c % n) - c0);
          const spots = [vertical, !vertical]
            .flatMap((v) => this.cells.map((_, c) => seaShipCells(n, c, len, v)))
            .filter((cells): cells is number[] => !!cells && cells.every((c) => !taken.has(c)));
          const free = spots.filter((cells) => seaCanPlace(n, ships, i, cells));
          // Зовсім тісно — хай торкається своїх, аби лиш не лежав на іншому
          const own = new Set(ships.flatMap((s, k) => (k === i ? [] : s.cells)));
          const best = (free.length ? free : spots.filter((cells) => cells.every((c) => !own.has(c)))).sort((a, b) => far(a[0]) - far(b[0]))[0];
          if (best) {
            ship.cells = best;
            this.nudged.add(id);
          }
        }
      });
      for (const s of ships) for (const c of s.cells) taken.add(c);
    }
  }

  // ---------- Раунди ----------

  private afloat(id: string) {
    return (this.fleets.get(id) ?? []).reduce((s, sh) => s + sh.cells.length - sh.hits.length, 0);
  }

  private get multiplier() {
    return this.event === "gold" ? 2 : 1;
  }

  private pickEvent(): SeaEventKind | null {
    if (this.forcedEvents) return this.forcedEvents[this.round - 1] ?? null;
    if (this.mode !== "last" && this.round === this.totalRounds) return "gold";
    if (this.round < 3 || this.ctx.random() > 0.4) return null;
    const pool = EVENT_KINDS.filter((e) => e !== this.lastEvent && e !== "gold");
    return pool[Math.floor(this.ctx.random() * pool.length)];
  }

  private nextRound() {
    const alive = this.ids.filter((id) => this.afloat(id) > 0);
    if (this.round >= this.limit || (this.ids.length > 1 && alive.length <= 1) || !alive.length) return this.finish();
    this.round++;
    // «До талого»: після звичайних 12 раундів регулярно підвозимо фішечки, щоб добити останні кораблі
    this.supply = this.mode === "last" && this.round > this.totalRounds && (this.round - this.totalRounds) % SEA_SUPPLY_EVERY === 1;
    if (this.supply) {
      const pool = CARD_KINDS.filter((k) => !SEA_CARDS[k].nasty && k !== "radar");
      for (const id of this.ids) {
        const hand = this.hands.get(id)!;
        if (hand.length < SEA_HAND_MAX) hand.push(pool[Math.floor(this.ctx.random() * pool.length)]);
      }
    }
    this.aims.clear();
    this.moves.clear();
    this.moved.clear();
    this.shots = [];
    this.kraken = [];
    this.inked = this.nextInk;
    this.whirled = this.nextWhirl;
    this.nextInk = new Set();
    this.nextWhirl = new Set();
    this.flareArea = [];
    if (this.merchant?.sunk || !this.merchant?.cells.length) this.merchant = null;
    if (!this.merchant && this.round >= SEA_MERCHANT.from && (this.round - SEA_MERCHANT.from) % SEA_MERCHANT.every === 0) this.launchMerchant();
    this.bounty = this.pickBounty();
    this.event = this.pickEvent();
    if (this.event) this.lastEvent = this.event;
    if (!this.event) return this.startAim();
    this.applyEvent(this.event);
    this.enter("event", SEA_TIMING.event, () => this.startAim());
  }

  /** За голову одноосібного лідера — нагорода: доганяти стає вигідно */
  private pickBounty(): string | null {
    if (this.round < SEA_BOUNTY_FROM || this.ids.length < 3) return null;
    const [first, second] = [...this.ids].sort((a, b) => this.score(b) - this.score(a));
    return this.score(first) > this.score(second) && this.afloat(first) > 0 ? first : null;
  }

  private launchMerchant() {
    const n = this.size;
    const row = 1 + Math.floor(this.ctx.random() * (n - 2));
    const dir = this.ctx.random() < 0.5 ? 1 : -1;
    const cells = Array.from({ length: SEA_MERCHANT.len }, (_, i) => row * n + (dir === 1 ? i : n - SEA_MERCHANT.len + i));
    this.merchant = { cells, from: cells, hits: [], dir, sunk: false };
    this.merchantHitters.clear();
  }

  /** Купець пливе на 1–3 клітинки; дійшов до краю — далі його в морі немає */
  private sailMerchant() {
    const m = this.merchant;
    if (!m) return;
    const n = this.size;
    const steps = SEA_MERCHANT.min + Math.floor(this.ctx.random() * (SEA_MERCHANT.max - SEA_MERCHANT.min + 1));
    m.from = m.cells;
    const row = Math.floor(m.cells[0] / n);
    const next = m.cells.map((c) => c + m.dir * steps);
    m.cells = next.every((c) => c >= 0 && Math.floor(c / n) === row) ? next : [];
  }

  private applyEvent(e: SeaEventKind) {
    if (e === "flare") {
      // Освітлюємо квадрат, де ховається якнайбільше палуб (із кількох випадкових)
      const n = this.size;
      let best = -1;
      for (let k = 0; k < 4; k++) {
        const r = Math.floor(this.ctx.random() * (n - SEA_FLARE + 1));
        const c = Math.floor(this.ctx.random() * (n - SEA_FLARE + 1));
        const area = Array.from({ length: SEA_FLARE * SEA_FLARE }, (_, i) => (r + Math.floor(i / SEA_FLARE)) * n + c + (i % SEA_FLARE));
        const decks = this.hidden(area).length;
        if (decks > best) [best, this.flareArea] = [decks, area];
      }
    }
    if (e === "storm") {
      for (let c = 0; c < this.cells.length; c++) if (this.cells[c] === "m" && this.ctx.random() < 0.5) this.cells[c] = "";
    }
    if (e === "kraken") {
      const alive = this.ids.filter((id) => this.afloat(id) > 0);
      if (!alive.length) return;
      const top = Math.max(...alive.map((id) => this.score(id)));
      const leaders = alive.filter((id) => this.score(id) === top);
      const victim = leaders[Math.floor(this.ctx.random() * leaders.length)];
      const decks = (this.fleets.get(victim) ?? []).flatMap((s) => s.cells.filter((c) => !s.hits.includes(c)));
      const cell = decks[Math.floor(this.ctx.random() * decks.length)];
      this.hitDeck(cell);
      this.kraken = [cell];
      this.stats.get(victim)!.kraken++;
      this.checkSunk();
    }
    if (e === "drift") {
      // Кожен флот: один цілий (без влучань) корабель переїжджає
      for (const id of this.ids) {
        const ships = this.fleets.get(id)!;
        const intact = ships.filter((s) => !s.hits.length);
        if (!intact.length) continue;
        const ship = intact[Math.floor(this.ctx.random() * intact.length)];
        const others = ships.filter((s) => s !== ship);
        const taken = new Set<number>();
        for (const [o, list] of this.fleets) for (const s of list) if (o !== id || s !== ship) s.cells.forEach((c) => taken.add(c));
        for (const c of this.objects.keys()) taken.add(c);
        this.cells.forEach((v, c) => v && taken.add(c));
        for (const s of others) for (const c of s.cells) this.neighbors8(c).forEach((x) => taken.add(x));
        const [moved] = this.placeShips([ship.cells.length], taken);
        if (moved) ship.cells = moved.cells;
      }
    }
  }

  /** Альбатрос клює випадкову невідому клітинку: як постріл нічий, без балів */
  albatross(): AlbPlan | null {
    if (this.phase !== "aim" || !this.timer || this.timer.endsAt - this.ctx.now() < ALB_CONTACT_MS + 3000) return null;
    const free = this.cells.map((v, i) => (v === "" ? i : -1)).filter((i) => i >= 0);
    if (!free.length) return null;
    // Частіше цілиться в кораблі — так веселіше
    const decks = free.filter((c) => this.shipAt(c));
    const pool = decks.length && this.ctx.random() < 0.5 ? decks : free;
    const cell = pool[Math.floor(this.ctx.random() * pool.length)];
    const round = this.round;
    this.ctx.schedule(ALB_CONTACT_MS, () => {
      if (this.round !== round || this.cells[cell] !== "" || this.phase !== "aim") return;
      const obj = this.objects.get(cell);
      if (this.shipAt(cell)) {
        this.hitDeck(cell);
        this.checkSunk();
      } else if (obj === "mine") {
        this.objects.delete(cell);
        this.cells[cell] = "x";
      } else {
        // Скарб альбатрос просто ковтає
        this.objects.delete(cell);
        this.cells[cell] = "m";
      }
      this.refresh();
    });
    const at = this.shipAt(cell);
    return {
      kind: "peck",
      phone: null,
      el: `sea-${cell}`,
      pecks: 3,
      say: at ? "Западліст клює море… і влучає в корабель! Хто ж там ховався?" : "Западліст дзьобає море. Шукає рибку, а знаходить проблеми.",
    };
  }

  private startAim() {
    this.enter("aim", SEA_TIMING.aim, () => this.resolve());
  }

  /** Палуби на плаву серед цих клітинок */
  private hidden(cells: number[]) {
    return cells.filter((c) => {
      const at = this.shipAt(c);
      return at && !at.ship.hits.includes(c);
    });
  }

  /** Клітинка після туману/виру/магніту */
  private neighbor4(cell: number) {
    const n = this.size;
    const r = Math.floor(cell / n);
    const c = cell % n;
    return [
      [r - 1, c],
      [r + 1, c],
      [r, c - 1],
      [r, c + 1],
    ]
      .filter(([a, b]) => a >= 0 && a < n && b >= 0 && b < n)
      .map(([a, b]) => a * n + b);
  }

  private hitDeck(cell: number) {
    const at = this.shipAt(cell);
    if (!at || at.ship.hits.includes(cell)) return;
    at.ship.hits.push(cell);
    this.cells[cell] = "h";
    this.owners[cell] = at.owner;
  }

  /** Нові потоплені кораблі: [власник, корабель] */
  private checkSunk(): { owner: string; ship: SeaShip }[] {
    const out: { owner: string; ship: SeaShip }[] = [];
    for (const [owner, ships] of this.fleets)
      for (const ship of ships) {
        if (ship.hits.length < ship.cells.length || this.sunk.some((s) => s.cells[0] === ship.cells[0])) continue;
        this.sunk.push({ owner, cells: [...ship.cells] });
        for (const c of ship.cells) this.cells[c] = "s";
        out.push({ owner, ship });
      }
    return out;
  }

  /** Корабель пливе, доки не впреться: на скарб — підбирає, на міну — дістає пробоїну */
  private sail(id: string, m: { cell: number; dir: number }): NonNullable<SeaPrivate["moved"]> {
    const out: NonNullable<SeaPrivate["moved"]> = { steps: 0, found: null, mine: false };
    const ship = this.fleets.get(id)!.find((s) => !s.hits.length && s.cells.includes(m.cell));
    if (!ship) return out;
    const { dr, dc } = SEA_DIRS[m.dir];
    const n = this.size;
    while (out.steps < SEA_MOVE_STEPS && !out.mine) {
      const next = ship.cells.map((c) => {
        const r = Math.floor(c / n) + dr;
        const k = (c % n) + dc;
        return r >= 0 && r < n && k >= 0 && k < n ? r * n + k : -1;
      });
      // Не за край, не на чужий борт і не туди, де море вже відкрито
      if (next.some((c) => c < 0 || this.cells[c] || (this.shipAt(c) && this.shipAt(c)!.ship !== ship))) break;
      ship.cells = next;
      out.steps++;
      for (const c of next) {
        const obj = this.objects.get(c);
        if (!obj) continue;
        this.objects.delete(c);
        if (obj === "mine") {
          out.mine = true;
          this.stats.get(id)!.mines++;
          this.hitDeck(c);
        } else {
          const hand = this.hands.get(id)!;
          if (hand.length < SEA_HAND_MAX) {
            out.found = CARD_KINDS[Math.floor(this.ctx.random() * CARD_KINDS.length)];
            hand.push(out.found);
            this.stats.get(id)!.cards++;
          }
        }
      }
    }
    return out;
  }

  private resolve() {
    // Спершу маневри — кораблі встигають вийти з-під вогню
    const sailed: SeaShotView[] = [];
    for (const [by, m] of this.moves) {
      const res = this.sail(by, m);
      this.moved.set(by, res);
      if (res.steps) this.movesLeft.set(by, this.movesLeft.get(by)! - 1);
      sailed.push({ by, aimed: [], cells: [], results: [], card: null, target: null, found: null, points: 0, move: true, at: 0 });
    }
    this.sailMerchant();
    const before = [...this.cells];
    const order = shuffle([...this.aims.keys()], this.ctx.random);
    const shots: SeaShotView[] = [...sailed];
    const hitters = new Map<number, Set<string>>();
    const m = this.multiplier;

    // Зіграні фішечки йдуть із руки одразу — абордаж їх уже не вкраде
    const played = new Map<string, SeaCardKind | null>();
    for (const by of order) {
      const a = this.aims.get(by)!;
      const hand = this.hands.get(by)!;
      const card = a.card && hand.includes(a.card) ? a.card : null;
      if (card) hand.splice(hand.indexOf(card), 1);
      played.set(by, card);
    }

    for (const by of order) {
      const a = this.aims.get(by)!;
      const hand = this.hands.get(by)!;
      const card = played.get(by)!;
      const view: SeaShotView = { by, aimed: [], cells: [], results: [], card, target: null, found: null, points: 0, at: 0 };
      const st = this.stats.get(by)!;
      let base = a.cell;
      // Вир: постріл відносить на 1–2 клітинки
      if (this.whirled.has(by)) {
        const n = this.size;
        const r = Math.min(n - 1, Math.max(0, Math.floor(base / n) + Math.floor(this.ctx.random() * 5) - 2));
        const c = Math.min(n - 1, Math.max(0, (base % n) + Math.floor(this.ctx.random() * 5) - 2));
        base = r * n + c;
      }

      if (card && SEA_CARDS[card].target === "player") {
        view.target = a.target;
        if (a.target && this.ids.includes(a.target) && a.target !== by) {
          if (card === "ink") this.nextInk.add(a.target);
          if (card === "whirl") this.nextWhirl.add(a.target);
          if (card === "hook") {
            const theirs = this.hands.get(a.target)!;
            if (theirs.length && hand.length < SEA_HAND_MAX) {
              const stolen = theirs.splice(Math.floor(this.ctx.random() * theirs.length), 1)[0];
              hand.push(stolen);
              view.stolen = stolen;
            } else view.stolen = null;
          }
        }
      }

      if (card === "radar") {
        const area = seaArea(this.size, base);
        const count = this.hidden(area).length;
        this.radar.get(by)!.push({ center: base, count, round: this.round });
        view.aimed = area;
        shots.push(view);
        continue;
      }

      let targets: number[];
      if (card === "torpedo") {
        const row = seaPattern(this.size, base, "torpedo");
        const stop = row.findIndex((c) => this.merchant?.cells.includes(c) || (!before[c] && ((this.shipAt(c) && this.shipAt(c)!.owner !== by) || this.objects.has(c))));
        view.aimed = stop >= 0 ? row.slice(0, stop + 1) : row;
        targets = [view.aimed[view.aimed.length - 1]];
      } else {
        const pattern = a.ghost && !card ? seaPattern(this.size, base, "double", { cell2: a.cell2 }) : seaPattern(this.size, base, card === "ink" || card === "hook" || card === "whirl" ? null : card, { cell2: a.cell2, vertical: a.vertical });
        view.aimed = pattern;
        targets = pattern.map((cell) => {
          if (this.event === "fog" && this.ctx.random() < 0.4) {
            const nb = this.neighbor4(cell);
            return nb[Math.floor(this.ctx.random() * nb.length)];
          }
          if (this.event === "magnet" && !before[cell] && !this.shipAt(cell)) {
            const pull = this.neighbor4(cell).find((x) => !before[x] && this.shipAt(x) && this.shipAt(x)!.owner !== by);
            if (pull !== undefined) return pull;
          }
          return cell;
        });
        targets = [...new Set(targets)];
      }

      for (const cell of targets) {
        let res: SeaShotResult;
        let pts = 0;
        const at = this.shipAt(cell);
        const deck = this.merchant?.cells.indexOf(cell) ?? -1;
        if (deck >= 0) {
          // Купець прикриває собою море: що під ним — лишається таємницею
          res = "merchant";
          pts = SEA_POINTS.merchant;
          if (!this.merchant!.hits.includes(deck)) this.merchant!.hits.push(deck);
          this.merchantHitters.add(by);
          st.merchant++;
        } else if (before[cell] && before[cell] !== "b") res = "repeat";
        else if (at && !at.ship.hits.includes(cell) && at.owner !== by && this.shields.has(at.owner)) {
          this.shields.delete(at.owner);
          this.cells[cell] = "b";
          this.owners[cell] = at.owner;
          res = "shield";
        } else if (at) {
          this.hitDeck(cell);
          if (!hitters.has(cell)) hitters.set(cell, new Set());
          hitters.get(cell)!.add(by);
          if (at.owner === by) {
            res = "own";
            pts = SEA_POINTS.friendly;
            st.friendly++;
          } else {
            res = "hit";
            pts = SEA_POINTS.hit;
            st.hits++;
            if (this.afloat(by) === 0) st.ghost++;
            if (at.owner === this.bounty) {
              pts += SEA_POINTS.bounty;
              view.bounty = (view.bounty ?? 0) + SEA_POINTS.bounty * m;
            }
          }
        } else if (this.objects.get(cell) === "mine") {
          this.cells[cell] = "x";
          res = "mine";
          pts = SEA_POINTS.mine;
          st.mines++;
        } else if (this.objects.get(cell) === "treasure") {
          this.cells[cell] = "t";
          res = "treasure";
          if (hand.length < SEA_HAND_MAX) {
            const found = CARD_KINDS[Math.floor(this.ctx.random() * CARD_KINDS.length)];
            // Щит — пасивний: вмикається одразу (частина скарбів — щити)
            if (this.ctx.random() < 0.2) {
              this.shields.add(by);
              view.found = null;
            } else {
              hand.push(found);
              view.found = found;
              st.cards++;
            }
          }
        } else {
          if (!this.cells[cell]) this.cells[cell] = "m";
          res = "miss";
        }
        st.shots++;
        view.cells.push(cell);
        view.results.push(res);
        view.points += pts * m;
      }
      shots.push(view);
    }

    // Потоплені: нагороду ділять порівну всі, хто цього раунду влучив у цей корабель —
    // бити гуртом у вже підбите вигідно менше, ніж шукати своє
    for (const { owner, ship } of this.checkSunk()) {
      const by = new Set(ship.cells.flatMap((c) => [...(hitters.get(c) ?? [])]));
      by.delete(owner);
      const prize = SEA_POINTS.sinkPerDeck * ship.cells.length + (this.afloat(owner) === 0 ? SEA_POINTS.fleet : 0);
      const share = Math.round(prize / Math.max(1, by.size) / 10) * 10;
      for (const id of by) {
        const shot = shots.find((s) => s.by === id)!;
        shot.points += share * m;
        const i = shot.cells.findIndex((c) => ship.cells.includes(c));
        if (i >= 0) shot.results[i] = "sunk";
      }
    }
    // Купця потоплено — здобич ділять усі, хто хоч раз у нього влучив
    if (this.merchant && this.merchant.hits.length >= SEA_MERCHANT.len) {
      this.merchant.sunk = true;
      for (const id of this.merchantHitters) {
        const hand = this.hands.get(id)!;
        if (hand.length >= SEA_HAND_MAX) continue;
        const found = CARD_KINDS[Math.floor(this.ctx.random() * CARD_KINDS.length)];
        hand.push(found);
        const shot = shots.find((x) => x.by === id);
        if (shot) shot.found ??= found;
      }
    }
    // Серія: влучання кілька раундів поспіль; маневр серію не збиває, радар — теж
    for (const id of this.ids) {
      const s = shots.find((x) => x.by === id);
      if (s?.move || s?.card === "radar") continue;
      const hit = !!s?.results.some((r) => r === "hit" || r === "sunk" || r === "merchant");
      const n = hit ? (this.streaks.get(id) ?? 0) + 1 : 0;
      this.streaks.set(id, n);
      if (n < 2) continue;
      s!.streak = n;
      s!.points += Math.min(SEA_POINTS.streakMax, SEA_POINTS.streak * (n - 1)) * m;
    }
    for (const s of shots) this.award(s.by, s.points);
    this.shots = this.stage(shots);
    this.enter("resolve", (this.shots.at(-1)?.at ?? SEA_TIMING.flight) + SEA_TIMING.after, () => this.nextRound());
  }

  /** Порядок залпу: спершу бризки, далі знахідки, влучання, а потоплення — наостанок */
  private stage(shots: SeaShotView[]) {
    const T = SEA_TIMING;
    const drama = (s: SeaShotView) => {
      const has = (...r: SeaShotResult[]) => s.results.some((x) => r.includes(x));
      return has("sunk") ? 3 : has("hit", "own", "merchant") ? 2 : has("mine", "treasure", "shield") ? 1 : 0;
    };
    const gap = [T.gapMiss, T.gapFind, T.gapHit, T.gapSunk];
    let at = T.flight;
    return shots
      .map((s) => ({ s, d: drama(s) }))
      .sort((a, b) => a.d - b.d)
      .map(({ s, d }, i) => {
        if (i) at += gap[d];
        return { ...s, at: Math.round(at) };
      });
  }

  private scores = new Map<string, number>();
  private score(id: string) {
    return this.scores.get(id) ?? 0;
  }

  private award(id: string, pts: number) {
    if (!pts) return;
    this.scores.set(id, this.score(id) + pts);
    this.ctx.addScore(id, pts);
  }

  private finish() {
    const alive = this.ids.filter((id) => this.afloat(id) > 0);
    for (const id of this.ids) {
      let pts = this.afloat(id) * SEA_POINTS.survivor;
      if (alive.length === 1 && alive[0] === id && this.ids.length > 1) pts += SEA_POINTS.lastAfloat;
      this.award(id, pts);
    }
    this.awards = this.computeAwards();
    this.event = null;
    this.enter("final", null);
  }

  private computeAwards(): SeaAward[] {
    const out: SeaAward[] = [];
    const s = [...this.stats];
    const sniper = s.filter(([, v]) => v.shots >= 4 && v.hits > 0).sort((a, b) => b[1].hits / b[1].shots - a[1].hits / a[1].shots)[0];
    if (sniper) out.push({ id: "sniper", emoji: "🎯", title: "Снайпер", playerId: sniper[0], text: `влучність ${Math.round((sniper[1].hits / sniper[1].shots) * 100)}%` });
    const admiral = [...this.ids].sort((a, b) => this.afloat(b) - this.afloat(a))[0];
    if (admiral && this.afloat(admiral) > 0) out.push({ id: "admiral", emoji: "⚓", title: "Адмірал", playerId: admiral, text: `палуб на плаву: ${this.afloat(admiral)}` });
    const pirate = s.filter(([, v]) => v.cards >= 2).sort((a, b) => b[1].cards - a[1].cards)[0];
    if (pirate) out.push({ id: "pirate", emoji: "🏴‍☠️", title: "Пірат", playerId: pirate[0], text: `скарбів: ${pirate[1].cards}` });
    const sapper = s.filter(([, v]) => v.mines > 0).sort((a, b) => b[1].mines - a[1].mines)[0];
    if (sapper) out.push({ id: "sapper", emoji: "💥", title: "Сапер-невдаха", playerId: sapper[0], text: `мін: ${sapper[1].mines}` });
    const friendly = s.filter(([, v]) => v.friendly > 0).sort((a, b) => b[1].friendly - a[1].friendly)[0];
    if (friendly) out.push({ id: "friendly", emoji: "🤦", title: "Дружній вогонь", playerId: friendly[0], text: "влучання у власний корабель" });
    const trader = s.filter(([, v]) => v.merchant > 0).sort((a, b) => b[1].merchant - a[1].merchant)[0];
    if (trader) out.push({ id: "merchant", emoji: "⛵", title: "Гроза купців", playerId: trader[0], text: `влучань у купця: ${trader[1].merchant}` });
    const ghost = s.filter(([, v]) => v.ghost > 0).sort((a, b) => b[1].ghost - a[1].ghost)[0];
    if (ghost) out.push({ id: "ghost", emoji: "👻", title: "Летючий голландець", playerId: ghost[0], text: `влучань уже після загибелі флоту: ${ghost[1].ghost}` });
    const kraken = s.filter(([, v]) => v.kraken > 0).sort((a, b) => b[1].kraken - a[1].kraken)[0];
    if (kraken) out.push({ id: "kraken", emoji: "🐙", title: "Обід кракена", playerId: kraken[0], text: "кракен обрав саме цей флот" });
    return out;
  }

  // ---------- Дії гравців ----------

  onAction(playerId: string, raw: unknown) {
    if (!raw || typeof raw !== "object" || !this.stats.has(playerId)) return;
    const a = raw as Record<string, unknown>;
    // Голос за режим — поки триває вступ і розстановка (можна передумати)
    if (a.type === "mode" && (this.phase === "intro" || this.phase === "place") && (a.mode === "rounds" || a.mode === "last")) {
      this.votes.set(playerId, a.mode);
      this.refresh();
      return;
    }
    if (this.phase === "place") {
      if (this.ready.has(playerId)) return;
      if (a.type === "reroll" && (this.rerolls.get(playerId) ?? 0) > 0) {
        this.rerolls.set(playerId, this.rerolls.get(playerId)! - 1);
        this.fleets.set(playerId, []);
        this.fleets.set(playerId, this.placeFleet(playerId));
        this.refresh();
      }
      if (a.type === "place") {
        const ships = this.fleets.get(playerId)!;
        const i = Number(a.ship);
        const cell = Number(a.cell);
        const cells = ships[i] && Number.isInteger(cell) ? seaShipCells(this.size, cell, ships[i].cells.length, a.vertical === true) : null;
        if (!cells || !seaCanPlace(this.size, ships, i, cells)) return;
        ships[i].cells = cells;
        this.refresh();
        return;
      }
      if (a.type === "ready") {
        this.ready.add(playerId);
        this.refresh();
        this.maybeAllDone(this.ready.size, () => this.startBattle());
      }
      return;
    }
    if (this.phase === "aim" && a.type === "move") {
      const cell = Math.round(Number(a.cell));
      const dir = Math.round(Number(a.dir));
      if (!(dir >= 0 && dir < SEA_DIRS.length) || (this.movesLeft.get(playerId) ?? 0) <= 0) return;
      if (!this.fleets.get(playerId)!.some((s) => !s.hits.length && s.cells.includes(cell))) return;
      this.aims.delete(playerId);
      this.moves.set(playerId, { cell, dir });
      this.refresh();
      this.maybeAllDone(this.aims.size + this.moves.size, () => this.resolve());
      return;
    }
    if (this.phase === "aim" && a.type === "aim") {
      const cell = Math.round(Number(a.cell));
      if (!(cell >= 0 && cell < this.cells.length)) return;
      const card = typeof a.card === "string" && (a.card as SeaCardKind) in SEA_CARDS && this.hands.get(playerId)!.includes(a.card as SeaCardKind) ? (a.card as SeaCardKind) : null;
      const cell2 = Math.round(Number(a.cell2));
      if (card === "double" && !(cell2 >= 0 && cell2 < this.cells.length && cell2 !== cell)) return;
      const target = typeof a.target === "string" && this.ids.includes(a.target) && a.target !== playerId ? a.target : null;
      if (card && SEA_CARDS[card].target === "player" && !target) return;
      const ghost = this.afloat(playerId) === 0;
      const twice = card === "double" || (ghost && !card && cell2 >= 0 && cell2 < this.cells.length && cell2 !== cell);
      this.moves.delete(playerId);
      this.aims.set(playerId, { cell, card, cell2: twice ? cell2 : undefined, vertical: !!a.vertical, target, ghost });
      this.refresh();
      this.maybeAllDone(this.aims.size + this.moves.size, () => this.resolve());
    }
  }

  onConnectionChange() {
    if (this.phase === "aim") this.maybeAllDone(this.aims.size + this.moves.size, () => this.resolve());
    if (this.phase === "place") this.maybeAllDone(this.ready.size, () => this.startBattle());
    this.refresh();
  }

  private maybeAllDone(count: number, finish: () => void) {
    const connected = this.ctx.players().filter((p) => p.connected).length;
    if (connected > 0 && count >= connected && !this.cancelGrace) this.cancelGrace = this.ctx.schedule(SEA_TIMING.allDoneGrace, finish);
  }

  // ---------- Службове ----------

  private enter(phase: SeaPhase, ms: number | null, then?: () => void) {
    this.cancelTimer?.();
    this.cancelTimer = null;
    this.cancelGrace?.();
    this.cancelGrace = null;
    this.phase = phase;
    this.timer = ms === null ? null : { endsAt: this.ctx.now() + ms, duration: ms };
    if (ms !== null && then) this.cancelTimer = this.ctx.schedule(ms, then);
    this.refresh();
  }

  private refresh() {
    this.publish();
    this.sendPrivates();
  }

  private publish() {
    const fleets: SeaPublic["fleets"] = {};
    for (const id of this.ids)
      fleets[id] = {
        alive: this.afloat(id),
        total: (this.fleets.get(id) ?? []).reduce((s, sh) => s + sh.cells.length, 0),
        cards: this.hands.get(id)?.length ?? 0,
        shield: this.shields.has(id),
        ships: (this.fleets.get(id) ?? []).map((s) => ({ len: s.cells.length, hits: s.hits.length })).sort((a, b) => b.len - a.len),
      };
    // Гідрофон: відкрита порожня клітинка чує палуби довкола. Корабель відплив — число змінилося
    const near: Record<number, number> = {};
    this.cells.forEach((v, c) => {
      if (v === "m" || v === "t" || v === "x") near[c] = this.hidden(seaArea(this.size, c)).length;
    });
    const lit = this.flareArea.length && (this.phase === "event" || this.phase === "aim");
    const done = this.phase === "place" ? [...this.ready] : this.phase === "aim" ? [...this.aims.keys(), ...this.moves.keys()] : [];
    this.ctx.setPublic({
      phase: this.phase,
      timer: this.timer,
      serverNow: this.ctx.now(),
      size: this.size,
      round: this.round,
      totalRounds: this.mode === "last" ? 0 : this.totalRounds,
      mode: this.mode,
      votes: Object.fromEntries(this.votes),
      supply: this.supply,
      event: this.event,
      kraken: this.kraken,
      cells: this.cells,
      owners: this.owners,
      sunk: this.sunk,
      shots: this.phase === "resolve" ? this.shots : [],
      fleets,
      near,
      merchant: this.merchant,
      bounty: this.bounty,
      flare: lit ? { area: this.flareArea, decks: this.hidden(this.flareArea) } : null,
      colors: this.colors,
      done,
      inked: [...this.inked],
      whirled: [...this.whirled],
      multiplier: this.multiplier,
      awards: this.awards,
    });
  }

  private sendPrivates() {
    for (const id of this.ids) {
      const a = this.aims.get(id);
      this.ctx.setPrivate(id, {
        ships: this.fleets.get(id) ?? [],
        hand: this.hands.get(id) ?? [],
        shield: this.shields.has(id),
        rerolls: this.rerolls.get(id) ?? 0,
        ready: this.ready.has(id),
        aim: a
          ? {
              cells: a.card === "radar" ? seaArea(this.size, a.cell) : seaPattern(this.size, a.cell, a.ghost && !a.card ? "double" : a.card && SEA_CARDS[a.card].target === "cell" ? a.card : null, { cell2: a.cell2, vertical: a.vertical }),
              card: a.card,
              target: a.target,
            }
          : null,
        moves: this.movesLeft.get(id) ?? 0,
        move: this.moves.get(id) ?? null,
        moved: this.phase === "resolve" ? (this.moved.get(id) ?? null) : null,
        nudged: this.round === 1 && this.nudged.has(id),
        inked: this.phase === "aim" && this.inked.has(id),
        radar: this.radar.get(id) ?? [],
      });
    }
  }
}

function eventsFromEnv(): (SeaEventKind | null)[] | undefined {
  const raw = process.env.SEA_EVENTS;
  if (!raw) return undefined;
  return raw.split(",").map((s) => (s.trim() in SEA_EVENTS ? (s.trim() as SeaEventKind) : null));
}

export const seaGame: GameDefinition = {
  info: getGame("sea")!,
  // SEA_EVENTS=,,fog,kraken — події по раундах (показ, перевірка); SEA_ROUNDS=6 — скільки раундів
  create: (ctx) => new SeaGame(ctx, Number(process.env.SEA_ROUNDS) || SEA_ROUNDS, eventsFromEnv()),
};
