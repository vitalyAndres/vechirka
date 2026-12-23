/** «Міста»: ланцюжок міст, де кожна наступна назва починається на останню літеру попередньої, а маршрут видно на глобусі */
import { whereLon, type LatLon } from "./where";

export type CitMode = "main" | "chain" | "ukraine";
/** letter — яка літера; answer — усі пишуть; board — табло; turn/landed/steal — класичний ланцюжок; trip — увесь маршрут */
export type CitPhase = "intro" | "letter" | "answer" | "board" | "turn" | "landed" | "steal" | "trip" | "final";
export type CitTwist = "fog" | "wild" | "east" | "west" | "flag" | "long" | "capital";

export const CIT = {
  rounds: 9,
  maxText: 40,
  /** Стільки вільних міст має бути на літеру, інакше беремо попередню */
  minFree: 5,
  distMax: 800,
  /** Бали за рівень рідкісності 1..4 */
  rare: [0, 150, 300, 450] as const,
  stamp: 50,
  /** Готовий квиток із підказки коштує половину */
  helpCount: 3,
  flag: 200,
  capital: 250,
  longLetter: 20,
  bird: 100,
  /** Ставка «близько чи далеко» в ланцюжку */
  bet: 50,
} as const;

export const CIT_RARE = ["Знають усі", "На слуху", "Рідкісне", "Перлина"] as const;

/** Скільки кілометрів дають один бал і де межа «близько — далеко» */
export const CIT_SCALE = { world: { km: 25, far: 3000 }, ukraine: { km: 1.5, far: 350 } } as const;
export type CitArea = keyof typeof CIT_SCALE;

export const CIT_TWISTS: Record<CitTwist, { title: string; text: string; ua?: string }> = {
  fog: { title: "Туман", text: "Далеко не літаємо: що ближче місто, то більше балів" },
  wild: { title: "Глушина", text: "Рідкісність коштує вдвічі більше" },
  east: { title: "Вітер на схід", text: "Рейси на схід: відстань рахується двічі" },
  west: { title: "Вітер на захід", text: "Рейси на захід: відстань рахується двічі" },
  flag: { title: "Нові землі", text: `+${CIT.flag} за країну, де маршрут ще не був`, ua: `+${CIT.flag} за область, де маршрут ще не був` },
  long: { title: "Довге табло", text: `+${CIT.longLetter} за кожну літеру в назві` },
  capital: { title: "Столичний рейс", text: `+${CIT.capital} за столицю країни` },
};

export interface CitStop {
  name: string;
  at: LatLon;
  /** Країна або область */
  place: string;
  /** Хто назвав; null — старт або автопілот */
  by: string | null;
  /** Відстань від попередньої зупинки */
  km: number;
  rare: number;
}

/** Рядок табло: рейс, який хтось назвав */
export interface CitRow extends CitStop {
  /** Скільки людей назвали те саме (бали навпіл) */
  twins: number;
  /** З чого склалися бали */
  parts: [label: string, points: number][];
  points: number;
  win: boolean;
}

export interface CitSkip {
  ch: string;
  why: "few" | "again" | "mute";
}

export interface CitPublic {
  phase: CitPhase;
  mode: CitMode;
  area: CitArea;
  timer: { endsAt: number; duration: number } | null;
  serverNow: number;
  order: string[];
  round: number;
  rounds: number;
  double: boolean;
  twist: CitTwist | null;
  /** Де ми зараз */
  from: CitStop | null;
  letter: string;
  /** Яку саме літеру назви взято */
  letterAt: number;
  skipped: CitSkip[];
  /** Рейси, що вже злетіли: куди — видно, назви ще ні */
  ways: { id: string; to: LatLon; km: number }[];
  rows: CitRow[];
  /** Увесь маршрут від старту */
  trail: CitStop[];
  /** Де вже побували: id країн чи областей на мапі */
  visited: string[];
  totalKm: number;
  // Ланцюжок
  turn: string | null;
  /** Чия черга далі */
  next: string | null;
  /** Хто не встиг: рейс можуть перехопити інші */
  missed: string | null;
  /** Кого підбив птах */
  bird: string | null;
  awards: { id: string; emoji: string; title: string; playerId: string; text: string }[];
}

export type CitNoteKind = "unknown" | "letter" | "used" | "old" | "country" | "maybe" | "area" | "late";

export interface CitPrivate {
  /** Що не так з останньою спробою; maybe — «може, це…» з кнопкою */
  note: { kind: CitNoteKind; text: string; maybe: string | null; n: number } | null;
  /** Мій рейс цього раунду */
  mine: { name: string; place: string; km: number; rare: number; half: boolean } | null;
  /** Готові квитки: null — ще не просили */
  help: { name: string; place: string }[] | null;
  /** Коли квитки стануть доступні (час сервера) */
  helpAt: number;
  /** Скільки країн (областей) у паспорті */
  stamps: number;
  canWrite: boolean;
}

export type CitAction = { t: "name"; text: string } | { t: "maybe" } | { t: "help" } | { t: "ticket"; i: number };

/** Літери, на які назв немає взагалі */
const MUTE = "ьий";
export const citFold = (ch: string) => (ch === "ґ" ? "г" : ch);
export const citNorm = (s: string) =>
  s
    .toLocaleLowerCase("uk")
    .replace(/[’ʼ`'"«».,!?]/g, "")
    .replace(/ґ/g, "г")
    .replace(/ё/g, "йо")
    .replace(/[\s\-–—]+/g, "");
export const citFirst = (name: string) => citFold(name[0].toLocaleLowerCase("uk"));

/**
 * На яку літеру шукати далі: остання, а якщо на неї нема чого назвати або вона щойно була — попередня.
 * free — скільки міст на цю літеру ще вільні.
 */
export function citLetter(name: string, now: string | null, free: (ch: string) => number): { letter: string; at: number; skipped: CitSkip[] } | null {
  const skipped: CitSkip[] = [];
  for (let at = name.length - 1; at >= 0; at--) {
    const ch = citFold(name[at].toLocaleLowerCase("uk"));
    if (!/[а-щьюяєії]/.test(ch) || skipped.some((s) => s.ch === ch)) continue;
    if (MUTE.includes(ch)) skipped.push({ ch, why: "mute" });
    else if (ch === now) skipped.push({ ch, why: "again" });
    else if (free(ch) < CIT.minFree) skipped.push({ ch, why: "few" });
    else return { letter: ch, at, skipped };
  }
  return null;
}

/** Летимо на схід? */
export const citEast = (from: LatLon, to: LatLon) => whereLon(to[1] - from[1]) > 0;
export const citDist = (km: number, area: CitArea) => Math.min(CIT.distMax, Math.round(km / CIT_SCALE[area].km / 10) * 10);

/** Коли що з'являється на табло, мс: рядки по одному, потім виліт переможця */
export function citBoard(rows: number) {
  const step = rows > 5 ? 1150 : 1450;
  const fly = 700 + rows * step + 900;
  return { row: (i: number) => 700 + i * step, fly, total: fly + 5200 };
}

const num = (n: number) => String(Math.round(n)).replace(/\B(?=(\d{3})+$)/g, "\u00a0");
export const citKm = (km: number) => `${num(km)}\u00a0км`;
