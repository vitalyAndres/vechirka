import {
  ALB_CONTACT_MS,
  type AlbPlan,
  PB_PAD,
  PB_COOP_BALLS,
  PB_LIVES,
  PB_MAX_MULT,
  PB_POINTS,
  PINBALL,
  getGame,
  type PbAward,
  type PbFrame,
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
}

export class PinballGame implements GameInstance {
  private phase: PbPhase = "intro";
  private timer: { endsAt: number; duration: number } | null = null;
  private cancelTimer: (() => void) | null = null;
  private stopLoop: (() => void) | null = null;

  private ids: string[] = [];
  table: Table | null = null;
  private geometry = makeTable(2);
  private mode: PbMode | null = null;
  private votes = new Map<string, PbMode>();
  private live = false;
  private lives = new Map<string, number>();
  private points = new Map<string, number>();
  private balls = PB_COOP_BALLS;
  private team = 0;
  private mult = 1;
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
      this.stats.set(id, { touches: 0, targets: 0, drains: 0, banks: 0 });
      this.lives.set(id, PB_LIVES);
      this.points.set(id, 0);
    }
    this.geometry = makeTable(this.ids.length);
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
      say: "Альбатрос ловить кульку! Тримає… тримає… і підкидає!",
    };
  }

  onAction(playerId: string, raw: unknown) {
    if (!raw || typeof raw !== "object") return;
    const a = raw as { t?: unknown; side?: unknown; on?: unknown; mode?: unknown };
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
      this.table.setFlipper(sector, a.side, a.on === true && this.phase === "play");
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
    const g = this.geometry;
    this.table = new Table(g.walls, g.bumpers, g.targets, g.flippers, () => this.ctx.random());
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
    const limit = this.mode === "coop" ? PB_TIMING.coop : PB_TIMING.versus;
    this.enter("play", PB_TIMING.ready + limit, () => this.endGame());
    this.timer = { endsAt: this.ctx.now() + PB_TIMING.ready + limit, duration: limit };
    this.updateGates();
    this.ctx.schedule(PB_TIMING.ready, () => {
      if (this.phase !== "play") return;
      this.live = true;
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
      b: table.balls.map((b) => [r(b.x), r(b.y)]),
      f: table.flippers.map((f) => r(table.angle(f) * 100)),
      l: lit,
      e: table.readEvents(),
    };
    this.ctx.stream(frame);
  }

  private onHit(h: TableHit) {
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
    }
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

  private score(sector: number | null, pts: number) {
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
    table.flippers.forEach((f, i) => {
      if (!this.ghosts[f.sector]) return;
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

  private note(kind: PbNote["kind"], who: string | null) {
    this.notes = [...this.notes, { id: ++this.noteId, kind, who }].slice(-6);
    this.dirty = true;
  }

  private endGame() {
    if (this.phase !== "play") return;
    this.live = false;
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
      sectors: this.ids,
      gates: this.table?.gates ?? [],
      ghosts: [...this.ghosts],
      lives: Object.fromEntries(this.lives),
      points: Object.fromEntries(this.points),
      balls: this.balls,
      team: this.team,
      mult: this.mult,
      notes: this.notes,
      result: this.result,
      awards: this.awards,
    });
  }

  private sendPrivate(id: string) {
    const sector = this.ids.indexOf(id);
    if (sector < 0) return;
    const lives = this.lives.get(id) ?? 0;
    const view: PbPrivate = {
      sector,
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
