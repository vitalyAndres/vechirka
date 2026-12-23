/** «Повідомлення о третій ночі»: переписка, що зайшла не туди. Спільне для сервера й клієнта */

export type SmsPhase = "intro" | "brief" | "write" | "pick" | "guess" | "reveal" | "read" | "final";
/** Хто говорить: той, хто помилився чатом, чи той, кому прилетіло */
export type SmsSide = "me" | "them";
/** Повідомлення або те, що чат підкидає сам */
export type SmsKind = "text" | "photo" | "voice" | "geo" | "pay" | "call" | "deleted" | "file";

export interface SmsPerson {
  name: string;
  g: "m" | "f";
}

/** Історія: хто, кому хотів написати і кому прилетіло */
export interface SmsStory {
  id: string;
  me: SmsPerson;
  them: SmsPerson & { role: string };
  /** Кому це мало бути («коханцю», «подрузі») */
  meant: string;
  open: string;
}

export interface SmsEvent {
  kind: Exclude<SmsKind, "text">;
  text: string;
}

export interface SmsMsg {
  n: number;
  side: SmsSide;
  kind: SmsKind;
  text: string;
  /** Час на бульбашці, 03:14 */
  at: string;
  /** Хто написав; null — чат, перше повідомлення або автор ще не викритий */
  author: string | null;
  /** Автозаміна зіпсувала слово */
  typo: { was: string; now: string } | null;
}

export interface SmsDraft {
  id: number;
  text: string;
  /** Лише після викриття */
  author: string | null;
  votes: number;
}

export interface SmsReveal {
  /** null — ніхто не встиг, дописала гра */
  author: string | null;
  /** Хто на кого подумав (без самого автора) */
  guesses: { by: string; on: string }[];
  /** Кого автор хотів підставити й скільки людей повелось */
  frame: { on: string; fooled: number } | null;
}

export interface SmsAward {
  id: string;
  emoji: string;
  title: string;
  playerId: string;
  text: string;
}

export interface SmsPublic {
  phase: SmsPhase;
  chat: number;
  totalChats: number;
  turn: number;
  totalTurns: number;
  multiplier: number;
  timer: { endsAt: number; duration: number } | null;
  serverNow: number;
  story: SmsStory | null;
  /** За кого зараз пишуть */
  side: SmsSide;
  messages: SmsMsg[];
  drafts: SmsDraft[];
  actors: string[];
  done: string[];
  reveal: SmsReveal | null;
  gained: Record<string, number>;
  /** Коли ведучий доходить до повідомлення від початку читання, мс */
  lineAt: number[];
  awards: SmsAward[];
}

export interface SmsPrivate {
  /** Настрій-підказка, у кожного свій */
  mood: string;
  text: string | null;
  frame: string | null;
  /** Номер власної чернетки: за неї не голосують */
  own: number | null;
  vote: number | null;
  guess: string | null;
  /** Це твоє повідомлення полетіло в чат: вгадуй для годиться */
  mine: boolean;
  error: string | null;
}

export type SmsAction = { t: "text"; text: string } | { t: "frame"; on: string | null } | { t: "vote"; id: number } | { t: "guess"; on: string };

export const SMS_MAX = 120;
export const SMS_POINTS = {
  /** За кожен голос за чернетку */
  vote: 100,
  /** Вгадано автора */
  guess: 200,
  /** Авторові за кожного, хто схибив */
  fooled: 150,
  /** Авторові за кожного, хто подумав саме на підставленого */
  frame: 100,
};
