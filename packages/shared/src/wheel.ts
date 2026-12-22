/**
 * «Крути-верти»: на ТВ — барабан, загадка й табло з прихованим словом.
 * Гравці по черзі цілять барабаном з телефона: очки за літеру, бонуси, ризик і покарання.
 * Нажите можна сховати в сейф, а поки крутить хтось інший — готувати свою літеру на перехоплення.
 * Після трьох раундів — супергра: слово проявляється саме, відповідають усі одразу.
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
  /** Скринька: взяти очки чи відкрити */
  | "box"
  /** Гуртом: усі одночасно називають по літері */
  | "rush"
  /** Завдання-покарання: інші оцінюють */
  | "task"
  /** Гравець пише слово цілком */
  | "solve"
  /** Результат літери, слова чи завдання */
  | "result"
  | "roundEnd"
  | "scores"
  /** Пояснення супергри, сама супергра й розгадка */
  | "twist"
  | "super"
  | "superEnd"
  | "final";

export type WheelSectorKind =
  | "points"
  | "double"
  | "blitz"
  | "bankrupt"
  | "jackpot"
  | "lantern"
  | "thief"
  | "box"
  | "rush"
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
  bankrupt: { label: "💸", emoji: "💸", title: "Банкрут", text: "Усе, що не в сейфі, летить у джекпот. Хід переходить далі", tone: "sneaky" },
  jackpot: { label: "💎", emoji: "💎", title: "Джекпот", text: "Одна правильна літера — і весь джекпот твій", tone: "bonus" },
  lantern: { label: "🔦", emoji: "🔦", title: "Ліхтарик", text: "Обери будь-яку закриту клітинку — її відкриють", tone: "bonus" },
  thief: { label: "🦝", emoji: "🦝", title: "Злодюжка", text: "Цупиш до 400 очок у лідера раунду", tone: "bonus" },
  box: { label: "🎁", emoji: "🎁", title: "Скринька", text: "Візьми очки або ризикни й відкрий. Зал радить", tone: "bonus" },
  rush: { label: "📣", emoji: "📣", title: "Гуртом", text: "Усі разом називають по літері. Кожна влучна відкривається", tone: "bonus" },
  bomb: { label: "💣", emoji: "💣", title: "Бомба", text: "Усі суперники втрачають по 200 очок за раунд", tone: "bonus" },
  sport: { label: "🏋️", emoji: "🏋️", title: "Фізкульт-привіт!", text: "Виконай вправу — інші оцінять, чи чесно", tone: "task" },
  art: { label: "🎤", emoji: "🎤", title: "Артист", text: "Виступи — інші оцінять, чи зараховано", tone: "task" },
};

const sp = (kind: Exclude<WheelSectorKind, "points">): WheelSectorInfo => ({ kind, ...SPECIAL[kind] });

/**
 * Сектори барабана за годинниковою стрілкою, починаючи від стрілки. Сусідство — частина гри:
 * джекпот затиснуто між двома банкрутами, а тисяча стоїть одразу за ними.
 */
export const WHEEL_SECTORS: WheelSectorInfo[] = [
  pts(300),
  sp("sport"),
  pts(500),
  sp("lantern"),
  pts(200),
  sp("double"),
  pts(750),
  sp("box"),
  pts(150),
  sp("rush"),
  pts(400),
  sp("bankrupt"),
  sp("jackpot"),
  sp("bankrupt"),
  pts(1000),
  sp("art"),
  pts(250),
  sp("thief"),
  pts(600),
  sp("blitz"),
  pts(350),
  sp("bomb"),
];

/** Приціл: на скільки секторів барабан може схибити і з якою ймовірністю */
export const WHEEL_DRIFT: [number, number][] = [
  [0, 0.4],
  [-1, 0.22],
  [1, 0.22],
  [-2, 0.08],
  [2, 0.08],
];
/** Вогник прицілу обходить барабан за стільки мілісекунд */
export const WHEEL_AIM_LAP = 5000;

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
  bomb: 200,
  /** Джекпот: початкова сума й скільки додає кожна літера повз */
  jackpot: 1000,
  jackpotMiss: 100,
  /** Перехоплення: за літеру — половина сектора, а де суми немає — стільки */
  steal: 200,
  /** Назвали ту саму влучну літеру */
  unison: 50,
  /** «Гуртом»: за кожну відкриту літеру */
  rush: 150,
  /** Скринька: відступне; що всередині */
  boxOffer: 300,
  boxMoney: 1000,
  boxAll: 200,
  /** Супергра: за кожну ще закриту літеру; найшвидшій відповіді — ще й бонус */
  superLetter: 150,
  superFirst: 500,
  /** Завдання зараховано / халтура */
  taskOk: 200,
  taskFail: 200,
} as const;

/** Кінець раунду: що не в сейфі, переможець забирає повністю, решта — цю частку */
export const WHEEL_KEEP = 0.5;

/** Третій раунд: усі ставки вдвічі */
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
  | { kind: "letter"; by: string; letter: string | null; count: number; gained: number; double: boolean; jackpot: boolean; unison: string[] }
  /** Перехоплення: чужа літера повз, а ця — в точку */
  | { kind: "steal"; by: string; from: string; letter: string; count: number; gained: number }
  | { kind: "rush"; by: string; picks: { id: string; letter: string; count: number; gained: number }[] }
  | { kind: "safe"; by: string; amount: number }
  | { kind: "box"; by: string; opened: boolean; prize: WheelBoxPrize | null; delta: Record<string, number>; letter: string | null; text: string }
  | { kind: "lantern"; by: string; letter: string; count: number; gained: number }
  | { kind: "solve"; by: string; text: string; ok: boolean; gained: number }
  | { kind: "task"; by: string; ok: boolean; up: number; down: number; delta: number }
  | { kind: "sector"; by: string; sector: number; delta: Record<string, number>; text: string };

/** Що може бути в скриньці */
export type WheelBoxPrize = "money" | "double" | "letter" | "all" | "junk";

export interface WheelBoxView {
  by: string;
  offer: number;
  /** Поради залу: брати чи відкривати */
  take: string[];
  open: string[];
}

export interface WheelSuperView {
  /** Скільки зараз коштує правильна відповідь */
  worth: number;
  /** Хто вже відповів правильно (у порядку відповідей) */
  solved: { id: string; points: number }[];
  /** Скільки було хибних відповідей */
  misses: Record<string, number>;
}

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
  wheel: { angle: number; sector: number | null; spin: number; aim: number | null };
  /** Очки за поточний раунд (ще не в загальному рахунку): на руках і в сейфі */
  roundPts: Record<string, number>;
  safe: Record<string, number>;
  jackpot: number;
  /** Хто вже приготував літеру (на перехоплення або «Гуртом»); яку саме — таємниця */
  ready: string[];
  box: WheelBoxView | null;
  super: WheelSuperView | null;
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
  /** Своя літера на перехоплення */
  own: string | null;
  /** Супергра: до котрого часу (сервера) не можна відповідати після помилки; скільки вже зароблено */
  lockedUntil: number;
  superPoints: number | null;
}

export type WheelAction =
  /** aim — сектор, на якому спинився вогник прицілу */
  | { t: "spin"; aim?: number }
  /** Сховати очки раунду в сейф і віддати хід */
  | { t: "safe" }
  /** Своя літера: на перехоплення (чужий хід) або «Гуртом» (усі) */
  | { t: "own"; letter: string }
  /** Скринька: рішення гравця або порада залу */
  | { t: "box"; open: boolean }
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
