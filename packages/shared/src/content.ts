/**
 * Контент ігор: набори (паки) і елементи (питання). Спільне для сервера та адмінки.
 * Кожна гра описує поля свого елемента — адмінка будує форми й таблиці за цим описом.
 */
import { BLUFF_LIE_MAX, isNumberAnswer } from "./bluff";
import { DUEL_ANSWER_MAX } from "./duel";
import { QUIZ_OPTION_MAX, type QuizQuestionData } from "./quiz";
import { normalizeGuess, stemOf, type AliasLevel, type AliasWordData } from "./alias";
import { parseNumber, type CloserQuestionData } from "./closer";
import type { WisdomSayingData } from "./wisdom";
import type { SingSongData } from "./sing";
import { WHERE, WHERE_PHOTO_ID, type WherePhotoData } from "./where";
import { PP_IMAGE_ID, type PPImageData } from "./powerpointer";

export type ItemStatus = "draft" | "approved";
export type ItemSource = "seed" | "manual" | "import" | "ai";

export interface PackView {
  id: string;
  game: string;
  title: string;
  description: string;
  /** Набір для дорослих: потрапляє в гру лише з увімкненим «18+» у кімнаті */
  adult: boolean;
  /** Вимкнений набір не потрапляє в гру */
  enabled: boolean;
  counts: { total: number; approved: number; draft: number };
  createdAt: number;
}

export interface ItemView {
  id: string;
  packId: string;
  data: Record<string, unknown>;
  status: ItemStatus;
  source: ItemSource;
  createdAt: number;
  updatedAt: number;
}

export interface ContentField {
  key: string;
  label: string;
  type: "text" | "textarea" | "list" | "select";
  required?: boolean;
  hint?: string;
  placeholder?: string;
  max?: number;
  options?: { value: string; label: string }[];
}

export type Validation<T> = { ok: true; data: T } | { ok: false; error: string };

export interface GameContentSpec<T = Record<string, unknown>> {
  game: string;
  /** «питання», «промпт» — для текстів адмінки */
  itemName: string;
  /** «пісню» — для «Додати …»; «Нова пісня» — заголовок форми. Порожньо, якщо збігається з itemName і середній рід */
  itemAcc?: string;
  itemNew?: string;
  /** Підказка над списком елементів */
  tip?: string;
  fields: ContentField[];
  /** Колонки CSV у порядку; списки — через «|» */
  csvColumns: string[];
  validate(raw: Record<string, unknown>): Validation<T>;
  /** Короткий текст елемента для пошуку й списків */
  summary(data: T): string;
  /** Елементи — картинки: додаються пошуком у відкритій бібліотеці, а не формою, CSV чи ШІ */
  media?: boolean;
  /** Елементи — власні фото з міткою на мапі: своя форма, без CSV-імпорту й ШІ */
  photo?: boolean;
}

// ---------- Допоміжне ----------

const str = (v: unknown) => (typeof v === "string" ? v : v == null ? "" : String(v)).replace(/\s+/g, " ").trim();

/** Список: масив або рядок, розділений «|» чи новими рядками */
export function toList(v: unknown): string[] {
  const parts = Array.isArray(v) ? v.map(str) : str(typeof v === "string" ? v.replace(/\n/g, "|") : v).split("|");
  const seen = new Set<string>();
  const out: string[] = [];
  for (const p of parts.map((x) => str(x))) {
    const key = p.toLocaleLowerCase("uk");
    if (p && !seen.has(key)) {
      seen.add(key);
      out.push(p);
    }
  }
  return out;
}

const same = (a: string, b: string) => a.toLocaleLowerCase("uk") === b.toLocaleLowerCase("uk");

// ---------- «Вигадай!» ----------

export const BLANK = "______";

export interface BluffQuestionData {
  category: string;
  /** Факт із пропуском ______ */
  text: string;
  answer: string;
  /** Інші написання правильної відповіді */
  accept: string[];
  /** Запасна «брехня від гри» */
  decoys: string[];
  /** Джерело або примітка для перевірки — у грі не показується */
  note: string;
}

export const bluffSpec: GameContentSpec<BluffQuestionData> = {
  game: "bluff",
  itemName: "питання",
  fields: [
    { key: "category", label: "Категорія", type: "text", required: true, max: 30, placeholder: "Тварини" },
    {
      key: "text",
      label: "Факт із пропуском",
      type: "textarea",
      required: true,
      max: 220,
      hint: "Місце відповіді позначте ______ (кілька підкреслень)",
      placeholder: "Морські видри під час сну тримаються за ______.",
    },
    { key: "answer", label: "Правильна відповідь", type: "text", required: true, max: BLUFF_LIE_MAX, placeholder: "лапки", hint: "Слово, а не число чи відсоток" },
    { key: "accept", label: "Також правильно", type: "list", hint: "Інші написання через «|»: лапи | руки" },
    { key: "decoys", label: "Брехня від гри", type: "list", hint: "2–4 правдоподібні неправильні варіанти через «|»" },
    { key: "note", label: "Джерело / примітка", type: "text", max: 300, hint: "Для перевірки факту, гравці не бачать" },
  ],
  csvColumns: ["category", "text", "answer", "accept", "decoys", "note"],
  validate(raw) {
    const category = str(raw.category);
    const text = str(raw.text).replace(/_{3,}/g, BLANK);
    const answer = str(raw.answer);
    const accept = toList(raw.accept).filter((a) => !same(a, answer));
    const decoys = toList(raw.decoys);
    const note = str(raw.note);
    if (!category) return { ok: false, error: "Вкажіть категорію" };
    if (category.length > 30) return { ok: false, error: "Категорія задовга (до 30 символів)" };
    if (!text) return { ok: false, error: "Вкажіть текст факту" };
    if (text.length > 220) return { ok: false, error: "Факт задовгий (до 220 символів)" };
    if (text.split(BLANK).length !== 2) return { ok: false, error: "У факті має бути рівно один пропуск ______" };
    if (!answer) return { ok: false, error: "Вкажіть правильну відповідь" };
    if (answer.length > BLUFF_LIE_MAX) return { ok: false, error: `Відповідь задовга (до ${BLUFF_LIE_MAX} символів)` };
    if (isNumberAnswer(answer)) return { ok: false, error: "Відповідь не може бути числом чи відсотком: у «Вигадай!» брешуть словами" };
    const truths = [answer, ...accept];
    const badDecoy = decoys.find((d) => truths.some((t) => same(t, d)));
    if (badDecoy) return { ok: false, error: `«${badDecoy}» — це правильна відповідь, а не брехня` };
    if (decoys.some((d) => d.length > BLUFF_LIE_MAX)) return { ok: false, error: `Брехня задовга (до ${BLUFF_LIE_MAX} символів)` };
    if (note.length > 300) return { ok: false, error: "Примітка задовга (до 300 символів)" };
    return { ok: true, data: { category, text, answer, accept, decoys, note } };
  },
  summary: (d) => `${d.text} → ${d.answer}`,
};

// ---------- «Хто смішніше?» ----------

export type DuelPromptKind = "duel" | "showdown";

export interface DuelPromptData {
  text: string;
  kind: DuelPromptKind;
}

export const NAME_PLACEHOLDER = "{name}";

export const duelSpec: GameContentSpec<DuelPromptData> = {
  game: "duel",
  itemName: "питання",
  fields: [
    {
      key: "text",
      label: "Питання",
      type: "textarea",
      required: true,
      max: 140,
      hint: "{name} підставить ім'я гравця, який не бере участі в дуелі (лише для дуелей)",
      placeholder: "Що {name} насправді робить о третій ночі",
    },
    {
      key: "kind",
      label: "Тип",
      type: "select",
      required: true,
      options: [
        { value: "duel", label: "🥊 Дуель (раунди 1–2)" },
        { value: "showdown", label: "⚔️ Фінальна битва (для всіх)" },
      ],
    },
  ],
  csvColumns: ["text", "kind"],
  validate(raw) {
    const text = str(raw.text).replace(/\{\s*(name|ім'я|імя)\s*\}/gi, NAME_PLACEHOLDER);
    const kindRaw = str(raw.kind).toLowerCase() || "duel";
    const kind: DuelPromptKind | null =
      kindRaw === "duel" || kindRaw === "дуель" ? "duel" : kindRaw === "showdown" || kindRaw === "фінал" ? "showdown" : null;
    if (!text) return { ok: false, error: "Вкажіть питання" };
    if (text.length > 140) return { ok: false, error: "Питання задовге (до 140 символів)" };
    if (!kind) return { ok: false, error: "Тип має бути duel або showdown" };
    if (kind === "showdown" && text.includes(NAME_PLACEHOLDER))
      return { ok: false, error: "У фінальній битві {name} не підставляється — приберіть його" };
    if (/\{[^}]*\}/.test(text.replaceAll(NAME_PLACEHOLDER, "")))
      return { ok: false, error: "Невідома змінна у фігурних дужках. Дозволено лише {name}" };
    return { ok: true, data: { text, kind } };
  },
  summary: (d) => d.text,
};

/** Відповідь у грі не довша за цей ліміт — показуємо в підказках адмінки */
export const DUEL_ANSWER_LIMIT = DUEL_ANSWER_MAX;

// ---------- «Бліц-квіз» ----------

export const quizSpec: GameContentSpec<QuizQuestionData> = {
  game: "quiz",
  itemName: "питання",
  fields: [
    { key: "category", label: "Категорія", type: "text", required: true, max: 30, placeholder: "Географія" },
    { key: "text", label: "Питання", type: "textarea", required: true, max: 160, placeholder: "Яка річка найдовша в Україні?" },
    { key: "answer", label: "Правильна відповідь", type: "text", required: true, max: QUIZ_OPTION_MAX, placeholder: "Дніпро" },
    {
      key: "wrong",
      label: "Неправильні варіанти",
      type: "list",
      required: true,
      hint: "Рівно 3 правдоподібні неправильні варіанти через «|»: Дністер | Південний Буг | Десна",
    },
    { key: "note", label: "Джерело / примітка", type: "text", max: 300, hint: "Для перевірки, гравці не бачать" },
  ],
  csvColumns: ["category", "text", "answer", "wrong", "note"],
  validate(raw) {
    const category = str(raw.category);
    const text = str(raw.text);
    const answer = str(raw.answer);
    const wrong = toList(raw.wrong);
    const note = str(raw.note);
    if (!category) return { ok: false, error: "Вкажіть категорію" };
    if (category.length > 30) return { ok: false, error: "Категорія задовга (до 30 символів)" };
    if (!text) return { ok: false, error: "Вкажіть питання" };
    if (text.length > 160) return { ok: false, error: "Питання задовге (до 160 символів)" };
    if (!answer) return { ok: false, error: "Вкажіть правильну відповідь" };
    if (wrong.length !== 3) return { ok: false, error: `Потрібно рівно 3 неправильні варіанти (зараз ${wrong.length})` };
    if (wrong.some((w) => same(w, answer))) return { ok: false, error: "Правильна відповідь не може бути серед неправильних" };
    if ([answer, ...wrong].some((o) => o.length > QUIZ_OPTION_MAX)) return { ok: false, error: `Варіант задовгий (до ${QUIZ_OPTION_MAX} символів)` };
    if (note.length > 300) return { ok: false, error: "Примітка задовга (до 300 символів)" };
    return { ok: true, data: { category, text, answer, wrong, note } };
  },
  summary: (d) => `${d.text} → ${d.answer}`,
};

// ---------- «Останній вагон» ----------

/** Ті самі поля, що й у квізі: питання, правильна відповідь і 3 неправильні */
export const wagonSpec: GameContentSpec<QuizQuestionData> = { ...quizSpec, game: "wagon" };

// ---------- «Австралійський еліас» ----------

const ALIAS_LEVEL_NAMES: Record<string, AliasLevel> = {
  easy: "easy",
  легкий: "easy",
  medium: "medium",
  середній: "medium",
  hard: "hard",
  складний: "hard",
};

/** Підказка, що містить саме слово (або його корінь), — не підказка, а відповідь */
export function clueGivesAway(clue: string, targets: string[]): string | null {
  const tokens = clue.split(/[^\p{L}'’ʼ-]+/u).map(normalizeGuess).filter(Boolean);
  for (const t of targets) {
    const stem = stemOf(t);
    if (stem.length >= 3 && tokens.some((tok) => tok.includes(stem))) return t;
  }
  return null;
}

export const aliasSpec: GameContentSpec<AliasWordData> = {
  game: "alias",
  itemName: "слово",
  fields: [
    {
      key: "level",
      label: "Складність",
      type: "select",
      required: true,
      options: [
        { value: "easy", label: "🟢 Легкий" },
        { value: "medium", label: "🟡 Середній" },
        { value: "hard", label: "🔴 Складний" },
      ],
    },
    { key: "word", label: "Слово", type: "text", required: true, max: 30, placeholder: "Парасолька" },
    { key: "accept", label: "Теж зараховувати", type: "list", hint: "Синоніми й інші форми через «|»: парасоля | зонтик" },
    {
      key: "clues",
      label: "Підказки",
      type: "list",
      required: true,
      hint: "2–3 підказки через «|», від найскладнішої до найпростішої. Без самого слова і його кореня.",
    },
    { key: "note", label: "Примітка", type: "text", max: 300, hint: "Для редактора, гравці не бачать" },
  ],
  csvColumns: ["level", "word", "accept", "clues", "note"],
  validate(raw) {
    const level = ALIAS_LEVEL_NAMES[str(raw.level).toLowerCase()];
    const word = str(raw.word);
    const accept = toList(raw.accept);
    const clues = toList(raw.clues);
    const note = str(raw.note);
    if (!level) return { ok: false, error: "Складність: easy, medium або hard" };
    if (!word) return { ok: false, error: "Вкажіть слово" };
    if (word.length > 30) return { ok: false, error: "Слово задовге (до 30 символів)" };
    if (!/\p{L}/u.test(word)) return { ok: false, error: "Слово має містити літери" };
    if (accept.some((a) => a.length > 30)) return { ok: false, error: "Варіант відгадки задовгий (до 30 символів)" };
    if (clues.length < 2 || clues.length > 3) return { ok: false, error: `Потрібно 2–3 підказки (зараз ${clues.length})` };
    if (clues.some((c) => c.length > 120)) return { ok: false, error: "Підказка задовга (до 120 символів)" };
    for (const c of clues) {
      const hit = clueGivesAway(c, [word, ...accept]);
      if (hit) return { ok: false, error: `Підказка «${c}» видає відповідь («${hit}»)` };
    }
    if (note.length > 300) return { ok: false, error: "Примітка задовга (до 300 символів)" };
    return { ok: true, data: { level, word, accept: accept.filter((a) => normalizeGuess(a) !== normalizeGuess(word)), clues, note } };
  },
  summary: (d) => `${d.word}: ${d.clues.join(" / ")}`,
};

// ---------- «Ближче до правди» ----------

export const closerSpec: GameContentSpec<CloserQuestionData> = {
  game: "closer",
  itemName: "питання",
  fields: [
    { key: "category", label: "Категорія", type: "text", required: true, max: 30, placeholder: "Тіло людини" },
    { key: "text", label: "Питання", type: "textarea", required: true, max: 160, placeholder: "Скільки кісток у тілі дорослої людини?" },
    { key: "answer", label: "Відповідь (число)", type: "text", required: true, max: 20, placeholder: "206", hint: "Лише число: 206, 71, -89,2, 4,6" },
    {
      key: "unit",
      label: "Одиниця",
      type: "text",
      max: 12,
      placeholder: "%",
      hint: "%, м, км, кг, °C, рік… Порожньо — просто число. Для «рік» число пишеться без пробілів",
    },
    { key: "note", label: "Пояснення / джерело", type: "text", max: 200, hint: "Показується на екрані після відповіді" },
  ],
  csvColumns: ["category", "text", "answer", "unit", "note"],
  validate(raw) {
    const category = str(raw.category);
    const text = str(raw.text);
    const answer = typeof raw.answer === "number" ? raw.answer : parseNumber(str(raw.answer));
    const unit = str(raw.unit);
    const note = str(raw.note);
    if (!category) return { ok: false, error: "Вкажіть категорію" };
    if (category.length > 30) return { ok: false, error: "Категорія задовга (до 30 символів)" };
    if (!text) return { ok: false, error: "Вкажіть питання" };
    if (text.length > 160) return { ok: false, error: "Питання задовге (до 160 символів)" };
    if (answer === null || !Number.isFinite(answer)) return { ok: false, error: "Відповідь має бути числом (наприклад 206 або 4,6)" };
    if (unit.length > 12) return { ok: false, error: "Одиниця задовга (до 12 символів)" };
    if (unit === "%" && (answer < 0 || answer > 100)) return { ok: false, error: "Відсоток має бути від 0 до 100" };
    if (note.length > 200) return { ok: false, error: "Пояснення задовге (до 200 символів)" };
    return { ok: true, data: { category, text, answer, unit, note } };
  },
  summary: (d) => `${d.text} → ${d.answer}${d.unit ? " " + d.unit : ""}`,
};

// ---------- «Цитати мудрєців Водопоя» ----------

/** Прибираємо три крапки, кому й тире в кінці початку приказки (гра додасть «…») */
export const trimSayingStart = (s: string) => s.replace(/[\s.,…—–-]+$/u, "").trim();

export const wisdomSpec: GameContentSpec<WisdomSayingData> = {
  game: "wisdom",
  itemName: "приказка",
  itemAcc: "приказку",
  itemNew: "Нова приказка",
  fields: [
    { key: "start", label: "Початок", type: "text", required: true, max: 90, placeholder: "Краще синиця в руці, ніж", hint: "Без трьох крапок — гра додасть їх сама" },
    { key: "ending", label: "Справжнє закінчення", type: "text", required: true, max: 80, placeholder: "журавель у небі", hint: "Показується після голосування" },
    { key: "note", label: "Примітка", type: "text", max: 200, hint: "Пояснення значення — показується після голосування" },
  ],
  csvColumns: ["start", "ending", "note"],
  validate(raw) {
    const start = trimSayingStart(str(raw.start));
    const ending = str(raw.ending).replace(/^[.…—–-]+\s*/u, "");
    const note = str(raw.note);
    if (!start) return { ok: false, error: "Вкажіть початок приказки" };
    if (start.length > 90) return { ok: false, error: "Початок задовгий (до 90 символів)" };
    if (!ending) return { ok: false, error: "Вкажіть справжнє закінчення" };
    if (ending.length > 80) return { ok: false, error: "Закінчення задовге (до 80 символів)" };
    if (note.length > 200) return { ok: false, error: "Примітка задовга (до 200 символів)" };
    return { ok: true, data: { start, ending, note } };
  },
  summary: (d) => `${d.start}… ${d.ending}`,
};

// ---------- «Ду ю сінг інгліш?» ----------

const SING_LINE_MAX = 118;
const SING_SAY = ["say1", "say2", "say3"] as const;
const SING_DOC = ["doc1", "doc2", "doc3"] as const;

export const singSpec: GameContentSpec<SingSongData> = {
  game: "sing",
  itemName: "пісня",
  itemAcc: "пісню",
  itemNew: "Нова пісня",
  tip: "У грі звучать лише схвалені пісні з увімкнених наборів. Щоб прибрати пісню з гри, натисніть 📝 (вона чекатиме в чернетках), щоб повернути — ✅. Зміни діють із наступної гри.",
  fields: [
    {
      key: "lang",
      label: "Мова оригіналу",
      type: "select",
      required: true,
      options: [
        { value: "en", label: "Англійська чи інша — переклад буде українською" },
        { value: "uk", label: "Українська — переклад буде англійською" },
      ],
    },
    { key: "title", label: "Назва, як в оригіналі", type: "text", required: true, max: 60, placeholder: "Bohemian Rhapsody" },
    { key: "by", label: "Виконавець", type: "text", max: 60, placeholder: "Queen", hint: "Порожньо — народна" },
    { key: "year", label: "Рік", type: "text", max: 4, placeholder: "1975" },
    { key: "ok", label: "Також правильна назва", type: "list", hint: "Як ще напишуть, зокрема на слух: богеміан рапсоді | рапсодія. Дрібні описки гра пробачає й так" },
    { key: "who", label: "Також правильний виконавець", type: "list", hint: "квін | квіни" },
    { key: "tr", label: "Переклад назви", type: "text", max: 60, hint: "Хто напише його замість оригіналу, тому телефон підкаже, що треба назва мовою оригіналу" },
    { key: "say1", label: "Переклад: перша фраза (найтемніша)", type: "text", max: SING_LINE_MAX, hint: "Перекажіть рядок пісні своїми словами, кострубато й без назви" },
    { key: "say2", label: "Переклад: друга фраза", type: "text", max: SING_LINE_MAX },
    { key: "say3", label: "Переклад: третя фраза (найлегша, приспів)", type: "text", max: SING_LINE_MAX },
    { key: "kind", label: "Папірець: що це за документ", type: "text", max: 60, placeholder: "Протокол допиту", hint: "Для останньої дії. Можна заповнити лише переклад, лише папірець або все разом" },
    { key: "doc1", label: "Папірець: перший рядок", type: "text", max: SING_LINE_MAX, hint: "Завжди українською: про що пісня, ніби це папірець з установи" },
    { key: "doc2", label: "Папірець: другий рядок", type: "text", max: SING_LINE_MAX },
    { key: "doc3", label: "Папірець: третій рядок", type: "text", max: SING_LINE_MAX },
  ],
  csvColumns: ["lang", "title", "by", "year", "ok", "who", "tr", ...SING_SAY, "kind", ...SING_DOC],
  validate(raw) {
    const langRaw = str(raw.lang).toLowerCase();
    const lang = langRaw === "uk" || langRaw === "ua" ? "uk" : langRaw === "en" ? "en" : null;
    const title = str(raw.title);
    const by = str(raw.by);
    const year = str(raw.year);
    const tr = str(raw.tr);
    const kind = str(raw.kind);
    const ok = toList(raw.ok).filter((x) => !same(x, title));
    const who = toList(raw.who).filter((x) => !same(x, by));
    const say = SING_SAY.map((k) => str(raw[k]));
    const doc = SING_DOC.map((k) => str(raw[k]));
    if (!lang) return { ok: false, error: "Мова оригіналу: en або uk" };
    if (!title) return { ok: false, error: "Вкажіть назву пісні" };
    for (const [what, v] of [["Назва", title], ["Виконавець", by], ["Переклад назви", tr], ["Назва документа", kind]] as const)
      if (v.length > 60) return { ok: false, error: `${what}: до 60 символів` };
    if (year && !/^(1[5-9]|20)\d\d$/.test(year)) return { ok: false, error: "Рік — чотири цифри, наприклад 1975" };
    if ([...ok, ...who].some((x) => x.length > 60) || ok.length > 12 || who.length > 12) return { ok: false, error: "Інші написання: до 12 варіантів, кожен до 60 символів" };
    const said = say.filter(Boolean).length;
    const told = doc.filter(Boolean).length + (kind ? 1 : 0);
    if (said && said < 3) return { ok: false, error: "Фраз перекладу має бути три (або жодної, якщо є папірець)" };
    if (told && told < 4) return { ok: false, error: "Для папірця потрібні назва документа й три рядки" };
    if (!said && !told) return { ok: false, error: "Додайте три фрази перекладу або папірець: інакше гравцям нема чого вгадувати" };
    if ([...say, ...doc].some((l) => l.length > SING_LINE_MAX)) return { ok: false, error: `Рядок задовгий (до ${SING_LINE_MAX} символів)` };
    // Цілими словами: «Олені» в «неголені» — не підказка
    const words = (s: string) => ` ${s.toLocaleLowerCase("uk").replace(/[^\p{L}\p{N}'’]+/gu, " ").trim()} `;
    if (title.length >= 5 && words(title).trim() && [...say, ...doc].some((l) => words(l).includes(words(title)))) return { ok: false, error: "Один із рядків містить назву пісні" };
    const [say1, say2, say3] = say;
    const [doc1, doc2, doc3] = doc;
    return { ok: true, data: { lang, title, by, year, ok, who, tr, say1, say2, say3, kind, doc1, doc2, doc3 } };
  },
  summary: (d) => `${d.title}${d.by ? ` — ${d.by}` : ""}${d.year ? `, ${d.year}` : ""}`,
};

// ---------- «Паверпоінтер»: картинки ----------

export const ppImageSpec: GameContentSpec<PPImageData> = {
  game: "powerpointer",
  itemName: "картинка",
  media: true,
  fields: [],
  csvColumns: ["id", "title", "creator", "license", "licenseVersion", "source", "url"],
  validate(raw) {
    const id = str(raw.id).toLowerCase();
    if (!PP_IMAGE_ID.test(id)) return { ok: false, error: "Невідомий ідентифікатор картинки" };
    const license = str(raw.license).toLowerCase();
    if (!/^[a-z0-9-]{2,20}$/.test(license)) return { ok: false, error: "Невідома ліцензія" };
    const url = str(raw.url);
    return {
      ok: true,
      data: {
        id,
        title: str(raw.title).slice(0, 200),
        creator: str(raw.creator).slice(0, 120),
        license,
        licenseVersion: str(raw.licenseVersion ?? raw.license_version).slice(0, 10),
        source: str(raw.source).slice(0, 60),
        url: /^https?:\/\//.test(url) ? url.slice(0, 500) : "",
      },
    };
  },
  summary: (d) => `${d.title} ${d.creator} ${d.source}`,
};

// ---------- «Де це?» ----------

export const whereSpec: GameContentSpec<WherePhotoData> = {
  game: "where",
  itemName: "фото",
  photo: true,
  fields: [],
  csvColumns: ["name", "note", "lat", "lon", "img"],
  validate(raw) {
    const img = str(raw.img);
    const name = str(raw.name);
    const note = str(raw.note);
    const num = (v: unknown) => (typeof v === "number" ? v : str(v) ? Number(str(v).replace(",", ".")) : Number.NaN);
    const lat = num(raw.lat);
    const lon = num(raw.lon);
    if (!WHERE_PHOTO_ID.test(img)) return { ok: false, error: "Додайте фото" };
    if (!name) return { ok: false, error: "Напишіть, що це за місце" };
    if (name.length > WHERE.captionMax) return { ok: false, error: `Назва задовга (до ${WHERE.captionMax} символів)` };
    if (note.length > 160) return { ok: false, error: "Примітка задовга (до 160 символів)" };
    if (!(Math.abs(lat) <= 85) || !(Math.abs(lon) <= 180)) return { ok: false, error: "Поставте мітку на мапі" };
    return { ok: true, data: { img, name, note, lat, lon } };
  },
  summary: (d) => `${d.name} ${d.note}`,
};

export const CONTENT_SPECS: Record<string, GameContentSpec<any>> = {
  bluff: bluffSpec,
  duel: duelSpec,
  quiz: quizSpec,
  wagon: wagonSpec,
  alias: aliasSpec,
  closer: closerSpec,
  wisdom: wisdomSpec,
  sing: singSpec,
  powerpointer: ppImageSpec,
  where: whereSpec,
};

// ---------- Адмін API: допоміжні типи ----------

export interface ImportReport {
  added: number;
  /** Рядки з помилками (нумерація з 1, без заголовка) */
  errors: { line: number; error: string }[];
  /** Пропущені дублікати */
  duplicates: number;
}

export interface GenerateRequest {
  count: number;
  topic: string;
  notes: string;
  /** Лише для «Хто смішніше?»: які питання потрібні */
  kind?: "duel" | "showdown" | "mix";
}

export const GENERATE_MAX = 30;

export interface GenerateReport {
  added: number;
  rejected: { text: string; error: string }[];
}
