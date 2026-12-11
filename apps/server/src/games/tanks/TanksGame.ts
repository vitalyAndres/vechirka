import {
  TANKS,
  TANKS_POINTS,
  TANKS_POWER_LIST,
  getGame,
  type TanksAward,
  type TanksFrame,
  type TanksKill,
  type TanksPhase,
  type TanksPrivate,
  type TanksPublic,
  type TanksWall,
} from "@vechirka/shared";
import type { GameContext, GameDefinition, GameInstance } from "../types.ts";
import { Arena, makeMaze, mazeSize, spawnCells } from "./arena.ts";

/** Тривалості, мс */
export const TANKS_TIMING = {
  intro: 9000,
  /** Відлік перед раундом (танки вже на полі, але стояти) */
  ready: 3000,
  round: 30_000,
  /** Лишився один — ще трохи чекаємо: раптом його доб'є власний рикошет */
  lastStand: 1800,
  roundEnd: 6000,
  /** Як часто з'являються ящики з бонусами */
  crate: 6000,
};

const speed = Number(process.env.GAME_SPEED) || 1;
if (speed !== 1) for (const k of Object.keys(TANKS_TIMING) as (keyof typeof TANKS_TIMING)[]) TANKS_TIMING[k] /= speed;

export const TANKS_TICK = 1000 / 60;
export const TANKS_ROUNDS = 7;

interface Stats {
  kills: number;
  tricks: number;
  selfKills: number;
  wins: number;
  deaths: number;
}

export class TanksGame implements GameInstance {
  private phase: TanksPhase = "intro";
  private timer: { endsAt: number; duration: number } | null = null;
  private cancelTimer: (() => void) | null = null;
  private stopLoop: (() => void) | null = null;

  private ids: string[] = [];
  private round = 0;
  private cols = 8;
  private rows = 5;
  arena: Arena | null = null;
  private walls: TanksWall[] = [];
  private live = false;
  private kills: TanksKill[] = [];
  private result: TanksPublic["result"] = null;
  private wins = new Map<string, number>();
  private stats = new Map<string, Stats>();
  private awards: TanksAward[] = [];
  private startedAt = 0;
  private lastTick = 0;
  private frameOdd = false;
  private crateAt = 0;
  private lastStandAt: number | null = null;
  private sentPriv = new Map<string, string>();

  constructor(private ctx: GameContext<TanksPublic, TanksPrivate>) {}

  start() {
    this.ids = this.ctx.players().map((p) => p.id);
    for (const id of this.ids) {
      this.stats.set(id, { kills: 0, tricks: 0, selfKills: 0, wins: 0, deaths: 0 });
      this.wins.set(id, 0);
    }
    ({ cols: this.cols, rows: this.rows } = mazeSize(this.ids.length));
    this.startedAt = this.ctx.now();
    this.newArena();
    this.enter("intro", TANKS_TIMING.intro, () => this.nextRound());
    this.lastTick = this.ctx.now();
    this.stopLoop = this.ctx.every(TANKS_TICK, () => this.tick());
  }

  dispose() {
    this.cancelTimer?.();
    this.stopLoop?.();
  }

  onAction(playerId: string, raw: unknown) {
    const t = this.arena?.tanks.get(playerId);
    if (!t || !raw || typeof raw !== "object") return;
    const a = raw as { t?: unknown; x?: unknown; y?: unknown };
    if (a.t === "joy") {
      const x = Number(a.x);
      const y = Number(a.y);
      if (!Number.isFinite(x) || !Number.isFinite(y)) return;
      const m = Math.hypot(x, y);
      const k = m > 1 ? 1 / m : 1;
      t.joy = { x: x * k, y: y * k };
    } else if (a.t === "fire" && this.live) {
      if (this.arena!.fire(playerId)) this.sendPrivate(playerId);
    }
  }

  onConnectionChange(playerId: string) {
    const t = this.arena?.tanks.get(playerId);
    if (t) t.joy = { x: 0, y: 0 };
    if (this.phase === "round") this.checkEnd();
  }

  // ---------- Раунди ----------

  private newArena() {
    const walls = makeMaze(this.cols, this.rows, () => this.ctx.random());
    const arena = new Arena(walls, this.cols * TANKS.cell, this.rows * TANKS.cell);
    const cells = spawnCells(this.ids.length, this.cols, this.rows, () => this.ctx.random());
    this.ids.forEach((id, i) => {
      const [c, r] = cells[i];
      const x = (c + 0.5) * TANKS.cell;
      const y = (r + 0.5) * TANKS.cell;
      // Дулом до центру поля
      arena.addTank(id, i, x, y, Math.atan2(arena.h / 2 - y, arena.w / 2 - x));
    });
    this.arena = arena;
    this.walls = walls;
  }

  private nextRound() {
    this.round++;
    this.newArena();
    this.kills = [];
    this.result = null;
    this.live = false;
    this.lastStandAt = null;
    // Відлік: танки видно, але рушити ще не можна
    this.enter("round", TANKS_TIMING.ready + TANKS_TIMING.round, () => this.endRound());
    this.timer = { endsAt: this.ctx.now() + TANKS_TIMING.ready + TANKS_TIMING.round, duration: TANKS_TIMING.round };
    this.ctx.schedule(TANKS_TIMING.ready, () => {
      if (this.phase !== "round") return;
      this.live = true;
      this.crateAt = this.ctx.now() + TANKS_TIMING.crate / 2;
      this.publish();
    });
    this.publish();
  }

  private tick() {
    const now = this.ctx.now();
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTick) / 1000));
    this.lastTick = now;
    const arena = this.arena;
    if (!arena) return;
    if (this.live) {
      for (const t of arena.tanks.values()) if (!this.isOnline(t.id)) t.joy = { x: 0, y: 0 };
      const hits = arena.step(dt);
      for (const h of hits) this.onHit(h.bullet.owner, h.victim, h.bullet.bounces, h.shielded);
      if (now >= this.crateAt && arena.crates.length < 2) {
        arena.dropCrate(() => this.ctx.random(), this.cols, this.rows);
        this.crateAt = now + TANKS_TIMING.crate;
      }
      if (this.lastStandAt !== null && now >= this.lastStandAt) this.endRound();
    }
    // Кадри на ТВ — 30 разів на секунду
    this.frameOdd = !this.frameOdd;
    if (this.frameOdd) return;
    const r = Math.round;
    const frame: TanksFrame = {
      t: r(now - this.startedAt),
      k: [...arena.tanks.values()].map((t) => [t.color, r(t.x), r(t.y), r(t.a * 100), (t.alive ? 1 : 0) | (t.shield ? 2 : 0) | (t.turbo > 0 ? 4 : 0)]),
      b: arena.bullets.map((b) => [b.id, r(b.x), r(b.y), b.r]),
      c: arena.crates.map((c) => [c.x, c.y, TANKS_POWER_LIST.indexOf(c.power)]),
      e: arena.readEvents(),
    };
    this.ctx.stream(frame);
    for (const id of this.ids) this.sendPrivate(id);
  }

  private isOnline(id: string) {
    return this.ctx.players().some((p) => p.id === id && p.connected);
  }

  private onHit(owner: string, victim: string, bounces: number, shielded: boolean) {
    if (shielded) return this.sendPrivate(victim);
    const self = owner === victim;
    const killer = this.ids.includes(owner) ? owner : null;
    this.kills.push({ killer: self ? null : killer, victim, self, bounces });
    this.stats.get(victim)!.deaths++;
    if (self) this.stats.get(victim)!.selfKills++;
    else if (killer) {
      const st = this.stats.get(killer)!;
      st.kills++;
      let pts = TANKS_POINTS.kill;
      if (bounces >= 2) {
        st.tricks++;
        pts += TANKS_POINTS.trick;
      }
      this.ctx.addScore(killer, pts);
      this.gain(killer, pts);
    }
    this.publish();
    this.checkEnd();
  }

  private gained = new Map<string, number>();
  private gain(id: string, pts: number) {
    this.gained.set(id, (this.gained.get(id) ?? 0) + pts);
  }

  private aliveIds() {
    return [...(this.arena?.tanks.values() ?? [])].filter((t) => t.alive).map((t) => t.id);
  }

  private checkEnd() {
    if (this.phase !== "round" || !this.live || this.lastStandAt !== null) return;
    const alive = this.aliveIds().filter((id) => this.isOnline(id));
    if (alive.length <= 1) this.lastStandAt = this.ctx.now() + TANKS_TIMING.lastStand;
  }

  private endRound() {
    if (this.phase !== "round") return;
    this.live = false;
    const survivors = this.aliveIds();
    let winner: string | null = null;
    if (survivors.length === 1) {
      winner = survivors[0];
      this.wins.set(winner, (this.wins.get(winner) ?? 0) + 1);
      this.stats.get(winner)!.wins++;
      this.ctx.addScore(winner, TANKS_POINTS.win);
      this.gain(winner, TANKS_POINTS.win);
    } else
      for (const id of survivors) {
        this.ctx.addScore(id, TANKS_POINTS.survive);
        this.gain(id, TANKS_POINTS.survive);
      }
    this.result = { winner, survivors, gained: Object.fromEntries(this.gained) };
    this.gained = new Map();
    this.enter("roundEnd", TANKS_TIMING.roundEnd, () => (this.round >= TANKS_ROUNDS ? this.finish() : this.nextRound()));
  }

  private finish() {
    this.awards = this.computeAwards();
    this.enter("final", null);
  }

  private computeAwards(): TanksAward[] {
    const best = (key: keyof Stats, min: number) => {
      let top: [string, number] | null = null;
      for (const [id, s] of this.stats) if (s[key] >= min && (!top || s[key] > top[1])) top = [id, s[key]];
      return top;
    };
    const out: TanksAward[] = [];
    const sniper = best("kills", 1);
    if (sniper) out.push({ id: "sniper", emoji: "🎯", title: "Снайпер", playerId: sniper[0], text: `влучань: ${sniper[1]}` });
    const trick = best("tricks", 1);
    if (trick) out.push({ id: "trick", emoji: "🎱", title: "Майстер рикошету", playerId: trick[0], text: `влучань після 2+ відбиттів: ${trick[1]}` });
    const self = best("selfKills", 1);
    if (self) out.push({ id: "self", emoji: "🪃", title: "Бумеранг", playerId: self[0], text: `власних снарядів зловлено: ${self[1]}` });
    const wins = best("wins", 2);
    if (wins) out.push({ id: "wins", emoji: "🛡️", title: "Залізна броня", playerId: wins[0], text: `виграних раундів: ${wins[1]}` });
    return out;
  }

  // ---------- Службове ----------

  private enter(phase: TanksPhase, ms: number | null, then?: () => void) {
    this.cancelTimer?.();
    this.cancelTimer = null;
    this.phase = phase;
    this.timer = ms === null ? null : { endsAt: this.ctx.now() + ms, duration: ms };
    if (ms !== null && then) this.cancelTimer = this.ctx.schedule(ms, then);
    this.publish();
  }

  private publish() {
    const a = this.arena;
    this.ctx.setPublic({
      phase: this.phase,
      serverNow: this.ctx.now(),
      timer: this.timer,
      round: this.round,
      rounds: TANKS_ROUNDS,
      live: this.live,
      w: a?.w ?? 0,
      h: a?.h ?? 0,
      walls: this.walls,
      colors: Object.fromEntries(this.ids.map((id, i) => [id, i])),
      alive: this.aliveIds(),
      kills: this.kills,
      result: this.result,
      wins: Object.fromEntries(this.wins),
      awards: this.awards,
    });
  }

  /** Приватний стан шлемо лише коли він змінився (кадри йдуть 30 разів на секунду) */
  private sendPrivate(id: string) {
    const t = this.arena?.tanks.get(id);
    if (!t) return;
    const view: TanksPrivate = {
      color: t.color,
      alive: t.alive,
      power: t.power,
      shield: t.shield,
      ammo: this.arena!.ammo(id),
    };
    const key = JSON.stringify(view);
    if (this.sentPriv.get(id) === key) return;
    this.sentPriv.set(id, key);
    this.ctx.setPrivate(id, view);
  }
}

export const tanksGame: GameDefinition = {
  info: getGame("tanks")!,
  create: (ctx) => new TanksGame(ctx),
};
