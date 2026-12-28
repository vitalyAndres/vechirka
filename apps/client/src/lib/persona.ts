/**
 * Характер ведучого: тембр, темп і власні коментарі до подій гри.
 * Репліки — без роду (теперішній час, множина, безособові форми), бо ведучий може бути ким завгодно,
 * а звертається він до всіх гравців.
 */

import { roast } from "./roast";

export type PersonaId = "classic" | "sport" | "drama" | "grumpy" | "pirate" | "spicy";
export type Mood = "intro" | "win" | "fail" | "final" | "albatross" | "filler";

export interface Persona {
  id: PersonaId;
  emoji: string;
  name: string;
  blurb: string;
  /** Множник до швидкості з налаштувань */
  rate: number;
  pitch: number;
  /** Привітання для кнопки «Перевірити» */
  sample: string;
  /** Наскільки їдко підколює гравців (0 — ніколи, 1 — при кожній нагоді) */
  heat: number;
  lines: Partial<Record<Mood, string[]>>;
}

export const PERSONAS: Persona[] = [
  {
    id: "classic",
    emoji: "🎙️",
    name: "Класика",
    blurb: "Спокійно читає питання й оголошення",
    rate: 1,
    pitch: 1,
    sample: "Привіт! Тут ведучий цієї вечірки. Готові грати?",
    heat: 0,
    lines: {
      albatross: ["Ой! Знову Западліст."],
    },
  },
  {
    id: "sport",
    emoji: "📣",
    name: "Коментатор",
    blurb: "Кричить, як на фіналі чемпіонату",
    rate: 1.14,
    pitch: 1.12,
    sample: "Добрий вечір, шановні вболівальники! Трибуни повні, гравці на полі, починаємо!",
    heat: 0.35,
    lines: {
      intro: ["Увага, увага! Стадіон завмер!", "Ми в прямому ефірі, друзі!", "Трибуни шаленіють, починаємо!"],
      win: ["Неймовірно! Це треба бачити в повторі!", "Яка точність! Яка техніка!", "Го-о-ол! Тобто, правильно!", "Це рівень збірної!"],
      fail: ["Ох, повз ворота!", "Суддя показує жовту картку долі!", "Не той удар, не той!", "Тренер хапається за голову!"],
      final: ["Фінальний свисток! Яка гра!", "Це увійде в історію!", "Дякуємо командам за видовище!"],
      albatross: ["На поле вибігає птах! Охорона безсила!", "Несанкціонований Западліст на полі!"],
      filler: ["Напруга зростає!", "Темп шалений!"],
    },
  },
  {
    id: "drama",
    emoji: "🎭",
    name: "Трагік",
    blurb: "Кожна відповідь — як фінал п'єси",
    rate: 0.88,
    pitch: 0.86,
    sample: "О, друзі… Завіса піднімається. Сьогодні хтось переможе, а хтось… заплаче.",
    heat: 0.35,
    lines: {
      intro: ["О, світе жорстокий… знову гра.", "Завіса піднімається. Хтось сьогодні заплаче.", "Тиша в залі. Доля чекає."],
      win: ["Яка краса… аж сльози на очах.", "Доля сьогодні усміхається.", "Браво! Браво! Квіти на сцену!"],
      fail: ["Трагедія. Справжня трагедія.", "О ні… Шекспір би цього не витримав.", "Серце розбите на друзки."],
      final: ["Завіса падає. Оплески, будь ласка.", "Усе минає. Минула й ця гра.", "Яка була вистава… яка вистава."],
      albatross: ["О горе! Крилате лихо знову тут!", "Ось і він, демон із пір'ям!"],
      filler: ["Ах…", "Яка напруга, яка драма…"],
    },
  },
  {
    id: "grumpy",
    emoji: "😒",
    name: "Бурчун",
    blurb: "Вічно незадоволений, але чесний",
    rate: 0.96,
    pitch: 0.9,
    sample: "Ну привіт. Знову ігри. Гаразд, давайте вже, тільки швидко.",
    heat: 0.55,
    lines: {
      intro: ["Ну от, знову ці ігри.", "Гаразд, гаразд, починаємо. Тільки швидко.", "Хто це все придумав… Ну добре."],
      win: ["Ну, нормально. Не захоплює, але нормально.", "Навіть дивно, що вийшло.", "Гм. Пощастило."],
      fail: ["Хто б сумнівався.", "Ну звісно. Як завжди.", "Ох… і це вечірка?"],
      final: ["Нарешті кінець. Можна й чаю.", "Ну все, розходимось.", "Могло бути гірше. Хоча куди вже."],
      albatross: ["Знову цей птах. Хто його взагалі годує?", "Тільки Западліста тут бракувало."],
      filler: ["Ох.", "Ну-ну."],
    },
  },
  {
    id: "pirate",
    emoji: "🏴‍☠️",
    name: "Пірат",
    blurb: "Йо-хо-хо і повна торба скарбів",
    rate: 1,
    pitch: 0.8,
    sample: "Йо-хо-хо, команда! Свистати всіх нагору, сьогодні шукаємо скарби!",
    heat: 0.35,
    lines: {
      intro: ["Йо-хо-хо, команда!", "Свистати всіх нагору!", "Підняти вітрила, гра починається!"],
      win: ["Тисяча чортів, влучно!", "Оце скарб!", "Повний трюм золота!"],
      fail: ["Корабель дав течу!", "Якорем по палубі! Мимо!", "Кракен сміється з нас!"],
      final: ["Скарб поділено, юнги!", "Рому всім! Тобто, соку.", "Кидаємо якір. Добре попливли!"],
      albatross: ["Чайка на палубі! Тримайте здобич!", "Тисяча чортів, знову той Западліст!"],
      filler: ["Арр!", "Вітер у вітрила!"],
    },
  },
  {
    id: "spicy",
    emoji: "🌶️",
    name: "Перчик",
    blurb: "Їдко підколює кожного гравця. З 18+ — ще й лається",
    rate: 1.06,
    pitch: 1.04,
    sample: "О, глядачі зібралися. Сподіваюся, граєте ви краще, ніж обираєте друзів. Хоча навряд.",
    heat: 1,
    lines: {
      intro: ["Ну, почнімо цей цирк.", "Сідайте зручніше. Буде соромно.", "Нова гра — нові приводи для сорому."],
      win: ["Гм. Випадковість.", "Навіть не знаю, що сказати. Підозріло.", "Ну хоч хтось."],
      fail: ["Хто б сумнівався.", "Класика жанру.", "Чого й слід було чекати."],
      final: ["Усе, вистава скінчилася. Можна ховати очі.", "Ну і вечір. Розповідатимете онукам. Або ні."],
      albatross: ["О, найрозумніший гравець вечора прилетів!", "Нарешті хтось грає з душею. І це птах."],
      filler: ["Ну-ну.", "Цікаво, цікаво…"],
    },
  },
];

export function getPersona(id: string | null | undefined): Persona {
  return PERSONAS.find((p) => p.id === id) ?? PERSONAS[0];
}

const WIN = /правильн|влуча|влучи|вітаємо|молодці|перемаг|потоп|рекорд|ідеальн|чудов|браво|вгада|переможе|найкращ|точно|скарб/i;
const FAIL = /ніхто не|мимо|промах|провал|не вгад|помилк|програ|впа[вл]|зламав|розвалив|на міну|на жаль|зіпсува|не встиг|жоден|вибуває|бабах/i;

/** Настрій репліки за її ключем і текстом */
export function moodOf(key: string, text: string): Mood | null {
  if (key === "intro" || key.startsWith("intro")) return "intro";
  if (key === "final" || key === "over" || key.startsWith("end-") || key.startsWith("final")) return "final";
  // «Ніхто не вгадав» важить більше за «правильна відповідь — …»
  if (/ніхто не|жоден|провал/i.test(text)) return "fail";
  const fail = FAIL.test(text);
  const win = WIN.test(text);
  if (fail && !win) return "fail";
  if (win && !fail) return "win";
  return null;
}

let lastSpice = "";

/** Підкол перед реплікою — лише короткий: питання чи результат не мають чекати на довгий жарт */
const SHORT_BEFORE = 70;

/** Репліка ведучого з коментарем: before/after — коментар до чи після основного тексту */
export interface FlavoredLine {
  before: string | null;
  main: string;
  after: string | null;
}

/** Додати до репліки коментар у характері; random — для тестів */
export function flavorParts(persona: Persona, key: string, text: string, random: () => number = Math.random): FlavoredLine {
  const plain = { before: null, main: text, after: null };
  // Чужі слова ведучий лише зачитує, без своїх жартів
  if (persona.id === "classic" || !text || key.startsWith("say:")) return plain;
  // Спершу — підкол конкретним гравцям, а як не вийшло — звичайний коментар у характері
  const sense = moodOf(key, text);
  const place = (comment: string, wantBefore: boolean): FlavoredLine =>
    wantBefore && comment.length <= SHORT_BEFORE ? { before: comment, main: text, after: null } : { before: null, main: endSentence(text), after: comment };
  const jab = roast(sense, text, persona.heat, random);
  // Питання й оголошення краще звучать останніми — короткий підкол перед ними; після результату — в кінці
  if (jab) return place(jab, sense === "intro" || !sense);
  const mood = sense ?? (random() < 0.12 ? "filler" : null);
  if (!mood) return plain;
  const pool = persona.lines[mood]?.filter((l) => l !== lastSpice) ?? [];
  // Вступ і фінал — завжди, решта — через раз, щоб не набридало
  const chance = mood === "intro" || mood === "final" ? 1 : mood === "filler" ? 1 : 0.6;
  if (!pool.length || random() >= chance) return plain;
  const spice = pool[Math.floor(random() * pool.length)];
  lastSpice = spice;
  return place(spice, !(mood === "final" || mood === "win" || mood === "fail"));
}

/** Те саме одним рядком */
export function flavor(persona: Persona, key: string, text: string, random: () => number = Math.random): string {
  const f = flavorParts(persona, key, text, random);
  return [f.before, f.main, f.after].filter(Boolean).join(" ");
}

/** Закінчити речення, щоб підкол не злився з реплікою */
function endSentence(text: string) {
  const t = text.trimEnd();
  return /[.!?…»"')]$/.test(t) ? t : `${t}.`;
}

/** Що каже ведучий, коли прилітає альбатрос */
export function albatrossLine(persona: Persona, say: string, random: () => number = Math.random): string {
  const pool = persona.lines.albatross ?? [];
  if (!pool.length) return say;
  const jab = roast("albatross", say, persona.heat, random);
  return `${pool[Math.floor(random() * pool.length)]} ${jab ? `${endSentence(say)} ${jab}` : say}`;
}
