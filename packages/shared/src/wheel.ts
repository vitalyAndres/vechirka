/**
 * «Крути-верти»: на ТВ — барабан, загадка й табло з прихованим словом.
 * Гравці по черзі крутять барабан з телефона: очки за літеру, бонуси, підлянки й покарання
 * (присідання, планка, пісня…). Хто відкрив останню літеру або назвав слово — виграє раунд.
 */

export type WheelPhase =
  | "intro"
  | "roundIntro"
  /** Хід гравця: крутити барабан або назвати слово */
  | "spin"
  /** Барабан крутиться */
  | "spinning"
  /** Подія сектора (банкрут, злодюжка, бомба…) */
  | "event"
  /** Назвати літеру */
  | "letter"
  /** «Ліхтарик»: обрати клітинку, яку відкрити */
  | "lantern"
  /** Завдання-покарання: інші оцінюють */
  | "task"
  /** Гравець пише слово цілком */
  | "solve"
  /** Результат літери, слова чи завдання */
  | "result"
  | "roundEnd"
  | "scores"
  | "final";

export type WheelSectorKind =
  | "points"
  | "double"
  | "blitz"
  | "bankrupt"
  | "zero"
  | "lantern"
  | "thief"
  | "gift"
  | "bomb"
  | "sport"
  | "art";

export interface WheelSectorInfo {
  kind: WheelSectorKind;
  /** Очки за кожну відкриту літеру (для points і blitz) */
  value?: number;
  /** Що написано на секторі */
  label: string;
  emoji: string;
  title: string;
  text: string;
  /** Бонус (зелений), підлянка (червоний) чи покарання (фіолетовий) — для кольору й ведучого */
  tone: "points" | "bonus" | "sneaky" | "task";
}

const pts = (value: number): WheelSectorInfo => ({
  kind: "points",
  value,
  label: String(value),
  emoji: "",
  title: `${value} очок`,
  text: `Назви літеру: ${value} за кожну таку в слові`,
  tone: "points",
});

const SPECIAL: Record<Exclude<WheelSectorKind, "points">, Omit<WheelSectorInfo, "kind">> = {
  double: { label: "×2", emoji: "✖️", title: "Подвоєння", text: "Вгадаєш літеру — очки за раунд подвоюються (або хоч по 200 за літеру)", tone: "bonus" },
  blitz: { value: 1000, label: "1000⚡", emoji: "⚡", title: "Бліц", text: "1000 за літеру, але на роздуми — лічені секунди", tone: "bonus" },
  bankrupt: { label: "💸", emoji: "💸", title: "Банкрут", text: "Очки за раунд згоряють, хід переходить далі", tone: "sneaky" },
  zero: { label: "0", emoji: "🕳️", title: "Пусто", text: "Нічого не сталося. Хід переходить далі", tone: "sneaky" },
  lantern: { label: "🔦", emoji: "🔦", title: "Ліхтарик", text: "Обери будь-яку закриту клітинку — її відкриють", tone: "bonus" },
  thief: { label: "🦝", emoji: "🦝", title: "Злодюжка", text: "Цупиш до 400 очок у лідера раунду", tone: "bonus" },
  gift: { label: "🎁", emoji: "🎁", title: "Щедрість", text: "Віддаєш 300 своїх очок тому, у кого найменше", tone: "sneaky" },
  bomb: { label: "💣", emoji: "💣", title: "Бомба", text: "Усі суперники втрачають по 200 очок за раунд", tone: "bonus" },
  sport: { label: "🏋️", emoji: "🏋️", title: "Фізкульт-привіт!", text: "Виконай вправу — інші оцінять, чи чесно", tone: "task" },
  art: { label: "🎤", emoji: "🎤", title: "Артист", text: "Виступи — інші оцінять, чи зараховано", tone: "task" },
};

const sp = (kind: Exclude<WheelSectorKind, "points">): WheelSectorInfo => ({ kind, ...SPECIAL[kind] });

/** Сектори барабана за годинниковою стрілкою, починаючи від стрілки вгорі */
export const WHEEL_SECTORS: WheelSectorInfo[] = [
  pts(300),
  sp("sport"),
  pts(500),
  sp("bankrupt"),
  pts(200),
  sp("double"),
  pts(750),
  sp("lantern"),
  pts(150),
  sp("art"),
  pts(1000),
  sp("zero"),
  pts(400),
  sp("thief"),
  pts(250),
  sp("gift"),
  pts(600),
  sp("blitz"),
  pts(350),
  sp("bomb"),
  pts(100),
  sp("sport"),
];

export const WHEEL_POINTS = {
  /** Переможцеві раунду */
  roundWin: 1000,
  /** Назвав слово: за кожну ще закриту літеру */
  solveLetter: 100,
  /** Відгадка в кишені: за кожну літеру, закриту в мить, коли її сховали */
  pocket: 100,
  /** «Ліхтарик»: за кожну відкриту літеру */
  lantern: 100,
  thief: 400,
  gift: 300,
  bomb: 200,
  /** Завдання зараховано / халтура */
  taskOk: 200,
  taskFail: 200,
} as const;

/** Фінальний раунд: усі ставки вдвічі */
export const WHEEL_FINAL_MULT = 2;

export const WHEEL_ALPHABET = [..."АБВГҐДЕЄЖЗИІЇЙКЛМНОПРСТУФХЦЧШЩЬЮЯ"];

export const WHEEL_SOLVE_MAX = 40;

export type WheelMode = "clue" | "blind";

export interface WheelRoundView {
  number: number;
  total: number;
  category: string;
  /** Загадка; null — режим «Без загадки» */
  clue: string | null;
  /** Літера, яку ведучий подарував на старті раунду (режим «Без загадки») */
  gift: string | null;
  /** Множник ставок (фінал — ×2) */
  mult: number;
}

export interface WheelTaskView {
  by: string;
  kind: "sport" | "art";
  emoji: string;
  text: string;
  /** Хто зарахував і хто вважає халтурою */
  up: string[];
  down: string[];
  /** Виконавець натиснув «Готово» */
  done: boolean;
}

export type WheelLast =
  | { kind: "letter"; by: string; letter: string | null; count: number; gained: number; double: boolean }
  | { kind: "lantern"; by: string; letter: string; count: number; gained: number }
  | { kind: "solve"; by: string; text: string; ok: boolean; gained: number }
  | { kind: "task"; by: string; ok: boolean; up: number; down: number; delta: number }
  | { kind: "sector"; by: string; sector: number; delta: Record<string, number>; text: string };

export interface WheelAward {
  id: string;
  emoji: string;
  title: string;
  playerId: string;
  text: string;
}

export interface WheelPublic {
  phase: WheelPhase;
  serverNow: number;
  timer: { endsAt: number; duration: number } | null;
  round: WheelRoundView | null;
  /** Табло: відкрита літера, або null — ще закрита. Пробіли, дефіси й апострофи відкриті одразу. */
  board: (string | null)[];
  /** Названі літери (і влучні, і ні) */
  used: string[];
  /** Чий хід */
  turn: string | null;
  /** Барабан: повний кут повороту (градуси, накопичується), сектор і номер обертання */
  wheel: { angle: number; sector: number | null; spin: number };
  /** Очки за поточний раунд (ще не в загальному рахунку) */
  roundPts: Record<string, number>;
  task: WheelTaskView | null;
  last: WheelLast | null;
  /** Хто вже сховав відгадку в кишеню; що там було — видно в кінці раунду */
  pockets: string[];
  pocketResults: { id: string; text: string; ok: boolean; gained: number }[];
  /** Кінець раунду: слово й переможець */
  answer: string | null;
  winner: string | null;
  /** Бали за раунд (екран рахунку) */
  gained: Record<string, number>;
  awards: WheelAward[];
}

export interface WheelPrivate {
  /** Своя відгадка в кишені й скільки вона дасть, якщо правильна */
  pocket: { text: string; points: number } | null;
}

export type WheelAction =
  | { t: "spin"; power?: number }
  | { t: "letter"; letter: string }
  | { t: "lantern"; index: number }
  | { t: "solve" }
  | { t: "word"; text: string }
  /** Не свій хід: сховати відгадку в кишеню — одна на раунд */
  | { t: "pocket"; text: string }
  | { t: "done" }
  | { t: "vote"; ok: boolean };

export interface WheelWordData {
  category: string;
  /** Загадка-підказка: описує слово, не називаючи його */
  clue: string;
  word: string;
}

/** Літера, яку треба відгадувати (решта — пробіли, дефіси, апострофи — відкрита одразу) */
export function isWheelLetter(ch: string) {
  return WHEEL_ALPHABET.includes(ch.toUpperCase());
}

/** Нормалізація для перевірки слова: регістр, апострофи, дефіси, пробіли */
export function normalizeWheel(s: string) {
  return s
    .toUpperCase()
    .normalize("NFC")
    .replace(/[’ʼ'`´"«»\-–—\s.,!?]/g, "");
}
