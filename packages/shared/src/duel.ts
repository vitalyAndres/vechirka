/** Типи гри «Хто смішніше?» (дуелі дотепних відповідей), спільні для сервера і клієнта. */

export type DuelPhase =
  | "intro"
  | "roundIntro"
  | "write"
  | "vote"
  | "result"
  | "scores"
  | "showdownWrite"
  | "showdownVote"
  | "showdownReveal"
  | "final";

/** Сторона дуелі: 0 — ліва відповідь, 1 — права */
export type DuelSide = 0 | 1;

/** Умова раунду: відповідь мусить її виконувати, інакше телефон не прийме */
export interface DuelRule {
  id: string;
  emoji: string;
  title: string;
  /** Чому відповідь не прийнято */
  error: string;
}

const duelWords = (s: string) => s.trim().split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;

const DUEL_RULE_LIST: (DuelRule & { ok: (text: string) => boolean })[] = [
  { id: "two", emoji: "✌️", title: "Не більше двох слів", error: "Задовго! Умова — щонайбільше два слова", ok: (t) => duelWords(t) <= 2 },
  { id: "long", emoji: "📜", title: "Щонайменше шість слів", error: "Замало! Умова — щонайменше шість слів", ok: (t) => duelWords(t) >= 6 },
  { id: "question", emoji: "❓", title: "Відповідь — запитання", error: "Умова — запитання. Постав «?» у кінці", ok: (t) => /\?["»!)\s]*$/u.test(t) },
  { id: "noO", emoji: "🚫", title: "Жодної літери «О»", error: "Тут сховалася літера «о». Без неї!", ok: (t) => !/[оo]/iu.test(t) },
  { id: "digit", emoji: "🔢", title: "Має бути цифра", error: "Умова — у відповіді має бути хоч одна цифра", ok: (t) => /\d/.test(t) },
  { id: "caps", emoji: "📢", title: "КРИКОМ — усе великими", error: "ТИХО НЕ МОЖНА! ПИШИ ВЕЛИКИМИ ЛІТЕРАМИ", ok: (t) => t === t.toLocaleUpperCase("uk") && /\p{L}/u.test(t) },
];

export const DUEL_RULES: readonly DuelRule[] = DUEL_RULE_LIST;
export const duelRule = (id: string | null | undefined) => DUEL_RULE_LIST.find((r) => r.id === id) ?? null;

export interface DuelMatchupResult {
  /** Автори відповідей за сторонами */
  authors: [string, string];
  /** Хто голосував за кожну сторону */
  votes: [string[], string[]];
  /** Хто витратив суперголос (рахується за два) */
  supers: string[];
  points: [number, number];
  /** Переможець; null — нічия або ніхто не голосував */
  winner: DuelSide | null;
  /** Усі голоси (від двох і більше) за одну відповідь */
  knockout: boolean;
  /** Хтось із дуелянтів не відповів — технічна перемога */
  forfeit: boolean;
}

export interface DuelMatchupView {
  /** Номер дуелі в раунді, з 1 */
  index: number;
  total: number;
  /** Умова дуелі (другий раунд) */
  rule: string | null;
  prompt: string;
  /** null — відповіді немає */
  answers: [string | null, string | null];
  /** Хто може голосувати (усі, крім дуелянтів) */
  voters: string[];
  result: DuelMatchupResult | null;
}

export interface DuelShowdownStep {
  optionId: string;
  text: string;
  author: string;
  voters: string[];
  points: number;
  winner: boolean;
}

export interface DuelShowdownView {
  prompt: string;
  options: { id: string; text: string }[];
  reveal: { steps: DuelShowdownStep[]; current: number } | null;
}

export interface DuelAward {
  id: "favorite" | "knockout" | "underrated";
  emoji: string;
  title: string;
  playerId: string;
  text: string;
}

export interface DuelPublic {
  phase: DuelPhase;
  round: number;
  totalRounds: number;
  multiplier: number;
  timer: { endsAt: number; duration: number } | null;
  /** Хто вже виконав дію в поточній фазі */
  done: string[];
  /** Хто має діяти в поточній фазі (пише або голосує) */
  actors: string[];
  matchup: DuelMatchupView | null;
  showdown: DuelShowdownView | null;
  /** Бали за раунд (у фазі рахунку) */
  gained: Record<string, number>;
  awards: DuelAward[];
  serverNow: number;
}

export interface DuelPrompt {
  id: string;
  text: string;
  rule: string | null;
  answer: string | null;
}

export interface DuelPrivate {
  /** Питання, на які гравець відповідає в цьому раунді */
  prompts: DuelPrompt[];
  /** Голос: "0"/"1" у дуелі або id варіанта у фінальній битві */
  myVote: string | null;
  /** Суперголос: один на гру, лише в дуелях */
  superLeft: boolean;
  superVote: boolean;
  /** Власний варіант у фінальній битві (за нього голосувати не можна) */
  myOptionId: string | null;
  error: string | null;
}

export type DuelAction = { type: "answer"; promptId: string; text: string } | { type: "vote"; choice: string; super?: boolean };

export const DUEL_ANSWER_MAX = 60;
/** Бали за дуель (діляться пропорційно голосам) × номер раунду */
export const DUEL_POINTS = 1000;
/** Бонус за розгром × номер раунду */
export const DUEL_KNOCKOUT_BONUS = 250;
/** Технічна перемога, коли суперник не відповів × номер раунду */
export const DUEL_FORFEIT_POINTS = 500;
/** Фінальна битва: за кожен голос і бонус переможцю */
export const SHOWDOWN_VOTE_POINTS = 600;
export const SHOWDOWN_WIN_BONUS = 1000;
