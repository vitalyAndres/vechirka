/** Типи гри «Вигадай!» (блеф-вікторина), спільні для сервера і клієнта. */

export type BluffPhase = "intro" | "roundIntro" | "write" | "choose" | "reveal" | "scores" | "final";

export interface BluffOption {
  id: string;
  text: string;
}

export interface BluffRevealStep {
  optionId: string;
  text: string;
  isTruth: boolean;
  /** Автори брехні; порожньо для правди або «брехні від гри» */
  authors: string[];
  /** Хто обрав цей варіант */
  choosers: string[];
  /** Хто з них заковтнув наживку цілком */
  sure: string[];
  /** Хто натиснув на ній «Регочу!» */
  laughs: string[];
  /** Очки за цей крок: playerId → бали */
  points: Record<string, number>;
}

export interface BluffPublic {
  phase: BluffPhase;
  round: number;
  totalRounds: number;
  multiplier: number;
  /** Номер питання загалом, з 1 */
  questionNumber: number;
  totalQuestions: number;
  /** word — у раунді дивних слів: саме слово, а text — «Слово» — це ______ */
  question: { text: string; category: string; word: string | null } | null;
  /** Таймер поточної фази (час сервера) */
  timer: { endsAt: number; duration: number } | null;
  /** Хто вже виконав дію в поточній фазі */
  done: string[];
  options: BluffOption[];
  reveal: { steps: BluffRevealStep[]; current: number; answer: string } | null;
  /** Бали, отримані за останнє питання */
  gained: Record<string, number>;
  /** Нагороди у фіналі */
  awards: BluffAward[];
  /** Час сервера в момент публікації — для синхронізації таймерів */
  serverNow: number;
}

export interface BluffAward {
  id: "liar" | "detective" | "gullible" | "comic";
  emoji: string;
  title: string;
  playerId: string;
  text: string;
}

/** Особистий підсумок питання (у фазах розкриття й рахунку) */
export interface BluffPersonalResult {
  gained: number;
  foundTruth: boolean;
  /** Чию брехню обрав гравець (автори); порожньо — правда, нічого або брехня гри */
  pickedAuthors: string[];
  /** Обрав «брехню від гри» */
  pickedHouse: boolean;
  /** Наживку заковтнуто цілком */
  sure: boolean;
  /** Скількох гравців обдурила його брехня */
  fooledCount: number;
  /** Скільки гравців реготало з його брехні */
  laughs: number;
}

export interface BluffPrivate {
  myLie: string | null;
  /** Варіант, який гравець не може обрати (його власна брехня) */
  myOptionId: string | null;
  myChoice: string | null;
  /** Скільки разів ще можна «заковтнути цілком» і чи зроблено це з цим вибором */
  sureLeft: number;
  sure: boolean;
  /** Варіант, з якого гравець регоче */
  myLaugh: string | null;
  /** Чи лишилась позичена наживка (раз на гру) і яку позичено для цього питання */
  hintLeft: boolean;
  hint: string | null;
  error: string | null;
  result: BluffPersonalResult | null;
}

export type BluffAction = { type: "lie"; text: string } | { type: "choose"; optionId: string; sure?: boolean } | { type: "laugh"; optionId: string } | { type: "hint" };

export const BLUFF_LIE_MAX = 40;
/** «Заковтнути цілком»: правда — подвійні бали, брехня — штраф × множник (його забирає автор брехні) */
export const BLUFF_SURE_TOKENS = 2;
export const BLUFF_SURE_FINE = 500;
/** «Регочу!»: раз на питання, бали × множник авторові найсмішнішої брехні — навіть якщо на неї ніхто не клюнув */
export const BLUFF_LAUGH = 100;
/** Раунд дивних слів */
export const BLUFF_WORD_ROUND = 2;

const NUMERAL =
  /^(-?\d[\d.,:/–-]*(-?\p{L}{1,3})?%?|один|одн(а|е|у|ого|ієї|ому|ій|им|ією)|дв(а|і|ох|ом|ома|оє|ічі)|об(идва|идві|ох)|тр(и|ьох|ьом|ьома|оє|ичі)|чотир(и|ьох|ьом|ма)|четверо|(п'ят|шіст|дев'ят|десят|[\p{L}']+надцят|двадцят|тридцят|п'ятдесят|шістдесят|сімдесят|вісімдесят)(ь|и|ьох|ьом|ьома|еро)|п'ятдесят|шістдесят|сімдесят|вісімдесят|шести|сім|семи|сімох|семеро|вісім|восьми|вісьмох|восьмеро|сорок|дев'яност[оа]|ст[оа]|двісті|двохсот|(три|чотири)ста|(трьох|чотирьох|п'ят|шіст|сім|вісім|дев'ят)сот|тисяч[аіу]?|мільйон(а|и|ів)?|мільярд(а|и|ів)?|нуль|нуля|пів|півтор[аи]|півтораста|пів(години|року|хвилини|дня|доби|метра|століття|мільйона)|половин[аиуі]|третин[аиуі]|чверт[ьі])$/u;
const PERCENT = /^(%|відсот(ок|ка|ки|ків|ками|ках)|процент(а|и|ів)?)$/u;
/** Одиниці й службові слова, що самі відповіді не роблять: «близько 22 годин», «три рази» */
const AROUND =
  /^(близько|приблизно|майже|понад|десь|до|від|та|і|й|з|із|цілих|десят(а|их)|сот(а|их)|раз(и|ів|у)?|секунд(а|и|у)?|хвилин(а|и|у)?|годин(а|и|у)?|день|дн(і|ів|я)|д(оба|оби|обу|іб)|тиж(день|ні|нів|ня)|місяц(ь|і|ів|я)|рік|рок(и|ів|у)|літ|століт(тя|ь)|((кіло|санти|мілі)?метр(а|и|ів)?)|км|м|см|мм|(кіло)?грам(а|и|ів)?|кг|г|т|тонн(а|и|у)?|літр(а|и|ів)?|л|градус(а|и|ів)?|°c?|долар(а|и|ів)?|гривень|грн|євро|штук(а|и|у)?|осіб|людей)$/u;

/** Відповідь — число, частка чи відсоток. Такі питання для «Вигадай!» не годяться: брехати цифрами нецікаво */
export function isNumberAnswer(answer: string): boolean {
  const words = answer
    .toLocaleLowerCase("uk")
    .replace(/[’ʼ`]/g, "'")
    .replace(/(\d)\s*%/g, "$1 %")
    .replace(/[«»"!?()]|[.,](?=\s|$)/g, " ")
    // «тридцять-сорок», «5–7»
    .replace(/(\p{L})[-–—](\p{L})/gu, "$1 $2")
    .split(/\s+/)
    .filter((w) => w && !/^[–—-]$/.test(w));
  // «одне одного» — не лік
  if (words.length === 2 && words.every((w) => /^од(ин|н)/u.test(w))) return false;
  return words.some((w) => NUMERAL.test(w) || PERCENT.test(w)) && words.every((w) => NUMERAL.test(w) || PERCENT.test(w) || AROUND.test(w));
}
