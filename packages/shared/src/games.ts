/** Опис гри в каталозі платформи. Ліміти гравців свої для кожної гри. */
export interface GameInfo {
  id: string;
  title: string;
  tagline: string;
  description: string;
  minPlayers: number;
  maxPlayers: number;
  /** Орієнтовна тривалість, хв */
  minutes: number;
  /** false — гра показується в каталозі з позначкою «Скоро» */
  available: boolean;
  emoji: string;
}

export const GAMES: GameInfo[] = [
  {
    id: "bluff",
    title: "Вигадай!",
    tagline: "Обдури друзів правдоподібною брехнею",
    description:
      "Дивний, але правдивий факт з пропуском. Вигадай відповідь, у яку повірять, і знайди правду серед чужої брехні.",
    minPlayers: 3,
    maxPlayers: 8,
    minutes: 15,
    available: true,
    emoji: "🤥",
  },
  {
    id: "duel",
    title: "Хто смішніше?",
    tagline: "Дуель дотепних відповідей",
    description:
      "Двоє отримують однакове питання, решта голосує за смішнішу відповідь. А у фіналі — битва всіх проти всіх.",
    minPlayers: 3,
    maxPlayers: 8,
    minutes: 15,
    available: true,
    emoji: "🎤",
  },
  {
    id: "hockey",
    title: "Аерохокей",
    tagline: "Телефон — це бита",
    description:
      "Двоє б'ються на великому екрані, керуючи битою пальцем або нахилом телефона. Переможець лишається, наступний з черги кидає виклик.",
    minPlayers: 2,
    maxPlayers: 8,
    minutes: 15,
    available: true,
    emoji: "🏒",
  },
];

export function getGame(id: string): GameInfo | undefined {
  return GAMES.find((g) => g.id === id);
}

/** Чи можна запускати гру з такою кількістю гравців */
export function canStart(game: GameInfo, playerCount: number): boolean {
  return game.available && playerCount >= game.minPlayers && playerCount <= game.maxPlayers;
}
