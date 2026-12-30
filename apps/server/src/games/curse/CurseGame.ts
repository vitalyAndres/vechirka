import {
  CURSE_FX,
  CURSE_LETTERS,
  CURSE_MANNERS,
  CURSE_MAX,
  CURSE_NPC,
  CURSE_POINTS,
  CURSE_RUNES,
  curseBombProblem,
  curseHexed,
  curseHurts,
  curseProblem,
  curseSpell,
  curseText,
  getGame,
  type AlbPlan,
  type CurseAction,
  type CurseAward,
  type CurseBombLine,
  type CurseDraft,
  type CurseDuel,
  type CurseFall,
  type CurseFighter,
  type CurseFx,
  type CurseKind,
  type CurseManner,
  type CursePhase,
  type CursePrivate,
  type CursePublic,
  type CurseRuneId,
} from "@vechirka/shared";
import type { GameContext, GameDefinition, GameInstance } from "../types.ts";
import { albWordSteal } from "../albatross.ts";
import { staleness } from "../seen.ts";
import { shuffle } from "../util.ts";
import { BARKS, CURSE_SPELLS, DIRT, POISON, SNAPS, ZOYA_DIRT, addWord, autoCurse, sparkWho, sparkWish } from "./content.ts";

/** Тривалості фаз, мс */
export const CURSE_TIMING = {
  intro: 12_000,
  dirt: 55_000,
  roundIntro: 6000,
  poison: 25_000,
  write: 80_000,
  snap: 28_000,
  clash: 16_000,
  /** Щоб роздивитись, чий промінь дужчий */
  clashEnd: 2200,
  vote: 15_000,
  fall: 7500,
  grace: 700,
  /** Виголошення: вихід до бар'єра, ~85 мс на літеру, пауза між прокляттями */
  lead: 3200,
  char: 85,
  gap: 1600,
  tail: 1200,
  /** Гніт: від і до */
  fuseMin: 34_000,
  fuseMax: 56_000,
  /** Скільки з'їдає гас і зміна літери */
  gas: 5000,
  letter: 3000,
  /** Щойно впійманий динаміт не вибухає в руках одразу */
  mercy: 3000,
  /** Тітка Зоя думає над лайкою стільки */
  zoyaMin: 3500,
  zoyaMax: 9000,
};
const speed = Number(process.env.GAME_SPEED) || 1;
if (speed !== 1) for (const k of Object.keys(CURSE_TIMING) as (keyof typeof CURSE_TIMING)[]) CURSE_TIMING[k] /= speed;

/** Раунди за режимом; останній подвійний, якщо їх більше одного */
export const CURSE_MODES: Record<string, CurseKind[]> = {
  three: ["write", "poison", "bomb"],
  quick: ["poison", "bomb"],
  bomb: ["bomb", "bomb", "bomb"],
  magic: ["write", "poison", "bomb"],
};

/** Для перевірок: CURSE_FX=toad,ice — палички вміють лише це */
const ONLY_FX = process.env.CURSE_FX?.split(",");
const FXS = (Object.keys(CURSE_FX) as CurseFx[]).filter((f) => !ONLY_FX || ONLY_FX.includes(f));
const MANNERS = Object.keys(CURSE_MANNERS) as CurseManner[];
const RUNES = Object.keys(CURSE_RUNES) as CurseRuneId[];
/** Наскільки посуває промінь ідеальна руна, тицяння із зали й скільки зала може додати загалом */
const PUSH = { rune: 0.17, cheer: 0.012, hall: 0.2 };
const EMPTY: CurseDraft = { who: "", wish: "", spell: "" };

interface Dirt {
  id: number;
  by: string;
  about: string;
  q: string;
  text: string;
}

interface Seat {
  rival: string;
  /** Компромат на цю людину цього раунду */
  dirt: Dirt | { q: string; text: string; by: null } | null;
  draft: CurseDraft;
  manner: CurseManner;
  ready: boolean;
  auto: boolean;
  sparks: CursePrivate["sparks"];
  /** Що підкинуто мені й що підкидаю я */
  mustHave: string | null;
  gift: string | null;
  hex: CurseFx | null;
  fx: CurseFx | null;
}

interface Bomb {
  holder: string;
  letter: string;
  lines: CurseBombLine[];
  gas: string[];
  startAt: number;
  boomAt: number;
  since: number;
  /** На якій частці гніту він шипить гучніше */
  stages: [number, number];
  mercy: number;
}

interface Clash {
  beam: number;
  runes: [number, number];
  winner: string | null;
  cheers: Map<string, number>;
}

interface Stats {
  wins: number;
  votes: number;
  hurts: number;
  hits: number;
  hats: number;
  whispers: number;
}

const clean = (raw: unknown, max: number) => (typeof raw === "string" ? raw.replace(/\s+/g, " ").trimStart().slice(0, max) : "");
/** Щоб «Мій кіт.» і «мій кіт» збіглися */
const plain = (s: string) => s.toLocaleLowerCase("uk").replace(/[^а-щьюяґєії0-9 ]/gu, "").trim();

export class CurseGame implements GameInstance {
  private phase: CursePhase = "intro";
  private round = 0;
  private timer: { endsAt: number; duration: number } | null = null;
  private cancelTimer: (() => void) | null = null;
  private cancelZoya: (() => void) | null = null;
  private finishing = false;

  private dirts: Dirt[] = [];
  private dirtDone = new Set<string>();

  private seats = new Map<string, Seat>();
  private pairs: [string, string][] = [];
  private met = new Set<string>();
  private npcCount = new Map<string, number>();
  private duel = 0;
  private lineAt: number[] = [];

  // Одна дуель
  private hatOff = new Set<string>();
  private gusts = 0;
  private gustAt = 0;
  private snaps = new Map<string, { text: string; at: number | null }>();
  private whispers: { id: number; by: string; on: string; text: string }[] = [];
  private clash: Clash | null = null;
  private runes: CurseRuneId[] = [];
  private bomb: Bomb | null = null;
  private bombErrors = new Map<string, string>();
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
  private get kind(): CurseKind {
    return this.rounds[Math.max(0, this.round - 1)];
  }
  private get magic() {
    return this.ctx.mode === "magic";
  }
  private get mult() {
    return this.rounds.length > 1 && this.round === this.rounds.length ? 2 : 1;
  }

  start() {
    this.enter("intro", CURSE_TIMING.intro, () => (this.rounds.every((k) => k === "bomb") ? this.startRound() : this.startDirt()));
  }

  dispose() {
    this.cancelTimer?.();
    this.cancelTimer = null;
    this.cancelZoya?.();
    this.cancelZoya = null;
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

  /** Те, що давно не траплялось */
  private take(pool: readonly string[], n: number, key: string): string[] {
    const list = pool.map((text) => ({ id: `${key}-${text}`, text }));
    const old = staleness(this.ctx.usedContent, list);
    const got = shuffle(list, this.ctx.random)
      .sort((a, b) => old(a) - old(b))
      .slice(0, n);
    for (const c of got) this.ctx.usedContent.add(c.id);
    return got.map((c) => c.text);
  }

  // ---------- Компромат ----------

  /** Кожен пише про двох інших, і про кожного пишуть двоє різних */
  private startDirt() {
    const ids = shuffle(
      this.ctx.players().map((p) => p.id),
      this.ctx.random,
    );
    const qs = this.take(
      DIRT.map((d) => d.q),
      ids.length * 2,
      "q",
    );
    this.dirts = [1, 2].flatMap((step, k) => ids.map((by, i) => ({ id: k * ids.length + i, by, about: ids[(i + step) % ids.length], q: qs[(k * ids.length + i) % qs.length], text: "" })));
    this.enter("dirt", CURSE_TIMING.dirt, () => this.startRound());
  }

  private dirtOf(id: string): Seat["dirt"] {
    if (this.kind === "bomb") return null;
    if (id === CURSE_NPC) return { ...ZOYA_DIRT[(this.round - 1) % ZOYA_DIRT.length], by: null };
    const list = this.dirts.filter((d) => d.about === id);
    const d = list[(this.round - 1) % Math.max(1, list.length)];
    if (!d) return null;
    if (d.text.trim().length >= 3) return d;
    return { q: d.q, text: this.pickOne(DIRT.find((x) => x.q === d.q)!.bots), by: null };
  }

  // ---------- Раунд ----------

  private startRound() {
    this.round++;
    this.duel = 0;
    this.gained = {};
    this.resetDuel();
    this.pairs = this.makePairs();
    this.seats.clear();
    const fxs = shuffle(FXS, this.ctx.random);
    let k = 0;
    for (const [a, b] of this.pairs)
      for (const [me, rival] of [
        [a, b],
        [b, a],
      ]) {
        const fx = this.magic && this.kind !== "bomb" ? fxs[k++ % fxs.length] : null;
        this.seats.set(me, {
          rival,
          dirt: this.dirtOf(me),
          draft: { ...EMPTY },
          manner: this.pickOne(MANNERS),
          ready: false,
          auto: false,
          sparks: {
            who: [0, 1, 2, 3].map(() => sparkWho(this.ctx.random, this.magic)),
            wish: [...new Set([0, 1, 2, 3].map(() => sparkWish(this.ctx.random, this.magic)))],
            spell: fx ? this.take(CURSE_SPELLS[fx], 3, "s") : [],
          },
          mustHave: null,
          gift: null,
          hex: this.hexes.get(me) ?? null,
          fx,
        });
      }
    this.hexes.clear();
    const next = { write: () => this.startWrite(), poison: () => this.enter("poison", CURSE_TIMING.poison, () => this.startWrite()), bomb: () => this.startBomb() }[this.kind];
    this.enter("roundIntro", CURSE_TIMING.roundIntro, next);
  }

  /** Кого проти кого: нові суперники, в останньому раунді сусіди за балами; зайвий б'ється з Тіткою Зоєю */
  private makePairs(): [string, string][] {
    const ids = shuffle(
      this.ctx.players().map((p) => p.id),
      this.ctx.random,
    );
    const out: [string, string][] = [];
    if (ids.length % 2) {
      const least = Math.min(...ids.map((id) => this.npcCount.get(id) ?? 0));
      const odd = ids.find((id) => (this.npcCount.get(id) ?? 0) === least)!;
      ids.splice(ids.indexOf(odd), 1);
      this.npcCount.set(odd, least + 1);
      out.push([odd, CURSE_NPC]);
    }
    const score = (id: string) => (this.stats.get(id)?.wins ?? 0) * 3 + (this.stats.get(id)?.votes ?? 0);
    if (this.round > 1 && this.round === this.rounds.length) ids.sort((a, b) => score(b) - score(a));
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

  private startWrite() {
    if (this.kind === "poison")
      for (const s of this.seats.values()) {
        s.gift ??= this.take(POISON, 1, "p")[0];
        const rival = this.seats.get(s.rival);
        if (rival) rival.mustHave = s.gift;
      }
    this.enter("write", CURSE_TIMING.write, () => this.endWrite());
  }

  private endWrite() {
    for (const [id, s] of this.seats) {
      if (s.ready) continue;
      // Недописане теж годиться: забуте слово гра причепить сама
      const mine = { ...s.draft, who: curseProblem(s.draft, { mustHave: s.mustHave }) && !curseProblem(s.draft) ? addWord(s.draft.who, s.mustHave) : s.draft.who, spell: s.draft.spell || s.sparks.spell[0] || "" };
      if (id !== CURSE_NPC && !curseProblem(mine, { magic: this.magic, mustHave: s.mustHave })) s.draft = mine;
      else {
        s.draft = autoCurse(this.ctx.random, s);
        s.auto = true;
      }
    }
    this.duel = 0;
    this.startFight();
  }

  private textOf(id: string) {
    const s = this.seats.get(id)!;
    return curseText(s.draft, s.hex);
  }

  /** Чи влучило в болюче: наслідки (ква) не рахуємо */
  private hurts(id: string) {
    const s = this.seats.get(id)!;
    const dirt = this.seats.get(s.rival)!.dirt;
    return !s.auto && !!dirt && curseHurts(`${s.draft.who} ${s.draft.wish}`, dirt.text);
  }

  private isOwn(id: string) {
    const s = this.seats.get(id)!;
    if (s.auto) return false;
    const text = plain(`${s.draft.who} ${s.draft.wish}`);
    return ![...s.sparks.who, ...s.sparks.wish].some((x) => text.includes(plain(x)));
  }

  // ---------- Дуель ----------

  private resetDuel() {
    this.votes.clear();
    this.hatOff.clear();
    this.snaps.clear();
    this.whispers = [];
    this.gusts = 0;
    this.clash = null;
    this.bomb = null;
    this.bombErrors.clear();
    this.fall = null;
  }

  private get couple() {
    return this.pairs[this.duel];
  }

  /** Розклад читання двох реплік: коли починається кожна і коли кінець */
  private readPlan(lead: number, texts: [string, string]) {
    const [a, b] = this.couple;
    const long = (id: string, text: string) => text.length * (CURSE_TIMING.char / CURSE_MANNERS[this.seats.get(id)!.manner].rate);
    const second = lead + long(a, texts[0]) + CURSE_TIMING.gap;
    this.lineAt = [Math.round(lead), Math.round(second)];
    return Math.round(second + long(b, texts[1]) + CURSE_TIMING.tail);
  }

  private startFight() {
    this.resetDuel();
    this.gained = {};
    const [a, b] = this.couple;
    this.enter("fight", this.readPlan(CURSE_TIMING.lead, [this.textOf(a), this.textOf(b)]), () => (this.magic ? this.startClash() : this.startSnap()));
  }

  private startSnap() {
    for (const id of this.couple) this.snaps.set(id, { text: "", at: null });
    this.enter("snap", CURSE_TIMING.snap, () => this.endSnap());
    if (this.couple.includes(CURSE_NPC))
      this.cancelZoya = this.ctx.schedule(CURSE_TIMING.snap * (0.3 + this.ctx.random() * 0.4), () => {
        if (this.phase !== "snap") return;
        this.snaps.set(CURSE_NPC, { text: this.take(SNAPS, 1, "r")[0], at: this.ctx.now() });
        this.publish();
        this.checkDone();
      });
  }

  private endSnap() {
    // Недописане теж летить, але швидшим язиком не вважається
    for (const s of this.snaps.values()) if (s.at === null && plain(s.text).length < 3) s.text = "";
    const [a, b] = this.couple.map((id) => this.snaps.get(id)!.text.trim());
    if (!a && !b) return this.startVote();
    this.enter("echo", this.readPlan(CURSE_TIMING.gap / 2, [a || "…", b || "…"]), () => this.startVote());
  }

  // ---------- Сутичка променів ----------

  private startClash() {
    this.runes = [];
    for (let k = 0; k < 6; k++) this.runes.push(...shuffle(RUNES, this.ctx.random).filter((r, i) => i || r !== this.runes.at(-1)));
    this.clash = { beam: 0, runes: [0, 0], winner: null, cheers: new Map() };
    this.enter("clash", CURSE_TIMING.clash, () => this.endClash());
    const zoya = () => {
      if (this.phase !== "clash" || this.clash?.winner !== null) return;
      this.addRune(CURSE_NPC, 0.55 + this.ctx.random() * 0.4);
      this.cancelZoya = this.ctx.schedule(CURSE_TIMING.clash * (0.12 + this.ctx.random() * 0.1), zoya);
    };
    if (this.couple.includes(CURSE_NPC)) this.cancelZoya = this.ctx.schedule(CURSE_TIMING.clash * 0.17, zoya);
  }

  private addRune(id: string, acc: number) {
    const c = this.clash!;
    const i = this.couple.indexOf(id) as 0 | 1;
    c.runes[i]++;
    this.pushBeam(i, PUSH.rune * acc);
  }

  private pushBeam(side: 0 | 1, by: number) {
    const c = this.clash!;
    c.beam = Math.max(-1, Math.min(1, c.beam + (side ? -by : by)));
    if (Math.abs(c.beam) >= 1) this.endClash();
    else this.publish();
  }

  private endClash() {
    const c = this.clash!;
    c.winner = Math.abs(c.beam) < 0.02 ? "" : this.couple[c.beam > 0 ? 0 : 1];
    this.enter("clash", CURSE_TIMING.clashEnd, () => this.startVote());
  }

  // ---------- Голосування ----------

  private startVote() {
    this.enter("vote", CURSE_TIMING.vote, () => this.endVote());
  }

  /** Голоси порівну: вирішує швидший язик, а в магічній — дужчий промінь. Повертає, хто лежить */
  private tie(): CurseFall["down"] {
    const [a, b] = this.couple;
    if (this.magic) return this.clash?.winner ? [this.clash.winner === a ? b : a] : [a, b];
    const at = (id: string) => this.snaps.get(id)?.at ?? Infinity;
    return at(a) === at(b) ? [a, b] : [at(a) < at(b) ? b : a];
  }

  private endVote() {
    const [a, b] = this.couple;
    const votes = [...this.votes].map(([by, on]) => ({ by, on }));
    const n = (id: string) => votes.filter((v) => v.on === id).length;
    const down = n(a) > n(b) ? [b] : n(a) < n(b) ? [a] : this.tie();
    this.fall = { votes, down, by: n(a) !== n(b) ? "votes" : this.magic ? "clash" : "snap" };
    const add = (id: string, pts: number) => {
      if (id === CURSE_NPC || !pts) return;
      this.gained[id] = (this.gained[id] ?? 0) + pts * this.mult;
    };
    for (const id of [a, b]) {
      const s = this.seats.get(id)!;
      const rival = this.seats.get(s.rival)!;
      const won = down.length === 1 && down[0] !== id;
      if (down.includes(id) && rival.fx) this.hexes.set(id, rival.fx);
      const st = this.statsOf(id);
      const hurt = this.hurts(id);
      const hat = !this.hatOff.has(id);
      add(id, n(id) * CURSE_POINTS.vote + (won ? CURSE_POINTS.win : down.length === 2 ? CURSE_POINTS.draw : 0));
      add(id, (hurt ? CURSE_POINTS.weak : 0) + (this.isOwn(id) ? CURSE_POINTS.own : 0) + (hat ? CURSE_POINTS.hat : 0) + (this.clash?.winner === id ? CURSE_POINTS.clash : 0));
      if (hurt && rival.dirt?.by && rival.dirt.by !== id) add(rival.dirt.by, CURSE_POINTS.weak);
      const said = plain(this.snaps.get(id)?.text ?? "");
      for (const w of this.whispers)
        if (w.on === id && plain(w.text).length > 2 && said.includes(plain(w.text))) {
          add(w.by, CURSE_POINTS.whisper);
          this.statsOf(w.by).whispers++;
        }
      st.votes += n(id);
      st.wins += won ? 1 : 0;
      st.hurts += hurt ? 1 : 0;
      st.hats += hat ? 1 : 0;
    }
    this.pay();
    this.enter("fall", CURSE_TIMING.fall, () => this.next());
  }

  private pay() {
    for (const [id, pts] of Object.entries(this.gained)) if (pts) this.ctx.addScore(id, pts);
  }

  private next() {
    this.duel++;
    if (this.duel < this.pairs.length) return this.kind === "bomb" ? this.startBomb() : this.startFight();
    if (this.round < this.rounds.length) return this.startRound();
    this.finish();
  }

  // ---------- Динаміт ----------

  private startBomb() {
    this.resetDuel();
    this.gained = {};
    const now = this.ctx.now();
    const T = CURSE_TIMING;
    this.bomb = {
      // Тітка Зоя завжди лізе поперед усіх
      holder: this.couple.includes(CURSE_NPC) ? CURSE_NPC : this.pickOne(this.couple),
      letter: this.newLetter([]),
      lines: [],
      gas: [],
      startAt: now,
      boomAt: now + T.fuseMin + this.ctx.random() * (T.fuseMax - T.fuseMin),
      since: now,
      stages: [0.35 + this.ctx.random() * 0.15, 0.7 + this.ctx.random() * 0.15],
      mercy: 3,
    };
    this.enter("bomb", null);
    this.armBomb();
    this.zoyaBarks();
  }

  private newLetter(last: readonly string[]) {
    return this.pickOne(CURSE_LETTERS.filter((l) => !last.slice(-6).includes(l)));
  }

  private get stage(): 0 | 1 | 2 {
    const b = this.bomb!;
    const f = (this.ctx.now() - b.startAt) / (b.boomAt - b.startAt);
    return f >= b.stages[1] ? 2 : f >= b.stages[0] ? 1 : 0;
  }

  /** Чекаємо на найближче: гніт зашипів гучніше або вже все */
  private armBomb() {
    const b = this.bomb!;
    const now = this.ctx.now();
    const at = [...b.stages.map((s) => b.startAt + s * (b.boomAt - b.startAt)).filter((t) => t > now + 1), b.boomAt].sort((x, y) => x - y)[0];
    this.cancelTimer?.();
    this.cancelTimer = this.ctx.schedule(Math.max(0, at - now), () => {
      const t = this.ctx.now();
      if (t < b.boomAt - 1) {
        this.publish();
        return this.armBomb();
      }
      if (b.mercy && t - b.since < CURSE_TIMING.mercy) {
        b.mercy--;
        b.boomAt = b.since + CURSE_TIMING.mercy;
        return this.armBomb();
      }
      this.boom();
    });
  }

  private burn(ms: number) {
    const b = this.bomb!;
    b.boomAt = Math.max(this.ctx.now() + 1500 / speed, b.boomAt - ms);
    this.armBomb();
  }

  private bark(id: string, text: string) {
    const b = this.bomb!;
    b.lines.push({ by: id, text, letter: b.letter, hits: [], bad: false });
    this.bombErrors.delete(id);
    this.passTo(this.seats.get(id)!.rival);
  }

  private passTo(id: string) {
    const b = this.bomb!;
    b.holder = id;
    b.since = this.ctx.now();
    b.letter = this.newLetter([...b.lines.map((l) => l.letter), b.letter]);
    this.zoyaBarks();
  }

  private zoyaBarks() {
    this.cancelZoya?.();
    if (this.bomb?.holder !== CURSE_NPC) return;
    const T = CURSE_TIMING;
    this.cancelZoya = this.ctx.schedule(T.zoyaMin + this.ctx.random() * (T.zoyaMax - T.zoyaMin), () => {
      const b = this.bomb;
      if (this.phase !== "bomb" || b?.holder !== CURSE_NPC) return;
      const used = b.lines.map((l) => l.text);
      this.bark(CURSE_NPC, this.pickOne(BARKS[b.letter].filter((x) => !used.includes(x))));
      this.publish();
    });
  }

  private boom() {
    const b = this.bomb!;
    this.cancelZoya?.();
    const down = b.holder;
    const up = this.seats.get(down)!.rival;
    this.fall = { votes: [], down: [down], by: "bomb" };
    for (const id of this.couple) {
      const hits = b.lines.filter((l) => l.by === id && !l.bad).reduce((n, l) => n + l.hits.length, 0);
      if (id !== CURSE_NPC) this.gained[id] = ((id === up ? CURSE_POINTS.win : 0) + hits * CURSE_POINTS.hit) * this.mult;
      this.statsOf(id).hits += hits;
    }
    this.statsOf(up).wins++;
    this.pay();
    this.enter("fall", CURSE_TIMING.fall, () => this.next());
  }

  // ---------- Фінал ----------

  private statsOf(id: string) {
    let s = this.stats.get(id);
    if (!s) this.stats.set(id, (s = { wins: 0, votes: 0, hurts: 0, hits: 0, hats: 0, whispers: 0 }));
    return s;
  }

  private finish() {
    this.awards = [];
    const add = (id: string, emoji: string, title: string, key: keyof Stats, text: (n: number) => string) => {
      const best = this.ctx
        .players()
        .map((p) => ({ id: p.id, n: this.stats.get(p.id)?.[key] ?? 0 }))
        .sort((x, y) => y.n - x.n)[0];
      if (best?.n) this.awards.push({ id, emoji, title, playerId: best.id, text: text(best.n) });
    };
    add("wins", "🎩", this.magic ? "Гроза опівночі" : "Гроза світанку", "wins", (n) => `суперників покладено: ${n}`);
    add("votes", "📣", "Золотий рупор", "votes", (n) => `голосів залу: ${n}`);
    add("hurts", "🎯", "По болючому", "hurts", (n) => `компромату в справі: ${n}`);
    add("hits", "🧨", "Гострий язик", "hits", (n) => `лайок сподобалось: ${n}`);
    add("whispers", "👂", "Суфлер", "whispers", (n) => `підказок прозвучало: ${n}`);
    this.enter("final", null);
  }

  // ---------- Дії ----------

  onAction(id: string, raw: unknown) {
    const a = raw as CurseAction;
    if (!a || typeof a !== "object" || !this.ctx.players().some((p) => p.id === id)) return;
    if (!this.act(id, a)) return;
    this.publish();
    this.checkDone();
  }

  private act(id: string, a: CurseAction): boolean {
    const s = this.seats.get(id);
    const inDuel = !!this.couple?.includes(id);
    switch (a.t) {
      case "dirt": {
        const d = this.dirts.find((x) => x.id === a.id && x.by === id);
        if (this.phase !== "dirt" || !d) return false;
        d.text = clean(a.text, CURSE_MAX.dirt);
        return true;
      }
      case "dirtDone":
        if (this.phase !== "dirt") return false;
        this.dirtDone.add(id);
        return true;
      case "poison": {
        const word = clean(a.text, CURSE_MAX.poison).trim().toLocaleLowerCase("uk").replace(/[’ʼ`]/g, "'");
        if (this.phase !== "poison" || !s || !/^[а-щьюяґєії'-]{3,}$/u.test(word)) return false;
        s.gift = word;
        return true;
      }
      case "draft":
      case "ready": {
        if (this.phase !== "write" || !s || s.ready) return false;
        s.draft = { who: clean(a.who, CURSE_MAX.who), wish: clean(a.wish, CURSE_MAX.wish), spell: s.fx ? clean(a.spell, CURSE_MAX.spell) : "" };
        if (MANNERS.includes(a.manner)) s.manner = a.manner;
        if (a.t === "ready") s.ready = !curseProblem(s.draft, { magic: this.magic, mustHave: s.mustHave });
        return true;
      }
      case "edit":
        if (this.phase !== "write" || !s) return false;
        s.ready = false;
        // Передумав у паузу перед кінцем — чекаємо далі
        if (this.finishing) this.resumeWrite();
        return true;
      case "hat":
        if (this.phase !== "fight" || !inDuel || this.hatOff.has(id)) return false;
        this.hatOff.add(id);
        return true;
      case "gust": {
        const now = this.ctx.now();
        if (this.phase !== "fight" || !inDuel || now - this.gustAt < 220) return false;
        this.gustAt = now;
        this.gusts++;
        return true;
      }
      case "type":
      case "snap": {
        const snap = this.snaps.get(id);
        if (this.phase !== "snap" || !inDuel || !snap || snap.at !== null) return false;
        snap.text = clean(a.text, CURSE_MAX.snap);
        if (a.t === "snap" && plain(snap.text).length >= 2) snap.at = this.ctx.now();
        return true;
      }
      case "whisper": {
        const text = clean(a.text, CURSE_MAX.whisper).trim();
        if (this.phase !== "snap" || inDuel || !this.couple.includes(a.on) || a.on === CURSE_NPC || text.length < 2 || this.whispers.some((w) => w.by === id)) return false;
        this.whispers.push({ id: this.whispers.length, by: id, on: a.on, text });
        return true;
      }
      case "rune": {
        const c = this.clash;
        if (this.phase !== "clash" || !inDuel || !c || c.winner !== null || a.n !== c.runes[this.couple.indexOf(id)]) return false;
        this.addRune(id, Math.max(0, Math.min(1, Number(a.acc) || 0)));
        return false;
      }
      case "cheer": {
        const c = this.clash;
        if (this.phase !== "clash" || inDuel || !c || c.winner !== null || !this.couple.includes(a.on)) return false;
        const own = c.cheers.get(id) ?? 0;
        const cap = PUSH.hall / Math.max(1, this.voters().length);
        if (own >= cap) return false;
        c.cheers.set(id, own + PUSH.cheer);
        this.pushBeam(this.couple.indexOf(a.on) as 0 | 1, PUSH.cheer);
        return false;
      }
      case "bomb": {
        const b = this.bomb;
        if (this.phase !== "bomb" || b?.holder !== id) return false;
        const text = clean(a.text, CURSE_MAX.bomb).trim();
        const problem = curseBombProblem(text, b.letter, b.lines.map((l) => l.text));
        if (problem) this.bombErrors.set(id, problem);
        else this.bark(id, text);
        return true;
      }
      case "letter": {
        const b = this.bomb;
        if (this.phase !== "bomb" || b?.holder !== id) return false;
        b.letter = this.newLetter([...b.lines.map((l) => l.letter), b.letter]);
        this.bombErrors.delete(id);
        this.burn(CURSE_TIMING.letter);
        return true;
      }
      case "gas": {
        const b = this.bomb;
        if (this.phase !== "bomb" || inDuel || !b || b.gas.includes(id)) return false;
        b.gas.push(id);
        this.burn(CURSE_TIMING.gas);
        return true;
      }
      case "react":
        return this.phase === "bomb" && !inDuel && this.react(id, a.n, a.good);
      case "vote":
        if (this.phase !== "vote" || !this.voters().includes(id) || !this.couple.includes(a.on)) return false;
        this.votes.set(id, a.on);
        return true;
      default:
        return false;
    }
  }

  private badBy = new Map<CurseBombLine, Set<string>>();

  /** «Влучило» можна сказати про будь-яку лайку, «Халтура» — лише про останню, поки динаміт у суперника */
  private react(id: string, n: number, good: boolean): boolean {
    const b = this.bomb!;
    const line = b.lines[n];
    const bad = this.badBy.get(line) ?? new Set<string>();
    if (!line || line.bad || line.hits.includes(id) || bad.has(id)) return false;
    if (good) {
      line.hits.push(id);
      return true;
    }
    if (n !== b.lines.length - 1) return false;
    bad.add(id);
    this.badBy.set(line, bad);
    const live = this.ctx.players().filter((p) => p.connected && !p.bot && !this.couple.includes(p.id)).length;
    if (bad.size * 2 > live) {
      line.bad = true;
      this.passTo(line.by);
    }
    return true;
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

  /** Висмикує слово з недописаного прокляття */
  albatross(): AlbPlan | null {
    return this.phase === "write" ? albWordSteal(this.ctx, this.timer, (id) => this.seats.get(id)?.ready === false && this.seats.get(id)!.draft.wish.length > 5) : null;
  }

  /** «Пропустити», коли таймера нема: динаміт вибухає одразу */
  hostSkip() {
    if (this.phase !== "bomb") return false;
    this.boom();
    return true;
  }

  laughable() {
    if ((this.phase !== "fight" && this.phase !== "echo") || !this.timer) return null;
    const elapsed = this.ctx.now() - (this.timer.endsAt - this.timer.duration);
    const i = this.lineAt.filter((t) => elapsed >= t).length - 1;
    const id = this.couple[i];
    if (!id || id === CURSE_NPC || (this.phase === "echo" && !this.snaps.get(id)?.text)) return null;
    return { key: `curse-${this.phase}-${this.round}-${this.duel}-${i}`, authors: [id] };
  }

  private voters() {
    return this.ctx
      .players()
      .map((p) => p.id)
      .filter((id) => !this.couple?.includes(id));
  }

  private progress(): { actors: string[]; done: string[] } {
    const by = (actors: string[], has: (id: string) => boolean) => ({ actors, done: actors.filter(has) });
    const all = this.ctx.players().map((p) => p.id);
    const ids = all.filter((id) => this.seats.has(id));
    if (this.phase === "dirt") return by(all, (id) => this.dirtDone.has(id));
    if (this.phase === "poison") return by(ids, (id) => !!this.seats.get(id)!.gift);
    if (this.phase === "write") return by(ids, (id) => this.seats.get(id)!.ready);
    if (this.phase === "snap") return by([...this.couple], (id) => this.snaps.get(id)!.at !== null);
    if (this.phase === "vote") return by(this.voters(), (id) => this.votes.has(id));
    return { actors: [], done: [] };
  }

  private checkDone() {
    if (this.finishing) return;
    const next: Partial<Record<CursePhase, () => void>> = { dirt: () => this.startRound(), poison: () => this.startWrite(), write: () => this.endWrite(), snap: () => this.endSnap(), vote: () => this.endVote() };
    const go = next[this.phase];
    if (!go) return;
    const { actors, done } = this.progress();
    const on = new Set(
      this.ctx
        .players()
        .filter((p) => p.connected)
        .map((p) => p.id),
    );
    const active = actors.filter((id) => on.has(id) || id === CURSE_NPC);
    if (!active.length || !active.every((id) => done.includes(id))) return;
    this.finishing = true;
    this.cancelTimer?.();
    this.cancelTimer = this.ctx.schedule(Math.min(CURSE_TIMING.grace, Math.max(0, this.timer!.endsAt - this.ctx.now())), go);
  }

  // ---------- Стан ----------

  private fighter(id: string, open: boolean): CurseFighter {
    const s = this.seats.get(id)!;
    const cursed = open && this.kind !== "bomb";
    const snap = this.snaps.get(id);
    const said = cursed && ["echo", "vote", "fall"].includes(this.phase) && !this.magic;
    return {
      id,
      dirt: s.dirt && { q: s.dirt.q, text: s.dirt.text },
      poison: cursed ? s.mustHave : null,
      text: cursed ? this.textOf(id) : null,
      manner: s.manner,
      painful: cursed && this.hurts(id),
      own: cursed && id !== CURSE_NPC && this.isOwn(id),
      auto: cursed && s.auto && id !== CURSE_NPC,
      spell: cursed && s.fx ? { word: curseSpell(s.draft.spell), fx: s.fx } : null,
      hex: s.hex,
      hat: !this.hatOff.has(id),
      snap: said ? (snap?.text.trim() ?? "") : null,
      typing: this.phase === "snap" && snap ? (snap.text.match(/\S+/g) ?? []).map((w) => Math.min(w.length, 12)) : [],
      snapDone: !!snap?.at,
    };
  }

  private publish() {
    const { actors, done } = this.progress();
    const stage = ["fight", "snap", "echo", "clash", "vote", "bomb", "fall"].includes(this.phase);
    const duels: CurseDuel[] = this.phase === "final" || !this.seats.size ? [] : this.pairs.map(([a, b], i) => ({ a: this.fighter(a, stage && i === this.duel), b: this.fighter(b, stage && i === this.duel) }));
    const b = this.bomb;
    this.ctx.setPublic({
      phase: this.phase,
      magic: this.magic,
      kind: this.kind,
      round: this.round,
      totalRounds: this.rounds.length,
      multiplier: this.mult,
      timer: this.timer,
      serverNow: this.ctx.now(),
      duels,
      duel: this.duel,
      lineAt: this.phase === "fight" || this.phase === "echo" ? this.lineAt : [],
      gusts: this.gusts,
      bomb: b && { holder: b.holder, letter: b.letter, stage: this.stage, lines: b.lines.map((l) => ({ ...l, text: this.hexLine(l) })), gas: b.gas },
      clash: this.clash && { beam: this.clash.beam, runes: this.clash.runes, winner: this.clash.winner },
      fall: this.phase === "fall" ? this.fall : null,
      actors,
      done,
      gained: this.phase === "fall" ? this.gained : {},
      awards: this.awards,
    });
    for (const { id } of this.ctx.players()) {
      const s = this.seats.get(id);
      const snap = this.snaps.get(id);
      const rival = s && this.seats.get(s.rival);
      this.ctx.setPrivate(id, {
        dirt: this.phase === "dirt" ? this.dirts.filter((d) => d.by === id).map(({ id, about, q, text }) => ({ id, about, q, text })) : [],
        dirtDone: this.dirtDone.has(id),
        rival: s?.rival ?? null,
        weak: rival?.dirt ? { q: rival.dirt.q, text: rival.dirt.text } : null,
        draft: s?.draft ?? EMPTY,
        manner: s?.manner ?? "market",
        ready: s?.ready ?? false,
        sparks: this.phase === "write" && s ? s.sparks : { who: [], wish: [], spell: [] },
        mustHave: s?.mustHave ?? null,
        poisoned: s?.gift ?? null,
        hex: s?.hex ?? null,
        fx: s?.fx ?? null,
        snap: snap?.text ?? "",
        snapDone: !!snap?.at,
        whispers: this.phase === "snap" ? this.whispers.filter((w) => w.on === id).map(({ id, text }) => ({ id, text })) : [],
        whispered: this.whispers.some((w) => w.by === id),
        bombError: this.bombErrors.get(id) ?? null,
        runes: this.phase === "clash" && this.couple.includes(id) ? this.runes : [],
        vote: this.votes.get(id) ?? null,
      });
    }
  }

  /** Лайка вустами зачаклованого: коротка, тож вигук чіпляємо в кінець */
  private hexLine(l: CurseBombLine): string {
    const hex = this.seats.get(l.by)?.hex;
    const say = hex && CURSE_FX[hex].say;
    return say ? `${l.text}, ${say}` : hex ? curseHexed(l.text, hex) : l.text;
  }
}

export const curseGame: GameDefinition = {
  info: getGame("curse")!,
  create: (ctx) => new CurseGame(ctx),
};
