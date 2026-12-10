import {
  NIGHT_CANDLE_TARGET,
  NIGHT_KEYS,
  NIGHT_MIRROR_SYMBOLS,
  NIGHT_PATHS,
  NIGHT_SPIDER_GRID,
  nightBroomX,
  type NightTrialKind,
  type NightTrialPrivate,
  type NightTrialPublic,
} from "@vechirka/shared";
import { NIGHT_BACKWARD_WORDS, NIGHT_DARK_THINGS } from "./content.ts";

export interface TrialEnv {
  now(): number;
  random(): number;
  /** Усі гравці (для «Котячого суду» — хто голосує) */
  everyone: string[];
  /** Числове питання для «Ворожіння» */
  fortune(): { text: string; unit: string; answer: number };
}

export interface TrialOutcome {
  losers: string[];
  /** Що показав кожен учасник */
  results: Record<string, string>;
  note?: string;
}

export type TrialStage = "show" | "input" | "result";

/** Мітка часу від телефона (час сервера за його оцінкою) — якщо правдоподібна */
export function pressTime(value: unknown, now: number): number {
  const t = Number((value as { t?: unknown })?.t);
  return Number.isFinite(t) && Math.abs(t - now) < 600 ? t : now;
}

/**
 * Хто програв: хто не зіграв — програє (і тоді лише він); «ідеальні» — у безпеці;
 * з решти — ті, в кого найгірший результат. Один учасник — програє, якщо не дотягнув до solo.
 */
export function judge(
  players: string[],
  scores: Map<string, number>,
  opts: { lowerBetter: boolean; perfect: (v: number) => boolean; solo: (v: number) => boolean },
): string[] {
  const missing = players.filter((p) => !scores.has(p));
  if (players.length === 1) {
    const v = scores.get(players[0]);
    return v === undefined || !opts.solo(v) ? [players[0]] : [];
  }
  if (missing.length) return missing;
  const rest = players.filter((p) => !opts.perfect(scores.get(p)!));
  if (!rest.length) return [];
  const vals = rest.map((p) => scores.get(p)!);
  const worst = opts.lowerBetter ? Math.max(...vals) : Math.min(...vals);
  return rest.filter((p) => scores.get(p) === worst);
}

export abstract class Trial {
  abstract readonly kind: NightTrialKind;
  showMs = 0;
  inputMs = 12_000;
  /** Закінчити раніше, коли всі зробили хід */
  earlyEnd = true;
  inputAt = 0;
  endsAt = 0;
  submitted = new Set<string>();

  constructor(
    public players: string[],
    protected env: TrialEnv,
  ) {}

  begin() {
    this.inputAt = this.env.now() + this.showMs;
    this.endsAt = this.inputAt + this.inputMs;
  }

  /** Хто діє (у «Котячому суді» — інші) */
  actors(): string[] {
    return this.players;
  }

  canAct(id: string) {
    const now = this.env.now();
    return this.actors().includes(id) && !this.submitted.has(id) && now >= this.inputAt - 300 && now <= this.endsAt + 600;
  }

  abstract act(id: string, value: unknown): void;
  tv(_stage: TrialStage): Partial<NightTrialPublic> {
    return {};
  }
  phone(_id: string): Partial<NightTrialPrivate> {
    return {};
  }
  abstract resolve(): TrialOutcome;
}

const rnd = (env: TrialEnv, n: number) => Math.floor(env.random() * n);
const shuffled = <T,>(env: TrialEnv, arr: T[]) => {
  const r = [...arr];
  for (let i = r.length - 1; i > 0; i--) {
    const j = rnd(env, i + 1);
    [r[i], r[j]] = [r[j], r[i]];
  }
  return r;
};

// ---------- Свічка: рівно 7 секунд наосліп ----------

class CandleTrial extends Trial {
  readonly kind = "candle";
  inputMs = 16_000;
  times = new Map<string, number>();
  act(id: string, value: unknown) {
    const t = pressTime(value, this.env.now());
    this.times.set(id, Math.max(0, (t - this.inputAt) / 1000));
    this.submitted.add(id);
  }
  resolve(): TrialOutcome {
    const scores = new Map([...this.times].map(([id, t]) => [id, Math.round(Math.abs(t - NIGHT_CANDLE_TARGET) * 100) / 100]));
    const losers = judge(this.players, scores, { lowerBetter: true, perfect: (v) => v <= 0.1, solo: (v) => v <= 0.7 });
    const results: Record<string, string> = {};
    for (const id of this.players) results[id] = this.times.has(id) ? `${this.times.get(id)!.toFixed(2)} с` : "не задули";
    return { losers, results, note: `Ціль — ${NIGHT_CANDLE_TARGET} секунд` };
  }
}

// ---------- Скриня: унікальне число ----------

class ChestTrial extends Trial {
  readonly kind = "chest";
  inputMs = 12_000;
  max = Math.min(9, Math.max(5, this.players.length + 2));
  picks = new Map<string, number>();
  gapka = 1 + rnd(this.env, this.max);
  act(id: string, value: unknown) {
    const n = Math.round(Number((value as { n?: unknown })?.n));
    if (!(n >= 1 && n <= this.max)) return;
    this.picks.set(id, n);
    this.submitted.add(id);
  }
  tv(): Partial<NightTrialPublic> {
    return { max: this.max };
  }
  phone(): Partial<NightTrialPrivate> {
    return { max: this.max };
  }
  resolve(): TrialOutcome {
    const count = new Map<number, number>([[this.gapka, 1]]);
    for (const n of this.picks.values()) count.set(n, (count.get(n) ?? 0) + 1);
    const losers = this.players.filter((id) => !this.picks.has(id) || count.get(this.picks.get(id)!)! > 1);
    const results: Record<string, string> = {};
    for (const id of this.players) results[id] = this.picks.has(id) ? `🔢 ${this.picks.get(id)}` : "не обрали";
    return { losers, results, note: `Гапка обрала ${this.gapka}` };
  }
}

// ---------- Дзеркало: повторити послідовність ----------

class MirrorTrial extends Trial {
  readonly kind = "mirror";
  seq = Array.from({ length: 5 }, () => rnd(this.env, NIGHT_MIRROR_SYMBOLS.length));
  showMs = 5 * 900 + 900;
  inputMs = 14_000;
  answers = new Map<string, number[]>();
  act(id: string, value: unknown) {
    const list = (value as { seq?: unknown })?.seq;
    if (!Array.isArray(list)) return;
    this.answers.set(
      id,
      list.slice(0, this.seq.length).map((x) => Math.round(Number(x))),
    );
    this.submitted.add(id);
  }
  tv(stage: TrialStage): Partial<NightTrialPublic> {
    return stage === "input" ? {} : { seq: this.seq.map((i) => NIGHT_MIRROR_SYMBOLS[i]) };
  }
  resolve(): TrialOutcome {
    const ok = (id: string) => {
      const a = this.answers.get(id);
      return !!a && a.length === this.seq.length && a.every((x, i) => x === this.seq[i]);
    };
    const results: Record<string, string> = {};
    for (const id of this.players) {
      const a = this.answers.get(id);
      results[id] = a ? `${ok(id) ? "✓" : "✗"} ${a.map((i) => NIGHT_MIRROR_SYMBOLS[i] ?? "?").join("")}` : "не встигли";
    }
    return { losers: this.players.filter((id) => !ok(id)), results };
  }
}

// ---------- Ворожіння: найближче число ----------

class FortuneTrial extends Trial {
  readonly kind = "fortune";
  inputMs = 20_000;
  q = this.env.fortune();
  guesses = new Map<string, number>();
  act(id: string, value: unknown) {
    const n = Number(String((value as { n?: unknown })?.n ?? "").replace(",", ".").replace(/\s/g, ""));
    if (!Number.isFinite(n)) return;
    this.guesses.set(id, n);
    this.submitted.add(id);
  }
  tv(): Partial<NightTrialPublic> {
    return { question: { text: this.q.text, unit: this.q.unit } };
  }
  phone(): Partial<NightTrialPrivate> {
    return { question: { text: this.q.text, unit: this.q.unit } };
  }
  resolve(): TrialOutcome {
    const a = this.q.answer;
    const scores = new Map([...this.guesses].map(([id, n]) => [id, Math.abs(n - a) / Math.max(1, Math.abs(a))]));
    const losers = judge(this.players, scores, { lowerBetter: true, perfect: (v) => v <= 0.01, solo: (v) => v <= 0.25 });
    const results: Record<string, string> = {};
    for (const id of this.players) results[id] = this.guesses.has(id) ? `${this.guesses.get(id)!.toLocaleString("uk")} ${this.q.unit}`.trim() : "мовчали";
    return { losers, results, note: `Правильно: ${a.toLocaleString("uk")} ${this.q.unit}`.trim() };
  }
}

// ---------- Котячий суд: решта вирішує ----------

class CourtTrial extends Trial {
  readonly kind = "court";
  inputMs = 15_000;
  votes = new Map<string, string>();
  voters = (() => {
    const others = this.env.everyone.filter((id) => !this.players.includes(id));
    return others.length ? others : this.players;
  })();
  get solo() {
    return this.players.length === 1;
  }
  actors() {
    return this.voters;
  }
  options(voter?: string) {
    if (this.solo)
      return [
        { id: "spare", label: "😇 Помилувати" },
        { id: "feed", label: "🐈‍⬛ Віддати коту" },
      ];
    return this.players.filter((id) => id !== voter).map((id) => ({ id, label: id }));
  }
  act(id: string, value: unknown) {
    const pick = String((value as { pick?: unknown })?.pick ?? "");
    if (!this.options(id).some((o) => o.id === pick)) return;
    this.votes.set(id, pick);
    this.submitted.add(id);
  }
  tv(): Partial<NightTrialPublic> {
    return { options: this.options(), voters: this.voters };
  }
  phone(id: string): Partial<NightTrialPrivate> {
    return this.voters.includes(id) ? { role: "voter", options: this.options(id) } : { role: "watch" };
  }
  resolve(): TrialOutcome {
    const tally = new Map<string, number>();
    for (const v of this.votes.values()) tally.set(v, (tally.get(v) ?? 0) + 1);
    const results: Record<string, string> = {};
    if (this.solo) {
      const id = this.players[0];
      const feed = tally.get("feed") ?? 0;
      const spare = tally.get("spare") ?? 0;
      results[id] = `🐈‍⬛ ${feed} · 😇 ${spare}`;
      return { losers: feed > spare ? [id] : [], results, note: feed > spare ? "Кіт отримав вечерю" : "Компанія помилувала" };
    }
    for (const id of this.players) results[id] = `🐾 ${tally.get(id) ?? 0}`;
    const max = Math.max(0, ...this.players.map((id) => tally.get(id) ?? 0));
    const top = this.players.filter((id) => (tally.get(id) ?? 0) === max);
    // Нічия чи ніхто не голосував — кіт обирає сам серед лідерів
    const victim = top[rnd(this.env, top.length)];
    return { losers: [victim], results, note: top.length > 1 ? "Голоси розділились — кіт обрав сам" : undefined };
  }
}

// ---------- Коти в темряві: порахувати ----------

class CatsTrial extends Trial {
  readonly kind = "cats";
  showMs = 4200;
  inputMs = 14_000;
  cats = 7 + rnd(this.env, 8);
  scene = (() => {
    const cells: string[] = Array(42).fill("");
    const free = shuffled(
      this.env,
      cells.map((_, i) => i),
    );
    for (let i = 0; i < this.cats; i++) cells[free[i]] = "🐈‍⬛";
    const others = 6 + rnd(this.env, 6);
    for (let i = 0; i < others; i++) cells[free[this.cats + i]] = NIGHT_DARK_THINGS[rnd(this.env, NIGHT_DARK_THINGS.length)];
    return cells;
  })();
  guesses = new Map<string, number>();
  act(id: string, value: unknown) {
    const n = Math.round(Number((value as { n?: unknown })?.n));
    if (!(n >= 0 && n <= 99)) return;
    this.guesses.set(id, n);
    this.submitted.add(id);
  }
  tv(stage: TrialStage): Partial<NightTrialPublic> {
    return stage === "input" ? {} : { scene: this.scene };
  }
  resolve(): TrialOutcome {
    const scores = new Map([...this.guesses].map(([id, n]) => [id, Math.abs(n - this.cats)]));
    const losers = judge(this.players, scores, { lowerBetter: true, perfect: (v) => v === 0, solo: (v) => v <= 1 });
    const results: Record<string, string> = {};
    for (const id of this.players) results[id] = this.guesses.has(id) ? `🐈‍⬛ ${this.guesses.get(id)}` : "мовчали";
    return { losers, results, note: `Котів було ${this.cats}` };
  }
}

// ---------- Прядка: натиснути якомога більше ----------

class SpinTrial extends Trial {
  readonly kind = "spin";
  showMs = 3000;
  inputMs = 7000;
  earlyEnd = false;
  counts = new Map<string, number>();
  canAct(id: string) {
    const now = this.env.now();
    return this.players.includes(id) && now >= this.inputAt - 200 && now <= this.endsAt + 600;
  }
  act(id: string, value: unknown) {
    const n = Math.round(Number((value as { n?: unknown })?.n));
    if (!(n >= 0)) return;
    // Не швидше за 16 натискань на секунду від початку
    const cap = Math.ceil(((Math.min(this.env.now(), this.endsAt) - this.inputAt) / 1000) * 16) + 4;
    this.counts.set(id, Math.max(this.counts.get(id) ?? 0, Math.min(n, cap)));
    this.submitted.add(id);
  }
  tv(): Partial<NightTrialPublic> {
    return { counts: Object.fromEntries(this.counts) };
  }
  resolve(): TrialOutcome {
    const losers = judge(this.players, this.counts, { lowerBetter: false, perfect: () => false, solo: (v) => v >= 35 });
    const results: Record<string, string> = {};
    for (const id of this.players) results[id] = `🧶 ${this.counts.get(id) ?? 0}`;
    return { losers, results };
  }
}

// ---------- Мітла: скинути над димарем ----------

const broomX = nightBroomX;

class BroomTrial extends Trial {
  readonly kind = "broom";
  showMs = 2500;
  inputMs = 12_000;
  broom = { period: 2200 + rnd(this.env, 900), chimney: Math.round((0.2 + this.env.random() * 0.6) * 1000) / 1000, startAt: 0 };
  drops = new Map<string, number>();
  begin() {
    super.begin();
    this.broom.startAt = this.env.now();
  }
  act(id: string, value: unknown) {
    const t = pressTime(value, this.env.now());
    this.drops.set(id, Math.round(Math.abs(broomX(this.broom, t) - this.broom.chimney) * 1000) / 1000);
    this.submitted.add(id);
  }
  tv(): Partial<NightTrialPublic> {
    return { broom: this.broom };
  }
  resolve(): TrialOutcome {
    const losers = judge(this.players, this.drops, { lowerBetter: true, perfect: (v) => v <= 0.03, solo: (v) => v <= 0.08 });
    const results: Record<string, string> = {};
    for (const id of this.players) results[id] = this.drops.has(id) ? `промах ${Math.round(this.drops.get(id)! * 100)}%` : "не скинули";
    return { losers, results };
  }
}

// ---------- Слово навпаки ----------

const norm = (s: string) => s.toUpperCase().replace(/[^А-ЩЬЮЯЄІЇҐ]/g, "");

class BackwardsTrial extends Trial {
  readonly kind = "backwards";
  inputMs = 16_000;
  word = NIGHT_BACKWARD_WORDS[rnd(this.env, NIGHT_BACKWARD_WORDS.length)];
  texts = new Map<string, string>();
  act(id: string, value: unknown) {
    const text = String((value as { text?: unknown })?.text ?? "").slice(0, 30);
    if (!norm(text)) return;
    this.texts.set(id, text);
    this.submitted.add(id);
  }
  tv(): Partial<NightTrialPublic> {
    return { word: this.word };
  }
  resolve(): TrialOutcome {
    const want = [...this.word].reverse().join("");
    const ok = (id: string) => norm(this.texts.get(id) ?? "") === want;
    const results: Record<string, string> = {};
    for (const id of this.players) results[id] = this.texts.has(id) ? `${ok(id) ? "✓" : "✗"} ${this.texts.get(id)!.toUpperCase()}` : "не встигли";
    return { losers: this.players.filter((id) => !ok(id)), results, note: `Правильно: ${want}` };
  }
}

// ---------- Три стежки: меншість виживає ----------

class PathsTrial extends Trial {
  readonly kind = "paths";
  inputMs = 12_000;
  gapka = rnd(this.env, NIGHT_PATHS.length);
  picks = new Map<string, number>();
  act(id: string, value: unknown) {
    const n = Math.round(Number((value as { n?: unknown })?.n));
    if (!(n >= 0 && n < NIGHT_PATHS.length)) return;
    this.picks.set(id, n);
    this.submitted.add(id);
  }
  resolve(): TrialOutcome {
    const count = NIGHT_PATHS.map((_, i) => [...this.picks.values()].filter((p) => p === i).length + (i === this.gapka ? 1 : 0));
    const max = Math.max(...count);
    const crowded = count.map((c, i) => (c === max ? i : -1)).filter((i) => i >= 0);
    // Найлюдніша стежка одна — кіт перебігає її; кілька однаково людних — кіт розгубився
    const cat = crowded.length === 1 ? crowded[0] : -1;
    const losers = this.players.filter((id) => !this.picks.has(id) || this.picks.get(id) === cat);
    const results: Record<string, string> = {};
    for (const id of this.players) results[id] = this.picks.has(id) ? NIGHT_PATHS[this.picks.get(id)!] : "стояли на місці";
    const note = `Гапка пішла: ${NIGHT_PATHS[this.gapka]}. ${cat >= 0 ? `Кіт перебіг стежку: ${NIGHT_PATHS[cat]}` : "Кіт розгубився й нікого не зачепив"}`;
    return { losers, results, note };
  }
}

// ---------- Павутина: запам'ятати клітинки ----------

class SpidersTrial extends Trial {
  readonly kind = "spiders";
  showMs = 4000;
  inputMs = 14_000;
  spiders = shuffled(
    this.env,
    Array.from({ length: NIGHT_SPIDER_GRID * NIGHT_SPIDER_GRID }, (_, i) => i),
  )
    .slice(0, 4)
    .sort((a, b) => a - b);
  hits = new Map<string, number>();
  act(id: string, value: unknown) {
    const list = (value as { cells?: unknown })?.cells;
    if (!Array.isArray(list)) return;
    const cells = [...new Set(list.map((x) => Math.round(Number(x))))].slice(0, this.spiders.length);
    this.hits.set(id, cells.filter((c) => this.spiders.includes(c)).length);
    this.submitted.add(id);
  }
  tv(stage: TrialStage): Partial<NightTrialPublic> {
    return stage === "input" ? {} : { spiders: this.spiders };
  }
  resolve(): TrialOutcome {
    const losers = judge(this.players, this.hits, { lowerBetter: false, perfect: (v) => v === this.spiders.length, solo: (v) => v >= 3 });
    const results: Record<string, string> = {};
    for (const id of this.players) results[id] = this.hits.has(id) ? `🕷️ ${this.hits.get(id)}/${this.spiders.length}` : "не встигли";
    return { losers, results };
  }
}

// ---------- Відьмині ключі: реакція ----------

class KeysTrial extends Trial {
  readonly kind = "keys";
  showMs = 3000;
  rounds = 6;
  window = 1500;
  inputMs = this.rounds * this.window;
  earlyEnd = false;
  lit = (() => {
    const out: number[] = [];
    for (let i = 0; i < this.rounds; i++) {
      let k = rnd(this.env, NIGHT_KEYS);
      if (i && k === out[i - 1]) k = (k + 1 + rnd(this.env, NIGHT_KEYS - 1)) % NIGHT_KEYS;
      out.push(k);
    }
    return out;
  })();
  /** Час реакції по раундах (або штраф) */
  times = new Map<string, (number | null)[]>();
  canAct(id: string) {
    const now = this.env.now();
    return this.players.includes(id) && now >= this.inputAt - 200 && now <= this.endsAt + 600;
  }
  act(id: string, value: unknown) {
    const key = Math.round(Number((value as { key?: unknown })?.key));
    const t = pressTime(value, this.env.now());
    const round = Math.floor((t - this.inputAt) / this.window);
    if (!(round >= 0 && round < this.rounds) || !(key >= 0 && key < NIGHT_KEYS)) return;
    let row = this.times.get(id);
    if (!row) this.times.set(id, (row = Array(this.rounds).fill(null)));
    if (row[round] !== null) return;
    row[round] = key === this.lit[round] ? t - (this.inputAt + round * this.window) : this.window;
    this.submitted.add(id);
  }
  tv(): Partial<NightTrialPublic> {
    return { keys: { at: this.lit.map((_, i) => this.inputAt + i * this.window), lit: this.lit, window: this.window } };
  }
  resolve(): TrialOutcome {
    const total = new Map<string, number>();
    for (const id of this.players) {
      const row = this.times.get(id);
      if (row) total.set(id, row.reduce<number>((s, v) => s + (v ?? this.window), 0));
    }
    const losers = judge(this.players, total, { lowerBetter: true, perfect: () => false, solo: (v) => v <= this.rounds * 800 });
    const results: Record<string, string> = {};
    for (const id of this.players) {
      const row = this.times.get(id);
      results[id] = row ? `⏱️ ${(total.get(id)! / this.rounds / 1000).toFixed(2)} с · ✓${row.filter((v) => v !== null && v < this.window).length}/${this.rounds}` : "не натискали";
    }
    return { losers, results };
  }
}

export const TRIAL_KINDS: NightTrialKind[] = ["candle", "chest", "mirror", "fortune", "court", "cats", "spin", "broom", "backwards", "paths", "spiders", "keys"];

export function makeTrial(kind: NightTrialKind, players: string[], env: TrialEnv): Trial {
  const map: Record<NightTrialKind, new (p: string[], e: TrialEnv) => Trial> = {
    candle: CandleTrial,
    chest: ChestTrial,
    mirror: MirrorTrial,
    fortune: FortuneTrial,
    court: CourtTrial,
    cats: CatsTrial,
    spin: SpinTrial,
    broom: BroomTrial,
    backwards: BackwardsTrial,
    paths: PathsTrial,
    spiders: SpidersTrial,
    keys: KeysTrial,
  };
  return new map[kind](players, env);
}
