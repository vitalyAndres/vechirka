/** Знімок стану кімнати (toJSON від серверного стану). */
export interface PlayerView {
  id: string;
  name: string;
  avatar: number;
  isVip: boolean;
  connected: boolean;
  score: number;
  joinedAt: number;
  /** Як вимовляти ім'я; порожньо — ведучий вирішує сам */
  say?: string;
  /** Бот з лобі */
  bot?: boolean;
}

export interface PartyView {
  code: string;
  phase: "lobby" | "playing";
  selectedGame: string;
  /** JSON публічного стану гри */
  game: string;
  hostConnected: boolean;
  /** Дозволено контент 18+ */
  adult: boolean;
  /** Чи є увімкнені набори 18+ */
  adultAvailable: boolean;
  /** Тема оформлення */
  theme: string;
  /** Режим обраної гри */
  gameMode?: string;
  /** Скільки в обраній грі ще не було (JSON MemoryView) */
  memory?: string;
  /** Гра на паузі */
  paused?: boolean;
  /** Пояснення, яке можна пропустити (JSON ExplainView) */
  explain?: string;
  /** Результати зіграних ігор (JSON EveningGame[]) */
  evening?: string;
  /** «Підсумки вечора» зараз на екранах */
  showEvening?: boolean;
  /** Лічильник запусків ігор (для заставки гри) */
  run?: number;
  players: Record<string, PlayerView>;
}

export function sortedPlayers(state: PartyView): PlayerView[] {
  return Object.values(state.players).sort((a, b) => a.joinedAt - b.joinedAt);
}
