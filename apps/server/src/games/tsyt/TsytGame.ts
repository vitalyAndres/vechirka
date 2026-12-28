import {
  getGame,
  TSYT,
  TSYT_CHEESE,
  TSYT_EVENT,
  TSYT_HEAR,
  TSYT_POINTS,
  TSYT_SOUNDS,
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
  type TsytTwist,
} from "@vechirka/shared";
import type { GameContext, GameDefinition, GameInstance } from "../types.ts";
import { unseen } from "../seen.ts";
import { shuffle, withAdult } from "../util.ts";
import { MouseBrain } from "./bot.ts";
import { SHOW, SHOW_ADULT, TALK, TALK_ADULT, WHISPER, WHISPER_ADULT } from "./texts.ts";
import { TsytWorld, type Mouse, type TsytHappening } from "./world.ts";

/** Тривалості, мс */
export const TSYT_TIMING = {
  intro: 15_000,
  /** Чекаємо на мікрофон, якщо його ще нема */
  ears: 60_000,
  earsReady: 1800,
  hush: 5000,
  shout: 4000,
  prep: 5000,
  night: 80_000,
  /** Встав чи світанок — ще мить дивимось */
  last: 3000,
  morning: 10_000,
};
const speed = Number(process.env.GAME_SPEED) || 1;
if (speed !== 1) for (const k of Object.keys(TSYT_TIMING) as (keyof typeof TSYT_TIMING)[]) TSYT_TIMING[k] /= speed;

export const TSYT_TICK = 1000 / 60;
/** Скільки мс вухо телефона не рахується після гучних звуків з ТВ (екран свої звуки відсіює сам) */
const LOUD: Partial<Record<number, number>> = { [TSYT_EVENT.clang]: 900, [TSYT_EVENT.wake]: 1100, [TSYT_EVENT.caught]: 700, [TSYT_EVENT.sneeze]: 1500, [TSYT_EVENT.cat]: 900, [TSYT_EVENT.dash]: 300 };
/** Скільки звучать самі витівки: цей час велетень глухий для всіх вух */
const PRANK_SOUND: Record<Exclude<TsytPrankKind, "whisper" | "phones">, number> = { goose: 2300, talk: 600, portrait: 1400, band: 3400, gas: 1700 };
const PHONE_SOUND = 1000;

interface Task {
  id: number;
  who: string;
  kind: "say" | "do";
  text: string;
  held: number;
  holding: boolean;
  endsAt: number;
  loudUntil: number;
}
interface Stats {
  cheese: number;
  caught: number;
  clangs: number;
  whispers: number;
  dashes: number;
  wheels: number;
  loud: number;
  still: number;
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
  world!: TsytWorld;

  private tv: TsytPublic["tv"] = "unknown";
  private phones = new Set<string>();
  /** Вуха: хто що чує й коли казав востаннє */
  private ears = new Map<string, { v: number; at: number }>();
  private sense = 1;
  private deaf = false;
  private deafUntil = 0;
  private phonesDeafUntil = 0;
  private talking = false;

  private prank: TsytPrank | null = null;
  private prankId = 0;
  private nextPrank = 0;
  private bag: TsytPrankKind[] = [];
  private task: Task | null = null;
  private taskId = 0;
  private turnOf: string[] = [];

  private cheese = 0;
  private log: TsytLog[] = [];
  private logId = 0;
  private gained = new Map<string, number>();
  private brought = new Map<string, number>();
  private nightLoud = new Map<string, number>();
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
      this.stats.set(id, { cheese: 0, caught: 0, clangs: 0, whispers: 0, dashes: 0, wheels: 0, loud: 0, still: 0 });
      this.brains.set(id, new MouseBrain(id, rnd, 0.45 + rnd() * 0.4));
    }
    this.nights = this.ctx.mode === "short" ? 2 : 3;
    // TSYT_TWISTS=none — без напастей, TSYT_TWISTS=cat,dark — лише ці, з першої ночі (для перевірок)
    const env = process.env.TSYT_TWISTS?.split(",").filter((t): t is TsytTwist => t in TSYT_TWISTS);
    const pool = env ?? shuffle(TSYT_TWIST_LIST, rnd);
    this.twists = Array.from({ length: this.nights }, (_, i) => (!pool.length ? null : env ? pool[i % pool.length] : i === 0 ? null : pool[(i - 1) % pool.length]));
    this.startedAt = this.lastTick = this.ctx.now();
    this.world = this.build(null);
    this.enter("intro", TSYT_TIMING.intro, () => this.toEars());
    this.stopLoop = this.ctx.every(TSYT_TICK, () => this.tick());
  }

  dispose() {
    this.over = true;
    this.cancelTimer?.();
    this.stopLoop?.();
  }

  private build(twist: TsytTwist | null) {
    return new TsytWorld(this.ids, twist, () => this.ctx.random(), { hear: TSYT_HEAR[this.sense], deaf: this.deaf, light: this.ctx.mode === "light" });
  }

  // ---------- Вуха ----------

  private get hasEar() {
    return this.tv === "ok" || this.phones.size > 0;
  }

  onHost(raw: unknown) {
    if (this.over || !raw || typeof raw !== "object") return;
    const a = raw as { t?: unknown; ok?: unknown; v?: unknown; talk?: unknown };
    if (a.t === "mic") {
      this.tv = a.ok === true ? "ok" : "no";
      if (this.tv === "no") this.ears.delete("tv");
      this.micChanged();
    } else if (a.t === "ear") {
      this.talking = a.talk === true;
      this.hear("tv", a.v);
    }
  }

  private hear(who: string, v: unknown) {
    const n = Number(v);
    if (Number.isFinite(n)) this.ears.set(who, { v: Math.max(0, Math.min(1.6, n)), at: this.ctx.now() });
  }

  private micChanged() {
    if (this.phase === "ears" && this.hasEar) this.earsReady();
    else this.publish();
  }

  /** Найгучніше з того, що чують вуха просто зараз */
  private listen(now: number) {
    let top = 0;
    let who: string | null = null;
    if (this.talking || now < this.deafUntil) return { top, who };
    for (const [id, e] of this.ears) {
      if (now - e.at > 700 || (id !== "tv" && now < this.phonesDeafUntil)) continue;
      if (e.v > top) [top, who] = [e.v, id];
    }
    return { top, who };
  }

  private toEars() {
    // Самі боти шуміти не вміють — вух не чекаємо
    const people = this.ctx.players().some((p) => p.connected && !p.bot);
    if (this.hasEar) return this.toHush();
    if (!people) return this.noEars();
    this.enter("ears", TSYT_TIMING.ears, () => this.noEars());
  }
  private earsReady() {
    this.enter("ears", TSYT_TIMING.earsReady, () => (this.hasEar ? this.toHush() : this.toEars()));
  }
  private noEars() {
    this.deaf = true;
    this.nextNight();
  }
  private toHush() {
    this.deaf = false;
    this.enter("hush", TSYT_TIMING.hush, () => this.enter("shout", TSYT_TIMING.shout, () => this.nextNight()));
  }

  // ---------- Дії ----------

  onAction(playerId: string, raw: unknown) {
    if (this.over || !this.ids.includes(playerId) || !raw || typeof raw !== "object") return;
    const a = raw as { t?: unknown; x?: unknown; y?: unknown; on?: unknown; ok?: unknown; v?: unknown };
    const m = this.world.get(playerId);
    switch (a.t) {
      case "mic":
        if (a.ok === true) this.phones.add(playerId);
        else {
          this.phones.delete(playerId);
          this.ears.delete(playerId);
        }
        return this.micChanged();
      case "ear":
        if (this.phones.has(playerId)) this.hear(playerId, a.v);
        return;
      case "sense": {
        const v = Number(a.v);
        if (!(v in TSYT_HEAR) || v === this.sense) return;
        this.sense = v;
        this.world.opts.hear = TSYT_HEAR[v];
        return this.publish();
      }
      case "noears":
        if (this.phase === "ears" && !this.hasEar) this.noEars();
        return;
      case "joy": {
        const x = Number(a.x);
        const y = Number(a.y);
        if (!m || this.phase !== "night" || !Number.isFinite(x) || !Number.isFinite(y)) return;
        const k = 1 / Math.max(1, Math.hypot(x, y));
        m.joy = { x: x * k, y: y * k };
        return;
      }
      case "press":
        if (m && this.phase === "night") this.press(m);
        return;
      case "hold":
        if (this.task?.who === playerId) this.task.holding = a.on === true;
        return;
    }
  }

  private press(m: Mouse) {
    if (m.carry === null && m.dashCd <= 0 && m.stun <= 0) this.stats.get(m.id)!.dashes++;
    this.world.press(m);
  }

  onConnectionChange(playerId: string) {
    const m = this.world?.get(playerId);
    if (m) m.joy = { x: 0, y: 0 };
    if (!this.online(playerId)) {
      this.ears.delete(playerId);
      if (this.task?.who === playerId) this.task = null;
    }
  }

  hostSkip() {
    if (this.phase !== "ears" || this.hasEar) return false;
    this.noEars();
    return true;
  }

  // ---------- Ніч ----------

  private get twist() {
    return this.twists[this.night - 1] ?? null;
  }
  private online(id: string) {
    return this.ctx.players().some((p) => p.id === id && p.connected);
  }
  private auto(id: string) {
    return this.ctx.players().some((p) => p.id === id && (p.bot || !p.connected));
  }

  private nextNight() {
    this.night++;
    this.world = this.build(this.twist);
    for (const b of this.brains.values()) b.reset();
    this.cheese = 0;
    this.log = [];
    this.gained = new Map();
    this.brought = new Map();
    this.nightLoud = new Map();
    this.prank = null;
    this.task = null;
    this.mood = "sleep";
    this.enter("prep", TSYT_TIMING.prep, () => {
      this.lastTick = this.ctx.now();
      this.nextPrank = this.ctx.now() + 6000;
      this.deafUntil = 0;
      this.enter("night", TSYT_TIMING.night, () => this.dawn());
    });
  }

  private dawn() {
    this.say("dawn");
    this.finishNight("dawn");
  }

  private finishNight(how: TsytNight["how"]) {
    for (const m of this.world.mice) m.joy = { x: 0, y: 0 };
    this.task = null;
    this.prank = null;
    const quota = this.quota;
    if (this.cheese >= quota) for (const id of this.ids) this.give(id, TSYT_POINTS.quota);
    if (how === "dawn" && !this.world.wakes) for (const id of this.ids) this.give(id, TSYT_POINTS.quiet);
    const loud = [...this.nightLoud].sort((a, b) => b[1] - a[1])[0];
    // Звинувачуємо, лише коли слухали хоча б два телефони
    this.results.push({ night: this.night, cheese: this.cheese, quota, how, wakes: this.world.wakes, gained: Object.fromEntries(this.gained), loud: loud && this.phones.size > 1 && loud[1] > 1.5 ? loud[0] : null });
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
    const { top, who } = this.listen(now);
    w.noise = this.deaf ? 0 : top;
    if (this.phase === "night") {
      const up = w.mood === "up";
      if (!up) {
        const taken = new Set(w.cheese.filter((c) => c.kind !== 1 && c.by.length).map((c) => c.n));
        for (const [id, b] of this.brains) if (this.auto(id)) b.update(w, taken);
        this.pranks(now);
        this.whisper(now, dt);
        if (who && who !== "tv" && top > w.opts.hear) {
          this.nightLoud.set(who, (this.nightLoud.get(who) ?? 0) + dt);
          this.stats.get(who)!.loud += dt;
        }
      }
      let dirty = false;
      for (const h of w.step(dt)) {
        this.onHappening(h);
        dirty = true;
      }
      if (w.mood !== this.mood) {
        this.mood = w.mood;
        dirty = true;
      }
      if (dirty) this.publish();
    }
    this.ticks++;
    if (this.ticks % 2) return;
    const f = w.frame(now - this.startedAt, this.night);
    for (const [type] of f.e) if (LOUD[type]) this.phonesDeafUntil = Math.max(this.phonesDeafUntil, now + LOUD[type]!);
    this.ctx.stream(f);
    for (const id of this.ids) this.sendPrivate(id, now);
  }

  private give(id: string, pts: number) {
    this.ctx.addScore(id, pts);
    this.gained.set(id, (this.gained.get(id) ?? 0) + pts);
  }

  private say(kind: TsytLogKind, who?: string[]) {
    this.log.push({ id: ++this.logId, kind, who });
    if (this.log.length > 5) this.log.shift();
  }

  private onHappening(h: TsytHappening) {
    switch (h.kind) {
      case "home": {
        const { kind } = h.cheese;
        const before = this.cheese;
        this.cheese += TSYT_CHEESE[kind].value;
        for (const id of h.by) {
          this.give(id, kind === 0 ? TSYT_POINTS.wedge : kind === 1 ? TSYT_POINTS.wheel : TSYT_POINTS.gold);
          const share = kind === 1 ? 1 : TSYT_CHEESE[kind].value;
          this.brought.set(id, (this.brought.get(id) ?? 0) + share);
          const s = this.stats.get(id)!;
          s.cheese += share;
          if (kind === 1 && h.by.length > 1) s.wheels++;
        }
        if (kind) this.say(kind === 1 ? "wheel" : "gold", h.by);
        if (before < this.quota && this.cheese >= this.quota) this.say("quota");
        break;
      }
      case "clang":
        this.stats.get(h.who)!.clangs++;
        this.say("clang", [h.who]);
        break;
      case "wake":
        this.say("wake");
        break;
      case "caught":
      case "cat":
        this.stats.get(h.who)!.caught++;
        this.say(h.kind, [h.who]);
        break;
      case "sleep":
        // Після погляду — невеликий перепочинок від витівок
        this.nextPrank = Math.max(this.nextPrank, this.ctx.now() + 3000);
        break;
      case "up":
        this.say("up");
        this.task = null;
        this.prank = null;
        this.cancelTimer?.();
        this.timer = null;
        this.cancelTimer = this.ctx.schedule(TSYT_TIMING.last, () => this.finishNight("up"));
        break;
    }
  }

  // ---------- Витівки ----------

  private pickText(prefix: string, list: string[], adult: string[]) {
    const rnd = () => this.ctx.random();
    const key = (s: string) => `tsyt:${prefix}:${s}`;
    const pool = withAdult(list, adult, this.ctx.adult, rnd, (s) => !this.ctx.usedContent.has(key(s)));
    const fresh = unseen(this.ctx.usedContent, pool, 1, rnd, key);
    const text = fresh[Math.floor(rnd() * fresh.length)];
    this.ctx.usedContent.add(key(text));
    return text;
  }

  private pranks(now: number) {
    const w = this.world;
    if (now < this.nextPrank || w.mood === "wake" || w.mood === "look") return;
    // Наприкінці ночі завдань уже не роздаємо
    const left = (this.timer?.endsAt ?? now) - now;
    if (left < 4000) return;
    if (!this.bag.length) {
      const only = process.env.TSYT_PRANKS?.split(",") as TsytPrankKind[] | undefined;
      // Завдання пошепки — після кожних двох витівок: двоє шепотінь поспіль нікого не смішать
      this.bag = only ? [...only] : shuffle<TsytPrankKind>(["goose", "talk", "portrait", "phones", "band", "gas", "talk", "phones"], () => this.ctx.random()).flatMap((k, i) => (i % 2 ? [k, "whisper" as const] : [k]));
    }
    let kind = this.bag.shift()!;
    if (kind === "whisper" && (left < 14_000 || !this.newTask(now))) kind = "talk";
    const pace = this.ctx.mode === "light" ? 0.72 : 1;
    this.nextPrank = now + (8500 + this.ctx.random() * 4000) * pace;
    const p: TsytPrank = { id: ++this.prankId, kind };
    if (kind === "talk") p.text = this.pickText("t", TALK, TALK_ADULT);
    if (kind === "phones") {
      p.who = shuffle(this.ids.filter((id) => this.online(id) && !this.auto(id)), () => this.ctx.random()).slice(0, 4);
      p.sound = TSYT_SOUNDS[Math.floor(this.ctx.random() * TSYT_SOUNDS.length)];
      this.deafUntil = now + Math.max(1, p.who.length) * PHONE_SOUND + 300;
    } else if (kind !== "whisper") this.deafUntil = now + PRANK_SOUND[kind];
    this.prank = p;
    this.publish();
  }

  private newTask(now: number) {
    if (this.task) return false;
    if (!this.turnOf.length) this.turnOf = shuffle(this.ids, () => this.ctx.random());
    const i = this.turnOf.findIndex((id) => this.online(id));
    if (i < 0) {
      this.turnOf = [];
      return false;
    }
    const who = this.turnOf.splice(i, 1)[0];
    const say = this.ctx.random() < 0.72;
    this.task = {
      id: ++this.taskId,
      who,
      kind: say ? "say" : "do",
      text: say ? this.pickText("w", WHISPER, WHISPER_ADULT) : this.pickText("s", SHOW, SHOW_ADULT),
      held: 0,
      holding: false,
      endsAt: now + TSYT.whisperTime * 1000,
      loudUntil: 0,
    };
    return true;
  }

  private whisper(now: number, dt: number) {
    const k = this.task;
    if (!k) return;
    const w = this.world;
    if (this.auto(k.who)) k.holding = now > k.endsAt - (TSYT.whisperTime - 4) * 1000;
    if (w.noise > w.opts.hear) {
      if (k.holding) {
        k.held = 0;
        k.loudUntil = now + 1200;
      }
    } else if (k.holding) k.held += dt;
    if (k.held >= TSYT.whisper) {
      const m = w.get(k.who);
      if (m) m.turbo = TSYT.turbo;
      this.give(k.who, TSYT_POINTS.whisper);
      this.stats.get(k.who)!.whispers++;
      this.say("whisper", [k.who]);
      this.task = null;
      this.publish();
    } else if (now >= k.endsAt) {
      w.scare(14);
      this.say("whisperFail", [k.who]);
      this.task = null;
      this.publish();
    }
  }

  private computeAwards(): TsytAward[] {
    const out: TsytAward[] = [];
    const add = (key: keyof Stats, min: number, emoji: string, title: string, text: (n: number) => string) => {
      let top: [string, number] | null = null;
      for (const [id, s] of this.stats) if (s[key] >= min && (!top || s[key] > top[1])) top = [id, s[key]];
      if (top) out.push({ id: key, emoji, title, playerId: top[0], text: text(top[1]) });
    };
    add("cheese", 3, "🧀", "Комора на ніжках", (n) => `винесено сиру: ${n}`);
    add("whispers", 1, "🤫", "Шепіт року", (n) => `завдань пошепки: ${n}`);
    add("loud", 3, "📢", "Іржання чути в сусідньому селі", (n) => `секунд найгучнішого реготу: ${Math.round(n)}`);
    add("caught", 2, "👉", "Улюбленець щиглів", (n) => `зловлено на гарячому: ${n}`);
    add("clangs", 2, "🥘", "Оркестр у капцях", (n) => `каструль зачеплено: ${n}`);
    add("wheels", 2, "🛞", "Плече друга", (n) => `голів сиру викочено гуртом: ${n}`);
    add("dashes", 8, "🐘", "Слон у мишачій шкурі", (n) => `гучних ривків: ${n}`);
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
      order: this.ids,
      tv: this.tv,
      phones: [...this.phones],
      sense: this.sense,
      deaf: this.deaf,
      mood: this.world.mood,
      wakes: this.world.wakes,
      cheese: this.cheese,
      quota: this.quota,
      prank: this.prank,
      whisper: this.task?.who ?? null,
      log: [...this.log],
      results: this.results,
      awards: this.awards,
    });
  }

  private sendPrivate(id: string, now: number) {
    const w = this.world;
    const m = w.get(id);
    if (!m) return;
    const c = w.held(m);
    const k = this.task?.who === id ? this.task : null;
    const view: TsytPrivate = {
      mood: w.mood,
      carry: c?.kind ?? -1,
      helpers: c?.by.length ?? 0,
      dashReady: m.dashCd <= 0,
      stun: m.stun > 0,
      nest: w.nested(m),
      turbo: m.turbo > 0,
      task: k && { id: k.id, kind: k.kind, text: k.text, done: Math.min(1, Math.round((k.held / TSYT.whisper) * 20) / 20), left: Math.max(0, Math.ceil((k.endsAt - now) / 1000)), loud: now < k.loudUntil },
      brought: this.brought.get(id) ?? 0,
      noise: Math.min(1.2, Math.round((w.noise / w.opts.hear) * 10) / 10),
    };
    const key = JSON.stringify(view);
    if (this.sent.get(id) === key) return;
    this.sent.set(id, key);
    this.ctx.setPrivate(id, view);
  }
}

const keys = (p: string, list: string[]) => list.map((s) => `tsyt:${p}:${s}`);

export const tsytGame: GameDefinition = {
  info: getGame("tsyt")!,
  library: ({ adult }) => [...keys("w", adult ? [...WHISPER, ...WHISPER_ADULT] : WHISPER), ...keys("s", adult ? [...SHOW, ...SHOW_ADULT] : SHOW), ...keys("t", adult ? [...TALK, ...TALK_ADULT] : TALK)],
  create: (ctx) => new TsytGame(ctx),
};
