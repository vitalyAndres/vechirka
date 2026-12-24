import {
  ALB_CONTACT_MS,
  TT,
  TT_ARENA_LIST,
  TT_BOT_LIST,
  TT_BOTS,
  TT_COOLDOWN,
  TT_ITEMS_EACH,
  TT_ITEM_LIST,
  TT_ROUNDS,
  TT_VIEW,
  getGame,
  ttPayout,
  ttScreenY,
  type AlbPlan,
  type TtAction,
  type TtArena,
  type TtAward,
  type TtBotId,
  type TtCard,
  type TtItem,
  type TtMode,
  type TtNote,
  type TtPhase,
  type TtPrivate,
  type TtPublic,
} from "@vechirka/shared";
import type { GameContext, GameDefinition, GameInstance } from "../types.ts";
import { FIGHT_LIMIT, FIGHT_STEP, Fight, oddsFor, winShares, type FightNews } from "./fight.ts";

/** Тривалості, мс */
export const TT_TIMING = {
  intro: 12_000,
  roundIntro: 9000,
  bet: 35_000,
  /** Каси зачинено, видно гроші на кожному */
  ready: 4500,
  fight: (FIGHT_LIMIT + 3) * 1000,
  /** Дати порадіти переможцеві, перш ніж рахувати гроші */
  after: 1800,
  roundEnd: 12_000,
};
const speed = Number(process.env.GAME_SPEED) || 1;
if (speed !== 1) for (const k of Object.keys(TT_TIMING) as (keyof typeof TT_TIMING)[]) TT_TIMING[k] /= speed;
/** Для перевірок: TOTE_ITEMS=can,oil — що роздавати; TOTE_ARENAS=pit,wheel; TOTE_BOTS=ram,plug,pea,top — хто б'ється */
const env = (name: string) => (process.env[name] ?? "").split(",").filter(Boolean);
const only = <T extends string>(name: string, all: readonly T[]) => env(name).filter((x): x is T => all.includes(x as T));

export const TT_TICK = 1000 / 30;
/** Скільки разів прокрутити бій наперед: спершу начорно, щоб відсіяти нудні пари, тоді начисто */
const TRIAL = 40;
const RUNS = 160;
/** Прогонів за такт, щоб сервер не заїкався */
const RUNS_PER_TICK = 4;
/** Скільки складів перебрати і який уважати цікавим: ні певного переможця, ні безнадійного */
const TRIES = 14;
const FAIR = { top: 0.46, low: 0.08 };
/** Чемпіон виходить на наступний бій пом'ятим */
const CHAMP_HEALTH = 0.85;

interface Contender {
  bot: TtBotId;
  health: number;
  champ: boolean;
}
interface Seat {
  id: string;
  bets: number[];
  ready: boolean;
  hand: TtCard[];
  nextAt: number;
  threw: TtItem[];
  /** Скільки кинутого комусь справді дісталося */
  stats: { best: number; bestOdds: number; blast: number; care: number; own: number };
}

export class ToteGame implements GameInstance {
  private phase: TtPhase = "intro";
  private timer: { endsAt: number; duration: number } | null = null;
  private cancelTimer: (() => void) | null = null;
  private stopLoop: (() => void) | null = null;
  private mode: TtMode = "evening";
  seats: Seat[] = [];
  round = 0;
  private arenas: TtArena[] = [];
  private card: Contender[] = [];
  private champions: TtBotId[] = [];
  private seen: TtBotId[] = [];
  private odds: number[] = [0, 0, 0, 0];
  /** Наступний бій добираємо, поки всі дивляться пояснення чи касу */
  private job: { arena: TtArena; list: TtBotId[]; back: TtBotId[]; card: Contender[]; wins: number[]; runs: number; tries: number; best: { card: Contender[]; wins: number[]; runs: number; gap: number } | null } | null = null;
  private next: { card: Contender[]; odds: number[] } | null = null;
  fight: Fight | null = null;
  private over = 0;
  private places = [0, 0, 0, 0];
  private tossed = 0;
  private notes: TtNote[] = [];
  private noteId = 0;
  private cardId = 0;
  private result: TtPublic["result"] = null;
  private awards: TtAward[] = [];
  private startedAt = 0;
  private lastTick = 0;
  private rest = 0;
  private dotsAt = 0;

  constructor(private ctx: GameContext<TtPublic, TtPrivate>) {}

  private get total() {
    return TT_ROUNDS[this.mode];
  }
  private get last() {
    return this.round === this.total;
  }
  private get arena(): TtArena {
    return this.arenas[Math.max(1, this.round) - 1];
  }

  start() {
    this.mode = (["evening", "quick", "rigged"] as const).find((m) => m === this.ctx.mode) ?? "evening";
    this.seats = this.shuffle(this.ctx.players().slice(0, TT.maxPlayers)).map((p) => ({
      id: p.id,
      bets: [0, 0, 0, 0],
      ready: false,
      hand: [],
      nextAt: 0,
      threw: [],
      stats: { best: 0, bestOdds: 0, blast: 0, care: 0, own: 0 },
    }));
    const forced = only("TOTE_ARENAS", TT_ARENA_LIST);
    // Перший бій у звичайному гаражі, щоб роздивитися самих роботів
    const pool = ["garage" as TtArena, ...this.shuffle(TT_ARENA_LIST.filter((a) => a !== "garage"))];
    this.arenas = Array.from({ length: this.total }, (_, i) => (forced.length ? forced[i % forced.length] : pool[i % pool.length]));
    this.prepare();
    this.card = this.job!.card;
    this.startedAt = this.lastTick = this.ctx.now();
    this.enter("intro", TT_TIMING.intro, () => this.nextRound());
    this.stopLoop = this.ctx.every(TT_TICK, () => this.tick());
    this.sendAll();
  }

  dispose() {
    this.cancelTimer?.();
    this.stopLoop?.();
  }

  /** Альбатрос підіймає бійця за шкірку й кидає в інший куток */
  albatross(): AlbPlan | null {
    const f = this.fight;
    if (this.phase !== "fight" || !f || f.done) return null;
    const list = f.alive.filter((b) => b.z <= 0 && b.held < f.time);
    if (!list.length) return null;
    const b = this.any(list);
    f.snatch(b.i, ALB_CONTACT_MS / 1000 + 0.9);
    return { kind: "grab", phone: null, el: "tote-field", at: [b.x / TT_VIEW.w, ttScreenY(b.y, 40) / TT_VIEW.h], say: `Западліст виносить бійця просто з рингу! ${TT_BOTS[b.bot].name}, тримайся за щось.` };
  }

  // ---------- Бій від афіші до каси ----------

  /** Хто б'ється далі: чемпіон минулого бою, а у фіналі всі чемпіони вечора; решта свіжі */
  private prepare() {
    const forced = only("TOTE_BOTS", TT_BOT_LIST);
    const final = this.round + 1 === this.total;
    const back = forced.length >= 4 ? [] : final ? [...new Set(this.champions)].slice(-3) : this.champions.slice(-1);
    const fresh = forced.length >= 4 ? forced : TT_BOT_LIST.filter((b) => !back.includes(b));
    // Спершу ті, кого ще не бачили; для перебору лишаємо трохи більше, ніж треба
    const list = this.shuffle(fresh).sort((a, b) => Number(this.seen.includes(a)) - Number(this.seen.includes(b))).slice(0, TT.fighters - back.length + 3);
    this.next = null;
    this.job = { arena: this.arenas[this.round], list, back, card: [], wins: [], runs: 0, tries: 0, best: null };
    this.candidate();
  }

  private candidate() {
    const j = this.job!;
    j.tries++;
    j.card = this.shuffle([...j.back, ...this.shuffle(j.list)].slice(0, TT.fighters)).map((bot) => ({ bot, champ: j.back.includes(bot), health: j.back.includes(bot) ? CHAMP_HEALTH : 1 }));
    j.wins = [0, 0, 0, 0];
    j.runs = 0;
  }

  private runJob(count: number) {
    const j = this.job;
    if (!j) return;
    winShares(j.card, j.arena, () => this.ctx.random(), count).forEach((p, i) => (j.wins[i] += p * count));
    j.runs += count;
    if (j.runs === TRIAL && j.tries <= TRIES) {
      const share = j.wins.map((w) => w / j.runs);
      const gap = Math.max(0, Math.max(...share) - FAIR.top) + Math.max(0, FAIR.low - Math.min(...share));
      if (gap > 0) {
        if (!j.best || gap < j.best.gap) j.best = { card: j.card, wins: j.wins, runs: j.runs, gap };
        if (j.tries < TRIES) return this.candidate();
        // Ідеального складу не трапилось: беремо найрівніший із перебраних
        Object.assign(j, { card: j.best.card, wins: j.best.wins, runs: j.best.runs, tries: TRIES + 1 });
      }
    }
    if (j.runs < RUNS) return;
    this.next = { card: j.card, odds: j.wins.map((w) => oddsFor(w / j.runs)) };
    this.job = null;
  }

  private nextRound() {
    // Пояснення пропустили раніше, ніж дорахувалося: беремо найкращий склад із перебраних і дораховуємо за раз
    if (this.job) this.job.tries = Math.max(this.job.tries, TRIES);
    while (this.job) this.runJob(RUNS_PER_TICK);
    this.round++;
    this.card = this.next!.card;
    this.odds = this.next!.odds;
    this.seen.push(...this.card.map((c) => c.bot));
    this.places = [0, 0, 0, 0];
    this.fight = null;
    this.result = null;
    this.notes = [];
    this.tossed = 0;
    const pool = only("TOTE_ITEMS", TT_ITEM_LIST);
    for (const s of this.seats) {
      const kinds = this.shuffle(pool.length ? pool : TT_ITEM_LIST);
      Object.assign(s, { bets: [0, 0, 0, 0], ready: false, nextAt: 0, threw: [] });
      s.hand = Array.from({ length: TT_ITEMS_EACH[this.mode] }, (_, i) => ({ id: `t${++this.cardId}`, kind: kinds[i % kinds.length] }));
    }
    this.enter("roundIntro", TT_TIMING.roundIntro, () => this.startBet());
    this.sendAll();
  }

  private startBet() {
    this.enter("bet", TT_TIMING.bet, () => this.closeBets());
    this.sendAll();
  }

  private closeBets() {
    if (this.phase !== "bet") return;
    for (const s of this.seats) {
      // Незданих квитків каса не повертає: ставить навмання
      while (this.sum(s.bets) < TT.tickets) s.bets[Math.floor(this.ctx.random() * TT.fighters)]++;
      s.ready = true;
    }
    this.fight = new Fight(this.card, this.arena, () => this.ctx.random());
    this.enter("ready", TT_TIMING.ready, () => this.startFight());
    this.ctx.stream(this.fight.frame(this.ctx.now() - this.startedAt));
    this.sendAll();
  }

  private startFight() {
    this.over = 0;
    this.rest = 0;
    this.lastTick = this.ctx.now();
    this.enter("fight", TT_TIMING.fight, () => this.endFight());
    this.sendAll();
  }

  private endFight() {
    const f = this.fight;
    if (this.phase !== "fight" || !f) return;
    this.places = f.places();
    const winner = this.places.indexOf(1);
    this.champions = [...this.champions.filter((b) => b !== this.card[winner].bot), this.card[winner].bot];
    const fighters = this.card.map((_, i) => ({ odds: this.odds[i], place: this.places[i] }));
    const mult = this.last ? 2 : 1;
    this.result = this.seats
      .map((s) => {
        const points = ttPayout(s.bets, fighters, mult);
        if (points) this.ctx.addScore(s.id, points);
        if (s.bets[winner] && points > s.stats.best) Object.assign(s.stats, { best: points, bestOdds: this.odds[winner] });
        return { id: s.id, bets: s.bets, points, threw: s.threw };
      })
      .sort((a, b) => b.points - a.points);
    if (this.last) this.awards = this.makeAwards();
    else this.prepare();
    this.enter("roundEnd", TT_TIMING.roundEnd, () => (this.last ? this.enter("final", null) : this.nextRound()));
    this.sendAll();
  }

  private tick() {
    const now = this.ctx.now();
    const dt = Math.min(0.1, Math.max(0, (now - this.lastTick) / 1000));
    this.lastTick = now;
    if (this.job) this.runJob(RUNS_PER_TICK);
    const f = this.fight;
    if (!f || (this.phase !== "fight" && this.phase !== "ready")) return;
    if (this.phase === "fight") {
      this.rest += dt * speed;
      while (this.rest >= FIGHT_STEP) {
        this.rest -= FIGHT_STEP;
        f.step();
      }
      const news = f.readNews();
      for (const n of news) this.onNews(n);
      if (news.length || now - this.dotsAt > 350) {
        this.dotsAt = now;
        this.publish();
      }
      if (f.done) {
        this.over ||= now + TT_TIMING.after;
        if (now >= this.over) return this.endFight();
      }
    }
    this.ctx.stream(f.frame(now - this.startedAt));
  }

  private onNews(n: FightNews) {
    if (n.kind === "out") {
      this.note(n.pit ? "pit" : "out", n.who, n.by);
      if (this.fight!.alive.length === 2) this.note("last2", -1, -1);
    } else if (n.kind === "press" || n.kind === "toss") this.note(n.kind, n.who, n.kind === "toss" ? n.by : -1);
    else {
      const s = this.seats[n.seat];
      const mine = n.who >= 0 && !!s?.bets[n.who];
      if (s && n.item === "can") mine ? (s.stats.own += n.damage) : (s.stats.blast += n.damage);
      if (s && (n.item === "wrench" || n.item === "energy")) mine ? s.stats.care++ : 0;
      const kind = ({ can: "boom", wrench: "heal", energy: "rage", bribe: "bribe", dummy: "dummy", magnet: "magnet", oil: null } as const)[n.item];
      if (kind) this.note(kind, n.who, -1);
    }
  }

  private note(kind: TtNote["kind"], who: number, by: number) {
    this.notes = [...this.notes.slice(-5), { id: ++this.noteId, kind, who, by }];
  }

  // ---------- Дії ----------

  onAction(id: string, raw: unknown) {
    const a = raw as TtAction | null;
    const s = this.seats.find((x) => x.id === id);
    if (!a || typeof a !== "object" || !s) return;
    if (a.t === "toss") return this.toss(s, a);
    if (this.phase !== "bet") return;
    if (a.t === "edit") s.ready = false;
    else if (s.ready) return;
    else if (a.t === "bet") {
      const b = a.bets;
      if (!Array.isArray(b) || b.length !== TT.fighters || b.some((n) => !Number.isInteger(n) || n < 0) || this.sum(b) > TT.tickets) return;
      s.bets = [...b];
    } else if (a.t === "ready" && this.sum(s.bets) === TT.tickets) s.ready = true;
    else return;
    this.sendPrivate(s);
    this.publish();
    this.checkReady();
  }

  private toss(s: Seat, a: Extract<TtAction, { t: "toss" }>) {
    const now = this.ctx.now();
    const c = s.hand.find((x) => x.id === a.card);
    if (this.phase !== "fight" || !this.fight || this.fight.done || !c || now < s.nextAt || !Number.isFinite(a.x) || !Number.isFinite(a.y)) return;
    s.hand = s.hand.filter((x) => x !== c);
    s.nextAt = now + TT_COOLDOWN[this.mode] / speed;
    s.threw = [...s.threw, c.kind];
    this.fight.toss(c.kind, a.x, a.y, this.seats.indexOf(s));
    this.tossed++;
    this.sendPrivate(s);
    this.publish();
  }

  onConnectionChange() {
    this.publish();
    this.checkReady();
  }

  /** Відключених не чекаємо */
  private checkReady() {
    if (this.phase !== "bet") return;
    const here = new Set(this.ctx.players().filter((p) => p.connected).map((p) => p.id));
    const wait = this.seats.filter((s) => here.has(s.id));
    if (wait.length && wait.every((s) => s.ready)) this.closeBets();
  }

  // ---------- Різне ----------

  private makeAwards(): TtAward[] {
    const best = (f: (s: Seat) => number) => {
      const s = [...this.seats].sort((a, b) => f(b) - f(a))[0];
      return f(s) > 0 ? s : null;
    };
    const out: TtAward[] = [];
    const give = (id: string, emoji: string, title: string, s: Seat | null, text: (s: Seat) => string) => s && out.push({ id, emoji, title, playerId: s.id, text: text(s) });
    give("win", "🎟️", "Золотий квиток", best((s) => s.stats.best), (s) => `Найбільший виграш: ${s.stats.best} за коефіцієнтом ×${String(s.stats.bestOdds).replace(".", ",")}`);
    give("blast", "🧨", "Нещасний випадок", best((s) => Math.round(s.stats.blast)), (s) => `Шкоди чужим від каністр: ${Math.round(s.stats.blast)}`);
    give("care", "🔧", "Таємний механік", best((s) => s.stats.care), (s) => `Подарунків своїм бійцям: ${s.stats.care}`);
    give("own", "🤦", "Дружній вогонь", best((s) => Math.round(s.stats.own)), (s) => `Шкоди власному бійцеві: ${Math.round(s.stats.own)}`);
    return out;
  }

  private sum(list: number[]) {
    return list.reduce((a, b) => a + b, 0);
  }
  private any<T>(list: T[]): T {
    return list[Math.min(list.length - 1, Math.floor(this.ctx.random() * list.length))];
  }
  private shuffle<T>(list: readonly T[]): T[] {
    const a = [...list];
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(this.ctx.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  private enter(phase: TtPhase, ms: number | null, then?: () => void) {
    this.cancelTimer?.();
    this.cancelTimer = null;
    this.phase = phase;
    this.timer = ms === null ? null : { endsAt: this.ctx.now() + ms, duration: ms };
    if (ms !== null && then) this.cancelTimer = this.ctx.schedule(ms, then);
    this.publish();
  }

  private publish() {
    const f = this.fight;
    const closed = this.phase !== "intro" && this.phase !== "roundIntro" && this.phase !== "bet";
    this.ctx.setPublic({
      phase: this.phase,
      serverNow: this.ctx.now(),
      timer: this.phase === "fight" ? null : this.timer,
      mode: this.mode,
      seats: this.seats.map((s) => s.id),
      round: Math.max(1, this.round),
      totalRounds: this.total,
      multiplier: this.last ? 2 : 1,
      arena: this.arena,
      fighters: this.card.map((c, i) => ({
        bot: c.bot,
        champ: c.champ,
        odds: this.odds[i],
        hp: f ? Math.max(0, Math.round((f.fighters[i].hp / f.fighters[i].max) * 100)) : Math.round(c.health * 100),
        out: f ? f.fighters[i].out !== null : false,
        place: this.places[i],
        tickets: closed ? this.seats.reduce((n, s) => n + s.bets[i], 0) : null,
      })),
      ready: this.seats.filter((s) => s.ready).map((s) => s.id),
      dots: f ? f.fighters.map((b) => [Math.round(b.x), Math.round(b.y)]) : [],
      tossed: this.tossed,
      notes: this.notes,
      result: this.result,
      awards: this.awards,
    });
  }

  private sendAll() {
    for (const s of this.seats) this.sendPrivate(s);
  }

  private sendPrivate(s: Seat) {
    this.ctx.setPrivate(s.id, { seat: this.seats.indexOf(s), bets: s.bets, ready: s.ready, hand: s.hand, nextAt: s.nextAt });
  }
}

export const toteGame: GameDefinition = {
  info: getGame("tote")!,
  create: (ctx) => new ToteGame(ctx),
};
