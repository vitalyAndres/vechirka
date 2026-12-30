/**
 * Акторський склад: у кожній грі говорить свій персонаж, а не той самий диктор. Supertonic має десять голосів (st),
 * решта рушіїв — один-три, тож там відмінність робить «студія» (studio.ts): зріст голосу (size), темп, висота й місце.
 */

/** Де й через що звучить голос */
export type Fx =
  | "dry" | "room" | "kitchen" | "hall" | "arena" | "cave" | "club" | "yard" | "pa" | "radio" | "phone" | "ghost" | "water" | "robot" | "old" | "night";

/** Чоловічі від дзвінкого до басу: M1, M4, M3 (виразний), M2, M5; жіночі від дзвінкого до низького: F2, F4, F1, F3, F5 */
export type StVoice = "M1" | "M2" | "M3" | "M4" | "M5" | "F1" | "F2" | "F3" | "F4" | "F5";

export interface SpeechStyle {
  pitch: number;
  rate: number;
  gender?: "m" | "f";
  /** Зріст голосу: 0,75 — велетень, 1,3 — бурундук. Змінюється тембр, а темп лишається */
  size?: number;
  fx?: Fx;
  /** Голос рушія Supertonic: їх десять, тож персонажі різняться по-справжньому, а не лише обробкою */
  st?: StVoice;
  /** Рядок англійською: читає англійський голос тієї ж статі */
  lang?: "en";
}

export interface Role extends SpeechStyle {
  /** Хто говорить — для меню й субтитрів */
  who: string;
}

const m = (st: Role["st"], who: string, fx: Fx, o: Partial<Role> = {}): Role => ({ who, fx, st, gender: "m", pitch: 1, rate: 1, ...o });
const f = (st: Role["st"], who: string, fx: Fx, o: Partial<Role> = {}): Role => ({ who, fx, st, gender: "f", pitch: 1, rate: 1, ...o });

export const CAST: Record<string, Role> = {
  // Сміх і дотепність
  bluff: m("M5", "Сом Степанович", "water", { size: 0.9, rate: 0.96 }),
  duel: m("M1", "Гусак Гервасій", "club", { size: 1.13, pitch: 1.08, rate: 1.03 }),
  wisdom: m("M5", "Мудрець Водопоя", "yard", { size: 0.86, rate: 0.93 }),
  rap: m("M3", "Емсі", "club", { size: 0.97, rate: 1.05 }),
  emoji: f("F1", "Голос кінозали", "hall"),
  manual: m("M2", "Голос цеху", "pa", { rate: 1.02 }),
  tale: m("M3", "Кіт-казкар", "room", { size: 1.09, pitch: 0.95, rate: 0.93 }),
  ad: m("M3", "Диктор реклами", "dry", { pitch: 0.95, rate: 1.05 }),
  powerpointer: f("F4", "Голос конференції", "hall", { rate: 1.02 }),
  telephone: f("F2", "Телефоністка", "phone", { pitch: 1.05 }),
  mem: m("M4", "Майстер мемарні", "pa", { size: 0.96 }),
  sing: m("M1", "Цап-ведучий", "club", { size: 1.1, pitch: 1.05 }),
  reverse: f("F3", "Голос студії", "dry", { rate: 0.98 }),
  gradus: m("M1", "Професор маразму", "kitchen", { size: 1.06, pitch: 1.06, rate: 1.02 }),
  golem: m("M2", "Доктор Швець", "cave", { size: 0.94, rate: 0.95 }),
  noise: f("F5", "Сусідка за стіною", "room", { size: 0.97, rate: 1.02 }),
  review: f("F3", "Голос крамниці", "dry", { pitch: 0.97, rate: 0.96 }),
  sms: f("F5", "Голос о третій ночі", "night", { size: 0.96, pitch: 0.92, rate: 0.93 }),
  curse: m("M2", "Секундант", "yard", { size: 0.95, pitch: 0.94, rate: 0.94 }),

  // Вікторини й слова
  quiz: f("F3", "Грозова Хмара", "arena", { size: 0.86, rate: 1 }),
  closer: f("F1", "Пані Статистика", "dry", { rate: 1.02 }),
  alias: m("M4", "Знавець з Австралії", "yard", { size: 1.04, rate: 1.03 }),
  words: f("F2", "Коментаторка перегонів", "arena", { pitch: 1.04, rate: 1.08 }),
  whoami: m("M3", "Ведучий у залі", "hall", { rate: 1 }),
  wheel: m("M1", "Ведучий студії", "hall", { pitch: 1.05, rate: 1.04 }),
  cities: f("F4", "Голос аеропорту", "pa", { rate: 0.98 }),
  danetki: m("M5", "Оповідач", "hall", { size: 0.92, pitch: 0.93, rate: 0.92 }),
  cross: m("M4", "Нічний редактор", "night", { size: 0.95, pitch: 0.93, rate: 0.96 }),
  where: m("M4", "Провідник", "yard", { rate: 1.03 }),
  blurry: f("F4", "Окулістка", "room", { rate: 1.02 }),
  eye: m("M2", "Вагар", "kitchen", { size: 0.97 }),
  mafia: m("M5", "Нічний ведучий", "night", { size: 0.88, pitch: 0.92, rate: 0.9 }),
  wagon: f("F5", "Неоніла Безвість", "ghost", { size: 0.92, pitch: 0.9, rate: 0.9 }),
  tour: f("F1", "Аудіогід", "hall", { rate: 0.96 }),
  krit: m("M2", "Бригадир", "cave", { size: 0.93, rate: 0.98 }),

  // Рух і джойстик
  hockey: m("M3", "Коментатор льоду", "arena", { pitch: 1.1, rate: 1.12 }),
  chapaev: m("M1", "Сурмач", "yard", { rate: 1.04 }),
  golf: m("M4", "Коментатор гольфу", "yard", { pitch: 0.94, rate: 0.95 }),
  sea: m("M5", "Капітан", "radio", { size: 0.9 }),
  tanks: m("M3", "Штаб", "radio", { rate: 1.05 }),
  pinball: m("M1", "Автомат", "robot", { size: 1.05, rate: 1.06 }),
  plut: f("F2", "Командирка ложок", "kitchen", { pitch: 1.05, rate: 1.05 }),
  move: m("M4", "Диспетчер", "radio", { rate: 1.05 }),
  tote: m("M1", "Букмекер", "pa", { size: 1.03, rate: 1.1 }),
  lototron: f("F2", "Ведуча лототрону", "hall", { pitch: 1.06, rate: 1.03 }),
  hooks: m("M2", "Виконроб", "pa", { size: 0.92, rate: 1.03 }),
  pie: f("F1", "Кондитерка", "kitchen", { size: 1.05, pitch: 1.03 }),
  ice: m("M5", "Старий морж", "yard", { size: 0.84, rate: 0.98 }),
  slob: m("M4", "Круп'є", "room", { pitch: 0.94, rate: 0.98 }),
  jars: f("F5", "Бабуся", "old", { size: 1.03, pitch: 0.95, rate: 0.9 }),
  robots: m("M3", "Диктор арени", "arena", { size: 0.88, pitch: 0.95, rate: 1.05 }),
  knife: m("M2", "Голос кухні", "kitchen", { size: 0.92, rate: 1.03 }),
  tsyt: m("M1", "Домовик", "room", { size: 1.16, pitch: 0.95, rate: 0.95 }),
  claw: f("F2", "Голос автомата", "robot", { size: 1.06, pitch: 1.04, rate: 1.02 }),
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
