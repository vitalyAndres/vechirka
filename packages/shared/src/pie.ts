/** «Пиріг із сюрпризом»: по черзі кусаємо пиріг, у якому запечені петарди */

export type PiePhase =
  | "intro"
  /** Новий пиріг на столі, роздали карти */
  | "deal"
  /** Їдок грає карти або кусає */
  | "turn"
  /** Карту зіграно: можна скасувати Відмовкою */
  | "react"
  /** Карта подіяла (або її скасовано) */
  | "act"
  /** Шматок підіймається… */
  | "eat"
  /** Пронесло: що було в шматку */
  | "slice"
  /** Петарда, але є вогнегасник: куди її сховати */
  | "defuse"
  | "boom"
  | "roundEnd"
  | "final";

export type PieMode = "classic" | "hot" | "quick";

export type PieCardId = "ext" | "peek" | "pass" | "shuffle" | "nope" | "steal" | "pepper" | "spoon";

export interface PieCardInfo {
  id: PieCardId;
  emoji: string;
  title: string;
  /** Коротко для картки */
  text: string;
  color: string;
}

export const PIE_CARDS: Record<PieCardId, PieCardInfo> = {
  ext: { id: "ext", emoji: "🧯", title: "Вогнегасник", text: "Спрацює сам, якщо попадеться петарда. Потім сховаєш її назад у пиріг", color: "var(--color-buoy)" },
  peek: { id: "peek", emoji: "👀", title: "Підглянути", text: "Таємно дивишся на три наступні шматки", color: "var(--color-sky)" },
  pass: { id: "pass", emoji: "🍽️", title: "Передати тарілку", text: "Не їси. Твої шматки дістаються сусідові на додачу до його", color: "var(--color-mint)" },
  shuffle: { id: "shuffle", emoji: "🔄", title: "Перемішати", text: "Крутить пиріг: тепер ніхто не знає, де петарда", color: "var(--color-grape)" },
  nope: { id: "nope", emoji: "✋", title: "Відмовка", text: "Скасовує чужу карту. Грається, коли картку щойно виклали", color: "var(--color-cream)" },
  steal: { id: "steal", emoji: "🤏", title: "Поцупити", text: "Забираєш випадкову карту в кого захочеш", color: "var(--color-tangerine)" },
  pepper: { id: "pepper", emoji: "🌶️", title: "Перчинка", text: "У сусіда горить рот: у свій хід лише їсти, без карт", color: "var(--color-pink)" },
  spoon: { id: "spoon", emoji: "🥄", title: "Ложка", text: "Їси не наступний шматок, а найдальший", color: "var(--color-sun)" },
};

/** Карти, які їдок може зіграти у свій хід */
export const PIE_PLAYABLE: PieCardId[] = ["peek", "pass", "shuffle", "steal", "pepper", "spoon"];

/** Що ховається у шматку */
export type PieSlice = PieCardId | "cherry" | "cracker";

export const PIE_SLICE_POINTS = 50;
export const PIE_CHERRY_POINTS = 150;
export const PIE_DEFUSE_POINTS = 100;
/** Бали за місце в раунді: хто протримався найдовше — той перший */
export const PIE_PLACE_POINTS = [1000, 600, 400, 300, 200, 150, 100, 50];
/** Привид угадав: «бахне» чи «пронесе» */
export const PIE_BET_BOOM = 120;
export const PIE_BET_SAFE = 40;
/** «Ще шматочок!»: добровільні шматки поспіль понад свій хід — що далі, то дорожче */
export const PIE_MORE_POINTS = [100, 200, 300];
/** Скільки шматків показує «Підглянути» */
export const PIE_PEEK = 3;

export type PieBet = "boom" | "safe";

export interface PiePlay {
  by: string;
  card: PieCardId;
  target: string | null;
  /** Хто по черзі грав Відмовку; непарна кількість — карту скасовано */
  nopes: string[];
}

export type PieLogItem =
  | { type: "card"; by: string; card: PieCardId; target: string | null; cancelled: boolean }
  | { type: "slice"; by: string; what: "card" | "cherry" }
  | { type: "defuse"; by: string }
  | { type: "boom"; by: string }
  | { type: "boo"; by: string; target: string };

export interface PieAward {
  id: "fireman" | "sweet" | "sharp" | "seer";
  emoji: string;
  title: string;
  playerId: string;
  text: string;
}

export interface PiePublic {
  phase: PiePhase;
  mode: PieMode;
  timer: { endsAt: number; duration: number } | null;
  serverNow: number;
  round: number;
  totalRounds: number;
  /** Порядок за столом */
  order: string[];
  /** Хто вибув у цьому раунді, від першого */
  out: string[];
  current: string | null;
  /** Хто їсть далі */
  next: string | null;
  /** Скільки шматків ще має з'їсти поточний їдок */
  eatsLeft: number;
  /** Котрий добровільний шматок зараз на виделці (0 — звичайний хід) */
  more: number;
  /** Можна наважитися на ще один: скільки балів він дасть (null — не можна) */
  offer: number | null;
  /** У кого горить рот (карти у свій хід не грає) */
  pepper: string | null;
  /** Шматків лишилось / було (для малюнка пирога) */
  left: number;
  total: number;
  /** Скільки петард ще в пирозі */
  crackers: number;
  /** Скільки карт на руці в кожного */
  hands: Record<string, number>;
  play: PiePlay | null;
  /** Шматок, що зараз на виделці; what — після розкриття */
  bite: { n: number; by: string; spoon: boolean; what: "card" | "cherry" | "cracker" | null } | null;
  log: PieLogItem[];
  /** Привиди, що вже поставили на цей шматок */
  bets: string[];
  /** Хто з привидів угадав останній шматок */
  betWinners: string[];
  /** Переможець раунду */
  winner: string | null;
  gained: Record<string, number>;
  awards: PieAward[];
}

export interface PiePrivate {
  hand: PieCardId[];
  /** Які карти можна зіграти просто зараз */
  playable: PieCardId[];
  canEat: boolean;
  /** Щойно з'їдено, а нахабства вистачає на ще шматочок */
  canMore: boolean;
  /** Можна кинути Відмовку на картку, що лежить на столі */
  canNope: boolean;
  /** Що знаєш про наступні шматки (після «Підглянути»), від найближчого */
  known: PieSlice[];
  /** Щойно отримана карта */
  gotCard: PieCardId | null;
  /** Скільки шматків у пирозі, куди можна сховати петарду (лише у фазі defuse) */
  hideMax: number | null;
  ghost: boolean;
  bet: PieBet | null;
  /** Привид ще може раз налякати їдока */
  canBoo: boolean;
}

export type PieAction =
  | { type: "play"; card: PieCardId; target?: string }
  | { type: "eat" }
  | { type: "more" }
  /** «Досить»: далі не ризикувати */
  | { type: "enough" }
  | { type: "nope" }
  /** Куди сховати петарду: 0 — наступний шматок, hideMax — найдальший */
  | { type: "hide"; pos: number }
  | { type: "bet"; bet: PieBet }
  | { type: "boo" };
