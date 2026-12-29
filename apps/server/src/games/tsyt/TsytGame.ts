import {
  getGame,
  TSYT_CHEESE,
  TSYT_MAPS,
  TSYT_POINTS,
  TSYT_TWISTS,
  TSYT_TWIST_LIST,
  tsytQuota,
  type TsytAward,
  type TsytLog,
  type TsytLogKind,
  type TsytMood,
  type TsytNight,
  type TsytPhase,
  type TsytPrank,
  type TsytPrankKind,
  type TsytPrivate,
  type TsytPublic,
  type TsytTrouble,
  type TsytTroubleKind,
  type TsytTwist,
} from "@vechirka/shared";
import type { GameContext, GameDefinition, GameInstance } from "../types.ts";
import { unseen } from "../seen.ts";
import { shuffle, withAdult } from "../util.ts";
import { MouseBrain, type Plans } from "./bot.ts";
import { TALK, TALK_ADULT } from "./texts.ts";
import { TsytWorld, type TsytHappening } from "./world.ts";

/** Тривалості, мс */
export const TSYT_TIMING = {
  intro: 22_000,
  prep: 7000,
  night: 100_000,
  /** Встав чи світанок — ще мить дивимось */
  last: 3000,
  morning: 10_000,
};
const speed = Number(process.env.GAME_SPEED) || 1;
if (speed !== 1) for (const k of Object.keys(TSYT_TIMING) as (keyof typeof TSYT_TIMING)[]) TSYT_TIMING[k] /= speed;

export const TSYT_TICK = 1000 / 60;
/** Скільки шумить сама витівка, с: цей час велетень мишей не чує */
const COVER: Record<TsytPrankKind, number> = { goose: 2.6, talk: 3.6, portrait: 1.8, band: 4.2, gas: 2.2, clock: 5 };

interface Stats {
  cheese: number;
  caught: number;
  clangs: number;
  saves: number;
  jumps: number;
  wheels: number;
  passes: number;
  traps: number;
  noise: number;
}

export class TsytGame implements GameInstance {
  private phase: TsytPhase = "intro";
  private timer: TsytPublic["timer"] = null;
  private cancelTimer: (() => void) | null = null;
  private stopLoop: (() => void) | null = null;
  private ids: string[] = [];
  private brains = new Map<string, MouseBrain>();
  private night = 0;
  private nights = 3;
  private twists: (TsytTwist | null)[] = [];
  private maps: number[] = [];
  world!: TsytWorld;

  private prank: TsytPrank | null = null;
  private prankId = 0;
  private nextPrank = 0;
  private bag: TsytPrankKind[] = [];
  private trouble: TsytTrouble | null = null;
  private nextTrouble = 0;
  private woes: TsytTroubleKind[] = [];

  private cheese = 0;
  private log: TsytLog[] = [];
  private logId = 0;
  private gained = new Map<string, number>();
  private brought = new Map<string, number>();
  private results: TsytNight[] = [];
  private stats = new Map<string, Stats>();
  private awards: TsytAward[] = [];
  private startedAt = 0;
  private lastTick = 0;
  private ticks = 0;
  private over = false;
  private sent = new Map<string, string>();
  private mood: TsytMood = "sleep";

  constructor(private ctx: GameContext<TsytPublic, TsytPrivate>) {}

  start() {
    const rnd = () => this.ctx.random();
    this.ids = this.ctx.players().map((p) => p.id);
    for (const id of this.ids) {
      this.stats.set(id, { cheese: 0, caught: 0, clangs: 0, saves: 0, jumps: 0, wheels: 0, passes: 0, traps: 0, noise: 0 });
      this.brains.set(id, new MouseBrain(id, rnd, 0.45 + rnd() * 0.4));
    }
    this.nights = this.ctx.mode === "short" ? 2 : 3;
    // TSYT_TWISTS=none — без напастей, TSYT_TWISTS=cat,dark — лише ці, з першої ночі; TSYT_MAPS=1,2 — ці кімнати (для перевірок)
    const env = process.env.TSYT_TWISTS?.split(",").filter((t): t is TsytTwist => t in TSYT_TWISTS);
    const pool = env ?? shuffle(TSYT_TWIST_LIST, rnd);
    this.twists = Array.from({ length: this.nights }, (_, i) => (!pool.length ? null : env ? pool[i % pool.length] : i === 0 ? null : pool[(i - 1) % pool.length]));
    const rooms = process.env.TSYT_MAPS?.split(",").map(Number).filter((n) => n in TSYT_MAPS);
    // Перша кімната — найпростіша
    this.maps = rooms?.length ? Array.from({ length: this.nights }, (_, i) => rooms[i % rooms.length]) : [0, ...shuffle([1, 2], rnd)];
    this.startedAt = this.lastTick = this.ctx.now();
    this.world = this.build();
    this.enter("intro", TSYT_TIMING.intro, () => this.nextNight());
    this.stopLoop = this.ctx.every(TSYT_TICK, () => this.tick());
  }

  dispose() {
    this.over = true;
    this.cancelTimer?.();
    this.stopLoop?.();
  }

  private build() {
    return new TsytWorld(this.ids, this.twist, () => this.ctx.random(), { light: this.ctx.mode === "light", map: this.maps[Math.max(0, this.night - 1)], night: Math.max(1, this.night) });
  }

  // ---------- Дії ----------

  onAction(playerId: string, raw: unknown) {
    if (this.over || this.phase !== "night" || !raw || typeof raw !== "object") return;
    const a = raw as { t?: unknown; x?: unknown; y?: unknown; on?: unknown };
    const m = this.world.get(playerId);
    if (!m) return;
    if (a.t === "joy") {
      const x = Number(a.x);
      const y = Number(a.y);
      if (!Number.isFinite(x) || !Number.isFinite(y)) return;
      const k = 1 / Math.max(1, Math.hypot(x, y));
      m.joy = { x: x * k, y: y * k };
    } else if (a.t === "jump") this.world.jump(m, a.on === true);
    else if (a.t === "throw") this.world.toss(m);
  }

  onConnectionChange(playerId: string) {
    const m = this.world?.get(playerId);
    if (!m) return;
    m.joy = { x: 0, y: 0 };
    m.hold = false;
  }

  // ---------- Ніч ----------

  private get twist() {
    return this.twists[this.night - 1] ?? null;
  }
  private auto(id: string) {
    return this.ctx.players().some((p) => p.id === id && (p.bot || !p.connected));
  }

  private nextNight() {
    this.night++;
    this.world = this.build();
    for (const b of this.brains.values()) b.reset();
    this.cheese = 0;
    this.log = [];
    this.gained = new Map();
    this.brought = new Map();
    this.prank = null;
    this.trouble = null;
    this.mood = "sleep";
    this.enter("prep", TSYT_TIMING.prep, () => {
      this.lastTick = this.ctx.now();
      this.nextPrank = this.lastTick + 9000;
      this.nextTrouble = this.lastTick + 17_000;
      this.enter("night", TSYT_TIMING.night, () => this.dawn());
    });
  }

  private dawn() {
    this.say("dawn");
    this.finishNight("dawn");
  }

  private finishNight(how: TsytNight["how"]) {
    for (const m of this.world.mice) m.joy = { x: 0, y: 0 };
    this.prank = null;
    this.trouble = null;
    const quota = this.quota;
    if (this.cheese >= quota) for (const id of this.ids) this.give(id, TSYT_POINTS.quota);
    if (how === "dawn" && !this.world.wakes) for (const id of this.ids) this.give(id, TSYT_POINTS.quiet);
    const loud = [...this.world.mice].sort((a, b) => b.noise - a.noise)[0];
    this.results.push({ night: this.night, cheese: this.cheese, quota, how, wakes: this.world.wakes, gained: Object.fromEntries(this.gained), loud: loud && loud.noise > 15 ? loud.id : null });
    this.enter("morning", TSYT_TIMING.morning, () => (this.night >= this.nights ? this.finish() : this.nextNight()));
  }

  private finish() {
    this.awards = this.computeAwards();
    this.enter("final", null);
  }

  private get quota() {
    return tsytQuota(this.ids.length, Math.max(1, this.night));
  }

  private tick() {
    const now = this.ctx.now();
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTick) / 1000));
    this.lastTick = now;
    if (this.phase === "final") return;
    const w = this.world;
    if (this.phase === "night") {
      if (w.mood !== "up") {
        this.think();
        this.pranks(now);
        this.troubles(now);
      }
      let dirty = false;
      for (const h of w.step(dt)) dirty = this.onHappening(h) || dirty;
      if (w.mood !== this.mood) {
        this.mood = w.mood;
        dirty = true;
      }
      if (!w.trouble && this.trouble) {
        this.trouble = null;
        this.nextTrouble = now + 13_000 + this.ctx.random() * 8000;
        dirty = true;
      }
      if (dirty) this.publish();
    }
    this.ticks++;
    if (this.ticks % 2) return;
    this.ctx.stream(w.frame(now - this.startedAt, this.night));
    for (const id of this.ids) this.sendPrivate(id);
  }

  private think() {
    const w = this.world;
    const bots = [...this.brains].filter(([id]) => this.auto(id));
    if (!bots.length) return;
    const t = w.trouble;
    // До лиха біжить хтось один — найближчий
    const helper = t ? (bots.map(([id]) => w.get(id)!).filter((m) => m.id !== t.who && m.stun <= 0 && m.carry === null).sort((a, b) => Math.hypot(a.b.x - t.x, a.b.y - t.y) - Math.hypot(b.b.x - t.x, b.b.y - t.y))[0]?.id ?? null) : null;
    const plans: Plans = { cheese: new Set(), wheel: 0, helper };
    for (const [, b] of bots) b.update(w, plans);
  }

  private give(id: string, pts: number) {
    this.ctx.addScore(id, pts);
    this.gained.set(id, (this.gained.get(id) ?? 0) + pts);
  }

  private say(kind: TsytLogKind, who?: string[]) {
    this.log.push({ id: ++this.logId, kind, who });
    if (this.log.length > 5) this.log.shift();
  }

  /** Повертає, чи треба оновити спільний стан */
  private onHappening(h: TsytHappening): boolean {
    const st = (id: string) => this.stats.get(id)!;
    switch (h.kind) {
      case "noise":
        st(h.who).noise += h.v;
        return false;
      case "jump":
        st(h.who).jumps++;
        return false;
      case "snoring":
        return false;
      case "home": {
        const { kind } = h.cheese;
        const before = this.cheese;
        const { value } = TSYT_CHEESE[kind];
        this.cheese += value;
        const points = [TSYT_POINTS.wedge, TSYT_POINTS.wheel, TSYT_POINTS.gold, TSYT_POINTS.braid][kind];
        h.by.forEach((id, i) => {
          // Останній доніс, попередній передав
          const carried = kind === 1 || i === h.by.length - 1;
          this.give(id, carried ? points : TSYT_POINTS.pass);
          if (!carried) return;
          const share = kind === 1 ? Math.max(1, Math.round(value / h.by.length)) : value;
          this.brought.set(id, (this.brought.get(id) ?? 0) + share);
          st(id).cheese += share;
          if (kind === 1 && h.by.length > 1) st(id).wheels++;
        });
        if (kind) this.say(kind === 1 ? "wheel" : kind === 2 ? "gold" : "braid", h.by);
        if (before < this.quota && this.cheese >= this.quota) this.say("quota");
        return true;
      }
      case "pass":
        st(h.from).passes++;
        return false;
      case "clang":
        st(h.who).clangs++;
        this.say("clang", [h.who]);
        return true;
      case "trap":
        st(h.who).traps++;
        this.say("trap", [h.who]);
        return true;
      case "caught":
      case "cat":
        st(h.who).caught++;
        this.say(h.kind, [h.who]);
        return true;
      case "saved":
        st(h.who).saves++;
        this.give(h.who, TSYT_POINTS.save);
        this.say("saved", [h.who]);
        return true;
      case "failed":
        this.say("failed", h.who ? [h.who] : undefined);
        return true;
      case "wake":
        this.say("wake");
        return true;
      case "sleep":
        // Після погляду — невеликий перепочинок
        this.nextPrank = Math.max(this.nextPrank, this.ctx.now() + 3000);
        return true;
      case "up":
        this.say("up");
        this.prank = null;
        this.cancelTimer?.();
        this.timer = null;
        this.cancelTimer = this.ctx.schedule(TSYT_TIMING.last, () => this.finishNight("up"));
        return true;
    }
  }

  // ---------- Витівки й лихо ----------

  private pickText(prefix: string, list: string[], adult: string[]) {
    const rnd = () => this.ctx.random();
    const key = (s: string) => `tsyt:${prefix}:${s}`;
    const pool = withAdult(list, adult, this.ctx.adult, rnd, (s) => !this.ctx.usedContent.has(key(s)));
    const fresh = unseen(this.ctx.usedContent, pool, 1, rnd, key);
    const text = fresh[Math.floor(rnd() * fresh.length)];
    this.ctx.usedContent.add(key(text));
    return text;
  }

  private get left() {
    return (this.timer?.endsAt ?? 0) - this.ctx.now();
  }

  /** Гусак, годинник, туба: поки шумлять вони, миші можуть бігти */
  private pranks(now: number) {
    const w = this.world;
    if (now < this.nextPrank || w.mood === "wake" || w.mood === "look" || this.left < 5000) return;
    if (!this.bag.length) {
      const only = process.env.TSYT_PRANKS?.split(",").filter((k): k is TsytPrankKind => k in COVER);
      this.bag = only?.length ? [...only] : shuffle<TsytPrankKind>(["goose", "talk", "portrait", "band", "gas", "clock"], () => this.ctx.random());
    }
    const kind = this.bag.shift()!;
    this.nextPrank = now + COVER[kind] * 1000 + (this.ctx.mode === "light" ? 9000 : 11_000) + this.ctx.random() * 5000;
    this.prank = { id: ++this.prankId, kind };
    if (kind === "talk") this.prank.text = this.pickText("t", TALK, TALK_ADULT);
    w.coverTill = w.time + COVER[kind];
    this.publish();
  }

  private troubles(now: number) {
    const w = this.world;
    if (this.trouble || now < this.nextTrouble || w.mood === "wake" || w.mood === "look" || this.left < 17_000) return;
    if (!this.woes.length) {
      const only = process.env.TSYT_TROUBLES?.split(",").filter((k): k is TsytTroubleKind => ["fly", "alarm", "hiccup"].includes(k));
      this.woes = only?.length ? [...only] : shuffle<TsytTroubleKind>(["fly", "alarm", "hiccup"], () => this.ctx.random());
    }
    const kind = this.woes.shift()!;
    const ok = w.begin(kind);
    if (!ok) {
      // Гикавка чекає, поки хтось відійде від гурту
      this.woes.push(kind);
      this.nextTrouble = now + 700;
      return;
    }
    this.trouble = { id: ++this.prankId, kind, who: typeof ok === "string" ? ok : undefined };
    this.publish();
  }

  private computeAwards(): TsytAward[] {
    const out: TsytAward[] = [];
    const add = (key: keyof Stats, min: number, emoji: string, title: string, text: (n: number) => string) => {
      let top: [string, number] | null = null;
      for (const [id, s] of this.stats) if (s[key] >= min && (!top || s[key] > top[1])) top = [id, s[key]];
      if (top) out.push({ id: key, emoji, title, playerId: top[0], text: text(Math.round(top[1])) });
    };
    add("cheese", 3, "🧀", "Комора на ніжках", (n) => `винесено сиру: ${n}`);
    add("saves", 1, "🦸", "Рятівна лапа", (n) => `лих відвернуто: ${n}`);
    add("noise", 60, "🐘", "Слон у мишачій шкурі", (n) => `шуму для велетня: ${n}`);
    add("traps", 2, "🪤", "Дегустатор мишоловок", (n) => `клацнуло разів: ${n}`);
    add("passes", 2, "🤾", "Сирна подача", (n) => `точних передач: ${n}`);
    add("caught", 2, "👉", "Улюбленець щиглів", (n) => `зловлено на гарячому: ${n}`);
    add("clangs", 2, "🥘", "Оркестр у капцях", (n) => `каструль зачеплено: ${n}`);
    add("wheels", 2, "🛞", "Плече друга", (n) => `голів сиру викочено гуртом: ${n}`);
    add("jumps", 60, "🦘", "Миша-кенгуру", (n) => `стрибків: ${n}`);
    return out.slice(0, 5);
  }

  // ---------- Службове ----------

  private enter(phase: TsytPhase, ms: number | null, then?: () => void) {
    if (this.over) return;
    this.cancelTimer?.();
    this.cancelTimer = null;
    this.phase = phase;
    this.timer = ms === null ? null : { endsAt: this.ctx.now() + ms, duration: ms };
    if (ms !== null && then) this.cancelTimer = this.ctx.schedule(ms, then);
    this.publish();
  }

  private publish() {
    if (this.over) return;
    this.ctx.setPublic({
      phase: this.phase,
      serverNow: this.ctx.now(),
      timer: this.timer,
      night: this.night,
      nights: this.nights,
      twist: this.twist,
      map: this.world.opts.map,
      things: this.world.things,
      order: this.ids,
      mood: this.world.mood,
      wakes: this.world.wakes,
      cheese: this.cheese,
      quota: this.quota,
      prank: this.prank,
      trouble: this.trouble,
      log: [...this.log],
      results: this.results,
      awards: this.awards,
    });
  }

  private sendPrivate(id: string) {
    const w = this.world;
    const m = w.get(id);
    if (!m) return;
    const c = w.held(m);
    const wheel = m.pushing ? w.cheese.find((q) => q.kind === 1) : null;
    const view: TsytPrivate = {
      mood: w.mood,
      cover: w.ear < 0.5,
      carry: (c?.kind ?? -1) as TsytPrivate["carry"],
      helpers: wheel?.pushers ?? 0,
      stun: m.stun > 0,
      nest: w.nested(m),
      turbo: m.turbo > 0,
      hiccup: m.hiccup > 0,
      brought: this.brought.get(id) ?? 0,
      loud: Math.ceil(m.loud),
    };
    const key = JSON.stringify(view);
    if (this.sent.get(id) === key) return;
    this.sent.set(id, key);
    this.ctx.setPrivate(id, view);
  }
}

export const tsytGame: GameDefinition = {
  info: getGame("tsyt")!,
  library: ({ adult }) => (adult ? [...TALK, ...TALK_ADULT] : TALK).map((s) => `tsyt:t:${s}`),
  create: (ctx) => new TsytGame(ctx),
};
