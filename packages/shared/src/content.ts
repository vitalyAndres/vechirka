/**
 * Контент ігор: набори (паки) і елементи (питання). Спільне для сервера та адмінки.
 * Кожна гра описує поля свого елемента — адмінка будує форми й таблиці за цим описом.
 */
import { BLUFF_LIE_MAX } from "./bluff";
import { DUEL_ANSWER_MAX } from "./duel";
import { QUIZ_OPTION_MAX, type QuizQuestionData } from "./quiz";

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
  fields: ContentField[];
  /** Колонки CSV у порядку; списки — через «|» */
  csvColumns: string[];
  validate(raw: Record<string, unknown>): Validation<T>;
  /** Короткий текст елемента для пошуку й списків */
  summary(data: T): string;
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
      placeholder: "У восьминога ______ серця.",
    },
    { key: "answer", label: "Правильна відповідь", type: "text", required: true, max: BLUFF_LIE_MAX, placeholder: "три" },
    { key: "accept", label: "Також правильно", type: "list", hint: "Інші написання через «|»: 3 | три серця" },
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

export const CONTENT_SPECS: Record<string, GameContentSpec<any>> = {
  bluff: bluffSpec,
  duel: duelSpec,
  quiz: quizSpec,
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
