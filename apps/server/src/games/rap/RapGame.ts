import { albOptionSteal, albWordSteal } from "../albatross.ts";
import type { AlbPlan } from "@vechirka/shared";
import {
  RAP_BATTLE_POT,
  RAP_BATTLE_WIN,
  RAP_BEATS,
  RAP_BRAVE_BONUS,
  RAP_CROWD_BONUS,
  RAP_CROWD_LEVEL,
  RAP_CYPHER_VOTE,
  RAP_CYPHER_WIN,
  RAP_FACT_MAX,
  RAP_FEAT_POINTS,
  RAP_GROOVE_NEED,
  RAP_GROOVE_POINTS,
  RAP_LINE_MAX,
  RAP_OHO_MAX,
  RAP_OHO_POINTS,
  RAP_PREFIXES,
  RAP_PREFIX_CHOICES,
  RAP_RHYME_BONUS,
  RAP_SUFFIXES,
  RAP_SUFFIX_CHOICES,
  RAP_VOTE_POINTS,
  RAP_WIN_BONUS,
  RAP_WORD_MAX,
  getGame,
  rapNickOf,
  rapRhymes,
  type RapAction,
  type RapAward,
  type RapBallotItem,
  type RapBar,
  type RapBeatId,
  type RapLine,
  type RapMode,
  type RapNick,
  type RapOption,
  type RapPerformanceView,
  type RapPhase,
  type RapPrivate,
  type RapPublic,
  type RapResultItem,
  type RapRoundInfo,
  type RapTask,
} from "@vechirka/shared";
import type { GameContext, GameDefinition, GameInstance } from "../types.ts";
import { cleanText, shuffle, withAdult } from "../util.ts";
import { RAP_ATTACKS, RAP_ATTACKS_ADULT, RAP_CYPHER, RAP_CYPHER_ADULT, RAP_FACTS, RAP_NO_RHYME, RAP_REPLIES, RAP_REPLIES_ADULT, type RapFactQuestion, type RapOpener } from "./bars.ts";
import { RAP_TEMPLATES, RAP_TEMPLATES_ADULT, type RapTemplate } from "./content.ts";
import { unseen } from "../seen.ts";

/** Тривалості фаз, мс */
export const RAP_TIMING = {
  intro: 12_000,
  nick: 80_000,
  roundIntro: 6000,
  write: 110_000,
  cypher: 80_000,
  attack: 60_000,
  reply: 50_000,
  /** Анонс; за цей час ТВ вантажить голос */
  stage: 4200,
  vote: 25_000,
  result: 9000,
  resultShort: 6500,
  scores: 6000,
  allDoneGrace: 800,
  /** Свій голос: рядок триває щонайменше стільки, або ~85 мс на літеру */
  selfLineMin: 2800,
  selfPerChar: 85,
  /** Голос гри: ~60 мс на літеру й подих */
  ttsPerChar: 60,
  ttsPad: 250,
};

const speed = Number(process.env.GAME_SPEED) || 1;
if (speed !== 1) for (const k of Object.keys(RAP_TIMING) as (keyof typeof RAP_TIMING)[]) RAP_TIMING[k] /= speed;

export const RAP_ROUNDS: RapRoundInfo[] = [
  { kind: "blind", title: "Наосліп", text: "Впиши слова за підказками, а трек складеться сам" },
  { kind: "cypher", title: "Сайфер", text: "Гра кидає рядок, а ви закінчуєте його в риму" },
  { kind: "battle", title: "Батл", text: "Один на один: дис, відповідь і голос залу" },
];

interface Verse {
  author: string;
  template: RapTemplate;
  rival: string | null;
  words: string[] | null;
  /** Гість, що може підмінити одне слово */
  feat: { by: string; index: number; word: string | null } | null;
  /** Слова, які гра підставила сама (гравець не встиг) */
  auto: boolean;
  mode: RapMode | null;
  beat: RapBeatId;
}

/** Рядок, який дописує гравець */
interface Line {
  options: RapOpener[];
  pick: number;
  text: string | null;
  auto: boolean;
}

/** Один вихід на сцену: трек, коло сайферу чи батл */
interface Act {
  members: string[];
  /** Номер зачину в сайфері */
  opener?: number;
}

export class RapGame implements GameInstance {
  private phase: RapPhase = "intro";
  private round = 0;
  private step: 1 | 2 = 1;
  private timer: { endsAt: number; duration: number } | null = null;
  private cancelTimer: (() => void) | null = null;

  private nicks = new Map<string, RapNick>();
  private nickOptions = new Map<string, { prefixes: string[]; suffixes: string[] }>();
  /** Питання досьє й відповіді: null — ще не надіслано */
  private facts = new Map<string, { asked: RapFactQuestion[]; answers: string[] | null }>();
  private verses = new Map<string, Verse>();
  private cypher: RapOpener[] = [];
  /** Рядки гравця: сайфер — два; батл — дис і відповідь */
  private lines = new Map<string, Line[]>();
  private modes = new Map<string, RapMode>();
  private battles: string[][] = [];
  private acts: Act[] = [];
  private actIndex = -1;
  private performance: RapPerformanceView | null = null;
  private performAt = 0;
  private groove = new Map<string, { hits: number; at: number }>();
  /** Ритм залу за кожен трек «Наосліп» — для бонусу автору */
  private crowd = new Map<string, number>();
  private ohoBy = new Map<string, number>();
  private flush: (() => void) | null = null;
  private ballot: (RapBallotItem & { owner: string })[] = [];
  private votes = new Map<string, string[]>();
  private results: RapResultItem[] = [];
  private gained: Record<string, number> = {};
  private errors = new Map<string, string>();
  private stats = new Map<string, Record<"votes" | "rhymes" | "groove" | "brave" | "oho", number>>();
  private awards: RapAward[] = [];

  constructor(private ctx: GameContext<RapPublic, RapPrivate>) {}

  // ---------- Життєвий цикл ----------

  start() {
    this.enter("intro", RAP_TIMING.intro, () => this.startNick());
  }

  dispose() {
    this.cancelTimer?.();
    this.cancelTimer = null;
    this.flush?.();
    this.flush = null;
  }

  private enter(phase: RapPhase, duration: number | null, onTimeout?: () => void) {
    this.cancelTimer?.();
    this.cancelTimer = null;
    this.phase = phase;
    if (duration !== null && onTimeout) {
      this.timer = { endsAt: this.ctx.now() + duration, duration };
      this.cancelTimer = this.ctx.schedule(duration, onTimeout);
    } else {
      this.timer = null;
    }
    this.publish();
  }

  private get roundInfo() {
    return RAP_ROUNDS[this.round - 1] ?? null;
  }

  private get kind() {
    return this.roundInfo?.kind ?? "blind";
  }

  private rnd<T>(list: readonly T[]): T {
    return list[Math.floor(this.ctx.random() * list.length)];
  }

  // ---------- Псевдоніми й досьє ----------

  private startNick() {
    for (const p of this.ctx.players()) {
      this.rollOptions(p.id);
      this.facts.set(p.id, { asked: shuffle(RAP_FACTS, this.ctx.random).slice(0, 2), answers: null });
    }
    this.enter("nick", RAP_TIMING.nick, () => this.finishNick());
  }

  private rollOptions(playerId: string) {
    const prefixes = shuffle(RAP_PREFIXES, this.ctx.random)
      .slice(0, RAP_PREFIX_CHOICES)
      .map((p) => p.id);
    const suffixes = shuffle(RAP_SUFFIXES, this.ctx.random).slice(0, RAP_SUFFIX_CHOICES);
    this.nickOptions.set(playerId, { prefixes, suffixes });
  }

  private nickTaken(text: string, except: string) {
    return [...this.nicks].some(([id, n]) => id !== except && n.text === text);
  }

  /** Тим, хто не обрав, — випадковий вільний псевдонім з їхніх варіантів */
  private autoNick(playerId: string) {
    const opts = this.nickOptions.get(playerId);
    const prefixes = shuffle(opts?.prefixes ?? RAP_PREFIXES.map((p) => p.id), this.ctx.random);
    const suffixes = shuffle([...(opts?.suffixes ?? []), ...RAP_SUFFIXES], this.ctx.random);
    for (const s of suffixes)
      for (const p of prefixes) {
        const nick = rapNickOf(p, s);
        if (nick && !this.nickTaken(nick.text, playerId)) {
          this.nicks.set(playerId, nick);
          return;
        }
      }
  }

  private finishNick() {
    for (const p of this.ctx.players()) if (!this.nicks.has(p.id)) this.autoNick(p.id);
    this.startRound(1);
  }

  private nick(id: string | null) {
    return id ? (this.nicks.get(id) ?? { text: "Хтось", say: "Хтось" }) : null;
  }

  // ---------- Раунди ----------

  private startRound(round: number) {
    this.round = round;
    this.step = 1;
    this.gained = {};
    this.results = [];
    this.verses.clear();
    this.lines.clear();
    this.crowd.clear();
    this.votes.clear();
    this.errors.clear();
    this.battles = [];
    this.ballot = [];
    this.performance = null;
    for (const p of this.ctx.players()) if (!this.nicks.has(p.id)) this.autoNick(p.id);
    // Пари відомі ще до пояснення: ТВ показує, хто проти кого
    if (this.kind === "battle") this.battles = this.pair();
    this.enter("roundIntro", RAP_TIMING.roundIntro, () => this.startWrite());
  }

  /** По двоє; якщо гравців непарно — остання трійка */
  private pair() {
    const ids = shuffle(this.ctx.players().map((p) => p.id), this.ctx.random);
    const out: string[][] = [];
    while (ids.length > 3) out.push(ids.splice(0, 2));
    if (ids.length) out.push(ids);
    return out;
  }

  private startWrite() {
    if (this.kind === "blind") this.startBlind();
    else if (this.kind === "cypher") this.startCypher();
    else this.startAttack();
  }

  /** Свіжі заготовки; якщо гравців більше — повторюємо */
  private take<T extends { id: string }>(base: T[], adult: T[], count: number): T[] {
    const pool = withAdult(base, adult, this.ctx.adult, this.ctx.random, (t) => !this.ctx.usedContent.has(t.id));
    let picked = shuffle(unseen(this.ctx.usedContent, pool, count, this.ctx.random), this.ctx.random).slice(0, count);
    while (picked.length < count) picked = [...picked, ...shuffle(pool, this.ctx.random)].slice(0, count);
    for (const t of picked) this.ctx.usedContent.add(t.id);
    return picked;
  }

  private startBlind() {
    const players = shuffle(this.ctx.players(), this.ctx.random);
    const templates = this.take(RAP_TEMPLATES, RAP_TEMPLATES_ADULT, players.length);
    const beats = shuffle(RAP_BEATS, this.ctx.random);
    players.forEach((p, i) => {
      // Гість — наступний по колу; якщо трек — дис, то він же й суперник: має шанс зіпсувати дис на себе
      const next = players.length > 1 ? players[(i + 1) % players.length].id : null;
      const feat = next ? { by: next, index: Math.floor(this.ctx.random() * templates[i].blanks.length), word: null } : null;
      const rival = templates[i].kind === "diss" ? next : null;
      this.verses.set(p.id, { author: p.id, template: templates[i], rival, words: null, feat, auto: false, mode: null, beat: beats[i % beats.length].id });
    });
    this.enter("write", RAP_TIMING.write, () => this.startShow());
  }

  private startCypher() {
    this.cypher = this.take(RAP_CYPHER, RAP_CYPHER_ADULT, 2);
    for (const p of this.ctx.players()) this.lines.set(p.id, this.cypher.map((o) => ({ options: [o], pick: 0, text: null, auto: false })));
    this.enter("write", RAP_TIMING.cypher, () => this.startShow());
  }

  /** Кого дисить гравець і хто дисить його (у трійці — по колу) */
  private rivalOf(id: string) {
    const b = this.battles.find((x) => x.includes(id));
    return b && b.length > 1 ? b[(b.indexOf(id) + 1) % b.length] : null;
  }

  private attackerOf(id: string) {
    const b = this.battles.find((x) => x.includes(id));
    return b && b.length > 1 ? b[(b.indexOf(id) + b.length - 1) % b.length] : null;
  }

  private factOf(id: string, question: string) {
    const f = this.facts.get(id);
    const i = f?.asked.findIndex((q) => q.id === question) ?? -1;
    return f?.answers?.[i] || null;
  }

  private startAttack() {
    const general = RAP_ATTACKS.filter((o) => !o.fact);
    for (const id of this.battles.flat()) {
      const rival = this.rivalOf(id);
      // Спершу зброя зі справжніх зізнань суперника, решта — загальні зачини
      const personal = rival
        ? shuffle(RAP_FACTS, this.ctx.random)
            .filter((q) => this.factOf(rival, q.id))
            .map((q) => this.rnd(RAP_ATTACKS.filter((o) => o.fact === q.id)))
        : [];
      const options = [...personal, ...this.take(general, RAP_ATTACKS_ADULT, 3 - personal.length)];
      this.lines.set(id, [{ options, pick: 0, text: null, auto: false }]);
    }
    this.enter("write", RAP_TIMING.attack, () => this.startReply());
  }

  private startReply() {
    this.fillLines();
    this.step = 2;
    this.errors.clear();
    for (const list of this.lines.values()) list.push({ options: this.take(RAP_REPLIES, RAP_REPLIES_ADULT, 3), pick: 0, text: null, auto: false });
    this.enter("write", RAP_TIMING.reply, () => this.startShow());
  }

  /** Не встиг — гра дописує сама: спершу готові закінчення, які ще ніхто не взяв */
  private fillLines() {
    const taken = new Set([...this.lines.values()].flat().map((l) => l.text));
    for (const list of this.lines.values())
      for (const l of list) {
        if (l.text) continue;
        const free = (from: string[]) => from.filter((t) => !taken.has(t));
        const o = l.options[l.pick];
        l.text = this.rnd([free(o.finish), free(RAP_NO_RHYME), o.finish].find((x) => x.length)!);
        l.auto = true;
        taken.add(l.text);
      }
  }

  private fillVerses() {
    for (const v of this.verses.values()) {
      if (!v.words) {
        v.words = v.template.blanks.map((b) => this.rnd(b.fallback));
        v.auto = true;
      }
      v.mode ??= "tts";
    }
  }

  /** Слова, що прозвучать на сцені: з підміною гостя */
  private sung(v: Verse) {
    return v.words!.map((w, i) => (v.feat?.word && v.feat.index === i ? v.feat.word : w));
  }

  /** Підставляємо псевдоніми, зізнання і слова в рядок гри */
  private fill(raw: string, me: string, rival: string | null, word: (k: number) => { t: string; f?: boolean } = () => ({ t: "…" })): { line: RapLine; say: string } {
    const line: RapLine = [];
    let say = "";
    const put = (seg: RapLine[number], spoken = seg.t) => {
      line.push(seg);
      say += spoken;
    };
    for (const part of raw.split(/(\{me\}|\{rival\}|\{f\}|\{\d+\})/)) {
      if (!part) continue;
      if (part === "{me}") put({ t: this.nick(me)!.text, n: true }, this.nick(me)!.say);
      else if (part === "{rival}") put({ t: this.nick(rival)?.text ?? "суперник", n: true }, this.nick(rival)?.say ?? "суперник");
      else if (/^\{\d+\}$/.test(part)) {
        const w = word(Number(part.slice(1, -1)) - 1);
        put({ t: w.t, w: true, ...(w.f ? { f: true } : {}) });
      } else put({ t: part });
    }
    return { line, say };
  }

  private titleOf(v: Verse) {
    const rival = v.template.kind === "diss" ? this.nick(v.rival) : null;
    return rival ? `Дис на ${rival.text}` : v.template.title;
  }

  private render(v: Verse) {
    const words = this.sung(v);
    return v.template.lines.map((raw) => this.fill(raw, v.author, v.rival, (k) => ({ t: words[k] ?? "…", f: !!v.feat?.word && v.feat.index === k })));
  }

  /** Зачин із псевдонімом і зізнанням того, про кого він */
  private setup(o: RapOpener, me: string, target: string | null) {
    const fact = o.fact && target ? this.factOf(target, o.fact) : null;
    const [before, after] = o.line.split("{f}");
    if (after === undefined) return this.fill(o.line, me, target);
    const a = this.fill(before, me, target);
    const b = this.fill(after, me, target);
    return { line: [...a.line, { t: fact ?? "щось таке", w: true }, ...b.line], say: `${a.say}${fact ?? "щось таке"}${b.say}` };
  }

  /** На кого спрямовано рядок батлу: дис — на суперника, відповідь — тому, хто дисив */
  private targetOf(id: string, step: number) {
    return step === 0 ? this.rivalOf(id) : this.attackerOf(id);
  }

  private couplet(id: string, step: number): RapLine[] {
    const l = this.lines.get(id)?.[step];
    return l?.text ? [this.setup(l.options[l.pick], id, this.targetOf(id, step)).line, [{ t: l.text, w: true }]] : [];
  }

  private rhymed(l: Line) {
    const o = l.options[l.pick];
    return !l.auto && !!l.text && rapRhymes(l.text, o.ends, o.line);
  }

  // ---------- Виступи ----------

  private startShow() {
    this.actIndex = -1;
    if (this.kind === "blind") {
      this.fillVerses();
      this.acts = shuffle([...this.verses.keys()], this.ctx.random).map((id) => ({ members: [id] }));
    } else {
      this.fillLines();
      this.acts = this.kind === "cypher" ? this.cypher.map((_, opener) => ({ members: shuffle([...this.lines.keys()], this.ctx.random), opener })) : this.battles.map((members) => ({ members }));
    }
    this.nextAct();
  }

  private nextAct() {
    this.actIndex++;
    this.groove.clear();
    this.ohoBy.clear();
    this.votes.clear();
    const act = this.acts[this.actIndex];
    if (!act) return this.kind === "blind" ? this.startVote() : this.showScores();
    this.performance = this.compose(act);
    this.enter("stage", RAP_TIMING.stage, () => {
      this.performAt = this.ctx.now();
      this.enter("perform", this.performance!.duration, () => {
        this.endPerformance();
        if (this.kind === "blind") this.nextAct();
        else this.startVote();
      });
    });
  }

  /** Розкладаємо рядки по долях: такт відліку, далі кожен рядок починається із сильної долі */
  private compose(act: Act): RapPerformanceView {
    const v = this.kind === "blind" ? this.verses.get(act.members[0])! : null;
    const beat = RAP_BEATS.find((b) => b.id === v?.beat) ?? this.rnd(RAP_BEATS);
    const beatMs = 60_000 / beat.bpm / speed;
    let at = 4;
    const bars: RapBar[] = [];
    const add = (by: string | null, text: { line: RapLine; say: string }, mode: RapMode, role: RapBar["role"], rest = 0) => {
      const need = mode === "self" ? Math.max(RAP_TIMING.selfLineMin, text.say.length * RAP_TIMING.selfPerChar) : text.say.length * RAP_TIMING.ttsPerChar + RAP_TIMING.ttsPad;
      // Голос гри трохи прискорюється, щоб улізти в такт, тож пів долі прощаємо
      const beats = Math.max(4, Math.ceil((need / beatMs - 0.5) / 2) * 2);
      bars.push({ by, line: text.line, say: text.say, at: Math.round(at * beatMs), ms: Math.round(beats * beatMs), mode, role, oho: 0 });
      at += beats + rest;
    };
    let title = "";
    if (v) {
      title = this.titleOf(v);
      for (const t of this.render(v)) add(v.author, t, v.mode!, "verse");
    } else if (act.opener !== undefined) {
      title = `Коло ${act.opener + 1}`;
      add(null, this.fill(this.cypher[act.opener].line, "", null), "tts", "setup");
      for (const id of act.members) {
        const text = this.lines.get(id)![act.opener].text!;
        add(null, { line: [{ t: text, w: true }], say: text }, "tts", "punch", 2);
      }
    } else {
      title = act.members.map((id) => this.nick(id)!.text).join(" проти ");
      for (const step of [0, 1])
        for (const id of act.members) {
          const l = this.lines.get(id)![step];
          const mode = this.modes.get(id) ?? "tts";
          add(id, this.setup(l.options[l.pick], id, this.targetOf(id, step)), mode, "setup");
          // Після панча — такт на реакцію залу
          add(id, { line: [{ t: l.text!, w: true }], say: l.text! }, mode, "punch", 4);
        }
    }
    return {
      index: this.actIndex + 1,
      total: this.acts.length,
      kind: this.kind,
      title,
      performers: act.opener === undefined ? act.members : [],
      rival: v?.rival ?? null,
      feat: v?.feat?.word ? v.feat.by : null,
      bars,
      beat: beat.id,
      beatMs,
      duration: Math.round((at + 4) * beatMs),
      hype: 0,
    };
  }

  /** Не публікуємо кожен дотик — раз на чверть секунди */
  private publishSoon() {
    this.flush ??= this.ctx.schedule(250, () => {
      this.flush = null;
      this.publish();
    });
  }

  /** Скільки влучань — повний ритм */
  private get grooveNeed() {
    const p = this.performance!;
    return Math.max(4, Math.floor((p.duration / p.beatMs) * RAP_GROOVE_NEED));
  }

  private grooveOf(id: string) {
    return this.performance ? Math.min(100, Math.round(((this.groove.get(id)?.hits ?? 0) / this.grooveNeed) * 100)) : 0;
  }

  private listeners() {
    return this.ctx.players().filter((p) => p.connected && !this.performance?.performers.includes(p.id));
  }

  private addGroove(id: string) {
    const p = this.performance;
    if (!p || this.phase !== "perform" || p.performers.includes(id)) return;
    const now = this.ctx.now();
    const g = this.groove.get(id) ?? { hits: 0, at: 0 };
    // Одна доля — один плеск, хоч скільки тисни
    if (now - g.at < p.beatMs * 0.6) return;
    this.groove.set(id, { hits: g.hits + 1, at: now });
    const all = this.listeners();
    p.hype = all.length ? Math.round(all.reduce((s, x) => s + this.grooveOf(x.id), 0) / all.length) : 0;
    this.publishSoon();
  }

  private addOho(id: string) {
    const p = this.performance;
    if (!p || this.phase !== "perform" || this.kind !== "battle" || (this.ohoBy.get(id) ?? 0) >= RAP_OHO_MAX) return;
    const t = this.ctx.now() - this.performAt;
    // Останній панч, що вже почався: реакція завжди трохи спізнюється
    const bar = p.bars.filter((b) => b.role === "punch" && b.at <= t).at(-1);
    if (!bar || bar.by === id) return;
    bar.oho++;
    this.ohoBy.set(id, (this.ohoBy.get(id) ?? 0) + 1);
    this.publish();
  }

  private endPerformance() {
    const p = this.performance;
    if (!p) return;
    if (p.kind === "blind") this.crowd.set(p.performers[0], p.hype);
    for (const l of this.listeners()) {
      const k = this.grooveOf(l.id);
      if (k < RAP_CROWD_LEVEL) continue;
      this.gain(l.id, RAP_GROOVE_POINTS);
      this.statsOf(l.id).groove++;
    }
  }

  private gain(id: string, points: number) {
    if (points) this.gained[id] = (this.gained[id] ?? 0) + points;
  }

  // ---------- Голосування ----------

  private get votesEach() {
    return this.kind === "blind" && this.verses.size >= 5 ? 2 : 1;
  }

  /** Двоє на сцені за себе й проти себе не голосують; у трійці голосують усі, але не за себе */
  private canVote(id: string) {
    const act = this.acts[this.actIndex];
    return this.kind !== "battle" || !act || act.members.length > 2 || !act.members.includes(id);
  }

  private votesFor(id: string) {
    return this.canVote(id) ? Math.min(this.votesEach, this.ballot.filter((b) => b.owner !== id).length) : 0;
  }

  /** Западліст: підміняє слово, що пишеться, або ховає чужий варіант на голосуванні */
  albatross(): AlbPlan | null {
    if (this.phase === "write") return albWordSteal(this.ctx, this.timer, (id) => (this.kind === "blind" ? this.verses.get(id)?.words === null : !!this.lines.get(id) && !this.lines.get(id)!.at(-1)!.text));
    if (this.phase === "vote")
      return albOptionSteal(
        this.ctx,
        this.timer,
        (id) => (this.votes.get(id)?.length ?? 0) < this.votesFor(id),
        () => this.ballot.map((b) => (b.author ? this.nick(b.author)!.text : b.lines[0].map((s) => s.t).join(""))),
        (id, i) => this.ballot[i].owner !== id && !(this.votes.get(id) ?? []).includes(this.ballot[i].id),
      );
    return null;
  }

  private startVote() {
    this.performance = this.kind === "battle" ? this.performance : null;
    this.votes.clear();
    const act = this.acts[this.actIndex];
    if (this.kind === "blind")
      this.ballot = this.acts.map(({ members: [id] }) => {
        const v = this.verses.get(id)!;
        // Нагадуємо трек рядком, де є слова гравця
        const lines = this.render(v).map((x) => x.line);
        return { id, owner: id, author: id, title: this.titleOf(v), lines: [lines.find((l) => l.some((s) => s.w)) ?? lines[0]], mode: v.mode! };
      });
    else if (this.kind === "cypher") this.ballot = act.members.map((id, i) => ({ id: `c${i}`, owner: id, author: null, title: "", lines: [[{ t: this.lines.get(id)![act.opener!].text!, w: true }]], mode: "tts" as const }));
    else this.ballot = act.members.map((id) => ({ id, owner: id, author: id, title: "", lines: [...this.couplet(id, 0), ...this.couplet(id, 1)], mode: this.modes.get(id) ?? "tts" }));
    if (this.ctx.players().every((p) => this.votesFor(p.id) === 0)) return this.showResults();
    this.enter("vote", RAP_TIMING.vote, () => this.showResults());
  }

  private showResults() {
    const voters = new Map<string, string[]>(this.ballot.map((b) => [b.id, []]));
    for (const [voter, list] of this.votes) for (const id of list) voters.get(id)?.push(voter);
    const cast = [...voters.values()].reduce((s, v) => s + v.length, 0);
    const max = Math.max(0, ...[...voters.values()].map((v) => v.length));
    const act = this.acts[this.actIndex];
    this.results = this.ballot.map((b) => {
      const vs = voters.get(b.id)!;
      const winner = max > 0 && vs.length === max;
      const v = this.verses.get(b.owner);
      const own = this.kind === "blind" ? [] : this.kind === "cypher" ? [this.lines.get(b.owner)![act.opener!]] : this.lines.get(b.owner)!;
      const rhymes = own.filter((l) => this.rhymed(l)).length;
      const written = this.kind === "blind" ? !v!.auto : own.some((l) => !l.auto);
      const brave = this.kind !== "cypher" && b.mode === "self" && written ? RAP_BRAVE_BONUS : 0;
      const crowd = (this.crowd.get(b.owner) ?? 0) >= RAP_CROWD_LEVEL ? RAP_CROWD_BONUS : 0;
      const cheers = this.kind === "battle" ? this.performance!.bars.filter((x) => x.by === b.owner).reduce((s, x) => s + x.oho, 0) : 0;
      const [each, win] = this.kind === "blind" ? [RAP_VOTE_POINTS, RAP_WIN_BONUS] : this.kind === "cypher" ? [RAP_CYPHER_VOTE, RAP_CYPHER_WIN] : [0, RAP_BATTLE_WIN];
      // У батлі глядачів щоразу різна кількість, тож ділимо сталий банк
      const base = this.kind === "battle" ? (cast ? Math.round((RAP_BATTLE_POT * vs.length) / cast / 10) * 10 : 0) : vs.length * each;
      const rhyme = rhymes * RAP_RHYME_BONUS;
      const oho = cheers * RAP_OHO_POINTS;
      const points = base + (winner ? win : 0) + brave + crowd + rhyme + oho;
      this.gain(b.owner, points);
      const st = this.statsOf(b.owner);
      st.votes += vs.length;
      st.rhymes += rhymes;
      st.oho += cheers;
      if (brave) st.brave++;
      // Гість заробляє на голосах за трек (власний голос не рахується)
      const feat = v?.feat?.word ? { by: v.feat.by, points: vs.filter((x) => x !== v.feat!.by).length * RAP_FEAT_POINTS } : null;
      if (feat) this.gain(feat.by, feat.points);
      return { id: b.id, author: b.owner, title: b.title, lines: b.lines, voters: vs, points, brave, crowd, rhyme, oho, feat, winner };
    });
    this.results.sort((a, b) => b.voters.length - a.voters.length || b.points - a.points);
    const last = this.kind === "blind";
    this.enter("result", last ? RAP_TIMING.result : RAP_TIMING.resultShort, () => (last ? this.showScores() : this.nextAct()));
  }

  private showScores() {
    this.performance = null;
    for (const [pid, pts] of Object.entries(this.gained)) this.ctx.addScore(pid, pts);
    this.enter("scores", RAP_TIMING.scores, () => {
      if (this.round < RAP_ROUNDS.length) this.startRound(this.round + 1);
      else this.finish();
    });
  }

  // ---------- Фінал ----------

  private statsOf(id: string) {
    let st = this.stats.get(id);
    if (!st) this.stats.set(id, (st = { votes: 0, rhymes: 0, groove: 0, brave: 0, oho: 0 }));
    return st;
  }

  private finish() {
    const award = (id: RapAward["id"], key: "votes" | "rhymes" | "groove" | "brave" | "oho", emoji: string, title: string, text: (n: number) => string) => {
      let best: [string, number] | null = null;
      for (const p of this.ctx.players()) {
        const n = this.stats.get(p.id)?.[key] ?? 0;
        if (n > 0 && (!best || n > best[1])) best = [p.id, n];
      }
      if (best) this.awards.push({ id, emoji, title, playerId: best[0], text: text(best[1]) });
    };
    this.awards = [];
    award("hitmaker", "votes", "💿", "Хітмейкер", (n) => `голосів: ${n}`);
    award("rhymer", "rhymes", "✍️", "Майстер рими", (n) => `рим: ${n}`);
    award("oho", "oho", "💥", "Гострий язик", (n) => `«Ого!» від залу: ${n}`);
    award("groove", "groove", "🥁", "Метроном", (n) => `виступів у ритмі: ${n}`);
    award("brave", "brave", "🎙️", "Живий звук", (n) => `виходів власним голосом: ${n}`);
    this.enter("final", null);
  }

  // ---------- Дії гравців ----------

  onAction(playerId: string, raw: unknown) {
    const action = raw as RapAction;
    if (!action || typeof action !== "object") return;
    if (!this.ctx.players().some((p) => p.id === playerId)) return;
    switch (action.type) {
      case "nick":
        if (typeof action.prefix === "string" && typeof action.suffix === "string") this.chooseNick(playerId, action.prefix, action.suffix);
        break;
      case "reroll":
        if (this.phase === "nick" && !this.nicks.has(playerId)) {
          this.rollOptions(playerId);
          this.publish();
        }
        break;
      case "facts":
        if (Array.isArray(action.facts)) this.submitFacts(playerId, action.facts);
        break;
      case "words":
        if (Array.isArray(action.words)) this.submitWords(playerId, action.words);
        break;
      case "feat":
        if (typeof action.word === "string") this.submitFeat(playerId, action.word);
        break;
      case "edit": {
        const v = this.verses.get(playerId);
        if (this.phase !== "write" || !v?.words) return;
        v.words = null;
        v.mode = null;
        this.publish();
        break;
      }
      case "mode":
        if (action.mode === "self" || action.mode === "tts") this.chooseMode(playerId, action.mode);
        break;
      case "beat": {
        const v = this.verses.get(playerId);
        if (this.phase !== "write" || !v || !RAP_BEATS.some((b) => b.id === action.beat)) return;
        v.beat = action.beat;
        this.publish();
        break;
      }
      case "lines":
        if (Array.isArray(action.lines)) this.submitLines(playerId, action.lines, action.mode);
        break;
      case "groove":
        this.addGroove(playerId);
        break;
      case "oho":
        this.addOho(playerId);
        break;
      case "vote":
        if (typeof action.id === "string") this.vote(playerId, action.id);
        break;
    }
  }

  private chooseNick(playerId: string, prefix: string, suffix: string) {
    if (this.phase !== "nick") return;
    const nick = rapNickOf(prefix, suffix);
    if (!nick) return;
    if (this.nickTaken(nick.text, playerId)) {
      this.errors.set(playerId, "Такий псевдонім уже зайнято");
    } else {
      this.errors.delete(playerId);
      this.nicks.set(playerId, nick);
    }
    this.publish();
    this.checkAllDone();
  }

  private submitFacts(playerId: string, raw: unknown[]) {
    const f = this.facts.get(playerId);
    if (this.phase !== "nick" || !f) return;
    f.answers = f.asked.map((_, i) => cleanText(typeof raw[i] === "string" ? (raw[i] as string) : "", RAP_FACT_MAX).replace(/[.,!?…;:]+$/, ""));
    this.publish();
    this.checkAllDone();
  }

  private submitWords(playerId: string, raw: unknown[]) {
    const v = this.verses.get(playerId);
    if (this.phase !== "write" || !v) return;
    const words = v.template.blanks.map((_, i) => cleanText(typeof raw[i] === "string" ? (raw[i] as string) : "", RAP_WORD_MAX));
    if (words.some((w) => !w)) {
      this.errors.set(playerId, "Заповни всі слова");
    } else {
      this.errors.delete(playerId);
      v.words = words;
      v.mode = null;
    }
    this.publish();
  }

  private submitLines(playerId: string, raw: unknown[], mode?: unknown) {
    const list = this.lines.get(playerId);
    if (this.phase !== "write" || !list) return;
    // У батлі дис уже закрито — пишемо лише відповідь
    const open = this.kind === "battle" ? list.slice(-1) : list;
    const next = open.map((l, i) => {
      const x = raw[i] as { pick?: unknown; text?: unknown } | undefined;
      const pick = typeof x?.pick === "number" && l.options[x.pick] ? x.pick : 0;
      return { pick, text: cleanText(typeof x?.text === "string" ? x.text : "", RAP_LINE_MAX) };
    });
    if (next.some((n) => !n.text)) this.errors.set(playerId, "Допиши рядок");
    else {
      this.errors.delete(playerId);
      open.forEach((l, i) => Object.assign(l, next[i]));
      if (mode === "self" || mode === "tts") this.modes.set(playerId, mode);
    }
    this.publish();
    this.checkAllDone();
  }

  private featOf(playerId: string) {
    return [...this.verses.values()].find((v) => v.feat?.by === playerId) ?? null;
  }

  private submitFeat(playerId: string, raw: string) {
    const v = this.featOf(playerId);
    const word = cleanText(raw, RAP_WORD_MAX);
    if (this.phase !== "write" || !v || !word) return;
    v.feat!.word = word;
    this.publish();
  }

  private chooseMode(playerId: string, mode: RapMode) {
    const v = this.verses.get(playerId);
    if (this.phase !== "write" || !v?.words) return;
    v.mode = mode;
    this.modes.set(playerId, mode);
    this.publish();
    this.checkAllDone();
  }

  private vote(playerId: string, id: string) {
    if (this.phase !== "vote" || !this.ballot.some((b) => b.id === id && b.owner !== playerId)) return;
    const mine = this.votes.get(playerId) ?? [];
    const limit = this.votesFor(playerId);
    if (!limit) return;
    if (mine.includes(id)) this.votes.set(playerId, mine.filter((a) => a !== id));
    else if (mine.length < limit) this.votes.set(playerId, [...mine, id]);
    else if (limit === 1) this.votes.set(playerId, [id]);
    else return;
    this.publish();
    this.checkAllDone();
  }

  onConnectionChange() {
    this.checkAllDone();
    this.publish();
  }

  private actorsAndDone(): { actors: string[]; done: string[] } {
    const players = this.ctx.players().map((p) => p.id);
    switch (this.phase) {
      case "nick":
        return { actors: players, done: players.filter((id) => this.nicks.has(id) && (!this.facts.has(id) || this.facts.get(id)!.answers)) };
      case "write": {
        if (this.kind === "blind") {
          const actors = players.filter((id) => this.verses.has(id));
          return { actors, done: actors.filter((id) => this.verses.get(id)!.mode) };
        }
        const actors = players.filter((id) => this.lines.has(id));
        return { actors, done: actors.filter((id) => this.lines.get(id)!.every((l) => l.text)) };
      }
      case "vote": {
        const actors = players.filter((id) => this.votesFor(id) > 0);
        return { actors, done: actors.filter((id) => (this.votes.get(id)?.length ?? 0) >= this.votesFor(id)) };
      }
      default:
        return { actors: [], done: [] };
    }
  }

  private checkAllDone() {
    const next: Partial<Record<RapPhase, () => void>> = {
      nick: () => this.finishNick(),
      write: () => (this.kind === "battle" && this.step === 1 ? this.startReply() : this.startShow()),
      vote: () => this.showResults(),
    };
    const go = next[this.phase];
    if (!go) return;
    const { actors, done } = this.actorsAndDone();
    const connected = new Set(this.ctx.players().filter((p) => p.connected).map((p) => p.id));
    const active = actors.filter((id) => connected.has(id));
    if (active.length === 0 || !active.every((id) => done.includes(id))) return;
    this.cancelTimer?.();
    this.cancelTimer = this.ctx.schedule(RAP_TIMING.allDoneGrace, go);
  }

  private featView(playerId: string): RapPrivate["feat"] {
    const v = this.featOf(playerId);
    if (!v) return null;
    const b = v.template.blanks[v.feat!.index];
    return { nick: this.nick(v.author)!.text, q: b.q, hint: b.hint, word: v.feat!.word, diss: v.template.kind === "diss" };
  }

  private tasksView(id: string): RapTask[] {
    const list = this.lines.get(id) ?? [];
    const battle = this.kind === "battle";
    const from = battle ? list.length - 1 : 0;
    return list.slice(from).map((l, i) => ({
      options: l.options.map((o): RapOption => ({
        id: o.id,
        text: this.setup(o, id, battle ? this.targetOf(id, from + i) : null).line.map((s) => s.t).join(""),
        ends: o.ends,
        hints: o.hints,
      })),
      pick: l.pick,
      text: l.text,
    }));
  }

  // ---------- Публікація стану ----------

  private publish() {
    const { actors, done } = this.actorsAndDone();
    const nicks: Record<string, string> = {};
    const nickSay: Record<string, string> = {};
    for (const [id, n] of this.nicks) {
      nicks[id] = n.text;
      nickSay[id] = n.say;
    }
    const act = this.acts[this.actIndex];
    const judged = this.phase === "vote" || this.phase === "result";
    const live = this.phase === "stage" || this.phase === "perform";

    this.ctx.setPublic({
      phase: this.phase,
      round: this.round,
      totalRounds: RAP_ROUNDS.length,
      timer: this.timer,
      serverNow: this.ctx.now(),
      nicks,
      nickSay,
      actors,
      done,
      roundInfo: this.roundInfo,
      openers: this.phase === "write" && this.kind === "cypher" ? this.cypher.map((o) => o.line) : [],
      battles: this.battles,
      step: this.step,
      performance: live ? this.performance : null,
      opener: judged && this.kind === "cypher" ? this.cypher[act.opener!].line : null,
      ballot: this.phase === "vote" ? this.ballot.map(({ owner: _, ...b }) => b) : [],
      votesEach: this.votesEach,
      results: this.phase === "result" ? this.results : [],
      groove: this.phase === "perform" ? Object.fromEntries(this.listeners().map((p) => [p.id, this.grooveOf(p.id)])) : {},
      gained: this.phase === "scores" ? this.gained : {},
      awards: this.phase === "final" ? this.awards : [],
    });

    const taken = [...this.nicks.values()].map((n) => n.text);
    const writing = this.phase === "write";
    for (const p of this.ctx.players()) {
      const v = writing ? this.verses.get(p.id) : undefined;
      const opts = this.phase === "nick" ? this.nickOptions.get(p.id) : undefined;
      const facts = this.phase === "nick" ? this.facts.get(p.id) : undefined;
      const battle = this.kind === "battle";
      const attacker = battle && writing && this.step === 2 ? this.attackerOf(p.id) : null;
      const rival = battle ? (this.step === 2 ? this.attackerOf(p.id) : this.rivalOf(p.id)) : (v?.rival ?? null);
      this.ctx.setPrivate(p.id, {
        nickOptions: opts
          ? {
              prefixes: opts.prefixes.map((id) => ({ id, text: RAP_PREFIXES.find((x) => x.id === id)!.text })),
              suffixes: opts.suffixes,
            }
          : null,
        takenNicks: this.phase === "nick" ? taken.filter((t) => t !== this.nicks.get(p.id)?.text) : [],
        facts: facts && !facts.answers ? facts.asked.map(({ id, q, hint }) => ({ id, q, hint })) : null,
        blanks: v ? v.template.blanks.map((b, i) => ({ q: b.q, hint: b.hint, value: v.words?.[i] ?? null })) : [],
        verse: v?.words ? { title: this.titleOf(v) } : null,
        mode: v ? v.mode : (this.modes.get(p.id) ?? null),
        beat: v?.beat ?? "boombap",
        feat: v ? this.featView(p.id) : null,
        tasks: writing ? this.tasksView(p.id) : [],
        heard: attacker ? { nick: this.nick(attacker)!.text, lines: this.couplet(attacker, 0) } : null,
        rivalNick: this.nick(rival)?.text ?? null,
        own: this.phase === "vote" ? this.ballot.filter((b) => b.owner === p.id).map((b) => b.id) : [],
        myVotes: this.votes.get(p.id) ?? [],
        ohoLeft: this.kind === "battle" && !this.performance?.performers.every((x) => x === p.id) ? RAP_OHO_MAX - (this.ohoBy.get(p.id) ?? 0) : 0,
        error: this.errors.get(p.id) ?? null,
      });
    }
  }
}

export const rapGame: GameDefinition = {
  info: getGame("rap")!,
  create: (ctx) => new RapGame(ctx),
  library: ({ adult }) =>
    [
      ...RAP_TEMPLATES,
      ...RAP_CYPHER,
      ...RAP_ATTACKS.filter((o) => !o.fact),
      ...RAP_REPLIES,
      ...(adult ? [...RAP_TEMPLATES_ADULT, ...RAP_CYPHER_ADULT, ...RAP_ATTACKS_ADULT, ...RAP_REPLIES_ADULT] : []),
    ].map((t) => t.id),
};
