import { albOptionSteal, albWordSteal } from "../albatross.ts";
import type { AlbPlan } from "@vechirka/shared";
import {
  TALE_BEST_BONUS,
  TALE_ITEM_MAX,
  TALE_ITEM_POINTS,
  TALE_LINE_MAX,
  TALE_LINE_POINTS,
  TALE_VOTE_POINTS,
  getGame,
  type TaleAction,
  type TaleAward,
  type TaleLineResult,
  type TaleLineView,
  type TalePhase,
  type TalePrivate,
  type TalePublic,
  type TaleStart,
  type TaleToss,
} from "@vechirka/shared";
import type { GameContext, GameDefinition, GameInstance } from "../types.ts";
import { cleanText, shuffle, withAdult } from "../util.ts";
import { TALE_FILLERS, TALE_FILLERS_ADULT, TALE_FIRST, TALE_LAST, TALE_STARTS, TALE_STARTS_ADULT, TALE_TWISTS } from "./content.ts";
import { MANUAL_WORDS, MANUAL_WORDS_ADULT } from "../manual/content.ts";
import { usesWord } from "../manual/ManualGame.ts";
import { unseen } from "../seen.ts";

/** Тривалості фаз, мс */
export const TALE_TIMING = {
  intro: 12_000,
  roundIntro: 5000,
  /** На одне речення */
  write: 50_000,
  vote: 40_000,
  result: 12_000,
  scores: 6000,
  allDoneGrace: 800,
  tossGrace: 6000,
  /** Читання: ~70 мс на літеру, пауза між реченнями */
  readLead: 1200,
  readGap: 900,
  readPerChar: 70,
  readTail: 2500,
};

const speed = Number(process.env.GAME_SPEED) || 1;
if (speed !== 1) for (const k of Object.keys(TALE_TIMING) as (keyof typeof TALE_TIMING)[]) TALE_TIMING[k] /= speed;

export const TALE_ROUNDS = 2;
/** Скільки речень гравці дописують у кожну казку */
export const TALE_TURNS = Number(process.env.TALE_TURNS) || 5;
const MULTIPLIERS = [1, 2];

/** Скільки казок пишеться одночасно: до 4 гравців — кожен веде свою, далі — вдвічі менше казок */
export function taleCount(players: number) {
  return players <= 4 ? players : Math.min(4, Math.ceil(players / 2));
}

/**
 * Хто пише речення `turn` у казку `story`. Зсув (S+1) на кожному ході гарантує:
 * за хід кожен пише щонайбільше одну казку і ніхто не пише двічі поспіль одну й ту саму.
 */
export function taleWriter(story: number, turn: number, stories: number, players: number) {
  return (story + turn * (stories + 1)) % players;
}

interface Line {
  id: number;
  story: number;
  turn: number;
  author: string;
  prompt: string;
  text: string | null;
  auto: boolean;
  item: { word: string; giver: string } | null;
}

interface Story {
  start: TaleStart;
  lines: Line[];
}

export class TaleGame implements GameInstance {
  private phase: TalePhase = "intro";
  private round = 0;
  private turn = 0;
  private starts: TaleStart[] | null = null;
  private timer: { endsAt: number; duration: number } | null = null;
  private cancelTimer: (() => void) | null = null;

  private stories: Story[] = [];
  private readIndex = 0;
  private lineAt: number[] = [];
  private votes = new Map<string, number[]>();
  private results: TaleLineResult[] = [];
  private gained: Record<string, number> = {};
  /** Річ, яку гравець підкидає цього ходу: у яку казку і з яких варіантів */
  private tosses = new Map<string, { story: number; options: string[]; picked: string | null }>();
  private errors = new Map<string, string>();
  private stats = new Map<string, { votes: number; best: number; chars: number }>();
  private awards: TaleAward[] = [];

  constructor(private ctx: GameContext<TalePublic, TalePrivate>) {}

  start() {
    this.enter("intro", TALE_TIMING.intro, () => this.startRound(1));
  }

  dispose() {
    this.cancelTimer?.();
    this.cancelTimer = null;
  }

  private enter(phase: TalePhase, duration: number | null, onTimeout?: () => void) {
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
    return MULTIPLIERS[this.round - 1] ?? 1;
  }

  private takeStarts(n: number): TaleStart[] {
    const all = (this.starts ??= withAdult(TALE_STARTS, TALE_STARTS_ADULT, this.ctx.adult, this.ctx.random, (t) => !this.ctx.usedContent.has(t.id)));
    const picked: TaleStart[] = [];
    for (let i = 0; i < n; i++) {
      const fresh = unseen(this.ctx.usedContent, all.filter((t) => !picked.includes(t)), 1, this.ctx.random);
      const t = fresh[Math.floor(this.ctx.random() * fresh.length)];
      this.ctx.usedContent.add(t.id);
      picked.push(t);
    }
    return picked;
  }

  // ---------- Раунд ----------

  private startRound(round: number) {
    this.round = round;
    this.gained = {};
    this.results = [];
    this.votes.clear();
    this.errors.clear();
    const players = shuffle(this.ctx.players(), this.ctx.random);
    const n = players.length;
    const count = taleCount(n);
    const twists = shuffle(TALE_TWISTS, this.ctx.random);
    let tw = 0;
    let id = 0;
    this.stories = this.takeStarts(count).map((start, story) => ({
      start,
      lines: Array.from({ length: TALE_TURNS }, (_, turn) => ({
        id: id++,
        story,
        turn,
        author: players[taleWriter(story, turn, count, n)].id,
        prompt:
          turn === 0
            ? TALE_FIRST[Math.floor(this.ctx.random() * TALE_FIRST.length)]
            : turn === TALE_TURNS - 1
              ? TALE_LAST[Math.floor(this.ctx.random() * TALE_LAST.length)]
              : twists[tw++ % twists.length],
        text: null,
        auto: false,
        item: null,
      })),
    }));
    this.enter("roundIntro", TALE_TIMING.roundIntro, () => this.startTurn(0));
  }

  private startTurn(turn: number) {
    this.turn = turn;
    this.errors.clear();
    this.dealTosses();
    this.enter("write", TALE_TIMING.write, () => this.endTurn());
  }

  private endTurn() {
    const fillers = shuffle(withAdult(TALE_FILLERS, TALE_FILLERS_ADULT, this.ctx.adult, this.ctx.random), this.ctx.random);
    let f = 0;
    for (const s of this.stories) {
      const l = s.lines[this.turn];
      if (!l.text) {
        l.text = fillers[f++ % fillers.length];
        l.auto = true;
      }
    }
    if (this.turn + 1 < TALE_TURNS) this.startTurn(this.turn + 1);
    else this.startRead(0);
  }

  /** На кожне наступне речення — одна річ; підкидає хтось інший, спершу ті, хто цього ходу не пише */
  private dealTosses() {
    this.tosses.clear();
    if (this.turn + 1 >= TALE_TURNS) return;
    const busy = new Set(this.current().map((l) => l.author));
    const givers = shuffle(this.ctx.players().map((p) => p.id), this.ctx.random).sort((a, b) => Number(busy.has(a)) - Number(busy.has(b)));
    const words = shuffle(withAdult(MANUAL_WORDS, MANUAL_WORDS_ADULT, this.ctx.adult, this.ctx.random), this.ctx.random);
    this.stories.forEach((s, story) => {
      const i = givers.findIndex((id) => id !== s.lines[this.turn + 1].author);
      if (i < 0) return;
      const [giver] = givers.splice(i, 1);
      this.tosses.set(giver, { story, options: words.splice(0, 3), picked: null });
    });
  }

  private toss(playerId: string, raw: string) {
    const t = this.tosses.get(playerId);
    // Спершу своє речення, потім — чужий клопіт
    if (this.phase !== "write" || !t || this.current().some((l) => l.author === playerId && !l.text)) return;
    const word = cleanText(raw, TALE_ITEM_MAX).toLocaleLowerCase("uk");
    if (!/^\p{L}[\p{L}'’ʼ-]{2,}$/u.test(word)) this.errors.set(playerId, "Одне слово, від трьох літер");
    else {
      this.errors.delete(playerId);
      t.picked = word;
      this.stories[t.story].lines[this.turn + 1].item = { word, giver: playerId };
    }
    this.publish();
    this.checkAllDone();
  }

  /** Під час читання: речення, яке звучить зараз */
  laughable() {
    if (this.phase !== "read" || !this.timer) return null;
    const elapsed = this.ctx.now() - (this.timer.endsAt - this.timer.duration);
    const line = this.stories[this.readIndex].lines[this.lineAt.filter((t) => elapsed >= t).length - 2];
    return line && !line.auto ? { key: `tale-${this.round}-${line.id}`, authors: [line.author] } : null;
  }

  /** Поточні рядки: ті, що пишуться на цьому ході */
  private current(): Line[] {
    return this.stories.map((s) => s.lines[this.turn]);
  }

  private allLines(): Line[] {
    return this.stories.flatMap((s) => s.lines);
  }

  // ---------- Читання ----------

  private startRead(index: number) {
    this.readIndex = index;
    const s = this.stories[index];
    const chars = (t: string) => (t.length + 8) * TALE_TIMING.readPerChar;
    this.lineAt = [0];
    let t = TALE_TIMING.readLead + chars(s.start.title) + chars(s.start.opener);
    for (const l of s.lines) {
      this.lineAt.push(Math.round(t));
      t += TALE_TIMING.readGap + chars(l.text!);
    }
    this.enter("read", Math.round(t + TALE_TIMING.readTail), () => (index + 1 < this.stories.length ? this.startRead(index + 1) : this.startVote()));
  }

  // ---------- Голосування ----------

  private get votesEach() {
    return this.ctx.players().length >= 5 ? 2 : 1;
  }

  private votable(playerId: string) {
    return this.allLines()
      .filter((l) => l.author !== playerId && !l.auto)
      .map((l) => l.id);
  }

  private votesFor(playerId: string) {
    return Math.min(this.votesEach, this.votable(playerId).length);
  }

  private startVote() {
    this.votes.clear();
    if (!this.ctx.players().some((p) => this.votesFor(p.id) > 0)) return this.showResults();
    this.enter("vote", TALE_TIMING.vote, () => this.showResults());
  }

  private showResults() {
    const mult = this.multiplier;
    const voters = new Map<number, string[]>();
    for (const [v, list] of this.votes) for (const i of list) voters.set(i, [...(voters.get(i) ?? []), v]);
    const lines = this.allLines();
    const max = Math.max(0, ...lines.map((l) => voters.get(l.id)?.length ?? 0));
    this.results = lines.map((l) => {
      const vs = voters.get(l.id) ?? [];
      const best = max > 0 && vs.length === max;
      const item = this.itemOf(l);
      const points = l.auto ? 0 : (TALE_LINE_POINTS + vs.length * TALE_VOTE_POINTS + (best ? TALE_BEST_BONUS : 0) + (item?.used ? TALE_ITEM_POINTS : 0)) * mult;
      if (item?.used) this.gained[item.giver] = (this.gained[item.giver] ?? 0) + TALE_ITEM_POINTS * mult;
      if (!l.auto) {
        const st = this.statsOf(l.author);
        st.votes += vs.length;
        st.chars += l.text!.length;
        if (best) st.best++;
        this.gained[l.author] = (this.gained[l.author] ?? 0) + points;
      }
      return { ...this.view(l, true), voters: vs, points, best };
    });
    this.enter("result", TALE_TIMING.result, () => this.showScores());
  }

  private showScores() {
    for (const [id, pts] of Object.entries(this.gained)) this.ctx.addScore(id, pts);
    this.enter("scores", TALE_TIMING.scores, () => {
      if (this.round < TALE_ROUNDS) this.startRound(this.round + 1);
      else this.finish();
    });
  }

  private statsOf(id: string) {
    let st = this.stats.get(id);
    if (!st) this.stats.set(id, (st = { votes: 0, best: 0, chars: 0 }));
    return st;
  }

  private finish() {
    const top = (key: "votes" | "best" | "chars") => {
      let w: [string, number] | null = null;
      for (const p of this.ctx.players()) {
        const v = this.stats.get(p.id)?.[key] ?? 0;
        if (v > 0 && (!w || v > w[1])) w = [p.id, v];
      }
      return w;
    };
    this.awards = [];
    const votes = top("votes");
    if (votes) this.awards.push({ id: "votes", emoji: "📖", title: "Казкар вечора", playerId: votes[0], text: `голосів: ${votes[1]}` });
    const best = top("best");
    if (best) this.awards.push({ id: "best", emoji: "🪶", title: "Золоте перо", playerId: best[0], text: `найкращих рядків: ${best[1]}` });
    const long = top("chars");
    if (long) this.awards.push({ id: "long", emoji: "🗣️", title: "Невтомний оповідач", playerId: long[0], text: `літер написано: ${long[1]}` });
    this.enter("final", null);
  }

  // ---------- Дії ----------

  onAction(playerId: string, raw: unknown) {
    const a = raw as TaleAction;
    if (!a || typeof a !== "object" || !this.ctx.players().some((p) => p.id === playerId)) return;
    if (a.type === "line" && typeof a.text === "string") this.write(playerId, a.text);
    else if (a.type === "toss" && typeof a.word === "string") this.toss(playerId, a.word);
    else if (a.type === "vote" && typeof a.id === "number") this.vote(playerId, a.id);
  }

  private write(playerId: string, raw: string) {
    if (this.phase !== "write") return;
    const l = this.current().find((x) => x.author === playerId);
    if (!l) return;
    const text = cleanText(raw, TALE_LINE_MAX);
    if (!text) this.errors.set(playerId, "Напиши хоч щось 🙂");
    else {
      this.errors.delete(playerId);
      l.text = text;
    }
    this.publish();
    this.checkAllDone();
  }

  private vote(playerId: string, id: number) {
    if (this.phase !== "vote" || !this.votable(playerId).includes(id)) return;
    const mine = this.votes.get(playerId) ?? [];
    const limit = this.votesFor(playerId);
    if (mine.includes(id)) this.votes.set(playerId, mine.filter((i) => i !== id));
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

  /** Западліст: висмикує слово з речення, що пишеться, або ховає рядок на голосуванні */
  albatross(): AlbPlan | null {
    const { actors, done } = this.actorsAndDone();
    const busy = (id: string) => actors.includes(id) && !done.includes(id);
    if (this.phase === "write") return albWordSteal(this.ctx, this.timer, busy);
    if (this.phase === "vote") {
      const lines = this.allLines();
      return albOptionSteal(
        this.ctx,
        this.timer,
        busy,
        () => lines.map((l) => l.text ?? ""),
        (id, i) => this.votable(id).includes(lines[i].id) && !(this.votes.get(id) ?? []).includes(lines[i].id),
      );
    }
    return null;
  }

  private actorsAndDone() {
    const players = this.ctx.players();
    if (this.phase === "write") {
      const cur = this.current();
      const actors = players.filter((p) => cur.some((l) => l.author === p.id)).map((p) => p.id);
      return { actors, done: actors.filter((id) => cur.every((l) => l.author !== id || l.text)) };
    }
    if (this.phase === "vote") {
      const actors = players.filter((p) => this.votesFor(p.id) > 0).map((p) => p.id);
      return { actors, done: actors.filter((id) => (this.votes.get(id)?.length ?? 0) >= this.votesFor(id)) };
    }
    return { actors: [], done: [] };
  }

  private checkAllDone() {
    const next: Partial<Record<TalePhase, () => void>> = { write: () => this.endTurn(), vote: () => this.showResults() };
    const go = next[this.phase];
    if (!go) return;
    const { actors, done } = this.actorsAndDone();
    const connected = new Set(this.ctx.players().filter((p) => p.connected).map((p) => p.id));
    const active = actors.filter((id) => connected.has(id));
    if (!active.length || !active.every((id) => done.includes(id))) return;
    // Хтось іще обирає річ для наступного речення — трохи зачекаємо
    const tossing = this.phase === "write" && [...this.tosses].some(([id, t]) => !t.picked && connected.has(id));
    this.cancelTimer?.();
    this.cancelTimer = this.ctx.schedule(Math.min(tossing ? TALE_TIMING.tossGrace : TALE_TIMING.allDoneGrace, Math.max(0, this.timer!.endsAt - this.ctx.now())), go);
  }

  // ---------- Стан ----------

  private itemOf(l: Line) {
    return l.item && { ...l.item, used: !l.auto && !!l.text && usesWord(l.text, l.item.word) };
  }

  private view(l: Line, withAuthor: boolean): TaleLineView {
    return { id: l.id, story: l.story, text: l.text ?? "", author: withAuthor && !l.auto ? l.author : null, auto: l.auto, item: withAuthor ? this.itemOf(l) : null };
  }

  private tossView(id: string): TaleToss | null {
    const t = this.phase === "write" ? this.tosses.get(id) : undefined;
    if (!t) return null;
    const { emoji, title } = this.stories[t.story].start;
    return { emoji, title, options: t.options, picked: t.picked };
  }

  private publish() {
    const { actors, done } = this.actorsAndDone();
    const show = this.phase === "read" || this.phase === "vote" || this.phase === "result";
    const shown = this.phase === "intro" || this.phase === "final" ? [] : this.stories;
    this.ctx.setPublic({
      phase: this.phase,
      round: this.round,
      totalRounds: TALE_ROUNDS,
      multiplier: this.multiplier,
      timer: this.timer,
      serverNow: this.ctx.now(),
      turn: this.turn,
      totalTurns: TALE_TURNS,
      stories: shown.map((s, index) => ({
        index,
        emoji: s.start.emoji,
        title: s.start.title,
        opener: s.start.opener,
        // Тексти — лише коли казки дописано; автори — лише в результатах
        lines: show ? s.lines.map((l) => this.view(l, this.phase === "result")) : [],
      })),
      readIndex: this.readIndex,
      lineAt: this.phase === "read" ? this.lineAt : [],
      actors,
      done,
      votesEach: this.votesEach,
      results: this.phase === "result" ? this.results : [],
      gained: this.phase === "scores" ? this.gained : {},
      awards: this.phase === "final" ? this.awards : [],
    });
    const cur = this.phase === "write" ? this.current() : [];
    for (const p of this.ctx.players()) {
      const l = cur.find((x) => x.author === p.id);
      const s = l ? this.stories[l.story] : null;
      const prev = l && l.turn > 0 ? s!.lines[l.turn - 1].text : null;
      this.ctx.setPrivate(p.id, {
        task:
          l && s
            ? {
                story: l.story,
                turn: l.turn,
                totalTurns: TALE_TURNS,
                emoji: s.start.emoji,
                title: s.start.title,
                prev: prev ?? s.start.opener,
                prevIsOpener: prev === null,
                prompt: l.prompt,
                last: l.turn === TALE_TURNS - 1,
                text: l.text,
                item: l.item?.word ?? null,
              }
            : null,
        mine: this.allLines()
          .filter((x) => x.author === p.id)
          .map((x) => x.id),
        myVotes: this.votes.get(p.id) ?? [],
        toss: this.tossView(p.id),
        error: this.errors.get(p.id) ?? null,
      });
    }
  }
}

export const taleGame: GameDefinition = {
  info: getGame("tale")!,
  create: (ctx) => new TaleGame(ctx),
  library: ({ adult }) => [...TALE_STARTS, ...(adult ? TALE_STARTS_ADULT : [])].map((t) => t.id),
};
