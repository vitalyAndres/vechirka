import {
  WORDS_CELL_POINTS,
  WORDS_COMBO_MS,
  WORDS_HUNT_POINTS,
  WORDS_MAX,
  WORDS_MIN,
  WORDS_MULTIPLIERS,
  WORDS_ROUNDS,
  WORDS_SIZE,
  getGame,
  wordPoints,
  wordsAdjacent,
  wordsComboBonus,
  type WordsAction,
  type WordsAward,
  type WordsFound,
  type WordsPhase,
  type WordsPrivate,
  type WordsPublic,
} from "@vechirka/shared";
import type { GameContext, GameDefinition, GameInstance } from "../types.ts";
import { ALB_CONTACT_MS, type AlbPlan } from "@vechirka/shared";
import { shuffle } from "../util.ts";
import { commonWords, makeGrid, randomLetter, solveGrid, ukWords, type WordList } from "./dictionary.ts";

/** Тривалості фаз, мс */
export const WORDS_TIMING = {
  intro: 12_000,
  play: 90_000,
  /** Полювання: коли перше, як часто й скільки триває */
  huntFirst: 18_000,
  huntEvery: 25_000,
  hunt: 15_000,
  comboMs: WORDS_COMBO_MS,
  roundEnd: 11_000,
};

const speed = Number(process.env.GAME_SPEED) || 1;
if (speed !== 1) for (const k of Object.keys(WORDS_TIMING) as (keyof typeof WORDS_TIMING)[]) WORDS_TIMING[k] /= speed;

export class WordsGame implements GameInstance {
  private phase: WordsPhase = "intro";
  private timer: { endsAt: number; duration: number } | null = null;
  private cancelTimer: (() => void) | null = null;

  private round = 0;
  private grid: string[] = [];
  private gold = 0;
  private all = new Set<string>();
  private owners: (string | null)[] = [];
  private found: WordsFound[] = [];
  private roundStart = 0;
  private missed: string[] = [];
  private wordPts: Record<string, number> = {};
  private cellPts: Record<string, number> = {};
  private colors: Record<string, number> = {};
  private combos = new Map<string, { n: number; at: number }>();
  private hunt: WordsPublic["hunt"] = null;
  private cancelHunt: (() => void) | null = null;
  private last = new Map<string, NonNullable<WordsPrivate["last"]>>();
  private seq = 0;
  private stats = new Map<string, { words: number; steals: number; longest: string }>();
  private awards: WordsAward[] = [];

  private words: WordList;
  /** Вживані слова: з них будуємо сітку й підказки «можна було знайти» */
  private common: WordList;

  constructor(
    private ctx: GameContext<WordsPublic, WordsPrivate>,
    words?: WordList,
    common?: WordList,
  ) {
    this.words = words ?? ukWords();
    this.common = common ?? words ?? commonWords();
  }

  start() {
    this.ctx.players().forEach((p, i) => (this.colors[p.id] = i));
    this.enter("intro", WORDS_TIMING.intro, () => this.nextRound());
  }

  dispose() {
    this.cancelHunt?.();
    this.cancelTimer?.();
    this.cancelTimer = null;
  }

  private enter(phase: WordsPhase, duration: number | null, onTimeout?: () => void) {
    this.cancelTimer?.();
    this.cancelTimer = null;
    this.phase = phase;
    if (duration !== null && onTimeout) {
      this.timer = { endsAt: this.ctx.now() + duration, duration };
      this.cancelTimer = this.ctx.schedule(duration, onTimeout);
    } else this.timer = null;
    this.publish();
  }

  private get multiplier() {
    return WORDS_MULTIPLIERS[this.round - 1] ?? 1;
  }

  // ---------- Раунд ----------

  private nextRound() {
    this.round++;
    if (this.round > WORDS_ROUNDS) return this.finish();
    const { grid, all } = makeGrid(this.ctx.random, this.common);
    this.grid = grid;
    this.all = all;
    // Золота клітинка — не на краю, щоб через неї проходило більше слів
    const inner = grid.map((_, i) => i).filter((i) => i % WORDS_SIZE > 0 && i % WORDS_SIZE < WORDS_SIZE - 1 && i >= WORDS_SIZE && i < WORDS_SIZE * (WORDS_SIZE - 1));
    this.gold = inner[Math.floor(this.ctx.random() * inner.length)];
    this.owners = grid.map(() => null);
    this.found = [];
    this.missed = [];
    this.wordPts = {};
    this.cellPts = {};
    this.last.clear();
    this.roundStart = this.ctx.now();
    this.combos.clear();
    this.hunt = null;
    this.enter("play", WORDS_TIMING.play, () => this.endRound());
    this.cancelHunt?.();
    this.cancelHunt = this.ctx.schedule(WORDS_TIMING.huntFirst, () => this.startHunt());
  }

  /** Полювання: оголошуємо слово, яке точно є в сітці, — хто перший його знайде? */
  private startHunt() {
    if (this.phase !== "play" || !this.timer) return;
    const taken = new Set(this.found.map((f) => f.word.toLowerCase()));
    const pool = [...this.all].filter((w) => w.length >= 4 && w.length <= 6 && !taken.has(w));
    const word = pool[Math.floor(this.ctx.random() * pool.length)];
    if (!word || this.timer.endsAt - this.ctx.now() < WORDS_TIMING.hunt) return;
    this.hunt = { word: word.toUpperCase(), endsAt: this.ctx.now() + WORDS_TIMING.hunt, duration: WORDS_TIMING.hunt, by: null };
    this.cancelHunt = this.ctx.schedule(WORDS_TIMING.hunt, () => {
      this.hunt = null;
      this.publish();
      this.cancelHunt = this.ctx.schedule(WORDS_TIMING.huntEvery - WORDS_TIMING.hunt, () => this.startHunt());
    });
    this.publish();
  }

  /** Альбатрос клює літеру — вона стає іншою. Шукати доводиться заново */
  albatross(): AlbPlan | null {
    if (this.phase !== "play" || !this.timer || this.timer.endsAt - this.ctx.now() < ALB_CONTACT_MS + 15_000) return null;
    const cell = Math.floor(this.ctx.random() * this.grid.length);
    const old = this.grid[cell];
    let letter = old;
    for (let k = 0; k < 20 && (letter === old || letter === "Ь"); k++) letter = randomLetter(this.ctx.random).toUpperCase();
    const round = this.round;
    this.ctx.schedule(ALB_CONTACT_MS, () => {
      if (this.round !== round || this.phase !== "play") return;
      this.grid = this.grid.map((l, i) => (i === cell ? letter : l));
      this.all = solveGrid(this.grid.map((l) => l.toLowerCase()), this.common);
      // Здобич склював альбатрос — полювання скасовано
      if (this.hunt && !this.hunt.by && !this.all.has(this.hunt.word.toLowerCase())) this.hunt = null;
      this.publish();
    });
    return {
      kind: "peck",
      phone: null,
      el: `words-${cell}`,
      pecks: 2,
      loot: old,
      say: `Западліст виклював літеру ${old}! Тепер там ${letter}.`,
    };
  }

  private endRound() {
    this.cancelHunt?.();
    this.hunt = null;
    const m = this.multiplier;
    for (const o of this.owners) if (o) this.cellPts[o] = (this.cellPts[o] ?? 0) + WORDS_CELL_POINTS * m;
    for (const [id, pts] of Object.entries(this.cellPts)) this.ctx.addScore(id, pts);
    // Що можна було знайти: найдовше й кілька звичайних (усі — з вживаних слів)
    const taken = new Set(this.found.map((f) => f.word.toLowerCase()));
    const rest = [...this.all].filter((w) => !taken.has(w));
    const longest = [...rest].sort((a, b) => b.length - a.length || a.localeCompare(b)).slice(0, 1);
    const mid = shuffle(
      rest.filter((w) => w.length >= 4 && w.length <= 6 && !longest.includes(w)),
      this.ctx.random,
    ).slice(0, 5);
    this.missed = [...longest, ...mid].map((w) => w.toUpperCase());
    this.enter("roundEnd", WORDS_TIMING.roundEnd, () => this.nextRound());
  }

  private finish() {
    const ids = this.ctx.players().map((p) => p.id);
    const best = (val: (id: string) => number) => {
      let w: [string, number] | null = null;
      for (const id of ids) {
        const v = val(id);
        if (v > 0 && (!w || v > w[1])) w = [id, v];
      }
      return w;
    };
    const st = (id: string) => this.stats.get(id);
    this.awards = [];
    const long = best((id) => st(id)?.longest.length ?? 0);
    if (long) this.awards.push({ id: "long", emoji: "📏", title: "Довгослов", playerId: long[0], text: `найдовше слово: ${st(long[0])!.longest.toUpperCase()}` });
    const fast = best((id) => st(id)?.words ?? 0);
    if (fast) this.awards.push({ id: "fast", emoji: "⚡", title: "Скорострів", playerId: fast[0], text: `слів за гру: ${fast[1]}` });
    const thief = best((id) => st(id)?.steals ?? 0);
    if (thief) this.awards.push({ id: "thief", emoji: "🏴‍☠️", title: "Загарбник", playerId: thief[0], text: `перефарбовано чужих літер: ${thief[1]}` });
    this.enter("final", null);
  }

  // ---------- Слова ----------

  onAction(playerId: string, raw: unknown) {
    const a = raw as WordsAction;
    if (!a || typeof a !== "object" || a.type !== "word" || !Array.isArray(a.cells)) return;
    if (this.phase !== "play" || !this.ctx.players().some((p) => p.id === playerId)) return;
    this.submit(playerId, a.cells);
  }

  private reply(id: string, word: string, verdict: NonNullable<WordsPrivate["last"]>["verdict"], points = 0, by?: string, extra: { combo?: number; hunt?: boolean } = {}) {
    // Вигадане слово рве серію: навмання водити пальцем невигідно
    if (verdict === "unknown") this.combos.delete(id);
    this.last.set(id, { seq: ++this.seq, word, verdict, points, by, ...extra });
  }

  private submit(playerId: string, rawCells: unknown[]) {
    const n = this.grid.length;
    const cells = rawCells.filter((c): c is number => Number.isInteger(c) && (c as number) >= 0 && (c as number) < n);
    const word = cells.map((c) => this.grid[c]).join("");
    const pathOk =
      cells.length === rawCells.length &&
      new Set(cells).size === cells.length &&
      cells.length <= WORDS_MAX &&
      cells.every((c, i) => i === 0 || wordsAdjacent(cells[i - 1], c));
    if (!pathOk) this.reply(playerId, word, "path");
    else if (cells.length < WORDS_MIN) this.reply(playerId, word, "short");
    else {
      const lower = word.toLowerCase();
      const prev = this.found.find((f) => f.word === word);
      if (prev) this.reply(playerId, word, prev.by === playerId ? "mine" : "taken", 0, prev.by);
      else if (!this.words.has(lower) && !this.common.has(lower)) this.reply(playerId, word, "unknown");
      else this.take(playerId, word, cells);
    }
    this.publish();
  }

  private take(playerId: string, word: string, cells: number[]) {
    const gold = cells.includes(this.gold);
    const now = this.ctx.now();
    const prev = this.combos.get(playerId);
    const combo = prev && now - prev.at <= WORDS_TIMING.comboMs ? prev.n + 1 : 1;
    this.combos.set(playerId, { n: combo, at: now });
    const hunt = !!this.hunt && !this.hunt.by && this.hunt.word === word;
    if (hunt) this.hunt = { ...this.hunt!, by: playerId };
    const points = (wordPoints(word.length) * (gold ? 2 : 1) + wordsComboBonus(combo) + (hunt ? WORDS_HUNT_POINTS : 0)) * this.multiplier;
    let steals = 0;
    for (const c of cells) {
      if (this.owners[c] && this.owners[c] !== playerId) steals++;
      this.owners[c] = playerId;
    }
    this.found.push({ word, by: playerId, cells, points, steals, gold, combo, hunt, at: now - this.roundStart });
    this.wordPts[playerId] = (this.wordPts[playerId] ?? 0) + points;
    this.ctx.addScore(playerId, points);
    let st = this.stats.get(playerId);
    if (!st) this.stats.set(playerId, (st = { words: 0, steals: 0, longest: "" }));
    st.words++;
    st.steals += steals;
    if (word.length > st.longest.length) st.longest = word;
    this.reply(playerId, word, "ok", points, undefined, { combo, hunt });
  }

  onConnectionChange() {
    this.publish();
  }

  // ---------- Стан ----------

  private publish() {
    const inRound = this.phase === "play" || this.phase === "roundEnd";
    this.ctx.setPublic({
      phase: this.phase,
      round: this.round,
      totalRounds: WORDS_ROUNDS,
      multiplier: this.multiplier,
      timer: this.timer,
      serverNow: this.ctx.now(),
      grid: inRound ? this.grid : [],
      gold: this.gold,
      hunt: this.phase === "play" ? this.hunt : null,
      owners: inRound ? this.owners : [],
      found: inRound ? this.found : [],
      // Скільки слів є в сітці: вживані плюс рідкісні, які гравці таки знайшли
      total: inRound ? this.all.size + this.found.filter((f) => !this.all.has(f.word.toLowerCase())).length : 0,
      missed: this.phase === "roundEnd" ? this.missed : [],
      wordPts: this.phase === "roundEnd" ? this.wordPts : {},
      cellPts: this.phase === "roundEnd" ? this.cellPts : {},
      colors: this.colors,
      awards: this.phase === "final" ? this.awards : [],
    });
    for (const p of this.ctx.players()) this.ctx.setPrivate(p.id, { last: this.last.get(p.id) ?? null });
  }
}

export const wordsGame: GameDefinition = {
  info: getGame("words")!,
  create: (ctx) => new WordsGame(ctx),
};
