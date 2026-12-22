import {
  ALB_CONTACT_MS,
  JK_KINDS,
  JUNK as JK_WORLD,
  type AlbPlan,
  JK_COLORS,
  JK_POINTS,
  JK_REPAIR_HAND,
  getGame,
  jkHandSize,
  jkLevel,
  jkPickLevels,
  jkPrepare,
  type JkLevel,
  type JkAward,
  type JkFrame,
  type JkHand,
  type JkItem,
  type JkKind,
  type JkOutcome,
  type JkPhase,
  type JkPrivate,
  type JkPublic,
  type JkPt,
} from "@vechirka/shared";
import type { GameContext, GameDefinition, GameInstance } from "../types.ts";
import { JunkSim } from "./sim.ts";

/** Тривалості, мс (фізика йде в реальному часі й не прискорюється) */
export const JK_TIMING = {
  intro: 10_000,
  level: 5000,
  build: 90_000,
  repair: 50_000,
  result: 7000,
  over: 7000,
  /** Запобіжник: фізика довше не крутиться */
  simMax: 30_000,
};

const speed = Number(process.env.GAME_SPEED) || 1;
if (speed !== 1)
  for (const k of Object.keys(JK_TIMING) as (keyof typeof JK_TIMING)[]) if (k !== "simMax") JK_TIMING[k] /= speed;

export const JK_TICK = 1000 / 60;
const MAX_ITEMS = 90;

interface Stats {
  placed: number;
  intact: number;
  weak: number;
  fans: number;
  junk: number;
  spare: number;
}

export class JunkGame implements GameInstance {
  private phase: JkPhase = "intro";
  private timer: { endsAt: number; duration: number } | null = null;
  private cancelTimer: (() => void) | null = null;
  private stopLoop: (() => void) | null = null;

  private ids: string[] = [];
  private round = 0;
  private attempt = 1;
  private items: JkItem[] = [];
  /** У якій спробі поставлено предмет (забрати можна лише свіжі) */
  private itemAttempt = new Map<number, number>();
  private nextId = 1;
  private hands = new Map<string, JkKind[]>();
  private totals = new Map<string, number>();
  private ready = new Set<string>();
  private errors = new Map<string, { id: number; text: string }>();
  private errorId = 0;
  /** Хто вже витратив «Скотч» цієї спроби */
  private taped = new Set<string>();
  private outcome: JkOutcome | null = null;
  private history: JkPublic["history"] = [];
  private awards: JkAward[] = [];
  private stats = new Map<string, Stats>();
  sim: JunkSim | null = null;
  private simStarted = 0;
  private startedAt = 0;
  private lastTick = 0;
  private frameOdd = false;
  private sentPriv = new Map<string, string>();

  constructor(private ctx: GameContext<JkPublic, JkPrivate>) {}

  /** Рівні цієї гри: простий, середній, складний. Можна задати наперед (тести, JUNK_LEVELS=gap,quake,storm) */
  levels: JkLevel[] = [];

  private get level() {
    return this.levels[this.round];
  }

  start() {
    if (!this.levels.length) {
      const forced = (process.env.JUNK_LEVELS ?? "")
        .split(",")
        .map((id) => jkLevel(id.trim()))
        .filter((l): l is JkLevel => !!l);
      this.levels = forced.length ? forced : jkPickLevels(() => this.ctx.random());
    }
    this.ids = this.ctx
      .players()
      .slice(0, 8)
      .map((p) => p.id);
    for (const id of this.ids) this.stats.set(id, { placed: 0, intact: 0, weak: 0, fans: 0, junk: 0, spare: 0 });
    this.startedAt = this.ctx.now();
    this.lastTick = this.ctx.now();
    this.enter("intro", JK_TIMING.intro, () => this.startLevel(0));
    this.stopLoop = this.ctx.every(JK_TICK, () => this.tick());
    this.sendAll();
  }

  dispose() {
    this.cancelTimer?.();
    this.stopLoop?.();
  }

  onAction(playerId: string, raw: unknown) {
    if (!raw || typeof raw !== "object" || !this.ids.includes(playerId)) return;
    const a = raw as { t?: unknown; kind?: unknown; a?: unknown; b?: unknown; angle?: unknown; on?: unknown };
    if (a.t === "tape" && this.phase === "sim" && !this.taped.has(playerId) && this.sim?.tape()) {
      this.taped.add(playerId);
      this.sendPrivate(playerId);
      this.publish();
      return;
    }
    if (this.phase !== "build") return;
    if (a.t === "place") this.place(playerId, a);
    else if (a.t === "undo") this.undo(playerId);
    else if (a.t === "ready") {
      if (a.on === false) this.ready.delete(playerId);
      else this.ready.add(playerId);
      this.sendPrivate(playerId);
      this.publish();
      this.checkAllReady();
    }
  }

  onConnectionChange() {
    this.publish();
    if (this.phase === "build") this.checkAllReady();
  }

  // ---------- Будівництво ----------

  private startLevel(i: number) {
    this.round = i;
    this.attempt = 1;
    this.items = [];
    this.itemAttempt.clear();
    this.outcome = null;
    this.sim = null;
    this.deal(jkHandSize(this.ids.length) + (this.level.extra ?? 0), true);
    this.enter("level", JK_TIMING.level, () => this.startBuild());
  }

  /** Роздати деталі: не менше половини — балки, решта — випадковий мотлох */
  private deal(size: number, fresh: boolean) {
    // Для мосту й доставки (доріжки) потрібні балки, для вежі й укриття ящики теж згодяться
    const bridge = this.level.kind === "bridge" || this.level.kind === "deliver";
    const pool: [JkKind, number][] = [
      ["beam", 3],
      ["spring", 1.2],
      ["crate", bridge ? 1 : 2.5],
      ["tyre", 1],
      ["fan", 1],
      ["balloon", 1.2],
    ];
    const sum = pool.reduce((s, [, w]) => s + w, 0);
    for (const id of this.ids) {
      const hand: JkKind[] = fresh ? [] : [...(this.hands.get(id) ?? [])];
      const beams = Math.ceil(size * (bridge ? 0.6 : 0.5));
      const add: JkKind[] = [];
      for (let k = 0; k < beams; k++) add.push("beam");
      while (add.length < size) {
        let r = this.ctx.random() * sum;
        const kind = pool.find(([, w]) => (r -= w) < 0)?.[0] ?? "beam";
        add.push(kind);
      }
      hand.push(...add);
      this.hands.set(id, hand);
      this.totals.set(id, (fresh ? 0 : (this.totals.get(id) ?? 0)) + size);
    }
    this.ready.clear();
    this.errors.clear();
  }

  private startBuild() {
    this.outcome = null;
    this.enter("build", this.attempt === 1 ? JK_TIMING.build : JK_TIMING.repair, () => this.startSim());
    this.sendAll();
  }

  private place(id: string, a: { kind?: unknown; a?: unknown; b?: unknown; angle?: unknown }) {
    const hand = this.hands.get(id) ?? [];
    const kind = a.kind as JkKind;
    const idx = hand.indexOf(kind);
    if (idx < 0 || this.items.length >= MAX_ITEMS) return;
    const pt = (v: unknown): JkPt | undefined =>
      Array.isArray(v) && v.length === 2 && v.every((n) => typeof n === "number" && Number.isFinite(n)) ? [v[0], v[1]] : undefined;
    const A = pt(a.a);
    if (!A) return;
    const angle = typeof a.angle === "number" && Number.isFinite(a.angle) ? a.angle : 0;
    const r = jkPrepare(this.level, this.items, { kind, a: A, b: pt(a.b), angle });
    if ("error" in r) {
      this.errors.set(id, { id: ++this.errorId, text: r.error });
      this.sendPrivate(id);
      return;
    }
    const item: JkItem = { ...r.item, id: this.nextId++, owner: id };
    this.items = [...this.items, item];
    this.itemAttempt.set(item.id, this.attempt);
    hand.splice(idx, 1);
    this.errors.delete(id);
    const st = this.stats.get(id)!;
    st.placed++;
    if (kind === "fan") st.fans++;
    if (kind === "crate" || kind === "tyre") st.junk++;
    if (!hand.length) this.ready.add(id);
    this.sendPrivate(id);
    this.publish();
    this.checkAllReady();
  }

  /** Альбатрос висмикує чужу деталь з будови — вона повертається власнику в руку */
  albatross(): AlbPlan | null {
    if (this.phase !== "build" || !this.timer || this.timer.endsAt - this.ctx.now() < ALB_CONTACT_MS + 6000) return null;
    const mine = this.items.filter((it) => this.itemAttempt.get(it.id) === this.attempt);
    if (!mine.length) return null;
    const it = mine[Math.floor(this.ctx.random() * mine.length)];
    const c = it.b ? [(it.a[0] + it.b[0]) / 2, (it.a[1] + it.b[1]) / 2] : it.a;
    this.ctx.schedule(ALB_CONTACT_MS, () => {
      if (this.phase !== "build" || !this.items.includes(it)) return;
      this.items = this.items.filter((x) => x !== it);
      this.hands.get(it.owner)?.push(it.kind);
      const st = this.stats.get(it.owner);
      if (st) st.placed--;
      this.ready.delete(it.owner);
      this.sendPrivate(it.owner);
      this.publish();
    });
    return {
      kind: "grab",
      phone: null,
      el: "junk-scene",
      at: [c[0] / JK_WORLD.w, 1 - c[1] / JK_WORLD.h],
      loot: JK_KINDS[it.kind].emoji,
      say: "Западліст тягне деталь з будови! Нічого, вона повернулася власнику — ставте знову.",
    };
  }

  private undo(id: string) {
    for (let i = this.items.length - 1; i >= 0; i--) {
      const it = this.items[i];
      if (it.owner !== id || this.itemAttempt.get(it.id) !== this.attempt) continue;
      this.items = this.items.filter((x) => x !== it);
      this.hands.get(id)!.push(it.kind);
      const st = this.stats.get(id)!;
      st.placed--;
      if (it.kind === "fan") st.fans--;
      if (it.kind === "crate" || it.kind === "tyre") st.junk--;
      this.ready.delete(id);
      this.errors.delete(id);
      this.sendPrivate(id);
      this.publish();
      return;
    }
  }

  private checkAllReady() {
    if (this.phase !== "build") return;
    if (this.ids.every((id) => this.ready.has(id) || !this.isOnline(id))) this.startSim();
  }

  // ---------- Перевірка ----------

  private startSim() {
    if (this.phase !== "build") return;
    this.sim = new JunkSim(this.level, this.items, () => this.ctx.random());
    this.simStarted = this.ctx.now();
    this.taped.clear();
    this.enter("sim", JK_TIMING.simMax, () => this.finishSim({ ok: false, progress: 0, weak: this.sim?.weak ?? null, reason: "time" }));
    this.timer = null;
    this.publish();
    this.sendAll();
  }

  private tick() {
    const now = this.ctx.now();
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTick) / 1000));
    this.lastTick = now;
    const sim = this.sim;
    if (!sim) return;
    if (this.phase === "sim") {
      const out = sim.step(dt);
      if (out) {
        this.streamFrame(sim, now);
        this.finishSim(out);
        return;
      }
    }
    if (this.phase !== "sim") return;
    this.frameOdd = !this.frameOdd;
    if (!this.frameOdd) this.streamFrame(sim, now);
  }

  private streamFrame(sim: JunkSim, now: number) {
    const { o, c } = sim.snapshot();
    const frame: JkFrame = {
      t: Math.round(now - this.startedAt),
      r: this.round * 10 + this.attempt,
      o,
      c,
      q: Math.round(sim.quakeOffset() * 100),
      w: Math.round(sim.windNow() * 10),
      p: sim.status(),
      s: sim.stress(),
      e: sim.readEvents(),
    };
    this.ctx.stream(frame);
  }

  private finishSim(out: JkOutcome) {
    if (this.phase !== "sim") return;
    this.outcome = out;
    const last = this.attempt >= 2 || out.ok;
    if (out.weak) this.stats.get(out.weak)!.weak++;
    if (out.ok) {
      const bonus = this.attempt === 1 ? JK_POINTS.success : JK_POINTS.success / 2;
      for (const id of this.ids) {
        const intact = this.sim!.intactBy(id);
        const spare = this.hands.get(id)?.length ?? 0;
        const st = this.stats.get(id)!;
        st.intact += intact;
        st.spare += spare;
        this.ctx.addScore(id, bonus + intact * JK_POINTS.part + spare * JK_POINTS.spare);
      }
    } else if (last) {
      const pts = Math.round(out.progress * JK_POINTS.partial);
      if (pts) for (const id of this.ids) this.ctx.addScore(id, pts);
    }
    if (last) this.history = [...this.history, { level: this.level.id, ok: out.ok, progress: out.progress }];
    this.enter("result", JK_TIMING.result, () => {
      if (!last) {
        this.attempt++;
        this.deal(JK_REPAIR_HAND, false);
        this.sim = null;
        this.enter("level", JK_TIMING.level, () => this.startBuild());
        this.sendAll();
      } else if (this.round + 1 < this.levels.length) this.startLevel(this.round + 1);
      else this.endGame();
    });
  }

  private endGame() {
    this.sim = null;
    this.awards = this.computeAwards();
    this.enter("over", JK_TIMING.over, () => this.enter("final", null));
  }

  private computeAwards(): JkAward[] {
    const best = (key: keyof Stats, min: number) => {
      let top: [string, number] | null = null;
      for (const [id, s] of this.stats) if (s[key] >= min && (!top || s[key] > top[1])) top = [id, s[key]];
      return top;
    };
    const out: JkAward[] = [];
    const e = best("intact", 1);
    if (e) out.push({ id: "engineer", emoji: "👷", title: "Головний інженер", playerId: e[0], text: `деталей у вдалих конструкціях: ${e[1]}` });
    const w = best("weak", 1);
    if (w) out.push({ id: "weak", emoji: "🧨", title: "Слабка ланка", playerId: w[0], text: `перша тріщина — у твоєму вузлі: ${w[1]}` });
    const f = best("fans", 1);
    if (f) out.push({ id: "fans", emoji: "🌬️", title: "Повелитель вітру", playerId: f[0], text: `вентиляторів: ${f[1]}` });
    const j = best("junk", 2);
    if (j) out.push({ id: "junk", emoji: "📦", title: "Барахольник", playerId: j[0], text: `ящиків і шин: ${j[1]}` });
    const s = best("spare", 1);
    if (s) out.push({ id: "spare", emoji: "🦉", title: "Ощадливість", playerId: s[0], text: `зекономлених деталей: ${s[1]}` });
    return out;
  }

  // ---------- Службове ----------

  private isOnline(id: string) {
    return this.ctx.players().some((p) => p.id === id && p.connected);
  }

  private enter(phase: JkPhase, ms: number | null, then?: () => void) {
    this.cancelTimer?.();
    this.cancelTimer = null;
    this.phase = phase;
    this.timer = ms === null ? null : { endsAt: this.ctx.now() + ms, duration: ms };
    if (ms !== null && then) this.cancelTimer = this.ctx.schedule(ms, then);
    this.publish();
  }

  private publish() {
    const hands: Record<string, JkHand> = {};
    for (const id of this.ids)
      hands[id] = { left: this.hands.get(id)?.length ?? 0, total: this.totals.get(id) ?? 0, ready: this.ready.has(id), tape: this.phase === "sim" && !this.taped.has(id) };
    this.ctx.setPublic({
      phase: this.phase,
      serverNow: this.ctx.now(),
      timer: this.timer,
      round: this.round,
      rounds: this.levels.length,
      attempt: this.attempt,
      attempts: 2,
      level: this.level,
      items: this.items,
      order: this.ids,
      hands,
      outcome: this.outcome,
      history: this.history,
      plan: this.levels.map((l) => l.id),
      awards: this.awards,
    });
  }

  private sendAll() {
    for (const id of this.ids) this.sendPrivate(id);
  }

  private sendPrivate(id: string) {
    const i = this.ids.indexOf(id);
    if (i < 0) return;
    const view: JkPrivate = {
      hand: [...(this.hands.get(id) ?? [])],
      ready: this.ready.has(id),
      error: this.errors.get(id) ?? null,
      tape: this.phase === "sim" && !this.taped.has(id),
      color: JK_COLORS[i % JK_COLORS.length],
    };
    const key = JSON.stringify(view);
    if (this.sentPriv.get(id) === key) return;
    this.sentPriv.set(id, key);
    this.ctx.setPrivate(id, view);
  }
}

export const junkGame: GameDefinition = {
  info: getGame("junk")!,
  create: (ctx) => new JunkGame(ctx),
};
