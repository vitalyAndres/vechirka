/** «Контрабанда»: валізи на митниці, абсурдний закон дня, рентген, конверти й брехня вголос */

export type CusPhase =
  | "intro"
  /** Заступає новий митник і обирає закон дня */
  | "law"
  /** Решта пакує валізи й пише декларації */
  | "pack"
  /** Валізи по одній заїжджають на стрічку, ведучий читає декларації */
  | "tour"
  /** Торги: конверти, доноси, допит, штампи */
  | "desk"
  /** Валізи по одній відкриваються */
  | "open"
  | "roundEnd"
  | "final";

export type CusMode = "full" | "short";

export type CusTag = "round" | "food" | "smelly" | "alive" | "metal" | "loud" | "hairy" | "sharp" | "wet" | "old" | "long";

export interface CusLaw {
  id: CusTag;
  /** «Заборонено все …» */
  what: string;
  /** Ознака на картці речі */
  tag: string;
  emoji: string;
  /** Чому саме — для плаката */
  why: string;
}

export const CUS_LAWS: Record<CusTag, CusLaw> = {
  round: { id: "round", what: "кругле", tag: "кругле", emoji: "⚪", why: "Учора кавун утік від інспектора схилом. Досі в розшуку" },
  food: { id: "food", what: "їстівне", tag: "їстівне", emoji: "🍽️", why: "Зміна дванадцять годин, буфет зачинено, а пахне в черзі знущально" },
  smelly: { id: "smelly", what: "пахуче", tag: "пахуче", emoji: "👃", why: "Вентиляція звільнилася за власним бажанням" },
  alive: { id: "alive", what: "живе", tag: "живе", emoji: "🐾", why: "Минула гуска очолила відділ. Керує добре, але боляче" },
  metal: { id: "metal", what: "залізне", tag: "залізне", emoji: "🔩", why: "Магніт на вході знову ввімкнули, а вимикати ніхто не вміє" },
  loud: { id: "loud", what: "гучне", tag: "гучне", emoji: "📢", why: "Начальник митниці спить. Будити його заборонено статутом" },
  hairy: { id: "hairy", what: "волохате", tag: "волохате", emoji: "🧶", why: "В інспектора алергія, у прибиральниці істерика" },
  sharp: { id: "sharp", what: "гостре", tag: "гостре", emoji: "📌", why: "Надувний шлагбаум коштував як увесь відділ" },
  wet: { id: "wet", what: "мокре", tag: "мокре", emoji: "💧", why: "Лінолеум новий. Перший за сорок років" },
  old: { id: "old", what: "бабусине", tag: "бабусине", emoji: "👵", why: "Бабусі почали щось підозріло масове. З'ясовуємо" },
  long: { id: "long", what: "довге", tag: "довге", emoji: "📏", why: "Не влазить у протокол. Протокол короткий" },
};
export const CUS_TAGS = Object.keys(CUS_LAWS) as CusTag[];

/** Як річ виглядає на рентгені: органіка — помаранчева, залізо — синє, решта — зелена */
export type CusMat = "organic" | "metal" | "mixed";

export interface CusItem {
  id: string;
  title: string;
  tags: CusTag[];
  mat: CusMat;
  /** Ціна легальної речі; контрабанда дорожча в CUS.banned разів */
  value: number;
  adult?: boolean;
}

const item = (id: string, title: string, value: number, mat: CusMat, tags: CusTag[], adult = false): CusItem => ({ id, title, value, mat, tags, ...(adult && { adult }) });

export const CUS_ITEMS: CusItem[] = [
  item("melon", "Кавун", 60, "organic", ["round", "food", "wet"]),
  item("sausage", "Ковбаса", 70, "organic", ["food", "smelly", "long"]),
  item("samovar", "Самовар", 90, "metal", ["metal", "wet", "old"]),
  item("cat", "Кіт", 90, "organic", ["alive", "hairy", "loud"]),
  item("hedgehog", "Їжак", 70, "organic", ["alive", "sharp", "round"]),
  item("goose", "Гуска", 80, "organic", ["alive", "loud", "food"]),
  item("accordion", "Баян", 100, "mixed", ["loud", "old"]),
  item("saw", "Пилка", 60, "metal", ["metal", "sharp", "long"]),
  item("trembita", "Трембіта", 100, "organic", ["long", "loud"]),
  item("cactus", "Кактус", 50, "organic", ["sharp", "alive"]),
  item("pickles", "Банка огірків", 50, "mixed", ["food", "wet", "old"]),
  item("cheese", "Сир з пліснявою", 70, "organic", ["food", "smelly", "round"]),
  item("herring", "Оселедець", 40, "organic", ["food", "smelly", "wet"]),
  item("socks", "Бувалі шкарпетки", 40, "organic", ["smelly", "hairy"]),
  item("wig", "Перука", 60, "organic", ["hairy", "old"]),
  item("bowling", "Куля для боулінгу", 80, "mixed", ["round", "loud"]),
  item("weight", "Гиря", 70, "metal", ["metal", "round"]),
  item("alarm", "Будильник", 50, "metal", ["metal", "loud", "round"]),
  item("umbrella", "Парасоля", 50, "mixed", ["long", "sharp", "old"]),
  item("pan", "Чавунна сковорідка", 60, "metal", ["metal", "round", "old"]),
  item("garlic", "В'язка часнику", 40, "organic", ["food", "smelly", "long"]),
  item("teeth", "Вставна щелепа", 90, "mixed", ["old", "sharp", "wet"]),
  item("carpet", "Килим зі стіни", 100, "organic", ["hairy", "old", "long"]),
  item("frog", "Жаба", 50, "organic", ["alive", "wet", "loud"]),
  item("trumpet", "Труба", 80, "metal", ["metal", "loud"]),
  item("icicle", "Бурулька", 40, "mixed", ["sharp", "wet", "long"]),
  item("cake", "Торт", 80, "organic", ["food", "round"]),
  item("chainsaw", "Бензопила", 100, "metal", ["metal", "sharp", "loud"]),
  item("hat", "Вушанка", 60, "organic", ["hairy", "old"]),
  item("disco", "Дискокуля", 90, "mixed", ["round", "sharp"]),
  item("crab", "Краб", 80, "organic", ["alive", "sharp", "food"]),
  item("perfume", "Бабусині парфуми", 70, "mixed", ["smelly", "wet", "old"]),
  item("drill", "Перфоратор", 90, "metal", ["metal", "loud"]),
  item("borscht", "Борщ у пакеті", 60, "organic", ["food", "wet", "smelly"]),
  item("snake", "Вуж", 70, "organic", ["alive", "long"]),
  item("beard", "Накладна борода", 50, "organic", ["hairy"]),
  item("iron", "Праска", 60, "metal", ["metal", "old", "sharp"]),
  item("broom", "Віник", 40, "organic", ["long", "hairy"]),
  item("boot", "Кирзовий чобіт", 50, "organic", ["smelly", "old"]),
  item("tarantula", "Тарантул", 90, "organic", ["alive", "hairy"]),
  item("cuffs", "Пухнасті кайданки", 100, "metal", ["metal", "hairy"], true),
  item("moonshine", "Самогон", 90, "mixed", ["wet", "smelly"], true),
  item("whip", "Батіжок", 80, "organic", ["long", "loud"], true),
  item("briefs", "Леопардові труси", 70, "organic", ["hairy", "smelly"], true),
];
export const CUS_ITEM: Record<string, CusItem> = Object.fromEntries(CUS_ITEMS.map((i) => [i.id, i]));

export const CUS = {
  /** Речей на руках і скільки влазить у валізу */
  hand: 7,
  cap: 3,
  /** Контрабанда дорожча в стільки разів */
  banned: 3,
  /** Митникові за кожну знайдену заборонену річ */
  found: 120,
  /** Обшукали дарма: подорожньому компенсація, митникові догана */
  sorry: 200,
  blame: 100,
  /** Мічений конверт узято: подорожньому премія, митникові мінус */
  marked: 200,
  envelopes: [50, 100, 150, 200, 300],
  /** Донос: влучний — премія, наклеп — бали дістаються тому, на кого наклепали */
  snitch: 75,
  slander: 50,
  noteMax: 90,
} as const;

/** Обшуків на зміну: приблизно на половину черги (у великої компанії — трохи менше) */
export const cusSearches = (travellers: number): number => Math.max(1, Math.ceil(travellers * 0.4));
export const cusBanned = (id: string, laws: readonly CusTag[]): boolean => CUS_ITEM[id].tags.some((t) => laws.includes(t));
export const cusValue = (id: string, laws: readonly CusTag[]): number => CUS_ITEM[id].value * (cusBanned(id, laws) ? CUS.banned : 1);
/** Ковбаса — слабке місце службового пса */
export const CUS_DOG_TREAT = "sausage";

export type CusStamp = "pass" | "envelope" | "search";
export type CusTool = "dog" | "lens";

export interface CusCase {
  owner: string;
  note: string;
  /** Силуети на рентгені: без подвійного дна */
  scan: string[];
  /** Рентген навели на різкість */
  clear: boolean;
  /** Що сказав пес */
  dog: "bark" | "yawn" | null;
  /** Конверт на столі (0 — немає) */
  bribe: number;
  ask: string | null;
  reply: string | null;
  snitches: string[];
  stamp: CusStamp | null;
}

/** Розкрита валіза */
export interface CusReveal {
  owner: string;
  items: string[];
  /** Що лежало в подвійному дні */
  secret: string | null;
  stamp: CusStamp;
  /** Обшук знайшов заборонене */
  caught: boolean;
  /** Конверт виявився міченим */
  marked: boolean;
  bribe: number;
  snitches: string[];
  /** Хто скільки отримав саме за цю валізу (може бути від'ємне) */
  points: Record<string, number>;
}

export interface CusAward {
  id: "nerves" | "nose" | "pocket" | "saint" | "bait" | "snitch";
  emoji: string;
  title: string;
  playerId: string;
  text: string;
}

export interface CusPublic {
  phase: CusPhase;
  mode: CusMode;
  timer: { endsAt: number; duration: number } | null;
  serverNow: number;
  round: number;
  rounds: number;
  officer: string | null;
  /** Хто їде цієї зміни — порядок на стрічці */
  line: string[];
  laws: CusTag[];
  /** Хто вже здав валізу */
  packed: string[];
  cases: CusCase[];
  /** Котра валіза зараз у центрі (tour, open) */
  at: number;
  searchesLeft: number;
  toolsLeft: CusTool[];
  /** Остання подія торгів — для ведучого */
  event: { id: number; kind: "ask" | "reply" | "dog" | "lens" | "envelope" | "search"; owner: string } | null;
  reveal: CusReveal | null;
  /** Уже відкриті цієї зміни — для підсумкового списку */
  opened: CusReveal[];
  gained: Record<string, number>;
  awards: CusAward[];
}

export interface CusPrivate {
  role: "officer" | "traveller" | "watch";
  /** Закони на вибір (лише митник у фазі law) */
  lawChoice: CusTag[];
  hand: string[];
  /** Що вже у валізі */
  items: string[];
  secret: string | null;
  note: string;
  /** Готові відмазки для декларації */
  excuses: string[];
  /** Одноразові фокуси ще є */
  hasBottom: boolean;
  hasMarker: boolean;
  packed: boolean;
  bribe: number;
  marked: boolean;
  /** Найбільший конверт, який по кишені */
  bribeMax: number;
  /** Варіанти відповіді на допит */
  replies: string[];
  snitchedOn: string | null;
  /** Митник: запитання для допиту */
  questions: string[];
  /** Митник витріщився на тебе: лічильник поглядів */
  stares: number;
}

export type CusAction =
  | { type: "law"; id: CusTag }
  | { type: "stare"; target: string }
  /** done: false — чернетка (щоб не загубити валізу, коли скінчиться час) */
  | { type: "pack"; items: string[]; secret: string | null; note: string; done: boolean }
  | { type: "bribe"; amount: number; marked: boolean }
  | { type: "reply"; index: number }
  | { type: "snitch"; target: string }
  | { type: "ask"; target: string; index: number }
  | { type: "tool"; tool: CusTool; target: string }
  | { type: "stamp"; target: string; stamp: CusStamp };
