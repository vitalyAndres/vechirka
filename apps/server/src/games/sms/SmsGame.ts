import {
  SMS_MAX,
  SMS_POINTS,
  getGame,
  type AlbPlan,
  type SmsAction,
  type SmsAward,
  type SmsEvent,
  type SmsKind,
  type SmsMsg,
  type SmsPhase,
  type SmsPrivate,
  type SmsPublic,
  type SmsReveal,
  type SmsSide,
  type SmsStory,
} from "@vechirka/shared";
import type { GameContext, GameDefinition, GameInstance } from "../types.ts";
import { albOptionSteal, albWordSteal } from "../albatross.ts";
import { unseen } from "../seen.ts";
import { cleanText, normalizeAnswer, shuffle } from "../util.ts";
import { SMS_EVENTS, SMS_FILLERS, SMS_MOODS, SMS_STORIES, SMS_TYPOS } from "./content.ts";

/** Тривалості фаз, мс */
export const SMS_TIMING = {
  intro: 12_000,
  brief: 7000,
  write: 55_000,
  pick: 30_000,
  guess: 25_000,
  reveal: 9000,
  /** Усі впорались: коротка пауза, щоб устигнути передумати */
  grace: 900,
  /** Читання: ~70 мс на літеру й пауза між повідомленнями */
  readLead: 1500,
  readChar: 70,
  readGap: 900,
  readTail: 3500,
};
const speed = Number(process.env.GAME_SPEED) || 1;
if (speed !== 1) for (const k of Object.keys(SMS_TIMING) as (keyof typeof SMS_TIMING)[]) SMS_TIMING[k] /= speed;

/** Скільки переписок і скільки повідомлень у кожній дописують гравці */
export const SMS_MODES: Record<string, { chats: number; turns: number }> = { two: { chats: 2, turns: 4 }, one: { chats: 1, turns: 5 } };

interface Draft {
  id: number;
  author: string;
  text: string;
}

interface Stats {
  votes: number;
  fooled: number;
  right: number;
  framed: number;
}

/** Автозаміна: одне довге слово стає зовсім іншим */
export function autocorrect(text: string, random: () => number): { text: string; typo: { was: string; now: string } } | null {
  const words = [...text.matchAll(/[\p{L}][\p{L}'’ʼ-]{4,}/gu)];
  if (!words.length) return null;
  const w = words[Math.floor(random() * words.length)];
  const pool = SMS_TYPOS.filter((x) => x !== w[0].toLocaleLowerCase("uk"));
  let now = pool[Math.floor(random() * pool.length)];
  if (w[0][0] !== w[0][0].toLocaleLowerCase("uk")) now = now[0].toLocaleUpperCase("uk") + now.slice(1);
  return { text: text.slice(0, w.index) + now + text.slice(w.index + w[0].length), typo: { was: w[0], now } };
}

export class SmsGame implements GameInstance {
  private phase: SmsPhase = "intro";
  private chat = 0;
  private turn = 0;
  private timer: { endsAt: number; duration: number } | null = null;
  private cancelTimer: (() => void) | null = null;
  private finishing = false;

  private story: SmsStory | null = null;
  private messages: SmsMsg[] = [];
  private minute = 0;
  private events: SmsEvent[] = [];
  private eventAfter = new Set<number>();
  private typoTurn = 0;

  private texts = new Map<string, string>();
  private frames = new Map<string, string>();
  private moods = new Map<string, string>();
  private errors = new Map<string, string>();
  private drafts: Draft[] = [];
  private votes = new Map<string, number>();
  private guesses = new Map<string, string>();
  private winner: Draft | null = null;
  private reveal: SmsReveal | null = null;
  private gained: Record<string, number> = {};
  private lineAt: number[] = [];
  private stats = new Map<string, Stats>();
  private awards: SmsAward[] = [];

  constructor(private ctx: GameContext<SmsPublic, SmsPrivate>) {}

  private get mode() {
    return SMS_MODES[this.ctx.mode ?? ""] ?? SMS_MODES.two;
  }
  private get mult() {
    return this.chat > 1 ? 2 : 1;
  }
  /** Першим відповідає той, кому прилетіло, далі по черзі */
  private get side(): SmsSide {
    return this.turn % 2 ? "them" : "me";
  }

  start() {
    this.enter("intro", SMS_TIMING.intro, () => this.startChat());
  }

  dispose() {
    this.cancelTimer?.();
    this.cancelTimer = null;
  }

  private enter(phase: SmsPhase, duration: number | null, next?: () => void) {
    this.cancelTimer?.();
    this.cancelTimer = null;
    this.finishing = false;
    this.phase = phase;
    this.timer = null;
    if (duration !== null && next) {
      this.timer = { endsAt: this.ctx.now() + duration, duration };
      this.cancelTimer = this.ctx.schedule(duration, next);
    }
    this.publish();
  }

  private pickOne<T>(arr: readonly T[]): T {
    return arr[Math.floor(this.ctx.random() * arr.length)];
  }

  // ---------- Переписка ----------

  private startChat() {
    this.chat++;
    this.turn = 0;
    this.story = this.pickOne(unseen(this.ctx.usedContent, SMS_STORIES, 1, this.ctx.random));
    this.ctx.usedContent.add(this.story.id);
    this.messages = [];
    this.reveal = null;
    this.gained = {};
    this.drafts = [];
    this.minute = 1 + Math.floor(this.ctx.random() * 9);
    this.say("me", "text", this.story.open);
    // Двічі за переписку чат щось підкидає сам, а раз втручається автозаміна
    const { turns } = this.mode;
    this.eventAfter = new Set(shuffle(Array.from({ length: turns - 1 }, (_, i) => i + 1), this.ctx.random).slice(0, 2));
    this.typoTurn = 2 + Math.floor(this.ctx.random() * (turns - 1));
    if (this.events.length < 2) this.events = shuffle(SMS_EVENTS, this.ctx.random);
    this.enter("brief", SMS_TIMING.brief, () => this.startTurn());
  }

  private say(side: SmsSide, kind: SmsKind, text: string, typo: SmsMsg["typo"] = null) {
    const m: SmsMsg = { n: this.messages.length, side, kind, text, at: `03:${String(Math.min(59, this.minute)).padStart(2, "0")}`, author: null, typo };
    this.minute += 1 + Math.floor(this.ctx.random() * 4);
    this.messages.push(m);
  }

  private startTurn() {
    // Підкинуте належить тому, хто щойно писав: наступному з цим жити
    if (this.eventAfter.has(this.turn)) {
      const e = this.events.pop()!;
      this.say(this.side, e.kind, e.text);
    }
    this.turn++;
    this.texts.clear();
    this.frames.clear();
    this.errors.clear();
    this.votes.clear();
    this.guesses.clear();
    this.drafts = [];
    this.winner = null;
    this.reveal = null;
    this.gained = {};
    const moods = shuffle(SMS_MOODS, this.ctx.random);
    this.ctx.players().forEach((p, i) => this.moods.set(p.id, moods[i % moods.length]));
    this.enter("write", SMS_TIMING.write, () => this.startPick());
  }

  private startPick() {
    this.drafts = shuffle([...this.texts], this.ctx.random).map(([author, text], id) => ({ id, author, text }));
    if (!this.drafts.length) {
      this.say(this.side, "text", this.pickOne(SMS_FILLERS[this.side]));
      this.reveal = { author: null, guesses: [], frame: null };
      return this.enter("reveal", SMS_TIMING.reveal, () => this.nextTurn());
    }
    if (this.drafts.length === 1) return this.send();
    this.enter("pick", SMS_TIMING.pick, () => this.send());
  }

  private votesOf(id: number) {
    return [...this.votes.values()].filter((v) => v === id).length;
  }

  /** Найкраща чернетка летить у чат */
  private send() {
    const top = Math.max(...this.drafts.map((d) => this.votesOf(d.id)));
    this.winner = this.pickOne(this.drafts.filter((d) => this.votesOf(d.id) === top));
    const fixed = this.turn === this.typoTurn ? autocorrect(this.winner.text, this.ctx.random) : null;
    this.say(this.side, "text", fixed?.text ?? this.winner.text, fixed?.typo ?? null);
    this.enter("guess", SMS_TIMING.guess, () => this.showReveal());
  }

  private showReveal() {
    const { author } = this.winner!;
    const guesses = [...this.guesses].filter(([by]) => by !== author).map(([by, on]) => ({ by, on }));
    const wrong = guesses.filter((g) => g.on !== author);
    const target = this.frames.get(author);
    const fooled = wrong.filter((g) => g.on === target).length;
    this.reveal = { author, guesses, frame: target ? { on: target, fooled } : null };
    const give = (id: string, n: number) => n && (this.gained[id] = (this.gained[id] ?? 0) + n * this.mult);
    for (const d of this.drafts) {
      const v = this.votesOf(d.id);
      give(d.author, v * SMS_POINTS.vote);
      this.statsOf(d.author).votes += v;
    }
    for (const g of guesses)
      if (g.on === author) {
        give(g.by, SMS_POINTS.guess);
        this.statsOf(g.by).right++;
      }
    give(author, wrong.length * SMS_POINTS.fooled + fooled * SMS_POINTS.frame);
    const st = this.statsOf(author);
    st.fooled += wrong.length;
    st.framed += fooled;
    for (const [id, n] of Object.entries(this.gained)) this.ctx.addScore(id, n);
    this.messages.at(-1)!.author = author;
    this.enter("reveal", SMS_TIMING.reveal, () => this.nextTurn());
  }

  private nextTurn() {
    if (this.turn < this.mode.turns) return this.startTurn();
    // Переписку закінчено: ведучий читає її вголос від початку
    let t = SMS_TIMING.readLead;
    this.lineAt = this.messages.map((m) => {
      const at = Math.round(t);
      t += SMS_TIMING.readGap + (m.text.length + (m.kind === "text" ? 6 : 24)) * SMS_TIMING.readChar;
      return at;
    });
    this.enter("read", Math.round(t + SMS_TIMING.readTail), () => (this.chat < this.mode.chats ? this.startChat() : this.finish()));
  }

  private statsOf(id: string) {
    let s = this.stats.get(id);
    if (!s) this.stats.set(id, (s = { votes: 0, fooled: 0, right: 0, framed: 0 }));
    return s;
  }

  private finish() {
    const add = (id: string, emoji: string, title: string, key: keyof Stats, text: (n: number) => string) => {
      const best = this.ctx
        .players()
        .map((p) => ({ id: p.id, n: this.stats.get(p.id)?.[key] ?? 0 }))
        .sort((a, b) => b.n - a.n)[0];
      if (best?.n) this.awards.push({ id, emoji, title, playerId: best.id, text: text(best.n) });
    };
    this.awards = [];
    add("votes", "🌙", "Нічне перо", "votes", (n) => `голосів за повідомлення: ${n}`);
    add("fooled", "🎭", "Чисті руки", "fooled", (n) => `збито зі сліду: ${n}`);
    add("right", "🔍", "Цифрова криміналістика", "right", (n) => `авторів викрито: ${n}`);
    add("framed", "🪤", "Підстава року", "framed", (n) => `підстав спрацювало: ${n}`);
    this.enter("final", null);
  }

  // ---------- Дії ----------

  onAction(id: string, raw: unknown) {
    const a = raw as SmsAction;
    if (!a || typeof a !== "object" || !this.ctx.players().some((p) => p.id === id)) return;
    const other = (x: unknown): x is string => typeof x === "string" && x !== id && this.ctx.players().some((p) => p.id === x);
    if (a.t === "text" && this.phase === "write" && typeof a.text === "string") {
      const text = cleanText(a.text, SMS_MAX);
      this.errors.delete(id);
      if (!text) this.errors.set(id, "Порожнє повідомлення ще підозріліше");
      else if ([...this.texts].some(([p, t]) => p !== id && normalizeAnswer(t) === normalizeAnswer(text))) this.errors.set(id, "Таке вже хтось пише. Гірше за тебе, але швидше");
      else this.texts.set(id, text);
    } else if (a.t === "frame" && this.phase === "write") {
      if (a.on === null) this.frames.delete(id);
      else if (other(a.on)) this.frames.set(id, a.on);
      else return;
    } else if (a.t === "vote" && this.phase === "pick") {
      if (!this.drafts.some((d) => d.id === a.id && d.author !== id)) return;
      this.votes.set(id, a.id);
    } else if (a.t === "guess" && this.phase === "guess" && other(a.on)) this.guesses.set(id, a.on);
    else return;
    this.publish();
    this.checkDone();
  }

  onConnectionChange() {
    this.publish();
    this.checkDone();
  }

  albatross(): AlbPlan | null {
    const { actors, done } = this.progress();
    const busy = (id: string) => actors.includes(id) && !done.includes(id);
    if (this.phase === "write") return albWordSteal(this.ctx, this.timer, busy);
    if (this.phase === "pick")
      return albOptionSteal(
        this.ctx,
        this.timer,
        busy,
        () => this.drafts.map((d) => d.text),
        (id, i) => this.drafts[i].author !== id,
      );
    return null;
  }

  /** Під час читання сміються з того, що звучить зараз */
  laughable() {
    if (this.phase !== "read" || !this.timer) return null;
    const elapsed = this.ctx.now() - (this.timer.endsAt - this.timer.duration);
    const m = this.messages[this.lineAt.filter((t) => elapsed >= t).length - 1];
    return m?.author ? { key: `sms-${this.chat}-${m.n}`, authors: [m.author] } : null;
  }

  private progress(): { actors: string[]; done: string[] } {
    const ids = this.ctx.players().map((p) => p.id);
    const by = (actors: string[], has: (id: string) => boolean) => ({ actors, done: actors.filter(has) });
    if (this.phase === "write") return by(ids, (id) => this.texts.has(id));
    if (this.phase === "pick") return by(ids, (id) => this.votes.has(id));
    // Автор теж у списку: інакше його видно з того, що на нього не чекають
    if (this.phase === "guess") return by(ids, (id) => this.guesses.has(id));
    return { actors: [], done: [] };
  }

  private checkDone() {
    if (this.finishing) return;
    const next: Partial<Record<SmsPhase, () => void>> = { write: () => this.startPick(), pick: () => this.send(), guess: () => this.showReveal() };
    const go = next[this.phase];
    if (!go) return;
    const { actors, done } = this.progress();
    const on = new Set(this.ctx.players().filter((p) => p.connected).map((p) => p.id));
    const active = actors.filter((id) => on.has(id));
    if (!active.length || !active.every((id) => done.includes(id))) return;
    // Після власного повідомлення ще треба встигнути когось підставити
    const wait = this.phase === "write" ? SMS_TIMING.grace * 4 : SMS_TIMING.grace;
    this.finishing = true;
    this.cancelTimer?.();
    this.cancelTimer = this.ctx.schedule(Math.min(wait, Math.max(0, this.timer!.endsAt - this.ctx.now())), go);
  }

  // ---------- Стан ----------

  private publish() {
    const { actors, done } = this.progress();
    const open = this.phase === "reveal";
    this.ctx.setPublic({
      phase: this.phase,
      chat: this.chat,
      totalChats: this.mode.chats,
      turn: this.turn,
      totalTurns: this.mode.turns,
      multiplier: this.mult,
      timer: this.timer,
      serverNow: this.ctx.now(),
      story: this.story,
      side: this.side,
      messages: this.phase === "final" ? [] : this.messages,
      drafts: this.phase === "pick" || open ? this.drafts.map((d) => ({ id: d.id, text: d.text, author: open ? d.author : null, votes: open ? this.votesOf(d.id) : 0 })) : [],
      actors,
      done,
      reveal: open ? this.reveal : null,
      gained: open ? this.gained : {},
      lineAt: this.phase === "read" ? this.lineAt : [],
      awards: this.awards,
    });
    for (const { id } of this.ctx.players())
      this.ctx.setPrivate(id, {
        mood: this.moods.get(id) ?? "",
        text: this.texts.get(id) ?? null,
        frame: this.frames.get(id) ?? null,
        own: this.drafts.find((d) => d.author === id)?.id ?? null,
        vote: this.votes.get(id) ?? null,
        guess: this.guesses.get(id) ?? null,
        mine: this.winner?.author === id,
        error: this.errors.get(id) ?? null,
      });
  }
}

export const smsGame: GameDefinition = {
  info: getGame("sms")!,
  create: (ctx) => new SmsGame(ctx),
  library: () => SMS_STORIES.map((s) => s.id),
};
