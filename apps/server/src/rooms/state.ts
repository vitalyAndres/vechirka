import { schema, t, type SchemaType } from "@colyseus/schema";

export const Player = schema(
  {
    id: t.string(),
    name: t.string(),
    avatar: t.number(),
    isVip: t.boolean(),
    connected: t.boolean(),
    score: t.number(),
    joinedAt: t.number(),
    /** Як вимовляти ім'я («Оле́г»); порожньо — ведучий вирішує сам */
    say: t.string(),
    /** Бот, доданий у лобі: грає сам, без телефона */
    bot: t.boolean(),
  },
  "Player",
);
export type Player = SchemaType<typeof Player>;

export const PartyState = schema(
  {
    code: t.string(),
    /** "lobby" | "playing" */
    phase: t.string(),
    selectedGame: t.string(),
    /** Публічний стан поточної гри (JSON); порожньо в лобі */
    game: t.string(),
    hostConnected: t.boolean(),
    /** Дозволено контент 18+ */
    adult: t.boolean(),
    /** Чи є взагалі увімкнені набори 18+ (інакше перемикач не показуємо) */
    adultAvailable: t.boolean(),
    /** Тема оформлення (ThemeId) */
    theme: t.string(),
    /** Режим обраної гри (id з GameInfo.modes) */
    gameMode: t.string(),
    /** Скільки в обраній грі ще не було (JSON MemoryView); "" — нічого не зіграно або рахувати нема чого */
    memory: t.string(),
    /** Гру поставлено на паузу */
    paused: t.boolean(),
    /** Зараз пояснюють правила (JSON ExplainView): на телефонах є «Пропустити»; "" — ні */
    explain: t.string(),
    /** Результати зіграних ігор (JSON EveningGame[]) — для «Підсумків вечора» */
    evening: t.string(),
    /** Підсумки вечора зараз на екранах */
    showEvening: t.boolean(),
    /** Лічильник запусків ігор: змінюється з кожним стартом (і «Ще раз!») — для заставки гри */
    run: t.number(),
    players: t.map(Player),
  },
  "PartyState",
);
export type PartyState = SchemaType<typeof PartyState>;
