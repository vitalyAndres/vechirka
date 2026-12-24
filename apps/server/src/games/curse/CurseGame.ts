import {
  CURSE_MANNERS,
  CURSE_NPC,
  CURSE_POINTS,
  CURSE_THEMES,
  curseProblem,
  curseText,
  getGame,
  type AlbPlan,
  type CurseAction,
  type CurseAward,
  type CurseCard,
  type CurseDuel,
  type CurseFall,
  type CurseFighter,
  type CurseFx,
  type CurseManner,
  type CursePhase,
  type CursePrivate,
  type CursePublic,
  type CurseTheme,
} from "@vechirka/shared";
import type { GameContext, GameDefinition, GameInstance } from "../types.ts";
import { albHasTime, albVictim } from "../albatross.ts";
import { staleness } from "../seen.ts";
import { shuffle } from "../util.ts";
import { CURSE_CARDS, CURSE_MAGIC, CURSE_SPELLS, autoCurse } from "./content.ts";

/** Тривалості фаз, мс */
export const CURSE_TIMING = {
  intro: 12_000,
  roundIntro: 6000,
  poison: 18_000,
  write: 70_000,
  vote: 18_000,
  fall: 7000,
  grace: 700,
  /** Виголошення: вихід до бар'єра, ~85 мс на літеру, пауза між прокляттями */
  lead: 3200,
  char: 85,
  gap: 1600,
  tail: 1200,
};
const speed = Number(process.env.GAME_SPEED) || 1;
if (speed !== 1) for (const k of Object.keys(CURSE_TIMING) as (keyof typeof CURSE_TIMING)[]) CURSE_TIMING[k] /= speed;

/** У яких раундах підкидають слово; останній раунд подвійний, якщо їх більше одного */
export const CURSE_MODES: Record<string, boolean[]> = { three: [false, true, true], quick: [true], magic: [false, true, true] };

/** Для перевірок: CURSE_FX=toad,ice — у роздачі лише ці заклинання */
const ONLY_FX = process.env.CURSE_FX?.split(",");
const SPELLS = CURSE_SPELLS.filter((c) => !ONLY_FX || ONLY_FX.includes(c.fx!));

const THEMES = Object.keys(CURSE_THEMES) as CurseTheme[];
const MANNERS = Object.keys(CURSE_MANNERS) as CurseManner[];
/** Скільки карток кожного виду в руці */
const HAND = { adj: 4, noun: 4, tail: 2, wish: 3 } as const;
/** У магічній ще й три заклинання, тож слів трохи менше */
const MAGIC_HAND = { adj: 3, noun: 3, tail: 2, wish: 3 } as const;
const MAGIC_SPELLS = 3;
type Word = keyof typeof HAND;

interface Seat {
  rival: string;
  weak: CurseTheme;
  hand: CurseCard[];
  /** Перше натискання й далі — порядок слів */
  picked: string[];
  manner: CurseManner;
  ready: boolean;
  redeal: boolean;
  offer: CurseCard[];
  poisoned: string | null;
  auto: boolean;
  hex: CurseFx | null;
}

interface Stats {
  wins: number;
  votes: number;
  hits: number;
}

export class CurseGame implements GameInstance {
  private phase: CursePhase = "intro";
  private round = 0;
  private timer: { endsAt: number; duration: number } | null = null;
  private cancelTimer: (() => void) | null = null;
  private finishing = false;

  private seats = new Map<string, Seat>();
  private pairs: [string, string][] = [];
  private met = new Set<string>();
  private npcCount = new Map<string, number>();
  private duel = 0;
  private lineAt: number[] = [];
  private votes = new Map<string, string>();
  private fall: CurseFall | null = null;
  private gained: Record<string, number> = {};
  private stats = new Map<string, Stats>();
  private awards: CurseAward[] = [];
  /** «Магічна дуель»: хто з яким наслідком вийде наступної ночі */
  private hexes = new Map<string, CurseFx>();

  constructor(private ctx: GameContext<CursePublic, CursePrivate>) {}

  private get rounds() {
    return CURSE_MODES[this.ctx.mode ?? ""] ?? CURSE_MODES.three;
  }
  private get magic() {
    return this.ctx.mode === "magic";
  }
  private get mult() {
    return this.rounds.length > 1 && this.round === this.rounds.length ? 2 : 1;
  }
  private get withPoison() {
    return !!this.rounds[this.round - 1];
  }

  start() {
    this.enter("intro", CURSE_TIMING.intro, () => this.startRound());
  }

  dispose() {
    this.cancelTimer?.();
    this.cancelTimer = null;
  }

  private enter(phase: CursePhase, duration: number | null, next?: () => void) {
    this.cancelTimer?.();
    this.cancelTimer = null;
    this.finishing = false;
    this.phase = phase;
    this.timer = null;
    if (duration !== null && next) {
      this.timer = { endsAt: this.ctx.now() + duration, duration };
      this.cancelTimer = this.ctx.schedule(duration, next);
    }
    this.publish();
  }

  private pickOne<T>(arr: readonly T[]): T {
    return arr[Math.floor(this.ctx.random() * arr.length)];
  }

  // ---------- Раунд ----------

  private startRound() {
    this.round++;
    this.duel = 0;
    this.fall = null;
    this.gained = {};
    this.votes.clear();
    this.pairs = this.makePairs();
    this.seats.clear();
    // У межах раунду слова в різних руках не повторюються, доки їх вистачає
    const dealt = new Set<string>();
    const weak = new Map<string, CurseTheme>();
    for (const id of this.pairs.flat()) weak.set(id, this.pickOne(THEMES));
    for (const [a, b] of this.pairs)
      for (const [me, rival] of [
        [a, b],
        [b, a],
      ]) {
        const target = weak.get(rival)!;
        this.seats.set(me, {
          rival,
          weak: weak.get(me)!,
          hand: this.deal(target, dealt),
          picked: [],
          manner: this.pickOne(MANNERS),
          ready: false,
          redeal: true,
          offer: this.withPoison ? this.draw("noun", 4, dealt) : [],
          poisoned: null,
          auto: false,
          hex: this.hexes.get(me) ?? null,
        });
      }
    this.hexes.clear();
    this.enter("roundIntro", CURSE_TIMING.roundIntro, () => (this.withPoison ? this.enter("poison", CURSE_TIMING.poison, () => this.startWrite()) : this.startWrite()));
  }

  /** Кого проти кого: нові суперники, в останньому раунді сусіди за голосами залу; зайвий б'ється з Тіткою Зоєю */
  private makePairs(): [string, string][] {
    const ids = shuffle(
      this.ctx.players().map((p) => p.id),
      this.ctx.random,
    );
    const score = new Map(this.ctx.players().map((p) => [p.id, this.stats.get(p.id)?.votes ?? 0]));
    const out: [string, string][] = [];
    if (ids.length % 2) {
      const least = Math.min(...ids.map((id) => this.npcCount.get(id) ?? 0));
      const odd = ids.find((id) => (this.npcCount.get(id) ?? 0) === least)!;
      ids.splice(ids.indexOf(odd), 1);
      this.npcCount.set(odd, least + 1);
      out.push([odd, CURSE_NPC]);
    }
    if (this.round > 1 && this.round === this.rounds.length) ids.sort((a, b) => score.get(b)! - score.get(a)!);
    while (ids.length) {
      const a = ids.shift()!;
      const k = Math.max(0, ids.findIndex((b) => !this.met.has([a, b].sort().join("|"))));
      const [b] = ids.splice(k, 1);
      this.met.add([a, b].sort().join("|"));
      out.push([a, b]);
    }
    // Лідери б'ються останніми
    return out.reverse();
  }

  private draw(kind: Word, n: number, dealt: Set<string>, theme?: CurseTheme): CurseCard[] {
    const all = this.magic ? [...CURSE_CARDS[kind], ...CURSE_MAGIC[kind]] : CURSE_CARDS[kind];
    return this.take(
      all.filter((c) => !theme || c.theme === theme),
      n,
      dealt,
    );
  }

  private take(pool: CurseCard[], n: number, dealt: Set<string>): CurseCard[] {
    const free = pool.filter((c) => !dealt.has(c.id));
    const old = staleness(this.ctx.usedContent, pool);
    const got = shuffle(free.length >= n ? free : pool, this.ctx.random)
      .sort((a, b) => old(a) - old(b))
      .slice(0, n);
    for (const c of got) {
      dealt.add(c.id);
      this.ctx.usedContent.add(c.id);
    }
    return got;
  }

  /** Рука: щонайменше дві картки б'ють у слабке місце суперника */
  private deal(target: CurseTheme, dealt: Set<string>): CurseCard[] {
    const sure = shuffle(["adj", "noun", "wish"] as const, this.ctx.random).slice(0, 2);
    const size = this.magic ? MAGIC_HAND : HAND;
    const words = (Object.keys(size) as Word[]).flatMap((kind) => {
      const first = sure.includes(kind as "adj") ? this.draw(kind, 1, dealt, target) : [];
      if (this.magic) first.push(...this.take(CURSE_MAGIC[kind], 1, dealt));
      return shuffle([...first, ...this.draw(kind, size[kind] - first.length, dealt)], this.ctx.random);
    });
    return this.magic ? [...this.dealSpells(dealt), ...words] : words;
  }

  /** Три заклинання з різними наслідками */
  private dealSpells(dealt: Set<string>): CurseCard[] {
    const out: CurseCard[] = [];
    while (out.length < MAGIC_SPELLS) {
      const other = SPELLS.filter((c) => !out.some((x) => x.fx === c.fx));
      const [c] = this.take(other.length ? other : SPELLS.filter((x) => !out.includes(x)), 1, dealt);
      out.push(c);
    }
    return out;
  }

  private startWrite() {
    if (this.withPoison)
      for (const [id, s] of this.seats) {
        // Хто не встиг обрати, тому гра підкидає сама
        const gift = s.offer.find((c) => c.id === s.poisoned) ?? this.pickOne(s.offer);
        s.poisoned = gift.id;
        const rival = this.seats.get(s.rival);
        if (rival && id !== s.rival) rival.hand = [{ ...gift, id: `p-${gift.id}`, poison: true }, ...rival.hand.filter((c) => c.text !== gift.text)];
      }
    this.enter("write", CURSE_TIMING.write, () => this.endWrite());
  }

  private endWrite() {
    for (const s of this.seats.values()) {
      if (s.ready) continue;
      s.picked = autoCurse(s.hand, this.ctx.random, this.seats.get(s.rival)?.weak).map((c) => c.id);
      s.auto = true;
    }
    this.duel = 0;
    this.startFight();
  }

  private cardsOf(id: string): CurseCard[] {
    const s = this.seats.get(id)!;
    return s.picked.map((x) => s.hand.find((c) => c.id === x)!);
  }

  private textOf(id: string) {
    return curseText(this.cardsOf(id), this.seats.get(id)!.hex);
  }

  private spellOf(id: string): CurseFighter["spell"] {
    const c = this.cardsOf(id).find((x) => x.kind === "spell");
    return c ? { word: c.text, fx: c.fx! } : null;
  }

  private hitsOf(id: string) {
    const weak = this.seats.get(this.seats.get(id)!.rival)!.weak;
    return this.cardsOf(id).filter((c) => c.theme === weak).length;
  }

  // ---------- Дуель ----------

  private startFight() {
    this.votes.clear();
    this.fall = null;
    this.gained = {};
    const [a, b] = this.pairs[this.duel];
    const long = (id: string) => this.textOf(id).length * (CURSE_TIMING.char / CURSE_MANNERS[this.seats.get(id)!.manner].rate);
    const first = CURSE_TIMING.lead;
    const second = first + long(a) + CURSE_TIMING.gap;
    this.lineAt = [Math.round(first), Math.round(second)];
    this.enter("fight", Math.round(second + long(b) + CURSE_TIMING.tail), () => this.enter("vote", CURSE_TIMING.vote, () => this.endVote()));
  }

  private endVote() {
    const [a, b] = this.pairs[this.duel];
    const votes = [...this.votes].map(([by, on]) => ({ by, on }));
    const n = (id: string) => votes.filter((v) => v.on === id).length;
    const by = Math.sign(n(a) - n(b)) || Math.sign(this.hitsOf(a) - this.hitsOf(b));
    const down = by > 0 ? [b] : by < 0 ? [a] : [a, b];
    this.fall = { votes, down, byWeak: n(a) === n(b) && down.length === 1 };
    for (const [id, by] of [
      [a, b],
      [b, a],
    ]) {
      const spell = this.spellOf(by);
      if (spell && down.includes(id)) this.hexes.set(id, spell.fx);
    }
    for (const id of [a, b]) {
      if (id === CURSE_NPC) continue;
      const hits = Math.min(3, this.hitsOf(id));
      const won = down.length === 1 && down[0] !== id;
      // За слова, які дібрала гра, болюче місце не рахуємо
      const weak = this.seats.get(id)!.auto ? 0 : hits;
      const pts = (n(id) * CURSE_POINTS.vote + weak * CURSE_POINTS.weak + (won ? CURSE_POINTS.win : down.length === 2 ? CURSE_POINTS.draw : 0)) * this.mult;
      this.gained[id] = pts;
      if (pts) this.ctx.addScore(id, pts);
      const st = this.statsOf(id);
      st.votes += n(id);
      st.wins += won ? 1 : 0;
      st.hits += weak;
    }
    this.enter("fall", CURSE_TIMING.fall, () => this.next());
  }

  private next() {
    this.duel++;
    if (this.duel < this.pairs.length) return this.startFight();
    if (this.round < this.rounds.length) return this.startRound();
    this.finish();
  }

  private statsOf(id: string) {
    let s = this.stats.get(id);
    if (!s) this.stats.set(id, (s = { wins: 0, votes: 0, hits: 0 }));
    return s;
  }

  private finish() {
    const add = (id: string, emoji: string, title: string, key: keyof Stats, text: (n: number) => string) => {
      const best = this.ctx
        .players()
        .map((p) => ({ id: p.id, n: this.stats.get(p.id)?.[key] ?? 0 }))
        .sort((x, y) => y.n - x.n)[0];
      if (best?.n) this.awards.push({ id, emoji, title, playerId: best.id, text: text(best.n) });
    };
    this.awards = [];
    add("wins", "🎩", "Гроза світанку", "wins", (n) => `суперників покладено: ${n}`);
    add("votes", "📣", "Золотий рупор", "votes", (n) => `голосів залу: ${n}`);
    add("hits", "🎯", "По болючому", "hits", (n) => `слів у слабке місце: ${n}`);
    this.enter("final", null);
  }

  // ---------- Дії ----------

  onAction(id: string, raw: unknown) {
    const a = raw as CurseAction;
    if (!a || typeof a !== "object" || !this.ctx.players().some((p) => p.id === id)) return;
    const s = this.seats.get(id);
    if (a.t === "vote" && this.phase === "vote") {
      if (!this.voters().includes(id) || !this.pairs[this.duel].includes(a.on)) return;
      this.votes.set(id, a.on);
    } else if (!s) return;
    else if (a.t === "poison" && this.phase === "poison" && s.offer.some((c) => c.id === a.id)) s.poisoned = a.id;
    else if (a.t === "ready" && this.phase === "write" && Array.isArray(a.ids) && MANNERS.includes(a.manner)) {
      const cards = [...new Set(a.ids)].map((x) => s.hand.find((c) => c.id === x));
      if (cards.some((c) => !c)) return;
      if (curseProblem(cards as CurseCard[], this.magic) || s.hand.some((c) => c.poison && !cards.includes(c))) return;
      s.picked = (cards as CurseCard[]).map((c) => c.id);
      s.manner = a.manner;
      s.ready = true;
    } else if (a.t === "edit" && this.phase === "write") {
      s.ready = false;
      // Передумав у паузу перед кінцем — чекаємо далі
      if (this.finishing) this.resumeWrite();
    } else if (a.t === "redeal" && this.phase === "write" && s.redeal && !s.ready) {
      s.redeal = false;
      const dealt = new Set([...this.seats.values()].flatMap((x) => x.hand.map((c) => c.id)));
      s.hand = [...s.hand.filter((c) => c.poison), ...this.deal(this.seats.get(s.rival)!.weak, dealt)];
    } else return;
    this.publish();
    this.checkDone();
  }

  private resumeWrite() {
    this.finishing = false;
    this.cancelTimer?.();
    this.cancelTimer = this.ctx.schedule(Math.max(0, this.timer!.endsAt - this.ctx.now()), () => this.endWrite());
  }

  onConnectionChange() {
    this.publish();
    this.checkDone();
  }

  /** Ховає слово з руки (кнопка з data-alb="opt-…") */
  albatross(): AlbPlan | null {
    if (this.phase !== "write" || !albHasTime(this.ctx, this.timer, 14_000)) return null;
    const v = albVictim(this.ctx, (id) => this.seats.get(id)?.ready === false);
    if (!v) return null;
    const hand = this.seats.get(v.id)!.hand;
    const i = this.pickOne(hand.map((_, k) => k).filter((k) => !hand[k].poison));
    return { kind: "grab", phone: v.id, el: `opt-${i}`, fx: "hide", loot: hand[i].text, say: `Западліст цупить добірну лайку! ${v.name}, доведеться трохи почекати.` };
  }

  laughable() {
    if (this.phase !== "fight" || !this.timer) return null;
    const elapsed = this.ctx.now() - (this.timer.endsAt - this.timer.duration);
    const i = this.lineAt.filter((t) => elapsed >= t).length - 1;
    const id = this.pairs[this.duel][i];
    return id && id !== CURSE_NPC ? { key: `curse-${this.round}-${this.duel}-${i}`, authors: [id] } : null;
  }

  private voters() {
    return this.ctx
      .players()
      .map((p) => p.id)
      .filter((id) => !this.pairs[this.duel]?.includes(id));
  }

  private progress(): { actors: string[]; done: string[] } {
    const by = (actors: string[], has: (id: string) => boolean) => ({ actors, done: actors.filter(has) });
    const ids = this.ctx
      .players()
      .map((p) => p.id)
      .filter((id) => this.seats.has(id));
    if (this.phase === "poison") return by(ids, (id) => !!this.seats.get(id)!.poisoned);
    if (this.phase === "write") return by(ids, (id) => this.seats.get(id)!.ready);
    if (this.phase === "vote") return by(this.voters(), (id) => this.votes.has(id));
    return { actors: [], done: [] };
  }

  private checkDone() {
    if (this.finishing) return;
    const next: Partial<Record<CursePhase, () => void>> = { poison: () => this.startWrite(), write: () => this.endWrite(), vote: () => this.endVote() };
    const go = next[this.phase];
    if (!go) return;
    const { actors, done } = this.progress();
    const on = new Set(
      this.ctx
        .players()
        .filter((p) => p.connected)
        .map((p) => p.id),
    );
    const active = actors.filter((id) => on.has(id));
    if (!active.length || !active.every((id) => done.includes(id))) return;
    this.finishing = true;
    this.cancelTimer?.();
    this.cancelTimer = this.ctx.schedule(Math.min(CURSE_TIMING.grace, Math.max(0, this.timer!.endsAt - this.ctx.now())), go);
  }

  // ---------- Стан ----------

  private fighter(id: string, open: boolean): CurseFighter {
    const s = this.seats.get(id)!;
    return { id, weak: s.weak, text: open ? this.textOf(id) : null, manner: s.manner, hits: open ? this.hitsOf(id) : 0, auto: open && s.auto && id !== CURSE_NPC, spell: open ? this.spellOf(id) : null, hex: s.hex };
  }

  private publish() {
    const { actors, done } = this.progress();
    const stage = ["fight", "vote", "fall"].includes(this.phase);
    const duels: CurseDuel[] = this.phase === "final" || !this.seats.size ? [] : this.pairs.map(([a, b], i) => ({ a: this.fighter(a, stage && i === this.duel), b: this.fighter(b, stage && i === this.duel) }));
    this.ctx.setPublic({
      phase: this.phase,
      magic: this.magic,
      round: this.round,
      totalRounds: this.rounds.length,
      multiplier: this.mult,
      poison: this.withPoison,
      timer: this.timer,
      serverNow: this.ctx.now(),
      duels,
      duel: this.duel,
      lineAt: this.phase === "fight" ? this.lineAt : [],
      fall: this.phase === "fall" ? this.fall : null,
      actors,
      done,
      gained: this.phase === "fall" ? this.gained : {},
      awards: this.awards,
    });
    for (const { id } of this.ctx.players()) {
      const s = this.seats.get(id);
      this.ctx.setPrivate(id, {
        rival: s?.rival ?? null,
        weak: s ? this.seats.get(s.rival)!.weak : null,
        hand: this.phase === "write" ? (s?.hand ?? []) : [],
        picked: s?.picked ?? [],
        manner: s?.manner ?? "market",
        ready: s?.ready ?? false,
        redeal: s?.redeal ?? false,
        poison: this.phase === "poison" ? (s?.offer ?? []) : [],
        poisoned: s?.poisoned ?? null,
        hex: s?.hex ?? null,
        vote: this.votes.get(id) ?? null,
      });
    }
  }
}

export const curseGame: GameDefinition = {
  info: getGame("curse")!,
  create: (ctx) => new CurseGame(ctx),
};
