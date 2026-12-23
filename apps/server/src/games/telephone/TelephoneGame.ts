import { albHasTime, albVictim, albWordSteal } from "../albatross.ts";
import type { AlbPlan } from "@vechirka/shared";
import {
  TEL_CHALLENGES,
  TEL_ERASER,
  TEL_POINTS,
  TEL_TEXT_MAX,
  getGame,
  hasInk,
  sanitizeDrawing,
  telAuthorIndex,
  telChallengeKept,
  telKindOf,
  telSteps,
  type TelAward,
  type TelDrawing,
  type TelEntry,
  type TelPhase,
  type TelPrivate,
  type TelPublic,
} from "@vechirka/shared";
import type { GameContext, GameDefinition, GameInstance } from "../types.ts";
import { cleanText, closeEnough, shuffle, withAdult } from "../util.ts";
import { TEL_PHRASES, TEL_PHRASES_ADULT, TEL_SILENCE } from "./content.ts";
import { unseen } from "../seen.ts";

const telKey = (phrase: string) => `tel:${phrase}`;

/** Тривалості, мс */
export const TEL_TIMING = {
  intro: 10_000,
  write: 50_000,
  draw: 60_000,
  describe: 30_000,
  /** Після нуля на таймері ще чекаємо останні чернетки з телефонів */
  grace: 1500,
  /** Усі здали — коротка пауза */
  allDone: 1200,
  showPhrase: 4500,
  showText: 5000,
  showDrawing: 7000,
  /** Ланцюжок показано повністю */
  chainEnd: 9000,
};

const speed = Number(process.env.GAME_SPEED) || 1;
if (speed !== 1) for (const k of Object.keys(TEL_TIMING) as (keyof typeof TEL_TIMING)[]) TEL_TIMING[k] /= speed;

interface Work {
  text?: string;
  drawing?: TelDrawing;
}

export class TelephoneGame implements GameInstance {
  private phase: TelPhase = "intro";
  private timer: { endsAt: number; duration: number } | null = null;
  private cancelTimer: (() => void) | null = null;

  private ids: string[] = [];
  private steps = 0;
  private step = 0;
  private chains: TelEntry[][] = [];
  private likes: number[][] = [];
  private liked = new Set<string>();
  private drafts = new Map<string, Work>();
  private submitted = new Map<string, Work>();
  private suggestions = new Map<string, string[]>();
  /** Виклик кожному на поточний малюнок */
  private challenges = new Map<string, { id: string; color: number; accepted: boolean }>();
  private kept = new Map<string, number>();
  private phrases: string[] = [];
  private revealChain = 0;
  private revealEntry = 0;
  private revealComplete = false;
  private perfect: boolean[] = [];
  private awards: TelAward[] = [];

  constructor(private ctx: GameContext<TelPublic, TelPrivate>) {}

  start() {
    this.ids = this.ctx.players().map((p) => p.id);
    this.steps = telSteps(this.ids.length);
    this.chains = this.ids.map(() => []);
    this.likes = this.ids.map(() => []);
    const pool = withAdult(TEL_PHRASES, TEL_PHRASES_ADULT, this.ctx.adult, () => this.ctx.random(), (p) => !this.ctx.usedContent.has(telKey(p)));
    this.phrases = shuffle(unseen(this.ctx.usedContent, pool, this.ids.length * 3, () => this.ctx.random(), telKey), () => this.ctx.random());
    this.enter("intro", TEL_TIMING.intro, () => this.beginStep());
  }

  dispose() {
    this.cancelTimer?.();
  }

  /** Для перевірок: повні ланцюжки */
  allChains(): TelEntry[][] {
    return this.chains;
  }

  onAction(playerId: string, raw: unknown) {
    if (!raw || typeof raw !== "object" || !this.ids.includes(playerId)) return;
    const a = raw as { t?: unknown; text?: unknown; drawing?: unknown };
    if (a.t === "like") return this.like(playerId);
    if (a.t === "accept") return this.accept(playerId);
    if (a.t !== "draft" && a.t !== "submit") return;
    if (this.phase !== "write" && this.phase !== "draw" && this.phase !== "describe") return;
    const kind = telKindOf(this.step);
    const work: Work = kind === "drawing" ? { drawing: sanitizeDrawing(a.drawing) } : { text: cleanText(String(a.text ?? ""), TEL_TEXT_MAX) };
    if (a.t === "draft") {
      if (!this.submitted.has(playerId)) this.drafts.set(playerId, work);
      return;
    }
    // Порожнє не здаємо (порожній малюнок — можна: «я художник, я так бачу»)
    if (kind !== "drawing" && !work.text) return;
    this.submitted.set(playerId, work);
    this.publish();
    this.sendPrivate(playerId);
    this.checkAllDone();
  }

  onConnectionChange() {
    this.checkAllDone();
  }

  // ---------- Кроки ----------

  private chainOf(playerIdx: number, step: number) {
    const n = this.ids.length;
    return (((playerIdx - step) % n) + n) % n;
  }

  private beginStep() {
    this.drafts = new Map();
    this.submitted = new Map();
    const kind = telKindOf(this.step);
    if (kind === "phrase") {
      this.ids.forEach((id, i) => this.suggestions.set(id, this.phrases.slice(i * 3, i * 3 + 3)));
    }
    this.challenges.clear();
    if (kind === "drawing") {
      // Виклики по колу, щоб на одному кроці вони не повторювалися
      const ids = shuffle(TEL_CHALLENGES.map((c) => c.id), () => this.ctx.random());
      this.ids.forEach((id, i) => this.challenges.set(id, { id: ids[i % ids.length], color: Math.floor(this.ctx.random() * TEL_ERASER), accepted: false }));
    }
    const phase: TelPhase = kind === "phrase" ? "write" : kind === "drawing" ? "draw" : "describe";
    const ms = phase === "write" ? TEL_TIMING.write : phase === "draw" ? TEL_TIMING.draw : TEL_TIMING.describe;
    this.enter(phase, ms, () => this.endStep(), TEL_TIMING.grace);
  }

  /** Прийняти виклик можна, поки на полотні порожньо: чернетку при цьому викидаємо */
  private accept(playerId: string) {
    const c = this.challenges.get(playerId);
    if (this.phase !== "draw" || !c || c.accepted || this.submitted.has(playerId) || hasInk(this.drafts.get(playerId)?.drawing)) return;
    c.accepted = true;
    this.sendPrivate(playerId);
  }

  private online() {
    const ids = new Set(this.ids);
    return this.ctx.players().filter((p) => p.connected && ids.has(p.id));
  }

  /** Западліст: підміняє слово в описі або топчеться лапами по малюнку */
  albatross(): AlbPlan | null {
    const busy = (id: string) => this.ids.includes(id) && !this.submitted.has(id);
    if (this.phase === "write" || this.phase === "describe") return albWordSteal(this.ctx, this.timer, busy);
    if (this.phase !== "draw" || !albHasTime(this.ctx, this.timer, 8000)) return null;
    const v = albVictim(this.ctx, busy);
    if (!v) return null;
    return {
      kind: "peck",
      phone: v.id,
      el: "draw",
      fx: "scribble",
      at: [0.3 + this.ctx.random() * 0.4, 0.35 + this.ctx.random() * 0.3],
      pecks: 2,
      say: `${v.name}, Западліст топчеться по вашому малюнку! Тепер там сліди лап.`,
    };
  }

  private checkAllDone() {
    if (this.phase !== "write" && this.phase !== "draw" && this.phase !== "describe") return;
    const online = this.online();
    if (!online.length || !online.every((p) => this.submitted.has(p.id))) return;
    if (this.timer && this.timer.endsAt - this.ctx.now() > TEL_TIMING.allDone) this.enter(this.phase, TEL_TIMING.allDone, () => this.endStep());
  }

  private endStep() {
    const kind = telKindOf(this.step);
    const pick = <T,>(a: T[]) => a[Math.floor(this.ctx.random() * a.length)];
    this.ids.forEach((id, i) => {
      const c = this.chainOf(i, this.step);
      const w = this.submitted.get(id) ?? this.drafts.get(id);
      let entry: TelEntry;
      if (kind === "drawing") entry = { kind, author: id, drawing: w?.drawing ?? [], auto: !hasInk(w?.drawing) };
      else if (w?.text) entry = { kind, author: id, text: w.text };
      else entry = { kind, author: id, text: kind === "phrase" ? pick(this.suggestions.get(id) ?? TEL_PHRASES) : pick(TEL_SILENCE), auto: true };
      const ch = this.challenges.get(id);
      if (kind === "drawing" && ch?.accepted && telChallengeKept(ch.id, entry.drawing!)) {
        entry.challenge = ch.id;
        this.kept.set(id, (this.kept.get(id) ?? 0) + 1);
        this.ctx.addScore(id, TEL_POINTS.challenge);
      }
      if (kind === "phrase" && entry.text) this.ctx.usedContent.add(telKey(entry.text));
      this.chains[c][this.step] = entry;
      this.likes[c][this.step] = 0;
    });
    this.step++;
    if (this.step < this.steps) return this.beginStep();
    this.perfect = this.chains.map((ch) => {
      const lastText = [...ch].reverse().find((e) => e.kind === "text" && !e.auto);
      return !!lastText?.text && !!ch[0].text && closeEnough(lastText.text, ch[0].text);
    });
    this.revealChain = 0;
    this.revealEntry = 0;
    this.showEntry();
  }

  // ---------- Показ ----------

  private showEntry() {
    this.revealComplete = false;
    const e = this.chains[this.revealChain][this.revealEntry];
    const ms = e.kind === "phrase" ? TEL_TIMING.showPhrase : e.kind === "drawing" ? TEL_TIMING.showDrawing : TEL_TIMING.showText;
    this.enter("reveal", ms, () => this.nextEntry());
  }

  private nextEntry() {
    if (this.revealEntry + 1 < this.steps) {
      this.revealEntry++;
      return this.showEntry();
    }
    if (!this.revealComplete) {
      this.revealComplete = true;
      if (this.perfect[this.revealChain]) {
        for (const id of new Set(this.chains[this.revealChain].map((e) => e.author))) this.ctx.addScore(id, TEL_POINTS.perfect);
      }
      return this.enter("reveal", TEL_TIMING.chainEnd, () => this.nextEntry());
    }
    if (this.revealChain + 1 < this.chains.length) {
      this.revealChain++;
      this.revealEntry = 0;
      return this.showEntry();
    }
    this.awards = this.computeAwards();
    this.enter("final", null);
  }

  private like(playerId: string) {
    if (this.phase !== "reveal") return;
    const c = this.revealChain;
    const e = this.revealComplete ? this.steps - 1 : this.revealEntry;
    const entry = this.chains[c][e];
    const key = `${playerId}:${c}:${e}`;
    if (!entry || entry.author === playerId || this.liked.has(key)) return;
    this.liked.add(key);
    this.likes[c][e]++;
    this.ctx.addScore(entry.author, TEL_POINTS.like);
    this.publish();
    this.sendPrivate(playerId);
  }

  private computeAwards(): TelAward[] {
    const out: TelAward[] = [];
    let hit: { c: number; e: number; n: number } | null = null;
    const drawLikes = new Map<string, number>();
    const textLikes = new Map<string, number>();
    const autos = new Map<string, number>();
    this.chains.forEach((ch, c) =>
      ch.forEach((entry, e) => {
        const n = this.likes[c][e] ?? 0;
        if (n > 0 && (!hit || n > hit.n)) hit = { c, e, n };
        const m = entry.kind === "drawing" ? drawLikes : textLikes;
        m.set(entry.author, (m.get(entry.author) ?? 0) + n);
        if (entry.auto) autos.set(entry.author, (autos.get(entry.author) ?? 0) + 1);
      }),
    );
    const top = (m: Map<string, number>, min: number) => {
      let best: [string, number] | null = null;
      for (const [id, n] of m) if (n >= min && (!best || n > best[1])) best = [id, n];
      return best;
    };
    if (hit) {
      const { c, e, n } = hit as { c: number; e: number; n: number };
      const entry = this.chains[c][e];
      const what = entry.kind === "drawing" ? "малюнок" : `«${(entry.text ?? "").slice(0, 40)}»`;
      out.push({ id: "hit", emoji: "😂", title: "Хіт вечора", playerId: entry.author, text: `${what} — ${n} 😂` });
    }
    const artist = top(drawLikes, 1);
    if (artist) out.push({ id: "artist", emoji: "🎨", title: "Пікассо вечірки", playerId: artist[0], text: `😂 за малюнки: ${artist[1]}` });
    const writer = top(textLikes, 1);
    if (writer) out.push({ id: "writer", emoji: "✍️", title: "Майстер тлумачень", playerId: writer[0], text: `😂 за слова: ${writer[1]}` });
    const perfect = this.perfect.findIndex(Boolean);
    if (perfect >= 0) out.push({ id: "perfect", emoji: "📞", title: "Ідеальний телефон", playerId: this.ids[perfect], text: "фраза дійшла неушкодженою" });
    const brave = top(this.kept, 1);
    if (brave) out.push({ id: "brave", emoji: "🎪", title: "Ризикова художня натура", playerId: brave[0], text: `викликів витримано: ${brave[1]}` });
    const slow = top(autos, 2);
    if (slow) out.push({ id: "slow", emoji: "🐢", title: "Вічно не встигає", playerId: slow[0], text: `не встигнуто: ${slow[1]} рази` });
    return out;
  }

  // ---------- Службове ----------

  private enter(phase: TelPhase, ms: number | null, then?: () => void, grace = 0) {
    this.cancelTimer?.();
    this.cancelTimer = null;
    this.phase = phase;
    this.timer = ms === null ? null : { endsAt: this.ctx.now() + ms, duration: ms };
    if (ms !== null && then) this.cancelTimer = this.ctx.schedule(ms + grace, then);
    this.publish();
    for (const id of this.ids) this.sendPrivate(id);
  }

  private publish() {
    const working = this.phase === "write" || this.phase === "draw" || this.phase === "describe";
    const c = this.revealChain;
    const shown = this.revealEntry + 1;
    this.ctx.setPublic({
      phase: this.phase,
      serverNow: this.ctx.now(),
      timer: this.timer,
      step: this.step,
      steps: this.steps,
      done: working ? [...this.submitted.keys()] : [],
      reveal:
        this.phase === "reveal"
          ? {
              chain: c,
              chains: this.chains.length,
              owner: this.ids[c],
              entries: this.chains[c].slice(0, shown),
              likes: this.likes[c].slice(0, shown),
              perfect: this.revealComplete && this.perfect[c],
              complete: this.revealComplete,
            }
          : null,
      awards: this.awards,
    });
  }

  private sendPrivate(id: string) {
    const i = this.ids.indexOf(id);
    const working = this.phase === "write" || this.phase === "draw" || this.phase === "describe";
    let task: TelPrivate["task"] = null;
    if (working && i >= 0) {
      const c = this.chainOf(i, this.step);
      task = {
        kind: telKindOf(this.step),
        prev: this.step > 0 ? this.chains[c][this.step - 1] : null,
        suggestions: this.step === 0 ? this.suggestions.get(id) ?? [] : [],
        challenge: this.challenges.has(id) ? { ...this.challenges.get(id)! } : null,
      };
    }
    const rc = this.revealChain;
    const re = this.revealComplete ? this.steps - 1 : this.revealEntry;
    const current = this.phase === "reveal" ? this.chains[rc]?.[re] : undefined;
    this.ctx.setPrivate(id, {
      key: `${this.phase}-${this.step}`,
      task,
      submitted: this.submitted.has(id),
      liked: this.liked.has(`${id}:${rc}:${re}`),
      mine: current?.author === id,
    });
  }
}

export const telephoneGame: GameDefinition = {
  info: getGame("telephone")!,
  create: (ctx) => new TelephoneGame(ctx),
};

// Перевірка, що автор кожного кроку різний (крім малих компаній, де ланцюжок довший за коло)
export function authorsOfChain(chain: number, n: number): number[] {
  return Array.from({ length: telSteps(n) }, (_, s) => telAuthorIndex(chain, s, n));
}
