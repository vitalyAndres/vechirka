import { albHasTime, albWordSteal } from "../albatross.ts";
import type { AlbPlan } from "@vechirka/shared";
import {
  ALIAS_GUESS_MAX,
  ALIAS_LEVELS,
  ALIAS_MODE_ORDER,
  aliasPoints,
  getGame,
  judgeGuess,
  wordPattern,
  type AliasAward,
  type AliasLevel,
  type AliasMode,
  type AliasPhase,
  type AliasPrivate,
  type AliasPublic,
  type AliasRevealView,
  type AliasVerdict,
  type AliasWordData,
} from "@vechirka/shared";
import type { GameContext, GameDefinition, GameInstance } from "../types.ts";
import { ALIAS_WORDS } from "./content.ts";

/** Тривалості, мс */
export const ALIAS_TIMING = {
  /** Вступ із голосуванням за складність */
  vote: 15_000,
  roundIntro: 4500,
  /** Раунд: стільки часу на всі слова */
  round: 80_000,
  reveal: 3200,
  scores: 6000,
  /** Нове слово не починаємо, якщо раунду лишилось менше */
  minWordLeft: 6000,
  /** Пауза, коли всі вгадали (щоб ТВ встиг показати останнього) */
  allGuessed: 700,
  /** Коли хтось уже вгадав — решті стільки часу, щоб наздогнати */
  catchUp: 6000,
  /** Між спробами одного гравця */
  guessCooldown: 250,
};

const speed = Number(process.env.GAME_SPEED) || 1;
const LEVEL_MS = { easy: { ...ALIAS_LEVELS.easy }, medium: { ...ALIAS_LEVELS.medium }, hard: { ...ALIAS_LEVELS.hard } };
if (speed !== 1) {
  for (const k of Object.keys(ALIAS_TIMING) as (keyof typeof ALIAS_TIMING)[]) if (k !== "guessCooldown") ALIAS_TIMING[k] /= speed;
  for (const l of Object.values(LEVEL_MS)) {
    l.wordMs /= speed;
    l.clueAt = l.clueAt.map((t) => t / speed);
    if (l.lettersAt !== null) l.lettersAt /= speed;
    if (l.firstLetterAt !== null) l.firstLetterAt /= speed;
  }
}

export const ALIAS_ROUNDS = 3;

/** Рівень раунду для обраного режиму */
export function levelFor(mode: AliasMode, round: number): AliasLevel {
  if (mode !== "ramp") return mode;
  return (["easy", "medium", "hard"] as const)[Math.min(2, round - 1)];
}

/** Переможець голосування; нічия — за порядком «наростання, легкий, середній, складний», без голосів — наростання */
export function tallyVotes(votes: Iterable<AliasMode>): AliasMode {
  const count = new Map<AliasMode, number>();
  for (const v of votes) count.set(v, (count.get(v) ?? 0) + 1);
  let best: AliasMode = "ramp";
  let max = 0;
  for (const m of ALIAS_MODE_ORDER) {
    const c = count.get(m) ?? 0;
    if (c > max) {
      best = m;
      max = c;
    }
  }
  return best;
}

interface Card {
  id: string;
  data: AliasWordData;
}

interface Stats {
  words: number;
  firsts: number;
  attempts: number;
  /** Вгадано з першої спроби */
  sniper: number;
}

export class AliasGame implements GameInstance {
  private phase: AliasPhase = "intro";
  private timer: { endsAt: number; duration: number } | null = null;
  private cancelTimer: (() => void) | null = null;
  private roundTimer: { endsAt: number; duration: number } | null = null;
  private cancelRound: (() => void) | null = null;
  private stageTimers: (() => void)[] = [];

  private mode: AliasMode | null = null;
  private votes = new Map<string, AliasMode>();
  private roundNo = 0;
  private level: AliasLevel = "easy";
  private wordIndex = 0;
  private card: Card | null = null;
  private wordStartedAt = 0;
  private wordEndsAt = 0;
  private cluesShown = 0;
  private pattern: string | null = null;
  private guessed: string[] = [];
  private wordGain = new Map<string, number>();
  private streaks = new Map<string, number>();
  private misses: { id: string; text: string }[] = [];
  /** Номер золотого слова в раунді */
  private goldenAt = 0;
  private attempts = new Map<string, { text: string; verdict: AliasVerdict }[]>();
  private lastGuessAt = new Map<string, number>();
  private reveal: AliasRevealView | null = null;
  private words = new Map<string, number>();
  private roundWords = new Map<string, number>();
  private gained = new Map<string, number>();
  private stats = new Map<string, Stats>();
  private awards: AliasAward[] = [];
  private deck: Card[] = [];
  private used = new Set<string>();

  constructor(private ctx: GameContext<AliasPublic, AliasPrivate>) {}

  /** Западліст: ховає підказку на ТВ або підміняє відгадку на телефоні */
  albatross(): AlbPlan | null {
    if (this.phase !== "word" || !this.card) return null;
    const wordTimer = { endsAt: this.wordEndsAt };
    // Поки підказка одна — інколи зачекати наступної, щоб було що цупити з екрана (планувальник спробує ще)
    if (this.cluesShown < 2 && this.ctx.random() < 0.7 && albHasTime(this.ctx, wordTimer, 14_000)) return null;
    if (this.cluesShown > 1 && this.ctx.random() < 0.6 && albHasTime(this.ctx, wordTimer, 6000)) {
      const i = Math.floor(this.ctx.random() * this.cluesShown);
      return {
        kind: "grab",
        phone: null,
        el: `clue-${i}`,
        fx: "hide",
        loot: "💡",
        say: "Западліст цупить підказку! Доведеться згадувати, що там було.",
      };
    }
    return albWordSteal(this.ctx, wordTimer, (id) => this.stats.has(id) && !this.guessed.includes(id));
  }

  start() {
    for (const p of this.ctx.players()) {
      this.words.set(p.id, 0);
      this.stats.set(p.id, { words: 0, firsts: 0, attempts: 0, sniper: 0 });
    }
    this.enter("intro", ALIAS_TIMING.vote, () => this.chooseMode());
  }

  dispose() {
    this.cancelTimer?.();
    this.cancelRound?.();
    this.clearStages();
  }

  onAction(playerId: string, raw: unknown) {
    if (!raw || typeof raw !== "object" || !this.stats.has(playerId)) return;
    const a = raw as { t?: unknown; text?: unknown; mode?: unknown };
    if (a.t === "vote" && this.phase === "intro") {
      if (typeof a.mode !== "string" || !ALIAS_MODE_ORDER.includes(a.mode as AliasMode)) return;
      this.votes.set(playerId, a.mode as AliasMode);
      this.publish();
      this.sendPrivate(playerId);
      const online = this.ctx.players().filter((p) => p.connected);
      if (online.every((p) => this.votes.has(p.id))) this.enter("intro", 1200, () => this.chooseMode());
      return;
    }
    if (a.t === "guess") this.guess(playerId, a.text);
  }

  onConnectionChange() {
    // Якщо всі, хто лишився онлайн, уже вгадали — не тримаємо слово
    if (this.phase === "word") this.checkAllGuessed();
  }

  // ---------- Перебіг ----------

  private chooseMode() {
    this.mode = tallyVotes(this.votes.values());
    this.nextRound();
  }

  private nextRound() {
    this.roundNo++;
    this.level = levelFor(this.mode!, this.roundNo);
    this.wordIndex = 0;
    this.goldenAt = 2 + Math.floor(this.ctx.random() * 3);
    this.roundWords = new Map([...this.words.keys()].map((id) => [id, 0]));
    this.gained = new Map();
    this.reveal = null;
    this.card = null;
    this.roundTimer = null;
    this.enter("roundIntro", ALIAS_TIMING.roundIntro, () => {
      const now = this.ctx.now();
      this.roundTimer = { endsAt: now + ALIAS_TIMING.round, duration: ALIAS_TIMING.round };
      this.cancelRound = this.ctx.schedule(ALIAS_TIMING.round, () => this.roundTimeUp());
      this.nextWord();
    });
  }

  private roundLeft() {
    return this.roundTimer ? this.roundTimer.endsAt - this.ctx.now() : 0;
  }

  private nextWord() {
    if (this.roundLeft() < ALIAS_TIMING.minWordLeft) return this.endRound();
    const card = this.draw();
    const lv = LEVEL_MS[this.level];
    const now = this.ctx.now();
    this.card = card;
    this.wordIndex++;
    this.wordStartedAt = now;
    // Слово не довше, ніж лишилось раунду
    this.wordEndsAt = now + Math.min(lv.wordMs, this.roundLeft());
    this.cluesShown = 1;
    this.pattern = lv.lettersAt === 0 ? wordPattern(card.data.word, false) : null;
    this.guessed = [];
    this.wordGain = new Map();
    this.misses = [];
    this.attempts = new Map();
    this.reveal = null;
    this.clearStages();
    card.data.clues.forEach((_, i) => {
      if (i === 0) return;
      const at = lv.clueAt[i] ?? lv.clueAt[lv.clueAt.length - 1];
      this.stage(at, () => {
        this.cluesShown = Math.max(this.cluesShown, i + 1);
      });
    });
    if (lv.lettersAt) this.stage(lv.lettersAt, () => (this.pattern ??= wordPattern(card.data.word, false)));
    if (lv.firstLetterAt !== null) this.stage(lv.firstLetterAt, () => (this.pattern = wordPattern(card.data.word, true)));
    this.enter("word", this.wordEndsAt - now, () => this.endWord());
  }

  /** Подія всередині слова (нова підказка, літери) */
  private stage(at: number, fn: () => void) {
    if (this.wordStartedAt + at >= this.wordEndsAt) return;
    this.stageTimers.push(
      this.ctx.schedule(at, () => {
        if (this.phase !== "word") return;
        fn();
        this.publish();
      }),
    );
  }

  private clearStages() {
    for (const c of this.stageTimers) c();
    this.stageTimers = [];
  }

  private guess(playerId: string, raw: unknown) {
    if (this.phase !== "word" || !this.card || this.guessed.includes(playerId)) return;
    const text = String(raw ?? "").trim().slice(0, ALIAS_GUESS_MAX);
    if (!text) return;
    const now = this.ctx.now();
    if (now - (this.lastGuessAt.get(playerId) ?? 0) < ALIAS_TIMING.guessCooldown) return;
    this.lastGuessAt.set(playerId, now);
    const verdict = judgeGuess(text, this.card.data);
    const list = this.attempts.get(playerId) ?? [];
    list.unshift({ text, verdict });
    this.attempts.set(playerId, list.slice(0, 5));
    const st = this.stats.get(playerId)!;
    st.attempts++;
    if (verdict === "right") {
      const first = this.guessed.length === 0;
      this.guessed.push(playerId);
      const streak = (this.streaks.get(playerId) ?? 0) + 1;
      this.streaks.set(playerId, streak);
      const pts = aliasPoints({ hidden: this.hiddenClues(), first, streak, golden: this.golden });
      this.wordGain.set(playerId, pts);
      this.ctx.addScore(playerId, pts);
      this.gained.set(playerId, (this.gained.get(playerId) ?? 0) + pts);
      this.words.set(playerId, (this.words.get(playerId) ?? 0) + 1);
      this.roundWords.set(playerId, (this.roundWords.get(playerId) ?? 0) + 1);
      st.words++;
      if (first) st.firsts++;
      if (list.length === 1) st.sniper++;
      if (first) this.shortenWord();
      this.publish();
      this.checkAllGuessed();
    } else if (verdict === "wrong") {
      // Промахи — на екран: з них і сміються
      this.misses = [...this.misses, { id: playerId, text }].slice(-8);
      this.publish();
    }
    this.sendPrivate(playerId);
  }

  private get golden() {
    return this.wordIndex === this.goldenAt;
  }

  private hiddenClues() {
    return this.card ? this.card.data.clues.length - this.cluesShown : 0;
  }

  /** Перший вгадав: решта має обмаль часу, щоб наздогнати */
  private shortenWord() {
    const now = this.ctx.now();
    if (this.wordEndsAt - now <= ALIAS_TIMING.catchUp) return;
    this.wordEndsAt = now + ALIAS_TIMING.catchUp;
    this.enter("word", ALIAS_TIMING.catchUp, () => this.endWord());
  }

  private checkAllGuessed() {
    const online = this.ctx.players().filter((p) => p.connected);
    if (online.length && online.every((p) => this.guessed.includes(p.id)) && this.timer && this.timer.endsAt - this.ctx.now() > ALIAS_TIMING.allGuessed) {
      this.enter("word", ALIAS_TIMING.allGuessed, () => this.endWord());
    }
  }

  private endWord() {
    if (!this.card) return;
    this.clearStages();
    for (const id of this.stats.keys()) if (!this.guessed.includes(id)) this.streaks.set(id, 0);
    this.reveal = { word: this.card.data.word, guessed: [...this.guessed], gained: Object.fromEntries(this.wordGain) };
    const roundOver = this.roundLeft() < ALIAS_TIMING.minWordLeft;
    this.enter("reveal", ALIAS_TIMING.reveal, () => (roundOver ? this.endRound() : this.nextWord()));
  }

  private roundTimeUp() {
    this.cancelRound = null;
    // Слово, що ще йде, закінчується разом із раундом
    if (this.phase === "word") this.endWord();
  }

  private endRound() {
    this.cancelRound?.();
    this.cancelRound = null;
    this.roundTimer = null;
    this.card = null;
    const last = this.roundNo >= ALIAS_ROUNDS;
    this.enter("scores", ALIAS_TIMING.scores, () => (last ? this.finish() : this.nextRound()));
  }

  private finish() {
    this.awards = this.computeAwards();
    this.enter("final", null);
  }

  private computeAwards(): AliasAward[] {
    const best = (key: keyof Stats, min: number) => {
      let top: [string, number] | null = null;
      for (const [id, s] of this.stats) if (s[key] >= min && (!top || s[key] > top[1])) top = [id, s[key]];
      return top;
    };
    const out: AliasAward[] = [];
    const words = best("words", 1);
    if (words) out.push({ id: "words", emoji: "🦘", title: "Знавець слів", playerId: words[0], text: `вгадано слів: ${words[1]}` });
    const firsts = best("firsts", 2);
    if (firsts) out.push({ id: "firsts", emoji: "⚡", title: "Блискавка", playerId: firsts[0], text: `першим вгадано: ${firsts[1]}` });
    const sniper = best("sniper", 3);
    if (sniper) out.push({ id: "sniper", emoji: "🎯", title: "З першої спроби", playerId: sniper[0], text: `${sniper[1]} слів` });
    const typist = best("attempts", 15);
    if (typist) out.push({ id: "typist", emoji: "⌨️", title: "Невтомні пальці", playerId: typist[0], text: `спроб: ${typist[1]}` });
    return out;
  }

  /** Наступне слово рівня: спершу схвалені з адмінки, потім вбудовані; без повторів у кімнаті */
  private draw(): Card {
    const fromDb = this.ctx.content<AliasWordData>();
    const pool = (level: AliasLevel) => {
      const db = fromDb.filter((c) => c.data.level === level);
      const builtIn = ALIAS_WORDS.filter((w) => w.level === level).map(({ id, ...data }) => ({ id, data }));
      return [...db, ...builtIn];
    };
    const fresh = (cards: Card[]) => cards.filter((c) => !this.used.has(c.id) && !this.ctx.usedContent.has(c.id));
    const order: AliasLevel[] = [this.level, ...(["medium", "easy", "hard"] as const).filter((l) => l !== this.level)];
    let candidates: Card[] = [];
    for (const l of order) {
      candidates = fresh(pool(l));
      // У базі можуть бути й наші вбудовані слова — прибираємо дублікати за словом
      if (candidates.length) break;
    }
    if (!candidates.length) {
      // Усе вже було — дозволяємо повтори, але не в межах цієї гри
      candidates = pool(this.level).filter((c) => !this.used.has(c.id));
      if (!candidates.length) candidates = pool(this.level);
    }
    // Спершу схвалені з бази (вони на початку списку), серед них — випадково
    const dbFirst = candidates.filter((c) => fromDb.includes(c as never));
    const list = dbFirst.length ? dbFirst : candidates;
    const pick = list[Math.floor(this.ctx.random() * list.length)];
    this.used.add(pick.id);
    this.ctx.usedContent.add(pick.id);
    return pick;
  }

  // ---------- Службове ----------

  private enter(phase: AliasPhase, ms: number | null, then?: () => void) {
    this.cancelTimer?.();
    this.cancelTimer = null;
    this.phase = phase;
    const now = this.ctx.now();
    this.timer = ms === null ? null : { endsAt: now + ms, duration: ms };
    if (ms !== null && then) this.cancelTimer = this.ctx.schedule(ms, then);
    this.publish();
    for (const p of this.ctx.players()) this.sendPrivate(p.id);
  }

  private publish() {
    const c = this.card;
    this.ctx.setPublic({
      phase: this.phase,
      serverNow: this.ctx.now(),
      timer: this.timer,
      roundTimer: this.roundTimer,
      round: this.roundNo ? { number: this.roundNo, total: ALIAS_ROUNDS, level: this.level } : null,
      mode: this.mode,
      votes: Object.fromEntries(this.votes),
      word:
        c && this.phase === "word"
          ? {
              index: this.wordIndex,
              level: this.level,
              clues: c.data.clues.slice(0, this.cluesShown),
              totalClues: c.data.clues.length,
              pattern: this.pattern,
              startedAt: this.wordStartedAt,
              endsAt: this.wordEndsAt,
              golden: this.golden,
              worth: aliasPoints({ hidden: this.hiddenClues(), first: this.guessed.length === 0, streak: 0, golden: this.golden }),
            }
          : null,
      misses: this.phase === "word" ? this.misses : [],
      streaks: Object.fromEntries(this.streaks),
      guessed: [...this.guessed],
      reveal: this.reveal,
      words: Object.fromEntries(this.words),
      roundWords: Object.fromEntries(this.roundWords),
      gained: Object.fromEntries(this.gained),
      awards: this.awards,
    });
  }

  private sendPrivate(id: string) {
    this.ctx.setPrivate(id, {
      wordKey: this.card ? `${this.roundNo}-${this.wordIndex}` : null,
      guessed: this.guessed.includes(id),
      points: this.wordGain.get(id) ?? 0,
      attempts: this.attempts.get(id) ?? [],
      myVote: this.votes.get(id) ?? null,
    });
  }
}

export const aliasGame: GameDefinition = {
  info: getGame("alias")!,
  create: (ctx) => new AliasGame(ctx),
};
