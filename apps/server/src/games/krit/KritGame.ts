import {
  getGame,
  KR,
  KR_POINTS,
  krFits,
  krHand,
  krMoles,
  krRotate,
  krTurns,
  type KrAct,
  type KrAward,
  type KrCard,
  type KrClaim,
  type KrPhase,
  type KrPrivate,
  type KrPublic,
  type KrResult,
} from "@vechirka/shared";
import type { GameContext, GameDefinition, GameInstance } from "../types.ts";
import { unseen } from "../seen.ts";
import { shuffle, withAdult } from "../util.ts";
import { KrBrain, type BotView } from "./bot.ts";
import { Mine } from "./mine.ts";
import { EXCUSES, EXCUSES_ADULT } from "./texts.ts";

/** Тривалості, мс */
export const KR_TIMING = {
  intro: 18_000,
  roles: 9000,
  turn: 45_000,
  excuse: 16_000,
  judge: 12_000,
  verdict: 3800,
  peek: 14_000,
  show: 2300,
  /** Відчиняється люк */
  open: 7000,
  night: 18_000,
  dawn: 6500,
  council: 35_000,
  sentence: 4500,
  accuse: 22_000,
  reveal: 15_000,
  bot: 1800,
};
const speed = Number(process.env.GAME_SPEED) || 1;
if (speed !== 1) for (const k of Object.keys(KR_TIMING) as (keyof typeof KR_TIMING)[]) KR_TIMING[k] /= speed;

interface Stats {
  tiles: number;
  loot: number;
  excuses: number;
  right: number;
  scolded: number;
  blasts: number;
  hidden: number;
}

export class KritGame implements GameInstance {
  private phase: KrPhase = "intro";
  private timer: KrPublic["timer"] = null;
  private cancelTimer: (() => void) | null = null;
  private side: (() => void)[] = [];
  private over = false;

  ids: string[] = [];
  private round = 0;
  private rounds = 3;
  private nights = true;
  mine!: Mine;
  moles: string[] = [];
  private lead: string | null = null;
  private leads = 0;
  private hands = new Map<string, KrCard[]>();
  private known = new Map<string, Record<number, boolean>>();
  private brains = new Map<string, KrBrain>();

  private seat = -1;
  private turnId: string | null = null;
  left = 0;
  private total = 0;
  private sinceNight = 0;
  private nightNo = 0;
  private fell: [number, number] | null = null;
  private blocked = new Set<string>();
  private aim: KrPublic["aim"] = null;
  private act: KrAct | null = null;
  private actId = 0;
  private claims: KrClaim[] = [];
  private peek: number | null = null;
  private again = false;
  private sus = new Map<string, Set<string>>();
  private excuse: KrPublic["excuse"] = null;
  private options: string[] = [];
  private votes = new Map<string, string | null>();
  private choice = new Map<string, string>();
  private report = new Map<string, { who: string; awake: boolean }>();
  private spied = new Set<string>();
  private marks = new Map<string, string[]>();
  private sentence: KrPublic["sentence"] = null;
  private pendingWin: "crew" | "mole" | null = null;
  private results: KrResult[] = [];
  private gained = new Map<string, number>();
  private stats = new Map<string, Stats>();
  private awards: KrAward[] = [];
  private sent = new Map<string, string>();

  constructor(private ctx: GameContext<KrPublic, KrPrivate>) {}

  private rnd = () => this.ctx.random();

  start() {
    this.ids = shuffle(this.ctx.players().slice(0, KR.maxPlayers).map((p) => p.id), this.rnd);
    for (const id of this.ids) {
      this.stats.set(id, { tiles: 0, loot: 0, excuses: 0, right: 0, scolded: 0, blasts: 0, hidden: 0 });
      this.brains.set(id, new KrBrain(this.rnd));
    }
    this.rounds = this.ctx.mode === "short" ? 1 : this.ctx.mode === "plain" ? 3 : 2;
    this.nights = this.ctx.mode !== "plain";
    this.deal();
    this.enter("intro", KR_TIMING.intro, () => this.roles());
  }

  dispose() {
    this.over = true;
    this.cancelTimer?.();
    this.side.forEach((f) => f());
  }

  // ---------- Раунд ----------

  private deal() {
    this.round++;
    this.mine = new Mine(this.rnd);
    this.moles = shuffle(this.ids, this.rnd).slice(0, krMoles(this.ids.length));
    this.hands = new Map(this.ids.map((id) => [id, Array.from({ length: krHand(this.ids.length) }, () => this.mine.draw())]));
    this.known = new Map(this.ids.map((id) => [id, {}]));
    for (const b of this.brains.values()) b.reset();
    this.seat = (this.round - 1) % this.ids.length - 1;
    this.turnId = null;
    this.total = this.left = krTurns(this.ids.length, this.nights);
    this.sinceNight = 0;
    this.nightNo = 0;
    this.leads = 0;
    this.fell = null;
    this.blocked.clear();
    this.aim = null;
    this.act = null;
    this.claims = [];
    this.sus = new Map(this.ids.map((id) => [id, new Set()]));
    this.excuse = null;
    this.sentence = null;
    this.gained = new Map();
    this.marks = new Map();
    this.report.clear();
    this.spied.clear();
    this.pendingWin = null;
  }

  private roles() {
    this.enter("roles", KR_TIMING.roles, () => this.nextTurn());
  }

  private nextTurn() {
    this.aim = null;
    this.excuse = null;
    this.sentence = null;
    if (this.left <= 0) return this.finishRound("mole");
    const n = this.ids.length;
    if (this.nights && this.sinceNight >= (n === 3 ? 10 : n < 7 ? n * 2 : n) && this.left > 2) return this.night();
    this.seat = (this.seat + 1) % n;
    this.turnId = this.ids[this.seat];
    this.sinceNight++;
    if (this.blocked.has(this.turnId)) return this.explain();
    this.takeTurn();
  }

  private takeTurn() {
    const id = this.turnId!;
    // Хто зник — за того швиденько ходить бот
    this.enter("turn", KR_TIMING.turn, () => this.late());
    if (this.auto(id)) this.later(KR_TIMING.bot * (0.8 + this.rnd() * 0.7), () => this.phase === "turn" && this.turnId === id && this.botTurn(id));
  }

  private late() {
    const hand = this.hands.get(this.turnId!)!;
    this.spend(hand[Math.floor(this.rnd() * hand.length)].id);
    this.did({ kind: "late" });
  }

  /** Картка пішла, взамін — нова */
  private spend(card: number) {
    const hand = this.hands.get(this.turnId!)!;
    const i = hand.findIndex((c) => c.id === card);
    hand.splice(i, 1);
    hand.push(this.mine.draw());
  }

  private did(a: Omit<KrAct, "id" | "who">, ms = KR_TIMING.show) {
    this.act = { id: ++this.actId, who: this.turnId!, ...a };
    this.aim = null;
    this.left--;
    this.show(ms);
  }

  private show(ms: number) {
    this.enter("show", ms, () => {
      if (this.mine.won) return this.finishRound("crew");
      if (this.again) {
        this.again = false;
        return this.takeTurn();
      }
      this.nextTurn();
    });
  }

  // ---------- Пояснювальна ----------

  private explain() {
    const key = (s: string) => `krit:${s}`;
    const pool = withAdult(EXCUSES, EXCUSES_ADULT, this.ctx.adult, this.rnd, (s) => !this.ctx.usedContent.has(key(s)));
    this.options = shuffle(unseen(this.ctx.usedContent, pool, 3, this.rnd, key), this.rnd).slice(0, 3);
    this.excuse = { who: this.turnId!, text: null, ok: null, yes: 0, no: 0 };
    this.enter("excuse", KR_TIMING.excuse, () => this.say(0));
    if (this.auto(this.turnId!)) this.later(KR_TIMING.bot, () => this.phase === "excuse" && this.say(Math.floor(this.rnd() * 3)));
  }

  private say(i: number) {
    const text = this.options[i];
    this.ctx.usedContent.add(`krit:${text}`);
    this.excuse!.text = text;
    this.votes.clear();
    this.enter("judge", KR_TIMING.judge, () => this.verdict());
    const who = this.turnId!;
    for (const id of this.ids)
      if (id !== who && this.auto(id)) this.later(KR_TIMING.bot * (1 + this.rnd() * 2), () => this.phase === "judge" && this.judge(id, this.brains.get(id)!.believe(who, this.moles.includes(id), this.moles)));
  }

  private judge(id: string, ok: boolean) {
    this.votes.set(id, ok ? "yes" : "no");
    this.maybeDone(this.ids.filter((q) => q !== this.turnId), () => this.verdict());
  }

  private verdict() {
    const all = [...this.votes.values()];
    const e = this.excuse!;
    e.yes = all.filter((v) => v === "yes").length;
    e.no = all.length - e.yes;
    // Порівну — віримо. Не повірили — хід пропав, але доганою відбуто
    e.ok = e.yes >= e.no;
    this.blocked.delete(e.who);
    if (e.ok) {
      this.stats.get(e.who)!.excuses++;
      this.give(e.who, KR_POINTS.excuse);
    } else this.left--;
    this.enter("verdict", KR_TIMING.verdict, () => {
      this.excuse = null;
      if (e.ok) this.takeTurn();
      else this.nextTurn();
    });
  }

  // ---------- Ніч ----------

  private night() {
    this.sinceNight = 0;
    this.nightNo++;
    this.turnId = null;
    this.fell = null;
    this.choice.clear();
    this.report.clear();
    this.spied.clear();
    const up = this.moles.filter((id) => this.online(id));
    this.lead = up.length ? up[this.leads++ % up.length] : null;
    this.enter("night", KR_TIMING.night, () => this.dawn());
    for (const id of this.ids)
      if (this.auto(id))
        this.later(KR_TIMING.bot * (1.2 + this.rnd() * 3), () => {
          if (this.phase !== "night") return;
          const b = this.brains.get(id)!;
          if (id === this.lead) {
            const h = b.hit(this.view(id));
            return this.choose(id, h ? `${h.x},${h.y}` : "sleep");
          }
          const others = this.ids.filter((q) => q !== id && !(this.moles.includes(id) && this.moles.includes(q)));
          this.choose(id, this.rnd() < 0.4 ? "sleep" : b.worst(others, 0.3) ?? others[Math.floor(this.rnd() * others.length)]);
        });
  }

  private choose(id: string, what: string) {
    this.choice.set(id, what);
    const left = (this.timer?.endsAt ?? 0) - this.ctx.now();
    // Ніч не коротшає одразу: інакше з темпу видно, хто псує
    this.publish();
    if (this.ids.every((q) => this.choice.has(q) || !this.online(q)) && left > KR_TIMING.night * 0.25) this.retime(Math.min(left, KR_TIMING.night * 0.2), () => this.dawn());
  }

  private dawn() {
    const hit = this.lead ? this.choice.get(this.lead) : undefined;
    if (hit?.includes(",")) {
      const [x, y] = hit.split(",").map(Number);
      if (this.mine.remove(x, y)) this.fell = [x, y];
    }
    // Хто підслуховував, той теж не в ліжку — тож «не спить» ще нічого не доводить
    const awake = new Set<string>();
    for (const [id, c] of this.choice) if (c !== "sleep") awake.add(id);
    for (const [id, c] of this.choice) {
      if (c === "sleep") this.give(id, KR_POINTS.sleep);
      else if (this.ids.includes(c)) {
        this.report.set(id, { who: c, awake: awake.has(c) });
        this.spied.add(c);
        this.brains.get(id)!.add(c, awake.has(c) ? 0.55 : -0.5);
      }
    }
    this.enter("dawn", KR_TIMING.dawn, () => this.council());
  }

  private council() {
    this.votes.clear();
    this.enter("council", KR_TIMING.council, () => this.judgeAll());
    for (const id of this.ids)
      if (this.auto(id))
        this.later(KR_TIMING.bot * (1.5 + this.rnd() * 4), () => {
          if (this.phase !== "council") return;
          const mole = this.moles.includes(id);
          const others = this.ids.filter((q) => q !== id && !(mole && this.moles.includes(q)));
          const b = this.brains.get(id)!;
          this.vote(id, mole ? (this.rnd() < 0.7 ? others[Math.floor(this.rnd() * others.length)] : null) : b.worst(others, 0.8));
        });
  }

  private vote(id: string, who: string | null) {
    this.votes.set(id, who);
    this.maybeDone(this.ids, () => this.judgeAll());
  }

  private judgeAll() {
    const count: Record<string, number> = {};
    for (const v of this.votes.values()) if (v) count[v] = (count[v] ?? 0) + 1;
    const top = Object.entries(count).sort((a, b) => b[1] - a[1]);
    const need = Math.max(2, Math.ceil(this.ids.length / 3));
    const who = top.length && top[0][1] >= need && (top.length < 2 || top[0][1] > top[1][1]) ? top[0][0] : null;
    if (who) {
      this.blocked.add(who);
      this.stats.get(who)!.scolded++;
    }
    this.sentence = { who, votes: count };
    this.enter("sentence", KR_TIMING.sentence, () => this.nextTurn());
  }

  // ---------- Кінець раунду ----------

  private finishRound(win: "crew" | "mole") {
    this.pendingWin = win;
    this.turnId = null;
    this.enter("accuse", KR_TIMING.accuse, () => this.reveal());
    for (const id of this.ids)
      if (this.auto(id))
        this.later(KR_TIMING.bot * (1 + this.rnd() * 2), () => {
          if (this.phase !== "accuse") return;
          const b = this.brains.get(id)!;
          const others = this.ids.filter((q) => q !== id && !(this.moles.includes(id) && this.moles.includes(q)));
          this.mark(id, others.sort((x, y) => b.of(y) - b.of(x)).slice(0, this.moles.length));
        });
  }

  private mark(id: string, who: string[]) {
    this.marks.set(id, who);
    this.votes = new Map([...this.marks.keys()].map((k) => [k, ""]));
    this.maybeDone(this.ids, () => this.reveal());
  }

  private reveal() {
    const win = this.pendingWin!;
    for (const id of this.ids) {
      const mole = this.moles.includes(id);
      if (win === "crew" && !mole) this.give(id, KR_POINTS.crew);
      if (win === "mole" && mole) this.give(id, KR_POINTS.mole);
      if (!mole) {
        const right = (this.marks.get(id) ?? []).filter((q) => this.moles.includes(q)).length;
        this.stats.get(id)!.right += right;
        if (right) this.give(id, right * KR_POINTS.guess);
      } else {
        const missed = this.ids.filter((q) => !this.moles.includes(q) && !(this.marks.get(q) ?? []).includes(id)).length;
        this.stats.get(id)!.hidden += missed;
        if (missed) this.give(id, missed * KR_POINTS.unseen);
      }
    }
    // Хто промовчав, той так і не наважився
    this.results.push({ round: this.round, win, moles: [...this.moles], gained: Object.fromEntries(this.gained), marks: Object.fromEntries(this.marks) });
    this.enter("reveal", KR_TIMING.reveal, () => {
      if (this.round >= this.rounds) {
        this.awards = this.computeAwards();
        return this.enter("final", null);
      }
      this.deal();
      this.roles();
    });
  }

  private computeAwards(): KrAward[] {
    const out: KrAward[] = [];
    const add = (key: keyof Stats, min: number, emoji: string, title: string, text: (n: number) => string) => {
      let top: [string, number] | null = null;
      for (const [id, s] of this.stats) if (s[key] >= min && (!top || s[key] > top[1])) top = [id, s[key]];
      if (top) out.push({ id: key, emoji, title, playerId: top[0], text: text(top[1]) });
    };
    add("right", 1, "🔎", "Нюх на кротів", (n) => `викрито кротів: ${n}`);
    add("hidden", 2, "🕶️", "Бездоганний костюм", (n) => `не запідозрили разів: ${n}`);
    add("excuses", 1, "📝", "Майстер пояснювальних", (n) => `бригада повірила разів: ${n}`);
    add("tiles", 3, "⛏️", "Копає за трьох", (n) => `покладено тюбінгів: ${n}`);
    add("loot", 1, "🐷", "Своя кишеня ближча", (n) => `знайдено скарбничок: ${n}`);
    add("scolded", 2, "📋", "Дошка ганьби", (n) => `доган: ${n}`);
    add("blasts", 2, "🧨", "Палкі аргументи", (n) => `підірвано тюбінгів: ${n}`);
    return out.slice(0, 5);
  }

  // ---------- Дії гравців ----------

  onAction(id: string, raw: unknown) {
    if (this.over || !this.ids.includes(id) || !raw || typeof raw !== "object") return;
    const a = raw as Record<string, unknown>;
    const who = typeof a.who === "string" && this.ids.includes(a.who) && a.who !== id ? a.who : null;
    switch (a.t) {
      case "aim":
      case "tile":
      case "blast":
      case "scold":
      case "xray":
      case "drop":
        if (this.phase === "turn" && this.turnId === id) this.play(id, a);
        return;
      case "claim":
        if (this.phase === "peek" && this.turnId === id && (a.say === "yes" || a.say === "no" || a.say === "mute")) this.claim(a.say);
        return;
      case "excuse":
        if (this.phase === "excuse" && this.turnId === id && this.options[Number(a.i)]) this.say(Number(a.i));
        return;
      case "judge":
        if (this.phase === "judge" && this.turnId !== id) this.judge(id, a.ok === true);
        return;
      case "sleep":
        if (this.phase === "night") this.choose(id, "sleep");
        return;
      case "watch":
        if (this.phase === "night" && who && id !== this.lead) this.choose(id, who);
        return;
      case "hit": {
        const [x, y] = [Number(a.x), Number(a.y)];
        const c = this.mine.at(x, y);
        if (this.phase === "night" && id === this.lead && c && c.by >= 0) this.choose(id, `${x},${y}`);
        return;
      }
      case "vote":
        if (this.phase === "council" && (who || a.who === null)) this.vote(id, who);
        return;
      case "marks": {
        if (this.phase !== "accuse" || !Array.isArray(a.who)) return;
        const list = [...new Set(a.who)].filter((q): q is string => typeof q === "string" && this.ids.includes(q) && q !== id);
        return this.mark(id, list.slice(0, this.moles.length));
      }
      case "sus": {
        if (!who || this.phase === "final" || this.phase === "reveal" || this.phase === "intro") return;
        const s = this.sus.get(id)!;
        if (!s.delete(who)) s.add(who);
        return this.publish();
      }
    }
  }

  private play(id: string, a: Record<string, unknown>) {
    const card = this.hands.get(id)!.find((c) => c.id === a.card);
    if (!card) return;
    const [x, y] = [Number(a.x), Number(a.y)];
    const brainsSee = (v: number) => {
      for (const q of this.ids) if (q !== id) this.brains.get(q)!.add(id, v);
    };
    switch (a.t) {
      case "aim":
      case "tile": {
        if (card.kind !== "tile" || !Number.isInteger(x) || !Number.isInteger(y)) return;
        const e = krRotate(card.e, Number(a.r) || 0);
        if (!krFits(this.mine, x, y, e)) return;
        if (a.t === "aim") {
          this.aim = { x, y, e, dead: card.dead };
          return this.publish();
        }
        const before = Math.min(...this.mine.distances());
        const { find, opened } = this.mine.place({ x, y, e, dead: card.dead, by: this.ids.indexOf(id), n: this.actId + 1 });
        const step = before - Math.min(...this.mine.distances());
        brainsSee(card.dead ? 1.3 : opened !== null ? -0.6 : step > 0 ? -0.35 : step < 0 ? 0.9 : 0.12);
        const s = this.stats.get(id)!;
        s.tiles++;
        this.spend(card.id);
        if (find?.kind === "chest") {
          s.loot++;
          this.give(id, KR_POINTS.chest);
        }
        if (find?.kind === "coffee") this.again = true;
        this.did({ kind: "tile", x, y, find: find?.kind, opened: opened ?? undefined }, opened !== null ? KR_TIMING.open : undefined);
        const shut = this.mine.hatches.map((h, i) => (h === null ? i : -1)).filter((i) => i >= 0);
        if (find?.kind === "map" && !this.mine.won && shut.length) this.look(id, shut[Math.floor(this.rnd() * shut.length)], "map");
        return;
      }
      case "blast": {
        if (card.kind !== "blast") return;
        const c = this.mine.at(x, y);
        if (!c || c.by < 0) return;
        const before = Math.min(...this.mine.distances());
        this.mine.remove(x, y);
        const step = Math.min(...this.mine.distances()) - before;
        brainsSee(step > 0 ? 1.6 : -0.4);
        this.stats.get(id)!.blasts++;
        this.spend(card.id);
        return this.did({ kind: "blast", x, y });
      }
      case "scold": {
        const who = typeof a.who === "string" && this.ids.includes(a.who) && a.who !== id ? a.who : null;
        if (card.kind !== "scold" || !who || this.blocked.has(who)) return;
        this.blocked.add(who);
        this.stats.get(who)!.scolded++;
        brainsSee(0.15);
        this.spend(card.id);
        return this.did({ kind: "scold", target: who });
      }
      case "xray": {
        const h = Number(a.hatch);
        if (card.kind !== "xray" || this.mine.hatches[h] !== null) return;
        this.spend(card.id);
        this.left--;
        return this.look(id, h, "xray");
      }
      case "drop":
        brainsSee(0.12);
        this.spend(card.id);
        return this.did({ kind: "skip" });
    }
  }

  /** Гравець бачить, що за люком, і вирішує, що сказати бригаді */
  private look(id: string, hatch: number, kind: "xray" | "map") {
    this.peek = hatch;
    this.aim = null;
    this.known.get(id)![hatch] = this.mine.inside[hatch] === -1;
    this.act = { ...(kind === "map" && this.act ? this.act : {}), id: ++this.actId, who: id, kind, hatch };
    this.enter("peek", KR_TIMING.peek, () => this.claim("mute"));
    if (this.auto(id))
      this.later(KR_TIMING.bot * 1.4, () => {
        if (this.phase !== "peek") return;
        const yes = this.known.get(id)![hatch];
        const lie = this.moles.includes(id) && this.rnd() < 0.75;
        this.claim(lie !== yes ? "yes" : "no");
      });
  }

  private claim(say: "yes" | "no" | "mute") {
    const [who, hatch] = [this.turnId!, this.peek!];
    this.peek = null;
    if (say !== "mute") {
      const other = this.claims.find((c) => c.hatch === hatch && c.who !== who && c.yes !== (say === "yes"));
      this.claims = this.claims.filter((c) => !(c.who === who && c.hatch === hatch));
      this.claims.push({ who, hatch, yes: say === "yes" });
      // Хто бачив сам, той упіймає на брехні
      for (const q of this.ids) {
        const own = this.known.get(q)![hatch];
        if (q !== who && own !== undefined) this.brains.get(q)!.add(who, own === (say === "yes") ? -0.6 : 3);
        else if (other && q !== who) this.brains.get(q)!.add(who, 0.4);
      }
    }
    this.show(KR_TIMING.show);
  }

  private view(id: string): BotView {
    return {
      me: this.ids.indexOf(id),
      id,
      mole: this.moles.includes(id),
      mates: this.moles,
      others: this.ids.filter((q) => q !== id),
      hand: this.hands.get(id)!,
      mine: this.mine,
      known: this.known.get(id)!,
      claims: this.claims,
      blocked: [...this.blocked],
      left: this.left,
    };
  }

  private botTurn(id: string) {
    const a = this.brains.get(id)!.turn(this.view(id));
    if (a.t === "tile") {
      // Спершу приміряє, щоб усі бачили
      this.play(id, { ...a, t: "aim" });
      return this.later(KR_TIMING.bot * 0.6, () => this.phase === "turn" && this.turnId === id && this.play(id, a as unknown as Record<string, unknown>));
    }
    this.play(id, a as unknown as Record<string, unknown>);
  }

  // ---------- Службове ----------

  onConnectionChange(id: string) {
    if (this.over || !this.ids.includes(id)) return;
    if (!this.online(id) && this.turnId === id) {
      if (this.phase === "turn") this.later(1500, () => this.phase === "turn" && this.turnId === id && !this.online(id) && this.botTurn(id));
      if (this.phase === "excuse") this.later(1500, () => this.phase === "excuse" && !this.online(id) && this.say(0));
    }
    this.publish();
  }

  private online(id: string) {
    return this.ctx.players().some((p) => p.id === id && p.connected);
  }
  private auto(id: string) {
    return this.ctx.players().every((p) => p.id !== id || p.bot || !p.connected);
  }

  private give(id: string, pts: number) {
    this.ctx.addScore(id, pts);
    this.gained.set(id, (this.gained.get(id) ?? 0) + pts);
  }

  private later(ms: number, fn: () => void) {
    this.side.push(this.ctx.schedule(ms, () => !this.over && fn()));
  }

  /** Усі, хто на зв'язку, відповіли — не чекаємо таймера */
  private maybeDone(list: string[], then: () => void) {
    this.publish();
    if (list.every((id) => this.votes.has(id) || !this.online(id))) this.retime(Math.min(700, (this.timer?.endsAt ?? 0) - this.ctx.now()), then);
  }

  private retime(ms: number, then: () => void) {
    this.cancelTimer?.();
    this.timer = { endsAt: this.ctx.now() + ms, duration: this.timer?.duration ?? ms };
    this.cancelTimer = this.ctx.schedule(ms, then);
    this.publish();
  }

  private enter(phase: KrPhase, ms: number | null, then?: () => void) {
    if (this.over) return;
    this.cancelTimer?.();
    this.cancelTimer = null;
    this.side.forEach((f) => f());
    this.side = [];
    this.phase = phase;
    if (phase === "roles" || phase === "turn" || phase === "accuse") this.votes.clear();
    this.timer = ms === null ? null : { endsAt: this.ctx.now() + ms, duration: ms };
    if (ms !== null && then) this.cancelTimer = this.ctx.schedule(ms, then);
    this.publish();
  }

  private publish() {
    if (this.over) return;
    const m = this.mine;
    const e = this.excuse;
    this.ctx.setPublic({
      phase: this.phase,
      serverNow: this.ctx.now(),
      timer: this.timer,
      round: this.round,
      rounds: this.rounds,
      nights: this.nights,
      order: this.ids,
      moles: this.moles.length,
      cells: m.cells,
      rocks: m.rocks,
      finds: m.finds,
      hatches: m.hatches,
      turn: this.turnId,
      left: Math.max(0, this.left),
      total: this.total,
      blocked: [...this.blocked],
      aim: this.aim,
      act: this.act,
      claims: this.claims,
      sus: this.ids.map((id) => [...this.sus.values()].filter((s) => s.has(id)).length),
      excuse: e && { ...e },
      done: this.phase === "night" ? [...this.choice.keys()] : this.phase === "judge" || this.phase === "council" || this.phase === "accuse" ? [...this.votes.keys()] : [],
      night: { n: this.nightNo, fell: this.fell },
      sentence: this.sentence,
      results: this.results,
      awards: this.awards,
    });
    for (const id of this.ids) this.sendPrivate(id);
  }

  private sendPrivate(id: string) {
    const mole = this.moles.includes(id);
    const secret = this.phase !== "intro";
    const view: KrPrivate = {
      role: secret ? (mole ? "mole" : "crew") : null,
      mates: secret && mole ? this.moles.filter((q) => q !== id) : [],
      hand: this.hands.get(id)!,
      known: this.known.get(id)!,
      peek: this.phase === "peek" && this.turnId === id ? this.peek : null,
      lead: this.phase === "night" && this.lead === id,
      chosen: this.phase === "night" ? (this.choice.get(id) ?? "") : "",
      report: this.phase === "dawn" || this.phase === "council" ? (this.report.get(id) ?? null) : null,
      spied: (this.phase === "dawn" || this.phase === "council") && this.spied.has(id),
      excuses: this.phase === "excuse" && this.turnId === id ? this.options : [],
      vote: this.phase === "judge" || this.phase === "council" ? (this.votes.get(id) ?? (this.votes.has(id) ? "" : null)) : null,
      sus: [...(this.sus.get(id) ?? [])],
      marks: this.marks.get(id) ?? [],
    };
    const key = JSON.stringify(view);
    if (this.sent.get(id) === key) return;
    this.sent.set(id, key);
    this.ctx.setPrivate(id, view);
  }
}

export const kritGame: GameDefinition = {
  info: getGame("krit")!,
  library: ({ adult }) => (adult ? [...EXCUSES, ...EXCUSES_ADULT] : EXCUSES).map((s) => `krit:${s}`),
  create: (ctx) => new KritGame(ctx),
};
