/**
 * «На око»: відріж рівно 37%, налий рівно 65%, поділи на трьох — без лінійки, пальцем на телефоні.
 * Уся геометрія спільна: телефон малює, сервер рахує частки, ТВ показує те саме.
 */

export type EyeKind = "cut" | "pour" | "split" | "rope" | "guess";
export type EyePhase = "intro" | "twist" | "work" | "reveal" | "scores" | "final";
export type EyeTwist = "dark" | "spin" | "shaky" | "tiny" | "rush";
export type EyeMode = "mix" | "knife" | "wild";

export const EYE_TWISTS: Record<EyeTwist, { emoji: string; title: string; text: string }> = {
  dark: { emoji: "🔌", title: "Вибило пробки", text: "Дивіться добре: за кілька секунд світло згасне, далі — з пам'яті" },
  spin: { emoji: "🎠", title: "Стіл крутиться", text: "На телефонах усе повільно обертається. І ви разом із ним" },
  shaky: { emoji: "☕", title: "Третя кава", text: "Руки тремтять, усе ходить ходором. Фіксуй у правильну мить" },
  tiny: { emoji: "🐭", title: "Порція для миші", text: "На телефонах усе крихітне. Окуляри не видаємо" },
  rush: { emoji: "🔔", title: "Гості вже дзвонять", text: "Часу обмаль, зате бали в півтора раза більші" },
};

export const EYE = {
  size: 1000,
  rounds: 8,
  scoresEvery: 3,
  /** Найточніше око раунду */
  best: 1000,
  /** Решта: стільки, поменшене в e разів за кожні fade відсоткових пунктів похибки */
  rest: 800,
  fade: 8,
  /** Похибка до половини пункту */
  exact: 300,
  exactErr: 0.5,
  /** Скільки світла лишають «Вибило пробки», мс */
  light: 4500,
} as const;

/** Парі на власну похибку: вклався — плюс, ні — мінус */
export const EYE_BETS: { err: number; win: number; lose: number }[] = [
  { err: 0, win: 0, lose: 0 },
  { err: 3, win: 200, lose: 100 },
  { err: 1, win: 500, lose: 250 },
];

export type EyeRing = number[];
export type EyeLine = [x1: number, y1: number, x2: number, y2: number];

export interface EyeTask {
  kind: EyeKind;
  /** Що лежить на столі: за цим ключем клієнт обирає малюнок */
  item: string;
  title: string;
  /** Скільки треба, %; у «Скільки тут?» — null до розкриття */
  target: number | null;
  /** Перше кільце — обрис, решта — дірки */
  rings: EyeRing[];
  /** split: на скільки частин і де сходяться розрізи */
  parts?: number;
  center?: [number, number];
  /** rope: крива [x, y, …] */
  path?: number[];
  /** pour: відсотків за секунду */
  flow?: number;
  /** guess: лінія, ліворуч від якої зафарбовано */
  paint?: EyeLine;
  /** guess: горошини — рядок з 0 та 1 */
  peas?: string;
}

export interface EyeResult {
  id: string;
  /** null — нічого не зроблено */
  v: number[] | null;
  /** Скільки вийшло, % (split — частини) */
  got: number[];
  err: number;
  place: number;
  points: number;
  bet: number;
  betWon: boolean | null;
}

export interface EyePublic {
  phase: EyePhase;
  mode: EyeMode;
  serverNow: number;
  timer: { endsAt: number; duration: number } | null;
  round: number;
  total: number;
  twist: EyeTwist | null;
  task: EyeTask | null;
  /** Час гасити світло (година сервера) */
  darkAt: number | null;
  done: string[];
  reveal: { target: number; results: EyeResult[] } | null;
  gained: Record<string, number>;
  awards: { id: string; emoji: string; title: string; playerId: string; text: string }[];
}

export interface EyePrivate {
  round: number;
  v: number[] | null;
  bet: number;
  locked: boolean;
}

export type EyeAction = { t: "set"; v: number[] } | { t: "bet"; bet: number } | { t: "lock"; v?: number[] };

// ---------- Геометрія ----------

export function eyeArea(rings: EyeRing[]): number {
  let sum = 0;
  rings.forEach((r, i) => {
    let a = 0;
    for (let k = 0, j = r.length - 2; k < r.length; j = k, k += 2) a += r[j] * r[k + 1] - r[k] * r[j + 1];
    sum += (i ? -1 : 1) * Math.abs(a / 2);
  });
  return sum;
}

/** Частина ліворуч від лінії (рухаючись від першої точки до другої, y донизу): відсікання півплощиною */
export function eyeClip(rings: EyeRing[], [x1, y1, x2, y2]: EyeLine): EyeRing[] {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const side = (x: number, y: number) => dy * (x - x1) - dx * (y - y1);
  return rings.map((r) => {
    const out: number[] = [];
    let px = r[r.length - 2];
    let py = r[r.length - 1];
    let ps = side(px, py);
    for (let i = 0; i < r.length; i += 2) {
      const x = r[i];
      const y = r[i + 1];
      const s = side(x, y);
      if (s >= 0 !== ps >= 0) {
        const t = ps / (ps - s);
        out.push(px + (x - px) * t, py + (y - py) * t);
      }
      if (s >= 0) out.push(x, y);
      [px, py, ps] = [x, y, s];
    }
    return out;
  });
}

/** Скільки відсотків ліворуч від лінії */
export const eyeLeft = (rings: EyeRing[], line: EyeLine) => (eyeArea(eyeClip(rings, line)) / eyeArea(rings)) * 100;

/** Клин від кута a до кута b (градуси, за годинниковою) з вершиною c */
export function eyeWedge(rings: EyeRing[], [cx, cy]: [number, number], a: number, b: number): number {
  const span = (((b - a) % 360) + 360) % 360;
  if (span < 1e-6) return 0;
  if (span > 180) return 100 - eyeWedge(rings, [cx, cy], b, a);
  const ray = (deg: number): EyeLine => [cx, cy, cx + Math.cos((deg * Math.PI) / 180) * 1000, cy + Math.sin((deg * Math.PI) / 180) * 1000];
  const [bx, by, ex, ey] = ray(a);
  const back: EyeLine = [ex, ey, bx, by];
  return (eyeArea(eyeClip(eyeClip(rings, back), ray(b))) / eyeArea(rings)) * 100;
}

/** На якій висоті стоїть рідина, коли посудина заповнена на pct % */
export function eyeLevel(rings: EyeRing[], pct: number): number {
  let lo = 0;
  let hi: number = EYE.size;
  for (let i = 0; i < 18; i++) {
    const y = (lo + hi) / 2;
    // Лінія справа наліво: ліворуч від неї (y донизу) — низ
    if (eyeLeft(rings, [1000, y, 0, y]) > pct) lo = y;
    else hi = y;
  }
  return (lo + hi) / 2;
}

const LINE = (deg: number, off: number): EyeLine => {
  const a = (deg * Math.PI) / 180;
  const [ux, uy] = [Math.cos(a), Math.sin(a)];
  const [mx, my] = [500 - uy * off, 500 + ux * off];
  return [mx - ux * 800, my - uy * 800, mx + ux * 800, my + uy * 800];
};

/** Лінія під кутом deg, що лишає ліворуч рівно pct % */
export function eyeSolve(rings: EyeRing[], deg: number, pct: number): EyeLine {
  let lo = -800;
  let hi = 800;
  const grows = eyeLeft(rings, LINE(deg, hi)) > 50;
  for (let i = 0; i < 24; i++) {
    const m = (lo + hi) / 2;
    if (eyeLeft(rings, LINE(deg, m)) < pct === grows) lo = m;
    else hi = m;
  }
  return LINE(deg, (lo + hi) / 2);
}

export const eyeAngle = ([x1, y1, x2, y2]: EyeLine) => (Math.atan2(y2 - y1, x2 - x1) * 180) / Math.PI;

const round1 = (n: number) => Math.round(n * 10) / 10;

/** Що вийшло і яка похибка (у відсоткових пунктах) */
export function eyeJudge(task: EyeTask, target: number, v: number[]): { got: number[]; err: number } {
  const near = (p: number) => (Math.abs(100 - p - target) < Math.abs(p - target) ? 100 - p : p);
  let got: number[];
  if (task.kind === "cut") got = [near(eyeLeft(task.rings, v as EyeLine))];
  else if (task.kind === "rope") got = [near(v[0] * 100)];
  else if (task.kind === "split") {
    const a = [...v].sort((x, y) => x - y);
    got = a.map((x, i) => eyeWedge(task.rings, task.center!, x, a[(i + 1) % a.length]));
  } else got = [v[0]];
  got = got.map(round1);
  const err = task.kind === "split" ? Math.max(...got.map((g) => Math.abs(g - 100 / got.length))) : Math.abs(got[0] - target);
  return { got, err: round1(err) };
}

/** Чи схоже це на відповідь; повертає очищену копію */
export function eyeClean(task: EyeTask, raw: unknown): number[] | null {
  const n = task.kind === "cut" ? 4 : task.kind === "split" ? task.parts! : 1;
  if (!Array.isArray(raw) || raw.length !== n || !raw.every((x) => typeof x === "number" && Number.isFinite(x))) return null;
  const v = raw as number[];
  if (task.kind === "cut") {
    const c = v.map((x) => Math.max(-2000, Math.min(3000, x)));
    return Math.hypot(c[2] - c[0], c[3] - c[1]) > 20 ? c : null;
  }
  if (task.kind === "split") return v.map((x) => ((x % 360) + 360) % 360);
  if (task.kind === "rope") return [Math.max(0, Math.min(1, v[0]))];
  return [Math.max(0, Math.min(task.kind === "pour" ? 115 : 100, v[0]))];
}

/** Точка на кривій за часткою довжини й кут дотичної */
export function eyeAlong(path: number[], s: number): { x: number; y: number; deg: number } {
  const len: number[] = [0];
  for (let i = 2; i < path.length; i += 2) len.push(len[len.length - 1] + Math.hypot(path[i] - path[i - 2], path[i + 1] - path[i - 1]));
  const want = s * len[len.length - 1];
  let i = 1;
  while (i < len.length - 1 && len[i] < want) i++;
  const t = Math.max(0, Math.min(1, (want - len[i - 1]) / (len[i] - len[i - 1] || 1)));
  const [x0, y0, x1, y1] = path.slice(i * 2 - 2, i * 2 + 2);
  return { x: x0 + (x1 - x0) * t, y: y0 + (y1 - y0) * t, deg: (Math.atan2(y1 - y0, x1 - x0) * 180) / Math.PI };
}

/** Найближче до точки місце на кривій — частка довжини. near — шукати лише поруч із цією часткою, щоб не перестрибнути на сусідній виток */
export function eyeNearest(path: number[], x: number, y: number, near?: number): number {
  let best = Infinity;
  let at = 0;
  let run = 0;
  let total = 0;
  for (let i = 2; i < path.length; i += 2) total += Math.hypot(path[i] - path[i - 2], path[i + 1] - path[i - 1]);
  for (let i = 2; i < path.length; i += 2) {
    const [x0, y0, x1, y1] = [path[i - 2], path[i - 1], path[i], path[i + 1]];
    const l = Math.hypot(x1 - x0, y1 - y0) || 1;
    const t = Math.max(0, Math.min(1, ((x - x0) * (x1 - x0) + (y - y0) * (y1 - y0)) / (l * l)));
    const s = (run + l * t) / total;
    const d = Math.hypot(x - x0 - (x1 - x0) * t, y - y0 - (y1 - y0) * t) + (near === undefined ? 0 : Math.max(0, Math.abs(s - near) - 0.12) * 4000);
    if (d < best) [best, at] = [d, s];
    run += l;
  }
  return at;
}

/** Де лежить горошина i з n */
export function eyePea(i: number, n: number): [number, number] {
  const r = 385 * Math.sqrt((i + 0.6) / n);
  const a = i * 2.399963;
  return [500 + Math.cos(a) * r, 500 + Math.sin(a) * r];
}

// ---------- Що лежить на столі ----------

/** Згладжена замкнена крива через точки */
function smooth(pts: number[], steps = 7): EyeRing {
  const n = pts.length / 2;
  const at = (i: number) => [pts[(((i % n) + n) % n) * 2], pts[(((i % n) + n) % n) * 2 + 1]];
  const out: number[] = [];
  for (let i = 0; i < n; i++) {
    const [p0, p1, p2, p3] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    for (let k = 0; k < steps; k++) {
      const t = k / steps;
      for (const d of [0, 1])
        out.push(Math.round(0.5 * (2 * p1[d] + (p2[d] - p0[d]) * t + (2 * p0[d] - 5 * p1[d] + 4 * p2[d] - p3[d]) * t * t + (3 * p1[d] - p0[d] - 3 * p2[d] + p3[d]) * t * t * t)));
    }
  }
  return out;
}
const circle = (cx: number, cy: number, r: number, n = 48): EyeRing => Array.from({ length: n }, (_, i) => [Math.round(cx + Math.cos((i / n) * Math.PI * 2) * r), Math.round(cy + Math.sin((i / n) * Math.PI * 2) * r)]).flat();
/** Обрис купи кіл, видимий з точки (cx, cy) */
const blob = (cx: number, cy: number, list: [number, number, number][], n = 72): EyeRing =>
  Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2;
    const [ux, uy] = [Math.cos(a), Math.sin(a)];
    let far = 0;
    for (const [x, y, r] of list) {
      const b = (x - cx) * ux + (y - cy) * uy;
      const h = r * r - ((x - cx) * uy - (y - cy) * ux) ** 2;
      if (h > 0) far = Math.max(far, b + Math.sqrt(h));
    }
    return [Math.round(cx + ux * far), Math.round(cy + uy * far)];
  }).flat();

/** gen — «відріж 37% чого», acc — «поділи що» */
export interface EyeItem {
  gen: string;
  acc: string;
  rings: EyeRing[];
}

export const EYE_FOOD: Record<string, EyeItem> = {
  pizza: { gen: "піци", acc: "піцу", rings: [circle(500, 500, 440)] },
  melon: { gen: "кавуна", acc: "кавун", rings: [[...Array.from({ length: 33 }, (_, i) => [Math.round(500 + Math.cos((i / 32) * Math.PI) * 460), Math.round(290 + Math.sin((i / 32) * Math.PI) * 460)]).flat()]] },
  cheese: { gen: "сиру", acc: "сир", rings: [[50, 610, 830, 210, 950, 400, 950, 760, 70, 820], circle(390, 640, 66, 20), circle(640, 480, 82, 22), circle(800, 670, 54, 18)] },
  donut: { gen: "пончика", acc: "пончик", rings: [circle(500, 500, 440), circle(530, 470, 150, 28)] },
  heart: { gen: "серця", acc: "серце", rings: [Array.from({ length: 56 }, (_, i) => { const t = (i / 56) * Math.PI * 2; return [Math.round(500 + 27 * 16 * Math.sin(t) ** 3), Math.round(460 - 27 * (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)))]; }).flat()] },
  star: { gen: "зірки", acc: "зірку", rings: [Array.from({ length: 10 }, (_, i) => { const a = -Math.PI / 2 + (i * Math.PI) / 5; const r = i % 2 ? 225 : 470; return [Math.round(500 + Math.cos(a) * r), Math.round(530 + Math.sin(a) * r)]; }).flat()] },
  fish: { gen: "риби", acc: "рибу", rings: [smooth([50, 500, 200, 340, 420, 260, 620, 340, 760, 450, 930, 270, 890, 500, 930, 740, 760, 560, 620, 670, 420, 740, 200, 660])] },
  pear: { gen: "груші", acc: "грушу", rings: [smooth([500, 70, 600, 140, 640, 330, 790, 540, 820, 760, 660, 930, 500, 940, 340, 930, 180, 760, 210, 540, 360, 330, 400, 140])] },
  mushroom: { gen: "гриба", acc: "гриб", rings: [smooth([500, 80, 760, 160, 930, 420, 860, 540, 640, 540, 630, 700, 700, 900, 500, 940, 300, 900, 370, 700, 360, 540, 140, 540, 70, 420, 240, 160])] },
  boot: { gen: "чобота", acc: "чобіт", rings: [smooth([300, 90, 560, 80, 580, 300, 590, 540, 760, 640, 930, 740, 920, 890, 640, 910, 460, 880, 280, 910, 240, 760, 290, 520, 280, 300])] },
  cloud: { gen: "хмари", acc: "хмару", rings: [blob(500, 560, [[260, 600, 200], [430, 420, 220], [650, 400, 200], [780, 600, 180], [520, 640, 200]])] },
  croissant: { gen: "круасана", acc: "круасан", rings: [smooth([60, 720, 110, 480, 290, 270, 500, 200, 710, 270, 890, 480, 940, 720, 840, 760, 720, 620, 600, 540, 500, 520, 400, 540, 280, 620, 160, 760])] },
  egg: { gen: "яєчні", acc: "яєчню", rings: [smooth([480, 90, 700, 130, 800, 300, 930, 460, 850, 680, 680, 740, 560, 920, 330, 880, 210, 720, 70, 560, 130, 330, 290, 270])] },
  whale: { gen: "кита", acc: "кита", rings: [smooth([60, 560, 90, 380, 280, 270, 520, 290, 700, 420, 800, 440, 830, 300, 760, 180, 880, 220, 960, 160, 940, 330, 910, 560, 760, 740, 500, 800, 220, 770])] },
};

const profile = (pts: [y: number, half: number][], cx = 500, soft = false): EyeRing => {
  const right = pts.flatMap(([y, h]) => [cx + h, y]);
  const left = [...pts].reverse().flatMap(([y, h]) => [cx - h, y]);
  if (!soft) return [...right, ...left];
  // Згладжуємо стінки, але вінця й дно лишаємо рівними
  const wall: [number, number][] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const p = (k: number) => pts[Math.max(0, Math.min(pts.length - 1, k))];
    for (let k = 0; k < 8; k++) {
      const t = k / 8;
      const h = 0.5 * (2 * p(i)[1] + (p(i + 1)[1] - p(i - 1)[1]) * t + (2 * p(i - 1)[1] - 5 * p(i)[1] + 4 * p(i + 1)[1] - p(i + 2)[1]) * t * t + (3 * p(i)[1] - p(i - 1)[1] - 3 * p(i + 1)[1] + p(i + 2)[1]) * t ** 3);
      wall.push([Math.round(pts[i][0] + (pts[i + 1][0] - pts[i][0]) * t), Math.max(4, Math.round(h))]);
    }
  }
  wall.push(pts[pts.length - 1]);
  return profile(wall, cx);
};

/** Посудини: внутрішність. gen — «налий … чого» не потрібне, показуємо назву */
export const EYE_VESSELS: Record<string, { name: string; rings: EyeRing[] }> = {
  glass: { name: "Склянка", rings: [profile([[110, 290], [900, 190]])] },
  martini: { name: "Келих для коктейлю", rings: [profile([[150, 420], [620, 14]])] },
  bottle: { name: "Пляшка", rings: [profile([[50, 62], [270, 62], [360, 90], [470, 200], [600, 215], [950, 215]], 500, true)] },
  flask: { name: "Колба", rings: [profile([[60, 80], [330, 80], [420, 190], [560, 330], [720, 370], [860, 310], [940, 170]], 500, true)] },
  vase: { name: "Ваза", rings: [profile([[70, 250], [190, 130], [340, 190], [540, 340], [720, 300], [870, 170], [940, 190]], 500, true)] },
  hourglass: { name: "Пісочний годинник", rings: [profile([[70, 330], [240, 290], [480, 34], [540, 34], [780, 290], [940, 330]], 500, true)] },
  wine: { name: "Келих", rings: [profile([[80, 230], [260, 300], [430, 280], [570, 150], [640, 12]], 500, true)] },
  gumboot: { name: "Гумовий чобіт", rings: [smooth([300, 90, 560, 90, 580, 300, 590, 540, 760, 640, 930, 740, 920, 890, 640, 910, 460, 900, 280, 910, 240, 760, 290, 520, 280, 300])] },
};

/** Криві для «ковбаси»: спіраль, змійка, карлючка */
export function eyeRope(form: number, random: () => number): number[] {
  const out: number[] = [];
  const n = 90;
  if (form === 0) {
    const turns = 1.7 + random() * 0.9;
    const from = random() * 6.28;
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const r = 90 + 330 * t;
      out.push(500 + Math.cos(from + t * turns * 6.283) * r, 500 + Math.sin(from + t * turns * 6.283) * r);
    }
  } else if (form === 1) {
    const waves = 2 + Math.floor(random() * 2) + 0.5;
    const grow = random() < 0.5;
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      out.push(90 + 820 * t, 500 + Math.sin(t * waves * 6.283) * (grow ? 80 + 300 * t : 380 - 300 * t));
    }
  } else {
    const pts = Array.from({ length: 6 }, (_, i) => [110 + i * 156, (i % 2 ? 690 : 310) + (random() - 0.5) * 320]).flat();
    const c = smooth([...pts, 950, 500, 500, 960, 60, 500], 16);
    out.push(...c.slice(0, 5 * 16 * 2 + 2));
  }
  return out.map(Math.round);
}

/** Невідомий предмет: випадковий багатокутник */
export function eyeScrap(random: () => number): EyeRing {
  const n = 6 + Math.floor(random() * 4);
  return Array.from({ length: n }, (_, i) => {
    const a = ((i + (random() - 0.5) * 0.6) / n) * Math.PI * 2;
    const r = 230 + random() * 230;
    return [Math.round(500 + Math.cos(a) * r), Math.round(500 + Math.sin(a) * r)];
  }).flat();
}

/** Розкриття: спершу всі ріжуть, потім відсотки з'являються від найгіршого до найточнішого, мс */
export function eyeRevealPlan(n: number): { cut: number; show(place: number): number; last: number; total: number } {
  const step = 620;
  const first = 2300;
  const last = first + Math.max(0, n - 1) * step + (n > 1 ? 700 : 0);
  return { cut: 900, show: (i) => (i === 0 ? last : first + (n - 1 - i) * step), last, total: last + 7000 };
}

/** 41.3 → «41,3%» */
export const eyePct = (n: number, digits = 1) => `${n.toLocaleString("uk", { maximumFractionDigits: digits })}%`;
