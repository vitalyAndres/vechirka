/**
 * «Останній вагон»: вікторина в нічному потязі, якого немає в розкладі. Хто помилився — іде в сусідній вагон
 * на випробування. Загиблі їдуть далі безбілетниками й теж відповідають. Наприкінці вагони відчіпляє темрява,
 * а потяг відпускає лише того, хто першим добіжить до локомотива з квитком.
 */

export type WgPhase = "intro" | "ask" | "reveal" | "brief" | "trial" | "verdict" | "run" | "step" | "exit" | "final";
export type WgKind = "doors" | "feet" | "mirror" | "oncoming" | "tunnel" | "glass" | "tea" | "signals" | "still" | "candle" | "case" | "push" | "board" | "faces";

export interface WgTrialInfo {
  /** Табличка на дверях вагона */
  title: string;
  /** Правило: читає Провідниця, стоїть на ТВ */
  rule: string;
  /** Кому кінець */
  doom: string;
  /** Одним рядком на телефоні */
  tip: string;
}

export const WG_TRIALS: Record<WgKind, WgTrialInfo> = {
  doors: {
    title: "Тамбур",
    rule: "За частиною дверей — ніч на повному ходу. Оберіть, у які вийти. До одних можна притулити вухо",
    doom: "Порожні двері обирають ті, хто лишився в купе",
    tip: "Послухай одні двері, тоді обирай",
  },
  feet: {
    title: "Плацкарт",
    rule: "Ноги в прохід! Іде візок — підбирайте. Довго не втримаєте: судома",
    doom: "Зачепить — кінець. Нікого не зачепить — кінець тому, хто найдовше ховався",
    tip: "Тримай кнопку, поки візок поруч",
  },
  mirror: {
    title: "Темна шибка",
    rule: "Вісім попутників і вісім відображень. Одне — неправильне. Знайдіть його тричі",
    doom: "Хто знайде найменше, сідає на вільне місце. З того боку скла",
    tip: "Чиє відображення бреше?",
  },
  oncoming: {
    title: "Зустрічний",
    rule: "Повз пролетить інший потяг. Рахуйте, кого скажу, а тоді назвіть число",
    doom: "Хто помилиться найбільше, пересяде туди",
    tip: "Дивись на ТВ і рахуй",
  },
  tunnel: {
    title: "Тунель",
    rule: "Потяг зайде в гору. Смикніть стоп-кран рівно тоді, коли він вийде з іншого боку",
    doom: "Хто схибить найбільше, лишиться в горі",
    tip: "Смикай, коли потяг вийде з гори",
  },
  glass: {
    title: "Запітніле вікно",
    rule: "Хтось знадвору намалює на склі знак. Запам'ятайте й повторіть пальцем",
    doom: "Чий знак найменше схожий, до того й прийдуть",
    tip: "Повтори знак пальцем",
  },
  tea: {
    title: "Чай",
    rule: "Сім склянок, в одній — не чай. Пийте по одній або дякуйте й ставте крапку",
    doom: "Отрута — кінець одразу. Без отрути гине той, хто випив найменше",
    tip: "Ще склянку чи досить?",
  },
  signals: {
    title: "Семафор",
    rule: "Вогні блимають по черзі. Повторіть. Щоразу буде на один більше",
    doom: "Хто зіб'ється першим, того світло й забере",
    tip: "Запам'ятай, що блимало",
  },
  still: {
    title: "Коридор",
    rule: "Поки Провідниця стоїть спиною — ідіть до дверей. Обертається — завмріть",
    doom: "Кого побачить у русі, тому кінець. Нікого — кінець тому, хто найдалі від дверей",
    tip: "Тримай — ідеш, відпусти — стоїш",
  },
  candle: {
    title: "Свічка",
    rule: "Покладіть палець на свічку й не відпускайте. Колись вона згасне сама, і тоді хтось схопить за руку",
    doom: "Схопить — кінець. Нікого не схопить — кінець тому, хто відпустить першим",
    tip: "Тримай якнайдовше, але не до темряви",
  },
  case: {
    title: "Валіза",
    rule: "Чужа валіза відкриється на кілька секунд. Запам'ятайте речі. Потім однієї забракне — скажіть, якої. Тричі",
    doom: "Хто впізнає найменше, поїде у валізі",
    tip: "Запам'ятай, що лежить у валізі",
  },
  push: {
    title: "Гості",
    rule: "Хтось пхає двері купе. Тримайте їх: бийте долонями по черзі, лівою і правою. Далі сильніше",
    doom: "Чиї двері відчиняться першими, до того й зайдуть",
    tip: "Ліва, права, ліва, права. Швидко",
  },
  board: {
    title: "Табло",
    rule: "На станції переплутались літери. Складіть із них слово. Тричі",
    doom: "Хто складе найменше, лишиться чекати на цій станції",
    tip: "Торкайся літер за порядком",
  },
  faces: {
    title: "Портрети",
    rule: "На стіні сплять шестеро. Хто розплющить очі, тому їх закрийте. Хто підморгує одним оком — не чіпайте",
    doom: "Хто закриє найменше, того повісять поруч",
    tip: "Дивись на ТВ, тисни номер портрета",
  },
};
export const WG_KINDS = Object.keys(WG_TRIALS) as WgKind[];

export const WG_POINTS = {
  right: 100,
  /** Пережити випробування */
  survive: 100,
  /** Вгадати, хто не вийде */
  bet: 50,
  /** За кожну правильну річ під час утечі */
  sort: 15,
  /** Щонайменше стільки отримує той, хто зійшов із потяга; якщо треба — більше, щоб стати першим */
  escape: 400,
};

/** Утеча: вагонів до локомотива */
export const WG_TRAIN = 16;
export const WG_RUN_ITEMS = 4;

/** Плацкарт: на скільки вистачає ніг, с, і за скільки судома минає */
export const WG_FEET = { hold: 2.4, rest: 3.2, reach: 0.42, back: 0.3 };
export const WG_TEA = 7;
export const WG_LAMPS = ["#d8412f", "#e9b23c", "#4fae7b", "#5b8fd0"];
export const WG_LAMP_NAMES = ["червоний", "жовтий", "зелений", "синій"];

/** Коридор, мс: скільки йти до дверей, як довго Провідниця обертається і скільки прощає після */
export const WG_STILL = { len: 26_000, walk: 9500, turn: 650, grace: 200 };
/** Свічка, мс: коли кладуть палець і скільки щонайбільше горить */
export const WG_CANDLE = { ready: 4000, max: 17_000, solo: 5000 };
export const WG_PUSH = { len: 22_000, solo: 14_000, tap: 0.03 };
/** Речі з чужої валізи: порядок — той самий, що й у малюнках */
export const WG_THINGS = ["череп", "ключ", "годинник", "ножиці", "свічка", "лялька", "пляшечка", "ложка", "щелепа", "портрет", "перо", "дзвоник", "гребінь", "рукавичка", "павук", "око в банці", "лист", "мухомор", "гральна кістка", "квиток"];

/** Попутник: з чого складається людина в цьому потязі */
export interface WgLook {
  /** 0 без убору, 1 капелюх, 2 хустка, 3 кашкет, 4 циліндр, 5 берет, 6 вушанка, 7 капор */
  hat: number;
  /** 0 нічого, 1 вуса, 2 борода */
  beard: number;
  glasses: boolean;
  scarf: boolean;
  /** 0 нічого, 1 валіза, 2 парасоля, 3 кішка, 4 газета */
  item: number;
  coat: number;
}
export const WG_HATS = 8;
export const WG_ITEMS = 5;
export const WG_COATS = ["#5c4a3a", "#3f5560", "#6b3a3a", "#4b5a3c", "#574a6b", "#7a6a48"];

/** Вигляд гравця сталий: колір — від аватарки, решта — від місця */
export const wgPassenger = (n: number): WgLook => ({ hat: [1, 2, 3, 5, 6, 4, 7, 0][n % 8], beard: [0, 0, 1, 0, 2, 1, 0, 0][n % 8], glasses: n % 8 === 3 || n % 8 === 7, scarf: n % 3 !== 1, item: 0, coat: 0 });

/** Де зараз візок: опорні точки [мс, місце], між ними рух рівний */
export function wgCart(path: [number, number][], t: number): number {
  if (t <= path[0][0]) return path[0][1];
  for (let i = 1; i < path.length; i++) {
    const [t1, x1] = path[i];
    if (t > t1) continue;
    const [t0, x0] = path[i - 1];
    const k = (t - t0) / Math.max(1, t1 - t0);
    return x0 + (x1 - x0) * k * k * (3 - 2 * k);
  }
  return path[path.length - 1][1];
}

// ---------- Знаки на склі ----------

export type WgStroke = [number, number][];
const arc = (cx: number, cy: number, rx: number, ry: number, from: number, to: number, n = 24): WgStroke =>
  Array.from({ length: n + 1 }, (_, i) => {
    const a = ((from + ((to - from) * i) / n) * Math.PI) / 180;
    return [cx + Math.cos(a) * rx, cy + Math.sin(a) * ry];
  });
const spiral = (cx: number, cy: number, r: number, turns: number): WgStroke => Array.from({ length: 60 }, (_, i) => [cx + Math.cos((i / 59) * turns * 6.283) * r * (i / 59), cy + Math.sin((i / 59) * turns * 6.283) * r * (i / 59)]);

/** Усі знаки — у квадраті 0…1 */
export const WG_SIGNS: Record<string, { name: string; strokes: WgStroke[] }> = {
  eye: { name: "око", strokes: [arc(0.5, 0.72, 0.46, 0.42, 205, 335), arc(0.5, 0.28, 0.46, 0.42, 25, 155), arc(0.5, 0.5, 0.13, 0.13, 0, 360)] },
  key: { name: "ключ", strokes: [arc(0.5, 0.24, 0.18, 0.18, 0, 360), [[0.5, 0.42], [0.5, 0.94]], [[0.5, 0.92], [0.72, 0.92]], [[0.5, 0.74], [0.68, 0.74]]] },
  moon: { name: "місяць і хрест", strokes: [arc(0.42, 0.42, 0.34, 0.36, 50, 310), arc(0.6, 0.42, 0.3, 0.29, 80, 280), [[0.78, 0.6], [0.78, 0.96]], [[0.62, 0.76], [0.94, 0.76]]] },
  spiral: { name: "спіраль", strokes: [spiral(0.5, 0.5, 0.45, 3)] },
  star: { name: "зірка", strokes: [[[0.5, 0.05], [0.77, 0.9], [0.05, 0.37], [0.95, 0.37], [0.23, 0.9], [0.5, 0.05]]] },
  snake: { name: "змія на палиці", strokes: [[[0.5, 0.04], [0.5, 0.96]], Array.from({ length: 40 }, (_, i) => [0.5 + Math.sin((i / 39) * 12.566) * 0.26, 0.14 + (i / 39) * 0.74] as [number, number])] },
anchor: { name: "якір", strokes: [arc(0.5, 0.14, 0.09, 0.09, 0, 360), [[0.5, 0.23], [0.5, 0.94]], [[0.28, 0.36], [0.72, 0.36]], arc(0.5, 0.54, 0.38, 0.4, 15, 165)] },
  triangle: { name: "трикутник з оком", strokes: [[[0.5, 0.06], [0.95, 0.9], [0.05, 0.9], [0.5, 0.06]], arc(0.5, 0.62, 0.13, 0.13, 0, 360)] },
  hourglass: { name: "пісковий годинник", strokes: [[[0.18, 0.06], [0.82, 0.06], [0.18, 0.94], [0.82, 0.94], [0.18, 0.06]]] },
  hand: { name: "рука", strokes: [[[0.28, 0.95], [0.22, 0.62], [0.06, 0.42], [0.16, 0.36], [0.3, 0.52], [0.28, 0.12], [0.38, 0.1], [0.44, 0.44], [0.5, 0.05], [0.6, 0.06], [0.58, 0.44], [0.7, 0.12], [0.79, 0.15], [0.7, 0.5], [0.84, 0.3], [0.92, 0.36], [0.74, 0.7], [0.7, 0.95]]] },
  house: { name: "хата з трьома вікнами", strokes: [[[0.14, 0.94], [0.14, 0.42], [0.5, 0.06], [0.86, 0.42], [0.86, 0.94], [0.14, 0.94]], [[0.28, 0.56], [0.28, 0.72]], [[0.5, 0.56], [0.5, 0.72]], [[0.72, 0.56], [0.72, 0.72]]] },
  spider: { name: "павук", strokes: [arc(0.5, 0.54, 0.15, 0.18, 0, 360), [[0.37, 0.45], [0.08, 0.2]], [[0.35, 0.56], [0.04, 0.6]], [[0.63, 0.45], [0.92, 0.2]], [[0.65, 0.56], [0.96, 0.6]], [[0.5, 0.36], [0.5, 0.02]]] },
};

/** Точки вздовж ліній через рівний крок, вписані в одиничний квадрат зі збереженням пропорцій */
function dots(strokes: WgStroke[]): [number, number][] {
  const all = strokes.flat();
  if (all.length < 2) return [];
  const xs = all.map((p) => p[0]);
  const ys = all.map((p) => p[1]);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const size = Math.max(x1 - x0, y1 - y0);
  if (size < 0.08) return [];
  const fit = ([x, y]: [number, number]): [number, number] => [0.5 + (x - (x0 + x1) / 2) / size, 0.5 + (y - (y0 + y1) / 2) / size];
  const out: [number, number][] = [];
  for (const s of strokes) {
    const f = s.map(fit);
    if (f.length) out.push(f[0]);
    for (let i = 1; i < f.length; i++) {
      const [a, b] = [f[i - 1], f[i]];
      const n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.02));
      for (let k = 1; k <= n; k++) out.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]);
    }
  }
  return out.length > 900 ? out.filter((_, i) => i % Math.ceil(out.length / 900) === 0) : out;
}
/** Схожість малюнка на знак, 0…100: куди більше важить найгірше, ніж середнє, — пропущена деталь одразу помітна */
export function wgAlike(drawn: WgStroke[], sign: WgStroke[]): number {
  const a = dots(drawn);
  const b = dots(sign);
  if (!a.length) return 0;
  const far = (from: [number, number][], to: [number, number][]) => {
    const d = from.map((p) => Math.min(...to.map((q) => Math.hypot(p[0] - q[0], p[1] - q[1])))).sort((x, y) => x - y);
    const mean = d.reduce((s, x) => s + x, 0) / d.length;
    const tail = d.slice(Math.floor(d.length * 0.85));
    return mean * 0.6 + (tail.reduce((s, x) => s + x, 0) / tail.length) * 0.4;
  };
  const d = (far(a, b) + far(b, a)) / 2;
  return Math.round(100 * Math.exp(-Math.pow(Math.max(0, d - 0.012) / 0.085, 1.25)));
}

// ---------- Стан ----------

export type WgTrialView =
  | { kind: "doors"; doors: number; traps: number; /** Порожні — лише після вироку */ voids: number[] | null; picks: Record<string, number> | null }
  | { kind: "feet"; slots: number; path: [number, number][]; at: Record<string, number>; up: Record<string, boolean>; caught: Record<string, number>; out: Record<string, number> | null }
  | { kind: "mirror"; round: number; of: number; people: WgLook[]; wrong: number; twin: WgLook | null; found: boolean; picks: Record<string, number> | null; hits: Record<string, number> }
  | { kind: "oncoming"; step: "watch" | "answer" | "told"; what: string; mark: WgMark; windows: WgLook[][]; ms: number; answer: number | null; picks: Record<string, number> | null }
  | { kind: "tunnel"; enter: number; inside: number; pulls: Record<string, number> | null }
  | { kind: "glass"; step: "show" | "draw" | "told"; sign: string; drawn: Record<string, { strokes: WgStroke[]; score: number }> | null }
  | { kind: "tea"; step: number; told: boolean; cups: Record<string, { left: boolean[]; last: number | null; drunk: number; out: boolean; dead: boolean }> }
  | { kind: "signals"; step: "play" | "input" | "told"; seq: number[]; level: number; inn: string[]; fell: string[]; beat: number }
  | {
      kind: "still";
      look: "back" | "turn" | "face";
      /** Мс від початку: коли зміниться погляд і коли виміряно, хто де */
      since: number;
      stamp: number;
      at: Record<string, number>;
      go: Record<string, boolean>;
      caught: Record<string, number>;
    }
  | { kind: "candle"; lit: boolean; /** Коли згасла і хто скільки тримав — лише після вироку */ out: number | null; held: Record<string, number> | null; grabbed: string[] }
  | { kind: "case"; step: "show" | "ask" | "told"; round: number; of: number; /** Місця у валізі: номер речі або −1 */ items: number[]; options: number[]; gone: { slot: number; item: number } | null; picks: Record<string, number> | null }
  | { kind: "push"; gap: Record<string, number>; surge: boolean; broken: string | null }
  | { kind: "board"; step: "spell" | "told"; round: number; of: number; letters: string[]; word: string | null; got: string[] }
  | { kind: "faces"; looks: WgLook[]; open: { n: number; i: number; wink: boolean } | null; hold: number; of: number; score: Record<string, number> | null };

/** Кого рахувати в зустрічному потязі */
export type WgMark = "hat" | "umbrella" | "cat" | "beard" | "glasses" | "suitcase";

export interface WgRunner {
  at: number;
  /** Скільки пройдено останнім ходом */
  step: number;
}
export interface WgAward {
  id: string;
  emoji: string;
  title: string;
  playerId: string;
  text: string;
}
export interface WgPublic {
  phase: WgPhase;
  serverNow: number;
  timer: { endsAt: number; duration: number } | null;
  order: string[];
  alive: Record<string, boolean>;
  station: number;
  stations: number;
  /** Кому Провідниця щойно повернула квиток: пасажирів забракло */
  back: string[];
  question: { category: string; text: string; options: string[]; correct: number | null; picks: Record<string, number> } | null;
  /** Хто вже відповів чи зробив свій вибір */
  done: string[];
  /** Хто йде на випробування і чому: помилились, забарились чи контрольна перевірка */
  who: string[];
  why: "wrong" | "slow" | "check" | null;
  trial: WgTrialView | null;
  /** Скільки ставок зроблено і хто гупав у шибку */
  bets: number;
  /** Ставки ще приймають */
  betting: boolean;
  knocks: { id: number; by: string }[];
  dead: string[];
  /** Підпис під кожним учасником після вироку: «з'їв отруту», «3 з 3» */
  marks: Record<string, string>;
  run: {
    wave: number;
    pair: [string, string];
    items: string[];
    sides: (0 | 1)[] | null;
    at: Record<string, WgRunner>;
    dark: number;
    swaps: { ghost: string; victim: string }[];
    eaten: string[];
    ticket: string | null;
  } | null;
  winner: string | null;
  /** Скільки світла в вагоні: альбатрос видовбав лампу */
  lampOut: number;
  gained: Record<string, number>;
  awards: WgAward[];
}

export interface WgPrivate {
  alive: boolean;
  /** Відповідь на питання */
  pick: number | null;
  /** Учасник випробування: своє в кожного виду */
  me: WgMine | null;
  /** Глядач: ставка й чи можна ще гупнути */
  bet: string | null;
  trap: number | null;
  knock: boolean;
  run: { sides: (0 | 1 | null)[]; sent: boolean; right: number | null } | null;
}
export type WgMine =
  | { kind: "doors"; pick: number | null; ear: number | null; wind: boolean }
  | { kind: "feet"; up: boolean; force: number; cramp: boolean; caught: boolean }
  | { kind: "mirror"; pick: number | null }
  | { kind: "oncoming"; pick: number | null }
  | { kind: "tunnel"; pulled: boolean }
  | { kind: "glass"; sent: boolean }
  | { kind: "tea"; left: boolean[]; drunk: number; out: boolean; pick: number | null; dead: boolean }
  | { kind: "signals"; got: number[]; inn: boolean; need: number }
  | { kind: "still"; at: number; caught: boolean; home: boolean }
  | { kind: "candle"; on: boolean; out: boolean }
  | { kind: "case"; pick: number | null }
  | { kind: "push"; gap: number }
  | { kind: "board"; solved: boolean; misses: number }
  | { kind: "faces"; n: number; mark: "ok" | "bad" | null; score: number };

export type WgAction =
  | { t: "answer"; i: number }
  | { t: "bet"; id: string }
  | { t: "trap"; i: number }
  | { t: "knock" }
  /** Двері: послухати / обрати; дзеркало, рахунок, чай: обране число; чай −1 — досить */
  | { t: "ear"; i: number }
  | { t: "pick"; i: number }
  | { t: "legs"; up: boolean }
  | { t: "pull" }
  | { t: "draw"; strokes: WgStroke[]; draft?: boolean }
  | { t: "lamp"; i: number }
  /** Коридор: іду чи стою; свічка: палець на гноті чи ні */
  | { t: "go"; on: boolean }
  | { t: "touch"; on: boolean }
  | { t: "push"; side: 0 | 1 }
  /** Табло: номери літер за порядком */
  | { t: "spell"; order: number[] }
  | { t: "shut"; i: number }
  | { t: "side"; n: number; side: 0 | 1 };
