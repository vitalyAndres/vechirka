/**
 * «Цитати мудрєців Водопоя»: на ТВ — початок приказки, гравці дописують кінцівку,
 * потім усі голосують за найсмішнішу. Хто зібрав найбільше голосів — наймудріший.
 */

export type WisdomPhase = "intro" | "roundIntro" | "write" | "vote" | "reveal" | "scores" | "final";

/** Мудреці, що «кажуть» приказку раунду */
export const WISDOM_SAGES = [
  { emoji: "🦛", name: "Бегемот Мудрило" },
  { emoji: "🐸", name: "Жаба-філософ" },
  { emoji: "🦉", name: "Сова Безсонна" },
  { emoji: "🐢", name: "Черепаха Неквапна" },
  { emoji: "🦒", name: "Жираф Далекоглядний" },
  { emoji: "🐘", name: "Слон Пам'ятливий" },
  { emoji: "🐊", name: "Крокодил Сльозливий" },
  { emoji: "🦩", name: "Фламінго Одноногий" },
] as const;

export const WISDOM_POINTS = {
  /** За кожен голос */
  vote: 100,
  /** Найбільше голосів у раунді */
  best: 100,
  /** Усі, хто міг, проголосували за одну відповідь */
  unanimous: 200,
};

export const WISDOM_ANSWER_MAX = 70;

/** «Рятівні» кінцівки для тих, кому нічого не спадає на думку */
export const WISDOM_RESCUE = [
  "…сказав бегемот і пішов спати",
  "…але це не точно",
  "…а пиво — завжди",
  "…і тому я вдома",
  "…так казала моя бабуся, а вона знала життя",
  "…як і податки",
  "…а в понеділок на роботу",
  "…і жаба мовчки погодилась",
  "…що б це не значило",
  "…і лайкни пост",
  "…бо так написано в інтернеті",
  "…але спершу кава",
  "…і всі зааплодували",
  "…а крокодил плакав",
  "…зате весело",
  "…і так щоразу",
];

export interface WisdomCard {
  /** Анонімний ключ відповіді */
  key: string;
  text: string;
}

export interface WisdomRevealCard extends WisdomCard {
  author: string;
  voters: string[];
  points: number;
}

export interface WisdomRevealView {
  /** Від найменше до найбільше голосів */
  cards: WisdomRevealCard[];
  /** Справжня кінцівка */
  ending: string;
  note: string;
  /** Автори з найбільшою кількістю голосів */
  best: string[];
  unanimous: boolean;
}

export interface WisdomAward {
  id: string;
  emoji: string;
  title: string;
  playerId: string;
  text: string;
}

export interface WisdomPublic {
  phase: WisdomPhase;
  serverNow: number;
  timer: { endsAt: number; duration: number } | null;
  round: { number: number; total: number; final: boolean; multiplier: number; sage: number } | null;
  /** Початок приказки (без трьох крапок) */
  start: string | null;
  /** Хто вже написав / проголосував */
  done: string[];
  /** Варіанти для голосування — без авторів, у випадковому порядку */
  cards: WisdomCard[] | null;
  reveal: WisdomRevealView | null;
  /** Здобуте з минулого рахунку */
  gained: Record<string, number>;
  awards: WisdomAward[];
}

export interface WisdomPrivate {
  roundKey: string | null;
  myAnswer: string | null;
  /** Ключ власної відповіді — за себе голосувати не можна */
  myKey: string | null;
  myVote: string | null;
}

export type WisdomAction = { t: "answer"; text: string } | { t: "vote"; key: string };

/** Приказка в базі */
export interface WisdomSayingData {
  /** Перша частина: «Краще синиця в руці, ніж» */
  start: string;
  /** Справжнє закінчення: «журавель у небі» */
  ending: string;
  note: string;
}
