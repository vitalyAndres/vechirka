import { ALB_CONTACT_MS, RINK_PAD, type AlbPlan } from "@vechirka/shared";
import {
  HOCKEY_BET_POINTS,
  HOCKEY_BONUSES,
  HOCKEY_BONUS_LIST,
  HOCKEY_BONUS_POINTS,
  HOCKEY_FX,
  HOCKEY_GOAL_POINTS,
  HOCKEY_STREAK_BONUS,
  HOCKEY_WIN_POINTS,
  RINK,
  getGame,
  type HockeyAward,
  type HockeyBonus,
  type HockeyFrame,
  type HockeyGoalView,
  type HockeyPhase,
  type HockeyPrivate,
  type HockeyPublic,
  type HockeySide,
  type HockeyStats,
} from "@vechirka/shared";
import type { GameContext, GameDefinition, GameInstance } from "../types.ts";
import { HOME, Rink } from "./physics.ts";

/** Тривалості, мс */
export const HOCKEY_TIMING = {
  intro: 7000,
  matchIntro: 6500,
  resume: 3500,
  goal: 2400,
  matchEnd: 5500,
  /** Скільки чекаємо гравця, що відключився посеред матчу */
  pauseMax: 20_000,
  /** Тривалість матчу: двоє / компанія */
  matchDuo: 150_000,
  matchParty: 120_000,
  /** Бонус на полі: перший — невдовзі після початку гри, далі — після паузи */
  bonusFirst: 6000,
  bonusEvery: 9000,
};

const speed = Number(process.env.GAME_SPEED) || 1;
if (speed !== 1) for (const k of Object.keys(HOCKEY_TIMING) as (keyof typeof HOCKEY_TIMING)[]) HOCKEY_TIMING[k] /= speed;

export const TICK_MS = 1000 / 60;

/** Двоє: 3 матчі до 5 голів. Компанія: «Цар гори», матчі до 3 голів, кожен зіграє хоча б раз. */
export function hockeyPlan(players: number) {
  return players <= 2 ? { target: 5, total: 3, clock: HOCKEY_TIMING.matchDuo } : { target: 3, total: Math.max(4, players), clock: HOCKEY_TIMING.matchParty };
}

interface Match {
  number: number;
  left: string;
  right: string;
  score: [number, number];
  goldenGoal: boolean;
  champion: string | null;
  streak: number;
}

const other = (s: HockeySide): HockeySide => (s === "left" ? "right" : "left");

export class HockeyGame implements GameInstance {
  private phase: HockeyPhase = "intro";
  private timer: { endsAt: number; duration: number } | null = null;
  private cancelTimer: (() => void) | null = null;
  private stopLoop: (() => void) | null = null;

  private plan = hockeyPlan(2);
  private queue: string[] = [];
  private match: Match | null = null;
  private matchesPlayed = 0;
  /** Залишок часу матчу; під час гри — рахуємо від clockStartedAt */
  private clockLeft = 0;
  private clockStartedAt: number | null = null;
  private lastGoal: HockeyGoalView | null = null;
  private winner: string | null = null;
  private forfeit = false;
  private waitingFor: string | null = null;
  private champion: string | null = null;
  private streak = 0;
  private stats = new Map<string, HockeyStats>();
  private awards: HockeyAward[] = [];

  private rink = new Rink();
  /** Коли покласти наступний бонус; до якого часу діє кожен з узятих */
  private bonusAt = 0;
  private effects: { kind: HockeyBonus; side: HockeySide; until: number }[] = [];
  private bonus: HockeyPublic["bonus"] = null;
  /** HOCKEY_BONUS=none — без бонусів, HOCKEY_BONUS=wall,ice — лише ці (для перевірок) */
  private kinds = process.env.HOCKEY_BONUS
    ? process.env.HOCKEY_BONUS.split(",").filter((k): k is HockeyBonus => k in HOCKEY_BONUSES)
    : HOCKEY_BONUS_LIST;
  private startedAt = 0;
  private lastTick = 0;
  private sentHits = { left: -1, right: -1 };

  constructor(private ctx: GameContext<HockeyPublic, HockeyPrivate>) {}

  start() {
    const players = this.ctx.players();
    this.plan = hockeyPlan(players.length);
    this.startedAt = this.ctx.now();
    this.queue = players.map((p) => p.id);
    for (const p of players) this.stats.set(p.id, { goals: 0, own: 0, wins: 0, played: 0, bestStreak: 0 });
    this.enter("intro", HOCKEY_TIMING.intro, () => this.nextMatch());
  }

  dispose() {
    this.cancelTimer?.();
    this.stopLoop?.();
  }

  onAction(playerId: string, raw: unknown) {
    const side = this.sideOf(playerId);
    if (!side || !raw || typeof raw !== "object") return;
    const a = raw as { t?: unknown; x?: unknown; y?: unknown };
    const x = Number(a.x);
    const y = Number(a.y);
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    const now = this.ctx.now();
    if (a.t === "pos") {
      this.rink.inputs[side] = { mode: "pos", x: Math.min(RINK.w, Math.max(0, x)), y: Math.min(RINK.h, Math.max(0, y)), at: now };
    } else if (a.t === "joy") {
      const m = Math.hypot(x, y);
      const k = m > 1 ? 1 / m : 1;
      this.rink.inputs[side] = { mode: "joy", x: x * k, y: y * k, at: now };
    }
  }

  onConnectionChange(playerId: string) {
    const p = this.ctx.players().find((pl) => pl.id === playerId);
    if (!p || !this.match || !this.sideOf(playerId)) return this.sendPrivates();
    const live = this.phase === "matchIntro" || this.phase === "play" || this.phase === "goal";
    if (!p.connected && live) {
      this.pauseClock();
      this.waitingFor = playerId;
      this.enter("paused", HOCKEY_TIMING.pauseMax, () => this.endMatch(this.match!.left === playerId ? "right" : "left", true));
    } else if (p.connected && this.phase === "paused" && this.waitingFor === playerId) {
      this.waitingFor = null;
      this.rink.faceoff(null, this.ctx.random);
      this.enter("matchIntro", HOCKEY_TIMING.resume, () => this.play());
    }
  }

  // ---------- Перебіг ----------

  private nextMatch() {
    const connected = new Set(this.ctx.players().filter((p) => p.connected).map((p) => p.id));
    const takeNext = () => {
      const i = this.queue.findIndex((id) => connected.has(id));
      return this.queue.splice(i >= 0 ? i : 0, 1)[0];
    };
    let left: string;
    let right: string;
    if (!this.match) {
      left = takeNext();
      right = takeNext();
    } else {
      // Переможець лишається на своєму боці; претендент займає інший
      const champSide = this.match.left === this.champion ? "left" : "right";
      const challenger = takeNext();
      [left, right] = champSide === "left" ? [this.champion!, challenger] : [challenger, this.champion!];
    }
    this.matchesPlayed++;
    this.match = {
      number: this.matchesPlayed,
      left,
      right,
      score: [0, 0],
      goldenGoal: false,
      champion: this.matchesPlayed > 1 ? this.champion : null,
      streak: this.matchesPlayed > 1 ? this.streak : 0,
    };
    for (const id of [left, right]) this.stats.get(id)!.played++;
    this.winner = null;
    this.forfeit = false;
    this.lastGoal = null;
    this.clockLeft = this.plan.clock;
    this.clockStartedAt = null;
    this.rink = new Rink();
    this.sentHits = { left: -1, right: -1 };
    this.effects = [];
    this.applyEffects();
    this.rink.item = this.rink.taken = null;
    this.rink.faceoff(null, this.ctx.random);
    this.startLoop();
    this.enter("matchIntro", HOCKEY_TIMING.matchIntro, () => this.play());
  }

  private play() {
    this.clockStartedAt = this.ctx.now();
    if (!this.rink.item) this.bonusAt = this.ctx.now() + HOCKEY_TIMING.bonusFirst;
    this.enter("play", null);
  }

  // ---------- Бонуси ----------

  private driveBonuses(now: number) {
    const taken = this.rink.taken;
    if (taken) {
      this.rink.taken = null;
      const m = this.match!;
      const by = taken.side === "left" ? m.left : m.right;
      const until = now + HOCKEY_BONUSES[taken.kind].ms / speed;
      const side = taken.kind === "ice" ? other(taken.side) : taken.side;
      this.effects = [...this.effects.filter((e) => e.kind !== taken.kind || e.side !== side), { kind: taken.kind, side, until }];
      this.bonus = { n: (this.bonus?.n ?? 0) + 1, kind: taken.kind, by };
      this.bonusAt = now + HOCKEY_TIMING.bonusEvery;
      this.ctx.addScore(by, HOCKEY_BONUS_POINTS);
      this.applyEffects();
      this.publish();
      this.sendPrivates();
    }
    if (this.effects.some((e) => now >= e.until)) {
      this.effects = this.effects.filter((e) => now < e.until);
      this.applyEffects();
      this.sendPrivates();
    }
    if (!this.rink.item && !this.rink.held && now >= this.bonusAt && this.kinds.length) {
      // Ближче до середини, щоб обом було однаково далеко
      const kind = this.kinds[Math.floor(this.ctx.random() * this.kinds.length)];
      const x = Math.round(RINK.w * (0.36 + this.ctx.random() * 0.28));
      const y = Math.round(RINK.h * (0.16 + this.ctx.random() * 0.68));
      // Не просто під шайбою
      if (Math.hypot(this.rink.puck.x - x, this.rink.puck.y - y) > 200) this.rink.item = { kind, x, y };
    }
  }

  private applyEffects() {
    const on = (kind: HockeyBonus, side: HockeySide) => this.effects.some((e) => e.kind === kind && e.side === side);
    for (const side of ["left", "right"] as const) this.rink.fx[side] = { big: on("big", side), wall: on("wall", side), ice: on("ice", side) };
    this.rink.turbo = this.effects.some((e) => e.kind === "turbo");
  }

  private fxMask() {
    const { left, right } = this.rink.fx;
    const F = HOCKEY_FX;
    return (
      (left.big ? F.bigLeft : 0) | (right.big ? F.bigRight : 0) | (left.wall ? F.wallLeft : 0) | (right.wall ? F.wallRight : 0) |
      (left.ice ? F.iceLeft : 0) | (right.ice ? F.iceRight : 0) | (this.rink.turbo ? F.turbo : 0)
    );
  }

  /** Черга ставить на переможця матчу */
  wager() {
    const m = this.match;
    if (!m || this.phase === "final" || this.forfeit) return null;
    const bettors = this.queue.filter((id) => id !== m.left && id !== m.right);
    if (!bettors.length) return null;
    const opt = (id: string) => ({ id, label: this.ctx.players().find((p) => p.id === id)?.name ?? "?", playerId: id });
    return {
      key: `hockey-${m.number}`,
      title: "Хто виграє матч?",
      options: [opt(m.left), opt(m.right)],
      bettors,
      points: HOCKEY_BET_POINTS,
      open: this.phase === "matchIntro" && m.score[0] + m.score[1] === 0,
      timer: this.phase === "matchIntro" ? this.timer : null,
      result: this.phase === "matchEnd" && this.winner ? [this.winner] : null,
    };
  }

  private startLoop() {
    if (this.stopLoop) return;
    this.lastTick = this.ctx.now();
    this.stopLoop = this.ctx.every(TICK_MS, () => this.tick());
  }

  private tick() {
    const now = this.ctx.now();
    // Обмежуємо крок: після затримки сервера не «телепортуємо» шайбу
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTick) / 1000));
    this.lastTick = now;
    if (!this.match) return;
    const active = this.phase === "play";
    const frozen = this.phase === "paused" || this.phase === "final";
    if (!frozen) this.driveBots(now);
    if (active) this.driveBonuses(now);
    const scored = frozen ? null : this.rink.step(dt, now, active);

    const { puck: b, paddles } = this.rink;
    const r = Math.round;
    const frame: HockeyFrame = [
      Math.round(now - this.startedAt),
      r(b.x), r(b.y), r(b.vx), r(b.vy),
      r(paddles.left.x), r(paddles.left.y), r(paddles.left.vx), r(paddles.left.vy),
      r(paddles.right.x), r(paddles.right.y), r(paddles.right.vx), r(paddles.right.vy),
      this.rink.readEvents(),
      this.rink.item ? HOCKEY_BONUS_LIST.indexOf(this.rink.item.kind) + 1 : 0, this.rink.item?.x ?? 0, this.rink.item?.y ?? 0,
      this.fxMask(),
    ];
    this.ctx.stream(frame);

    if (this.rink.hits.left !== this.sentHits.left || this.rink.hits.right !== this.sentHits.right) this.sendPrivates();
    if (scored) return this.goal(scored);
    if (active && !this.match.goldenGoal && this.timeLeft() <= 0) this.timeUp();
  }

  /** Западліст накриває шайбу дзьобом, забирає з поля й за мить кидає в центр */
  albatross(): AlbPlan | null {
    if (this.phase !== "play" || this.rink.held) return null;
    if (!this.match?.goldenGoal && this.timeLeft() < ALB_CONTACT_MS + 4000) return null;
    const b = this.rink.puck;
    if (b.x < 260 || b.x > RINK.w - 260) return null;
    this.rink.hold(this.ctx.now(), ALB_CONTACT_MS, ALB_CONTACT_MS + 1600, this.ctx.random);
    return {
      kind: "grab",
      phone: null,
      el: "hockey-rink",
      at: [(b.x + RINK_PAD) / (RINK.w + 2 * RINK_PAD), (b.y + RINK_PAD) / (RINK.h + 2 * RINK_PAD)],
      say: "Западліст забирає шайбу! Тримає… і кидає в центр. Грайте далі!",
    };
  }

  /** «Пропустити»: матч закінчується зараз (нічия в золотому голі — жереб) */
  hostSkip(): boolean {
    const m = this.match;
    if (this.phase !== "play" || !m) return false;
    if (m.goldenGoal) {
      this.endMatch(this.ctx.random() < 0.5 ? "left" : "right", false);
      return true;
    }
    this.clockLeft = 0;
    this.clockStartedAt = null;
    this.timeUp();
    return true;
  }

  private timeLeft() {
    return this.clockStartedAt === null ? this.clockLeft : this.clockLeft - (this.ctx.now() - this.clockStartedAt);
  }

  private pauseClock() {
    this.clockLeft = Math.max(0, this.timeLeft());
    this.clockStartedAt = null;
  }

  private goal(side: HockeySide) {
    const m = this.match!;
    this.pauseClock();
    const idx = side === "left" ? 0 : 1;
    m.score[idx]++;
    const scorerId = side === "left" ? m.left : m.right;
    const againstId = side === "left" ? m.right : m.left;
    const own = this.rink.lastTouch === other(side);
    if (own) this.stats.get(againstId)!.own++;
    else {
      this.stats.get(scorerId)!.goals++;
      this.ctx.addScore(scorerId, HOCKEY_GOAL_POINTS);
    }
    // Після гола поле чисте: дії бонусів скінчились
    this.effects = [];
    this.applyEffects();
    this.lastGoal = { side, scorer: own ? null : scorerId, against: againstId, own };

    const won = m.score[idx] >= this.plan.target || m.goldenGoal;
    if (won) return this.endMatch(side, false);
    this.rink.faceoff(other(side), this.ctx.random);
    this.enter("goal", HOCKEY_TIMING.goal, () => this.play());
  }

  private timeUp() {
    const m = this.match!;
    this.pauseClock();
    this.clockLeft = 0;
    if (m.score[0] === m.score[1]) {
      m.goldenGoal = true;
      this.clockStartedAt = this.ctx.now();
      this.publish();
      return;
    }
    this.endMatch(m.score[0] > m.score[1] ? "left" : "right", false);
  }

  private endMatch(side: HockeySide, forfeit: boolean) {
    const m = this.match!;
    this.pauseClock();
    const winner = side === "left" ? m.left : m.right;
    const loser = side === "left" ? m.right : m.left;
    this.streak = winner === this.champion ? this.streak + 1 : 1;
    this.champion = winner;
    const st = this.stats.get(winner)!;
    st.wins++;
    st.bestStreak = Math.max(st.bestStreak, this.streak);
    this.ctx.addScore(winner, forfeit ? HOCKEY_WIN_POINTS / 2 : HOCKEY_WIN_POINTS + HOCKEY_STREAK_BONUS * (this.streak - 1));
    this.queue.push(loser);
    this.winner = winner;
    this.forfeit = forfeit;
    this.waitingFor = null;
    this.rink.inputs = { left: null, right: null };
    const last = this.matchesPlayed >= this.plan.total;
    this.enter("matchEnd", HOCKEY_TIMING.matchEnd, () => (last ? this.finish() : this.nextMatch()));
  }

  private finish() {
    this.stopLoop?.();
    this.stopLoop = null;
    this.awards = this.computeAwards();
    this.enter("final", null);
  }

  private computeAwards(): HockeyAward[] {
    const best = (key: keyof HockeyStats, min: number) => {
      let top: [string, number] | null = null;
      for (const [id, s] of this.stats) if (s[key] >= min && (!top || s[key] > top[1])) top = [id, s[key]];
      return top;
    };
    const out: HockeyAward[] = [];
    const sniper = best("goals", 1);
    if (sniper) out.push({ id: "sniper", emoji: "🎯", title: "Снайпер", playerId: sniper[0], text: `${sniper[1]} голів` });
    const king = best("bestStreak", 2);
    if (king) out.push({ id: "king", emoji: "👑", title: "Цар гори", playerId: king[0], text: `${king[1]} перемог поспіль` });
    const own = best("own", 1);
    if (own) out.push({ id: "own", emoji: "🙃", title: "Сам собі суперник", playerId: own[0], text: `автоголів: ${own[1]}` });
    return out;
  }

  // ---------- Службове ----------

  /** Боти з лобі: б'ють шайбу в бік чужих воріт, коли вона на їхній половині, інакше стережуть свої */
  private botAim: Record<HockeySide, { x: number; y: number; at: number } | null> = { left: null, right: null };
  private botCharge: Record<HockeySide, boolean> = { left: false, right: false };
  private driveBots(now: number) {
    const m = this.match;
    if (!m) return;
    for (const side of ["left", "right"] as const) {
      const id = side === "left" ? m.left : m.right;
      if (!this.ctx.players().find((p) => p.id === id)?.bot) continue;
      const prev = this.botAim[side];
      // Реакція з затримкою: ціль оновлюється кожні ~0,15 с
      if (!prev || now - prev.at > 130 + this.ctx.random() * 60) {
        const { puck } = this.rink;
        const sign = side === "left" ? 1 : -1;
        const home = HOME[side];
        const mine = side === "left" ? puck.x < RINK.w / 2 + 40 : puck.x > RINK.w / 2 - 40;
        let x: number;
        let y: number;
        const p = this.rink.paddles[side];
        const wall = RINK.paddleR + RINK.puckR + 30;
        const atBoards = puck.x < wall || puck.x > RINK.w - wall || puck.y < wall || puck.y > RINK.h - wall;
        if (mine && atBoards) {
          // Шайба біля борту: відходимо до центру й б'ємо з розгону, щоб вона відскочила від борту
          const cx = RINK.w / 2 - puck.x;
          const cy = RINK.h / 2 - puck.y;
          const cl = Math.hypot(cx, cy) || 1;
          const dist = Math.hypot(p.x - puck.x, p.y - puck.y);
          if (dist < 90) this.botCharge[side] = false;
          else if (dist > 230) this.botCharge[side] = true;
          x = this.botCharge[side] ? puck.x : puck.x + (cx / cl) * 260;
          y = this.botCharge[side] ? puck.y : puck.y + (cy / cl) * 260;
        } else if (mine) {
          // Заходимо за шайбу з боку своїх воріт і штовхаємо її до чужих
          const gx = side === "left" ? RINK.w : 0;
          const gy = RINK.h / 2 + (this.ctx.random() - 0.5) * RINK.goal * 0.8;
          const len = Math.hypot(gx - puck.x, gy - puck.y) || 1;
          const dx = (gx - puck.x) / len;
          const dy = (gy - puck.y) / len;
          const behind = { x: puck.x - dx * (RINK.paddleR + RINK.puckR + 10), y: puck.y - dy * (RINK.paddleR + RINK.puckR + 10) };
          const ready = Math.hypot(p.x - behind.x, p.y - behind.y) < 50 || (puck.x - p.x) * sign > 0;
          x = ready ? puck.x + dx * 60 : behind.x;
          y = ready ? puck.y + dy * 60 : behind.y;
        } else {
          x = home.x + sign * 70;
          y = RINK.h / 2 + Math.max(-220, Math.min(220, puck.y - RINK.h / 2));
        }
        this.botAim[side] = { x: x + (this.ctx.random() - 0.5) * 30, y: y + (this.ctx.random() - 0.5) * 30, at: now };
      }
      const t = this.botAim[side]!;
      this.rink.inputs[side] = { mode: "pos", x: Math.min(RINK.w, Math.max(0, t.x)), y: Math.min(RINK.h, Math.max(0, t.y)), at: now };
    }
  }

  private sideOf(playerId: string): HockeySide | null {
    if (!this.match) return null;
    if (this.match.left === playerId) return "left";
    if (this.match.right === playerId) return "right";
    return null;
  }

  private enter(phase: HockeyPhase, ms: number | null, then?: () => void) {
    this.cancelTimer?.();
    this.cancelTimer = null;
    this.phase = phase;
    const now = this.ctx.now();
    this.timer = ms === null ? null : { endsAt: now + ms, duration: ms };
    if (ms !== null && then) this.cancelTimer = this.ctx.schedule(ms, then);
    this.publish();
    this.sendPrivates();
  }

  private publish() {
    const m = this.match;
    const now = this.ctx.now();
    this.ctx.setPublic({
      phase: this.phase,
      serverNow: now,
      timer: this.timer,
      clockLeft: Math.max(0, Math.round(this.timeLeft())),
      match: m
        ? {
            number: m.number,
            total: this.plan.total,
            left: m.left,
            right: m.right,
            score: [...m.score],
            target: this.plan.target,
            goldenGoal: m.goldenGoal,
            streak: m.streak,
            champion: m.champion,
          }
        : null,
      queue: [...this.queue],
      lastGoal: this.lastGoal,
      bonus: this.bonus,
      winner: this.winner,
      forfeit: this.forfeit,
      waitingFor: this.waitingFor,
      stats: Object.fromEntries(this.stats),
      awards: this.awards,
    });
  }

  private sendPrivates() {
    this.sentHits = { ...this.rink.hits };
    const playing = this.phase !== "final" && this.phase !== "intro";
    for (const p of this.ctx.players()) {
      const side = playing ? this.sideOf(p.id) : null;
      const pos = this.queue.indexOf(p.id);
      this.ctx.setPrivate(p.id, {
        side,
        queuePos: side || pos < 0 || this.phase === "final" ? 0 : pos + 1,
        effects: side ? this.effects.filter((e) => e.side === side || e.kind === "turbo").map((e) => e.kind) : [],
        hits: side ? this.rink.hits[side] : 0,
      });
    }
  }
}

export const hockeyGame: GameDefinition = {
  info: getGame("hockey")!,
  create: (ctx) => new HockeyGame(ctx),
};
