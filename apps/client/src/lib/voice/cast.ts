/**
 * Акторський склад: у кожній грі говорить свій персонаж, а не той самий диктор. Живих голосів
 * лише кілька, тож решту робить «студія» (studio.ts): зріст голосу (size), темп, висота й місце, де він звучить.
 */

/** Де й через що звучить голос */
export type Fx =
  | "dry" | "room" | "kitchen" | "hall" | "arena" | "cave" | "club" | "yard" | "pa" | "radio" | "phone" | "ghost" | "water" | "robot" | "old" | "night";

export interface SpeechStyle {
  pitch: number;
  rate: number;
  gender?: "m" | "f";
  /** Зріст голосу: 0,75 — велетень, 1,3 — бурундук. Змінюється тембр, а темп лишається */
  size?: number;
  fx?: Fx;
  /** Рядок англійською: читає англійський голос тієї ж статі */
  lang?: "en";
}

export interface Role extends SpeechStyle {
  /** Хто говорить — для меню й субтитрів */
  who: string;
}

const m = (who: string, fx: Fx, o: Partial<Role> = {}): Role => ({ who, fx, gender: "m", pitch: 1, rate: 1, ...o });
const f = (who: string, fx: Fx, o: Partial<Role> = {}): Role => ({ who, fx, gender: "f", pitch: 1, rate: 1, ...o });

export const CAST: Record<string, Role> = {
  // Сміх і дотепність
  bluff: m("Сом Степанович", "water", { size: 0.9, rate: 0.96 }),
  duel: m("Гусак Гервасій", "club", { size: 1.13, pitch: 1.08, rate: 1.03 }),
  wisdom: m("Мудрець Водопоя", "yard", { size: 0.86, rate: 0.93 }),
  rap: m("Емсі", "club", { size: 0.97, rate: 1.05 }),
  emoji: f("Голос кінозали", "hall"),
  manual: m("Голос цеху", "pa", { rate: 1.02 }),
  tale: m("Кіт-казкар", "room", { size: 1.09, pitch: 0.95, rate: 0.93 }),
  ad: m("Диктор реклами", "dry", { pitch: 0.95, rate: 1.05 }),
  powerpointer: f("Голос конференції", "hall", { rate: 1.02 }),
  telephone: f("Телефоністка", "phone", { pitch: 1.05 }),
  mem: m("Майстер мемарні", "pa", { size: 0.96 }),
  sing: m("Цап-ведучий", "club", { size: 1.1, pitch: 1.05 }),
  reverse: f("Голос студії", "dry", { rate: 0.98 }),
  gradus: m("Професор маразму", "kitchen", { size: 1.06, pitch: 1.06, rate: 1.02 }),
  golem: m("Доктор Швець", "cave", { size: 0.94, rate: 0.95 }),
  noise: f("Сусідка за стіною", "room", { size: 0.97, rate: 1.02 }),
  review: f("Голос крамниці", "dry", { pitch: 0.97, rate: 0.96 }),
  sms: f("Голос о третій ночі", "night", { size: 0.96, pitch: 0.92, rate: 0.93 }),
  curse: m("Секундант", "yard", { size: 0.95, pitch: 0.94, rate: 0.94 }),

  // Вікторини й слова
  quiz: f("Грозова Хмара", "arena", { size: 0.86, rate: 1 }),
  closer: f("Пані Статистика", "dry", { rate: 1.02 }),
  alias: m("Знавець з Австралії", "yard", { size: 1.04, rate: 1.03 }),
  words: f("Коментаторка перегонів", "arena", { pitch: 1.04, rate: 1.08 }),
  whoami: m("Ведучий у залі", "hall", { rate: 1 }),
  wheel: m("Ведучий студії", "hall", { pitch: 1.05, rate: 1.04 }),
  cities: f("Голос аеропорту", "pa", { rate: 0.98 }),
  danetki: m("Оповідач", "hall", { size: 0.92, pitch: 0.93, rate: 0.92 }),
  cross: m("Нічний редактор", "night", { size: 0.95, pitch: 0.93, rate: 0.96 }),
  where: m("Провідник", "yard", { rate: 1.03 }),
  blurry: f("Окулістка", "room", { rate: 1.02 }),
  eye: m("Вагар", "kitchen", { size: 0.97 }),
  mafia: m("Нічний ведучий", "night", { size: 0.88, pitch: 0.92, rate: 0.9 }),
  wagon: f("Неоніла Безвість", "ghost", { size: 0.92, pitch: 0.9, rate: 0.9 }),
  tour: f("Аудіогід", "hall", { rate: 0.96 }),
  krit: m("Бригадир", "cave", { size: 0.93, rate: 0.98 }),

  // Рух і джойстик
  hockey: m("Коментатор льоду", "arena", { pitch: 1.1, rate: 1.12 }),
  chapaev: m("Сурмач", "yard", { rate: 1.04 }),
  golf: m("Коментатор гольфу", "yard", { pitch: 0.94, rate: 0.95 }),
  sea: m("Капітан", "radio", { size: 0.9 }),
  tanks: m("Штаб", "radio", { rate: 1.05 }),
  pinball: m("Автомат", "robot", { size: 1.05, rate: 1.06 }),
  plut: f("Командирка ложок", "kitchen", { pitch: 1.05, rate: 1.05 }),
  move: m("Диспетчер", "radio", { rate: 1.05 }),
  tote: m("Букмекер", "pa", { size: 1.03, rate: 1.1 }),
  lototron: f("Ведуча лототрону", "hall", { pitch: 1.06, rate: 1.03 }),
  hooks: m("Виконроб", "pa", { size: 0.92, rate: 1.03 }),
  pie: f("Кондитерка", "kitchen", { size: 1.05, pitch: 1.03 }),
  ice: m("Старий морж", "yard", { size: 0.84, rate: 0.98 }),
  slob: m("Круп'є", "room", { pitch: 0.94, rate: 0.98 }),
  jars: f("Бабуся", "old", { size: 1.03, pitch: 0.95, rate: 0.9 }),
  robots: m("Диктор арени", "arena", { size: 0.88, pitch: 0.95, rate: 1.05 }),
  knife: m("Голос кухні", "kitchen", { size: 0.92, rate: 1.03 }),
  tsyt: m("Домовик", "room", { size: 1.16, pitch: 0.95, rate: 0.95 }),
  claw: f("Голос автомата", "robot", { size: 1.06, pitch: 1.04, rate: 1.02 }),
};

let game: string | null = null;
let enabled = true;

/** Яка гра зараз на екрані (null — лобі) */
export function setVoiceGame(id: string | null) {
  game = id;
}

export function setCastEnabled(on: boolean) {
  enabled = on;
}

export function currentRole(): Role | null {
  return enabled && game && Object.hasOwn(CAST, game) ? CAST[game] : null;
}
