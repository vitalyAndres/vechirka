/**
 * «Кріт у бригаді»: звірі-метробудівці копають від депо до забутого складу згущика.
 * Комусь у бригаді тунель зовсім не потрібен: це кріт у чужому костюмі. Удень усі кладуть тюбінги по черзі,
 * уночі кроти псують, решта підслуховує, а на планірці шукають винних.
 */

export type KrPhase = "intro" | "roles" | "turn" | "excuse" | "judge" | "verdict" | "peek" | "show" | "night" | "dawn" | "council" | "sentence" | "accuse" | "reveal" | "final";

export const KR = {
  /** Клітинок ушир і вглиб */
  w: 11,
  h: 7,
  start: { x: 5, y: 0 },
  /** Люки внизу: за одним — згущик */
  hatchY: 6,
  hatchX: [2, 5, 8],
  minPlayers: 3,
  maxPlayers: 10,
} as const;

/** Боки тунелю: вгору 1, праворуч 2, вниз 4, ліворуч 8 */
export const KR_DIRS = [
  { b: 1, x: 0, y: -1, back: 4 },
  { b: 2, x: 1, y: 0, back: 8 },
  { b: 4, x: 0, y: 1, back: 1 },
  { b: 8, x: -1, y: 0, back: 2 },
] as const;

export type KrCard = { id: number } & (
  | { kind: "tile"; e: number; dead: boolean }
  /** Динаміт: прибрати будь-який тюбінг */
  | { kind: "blast" }
  /** Догана: перед наступним ходом доведеться писати пояснювальну */
  | { kind: "scold" }
  /** Рентген: таємно глянути за люк */
  | { kind: "xray" }
);

export interface KrCell {
  x: number;
  y: number;
  e: number;
  /** Завал посередині: рукави є, а пройти не можна */
  dead: boolean;
  /** Номер у order; −1 — був тут від початку */
  by: number;
  /** Порядковий номер ходу — для анімації */
  n: number;
}

/** chest — скарбничка (бали собі), coffee — термос (ще один хід), map — стара мапа (глянути за люк) */
export type KrFindKind = "chest" | "coffee" | "map";
export interface KrFind {
  x: number;
  y: number;
  kind: KrFindKind;
}

/** Що за порожніми люками */
export const KR_DUDS = ["Жаб'ячий хор", "Бухгалтерія", "Музей загублених шкарпеток", "Відпочивальня привидів"] as const;

/** Хто є хто в бригаді: вигляд роздають за місцем у списку */
export const KR_BEASTS = ["Борсук", "Заєць", "Їжак", "Лисиця", "Бобер", "Хом'як", "Єнот", "Білка", "Жаба", "Ведмедик"] as const;
export const KR_COLORS = ["#e5484d", "#3478f6", "#f5b81f", "#2fa866", "#a05be0", "#f2762e", "#12b3bd", "#ec5fa5", "#8b5e3c", "#7d8b99"];

export interface KrAct {
  id: number;
  who: string;
  kind: "tile" | "blast" | "scold" | "xray" | "map" | "skip" | "late";
  x?: number;
  y?: number;
  target?: string;
  hatch?: number;
  find?: KrFindKind;
  /** Люк, який щойно відчинили */
  opened?: number;
}

export interface KrClaim {
  who: string;
  hatch: number;
  yes: boolean;
}

export interface KrResult {
  round: number;
  win: "crew" | "mole";
  moles: string[];
  gained: Record<string, number>;
  /** Кого запідозрили перед розкриттям */
  marks: Record<string, string[]>;
}

export interface KrAward {
  id: string;
  emoji: string;
  title: string;
  playerId: string;
  text: string;
}

export interface KrPublic {
  phase: KrPhase;
  serverNow: number;
  timer: { endsAt: number; duration: number } | null;
  round: number;
  rounds: number;
  /** Чи є ночі */
  nights: boolean;
  order: string[];
  /** Скільки кротів цього раунду */
  moles: number;
  cells: KrCell[];
  rocks: [number, number][];
  finds: KrFind[];
  /** null — зачинено, −1 — згущик, інакше номер у KR_DUDS */
  hatches: (number | null)[];
  turn: string | null;
  /** Скільки ходів лишилося до кінця зміни */
  left: number;
  total: number;
  /** Хто з доганою */
  blocked: string[];
  /** Приміряє тюбінг на мапі */
  aim: { x: number; y: number; e: number; dead: boolean } | null;
  act: KrAct | null;
  claims: KrClaim[];
  /** Скільком гравцям підозрілий кожен, за order */
  sus: number[];
  excuse: { who: string; text: string | null; ok: boolean | null; yes: number; no: number } | null;
  /** Хто вже відповів у спільній фазі */
  done: string[];
  night: { n: number; fell: [number, number] | null };
  sentence: { who: string | null; votes: Record<string, number> } | null;
  results: KrResult[];
  awards: KrAward[];
}

export interface KrPrivate {
  role: "crew" | "mole" | null;
  /** Інші кроти: свої своїх знають */
  mates: string[];
  hand: KrCard[];
  /** Що гравець бачив за люками на власні очі */
  known: Record<number, boolean>;
  /** Люк, який видно просто зараз (фаза peek) */
  peek: number | null;
  /** Уночі псує саме цей кріт */
  lead: boolean;
  /** Що вирішено вночі: "" — ще нічого, "sleep", id гравця або "x,y" */
  chosen: string;
  /** Що почулося вночі */
  report: { who: string; awake: boolean } | null;
  /** Чи хтось стежив за цим гравцем */
  spied: boolean;
  excuses: string[];
  /** Мій голос у цій фазі */
  vote: string | null;
  sus: string[];
  marks: string[];
}

export type KrAction =
  | { t: "aim"; card: number; x: number; y: number; r: number }
  | { t: "tile"; card: number; x: number; y: number; r: number }
  | { t: "blast"; card: number; x: number; y: number }
  | { t: "scold"; card: number; who: string }
  | { t: "xray"; card: number; hatch: number }
  | { t: "drop"; card: number }
  | { t: "claim"; say: "yes" | "no" | "mute" }
  | { t: "excuse"; i: number }
  | { t: "judge"; ok: boolean }
  | { t: "sleep" }
  | { t: "watch"; who: string }
  | { t: "hit"; x: number; y: number }
  | { t: "vote"; who: string | null }
  | { t: "sus"; who: string }
  | { t: "marks"; who: string[] };

export const KR_POINTS = { crew: 100, mole: 160, chest: 30, guess: 40, unseen: 15, sleep: 5, excuse: 10 } as const;

/** Скільки кротів у бригаді */
export const krMoles = (n: number) => (n <= 5 ? 1 : n <= 8 ? 2 : 3);
export const krHand = (n: number) => (n >= 8 ? 4 : 5);
/** Скільки ходів у зміні */
/** Вночі кроти псують, тож зі змінами в темряві ходів більше */
export const krTurns = (n: number, nights = true) => (KR_TURNS[n] ?? 24) + (nights ? 3 : 0);
const KR_TURNS: Record<number, number> = { 3: 32, 4: 22, 5: 18, 6: 30, 7: 26, 8: 23, 9: 32, 10: 26 };

export const krRotate = (e: number, r: number) => {
  for (let i = 0; i < ((r % 4) + 4) % 4; i++) e = ((e << 1) & 15) | (e >> 3);
  return e;
};

/** Те, що треба знати про шахту, щоб перевірити хід. Телефон і сервер рахують однаково */
export interface KrMine {
  cells: KrCell[];
  rocks: [number, number][];
  hatches: (number | null)[];
}
export const krKey = (x: number, y: number) => y * KR.w + x;
export const krHatchAt = (x: number, y: number) => (y === KR.hatchY ? (KR.hatchX as readonly number[]).indexOf(x) : -1);
export const krInside = (x: number, y: number) => x >= 0 && y >= 0 && x < KR.w && y < KR.h;

/** Клітинки за ключем; відчинений порожній склад — теж прохід */
export function krIndex(m: KrMine) {
  const map = new Map<number, KrCell>();
  for (const c of m.cells) map.set(krKey(c.x, c.y), c);
  m.hatches.forEach((h, i) => h !== null && map.set(krKey(KR.hatchX[i], KR.hatchY), { x: KR.hatchX[i], y: KR.hatchY, e: 15, dead: false, by: -1, n: 0 }));
  return map;
}

/** Куди можна дійти пішки з депо: ключі клітинок. У завал зайти можна, далі — ні */
export function krReach(m: KrMine): Set<number> {
  const map = krIndex(m);
  const seen = new Set<number>([krKey(KR.start.x, KR.start.y)]);
  const queue = [KR.start as { x: number; y: number }];
  while (queue.length) {
    const p = queue.shift()!;
    const c = map.get(krKey(p.x, p.y));
    if (!c || c.dead) continue;
    for (const d of KR_DIRS) {
      if (!(c.e & d.b)) continue;
      const k = krKey(p.x + d.x, p.y + d.y);
      const q = krInside(p.x + d.x, p.y + d.y) ? map.get(k) : undefined;
      if (!q || seen.has(k) || !(q.e & d.back)) continue;
      seen.add(k);
      queue.push(q);
    }
  }
  return seen;
}

/** Порожні клітинки, куди вже веде прохід: ключ → з яких боків (маска) */
export function krFrontier(m: KrMine): Map<number, number> {
  const map = krIndex(m);
  const out = new Map<number, number>();
  const rocks = new Set(m.rocks.map(([x, y]) => krKey(x, y)));
  for (const k of krReach(m)) {
    const c = map.get(k)!;
    if (c.dead) continue;
    for (const d of KR_DIRS) {
      const [x, y] = [c.x + d.x, c.y + d.y];
      if (!(c.e & d.b) || !krInside(x, y)) continue;
      const q = krKey(x, y);
      if (map.has(q) || rocks.has(q) || krHatchAt(x, y) >= 0) continue;
      out.set(q, (out.get(q) ?? 0) | d.back);
    }
  }
  return out;
}

/** Чи стане тюбінг сюди: рукави збігаються з сусідами, і до нього можна дійти */
export function krFits(m: KrMine, x: number, y: number, e: number, frontier = krFrontier(m)): boolean {
  const from = frontier.get(krKey(x, y));
  if (!from || !(from & e)) return false;
  const map = krIndex(m);
  for (const d of KR_DIRS) {
    const [nx, ny] = [x + d.x, y + d.y];
    const q = krInside(nx, ny) ? map.get(krKey(nx, ny)) : undefined;
    if (q && !!(q.e & d.back) !== !!(e & d.b)) return false;
  }
  return true;
}

/** Усі місця для картки: клітинка й можливі повороти */
export function krSpots(m: KrMine, e: number): { x: number; y: number; rs: number[] }[] {
  const frontier = krFrontier(m);
  const out: { x: number; y: number; rs: number[] }[] = [];
  for (const k of frontier.keys()) {
    const [x, y] = [k % KR.w, Math.floor(k / KR.w)];
    const rs: number[] = [];
    const seen = new Set<number>();
    for (let r = 0; r < 4; r++) {
      const q = krRotate(e, r);
      if (seen.has(q)) continue;
      seen.add(q);
      if (krFits(m, x, y, q, frontier)) rs.push(r);
    }
    if (rs.length) out.push({ x, y, rs });
  }
  return out.sort((a, b) => a.y - b.y || a.x - b.x);
}
