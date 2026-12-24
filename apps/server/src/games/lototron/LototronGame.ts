import {
  ALB_CONTACT_MS,
  LT,
  LT_EVENT_LIST,
  LT_HIT,
  LT_OWNED,
  LT_PART_LIST,
  LT_PICKS,
  LT_ROUNDS,
  LT_SPOTS,
  getGame,
  ltBalls,
  ltSlotX,
  ltWorth,
  type AlbPlan,
  type LtAction,
  type LtAward,
  type LtCard,
  type LtEventId,
  type LtFrame,
  type LtMode,
  type LtNote,
  type LtPart,
  type LtPartKind,
  type LtPhase,
  type LtPocket,
  type LtPrivate,
  type LtPublic,
} from "@vechirka/shared";
import type { GameContext, GameDefinition, GameInstance } from "../types.ts";
import { Board, type BoardHit } from "./board.ts";

/** Тривалості, мс */
export const LT_TIMING = {
  intro: 12_000,
  roundIntro: 7000,
  build: 40_000,
  /** Деталі стають на місця по одній */
  reveal: 1600,
  revealEach: 380,
  /** Довше кульки не літають: решту автомат ковтає */
  drop: 26_000,
  /** Відтоді нічого вже не затримує кульок */
  tired: 17_000,
  /** Між кульками одного гравця */
  gap: 620,
  roundEnd: 7500,
  quake: 1900,
  walk: 2600,
};
const speed = Number(process.env.GAME_SPEED) || 1;
if (speed !== 1) for (const k of Object.keys(LT_TIMING) as (keyof typeof LT_TIMING)[]) LT_TIMING[k] /= speed;
/** Для перевірок: LOTOTRON_PARTS=glue,dice — що роздавати; LOTOTRON_EVENTS=walk,none — події залпів */
const env = (name: string) => (process.env[name] ?? "").split(",").filter(Boolean);
const ONLY = env("LOTOTRON_PARTS").filter((k): k is LtPartKind => LT_PART_LIST.includes(k as LtPartKind));

export const LT_TICK = 1000 / 60;
const MYSTERY = [200, 100, 100, -50, -100];
const VALUES = [150, 80, 60, 40, 20, -40, -80];

interface Seat {
  id: string;
  hand: LtCard[];
  placed: { card: string; spot: number }[];
  slot: number;
  ready: boolean;
  nudged: boolean;
  score: number;
  hits: number;
  stats: { jackpots: number; holes: number; painted: number; tolls: number; best: number; mult: number };
}

export class LototronGame implements GameInstance {
  private phase: LtPhase = "intro";
  private timer: { endsAt: number; duration: number } | null = null;
  private cancelTimer: (() => void) | null = null;
  private stopLoop: (() => void) | null = null;
  private mode: LtMode = "five";
  seats: Seat[] = [];
  round = 0;
  private events: (LtEventId | null)[] = [];
  private pockets: LtPocket[] = [];
  private secret = 0;
  parts: LtPart[] = [];
  private fresh: number[] = [];
  private bumped: LtPublic["bumped"] = [];
  board: Board;
  /** Хто коли ще має скинути кульку */
  private queue: { at: number; seat: number; gold: boolean }[] = [];
  private nextJolt = 0;
  private tiredAt = 0;
  private notes: LtNote[] = [];
  private noteId = 0;
  private leader: string | null = null;
  private result: LtPublic["result"] = null;
  private awards: LtAward[] = [];
  private cardId = 0;
  private startedAt = 0;
  private lastTick = 0;
  private odd = false;
  private dirty = false;
  private publishedAt = 0;

  constructor(private ctx: GameContext<LtPublic, LtPrivate>) {
    this.board = new Board(() => ctx.random());
  }

  private get total() {
    return LT_ROUNDS[this.mode];
  }
  private get picks() {
    return LT_PICKS[this.mode];
  }
  private get event() {
    return this.events[Math.max(1, this.round) - 1] ?? null;
  }
  private get last() {
    return this.round === this.total;
  }

  start() {
    this.mode = (["five", "quick", "mess"] as const).find((m) => m === this.ctx.mode) ?? "five";
    this.seats = this.shuffle(this.ctx.players().slice(0, LT.maxPlayers)).map((p) => ({
      id: p.id,
      hand: [],
      placed: [],
      slot: 3,
      ready: false,
      nudged: false,
      score: 0,
      hits: 0,
      stats: { jackpots: 0, holes: 0, painted: 0, tolls: 0, best: 0, mult: 0 },
    }));
    const forced = env("LOTOTRON_EVENTS");
    const pool = this.shuffle(LT_EVENT_LIST);
    // Перший залп — без витівок, щоб роздивитись поле; «Безлад» витівки не чекає
    this.events = Array.from({ length: this.total }, (_, i) => {
      if (forced.length) return LT_EVENT_LIST.find((e) => e === forced[i % forced.length]) ?? null;
      return i === 0 && this.mode !== "mess" ? null : pool[i % pool.length];
    });
    if (this.mode === "mess") {
      const kinds = LT_PART_LIST.filter((k) => !LT_OWNED.includes(k));
      for (const spot of this.shuffle(LT_SPOTS.map((_, i) => i)).slice(0, 6)) this.parts.push({ spot, kind: this.any(kinds), dir: this.coin(), seat: null });
    }
    this.board.setParts(this.parts);
    this.makePockets();
    this.startedAt = this.lastTick = this.ctx.now();
    this.enter("intro", LT_TIMING.intro, () => this.nextRound());
    this.stopLoop = this.ctx.every(LT_TICK, () => this.tick());
    this.sendAll();
  }

  dispose() {
    this.cancelTimer?.();
    this.stopLoop?.();
  }

  /** Альбатрос хапає кульку просто з польоту, тримає й кидає */
  albatross(): AlbPlan | null {
    if (this.phase !== "drop") return null;
    const balls = this.board.balls.filter((b) => b.held === null && b.y < 420);
    if (!balls.length) return null;
    const b = this.any(balls);
    b.held = this.board.time + ALB_CONTACT_MS / 1000 + 0.9;
    b.inside = null;
    return { kind: "grab", phone: null, el: "lototron-field", at: [b.x / LT.w, b.y / LT.h], say: "Западліст краде кульку просто з автомата! Роздивився, не сподобалась, кидає назад." };
  }

  // ---------- Залп ----------

  private makePockets() {
    const kinds: Omit<LtPocket, "id">[] = [...VALUES.map((value) => ({ kind: "points" as const, value })), { kind: "mystery", value: null }, { kind: "thief", value: LT.steal }];
    // Поруч із джекпотом завжди яма: за великі гроші треба ризикувати
    let list = this.shuffle(kinds);
    for (let k = 0; k < 40; k++) {
      const at = list.findIndex((p) => p.value === 150);
      if ([list[at - 1], list[at + 1]].some((p) => p && p.value !== null && p.value < 0)) break;
      list = this.shuffle(kinds);
    }
    this.pockets = list.map((p, id) => ({ id, ...p }));
    this.secret = this.any(MYSTERY);
  }

  private nextRound() {
    this.round++;
    this.makePockets();
    this.fresh = [];
    this.bumped = [];
    this.notes = [];
    this.leader = null;
    this.result = null;
    for (const s of this.seats) {
      Object.assign(s, { placed: [], ready: false, nudged: false, score: 0 });
      s.hand = this.deal();
    }
    this.enter("roundIntro", LT_TIMING.roundIntro, () => this.startBuild());
    this.sendAll();
  }

  /** Три різні деталі; у «Безладі» чотири, бо ставити дві */
  private deal(): LtCard[] {
    const pool = this.shuffle(ONLY.length ? ONLY : LT_PART_LIST);
    return Array.from({ length: LT.hand + this.picks - 1 }, (_, i) => ({ id: `c${++this.cardId}`, kind: pool[i % pool.length], dir: this.coin() }));
  }

  private startBuild() {
    this.enter("build", LT_TIMING.build, () => this.endBuild());
    this.sendAll();
  }

  private endBuild() {
    if (this.phase !== "build") return;
    this.fresh = [];
    this.bumped = [];
    const claims: { part: LtPart; from: number }[] = [];
    this.seats.forEach((s, seat) => {
      // Хто не встиг, за того автомат ставить навмання
      const taken = new Set(s.placed.map((p) => p.spot));
      for (const c of s.hand) {
        if (s.placed.length >= this.picks) break;
        if (s.placed.some((p) => p.card === c.id)) continue;
        const free = LT_SPOTS.map((_, i) => i).filter((i) => !taken.has(i));
        const empty = free.filter((i) => !this.parts.some((p) => p.spot === i));
        const spot = this.any(empty.length ? empty : free);
        taken.add(spot);
        s.placed.push({ card: c.id, spot });
      }
      if (!s.ready && s.slot === 3 && !this.touched.has(s.id)) s.slot = Math.floor(this.ctx.random() * LT.slots);
      for (const p of s.placed) {
        const c = s.hand.find((x) => x.id === p.card)!;
        claims.push({ part: { spot: p.spot, kind: c.kind, dir: c.dir, seat }, from: p.spot });
      }
    });
    this.touched.clear();
    // Кілька деталей в одне місце: одна лишається, решта відлітає на вільні
    const placed = new Map<number, LtPart>();
    const homeless: { part: LtPart; from: number }[] = [];
    for (const c of this.shuffle(claims)) {
      if (placed.has(c.part.spot)) homeless.push(c);
      else placed.set(c.part.spot, c.part);
    }
    for (const c of homeless) {
      const free = LT_SPOTS.map((_, i) => i).filter((i) => !placed.has(i) && !this.parts.some((p) => p.spot === i));
      const to = free.length ? this.any(free) : null;
      if (to !== null) placed.set(to, { ...c.part, spot: to });
      this.bumped.push({ seat: c.part.seat!, from: c.from, to });
    }
    this.parts = [...this.parts.filter((p) => !placed.has(p.spot)), ...placed.values()];
    this.fresh = [...placed.keys()];
    this.board.setParts(this.parts);
    this.enter("reveal", LT_TIMING.reveal + LT_TIMING.revealEach * this.fresh.length, () => this.startDrop());
    this.sendAll();
  }
  /** Хто хоч раз торкнувся жолоба: інакше автомат сипле звідки заманеться */
  private touched = new Set<string>();

  private startDrop() {
    const b = this.board;
    const e = this.event;
    b.refill();
    b.gravity = e === "moon" ? 270 : 640;
    b.bounce = e === "rubber" ? 0.92 : 0.5;
    const now = this.ctx.now();
    const n = ltBalls(this.seats.length) + (e === "rain" ? 2 : 0);
    // Черга розсунута, щоб сусіди в одному жолобі не сипали одночасно
    this.queue = this.seats.flatMap((_, seat) => Array.from({ length: n }, (_, i) => ({ at: now + 500 / speed + (i + seat / this.seats.length) * LT_TIMING.gap, seat, gold: e === "gold" && i === 0 })));
    this.nextJolt = now + LT_TIMING.quake;
    this.tiredAt = now + LT_TIMING.tired;
    this.enter("drop", LT_TIMING.drop, () => this.endRound());
    this.sendAll();
  }

  private endRound() {
    if (this.phase !== "drop") return;
    this.board.balls = [];
    this.queue = [];
    const mult = this.last ? 2 : 1;
    const rows = this.seats.map((s) => ({ id: s.id, place: 0, score: s.score, points: Math.max(0, s.score) * mult })).sort((a, b) => b.score - a.score);
    rows.forEach((r, i) => (r.place = i && rows[i - 1].score === r.score ? rows[i - 1].place : i + 1));
    for (const r of rows) if (r.points) this.ctx.addScore(r.id, r.points);
    this.result = rows;
    if (this.last) this.awards = this.makeAwards();
    this.enter("roundEnd", LT_TIMING.roundEnd, () => (this.last ? this.enter("final", null) : this.nextRound()));
    this.sendAll();
  }

  // ---------- Такт ----------

  private tick() {
    const now = this.ctx.now();
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTick) / 1000));
    this.lastTick = now;
    if (this.phase === "drop") {
      const b = this.board;
      for (const q of this.queue.filter((q) => q.at <= now)) {
        const x = ltSlotX(this.seats[q.seat].slot);
        b.spawn(q.seat, x, { gold: q.gold });
        b.emit(LT_HIT.drop, x, LT.top, q.seat);
      }
      this.queue = this.queue.filter((q) => q.at > now);
      if (now >= this.tiredAt) b.tired = true;
      if (this.event === "quake" && now >= this.nextJolt) {
        this.nextJolt = now + LT_TIMING.quake * (0.7 + this.ctx.random() * 0.6);
        b.nudge(this.coin(), null);
        b.emit(LT_HIT.quake, LT.w / 2, LT.h / 2);
      }
      if (this.event === "walk" && now >= this.nextJolt) {
        this.nextJolt = now + LT_TIMING.walk;
        this.pockets = [this.pockets[this.pockets.length - 1], ...this.pockets.slice(0, -1)];
        this.dirty = true;
      }
      for (const h of b.step(dt * speed)) this.onHit(h);
      if (!this.queue.length && !b.balls.length) {
        // Дати роздивитись останнє влучання
        if (!this.closing) this.closing = now + 900 / speed;
        else if (now >= this.closing) {
          this.closing = 0;
          this.endRound();
        }
      } else this.closing = 0;
    }
    if (this.dirty && now - this.publishedAt > 150) this.publish();
    this.odd = !this.odd;
    if (!this.odd && this.phase === "drop") this.ctx.stream(this.frame(now));
  }
  private closing = 0;

  private frame(now: number): LtFrame {
    const r = Math.round;
    return {
      t: r(now - this.startedAt),
      b: this.board.balls.map((b) => [b.id, r(b.x), r(b.y), b.seat, b.mult, b.gold ? 1 : 0]),
      e: this.board.readEvents(),
      m: this.board.magnetOn ? 1 : 0,
    };
  }

  private onHit(h: BoardHit) {
    const owner = this.seats[h.ball.seat];
    if (h.kind === "part") {
      const { kind, seat } = h.part;
      const host = seat === null ? null : this.seats[seat];
      // Фарба вже перефарбувала: власник кульки — хазяїн деталі
      if (kind === "paint" && host) {
        host.stats.painted++;
        if (host.stats.painted % 4 === 0) this.note({ kind: "paint", who: host.id });
      }
      if (kind === "toll" && host && host !== owner) {
        host.stats.tolls += LT.toll;
        this.add(host, LT.toll);
        this.add(owner, -LT.toll);
      }
      if (kind === "dice") {
        owner.stats.mult = Math.max(owner.stats.mult, h.ball.mult);
        this.note({ kind: h.ball.mult === 3 ? "dice3" : h.ball.mult === 0 ? "dice0" : "flip", who: owner.id, value: h.ball.mult });
      }
      return;
    }
    const p = this.pockets[h.pocket];
    if (p.value === null) {
      p.value = this.secret;
      this.board.emit(LT_HIT.mystery, h.ball.x, LT.goal, h.ball.seat, p.value);
      this.note({ kind: "mystery", who: owner.id, value: p.value });
    }
    const got = ltWorth(p.value, h.ball.mult, h.ball.gold);
    this.add(owner, got);
    owner.hits++;
    owner.stats.best = Math.max(owner.stats.best, got);
    if (p.kind === "thief" && got > 0) {
      // Краде в того, хто веде серед решти, але в мінус не заганяє
      const rich = this.seats.filter((s) => s !== owner && s.score > 0).sort((a, b) => b.score - a.score)[0];
      if (rich) this.add(rich, -Math.min(rich.score, got));
      this.board.emit(LT_HIT.thief, h.ball.x, LT.goal, h.ball.seat, got);
      this.note({ kind: "thief", who: owner.id, whom: rich?.id ?? null, value: got });
    } else this.board.emit(LT_HIT.pocket, h.ball.x, LT.goal, h.ball.seat, got);
    if (got >= 150) {
      owner.stats.jackpots++;
      this.note({ kind: "jackpot", who: owner.id, value: got });
    } else if (got < 0) {
      owner.stats.holes++;
      if (got <= -80) this.note({ kind: "hole", who: owner.id, value: got });
    }
    this.sendPrivate(owner);
  }

  private add(s: Seat, n: number) {
    if (!n) return;
    s.score += n;
    this.dirty = true;
    const top = [...this.seats].sort((a, b) => b.score - a.score)[0].id;
    if (top !== this.leader) {
      if (this.leader) this.note({ kind: "leader", who: top });
      this.leader = top;
    }
  }

  private note(n: Omit<LtNote, "id">) {
    this.notes = [...this.notes.slice(-5), { id: ++this.noteId, ...n }];
    this.dirty = true;
  }

  // ---------- Дії ----------

  onAction(id: string, raw: unknown) {
    const a = raw as LtAction | null;
    const s = this.seats.find((x) => x.id === id);
    if (!a || typeof a !== "object" || !s) return;
    if (a.t === "nudge") {
      if (this.phase !== "drop" || s.nudged || (a.dir !== 1 && a.dir !== -1)) return;
      s.nudged = true;
      this.board.nudge(a.dir, this.seats.indexOf(s));
      this.board.emit(LT_HIT.nudge, a.dir > 0 ? 0 : LT.w, LT.h / 2, this.seats.indexOf(s), a.dir);
      this.note({ kind: "nudge", who: s.id });
      return this.sendPrivate(s);
    }
    if (this.phase !== "build") return;
    if (a.t === "edit") s.ready = false;
    else if (s.ready) return;
    else if (a.t === "slot" && Number.isInteger(a.slot) && a.slot >= 0 && a.slot < LT.slots) {
      s.slot = a.slot;
      this.touched.add(s.id);
    } else if (a.t === "put" && Number.isInteger(a.spot) && LT_SPOTS[a.spot] && s.hand.some((c) => c.id === a.card)) {
      // Та сама деталь переїжджає, а місце звільняється від своєї ж попередньої; зайву найдавнішу забираємо
      s.placed = [...s.placed.filter((p) => p.card !== a.card && p.spot !== a.spot), { card: a.card, spot: a.spot }].slice(-this.picks);
    } else if (a.t === "ready" && s.placed.length === this.picks) {
      s.ready = true;
      this.touched.add(s.id);
    } else return;
    this.sendPrivate(s);
    this.publish();
    this.checkReady();
  }

  onConnectionChange() {
    this.publish();
    this.checkReady();
  }

  /** Відключених не чекаємо */
  private checkReady() {
    if (this.phase !== "build") return;
    const here = new Set(this.ctx.players().filter((p) => p.connected).map((p) => p.id));
    const wait = this.seats.filter((s) => here.has(s.id));
    if (wait.length && wait.every((s) => s.ready)) this.enter("build", 500 / speed, () => this.endBuild());
  }

  // ---------- Різне ----------

  private makeAwards(): LtAward[] {
    const best = (f: (s: Seat) => number) => {
      const s = [...this.seats].sort((a, b) => f(b) - f(a))[0];
      return f(s) > 0 ? s : null;
    };
    const out: LtAward[] = [];
    const give = (id: string, emoji: string, title: string, s: Seat | null, text: (s: Seat) => string) => s && out.push({ id, emoji, title, playerId: s.id, text: text(s) });
    give("jackpot", "🎰", "Улюбленець автомата", best((s) => s.stats.jackpots), (s) => `Найкраща кулька: +${s.stats.best}`);
    give("holes", "🕳️", "Знавець ям", best((s) => s.stats.holes), (s) => `Кульок у мінус: ${s.stats.holes}`);
    give("paint", "🎨", "Рейдер із пензлем", best((s) => s.stats.painted), (s) => `Перефарбовано чужих кульок: ${s.stats.painted}`);
    give("toll", "🚧", "Господар шлагбаума", best((s) => s.stats.tolls), (s) => `Зібрано за проїзд: ${s.stats.tolls}`);
    return out;
  }

  private any<T>(list: T[]): T {
    return list[Math.min(list.length - 1, Math.floor(this.ctx.random() * list.length))];
  }
  private coin(): 1 | -1 {
    return this.ctx.random() < 0.5 ? 1 : -1;
  }
  private shuffle<T>(list: readonly T[]): T[] {
    const a = [...list];
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(this.ctx.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  private enter(phase: LtPhase, ms: number | null, then?: () => void) {
    this.cancelTimer?.();
    this.cancelTimer = null;
    this.phase = phase;
    this.timer = ms === null ? null : { endsAt: this.ctx.now() + ms, duration: ms };
    if (ms !== null && then) this.cancelTimer = this.ctx.schedule(ms, then);
    this.publish();
  }

  private publish() {
    this.dirty = false;
    this.publishedAt = this.ctx.now();
    const open = ["reveal", "drop", "roundEnd"].includes(this.phase);
    this.ctx.setPublic({
      phase: this.phase,
      serverNow: this.ctx.now(),
      timer: this.timer,
      mode: this.mode,
      seats: this.seats.map((s) => s.id),
      round: Math.max(1, this.round),
      totalRounds: this.total,
      multiplier: this.last ? 2 : 1,
      event: this.event,
      pockets: this.pockets,
      parts: this.parts,
      fresh: this.fresh,
      bumped: this.bumped,
      slots: open ? Object.fromEntries(this.seats.map((s) => [s.id, s.slot])) : {},
      ready: this.seats.filter((s) => s.ready).map((s) => s.id),
      scores: Object.fromEntries(this.seats.map((s) => [s.id, s.score])),
      left: this.board.balls.length + this.queue.length,
      nudged: this.seats.filter((s) => s.nudged).map((s) => s.id),
      notes: this.notes,
      result: this.result,
      awards: this.awards,
    });
  }

  private sendAll() {
    for (const s of this.seats) this.sendPrivate(s);
  }

  private sendPrivate(s: Seat) {
    this.ctx.setPrivate(s.id, {
      seat: this.seats.indexOf(s),
      hand: s.hand,
      picks: this.picks,
      placed: s.placed,
      slot: s.slot,
      ready: s.ready,
      canNudge: this.phase === "drop" && !s.nudged,
      hits: s.hits,
    });
  }
}

export const lototronGame: GameDefinition = {
  info: getGame("lototron")!,
  create: (ctx) => new LototronGame(ctx),
};
