/**
 * «Збудуй міст / вежу з мотлоху»: на ТВ — фізичний полігон, гравці одночасно додають з телефонів
 * балки, пружини, ящики, шини й вентилятори. Потім запускаємо фізику: міст має провезти візок з А в Б,
 * вежа — утримати сейф над лінією 10 секунд.
 * Координати світу — метри, вісь y дивиться вгору.
 */

export type JkPhase = "intro" | "level" | "build" | "sim" | "result" | "over" | "final";
export type JkKind = "beam" | "spring" | "crate" | "tyre" | "fan" | "balloon";
export type JkPt = [number, number];

export const JUNK = {
  w: 40,
  h: 22.5,
  /** Радіус прилипання кінця балки чи пружини до болта або іншого кінця, м */
  snap: 0.75,
  beamMin: 1,
  beamMax: 6,
  beamThick: 0.3,
  crate: 1,
  tyreR: 0.6,
  /** Вентилятор: дальність і половина кута струменя */
  fanRange: 7,
  fanHalf: 0.5,
  /** Кулька з гелієм: підіймальна сила, Н (балка в 6 м важить близько 400) */
  balloonLift: 520,
  /** «Скотч»: у скільки разів міцніший обмотаний вузол */
  tape: 2.2,
  /** Скільки секунд утримувати сейф */
  hold: 10,
  /** Межа часу фізики для мосту, с */
  bridgeLimit: 20,
};

export const JK_KINDS: Record<JkKind, { emoji: string; title: string; hint: string }> = {
  beam: { emoji: "🪵", title: "Балка", hint: "Проведи пальцем від одного кінця до іншого. Кінці прилипають до болтів і до кінців інших балок." },
  spring: { emoji: "🌀", title: "Пружина", hint: "Проведи між двома болтами або кінцями балок — обидва кінці мають прилипнути." },
  crate: { emoji: "📦", title: "Ящик з цеглою", hint: "Важкий. Торкнись, куди поставити; можна повернути." },
  tyre: { emoji: "🛞", title: "Стара шина", hint: "Котиться й пружинить. Торкнись, куди покласти." },
  fan: { emoji: "🌬️", title: "Вентилятор", hint: "Висить у повітрі й дме у вибраний бік: штовхає все, що поруч." },
  balloon: { emoji: "🎈", title: "Кулька з гелієм", hint: "Тягне вгору. Торкнись кінця балки, щоб прив'язати: одна кулька тримає приблизно одну довгу балку." },
};

export const JK_COLORS = ["#ff4d4f", "#2f80ff", "#52c41a", "#ffc53d", "#9254de", "#ff9c3a", "#13c2c2", "#f759ab"];

/** Складність раунду: у грі три раунди — по одному рівню з кожної */
export type JkTier = "easy" | "medium" | "hard";
/** Тип завдання */
export type JkTask = "bridge" | "tower" | "shelter" | "deliver";

export const JK_TIERS: { id: JkTier; title: string; emoji: string }[] = [
  { id: "easy", title: "Простий", emoji: "🟢" },
  { id: "medium", title: "Середній", emoji: "🟡" },
  { id: "hard", title: "Складний", emoji: "🔴" },
];

export const JK_TASKS: Record<JkTask, { emoji: string; title: string }> = {
  bridge: { emoji: "🌉", title: "Міст" },
  tower: { emoji: "🗼", title: "Вежа" },
  shelter: { emoji: "⛱️", title: "Укриття" },
  deliver: { emoji: "🏀", title: "Доставка м'яча" },
};

export interface JkLevel {
  id: string;
  tier: JkTier;
  kind: JkTask;
  /** Емодзі рівня (за замовчуванням — емодзі типу завдання) */
  icon?: string;
  title: string;
  hint: string;
  /** Земля: опуклі многокутники */
  ground: JkPt[][];
  /** Вода внизу (лише малюнок) */
  water: number | null;
  bolts: JkPt[];
  /** Зона будівництва, вона ж вигляд на телефоні: x0, y0, x1, y1 */
  view: [number, number, number, number];
  /** Міст: старт візка; доставка: де лежить м'яч */
  start?: JkPt;
  /** Міст: фініш (x) */
  goalX?: number;
  /** Міст: висота дороги на фініші (якщо інша, ніж на старті) */
  endY?: number;
  /** Вежа: x, над яким падає сейф, і лінія висоти */
  dropX?: number;
  goalY?: number;
  /** Вежа: з якої висоти над конструкцією падає сейф, м (за замовчуванням 1,6) */
  dropH?: number;
  /** Укриття: де стоїть кошик з яйцями (центр низу) */
  target?: JkPt;
  /** Укриття: каменепад — скільки каменів і в якій смузі x вони падають */
  rocks?: { count: number; x0: number; x1: number; r: number };
  /** Доставка: кошик (лунка) — x0, x1 і верх, нижче якого м'яч має опинитися */
  basket?: [number, number, number];
  /** Доставка: з якою швидкістю штовхнули м'яч, м/с */
  push?: number;
  /** Маса вантажу: множник */
  load: number;
  /** Землетрус: амплітуда, м */
  quake: number;
  /** Вітер: прискорення вбік, м/с² (плюс — вправо), поривами */
  wind?: number;
  /** Додаткові деталі кожному на цьому рівні */
  extra?: number;
}

const rect = (x0: number, y0: number, x1: number, y1: number): JkPt[] => [
  [x0, y0],
  [x1, y0],
  [x1, y1],
  [x0, y1],
];
const FLAT = [rect(-3, 0, 43, 2)];

export const JK_LEVELS: JkLevel[] = [
  // ---------- Прості ----------
  {
    id: "gap",
    tier: "easy",
    kind: "bridge",
    title: "Перша переправа",
    hint: "Перекиньте міст через ущелину — візок поїде з лівого краю на правий.",
    ground: [rect(0, 0, 14, 8), rect(22, 0, 40, 8), rect(14, 0, 22, 1)],
    water: 2,
    bolts: [
      [14, 8],
      [14, 5],
      [22, 8],
      [22, 5],
    ],
    view: [10, 2.5, 26, 14.5],
    start: [6, 8],
    goalX: 27,
    load: 1,
    quake: 0,
  },
  {
    id: "creek",
    tier: "easy",
    kind: "bridge",
    title: "Струмок",
    hint: "Вузенький струмок, але візок не плаває. Кілька балок — і можна їхати.",
    ground: [rect(0, 0, 15, 7), rect(21, 0, 40, 7), rect(15, 0, 21, 1)],
    water: 2,
    bolts: [
      [15, 7],
      [15, 4.5],
      [21, 7],
      [21, 4.5],
    ],
    view: [11, 2, 25, 12.5],
    start: [7, 7],
    goalX: 26,
    load: 1,
    quake: 0,
  },
  {
    id: "step",
    tier: "easy",
    kind: "bridge",
    icon: "🛝",
    title: "Сходинка вниз",
    hint: "Правий берег нижчий на два метри: міст піде трохи під гору вниз. Головне — щоб візок не зірвався.",
    ground: [rect(0, 0, 14, 9), rect(21, 0, 40, 7), rect(14, 0, 21, 1)],
    water: 2,
    bolts: [
      [14, 9],
      [14, 6],
      [21, 7],
      [21, 4.5],
    ],
    view: [10, 2.5, 25, 13.75],
    start: [6, 9],
    goalX: 26,
    endY: 7,
    load: 1,
    quake: 0,
  },
  {
    id: "safe",
    tier: "easy",
    kind: "tower",
    title: "Вежа для сейфа",
    hint: "Збудуйте вежу під стрілкою: на неї впаде сейф, і він має 10 секунд протриматися вище лінії.",
    ground: FLAT,
    water: null,
    bolts: [
      [16, 2],
      [18, 2],
      [20, 2],
      [22, 2],
      [24, 2],
    ],
    view: [12, 1, 28, 13],
    dropX: 20,
    goalY: 6,
    load: 1,
    quake: 0,
  },
  {
    id: "stump",
    tier: "easy",
    kind: "tower",
    icon: "🪵",
    title: "Пеньок",
    hint: "Земля нерівна: зліва від стрілки пеньок. Спирайтеся на нього, але сейф упаде трохи правіше.",
    ground: [rect(-3, 0, 43, 2), rect(17, 2, 20, 3.5)],
    water: null,
    bolts: [
      [17, 3.5],
      [20, 3.5],
      [22, 2],
      [24, 2],
    ],
    view: [12, 1, 28, 13],
    dropX: 21,
    goalY: 6.5,
    load: 1,
    quake: 0,
  },
  {
    id: "rocks",
    tier: "easy",
    kind: "shelter",
    title: "Каменепад",
    hint: "Зі скелі летить каміння, а внизу — кошик з яйцями. Збудуйте над ним дах: жоден камінь не має влучити!",
    ground: FLAT,
    water: null,
    bolts: [
      [17, 2],
      [18, 2],
      [22, 2],
      [23, 2],
    ],
    view: [12, 1, 28, 13],
    target: [20, 2],
    rocks: { count: 6, x0: 18.6, x1: 21.4, r: 0.4 },
    load: 1,
    quake: 0,
  },
  {
    id: "hole",
    tier: "easy",
    kind: "deliver",
    icon: "⛳",
    title: "Лунка",
    hint: "М'яч покотиться з лівої кручі. Прокладіть йому доріжку через яр — він має впасти в лунку на правому березі.",
    ground: [rect(0, 0, 13, 8), rect(13, 0, 19, 1), rect(19, 0, 24, 6), rect(24, 0, 27.5, 4.5), rect(27.5, 0, 40, 7.5)],
    water: 2,
    bolts: [
      [13, 8],
      [13, 5.5],
      [19, 6],
      [19, 4],
    ],
    view: [10, 2, 25, 13.25],
    start: [7, 8.5],
    push: 3,
    basket: [24, 27.5, 6],
    load: 1,
    quake: 0,
  },

  // ---------- Середні ----------
  {
    id: "canyon",
    tier: "medium",
    kind: "bridge",
    title: "Широкий каньйон",
    hint: "Ущелина вдвічі ширша, а візок важчий. Посередині є скеля з болтами — спирайтеся на неї.",
    ground: [rect(0, 0, 12, 9), rect(26, 0, 40, 9), rect(17.5, 0, 20.5, 3.5), rect(12, 0, 26, 1)],
    water: 2,
    bolts: [
      [12, 9],
      [12, 6],
      [26, 9],
      [26, 6],
      [18, 3.5],
      [20, 3.5],
    ],
    view: [8, 1.5, 30, 18],
    start: [5, 9],
    goalX: 31,
    load: 1.6,
    quake: 0,
  },
  {
    id: "climb",
    tier: "medium",
    kind: "bridge",
    icon: "⛰️",
    title: "Підйом на кручу",
    hint: "Правий берег на три метри вищий: міст має бути ще й пандусом. Візок важчий за перший.",
    ground: [rect(0, 0, 13, 7), rect(25, 0, 40, 10), rect(13, 0, 25, 1)],
    water: 2,
    bolts: [
      [13, 7],
      [13, 4],
      [25, 10],
      [25, 6.5],
    ],
    view: [9, 1.5, 29, 16],
    start: [5, 7],
    goalX: 30,
    endY: 10,
    load: 1.25,
    quake: 0,
  },
  {
    id: "twin",
    tier: "medium",
    kind: "bridge",
    icon: "🌁",
    title: "Два прольоти",
    hint: "Дві ущелини і стовп посередині. Мостів треба два — і обидва мають витримати візок.",
    ground: [rect(0, 0, 10, 8), rect(30, 0, 40, 8), rect(18, 0, 22, 8), rect(10, 0, 30, 1)],
    water: 2,
    bolts: [
      [10, 8],
      [10, 5],
      [18, 8],
      [18, 5],
      [22, 8],
      [22, 5],
      [30, 8],
      [30, 5],
    ],
    view: [7, 2, 33, 21.5],
    start: [4, 8],
    goalX: 32,
    load: 1.1,
    quake: 0,
    extra: 1,
  },
  {
    id: "quake",
    tier: "medium",
    kind: "tower",
    icon: "🫨",
    title: "Землетрус",
    hint: "Вежа має бути вищою, а земля трястиметься. Тримайте сейф 10 секунд!",
    ground: FLAT,
    water: null,
    bolts: [
      [15, 2],
      [17, 2],
      [19, 2],
      [21, 2],
      [23, 2],
      [25, 2],
    ],
    view: [11, 1, 29, 14.5],
    dropX: 20,
    goalY: 8,
    load: 1.3,
    quake: 0.3,
  },
  {
    id: "balcony",
    tier: "medium",
    kind: "tower",
    icon: "🏰",
    title: "Балкон",
    hint: "Сейф падає не на землю, а над прірвою біля скелі. Зробіть балкон, що стирчить зі скелі, — і сейф має втриматися вище лінії.",
    ground: [rect(0, 0, 15, 12), rect(15, 0, 40, 1)],
    water: 2,
    bolts: [
      [13, 12],
      [15, 12],
      [15, 9.5],
      [15, 7],
    ],
    view: [10, 4, 26, 16],
    dropX: 18,
    goalY: 11,
    load: 0.6,
    quake: 0,
  },
  {
    id: "hail",
    tier: "medium",
    kind: "shelter",
    icon: "🪨",
    title: "Кам'яний дощ",
    hint: "Каміння більше і падає ширше, а кошик стоїть на горбику. Дах має бути широким і міцним.",
    ground: [rect(-3, 0, 43, 2), rect(18.5, 2, 21.5, 3)],
    water: null,
    bolts: [
      [16, 2],
      [18.5, 3],
      [21.5, 3],
      [24, 2],
    ],
    view: [11, 1, 29, 14.5],
    target: [20, 3],
    rocks: { count: 10, x0: 17.6, x1: 22.4, r: 0.45 },
    load: 1,
    quake: 0,
  },
  {
    id: "hoop",
    tier: "medium",
    kind: "deliver",
    title: "Баскетбол",
    hint: "М'яч скотиться з високої скелі. Збудуйте жолоб, щоб він закотився в кошик на стовпі посеред ущелини.",
    ground: [rect(0, 0, 12, 10), rect(12, 0, 40, 1), rect(19, 0, 22, 6), rect(19, 6, 19.4, 7.2), rect(21.6, 6, 22, 9.5)],
    water: null,
    bolts: [
      [12, 10],
      [12, 7],
      [12, 4],
      [19, 4],
    ],
    view: [10, 0.5, 26, 12.5],
    start: [6, 10.5],
    push: 2.5,
    basket: [19.4, 21.6, 7.4],
    load: 1,
    quake: 0,
  },

  // ---------- Складні ----------
  {
    id: "abyss",
    tier: "hard",
    kind: "bridge",
    icon: "🕳️",
    title: "Прірва",
    hint: "Найширша ущелина без жодної скелі посередині, візок важкий, а вітер дме назустріч. Болти — лише на схилах.",
    ground: [rect(0, 0, 11, 9), rect(29, 0, 40, 9), rect(11, 0, 29, 1)],
    water: 2,
    bolts: [
      [11, 9],
      [11, 6],
      [11, 3],
      [29, 9],
      [29, 6],
      [29, 3],
    ],
    view: [7, 1.5, 33, 19],
    start: [4, 9],
    goalX: 33,
    load: 1.6,
    quake: 0,
    wind: -1.5,
    extra: 1,
  },
  {
    id: "shaky",
    tier: "hard",
    kind: "bridge",
    icon: "🫨",
    title: "Хиткий берег",
    hint: "Широка ущелина, важкий візок, а береги ходять ходором від землетрусу. Міст має гнутися, а не ламатися.",
    ground: [rect(0, 0, 13, 9), rect(25, 0, 40, 9), rect(13, 0, 25, 1)],
    water: 2,
    bolts: [
      [13, 9],
      [13, 6],
      [13, 3],
      [25, 9],
      [25, 6],
      [25, 3],
    ],
    view: [9, 1.5, 29, 16.5],
    start: [5, 9],
    goalX: 30,
    load: 1.15,
    quake: 0.18,
    extra: 1,
  },
  {
    id: "gusty",
    tier: "hard",
    kind: "tower",
    icon: "🌬️",
    title: "Вітряна вежа",
    hint: "Вища вежа, лише три болти, а збоку дме поривчастий вітер. Сейф має не злетіти з верхівки!",
    ground: FLAT,
    water: null,
    bolts: [
      [17, 2],
      [20, 2],
      [23, 2],
    ],
    view: [11, 1, 29, 15],
    dropX: 20,
    goalY: 9,
    load: 1.2,
    quake: 0,
    wind: 4,
    extra: 1,
  },
  {
    id: "storm",
    tier: "hard",
    kind: "tower",
    icon: "⛈️",
    title: "Буря",
    hint: "Найвища вежа, земля трясеться і дме вітер. Тримайте важкий сейф 10 секунд!",
    ground: FLAT,
    water: null,
    bolts: [
      [16, 2],
      [18.5, 2],
      [21.5, 2],
      [24, 2],
    ],
    view: [10, 1, 30, 16],
    dropX: 20,
    goalY: 9.5,
    load: 1.3,
    quake: 0.3,
    wind: -3,
    extra: 1,
  },
  {
    id: "cornice",
    tier: "hard",
    kind: "tower",
    icon: "🏰",
    title: "Карниз під вітром",
    hint: "Балкон над прірвою ще далі від скелі, а вітер дме від скелі геть. Без косих підпор не обійтися.",
    ground: [rect(0, 0, 14, 10), rect(14, 0, 40, 1)],
    water: 2,
    bolts: [
      [12, 10],
      [14, 10],
      [14, 7],
      [14, 4],
    ],
    view: [9, 2, 27, 15.5],
    dropX: 17.5,
    goalY: 9.5,
    dropH: 0.8,
    load: 0.7,
    quake: 0,
    wind: 2.5,
    extra: 1,
  },
  {
    id: "meteor",
    tier: "hard",
    kind: "shelter",
    icon: "☄️",
    title: "Метеоритний дощ",
    hint: "Каміння велике, падає густо й широко, а земля ще й трясеться. Кошик з яйцями має вціліти!",
    ground: FLAT,
    water: null,
    bolts: [
      [15, 2],
      [17, 2],
      [23, 2],
      [25, 2],
    ],
    view: [11, 1, 29, 14.5],
    target: [20, 2],
    rocks: { count: 14, x0: 16.8, x1: 23.2, r: 0.55 },
    load: 1,
    quake: 0.2,
    extra: 1,
  },
  {
    id: "longshot",
    tier: "hard",
    kind: "deliver",
    icon: "🎯",
    title: "Через прірву",
    hint: "М'яч має перекотитися через широку прірву і впасти в лунку на тому боці. Посередині — скеля з болтами, а вітер дме назустріч.",
    ground: [rect(0, 0, 10, 11), rect(10, 0, 26, 1), rect(17, 0, 19, 4), rect(26, 0, 30, 7), rect(30, 0, 33.5, 5.5), rect(33.5, 0, 40, 8.5)],
    water: 2,
    bolts: [
      [10, 11],
      [10, 8],
      [10, 5],
      [17, 4],
      [19, 4],
      [26, 7],
      [26, 4.5],
    ],
    view: [8, 2, 34, 21.5],
    start: [5, 11.5],
    push: 3,
    basket: [30, 33.5, 7],
    load: 1,
    quake: 0,
    wind: -1.5,
    extra: 1,
  },
];

export function jkLevel(id: string) {
  return JK_LEVELS.find((l) => l.id === id);
}

export function jkIcon(level: Pick<JkLevel, "kind" | "icon">) {
  return level.icon ?? JK_TASKS[level.kind].emoji;
}

/** Рівні на гру: по одному з кожної складності, випадково, і бажано різних типів */
export function jkPickLevels(random: () => number): JkLevel[] {
  const out: JkLevel[] = [];
  for (const tier of JK_TIERS) {
    const all = JK_LEVELS.filter((l) => l.tier === tier.id);
    const fresh = all.filter((l) => !out.some((o) => o.kind === l.kind));
    const pool = fresh.length ? fresh : all;
    out.push(pool[Math.floor(random() * pool.length) % pool.length]);
  }
  return out;
}

/** Куди не можна ставити деталі: кошик з яйцями */
export function jkKeepOut(level: JkLevel): [number, number, number, number] | null {
  if (!level.target) return null;
  const [x, y] = level.target;
  return [x - 0.9, y, x + 0.9, y + 1.1];
}

export interface JkItem {
  id: number;
  owner: string;
  kind: JkKind;
  /** Початок балки / пружини або центр предмета */
  a: JkPt;
  /** Кінець балки / пружини */
  b?: JkPt;
  /** Кут ящика / напрям вентилятора, радіани */
  angle?: number;
}

export interface JkHand {
  left: number;
  total: number;
  ready: boolean;
  /** «Скотч» ще є (під час перевірки) */
  tape: boolean;
}

export interface JkOutcome {
  ok: boolean;
  /** Як далеко доїхав візок / яку частку часу протримався сейф, 0..1 */
  progress: number;
  /** Чия деталь тріснула першою */
  weak: string | null;
  reason: "goal" | "held" | "fell" | "dropped" | "stuck" | "time" | "sheltered" | "hit" | "scored" | "lost";
}

export interface JkAward {
  id: string;
  emoji: string;
  title: string;
  playerId: string;
  text: string;
}

export interface JkPublic {
  phase: JkPhase;
  serverNow: number;
  timer: { endsAt: number; duration: number } | null;
  round: number;
  rounds: number;
  /** Спроба на цьому рівні: після невдачі можна доробити конструкцію ще раз */
  attempt: number;
  attempts: number;
  level: JkLevel;
  items: JkItem[];
  /** Порядок гравців (колір за індексом) */
  order: string[];
  hands: Record<string, JkHand>;
  outcome: JkOutcome | null;
  history: { level: string; ok: boolean; progress: number }[];
  /** Рівні цієї гри (id) по раундах */
  plan: string[];
  awards: JkAward[];
}

export interface JkPrivate {
  hand: JkKind[];
  ready: boolean;
  /** Остання помилка розміщення: id — щоб показати її ще раз */
  error: { id: number; text: string } | null;
  /** «Скотч»: одне рятівне підсилення під час перевірки ще не витрачено */
  tape: boolean;
  color: string;
}

export type JkAction =
  | { t: "place"; kind: JkKind; a: JkPt; b?: JkPt; angle?: number }
  | { t: "undo" }
  | { t: "tape" }
  | { t: "ready"; on: boolean };

/** Кадр фізики: x, y ×100; кут ×100 */
export interface JkFrame {
  t: number;
  /** Номер раунду (щоб не змішувати кадри різних рівнів) */
  r: number;
  /** Для кожного предмета: [x, y, a] або для пружини [x1, y1, x2, y2]; [] — предмет зник */
  o: number[][];
  /** Вантаж: корпус і колеса візка, сейф, м'яч або кошик і камені: [x, y, a] */
  c: number[][];
  /** Зсув землі (землетрус) ×100 */
  q: number;
  /** Вітер зараз, м/с² ×10 (0 — тиша) */
  w?: number;
  /** Міст і доставка: прогрес ×100; вежа: скільки секунд ще тримати ×10 (-1 — сейф ще падає); укриття: скільки каменів ще впаде */
  p: number;
  /** Найбільш навантажений вузол: x, y ×100 і навантаження у відсотках від межі */
  s?: [number, number, number];
  e: [number, number, number][];
}

export const JK_EVENT = { crack: 1, splash: 2, thud: 3, win: 4, smash: 5, tape: 6 } as const;

/** Скільки деталей у руці на рівень: що більше гравців, то менше в кожного */
export function jkHandSize(players: number) {
  return players <= 2 ? 6 : players === 3 ? 5 : players === 4 ? 4 : 3;
}
/** Додаткові деталі на другу спробу */
export const JK_REPAIR_HAND = 2;

export const JK_POINTS = {
  success: 200,
  /** За кожну деталь у вдалій конструкції */
  part: 20,
  /** За кожну невикористану деталь, якщо вийшло */
  spare: 30,
  /** Максимум за частковий успіх */
  partial: 150,
};

// ---------- Геометрія, спільна для сервера й телефона ----------

const dist = (a: JkPt, b: JkPt) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const r2 = (v: number) => Math.round(v * 100) / 100;

/** Точки, до яких прилипають кінці: болти й кінці балок */
export function jkNodes(level: JkLevel, items: JkItem[]): JkPt[] {
  const out: JkPt[] = [...level.bolts];
  for (const it of items) if (it.kind === "beam" && it.b) out.push(it.a, it.b);
  return out;
}

export function jkSnap(nodes: JkPt[], p: JkPt): { p: JkPt; snapped: boolean } {
  let best: JkPt | null = null;
  let bd = JUNK.snap;
  for (const n of nodes) {
    const d = dist(n, p);
    if (d < bd) [bd, best] = [d, n];
  }
  return best ? { p: [best[0], best[1]], snapped: true } : { p: [r2(p[0]), r2(p[1])], snapped: false };
}

function insidePoly(poly: JkPt[], p: JkPt) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i];
    const [xj, yj] = poly[j];
    if (yi > p[1] !== yj > p[1] && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** Глибоко в землі (а не на поверхні): відступ margin усередину */
export function jkInGround(level: JkLevel, p: JkPt, margin = 0.12) {
  return level.ground.some(
    (poly) =>
      insidePoly(poly, p) &&
      insidePoly(poly, [p[0] + margin, p[1]]) &&
      insidePoly(poly, [p[0] - margin, p[1]]) &&
      insidePoly(poly, [p[0], p[1] + margin]) &&
      insidePoly(poly, [p[0], p[1] - margin]),
  );
}

function inKeepOut(level: JkLevel, p: JkPt, pad: number) {
  const z = jkKeepOut(level);
  return !!z && p[0] > z[0] - pad && p[0] < z[2] + pad && p[1] > z[1] - pad && p[1] < z[3] + pad;
}

function inView(level: JkLevel, p: JkPt) {
  const [x0, y0, x1, y1] = level.view;
  return p[0] >= x0 - 0.01 && p[0] <= x1 + 0.01 && p[1] >= y0 - 0.01 && p[1] <= y1 + 0.01;
}

/**
 * Перетворює чернетку гравця на предмет: прилипання, обмеження довжини, перевірки.
 * Повертає готовий предмет (без id і власника) або текст помилки.
 */
export function jkPrepare(
  level: JkLevel,
  items: JkItem[],
  d: { kind: JkKind; a: JkPt; b?: JkPt; angle?: number },
): { item: Omit<JkItem, "id" | "owner">; snaps: [boolean, boolean] } | { error: string } {
  const nodes = jkNodes(level, items);
  if (d.kind === "beam" || d.kind === "spring") {
    if (!d.b) return { error: "Потрібні два кінці" };
    const A = jkSnap(nodes, d.a);
    let B = jkSnap(nodes, d.b);
    let len = dist(A.p, B.p);
    if (len > JUNK.beamMax) {
      // Задовга — обрізаємо до максимуму від першого кінця
      const k = JUNK.beamMax / len;
      B = { p: [r2(A.p[0] + (B.p[0] - A.p[0]) * k), r2(A.p[1] + (B.p[1] - A.p[1]) * k)], snapped: false };
      len = dist(A.p, B.p);
    }
    if (len < JUNK.beamMin) return { error: d.kind === "beam" ? "Закоротка балка" : "Закоротка пружина" };
    if (d.kind === "spring" && !(A.snapped && B.snapped)) return { error: "Обидва кінці пружини мають прилипнути до болта або кінця балки" };
    if (!inView(level, A.p) || !inView(level, B.p)) return { error: "За межами будмайданчика" };
    for (const k of [0.25, 0.5, 0.75]) {
      const p: JkPt = [A.p[0] + (B.p[0] - A.p[0]) * k, A.p[1] + (B.p[1] - A.p[1]) * k];
      if (d.kind === "beam" && jkInGround(level, p, 0.2)) return { error: "Балка заходить у землю" };
    }
    for (let k = 0; k <= 10; k++)
      if (inKeepOut(level, [A.p[0] + (B.p[0] - A.p[0]) * (k / 10), A.p[1] + (B.p[1] - A.p[1]) * (k / 10)], 0.2))
        return { error: "Не чіпайте кошик з яйцями" };
    return { item: { kind: d.kind, a: A.p, b: B.p }, snaps: [A.snapped, B.snapped] };
  }
  if (d.kind === "balloon") {
    const s = jkSnap(items.flatMap((it) => (it.kind === "beam" && it.b ? [it.a, it.b] : [])), d.a);
    if (!s.snapped) return { error: "Прив'яжи кульку до кінця балки" };
    return { item: { kind: d.kind, a: s.p }, snaps: [true, false] };
  }
  const a: JkPt = [r2(d.a[0]), r2(d.a[1])];
  if (!inView(level, a)) return { error: "За межами будмайданчика" };
  const angle = r2(d.angle ?? 0);
  const r = d.kind === "tyre" ? JUNK.tyreR : JUNK.crate / 2;
  const probe: JkPt[] = [a, [a[0] + r * 0.8, a[1]], [a[0] - r * 0.8, a[1]], [a[0], a[1] + r * 0.8], [a[0], a[1] - r * 0.8]];
  if (d.kind !== "fan" && probe.some((p) => jkInGround(level, p, 0.05))) return { error: "Тут земля — постав трохи вище" };
  if (d.kind === "fan" && jkInGround(level, a, 0.05)) return { error: "Вентилятор не можна закопати" };
  if (probe.some((p) => inKeepOut(level, p, d.kind === "fan" ? 0.3 : 0.1))) return { error: "Не чіпайте кошик з яйцями" };
  return { item: { kind: d.kind, a, angle }, snaps: [false, false] };
}
