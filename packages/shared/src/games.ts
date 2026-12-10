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
  {
    id: "quiz",
    title: "Бліц-квіз",
    tagline: "Швидше, ніж встигнеш подумати",
    description:
      "Питання з варіантами: що швидша правильна відповідь, то більше балів. Між раундами — пастки на реакцію, а іноді трапляються несподівані фішечки.",
    minPlayers: 2,
    maxPlayers: 8,
    minutes: 10,
    available: true,
    emoji: "⚡",
  },
  {
    id: "chapaev",
    title: "Чапаєв",
    tagline: "Клацни шашкою — збий чужі з дошки",
    description:
      "Шашки на великому екрані, приціл — на телефоні: відтягни й відпусти. Б'ємо по черзі, а іноді — лід, протяг, бомба й інші підлянки. Удвох — дуель, компанією — усі проти всіх.",
    minPlayers: 2,
    maxPlayers: 8,
    minutes: 15,
    available: true,
    emoji: "⚫",
  },
  {
    id: "alias",
    title: "Австралійський еліас",
    tagline: "Вгадай слово за поясненням — швидше за всіх",
    description:
      "На екрані з'являються підказки до слова, а всі одночасно пишуть відгадку на телефонах. Хто вгадав найбільше слів за раунд — той і молодець. Три рівні складності.",
    minPlayers: 2,
    maxPlayers: 8,
    minutes: 6,
    available: true,
    emoji: "🦘",
  },
  {
    id: "closer",
    title: "Ближче до правди",
    tagline: "Вгадай число — хто ближче, той і правий",
    description:
      "Скільки кісток у людини? Який відсоток Землі вкритий водою? Усі одночасно вводять число на телефонах, корону отримує найближчий. Іноді трапляються фішечки й підлянки.",
    minPlayers: 2,
    maxPlayers: 8,
    minutes: 8,
    available: true,
    emoji: "🎯",
  },
  {
    id: "wisdom",
    title: "Цитати мудрєців Водопоя",
    tagline: "Допиши приказку смішніше за всіх",
    description:
      "На екрані — початок приказки: «Краще синиця в руці, ніж…». Кожен дописує своє закінчення, а потім усі голосують за найсмішніше. Хто зібрав найбільше голосів — найвеличніший мудрець Водопоя.",
    minPlayers: 3,
    maxPlayers: 8,
    minutes: 10,
    available: true,
    emoji: "🦛",
  },
  {
    id: "golf",
    title: "Міні-гольф",
    tagline: "Б'ють усі разом — хто менше ударів",
    description:
      "Шість божевільних лунок: піщані пастки, вода, портали й пагорби. Усі цілитеся на телефонах одночасно — і м'ячі летять разом, штовхаючи один одного. Іноді — лід, вітер, магніт і підлянки для лідера.",
    minPlayers: 2,
    maxPlayers: 8,
    minutes: 12,
    available: true,
    emoji: "⛳",
  },
  {
    id: "rap",
    title: "Енімем",
    tagline: "Реп-батл зі слів, які ти навіть не бачиш",
    description:
      "Обери псевдонім на кшталт «MC Пінопласт», впиши слова за підказками «Хто?», «Чим?», «Який?» — і вони самі складуться в реп-трек. Зачитай його власним голосом або довір це грі, а зал обере найсмішніший.",
    minPlayers: 3,
    maxPlayers: 8,
    minutes: 15,
    available: true,
    emoji: "🎙️",
  },
  {
    id: "emoji",
    title: "Емодзі-кіно",
    tagline: "Фільм, пісня чи казка — лише смайликами",
    description:
      "Автор отримує назву фільму, пісні, казки чи приказку і складає з емодзі ребус. Решта вгадує на швидкість: хто раніше — тому більше балів. А невдалі здогадки летять на екран.",
    minPlayers: 3,
    maxPlayers: 8,
    minutes: 12,
    available: true,
    emoji: "🎬",
  },
  {
    id: "manual",
    title: "Абсурдна інструкція",
    tagline: "Кожен пише свій крок — і не бачить інших",
    description:
      "«Як приготувати борщ» за кроками, де кожен крок пише хтось інший наосліп. Ще й з секретним словом, яке треба вплести. Ведучий урочисто зачитує, а зал обирає найбезглуздіший крок.",
    minPlayers: 3,
    maxPlayers: 8,
    minutes: 12,
    available: true,
    emoji: "📜",
  },
  {
    id: "words",
    title: "Перегони слів",
    tagline: "Одна сітка літер — хто швидше знайде слова",
    description:
      "На екрані — сітка літер. Усі одночасно складають на телефонах слова з сусідніх літер. Хто перший знайшов слово — забирає його й фарбує літери у свій колір, навіть чужі. Найкраще вдвох, але можна й компанією.",
    minPlayers: 2,
    maxPlayers: 8,
    minutes: 8,
    available: true,
    emoji: "🏁",
  },
];

export function getGame(id: string): GameInfo | undefined {
  return GAMES.find((g) => g.id === id);
}

/** Чи можна запускати гру з такою кількістю гравців */
export function canStart(game: GameInfo, playerCount: number): boolean {
  return game.available && playerCount >= game.minPlayers && playerCount <= game.maxPlayers;
}
