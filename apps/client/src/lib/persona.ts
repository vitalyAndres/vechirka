/**
 * Характер ведучого: тембр, темп і власні коментарі до подій гри.
 * Репліки — без роду (теперішній час, множина, безособові форми), бо ведучий може бути ким завгодно,
 * а звертається він до всіх гравців.
 */

export type PersonaId = "classic" | "sport" | "drama" | "grumpy" | "pirate";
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
    lines: {
      albatross: ["Ой! Знову цей альбатрос."],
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
    lines: {
      intro: ["Увага, увага! Стадіон завмер!", "Ми в прямому ефірі, друзі!", "Трибуни шаленіють, починаємо!"],
      win: ["Неймовірно! Це треба бачити в повторі!", "Яка точність! Яка техніка!", "Го-о-ол! Тобто, правильно!", "Це рівень збірної!"],
      fail: ["Ох, повз ворота!", "Суддя показує жовту картку долі!", "Не той удар, не той!", "Тренер хапається за голову!"],
      final: ["Фінальний свисток! Яка гра!", "Це увійде в історію!", "Дякуємо командам за видовище!"],
      albatross: ["На поле вибігає птах! Охорона безсила!", "Несанкціонований альбатрос на полі!"],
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
    lines: {
      intro: ["Ну от, знову ці ігри.", "Гаразд, гаразд, починаємо. Тільки швидко.", "Хто це все придумав… Ну добре."],
      win: ["Ну, нормально. Не захоплює, але нормально.", "Навіть дивно, що вийшло.", "Гм. Пощастило."],
      fail: ["Хто б сумнівався.", "Ну звісно. Як завжди.", "Ох… і це вечірка?"],
      final: ["Нарешті кінець. Можна й чаю.", "Ну все, розходимось.", "Могло бути гірше. Хоча куди вже."],
      albatross: ["Знову цей птах. Хто його взагалі годує?", "Тільки альбатроса тут бракувало."],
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
    lines: {
      intro: ["Йо-хо-хо, команда!", "Свистати всіх нагору!", "Підняти вітрила, гра починається!"],
      win: ["Тисяча чортів, влучно!", "Оце скарб!", "Повний трюм золота!"],
      fail: ["Корабель дав течу!", "Якорем по палубі! Мимо!", "Кракен сміється з нас!"],
      final: ["Скарб поділено, юнги!", "Рому всім! Тобто, соку.", "Кидаємо якір. Добре попливли!"],
      albatross: ["Чайка на палубі! Тримайте здобич!", "Тисяча чортів, знову той альбатрос!"],
      filler: ["Арр!", "Вітер у вітрила!"],
    },
  },
];

export function getPersona(id: string | null | undefined): Persona {
  return PERSONAS.find((p) => p.id === id) ?? PERSONAS[0];
}

const WIN = /правильн|влуча|влучи|вітаємо|молодці|перемаг|потоп|рекорд|ідеальн|чудов|браво|вгада|переможе|найкращ|точно|скарб/i;
const FAIL = /ніхто не|мимо|промах|провал|не вгад|помилк|програ|впа[вл]|зламав|розвалив|на міну|на жаль|зіпсува|не встиг|жоден/i;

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

/** Додати до репліки коментар у характері; random — для тестів */
export function flavor(persona: Persona, key: string, text: string, random: () => number = Math.random): string {
  if (persona.id === "classic" || !text) return text;
  const mood = moodOf(key, text) ?? (random() < 0.12 ? "filler" : null);
  if (!mood) return text;
  const pool = persona.lines[mood]?.filter((l) => l !== lastSpice) ?? [];
  // Вступ і фінал — завжди, решта — через раз, щоб не набридало
  const chance = mood === "intro" || mood === "final" ? 1 : mood === "filler" ? 1 : 0.6;
  if (!pool.length || random() >= chance) return text;
  const spice = pool[Math.floor(random() * pool.length)];
  lastSpice = spice;
  return mood === "final" || mood === "win" || mood === "fail" ? `${text} ${spice}` : `${spice} ${text}`;
}

/** Що каже ведучий, коли прилітає альбатрос */
export function albatrossLine(persona: Persona, say: string, random: () => number = Math.random): string {
  const pool = persona.lines.albatross ?? [];
  if (!pool.length) return say;
  return `${pool[Math.floor(random() * pool.length)]} ${say}`;
}
