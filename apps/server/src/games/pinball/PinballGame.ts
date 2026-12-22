import {
  ALB_CONTACT_MS,
  type AlbPlan,
  PB_PAD,
  PB_COOP_BALLS,
  PB_LIVES,
  PB_MAX_MULT,
  PB_MISSIONS,
  PB_ARENAS,
  PB_NUDGE,
  PB_POINTS,
  PB_POWERS,
  PINBALL,
  getGame,
  type PbArenaId,
  type PbEffect,
  type PbPowerId,
  type PbAward,
  type PbFrame,
  type PbMission,
  type PbMissionKind,
  type PbMode,
  type PbNote,
  type PbPhase,
  type PbPrivate,
  type PbPublic,
} from "@vechirka/shared";
import type { GameContext, GameDefinition, GameInstance } from "../types.ts";
import { makeTable, Table, type TableHit } from "./table.ts";

/** Тривалості, мс */
export const PB_TIMING = {
  intro: 8000,
  vote: 12_000,
  /** Відлік перед першою кулькою */
  ready: 3000,
  coop: 240_000,
  versus: 180_000,
  /** Пауза перед новою кулькою після стоку */
  relaunch: 1500,
  /** Перший бустер після старту і далі — раз на скільки (мінімум + випадковий додаток) */
  powerFirst: 5000,
  powerEvery: 8000,
  powerJitter: 4000,
  /** Цеглини повертаються після повної стіни */
  bricks: 3000,
  /** Місії: перша після старту, скільки триває, пауза перед наступною */
  missionFirst: 9000,
  mission: 28_000,
  missionPause: 9000,
  /** Останні секунди гри — усі очки ×2 і ще одна кулька */
  frenzy: 30_000,
  over: 7000,
};

const speed = Number(process.env.GAME_SPEED) || 1;
if (speed !== 1) for (const k of Object.keys(PB_TIMING) as (keyof typeof PB_TIMING)[]) PB_TIMING[k] /= speed;

export const PB_TICK = 1000 / 60;

/** Злий дух: імовірність відбити кульку на кожному підльоті, реакція й тривалість натискання, мс */
export const PB_GHOST_AI = { skill: 0.85, reactMin: 40, reactMax: 140, press: 150 };

interface GhostHand {
  /** Рішення на поточний підліт кульки: null — кулька далеко */
  decided: boolean | null;
  pressAt: number;
  releaseAt: number;
}

interface Stats {
  touches: number;
  targets: number;
  drains: number;
  banks: number;
  powers: number;
  bricks: number;
}

const ARENAS = Object.keys(PB_ARENAS) as PbArenaId[];

export class PinballGame implements GameInstance {
  private phase: PbPhase = "intro";
  private timer: { endsAt: number; duration: number } | null = null;
  private cancelTimer: (() => void) | null = null;
  private stopLoop: (() => void) | null = null;

  private ids: string[] = [];
  table: Table | null = null;
  private arena: PbArenaId = "circus";
  private geometry = makeTable(2);
  private effects: PbEffect[] = [];
  private nextPower = 0;
  private nudgeAt = new Map<string, number>();
  private tiltUntil = new Map<string, number>();
  private mode: PbMode | null = null;
  private votes = new Map<string, PbMode>();
  private live = false;
  private lives = new Map<string, number>();
  private points = new Map<string, number>();
  private balls = PB_COOP_BALLS;
  private team = 0;
  private mult = 1;
  private mission: PbMission | null = null;
  private missionId = 0;
  private nextMission = 0;
  private lastMission: PbMissionKind | null = null;
  private frenzy = false;
  private notes: PbNote[] = [];
  private noteId = 0;
  private result: PbPublic["result"] = null;
  private awards: PbAward[] = [];
  private stats = new Map<string, Stats>();
  private startedAt = 0;
  private lastTick = 0;
  private frameOdd = false;
  private relaunchPending = false;
  /** Сектори, де грає Злий дух */
  private ghosts: boolean[] = [];
  private hands = new Map<number, GhostHand>();
  private dirty = false;
  private sentPriv = new Map<string, string>();

  constructor(private ctx: GameContext<PbPublic, PbPrivate>) {}

  start() {
    this.ids = this.ctx
      .players()
      .slice(0, 4)
      .map((p) => p.id);
    for (const id of this.ids) {
      this.stats.set(id, { touches: 0, targets: 0, drains: 0, banks: 0, powers: 0, bricks: 0 });
      this.lives.set(id, PB_LIVES);
      this.points.set(id, 0);
    }
    // Арена: випадкова, або задана PINBALL_ARENA=space (для перевірок)
    const forced = process.env.PINBALL_ARENA as PbArenaId | undefined;
    this.arena = forced && ARENAS.includes(forced) ? forced : ARENAS[Math.floor(this.ctx.random() * ARENAS.length)];
    this.geometry = makeTable(this.ids.length, this.arena);
    this.newTable();
    this.startedAt = this.ctx.now();
    this.lastTick = this.ctx.now();
    this.enter("intro", PB_TIMING.intro, () => this.enter("vote", PB_TIMING.vote, () => this.startPlay()));
    this.stopLoop = this.ctx.every(PB_TICK, () => this.tick());
    for (const id of this.ids) this.sendPrivate(id);
  }

  dispose() {
    this.cancelTimer?.();
    this.stopLoop?.();
  }

  /** Альбатрос хапає кульку дзьобом, тримає й підкидає вгору */
  albatross(): AlbPlan | null {
    const t = this.table;
    if (this.phase !== "play" || !this.live || !t) return null;
    const balls = t.balls.filter((b) => b.held === undefined && b.y > 150 && b.y < PINBALL.flipperY - 120);
    if (!balls.length) return null;
    const b = balls[Math.floor(this.ctx.random() * balls.length)];
    t.hold(b, ALB_CONTACT_MS / 1000 + 0.9);
    const W = PINBALL.w + PB_PAD * 2;
    const H = PINBALL.h + PB_PAD * 2;
    return {
      kind: "grab",
      phone: null,
      el: "pinball-field",
      at: [(b.x + PB_PAD) / W, (b.y + PB_PAD) / H],
      say: "Западліст ловить кульку! Тримає… тримає… і підкидає!",
    };
  }

  onAction(playerId: string, raw: unknown) {
    if (!raw || typeof raw !== "object") return;
    const a = raw as { t?: unknown; side?: unknown; on?: unknown; mode?: unknown };
    if (a.t === "nudge") return this.nudge(playerId);
    if (a.t === "vote" && (this.phase === "intro" || this.phase === "vote") && (a.mode === "coop" || a.mode === "versus")) {
      if (!this.ids.includes(playerId)) return;
      this.votes.set(playerId, a.mode);
      this.sendPrivate(playerId);
      this.publish();
      // Усі проголосували — не чекаємо таймера
      if (this.phase === "vote" && this.ids.every((id) => this.votes.has(id) || !this.isOnline(id))) this.startPlay();
      return;
    }
    if (a.t === "flip" && (a.side === "l" || a.side === "r")) {
      const sector = this.ids.indexOf(playerId);
      if (sector < 0 || !this.table || this.ghosts[sector]) return;
      // «Плутанина»: ліва кнопка керує правим фліпером і навпаки
      const side = this.swapped(sector) ? (a.side === "l" ? "r" : "l") : a.side;
      if (this.swapped(sector)) this.table.setFlipper(sector, a.side, false);
      this.table.setFlipper(sector, side, a.on === true && this.phase === "play");
    }
  }

  onConnectionChange(playerId: string) {
    const sector = this.ids.indexOf(playerId);
    if (sector >= 0 && this.table && !this.ghosts[sector]) {
      this.table.setFlipper(sector, "l", false);
      this.table.setFlipper(sector, "r", false);
    }
    this.updateGates();
    this.publish();
  }

  // ---------- Гра ----------

  private newTable() {
    this.table = Table.from(this.geometry, () => this.ctx.random());
    this.effects = [];
    this.ghosts = this.ids.map(() => false);
    this.hands.clear();
  }

  private startPlay() {
    if (this.phase !== "intro" && this.phase !== "vote") return;
    const coop = [...this.votes.values()].filter((m) => m === "coop").length;
    const versus = this.votes.size - coop;
    this.mode = coop > versus ? "coop" : versus > coop ? "versus" : this.ctx.random() < 0.5 ? "coop" : "versus";
    this.newTable();
    this.balls = PB_COOP_BALLS;
    this.mult = 1;
    this.team = 0;
    this.live = false;
    this.mission = null;
    this.frenzy = false;
    const limit = this.mode === "coop" ? PB_TIMING.coop : PB_TIMING.versus;
    this.enter("play", PB_TIMING.ready + limit, () => this.endGame());
    this.timer = { endsAt: this.ctx.now() + PB_TIMING.ready + limit, duration: limit };
    this.updateGates();
    this.ctx.schedule(PB_TIMING.ready, () => {
      if (this.phase !== "play") return;
      this.live = true;
      this.nextPower = this.ctx.now() + PB_TIMING.powerFirst;
      this.nextMission = this.ctx.now() + PB_TIMING.missionFirst;
      this.table!.launch();
      this.note("launch", null);
      this.publish();
    });
    this.publish();
    for (const id of this.ids) this.sendPrivate(id);
  }

  private tick() {
    const now = this.ctx.now();
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTick) / 1000));
    this.lastTick = now;
    const table = this.table;
    if (!table) return;
    if (this.phase === "play" && this.live) {
      this.updateEffects(now);
      this.maybeSpawnPower(now);
      this.driveMissions(now);
      this.driveGhosts(now);
      for (const h of table.step(dt)) this.onHit(h);
    }
    if (this.dirty) {
      this.dirty = false;
      this.publish();
    }
    this.frameOdd = !this.frameOdd;
    if (this.frameOdd) return;
    const r = Math.round;
    let lit = 0;
    table.lit.forEach((on, i) => (lit |= on ? 1 << i : 0));
    const frame: PbFrame = {
      t: r(now - this.startedAt),
      b: table.balls.map((b) => [r(b.x), r(b.y), table.fire ? 1 : 0]),
      f: table.flippers.map((f) => r(table.angle(f) * 100)),
      l: lit,
      e: table.readEvents(),
    };
    const ex = table.extras;
    if (ex.movers.length) frame.m = ex.movers.map((m) => table.moverAt(m).slice(0, 2).map(r));
    if (ex.bricks.length) {
      let k = 0;
      table.bricksUp.forEach((up, i) => (k |= up ? 1 << i : 0));
      frame.k = k;
    }
    if (table.pickups.length) frame.u = table.pickups.map((p) => [p.x, p.y, Object.keys(PB_POWERS).indexOf(p.kind)]);
    if (table.big.some(Boolean)) frame.s = table.flippers.map((f) => r((table.flipLen(f) / PINBALL.flipperLen) * 100));
    this.ctx.stream(frame);
  }

  // ---------- Місії й шалений фінал ----------

  private driveMissions(now: number) {
    if (!this.frenzy && this.timer && this.timer.endsAt - now <= PB_TIMING.frenzy) {
      this.frenzy = true;
      if (this.table!.balls.length < PINBALL.maxBalls) this.table!.launch();
      this.note("frenzy", null);
    }
    if (this.mission && now >= this.mission.until) this.closeMission(now);
    if (this.mission || now < this.nextMission) return;
    const { extras, bumpers, targets } = this.geometry;
    const has: Record<PbMissionKind, boolean> = {
      bumper: bumpers.length + extras.movers.length > 0,
      target: targets.length > 0,
      power: true,
      hole: !!extras.hole,
      brick: extras.bricks.length > 0,
      portal: extras.portals.length > 0,
    };
    const pool = (Object.keys(PB_MISSIONS) as PbMissionKind[]).filter((k) => has[k] && k !== this.lastMission);
    const kind = pool[Math.floor(this.ctx.random() * pool.length)];
    this.lastMission = kind;
    this.mission = { id: ++this.missionId, kind, goal: PB_MISSIONS[kind].goal[this.mode === "coop" ? 0 : 1], until: now + PB_TIMING.mission, progress: {} };
    this.note("mission", null, undefined, { mission: kind });
  }

  private closeMission(now: number) {
    this.mission = null;
    this.nextMission = now + PB_TIMING.missionPause;
    this.dirty = true;
  }

  private advance(kind: PbMissionKind, toucher: number | null) {
    const m = this.mission;
    if (!m || m.kind !== kind) return;
    const who = this.human(toucher);
    const key = this.mode === "coop" ? "team" : who;
    if (!key) return;
    m.progress = { ...m.progress, [key]: (m.progress[key] ?? 0) + 1 };
    this.dirty = true;
    if (m.progress[key] < m.goal) return;
    this.closeMission(this.ctx.now());
    this.score(toucher, PB_POINTS.mission);
    // Нагорода: кулька команді або життя гравцеві — якщо є що поповнити
    let extra = false;
    if (this.mode === "coop" && this.balls < PB_COOP_BALLS) {
      this.balls++;
      extra = true;
    } else if (this.mode === "versus" && who && (this.lives.get(who) ?? 0) < PB_LIVES) {
      this.lives.set(who, this.lives.get(who)! + 1);
      extra = true;
      this.sendPrivate(who);
    }
    this.note("missionDone", who, undefined, { mission: kind, extra });
  }

  private onHit(h: TableHit) {
    if (h.kind === "bumper" || h.kind === "target" || h.kind === "hole" || h.kind === "brick" || h.kind === "portal" || h.kind === "power") this.advance(h.kind, h.ball.toucher);
    if (this.phase !== "play") return;
    const st = (sector: number | null) => (sector === null ? null : this.stats.get(this.ids[sector]) ?? null);
    switch (h.kind) {
      case "touch":
        if (!this.ghosts[h.sector]) st(h.sector)!.touches++;
        return;
      case "bumper":
        this.score(h.ball.toucher, PB_POINTS.bumper);
        return;
      case "target": {
        this.score(h.ball.toucher, PB_POINTS.target);
        const ghost = h.ball.toucher !== null && this.ghosts[h.ball.toucher];
        const s = ghost ? null : st(h.ball.toucher);
        if (s) s.targets++;
        if (this.mode === "coop") this.mult = Math.min(PB_MAX_MULT, this.mult + 1);
        if (h.bank) {
          this.score(h.ball.toucher, PB_POINTS.bank);
          if (s) s.banks++;
          this.note("bank", h.ball.toucher === null || ghost ? null : this.ids[h.ball.toucher]);
          // Мультибол: ще одна кулька
          if (this.table!.balls.length < PINBALL.maxBalls) {
            this.table!.launch();
            this.note("multiball", null);
          }
        }
        this.dirty = true;
        return;
      }
      case "drain":
        this.onDrain(h.sector, h.saved);
        return;
      case "kicker":
        this.score(h.ball.toucher, PB_POINTS.kicker);
        return;
      case "portal":
        this.score(h.ball.toucher, PB_POINTS.portal);
        return;
      case "hole":
        this.score(h.ball.toucher, PB_POINTS.hole);
        this.note("hole", this.human(h.ball.toucher));
        return;
      case "brick": {
        this.score(h.ball.toucher, PB_POINTS.brick);
        const s = this.human(h.ball.toucher);
        if (s) this.stats.get(s)!.bricks++;
        if (h.all) {
          this.score(h.ball.toucher, PB_POINTS.wall);
          this.note("wall", s);
          this.ctx.schedule(PB_TIMING.bricks, () => {
            if (this.phase === "play") this.table?.resetBricks();
          });
        }
        return;
      }
      case "power":
        this.applyPower(h.power, h.ball.toucher);
        return;
    }
  }

  /** Id гравця, чий фліпер торкався кульки (не Злий дух) */
  private human(sector: number | null) {
    return sector === null || this.ghosts[sector] ? null : this.ids[sector];
  }

  // ---------- Бустери й поштовхи ----------

  private maybeSpawnPower(now: number) {
    const t = this.table!;
    if (now < this.nextPower) return;
    this.nextPower = now + PB_TIMING.powerEvery + this.ctx.random() * PB_TIMING.powerJitter;
    if (t.pickups.length >= 3) return;
    const pool = (Object.keys(PB_POWERS) as PbPowerId[]).filter(
      (k) => (!PB_POWERS[k].versusOnly || this.mode === "versus") && !(k === "multi" && t.balls.length >= PINBALL.maxBalls),
    );
    t.spawnPickup(pool[Math.floor(this.ctx.random() * pool.length)]);
  }

  private applyPower(kind: PbPowerId, toucher: number | null): void {
    const t = this.table!;
    const who = this.human(toucher);
    if (who) this.stats.get(who)!.powers++;
    this.score(toucher, PB_POINTS.power);
    const def = PB_POWERS[kind];
    if (kind === "multi") {
      for (let k = 0; k < 2 && t.balls.length < PINBALL.maxBalls + 1; k++) t.launch();
    } else {
      // «Разом» — бустер на всіх; «Кожен за себе» — тому, хто відбив кульку (плутанина — усім іншим)
      const personal = kind === "shield" || kind === "big" || kind === "double" || kind === "swap";
      const sector = this.mode === "versus" && personal && who ? toucher : null;
      if (kind === "swap" && sector === null) return this.applyPower("slow", toucher);
      const until = this.ctx.now() + def.seconds * 1000;
      // Той самий бустер ще діє — продовжуємо його
      const same = this.effects.find((e) => e.kind === kind && e.sector === sector);
      if (same) same.until = until;
      else this.effects.push({ kind, sector, until });
      if (kind === "swap") for (let i = 0; i < this.ids.length; i++) if (i !== sector) this.sendPrivateAt(i);
    }
    this.note("power", who, kind);
  }

  /** Бустери, що скінчились, прибираємо; столу виставляємо прапорці */
  private updateEffects(now: number) {
    const t = this.table!;
    const before = this.effects.length;
    const ended = this.effects.filter((e) => e.until <= now);
    this.effects = this.effects.filter((e) => e.until > now);
    if (this.effects.length !== before) this.dirty = true;
    if (ended.some((e) => e.kind === "swap")) for (let i = 0; i < this.ids.length; i++) this.sendPrivateAt(i);
    const on = (kind: PbPowerId, sector: number) => this.effects.some((e) => e.kind === kind && (e.sector === null || e.sector === sector));
    for (let i = 0; i < t.sectors; i++) {
      t.shields[i] = on("shield", i);
      t.big[i] = on("big", i);
      const id = this.ids[i];
      const tilted = (this.tiltUntil.get(id) ?? 0) > now;
      if (t.tilt[i] && !tilted) this.sendPrivate(id);
      t.tilt[i] = tilted;
    }
    t.slow = this.effects.some((e) => e.kind === "slow");
    t.fire = this.effects.some((e) => e.kind === "fire");
  }

  private swapped(sector: number) {
    return this.effects.some((e) => e.kind === "swap" && e.sector !== null && e.sector !== sector);
  }

  /** Трусонути стіл: кульки в секторі підстрибують. Частіше ніж раз на 6 с — TILT, фліпери блокуються */
  private nudge(playerId: string) {
    const sector = this.ids.indexOf(playerId);
    if (sector < 0 || this.phase !== "play" || !this.live || this.ghosts[sector] || !this.table) return;
    const now = this.ctx.now();
    if ((this.tiltUntil.get(playerId) ?? 0) > now) return;
    if (now < (this.nudgeAt.get(playerId) ?? 0)) {
      this.tiltUntil.set(playerId, now + PB_NUDGE.tilt);
      this.nudgeAt.set(playerId, now + PB_NUDGE.tilt + PB_NUDGE.cooldown);
      this.table.tilt[sector] = true;
      this.note("tilt", playerId);
    } else {
      this.table.nudge(sector);
      this.nudgeAt.set(playerId, now + PB_NUDGE.cooldown);
    }
    this.sendPrivate(playerId);
  }

  private onDrain(sector: number, saved: boolean) {
    const owner = this.ids[sector];
    const table = this.table!;
    if (saved) {
      this.note("save", owner);
      table.launch(false);
      return;
    }
    if (this.ghosts[sector]) {
      // Злий дух проковтнув кульку: гравець уже вибув, тож без штрафів
      this.note("ghost", owner);
      if (table.balls.length === 0) this.relaunch();
      return;
    }
    this.stats.get(owner)!.drains++;
    if (this.mode === "coop") {
      // У мультиболі зайва кулька пропадає безкоштовно
      if (table.balls.length > 0) {
        this.note("drain", owner);
        return;
      }
      this.balls--;
      this.mult = 1;
      this.note("drain", owner);
      if (this.balls <= 0) return this.endGame();
    } else {
      const left = Math.max(0, (this.lives.get(owner) ?? 0) - 1);
      this.lives.set(owner, left);
      this.note("drain", owner);
      if (left === 0) {
        this.note("out", owner);
        this.possess(sector);
        this.sendPrivate(owner);
      }
      const alive = this.ids.filter((id) => (this.lives.get(id) ?? 0) > 0);
      if (alive.length <= 1) return this.endGame();
      this.sendPrivate(owner);
    }
    if (table.balls.length === 0) this.relaunch();
  }

  private relaunch() {
    if (this.relaunchPending) return;
    this.relaunchPending = true;
    this.ctx.schedule(PB_TIMING.relaunch, () => {
      this.relaunchPending = false;
      if (this.phase !== "play" || !this.table || this.table.balls.length) return;
      this.table.launch();
      this.note("launch", null);
    });
  }

  /** Множник бустерів: вогняна кулька ×3, подвійні очки ×2 */
  private boost(sector: number | null) {
    let k = (this.table?.fire ? 3 : 1) * (this.frenzy ? 2 : 1);
    if (this.effects.some((e) => e.kind === "double" && (e.sector === null || e.sector === sector))) k *= 2;
    return k;
  }

  private score(sector: number | null, pts: number) {
    pts *= this.boost(sector);
    if (this.mode === "coop") {
      const v = pts * this.mult;
      this.team += v;
      for (const id of this.ids) this.ctx.addScore(id, v);
      this.dirty = true;
      return;
    }
    // Очки за Злого духа не дістаються нікому
    if (sector === null || this.ghosts[sector]) return;
    const id = this.ids[sector];
    this.points.set(id, (this.points.get(id) ?? 0) + pts);
    this.ctx.addScore(id, pts);
    this.dirty = true;
  }

  /** Сектор закритий пружиною, поки гравець офлайн (у секторі Злого духа пружини немає) */
  private updateGates() {
    const t = this.table;
    if (!t) return;
    const before = t.gates.join();
    t.gates = this.ids.map((id, i) => !this.ghosts[i] && !this.isOnline(id));
    if (t.gates.join() !== before) this.dirty = true;
  }

  /** Гравець вибув — у його сектор вселяється Злий дух і далі грає фліперами сам */
  private possess(sector: number) {
    if (this.ghosts[sector]) return;
    this.ghosts[sector] = true;
    this.table!.setFlipper(sector, "l", false);
    this.table!.setFlipper(sector, "r", false);
    this.updateGates();
    this.dirty = true;
  }

  /** Злий дух: як людина — одне рішення на підліт кульки, затримка реакції, коротке натискання */
  private driveGhosts(now: number) {
    const table = this.table!;
    const ai = PB_GHOST_AI;
    // Боти з лобі тиснуть фліпери так само, як привиди вибулих гравців
    const bots = new Set(this.ctx.players().filter((p) => p.bot).map((p) => this.ids.indexOf(p.id)));
    table.flippers.forEach((f, i) => {
      if (!this.ghosts[f.sector] && !bots.has(f.sector)) return;
      const side = f.dir === 1 ? "l" : "r";
      const hand = this.hands.get(i) ?? { decided: null, pressAt: 0, releaseAt: 0 };
      this.hands.set(i, hand);
      if (hand.releaseAt && now >= hand.releaseAt) {
        hand.releaseAt = 0;
        table.setFlipper(f.sector, side, false);
      }
      if (hand.pressAt && now >= hand.pressAt) {
        hand.pressAt = 0;
        hand.releaseAt = now + ai.press;
        table.setFlipper(f.sector, side, true);
      }
      const tipX = f.x + f.dir * 55;
      const near = table.balls.some((b) => Math.abs(b.x - tipX) < 70 && b.y > f.y - 90 && b.y < f.y + 25);
      if (!near) {
        hand.decided = null;
        return;
      }
      if (hand.decided !== null) return;
      hand.decided = this.ctx.random() < ai.skill;
      if (hand.decided && !hand.pressAt && !hand.releaseAt) hand.pressAt = now + ai.reactMin + this.ctx.random() * (ai.reactMax - ai.reactMin);
    });
  }

  private isOnline(id: string) {
    return this.ctx.players().some((p) => p.id === id && p.connected);
  }

  private note(kind: PbNote["kind"], who: string | null, power?: PbPowerId, more: Pick<PbNote, "mission" | "extra"> = {}) {
    this.notes = [...this.notes, { id: ++this.noteId, kind, who, ...(power ? { power } : {}), ...more }].slice(-6);
    this.dirty = true;
  }

  private endGame() {
    if (this.phase !== "play") return;
    this.live = false;
    this.mission = null;
    this.frenzy = false;
    this.table!.balls = [];
    let winner: string | null = null;
    if (this.mode === "versus") {
      for (const id of this.ids)
        if ((this.lives.get(id) ?? 0) > 0) {
          this.points.set(id, (this.points.get(id) ?? 0) + PB_POINTS.survivor);
          this.ctx.addScore(id, PB_POINTS.survivor);
        }
      let best = -1;
      for (const id of this.ids) {
        const p = this.points.get(id) ?? 0;
        if (p > best) [best, winner] = [p, id];
      }
    }
    this.result = { winner, team: this.team };
    this.awards = this.computeAwards();
    this.enter("over", PB_TIMING.over, () => this.enter("final", null));
  }

  private computeAwards(): PbAward[] {
    const best = (key: keyof Stats, min: number) => {
      let top: [string, number] | null = null;
      for (const [id, s] of this.stats) if (s[key] >= min && (!top || s[key] > top[1])) top = [id, s[key]];
      return top;
    };
    const out: PbAward[] = [];
    const t = best("touches", 1);
    if (t) out.push({ id: "flippers", emoji: "🦾", title: "Залізні фліпери", playerId: t[0], text: `відбитих кульок: ${t[1]}` });
    const g = best("targets", 1);
    if (g) out.push({ id: "targets", emoji: "💡", title: "Влучна рука", playerId: g[0], text: `засвічених цілей: ${g[1]}` });
    const b = best("banks", 1);
    if (b) out.push({ id: "banks", emoji: "🎆", title: "Мультибол", playerId: b[0], text: `повних рядів вогників: ${b[1]}` });
    const pw = best("powers", 2);
    if (pw) out.push({ id: "powers", emoji: "🎁", title: "Мисливець за бустерами", playerId: pw[0], text: `підібрано бустерів: ${pw[1]}` });
    const br = best("bricks", 4);
    if (br) out.push({ id: "bricks", emoji: "🧱", title: "Таран", playerId: br[0], text: `розбитих цеглин: ${br[1]}` });
    const d = best("drains", 2);
    if (d) out.push({ id: "drains", emoji: "🕳️", title: "Дірявий сектор", playerId: d[0], text: `кульок пропущено: ${d[1]}` });
    return out;
  }

  // ---------- Службове ----------

  private enter(phase: PbPhase, ms: number | null, then?: () => void) {
    this.cancelTimer?.();
    this.cancelTimer = null;
    this.phase = phase;
    this.timer = ms === null ? null : { endsAt: this.ctx.now() + ms, duration: ms };
    if (ms !== null && then) this.cancelTimer = this.ctx.schedule(ms, then);
    this.publish();
  }

  private publish() {
    const g = this.geometry;
    this.ctx.setPublic({
      phase: this.phase,
      serverNow: this.ctx.now(),
      timer: this.timer,
      mode: this.mode,
      votes: Object.fromEntries(this.votes),
      live: this.live,
      w: PINBALL.w,
      h: PINBALL.h,
      walls: g.walls,
      bumpers: g.bumpers,
      targets: g.targets,
      flippers: g.flippers,
      arena: this.arena,
      extras: g.extras,
      effects: this.effects,
      sectors: this.ids,
      gates: this.table?.gates ?? [],
      ghosts: [...this.ghosts],
      lives: Object.fromEntries(this.lives),
      points: Object.fromEntries(this.points),
      balls: this.balls,
      team: this.team,
      mult: this.mult,
      mission: this.mission,
      frenzy: this.frenzy,
      notes: this.notes,
      result: this.result,
      awards: this.awards,
    });
  }

  private sendPrivateAt(sector: number) {
    const id = this.ids[sector];
    if (id) this.sendPrivate(id);
  }

  private sendPrivate(id: string) {
    const sector = this.ids.indexOf(id);
    if (sector < 0) return;
    const lives = this.lives.get(id) ?? 0;
    const view: PbPrivate = {
      sector,
      nudgeAt: this.nudgeAt.get(id) ?? 0,
      tiltUntil: this.tiltUntil.get(id) ?? 0,
      mode: this.mode,
      lives,
      out: this.mode === "versus" && lives <= 0,
      vote: this.votes.get(id) ?? null,
    };
    const key = JSON.stringify(view);
    if (this.sentPriv.get(id) === key) return;
    this.sentPriv.set(id, key);
    this.ctx.setPrivate(id, view);
  }
}

export const pinballGame: GameDefinition = {
  info: getGame("pinball")!,
  create: (ctx) => new PinballGame(ctx),
};
