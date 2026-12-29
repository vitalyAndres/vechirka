import {
  getGame,
  TR,
  TR_EXHIBITS,
  TR_POINTS,
  trExhibit,
  trGroups,
  trTeamGuides,
  trWords,
  type TrAward,
  type TrPhase,
  type TrPrivate,
  type TrPublic,
  type TrResult,
  type TrReveal,
} from "@vechirka/shared";
import type { GameContext, GameDefinition, GameInstance } from "../types.ts";
import { unseen } from "../seen.ts";
import { cleanText, normalizeAnswer, shuffle, withAdult } from "../util.ts";
import { trFind, trKnown, trMatch } from "./match.ts";
import { TR_CLOSERS, TR_DODGES, TR_OPENERS, TR_QUESTIONS, TR_QUESTIONS_ADULT, TR_WORD_LINES, TR_WORDS, TR_WORDS_ADULT } from "./content.ts";

/** Тривалості, мс */
export const TR_TIMING = {
  intro: 20_000,
  prep: 35_000,
  talk: 75_000,
  /** «Бігцем» */
  brisk: 45_000,
  /** Одне слово напарника */
  turn: 20_000,
  /** Написати все на клавіатурі */
  guess: 50_000,
  check: 15_000,
  score: 9000,
  /** Скільки гід мусить протриматись, перш ніж утекти */
  least: 15_000,
  bot: 1800,
  /** Репліка бота: розгін і за кожну літеру */
  line: 1500,
  letter: 74,
  /** Питання до бота із зали зачитують уголос */
  ask: 5500,
};
const speed = Number(process.env.GAME_SPEED) || 1;
if (speed !== 1) for (const k of Object.keys(TR_TIMING) as (keyof typeof TR_TIMING)[]) TR_TIMING[k] /= speed;

interface Guide {
  secret: string[];
  bait: string[];
  /** Слово → коли сказано (мс); -1 — згадано вже після екскурсії */
  said: Map<string, number>;
  swap: boolean;
  ready: boolean;
}
/** Аркуш здогадок: у кожного свій, а в командному режимі один на всіх суперників гіда */
interface Sheet {
  ids: string[];
  words: string[];
  by: (string | null)[];
  hold: ({ id: string; at: number } | null)[];
  picks: number[];
  /** Чиєю рукою вписано кожне з picks */
  hand: string[];
  alarms: { at: number; who: string }[];
}
interface Visitor {
  questions: string[];
  asked: string | null;
  /** null — свій для гіда: знає слова й не вгадує */
  sheet: Sheet | null;
  locked: boolean;
  clap: number | null;
  denied: Set<number>;
  fair: boolean;
}
interface Line {
  text: string;
  word?: string;
  /** Перед реплікою хтось із зали питає */
  ask?: boolean;
}
interface Segment {
  who: string;
  ms: number;
  lines?: Line[];
}
interface Stats {
  hidden: number;
  right: number;
  hot: number;
  bait: number;
  clap: number;
}

const wordKey = (w: string) => `tour:w:${w}`;
const exKey = (id: string) => `tour:e:${id}`;
const qKey = (q: string) => `tour:q:${q}`;
const ALL_WORDS = [...TR_WORDS, ...TR_WORDS_ADULT];
const KNOWN = trKnown(ALL_WORDS);
const five = (n: number) => Math.round(n / 5) * 5;

export class TourGame implements GameInstance {
  private phase: TrPhase = "intro";
  private timer: TrPublic["timer"] = null;
  private cancelTimer: (() => void) | null = null;
  private side: (() => void)[] = [];
  private over = false;

  ids: string[] = [];
  private groups: string[][] = [];
  private teams: [string[], string[]] | null = null;
  private teamScore: [number, number] = [0, 0];
  /** Хто проситься в іншу команду */
  private want = new Set<string>();
  private tour = 0;
  private guides = new Map<string, Guide>();
  private visitors = new Map<string, Visitor>();
  private sheets: Sheet[] = [];
  private asks = 0;
  private options: string[] = [];
  private chosen = 0;
  private talker: string | null = null;
  private talkFrom = 0;
  private alarms: TrPublic["alarms"] = [];
  private alarmNo = 0;
  private question: TrPublic["question"] = null;
  private questionNo = 0;
  private line: TrPublic["line"] = null;
  private lineNo = 0;
  private words: string[] = [];
  private reveal: TrReveal | null = null;
  private result: TrResult | null = null;
  private stats = new Map<string, Stats>();
  private awards: TrAward[] = [];
  private sent = new Map<string, string>();
  private dealt = new Set<string>();
  /** Слова поточної екскурсії */
  private hand: string[] = [];
  private shown = new Set<string>();
  private wasAsked = new Set<string>();

  constructor(private ctx: GameContext<TrPublic, TrPrivate>) {}

  private rnd = () => this.ctx.random();
  private one = <T>(list: readonly T[]) => list[Math.floor(this.rnd() * list.length)];

  start() {
    this.ids = shuffle(this.ctx.players().slice(0, TR.maxPlayers).map((p) => p.id), this.rnd);
    for (const id of this.ids) this.stats.set(id, { hidden: 0, right: 0, hot: 0, bait: 0, clap: 0 });
    // Утрьох команд не поділиш — кожен веде сам
    if (this.ctx.mode === "teams" && this.ids.length > 3) this.teams = [this.ids.filter((_, i) => i % 2 === 0), this.ids.filter((_, i) => i % 2 === 1)];
    this.groups = this.teams ? trTeamGuides(this.teams) : trGroups(this.ids, this.ctx.mode === "duo");
    this.enter("intro", TR_TIMING.intro, () => this.prep());
  }

  dispose() {
    this.over = true;
    this.cancelTimer?.();
    this.side.forEach((f) => f());
  }

  // ---------- Перед відкриттям ----------

  private draw(n: number): string[] {
    const free = (w: string) => !this.dealt.has(w);
    const out: string[] = [];
    while (out.length < n) {
      const pool = withAdult(TR_WORDS.filter(free), TR_WORDS_ADULT.filter(free), this.ctx.adult, this.rnd, (w) => !this.ctx.usedContent.has(wordKey(w)));
      const w = shuffle(unseen(this.ctx.usedContent, pool, 1, this.rnd, wordKey), this.rnd)[0];
      this.dealt.add(w);
      // «Сусід» і «голий сусід» в одній екскурсії: хтозна, котрого вгадали
      if (this.hand.some((x) => trMatch(w, x) || trMatch(x, w))) continue;
      this.hand.push(w);
      out.push(w);
    }
    return out;
  }

  /** Гравець проситься в іншу команду: міняється з охочим звідти або з ботом, а в меншу переходить одразу */
  private changeTeam(id: string) {
    const t = this.teams!;
    const mine = t[0].includes(id) ? 0 : 1;
    const other = t[1 - mine];
    if (this.want.delete(id)) return this.publish();
    const mate = other.find((q) => this.want.has(q)) ?? other.find((q) => this.auto(q));
    if (mate || other.length < t[mine].length) {
      t[mine] = t[mine].filter((q) => q !== id);
      t[1 - mine] = [...other.filter((q) => q !== mate), id];
      if (mate) (t[mine].push(mate), this.want.delete(mate));
      this.groups = trTeamGuides(t);
    } else this.want.add(id);
    this.publish();
  }

  private get k() {
    return [...this.guides.values()].reduce((s, g) => s + g.secret.length, 0);
  }

  private prep() {
    const group = this.groups[this.tour++];
    const each = trWords(group.length);
    this.hand = [];
    this.guides = new Map(group.map((id) => [id, { secret: this.draw(each), bait: this.draw(each), said: new Map(), swap: true, ready: false }]));
    const asks = withAdult(TR_QUESTIONS, TR_QUESTIONS_ADULT, this.ctx.adult, this.rnd, (q) => !this.ctx.usedContent.has(qKey(q)));
    const three = () => shuffle(unseen(this.ctx.usedContent, asks.filter((q) => !this.wasAsked.has(q)), 3, this.rnd, qKey), this.rnd).slice(0, 3);
    const own = this.teams?.find((t) => t.includes(group[0])) ?? [];
    const mates = own.filter((id) => !group.includes(id));
    const rivals = this.ids.filter((id) => !group.includes(id) && !mates.includes(id));
    const sheet = (ids: string[]): Sheet => ({ ids, words: Array.from({ length: this.k }, () => ""), by: Array.from({ length: this.k }, () => null), hold: Array.from({ length: this.k }, () => null), picks: [], hand: [], alarms: [] });
    this.sheets = this.teams ? [sheet(rivals)] : rivals.map((id) => sheet([id]));
    this.visitors = new Map([...mates, ...rivals].map((id) => [id, { questions: three(), asked: null, sheet: this.sheets.find((x) => x.ids.includes(id)) ?? null, locked: false, clap: null, denied: new Set(), fair: false }]));
    this.asks = 0;
    const ex = TR_EXHIBITS.filter((e) => !this.shown.has(e.id));
    this.options = shuffle(unseen(this.ctx.usedContent, ex, 2, this.rnd, (e) => exKey(e.id)), this.rnd).slice(0, 2).map((e) => e.id);
    this.options.forEach((id) => this.shown.add(id));
    this.chosen = 0;
    this.talker = null;
    this.alarms = [];
    this.question = null;
    this.line = null;
    this.words = [];
    this.reveal = null;
    this.result = null;
    this.enter("prep", TR_TIMING.prep, () => this.talk());
    for (const id of this.ids)
      if (this.auto(id))
        this.later(TR_TIMING.bot * (1.2 + this.rnd() * 3), () => {
          if (this.phase !== "prep") return;
          const g = this.guides.get(id);
          if (g) {
            if (id === group[0] && this.rnd() < 0.5) this.chosen = 1;
            g.ready = true;
          } else this.visitors.get(id)!.asked = this.one(this.visitors.get(id)!.questions);
          this.maybeTalk();
        });
  }

  /** Гіди готові й зала щось спитала — простирадло геть */
  private maybeTalk() {
    this.publish();
    const go = [...this.guides].every(([id, g]) => g.ready || !this.online(id)) && [...this.visitors].every(([id, v]) => v.asked !== null || !this.online(id));
    if (go) this.retime(Math.min(1200, this.timeLeft()), () => this.talk());
  }

  // ---------- Екскурсія ----------

  /** Що розповідає бот: байка з підставами та приманками впереміш */
  private script(id: string, whole: boolean): Line[] {
    const g = this.guides.get(id)!;
    const facts = shuffle([...trExhibit(this.options[this.chosen])!.facts], this.rnd);
    const forms = shuffle(TR_WORD_LINES, this.rnd);
    const bait = g.bait.slice(0, whole ? 2 : 1);
    const words = shuffle([...g.secret, ...bait], this.rnd).map((word, i): Line => ({ word, text: forms[i].replace("{w}", word) }));
    if (!whole) return words;
    const out: Line[] = [{ text: this.one(TR_OPENERS) }];
    words.forEach((w, i) => {
      if (i % 2 === 0 && facts.length) out.push({ text: facts.pop()! });
      if (i === 2 || i === 4) out.push({ ask: true, text: this.one(TR_DODGES) });
      out.push(w);
    });
    out.push({ text: this.one(TR_CLOSERS) });
    return out;
  }

  private lineMs = (l: Line) => TR_TIMING.line + TR_TIMING.letter * l.text.length + (l.ask ? TR_TIMING.ask : 0);

  private segments(): Segment[] {
    const group = [...this.guides.keys()];
    const bot = (id: string, whole: boolean): Segment => {
      const lines = this.script(id, whole);
      return { who: id, lines, ms: lines.reduce((s, l) => s + this.lineMs(l), 0) };
    };
    if (group.length === 1) return [this.auto(group[0]) ? bot(group[0], true) : { who: group[0], ms: this.ctx.mode === "short" ? TR_TIMING.brisk : TR_TIMING.talk }];
    const out: Segment[] = [];
    for (let r = 0; r < 2; r++)
      for (const id of group) {
        if (!this.auto(id)) out.push({ who: id, ms: TR_TIMING.turn });
        else if (!r) {
          const all = bot(id, false);
          const half = Math.ceil(all.lines!.length / 2);
          for (const lines of [all.lines!.slice(0, half), all.lines!.slice(half)]) if (lines.length) out.push({ who: id, lines, ms: lines.reduce((s, l) => s + this.lineMs(l), 0) });
        }
      }
    // Боти кажуть двома шматками — розкладаємо їх по черзі з людьми
    const first = group.map((id) => out.find((s) => s.who === id)!);
    const second = group.map((id) => out.filter((s) => s.who === id)[1]).filter(Boolean);
    return [...first, ...second];
  }

  private talk() {
    this.ctx.usedContent.add(exKey(this.options[this.chosen]));
    const parts = this.segments();
    const total = parts.reduce((s, p) => s + p.ms, 0);
    this.talker = parts[0].who;
    this.talkFrom = this.ctx.now();
    this.enter("talk", total, () => this.guess());
    let at = 0;
    for (const p of parts) {
      const from = at;
      if (from) this.later(from, () => ((this.talker = p.who), (this.line = null), this.publish()));
      if (p.lines) this.speech(p, from);
      at += p.ms;
    }
    // Людям зала перебиває розповідь двічі, у короткій екскурсії — раз
    if (parts.some((p) => !p.lines)) for (const f of parts.length === 1 && total < TR_TIMING.talk * 0.8 ? [0.45] : [0.32, 0.64]) this.later(total * f, () => (this.ask(), this.publish()));
    // Боти в залі часом гукають навмання
    for (const [id, v] of this.visitors)
      if (v.sheet && this.auto(id) && this.rnd() < 0.5) this.later(total * (0.15 + this.rnd() * 0.75), () => this.alarm(id, v));
  }

  private speech(p: Segment, from: number) {
    let at = from;
    for (const l of p.lines!) {
      let start = at;
      if (l.ask) {
        this.later(at, () => ((this.line = null), this.ask(), this.publish()));
        start += TR_TIMING.ask;
      }
      this.later(start || 1, () => {
        this.line = { n: ++this.lineNo, text: l.text };
        // Слово звучить усередині репліки
        if (l.word) this.later(l.text.length * TR_TIMING.letter * 0.8, () => this.phase === "talk" && this.say(p.who, l.word!));
        this.publish();
      });
      at += this.lineMs(l);
    }
  }

  /** Чергове питання із зали: спершу від живих людей. У командах першими питають суперники, другими — свої */
  private ask() {
    const fresh = [...this.visitors].filter(([, v]) => v.asked && !this.wasAsked.has(v.asked));
    const turn = this.asks++ % 2 === 0;
    const side = fresh.filter(([, v]) => !!v.sheet === turn);
    const left = side.length ? side : fresh;
    const people = left.filter(([id]) => !this.auto(id));
    const from = this.one(people.length ? people : left);
    if (!from) return;
    const text = from[1].asked!;
    this.wasAsked.add(text);
    if (TR_QUESTIONS.includes(text) || TR_QUESTIONS_ADULT.includes(text)) this.ctx.usedContent.add(qKey(text));
    this.question = { n: ++this.questionNo, who: from[0], text };
  }

  /** Позначка «прозвучало»; on замість перемикання, бо в командах гід і свої тиснуть одночасно */
  private say(id: string, w: string, on = true) {
    const g = this.guides.get(id)!;
    if ((!g.secret.includes(w) && !g.bait.includes(w)) || g.said.has(w) === on) return;
    if (!on) g.said.delete(w);
    else {
      g.said.set(w, this.phase === "talk" ? this.ctx.now() : -1);
      if (this.phase === "talk")
        for (const [q, v] of this.visitors) if (v.sheet && this.auto(q) && this.rnd() < 0.3) this.later(TR_TIMING.bot * (0.8 + this.rnd() * 2), () => this.alarm(q, v));
    }
    this.publish();
  }

  private alarm(id: string, v: Visitor) {
    const now = this.ctx.now();
    const s = v.sheet;
    if (this.phase !== "talk" || !s || s.alarms.length >= TR.alarms || now - (s.alarms.at(-1)?.at ?? -1e9) < 1500 / speed) return;
    s.alarms.push({ at: now, who: id });
    this.alarms = [...this.alarms.slice(-9), { n: ++this.alarmNo, who: id }];
    this.publish();
  }

  // ---------- Викриття ----------

  private guess() {
    this.talker = null;
    this.line = null;
    this.question = null;
    this.enter("guess", TR_TIMING.guess, () => this.check());
    for (const [id, v] of this.visitors)
      if (v.sheet && this.auto(id))
        this.later(TR_TIMING.bot * (1.5 + this.rnd() * 4), () => {
          if (this.phase !== "guess") return;
          // Поруч із людьми бот лише допише порожні рядки наприкінці
          if (!v.sheet!.ids.some((q) => !this.auto(q))) this.botGuess(v.sheet!, id);
          v.locked = true;
          if (!this.teams) v.clap = this.rnd() < 0.15 ? 0 : this.rnd() < 0.5 ? 1 : 2;
          this.maybeCheck();
        });
  }

  /** Чи пише в рядку хтось інший */
  private held(s: Sheet, i: number, id: string) {
    const h = s.hold[i];
    return !!h && h.id !== id && this.online(h.id) && this.ctx.now() - h.at < TR.hold;
  }
  /** Задумався посеред рядка — рядок знову вільний для всіх */
  private expire(s: Sheet, i: number) {
    const h = s.hold[i];
    if (!h) return;
    this.later(Math.max(50, h.at + TR.hold - this.ctx.now()), () => {
      const now = s.hold[i];
      if (now?.id !== h.id) return;
      if (now.at !== h.at) return this.expire(s, i);
      s.hold[i] = null;
      this.publish();
    });
  }

  /** Бот чув сказані слова, але підставу від приманки відрізняє так собі, а часом чує те, чого не було */
  private botGuess(s: Sheet, id: string) {
    const heard = [...this.guides.values()].flatMap((g) => [...g.said.keys()].map((w): [string, number] => [w, g.secret.includes(w) ? 1.15 : 1]));
    const wrong = shuffle(TR_WORDS.filter((w) => !this.hand.includes(w)), this.rnd).slice(0, 6).map((w): [string, number] => [w, 0.42]);
    const list = [...heard, ...wrong]
      .filter(([w]) => !s.words.some((x) => x && trMatch(x, w, KNOWN)))
      .map(([w, k]): [string, number] => [w, k * (0.25 + this.rnd())])
      .sort((a, b) => b[1] - a[1]);
    s.words.forEach((w, i) => {
      if (w || !list.length) return;
      s.words[i] = list.shift()![0];
      s.by[i] = id;
    });
  }

  private maybeCheck() {
    this.publish();
    if ([...this.visitors].every(([id, v]) => !v.sheet || (v.locked && (this.teams || v.clap !== null)) || !this.online(id))) this.retime(Math.min(1500, this.timeLeft()), () => this.check());
  }

  private check() {
    const secret: number[] = [];
    const bait: number[] = [];
    const by: Record<number, string> = {};
    this.words = [];
    for (const [kind, out] of [["secret", secret], ["bait", bait]] as const)
      for (const [id, g] of this.guides)
        for (const w of g[kind]) {
          out.push(this.words.length);
          by[this.words.length] = id;
          this.words.push(w);
        }
    this.words.forEach((w) => this.ctx.usedContent.add(wordKey(w)));
    const picks: Record<string, number[]> = Object.fromEntries([...this.visitors].filter(([, v]) => v.sheet).map(([id]) => [id, []]));
    const misses = new Map<string, TrReveal["misses"][number]>();
    for (const s of this.sheets) {
      const bot = s.ids.find((q) => this.auto(q));
      if (bot) this.botGuess(s, bot);
      s.words.forEach((text, i) => {
        if (!text) return;
        const who = s.by[i] ?? s.ids[0];
        const n = trFind(text, this.words, KNOWN);
        if (n < 0) {
          const key = normalizeAnswer(text);
          const m = misses.get(key) ?? { text, who: [] };
          if (!m.who.includes(who)) m.who.push(who);
          misses.set(key, m);
        } else if (!s.picks.includes(n)) {
          s.picks.push(n);
          s.hand.push(who);
          picks[who].push(n);
        }
      });
    }
    this.reveal = { secret, bait, by, said: [], denied: [], picks, misses: [...misses.values()], hot: {} };
    this.judge();
    this.enter("check", TR_TIMING.check, () => this.score());
  }

  /** Що з позначеного гідом справді прозвучало: більшість живої зали може заперечити */
  private judge() {
    const r = this.reveal!;
    const people = [...this.visitors].filter(([id, v]) => v.sheet && !this.auto(id));
    const claimed = [...this.guides.values()].flatMap((g) => [...g.said.keys()]).map((w) => this.words.indexOf(w));
    r.denied = claimed.filter((i) => people.filter(([, v]) => v.denied.has(i)).length > people.length / 2);
    r.said = claimed.filter((i) => !r.denied.includes(i));
    // Тривога поряд зі сказаним таємним словом, яке потім і назвали
    r.hot = {};
    for (const s of this.sheets) {
      const free = [...s.alarms];
      for (const id of s.ids) r.hot[id] = [];
      for (const i of r.secret) {
        const at = this.guides.get(r.by[i])!.said.get(this.words[i]) ?? -1;
        if (at < 0 || !r.said.includes(i) || !s.picks.includes(i)) continue;
        const a = free.findIndex((t) => t.at >= at - TR.hotBefore / speed && t.at <= at + TR.hotAfter / speed);
        if (a >= 0) r.hot[free.splice(a, 1)[0].who].push(i);
      }
    }
  }

  private maybeScore() {
    this.judge();
    this.publish();
    const passed = (this.timer?.duration ?? 0) - this.timeLeft();
    if ([...this.visitors].every(([id, v]) => !v.sheet || v.fair || this.auto(id))) this.retime(Math.min(this.timeLeft(), Math.max(800, TR_TIMING.check * 0.6 - passed)), () => this.score());
  }

  private score() {
    const r = this.reveal!;
    const gained: Record<string, number> = {};
    const sums: [number, number] = [0, 0];
    // Команда бере бали гуртом: у кожного стільки ж, скільки в решти своїх
    const give = (id: string, pts: number) => {
      const p = five(pts);
      const t = this.teams?.findIndex((x) => x.includes(id)) ?? -1;
      if (t >= 0) {
        sums[t] += p;
        this.teamScore[t] += p;
        for (const q of this.teams![t]) {
          gained[q] = (gained[q] ?? 0) + p;
          if (p) this.ctx.addScore(q, p);
        }
        return;
      }
      gained[id] = (gained[id] ?? 0) + p;
      if (p) this.ctx.addScore(id, p);
    };
    const crowd = Math.max(1, this.sheets.length);
    const missed = (i: number) => this.sheets.filter((s) => !s.picks.includes(i)).length / crowd;
    const claps = [...this.visitors.values()].map((v) => v.clap).filter((c): c is number => c !== null);
    const clap = claps.length ? claps.reduce((a, b) => a + b, 0) / claps.length : 0;
    for (const [id, g] of this.guides) {
      const st = this.stats.get(id)!;
      // Напарники мають менше слів, зате кожне дорожче
      const k = 3 / g.secret.length;
      let pts = (clap / 2) * TR_POINTS.clap;
      for (const i of r.secret)
        if (r.by[i] === id && r.said.includes(i)) {
          pts += (TR_POINTS.said + TR_POINTS.hidden * missed(i)) * k;
          if (missed(i) > 0.5) st.hidden++;
        }
      for (const i of r.bait)
        if (r.by[i] === id && r.said.includes(i)) {
          pts += TR_POINTS.bait * (1 - missed(i)) * k;
          st.bait += Math.round((1 - missed(i)) * crowd);
        }
      st.clap = Math.max(st.clap, clap);
      give(id, pts);
    }
    const silent = r.secret.filter((i) => !r.said.includes(i)).length;
    for (const s of this.sheets) {
      let right = 0;
      let hot = 0;
      s.picks.forEach((i, n) => {
        if (!r.secret.includes(i) || !r.said.includes(i)) return;
        right++;
        this.stats.get(s.hand[n])!.right++;
      });
      for (const id of s.ids) {
        hot += r.hot[id].length;
        this.stats.get(id)!.hot += r.hot[id].length;
      }
      give(s.ids[0], right * TR_POINTS.catch + hot * TR_POINTS.hot + silent * TR_POINTS.refund);
    }
    const said = r.secret.filter((i) => r.said.includes(i));
    this.result = { gained, teams: this.teams && sums, clap, said: said.length, total: r.secret.length, hidden: said.filter((i) => missed(i) > 0.5).length };
    this.enter("score", TR_TIMING.score, () => {
      if (this.tour < this.groups.length) return this.prep();
      this.awards = this.computeAwards();
      this.enter("final", null);
    });
  }

  private computeAwards(): TrAward[] {
    const out: TrAward[] = [];
    const add = (key: keyof Stats, min: number, emoji: string, title: string, text: (n: number) => string) => {
      let top: [string, number] | null = null;
      for (const [id, s] of this.stats) if (s[key] >= min && (!top || s[key] > top[1])) top = [id, s[key]];
      if (top) out.push({ id: key, emoji, title, playerId: top[0], text: text(top[1]) });
    };
    add("hidden", 1, "🤫", "І бровою не повести", (n) => `непомічених підстав: ${n}`);
    add("right", 1, "🔎", "Слух як у сторожа", (n) => `упізнано підстав: ${n}`);
    add("hot", 1, "🚨", "Спіймано на слові", (n) => `на гарячому: ${n}`);
    add("bait", 2, "🎣", "Майстер приманок", (n) => `клюнуло разів: ${n}`);
    add("clap", 1.2, "🌟", "Улюбленець зали", () => "найгучніші оплески");
    return out;
  }

  // ---------- Дії гравців ----------

  onAction(id: string, raw: unknown) {
    if (this.over || !raw || typeof raw !== "object") return;
    const a = raw as Record<string, unknown>;
    const g = this.guides.get(id);
    const v = this.visitors.get(id);
    switch (a.t) {
      case "exhibit":
        if (this.phase !== "prep" || !g || id !== this.groups[this.tour - 1][0] || (a.i !== 0 && a.i !== 1)) return;
        this.chosen = a.i;
        return this.publish();
      case "swap": {
        if (this.phase !== "prep" || !g?.swap || typeof a.w !== "string" || !g.secret.includes(a.w)) return;
        g.swap = false;
        g.secret[g.secret.indexOf(a.w)] = this.draw(1)[0];
        return this.publish();
      }
      case "ready":
        if (this.phase !== "prep" || !g) return;
        g.ready = true;
        return this.maybeTalk();
      case "ask": {
        if (this.phase !== "prep" || !v) return;
        const text = typeof a.text === "string" ? cleanText(a.text, 70) : v.questions[Number(a.i)];
        if (!text) return;
        v.asked = text;
        return this.maybeTalk();
      }
      case "said": {
        // Захопився й забув натиснути — можна й одразу після екскурсії. У командах позначають і свої
        const who = g ? id : v && !v.sheet ? [...this.guides.keys()][0] : null;
        if ((this.phase === "talk" || this.phase === "guess") && who && typeof a.w === "string") this.say(who, a.w, a.on !== false);
        return;
      }
      case "end":
        if (this.phase !== "talk" || !g || this.guides.size > 1 || this.ctx.now() - this.talkFrom < TR_TIMING.least) return;
        return this.guess();
      case "alarm":
        if (v) this.alarm(id, v);
        return;
      case "write": {
        const i = Number(a.i);
        if (this.phase !== "guess" || !v?.sheet || (v.locked && !this.teams) || !Number.isInteger(i) || i < 0 || i >= this.k || typeof a.text !== "string") return;
        if (this.held(v.sheet, i, id)) return;
        if (v.sheet.hold[i]) v.sheet.hold[i] = { id, at: this.ctx.now() };
        const text = cleanText(a.text, TR.guess);
        if (text === v.sheet.words[i]) return;
        v.sheet.words[i] = text;
        v.sheet.by[i] = text ? id : null;
        return this.publish();
      }
      case "hold": {
        const i = Number(a.i);
        const s = v?.sheet;
        if (this.phase !== "guess" || !this.teams || !s || !Number.isInteger(i) || i < 0 || i >= this.k || this.held(s, i, id)) return;
        s.hold = s.hold.map((h) => (h?.id === id ? null : h));
        if (a.on !== false) {
          s.hold[i] = { id, at: this.ctx.now() };
          this.expire(s, i);
        }
        return this.publish();
      }
      case "lock":
        if (this.phase !== "guess" || !v?.sheet || (v.locked && !this.teams)) return;
        v.locked = a.on !== false;
        v.sheet.hold = v.sheet.hold.map((h) => (h?.id === id ? null : h));
        return this.maybeCheck();
      case "team":
        if (this.phase === "intro" && this.teams && this.ids.includes(id)) this.changeTeam(id);
        return;
      case "clap":
        if (this.phase !== "guess" || !v || this.teams || (a.v !== 0 && a.v !== 1 && a.v !== 2)) return;
        v.clap = a.v;
        return this.maybeCheck();
      case "deny": {
        const i = Number(a.w);
        if (this.phase !== "check" || !v?.sheet || !this.reveal?.by[i]) return;
        if (!v.denied.delete(i)) v.denied.add(i);
        return this.maybeScore();
      }
      case "fair":
        if (this.phase !== "check" || !v?.sheet) return;
        v.fair = true;
        return this.maybeScore();
    }
  }

  // ---------- Службове ----------

  onConnectionChange(id: string) {
    if (this.over || !this.ids.includes(id)) return;
    if (this.phase === "prep") return this.maybeTalk();
    if (this.phase === "guess") return this.maybeCheck();
    // Гід зник посеред розповіді й не вертається
    if (this.phase === "talk" && this.guides.size === 1 && this.guides.has(id) && !this.online(id)) this.later(8000 / speed, () => this.phase === "talk" && !this.online(id) && this.guess());
    this.publish();
  }

  private online(id: string) {
    return this.ctx.players().some((p) => p.id === id && p.connected);
  }
  private auto(id: string) {
    return this.ctx.players().every((p) => p.id !== id || p.bot || !p.connected);
  }
  private timeLeft() {
    return Math.max(0, (this.timer?.endsAt ?? 0) - this.ctx.now());
  }

  private later(ms: number, fn: () => void) {
    this.side.push(this.ctx.schedule(ms, () => !this.over && fn()));
  }

  private retime(ms: number, then: () => void) {
    this.cancelTimer?.();
    this.timer = { endsAt: this.ctx.now() + ms, duration: this.timer?.duration ?? ms };
    this.cancelTimer = this.ctx.schedule(ms, then);
    this.publish();
  }

  private enter(phase: TrPhase, ms: number | null, then?: () => void) {
    if (this.over) return;
    this.cancelTimer?.();
    this.cancelTimer = null;
    this.side.forEach((f) => f());
    this.side = [];
    this.phase = phase;
    this.timer = ms === null ? null : { endsAt: this.ctx.now() + ms, duration: ms };
    if (ms !== null && then) this.cancelTimer = this.ctx.schedule(ms, then);
    this.publish();
  }

  private done(): string[] {
    const v = [...this.visitors];
    if (this.phase === "prep") return [...[...this.guides].filter(([, g]) => g.ready).map(([id]) => id), ...v.filter(([, x]) => x.asked !== null).map(([id]) => id)];
    if (this.phase === "guess") return v.filter(([, x]) => x.locked).map(([id]) => id);
    return [];
  }

  private publish() {
    if (this.over) return;
    this.ctx.setPublic({
      phase: this.phase,
      serverNow: this.ctx.now(),
      timer: this.timer,
      tour: this.tour,
      tours: this.groups.length,
      order: this.ids,
      guides: [...this.guides.keys()],
      visitors: [...this.visitors.keys()],
      teams: this.teams && { members: this.teams, score: this.teamScore },
      mates: [...this.visitors].filter(([, v]) => !v.sheet).map(([id]) => id),
      talker: this.talker,
      exhibit: this.phase === "intro" || this.phase === "prep" || this.phase === "final" ? null : this.options[this.chosen],
      k: this.k,
      alarms: this.alarms,
      question: this.question,
      line: this.line,
      done: this.done(),
      words: this.words,
      reveal: this.reveal && { ...this.reveal },
      result: this.result,
      awards: this.awards,
    });
    for (const id of this.ids) this.sendPrivate(id);
  }

  private sendPrivate(id: string) {
    const g = this.guides.get(id);
    const v = this.visitors.get(id);
    const first = [...this.guides.values()][0];
    const view: TrPrivate = {
      guide: g ? { options: this.options, chosen: this.chosen, lead: this.groups[this.tour - 1][0] === id, secret: g.secret, bait: g.bait, said: [...g.said.keys()], swap: g.swap, ready: g.ready } : null,
      mate: first && v && !v.sheet ? { secret: first.secret, bait: first.bait, said: [...first.said.keys()] } : null,
      visitor: v
        ? { questions: v.questions, asked: v.asked, alarms: TR.alarms - (v.sheet?.alarms.length ?? 0), sheet: v.sheet?.words ?? [], by: v.sheet?.by ?? [], hold: v.sheet?.hold.map((h) => h?.id ?? null) ?? [], locked: v.locked, clap: v.clap, denied: [...v.denied], fair: v.fair }
        : null,
    };
    const key = JSON.stringify(view);
    if (this.sent.get(id) === key) return;
    this.sent.set(id, key);
    this.ctx.setPrivate(id, JSON.parse(key) as TrPrivate);
  }
}

export const tourGame: GameDefinition = {
  info: getGame("tour")!,
  library: ({ adult }) => [...TR_EXHIBITS.map((e) => exKey(e.id)), ...(adult ? [...TR_WORDS, ...TR_WORDS_ADULT] : TR_WORDS).map(wordKey)],
  create: (ctx) => new TourGame(ctx),
};
