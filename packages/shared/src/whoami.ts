/** Типи гри «Хто я?», спільні для сервера і клієнта. */

export type WhoPhase = "intro" | "write" | "turnIntro" | "ask" | "answer" | "answered" | "judge" | "reveal" | "scores" | "final";

/** Режими: знаменитості й персонажі, звірі й речі, персонажі від друзів */
export type WhoMode = "stars" | "things" | "friends";

/** Відповідь одного гравця: так, ні, частково, не знаю */
export type WhoVote = "yes" | "no" | "partly" | "unknown";
/** Підсумок залу: ще «розділились», коли «так» і «ні» порівну */
export type WhoVerdict = WhoVote | "split";

export interface WhoDeckQuestion {
  id: string;
  text: string;
}

/** Питання з колоди: ведучий і боти знають відповідь для кожного персонажа з бібліотеки */
export const WHO_DECK_PEOPLE: WhoDeckQuestion[] = [
  { id: "human", text: "Я людина?" },
  { id: "real", text: "Я реальна особа, а не вигадка?" },
  { id: "female", text: "Я жінка чи жіночий персонаж?" },
  { id: "ua", text: "Я з України?" },
  { id: "alive", text: "Я досі серед живих?" },
  { id: "old", text: "Мій час — понад сто років тому?" },
  { id: "cartoon", text: "Я з мультфільму?" },
  { id: "movie", text: "Я з фільму чи серіалу?" },
  { id: "book", text: "Я з книжки?" },
  { id: "fairy", text: "Я з казки, легенди чи міфу?" },
  { id: "music", text: "Мене знають завдяки музиці?" },
  { id: "sport", text: "Мене знають завдяки спорту?" },
  { id: "politics", text: "Мене знають завдяки владі чи політиці?" },
  { id: "science", text: "Мене знають завдяки науці чи винаходам?" },
  { id: "writer", text: "Я пишу книжки чи вірші?" },
  { id: "art", text: "Мене знають завдяки живопису чи мистецтву?" },
  { id: "magic", text: "Я маю чари чи суперсилу?" },
  { id: "villain", text: "Я на боці зла?" },
  { id: "royal", text: "Я з королівського чи княжого роду?" },
  { id: "kids", text: "Мене добре знають діти?" },
  { id: "animal", text: "Я тварина?" },
];

export const WHO_DECK_THINGS: WhoDeckQuestion[] = [
  { id: "alive", text: "Я жива істота?" },
  { id: "animal", text: "Я тварина?" },
  { id: "pet", text: "Мене тримають удома як улюбленця?" },
  { id: "wild", text: "Я живу в дикій природі?" },
  { id: "flies", text: "Я вмію літати?" },
  { id: "water", text: "Мене можна знайти у воді?" },
  { id: "big", text: "Розміром я більше за людину?" },
  { id: "pocket", text: "Я вміщуюся в кишеню?" },
  { id: "electric", text: "Мені потрібна електрика?" },
  { id: "kitchen", text: "Мене можна знайти на кухні?" },
  { id: "edible", text: "Мене їдять?" },
  { id: "danger", text: "Від мене буває небезпека?" },
  { id: "ride", text: "На мені можна кудись поїхати?" },
  { id: "wear", text: "Мене вдягають або носять на собі?" },
  { id: "legs4", text: "У мене чотири лапи чи ноги?" },
  { id: "fur", text: "У мене є шерсть?" },
  { id: "toy", text: "Зі мною граються?" },
  { id: "metal", text: "Мене роблять з металу?" },
  { id: "sound", text: "Я видаю звуки?" },
];

export function whoDeck(mode: WhoMode | string): WhoDeckQuestion[] {
  return mode === "things" ? WHO_DECK_THINGS : WHO_DECK_PEOPLE;
}

/** Фішечка ходу */
export interface WhoTwist {
  id: "double" | "blitz" | "liar";
  emoji: string;
  title: string;
  text: string;
}

export const WHO_TWISTS: WhoTwist[] = [
  { id: "double", emoji: "💰", title: "Подвійні бали", text: "Вгадаєш — бали ×2" },
  { id: "blitz", emoji: "⚡", title: "Бліц", text: "Лише 6 питань, зате бали ×1,5" },
  { id: "liar", emoji: "🤥", title: "Брехун у залі", text: "Хтось із залу таємно відповідає навпаки. Виклич його!" },
];

/** Запис у досьє ходу */
export type WhoLogItem =
  | {
      type: "q";
      n: number;
      text: string;
      /** id питання з колоди; null — своє питання */
      deck: string | null;
      verdict: WhoVerdict;
      /** Хто як відповів (видно після відповіді) */
      votes: Record<string, WhoVote>;
      /** Це питання вже ставили в цьому ході */
      repeat: boolean;
    }
  | { type: "guess"; text: string; ok: boolean }
  | { type: "hint"; text: string }
  | { type: "accuse"; target: string; ok: boolean }
  | { type: "timeout" };

export interface WhoReveal {
  name: string;
  emoji: string;
  /** Хто загадав (режим «Від друзів») */
  author: string | null;
  ok: boolean;
  gaveUp: boolean;
  /** Пропуск: гравець, що вгадує, відключився */
  skipped: boolean;
  questions: number;
  points: number;
  /** Хто був брехуном (фішечка «Брехун у залі») і чи його викрили */
  liar: string | null;
  liarCaught: boolean;
}

export interface WhoAward {
  id: "telepath" | "honest" | "liar" | "stubborn";
  emoji: string;
  title: string;
  playerId: string;
  text: string;
}

export interface WhoamiPublic {
  phase: WhoPhase;
  mode: WhoMode;
  timer: { endsAt: number; duration: number } | null;
  serverNow: number;
  /** Хід (з 0) і скільки всього ходів */
  turn: number;
  totalTurns: number;
  /** Хто зараз вгадує */
  guesser: string | null;
  twist: WhoTwist | null;
  multiplier: number;
  maxQuestions: number;
  questionsLeft: number;
  /** Досьє поточного ходу */
  log: WhoLogItem[];
  /** Питання, на яке зараз відповідають */
  current: { text: string; deck: string | null } | null;
  /** Хто відповідає (усі, крім того, хто вгадує) і хто вже відповів */
  answerers: string[];
  done: string[];
  /** Відкриті підказки */
  hints: string[];
  hintsLeft: number;
  /** Чи вже був виклик брехуна в цьому ході */
  accused: boolean;
  /** Вгадування на суді залу (режим «Від друзів») */
  judge: { guess: string } | null;
  reveal: WhoReveal | null;
  /** Попередні ходи: хто ким був і чи вгадав */
  history: { player: string; name: string; emoji: string; ok: boolean; questions: number }[];
  gained: Record<string, number>;
  awards: WhoAward[];
}

export interface WhoamiPrivate {
  role: "guesser" | "answerer" | "idle";
  /** Персонаж того, хто вгадує (лише для залу) */
  secret: { id: string | null; name: string; emoji: string } | null;
  /** Ти — брехун цього ходу: відповідай навпаки */
  liar: boolean;
  myVote: WhoVote | null;
  myJudge: boolean | null;
  /** Кого треба загадати (режим «Від друзів») */
  write: { target: string; text: string | null } | null;
  error: string | null;
}

export type WhoamiAction =
  | { type: "ask"; text?: string; deck?: string }
  | { type: "answer"; vote: WhoVote }
  | { type: "guess"; text: string }
  | { type: "hint" }
  | { type: "giveup" }
  | { type: "accuse"; target: string }
  | { type: "write"; text: string }
  | { type: "judge"; ok: boolean };

export const WHO_QUESTION_MAX = 90;
export const WHO_NAME_MAX = 40;
/** Бали за вгадування: база мінус ціна кожного питання й підказки, не менше мінімуму */
export const WHO_BASE_POINTS = 1000;
export const WHO_QUESTION_COST = 70;
export const WHO_HINT_COST = 150;
/** Ставка залу: чи вгадає і як швидко */
export const WHO_BET_POINTS = 100;
export const WHO_MIN_POINTS = 250;
/** Вгадав за 3 питання чи швидше */
export const WHO_TELEPATH_BONUS = 300;
/** Кожному в залі, якщо гравець вгадав */
export const WHO_TEAM_POINTS = 100;
/** Тому, хто загадав (режим «Від друзів»), якщо персонажа вгадали */
export const WHO_AUTHOR_POINTS = 200;
/** Викрив брехуна */
export const WHO_CATCH_POINTS = 200;
/** Брехун, якого не викрили, а гравець не вгадав */
export const WHO_LIAR_POINTS = 300;

export const WHO_VERDICT_TEXT: Record<WhoVerdict, string> = {
  yes: "Так",
  no: "Ні",
  partly: "Частково",
  unknown: "Не знаємо",
  split: "Думки розділились",
};
