/** Типи гри «Абсурдна реклама», спільні для сервера і клієнта. */

export type AdPhase = "intro" | "roundIntro" | "invent" | "write" | "show" | "vote" | "result" | "scores" | "final";

export type AdVoiceId = "trailer" | "shop" | "chipmunk" | "macho" | "sleepy" | "robot" | "granny" | "sport";
export type AdMusicId = "pop" | "drama" | "tv90" | "folk" | "metal" | "lullaby" | "techno" | "jazz";

export interface AdVoice {
  id: AdVoiceId;
  emoji: string;
  name: string;
  /** Висота й темп голосу (множники) */
  pitch: number;
  rate: number;
  /** Який голос шукати: чоловічий чи жіночий */
  gender: "m" | "f";
  /** Фірмові фрази диктора перед і після ролика */
  before: string | null;
  after: string | null;
}

export const AD_VOICES: AdVoice[] = [
  { id: "trailer", emoji: "🎬", name: "Пафосний трейлер", pitch: 0.6, rate: 0.85, gender: "m", before: "У світі, де ніхто вже не вірить у дива…", after: "Скоро в усіх магазинах." },
  { id: "shop", emoji: "📞", name: "Телемагазин", pitch: 1.1, rate: 1.3, gender: "f", before: "Втомилися від звичайного життя?", after: "Але це ще не все! Дзвоніть просто зараз — і отримаєте другу таку саму безкоштовно!" },
  { id: "chipmunk", emoji: "🐿️", name: "Бурундук", pitch: 1.5, rate: 1.3, gender: "f", before: null, after: "Хі-хі-хі!" },
  { id: "macho", emoji: "💪", name: "Брутальний мачо", pitch: 0.55, rate: 0.9, gender: "m", before: "Слухай сюди.", after: "Справжні знають." },
  { id: "sleepy", emoji: "😴", name: "Сонний диктор", pitch: 0.85, rate: 0.72, gender: "m", before: "Добрий вечір… чи ранок… неважливо.", after: "Ну все, я спати." },
  { id: "robot", emoji: "🤖", name: "Робот із майбутнього", pitch: 0.5, rate: 1, gender: "f", before: "Увага. Людино.", after: "Опір марний. Купуйте." },
  { id: "granny", emoji: "👵", name: "Бабуся радить", pitch: 1.25, rate: 0.85, gender: "f", before: "Ой, дитинко, послухай мене.", after: "Бабуся поганого не порадить!" },
  { id: "sport", emoji: "📣", name: "Коментатор", pitch: 1.15, rate: 1.25, gender: "m", before: "Увага! Неймовірний момент!", after: "Го-о-ол! Тобто — купуйте!" },
];

export interface AdMusic {
  id: AdMusicId;
  emoji: string;
  name: string;
}

export const AD_MUSIC: AdMusic[] = [
  { id: "pop", emoji: "🎉", name: "Бадьорий поп" },
  { id: "drama", emoji: "🎻", name: "Епічний оркестр" },
  { id: "tv90", emoji: "📼", name: "Телемагазин 90-х" },
  { id: "folk", emoji: "🪗", name: "Народний хіт" },
  { id: "metal", emoji: "🤘", name: "Хеві-метал" },
  { id: "lullaby", emoji: "🧸", name: "Колискова" },
  { id: "techno", emoji: "💿", name: "Техно-бум" },
  { id: "jazz", emoji: "🎷", name: "Ліфтовий джаз" },
];

/** Талісмани бренду для ролика */
export const AD_MASCOTS = ["🦄", "🐸", "🦖", "🐷", "🦆", "🤡", "👽", "🧟", "🦔", "🐙", "🥔", "🧀", "🌭", "🚽", "🧦", "💩", "🦷", "🧙", "🐓", "🦀"];

export const getAdVoice = (id: string) => AD_VOICES.find((v) => v.id === id) ?? AD_VOICES[0];
export const getAdMusic = (id: string) => AD_MUSIC.find((m) => m.id === id) ?? AD_MUSIC[0];

export interface AdView {
  index: number;
  product: string;
  audience: string;
  slogan: string;
  /** Дрібний шрифт: диктор читає скоромовкою */
  fine: string;
  voice: AdVoiceId;
  music: AdMusicId;
  mascot: string;
  /** Хто вигадав продукт (null — гра) */
  client: string | null;
  /** Автор (лише в результатах; ролик гри — null) */
  author: string | null;
  /** Автор не встиг — ролик зробила гра, за нього не голосують */
  auto: boolean;
}

export interface AdResult extends AdView {
  voters: string[];
  points: number;
  best: boolean;
}

/** Розклад ролика від початку показу, мс */
export interface AdShowPlan {
  /** Коли диктор починає говорити (після вступу джингла) */
  speechAt: number;
  /** Коли звучить фінальний джингл */
  outroAt: number;
  /** Кінець ролика */
  end: number;
}

export interface AdAward {
  id: "votes" | "best";
  emoji: string;
  title: string;
  playerId: string;
  text: string;
}

export interface AdPublic {
  phase: AdPhase;
  round: number;
  totalRounds: number;
  multiplier: number;
  timer: { endsAt: number; duration: number } | null;
  serverNow: number;
  /** Ролики раунду в порядку показу (фази show, vote, result) */
  ads: AdView[];
  /** Який ролик зараз у ефірі */
  showIndex: number;
  plan: AdShowPlan | null;
  actors: string[];
  done: string[];
  votesEach: number;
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

export interface AdDraft {
  slogan: string;
  fine: string;
  voice: AdVoiceId;
  music: AdMusicId;
  mascot: string;
}

export interface AdPrivate {
  brief: AdBrief | null;
  /** Що вже надіслано (можна змінити, поки йде час) */
  draft: AdDraft | null;
  /** Свій ролик — за нього не голосують */
  mine: number | null;
  myVotes: number[];
  /** Вигаданий продукт для сусіда (другий раунд) */
  invention: { product: string | null; ideas: string[] } | null;
  error: string | null;
}

export type AdAction = { type: "reroll" } | ({ type: "submit" } & AdDraft) | { type: "vote"; index: number } | { type: "invent"; product: string };

export const AD_PRODUCT_MAX = 40;
/** Замовникові продукту — за кожен голос ролика × множник */
export const AD_CLIENT_POINTS = 150;
export const AD_SLOGAN_MAX = 140;
export const AD_FINE_MAX = 100;
/** За голос × множник */
export const AD_VOTE_POINTS = 500;
/** Найкращому ролику раунду × множник */
export const AD_BEST_BONUS = 300;

/** Розклад показу: однаковий на сервері (таймер) і клієнті (озвучка, анімації) */
export const AD_SHOW = {
  /** Вступ джингла до першого слова */
  intro: 2600,
  /** Мс на літеру при темпі 1 */
  perChar: 78,
  /** Дрібний шрифт читається з таким темпом */
  fineRate: 1.6,
  /** Пауза між головним текстом і дрібним шрифтом */
  fineGap: 500,
  /** Фінальний джингл з назвою */
  outro: 4200,
  /** Запас, якщо голос повільніший за оцінку */
  slack: 1500,
};

/** Що каже диктор: головний текст і дрібний шрифт */
export function adSpeech(ad: Pick<AdView, "product" | "audience" | "slogan" | "fine" | "voice">): { main: string; fine: string } {
  const v = getAdVoice(ad.voice);
  const end = (t: string) => (/[.!?…]$/.test(t.trim()) ? t.trim() : `${t.trim()}.`);
  const main = [v.before, `${ad.product} ${ad.audience}!`, end(ad.slogan), v.after].filter(Boolean).join(" ");
  return { main, fine: ad.fine.trim() ? `Дрібним шрифтом: ${end(ad.fine)}` : "" };
}

/** Розклад показу ролика: скільки звучить голос і коли фінальний джингл. speedDiv — GAME_SPEED на сервері */
export function adShowPlan(ad: Pick<AdView, "product" | "audience" | "slogan" | "fine" | "voice">, speedDiv = 1): AdShowPlan {
  const v = getAdVoice(ad.voice);
  const { main, fine } = adSpeech(ad);
  let t = AD_SHOW.intro;
  const speechAt = t;
  t += (main.length * AD_SHOW.perChar) / v.rate;
  if (fine) t += AD_SHOW.fineGap + (fine.length * AD_SHOW.perChar) / (v.rate * AD_SHOW.fineRate);
  t += AD_SHOW.slack;
  const outroAt = t;
  t += AD_SHOW.outro;
  const k = 1 / speedDiv;
  return { speechAt: Math.round(speechAt * k), outroAt: Math.round(outroAt * k), end: Math.round(t * k) };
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
