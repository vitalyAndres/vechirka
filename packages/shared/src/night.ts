/**
 * «До перших півнів»: одна ніч у хаті відьми Гапки.
 * Щогодини компанія голосує, у які двері зайти; за дверима — загадка, випробування або щось гірше.
 * У кожного свічка на три вогники: схибив — вогник гасне, згасли всі — стаєш духом. Духи грають далі
 * й можуть повернутися. Під ранок треба перейти темне подвір'я, де блукає Мара.
 */

export type NightPhase =
  | "intro"
  /** Троє дверей: куди заходимо */
  | "doors"
  /** Двері відчинились: що за кімната, які правила, яка прикмета */
  | "enter"
  | "question"
  | "reveal"
  | "trial"
  /** Чиї вогники гаснуть */
  | "verdict"
  | "yardIntro"
  /** Подвір'я: усі потай планують кроки */
  | "plan"
  | "move"
  | "final";

export type NightQuizKind = "riddle" | "dark" | "stranger";
export type NightTrialKind =
  | "candle"
  | "chest"
  | "mirror"
  | "fortune"
  | "court"
  | "cats"
  | "spin"
  | "broom"
  | "backwards"
  | "paths"
  | "spiders"
  | "keys"
  | "hide"
  | "hush"
  | "double";
export type NightRoomKind = NightQuizKind | NightTrialKind;

/** Родина дверей: щогодини пропонуються по одній з кожної */
export type NightDoorFamily = "mind" | "skill" | "fate";

export interface NightRoomInfo {
  /** Де це в хаті */
  place: string;
  title: string;
  rule: string;
  /** Що чути крізь двері (назви кімнати не видно) */
  sound: string;
  family: NightDoorFamily;
}

export const NIGHT_ROOMS: Record<NightRoomKind, NightRoomInfo> = {
  riddle: { place: "Світлиця", title: "Допит при свічці", rule: "Три питання від Гапки. Щоб свічка вціліла, вгадайте хоча б два.", sound: "Хтось стиха ставить питання. Відповідей не чути.", family: "mind" },
  dark: { place: "Сіни", title: "Питання в темряві", rule: "Світло згасло, лишився один ліхтар. Прочитайте варіанти на ТВ, поки промінь на них: на телефоні лише знаки. Двічі. Вгадайте хоч раз.", sound: "Клацає ліхтар. Вмикається. Гасне.", family: "mind" },
  stranger: { place: "Комора", title: "Чуже серед своїх", rule: "Чотири слова, і одне сюди не належить. Знайдіть чуже. Три кола, щонайменше два влучання.", sound: "Хтось перебирає речі й одну відкладає.", family: "mind" },
  fortune: { place: "Куток ворожки", title: "Ворожіння", rule: "Назвіть число якомога точніше. Хто найдалі від правди, у того гасне вогник.", sound: "Щось котиться по столу й не зупиняється.", family: "mind" },
  backwards: { place: "Старе ліжко", title: "Слово навпаки", rule: "Напишіть слово з екрана задом наперед. Помилка гасить вогник.", sound: "Голос говорить задом наперед.", family: "mind" },
  mirror: { place: "Дзеркало в рушнику", title: "Дзеркало", rule: "Дзеркало покаже п'ять символів. Повторіть їх на телефоні в тому ж порядку.", sound: "Скло тихо дзвенить, хоч його не чіпають.", family: "skill" },
  cats: { place: "Хлів", title: "Очі в темряві", rule: "На мить спалахне світло. Порахуйте чорних котів. Хто помилиться найбільше, втратить вогник.", sound: "Муркіт. Забагато муркоту.", family: "skill" },
  spiders: { place: "Горище", title: "Павутина", rule: "Запам'ятайте, де сидять чотири павуки, і позначте ці клітинки.", sound: "Шурхіт. Восьминогий.", family: "skill" },
  keys: { place: "Замкнені двері", title: "Відьмині ключі", rule: "На екрані спалахують ключі. Тисніть такий самий на телефоні. Найповільнішим не пощастить.", sound: "Брязкіт в'язки ключів.", family: "skill" },
  broom: { place: "Дах", title: "Мітла", rule: "Мітла літає над хатою. Тисніть «Скинути», коли вона рівно над димарем.", sound: "Щось шугає над стріхою. Туди й назад.", family: "skill" },
  spin: { place: "Прядка", title: "Прядка", rule: "Вона просить крутити. Тисніть якомога частіше. Хто напряде найменше, втратить вогник.", sound: "Рипить колесо. Саме.", family: "skill" },
  candle: { place: "Темна кімната", title: "Сім секунд", rule: "Світло згасне. Рахуйте подумки й тисніть рівно через 7 секунд. Хто найдалі від сімки, втратить вогник.", sound: "Хтось рахує: один, два, три…", family: "skill" },
  hush: { place: "Довгий коридор", title: "Завмри", rule: "Тримайте кнопку, щоб іти. Скрипнуло — відпускайте: коли воно розплющить очі, рухатися не можна. Дійдіть до дверей.", sound: "Глибокий подих. І не твій.", family: "skill" },
  hide: { place: "Уся хата", title: "Сховайся", rule: "Воно йде шукати. Оберіть схованку. Кожному відомо щось своє: порадьтеся вголос. Але де тісно, там галасливо.", sound: "Кроки. Зупинились. Просто за дверима.", family: "fate" },
  double: { place: "Стіл на всіх", title: "Двійник", rule: "Усі отримали те саме слово. Усі, крім одного. Напишіть асоціацію і знайдіть двійника. Можливо, двійник — це ти.", sound: "Усі сміються. Один сміх зайвий.", family: "fate" },
  court: { place: "Місце біля печі", title: "Котячий суд", rule: "Кіт Гапки голодний. Голосуйте, кого йому віддати. Він погодиться з більшістю.", sound: "Хтось облизується.", family: "fate" },
  chest: { place: "Скриня з приданим", title: "Скриня", rule: "Оберіть скриню, яку не обере більше ніхто. Гапка теж обирає.", sound: "Кришка повільно піднімається.", family: "fate" },
  paths: { place: "За городом", title: "Три стежки", rule: "Оберіть стежку. Чорний кіт перебіжить найлюднішу. Гапка теж іде.", sound: "Шелестить трава, а вітру немає.", family: "fate" },
};

export const NIGHT_QUIZ: Record<NightQuizKind, { rounds: number; need: number }> = {
  riddle: { rounds: 3, need: 2 },
  dark: { rounds: 2, need: 1 },
  stranger: { rounds: 3, need: 2 },
};
export const isNightQuiz = (k: NightRoomKind): k is NightQuizKind => k in NIGHT_QUIZ;

/** Прикмета години: змінює ціну помилки або удачі */
export type NightOmen = "owl" | "cat" | "eye";
export const NIGHT_OMENS: Record<NightOmen, { title: string; text: string }> = {
  owl: { title: "Сова кричить", text: "Цієї години всі бали подвоєно." },
  cat: { title: "Кіт перебіг дорогу", text: "Цієї години помилка гасить одразу два вогники." },
  eye: { title: "Хтось дивиться", text: "На одного з вас. Встоїть — потрійні бали, схибить — мінус два вогники." },
};

/** Символи «Дзеркала» */
export const NIGHT_MIRROR_SYMBOLS = ["🐈‍⬛", "🕯️", "🌙", "🦉", "🍄", "🔮"] as const;
/** Клітинок у «Павутині» */
export const NIGHT_SPIDER_GRID = 4;
/** Ключів у «Відьминих ключах» */
export const NIGHT_KEYS = 6;
export const NIGHT_KEY_EMOJI = ["🗝️", "🔑", "🪝", "🦴", "🪶", "🌿"] as const;
export const NIGHT_PATHS = ["Ліва", "Середня", "Права"] as const;
/** Ціль «Семи секунд», с */
export const NIGHT_CANDLE_TARGET = 7;
/** Схованки: у малій компанії остання закрита */
export const NIGHT_HIDEOUTS = ["Піч", "Скриня", "Під ліжком", "За фіранкою", "Горище", "Погріб"] as const;

/** Вогників на свічці; скільки «іскор» треба духові, щоб повернутися */
export const NIGHT_FLAMES = 3;
export const NIGHT_SPARKS = 2;

export const NIGHT_POINTS = {
  /** Правильна відповідь живого / духа */
  answer: 100,
  ghostAnswer: 50,
  /** Кімнату пройдено */
  pass: 200,
  ghostPass: 100,
  /** Налякана духом жертва помилилась */
  haunt: 100,
  /** Подвір'я: хто яким вийшов за ворота */
  gate: [1500, 1200, 1000, 800, 700, 600, 500, 400],
  /** Живі, але до ворот не дійшли */
  outside: 200,
  /** Свічка, підібрана на подвір'ї */
  lantern: 150,
  /** Дух забрав чуже життя */
  swap: 300,
};

/** «Бу!»: на скільки дух закриває живому варіанти, мс */
export const NIGHT_HAUNT_MS = 3500;

export interface NightQuestionView {
  number: number;
  total: number;
  category: string;
  text: string;
  options: string[];
  /** Відомо лише в reveal */
  correct: number | null;
}

/** «Завмри»: очі заплющені; скрипнуло (зараз, мабуть, розплющить); дивиться */
export type NightEyes = "shut" | "creak" | "open";

export interface NightTrialPublic {
  kind: NightTrialKind;
  /** Коли відкривається введення (час сервера): до того — показ на ТВ */
  inputAt: number;
  endsAt: number;
  /** Багатоетапні сцени: «Двійник» — write, vote; «Сховайся» — hide, search */
  stage?: "write" | "vote" | "hide" | "search";
  /** «Дзеркало»: послідовність (лише під час показу) */
  seq?: string[];
  /** «Очі в темряві»: поле (лише під час показу) */
  scene?: string[];
  /** «Павутина»: клітинки з павуками (лише під час показу) */
  spiders?: number[];
  /** «Слово навпаки» */
  word?: string;
  /** «Ворожіння» */
  question?: { text: string; unit: string };
  /** «Мітла»: період польоту (мс), положення димаря 0…1, старт руху (час сервера) */
  broom?: { period: number; chimney: number; startAt: number };
  /** «Відьмині ключі»: коли спалахує кожен ключ (час сервера) і який */
  keys?: { at: number[]; lit: number[]; window: number };
  /** «Прядка»: скільки напряли (наживо) */
  counts?: Record<string, number>;
  /** «Скриня»: числа 1…max */
  max?: number;
  /** «Завмри»: очі, хто скільки пройшов (0…1) і кого спіймано щойно */
  hush?: { eyes: NightEyes; at: Record<string, number>; caught: string[]; walking: string[] };
  /** «Сховайся»: скільки схованок; під час пошуку — куди воно йде, коли відчиняє й кого там знайшло */
  hide?: { places: number; checks: { place: number; at: number; found: string[] }[] };
  /** «Двійник»: асоціації (з голосування); підсумок — хто двійник і які були слова */
  double?: { entries: { id: string; text: string }[]; who?: string; words?: [string, string] };
}

/** Підсумок кімнати */
export interface NightVerdict {
  /** Хто впорався */
  passed: string[];
  /** Скільки вогників у кого згасло */
  burned: Record<string, number>;
  /** Кого вберіг часник */
  saved: string[];
  /** Хто щойно став духом / повернувся до живих */
  died: string[];
  revived: string[];
  /** Кого Гапка помилувала, щоб хтось лишився живим */
  pardoned: string | null;
  /** Кому дістався часник */
  garlic: string | null;
  /** Що показав кожен; пояснення */
  results: Record<string, string>;
  note?: string;
}

/** Двері: видно лише звук; після голосування відчиняється одна */
export interface NightDoor {
  sound: string;
}

// ---------- Подвір'я ----------

export const NIGHT_YARD_W = 15;
export const NIGHT_YARD_H = 7;
export const NIGHT_YARD_TURNS = 9;
/** Кроків за хід: живі / духи (зате крізь стіни) */
export const NIGHT_STEPS = 3;
export const NIGHT_GHOST_STEPS = 2;

/** . — трава, решта — перешкоди: дерево, могила, стіг, тин */
export type NightCell = "." | "t" | "g" | "h" | "f";
export type NightDir = "u" | "d" | "l" | "r";
export const NIGHT_DIRS: Record<NightDir, [number, number]> = { u: [0, -1], d: [0, 1], l: [-1, 0], r: [1, 0] };
export type NightPos = [number, number];

export type NightYardEvent =
  | { t: "gate"; id: string }
  | { t: "lantern"; id: string }
  | { t: "swap"; ghost: string; id: string }
  | { t: "hit"; id: string; dead: boolean }
  | { t: "garlic"; id: string };

export interface NightYardFrame {
  pos: Record<string, NightPos>;
  mara: NightPos;
  flames: Record<string, number>;
  events: NightYardEvent[];
}

export interface NightYardPublic {
  /** Рядки карти, y → x */
  cells: string[];
  gate: NightPos;
  turn: number;
  turns: number;
  pos: Record<string, NightPos>;
  mara: NightPos;
  lanterns: NightPos[];
  /** Хто вже за ворітьми — у порядку виходу */
  out: string[];
  /** Блискавка: на цьому ході видно все подвір'я */
  flash: boolean;
  /** move: покрокова хода; нульовий кадр — де всі стояли */
  frames: NightYardFrame[];
  /** Коли почалась хода (час сервера) і скільки триває крок */
  moveAt: number;
  stepMs: number;
}

export interface NightAward {
  id: string;
  emoji: string;
  title: string;
  playerId: string;
  text: string;
}

export interface NightPublic {
  phase: NightPhase;
  timer: { endsAt: number; duration: number } | null;
  serverNow: number;
  /** Година ночі: 1…hours */
  hour: number;
  hours: number;
  /** Вогники на свічках; 0 — дух */
  flames: Record<string, number>;
  /** Іскри духів */
  sparks: Record<string, number>;
  /** У кого є часник */
  garlic: string[];
  doors: NightDoor[];
  /** Хто за які двері (doors) */
  votes: Record<string, number>;
  /** Котрі двері відчинились */
  opened: number | null;
  room: NightRoomKind | null;
  omen: NightOmen | null;
  /** «Хтось дивиться» — на кого */
  marked: string | null;
  question: NightQuestionView | null;
  /** Правильних відповідей у цій кімнаті */
  hits: Record<string, number>;
  /** Хто вже відповів / зробив хід */
  done: string[];
  picks: Record<string, number>;
  gained: Record<string, number>;
  /** Хто кого лякав на цьому питанні: [дух, жертва] */
  haunts: [string, string][];
  trial: NightTrialPublic | null;
  verdict: NightVerdict | null;
  yard: NightYardPublic | null;
  awards: NightAward[];
}

export interface NightTrialPrivate {
  kind: NightTrialKind;
  /** player — грає; ghost — дух зі своїм завданням («Сховайся»: веде те, що шукає); watch — дивиться */
  role: "player" | "ghost" | "watch";
  submitted: boolean;
  options?: string[];
  max?: number;
  question?: { text: string; unit: string };
  /** «Двійник»: твоє слово */
  word?: string;
  /** «Сховайся»: що тобі відомо */
  hint?: { place: number; safe: boolean };
  /** «Завмри»: уже біля дверей */
  arrived?: boolean;
}

export interface NightPrivate {
  answer: number | null;
  vote: number | null;
  /** Шепіт: рядок лише для цього гравця */
  whisper: string | null;
  trial: NightTrialPrivate | null;
  plan: NightDir[];
  /** Як близько Мара (кроків); null — далеко або не стосується */
  near: number | null;
  /** Дух: кого ще можна налякати (null — не дух або вже лякав) */
  canHaunt: string[] | null;
  /** Живий: дух закрив варіанти до цього часу (сервера) */
  haunted: { by: string; until: number } | null;
}

export type NightAction =
  | { type: "door"; index: number }
  | { type: "answer"; index: number }
  | { type: "haunt"; target: string }
  | { type: "trial"; value: unknown }
  | { type: "plan"; steps: NightDir[]; done?: boolean };

/** «Мітла»: положення мітли 0…1 у момент t (час сервера) */
export const nightBroomX = (b: { period: number; startAt: number }, t: number) => 0.5 + 0.42 * Math.sin((2 * Math.PI * (t - b.startAt)) / b.period);

/** Скільки годин на годиннику: перша година гри — 22:00 */
export const nightClock = (hour: number) => `${String((21 + hour) % 24).padStart(2, "0")}:00`;

/** Чи можна стати на клітинку (духам стіни не заважають) */
export function nightFree(cells: string[], x: number, y: number, ghost = false) {
  return y >= 0 && y < cells.length && x >= 0 && x < cells[0].length && (ghost || cells[y][x] === ".");
}

/** Де опиниться гравець за планом (у стіну — стоїть на місці) */
export function nightWalk(cells: string[], from: NightPos, steps: readonly NightDir[], ghost = false): NightPos[] {
  const path: NightPos[] = [from];
  for (const s of steps) {
    const [x, y] = path[path.length - 1];
    const [dx, dy] = NIGHT_DIRS[s];
    path.push(nightFree(cells, x + dx, y + dy, ghost) ? [x + dx, y + dy] : [x, y]);
  }
  return path;
}

/** Відстані від клітинки (обхід завширшки); -1 — не дістатися */
export function nightDistances(cells: string[], from: NightPos): number[][] {
  const d = cells.map((r) => [...r].map(() => -1));
  d[from[1]][from[0]] = 0;
  const q: NightPos[] = [from];
  for (let i = 0; i < q.length; i++) {
    const [x, y] = q[i];
    for (const [dx, dy] of Object.values(NIGHT_DIRS)) {
      if (!nightFree(cells, x + dx, y + dy) || d[y + dy][x + dx] >= 0) continue;
      d[y + dy][x + dx] = d[y][x] + 1;
      q.push([x + dx, y + dy]);
    }
  }
  return d;
}
