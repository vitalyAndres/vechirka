/** «Данетки»: дивна історія, яку розплутують запитаннями з відповідями «так», «ні» й «неважливо». */

export type DanMode = "main" | "keeper" | "short";
export type DanPhase =
  | "intro"
  /** ТВ читає історію (у режимі з оповідачем він тим часом читає розгадку) */
  | "story"
  /** Усі разом обирають по запитанню */
  | "ask"
  /** ТВ відповідає на них по черзі */
  | "answer"
  /** Останній шанс скласти розгадку */
  | "solve"
  /** Питають уголос, відповідає оповідач */
  | "talk"
  /** Хтось розповідає свою версію */
  | "claim"
  | "truth"
  | "tally"
  | "final";

export type DanAnswer = "yes" | "no" | "skip";
export const DAN_ANSWERS: Record<DanAnswer, string> = { yes: "Так", no: "Ні", skip: "Неважливо" };

export type DanTwist = "liar" | "hush";
export const DAN_TWISTS: Record<DanTwist, { title: string; text: string }> = {
  liar: { title: "Одна брехня", text: "Одну з відповідей ведучий перебреше. Яку саме, зізнається наприкінці" },
  hush: { title: "На вушко", text: "Відповідь бачить лише той, хто питав. Діліться нею вголос або збрешіть" },
};

export const DAN = {
  hand: 4,
  knots: 4,
  gaps: 3,
  /** Скільки запитань оповідач устигає вислухати */
  questions: 24,
  findMax: 40,
};

export const DAN_POINTS = {
  /** Запитання розв'язало вузлик */
  knot: 100,
  /** Частина розгадки, складеної наприкінці */
  gap: 100,
  /** Скільки ще додає найраніша розгадка за кожну частину */
  early: 200,
  /** Усі три частини правильні */
  whole: 150,
  /** Режим з оповідачем: версію зараховано */
  claim: 300,
  keeperKnot: 60,
  keeperSolved: 120,
  finalMult: 2,
};

/** Ціна однієї частини розгадки, якщо скласти її зараз; wave більша за waves — уже наприкінці */
export const danValue = (wave: number, waves: number) => DAN_POINTS.gap + Math.round((DAN_POINTS.early * Math.max(0, waves - wave + 1)) / waves / 10) * 10;

/** Коли ТВ показує кожен крок розгадки, мс від початку, і скільки все триває */
export function danBeats(truth: string[]) {
  const at: number[] = [];
  let t = 900;
  for (const s of truth) {
    at.push(t);
    t += 700 + s.length * 68;
  }
  return { at, total: t + 2200 };
}

export interface DanCard {
  id: string;
  text: string;
}

export interface DanLog {
  n: number;
  /** null — запитання прошепотіли або поставили вголос */
  q: string | null;
  /** null — відповідь чує лише той, хто питав */
  a: DanAnswer | null;
  by: string[];
  /** Який вузлик розв'язало */
  knot: number | null;
  whisper?: boolean;
  /** Ця відповідь була брехнею (видно вже після запитань) */
  lie?: boolean;
  /** Відповідь з'їв альбатрос */
  eaten?: boolean;
}

export interface DanKnot {
  text: string | null;
  by: string[];
}

export interface DanRow {
  id: string;
  /** Скільки частин розгадки складено правильно */
  right: number;
  /** Скільки коштувала частина */
  value: number;
  gained: number;
}

export interface DanAward {
  id: string;
  emoji: string;
  title: string;
  playerId: string;
  text: string;
}

export interface DanPublic {
  phase: DanPhase;
  mode: DanMode;
  timer: { endsAt: number; duration: number } | null;
  serverNow: number;
  order: string[];
  round: number;
  rounds: number;
  /** Остання історія: бали подвійні */
  double: boolean;
  twist: DanTwist | null;
  story: { id: string; title: string; text: string; hue: number; scene: string } | null;
  wave: number;
  waves: number;
  log: DanLog[];
  knots: DanKnot[];
  /** Хто вже обрав запитання (фаза ask) */
  asked: string[];
  /** Хто просто зараз складає розгадку й хто вже склав */
  solving: string[];
  locked: string[];
  /** Режим з оповідачем */
  keeper: string | null;
  asker: string | null;
  /** Запитання з картки, на яке чекають відповіді */
  current: string | null;
  claimer: string | null;
  questionsLeft: number;
  truth: { beats: string[]; scene: string; gaps: { ask: string; right: string; who: string[] }[]; solvedBy: string | null } | null;
  rows: DanRow[];
  awards: DanAward[];
}

export interface DanGapView {
  ask: string;
  options: string[];
  pick: number | null;
}

export interface DanPrivate {
  hand: DanCard[];
  /** Знайдене за словом; null — ще не шукали */
  found: { text: string; cards: DanCard[] } | null;
  picked: DanCard | null;
  whisper: boolean;
  /** Чи лишився шепіт (один на гру) */
  whisperLeft: boolean;
  /** Відповіді, які чуєш лише ти */
  notes: { q: string; a: DanAnswer; knot: string | null }[];
  gaps: DanGapView[] | null;
  /** Скільки зараз коштує кожна частина розгадки */
  value: number;
  /** До якої миті скласти розгадку */
  until: number | null;
  locked: boolean;
  /** Лише оповідачеві */
  secret: { truth: string[]; knots: string[]; hint: DanAnswer | null } | null;
  /** Доки не можна пропонувати нову версію */
  claimAt: number;
  gained: number;
}

export type DanAction =
  | { t: "ask"; q: string; whisper?: boolean }
  | { t: "find"; text: string }
  | { t: "solve" }
  | { t: "pick"; gap: number; option: number }
  | { t: "lock" }
  | { t: "ready" }
  | { t: "say"; a: DanAnswer }
  | { t: "knot"; i: number }
  | { t: "pass" }
  | { t: "claim" }
  | { t: "judge"; ok: boolean };
