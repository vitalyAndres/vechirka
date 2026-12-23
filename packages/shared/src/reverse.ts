/**
 * «Реверс»: фраза звучить задом наперед, її повторюють на слух, а застосунок перевертає повтор назад.
 * Пише або мікрофон екрана (телефон — пульт), або сам телефон, якщо сторінку відкрито через https.
 */

export type RevMode = "main" | "parrot" | "guess" | "chain";
export type RevKind = "guess" | "parrot" | "chain";
export type RevPhase = "intro" | "mic" | "card" | "write" | "say" | "listen" | "rec" | "flip" | "vote" | "reveal" | "hits" | "final";

export const REV_KINDS: Record<RevKind, { title: string; text: string }> = {
  guess: { title: "Таємна касета", text: "Двоє повторюють те, що чують. Решта вгадує, що це за фраза" },
  parrot: { title: "Папуги", text: "Хтось каже фразу, решта повторює її задом наперед" },
  chain: { title: "Ланцюжок", text: "Кожен повторює за попереднім. Що лишиться від фрази наприкінці?" },
};

/** Примха раунду */
export type RevTwist = "chip" | "bass" | "battery" | "gold";
export const REV_TWISTS: Record<RevTwist, { title: string; text: string }> = {
  chip: { title: "Гелій", text: "Перевернуті касети звучать писклявіше й швидше" },
  bass: { title: "Голос із підвалу", text: "Перевернуті касети звучать низько й повільно" },
  battery: { title: "Сіла батарейка", text: "Плівка тягнеться: повторюй так само повільно" },
  gold: { title: "Золота касета", text: "Усі бали цього раунду подвоюються" },
};

/** Найдовший запис */
export const REV_MAX_MS = 6000;
export const REV_REPLAYS = 4;
export const REV_OWN_MAX = 40;

export interface RevClip {
  url: string;
  ms: number;
  /** Обрис хвилі, 0…99 */
  peaks: number[];
}

/** Що ТВ грає просто зараз: новий id — нове відтворення */
export interface RevPlay {
  id: number;
  clip: RevClip;
  /** Швидкість (і висота) відтворення */
  rate: number;
  what: "back" | "flip" | "orig";
  by: string | null;
}

export type RevDevice = "tv" | "phone";

export interface RevRec {
  /** Ключ для завантаження запису */
  key: string;
  by: string;
  device: RevDevice;
  state: "ready" | "on" | "busy" | "done";
  /** Скільки ще разів можна прослухати й переписати */
  replays: number;
  redo: number;
  error: "quiet" | "lost" | null;
  clip: RevClip | null;
}

export interface RevTake {
  by: string;
  /** Повтор, перевернутий назад: з'являється, коли черга дійшла до прослуховування */
  flip: RevClip | null;
  /** Схожість, %: лише на розкритті */
  sim: number | null;
}

export interface RevAward {
  playerId: string;
  emoji: string;
  title: string;
  text: string;
}

export interface RevPublic {
  phase: RevPhase;
  mode: RevMode;
  round: number;
  rounds: number;
  kind: RevKind;
  twist: RevTwist | null;
  timer: { endsAt: number; duration: number } | null;
  serverNow: number;
  /** Ключ, за яким екран каже, чи має мікрофон */
  studio: string;
  tv: "unknown" | "ok" | "no";
  /** Хто може писати на свій телефон */
  phones: string[];
  author: string | null;
  performers: string[];
  turn: number;
  rec: RevRec | null;
  play: RevPlay | null;
  takes: RevTake[];
  /** Текст фрази: у «Папугах» одразу після запису, в інших — на розкритті */
  text: string | null;
  options: string[];
  /** Скільки балів зараз за правильну відповідь */
  worth: number;
  done: string[];
  reveal: {
    right: number | null;
    guesses: Record<string, number>;
    votes: Record<string, string>;
    gained: Record<string, number>;
  } | null;
  hits: { by: string; text: string; clip: RevClip; note: string }[];
  awards: RevAward[];
}

export interface RevPrivate {
  /** Авторові — фрази на вибір */
  picks: string[] | null;
  answer: number | null;
  vote: string | null;
  device: RevDevice | null;
}
