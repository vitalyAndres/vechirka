import {
  SH_BODIES,
  SH_NORMAL,
  SH_POINTS,
  SH_WANDS,
  SH_WAND_BY_ID,
  applyWand,
  curseCount,
  describeChange,
  getGame,
  sameForm,
  totalCurses,
  wandTargets,
  type ShAward,
  type ShEvent,
  type ShForm,
  type ShPhase,
  type ShPublic,
  type ShWand,
} from "@vechirka/shared";
import type { GameContext, GameDefinition, GameInstance } from "../types.ts";
import { shuffle } from "../util.ts";

/** Тривалості, мс */
export const SH_TIMING = {
  intro: 16_000,
  lesson: 11_000,
  round: 45_000,
  /** Через скільки від початку раунду кришталева куля дає підказку */
  hint: 20_000,
  /** Усі походили — коротка пауза перед наступним раундом */
  allDone: 1800,
  cleared: 9000,
  failed: 9000,
};

const speed = Number(process.env.GAME_SPEED) || 1;
if (speed !== 1) for (const k of Object.keys(SH_TIMING) as (keyof typeof SH_TIMING)[]) SH_TIMING[k] /= speed;

export const SH_LESSONS = ["Урок 1. Основи перетворень", "Урок 2. Шпротологія для просунутих", "Урок 3. Іспит у професора Шпротера"];
/** Запас раундів понад гарантований розв'язок */
export const SH_SPARE_ROUNDS = 2;

/** Скільки раундів заплутуємо кожен урок: більшій компанії — менше, бо чар більше */
export function scrambleRounds(lesson: number, players: number): number {
  const plan = players <= 4 ? [1, 2, 3] : [1, 2, 2];
  return plan[Math.min(lesson, plan.length) - 1];
}

const INVOLUTIVE = SH_WANDS.filter((w) => w.involutive);
const HELPERS = SH_WANDS.filter((w) => !w.involutive);

/** Роздати палички: різні, більшість — «заплутувальні», кожен третій — помічник */
export function dealWands(ids: string[], random: () => number): Record<string, string> {
  const helpers = Math.min(2, Math.floor(ids.length / 3));
  const helperIds = new Set(shuffle(ids, random).slice(0, helpers));
  // Обмінники нічого не заплутують на «чистих» гравцях — їх не більше одного на трьох
  let swaps = Math.max(1, Math.floor(ids.length / 3));
  // Масові перевертання теж лише одне на компанію: удвох вони можуть звести одне одного нанівець
  let flips = 1;
  const inv = shuffle(INVOLUTIVE, random).filter(
    (w) => (w.effect.k !== "swap" || swaps-- > 0) && ((w.effect.k !== "flipAll" && w.effect.k !== "flipBoth") || flips-- > 0),
  );
  const help = shuffle(HELPERS, random);
  const out: Record<string, string> = {};
  for (const id of ids) out[id] = (helperIds.has(id) ? help.pop() : inv.pop())!.id;
  return out;
}

export interface ScrambleStep {
  caster: string;
  target: string | null;
  wand: string;
}

/**
 * Заплутати: rounds раундів, у кожному кожен власник «заплутувальної» палички чаклує один раз
 * у випадковому порядку на випадкову ціль. Повтор кроків у зворотному порядку повертає всіх до норми,
 * тож урок завжди можна пройти за rounds раундів.
 */
export function scramble(
  ids: string[],
  wands: Record<string, string>,
  rounds: number,
  random: () => number,
): { forms: Record<string, ShForm>; steps: ScrambleStep[] } {
  const casters = ids.filter((id) => SH_WAND_BY_ID[wands[id]]?.involutive);
  const want = Math.max(2, Math.ceil(casters.length * rounds * 0.7));
  let best: { forms: Record<string, ShForm>; steps: ScrambleStep[]; total: number } | null = null;
  for (let attempt = 0; attempt < 300; attempt++) {
    let forms: Record<string, ShForm> = Object.fromEntries(ids.map((id) => [id, { ...SH_NORMAL }]));
    const steps: ScrambleStep[] = [];
    for (let r = 0; r < rounds; r++) {
      for (const caster of shuffle(casters, random)) {
        const wand = SH_WAND_BY_ID[wands[caster]];
        const targets = wandTargets(wand, caster, ids);
        const target = targets.length ? targets[Math.floor(random() * targets.length)] : null;
        forms = applyWand(forms, wand, caster, target, ids[0]);
        steps.push({ caster, target, wand: wand.id });
      }
    }
    const total = totalCurses(forms);
    if (!best || total > best.total) best = { forms, steps, total };
    if (total >= want) break;
  }
  return { forms: best!.forms, steps: best!.steps };
}

interface Stats {
  cured: number;
  harmed: number;
  bounces: number;
  /** Раундів, прожитих не в людській подобі */
  beast: number;
}

const BOUNCE_LINES = [
  "Магія відскакує від {T} і влучає в люстру 💥",
  "{T} ухиляється. Чари летять у сусідського кота 🐈",
  "Чари б'ються об {T} і повертаються бумерангом… повз 🪃",
  "З палички вилітає лише конфеті. На {T} — нуль ефекту 🎊",
];
/** Перемикач не діє, бо на цілі вже інше закляття тієї ж риси */
const TOGGLE_BOUNCE = "Пшик! На {T} це не діє — спершу зніміть інше закляття 🤷";
const CURED_LINES = ["Ура! Жодного закляття! 🎉", "Як новеньке! ✨", "Професор Шпротер схвально киває 🧙"];

export class ShproterGame implements GameInstance {
  private phase: ShPhase = "intro";
  private timer: { endsAt: number; duration: number } | null = null;
  private cancelTimer: (() => void) | null = null;
  private cancelHint: (() => void) | null = null;

  private ids: string[] = [];
  private lesson = 0;
  private round = 0;
  private rounds = 0;
  private par = 0;
  private forms: Record<string, ShForm> = {};
  private wands: Record<string, string> = {};
  private acted = new Set<string>();
  private passed = new Set<string>();
  private events: ShEvent[] = [];
  private eventN = 0;
  /** Стан перед кожними чарами уроку — для «Ой, не те!» */
  private history: Record<string, ShForm>[] = [];
  private hint: ShPublic["hint"] = null;
  /** Кроки, якими заплутали урок (для перевірок: розв'язок — їх повтор у зворотному порядку) */
  private steps: ScrambleStep[] = [];
  private result: ShPublic["result"] = null;
  private clearedCount = 0;
  private gained = new Map<string, number>();
  private stats = new Map<string, Stats>();
  private awards: ShAward[] = [];

  constructor(private ctx: GameContext<ShPublic, Record<string, never>>) {}

  start() {
    this.ids = this.ctx.players().map((p) => p.id);
    for (const id of this.ids) this.stats.set(id, { cured: 0, harmed: 0, bounces: 0, beast: 0 });
    // На вступі — усі вже трохи зачаровані, для атмосфери
    this.wands = dealWands(this.ids, () => this.ctx.random());
    this.forms = scramble(this.ids, this.wands, 1, () => this.ctx.random()).forms;
    this.enter("intro", SH_TIMING.intro, () => this.nextLesson());
  }

  /** Гарантований розв'язок поточного уроку: раунди чар у зворотному порядку */
  solution(): ScrambleStep[][] {
    const perRound = this.steps.length / Math.max(1, this.par);
    const rounds: ScrambleStep[][] = [];
    for (let r = this.par - 1; r >= 0; r--) rounds.push(this.steps.slice(r * perRound, (r + 1) * perRound).reverse());
    return rounds;
  }

  dispose() {
    this.cancelTimer?.();
    this.cancelHint?.();
  }

  onAction(playerId: string, raw: unknown) {
    if (!raw || typeof raw !== "object" || !this.stats.has(playerId)) return;
    if (this.phase !== "cast" || this.acted.has(playerId)) return;
    const a = raw as { t?: unknown; target?: unknown };
    if (a.t === "pass") {
      this.acted.add(playerId);
      this.passed.add(playerId);
      this.publish();
      return this.checkRoundDone();
    }
    if (a.t !== "cast") return;
    const wand = SH_WAND_BY_ID[this.wands[playerId]];
    if (!wand) return;
    const targets = wandTargets(wand, playerId, this.ids);
    const target = typeof a.target === "string" ? a.target : null;
    if (targets.length ? !target || !targets.includes(target) : target !== null) return;
    this.cast(playerId, wand, target);
  }

  onConnectionChange() {
    if (this.phase === "cast") this.checkRoundDone();
  }

  // ---------- Перебіг ----------

  private nextLesson() {
    this.lesson++;
    const ids = this.ids;
    this.par = scrambleRounds(this.lesson, ids.length);
    let sc = { forms: {} as Record<string, ShForm>, steps: [] as ScrambleStep[] };
    // Роздаємо, доки не вийде цікавий урок (зазвичай з першої спроби)
    for (let i = 0; i < 20; i++) {
      this.wands = dealWands(ids, () => this.ctx.random());
      sc = scramble(ids, this.wands, this.par, () => this.ctx.random());
      if (totalCurses(sc.forms) >= Math.min(ids.length, 3)) break;
    }
    this.forms = sc.forms;
    this.steps = sc.steps;
    this.rounds = this.par + SH_SPARE_ROUNDS;
    this.round = 0;
    this.history = [];
    this.events = [];
    this.result = null;
    this.gained = new Map();
    this.enter("lesson", SH_TIMING.lesson, () => this.nextRound());
  }

  private nextRound() {
    if (totalCurses(this.forms) === 0) return this.endLesson(true);
    if (this.round >= this.rounds) return this.endLesson(false);
    this.round++;
    this.acted = new Set();
    this.passed = new Set();
    this.hint = null;
    for (const id of this.ids) if (this.forms[id].body !== "human") this.stats.get(id)!.beast++;
    this.enter("cast", SH_TIMING.round, () => this.nextRound());
    this.cancelHint?.();
    this.cancelHint = this.ctx.schedule(SH_TIMING.hint, () => {
      this.cancelHint = null;
      if (this.phase !== "cast") return;
      this.hint = this.findHint();
      this.publish();
    });
  }

  private online() {
    const ids = new Set(this.ids);
    return this.ctx.players().filter((p) => p.connected && ids.has(p.id));
  }

  private checkRoundDone() {
    if (this.phase !== "cast") return;
    const online = this.online();
    if (online.length && !online.every((p) => this.acted.has(p.id))) return;
    if (this.timer && this.timer.endsAt - this.ctx.now() > SH_TIMING.allDone) this.enter("cast", SH_TIMING.allDone, () => this.nextRound());
  }

  /** Результат чар без зміни стану */
  private preview(caster: string, wand: ShWand, target: string | null): Record<string, ShForm> {
    if (wand.effect.k === "undo") return this.history.length ? this.history[this.history.length - 1] : this.forms;
    return applyWand(this.forms, wand, caster, target, this.ids[0]);
  }

  private cast(caster: string, wand: ShWand, target: string | null) {
    const before = this.forms;
    const after = this.preview(caster, wand, target);
    const bounced = this.ids.every((id) => sameForm(before[id], after[id]));
    if (wand.effect.k === "undo") {
      if (this.history.length) this.history.pop();
    } else if (!bounced) this.history.push(before);
    this.forms = after;

    const delta = totalCurses(before) - totalCurses(after);
    const points = Math.max(0, delta) * SH_POINTS.perCurse;
    const st = this.stats.get(caster)!;
    if (delta > 0) st.cured += delta;
    if (delta < 0) st.harmed -= delta;
    if (bounced) st.bounces++;
    if (points) this.award(caster, points);

    const changed = this.ids.filter((id) => !sameForm(before[id], after[id]));
    this.events = [
      ...this.events,
      { n: ++this.eventN, caster, target, wand: wand.id, delta, bounced, changed, points, text: this.eventText(caster, wand, target, before, after, changed) },
    ].slice(-6);
    this.acted.add(caster);
    // Підказка вже на екрані — оновлюємо під новий стан
    if (this.hint) this.hint = this.findHint();

    if (totalCurses(this.forms) === 0) {
      this.publish();
      this.enter("cast", SH_TIMING.allDone, () => this.endLesson(true));
      return;
    }
    this.publish();
    this.checkRoundDone();
  }

  private eventText(caster: string, wand: ShWand, target: string | null, before: Record<string, ShForm>, after: Record<string, ShForm>, changed: string[]) {
    const names = new Map(this.ctx.players().map((p) => [p.id, p.name]));
    const nm = (id: string | null) => (id ? names.get(id) ?? "?" : "?");
    const pick = <T,>(arr: T[]) => arr[Math.floor(this.ctx.random() * arr.length)];
    if (wand.effect.k === "undo") return changed.length ? `${nm(caster)} кричить «Ой, не те!» — останні чари скасовано ⏪` : "«Ой, не те!»… але скасовувати нічого 🤷";
    if (!changed.length) {
      const line = wand.effect.k === "toggle" ? TOGGLE_BOUNCE : pick(BOUNCE_LINES);
      return line.replace("{T}", nm(target));
    }
    if (wand.effect.k === "flipAll") return "Усі перекидаються! Світ уже ніколи не буде таким, як раніше 🌀";
    const parts = changed.map((id) => {
      const phrases = describeChange(before[id], after[id]);
      let line = `${nm(id)} ${phrases.join(", ")}`;
      const sound = after[id].body !== before[id].body ? SH_BODIES[after[id].body].sound : "";
      if (sound) line += ` — «${sound}»`;
      return line;
    });
    let text = parts.join("; ");
    const cured = changed.filter((id) => curseCount(after[id]) === 0 && curseCount(before[id]) > 0);
    if (cured.length) text += `. ${pick(CURED_LINES)}`;
    return text;
  }

  /** Найкращий хід серед тих, хто ще не чаклував у раунді */
  private findHint(): ShPublic["hint"] {
    let best: ShPublic["hint"] = null;
    const total = totalCurses(this.forms);
    for (const p of this.online()) {
      if (this.acted.has(p.id)) continue;
      const wand = SH_WAND_BY_ID[this.wands[p.id]];
      if (!wand) continue;
      const targets = wandTargets(wand, p.id, this.ids);
      for (const target of targets.length ? targets : [null]) {
        const gain = total - totalCurses(this.preview(p.id, wand, target));
        if (gain > 0 && (!best || gain > best.gain)) best = { caster: p.id, target, gain };
      }
    }
    return best;
  }

  private endLesson(cleared: boolean) {
    this.cancelHint?.();
    this.cancelHint = null;
    const left = totalCurses(this.forms);
    const spare = Math.max(0, this.rounds - this.round);
    const bonus = cleared ? SH_POINTS.clear + spare * SH_POINTS.spareRound : 0;
    if (cleared) {
      this.clearedCount++;
      for (const id of this.ids) this.award(id, bonus);
    }
    this.result = { cleared, bonus, left, roundsUsed: this.round };
    this.hint = null;
    const next = () => (this.lesson >= SH_LESSONS.length ? this.finish() : this.nextLesson());
    this.enter(cleared ? "cleared" : "failed", cleared ? SH_TIMING.cleared : SH_TIMING.failed, next);
  }

  private award(id: string, points: number) {
    this.ctx.addScore(id, points);
    this.gained.set(id, (this.gained.get(id) ?? 0) + points);
  }

  private finish() {
    this.awards = this.computeAwards();
    // На фіналі всі гарантовано розчаклуються — професор добрий
    this.forms = Object.fromEntries(this.ids.map((id) => [id, { ...SH_NORMAL }]));
    this.enter("final", null);
  }

  private computeAwards(): ShAward[] {
    const best = (key: keyof Stats, min: number) => {
      let top: [string, number] | null = null;
      for (const [id, s] of this.stats) if (s[key] >= min && (!top || s[key] > top[1])) top = [id, s[key]];
      return top;
    };
    const out: ShAward[] = [];
    const healer = best("cured", 1);
    if (healer) out.push({ id: "healer", emoji: "🩺", title: "Головний цілитель", playerId: healer[0], text: `знято заклять: ${healer[1]}` });
    const pest = best("harmed", 1);
    if (pest) out.push({ id: "pest", emoji: "😈", title: "Шкідник-любитель", playerId: pest[0], text: `зайвих заклять: ${pest[1]}` });
    const beast = best("beast", 2);
    if (beast) out.push({ id: "beast", emoji: "🐸", title: "Тварина року", playerId: beast[0], text: `раундів у звіриній подобі: ${beast[1]}` });
    const bounce = best("bounces", 2);
    if (bounce) out.push({ id: "bounce", emoji: "🏓", title: "Гумова магія", playerId: bounce[0], text: `чари відскочили ${bounce[1]} рази` });
    return out;
  }

  // ---------- Службове ----------

  private enter(phase: ShPhase, ms: number | null, then?: () => void) {
    this.cancelTimer?.();
    this.cancelTimer = null;
    this.phase = phase;
    this.timer = ms === null ? null : { endsAt: this.ctx.now() + ms, duration: ms };
    if (ms !== null && then) this.cancelTimer = this.ctx.schedule(ms, then);
    this.publish();
  }

  private publish() {
    this.ctx.setPublic({
      phase: this.phase,
      serverNow: this.ctx.now(),
      timer: this.timer,
      lesson: this.lesson,
      lessons: SH_LESSONS.length,
      lessonTitle: SH_LESSONS[this.lesson - 1] ?? "",
      round: this.round,
      rounds: this.rounds,
      par: this.par,
      forms: this.forms,
      firstId: this.ids[0] ?? "",
      wands: this.wands,
      acted: [...this.acted],
      passed: [...this.passed],
      events: this.events,
      hint: this.hint,
      canUndo: this.history.length > 0,
      result: this.result,
      cleared: this.clearedCount,
      gained: Object.fromEntries(this.gained),
      awards: this.awards,
    });
  }
}

export const shproterGame: GameDefinition = {
  info: getGame("shproter")!,
  create: (ctx) => new ShproterGame(ctx),
};
