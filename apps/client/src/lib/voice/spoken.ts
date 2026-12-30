import { ONE_ACC_F, cardinal, ordinal, plural, type Case, type Gender, type OrdForm } from "./numbers";

/**
 * Текст з екрана → текст для голосу. Очі самі розуміють «+300», «3-й», «18+» і «Alex»,
 * а синтезатор на них спотикається. Тут усе це стає звичайними українськими словами.
 */

// ---------- Числа ----------

/** Одиниці виміру: рід і форми для 1, 2–4, 5+ та дробу */
const UNITS: Record<string, [Gender, string, string, string, string]> = {
  "%": ["m", "відсоток", "відсотки", "відсотків", "відсотка"],
  "₴": ["f", "гривня", "гривні", "гривень", "гривні"],
  грн: ["f", "гривня", "гривні", "гривень", "гривні"],
  $: ["m", "долар", "долари", "доларів", "долара"],
  "€": ["m", "євро", "євро", "євро", "євро"],
  "°C": ["m", "градус", "градуси", "градусів", "градуса"],
  "°": ["m", "градус", "градуси", "градусів", "градуса"],
  "км/год": ["m", "кілометр на годину", "кілометри на годину", "кілометрів на годину", "кілометра на годину"],
  "км/с": ["m", "кілометр за секунду", "кілометри за секунду", "кілометрів за секунду", "кілометра за секунду"],
  "м/с": ["m", "метр за секунду", "метри за секунду", "метрів за секунду", "метра за секунду"],
  км: ["m", "кілометр", "кілометри", "кілометрів", "кілометра"],
  м: ["m", "метр", "метри", "метрів", "метра"],
  "м²": ["m", "квадратний метр", "квадратні метри", "квадратних метрів", "квадратного метра"],
  "км²": ["m", "квадратний кілометр", "квадратні кілометри", "квадратних кілометрів", "квадратного кілометра"],
  см: ["m", "сантиметр", "сантиметри", "сантиметрів", "сантиметра"],
  мм: ["m", "міліметр", "міліметри", "міліметрів", "міліметра"],
  кг: ["m", "кілограм", "кілограми", "кілограмів", "кілограма"],
  г: ["m", "грам", "грами", "грамів", "грама"],
  т: ["f", "тонна", "тонни", "тонн", "тонни"],
  л: ["m", "літр", "літри", "літрів", "літра"],
  мл: ["m", "мілілітр", "мілілітри", "мілілітрів", "мілілітра"],
  с: ["f", "секунда", "секунди", "секунд", "секунди"],
  сек: ["f", "секунда", "секунди", "секунд", "секунди"],
  хв: ["f", "хвилина", "хвилини", "хвилин", "хвилини"],
  год: ["f", "година", "години", "годин", "години"],
  ч: ["f", "година", "години", "годин", "години"],
  млрд: ["m", "мільярд", "мільярди", "мільярдів", "мільярда"],
  млн: ["m", "мільйон", "мільйони", "мільйонів", "мільйона"],
  тис: ["f", "тисяча", "тисячі", "тисяч", "тисячі"],
};
const UNIT_RE = Object.keys(UNITS)
  .sort((a, b) => b.length - a.length)
  .map((u) => u.replace(/[$/]/g, "\\$&"))
  .join("|");

/** Закінчення після дефіса: «3-й», «2-га», «5-го» */
const SUFFIX: [RegExp, OrdForm][] = [
  [/^(?:ий|ій|й)$/, "m"],
  [/^(?:ша|га|тя|та|ма|а|я)$/, "f"],
  [/^(?:ше|ге|тє|те|ме|е|є)$/, "n"],
  [/^(?:шого|того|го)$/, "gen"],
  [/^(?:шої|ої|ї)$/, "genf"],
  [/^(?:шому|ому|му)$/, "locm"],
  [/^(?:шу|гу|тю|ту|му|у|ю)$/, "accf"],
  [/^(?:ті|ні|мі|і)$/, "pl"],
  [/^(?:тих|их)$/, "genpl"],
];

/** Слова, перед якими число — порядкове: «у 2 раунді» = «у другому раунді» */
const ORDINAL_NOUNS: Record<string, OrdForm> = {
  раунду: "gen", раунді: "locm", раундом: "insm",
  розділу: "gen", розділі: "locm",
  туру: "gen", турі: "locm",
  року: "gen", році: "locm", рік: "m", роком: "insm",
  місце: "n", місці: "locm",
  століття: "gen", столітті: "locm",
  поверсі: "locm", поверху: "gen", поверх: "m",
  рівень: "m", рівня: "gen", рівні: "locm",
  хвилині: "datf", годині: "datf", секунді: "datf",
};

/** Однина після «2», «5»… буває лише в порядкового: «3 раунд» = «третій раунд» */
const ORDINAL_ONE = /^(?:раунд|розділ|тур|етап|сезон|матч|хід|ряд|приз|номер|виступ|батл)$/;

const FEM_CONSONANT = /(?:ніч|річ|відповідь|мить|роль|кість|область|подорож|сіль|пісень)$/;
/** Основи жіночих слів у формі «2 …и / …і»: для них «дві», для решти «два» */
const FEM_FEW =
  /^(?:хвилин|секунд|годин|гр[аи]|карт|спроб|літер|букв|рук|ног|команд|ставк|підказк|підстав|купюр|кульк|фішк|сторін|сторон|історі|помилк|пар[аи]|точк|зірк|пісн|реч[іе]|ноч[іе]|відповід|рол|мит[іь]|дошк|шашк|кнопк|частин|половин|тисяч|гривн|копійк|перемог|поразк|нагород|петард|банк[аи]|квітк|монет|скрин|книжк|казк|фраз|цифр|шайб|лунк|порці|версі|фотографі|світлин|людин|особ|жінк|кішк|картин|картк|склянк|пляшк|чарк|бочк|полиц|вулиц|країн|столиц|оцінк|сцен|доб[иа]|петл|хиб|ракет|мін[иа]|куп|дірк|кімнат|бабус|деталі|миш|вівц|овець|спроб|битв|ложк|тарілк|інструкці|порад|приманк|аварі|несправност)/;

const GEN_PREP = /(?:^|[^\p{L}])(?:з|із|зі|від|до|після|без|біля|близько|для|серед|крім|протягом|замість|більше|менше|більш|менш|довше|не більше|кожного з)\s+$/iu;
const LOC_PREP = /(?:^|[^\p{L}])(?:у|в|на|о|об|при|по)\s+$/iu;

/** Відмінок і рід числа за словами довкола */
function agree(n: number, before: string, after: string): { c: Case; g: Gender } {
  const words = after.match(/^\s*([\p{L}'’]+)(?:\s+([\p{L}'’]+))?/u);
  let noun = (words?.[1] ?? "").toLowerCase();
  // «3 таємні слова», «2 хибних дахи» — рід і відмінок визначає іменник, а не прикметник
  if (/(?:і|их|ими|им)$/.test(noun) && words?.[2] && /(?:ні|ві|кі|ші|чі|лі|рі|ті|их|ими)$/.test(noun) && !FEM_FEW.test(noun)) noun = words[2].toLowerCase();
  let g: Gender = "m";
  const d = n % 10;
  const one = d === 1 && n % 100 !== 11;
  const few = d >= 2 && d <= 4 && (n % 100 < 12 || n % 100 > 14);
  if (one) {
    if (/(?:ння|ття|ще|це|[^іи]о|ле|не)$/.test(noun)) g = "n";
    else if (/[аяую]$/.test(noun) || FEM_CONSONANT.test(noun)) g = "f";
  } else if (few && FEM_FEW.test(noun)) g = "f";
  let c: Case = "nom";
  if (noun.length > 4 && /(?:ами|ями|ьми)$/.test(noun)) c = "ins";
  else if (noun.length > 4 && /[ая]х$/.test(noun)) c = "loc";
  else if (noun.length > 4 && /[ая]м$/.test(noun)) c = "dat";
  else if (GEN_PREP.test(before)) c = "gen";
  // «Кличе 3 гравців»: істоти в знахідному
  else if (few && /(?:ців|ків|тів|дів|нів|рів|лів|їв|людей|осіб|мишей)$/.test(noun)) c = "gen";
  // Після «з одного…» рід видно за закінченням родового
  if (one && c === "gen") g = /[иії]$/.test(noun) ? "f" : "m";
  return { c, g };
}

const MONTH = /^(?:січня|лютого|березня|квітня|травня|червня|липня|серпня|вересня|жовтня|листопада|грудня)$/;

function decimal(int: number, frac: string, unit: string[] | null, c: Case): string {
  const f = frac.replace(/0+$/, "");
  if (!f) return "";
  if (f === "5") return `${cardinal(int, c, unit?.[0] === "f" ? "f" : "m")} з половиною`;
  const n = Number(f);
  const part = f.length === 1 ? ["десята", "десятих"] : ["сота", "сотих"];
  return `${cardinal(int, "nom", "f")} ${plural(int, "ціла", "цілих", "цілих")} ${cardinal(n, "nom", "f")} ${plural(n, part[0], part[1], part[1])}`;
}

const NUMBER = new RegExp(
  String.raw`(?<![\p{L}\d.,])([+−–-]?)(\d{1,3}(?:[   ]\d{3})+(?!\d)|\d+)(?:[.,](\d{1,2})(?![\d]|[.,]\d))?(?:(\+)(?![\d\p{L}])|\s?(${UNIT_RE})(?![\p{L}\d²])(?:\.(?=\s*[\p{Ll},]))?|-(\p{Ll}{1,4})(?!\p{L}))?`,
  "gu",
);

function numbers(text: string): string {
  return text.replace(NUMBER, (all, sign: string, raw: string, frac: string | undefined, plus: string | undefined, unitKey: string | undefined, suffix: string | undefined, offset: number) => {
    const n = Number(raw.replace(/\D/g, ""));
    const before = text.slice(0, offset);
    const after = text.slice(offset + all.length);
    const lead = sign === "+" ? "плюс " : sign ? "мінус " : "";
    if (suffix) {
      const s = suffix.toLowerCase();
      // «з 3-х», «5-ти» — кількісні
      if (/^(?:х|ох|ьох|ти|ми)$/.test(s) && !(s === "х" && n >= 20 && n % 10 === 0)) return cardinal(n, "gen");
      if (/^(?:ма|ома|ьма)$/.test(s) && n < 5) return cardinal(n, "ins");
      if (s === "х") return ordinal(n, "genpl");
      const form = SUFFIX.find(([re]) => re.test(s))?.[1];
      if (form) return ordinal(n, form === "m" && /ій$/.test(s) && /\s(?:о|об)\s$/.test(` ${before}`) ? "datf" : form === "m" && /(?:^|\s)об?\s$/i.test(before) ? "datf" : form);
      return `${lead}${cardinal(n)} ${suffix}`;
    }
    const unit = unitKey ? UNITS[unitKey] : null;
    if (frac && Number(frac)) {
      const half = frac.replace(/0+$/, "") === "5";
      return `${lead}${decimal(n, frac, unit as string[] | null, GEN_PREP.test(before) ? "gen" : "nom")}${unit ? ` ${half ? (GEN_PREP.test(before) ? unit[3] : plural(n, unit[4], unit[2], unit[3])) : unit[4]}` : ""}`;
    }
    if (unit) {
      const c: Case = GEN_PREP.test(before) ? "gen" : unitKey === "%" && /(?:^|\s)[ув]\s+$/i.test(before) ? "loc" : "nom";
      const word = c === "nom" ? plural(n, unit[1], unit[2], unit[3]) : c === "gen" ? plural(n, unit[4], unit[3], unit[3]) : unitKey === "%" ? plural(n, "відсотку", "відсотках", "відсотках") : unit[3];
      return `${lead}${cardinal(n, c, unit[0])} ${word}`;
    }
    if (plus) return `${cardinal(n)} плюс`;
    const noun = after.match(/^\s+([\p{L}'’]+)/u)?.[1].toLowerCase();
    if (noun && !lead && n > 0 && Object.hasOwn(ORDINAL_NOUNS, noun)) {
      const f = ORDINAL_NOUNS[noun];
      // «за 5 хвилин» лишається кількістю; «2 рівні» без «на/у» — теж
      if (f !== "locm" || LOC_PREP.test(before)) return ordinal(n, f);
    }
    // «25 лютого» — «двадцять п'ятого лютого»
    if (noun && !lead && n > 0 && n < 32 && MONTH.test(noun)) return ordinal(n, "gen");
    if (noun && !lead && ORDINAL_ONE.test(noun) && (n === 1 || plural(n, 1, 2, 2) !== 1)) return ordinal(n, "m");
    const { c, g } = agree(n, before, after);
    const said = lead + cardinal(n, c, g);
    return c === "nom" && g === "f" && /[ую]$/.test(noun ?? "") ? said.replace(/одна$/, ONE_ACC_F) : said;
  });
}

// ---------- Латинка ----------

const LATIN_WORDS: Record<string, string> = {
  dj: "діджей", vip: "віп", ok: "окей", okay: "окей", "wi-fi": "вайфай", wifi: "вайфай", qr: "кьюар", tv: "тіві", youtube: "ютуб", tiktok: "тікток",
  netflix: "нетфлікс", google: "гугл", facebook: "фейсбук", instagram: "інстаграм", iphone: "айфон", android: "андроїд", windows: "віндовс",
  bluetooth: "блютуз", powerpoint: "паверпоінт", selfie: "селфі", online: "онлайн", offline: "офлайн", sms: "есемес", gps: "джипіес", usb: "юесбі",
  pin: "пін", zoom: "зум", telegram: "телеграм", viber: "вайбер", whatsapp: "вотсап", tesla: "тесла", max: "макс", alex: "алекс", mike: "майк",
  kate: "кейт", jack: "джек", john: "джон", queen: "квін", king: "кінг", cat: "кет", boss: "бос", party: "паті", game: "гейм", over: "овер",
  hello: "гелоу", hi: "гай", love: "лав", mr: "містер", mrs: "місіс", lady: "леді", baby: "бейбі", super: "супер", star: "стар", pro: "про", bot: "бот",
};
const LETTERS: Record<string, string> = {
  a: "ей", b: "бі", c: "сі", d: "ді", e: "і", f: "еф", g: "джі", h: "ейч", i: "ай", j: "джей", k: "кей", l: "ел", m: "ем", n: "ен", o: "оу", p: "пі",
  q: "к'ю", r: "ар", s: "ес", t: "ті", u: "ю", v: "ві", w: "дабл-ю", x: "ікс", y: "вай", z: "зет",
};
const TRANSLIT: [RegExp, string][] = [
  [/shch/g, "щ"], [/zgh/g, "зг"], [/sch/g, "ш"], [/sh/g, "ш"], [/ch/g, "ч"], [/zh/g, "ж"], [/kh/g, "х"], [/ph/g, "ф"], [/th/g, "т"], [/ts/g, "ц"], [/ck/g, "к"],
  [/qu/g, "кв"], [/oo/g, "у"], [/ee/g, "і"], [/(?:ya|ia|ja)$/g, "я"], [/^(?:ya|ja)/g, "я"], [/ya/g, "я"], [/ia/g, "ія"], [/(?:yu|iu|ju)/g, "ю"], [/ye/g, "є"], [/(?:yi|ji)/g, "ї"],
  [/y$/g, "і"], [/(?<=[aeou])y/g, "й"], [/^y(?=[aeou])/g, "й"], [/y/g, "и"], [/c(?=[eiy])/g, "с"], [/x/g, "кс"], [/j/g, "дж"],
];
const PLAIN: Record<string, string> = {
  a: "а", b: "б", c: "к", d: "д", e: "е", f: "ф", g: "г", h: "г", i: "і", k: "к", l: "л", m: "м", n: "н", o: "о", p: "п", q: "к", r: "р", s: "с", t: "т", u: "у", v: "в", w: "в", z: "з",
};

/** Латинське слово (найчастіше — ім'я гравця) українськими літерами */
export function translit(word: string): string {
  const low = word.toLowerCase();
  if (Object.hasOwn(LATIN_WORDS, low)) return LATIN_WORDS[low];
  // Абревіатура або набір приголосних — по літерах
  if (low.length === 1 || (/^[A-Z]{2,4}$/.test(word) && !/[AEIOUY]/.test(word)) || !/[aeiouy]/.test(low)) return low.replace(/[^a-z]/g, "").split("").map((l) => LETTERS[l]).join(" ");
  let s = low.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  for (const [re, to] of TRANSLIT) s = s.replace(re, to);
  return s.replace(/[a-z]/g, (l) => PLAIN[l] ?? "");
}

function latin(text: string): string {
  // Ціла англійська фраза (три слова й більше) — нехай читає рушій: він її впізнає
  return text
    .split(/((?:\b(?:[Tt]he|[Oo]f|[Aa]nd|[Mm]y|[Yy]our?|[Ii]s|[Ii]n|[Tt]o|I)\b[ ,]+[A-Za-z'’-]+(?:[ ,]+[A-Za-z'’-]+)*)|(?:[A-Za-z][A-Za-z'’-]*[ ,]+){2,}[A-Za-z][A-Za-z'’-]*)/)
    .map((part, i) => (i % 2 ? part : part.replace(/[A-Za-zÀ-ɏ]+(?:-[A-Za-z]+)*/g, translit)))
    .join("");
}

// ---------- Скорочення й великі літери ----------

const SHORT: [RegExp, string][] = [
  [/(?<!\p{L})ТВ(?!\p{L})/gu, "телевізор"],
  [/(?<!\p{L})СМС(?!\p{L})/gu, "есемес"],
  [/(?<!\p{L})(?:і|й|та) т\.\s?д\./gu, "і так далі"],
  [/(?<!\p{L})(?:і|й|та) т\.\s?п\./gu, "і таке інше"],
  [/(?<!\p{L})т\.\s?зв\./gu, "так званий"],
  [/(?<!\p{L})тобто\./gu, "тобто"],
  [/№\s?/g, "номер "],
  [/(?<=\d)\s*[×xх*]\s*(?=\d)/g, " помножити на "],
  [/[×](?=\d)/g, "на "],
  [/\s*=\s*(?=\d)/g, " дорівнює "],
  [/(?<=\d)\s\+\s(?=\d)|(?<=\d)\+(?=\d)/g, " плюс "],
  [/(?<=\d)\/(?=\d)/g, " з "],
  // Рахунок «2:1»
  [/(?<=\d):(?=0\d)/g, " нуль "],
  [/(?<=\d)\s?:\s?(?=\d)/g, " "],
  // «2–3 рази»
  [/(?<![\d.,])(\d)\s?[–—-]\s?(?=\d(?!\d))/g, "$1 "],
  // «64–69 кілокалорій» — «від 64 до 69»; «Аполлон-11» — без дефіса
  [/(?:від\s+)?(?<![\d.,-])(\d+(?:,\d+)?)\s?[–—]\s?(?=\d)/g, "від $1 до "],
  [/(?<=\p{L})[-–](?=\d)/gu, " "],
  [/&/g, " і "],
];

/** «на ТВ» → «на телевізорі» */
const TV_CASES: [RegExp, string][] = [
  [/(?<!\p{L})([Нн]а|[Уу]|[Вв]|[Пп]о) ТВ(?!\p{L})/gu, "$1 телевізорі"],
  [/(?<!\p{L})([Зз]|[Дд]о|[Вв]ід|[Бб]іля) ТВ(?!\p{L})/gu, "$1 телевізора"],
];

/** «УВАГА» → «увага»: слово великими літерами рушій інколи читає по буквах. Справжні абревіатури лишаємо */
const ABBR = new Set(["НАТО", "СРСР", "ЮНЕСКО", "НАБУ", "ЗСУ", "УНР", "США"]);
function calm(text: string) {
  return text.replace(/(?<!\p{L})\p{Lu}[\p{Lu}'’-]{3,}(?!\p{L})/gu, (w) => (ABBR.has(w) || !/[АЕЄИІЇОУЮЯ]/.test(w) ? w : w[0] + w.slice(1).toLowerCase()));
}

const EMOJI = /[\p{Extended_Pictographic}\u{1F1E6}-\u{1F1FF}\u{1F3FB}-\u{1F3FF}\u{FE0F}\u{200D}\u{20E3}]/gu;

/** Лише прибрати те, чого не вимовиш (для рядків англійською) */
export function stripUnspeakable(text: string) {
  return text.replace(/_{2,}/g, " ").replace(EMOJI, (m) => (/[©®™#*0-9]/.test(m) ? m : "")).replace(/[«»"“”„]/g, "").replace(/\s+/g, " ").trim();
}

const ACUTE = "\u0301";
const STRESSED = /[\p{L}'’]*\p{L}\u0301[\p{L}'’\u0301]*/gu;
const places = (text: string, word: string) => [...text.toLowerCase().matchAll(new RegExp(`(?<![\\p{L}'’])${word}(?![\\p{L}'’])`, "gu"))].map((m) => m.index);

/** Текст для читання вголос. Знаки наголосу лишаються на своїх місцях (їх розуміє лише Supertonic — див. speech.ts) */
export function spoken(text: string): string {
  const plain = text.replaceAll(ACUTE, "");
  let out = clean(plain);
  if (plain === text) return out;
  // Правила вимови працюють зі словами без знаків, тож знаки повертаємо наприкінці — тому самому за ліком слову
  for (const m of [...text.matchAll(STRESSED)].reverse()) {
    const word = m[0].replaceAll(ACUTE, "").toLowerCase();
    const nth = places(text.slice(0, m.index).replaceAll(ACUTE, ""), word).length;
    const at = places(out.replaceAll(ACUTE, ""), word)[nth];
    if (at === undefined) continue;
    // Знаки, вже повернені раніше, стоять правіше — місця ліворуч не зсунулися
    const to = at + m[0].indexOf(ACUTE);
    out = out.slice(0, to) + ACUTE + out.slice(to);
  }
  return out;
}

function clean(text: string): string {
  let t = text
    .replace(/_{2,}/g, " пропуск ")
    .replace(EMOJI, (m) => (/[©®™#*0-9]/.test(m) ? "" : " "))
    // «xXx_Саня_xXx», «Оля_2007»
    .replace(/(?<![\p{L}\d])[xXхХ]{2,3}(?=_)|(?<=_)[xXхХ]{2,3}(?![\p{L}\d])/gu, "")
    .replace(/_/g, " ")
    .replace(/[«»"“”„‹›]/g, "")
    // Смайлики з розділових знаків
    .replace(/(?<=\s|^|[.!?…])[:;]-?[)(DPР]+/g, "")
    .replace(/[~^|\\<>{}[\]#@•·]/g, " ")
    .replace(/\s*\(([^)]*)\)/g, ", $1,");
  for (const [re, to] of TV_CASES) t = t.replace(re, to);
  // Версії й дати: «2.0.1», «31.12.2026»
  t = t.replace(/\d+(?:\.\d+){2,}/g, (m) => m.replaceAll(".", " "));
  // «Олег99» — ім'я й число окремо
  t = t.replace(/(\p{L})(?=\d)/gu, "$1 ").replace(new RegExp(String.raw`(\d)(?!(?:${UNIT_RE})(?![\p{L}\d]))(?=\p{L})`, "gu"), "$1 ");
  for (const [re, to] of SHORT) t = t.replace(re, to);
  t = latin(calm(numbers(t)));
  return t
    // «Оляяяяя» → «Оляяя»
    .replace(/(\p{L})\1{3,}/gu, "$1$1$1")
    .replace(/\.{2,}/g, "…")
    .replace(/[!?]*\?[!?]*/g, "?")
    .replace(/!{2,}/g, "!")
    .replace(/\s*\/\s*/g, ", ")
    .replace(/\s+([,.!?…:;])/g, "$1")
    .replace(/,+(?=[,.!?…:;])/g, "")
    .replace(/([.!?…])[,.;:]+/g, "$1")
    .replace(/\s+/g, " ")
    .replace(/^[\s,;:.—–-]+/, "")
    .trim();
}
