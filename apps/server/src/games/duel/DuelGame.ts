import { albOptionSteal, albWordSteal } from "../albatross.ts";
import type { AlbPlan } from "@vechirka/shared";
import {
  DUEL_ANSWER_MAX,
  DUEL_ANTICS,
  DUEL_BUBBLE_MAX,
  DUEL_FORFEIT_POINTS,
  DUEL_KNOCKOUT_BONUS,
  DUEL_POINTS,
  DUEL_RULES,
  DUEL_SCENES,
  SHOWDOWN_VOTE_POINTS,
  SHOWDOWN_WIN_BONUS,
  duelRule,
  getGame,
  type DuelAction,
  type DuelAntic,
  type DuelAnticView,
  type DuelAward,
  type DuelMatchupResult,
  type DuelPhase,
  type DuelPromptData,
  type DuelPrivate,
  type DuelPublic,
  type DuelShowdownStep,
  type DuelSide,
} from "@vechirka/shared";
import type { GameContext, GameDefinition, GameInstance, GamePlayer } from "../types.ts";
import { cleanText, shuffle } from "../util.ts";
import { DUEL_PROMPTS, SHOWDOWN_PROMPTS, type DuelPromptContent } from "./content.ts";
import { unseen } from "../seen.ts";

/** Тривалості фаз, мс */
export const DUEL_TIMING = {
  intro: 11_000,
  roundIntro: 7000,
  write: 80_000,
  vote: 20_000,
  result: 8000,
  /** Результат технічної перемоги — коротше, голосування не було */
  forfeitResult: 6000,
  scores: 7500,
  showdownWrite: 50_000,
  showdownVote: 25_000,
  showdownStep: 4500,
  /** Відповідь без голосів показуємо швидше */
  showdownStepEmpty: 3200,
  showdownWinner: 8000,
  allDoneGrace: 800,
};

const speed = Number(process.env.GAME_SPEED) || 1;
if (speed !== 1) for (const k of Object.keys(DUEL_TIMING) as (keyof typeof DUEL_TIMING)[]) DUEL_TIMING[k] /= speed;

/** Два раунди дуелей (очки ×1, ×2), потім фінальна битва всіх проти всіх */
export const DUEL_ROUNDS = 2;
const TOTAL_ROUNDS = DUEL_ROUNDS + 1;
export const SHOWDOWN_ID = "showdown";

interface Matchup {
  id: string;
  text: string;
  /** Умова, якої мусять триматися обидва (з другого раунду) */
  rule: string | null;
  /** Кадр «німого кіно» (другий раунд) */
  scene: string | null;
  authors: [string, string];
  answers: Map<string, string>;
}

interface Showdown {
  text: string;
  answers: Map<string, string>;
  options: { id: string; text: string; author: string }[];
  reveal: { steps: DuelShowdownStep[]; current: number } | null;
}

const round10 = (n: number) => Math.round(n / 10) * 10;

export class DuelGame implements GameInstance {
  private phase: DuelPhase = "intro";
  private round = 1;
  private timer: { endsAt: number; duration: number } | null = null;
  private cancelTimer: (() => void) | null = null;

  private matchups: Matchup[] = [];
  private mIndex = -1;
  private votes = new Map<string, string>(); // виборець → вибір
  /** Суперголос: хто вже витратив свій за гру і хто поставив його в цій дуелі */
  private superUsed = new Set<string>();
  private supers = new Set<string>();
  private antics: [DuelAnticView, DuelAnticView] = [{ n: 0, kind: "jump" }, { n: 0, kind: "jump" }];
  private lastAntic = new Map<string, number>();
  private result: DuelMatchupResult | null = null;
  private showdown: Showdown | null = null;
  private errors = new Map<string, string>();
  private gained: Record<string, number> = {};
  private stats = new Map<string, { votes: number; knockouts: number; zeroVotes: number; antics: number }>();
  private awards: DuelAward[] = [];

  constructor(private ctx: GameContext<DuelPublic, DuelPrivate>) {}

  // ---------- Життєвий цикл ----------

  start() {
    this.enter("intro", DUEL_TIMING.intro, () => this.startRound(1));
  }

  dispose() {
    this.cancelTimer?.();
    this.cancelTimer = null;
  }

  private enter(phase: DuelPhase, duration: number | null, onTimeout?: () => void) {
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

  private get multiplier() {
    return this.round <= DUEL_ROUNDS ? this.round : 1;
  }

  private startRound(round: number) {
    this.round = round;
    this.gained = {};
    this.matchups = [];
    this.showdown = null;
    this.errors.clear();
    const next = round > DUEL_ROUNDS ? () => this.startShowdownWrite() : () => this.startWrite();
    if (round === 1) next();
    else this.enter("roundIntro", DUEL_TIMING.roundIntro, next);
  }

  /** Питання з бази потрібного типу; якщо їх замало — доповнюємо вбудованими */
  private poolOf(kind: DuelPromptData["kind"], need: number): DuelPromptContent[] {
    const fromStore = this.ctx
      .content<DuelPromptData>()
      .filter((c) => c.data.kind === kind)
      .map((c) => ({ id: c.id, text: c.data.text }));
    if (fromStore.length >= need) return fromStore;
    const builtin = kind === "duel" ? DUEL_PROMPTS : SHOWDOWN_PROMPTS;
    return [...fromStore, ...builtin.filter((b) => !fromStore.some((s) => s.id === b.id))];
  }

  /** Беремо невикористані питання; якщо їх забракло — додаємо найдавніші */
  private takeContent(pool: DuelPromptContent[], count: number, filter: (p: DuelPromptContent) => boolean = () => true) {
    const allowed = pool.filter(filter);
    const fresh = unseen(this.ctx.usedContent, allowed, count, this.ctx.random);
    const picked = shuffle(fresh, this.ctx.random).slice(0, count);
    for (const p of picked) this.ctx.usedContent.add(p.id);
    return picked;
  }

  // ---------- Дуелі ----------

  private startWrite() {
    const players = shuffle(this.ctx.players(), this.ctx.random);
    const n = players.length;
    // Кожен гравець отримує два питання: пари (i, i+1) по колу.
    // Другий раунд: приблизно половина дуелей — «німе кіно», решта — питання з умовою.
    const scenes = this.pickScenes(n);
    const rest = this.takeContent(this.poolOf("duel", n), n - scenes.length, n >= 3 ? undefined : (p) => !p.text.includes("{name}"));
    const rules = this.pickRules(n);
    const prompts: (DuelPromptContent & { scene?: string })[] = [];
    // Чергуємо по колу: кожному дістається і кадр, і питання (наскільки ділиться)
    for (let i = 0; i < n; i++) {
      const film = i % 2 === 0 ? scenes.shift() : undefined;
      prompts.push(film ? { ...film, scene: film.id } : (rest.shift() ?? { ...scenes[0], scene: scenes.shift()!.id }));
    }
    const matchups: Matchup[] = prompts.map((p, i) => {
      const a = players[i];
      const b = players[(i + 1) % n];
      const authors = shuffle([a.id, b.id], this.ctx.random) as [string, string];
      return { id: `m${this.round}-${i}`, text: this.fillName(p.text, players, authors), rule: p.scene ? null : (rules[i] ?? null), scene: p.scene ?? null, authors, answers: new Map() };
    });
    this.matchups = this.orderMatchups(shuffle(matchups, this.ctx.random));
    this.enter("write", DUEL_TIMING.write, () => this.startMatchups());
  }

  /** Кадри «німого кіно» для другого раунду. Для перевірок: DUEL_SCENES=goat,ufo (none — без кіно) */
  private pickScenes(n: number) {
    if (this.round < 2) return [];
    const forced = process.env.DUEL_SCENES?.split(",").map((r) => r.trim());
    const pool = DUEL_SCENES.filter((x) => !forced || forced.includes(x.id)).map((x) => ({ id: `scene:${x.id}`, text: x.text }));
    if (!pool.length) return [];
    return this.takeContent(pool, Math.min(pool.length, Math.ceil(n / 2))).map((x) => ({ ...x, id: x.id.slice(6) }));
  }

  /** Перший раунд — без умов, далі в кожної дуелі своя. Для перевірок: DUEL_RULES=two,caps (none — без умов) */
  private pickRules(n: number): (string | null)[] {
    if (this.round < 2) return [];
    const forced = process.env.DUEL_RULES?.split(",").map((r) => r.trim());
    const pool = forced ?? shuffle(DUEL_RULES.map((r) => r.id), this.ctx.random);
    return Array.from({ length: n }, (_, i) => duelRule(pool[i % pool.length])?.id ?? null);
  }

  /** Підставляємо ім'я гравця, який не бере участі в дуелі */
  private fillName(text: string, players: GamePlayer[], authors: string[]) {
    if (!text.includes("{name}")) return text;
    const others = players.filter((p) => !authors.includes(p.id));
    const who = others[Math.floor(this.ctx.random() * others.length)] ?? players[0];
    return text.replaceAll("{name}", who.name);
  }

  /** По змозі не ставимо того самого гравця у дві дуелі поспіль */
  private orderMatchups(list: Matchup[]): Matchup[] {
    const out: Matchup[] = [];
    const rest = [...list];
    while (rest.length) {
      const prev = out[out.length - 1];
      let i = prev ? rest.findIndex((m) => !m.authors.some((a) => prev.authors.includes(a))) : 0;
      if (i < 0) i = 0;
      out.push(rest.splice(i, 1)[0]);
    }
    return out;
  }

  private startMatchups() {
    // Дуелі, де ніхто не відповів, пропускаємо.
    this.matchups = this.matchups.filter((m) => m.answers.size > 0);
    this.mIndex = -1;
    this.nextMatchup();
  }

  private get matchup(): Matchup | undefined {
    return this.matchups[this.mIndex];
  }

  private nextMatchup() {
    this.mIndex++;
    this.votes.clear();
    this.supers.clear();
    this.antics = [{ n: 0, kind: "jump" }, { n: 0, kind: "jump" }];
    this.result = null;
    const m = this.matchup;
    if (!m) return this.showScores();
    if (m.answers.size === 2) this.enter("vote", DUEL_TIMING.vote, () => this.resolveMatchup());
    else this.resolveMatchup();
  }

  /** Западліст: підміняє слово в жарті, що пишеться, або ховає варіант на голосуванні */
  albatross(): AlbPlan | null {
    if (this.phase === "write")
      return albWordSteal(this.ctx, this.timer, (id) => this.matchups.some((m) => m.authors.includes(id) && !m.answers.has(id)));
    if (this.phase === "showdownWrite") return albWordSteal(this.ctx, this.timer, (id) => !!this.showdown && !this.showdown.answers.has(id));
    const m = this.matchup;
    if (this.phase === "vote" && m)
      return albOptionSteal(
        this.ctx,
        this.timer,
        (id) => !m.authors.includes(id) && !this.votes.has(id),
        () => m.authors.map((a) => m.answers.get(a) ?? ""),
      );
    const sd = this.showdown;
    if (this.phase === "showdownVote" && sd)
      return albOptionSteal(
        this.ctx,
        this.timer,
        (id) => !this.votes.has(id),
        () => sd.options.map((o) => o.text),
        (id, i) => sd.options[i].author !== id,
      );
    return null;
  }

  private votersOf(m: Matchup) {
    return this.ctx.players().filter((p) => !m.authors.includes(p.id));
  }

  private resolveMatchup() {
    const m = this.matchup!;
    const mult = this.multiplier;
    const votes: [string[], string[]] = [[], []];
    for (const [voter, choice] of this.votes) votes[Number(choice) as DuelSide].push(voter);
    const has = m.authors.map((a) => m.answers.has(a));
    const forfeit = !has[0] || !has[1];
    const points: [number, number] = [0, 0];
    let winner: DuelSide | null = null;
    let knockout = false;

    if (forfeit) {
      winner = has[0] ? 0 : 1;
      points[winner] = DUEL_FORFEIT_POINTS * mult;
    } else {
      const weight = votes.map((list) => list.reduce((sum, id) => sum + (this.supers.has(id) ? 2 : 1), 0));
      const total = weight[0] + weight[1];
      if (total > 0) {
        for (const s of [0, 1] as const) points[s] = round10((DUEL_POINTS * mult * weight[s]) / total);
        if (weight[0] !== weight[1]) winner = weight[0] > weight[1] ? 0 : 1;
        knockout = votes[0].length + votes[1].length >= 2 && (votes[0].length === 0 || votes[1].length === 0);
        if (knockout && winner !== null) points[winner] += DUEL_KNOCKOUT_BONUS * mult;
        for (const s of [0, 1] as const) {
          const st = this.statsOf(m.authors[s]);
          st.votes += votes[s].length;
          if (votes[s].length === 0) st.zeroVotes++;
        }
        if (knockout && winner !== null) this.statsOf(m.authors[winner]).knockouts++;
      }
    }

    for (const s of [0, 1] as const) {
      if (points[s]) this.gained[m.authors[s]] = (this.gained[m.authors[s]] ?? 0) + points[s];
    }
    this.result = { authors: m.authors, votes, supers: [...this.supers], points, winner, knockout, forfeit };
    this.enter("result", forfeit ? DUEL_TIMING.forfeitResult : DUEL_TIMING.result, () => this.nextMatchup());
  }

  private showScores() {
    for (const [pid, pts] of Object.entries(this.gained)) this.ctx.addScore(pid, pts);
    this.enter("scores", DUEL_TIMING.scores, () => {
      if (this.round < TOTAL_ROUNDS) this.startRound(this.round + 1);
      else this.finish();
    });
  }

  // ---------- Фінальна битва ----------

  private startShowdownWrite() {
    const [prompt] = this.takeContent(this.poolOf("showdown", 1), 1);
    this.showdown = { text: prompt.text, answers: new Map(), options: [], reveal: null };
    this.enter("showdownWrite", DUEL_TIMING.showdownWrite, () => this.startShowdownVote());
  }

  private startShowdownVote() {
    const sd = this.showdown!;
    sd.options = shuffle(
      [...sd.answers].map(([author, text], i) => ({ id: `o${i}`, text, author })),
      this.ctx.random,
    );
    this.votes.clear();
    if (sd.options.length < 2) return this.startShowdownReveal();
    this.enter("showdownVote", DUEL_TIMING.showdownVote, () => this.startShowdownReveal());
  }

  private startShowdownReveal() {
    const sd = this.showdown!;
    if (sd.options.length === 0) return this.showScores();
    const votersOf = (id: string) => [...this.votes].filter(([, c]) => c === id).map(([v]) => v);
    const counts = sd.options.map((o) => votersOf(o.id).length);
    const max = Math.max(...counts);
    const steps: DuelShowdownStep[] = sd.options.map((o, i) => {
      const winner = max > 0 ? counts[i] === max : sd.options.length === 1;
      return {
        optionId: o.id,
        text: o.text,
        author: o.author,
        voters: votersOf(o.id),
        points: counts[i] * SHOWDOWN_VOTE_POINTS + (winner ? SHOWDOWN_WIN_BONUS : 0),
        winner,
      };
    });
    // Від найменш до найбільш популярної — переможці наприкінці.
    steps.sort((a, b) => Number(a.winner) - Number(b.winner) || a.voters.length - b.voters.length);
    for (const s of steps) {
      if (s.points) this.gained[s.author] = (this.gained[s.author] ?? 0) + s.points;
      this.statsOf(s.author).votes += s.voters.length;
    }
    sd.reveal = { steps, current: 0 };
    this.showShowdownStep();
  }

  private showShowdownStep() {
    const r = this.showdown!.reveal!;
    const step = r.steps[r.current];
    const duration = step.winner
      ? DUEL_TIMING.showdownWinner
      : step.voters.length
        ? DUEL_TIMING.showdownStep
        : DUEL_TIMING.showdownStepEmpty;
    this.enter("showdownReveal", duration, () => {
      if (r.current < r.steps.length - 1) {
        r.current++;
        this.showShowdownStep();
      } else {
        this.showScores();
      }
    });
  }

  // ---------- Фінал ----------

  private statsOf(id: string) {
    let st = this.stats.get(id);
    if (!st) this.stats.set(id, (st = { votes: 0, knockouts: 0, zeroVotes: 0, antics: 0 }));
    return st;
  }

  private finish() {
    const best = (key: "votes" | "knockouts" | "zeroVotes" | "antics") => {
      let winner: [string, number] | null = null;
      for (const p of this.ctx.players()) {
        const v = this.stats.get(p.id)?.[key] ?? 0;
        if (v > 0 && (!winner || v > winner[1])) winner = [p.id, v];
      }
      return winner;
    };
    this.awards = [];
    const fav = best("votes");
    if (fav) this.awards.push({ id: "favorite", emoji: "👏", title: "Улюбленець залу", playerId: fav[0], text: `голосів: ${fav[1]}` });
    const ko = best("knockouts");
    if (ko) this.awards.push({ id: "knockout", emoji: "💥", title: "Розгромник", playerId: ko[0], text: `розгромів: ${ko[1]}` });
    const under = best("zeroVotes");
    if (under)
      this.awards.push({ id: "underrated", emoji: "🧐", title: "Недооцінений геній", playerId: under[0], text: `відповідей без голосів: ${under[1]}` });
    const dancer = best("antics");
    if (dancer && dancer[1] >= 5) this.awards.push({ id: "dancer", emoji: "🕺", title: "Цвях програми", playerId: dancer[0], text: `викрутасів у мішку: ${dancer[1]}` });
    this.enter("final", null);
  }

  // ---------- Дії гравців ----------

  onAction(playerId: string, raw: unknown) {
    const action = raw as DuelAction;
    if (!action || typeof action !== "object") return;
    if (!this.ctx.players().some((p) => p.id === playerId)) return;

    if (action.type === "answer" && typeof action.text === "string" && typeof action.promptId === "string") {
      this.submitAnswer(playerId, action.promptId, action.text);
    } else if (action.type === "vote" && typeof action.choice === "string") {
      this.submitVote(playerId, action.choice, action.super === true);
    } else if (action.type === "antic" && DUEL_ANTICS.includes(action.kind)) {
      this.doAntic(playerId, action.kind);
    }
  }

  /** Викрутаси в мішку: зал бачить, як мішок скаче, але не знає, хто там */
  private doAntic(playerId: string, kind: DuelAntic) {
    const m = this.matchup;
    const side = m && this.phase === "vote" ? m.authors.indexOf(playerId) : -1;
    if (side < 0 || this.ctx.now() - (this.lastAntic.get(playerId) ?? -Infinity) < 450) return;
    this.lastAntic.set(playerId, this.ctx.now());
    this.antics[side] = { n: this.antics[side].n + 1, kind };
    this.statsOf(playerId).antics++;
    this.publish();
  }

  private submitAnswer(playerId: string, promptId: string, rawText: string) {
    let target: Map<string, string> | undefined;
    let rule: string | null = null;
    let max = DUEL_ANSWER_MAX;
    if (this.phase === "write") {
      const m = this.matchups.find((m) => m.id === promptId && m.authors.includes(playerId));
      target = m?.answers;
      rule = m?.rule ?? null;
      if (m?.scene) max = DUEL_BUBBLE_MAX;
    } else if (this.phase === "showdownWrite" && promptId === SHOWDOWN_ID) {
      target = this.showdown?.answers;
    }
    if (!target) return;
    const text = cleanText(rawText, max);
    if (!text) {
      this.errors.set(playerId, "Напиши хоч щось 🙂");
    } else if (rule && !duelRule(rule)!.ok(text)) {
      this.errors.set(playerId, duelRule(rule)!.error);
    } else {
      this.errors.delete(playerId);
      target.set(playerId, text);
    }
    this.publish();
    this.checkAllDone();
  }

  private submitVote(playerId: string, choice: string, boost: boolean) {
    if (this.votes.has(playerId)) return;
    if (this.phase === "vote") {
      const m = this.matchup;
      if (!m || m.authors.includes(playerId) || (choice !== "0" && choice !== "1")) return;
    } else if (this.phase === "showdownVote") {
      const option = this.showdown?.options.find((o) => o.id === choice);
      if (!option || option.author === playerId) return;
    } else return;
    this.votes.set(playerId, choice);
    if (boost && this.phase === "vote" && !this.superUsed.has(playerId)) {
      this.superUsed.add(playerId);
      this.supers.add(playerId);
    }
    this.publish();
    this.checkAllDone();
  }

  onConnectionChange() {
    this.checkAllDone();
    this.publish();
  }

  /** Хто має діяти в поточній фазі і хто вже зробив це */
  private actorsAndDone(): { actors: string[]; done: string[] } {
    const players = this.ctx.players();
    switch (this.phase) {
      case "write": {
        const actors = players.filter((p) => this.matchups.some((m) => m.authors.includes(p.id)));
        const done = actors.filter((p) => this.matchups.every((m) => !m.authors.includes(p.id) || m.answers.has(p.id)));
        return { actors: actors.map((p) => p.id), done: done.map((p) => p.id) };
      }
      case "showdownWrite":
        return { actors: players.map((p) => p.id), done: players.filter((p) => this.showdown?.answers.has(p.id)).map((p) => p.id) };
      case "vote": {
        const actors = this.matchup ? this.votersOf(this.matchup).map((p) => p.id) : [];
        return { actors, done: actors.filter((id) => this.votes.has(id)) };
      }
      case "showdownVote": {
        const options = this.showdown?.options ?? [];
        // Голосує кожен, у кого є за кого голосувати (тобто не лише за себе).
        const actors = players.filter((p) => options.some((o) => o.author !== p.id)).map((p) => p.id);
        return { actors, done: actors.filter((id) => this.votes.has(id)) };
      }
      default:
        return { actors: [], done: [] };
    }
  }

  /** Коли всі підключені учасники фази готові — не чекаємо таймера */
  private checkAllDone() {
    const next: Partial<Record<DuelPhase, () => void>> = {
      write: () => this.startMatchups(),
      vote: () => this.resolveMatchup(),
      showdownWrite: () => this.startShowdownVote(),
      showdownVote: () => this.startShowdownReveal(),
    };
    const go = next[this.phase];
    if (!go) return;
    const { actors, done } = this.actorsAndDone();
    const connected = new Set(this.ctx.players().filter((p) => p.connected).map((p) => p.id));
    const active = actors.filter((id) => connected.has(id));
    if (active.length === 0) return;
    if (!active.every((id) => done.includes(id))) return;
    this.cancelTimer?.();
    this.cancelTimer = this.ctx.schedule(DUEL_TIMING.allDoneGrace, go);
  }

  // ---------- Публікація стану ----------

  private publish() {
    const m = this.matchup;
    const sd = this.showdown;
    const { actors, done } = this.actorsAndDone();
    const inMatchup = (this.phase === "vote" || this.phase === "result") && m;
    const inShowdown = this.phase === "showdownWrite" || this.phase === "showdownVote" || this.phase === "showdownReveal";

    this.ctx.setPublic({
      phase: this.phase,
      round: this.round,
      totalRounds: TOTAL_ROUNDS,
      multiplier: this.multiplier,
      timer: this.timer,
      done,
      actors,
      matchup: inMatchup
        ? {
            index: this.mIndex + 1,
            total: this.matchups.length,
            rule: m.rule,
            scene: m.scene,
            antics: [{ ...this.antics[0] }, { ...this.antics[1] }],
            prompt: m.text,
            answers: [m.answers.get(m.authors[0]) ?? null, m.answers.get(m.authors[1]) ?? null],
            voters: this.votersOf(m).map((p) => p.id),
            result: this.phase === "result" ? this.result : null,
          }
        : null,
      showdown:
        inShowdown && sd
          ? {
              prompt: sd.text,
              options: this.phase === "showdownWrite" ? [] : sd.options.map(({ id, text }) => ({ id, text })),
              reveal: this.phase === "showdownReveal" ? sd.reveal : null,
            }
          : null,
      gained: this.phase === "scores" ? this.gained : {},
      awards: this.phase === "final" ? this.awards : [],
      serverNow: this.ctx.now(),
    });

    for (const p of this.ctx.players()) {
      let prompts: DuelPrivate["prompts"] = [];
      if (this.phase === "write") {
        prompts = this.matchups
          .filter((x) => x.authors.includes(p.id))
          .map((x) => ({ id: x.id, text: x.text, rule: x.rule, scene: x.scene, answer: x.answers.get(p.id) ?? null }));
      } else if (this.phase === "showdownWrite" && sd) {
        prompts = [{ id: SHOWDOWN_ID, text: sd.text, rule: null, scene: null, answer: sd.answers.get(p.id) ?? null }];
      }
      this.ctx.setPrivate(p.id, {
        prompts,
        myVote: this.votes.get(p.id) ?? null,
        superLeft: !this.superUsed.has(p.id),
        superVote: this.supers.has(p.id),
        myOptionId: sd?.options.find((o) => o.author === p.id)?.id ?? null,
        error: this.errors.get(p.id) ?? null,
      });
    }
  }
}

export const duelGame: GameDefinition = {
  info: getGame("duel")!,
  create: (ctx) => new DuelGame(ctx),
  library: ({ stored }) => stored(),
};
