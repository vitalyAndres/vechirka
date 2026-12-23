import { albHasTime, albVictim, albWordSteal } from "../albatross.ts";
import type { AlbPlan } from "@vechirka/shared";
import {
  EMOJI_ALL,
  EMOJI_AUTHOR_POINTS,
  EMOJI_FIRST_BONUS,
  EMOJI_GUESS_MAX,
  EMOJI_GUESS_MAX_POINTS,
  EMOJI_GUESS_MIN_POINTS,
  EMOJI_MAX,
  getGame,
  type EmojiAction,
  type EmojiAward,
  type EmojiPhase,
  type EmojiPrivate,
  type EmojiPublic,
  type EmojiSolver,
} from "@vechirka/shared";
import type { GameContext, GameDefinition, GameInstance } from "../types.ts";
import { cleanText, closeEnough, editDistance, normalizeAnswer, shuffle, withAdult } from "../util.ts";
import { EMOJI_TITLES, EMOJI_TITLES_ADULT, type EmojiTitle } from "./content.ts";
import { unseen } from "../seen.ts";

/** Тривалості фаз, мс */
export const EMOJI_TIMING = {
  intro: 10_000,
  compose: 75_000,
  guess: 50_000,
  reveal: 7000,
  /** Ребуса не склали — коротко пояснюємо й ідемо далі */
  revealEmpty: 4000,
  scores: 6000,
  allDoneGrace: 1200,
  /** Частка часу, після якої відкриваємо перші літери слів, і ще кілька */
  hint1: 0.4,
  hint2: 0.7,
};

const speed = Number(process.env.GAME_SPEED) || 1;
if (speed !== 1)
  for (const k of ["intro", "compose", "guess", "reveal", "revealEmpty", "scores", "allDoneGrace"] as const) EMOJI_TIMING[k] /= speed;

const round10 = (n: number) => Math.round(n / 10) * 10;

/** Маска назви: літери прихованих позицій — «_», решта як є */
export function maskTitle(title: string, level: 0 | 1 | 2): string {
  let wordPos = 0;
  return [...title]
    .map((ch) => {
      if (!/\p{L}/u.test(ch)) {
        wordPos = 0;
        return ch;
      }
      const pos = wordPos++;
      if (level >= 1 && pos === 0) return ch;
      if (level >= 2 && pos % 3 === 0) return ch;
      return "_";
    })
    .join("");
}

export class EmojiGame implements GameInstance {
  private phase: EmojiPhase = "intro";
  private timer: { endsAt: number; duration: number } | null = null;
  private cancelTimer: (() => void) | null = null;
  private cancelHints: (() => void)[] = [];

  /** Ребуси цього кола: складають усі разом */
  private works = new Map<string, { title: EmojiTitle; draft: string[]; ready: boolean; skipped: boolean }>();
  private queue: string[] = [];
  private author: string | null = null;
  private lap = 0;
  private laps = 1;
  private turn = 0;
  private boosted = false;
  private title: EmojiTitle | null = null;
  private pool: EmojiTitle[] | null = null;
  private emojis: string[] = [];
  private hintLevel: 0 | 1 | 2 = 0;
  private guessStart = 0;
  private solvers: EmojiSolver[] = [];
  private misses: { id: string; text: string; n: number }[] = [];
  private close = new Set<string>();
  private lastGuess = new Map<string, string>();
  private errors = new Map<string, string>();
  private authorPoints = 0;
  private gained: Record<string, number> = {};
  private stats = new Map<string, { firsts: number; author: number; misses: number }>();
  private awards: EmojiAward[] = [];

  constructor(private ctx: GameContext<EmojiPublic, EmojiPrivate>) {}

  start() {
    // Менша компанія — кожен складає ребус двічі
    this.laps = this.ctx.players().length >= 5 ? 1 : 2;
    this.enter("intro", EMOJI_TIMING.intro, () => this.nextLap());
  }

  dispose() {
    this.cancelTimer?.();
    this.cancelTimer = null;
    for (const c of this.cancelHints) c();
    this.cancelHints = [];
  }

  private enter(phase: EmojiPhase, duration: number | null, onTimeout?: () => void) {
    this.cancelTimer?.();
    this.cancelTimer = null;
    this.phase = phase;
    if (duration !== null && onTimeout) {
      this.timer = { endsAt: this.ctx.now() + duration, duration };
      this.cancelTimer = this.ctx.schedule(duration, onTimeout);
    } else this.timer = null;
    this.publish();
  }

  private takeTitle(): EmojiTitle {
    const all = (this.pool ??= withAdult(EMOJI_TITLES, EMOJI_TITLES_ADULT, this.ctx.adult, this.ctx.random, (t) => !this.ctx.usedContent.has(t.id)));
    const busy = new Set([...this.works.values()].map((w) => w.title.id));
    const fresh = unseen(this.ctx.usedContent, all.filter((t) => !busy.has(t.id)), 1, this.ctx.random);
    const t = fresh[Math.floor(this.ctx.random() * fresh.length)];
    this.ctx.usedContent.add(t.id);
    return t;
  }

  // ---------- Хід ----------

  /** Нове коло: кожен отримує свою назву, складають усі одночасно */
  private nextLap() {
    if (++this.lap > this.laps) return this.finish();
    this.author = null;
    this.title = null;
    this.emojis = [];
    this.solvers = [];
    this.works.clear();
    for (const p of this.ctx.players()) this.works.set(p.id, { title: this.takeTitle(), draft: [], ready: false, skipped: false });
    this.queue = shuffle([...this.works.keys()], this.ctx.random);
    this.enter("compose", EMOJI_TIMING.compose, () => this.nextTurn());
  }

  private nextTurn() {
    // Автор пішов з гри — пропускаємо його ребус
    const present = new Set(this.ctx.players().map((p) => p.id));
    while (this.queue.length && !present.has(this.queue[0])) this.queue.shift();
    const author = this.queue.shift();
    if (!author) return Object.keys(this.gained).length ? this.showScores() : this.nextLap();
    this.author = author;
    this.turn++;
    this.boosted = false;
    this.title = this.works.get(author)!.title;
    this.emojis = [];
    this.solvers = [];
    this.misses = [];
    this.close.clear();
    this.lastGuess.clear();
    this.errors.clear();
    this.authorPoints = 0;
    this.hintLevel = 0;
    this.startGuess();
  }

  /** Западліст: псує ребус автора, ховає емодзі на ТВ або підміняє відгадку */
  albatross(): AlbPlan | null {
    if (this.phase === "compose") {
      if (!albHasTime(this.ctx, this.timer, 8000)) return null;
      const author = albVictim(this.ctx, (id) => {
        const w = this.works.get(id);
        return !!w && !w.ready && w.draft.length > 0;
      });
      if (!author) return null;
      return {
        kind: "peck",
        phone: author.id,
        el: "draft",
        pecks: 2,
        say: `${author.name}, Западліст дзьобає ваш ребус! Здається, там з'явилося щось зайве.`,
      };
    }
    if (this.phase !== "guess") return null;
    if (this.emojis.length > 1 && this.ctx.random() < 0.6 && albHasTime(this.ctx, this.timer, 7000)) {
      const i = Math.floor(this.ctx.random() * this.emojis.length);
      return {
        kind: "grab",
        phone: null,
        el: `emoji-${i}`,
        fx: "hide",
        loot: this.emojis[i],
        say: "Западліст цупить емодзі з ребуса! Відгадуйте без нього.",
      };
    }
    return albWordSteal(this.ctx, this.timer, (id) => id !== this.author && !this.solvers.some((s) => s.id === id));
  }

  private startGuess() {
    this.emojis = [...this.works.get(this.author!)!.draft];
    if (!this.emojis.length) return this.reveal();
    this.guessStart = this.ctx.now();
    this.enter("guess", EMOJI_TIMING.guess, () => this.reveal());
    const d = EMOJI_TIMING.guess;
    this.cancelHints = [
      this.ctx.schedule(d * EMOJI_TIMING.hint1, () => this.hint(1)),
      this.ctx.schedule(d * EMOJI_TIMING.hint2, () => this.hint(2)),
    ];
  }

  private hint(level: 1 | 2) {
    if (this.phase !== "guess") return;
    this.hintLevel = level;
    this.publish();
  }

  private reveal() {
    for (const c of this.cancelHints) c();
    this.cancelHints = [];
    const author = this.author!;
    this.authorPoints = this.solvers.length * EMOJI_AUTHOR_POINTS;
    if (this.authorPoints) {
      this.statsOf(author).author += this.authorPoints;
      this.addPoints(author, this.authorPoints);
    }
    for (const s of this.solvers) this.addPoints(s.id, s.points);
    this.enter("reveal", this.emojis.length ? EMOJI_TIMING.reveal : EMOJI_TIMING.revealEmpty, () => this.nextTurn());
  }

  private addPoints(id: string, pts: number) {
    this.ctx.addScore(id, pts);
    this.gained[id] = (this.gained[id] ?? 0) + pts;
  }

  private showScores() {
    this.enter("scores", EMOJI_TIMING.scores, () => {
      this.gained = {};
      this.nextLap();
    });
  }

  // ---------- Фінал ----------

  private statsOf(id: string) {
    let st = this.stats.get(id);
    if (!st) this.stats.set(id, (st = { firsts: 0, author: 0, misses: 0 }));
    return st;
  }

  private finish() {
    const best = (key: "firsts" | "author" | "misses") => {
      let w: [string, number] | null = null;
      for (const p of this.ctx.players()) {
        const v = this.stats.get(p.id)?.[key] ?? 0;
        if (v > 0 && (!w || v > w[1])) w = [p.id, v];
      }
      return w;
    };
    this.awards = [];
    const sniper = best("firsts");
    if (sniper) this.awards.push({ id: "sniper", emoji: "🎯", title: "Снайпер", playerId: sniper[0], text: `перших відгадок: ${sniper[1]}` });
    const artist = best("author");
    if (artist) this.awards.push({ id: "artist", emoji: "🎨", title: "Художник ребусів", playerId: artist[0], text: `балів за ребуси: ${artist[1]}` });
    const poet = best("misses");
    if (poet) this.awards.push({ id: "poet", emoji: "🦄", title: "Фантазер", playerId: poet[0], text: `сміливих версій: ${poet[1]}` });
    this.gained = {};
    this.enter("final", null);
  }

  // ---------- Дії ----------

  onAction(playerId: string, raw: unknown) {
    const a = raw as EmojiAction;
    if (!a || typeof a !== "object" || !this.ctx.players().some((p) => p.id === playerId)) return;
    if (a.type === "compose" && Array.isArray(a.emojis)) this.compose(playerId, a.emojis, !!a.done);
    else if (a.type === "skip") this.skip(playerId);
    else if (a.type === "boost" && typeof a.emoji === "string") this.boost(playerId, a.emoji);
    else if (a.type === "guess" && typeof a.text === "string") this.guess(playerId, a.text);
  }

  private compose(playerId: string, list: unknown[], done: boolean) {
    const w = this.works.get(playerId);
    if (this.phase !== "compose" || !w) return;
    w.draft = list.filter((e): e is string => typeof e === "string" && EMOJI_ALL.has(e)).slice(0, EMOJI_MAX);
    w.ready = done && w.draft.length > 0;
    this.publish();
    this.checkAllDone();
  }

  /** Одна заміна назви за хід — якщо зовсім не знаєш, що це */
  private skip(playerId: string) {
    const w = this.works.get(playerId);
    if (this.phase !== "compose" || !w || w.skipped) return;
    this.works.set(playerId, { title: this.takeTitle(), draft: [], ready: false, skipped: true });
    this.publish();
  }

  /** Автор бачить, що ніхто не вгадує, — може підкинути ще одне емодзі */
  private boost(playerId: string, emoji: string) {
    if (this.phase !== "guess" || playerId !== this.author || this.boosted || !EMOJI_ALL.has(emoji)) return;
    this.boosted = true;
    this.emojis = [...this.emojis, emoji];
    this.publish();
  }

  private matches(text: string) {
    const t = this.title!;
    return [t.title, ...(t.alt ?? [])].some((ans) => closeEnough(text, ans));
  }

  private guess(playerId: string, raw: string) {
    if (this.phase !== "guess" || playerId === this.author || this.solvers.some((s) => s.id === playerId)) return;
    const text = cleanText(raw, EMOJI_GUESS_MAX);
    if (!text) return;
    this.lastGuess.set(playerId, text);
    if (this.matches(text)) {
      const ms = this.ctx.now() - this.guessStart;
      const share = Math.min(1, ms / EMOJI_TIMING.guess);
      const first = this.solvers.length === 0;
      const points = round10(EMOJI_GUESS_MAX_POINTS - (EMOJI_GUESS_MAX_POINTS - EMOJI_GUESS_MIN_POINTS) * share) + (first ? EMOJI_FIRST_BONUS : 0);
      this.solvers.push({ id: playerId, ms, points, first });
      if (first) this.statsOf(playerId).firsts++;
      this.close.delete(playerId);
      this.publish();
      this.checkAllDone();
      return;
    }
    // Не вгадав — на ТВ летить здогадка; «майже» — підказуємо на телефоні
    this.statsOf(playerId).misses++;
    const norm = normalizeAnswer(text);
    const same = this.misses.find((m) => normalizeAnswer(m.text) === norm);
    if (same) same.n++;
    else this.misses = [...this.misses, { id: playerId, text, n: 1 }].slice(-12);
    const ans = normalizeAnswer(this.title!.title).replace(/ /g, "");
    if (editDistance(norm.replace(/ /g, ""), ans) <= Math.max(2, Math.floor(ans.length / 3))) this.close.add(playerId);
    else this.close.delete(playerId);
    this.publish();
  }

  onConnectionChange() {
    this.checkAllDone();
    this.publish();
  }

  private actorsAndDone() {
    const players = this.ctx.players();
    if (this.phase === "guess") {
      const actors = players.filter((p) => p.id !== this.author).map((p) => p.id);
      return { actors, done: actors.filter((id) => this.solvers.some((s) => s.id === id)) };
    }
    if (this.phase === "compose") {
      const actors = players.filter((p) => this.works.has(p.id)).map((p) => p.id);
      return { actors, done: actors.filter((id) => this.works.get(id)!.ready) };
    }
    return { actors: [], done: [] };
  }

  private checkAllDone() {
    if (this.phase !== "guess" && this.phase !== "compose") return;
    const { actors, done } = this.actorsAndDone();
    const connected = new Set(this.ctx.players().filter((p) => p.connected).map((p) => p.id));
    const active = actors.filter((id) => connected.has(id));
    if (!active.length || !active.every((id) => done.includes(id))) return;
    this.cancelTimer?.();
    const compose = this.phase === "compose";
    this.cancelTimer = this.ctx.schedule(EMOJI_TIMING.allDoneGrace, () => (compose ? this.nextTurn() : this.reveal()));
  }

  // ---------- Стан ----------

  private publish() {
    const { actors, done } = this.actorsAndDone();
    const t = this.title;
    const showEmojis = this.phase === "guess" || this.phase === "reveal";
    this.ctx.setPublic({
      phase: this.phase,
      turn: this.turn,
      totalTurns: this.turn + this.queue.length + (this.laps - Math.max(1, this.lap)) * this.ctx.players().length,
      lap: this.lap,
      laps: this.laps,
      boosted: this.boosted,
      timer: this.timer,
      serverNow: this.ctx.now(),
      author: this.phase === "guess" || this.phase === "reveal" ? this.author : null,
      kind: t && this.phase !== "intro" ? t.kind : null,
      mask: t && showEmojis ? maskTitle(t.title, this.hintLevel) : "",
      emojis: showEmojis ? this.emojis : [],
      solvers: this.solvers,
      misses: showEmojis ? this.misses : [],
      answer: this.phase === "reveal" && t ? t.title : null,
      authorPoints: this.phase === "reveal" ? this.authorPoints : 0,
      actors,
      done,
      gained: this.phase === "scores" ? this.gained : {},
      awards: this.phase === "final" ? this.awards : [],
    });
    for (const p of this.ctx.players()) {
      const mine = this.phase === "compose" || (this.phase === "guess" && p.id === this.author) ? this.works.get(p.id) : undefined;
      this.ctx.setPrivate(p.id, {
        title: mine?.title.title ?? null,
        kind: (mine?.title ?? t)?.kind ?? null,
        draft: mine?.draft ?? [],
        ready: !!mine?.ready,
        skipped: !!mine?.skipped,
        canBoost: this.phase === "guess" && p.id === this.author && !this.boosted,
        solved: this.solvers.some((s) => s.id === p.id),
        close: this.close.has(p.id),
        lastGuess: this.lastGuess.get(p.id) ?? null,
        error: this.errors.get(p.id) ?? null,
      });
    }
  }
}

export const emojiGame: GameDefinition = {
  info: getGame("emoji")!,
  create: (ctx) => new EmojiGame(ctx),
  library: ({ adult }) => [...EMOJI_TITLES, ...(adult ? EMOJI_TITLES_ADULT : [])].map((t) => t.id),
};
