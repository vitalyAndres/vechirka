/**
 * «Гарі Шпротер»: усі гравці зачаровані — хто жаба, хто шпрота з гарбузом на голові.
 * Кожен отримує одну чарівну паличку зі своїм ефектом. Мета — спільно розчаклувати всіх.
 *
 * Вихідний стан кожного уроку отримуємо, «прокручуючи» чари назад лише тими паличками,
 * що роздали гравцям, і лише ефектами, які скасовують самі себе (застосуй двічі — і нічого не було).
 * Тому розв'язок завжди існує: досить повторити ті самі чари у зворотному порядку,
 * а раундів дається із запасом.
 */

export type ShBody = "human" | "frog" | "sprat" | "chicken" | "snail" | "cat" | "duck" | "potato";
export type ShColor = "none" | "green" | "blue" | "pink" | "gold";
export type ShHat = "none" | "pumpkin" | "bucket" | "teapot" | "cactus" | "cake" | "mushroom";
export type ShSize = "normal" | "tiny" | "giant";

/** Вигляд гравця */
export interface ShForm {
  body: ShBody;
  color: ShColor;
  hat: ShHat;
  size: ShSize;
  /** Догори дриґом */
  flip: boolean;
}

export const SH_NORMAL: ShForm = { body: "human", color: "none", hat: "none", size: "normal", flip: false };

export const SH_BODIES: Record<ShBody, { emoji: string; name: string; as: string; sound: string }> = {
  human: { emoji: "", name: "людина", as: "людиною", sound: "" },
  frog: { emoji: "🐸", name: "жаба", as: "жабою", sound: "Ква!" },
  sprat: { emoji: "🐟", name: "шпрота", as: "шпротою", sound: "Бульк!" },
  chicken: { emoji: "🐔", name: "курка", as: "куркою", sound: "Ко-ко-ко!" },
  snail: { emoji: "🐌", name: "равлик", as: "равликом", sound: "Не… поспішайте…" },
  cat: { emoji: "🐱", name: "кіт", as: "котом", sound: "Мяу. Де мій корм?" },
  duck: { emoji: "🦆", name: "качка", as: "качкою", sound: "Кря!" },
  potato: { emoji: "🥔", name: "картопля", as: "картоплею", sound: "…" },
};

export const SH_COLORS: Record<ShColor, { name: string; hex: string; on: string; off: string }> = {
  none: { name: "звичайний", hex: "", on: "", off: "" },
  green: { name: "зелений", hex: "#52c41a", on: "зеленіє", off: "втрачає зелень" },
  blue: { name: "синій", hex: "#2f80ff", on: "синіє", off: "вже не синій колір" },
  pink: { name: "рожевий", hex: "#ff6fb5", on: "рожевіє", off: "вже не рожевий колір" },
  gold: { name: "золотий", hex: "#ffc53d", on: "блищить золотом", off: "тьмяніє до норми" },
};

export const SH_HATS: Record<ShHat, { emoji: string; name: string }> = {
  none: { emoji: "", name: "" },
  pumpkin: { emoji: "🎃", name: "гарбуз" },
  bucket: { emoji: "🪣", name: "відро" },
  teapot: { emoji: "🫖", name: "чайник" },
  cactus: { emoji: "🌵", name: "кактус" },
  cake: { emoji: "🎂", name: "торт" },
  mushroom: { emoji: "🍄", name: "мухомор" },
};

export const SH_SIZES: Record<ShSize, { name: string; scale: number; on: string; off: string }> = {
  normal: { name: "звичайний", scale: 1, on: "", off: "" },
  tiny: { name: "крихітний", scale: 0.6, on: "зменшується до розміру ґудзика", off: "виростає до норми" },
  giant: { name: "велетенський", scale: 1.4, on: "росте до стелі", off: "здувається до норми" },
};

/** Скільки заклять на гравцеві (0 — розчаклований) */
export function curseCount(f: ShForm): number {
  return (
    Number(f.body !== "human") + Number(f.color !== "none") + Number(f.hat !== "none") + Number(f.size !== "normal") + Number(f.flip)
  );
}

export function isNormal(f: ShForm): boolean {
  return curseCount(f) === 0;
}

export function totalCurses(forms: Record<string, ShForm>): number {
  return Object.values(forms).reduce((s, f) => s + curseCount(f), 0);
}

// ---------- Палички ----------

type Toggle =
  | { attr: "body"; v: Exclude<ShBody, "human"> }
  | { attr: "color"; v: Exclude<ShColor, "none"> }
  | { attr: "hat"; v: Exclude<ShHat, "none"> }
  | { attr: "size"; v: Exclude<ShSize, "normal"> }
  | { attr: "flip" };

export type ShEffect =
  /** Цілі: звичайне ↔ задане (якщо ціль у третьому стані — чари відскакують). Кілька частин — комбо. */
  | { k: "toggle"; parts: Toggle[] }
  /** Перевернути всіх гравців */
  | { k: "flipAll" }
  /** Перевернути себе й ціль */
  | { k: "flipBoth" }
  /** Обмінятися з ціллю: усім виглядом або однією рисою */
  | { k: "swap"; attr?: "body" | "hat" | "color" }
  /** Ціль стає копією чарівника */
  | { k: "copy" }
  /** Ціль стає такою ж, як гравець №1 */
  | { k: "likeFirst" }
  /** Чарівник стає копією цілі */
  | { k: "mirror" }
  /** Зняти з цілі одне закляття */
  | { k: "anti" }
  /** Скасувати останні чари уроку */
  | { k: "undo" };

export type ShTarget = "any" | "other" | "none";

export interface ShWand {
  id: string;
  name: string;
  emoji: string;
  /** Що робить — коротко й точно */
  desc: string;
  /** Жарт на картці */
  joke: string;
  effect: ShEffect;
  target: ShTarget;
  /** Ефект скасовує сам себе — такими паличками заплутуємо урок */
  involutive: boolean;
}

const t = (parts: Toggle[]): ShEffect => ({ k: "toggle", parts });

const W = (
  id: string,
  emoji: string,
  name: string,
  desc: string,
  joke: string,
  effect: ShEffect,
  target: ShTarget = "any",
  involutive = true,
): ShWand => ({ id, emoji, name, desc, joke, effect, target, involutive });

export const SH_WANDS: ShWand[] = [
  // Тіла
  W("frog", "🐸", "Жабоквакус", "Людина ↔ жаба", "Цілунки не допомагають. Перевірено на трьох принцах.", t([{ attr: "body", v: "frog" }])),
  W("sprat", "🐟", "Шпротіус Консервус", "Людина ↔ шпрота", "В олії, але з гідністю.", t([{ attr: "body", v: "sprat" }])),
  W("chicken", "🐔", "Курячий апгрейд", "Людина ↔ курка", "Що було раніше — курка чи паличка? Тепер відомо.", t([{ attr: "body", v: "chicken" }])),
  W("snail", "🐌", "Равликофікатор", "Людина ↔ равлик", "Відповідає на повідомлення раз на тиждень. Як і раніше.", t([{ attr: "body", v: "snail" }])),
  W("cat", "🐱", "Котомантія", "Людина ↔ кіт", "Нарешті можна спати 18 годин на добу без докорів.", t([{ attr: "body", v: "cat" }])),
  W("duck", "🦆", "Крякнутус", "Людина ↔ качка", "Ходить як качка, крякає як качка… Ну, ви зрозуміли.", t([{ attr: "body", v: "duck" }])),
  W("potato", "🥔", "Картоплезис", "Людина ↔ картопля", "Картопля — друге хліб. А ти тепер — перша картопля.", t([{ attr: "body", v: "potato" }])),
  // Кольори
  W("green", "🟢", "Зеленка всемогутня", "Звичайний колір ↔ зелений", "Як після вітрянки, але веселіше.", t([{ attr: "color", v: "green" }])),
  W("blue", "🔵", "Синьочарій", "Звичайний колір ↔ синій", "Тепер завжди є відмовка: «Холодно тут у вас».", t([{ attr: "color", v: "blue" }])),
  W("pink", "🩷", "Рожеві окуляри", "Звичайний колір ↔ рожевий", "Світ прекрасний, навіть якщо ти шпрота.", t([{ attr: "color", v: "pink" }])),
  W("gold", "🟡", "Позолотус", "Звичайний колір ↔ золотий", "Дорожчає на очах. Здавати в ломбард заборонено.", t([{ attr: "color", v: "gold" }])),
  // Капелюхи
  W("pumpkin", "🎃", "Гарбузомет", "Без капелюха ↔ гарбуз на голові", "«Дати гарбуза» — тепер буквально.", t([{ attr: "hat", v: "pumpkin" }])),
  W("bucket", "🪣", "Відро мудрості", "Без капелюха ↔ відро на голові", "Мудрості не додалося, а відро — так.", t([{ attr: "hat", v: "bucket" }])),
  W("teapot", "🫖", "Чайникус", "Без капелюха ↔ чайник на голові", "Офіційне посвідчення чайника. З носиком.", t([{ attr: "hat", v: "teapot" }])),
  W("cactus", "🌵", "Кактусна корона", "Без капелюха ↔ кактус на голові", "Обійми тимчасово скасовано.", t([{ attr: "hat", v: "cactus" }])),
  W("cake", "🎂", "Тортокинь", "Без капелюха ↔ торт на голові", "Свято щодня! Щоправда, голова липка.", t([{ attr: "hat", v: "cake" }])),
  W("mushroom", "🍄", "Мухоморія", "Без капелюха ↔ мухомор на голові", "Не їсти! Це чийсь капелюх.", t([{ attr: "hat", v: "mushroom" }])),
  // Розмір
  W("tiny", "🔬", "Зменшувач", "Звичайний розмір ↔ крихітний", "Тепер влазить у кишеню. Разом із телефоном.", t([{ attr: "size", v: "tiny" }])),
  W("giant", "🏔️", "Розростатор", "Звичайний розмір ↔ велетенський", "Головою в стелю. Стеля незадоволена.", t([{ attr: "size", v: "giant" }])),
  // Догори дриґом
  W("flip", "🙃", "Перевертус", "Перевертає ціль догори дриґом (і назад)", "Кров приливає до мозку — може, порозумнішає.", t([{ attr: "flip" }])),
  W("flipAll", "🌀", "Великий перекид", "Перевертає ВСІХ гравців одразу", "Світ перекинувся. Як і щопонеділка.", { k: "flipAll" }, "none"),
  W("flipBoth", "🤸", "Акробатус", "Перевертає і тебе, і ціль", "Удвох перекидатися веселіше.", { k: "flipBoth" }, "other"),
  // Обміни
  W("swap", "🔄", "Тілообмінник", "Ти й ціль обмінюєтеся всім виглядом", "«Ти — це я, а я — це ти». Дивно, але чесно.", { k: "swap" }, "other"),
  W("swapBody", "🫂", "Обмін тушками", "Ти й ціль обмінюєтеся тілами", "Тепер у тебе чужі лапки. Або плавці.", { k: "swap", attr: "body" }, "other"),
  W("swapHat", "🎩", "Капелюхообмін", "Ти й ціль обмінюєтеся капелюхами", "Мода циркулює. Воші — теж.", { k: "swap", attr: "hat" }, "other"),
  W("swapColor", "🎨", "Фарбообмін", "Ти й ціль обмінюєтеся кольором", "Хто з вас тепер зелений — вирішить суд.", { k: "swap", attr: "color" }, "other"),
  // Комбо
  W(
    "frogCake",
    "🎉",
    "Жаба-іменинник",
    "Людина ↔ жаба і без капелюха ↔ торт",
    "Ква-ква-ква! З днем народження!",
    t([
      { attr: "body", v: "frog" },
      { attr: "hat", v: "cake" },
    ]),
  ),
  W(
    "goldSprat",
    "✨",
    "Золота шпрота",
    "Людина ↔ шпрота і звичайний колір ↔ золотий",
    "Виконує три бажання. Але не твої.",
    t([
      { attr: "body", v: "sprat" },
      { attr: "color", v: "gold" },
    ]),
  ),
  W(
    "kitten",
    "🧶",
    "Кошенятор",
    "Людина ↔ кіт і звичайний розмір ↔ крихітний",
    "Мімімі-рівень: смертельний.",
    t([
      { attr: "body", v: "cat" },
      { attr: "size", v: "tiny" },
    ]),
  ),
  W(
    "duckzilla",
    "🦖",
    "Качкозавр",
    "Людина ↔ качка і звичайний розмір ↔ велетенський",
    "КРЯ!!! (місто евакуйовано)",
    t([
      { attr: "body", v: "duck" },
      { attr: "size", v: "giant" },
    ]),
  ),
  W(
    "acroSnail",
    "🎪",
    "Равлик-акробат",
    "Людина ↔ равлик і перевертає ціль",
    "Сальто за 40 хвилин. Світовий рекорд!",
    t([{ attr: "body", v: "snail" }, { attr: "flip" }]),
  ),
  W(
    "potatoPot",
    "🍲",
    "Борщова магія",
    "Людина ↔ картопля і без капелюха ↔ чайник",
    "Половина борщу вже готова.",
    t([
      { attr: "body", v: "potato" },
      { attr: "hat", v: "teapot" },
    ]),
  ),
  // Помічники (не заплутують урок, але дуже допомагають… або шкодять)
  W("copy", "📠", "Ксерокс-абра", "Ціль стає точною копією тебе", "Друкує людей. Тонер не потрібен.", { k: "copy" }, "other", false),
  W("likeFirst", "1️⃣", "Паличка Першого", "Ціль стає такою ж, як гравець №1", "Рівняйсь на першого! Навіть якщо перший — шпрота.", { k: "likeFirst" }, "any", false),
  W("mirror", "🪞", "Дзеркальце", "ТИ стаєш точною копією цілі", "Хочу як у сусіда!", { k: "mirror" }, "other", false),
  W("anti", "🧹", "Антизакляття", "Знімає з цілі одне закляття", "Прибирає одне закляття. Решту — після свят.", { k: "anti" }, "any", false),
  W("undo", "⏪", "Ой, не те!", "Скасовує останні чари уроку (чиї завгодно)", "Магічний Ctrl+Z. Працює і в житті? Ні.", { k: "undo" }, "none", false),
];

export const SH_WAND_BY_ID: Record<string, ShWand> = Object.fromEntries(SH_WANDS.map((w) => [w.id, w]));

// ---------- Застосування ----------

function applyToggle(f: ShForm, p: Toggle): ShForm {
  switch (p.attr) {
    case "body":
      return f.body === "human" ? { ...f, body: p.v } : f.body === p.v ? { ...f, body: "human" } : f;
    case "color":
      return f.color === "none" ? { ...f, color: p.v } : f.color === p.v ? { ...f, color: "none" } : f;
    case "hat":
      return f.hat === "none" ? { ...f, hat: p.v } : f.hat === p.v ? { ...f, hat: "none" } : f;
    case "size":
      return f.size === "normal" ? { ...f, size: p.v } : f.size === p.v ? { ...f, size: "normal" } : f;
    case "flip":
      return { ...f, flip: !f.flip };
  }
}

/** Порядок, у якому «Антизакляття» знімає закляття */
function removeOne(f: ShForm): ShForm {
  if (f.body !== "human") return { ...f, body: "human" };
  if (f.hat !== "none") return { ...f, hat: "none" };
  if (f.color !== "none") return { ...f, color: "none" };
  if (f.size !== "normal") return { ...f, size: "normal" };
  if (f.flip) return { ...f, flip: false };
  return f;
}

export function sameForm(a: ShForm, b: ShForm): boolean {
  return a.body === b.body && a.color === b.color && a.hat === b.hat && a.size === b.size && a.flip === b.flip;
}

/**
 * Застосувати паличку. Чиста функція: і сервер, і телефон (передперегляд) рахують однаково.
 * «Ой, не те!» тут не обробляється — для нього потрібна історія (див. сервер).
 */
export function applyWand(
  forms: Record<string, ShForm>,
  wand: ShWand,
  caster: string,
  target: string | null,
  firstId: string,
): Record<string, ShForm> {
  const out = { ...forms };
  const e = wand.effect;
  const tg = target && out[target] ? target : null;
  switch (e.k) {
    case "toggle":
      if (tg) out[tg] = e.parts.reduce(applyToggle, out[tg]);
      break;
    case "flipAll":
      for (const id of Object.keys(out)) out[id] = { ...out[id], flip: !out[id].flip };
      break;
    case "flipBoth":
      if (tg && tg !== caster) {
        out[tg] = { ...out[tg], flip: !out[tg].flip };
        out[caster] = { ...out[caster], flip: !out[caster].flip };
      }
      break;
    case "swap":
      if (tg && tg !== caster) {
        const a = out[caster];
        const b = out[tg];
        if (!e.attr) {
          out[caster] = b;
          out[tg] = a;
        } else {
          out[caster] = { ...a, [e.attr]: b[e.attr] };
          out[tg] = { ...b, [e.attr]: a[e.attr] };
        }
      }
      break;
    case "copy":
      if (tg && tg !== caster) out[tg] = { ...out[caster] };
      break;
    case "likeFirst":
      if (tg && out[firstId]) out[tg] = { ...out[firstId] };
      break;
    case "mirror":
      if (tg && tg !== caster) out[caster] = { ...out[tg] };
      break;
    case "anti":
      if (tg) out[tg] = removeOne(out[tg]);
      break;
    case "undo":
      break;
  }
  return out;
}

/** Кого можна обрати ціллю */
export function wandTargets(wand: ShWand, caster: string, ids: string[]): string[] {
  if (wand.target === "none") return [];
  if (wand.target === "other") return ids.filter((id) => id !== caster);
  return ids;
}

/** Що змінилося у вигляді: фрази в теперішньому часі («стає жабою», «скидає гарбуз») */
export function describeChange(before: ShForm, after: ShForm): string[] {
  const out: string[] = [];
  if (before.body !== after.body)
    out.push(after.body === "human" ? "знову людина" : `стає ${SH_BODIES[after.body].as}`);
  if (before.hat !== after.hat) {
    if (after.hat === "none") out.push(`скидає ${SH_HATS[before.hat].name}`);
    else if (before.hat === "none") out.push(`отримує на голову ${SH_HATS[after.hat].name}`);
    else out.push(`міняє ${SH_HATS[before.hat].name} на ${SH_HATS[after.hat].name}`);
  }
  if (before.color !== after.color) out.push(after.color === "none" ? "повертає свій колір" : SH_COLORS[after.color].on);
  if (before.size !== after.size)
    out.push(after.size === "normal" ? SH_SIZES[before.size].off : SH_SIZES[after.size].on);
  if (before.flip !== after.flip) out.push(after.flip ? "перекидається догори дриґом" : "стає на ноги");
  return out;
}

/** Опис закляття для людей: «жаба, гарбуз, зелений колір» */
export function formLabel(f: ShForm): string {
  const parts: string[] = [];
  if (f.body !== "human") parts.push(SH_BODIES[f.body].name);
  if (f.hat !== "none") parts.push(SH_HATS[f.hat].name);
  if (f.color !== "none") parts.push(`${SH_COLORS[f.color].name} колір`);
  if (f.size !== "normal") parts.push(SH_SIZES[f.size].name);
  if (f.flip) parts.push("догори дриґом");
  return parts.length ? parts.join(", ") : "без заклять";
}

// ---------- Стан гри ----------

export type ShPhase = "intro" | "lesson" | "cast" | "cleared" | "failed" | "final";

export interface ShEvent {
  n: number;
  caster: string;
  target: string | null;
  wand: string;
  /** Скільки заклять зняли (мінус — додали) по всіх гравцях */
  delta: number;
  /** Нічого не змінилося — магія відскочила */
  bounced: boolean;
  /** Хто як змінився (для анімації на ТВ) */
  changed: string[];
  text: string;
  /** Бали чарівникові */
  points: number;
}

export interface ShAward {
  id: string;
  emoji: string;
  title: string;
  playerId: string;
  text: string;
}

export interface ShPublic {
  phase: ShPhase;
  serverNow: number;
  timer: { endsAt: number; duration: number } | null;
  /** Номер уроку (1-based) і скільки всього */
  lesson: number;
  lessons: number;
  lessonTitle: string;
  round: number;
  rounds: number;
  /** Найкоротший відомий шлях — скільки раундів заплутували */
  par: number;
  forms: Record<string, ShForm>;
  /** Хто гравець №1 (для «Палички Першого») */
  firstId: string;
  /** Паличка кожного гравця — відкрито, бо гра командна */
  wands: Record<string, string>;
  /** Хто вже чаклував (або пропустив) у цьому раунді */
  acted: string[];
  passed: string[];
  events: ShEvent[];
  /** Підказка кришталевої кулі */
  hint: { caster: string; target: string | null; gain: number } | null;
  /** Чи є що скасовувати */
  canUndo: boolean;
  /** Результат уроку */
  result: { cleared: boolean; bonus: number; left: number; roundsUsed: number } | null;
  /** Уроків пройдено */
  cleared: number;
  gained: Record<string, number>;
  awards: ShAward[];
}

export type ShAction = { t: "cast"; target: string | null } | { t: "pass" };

export const SH_POINTS = {
  /** За кожне зняте закляття (сумарно по всіх) */
  perCurse: 100,
  /** Кожному за пройдений урок */
  clear: 300,
  /** Кожному за кожен невикористаний раунд */
  spareRound: 100,
};
