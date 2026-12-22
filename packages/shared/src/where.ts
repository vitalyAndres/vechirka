/**
 * «Де це?»: на ТВ — фото, листівка-загадка або обрис країни, на телефоні — мапа без підписів.
 * Кожен ставить мітку. Найближча забирає найбільше.
 */

export type WhereMode = "world" | "ukraine" | "city";
export type WherePhase = "intro" | "collect" | "twist" | "guess" | "reveal" | "scores" | "final";
export type WhereTwist = "flip" | "peep" | "blitz" | "wind" | "guide";

export const WHERE_TWISTS: Record<WhereTwist, { emoji: string; title: string; text: string }> = {
  flip: { emoji: "🙃", title: "Догори дриґом", text: "Мапа на телефонах перевернута: південь угорі, захід праворуч. Голову нахиляти можна" },
  peep: { emoji: "🔑", title: "Замкова щілина", text: "Фото видно лише крізь дірку, і вона не стоїть на місці" },
  blitz: { emoji: "⚡", title: "Останній рейс", text: "Часу втричі менше, зате бали в півтора раза більші" },
  wind: { emoji: "🌬️", title: "Буревій", text: "Мітки знесе вітром. Куди й на скільки — на екрані, тож цілься з поправкою" },
  guide: { emoji: "🧳", title: "Гід-шахрай", text: "Хтось один знає відповідь і тицяє в мапу на екрані. Правду показує чи бреше — вирішує гід" },
};

export const WHERE = {
  rounds: 8,
  /** Рахунок показуємо після кожного такого раунду */
  scoresEvery: 3,
  /** Найближча мітка (і кожна, що влучила просто в обрис) */
  best: 1000,
  /** Стеля для решти — далі тане з відстанню */
  rest: 850,
  /** Майже в точку */
  bullseye: 250,
  /** Мітку зафіксовано до підказки */
  early: 100,
  /** Ва-банк: подвоює бали, а якщо мітка не в кращій половині — штраф */
  dareLoss: 300,
  /** Гід: за кожного, чия мітка ближча до брехні, ніж до правди */
  fooled: 300,
  /** …але не більше: інакше у великій компанії брехня вигідніша за географію */
  fooledMax: 1200,
  /** «Своє місто»: автор фото — коли хтось упізнав; і ще за кожного, хто ні */
  author: 300,
  authorMiss: 200,
  /** Скільки фото може додати один гравець і скільки всього береться в гру */
  photosEach: 3,
  photosMax: 10,
  /** Найбільше фото з телефона, байт (до base64) */
  photoBytes: 520_000,
  captionMax: 60,
} as const;

/** Відстань, на якій бали тануть у e разів, і радіус «яблучка», км */
export const WHERE_SCALE: Record<"world" | "ukraine", { fade: number; bull: number }> = {
  world: { fade: 2000, bull: 150 },
  ukraine: { fade: 170, bull: 15 },
};

export type LatLon = [lat: number, lon: number];
/** Куди дивиться мапа: захід, південь, схід, північ */
export type WhereBox = [w: number, s: number, e: number, n: number];

export const WHERE_BOX: Record<"world" | "ukraine", WhereBox> = {
  world: [-170, -56, 190, 74],
  ukraine: [21.6, 44.2, 40.6, 52.6],
};

/** Що показують на ТВ під час питання (без відповіді!) */
export type WhereTask =
  | { kind: "photo"; src: string; caption: string; by: string | null }
  | { kind: "note"; text: string }
  | { kind: "shape"; rings: number[][]; aspect: number };

export interface WhereReveal {
  at: LatLon;
  name: string;
  /** Країна чи область, коли з назви не видно */
  place: string;
  fact: string;
  /** Автор і ліцензія фото */
  credit: string;
  /** Обрис-відповідь: id області на мапі */
  area: string | null;
  /** Від найближчої до найдальшої */
  marks: { id: string; at: LatLon; /** Куди мітку ставили до буревію */ from: LatLon | null; km: number; points: number; bull: boolean; early: boolean; dare: "win" | "lose" | null; over: string }[];
  /** Хто не встиг поставити мітку */
  absent: string[];
  guide: { id: string; at: LatLon | null; fooled: string[]; points: number } | null;
  author: { id: string; points: number } | null;
}

export interface WherePublic {
  phase: WherePhase;
  mode: WhereMode;
  /** «Своє місто» обрали, а фото замало: їдемо Україною */
  fallback: boolean;
  serverNow: number;
  timer: { endsAt: number; duration: number } | null;
  round: number;
  total: number;
  /** Мапа раунду: world — країни, ukraine — області, city — вулиці з OpenStreetMap */
  map: "world" | "ukraine" | "city";
  box: WhereBox;
  twist: WhereTwist | null;
  /** Буревій: куди несе (градуси від півночі) і на скільки км */
  wind: { deg: number; km: number; word: string } | null;
  task: WhereTask | null;
  /** Підказка на половині часу */
  hint: string | null;
  /** Прапорець гіда, видимий усім */
  flag: LatLon | null;
  /** Чиє фото (автор мітку не ставить) */
  author: string | null;
  /** Мітку поставлено й зафіксовано */
  done: string[];
  /** Збирання фото: скільки хто додав і хто вже все */
  photos: Record<string, number>;
  ready: string[];
  /** Скільки фото вже лежить в адмінці */
  stock: number;
  reveal: WhereReveal | null;
  gained: Record<string, number>;
  awards: { id: string; emoji: string; title: string; playerId: string; text: string }[];
}

export interface WherePrivate {
  round: number;
  role: "player" | "guide" | "author";
  pin: LatLon | null;
  locked: boolean;
  /** Ва-банк: ще є, поставлено на цей раунд, витрачено */
  dare: "have" | "on" | "used";
  /** Гід бачить відповідь */
  secret: { name: string; at: LatLon } | null;
  flag: LatLon | null;
  last: { km: number; points: number; place: number } | null;
}

export type WhereAction =
  | { t: "pin"; at: LatLon }
  | { t: "lock" }
  | { t: "dare" }
  | { t: "flag"; at: LatLon }
  | { t: "photo"; img: string; at: LatLon; text: string }
  | { t: "ready" };

/** Фото з адмінки */
export interface WherePhotoData {
  /** Ім'я файлу на сервері (WHERE_PHOTO_ID) */
  img: string;
  name: string;
  note: string;
  lat: number;
  lon: number;
}
export const WHERE_PHOTO_ID = /^[0-9a-f]{24}$/;

/** Готові міста, щоб не шукати своє пальцем від самого Києва */
export const WHERE_CITIES: [string, number, number][] = [
  ["Київ", 50.4501, 30.5234],
  ["Харків", 49.9935, 36.2304],
  ["Одеса", 46.4825, 30.7233],
  ["Дніпро", 48.4647, 35.0462],
  ["Львів", 49.8397, 24.0297],
  ["Запоріжжя", 47.8388, 35.1396],
  ["Кривий Ріг", 47.9105, 33.3918],
  ["Миколаїв", 46.975, 31.9946],
  ["Вінниця", 49.2331, 28.4682],
  ["Херсон", 46.6354, 32.6169],
  ["Полтава", 49.5883, 34.5514],
  ["Чернігів", 51.4982, 31.2893],
  ["Черкаси", 49.4444, 32.0598],
  ["Хмельницький", 49.4229, 26.9871],
  ["Житомир", 50.2547, 28.6587],
  ["Суми", 50.9077, 34.7981],
  ["Рівне", 50.6199, 26.2516],
  ["Івано-Франківськ", 48.9226, 24.7111],
  ["Тернопіль", 49.5535, 25.5948],
  ["Луцьк", 50.7472, 25.3254],
  ["Ужгород", 48.6208, 22.2879],
  ["Чернівці", 48.2915, 25.9403],
  ["Кропивницький", 48.5079, 32.2623],
  ["Маріуполь", 47.0971, 37.5434],
  ["Сімферополь", 44.9521, 34.1024],
];

// ---------- Мапа ----------

/** Файл мапи (assets/where/*.json): координати — цілі, помножені на q, записані різницями */
export interface WhereMapFile {
  q: number;
  areas: { id: string; n: string; c: string; r: number[][] }[];
  lakes: number[][];
  rivers: [big: number, line: number[]][];
}

/** Різниці → [lon, lat, lon, lat, …] у градусах */
export function whereDecode(line: number[], q: number): number[] {
  const out = new Array<number>(line.length);
  let x = 0;
  let y = 0;
  for (let i = 0; i < line.length; i += 2) {
    x += line[i];
    y += line[i + 1];
    out[i] = x / q;
    out[i + 1] = y / q;
  }
  return out;
}

const RAD = Math.PI / 180;
const EARTH = 6371;

export function whereKm(a: LatLon, b: LatLon): number {
  const s = Math.sin(((b[0] - a[0]) * RAD) / 2) ** 2 + Math.cos(a[0] * RAD) * Math.cos(b[0] * RAD) * Math.sin(((b[1] - a[1]) * RAD) / 2) ** 2;
  return 2 * EARTH * Math.asin(Math.min(1, Math.sqrt(s)));
}

export const whereLon = (lon: number) => ((((lon + 180) % 360) + 360) % 360) - 180;

/** Точка за km кілометрів у напрямку deg (від півночі за годинниковою) */
export function whereMove(p: LatLon, deg: number, km: number): LatLon {
  const d = km / EARTH;
  const la = p[0] * RAD;
  const b = deg * RAD;
  const la2 = Math.asin(Math.sin(la) * Math.cos(d) + Math.cos(la) * Math.sin(d) * Math.cos(b));
  const lo2 = p[1] * RAD + Math.atan2(Math.sin(b) * Math.sin(d) * Math.cos(la), Math.cos(d) - Math.sin(la) * Math.sin(la2));
  return [Math.max(-85, Math.min(85, la2 / RAD)), whereLon(lo2 / RAD)];
}

/** Чи точка всередині кілець (парність перетинів, дірки враховано) */
export function whereInside(p: LatLon, rings: number[][]): boolean {
  let inside = false;
  for (const r of rings)
    for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
      if (r[i + 1] > p[0] !== r[j + 1] > p[0] && p[1] < ((r[j] - r[i]) * (p[0] - r[i + 1])) / (r[j + 1] - r[i + 1]) + r[i]) inside = !inside;
    }
  return inside;
}

/** Меркатор: увесь світ — квадрат 0..1 */
export const mercX = (lon: number) => (lon + 180) / 360;
export const mercY = (lat: number) => {
  const s = Math.sin(Math.max(-85.05, Math.min(85.05, lat)) * RAD);
  return 0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI);
};
export const unmercLat = (y: number) => (2 * Math.atan(Math.exp((0.5 - y) * 2 * Math.PI)) - Math.PI / 2) / RAD;

/** «740 м», «12,4 км», «8 412 км» */
export function whereDistance(km: number): string {
  if (km < 0.01) return "0\u00a0м";
  if (km < 1) return `${Math.round((km * 1000) / 10) * 10}\u00a0м`;
  if (km < 20) return `${(Math.round(km * 10) / 10).toLocaleString("uk")}\u00a0км`;
  return `${Math.round(km).toLocaleString("uk")}\u00a0км`;
}

/** Розкриття на ТВ: коли падає кожна мітка (від найдальшої), коли з'являється відповідь і скільки все триває, мс */
export function whereRevealPlan(marks: number): { pin(i: number): number; truth: number; total: number } {
  const step = 480;
  const truth = 900 + marks * step + 700;
  return { pin: (i) => 900 + (marks - 1 - i) * step, truth, total: truth + 10_500 };
}
