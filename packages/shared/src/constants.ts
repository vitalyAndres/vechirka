export const ROOM_NAME = "party";
/** Абсолютний максимум людей у кімнаті (гравців). Конкретна гра може мати менший ліміт. */
export const MAX_PLAYERS = 10;
export const NAME_MAX_LENGTH = 14;
export const ROOM_CODE_LENGTH = 4;

/** Аватарки гравців: емодзі + колір фону */
export const AVATARS: { emoji: string; color: string }[] = [
  { emoji: "🦊", color: "#FF7A45" },
  { emoji: "🐸", color: "#52C41A" },
  { emoji: "🐙", color: "#EB2F96" },
  { emoji: "🦄", color: "#9254DE" },
  { emoji: "🐻", color: "#A0522D" },
  { emoji: "🐧", color: "#2F54EB" },
  { emoji: "🦁", color: "#FAAD14" },
  { emoji: "🐼", color: "#595959" },
  { emoji: "🐳", color: "#13C2C2" },
  { emoji: "🦉", color: "#D46B08" },
  { emoji: "🐝", color: "#D4B106" },
  { emoji: "🐲", color: "#389E0D" },
];

export type Phase = "lobby" | "playing";

/** Повідомлення клієнт → сервер */
export const Msg = {
  SetAvatar: "setAvatar",
  /** Як ведучому вимовляти ім'я гравця (рядок з наголосом; порожній — як завжди) */
  SetSay: "setSay",
  SelectGame: "selectGame",
  StartGame: "startGame",
  Kick: "kick",
  Leave: "leave",
  React: "react",
  /** Увімкнути/вимкнути контент 18+ (ведучий або VIP, у лобі) */
  SetAdult: "setAdult",
  SetTheme: "setTheme",
  /** Режим обраної гри (id з GameInfo.modes; ведучий або VIP, у лобі) */
  SetMode: "setMode",
  /** Забути зігране: "game" — в обраній грі, "all" — в усіх (ведучий або VIP, у лобі) */
  Forget: "forget",
  /** Додати бота в лобі (ведучий або VIP) */
  AddBot: "addBot",
  /** Пауза гри: true — поставити, false — продовжити (ведучий або VIP) */
  Pause: "pause",
  /** Пропустити очікування: перемотати до кінця поточного таймера (ведучий або VIP) */
  Skip: "skip",
  /** Гравець: «Пропустити пояснення» — вистачає одного натискання */
  SkipExplain: "skipExplain",
  /** Екран ведучого: чи ведучий ще говорить (VoiceLevel) — пояснення не обриваємо */
  Voice: "voice",
  /** Показати/сховати «Підсумки вечора» на всіх екранах (ведучий або VIP, у лобі) */
  ShowEvening: "showEvening",
} as const;

/** Скільки в обраній грі ще не траплялось (з урахуванням режиму й 18+) */
export interface MemoryView {
  fresh: number;
  total: number;
}

/** Реакції, які гравці можуть надсилати на великий екран */
export const REACTIONS = ["😂", "😱", "🔥", "👏", "🤔", "😈", "💀", "😍"] as const;

/** Повідомлення сервер → клієнт */
export const ServerMsg = {
  Kicked: "kicked",
  Notice: "notice",
  /** { playerId, emoji } */
  Reaction: "reaction",
  /** AlbAct: альбатрос Западліст щось витворяє */
  Albatross: "albatross",
  /** Ведучому замовкнути: етап пропустили */
  Hush: "hush",
} as const;

/** Коди помилок входу (передаються в тексті помилки) */
export const JoinError = {
  RoomNotFound: "ROOM_NOT_FOUND",
  RoomFull: "ROOM_FULL",
  NameTaken: "NAME_TAKEN",
  NameInvalid: "NAME_INVALID",
  GameInProgress: "GAME_IN_PROGRESS",
  HostTaken: "HOST_TAKEN",
} as const;

export const JOIN_ERROR_TEXT: Record<string, string> = {
  ROOM_NOT_FOUND: "Кімнату з таким кодом не знайдено",
  ROOM_FULL: "Кімната вже заповнена",
  NAME_TAKEN: "Це ім'я вже зайняте. Оберіть інше",
  NAME_INVALID: "Введіть ім'я",
  GAME_IN_PROGRESS: "Гра вже почалася. Дочекайтеся наступної",
  HOST_TAKEN: "Ця кімната вже має ведучий екран",
};

/** Повідомлення ігрового рушія */
export const GameMsg = {
  /** клієнт → сервер: дія в грі */
  Action: "gameAction",
  /** клієнт → сервер: зіграти ще раз (VIP/ведучий) */
  PlayAgain: "playAgain",
  /** клієнт → сервер: повернутися в лобі (VIP/ведучий) */
  BackToLobby: "backToLobby",
  /** клієнт → сервер: надішли мій приватний стан (після підписки на повідомлення) */
  Sync: "gameSync",
  /** сервер → гравець: приватний стан гри */
  Private: "gamePrivate",
  /** сервер → ведучий: часті кадри реального часу (аерохокей) */
  Frame: "gameFrame",
} as const;
