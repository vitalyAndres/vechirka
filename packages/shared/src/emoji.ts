/** Типи гри «Емодзі-кіно», спільні для сервера і клієнта. */

export type EmojiPhase = "intro" | "compose" | "guess" | "reveal" | "scores" | "final";

export type EmojiKind = "film" | "cartoon" | "song" | "tale" | "proverb";

export const EMOJI_KINDS: Record<EmojiKind, { label: string; emoji: string }> = {
  film: { label: "Фільм", emoji: "🎬" },
  cartoon: { label: "Мультфільм", emoji: "🧸" },
  song: { label: "Пісня", emoji: "🎵" },
  tale: { label: "Казка", emoji: "📖" },
  proverb: { label: "Приказка", emoji: "🗣️" },
};

/** Палітра для ребусів: на телефоні — сітка за групами. Сервер приймає лише ці емодзі. */
export const EMOJI_PALETTE: { title: string; items: string[] }[] = [
  {
    title: "Люди",
    items: ["👶", "👦", "👧", "👨", "👩", "👴", "👵", "🧔", "👮", "👷", "💂", "🕵️", "👸", "🤴", "🦸", "🦹", "🧙", "🧚", "🧛", "🧜", "🧞", "🧟", "🤖", "👻", "💀", "👽", "🤡", "🎅", "🥷", "💃", "🕺", "🏃", "🧘", "👫", "💏", "👪"],
  },
  {
    title: "Емоції",
    items: ["😀", "😂", "😍", "😎", "🤔", "😴", "😱", "😭", "😡", "🤢", "🥶", "🥵", "🤫", "🤥", "😇", "😈", "🥳", "🤯", "😬", "🙄", "❤️", "💔", "💋", "👀", "👂", "👃", "👄", "🦷", "💪", "🦶", "✋", "👍", "👎", "👏", "🙏", "🤝"],
  },
  {
    title: "Тварини",
    items: ["🐶", "🐱", "🐭", "🐹", "🐰", "🦊", "🐻", "🐼", "🐨", "🐯", "🦁", "🐮", "🐷", "🐸", "🐵", "🐔", "🐧", "🐦", "🦅", "🦉", "🐺", "🐗", "🐴", "🦄", "🐝", "🐛", "🦋", "🐌", "🐢", "🐍", "🦖", "🐙", "🦈", "🐟", "🐳", "🐘", "🦒", "🐫", "🐊", "🦇", "🕷️", "🐜", "🐓", "🦆"],
  },
  {
    title: "Їжа",
    items: ["🍎", "🍐", "🍋", "🍌", "🍉", "🍇", "🍓", "🍒", "🥕", "🌽", "🥔", "🧅", "🧄", "🍄", "🥚", "🍞", "🧀", "🍗", "🥩", "🍕", "🍔", "🌭", "🥟", "🍝", "🍲", "🍰", "🎂", "🍬", "🍯", "🥛", "☕", "🍵", "🍺", "🍷", "🥂", "🧂"],
  },
  {
    title: "Природа",
    items: ["☀️", "🌙", "⭐", "🌟", "☁️", "🌧️", "⛈️", "❄️", "🧊", "☃️", "🌈", "🔥", "💧", "🌊", "🌪️", "🌋", "⛰️", "🏝️", "🌲", "🌳", "🌴", "🌵", "🌹", "🌻", "🍀", "🍁", "🌍", "🪐", "☄️"],
  },
  {
    title: "Речі",
    items: ["🏠", "🏰", "🏥", "🏫", "⛪", "🗼", "🗽", "🚗", "🚕", "🚌", "🚓", "🚑", "🚒", "🚲", "🛴", "🚂", "✈️", "🚀", "🛸", "🚢", "⚓", "⛵", "🎈", "🎁", "🎄", "🎃", "🕯️", "💡", "📱", "💻", "📺", "📷", "☎️", "⏰", "⌛", "💰", "💎", "👑", "💍", "🎩", "👓", "🧦", "👗", "👠", "👢", "🧤", "🎒", "☂️", "🔑", "🔒", "🔨", "🪓", "🔪", "🗡️", "⚔️", "🛡️", "🏹", "🔫", "💣", "🧨", "🪄", "🔮", "🧹", "🛁", "🚽", "🛏️", "🪑", "🚪", "🪞", "📚", "✉️", "🖊️", "🎨", "🎸", "🎻", "🥁", "🎺", "🎤", "🎧", "⚽", "🏀", "🎾", "🥊", "🏆", "🎮", "🎲", "🧩", "🪁", "🛷", "⛸️"],
  },
  {
    title: "Знаки",
    items: ["➕", "➖", "✖️", "➡️", "⬅️", "⬆️", "⬇️", "🔄", "❓", "❗", "❌", "✅", "⛔", "🚫", "💯", "🆕", "🆘", "💤", "💥", "💨", "💦", "🎵", "0️⃣", "1️⃣", "2️⃣", "3️⃣", "4️⃣", "5️⃣", "7️⃣", "🔟", "🇺🇦"],
  },
];

export const EMOJI_ALL = new Set(EMOJI_PALETTE.flatMap((g) => g.items));
/** Найбільше емодзі в ребусі */
export const EMOJI_MAX = 6;
export const EMOJI_GUESS_MAX = 60;

export interface EmojiSolver {
  id: string;
  /** Скільки мс після початку вгадування */
  ms: number;
  points: number;
  first: boolean;
}

export interface EmojiAward {
  id: "sniper" | "artist" | "poet";
  emoji: string;
  title: string;
  playerId: string;
  text: string;
}

export interface EmojiPublic {
  phase: EmojiPhase;
  /** Номер ходу з 1 */
  turn: number;
  totalTurns: number;
  timer: { endsAt: number; duration: number } | null;
  serverNow: number;
  author: string | null;
  kind: EmojiKind | null;
  /** Підказка до назви: «_» замість прихованих літер, слова через пробіл */
  mask: string;
  /** Ребус (у фазах guess і reveal) */
  emojis: string[];
  solvers: EmojiSolver[];
  /** Останні невдалі здогадки — смішно показати на ТВ */
  misses: { id: string; text: string; n: number }[];
  /** Відповідь (лише в reveal) */
  answer: string | null;
  authorPoints: number;
  actors: string[];
  done: string[];
  gained: Record<string, number>;
  awards: EmojiAward[];
}

export interface EmojiPrivate {
  /** Назва, яку треба зобразити (лише автору) */
  title: string | null;
  kind: EmojiKind | null;
  /** Свій ребус, поки автор складає */
  draft: string[];
  solved: boolean;
  /** Відповідь «майже»: підказуємо, що близько */
  close: boolean;
  lastGuess: string | null;
  error: string | null;
}

export type EmojiAction = { type: "compose"; emojis: string[]; done?: boolean } | { type: "skip" } | { type: "guess"; text: string };

/** Бали тому, хто вгадав: від 1000 на першій секунді до 300 наприкінці */
export const EMOJI_GUESS_MAX_POINTS = 1000;
export const EMOJI_GUESS_MIN_POINTS = 300;
export const EMOJI_FIRST_BONUS = 200;
/** Авторові — за кожного, хто вгадав */
export const EMOJI_AUTHOR_POINTS = 300;
