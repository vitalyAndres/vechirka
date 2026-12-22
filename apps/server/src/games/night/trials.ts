import {
  NIGHT_CANDLE_TARGET,
  NIGHT_HIDEOUTS,
  NIGHT_KEYS,
  NIGHT_MIRROR_SYMBOLS,
  NIGHT_PATHS,
  NIGHT_SPIDER_GRID,
  nightBroomX,
  type NightEyes,
  type NightTrialKind,
  type NightTrialPrivate,
  type NightTrialPublic,
} from "@vechirka/shared";
import { NIGHT_BACKWARD_WORDS, NIGHT_DARK_THINGS } from "./content.ts";
import { NIGHT_DOUBLE_WORDS } from "./scenes.ts";

export interface TrialEnv {
  now(): number;
  random(): number;
  /** Чи дух цей гравець */
  ghost(id: string): boolean;
  /** Числове питання для «Ворожіння» */
  fortune(): { text: string; unit: string; answer: number };
}

export interface TrialOutcome {
  /** Хто схибив (духам це нічого не коштує) */
  losers: string[];
  /** Хто впорався; без поля — усі, хто не схибив */
  passed?: string[];
  /** Найкращий результат (якщо він один) — дістає часник */
  best?: string | null;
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
 * Хто схибив: хто не зіграв; «ідеальні» — у безпеці; з решти — найгірший результат (у великій
 * компанії — два найгірші). Якщо грає один, він має дотягнути до solo.
 */
export function judge(
  players: string[],
  scores: Map<string, number>,
  opts: { lowerBetter: boolean; perfect: (v: number) => boolean; solo: (v: number) => boolean },
): string[] {
  const missing = players.filter((p) => !scores.has(p));
  const played = players.filter((p) => scores.has(p));
  if (played.length === 1) return opts.solo(scores.get(played[0])!) ? missing : [...missing, played[0]];
  const rest = played.filter((p) => !opts.perfect(scores.get(p)!));
  if (!rest.length) return missing;
  const sign = opts.lowerBetter ? 1 : -1;
  const vals = rest.map((p) => scores.get(p)! * sign).sort((a, b) => b - a);
  // Двох найгірших карають, лише якщо гравців багато й хтось таки вцілів
  const cut = played.length >= 6 && rest.length > 2 ? vals[1] : vals[0];
  return [...missing, ...rest.filter((p) => scores.get(p)! * sign >= cut)];
}

/** Єдиний найкращий результат */
export function bestOf(scores: Map<string, number>, lowerBetter: boolean): string | null {
  const list = [...scores].sort((a, b) => (lowerBetter ? a[1] - b[1] : b[1] - a[1]));
  return list.length > 1 && list[0][1] !== list[1][1] ? list[0][0] : null;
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

  /** Наступний етап сцени («Двійник»: голосування; «Сховайся»: пошук). false — час підсумку */
  next(): boolean {
    return false;
  }

  /** Сцени в реальному часі: як часто перераховувати, мс (0 — не треба) */
  tickMs = 0;
  tick() {}

  /** Хто діє на цьому етапі */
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
    return { losers, results, note: `Ціль — ${NIGHT_CANDLE_TARGET} секунд`, best: bestOf(scores, true) };
  }
}

// ---------- Скриня: унікальне число ----------

class ChestTrial extends Trial {
  readonly kind = "chest";
  inputMs = 12_000;
  max = Math.min(12, Math.max(6, this.players.length * 2));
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
    for (const id of this.players) results[id] = this.picks.has(id) ? `скриня ${this.picks.get(id)}` : "не обрали";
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
    return { losers, results, note: `Правильно: ${a.toLocaleString("uk")} ${this.q.unit}`.trim(), best: bestOf(scores, true) };
  }
}

// ---------- Котячий суд: компанія вирішує ----------

class CourtTrial extends Trial {
  readonly kind = "court";
  inputMs = 18_000;
  votes = new Map<string, string>();
  living = this.players.filter((id) => !this.env.ghost(id));
  options(voter: string) {
    return this.living.filter((id) => id !== voter);
  }
  actors() {
    return this.players.filter((id) => this.options(id).length > 0);
  }
  act(id: string, value: unknown) {
    const pick = String((value as { pick?: unknown })?.pick ?? "");
    if (!this.options(id).includes(pick)) return;
    this.votes.set(id, pick);
    this.submitted.add(id);
  }
  phone(id: string): Partial<NightTrialPrivate> {
    const options = this.options(id);
    return options.length ? { options } : { role: "watch" };
  }
  resolve(): TrialOutcome {
    const tally = new Map<string, number>();
    for (const v of this.votes.values()) tally.set(v, (tally.get(v) ?? 0) + 1);
    const results: Record<string, string> = {};
    for (const id of this.living) results[id] = `голосів: ${tally.get(id) ?? 0}`;
    const max = Math.max(0, ...tally.values());
    if (!max) return { losers: [], passed: [], results, note: "Ніхто не наважився. Кіт пішов голодний і все запам'ятав" };
    const top = this.living.filter((id) => tally.get(id) === max);
    // Нічия — кіт обирає сам серед лідерів
    const victim = top[rnd(this.env, top.length)];
    return {
      losers: [victim],
      passed: this.players.filter((id) => id !== victim && this.votes.get(id) === victim),
      results,
      note: top.length > 1 ? "Голоси розділились, тож кіт обрав сам" : "Кіт погодився з більшістю",
    };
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
    for (const id of this.players) results[id] = this.guesses.has(id) ? `нараховано ${this.guesses.get(id)}` : "мовчали";
    return { losers, results, note: `Котів було ${this.cats}`, best: bestOf(scores, true) };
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
    for (const id of this.players) results[id] = `обертів: ${this.counts.get(id) ?? 0}`;
    return { losers, results, best: bestOf(this.counts, false) };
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
    return { losers, results, best: bestOf(this.drops, true) };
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
    const note = `Гапка пішла: ${NIGHT_PATHS[this.gapka]}. ${cat >= 0 ? `Кіт перебіг: ${NIGHT_PATHS[cat]}` : "Кіт розгубився й нікого не зачепив"}`;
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
    return { losers, results, best: bestOf(this.hits, false) };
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
    return { losers, results, best: bestOf(total, true) };
  }
}

// ---------- Завмри: йти, поки очі заплющені ----------

const HUSH = { run: 26_000, need: 8500, grace: 500, creak: 750, back: 0.5, stun: 1400 };

class HushTrial extends Trial {
  readonly kind = "hush";
  showMs = 3000;
  inputMs = HUSH.run;
  earlyEnd = true;
  tickMs = 200;
  private at = new Map<string, number>();
  private holding = new Set<string>();
  private stunned = new Map<string, number>();
  private arrivedAt = new Map<string, number>();
  private last = 0;
  /** Коли скрипне й чи справді розплющить очі */
  private plan: { creak: number; open: number; shut: number; fake: boolean }[] = [];

  begin() {
    super.begin();
    this.last = this.inputAt;
    let t = this.inputAt;
    while (t < this.endsAt) {
      const creak = t + 1700 + this.env.random() * 2300;
      const open = creak + HUSH.creak;
      // Інколи лише скрипить: хто злякався, той втратив час
      const fake = this.plan.length > 0 && this.env.random() < 0.25;
      const shut = open + (fake ? 0 : 1300 + this.env.random() * 1200);
      this.plan.push({ creak, open, shut, fake });
      t = shut;
    }
  }

  eyes(now: number): NightEyes {
    const p = this.plan.find((x) => now >= x.creak && now < x.shut);
    return !p ? "shut" : now < p.open ? "creak" : "open";
  }

  canAct(id: string) {
    const now = this.env.now();
    return this.players.includes(id) && !this.arrivedAt.has(id) && now >= this.inputAt - 200 && now <= this.endsAt;
  }

  act(id: string, value: unknown) {
    this.tick();
    if ((value as { hold?: unknown })?.hold) this.holding.add(id);
    else this.holding.delete(id);
  }

  tick() {
    const now = Math.min(this.env.now(), this.endsAt);
    const dt = now - this.last;
    if (dt <= 0) return;
    this.last = now;
    const open = this.plan.find((x) => !x.fake && now >= x.open + HUSH.grace && now < x.shut);
    for (const id of this.holding) {
      if (this.arrivedAt.has(id) || now < (this.stunned.get(id) ?? 0)) continue;
      const at = this.at.get(id) ?? 0;
      if (open) {
        this.at.set(id, Math.max(0, at - HUSH.back));
        this.stunned.set(id, open.shut + HUSH.stun / 2);
        continue;
      }
      const to = Math.min(1, at + dt / HUSH.need);
      this.at.set(id, to);
      if (to >= 1) {
        this.arrivedAt.set(id, now);
        this.submitted.add(id);
      }
    }
  }

  tv(): Partial<NightTrialPublic> {
    const now = this.env.now();
    return {
      hush: {
        eyes: now < this.inputAt ? "shut" : this.eyes(now),
        at: Object.fromEntries(this.players.map((id) => [id, Math.round((this.at.get(id) ?? 0) * 1000) / 1000])),
        caught: this.players.filter((id) => now < (this.stunned.get(id) ?? 0)),
        walking: [...this.holding].filter((id) => !this.arrivedAt.has(id)),
      },
    };
  }

  phone(id: string): Partial<NightTrialPrivate> {
    return { arrived: this.arrivedAt.has(id) };
  }

  resolve(): TrialOutcome {
    this.tick();
    const results: Record<string, string> = {};
    for (const id of this.players) {
      const t = this.arrivedAt.get(id);
      results[id] = t !== undefined ? `за ${((t - this.inputAt) / 1000).toFixed(1)} с` : `${Math.round((this.at.get(id) ?? 0) * 100)}% шляху`;
    }
    return { losers: this.players.filter((id) => !this.arrivedAt.has(id)), results, best: bestOf(this.arrivedAt, true) };
  }
}

// ---------- Сховайся: воно шукає ----------

const SEARCH_MS = 2600;

class HideTrial extends Trial {
  readonly kind = "hide";
  inputMs = 24_000;
  stage: "hide" | "search" = "hide";
  living = this.players.filter((id) => !this.env.ghost(id));
  places = this.players.length > 5 ? NIGHT_HIDEOUTS.length : NIGHT_HIDEOUTS.length - 1;
  /** Скільки людей може сидіти тихо */
  quiet = this.living.length <= 5 ? 2 : 3;
  private order = shuffled(
    this.env,
    Array.from({ length: this.places }, (_, i) => i),
  );
  /** Куди воно піде в будь-якому разі */
  private danger = this.order.slice(0, 2);
  /** Кожному живому — одна правдива підказка: небезпечне чи безпечне місце */
  private hints = new Map(
    this.living.map((id, i) => {
      const safe = i % 2 === 1;
      const pool = safe ? this.order.slice(2) : this.danger;
      return [id, { place: pool[rnd(this.env, pool.length)], safe }] as const;
    }),
  );
  picks = new Map<string, number>();
  private checks: { place: number; at: number; found: string[] }[] = [];

  act(id: string, value: unknown) {
    const n = Math.round(Number((value as { n?: unknown })?.n));
    if (this.stage !== "hide" || !(n >= 0 && n < this.places)) return;
    this.picks.set(id, n);
    this.submitted.add(id);
  }

  private at(place: number) {
    return this.living.filter((id) => this.picks.get(id) === place);
  }

  next() {
    if (this.stage === "search") return false;
    // Хто не сховався — стоїть посеред хати, і його видно; духи ведуть воно туди, куди вкаже більшість
    const ghostVotes = Array.from({ length: this.places }, (_, i) => this.players.filter((id) => this.env.ghost(id) && this.picks.get(id) === i).length);
    const max = Math.max(...ghostVotes);
    const led = max > 0 ? [ghostVotes.indexOf(max)] : [];
    const loud = this.order.filter((p) => this.at(p).length > this.quiet);
    const places = [...new Set([...this.danger, ...led, ...loud])];
    this.stage = "search";
    this.submitted = new Set();
    this.showMs = 0;
    this.inputMs = places.length * SEARCH_MS + 1200;
    super.begin();
    this.checks = places.map((place, i) => ({ place, at: this.inputAt + 900 + i * SEARCH_MS, found: this.at(place) }));
    return true;
  }

  canAct(id: string) {
    return this.stage === "hide" && super.canAct(id);
  }

  tv(stage: TrialStage): Partial<NightTrialPublic> {
    const now = this.env.now();
    // Кого знайшли, видно лише коли дверцята вже відчинились
    const checks = this.checks.filter((c, i) => stage === "result" || i === 0 || now >= this.checks[i - 1].at).map((c) => (stage === "result" || now >= c.at ? c : { ...c, found: [] }));
    return { stage: this.stage, hide: { places: this.places, checks } };
  }

  tickMs = 300;

  phone(id: string): Partial<NightTrialPrivate> {
    if (this.stage === "search") return { role: "watch" };
    return this.env.ghost(id) ? { role: "ghost", max: this.places } : { max: this.places, hint: this.hints.get(id) };
  }

  resolve(): TrialOutcome {
    const seen = new Set(this.checks.map((c) => c.place));
    const losers = this.living.filter((id) => !this.picks.has(id) || seen.has(this.picks.get(id)!));
    const results: Record<string, string> = {};
    for (const id of this.players) results[id] = this.picks.has(id) ? NIGHT_HIDEOUTS[this.picks.get(id)!] : this.env.ghost(id) ? "" : "посеред хати";
    const ghosts = this.players.filter((id) => this.env.ghost(id) && this.checks.some((c) => c.place === this.picks.get(id) && c.found.length));
    const loud = this.checks.filter((c) => c.found.length > this.quiet).map((c) => NIGHT_HIDEOUTS[c.place]);
    return {
      losers,
      passed: [...this.living.filter((id) => !losers.includes(id)), ...ghosts],
      results,
      note: loud.length ? `Забагато шепоту: ${loud.join(", ")}` : undefined,
    };
  }
}

// ---------- Двійник: у кого інше слово ----------

const word = (s: string) => s.toLocaleLowerCase("uk").replace(/[^а-щьюяєіїґ]/g, "");

/** Чи видає асоціація саме слово (спільний корінь) */
export function givesAway(text: string, secret: string): boolean {
  const root = word(secret).slice(0, Math.max(3, Math.min(5, word(secret).length - 1)));
  return word(text).includes(root);
}

class DoubleTrial extends Trial {
  readonly kind = "double";
  inputMs = 28_000;
  stage: "write" | "vote" = "write";
  private pair = NIGHT_DOUBLE_WORDS[rnd(this.env, NIGHT_DOUBLE_WORDS.length)];
  private flip = this.env.random() < 0.5;
  private who = this.players[rnd(this.env, this.players.length)];
  private texts = new Map<string, string>();
  private votes = new Map<string, string>();
  private common = this.flip ? this.pair.b : this.pair.a;
  private odd = this.flip ? this.pair.a : this.pair.b;

  private wordOf(id: string) {
    return id === this.who ? this.odd : this.common;
  }

  act(id: string, value: unknown) {
    if (this.stage === "write") {
      const text = String((value as { text?: unknown })?.text ?? "")
        .trim()
        .replace(/\s+/g, " ")
        .slice(0, 28);
      if (!text || givesAway(text, this.wordOf(id))) return;
      this.texts.set(id, text);
    } else {
      const pick = String((value as { pick?: unknown })?.pick ?? "");
      if (pick === id || !this.players.includes(pick)) return;
      this.votes.set(id, pick);
    }
    this.submitted.add(id);
  }

  next() {
    if (this.stage === "vote") return false;
    this.stage = "vote";
    this.submitted = new Set();
    this.inputMs = 24_000;
    super.begin();
    return true;
  }

  tv(stage: TrialStage): Partial<NightTrialPublic> {
    if (this.stage === "write") return { stage: "write" };
    return {
      stage: "vote",
      double: {
        entries: this.players.map((id) => ({ id, text: this.texts.get(id) ?? "…" })),
        ...(stage === "result" ? { who: this.who, words: [this.common, this.odd] as [string, string] } : {}),
      },
    };
  }

  phone(id: string): Partial<NightTrialPrivate> {
    return this.stage === "write" ? { word: this.wordOf(id) } : { word: this.wordOf(id), options: this.players.filter((p) => p !== id) };
  }

  resolve(): TrialOutcome {
    const tally = new Map<string, number>();
    for (const v of this.votes.values()) tally.set(v, (tally.get(v) ?? 0) + 1);
    const max = Math.max(0, ...tally.values());
    const top = this.players.filter((id) => max > 0 && tally.get(id) === max);
    const caught = top.length === 1 && top[0] === this.who;
    // Двійника не викрили — вогник гасне в того, кого звинуватили даремно
    const blamed = top.filter((id) => id !== this.who);
    const losers = caught ? [this.who] : blamed.length ? [blamed[rnd(this.env, blamed.length)]] : [];
    const right = this.players.filter((id) => id !== this.who && this.votes.get(id) === this.who);
    const results: Record<string, string> = {};
    for (const id of this.players) results[id] = `голосів: ${tally.get(id) ?? 0}`;
    return {
      losers,
      passed: (caught ? right : [...right, this.who]).filter((id) => !losers.includes(id)),
      results,
      best: caught ? null : this.who,
      note: `Слово двійника: ${this.odd}. В усіх інших: ${this.common}`,
    };
  }
}

const TRIALS: Record<NightTrialKind, new (p: string[], e: TrialEnv) => Trial> = {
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
  hush: HushTrial,
  hide: HideTrial,
  double: DoubleTrial,
};

export const TRIAL_KINDS = Object.keys(TRIALS) as NightTrialKind[];

export const makeTrial = (kind: NightTrialKind, players: string[], env: TrialEnv): Trial => new TRIALS[kind](players, env);
