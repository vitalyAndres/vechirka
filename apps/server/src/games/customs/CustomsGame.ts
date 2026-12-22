import {
  ALB_CONTACT_MS,
  CUS,
  CUS_DOG_TREAT,
  CUS_ITEM,
  CUS_ITEMS,
  CUS_TAGS,
  cusBanned,
  cusSearches,
  cusValue,
  getGame,
  type AlbPlan,
  type CusAction,
  type CusAward,
  type CusCase,
  type CusMode,
  type CusPhase,
  type CusPrivate,
  type CusPublic,
  type CusReveal,
  type CusTag,
  type CusTool,
} from "@vechirka/shared";
import type { GameContext, GameDefinition, GameInstance } from "../types.ts";
import { cleanText, shuffle } from "../util.ts";
import {
  CUS_NOTES,
  CUS_NOTES_ADULT,
  CUS_QUESTIONS,
  CUS_QUESTIONS_ADULT,
  CUS_REPLIES,
  CUS_REPLIES_ADULT,
} from "./content.ts";

/** Тривалості фаз, мс */
export const CUS_TIMING = {
  intro: 16_000,
  law: 14_000,
  pack: 55_000,
  /** Усі спакувались — коротка пауза перед стрічкою */
  packed: 900,
  /** Одна валіза на стрічці, поки ведучий читає декларацію */
  tour: 6500,
  desk: 30_000,
  /** Стільки додає до торгів кожна валіза */
  deskEach: 7000,
  /** Останній штамп стоїть: дати на нього глянути */
  stamped: 1600,
  open: 7000,
  roundEnd: 8000,
  /** Як часто митник може витріщатися */
  stare: 1200,
};

const speed = Number(process.env.GAME_SPEED) || 1;
if (speed !== 1) for (const k of Object.keys(CUS_TIMING) as (keyof typeof CUS_TIMING)[]) CUS_TIMING[k] /= speed;

export const CUS_SHORT_ROUNDS = 3;

/** Валіза зсередини — таємниця власника */
interface Bag {
  hand: string[];
  items: string[];
  secret: string | null;
  note: string;
  excuses: string[];
  done: boolean;
  marked: boolean;
  replies: string[];
}

interface Stats {
  smuggled: number;
  found: number;
  bribes: number;
  innocent: number;
  baited: number;
  snitched: number;
}

export class CustomsGame implements GameInstance {
  private phase: CusPhase = "intro";
  private mode: CusMode;
  private timer: { endsAt: number; duration: number } | null = null;
  private cancelTimer: (() => void) | null = null;

  private round = 0;
  private rounds = 1;
  private officers: string[] = [];
  private officer: string | null = null;
  private line: string[] = [];
  private laws: CusTag[] = [];
  private usedLaws = new Set<CusTag>();
  private lawChoice: CusTag[] = [];
  private bags = new Map<string, Bag>();
  private cases: CusCase[] = [];
  private at = 0;
  private searchesLeft = 0;
  private toolsLeft: CusTool[] = [];
  private questions: string[] = [];
  private closing = false;
  private event: CusPublic["event"] = null;

  private stares = new Map<string, number>();
  private staredAt = -Infinity;

  private noBottom = new Set<string>();
  private noMarker = new Set<string>();

  private opened: CusReveal[] = [];
  private gained: Record<string, number> = {};
  private totals: Record<string, number> = {};
  private stats = new Map<string, Stats>();
  private awards: CusAward[] = [];
  private decks = new Map<string, string[]>();

  constructor(private ctx: GameContext<CusPublic, CusPrivate>) {
    this.mode = ctx.mode === "short" ? "short" : "full";
  }

  start() {
    this.officers = shuffle(this.ctx.players(), this.ctx.random).map((p) => p.id);
    this.rounds = this.mode === "short" ? Math.min(CUS_SHORT_ROUNDS, this.officers.length) : this.officers.length;
    this.enter("intro", CUS_TIMING.intro, () => this.startRound());
  }

  dispose() {
    this.cancelTimer?.();
    this.cancelTimer = null;
  }

  private enter(phase: CusPhase, duration: number | null, onTimeout?: () => void) {
    this.cancelTimer?.();
    this.cancelTimer = null;
    this.phase = phase;
    if (duration !== null && onTimeout) {
      this.timer = { endsAt: this.ctx.now() + duration, duration };
      this.cancelTimer = this.ctx.schedule(duration, onTimeout);
    } else this.timer = null;
    this.publish();
  }

  // ---------- Дрібниці ----------

  private player(id: string | null) {
    return this.ctx.players().find((p) => p.id === id);
  }

  private online(id: string | null) {
    return !!this.player(id)?.connected;
  }

  /** Наступні n рядків з колоди; колода перетасовується, коли скінчиться */
  private draw(key: string, regular: string[], grown: string[], n: number): string[] {
    let deck = this.decks.get(key) ?? [];
    if (deck.length < n) {
      const all = this.ctx.adult ? [...regular, ...grown, ...grown] : regular;
      deck = [...new Set([...deck, ...shuffle(all, this.ctx.random)])];
    }
    this.decks.set(key, deck.slice(n));
    return deck.slice(0, n);
  }

  private statsOf(id: string): Stats {
    let s = this.stats.get(id);
    if (!s) this.stats.set(id, (s = { smuggled: 0, found: 0, bribes: 0, innocent: 0, baited: 0, snitched: 0 }));
    return s;
  }

  // ---------- Зміна ----------

  private startRound() {
    if (this.round >= this.rounds) return this.finish();
    const all = this.ctx.players();
    // Митника нема на зв'язку — заступає хтось із наступних, а цей повернеться пізніше
    const i = this.officers.findIndex((id, k) => k >= this.round && this.online(id));
    if (i > this.round) [this.officers[this.round], this.officers[i]] = [this.officers[i], this.officers[this.round]];
    this.officer = this.player(this.officers[this.round])?.id ?? all.find((p) => p.connected)?.id ?? null;
    this.round++;
    this.line = shuffle(
      all.filter((p) => p.connected && p.id !== this.officer).map((p) => p.id),
      this.ctx.random,
    );
    if (!this.officer || !this.line.length) return this.finish();

    this.laws = [];
    this.bags.clear();
    this.cases = [];
    this.at = 0;
    this.opened = [];
    this.gained = {};
    this.stares.clear();
    this.closing = false;
    this.event = null;
    this.searchesLeft = cusSearches(this.line.length);
    this.toolsLeft = ["dog", "lens"];
    this.questions = this.draw("q", CUS_QUESTIONS, CUS_QUESTIONS_ADULT, 3);
    const fresh = CUS_TAGS.filter((t) => !this.usedLaws.has(t));
    this.lawChoice = shuffle(fresh.length >= 3 ? fresh : CUS_TAGS, this.ctx.random).slice(0, 3);
    this.enter("law", CUS_TIMING.law, () => this.setLaw(this.lawChoice[0]));
  }

  private setLaw(id: CusTag) {
    this.laws = [id];
    this.usedLaws.add(id);
    // У другій половині гри закони множаться
    if (this.round > Math.ceil(this.rounds / 2)) {
      const more = CUS_TAGS.filter((t) => t !== id && !this.usedLaws.has(t));
      const second = shuffle(more.length ? more : CUS_TAGS.filter((t) => t !== id), this.ctx.random)[0];
      this.laws.push(second);
    }
    this.lawChoice = [];
    this.deal();
    this.enter("pack", CUS_TIMING.pack, () => this.startTour());
  }

  /** Кожному сім речей: завжди є і що везти чесно, і на чому погоріти */
  private deal() {
    const pool = CUS_ITEMS.filter((i) => this.ctx.adult || !i.adult).map((i) => i.id);
    let bad: string[] = [];
    let good: string[] = [];
    const refill = () => {
      const deck = shuffle(pool, this.ctx.random);
      bad = [...bad, ...deck.filter((i) => cusBanned(i, this.laws))];
      good = [...good, ...deck.filter((i) => !cusBanned(i, this.laws))];
    };
    const take = (from: () => string[], n: number, hand: string[]) => {
      for (let k = 0; k < n; k++) {
        if (!from().some((i) => !hand.includes(i))) refill();
        const list = from();
        const at = list.findIndex((i) => !hand.includes(i));
        hand.push(...list.splice(at, 1));
      }
    };
    for (const id of this.line) {
      const hand: string[] = [];
      const badN = 3 + (this.ctx.random() < 0.5 ? 1 : 0);
      take(() => bad, badN, hand);
      take(() => good, CUS.hand - badN, hand);
      this.bags.set(id, {
        hand: shuffle(hand, this.ctx.random),
        items: [],
        secret: null,
        note: "",
        excuses: this.draw("n", CUS_NOTES, CUS_NOTES_ADULT, 5),
        done: false,
        marked: false,
        replies: [],
      });
    }
  }

  private startTour() {
    for (const id of this.line) {
      const bag = this.bags.get(id)!;
      // Не встигає спакуватись — беремо що чесне лежить зверху
      if (!bag.items.length) bag.items = bag.hand.filter((i) => !cusBanned(i, this.laws) && i !== bag.secret).slice(0, CUS.cap);
      bag.note ||= bag.excuses[0];
      if (bag.secret) this.noBottom.add(id);
      this.cases.push({
        owner: id,
        note: bag.note,
        scan: shuffle(bag.items, this.ctx.random),
        clear: false,
        dog: null,
        bribe: 0,
        ask: null,
        reply: null,
        snitches: [],
        stamp: null,
      });
    }
    this.tour(0);
  }

  private tour(i: number) {
    this.at = i;
    if (i < this.cases.length) return this.enter("tour", CUS_TIMING.tour, () => this.tour(i + 1));
    this.at = 0;
    this.enter("desk", CUS_TIMING.desk + CUS_TIMING.deskEach * this.cases.length, () => this.startOpen());
  }

  private startOpen() {
    // Хто не дочекався штампа, проходить так: зміна скінчилась
    for (const c of this.cases) c.stamp ??= "pass";
    this.open(0);
  }

  private open(i: number) {
    this.at = i;
    if (i >= this.cases.length) return this.enter("roundEnd", CUS_TIMING.roundEnd, () => this.startRound());
    const r = this.settle(this.cases[i]);
    this.opened.push(r);
    this.enter("open", CUS_TIMING.open, () => {
      for (const [id, pts] of Object.entries(r.points)) if (pts) this.ctx.addScore(id, pts);
      this.open(i + 1);
    });
  }

  /** Що вийшло з валізи й хто на цьому заробив */
  private settle(c: CusCase): CusReveal {
    const bag = this.bags.get(c.owner)!;
    const officer = this.officer!;
    const stamp = c.stamp!;
    const points: Record<string, number> = {};
    const add = (id: string, pts: number) => {
      // Нижче нуля в сумі ніхто не падає
      const real = Math.max(pts, -(this.totals[id] ?? 0));
      if (!real) return;
      this.totals[id] = (this.totals[id] ?? 0) + real;
      this.gained[id] = (this.gained[id] ?? 0) + real;
      points[id] = (points[id] ?? 0) + real;
    };
    const worth = (ids: string[]) => ids.reduce((a, i) => a + cusValue(i, this.laws), 0);
    const bad = bag.items.filter((i) => cusBanned(i, this.laws));
    const secret = bag.secret ? [bag.secret] : [];
    const secretBad = secret.filter((i) => cusBanned(i, this.laws));
    const caught = stamp === "search" && bad.length > 0;
    const marked = stamp === "envelope" && bag.marked;
    const mine = this.statsOf(c.owner);
    const his = this.statsOf(officer);

    if (caught) {
      add(c.owner, worth([...bag.items.filter((i) => !bad.includes(i)), ...secret]));
      add(officer, CUS.found * bad.length);
      his.found += bad.length;
      mine.smuggled += secretBad.length;
    } else {
      add(c.owner, worth([...bag.items, ...secret]));
      mine.smuggled += bad.length + secretBad.length;
      if (stamp === "search") {
        add(c.owner, CUS.sorry);
        add(officer, -CUS.blame);
        mine.innocent++;
      } else if (marked) {
        add(c.owner, CUS.marked);
        add(officer, -CUS.marked);
        this.noMarker.add(c.owner);
        mine.baited++;
      } else if (stamp === "envelope") {
        add(c.owner, -c.bribe);
        add(officer, c.bribe);
        his.bribes += c.bribe;
      }
    }
    if (stamp === "search")
      for (const id of c.snitches) {
        if (caught) {
          add(id, CUS.snitch);
          this.statsOf(id).snitched++;
        } else {
          add(id, -CUS.slander);
          add(c.owner, CUS.slander);
        }
      }
    return { owner: c.owner, items: [...c.scan], secret: bag.secret, stamp, caught, marked, bribe: c.bribe, snitches: [...c.snitches], points };
  }

  private finish() {
    this.awards = this.makeAwards();
    this.enter("final", null);
  }

  private makeAwards(): CusAward[] {
    const best = (id: CusAward["id"], emoji: string, title: string, of: (s: Stats) => number, text: (n: number) => string): CusAward | null => {
      const top = [...this.stats].filter(([p]) => this.player(p)).sort((a, b) => of(b[1]) - of(a[1]))[0];
      return top && of(top[1]) > 0 ? { id, emoji, title, playerId: top[0], text: text(of(top[1])) } : null;
    };
    return [
      best("nerves", "🧳", "Кам'яне обличчя", (s) => s.smuggled, (n) => `Провезено забороненого: ${n}`),
      best("nose", "🕵️", "Нюх, гірший за пса", (s) => s.found, (n) => `Знайдено забороненого: ${n}`),
      best("pocket", "💰", "Глибока кишеня", (s) => s.bribes, (n) => `Узято конвертами: ${n}`),
      best("bait", "🖍️", "Подарунок з каверзою", (s) => s.baited, () => "Мічений конверт знайшов свого митника"),
      best("snitch", "👉", "Небайдужість року", (s) => s.snitched, (n) => `Влучних доносів: ${n}`),
      best("saint", "😇", "Підозріла чесність", (s) => s.innocent, (n) => `Обшуків дарма: ${n}`),
    ].filter((a): a is CusAward => !!a);
  }

  // ---------- Дії ----------

  onAction(playerId: string, raw: unknown) {
    const a = raw as CusAction;
    if (!a || typeof a !== "object") return;
    if (playerId === this.officer) this.officerAct(a);
    else if (this.line.includes(playerId)) this.travellerAct(playerId, a);
  }

  private officerAct(a: CusAction) {
    if (a.type === "law" && this.phase === "law" && this.lawChoice.includes(a.id)) return this.setLaw(a.id);
    if (a.type === "stare" && (this.phase === "pack" || this.phase === "desk") && this.line.includes(a.target)) {
      if (this.ctx.now() - this.staredAt < CUS_TIMING.stare) return;
      this.staredAt = this.ctx.now();
      this.stares.set(a.target, (this.stares.get(a.target) ?? 0) + 1);
      return this.publish();
    }
    if (this.phase !== "desk" || this.closing) return;
    if (a.type !== "ask" && a.type !== "tool" && a.type !== "stamp") return;
    const c = this.cases.find((x) => x.owner === a.target);
    if (!c || c.stamp) return;
    const bag = this.bags.get(c.owner)!;

    if (a.type === "ask") {
      const q = this.questions[a.index];
      if (!q || c.ask) return;
      c.ask = q;
      this.say("ask", c.owner);
      this.questions[a.index] = this.draw("q", CUS_QUESTIONS, CUS_QUESTIONS_ADULT, 1)[0];
      bag.replies = this.draw("r", CUS_REPLIES, CUS_REPLIES_ADULT, 3);
      return this.publish();
    }
    if (a.type === "tool") {
      if (!this.toolsLeft.includes(a.tool)) return;
      if (a.tool === "lens") c.clear = true;
      else {
        const all = [...bag.items, ...(bag.secret ? [bag.secret] : [])];
        c.dog = !all.includes(CUS_DOG_TREAT) && all.some((i) => cusBanned(i, this.laws)) ? "bark" : "yawn";
      }
      this.say(a.tool, c.owner);
      // Маленька черга — один фокус на зміну, велика — обидва
      this.toolsLeft = this.line.length > 4 ? this.toolsLeft.filter((t) => t !== a.tool) : [];
      return this.publish();
    }
    if (a.stamp === "search") {
      if (this.searchesLeft < 1) return;
      this.searchesLeft--;
    } else if (a.stamp === "envelope") {
      if (!c.bribe) return;
    } else if (a.stamp !== "pass") return;
    c.stamp = a.stamp;
    if (a.stamp !== "pass") this.say(a.stamp, c.owner);
    if (this.cases.every((x) => x.stamp)) {
      this.closing = true;
      return this.enter("desk", CUS_TIMING.stamped, () => this.startOpen());
    }
    this.publish();
  }

  private travellerAct(id: string, a: CusAction) {
    const bag = this.bags.get(id);
    if (!bag) return;
    if (a.type === "pack") {
      if (this.phase !== "pack" || bag.done || !Array.isArray(a.items)) return;
      const items = [...new Set(a.items)].filter((i) => bag.hand.includes(i)).slice(0, CUS.cap);
      const secret = typeof a.secret === "string" && !this.noBottom.has(id) && bag.hand.includes(a.secret) && !items.includes(a.secret) ? a.secret : null;
      if (a.done && !items.length) return;
      bag.items = items;
      bag.secret = secret;
      bag.note = cleanText(String(a.note ?? ""), CUS.noteMax);
      bag.done = !!a.done;
      if (!bag.done) return;
      this.checkPacked();
      return this.publish();
    }
    const c = this.cases.find((x) => x.owner === id);
    if (!c || this.closing) return;
    if (a.type === "bribe" && (this.phase === "tour" || this.phase === "desk") && !c.stamp) {
      const amount = Number(a.amount);
      if (amount !== 0 && !((CUS.envelopes as readonly number[]).includes(amount) && amount <= this.bribeMax(id))) return;
      c.bribe = amount;
      bag.marked = amount > 0 && !!a.marked && !this.noMarker.has(id);
      return this.publish();
    }
    if (a.type === "reply" && this.phase === "desk" && c.ask && !c.reply && bag.replies[a.index]) {
      c.reply = bag.replies[a.index];
      bag.replies = [];
      this.say("reply", id);
      return this.publish();
    }
    if (a.type === "snitch" && this.phase === "desk" && a.target !== id && !this.snitchedOn(id)) {
      const t = this.cases.find((x) => x.owner === a.target);
      // Після пса всі розумні: доноси на цю валізу вже не беруть
      if (!t || t.stamp || t.dog) return;
      t.snitches.push(id);
      return this.publish();
    }
  }

  private say(kind: NonNullable<CusPublic["event"]>["kind"], owner: string) {
    this.event = { id: (this.event?.id ?? 0) + 1, kind, owner };
  }

  private checkPacked() {
    const waiting = this.line.some((id) => this.online(id) && !this.bags.get(id)!.done);
    if (waiting || this.phase !== "pack" || this.closing) return;
    this.closing = true;
    this.cancelTimer?.();
    this.timer = { endsAt: this.ctx.now() + CUS_TIMING.packed, duration: CUS_TIMING.packed };
    this.cancelTimer = this.ctx.schedule(CUS_TIMING.packed, () => {
      this.closing = false;
      this.startTour();
    });
  }

  private snitchedOn(id: string): string | null {
    return this.cases.find((c) => c.snitches.includes(id))?.owner ?? null;
  }

  /** Конверт не більший, ніж коштує власна валіза: у мінус ніхто не їде */
  private bribeMax(id: string): number {
    const bag = this.bags.get(id);
    if (!bag) return 0;
    const worth = [...bag.items, ...(bag.secret ? [bag.secret] : [])].reduce((a, i) => a + cusValue(i, this.laws), 0);
    return Math.max(0, ...CUS.envelopes.filter((e) => e <= worth));
  }

  onConnectionChange() {
    this.checkPacked();
    this.publish();
  }

  /** Смішно буває, коли декларація зустрічається з дійсністю */
  laughable() {
    const c = this.phase === "open" ? this.cases[this.at] : null;
    return c ? { key: `customs-${this.round}-${c.owner}`, authors: [c.owner] } : null;
  }

  /** Западліст цупить зі столу конверт */
  albatross(): AlbPlan | null {
    if (this.phase !== "desk" || this.closing || !this.timer || this.timer.endsAt - this.ctx.now() < ALB_CONTACT_MS + 6000) return null;
    const rich = this.cases.filter((c) => c.bribe && !c.stamp);
    if (!rich.length) return null;
    const c = rich[Math.floor(this.ctx.random() * rich.length)];
    this.ctx.schedule(ALB_CONTACT_MS, () => {
      if (this.phase !== "desk" || c.stamp || !this.cases.includes(c)) return;
      c.bribe = 0;
      this.bags.get(c.owner)!.marked = false;
      this.publish();
    });
    return {
      kind: "grab",
      phone: null,
      el: `customs-env-${c.owner}`,
      loot: "✉️",
      say: `Западліст поцупив конверт! ${this.player(c.owner)?.name ?? "Хтось"}, спонсоруй птаха ще раз.`,
    };
  }

  // ---------- Стан ----------

  private publish() {
    const reveal = this.phase === "open" ? (this.opened[this.opened.length - 1] ?? null) : null;
    this.ctx.setPublic({
      phase: this.phase,
      mode: this.mode,
      timer: this.timer,
      serverNow: this.ctx.now(),
      round: this.round,
      rounds: this.rounds,
      officer: this.officer,
      line: this.line,
      laws: this.laws,
      packed: this.phase === "pack" ? this.line.filter((id) => this.bags.get(id)?.done) : [],
      cases: this.cases,
      at: this.at,
      searchesLeft: this.searchesLeft,
      toolsLeft: this.toolsLeft,
      event: this.event,
      reveal,
      opened: this.opened,
      gained: this.phase === "roundEnd" ? this.gained : {},
      awards: this.awards,
    });
    for (const p of this.ctx.players()) this.ctx.setPrivate(p.id, this.privateFor(p.id));
  }

  private privateFor(id: string): CusPrivate {
    const bag = this.bags.get(id);
    const officer = id === this.officer;
    return {
      role: officer ? "officer" : this.line.includes(id) ? "traveller" : "watch",
      lawChoice: officer && this.phase === "law" ? this.lawChoice : [],
      hand: bag?.hand ?? [],
      items: bag?.items ?? [],
      secret: bag?.secret ?? null,
      note: bag?.note ?? "",
      excuses: this.phase === "pack" ? (bag?.excuses ?? []) : [],
      hasBottom: !this.noBottom.has(id),
      hasMarker: !this.noMarker.has(id),
      packed: bag?.done ?? false,
      bribe: this.cases.find((c) => c.owner === id)?.bribe ?? 0,
      marked: bag?.marked ?? false,
      bribeMax: this.cases.length ? this.bribeMax(id) : 0,
      replies: bag?.replies ?? [],
      snitchedOn: this.snitchedOn(id),
      questions: officer && this.phase === "desk" ? this.questions : [],
      stares: this.stares.get(id) ?? 0,
    };
  }
}

export const customsGame: GameDefinition = {
  info: getGame("customs")!,
  create: (ctx) => new CustomsGame(ctx),
};
