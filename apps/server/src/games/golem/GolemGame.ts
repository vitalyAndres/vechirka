import {
  GOLEM,
  GOLEM_CROWN,
  GOLEM_SEW,
  GOLEM_VERDICT,
  TEL_CHALLENGES,
  TEL_ERASER,
  TEL_H,
  getGame,
  golemAuthor,
  golemEnds,
  golemSeam,
  golemStrip,
  hasInk,
  sanitizeDrawing,
  type AlbPlan,
  type GolemBeast,
  type GolemMode,
  type GolemPhase,
  type GolemPrivate,
  type GolemPublic,
  type TelDrawing,
} from "@vechirka/shared";
import type { GameContext, GameDefinition, GameInstance } from "../types.ts";
import { albHasTime, albVictim } from "../albatross.ts";
import { shuffle, withAdult } from "../util.ts";
import { GOLEM_ORDERS, GOLEM_ORDERS_ADULT, GOLEM_OWNERS, GOLEM_OWNERS_ADULT } from "./content.ts";
import { doodlePart } from "./doodle.ts";
import { dropSheet, putSheet } from "./sheets.ts";
import { staleness } from "../seen.ts";

export const GOLEM_TIMING = {
  intro: 11_000,
  draw: 60_000,
  /** Після нуля ще чекаємо останні штрихи з телефонів */
  grace: 1500,
  allDone: 1200,
  sew: GOLEM_SEW.total as number,
  vote: 16_000,
  verdict: GOLEM_VERDICT.total as number,
  parade: 20_000,
  crown: GOLEM_CROWN.total as number,
};
const speed = Number(process.env.GAME_SPEED) || 1;
if (speed !== 1) for (const k of Object.keys(GOLEM_TIMING) as (keyof typeof GOLEM_TIMING)[]) GOLEM_TIMING[k] /= speed;

interface Beast {
  orders: string[];
  title: string;
  drawings: TelDrawing[];
  authors: string[];
  auto: boolean[];
  view: GolemBeast | null;
}
interface Stats {
  seams: number[];
  kept: number;
  lost: number;
  crowns: number;
  judge: number;
}

export class GolemGame implements GameInstance {
  private phase: GolemPhase = "intro";
  private timer: GolemPublic["timer"] = null;
  private cancelTimer: (() => void) | null = null;
  private roundTimers: (() => void)[] = [];
  private mode: GolemMode = "order";
  private members: string[] = [];
  /** Хто малює в цьому колі */
  private ids: string[] = [];
  private cycle = 0;
  private cycles = 1;
  private step = 0;
  private beasts: Beast[] = [];
  private shown = 0;
  private challenge: { id: string; color: number } | null = null;
  private crookedStep = -1;
  private drafts = new Map<string, TelDrawing>();
  private submitted = new Map<string, TelDrawing>();
  private votes = new Map<string, number>();
  private verdict: GolemPublic["verdict"] = null;
  private crown: GolemPublic["crown"] = null;
  private gained = new Map<string, number>();
  private stats = new Map<string, Stats>();
  private awards: GolemPublic["awards"] = [];
  private sheets: string[] = [];

  constructor(private ctx: GameContext<GolemPublic, GolemPrivate>) {}

  start() {
    this.members = this.ctx.players().map((p) => p.id);
    for (const id of this.members) this.stats.set(id, { seams: [], kept: 0, lost: 0, crowns: 0, judge: 0 });
    const m = this.ctx.mode;
    this.mode = m === "mix" || m === "crooked" ? m : "order";
    // Мало людей — мало потвор: тоді малюємо двічі
    this.cycles = Number(process.env.GOLEM_CYCLES) || (this.members.length <= 4 ? 2 : 1);
    this.enter("intro", GOLEM_TIMING.intro, () => this.nextCycle());
  }

  dispose() {
    this.cancelTimer?.();
    this.clearRound();
    for (const u of this.sheets) dropSheet(u);
    this.sheets = [];
  }

  private r = () => this.ctx.random();
  private clearRound() {
    for (const c of this.roundTimers) c();
    this.roundTimers = [];
  }

  // ---------- Малювання ----------

  private take(list: string[], n: number, group: string): string[] {
    const seen = staleness(this.ctx.usedContent, list, (x) => `golem:${group}:${x}`);
    const out = shuffle(list, this.r)
      .sort((a, b) => seen(a) - seen(b))
      .slice(0, n);
    for (const x of out) this.ctx.usedContent.add(`golem:${group}:${x}`);
    return out;
  }

  private nextCycle() {
    if (this.cycle >= this.cycles) return this.finish();
    this.cycle++;
    const here = this.ctx.players().filter((p) => this.members.includes(p.id));
    const live = here.filter((p) => p.connected);
    this.ids = shuffle(
      (live.length >= 3 ? live : here).map((p) => p.id),
      this.r,
    );
    if (this.ids.length < 3) return this.finish();
    const n = this.ids.length;
    const mix = this.mode === "mix";
    const pool = mix ? withAdult(GOLEM_OWNERS, GOLEM_OWNERS_ADULT, this.ctx.adult, this.r) : withAdult(GOLEM_ORDERS, GOLEM_ORDERS_ADULT, this.ctx.adult, this.r);
    // Для мішанини власники в межах однієї потвори різні: беремо поспіль із перетасованого списку
    const picks = this.take(pool, mix ? Math.min(pool.length, n * 3) : n, this.mode === "mix" ? "mix" : "order");
    this.beasts = this.ids.map((_, i) => {
      const o = mix ? [0, 1, 2].map((k) => picks[(i * 3 + k) % picks.length]) : [picks[i], picks[i], picks[i]];
      return {
        orders: mix ? [`Голова ${o[0]}`, `Тулуб ${o[1]}`, `Ноги ${o[2]}`] : o,
        title: mix ? `Голова ${o[0]}, тулуб ${o[1]}, ноги ${o[2]}` : o[0],
        drawings: [],
        authors: [0, 1, 2].map((k) => this.ids[golemAuthor(i, k, n)]),
        auto: [],
        view: null,
      };
    });
    this.crookedStep = this.cycle > 1 ? Math.floor(this.r() * 3) : -1;
    this.step = -1;
    this.nextStep();
  }

  private nextStep() {
    this.step++;
    if (this.step > 2) {
      this.shown = -1;
      return this.nextBeast();
    }
    this.drafts = new Map();
    this.submitted = new Map();
    const forced = process.env.GOLEM_CHALLENGE;
    const crooked = this.mode === "crooked" || this.step === this.crookedStep;
    const c = forced ? TEL_CHALLENGES.find((x) => x.id === forced) : crooked ? TEL_CHALLENGES[Math.floor(this.r() * TEL_CHALLENGES.length)] : null;
    this.challenge = c ? { id: c.id, color: Math.floor(this.r() * (TEL_ERASER - 1)) } : null;
    this.enter("draw", GOLEM_TIMING.draw, () => this.endStep(), GOLEM_TIMING.grace);
    for (const p of this.ctx.players()) {
      if (!p.bot || !this.ids.includes(p.id)) continue;
      this.roundTimers.push(this.ctx.schedule(GOLEM_TIMING.draw * (0.12 + this.r() * 0.3), () => this.submit(p.id, this.doodle(p.id))));
    }
  }

  private beastOf = (id: string) => this.beasts.findIndex((b) => b.authors[this.step] === id);
  private above = (b: Beast) => (this.step ? b.drawings[this.step - 1] : null);
  private doodle(id: string): TelDrawing {
    const d = doodlePart(this.step, this.above(this.beasts[this.beastOf(id)]), this.r, 45);
    const c = this.challenge;
    if (c?.id === "mono") return d.map((s) => ({ ...s, c: s.c === TEL_ERASER ? s.c : c.color }));
    return d;
  }

  private submit(id: string, d: TelDrawing) {
    if (this.phase !== "draw" || this.submitted.has(id) || this.beastOf(id) < 0) return;
    this.submitted.set(id, d);
    this.sendPrivate(id);
    this.publish();
    const here = this.ctx.players().filter((p) => p.connected && this.ids.includes(p.id));
    if (here.length && here.every((p) => this.submitted.has(p.id))) this.enter("draw", GOLEM_TIMING.allDone, () => this.endStep());
  }

  private endStep() {
    this.clearRound();
    for (const b of this.beasts) {
      const id = b.authors[this.step];
      let d = this.submitted.get(id) ?? this.drafts.get(id) ?? [];
      const auto = !hasInk(d);
      if (auto) d = doodlePart(this.step, this.above(b), this.r, 60);
      // Лінії не дійшли до краю — асистент дотягує, щоб наступному було за що зачепитися
      if (this.step < 2 && !golemEnds(d)) d = [...d, { c: 0, w: 1, p: [440, TEL_H - 110, 440, TEL_H] }, { c: 0, w: 1, p: [560, TEL_H - 110, 560, TEL_H] }];
      b.drawings.push(d);
      b.auto.push(auto);
    }
    this.nextStep();
  }

  // ---------- Показ ----------

  private nextBeast() {
    this.clearRound();
    this.verdict = null;
    this.votes = new Map();
    this.challenge = null;
    this.shown++;
    const b = this.beasts[this.shown];
    if (!b) return this.startParade();
    const parts = b.drawings.map((d) => putSheet(d));
    this.sheets.push(...parts);
    b.view = { id: `${this.cycle}-${this.shown}`, title: b.title, parts, seams: [golemSeam(b.drawings[0], b.drawings[1]), golemSeam(b.drawings[1], b.drawings[2])] };
    this.enter("sew", GOLEM_TIMING.sew, () => this.startVote());
  }

  private bots(ms: number, act: (id: string) => void) {
    for (const p of this.ctx.players()) if (p.bot && this.members.includes(p.id)) this.roundTimers.push(this.ctx.schedule(ms * (0.15 + this.r() * 0.4), () => act(p.id)));
  }

  private startVote() {
    this.enter("vote", GOLEM_TIMING.vote, () => this.judge());
    const { seams } = this.beasts[this.shown].view!;
    this.bots(GOLEM_TIMING.vote, (id) => {
      // Бот тицяє в те, що гірше пришито
      const loose = [100 - seams[0], 100 - (seams[0] + seams[1]) / 2, 100 - seams[1]].map((x) => x + this.r() * 150);
      const order = [0, 1, 2].filter((i) => i !== this.mineOf(id)).sort((a, b) => loose[b] - loose[a]);
      this.vote(id, order[0]);
    });
  }

  /** За що цьому гравцеві голосувати не можна */
  private mineOf(id: string): number | null {
    const i = this.phase === "vote" || this.phase === "sew" || this.phase === "verdict" ? this.beasts[this.shown]?.authors.indexOf(id) : this.phase === "parade" || this.phase === "crown" ? this.beasts.findIndex((b) => b.authors[0] === id) : -1;
    return i === undefined || i < 0 ? null : i;
  }

  private vote(id: string, i: number) {
    const max = this.phase === "vote" ? 3 : this.phase === "parade" ? this.beasts.length : 0;
    if (!this.members.includes(id) || !Number.isInteger(i) || i < 0 || i >= max || i === this.mineOf(id)) return;
    const first = !this.votes.has(id);
    this.votes.set(id, i);
    this.sendPrivate(id);
    if (first) this.publish();
    const here = this.ctx.players().filter((p) => p.connected && this.members.includes(p.id));
    if (first && here.every((p) => this.votes.has(p.id)) && this.timer && this.timer.endsAt - this.ctx.now() > GOLEM_TIMING.allDone * 2) {
      // Лишаємо мить, щоб передумати
      this.enter(this.phase, GOLEM_TIMING.allDone * 2, () => (this.phase === "vote" ? this.judge() : this.endParade()));
    }
  }

  private give(id: string, n: number) {
    if (!n) return;
    this.ctx.addScore(id, n);
    this.gained.set(id, (this.gained.get(id) ?? 0) + n);
  }

  private judge() {
    this.clearRound();
    const b = this.beasts[this.shown];
    const votes = [0, 0, 0];
    for (const i of this.votes.values()) votes[i]++;
    const top = Math.max(...votes);
    // Порівну голосів — відпадає те, що гірше пришито
    const [neck, belt] = b.view!.seams;
    const hold = [neck, (neck + belt) / 2, belt];
    const fallen = top ? [0, 1, 2].filter((i) => votes[i] === top).sort((x, y) => hold[x] - hold[y])[0] : null;
    const points: Record<string, number> = {};
    const add = (id: string, n: number) => (points[id] = (points[id] ?? 0) + n);
    b.authors.forEach((id, part) => {
      if (b.auto[part]) return;
      const s = this.stats.get(id)!;
      if (part) {
        const seam = b.view!.seams[part - 1];
        s.seams.push(seam);
        add(id, Math.round((GOLEM.seam * seam) / 1000) * 10);
      }
      if (part === fallen) s.lost++;
      else s.kept++;
      add(id, part === fallen ? -GOLEM.lost : GOLEM.kept);
    });
    for (const [id, i] of this.votes) {
      if (i !== fallen) continue;
      add(id, GOLEM.judge);
      this.stats.get(id)!.judge++;
    }
    this.verdict = { votes, fallen, authors: b.authors, auto: b.auto, points };
    // Рахунок міняється, коли частина відпала на ТВ, а не раніше
    this.ctx.schedule((GOLEM_VERDICT.fall + 500) / speed, () => {
      for (const [id, n] of Object.entries(points)) this.give(id, n);
    });
    this.enter("verdict", GOLEM_TIMING.verdict, () => this.nextBeast());
  }

  // ---------- Парад ----------

  private startParade() {
    this.votes = new Map();
    this.crown = null;
    this.enter("parade", GOLEM_TIMING.parade, () => this.endParade());
    this.bots(GOLEM_TIMING.parade, (id) => {
      const can = this.beasts.map((_, i) => i).filter((i) => i !== this.mineOf(id));
      this.vote(id, can[Math.floor(this.r() * can.length)]);
    });
  }

  private endParade() {
    this.clearRound();
    const votes = this.beasts.map(() => 0);
    for (const i of this.votes.values()) votes[i]++;
    const sewn = (i: number) => this.beasts[i].view!.seams[0] + this.beasts[i].view!.seams[1];
    const best = votes.map((_, i) => i).sort((a, b) => votes[b] - votes[a] || sewn(b) - sewn(a))[0];
    const { authors, auto, view } = this.beasts[best];
    this.crown = { id: view!.id, votes, authors };
    this.ctx.schedule(GOLEM_CROWN.show / speed, () =>
      authors.forEach((id, k) => {
        if (auto[k]) return;
        this.stats.get(id)!.crowns++;
        this.give(id, GOLEM.crown);
      }),
    );
    this.enter("crown", GOLEM_TIMING.crown, () => this.nextCycle());
  }

  private finish() {
    this.clearRound();
    const top = (score: (s: Stats) => number, min: number) => {
      let best: [string, number] | null = null;
      for (const [id, s] of this.stats) if (score(s) >= min && (!best || score(s) > best[1])) best = [id, score(s)];
      return best;
    };
    const avg = (s: Stats) => (s.seams.length ? s.seams.reduce((a, b) => a + b, 0) / s.seams.length : -1);
    const add = (hit: [string, number] | null, id: string, emoji: string, title: string, text: (n: number) => string) => hit && this.awards.push({ id, emoji, title, playerId: hit[0], text: text(Math.round(hit[1])) });
    add(top(avg, 40), "seam", "🪡", "Хірургічний шов", (n) => `шви зійшлися на ${n}%`);
    add(top((s) => (s.lost ? -1 : s.kept), 2), "kept", "🧱", "Прибито цвяхами", (n) => `не відпало жодної частини з ${n}`);
    add(top((s) => s.lost, 1), "lost", "🍂", "Листопад", (n) => `відпало частин: ${n}`);
    add(top((s) => s.judge, 2), "judge", "🔨", "Голос народу", (n) => `влучних вироків: ${n}`);
    add(top((s) => s.crowns, 1), "crown", "👑", "Постачання королів", (n) => `корон на параді: ${n}`);
    this.enter("final", null);
  }

  // ---------- Дії ----------

  onAction(id: string, raw: unknown) {
    if (!raw || typeof raw !== "object") return;
    const a = raw as { t?: unknown; drawing?: unknown; i?: unknown };
    if (a.t === "vote") return this.vote(id, a.i as number);
    if ((a.t !== "draft" && a.t !== "submit") || this.phase !== "draw" || this.submitted.has(id) || this.beastOf(id) < 0) return;
    const d = sanitizeDrawing(a.drawing);
    if (a.t === "draft") this.drafts.set(id, d);
    else if (hasInk(d)) this.submit(id, d);
  }

  onConnectionChange() {
    if (this.phase !== "draw") return;
    const here = this.ctx.players().filter((p) => p.connected && this.ids.includes(p.id));
    if (here.length && here.every((p) => this.submitted.has(p.id)) && this.timer && this.timer.endsAt - this.ctx.now() > GOLEM_TIMING.allDone) this.enter("draw", GOLEM_TIMING.allDone, () => this.endStep());
  }

  /** Западліст топчеться лапами по аркушу */
  albatross(): AlbPlan | null {
    if (this.phase !== "draw" || this.challenge || !albHasTime(this.ctx, this.timer, 8000)) return null;
    const v = albVictim(this.ctx, (id) => this.beastOf(id) >= 0 && !this.submitted.has(id));
    if (!v) return null;
    return { kind: "peck", phone: v.id, el: "draw", fx: "scribble", at: [0.3 + this.r() * 0.4, 0.35 + this.r() * 0.3], pecks: 2, say: `${v.name}, Западліст пройшовся по твоєму аркушу. Тепер у потвори є лапи. Зайві.` };
  }

  // ---------- Службове ----------

  private enter(phase: GolemPhase, ms: number | null, then?: () => void, grace = 0) {
    this.cancelTimer?.();
    this.cancelTimer = null;
    this.phase = phase;
    this.timer = ms === null ? null : { endsAt: this.ctx.now() + ms, duration: ms };
    if (ms !== null && then) this.cancelTimer = this.ctx.schedule(ms + grace, then);
    // Приватне — першим: телефон не має малювати на аркуші минулого кроку
    for (const id of this.members) this.sendPrivate(id);
    this.publish();
  }

  private publish() {
    const show = this.phase === "sew" || this.phase === "vote" || this.phase === "verdict";
    const b = show ? this.beasts[this.shown] : null;
    this.ctx.setPublic({
      phase: this.phase,
      mode: this.mode,
      serverNow: this.ctx.now(),
      timer: this.timer,
      cycle: this.cycle,
      cycles: this.cycles,
      step: Math.max(0, Math.min(2, this.step)),
      challenge: this.phase === "draw" ? (this.challenge?.id ?? null) : null,
      done: this.phase === "draw" ? [...this.submitted.keys()] : [...this.votes.keys()],
      beast: b?.view ? { ...b.view, n: this.shown + 1, of: this.beasts.length } : null,
      verdict: this.phase === "verdict" ? this.verdict : null,
      parade: this.phase === "parade" || this.phase === "crown" ? this.beasts.map((x) => x.view!) : [],
      crown: this.phase === "crown" ? this.crown : null,
      gained: Object.fromEntries(this.gained),
      awards: this.awards,
    });
  }

  private sendPrivate(id: string) {
    const i = this.phase === "draw" ? this.beastOf(id) : -1;
    const b = i >= 0 ? this.beasts[i] : null;
    this.ctx.setPrivate(id, {
      key: `${this.cycle}-${this.phase === "draw" ? this.step : `${this.phase}-${this.shown}`}`,
      task: b && !this.submitted.has(id) ? { part: this.step, order: b.orders[this.step], strip: this.step ? golemStrip(b.drawings[this.step - 1]) : [], challenge: this.challenge } : null,
      submitted: this.submitted.has(id),
      vote: this.votes.get(id) ?? null,
      mine: this.mineOf(id),
    });
  }
}

export const golemGame: GameDefinition = { info: getGame("golem")!, create: (ctx) => new GolemGame(ctx) };
