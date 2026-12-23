import {
  ALB_CONTACT_MS,
  getGame,
  REV_MAX_MS,
  REV_OWN_MAX,
  REV_REPLAYS,
  type AlbPlan,
  type RevAward,
  type RevClip,
  type RevDevice,
  type RevKind,
  type RevMode,
  type RevPhase,
  type RevPlay,
  type RevPrivate,
  type RevPublic,
  type RevRec,
  type RevTwist,
} from "@vechirka/shared";
import type { GameContext, GameDefinition, GameInstance, HallWager } from "../types.ts";
import { albHasTime } from "../albatross.ts";
import { cleanText, shuffle, withAdult } from "../util.ts";
import { chew, clean, mimic, reversed, similarity, stretch, type Pcm } from "./dsp.ts";
import { revDecoys, type RevPhrase } from "./phrases.ts";
import { closeDoor, closeStudio, dropClip, openDoor, openStudio, putClip, voiced, voicedPhrases } from "./tapes.ts";
import { staleness } from "../seen.ts";

/** Запам'ятовуємо саму фразу: її номер зсунеться, щойно список поповниться */
const revKey = (p: RevPhrase) => `reverse:${p.text}`;

const SPEED = Number(process.env.GAME_SPEED ?? 1) || 1;
const t = (ms: number) => Math.round(ms / SPEED);

export const REV_TIMING = {
  intro: t(16_000),
  /** Чекаємо решту, коли хтось уже може писати */
  mic: t(45_000),
  card: t(7_500),
  write: t(25_000),
  /** Запис: слухати, пробувати, писати */
  say: t(30_000),
  rec: t(35_000),
  /** Чи не переписати? */
  keep: t(6_000),
  upload: 7_000,
  answer: t(9_000),
  vote: t(18_000),
  reveal: t(9_500),
  gap: 650,
};

const TWIST_RATE: Partial<Record<RevTwist, number>> = { chip: 1.32, bass: 0.76 };
const MAX_REPEATERS = 4;

interface Take {
  by: string;
  raw: Pcm;
  rawClip: RevClip;
  flip: RevClip;
  sim: number;
}
interface Memo {
  take: Take;
  text: string;
  round: number;
  votes: number;
  hits: number;
}

class ReverseGame implements GameInstance {
  private ctx: GameContext<RevPublic, RevPrivate>;
  private mode: RevMode;
  private phase: RevPhase = "intro";
  private round = 0;
  private plan: RevKind[] = [];
  private kind: RevKind = "guess";
  private twist: RevTwist | null = null;
  private timer: RevPublic["timer"] = null;
  private pending = new Set<() => void>();
  private order: string[];

  private studio: string;
  private tv: RevPublic["tv"] = "unknown";
  private phones = new Set<string>();
  private want = new Map<string, RevDevice>();

  private author: string | null = null;
  private performers: string[] = [];
  private turn = 0;
  private rec: RevRec | null = null;
  private recStop: (() => void) | null = null;
  private fresh: Pcm | null = null;
  private play: RevPlay | null = null;
  private playId = 0;
  private playEnds = 0;

  private phrase: RevPhrase | null = null;
  private text = "";
  private showText = false;
  private picks: RevPhrase[] = [];
  /** Оригінал і те, що звучить навпаки */
  private orig: Pcm | null = null;
  private origClip: RevClip | null = null;
  private back: Pcm | null = null;
  private backClip: RevClip | null = null;
  private takes: Take[] = [];
  private shown = 0;

  private options: string[] = [];
  private right = -1;
  private worth = 0;
  private answers = new Map<string, { i: number; worth: number }>();
  private votes = new Map<string, string>();
  private gained: Record<string, number> = {};
  private revealed = false;

  private turns = new Map<string, number>();
  private authored = new Map<string, number>();
  private memo: Memo[] = [];
  private guessed = new Map<string, number>();
  private hitList: RevPublic["hits"] = [];
  private awards: RevAward[] = [];
  private urls: string[] = [];
  private over = false;

  constructor(ctx: GameContext<RevPublic, RevPrivate>) {
    this.ctx = ctx;
    this.mode = (["main", "parrot", "guess", "chain"] as const).find((m) => m === ctx.mode) ?? "main";
    this.order = ctx.players().map((p) => p.id);
    this.studio = openStudio((ok) => this.onTv(ok));
  }

  start() {
    const n = this.order.length;
    const main: RevKind[] = n === 2 ? ["guess", "parrot", "guess", "parrot", "guess"] : n <= 4 ? ["guess", "parrot", "guess", "parrot", "guess", "chain"] : ["guess", "parrot", "guess", "guess", "parrot", "chain"];
    const only = process.env.REVERSE_KINDS?.split(",") as RevKind[] | undefined;
    this.plan =
      only ??
      (this.mode === "main"
        ? main
        : this.mode === "parrot"
          ? Array(Math.max(4, Math.min(6, n))).fill("parrot")
          : this.mode === "guess"
            ? Array(n <= 4 ? 6 : Math.min(8, n + 1)).fill("guess")
            : Array(n >= 6 ? 3 : 4).fill("chain"));
    this.enter("intro", REV_TIMING.intro, () => this.toMic());
  }

  // ---------- Дрібні помічники ----------

  private later(ms: number, fn: () => void) {
    const stop = this.ctx.schedule(ms, () => {
      this.pending.delete(stop);
      fn();
    });
    this.pending.add(stop);
    return () => {
      stop();
      this.pending.delete(stop);
    };
  }

  private enter(phase: RevPhase, ms: number | null, next?: () => void) {
    for (const stop of this.pending) stop();
    this.pending.clear();
    this.phase = phase;
    this.timer = ms === null ? null : { endsAt: this.ctx.now() + ms, duration: ms };
    if (ms !== null && next) this.later(ms, next);
    this.publish();
  }

  private player(id: string | null) {
    return this.ctx.players().find((p) => p.id === id);
  }
  private here() {
    return this.ctx.players().filter((p) => p.connected || p.bot);
  }
  private clip(x: Pcm) {
    const c = putClip(x);
    this.urls.push(c.url);
    return c;
  }
  private emit(clip: RevClip, what: RevPlay["what"], by: string | null = null, rate = 1) {
    this.play = { id: ++this.playId, clip, rate, what, by };
    const ms = clip.ms / rate;
    this.playEnds = this.ctx.now() + ms;
    return ms;
  }

  // ---------- Мікрофони ----------

  private onTv(ok: boolean) {
    if (this.over) return;
    this.tv = ok ? "ok" : "no";
    if (this.phase === "mic") this.checkMics();
    this.publish();
  }

  private deviceOf(id: string): RevDevice | null {
    const phone = this.phones.has(id);
    const want = this.want.get(id);
    if (want === "tv" && this.tv === "ok") return "tv";
    if (phone) return "phone";
    return this.tv === "ok" ? "tv" : null;
  }
  private canRecord(id: string) {
    return !!this.player(id)?.bot || !!this.deviceOf(id);
  }

  private toMic() {
    if (this.here().every((p) => this.canRecord(p.id))) return this.nextRound();
    this.enter("mic", null);
    this.checkMics();
  }

  private checkMics() {
    const people = this.here().filter((p) => !p.bot);
    if (people.every((p) => this.canRecord(p.id))) {
      this.timer = null;
      for (const stop of this.pending) stop();
      this.pending.clear();
      this.later(t(1500), () => this.nextRound());
    } else if (!this.timer && people.some((p) => this.canRecord(p.id))) {
      // Решта встигне ввімкнути свій мікрофон, а ні — то вгадуватиме
      this.timer = { endsAt: this.ctx.now() + REV_TIMING.mic, duration: REV_TIMING.mic };
      this.later(REV_TIMING.mic, () => this.nextRound());
    }
    this.publish();
  }

  // ---------- Раунд ----------

  private nextRound() {
    if (this.round >= this.plan.length || this.here().length < 1) return this.toHits();
    this.round++;
    const able = this.here().filter((p) => this.canRecord(p.id));
    if (!able.length) return this.toHits();
    this.kind = this.plan[this.round - 1];
    this.author = null;
    this.phrase = null;
    this.text = "";
    this.showText = false;
    this.orig = this.back = null;
    this.origClip = this.backClip = null;
    this.takes = [];
    this.shown = 0;
    this.options = [];
    this.right = -1;
    this.worth = 0;
    this.answers.clear();
    this.votes.clear();
    this.gained = {};
    this.revealed = false;
    this.play = null;
    this.rec = null;
    this.turn = 0;
    this.picks = [];
    // Хто найменше стояв біля мікрофона, той і йде
    const line = shuffle(able, this.ctx.random)
      .map((p) => p.id)
      .sort((a, b) => (this.turns.get(a) ?? 0) - (this.turns.get(b) ?? 0));
    if (this.kind === "parrot") {
      const who = [...line].sort((a, b) => (this.authored.get(a) ?? 0) - (this.authored.get(b) ?? 0));
      // Людина цікавіша за бота: хай першою каже вона
      this.author = who.find((id) => !this.player(id)?.bot && !this.authored.get(id)) ?? who[0];
      this.authored.set(this.author, (this.authored.get(this.author) ?? 0) + 1);
      const rest = line.filter((id) => id !== this.author).slice(0, MAX_REPEATERS);
      // Удвох і втрьох автор теж повторює власну фразу — навпаки вона вже чужа
      this.performers = line.length <= 3 ? [...rest, this.author] : rest;
    } else this.performers = this.kind === "guess" ? line.slice(0, 2) : shuffle(line.slice(0, 6), this.ctx.random);
    for (const id of this.performers) this.turns.set(id, (this.turns.get(id) ?? 0) + 1);

    const forced = process.env.REVERSE_TWISTS?.split(",")[this.round - 1];
    const last = this.round === this.plan.length;
    const pool: RevTwist[] = this.kind === "chain" ? [] : ["chip", "bass", "battery"];
    this.twist = forced !== undefined ? ((forced === "none" ? null : forced) as RevTwist | null) : last ? "gold" : this.round > 1 && pool.length && this.ctx.random() < 0.6 ? pool[Math.floor(this.ctx.random() * pool.length)] : null;

    if (this.kind === "parrot") this.picks = this.choosePhrases(4);
    else this.setPhrase(this.choosePhrases(1)[0]);
    this.enter("card", REV_TIMING.card, () => (this.kind === "parrot" ? this.toWrite() : this.toListen()));
  }

  /** Спершу короткі фрази, наприкінці довші */
  private choosePhrases(n: number): RevPhrase[] {
    const all = voicedPhrases();
    const pool = withAdult(all.filter((p) => !p.adult), all.filter((p) => p.adult), this.ctx.adult, this.ctx.random, (p) => !this.ctx.usedContent.has(revKey(p)));
    const old = staleness(this.ctx.usedContent, pool, revKey);
    const goal = 5 + (3.5 * (this.round - 1)) / Math.max(1, this.plan.length - 1) - (this.kind === "chain" ? 1 : 0);
    const best = pool
      .map((p) => ({ p, k: Math.abs(p.size - goal) + this.ctx.random() * 2.4 + old(p) * 50 }))
      .sort((a, b) => a.k - b.k)
      .slice(0, n)
      .map((x) => x.p);
    for (const p of best) this.ctx.usedContent.add(revKey(p));
    return best;
  }

  private setPhrase(p: RevPhrase, pcm: Pcm = voiced(p)) {
    this.phrase = p;
    this.text = p.text;
    this.setSound(pcm);
  }
  private setSound(pcm: Pcm) {
    this.orig = pcm;
    this.origClip = this.clip(pcm);
    this.back = reversed(this.twist === "battery" ? stretch(pcm, 0.78) : pcm);
    this.backClip = this.clip(this.back);
  }

  private get flipRate() {
    return (this.twist && TWIST_RATE[this.twist]) || 1;
  }
  private get mult() {
    return this.twist === "gold" ? 2 : 1;
  }

  // ---------- «Папуги»: фраза автора ----------

  private toWrite() {
    if (!this.here().some((p) => p.id === this.author)) return this.dictate();
    this.enter("write", REV_TIMING.write, () => this.wrote(this.picks[0].text));
    if (this.player(this.author)?.bot) this.later(t(1200 + this.ctx.random() * 1500), () => this.wrote(this.picks[Math.floor(this.ctx.random() * this.picks.length)].text));
  }

  private wrote(text: string) {
    this.text = text;
    this.phrase = this.picks.find((p) => p.text === text) ?? null;
    if (this.player(this.author)?.bot) return this.dictate();
    this.startRec("say", this.author!, REV_TIMING.say, () => this.dictate());
  }

  /** Автор мовчить (або бот): фразу читає диктор */
  private dictate() {
    const p = this.phrase ?? this.picks[0];
    this.setPhrase(p);
    this.showText = true;
    this.toListen();
  }

  // ---------- Слухаємо й повторюємо ----------

  private toListen() {
    const c = this.backClip!;
    const total = c.ms * 2 + REV_TIMING.gap * 3;
    this.enter("listen", total, () => this.toTurn(0));
    this.later(REV_TIMING.gap, () => (this.emit(c, "back"), this.publish()));
    this.later(REV_TIMING.gap * 2 + c.ms, () => (this.emit(c, "back"), this.publish()));
  }

  /** Що саме повторює черговий: у «Ланцюжку» — попередній запис */
  private source(): { pcm: Pcm; clip: RevClip } {
    const prev = this.kind === "chain" ? this.takes[this.takes.length - 1] : undefined;
    return prev ? { pcm: prev.raw, clip: prev.rawClip } : { pcm: this.back!, clip: this.backClip! };
  }

  private toTurn(i: number): void {
    this.closeRec();
    this.turn = i;
    const id = this.performers[i];
    if (!id) return this.toFlip();
    if (!this.here().some((p) => p.id === id) || !this.canRecord(id)) return this.toTurn(i + 1);
    this.startRec("rec", id, REV_TIMING.rec, () => this.toTurn(i + 1));
    // Першому щойно програли двічі; решті — нагадуємо
    if (i > 0) this.later(REV_TIMING.gap, () => this.rec?.state === "ready" && (this.emit(this.source().clip, "back"), this.publish()));
    if (this.player(id)?.bot) this.botTurn(i > 0 ? this.source().clip.ms + 900 : 500);
  }

  private startRec(phase: "say" | "rec", id: string, ms: number, onTimeout: () => void) {
    this.rec = { key: "", by: id, device: this.deviceOf(id) ?? "tv", state: "ready", replays: phase === "rec" ? REV_REPLAYS : 0, redo: 1, error: null, clip: null };
    this.rec.key = openDoor((pcm) => this.onSound(pcm));
    this.enter(phase, ms, () => {
      // Час вийшов посеред запису — дочекаємось його
      if (this.rec?.state === "done") return this.keep();
      if (this.rec?.state === "on") this.recOff();
      if (this.rec?.state === "busy") return void this.later(REV_TIMING.upload, onTimeout);
      onTimeout();
    });
  }

  private closeRec() {
    this.recStop?.();
    this.recStop = null;
    if (this.rec) closeDoor(this.rec.key);
    this.rec = null;
    this.fresh = null;
  }

  private recOn() {
    const r = this.rec!;
    r.state = "on";
    r.error = null;
    this.play = null;
    // Тримати кнопку можна довго, а плівка скінченна
    this.recStop = this.later(REV_MAX_MS, () => this.recOff());
    this.publish();
  }
  private recOff() {
    if (this.rec?.state !== "on") return;
    this.recStop?.();
    this.rec.state = "busy";
    this.recStop = this.later(REV_TIMING.upload, () => this.recFail("lost"));
    this.publish();
  }
  private recFail(error: "quiet" | "lost") {
    const r = this.rec;
    if (!r) return;
    this.recStop?.();
    closeDoor(r.key);
    r.key = openDoor((pcm) => this.onSound(pcm));
    r.state = "ready";
    r.error = error;
    this.publish();
  }

  /** Запис прийшов (з ТВ чи з телефона) */
  private onSound(pcm: Pcm) {
    const r = this.rec;
    if (this.over || !r || (r.state !== "busy" && r.state !== "on")) return;
    const x = clean(pcm);
    if (!x) return this.recFail("quiet");
    this.recStop?.();
    this.fresh = x;
    r.state = "done";
    r.clip = this.clip(x);
    this.recStop = this.later(this.player(r.by)?.bot ? t(900) : r.redo > 0 ? REV_TIMING.keep : t(1200), () => this.keep());
    this.publish();
  }

  /** Лишаємо цей запис */
  private keep() {
    const x = this.fresh;
    const id = this.rec?.by;
    if (!x || !id) return;
    if (this.phase === "say") {
      this.closeRec();
      this.setSound(x);
      this.showText = true;
      return this.toListen();
    }
    this.addTake(id, x);
    this.toTurn(this.turn + 1);
  }

  private addTake(id: string, x: Pcm) {
    const src = this.source().pcm;
    const others = this.strangers(4).map((p) => reversed(voiced(p)));
    this.takes.push({ by: id, raw: x, rawClip: this.clip(x), flip: this.clip(reversed(x)), sim: similarity(src, x, others) });
  }
  private strangers(n: number) {
    const size = this.phrase?.size ?? 6;
    return voicedPhrases()
      .filter((p) => p.text !== this.text)
      .map((p) => ({ p, k: Math.abs(p.size - size) + this.ctx.random() }))
      .sort((a, b) => a.k - b.k)
      .slice(0, n)
      .map((x) => x.p);
  }

  private botTurn(wait: number) {
    const src = this.source().pcm;
    const donor = reversed(voiced(this.strangers(1)[0]));
    // Бот має лишатися суперником, а не еталоном: із трьох спроб беремо ту, що ближча до задуманої схожості
    const goal = 15 + this.ctx.random() * 70;
    const others = this.strangers(4).map((p) => reversed(voiced(p)));
    const [{ x }] = [0, 1, 2]
      .map(() => mimic(src, 0.65 + this.ctx.random() * 0.7, donor, this.ctx.random))
      .map((x) => ({ x, off: Math.abs(similarity(src, x, others) - goal) }))
      .sort((a, b) => a.off - b.off);
    this.later(wait + t(900 + this.ctx.random() * 1200), () => {
      if (this.rec?.state !== "ready") return;
      this.recOn();
      this.later((x.length / 16_000) * 1000, () => this.onSound(x));
    });
  }

  // ---------- Перевертаємо ----------

  private toFlip() {
    this.closeRec();
    this.play = null;
    if (!this.takes.length) return this.toReveal();
    const guess = this.kind !== "parrot";
    const line = this.kind === "chain" ? [...this.takes].reverse() : this.takes;
    if (guess) {
      const pool = voicedPhrases().filter((p) => !p.adult || this.ctx.adult).map((p) => p.text);
      this.options = shuffle([this.text, ...revDecoys(this.text, pool, 4, this.ctx.random)], this.ctx.random);
      this.right = this.options.indexOf(this.text);
      this.worth = 300;
    }
    const gap = REV_TIMING.gap * 1.6;
    const laps = this.kind === "guess" ? 2 : 1;
    let at = REV_TIMING.gap * 2;
    const steps: { at: number; k: number }[] = [];
    for (let l = 0; l < laps; l++)
      for (let k = 0; k < line.length; k++) {
        steps.push({ at, k: l * line.length + k });
        at += line[k].flip.ms / this.flipRate + gap;
      }
    const total = at + (guess ? REV_TIMING.answer : t(1500));
    this.enter("flip", total, () => (guess ? this.toReveal() : this.toVote()));
    if (guess) this.botAnswers();
    for (const s of steps)
      this.later(s.at, () => {
        const take = line[s.k % line.length];
        this.shown = Math.min(line.length, s.k + 1);
        // Що далі, то зрозуміліше — і то дешевше
        if (guess) this.worth = Math.round((300 - (200 * s.k) / Math.max(1, steps.length - 1)) / 10) * 10;
        this.emit(take.flip, "flip", take.by, this.flipRate);
        this.publish();
      });
    // Усі вже відповіли — дослухаємо коло й далі
    this.flipFloor = this.ctx.now() + (steps[Math.min(steps.length, line.length) - 1].at + line[line.length - 1].flip.ms / this.flipRate + gap);
  }
  private flipFloor = 0;

  private botAnswers() {
    for (const p of this.here())
      if (p.bot)
        this.later(t(4500 + this.ctx.random() * 9000), () => {
          const i = this.ctx.random() < 0.5 ? this.right : Math.floor(this.ctx.random() * this.options.length);
          this.answer(p.id, i);
        });
  }

  private answer(id: string, i: number) {
    if (this.phase !== "flip" || !this.options[i] || this.answers.has(id)) return;
    this.answers.set(id, { i, worth: this.worth });
    if (this.here().every((p) => this.answers.has(p.id))) {
      const left = Math.max(t(900), this.flipFloor - this.ctx.now());
      if (this.timer && this.ctx.now() + left < this.timer.endsAt) {
        this.timer = { endsAt: this.ctx.now() + left, duration: this.timer.duration };
        this.later(left, () => this.phase === "flip" && this.toReveal());
      }
    }
    this.publish();
  }

  // ---------- Голосування й розкриття ----------

  private toVote() {
    const by = new Set(this.takes.map((x) => x.by));
    if (by.size < 2 || this.here().length < 3) return this.toReveal();
    this.play = null;
    this.enter("vote", REV_TIMING.vote, () => this.toReveal());
    for (const p of this.here())
      if (p.bot)
        this.later(t(1500 + this.ctx.random() * 5000), () => {
          const c = [...by].filter((id) => id !== p.id);
          this.vote(p.id, c[Math.floor(this.ctx.random() * c.length)]);
        });
  }

  private vote(id: string, target: unknown) {
    if (this.phase !== "vote" || typeof target !== "string" || target === id || !this.takes.some((x) => x.by === target)) return;
    this.votes.set(id, target);
    if (this.here().every((p) => this.votes.has(p.id))) this.later(t(700), () => this.phase === "vote" && this.toReveal());
    this.publish();
  }

  private give(id: string, points: number) {
    const p = Math.round(points) * this.mult;
    if (!p || !this.player(id)) return;
    this.gained[id] = (this.gained[id] ?? 0) + p;
    this.ctx.addScore(id, p);
  }

  private toReveal() {
    if (this.revealed) return;
    this.revealed = true;
    this.closeRec();
    this.shown = this.takes.length;
    this.showText = true;
    const right = [...this.answers].filter(([, a]) => a.i === this.right);
    for (const [id, a] of right) {
      this.give(id, a.worth);
      this.guessed.set(id, (this.guessed.get(id) ?? 0) + 1);
    }
    for (const k of this.takes) {
      this.give(k.by, k.sim * 4);
      // Зрозуміла касета — заслуга того, хто повторює
      if (this.kind === "guess") this.give(k.by, 40 * right.filter(([id]) => id !== k.by).length);
      const votes = [...this.votes.values()].filter((v) => v === k.by).length;
      this.give(k.by, votes * 100);
      this.memo.push({ take: k, text: this.text, round: this.round, votes, hits: this.kind === "guess" ? right.length : 0 });
    }
    if (this.kind === "parrot" && this.author && this.takes.length) {
      const others = this.takes.filter((x) => x.by !== this.author);
      if (others.length) this.give(this.author, (others.reduce((s, x) => s + x.sim, 0) / others.length) * 2);
    }
    this.play = null;
    const c = this.origClip;
    this.enter("reveal", REV_TIMING.reveal + (c?.ms ?? 0), () => this.nextRound());
    if (c) this.later(REV_TIMING.gap, () => (this.emit(c, "orig"), this.publish()));
  }

  // ---------- Хіт-парад і фінал ----------

  private toHits() {
    this.rec = null;
    this.play = null;
    const seen = new Set<Take>();
    const list: { m: Memo; note: string }[] = [];
    const add = (m: Memo | undefined, note: string) => {
      if (!m || seen.has(m.take)) return;
      seen.add(m.take);
      list.push({ m, note });
    };
    const bySim = [...this.memo].sort((a, b) => a.take.sim - b.take.sim);
    add(bySim[0], `Найдалі від оригіналу: ${bySim[0]?.take.sim}%`);
    const loved = [...this.memo].sort((a, b) => b.votes - a.votes)[0];
    if (loved?.votes) add(loved, "Вибір залу");
    const top = bySim[bySim.length - 1];
    add(top, `Найточніше: ${top?.take.sim}%`);
    this.hitList = list.map(({ m, note }) => ({ by: m.take.by, text: m.text, clip: m.take.flip, note }));
    if (!list.length) return this.toFinal();
    let at = t(2600);
    const steps = list.map(({ m }) => {
      const s = at;
      at += m.take.flip.ms + t(2400);
      return s;
    });
    this.shown = 0;
    this.enter("hits", at, () => this.toFinal());
    steps.forEach((ms, i) =>
      this.later(ms, () => {
        this.shown = i + 1;
        this.emit(list[i].m.take.flip, "flip", list[i].m.take.by);
        this.publish();
      }),
    );
  }

  private toFinal() {
    this.play = null;
    this.awards = this.makeAwards();
    this.enter("final", null);
  }

  private makeAwards(): RevAward[] {
    const out: RevAward[] = [];
    const avg = new Map<string, number[]>();
    for (const m of this.memo) avg.set(m.take.by, [...(avg.get(m.take.by) ?? []), m.take.sim]);
    const best = [...avg].map(([id, a]) => [id, a.reduce((s, x) => s + x, 0) / a.length] as const).sort((a, b) => b[1] - a[1]);
    if (best[0]) out.push({ playerId: best[0][0], emoji: "🦜", title: "Папуга вечора", text: `середня схожість ${Math.round(best[0][1])}%` });
    const ear = [...this.guessed].sort((a, b) => b[1] - a[1])[0];
    if (ear) out.push({ playerId: ear[0], emoji: "👂", title: "Вухо-дешифратор", text: `розгадано фраз: ${ear[1]}` });
    const votes = new Map<string, number>();
    for (const m of this.memo) votes.set(m.take.by, (votes.get(m.take.by) ?? 0) + m.votes);
    const star = [...votes].sort((a, b) => b[1] - a[1])[0];
    if (star?.[1]) out.push({ playerId: star[0], emoji: "📼", title: "Хіт касети", text: `голосів: ${star[1]}` });
    const worst = [...this.memo].sort((a, b) => a.take.sim - b.take.sim)[0];
    if (worst && best.length > 1) out.push({ playerId: worst.take.by, emoji: "🍝", title: "Зажована плівка", text: `«${worst.text}» — схожість ${worst.take.sim}%` });
    return out.filter((a) => this.player(a.playerId));
  }

  // ---------- Дії ----------

  onAction(id: string, action: unknown) {
    const a = action as { type?: string; ok?: unknown; on?: unknown; i?: unknown; text?: unknown; id?: unknown; device?: unknown; v?: unknown; slow?: unknown };
    if (!a || typeof a !== "object" || !this.player(id)) return;
    const r = this.rec;
    const mine = !!r && r.by === id;
    switch (a.type) {
      case "mic":
        if (a.ok === true) this.phones.add(id);
        else this.phones.delete(id);
        if (mine && r.state === "ready") r.device = this.deviceOf(id) ?? "tv";
        if (this.phase === "mic") return this.checkMics();
        return this.publish();
      case "device":
        if (a.device !== "tv" && a.device !== "phone") return;
        this.want.set(id, a.device);
        if (mine && r.state === "ready") r.device = this.deviceOf(id) ?? "tv";
        return this.publish();
      case "pick":
        if (this.phase === "write" && id === this.author && this.picks[Number(a.i)]) this.wrote(this.picks[Number(a.i)].text);
        return;
      case "own": {
        if (this.phase !== "write" || id !== this.author || typeof a.text !== "string") return;
        const text = cleanText(a.text, REV_OWN_MAX);
        if (text.length >= 3) this.wrote(text);
        return;
      }
      case "rec":
        if (!mine) return;
        if (a.on === true && r.state === "ready") this.recOn();
        else if (a.on === false) this.recOff();
        return;
      case "redo":
        if (!mine || r.state !== "done" || r.redo < 1) return;
        r.redo--;
        this.recStop?.();
        this.fresh = null;
        closeDoor(r.key);
        r.key = openDoor((pcm) => this.onSound(pcm));
        r.state = "ready";
        r.clip = null;
        r.replays = this.phase === "rec" ? Math.max(1, r.replays) : 0;
        // На другу спробу часу має вистачити
        this.extend(t(14_000));
        return this.publish();
      case "send":
        if (mine && r.state === "done") this.keep();
        return;
      case "replay": {
        if (!mine || this.phase !== "rec" || r.state !== "ready" || r.replays < 1 || this.ctx.now() < this.playEnds) return;
        r.replays--;
        const ms = this.emit(this.source().clip, "back", null, a.slow === true ? 0.65 : 1);
        this.extend(ms + t(5000));
        return this.publish();
      }
      case "pass":
        if (!mine || r.state !== "ready") return;
        return this.phase === "say" ? this.dictate() : this.toTurn(this.turn + 1);
      case "level":
        if (mine && r.state === "on" && typeof a.v === "number" && Number.isFinite(a.v)) this.ctx.stream({ level: Math.max(0, Math.min(1, a.v)) });
        return;
      case "answer":
        return this.answer(id, Number(a.i));
      case "vote":
        return this.vote(id, a.id);
    }
  }

  /** Не дати таймеру скінчитися раніше ніж за ms */
  private extend(ms: number) {
    if (!this.timer || this.timer.endsAt - this.ctx.now() >= ms || !this.rec) return;
    const { by } = this.rec;
    const phase = this.phase as "say" | "rec";
    const rec = this.rec;
    const next = phase === "say" ? () => this.dictate() : () => this.toTurn(this.turn + 1);
    // Перезапускаємо фазу з тим самим записом
    for (const stop of this.pending) stop();
    this.pending.clear();
    this.recStop = null;
    this.timer = { endsAt: this.ctx.now() + ms, duration: ms };
    this.later(ms, () => {
      if (this.rec !== rec || rec.by !== by) return;
      if (rec.state === "done") return this.keep();
      if (rec.state === "on") this.recOff();
      if (rec.state === "busy") return void this.later(REV_TIMING.upload, next);
      next();
    });
  }

  onConnectionChange() {
    if (this.over) return;
    if (this.phase === "mic") return this.checkMics();
    const gone = (id: string | null) => !this.here().some((p) => p.id === id);
    if (this.phase === "write" && gone(this.author)) return this.dictate();
    if (this.rec && gone(this.rec.by) && this.rec.state !== "done") return this.phase === "say" ? this.dictate() : this.toTurn(this.turn + 1);
    this.publish();
  }

  hostSkip() {
    if (this.phase === "mic") {
      this.nextRound();
      return true;
    }
    return false;
  }

  // ---------- Зал і альбатрос ----------

  wager(): HallWager | null {
    if (this.kind === "chain" || this.performers.length < 2 || !["listen", "rec", "flip", "vote", "reveal"].includes(this.phase)) return null;
    const bettors = this.here()
      .map((p) => p.id)
      .filter((id) => !this.performers.includes(id) && id !== this.author);
    if (!bettors.length) return null;
    const top = Math.max(...this.takes.map((x) => x.sim));
    return {
      key: `reverse-${this.round}`,
      quiet: true,
      title: "Чий повтор буде найсхожішим?",
      options: this.performers.map((id) => ({ id, label: this.player(id)?.name ?? "?", emoji: "", playerId: id })),
      bettors,
      points: 60,
      open: this.phase === "listen" || (this.phase === "rec" && this.turn < this.performers.length - 1),
      timer: null,
      result: this.phase === "reveal" && this.takes.length ? this.takes.filter((x) => x.sim === top).map((x) => x.by) : null,
    };
  }

  laughable() {
    if ((this.phase !== "flip" && this.phase !== "hits") || !this.play?.by) return null;
    return { key: `reverse-${this.round}-${this.phase}-${this.shown}`, authors: [this.play.by] };
  }

  albatross(): AlbPlan | null {
    const r = this.rec;
    if (this.phase !== "rec" || r?.state !== "ready" || this.player(r.by)?.bot || !albHasTime(this.ctx, this.timer, 12_000 / SPEED)) return null;
    this.ctx.schedule(ALB_CONTACT_MS, () => {
      if (this.over || this.rec !== r || r.state !== "ready") return;
      this.emit(this.clip(chew(this.source().pcm)), "back");
      this.publish();
    });
    return { kind: "grab", phone: null, el: "rev-reel", loot: "📼", say: "Западліст жує плівку! Тепер спробуй повторити оце." };
  }

  // ---------- Стан ----------

  private publish() {
    if (this.over) return;
    const reveal = this.phase === "reveal";
    const line = this.kind === "chain" ? [...this.takes].reverse() : this.takes;
    const flipped = new Set(this.phase === "flip" ? line.slice(0, this.shown) : this.phase === "vote" || reveal ? line : []);
    this.ctx.setPublic({
      phase: this.phase,
      mode: this.mode,
      round: this.round,
      rounds: this.plan.length,
      kind: this.kind,
      twist: this.twist,
      timer: this.timer,
      serverNow: this.ctx.now(),
      studio: this.studio,
      tv: this.tv,
      phones: [...this.phones],
      author: this.author,
      performers: this.performers,
      turn: this.turn,
      rec: this.rec && { ...this.rec },
      play: this.play,
      takes: this.takes.map((x) => ({ by: x.by, flip: flipped.has(x) ? x.flip : null, sim: reveal ? x.sim : null })),
      text: this.showText ? this.text : null,
      options: this.phase === "flip" || reveal ? this.options : [],
      worth: this.worth * this.mult,
      done: this.phase === "vote" ? [...this.votes.keys()] : [...this.answers.keys()],
      reveal: reveal
        ? { right: this.right < 0 ? null : this.right, guesses: Object.fromEntries([...this.answers].map(([id, a]) => [id, a.i])), votes: Object.fromEntries(this.votes), gained: this.gained }
        : null,
      hits: this.phase === "hits" ? this.hitList.slice(0, this.shown) : [],
      awards: this.awards,
    });
    for (const p of this.ctx.players())
      this.ctx.setPrivate(p.id, {
        picks: this.phase === "write" && p.id === this.author ? this.picks.map((x) => x.text) : null,
        answer: this.answers.get(p.id)?.i ?? null,
        vote: this.votes.get(p.id) ?? null,
        device: this.deviceOf(p.id),
      });
  }

  dispose() {
    this.over = true;
    this.closeRec();
    closeStudio(this.studio);
    for (const stop of this.pending) stop();
    this.pending.clear();
    for (const u of this.urls) dropClip(u);
  }
}

export const reverseGame: GameDefinition = {
  info: getGame("reverse")!,
  create: (ctx) => new ReverseGame(ctx),
  library: ({ adult }) => voicedPhrases().filter((p) => adult || !p.adult).map(revKey),
};
