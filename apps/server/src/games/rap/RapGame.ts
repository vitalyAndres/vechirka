import { albOptionSteal, albWordSteal } from "../albatross.ts";
import type { AlbPlan } from "@vechirka/shared";
import {
  RAP_BRAVE_BONUS,
  RAP_FEAT_POINTS,
  RAP_HYPE_MAX,
  RAP_PREFIXES,
  RAP_PREFIX_CHOICES,
  RAP_SUFFIXES,
  RAP_SUFFIX_CHOICES,
  RAP_VOTE_POINTS,
  RAP_WIN_BONUS,
  RAP_WORD_MAX,
  getGame,
  rapNickOf,
  type RapAction,
  type RapAward,
  type RapLine,
  type RapMode,
  type RapNick,
  type RapPerformanceView,
  type RapPhase,
  type RapPrivate,
  type RapPublic,
  type RapResultItem,
  type RapRoundInfo,
} from "@vechirka/shared";
import type { GameContext, GameDefinition, GameInstance } from "../types.ts";
import { cleanText, shuffle, withAdult } from "../util.ts";
import { RAP_TEMPLATES, RAP_TEMPLATES_ADULT, type RapTemplate } from "./content.ts";
import { unseen } from "../seen.ts";

/** Тривалості фаз, мс */
export const RAP_TIMING = {
  intro: 12_000,
  nick: 45_000,
  roundIntro: 6000,
  write: 120_000,
  stage: 3500,
  vote: 30_000,
  result: 9000,
  scores: 6000,
  allDoneGrace: 800,
  /** Виступ: пауза перед першим рядком і після останнього */
  performLead: 800,
  performTail: 1500,
  /** Свій голос: рядок триває щонайменше стільки, або ~85 мс на літеру */
  selfLineMin: 2800,
  selfPerChar: 85,
  /** Голос гри: ~80 мс на літеру + пауза між рядками */
  ttsPerChar: 80,
  ttsGap: 600,
};

const speed = Number(process.env.GAME_SPEED) || 1;
if (speed !== 1) for (const k of Object.keys(RAP_TIMING) as (keyof typeof RAP_TIMING)[]) RAP_TIMING[k] /= speed;

export const RAP_ROUNDS: RapRoundInfo[] = [
  { kind: "intro", emoji: "🎤", title: "Знайомство", text: "Трек про себе: хто ти, звідки і чим живеш" },
  { kind: "diss", emoji: "🥊", title: "Батл", text: "Дис на суперника. Очки ×2!" },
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
  hype: number;
}

export class RapGame implements GameInstance {
  private phase: RapPhase = "intro";
  private round = 0;
  private timer: { endsAt: number; duration: number } | null = null;
  private cancelTimer: (() => void) | null = null;

  private nicks = new Map<string, RapNick>();
  private nickOptions = new Map<string, { prefixes: string[]; suffixes: string[] }>();
  private verses = new Map<string, Verse>();
  private rivals = new Map<string, string>();
  private order: string[] = [];
  private pIndex = -1;
  private performance: RapPerformanceView | null = null;
  private hypeBy = new Map<string, { n: number; at: number }>();
  private hypeFlush: (() => void) | null = null;
  private votes = new Map<string, string[]>();
  private results: RapResultItem[] = [];
  private gained: Record<string, number> = {};
  private errors = new Map<string, string>();
  private stats = new Map<string, { votes: number; hype: number; brave: number }>();
  private awards: RapAward[] = [];

  constructor(private ctx: GameContext<RapPublic, RapPrivate>) {}

  // ---------- Життєвий цикл ----------

  start() {
    this.enter("intro", RAP_TIMING.intro, () => this.startNick());
  }

  dispose() {
    this.cancelTimer?.();
    this.cancelTimer = null;
    this.hypeFlush?.();
    this.hypeFlush = null;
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

  private get multiplier() {
    return Math.max(1, this.round);
  }

  // ---------- Псевдоніми ----------

  private startNick() {
    for (const p of this.ctx.players()) this.rollOptions(p.id);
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

  // ---------- Раунди ----------

  private startRound(round: number) {
    this.round = round;
    this.gained = {};
    this.results = [];
    this.verses.clear();
    this.rivals.clear();
    this.votes.clear();
    this.errors.clear();
    this.performance = null;
    this.enter("roundIntro", RAP_TIMING.roundIntro, () => this.startWrite());
  }

  private takeTemplates(kind: RapTemplate["kind"], count: number) {
    const pool = withAdult(
      RAP_TEMPLATES.filter((t) => t.kind === kind),
      RAP_TEMPLATES_ADULT.filter((t) => t.kind === kind),
      this.ctx.adult,
      this.ctx.random,
      (t) => !this.ctx.usedContent.has(t.id),
    );
    const fresh = unseen(this.ctx.usedContent, pool, count, this.ctx.random);
    let picked = shuffle(fresh, this.ctx.random).slice(0, count);
    // Гравців більше, ніж заготовок, — повторюємо
    while (picked.length < count) picked = [...picked, ...shuffle(pool, this.ctx.random)].slice(0, count);
    for (const t of picked) this.ctx.usedContent.add(t.id);
    return picked;
  }

  private startWrite() {
    const info = this.roundInfo!;
    const players = shuffle(this.ctx.players(), this.ctx.random);
    for (const p of players) if (!this.nicks.has(p.id)) this.autoNick(p.id);
    const templates = this.takeTemplates(info.kind, players.length);
    players.forEach((p, i) => {
      const rival = info.kind === "diss" && players.length > 1 ? players[(i + 1) % players.length].id : null;
      if (rival) this.rivals.set(p.id, rival);
      // Гість — наступний по колу: у батлі це сам суперник, тож у нього є шанс зіпсувати дис на себе
      const guest = players.length > 1 ? players[(i + 1) % players.length].id : null;
      const feat = guest ? { by: guest, index: Math.floor(this.ctx.random() * templates[i].blanks.length), word: null } : null;
      this.verses.set(p.id, { author: p.id, template: templates[i], rival, words: null, feat, auto: false, mode: null, hype: 0 });
    });
    this.enter("write", RAP_TIMING.write, () => this.startShow());
  }

  /** Не встиг — гра дописує сама і читає голосом */
  private fillMissing() {
    for (const v of this.verses.values()) {
      if (!v.words) {
        v.words = v.template.blanks.map((b) => b.fallback[Math.floor(this.ctx.random() * b.fallback.length)]);
        v.auto = true;
      }
      v.mode ??= "tts";
    }
  }

  /** Слова, що прозвучать на сцені: з підміною гостя */
  private sung(v: Verse) {
    return v.words!.map((w, i) => (v.feat?.word && v.feat.index === i ? v.feat.word : w));
  }

  private nick(id: string | null) {
    return id ? (this.nicks.get(id) ?? { text: "Хтось", say: "Хтось" }) : null;
  }

  /** Підставляємо слова і псевдоніми в заготовку */
  private render(v: Verse, words: (string | null)[]): { title: string; lines: RapLine[]; say: string[] } {
    const me = this.nick(v.author)!;
    const rival = this.nick(v.rival);
    const lines: RapLine[] = [];
    const say: string[] = [];
    for (const raw of v.template.lines) {
      const line: RapLine = [];
      let spoken = "";
      for (const part of raw.split(/(\{me\}|\{rival\}|\{\d+\})/)) {
        if (!part) continue;
        if (part === "{me}") {
          line.push({ t: me.text, n: true });
          spoken += me.say;
        } else if (part === "{rival}") {
          line.push({ t: rival?.text ?? "суперник", n: true });
          spoken += rival?.say ?? "суперник";
        } else if (/^\{\d+\}$/.test(part)) {
          const k = Number(part.slice(1, -1)) - 1;
          const w = words[k] ?? "…";
          const guest = !!v.feat?.word && v.feat.index === k && words !== v.words;
          line.push({ t: w ?? "…", w: true, ...(guest ? { f: true } : {}) });
          spoken += w ?? "";
        } else {
          line.push({ t: part });
          spoken += part;
        }
      }
      lines.push(line);
      say.push(spoken);
    }
    const title = v.template.kind === "diss" && rival ? `Дис на ${rival.text}` : v.template.title;
    return { title, lines, say };
  }

  // ---------- Виступи ----------

  private startShow() {
    this.fillMissing();
    this.order = shuffle([...this.verses.keys()], this.ctx.random);
    this.pIndex = -1;
    this.nextPerformance();
  }

  private nextPerformance() {
    this.pIndex++;
    this.hypeBy.clear();
    const id = this.order[this.pIndex];
    if (!id) return this.startVote();
    const v = this.verses.get(id)!;
    const { title, lines, say } = this.render(v, this.sung(v));
    const lineAt: number[] = [];
    let t = RAP_TIMING.performLead;
    for (const s of say) {
      lineAt.push(Math.round(t));
      t +=
        v.mode === "self"
          ? Math.max(RAP_TIMING.selfLineMin, s.length * RAP_TIMING.selfPerChar)
          : s.length * RAP_TIMING.ttsPerChar + RAP_TIMING.ttsGap;
    }
    const duration = Math.round(t + RAP_TIMING.performTail);
    this.performance = {
      index: this.pIndex + 1,
      total: this.order.length,
      author: id,
      title,
      rival: v.rival,
      feat: v.feat?.word ? v.feat.by : null,
      mode: v.mode!,
      lines,
      say,
      lineAt,
      duration,
      hype: 0,
    };
    this.enter("stage", RAP_TIMING.stage, () => this.enter("perform", duration, () => this.nextPerformance()));
  }

  private addHype(playerId: string) {
    const p = this.performance;
    if (!p || p.author === playerId || (this.phase !== "perform" && this.phase !== "stage")) return;
    const now = this.ctx.now();
    const by = this.hypeBy.get(playerId) ?? { n: 0, at: 0 };
    if (by.n >= RAP_HYPE_MAX || now - by.at < 150) return;
    by.n++;
    by.at = now;
    this.hypeBy.set(playerId, by);
    p.hype++;
    this.verses.get(p.author)!.hype++;
    this.statsOf(p.author).hype++;
    // Не публікуємо кожен дотик — раз на чверть секунди
    this.hypeFlush ??= this.ctx.schedule(250, () => {
      this.hypeFlush = null;
      this.publish();
    });
  }

  // ---------- Голосування ----------

  private get votesEach() {
    return this.verses.size >= 5 ? 2 : 1;
  }

  /** Скільки голосів має віддати гравець: не за себе */
  private votesFor(playerId: string) {
    const options = [...this.verses.keys()].filter((a) => a !== playerId).length;
    return Math.min(this.votesEach, options);
  }

  /** Западліст: підміняє слово в куплеті, що пишеться, або ховає чужий трек на голосуванні */
  albatross(): AlbPlan | null {
    if (this.phase === "write") return albWordSteal(this.ctx, this.timer, (id) => this.verses.get(id)?.words === null);
    if (this.phase === "vote")
      return albOptionSteal(
        this.ctx,
        this.timer,
        (id) => this.verses.has(id) && (this.votes.get(id)?.length ?? 0) < this.votesFor(id),
        () => this.order.map((id) => this.nicks.get(id)?.text ?? ""),
        (id, i) => this.order[i] !== id && !(this.votes.get(id) ?? []).includes(this.order[i]),
      );
    return null;
  }

  private startVote() {
    this.performance = null;
    this.votes.clear();
    if (this.verses.size < 2) return this.showResults();
    this.enter("vote", RAP_TIMING.vote, () => this.showResults());
  }

  private showResults() {
    const mult = this.multiplier;
    const voters = new Map<string, string[]>();
    for (const [voter, list] of this.votes) for (const a of list) voters.set(a, [...(voters.get(a) ?? []), voter]);
    const max = Math.max(0, ...[...this.verses.keys()].map((a) => voters.get(a)?.length ?? 0));
    this.results = [...this.verses.values()].map((v) => {
      const vs = voters.get(v.author) ?? [];
      const winner = max > 0 && vs.length === max;
      const brave = v.mode === "self" && !v.auto ? RAP_BRAVE_BONUS * mult : 0;
      const points = vs.length * RAP_VOTE_POINTS * mult + (winner ? RAP_WIN_BONUS * mult : 0) + brave;
      const st = this.statsOf(v.author);
      st.votes += vs.length;
      if (brave) st.brave++;
      if (points) this.gained[v.author] = (this.gained[v.author] ?? 0) + points;
      // Гість заробляє на голосах за трек (власний голос не рахується)
      const feat = v.feat?.word ? { by: v.feat.by, points: vs.filter((x) => x !== v.feat!.by).length * RAP_FEAT_POINTS * mult } : null;
      if (feat?.points) this.gained[feat.by] = (this.gained[feat.by] ?? 0) + feat.points;
      return { author: v.author, title: this.render(v, v.words!).title, voters: vs, points, brave, feat, winner };
    });
    this.results.sort((a, b) => b.points - a.points || b.voters.length - a.voters.length);
    this.enter("result", RAP_TIMING.result, () => this.showScores());
  }

  private showScores() {
    for (const [pid, pts] of Object.entries(this.gained)) this.ctx.addScore(pid, pts);
    this.enter("scores", RAP_TIMING.scores, () => {
      if (this.round < RAP_ROUNDS.length) this.startRound(this.round + 1);
      else this.finish();
    });
  }

  // ---------- Фінал ----------

  private statsOf(id: string) {
    let st = this.stats.get(id);
    if (!st) this.stats.set(id, (st = { votes: 0, hype: 0, brave: 0 }));
    return st;
  }

  private finish() {
    const best = (key: "votes" | "hype" | "brave") => {
      let winner: [string, number] | null = null;
      for (const p of this.ctx.players()) {
        const v = this.stats.get(p.id)?.[key] ?? 0;
        if (v > 0 && (!winner || v > winner[1])) winner = [p.id, v];
      }
      return winner;
    };
    this.awards = [];
    const hit = best("votes");
    if (hit) this.awards.push({ id: "hitmaker", emoji: "💿", title: "Хітмейкер", playerId: hit[0], text: `голосів: ${hit[1]}` });
    const hype = best("hype");
    if (hype) this.awards.push({ id: "hype", emoji: "🔥", title: "Качає зал", playerId: hype[0], text: `вогників: ${hype[1]}` });
    const brave = best("brave");
    if (brave) this.awards.push({ id: "brave", emoji: "🎙️", title: "Живий звук", playerId: brave[0], text: `треків власним голосом: ${brave[1]}` });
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
      case "words":
        if (Array.isArray(action.words)) this.submitWords(playerId, action.words);
        break;
      case "feat":
        if (typeof action.word === "string") this.submitFeat(playerId, action.word);
        break;
      case "edit":
        this.editWords(playerId);
        break;
      case "mode":
        if (action.mode === "self" || action.mode === "tts") this.chooseMode(playerId, action.mode);
        break;
      case "hype":
        this.addHype(playerId);
        break;
      case "vote":
        if (typeof action.author === "string") this.vote(playerId, action.author);
        break;
    }
  }

  private chooseNick(playerId: string, prefix: string, suffix: string) {
    if (this.phase !== "nick") return;
    const nick = rapNickOf(prefix, suffix);
    if (!nick) return;
    if (this.nickTaken(nick.text, playerId)) {
      this.errors.set(playerId, "Такий псевдонім уже зайнято 😬");
    } else {
      this.errors.delete(playerId);
      this.nicks.set(playerId, nick);
    }
    this.publish();
    this.checkAllDone();
  }

  private submitWords(playerId: string, raw: unknown[]) {
    const v = this.verses.get(playerId);
    if (this.phase !== "write" || !v) return;
    const words = v.template.blanks.map((_, i) => cleanText(typeof raw[i] === "string" ? (raw[i] as string) : "", RAP_WORD_MAX));
    if (words.some((w) => !w)) {
      this.errors.set(playerId, "Заповни всі слова 🙂");
    } else {
      this.errors.delete(playerId);
      v.words = words;
      v.mode = null;
    }
    this.publish();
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

  private editWords(playerId: string) {
    const v = this.verses.get(playerId);
    if (this.phase !== "write" || !v?.words) return;
    v.mode = null;
    this.publish();
  }

  private chooseMode(playerId: string, mode: RapMode) {
    const v = this.verses.get(playerId);
    if (this.phase !== "write" || !v?.words) return;
    v.mode = mode;
    this.publish();
    this.checkAllDone();
  }

  private vote(playerId: string, author: string) {
    if (this.phase !== "vote" || author === playerId || !this.verses.has(author)) return;
    const mine = this.votes.get(playerId) ?? [];
    const limit = this.votesFor(playerId);
    if (mine.includes(author)) this.votes.set(playerId, mine.filter((a) => a !== author));
    else if (mine.length < limit) this.votes.set(playerId, [...mine, author]);
    else if (limit === 1) this.votes.set(playerId, [author]);
    else return;
    this.publish();
    this.checkAllDone();
  }

  onConnectionChange() {
    this.checkAllDone();
    this.publish();
  }

  private actorsAndDone(): { actors: string[]; done: string[] } {
    const players = this.ctx.players();
    switch (this.phase) {
      case "nick":
        return { actors: players.map((p) => p.id), done: players.filter((p) => this.nicks.has(p.id)).map((p) => p.id) };
      case "write": {
        const actors = players.filter((p) => this.verses.has(p.id)).map((p) => p.id);
        return { actors, done: actors.filter((id) => this.verses.get(id)!.mode) };
      }
      case "vote": {
        const actors = players.filter((p) => this.votesFor(p.id) > 0).map((p) => p.id);
        return { actors, done: actors.filter((id) => (this.votes.get(id)?.length ?? 0) >= this.votesFor(id)) };
      }
      default:
        return { actors: [], done: [] };
    }
  }

  private checkAllDone() {
    const next: Partial<Record<RapPhase, () => void>> = {
      nick: () => this.finishNick(),
      write: () => this.startShow(),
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

  // ---------- Публікація стану ----------

  private publish() {
    const { actors, done } = this.actorsAndDone();
    const nicks: Record<string, string> = {};
    const nickSay: Record<string, string> = {};
    for (const [id, n] of this.nicks) {
      nicks[id] = n.text;
      nickSay[id] = n.say;
    }
    const showVerses = this.phase === "vote" || this.phase === "result";

    this.ctx.setPublic({
      phase: this.phase,
      round: this.round,
      totalRounds: RAP_ROUNDS.length,
      multiplier: this.multiplier,
      timer: this.timer,
      serverNow: this.ctx.now(),
      nicks,
      nickSay,
      actors,
      done,
      roundInfo: this.roundInfo,
      rivals: Object.fromEntries(this.rivals),
      performance: this.phase === "stage" || this.phase === "perform" ? this.performance : null,
      ballot: showVerses
        ? this.order
            .map((id) => this.verses.get(id)!)
            .map((v) => {
              const r = this.render(v, this.sung(v));
              return { author: v.author, title: r.title, preview: r.lines[0], mode: v.mode! };
            })
        : [],
      votesEach: this.votesEach,
      results: this.phase === "result" ? this.results : [],
      gained: this.phase === "scores" ? this.gained : {},
      awards: this.phase === "final" ? this.awards : [],
    });

    const taken = [...this.nicks.values()].map((n) => n.text);
    for (const p of this.ctx.players()) {
      const v = this.verses.get(p.id);
      const opts = this.phase === "nick" ? this.nickOptions.get(p.id) : undefined;
      const writing = this.phase === "write" && v;
      this.ctx.setPrivate(p.id, {
        nickOptions: opts
          ? {
              prefixes: opts.prefixes.map((id) => ({ id, text: RAP_PREFIXES.find((x) => x.id === id)!.text })),
              suffixes: opts.suffixes,
            }
          : null,
        takenNicks: this.phase === "nick" ? taken.filter((t) => t !== this.nicks.get(p.id)?.text) : [],
        blanks: writing ? v.template.blanks.map((b, i) => ({ q: b.q, hint: b.hint, value: v.words?.[i] ?? null })) : [],
        verse: writing && v.words ? (({ title, lines }) => ({ title, lines }))(this.render(v, v.words)) : null,
        mode: v?.mode ?? null,
        feat: writing ? this.featView(p.id) : null,
        rivalNick: v?.rival ? (this.nicks.get(v.rival)?.text ?? null) : null,
        myVotes: this.votes.get(p.id) ?? [],
        error: this.errors.get(p.id) ?? null,
      });
    }
  }
}

export const rapGame: GameDefinition = {
  info: getGame("rap")!,
  create: (ctx) => new RapGame(ctx),
  library: ({ adult }) => [...RAP_TEMPLATES, ...(adult ? RAP_TEMPLATES_ADULT : [])].map((t) => t.id),
};
