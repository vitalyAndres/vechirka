/**
 * «Руки-гаки»: бригада на всі руки. У кожного — рука-гак на тросі, якою керує телефон.
 * Фізика спільна й жива: важке самотужки не підняти, тож замовлення виконують гуртом.
 */

/** Світ: x праворуч, y угору; усі розміри — в умовних метрах */
export const HOOKS = {
  w: 32,
  h: 18,
  /** Швидкість руки, м/с */
  speed: 11,
  /** Як далеко рука дістає, щоб схопити */
  reach: 0.95,
  /** Наскільки рука може відтягнутися від того, що тримає */
  leash: 2.4,
} as const;

export const HK_COLORS = ["#ff4d5e", "#3aa0ff", "#ffc53d", "#36cf6b", "#b06cff", "#ff8a3d", "#22d3c5", "#ff6fb5"] as const;

export type HkPhase = "intro" | "brief" | "work" | "result" | "over" | "final";

// ---------- Умови зміни ----------

export type HkTwist = "butter" | "moon" | "tied" | "wind" | "mirror";
export const HK_TWISTS: Record<HkTwist, { emoji: string; title: string; text: string }> = {
  butter: { emoji: "🧈", title: "Масляні рукавиці", text: "Усе вислизає за три секунди — перехоплюйте одне в одного" },
  moon: { emoji: "🌙", title: "Місячна зміна", text: "Гравітація вихідна: усе легке, але летить далеко" },
  tied: { emoji: "🪢", title: "Зв'язані одним шнурком", text: "Руки попарно на мотузці — далеко одна від одної не втечуть" },
  wind: { emoji: "🌬️", title: "Протяг", text: "Хтось не зачинив вікно: речі здуває" },
  mirror: { emoji: "🪞", title: "Дзеркальні рукавиці", text: "Ліворуч — це праворуч. І навпаки. Удачі" },
};
export const HK_TWIST_LIST = Object.keys(HK_TWISTS) as HkTwist[];

// ---------- Замовлення ----------

export type HkOrderId =
  | "sort" | "piano" | "sofa" | "soup" | "tower" | "sling" | "scales" | "wire" | "well" | "sheep" | "drum" | "wreck"
  | "lamps" | "sign" | "photo" | "pipes" | "gears" | "laser" | "jugs" | "cake" | "ferry" | "lift" | "doors" | "bells" | "glass" | "pack";
export type HkScenery = "street" | "yard" | "kitchen" | "farm" | "lab" | "room";

export interface HkOrder {
  id: HkOrderId;
  emoji: string;
  title: string;
  /** Хто замовляє */
  client: string;
  /** Що каже замовник */
  text: string;
  /** Фізична підказка */
  tip: string;
  /** Скільки секунд на роботу */
  time: number;
  /** 0 — розминка, 1 — робота, 2 — виклик */
  tier: 0 | 1 | 2;
  scenery: HkScenery;
  /** Головоломка: тут думають, а не лише тягають */
  brain?: true;
  /** Умови, які тут не пасують */
  no?: HkTwist[];
}

export const HK_ORDERS: readonly HkOrder[] = [
  { id: "sort", emoji: "♻️", title: "Сміттєвий баскетбол", client: "Пан Василь, двірник", text: "Скло до скла, папір до паперу, риба — до риби. Не те в баку — бак плюється.", tip: "Кидай на розгоні! І стеж за баками: вони міняються місцями", time: 75, tier: 0, scenery: "yard", no: ["moon"] },
  { id: "well", emoji: "🦆", title: "Качка в колодязі", client: "Фермерка Ганна", text: "Качка впала в колодязь і задоволена. А я — ні. Руками туди не лізти!", tip: "Каміння піднімає воду, а губки її п'ють. Губок не кидайте!", time: 70, tier: 0, scenery: "farm", no: ["tied"] },
  { id: "tower", emoji: "📦", title: "Вежа до лінії", client: "Архітектор-самоук", text: "Складіть моє барахло до червоної лінії. І заберіть руки — хай стоїть саме.", tip: "Широке — вниз, легке — нагору. Беріть за середину", time: 85, tier: 0, scenery: "room", no: ["wind", "moon"] },
  { id: "drum", emoji: "🐹", title: "Хом'як у пральці", client: "Стурбована господиня", text: "Хом'як у барабані. Він каже, що все гаразд, але виписуйте його звідти.", tip: "Хапайте за обід і крутіть усі в один бік: хом'як котиться вниз", time: 60, tier: 0, scenery: "room", no: ["moon", "wind", "butter"] },
  { id: "piano", emoji: "🎹", title: "Піаніно на балкон", client: "Пані Стефа, третій поверх", text: "Ліфта немає, сходів немає, совісті у вантажників теж немає. Піаніно на балкон, вазу — на піаніно!", tip: "Важке беруть гуртом і ставлять рівно. А тоді зверху — ваза", time: 60, tier: 1, scenery: "street", no: ["moon"] },
  { id: "soup", emoji: "🥟", title: "Вареники на стіл", client: "Бабуся Одарка", text: "Каструлю на стіл, вареники — в каструлі. Хто розсипле, той не їсть.", tip: "За обидві ручки, рівно й без ривків. Розсипане можна зібрати", time: 70, tier: 1, scenery: "kitchen", no: ["butter", "moon", "wind"] },
  { id: "scales", emoji: "⚖️", title: "Ваги впертого аптекаря", client: "Аптекар Зенон", text: "Розкладіть усе порівну. Подушка важить кілограм, цвях — дев'ять. Не питайте.", tip: "Суми на шальках мають зрівнятися. Де знак питання — зважте й порахуйте", time: 100, tier: 1, scenery: "lab", brain: true, no: ["wind", "tied"] },
  { id: "wire", emoji: "💡", title: "Дайте світло!", client: "Сусід, у якого серіал", text: "Проводка згоріла, а в мене фінал сезону! З'єднайте клеми хоч ложками.", tip: "Метал до металу — і чотири секунди не ворушіться. Дерево струму не проводить!", time: 50, tier: 1, scenery: "lab", brain: true, no: ["butter", "moon", "wind"] },
  { id: "sling", emoji: "🍉", title: "Нагодуй бегемота", client: "Зоопарк, нічна зміна", text: "Бегемот голодний, підходити страшно. Ось кавуни, ось рогатка.", tip: "Відтягніть кавун гуртом і відпустіть одночасно — на «три»!", time: 80, tier: 1, scenery: "farm", no: ["moon", "tied"] },
  { id: "lamps", emoji: "🎄", title: "Уперта гірлянда", client: "Завгосп клубу", text: "Смикаєш одну лампочку — блимають і сусідні. Засвітіть усі. Електрик пішов у монастир.", tip: "Кожна лампа перемикає себе й сусідів хрестом. Спершу думайте, тоді смикайте", time: 90, tier: 0, scenery: "room", brain: true, no: ["butter", "moon", "wind"] },
  { id: "bells", emoji: "🔔", title: "Дзвони на пам'ять", client: "Глухуватий дзвонар", text: "Я дзвоню — ви повторюєте. Помилитесь — почнемо спочатку. Я нікуди не поспішаю.", tip: "Розберіть дзвони: кожному свій. І слухайте, хто за ким", time: 90, tier: 0, scenery: "yard", brain: true, no: ["butter", "moon", "wind"] },
  { id: "sign", emoji: "🔤", title: "Вивіска впала", client: "Власник, що забув назву", text: "Літери осипались, а що тут було — не пам'ятаю. Є підказка. І є зайві літери.", tip: "Відгадайте слово за підказкою й почепіть літери. Зайві лишіть на підлозі", time: 95, tier: 1, scenery: "street", brain: true },
  { id: "photo", emoji: "🖼️", title: "Портрет із шматків", client: "Музей, який нічого не бачив", text: "Полотно чхнуло й розсипалось. Складіть, поки не прийшла директорка.", tip: "Шматки не крутяться: шукайте місце. Не те місце — усі хибні впадуть", time: 100, tier: 1, scenery: "room", brain: true },
  { id: "pipes", emoji: "🚰", title: "Сантехнік у відпустці", client: "Мокра сусідка", text: "Вода має дійти від крана до ванни. Труби не крутяться, бетон не довбати.", tip: "Прокладіть шлях із того, що є. Труби повернути не можна — думайте, куди яку", time: 100, tier: 1, scenery: "lab", brain: true },
  { id: "gears", emoji: "⚙️", title: "Годинник без мізків", client: "Міська рада", text: "Годинник на вежі стоїть з минулого тижня. Шестерні є. Інструкції немає.", tip: "Сусідні шестерні мають торкатись. Завелика не влізе, замала не дістане", time: 95, tier: 1, scenery: "lab", brain: true },
  { id: "lift", emoji: "🛗", title: "Ліфт на гирях", client: "Консьєржка баба Ніна", text: "Скільки кілограмів на платформі — на той поверх і їде. Мешканці вже кричать.", tip: "Сума гир — це номер поверху. Рахуйте вголос і тримайте рівно секунду", time: 105, tier: 1, scenery: "street", brain: true },
  { id: "laser", emoji: "🔦", title: "Сонце для кактуса", client: "Ботанік з підвалу", text: "Кактус не бачив світла з вересня. Ось промінь, ось дзеркала. Не світіть мені в око.", tip: "Крутіть дзеркала за край, доки промінь не влучить у кактус, — і замріть", time: 100, tier: 2, scenery: "lab", brain: true, no: ["butter"] },
  { id: "jugs", emoji: "🧪", title: "Рівно стільки літрів", client: "Знахарка Горпина", text: "Мірок немає, самі глечики. Помилитесь на літр — у когось виросте хвіст.", tip: "Набрати під краном, вилити в злив, перелити з одного над іншим", time: 140, tier: 2, scenery: "farm", brain: true, no: ["butter", "wind"] },
  { id: "cake", emoji: "🎂", title: "Торт переїжджає", client: "Наречена за п'ять хвилин до", text: "Торт — на правий стіл! По одному ярусу. Більший на менший не класти, не звірі ж.", tip: "Середній стіл — для пересадки. Спершу вивільніть найбільший ярус", time: 130, tier: 2, scenery: "kitchen", brain: true, no: ["butter"] },
  { id: "ferry", emoji: "🚣", title: "Вовк, коза й капуста", client: "Поромник, що звільнився", text: "Човен бере одного. Вовк їсть козу, коза їсть капусту. Я все. Далі самі.", tip: "Без нагляду не лишайте вовка з козою й козу з капустою. Човен тягніть руками", time: 130, tier: 2, scenery: "farm", brain: true, no: ["butter", "tied"] },
  { id: "doors", emoji: "🚪", title: "Двері з характером", client: "Банкір, що забув усе", text: "Сейф треба викотити. Важелі відчиняють двері. Який котрі — таємниця. Навіть від мене.", tip: "Двері відчинені, поки важіль тримають. Одні шукають важіль, інші котять сейф", time: 100, tier: 2, scenery: "lab", brain: true, no: ["butter", "tied", "moon"] },
  { id: "pack", emoji: "🧳", title: "Валіза не закривається", client: "Родина перед вильотом", text: "Усе це влізе. Дружина сказала, що влізе. Не сперечайтеся з дружиною.", tip: "Заповніть кожну клітинку. Не влазить — виймайте й перекладайте", time: 115, tier: 2, scenery: "room", brain: true },
  { id: "glass", emoji: "💎", title: "Люстра з приданого", client: "Графиня, яка все бачить", text: "Кришталь, вісімнадцяте століття. Три подряпини — і ви мій довічний дворецький.", tip: "Несіть гуртом і повільно. Торкнетесь стіни тричі — несіть нову", time: 75, tier: 2, scenery: "room", no: ["butter", "moon", "wind"] },
  { id: "sofa", emoji: "🛋️", title: "Диван за ріг", client: "Подружжя, яке мовчить", text: "Диван має бути нагорі. Ми вже намагалися. Ми вже не розмовляємо.", tip: "Один край уперед, інший за ним. У кутку — ставте сторчма", time: 75, tier: 2, scenery: "room", no: ["moon", "mirror"] },
  { id: "sheep", emoji: "🐑", title: "Вівці переходять", client: "Пастух, що проспав", text: "Вівці вже йдуть. Про прірву вони не знають. І не хочуть знати.", tip: "Кладіть дошки через провалля й притримуйте, поки йдуть", time: 85, tier: 2, scenery: "farm", no: ["butter", "moon", "wind", "tied"] },
  { id: "wreck", emoji: "🏚️", title: "Знести сарай", client: "Щасливий спадкоємець", text: "Дідів сарай — під знос. Куля на ланцюзі — у комплекті. Близько не підходити.", tip: "Відтягніть кулю всі разом — і відпустіть. Що вище, то гучніше", time: 60, tier: 2, scenery: "yard", no: ["moon", "wind"] },
];
export const hkOrder = (id: string | null | undefined) => HK_ORDERS.find((o) => o.id === id) ?? null;

/** Скільки замовлень у зміні за режимом */
export const HK_SHIFTS: Record<string, number> = { shift: 6, short: 4, brain: 6, double: 10 };

/** Черга замовлень: починаємо з легшого, далі складніше; головоломки — через одне (або самі вони); повтори — лише коли все вже було */
export function hkPlan(count: number, random: () => number, used: (id: HkOrderId) => number = () => 0, brains = false): HkOrder[] {
  const pool = HK_ORDERS.map((o) => ({ o, k: random() + used(o.id) * 10 })).sort((a, b) => a.k - b.k);
  const out: HkOrder[] = [];
  const flip = random() < 0.5 ? 1 : 0;
  while (out.length < count && pool.length) {
    const i = out.length;
    const tier = i === 0 ? 0 : i === count - 1 ? 2 : i < count / 2 ? 1 : i % 2 ? 2 : 1;
    const brain = brains || i % 2 === flip;
    // Свіже важливіше за складність і вид: старе замовлення — лише коли нового вже немає
    const cost = (p: (typeof pool)[number]) => Math.floor(p.k / 10) * 100 + (!!p.o.brain === brain ? 0 : brains ? 1000 : 3) + Math.abs(p.o.tier - tier) * (i === 0 || i === count - 1 ? 10 : 2);
    const best = pool.reduce((a, b) => (cost(b) < cost(a) ? b : a));
    pool.splice(pool.indexOf(best), 1);
    out.push(best.o);
  }
  return out;
}

// ---------- Сцена ----------

export type HkShape = { c: [number, number, number] } | { p: [number, number][] };

export interface HkThing {
  id: number;
  /** Як малювати */
  look: string;
  shapes: HkShape[];
  /** Нерухоме: де стоїть (рухомі — в кадрах) */
  at?: [number, number, number];
  tint?: number;
  label?: string;
}

export interface HkZone {
  /** goal — сюди, nogo — руками не можна, line — висота, вода — в кадрі */
  kind: "goal" | "nogo" | "line" | "water";
  r: [number, number, number, number];
  label?: string;
}

export interface HkScene {
  /** Росте, коли з'явились нові речі */
  v: number;
  things: HkThing[];
  zones: HkZone[];
}

/**
 * Кадр фізики (координати ×100):
 * o — рухомі речі: [id, x, y, кут, …] поспіль;
 * h — руки в порядку order: [x, y, стан (0 — розкрита, 1 — стиснута, 2 — тримає, 3 — гравець зник), x і y місця хвату, натяг у %];
 * g — важке, якому бракує рук: [id речі, скільки тримає, скільки треба];
 * p — прогрес ×1000; n — зроблено / треба; k — скільки ще протримати, 0…100 (−1 — нема чого тримати);
 * x — особливе для замовлення (рівень води, струм, рогатка…);
 * e — події: [тип, x, y, сила].
 */
export interface HkFrame {
  t: number;
  r: number;
  o: number[];
  h: [number, number, number, number, number, number][];
  g?: [number, number, number][];
  p: number;
  n?: [number, number];
  k: number;
  x?: number[];
  e: [number, number, number, number][];
}

export const HK_EVENT = { grab: 1, drop: 2, thud: 3, good: 4, bad: 5, splash: 6, zap: 7, shot: 8, bleat: 9, slip: 10, bell: 11, pour: 12 } as const;

// ---------- Бали ----------

export const HK_POINTS = {
  /** Замовлення виконано + за кожну зірку */
  done: 200,
  star: 100,
  /** Не встигли — частка від цього за зроблене */
  partial: 150,
  /** «Золотий гак» замовлення: найбільше корисної роботи */
  hook: 100,
  /** Останнє замовлення — подвійне */
  finalMult: 2,
};

/** Зірки — за запас часу */
export const hkStars = (left: number) => (left >= 0.45 ? 3 : left >= 0.18 ? 2 : 1);

export type HkNoteKind = "idle" | "drops" | "tug" | "heavy" | "half";
export interface HkNote {
  id: number;
  kind: HkNoteKind;
  who: string | null;
}

export interface HkResult {
  order: HkOrderId;
  ok: boolean;
  stars: number;
  /** Частка зробленого, 0…1 */
  progress: number;
  /** Скільки секунд пішло */
  took: number;
  points: number;
  /** «Золотий гак» */
  best: string | null;
}

export interface HkAward {
  id: string;
  emoji: string;
  title: string;
  playerId: string;
  text: string;
}

export interface HkPublic {
  phase: HkPhase;
  serverNow: number;
  timer: { endsAt: number; duration: number } | null;
  round: number;
  rounds: number;
  order: HkOrderId | null;
  twist: HkTwist | null;
  scene: HkScene | null;
  /** Порядок рук у кадрах */
  hands: { id: string; color: number }[];
  /** «Зв'язані»: пари індексів рук */
  pairs: [number, number][];
  result: HkResult | null;
  history: HkResult[];
  note: HkNote | null;
  awards: HkAward[];
}

export interface HkPrivate {
  color: number;
  /** Що в руці: скільки рук уже тримає і скільки треба, щоб підняти */
  hold: { name: string; look: string; hands: number; need: number } | null;
  /** Щойно вислизнуло (росте з кожним разом — для вібрації) */
  slips: number;
}

export type HkAction = { t: "joy"; x: number; y: number } | { t: "grab"; on: boolean };
