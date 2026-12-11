/**
 * «Збудуй міст / вежу з мотлоху»: на ТВ — фізичний полігон, гравці одночасно додають з телефонів
 * балки, пружини, ящики, шини й вентилятори. Потім запускаємо фізику: міст має провезти візок з А в Б,
 * вежа — утримати сейф над лінією 10 секунд.
 * Координати світу — метри, вісь y дивиться вгору.
 */

export type JkPhase = "intro" | "level" | "build" | "sim" | "result" | "over" | "final";
export type JkKind = "beam" | "spring" | "crate" | "tyre" | "fan";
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
};

export const JK_COLORS = ["#ff4d4f", "#2f80ff", "#52c41a", "#ffc53d", "#9254de", "#ff9c3a", "#13c2c2", "#f759ab"];

export interface JkLevel {
  id: string;
  kind: "bridge" | "tower";
  title: string;
  hint: string;
  /** Земля: опуклі многокутники */
  ground: JkPt[][];
  /** Вода внизу (лише малюнок) */
  water: number | null;
  bolts: JkPt[];
  /** Зона будівництва, вона ж вигляд на телефоні: x0, y0, x1, y1 */
  view: [number, number, number, number];
  /** Міст: старт візка і фініш (x) */
  start?: JkPt;
  goalX?: number;
  /** Вежа: x, над яким падає сейф, і лінія висоти */
  dropX?: number;
  goalY?: number;
  /** Маса вантажу: множник */
  load: number;
  /** Землетрус: амплітуда, м */
  quake: number;
  /** Вітер: прискорення вбік, м/с² (плюс — вправо), поривами */
  wind?: number;
}

const rect = (x0: number, y0: number, x1: number, y1: number): JkPt[] => [
  [x0, y0],
  [x1, y0],
  [x1, y1],
  [x0, y1],
];

export const JK_LEVELS: JkLevel[] = [
  {
    id: "gap",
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
    id: "safe",
    kind: "tower",
    title: "Вежа для сейфа",
    hint: "Збудуйте вежу під стрілкою: на неї впаде сейф, і він має 10 секунд протриматися вище лінії.",
    ground: [rect(-3, 0, 43, 2)],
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
    id: "canyon",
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
    id: "quake",
    kind: "tower",
    title: "Землетрус",
    hint: "Вежа має бути вищою, а земля трястиметься. Тримайте сейф 10 секунд!",
    ground: [rect(-3, 0, 43, 2)],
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
    id: "climb",
    kind: "bridge",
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
    load: 1.25,
    quake: 0,
  },
  {
    id: "gusty",
    kind: "tower",
    title: "Вітряна вежа",
    hint: "Вища вежа, лише три болти, а збоку дме поривчастий вітер. Сейф має не злетіти з верхівки!",
    ground: [rect(-3, 0, 43, 2)],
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
  },
  {
    id: "abyss",
    kind: "bridge",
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
  },
  {
    id: "storm",
    kind: "tower",
    title: "Буря",
    hint: "Фінал: найвища вежа, земля трясеться і дме вітер. Тримайте важкий сейф 10 секунд!",
    ground: [rect(-3, 0, 43, 2)],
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
  },
];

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
}

export interface JkOutcome {
  ok: boolean;
  /** Як далеко доїхав візок / яку частку часу протримався сейф, 0..1 */
  progress: number;
  /** Чия деталь тріснула першою */
  weak: string | null;
  reason: "goal" | "held" | "fell" | "dropped" | "stuck" | "time";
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
  awards: JkAward[];
}

export interface JkPrivate {
  hand: JkKind[];
  ready: boolean;
  /** Остання помилка розміщення: id — щоб показати її ще раз */
  error: { id: number; text: string } | null;
  color: string;
}

export type JkAction =
  | { t: "place"; kind: JkKind; a: JkPt; b?: JkPt; angle?: number }
  | { t: "undo" }
  | { t: "ready"; on: boolean };

/** Кадр фізики: x, y ×100; кут ×100 */
export interface JkFrame {
  t: number;
  /** Номер раунду (щоб не змішувати кадри різних рівнів) */
  r: number;
  /** Для кожного предмета: [x, y, a] або для пружини [x1, y1, x2, y2]; [] — предмет зник */
  o: number[][];
  /** Вантаж: корпус і колеса візка або сейф: [x, y, a] */
  c: number[][];
  /** Зсув землі (землетрус) ×100 */
  q: number;
  /** Вітер зараз, м/с² ×10 (0 — тиша) */
  w?: number;
  /** Міст: прогрес ×100; вежа: скільки секунд ще тримати ×10 (-1 — сейф ще падає) */
  p: number;
  e: [number, number, number][];
}

export const JK_EVENT = { crack: 1, splash: 2, thud: 3, win: 4 } as const;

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
    return { item: { kind: d.kind, a: A.p, b: B.p }, snaps: [A.snapped, B.snapped] };
  }
  const a: JkPt = [r2(d.a[0]), r2(d.a[1])];
  if (!inView(level, a)) return { error: "За межами будмайданчика" };
  const angle = r2(d.angle ?? 0);
  const r = d.kind === "tyre" ? JUNK.tyreR : JUNK.crate / 2;
  const probe: JkPt[] = [a, [a[0] + r * 0.8, a[1]], [a[0] - r * 0.8, a[1]], [a[0], a[1] + r * 0.8], [a[0], a[1] - r * 0.8]];
  if (d.kind !== "fan" && probe.some((p) => jkInGround(level, p, 0.05))) return { error: "Тут земля — постав трохи вище" };
  if (d.kind === "fan" && jkInGround(level, a, 0.05)) return { error: "Вентилятор не можна закопати" };
  return { item: { kind: d.kind, a, angle }, snaps: [false, false] };
}
