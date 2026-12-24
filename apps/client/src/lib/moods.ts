/** Настрої фонової музики й позивних: який набір треків пасує до якої гри */
export type Mood = "party" | "lounge" | "intrigue" | "arcade" | "circus" | "neon" | "spooky" | "hiphop";

export const MOODS: { id: Mood; title: string; hint: string }[] = [
  { id: "party", title: "Вечірка", hint: "Фанк, хаус і диско" },
  { id: "lounge", title: "Лаунж", hint: "Босанова, свінг і кав'ярня" },
  { id: "intrigue", title: "Інтрига", hint: "Шпигунське й загадкове" },
  { id: "arcade", title: "Аркада", hint: "Швидке й азартне" },
  { id: "circus", title: "Балаган", hint: "Регтайм, цирк і дуркування" },
  { id: "neon", title: "Неон 80-х", hint: "Синтвейв і електрофанк" },
  { id: "spooky", title: "Моторошне", hint: "Скрипучі двері та цвинтар" },
  { id: "hiphop", title: "Хіп-хоп", hint: "Біти для реперів" },
];

/** Що грає в кожній грі, коли на ТВ обрано «Під гру» */
const GAME_MOOD: Record<string, Mood> = {
  bluff: "circus",
  duel: "circus",
  hockey: "arcade",
  quiz: "intrigue",
  chapaev: "arcade",
  alias: "party",
  closer: "intrigue",
  wisdom: "lounge",
  golf: "lounge",
  rap: "hiphop",
  emoji: "neon",
  manual: "circus",
  tale: "circus",
  ad: "neon",
  words: "arcade",
  night: "spooky",
  sea: "intrigue",
  powerpointer: "lounge",
  telephone: "lounge",
  tanks: "arcade",
  pinball: "neon",
  lototron: "arcade",
  tote: "circus",
  hooks: "circus",
  wheel: "party",
  whoami: "intrigue",
  pie: "circus",
  ice: "arcade",
  robots: "arcade",
  slob: "lounge",
  sms: "intrigue",
  curse: "circus",
  noise: "intrigue",
  review: "lounge",
  claw: "arcade",
  where: "lounge",
  eye: "neon",
  blurry: "lounge",
  mafia: "intrigue",
  danetki: "intrigue",
  cities: "lounge",
  cross: "intrigue",
  reverse: "circus",
  golem: "lounge",
};

/** Настрій гри; у лобі й для нових ігор — вечірка */
export const moodOf = (game: string | null | undefined): Mood => (game && GAME_MOOD[game]) || "party";
