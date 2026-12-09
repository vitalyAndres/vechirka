import {
  BOARD,
  CHAPAEV_POINTS,
  getGame,
  type ChapaevAim,
  type ChapaevAward,
  type ChapaevDisc,
  type ChapaevPhase,
  type ChapaevPublic,
  type ChapaevSeat,
  type ChapaevShotResult,
  type ChapaevStats,
  type ChapaevTrack,
} from "@vechirka/shared";
import type { GameContext, GameDefinition, GameInstance } from "../types.ts";
import { simulateShot, TRACK_STEP } from "./physics.ts";

/** Тривалості, мс */
export const CHAPAEV_TIMING = {
  intro: 8000,
  roundIntro: 4500,
  /** Час на приціл */
  aim: 25_000,
  /** Пауза після зупинки шашок */
  result: 1800,
  roundEnd: 5000,
  /** Хід гравця без зв'язку пропускаємо швидко */
  skipOffline: 1500,
};

const speed = Number(process.env.GAME_SPEED) || 1;
if (speed !== 1) for (const k of Object.keys(CHAPAEV_TIMING) as (keyof typeof CHAPAEV_TIMING)[]) CHAPAEV_TIMING[k] /= speed;

/**
 * План гри. Шашок небагато, щоб раунди були короткими:
 * двоє — по 4, до двох перемог; 3–4 гравці — по 3; 5–8 — по 2.
 */
export function chapaevPlan(players: number) {
  if (players <= 2) return { mode: "duo" as const, discs: 4, rounds: 3, winsNeeded: 2, shots: 20 };
  return { mode: "ffa" as const, discs: players <= 4 ? 3 : 2, rounds: players <= 5 ? 3 : 2, winsNeeded: Infinity, shots: Math.max(20, players * 4) };
}

/** Мінімальна сила, щоб удар не був «нульовим» */
const MIN_POWER = 0.06;

export class ChapaevGame implements GameInstance {
  private phase: ChapaevPhase = "intro";
  private timer: { endsAt: number; duration: number } | null = null;
  private cancelTimer: (() => void) | null = null;

  private plan = chapaevPlan(2);
  private order: string[] = [];
  private roundNo = 0;
  private seats: ChapaevSeat[] = [];
  private discs: ChapaevDisc[] = [];
  private turnIdx = 0;
  private turn: string | null = null;
  private shotNo = 0;
  private shotsLeft = 0;
  private aim: ChapaevAim | null = null;
  private last: ChapaevShotResult | null = null;
  private roundWinner: string | null = null;
  private roundByShots = false;
  private wins = new Map<string, number>();
  private stats = new Map<string, ChapaevStats>();
  private awards: ChapaevAward[] = [];
  /** Порядок вибування в раунді (для місць) */
  private outOrder: string[][] = [];
  /** Збито шашок у поточному раунді — для нічиєї за ударами */
  private roundKnocks = new Map<string, number>();

  constructor(private ctx: GameContext<ChapaevPublic, Record<string, never>>) {}

  start() {
    const players = this.ctx.players();
    this.plan = chapaevPlan(players.length);
    this.order = players.map((p) => p.id);
    // Випадкова розсадка
    for (let i = this.order.length - 1; i > 0; i--) {
      const j = Math.floor(this.ctx.random() * (i + 1));
      [this.order[i], this.order[j]] = [this.order[j], this.order[i]];
    }
    for (const id of this.order) {
      this.wins.set(id, 0);
      this.stats.set(id, { knocked: 0, lost: 0, bestShot: 0, roundWins: 0 });
    }
    this.enter("intro", CHAPAEV_TIMING.intro, () => this.nextRound());
  }

  dispose() {
    this.cancelTimer?.();
  }

  onAction(playerId: string, raw: unknown) {
    if (this.phase !== "aim" || playerId !== this.turn || !raw || typeof raw !== "object") return;
    const a = raw as { t?: unknown; disc?: unknown; dx?: unknown; dy?: unknown; power?: unknown };
    const disc = Number(a.disc);
    const d = this.discs[disc];
    if (!Number.isInteger(disc) || !d || !d.alive || d.owner !== playerId) return;
    let dx = Number(a.dx);
    let dy = Number(a.dy);
    const len = Math.hypot(dx, dy);
    if (!Number.isFinite(len) || len === 0) return;
    dx /= len;
    dy /= len;
    const power = Math.min(1, Math.max(0, Number(a.power) || 0));
    if (a.t === "aim") {
      this.aim = { disc, dx: round3(dx), dy: round3(dy), power: round3(power) };
      this.publish();
    } else if (a.t === "shoot" && power >= MIN_POWER) {
      this.shoot(disc, dx, dy, power);
    }
  }

  onConnectionChange(playerId: string) {
    const p = this.ctx.players().find((pl) => pl.id === playerId);
    if (p && !p.connected && this.phase === "aim" && this.turn === playerId) {
      this.enter("aim", CHAPAEV_TIMING.skipOffline, () => this.skipTurn());
    }
  }

  // ---------- Раунд ----------

  private nextRound() {
    this.roundNo++;
    const ids = this.order;
    // Хто починає: по черзі від раунду до раунду
    const first = (this.roundNo - 1) % ids.length;
    this.seats = ids.map((id, i) => ({
      id,
      color: i,
      home: this.plan.mode === "duo" ? (i === 0 ? Math.PI / 2 : -Math.PI / 2) : Math.PI / 2 + (2 * Math.PI * i) / ids.length,
      discs: this.plan.discs,
      place: null,
    }));
    this.discs = this.layout();
    this.outOrder = [];
    this.roundKnocks = new Map();
    this.shotsLeft = this.plan.shots;
    this.roundWinner = null;
    this.roundByShots = false;
    this.last = null;
    this.aim = null;
    this.turnIdx = first;
    this.turn = null;
    this.enter("roundIntro", CHAPAEV_TIMING.roundIntro, () => this.beginTurn(this.seats[first].id));
  }

  /** Розстановка шашок */
  private layout(): ChapaevDisc[] {
    const S = BOARD.size;
    const cell = S / BOARD.cells;
    const out: ChapaevDisc[] = [];
    if (this.plan.mode === "duo") {
      // Класика: шашки на крайніх рядах, по центру
      const cols = [2, 3, 4, 5].slice(0, this.plan.discs);
      for (const seat of this.seats) {
        const row = seat.home > 0 ? BOARD.cells - 1 : 0;
        for (const c of cols) out.push({ id: out.length, owner: seat.id, x: (c + 0.5) * cell, y: (row + 0.5) * cell, alive: true });
      }
      return out;
    }
    // Усі проти всіх: «гнізда» по колу, шашки — дугою
    const ring = S * 0.36;
    const gap = BOARD.discR * 2.4;
    for (const seat of this.seats) {
      const cx = S / 2 + Math.cos(seat.home) * ring;
      const cy = S / 2 + Math.sin(seat.home) * ring;
      const tx = -Math.sin(seat.home);
      const ty = Math.cos(seat.home);
      for (let k = 0; k < this.plan.discs; k++) {
        const off = (k - (this.plan.discs - 1) / 2) * gap;
        out.push({ id: out.length, owner: seat.id, x: Math.round(cx + tx * off), y: Math.round(cy + ty * off), alive: true });
      }
    }
    return out;
  }

  private beginTurn(id: string) {
    this.turn = id;
    this.turnIdx = this.seats.findIndex((s) => s.id === id);
    this.aim = null;
    const online = this.ctx.players().find((p) => p.id === id)?.connected ?? false;
    this.enter("aim", online ? CHAPAEV_TIMING.aim : CHAPAEV_TIMING.skipOffline, () => this.skipTurn());
  }

  /** Час вийшов або гравця нема — хід переходить далі */
  private skipTurn() {
    this.last = { by: this.turn!, disc: -1, knocked: 0, lost: 0, again: false, eliminated: [], points: 0 };
    this.shotsLeft--;
    this.afterShot(false);
  }

  private shoot(disc: number, dx: number, dy: number, power: number) {
    const by = this.turn!;
    const v = BOARD.maxSpeed * power;
    const res = simulateShot(this.discs, disc, dx * v, dy * v);
    this.shotNo++;
    this.shotsLeft--;
    const track: ChapaevTrack = { shot: this.shotNo, step: TRACK_STEP, frames: res.frames, out: res.out, hits: res.hits };
    this.ctx.stream(track);

    // Підсумок удару
    let knocked = 0;
    let lost = 0;
    for (const i of res.fell) {
      const d = this.discs[i];
      d.alive = false;
      if (d.owner === by) lost++;
      else knocked++;
      this.seats.find((s) => s.id === d.owner)!.discs--;
    }
    for (const d of this.discs) {
      if (!d.alive) continue;
      d.x = Math.round(res.bodies[d.id].x);
      d.y = Math.round(res.bodies[d.id].y);
    }
    const st = this.stats.get(by)!;
    st.knocked += knocked;
    st.lost += lost;
    st.bestShot = Math.max(st.bestShot, knocked);
    this.roundKnocks.set(by, (this.roundKnocks.get(by) ?? 0) + knocked);
    const points = knocked * CHAPAEV_POINTS.knock;
    if (points) this.ctx.addScore(by, points);

    const gone = new Set(this.outOrder.flat());
    const eliminated = this.seats.filter((s) => s.discs === 0 && !gone.has(s.id)).map((s) => s.id);
    if (eliminated.length) this.outOrder.push(eliminated);
    // Збив чужу і власна шашка втрималась — ще удар
    const again = knocked > 0 && this.discs[disc].alive;
    this.last = { by, disc, knocked, lost, again, eliminated, points };

    // Поки шашки котяться, на ТВ іде траєкторія; потім — підсумок
    this.aim = null;
    this.enter("rolling", res.duration + 150, () => this.afterShot(again));
  }

  private afterShot(again: boolean) {
    const alive = this.seats.filter((s) => s.discs > 0);
    if (alive.length <= 1) return this.endRound(alive[0]?.id ?? null, false);
    if (this.shotsLeft <= 0) {
      // Удари скінчились: перемагає той, у кого більше шашок; за рівності — хто більше збив
      const score = (id: string) => this.seats.find((s) => s.id === id)!.discs * 1000 + (this.roundKnocks.get(id) ?? 0);
      const max = Math.max(...alive.map((s) => score(s.id)));
      const top = alive.filter((s) => score(s.id) === max);
      return this.endRound(top.length === 1 ? top[0].id : null, true);
    }
    const next = again && this.seats[this.turnIdx].discs > 0 ? this.turn! : this.nextAlive();
    if (this.last && this.last.disc >= 0) {
      this.enter("result", CHAPAEV_TIMING.result, () => this.beginTurn(next));
    } else {
      this.beginTurn(next);
    }
  }

  private nextAlive() {
    const n = this.seats.length;
    for (let k = 1; k <= n; k++) {
      const s = this.seats[(this.turnIdx + k) % n];
      if (s.discs > 0) return s.id;
    }
    return this.seats[this.turnIdx].id;
  }

  private endRound(winner: string | null, byShots: boolean) {
    this.roundWinner = winner;
    this.roundByShots = byShots;
    this.turn = null;
    this.aim = null;
    // Місця: переможець, далі — хто вибув пізніше
    const ranking: string[][] = [];
    const alive = this.seats.filter((s) => s.discs > 0).sort((a, b) => b.discs - a.discs);
    if (winner) ranking.push([winner]);
    const rest = alive.filter((s) => s.id !== winner);
    const groups = new Map<number, string[]>();
    for (const s of rest) groups.set(s.discs, [...(groups.get(s.discs) ?? []), s.id]);
    for (const k of [...groups.keys()].sort((a, b) => b - a)) ranking.push(groups.get(k)!);
    for (const g of [...this.outOrder].reverse()) ranking.push(g);
    let place = 1;
    for (const g of ranking) {
      for (const id of g) this.seats.find((s) => s.id === id)!.place = place;
      place += g.length;
    }
    if (winner) {
      this.wins.set(winner, (this.wins.get(winner) ?? 0) + 1);
      this.stats.get(winner)!.roundWins++;
      this.ctx.addScore(winner, CHAPAEV_POINTS.roundWin);
    }
    if (this.plan.mode === "ffa") {
      for (const s of this.seats) if (s.place === 2) this.ctx.addScore(s.id, CHAPAEV_POINTS.second);
    }
    const decided = [...this.wins.values()].some((w) => w >= this.plan.winsNeeded);
    const last = decided || this.roundNo >= this.plan.rounds;
    this.enter("roundEnd", CHAPAEV_TIMING.roundEnd, () => (last ? this.finish() : this.nextRound()));
  }

  private finish() {
    this.awards = this.computeAwards();
    this.turn = null;
    this.enter("final", null);
  }

  private computeAwards(): ChapaevAward[] {
    const best = (key: keyof ChapaevStats, min: number) => {
      let top: [string, number] | null = null;
      for (const [id, s] of this.stats) if (s[key] >= min && (!top || s[key] > top[1])) top = [id, s[key]];
      return top;
    };
    const out: ChapaevAward[] = [];
    const sniper = best("knocked", 2);
    if (sniper) out.push({ id: "sniper", emoji: "🎯", title: "Снайпер", playerId: sniper[0], text: `збито шашок: ${sniper[1]}` });
    const combo = best("bestShot", 2);
    if (combo) out.push({ id: "combo", emoji: "💥", title: "Дуплет", playerId: combo[0], text: `${combo[1]} шашки одним ударом` });
    const kamikaze = best("lost", 2);
    if (kamikaze) out.push({ id: "kamikaze", emoji: "🪂", title: "Камікадзе", playerId: kamikaze[0], text: `власних шашок за бортом: ${kamikaze[1]}` });
    return out;
  }

  // ---------- Службове ----------

  private enter(phase: ChapaevPhase, ms: number | null, then?: () => void) {
    this.cancelTimer?.();
    this.cancelTimer = null;
    this.phase = phase;
    const now = this.ctx.now();
    this.timer = ms === null ? null : { endsAt: now + ms, duration: ms };
    if (ms !== null && then) this.cancelTimer = this.ctx.schedule(ms, then);
    this.publish();
  }

  private publish() {
    this.ctx.setPublic({
      phase: this.phase,
      serverNow: this.ctx.now(),
      timer: this.timer,
      round: this.roundNo
        ? {
            number: this.roundNo,
            total: this.plan.rounds,
            mode: this.plan.mode,
            shotsLeft: this.shotsLeft,
          }
        : null,
      seats: this.seats.map((s) => ({ ...s })),
      discs: this.discs.map((d) => ({ ...d })),
      turn: this.turn,
      shot: this.shotNo,
      aim: this.aim,
      last: this.last,
      roundWinner: this.roundWinner,
      roundByShots: this.roundByShots,
      wins: Object.fromEntries(this.wins),
      stats: Object.fromEntries(this.stats),
      awards: this.awards,
    });
  }
}

const round3 = (n: number) => Math.round(n * 1000) / 1000;

export const chapaevGame: GameDefinition = {
  info: getGame("chapaev")!,
  create: (ctx) => new ChapaevGame(ctx),
};
