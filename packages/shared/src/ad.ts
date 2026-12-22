/**
 * «Абсурдна реклама»: три раунди — три різні способи зняти ролик.
 *  1. Естафета: кожен ролик по черзі дописують троє — біда, порятунок, дрібний шрифт.
 *  2. Замовник: продукт вигадує сусід, він же наприкінці міняє в слогані одне слово.
 *  3. Фінал: усі продають той самий хіт, але кожен — у своєму жанрі.
 * Під час рекламної паузи глядачі не голосують, а кидають у касу купюри — просто поки йде ролик.
 */

export type AdPhase =
  | "intro"
  | "roundIntro"
  /** Естафета: кожен дописує свою частину чужого ролика (крок — у step) */
  | "relay"
  /** Вигадати продукт сусідові */
  | "invent"
  | "write"
  /** Замовник міняє одне слово */
  | "edit"
  | "show"
  /** Розпродаж: останній шанс витратити решту */
  | "sale"
  | "result"
  | "scores"
  | "final";

export type AdFormat = "relay" | "client" | "finale";
export const AD_FORMATS: AdFormat[] = ["relay", "client", "finale"];

export type AdVoiceId = "trailer" | "shop" | "chipmunk" | "macho" | "sleepy" | "robot" | "granny" | "sport";
export type AdMusicId = "pop" | "drama" | "tv90" | "folk" | "metal" | "lullaby" | "techno" | "jazz";
export type AdActorId = "granny" | "boss" | "cat" | "alien" | "bear" | "knight" | "robot" | "diva";

export interface AdVoice {
  id: AdVoiceId;
  emoji: string;
  name: string;
  /** Висота й темп голосу (множники) */
  pitch: number;
  rate: number;
  /** Який голос шукати: чоловічий чи жіночий */
  gender: "m" | "f";
  /** Як диктор виводить продукт на сцену і чим закінчує */
  lead: string;
  after: string;
}

export const AD_VOICES: AdVoice[] = [
  { id: "trailer", emoji: "🎬", name: "Пафосний трейлер", pitch: 0.6, rate: 0.85, gender: "m", lead: "Та одного дня з'явилося це.", after: "Скоро в усіх під'їздах." },
  { id: "shop", emoji: "📞", name: "Телемагазин", pitch: 1.1, rate: 1.3, gender: "f", lead: "Годі це терпіти! Зустрічайте:", after: "Дзвоніть просто зараз! І потім теж дзвоніть!" },
  { id: "chipmunk", emoji: "🐿️", name: "Бурундук", pitch: 1.5, rate: 1.3, gender: "f", lead: "Ой-ой-ой! А ось і", after: "Хі-хі-хі!" },
  { id: "macho", emoji: "💪", name: "Брутальний мачо", pitch: 0.55, rate: 0.9, gender: "m", lead: "Слухай сюди.", after: "Справжні знають." },
  { id: "sleepy", emoji: "😴", name: "Сонний диктор", pitch: 0.85, rate: 0.75, gender: "m", lead: "Ну… ось вам.", after: "Усе, я спати." },
  { id: "robot", emoji: "🤖", name: "Робот із майбутнього", pitch: 0.5, rate: 1, gender: "f", lead: "Проблему знайдено. Рішення:", after: "Опір марний. Купуйте." },
  { id: "granny", emoji: "👵", name: "Бабуся радить", pitch: 1.25, rate: 0.85, gender: "f", lead: "Ой, дитинко, візьми ось.", after: "І шапку вдягни!" },
  { id: "sport", emoji: "📣", name: "Коментатор", pitch: 1.15, rate: 1.25, gender: "m", lead: "І тут на поле виходить гравець заміни!", after: "Го-о-ол! Тобто — купуйте!" },
];

export interface AdMusic {
  id: AdMusicId;
  emoji: string;
  name: string;
  /** Де знімають: музика й декорація йдуть парою */
  place: string;
}

export const AD_MUSIC: AdMusic[] = [
  { id: "pop", emoji: "🎉", name: "Бадьорий поп", place: "Студія" },
  { id: "drama", emoji: "🎻", name: "Епічний оркестр", place: "Гори" },
  { id: "tv90", emoji: "📼", name: "Телемагазин 90-х", place: "Диван" },
  { id: "folk", emoji: "🪗", name: "Народний хіт", place: "Село" },
  { id: "metal", emoji: "🤘", name: "Хеві-метал", place: "Сцена" },
  { id: "lullaby", emoji: "🧸", name: "Колискова", place: "Спальня" },
  { id: "techno", emoji: "💿", name: "Техно-бум", place: "Неон" },
  { id: "jazz", emoji: "🎷", name: "Ліфтовий джаз", place: "Ліфт" },
];

export const AD_ACTORS: { id: AdActorId; name: string }[] = [
  { id: "granny", name: "Бабуся" },
  { id: "boss", name: "Начальник" },
  { id: "cat", name: "Кіт" },
  { id: "alien", name: "Прибулець" },
  { id: "bear", name: "Ведмідь" },
  { id: "knight", name: "Лицар" },
  { id: "robot", name: "Робот" },
  { id: "diva", name: "Зірка" },
];

/** Жанр фіналу: свій початок, кінець, голос і декорація */
export interface AdGenre {
  id: string;
  emoji: string;
  title: string;
  before: string;
  after: string;
  voice: AdVoiceId;
  music: AdMusicId;
}

export const AD_GENRES: AdGenre[] = [
  { id: "horror", emoji: "🔪", title: "Фільм жахів", before: "Вам казали не відчиняти комору. А там — воно.", after: "Озирніться.", voice: "trailer", music: "drama" },
  { id: "soap", emoji: "🌹", title: "Мильна опера", before: "Рамоно, я не можу більше мовчати! Моє серце належить не тобі. Моє серце — це", after: "Далі буде. Ще двісті серій.", voice: "granny", music: "jazz" },
  { id: "news", emoji: "🚨", title: "Термінові новини", before: "Перериваємо ефір! На вулицях міста помічено:", after: "Залишайтеся вдома.", voice: "sport", music: "techno" },
  { id: "nature", emoji: "🌿", title: "У світі тварин", before: "Тихо, не сполохайте. Перед нами, у дикій природі,", after: "Природа теж не в захваті.", voice: "sleepy", music: "lullaby" },
  { id: "election", emoji: "🗳️", title: "Передвиборча агітація", before: "Усі обіцяють. А хто робить? Наш кандидат —", after: "Голосуй серцем. Плати карткою.", voice: "macho", music: "folk" },
  { id: "flight", emoji: "✈️", title: "Оголошення в літаку", before: "Шановні пасажири! У разі аварійної посадки під вашим кріслом —", after: "Парашутів, на жаль, немає.", voice: "shop", music: "jazz" },
  { id: "cooking", emoji: "🍳", title: "Кулінарне шоу", before: "Беремо сковорідку, дрібку солі й головний інгредієнт —", after: "Смачного! Швидка вже їде.", voice: "granny", music: "folk" },
  { id: "sorry", emoji: "🎥", title: "Публічне вибачення", before: "Прошу вибачення в усіх, кого це зачепило. Причина всьому —", after: "Коментарі вимкнено.", voice: "sleepy", music: "lullaby" },
  { id: "kids", emoji: "🎈", title: "Дитячий ранок", before: "Діти, а хто це до нас завітав? Правильно! Це", after: "А тепер усі дружно плачемо!", voice: "chipmunk", music: "pop" },
  { id: "future", emoji: "🛸", title: "Послання з майбутнього", before: "Людства більше немає. Уціліло тільки одне —", after: "У вас лишилося дев'ять хвилин.", voice: "robot", music: "techno" },
  { id: "match", emoji: "🏟️", title: "Фінал чемпіонату", before: "Остання хвилина! Нічия! І на полі раптом —", after: "Трибуни ридають!", voice: "sport", music: "metal" },
  { id: "couch", emoji: "🛋️", title: "Нічний телемагазин", before: "Третя ночі, ви не спите, і ми це знаємо. Для вас —", after: "Ми бачимо, що ви досі дивитесь.", voice: "shop", music: "tv90" },
];

export const getAdVoice = (id: string) => AD_VOICES.find((v) => v.id === id) ?? AD_VOICES[0];
export const getAdMusic = (id: string) => AD_MUSIC.find((m) => m.id === id) ?? AD_MUSIC[0];
export const getAdGenre = (id: string | null | undefined) => AD_GENRES.find((g) => g.id === id) ?? null;

/** Що дописує гравець в естафеті */
export type AdRelayStep = 0 | 1 | 2;
export type AdRole = "problem" | "slogan" | "fine" | "author" | "client";

export interface AdCredit {
  id: string;
  role: AdRole;
  /** Скільки балів приносить одна купюра (без множника) */
  rate: number;
}

/** Правка замовника: котре слово слогана замінено */
export interface AdEdit {
  word: number;
  from: string;
}

export interface AdView {
  index: number;
  product: string;
  /** «для …»; у фіналі — порожньо */
  audience: string;
  problem: string;
  /** Уже з правкою замовника */
  slogan: string;
  edit: AdEdit | null;
  /** Дрібний шрифт: диктор читає скоромовкою */
  fine: string;
  voice: AdVoiceId;
  music: AdMusicId;
  actor: AdActorId;
  genre: string | null;
  /** Стислий монтаж для великої компанії: без фірмової прикінцівки диктора */
  short?: boolean;
  /** Скільки купюр у касі ролика */
  cash: number;
  /** Хто це зробив — лише в результатах, доти порожньо */
  credits: AdCredit[];
}

export interface AdResult extends AdView {
  /** Хто скільки купюр кинув */
  buyers: Record<string, number>;
  hit: boolean;
}

/** Розклад ролика від початку показу, мс */
export interface AdShowPlan {
  /** Коли диктор починає говорити (біда) */
  speechAt: number;
  /** Коли на сцені з'являється продукт */
  productAt: number;
  sloganAt: number;
  fineAt: number;
  /** Коли звучить фінальний джингл */
  outroAt: number;
  /** Кінець ролика */
  end: number;
}

export interface AdAward {
  id: "money" | "hits" | "spender" | "editor";
  emoji: string;
  title: string;
  playerId: string;
  text: string;
}

export interface AdPay {
  n: number;
  by: string;
  ad: number;
}

export interface AdPublic {
  phase: AdPhase;
  round: number;
  totalRounds: number;
  format: AdFormat;
  /** Крок естафети: 0 — біда, 1 — порятунок, 2 — дрібний шрифт і зйомка */
  step: AdRelayStep;
  multiplier: number;
  timer: { endsAt: number; duration: number } | null;
  serverNow: number;
  /** Що зараз рекламують: упаковки на ТВ, поки всі пишуть */
  products: string[];
  /** Ролики раунду в порядку показу (фази show, sale, result) */
  ads: AdView[];
  /** Який ролик зараз у ефірі */
  showIndex: number;
  plan: AdShowPlan | null;
  /** Останні кинуті купюри — для анімації */
  pays: AdPay[];
  actors: string[];
  done: string[];
  results: AdResult[];
  gained: Record<string, number>;
  awards: AdAward[];
}

export interface AdBrief {
  product: string;
  audience: string;
  /** Замовник — гравець, що вигадав продукт */
  client: string | null;
  /** Скільки разів ще можна взяти інший бриф */
  rerolls: number;
}

export interface AdCast {
  voice: AdVoiceId;
  music: AdMusicId;
  actor: AdActorId;
}

export interface AdDraft extends AdCast {
  problem: string;
  slogan: string;
  fine: string;
  genre: string | null;
}

export interface AdPrivate {
  brief: AdBrief | null;
  /** Що вже написали попередні в естафеті */
  before: { problem?: string; slogan?: string };
  /** Що надіслано (можна змінити, поки йде час) */
  draft: AdDraft | null;
  /** Готові підказки, якщо нічого не спадає на думку */
  ideas: string[];
  /** Фінал: з яких жанрів обирати */
  genres: string[];
  /** Вигаданий продукт для сусіда */
  invention: { product: string | null; ideas: string[] } | null;
  /** Правка: слоган по словах; sent — уже вирішено */
  edit: { product: string; words: string[]; word: number | null; to: string; sent: boolean } | null;
  /** Ролики, до яких доклав рук */
  mine: number[];
  /** За ці ролики платити не можна: вони лише твої */
  closed: number[];
  wallet: number;
  spent: Record<number, number>;
  error: string | null;
}

export type AdAction =
  | { type: "reroll" }
  | ({ type: "submit" } & Partial<AdDraft>)
  | { type: "invent"; product: string }
  /** word === null — затвердити без правок */
  | { type: "edit"; word: number | null; to: string }
  | { type: "pay"; index: number }
  /** Розпродаж: решту лишаю собі (вона згорить) */
  | { type: "leave" };

export const AD_PRODUCT_MAX = 40;
export const AD_PROBLEM_MAX = 80;
export const AD_SLOGAN_MAX = 110;
export const AD_FINE_MAX = 80;
export const AD_WORD_MAX = 24;

/** Купюр на рекламну паузу і скільки щонайбільше можна кинути в один ролик */
export const AD_WALLET = 5;
export const AD_PER_AD = 3;
/** Номінал купюри на екрані */
export const AD_BILL = 100;
/** Скільки балів приносить купюра: авторові, учасникові естафети, замовникові */
export const AD_RATE = { author: 100, relay: 50, client: 50 } as const;
/** Хіт продажів: ще стільки «ставок» кожному, хто його робив */
export const AD_HIT_BILLS = 3;
/** Кешбек глядачам: за кожну купюру, кинуту в хіт */
export const AD_CASHBACK = 50;

/** Від скількох роликів у паузі монтаж стислий */
export const AD_SHORT_FROM = 6;

/** Розклад показу: однаковий на сервері (таймер) і клієнті (озвучка, анімації) */
export const AD_SHOW = {
  /** Вступ джингла до першого слова */
  intro: 1500,
  /** Мс на літеру при темпі 1 */
  perChar: 74,
  /** Дрібний шрифт читається з таким темпом */
  fineRate: 1.6,
  /** Пауза між головним текстом і дрібним шрифтом */
  fineGap: 350,
  /** Фінальний джингл з назвою */
  outro: 3600,
  /** Запас, якщо голос повільніший за оцінку */
  slack: 1200,
};

type Script = Pick<AdView, "product" | "audience" | "problem" | "slogan" | "fine" | "voice" | "genre" | "short">;

const dot = (t: string) => (/[.!?…:,—]$/.test(t.trim()) ? t.trim() : `${t.trim()}.`);

/** Що каже диктор, по кадрах */
export function adScript(ad: Script) {
  const v = getAdVoice(ad.voice);
  const g = getAdGenre(ad.genre);
  return {
    problem: g ? g.before : dot(ad.problem),
    product: `${g ? "" : `${v.lead} `}${ad.product}${ad.audience ? ` ${ad.audience}` : ""}!`,
    slogan: `${dot(ad.slogan)}${g ? ` ${g.after}` : ad.short ? "" : ` ${v.after}`}`,
    fine: ad.fine.trim() ? dot(ad.fine) : "",
  };
}

/** Розклад показу ролика. speedDiv — GAME_SPEED на сервері */
export function adShowPlan(ad: Script, speedDiv = 1): AdShowPlan {
  const { rate } = getAdVoice(ad.voice);
  const s = adScript(ad);
  const say = (t: string, k = 1) => (t.length * AD_SHOW.perChar) / (rate * k);
  const speechAt = AD_SHOW.intro;
  const productAt = speechAt + say(s.problem);
  const sloganAt = productAt + say(s.product);
  const fineAt = sloganAt + say(s.slogan) + (s.fine ? AD_SHOW.fineGap : 0);
  const outroAt = fineAt + say(s.fine, AD_SHOW.fineRate) + AD_SHOW.slack;
  const f = (t: number) => Math.round(t / speedDiv);
  return { speechAt: f(speechAt), productAt: f(productAt), sloganAt: f(sloganAt), fineAt: f(fineAt), outroAt: f(outroAt), end: f(outroAt + AD_SHOW.outro) };
}

/** Замінити слово слогана, зберігши розділові знаки й велику літеру */
export function adReplaceWord(slogan: string, index: number, to: string): { slogan: string; from: string } | null {
  const words = slogan.split(/\s+/).filter(Boolean);
  const m = words[index]?.match(/^([^\p{L}\p{N}]*)(.*?)([^\p{L}\p{N}]*)$/su);
  if (!m || !m[2] || !to.trim()) return null;
  const [, pre, from, post] = m;
  const upper = from[0] !== from[0].toLocaleLowerCase("uk");
  const next = upper ? to.trim().charAt(0).toLocaleUpperCase("uk") + to.trim().slice(1) : to.trim();
  words[index] = `${pre}${next}${post}`;
  return { slogan: words.join(" "), from };
}

/** Склади для джингла: «Бе-тон-ні ваф-лі» — по одній ноті на склад */
export function adSyllables(text: string, max = 10): string[] {
  const vowels = /[аеєиіїоуюяaeiouy]/i;
  const out: string[] = [];
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const parts: string[] = [];
    let cur = "";
    for (const ch of word) {
      cur += ch;
      if (vowels.test(ch)) {
        parts.push(cur);
        cur = "";
      }
    }
    if (cur) {
      if (parts.length) parts[parts.length - 1] += cur;
      else parts.push(cur);
    }
    // Збіг приголосних: першу віддаємо попередньому складу («ваф-лі»)
    for (let i = 1; i < parts.length; i++) {
      const m = parts[i].match(/^([^аеєиіїоуюяaeiouy'ʼ]{2,})/i);
      if (m) {
        parts[i - 1] += m[1][0];
        parts[i] = parts[i].slice(1);
      }
    }
    out.push(...parts);
  }
  return out.slice(0, max);
}
