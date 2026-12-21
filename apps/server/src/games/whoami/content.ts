/**
 * Бібліотека «Хто я?». Кожен персонаж має ознаки для питань з колоди (WHO_DECK_* у shared):
 * «тег» — так, «тег?» — частково, немає — ні. Для вигаданих персонажів питання «живий?» і «давно?»
 * без явної ознаки — «не знаємо» (казковий герой не має дати народження).
 * Аліаси — як ще можна назвати персонажа, щоб вгадування зарахували.
 */

export interface WhoCard {
  id: string;
  emoji: string;
  name: string;
  aliases: string[];
  yes: string[];
  partly: string[];
  /** Перша підказка: сфера */
  area: string;
}

function card(prefix: string, i: number, emoji: string, name: string, aliases: string, tags: string, area: string): WhoCard {
  const list = tags.split(/\s+/).filter(Boolean);
  return {
    id: `${prefix}-${i}`,
    emoji,
    name,
    aliases: aliases ? aliases.split(",").map((a) => a.trim()) : [],
    yes: list.filter((t) => !t.endsWith("?")),
    partly: list.filter((t) => t.endsWith("?")).map((t) => t.slice(0, -1)),
    area,
  };
}

type Row = [emoji: string, name: string, aliases: string, tags: string, area: string];

const LIT = "📚 Література";
const SPORT = "⚽ Спорт";
const MUSIC = "🎵 Музика";
const HIST = "🏛️ Історія";
const SCI = "🔬 Наука";
const ART = "🎨 Мистецтво";
const KINO = "🎬 Кіно";
const TALE = "🧚 Казки й легенди";
const TOON = "📺 Мультфільми";

const PEOPLE: Row[] = [
  ["📜", "Тарас Шевченко", "кобзар, шевченко тарас", "human real ua old writer art?", LIT],
  ["✒️", "Леся Українка", "лариса косач, косач", "human real female ua old writer", LIT],
  ["🧔", "Іван Франко", "франко", "human real ua old writer", LIT],
  ["🦉", "Григорій Сковорода", "сковорода", "human real ua old writer", LIT],
  ["📖", "Ліна Костенко", "костенко", "human real female ua alive writer", LIT],
  ["⚽", "Андрій Шевченко", "шева", "human real ua alive sport", SPORT],
  ["🥊", "Віталій Кличко", "кличко", "human real ua alive sport politics", SPORT],
  ["🏆", "Олександр Усик", "усик", "human real ua alive sport", SPORT],
  ["🤸", "Сергій Бубка", "бубка", "human real ua alive sport", SPORT],
  ["🏊", "Яна Клочкова", "клочкова", "human real female ua alive sport", SPORT],
  ["🐐", "Ліонель Мессі", "мессі, мессі ліонель", "human real alive sport", SPORT],
  ["🥁", "Руслана", "руслана лижичко", "human real female ua alive music", MUSIC],
  ["🎤", "Джамала", "", "human real female ua alive music", MUSIC],
  ["🎸", "Святослав Вакарчук", "вакарчук, океан ельзи", "human real ua alive music politics?", MUSIC],
  ["🎹", "Вольфганг Амадей Моцарт", "моцарт", "human real old music", MUSIC],
  ["🕺", "Майкл Джексон", "джексон", "human real music", MUSIC],
  ["💃", "Тейлор Свіфт", "свіфт", "human real female alive music", MUSIC],
  ["🛡️", "Богдан Хмельницький", "хмельницький", "human real ua old politics", HIST],
  ["👑", "Ярослав Мудрий", "", "human real ua old politics royal", HIST],
  ["🔥", "Княгиня Ольга", "ольга, свята ольга", "human real female ua old politics royal", HIST],
  ["🌙", "Роксолана", "хюррем, настя лісовська, анастасія лісовська", "human real female ua old politics royal", HIST],
  ["🗡️", "Козак Мамай", "мамай", "human ua fairy old", TALE],
  ["⚔️", "Наполеон", "наполеон бонапарт, бонапарт", "human real old politics royal?", HIST],
  ["🐍", "Клеопатра", "", "human real female old politics royal", HIST],
  ["⛵", "Христофор Колумб", "колумб", "human real old science?", HIST],
  ["👸", "Королева Єлизавета II", "єлизавета, єлизавета друга, королева єлизавета", "human real female politics royal", HIST],
  ["🚁", "Ігор Сікорський", "сікорський", "human real ua science old?", SCI],
  ["🧠", "Альберт Ейнштейн", "ейнштейн", "human real science old?", SCI],
  ["☢️", "Марія Кюрі", "кюрі, марія склодовська", "human real female science old?", SCI],
  ["🍎", "Ісаак Ньютон", "ньютон", "human real old science", SCI],
  ["🚀", "Ілон Маск", "маск", "human real alive science", SCI],
  ["🌕", "Ніл Армстронг", "армстронг", "human real science", SCI],
  ["🖼️", "Леонардо да Вінчі", "да вінчі, леонардо", "human real old art science", ART],
  ["🌼", "Марія Приймаченко", "приймаченко", "human real female ua art", ART],
  ["🌺", "Фріда Кало", "фріда, кало", "human real female art", ART],
  ["🎭", "Вільям Шекспір", "шекспір", "human real old writer", LIT],
  ["🎩", "Чарлі Чаплін", "чаплін", "human real movie old?", KINO],
  ["💋", "Мерилін Монро", "монро", "human real female movie", KINO],
  ["⚡", "Гаррі Поттер", "поттер", "human book movie magic kids", LIT],
  ["🔍", "Шерлок Холмс", "шерлок, холмс", "human book movie old", LIT],
  ["🧙", "Гендальф", "гендальф сірий", "book movie magic", LIT],
  ["☂️", "Мері Поппінс", "поппінс", "human female book movie magic kids", LIT],
  ["🦇", "Бетмен", "бетмен, брюс вейн", "human movie cartoon? kids", KINO],
  ["🃏", "Джокер", "", "human movie villain", KINO],
  ["🦸", "Супермен", "кларк кент", "movie magic kids cartoon?", KINO],
  ["🕷️", "Людина-павук", "спайдермен, людина павук, пітер паркер", "human movie magic kids cartoon?", KINO],
  ["🌑", "Дарт Вейдер", "вейдер, енакін скайвокер", "human movie magic villain", KINO],
  ["🏴‍☠️", "Джек Горобець", "капітан джек горобець, джек спарроу", "human movie", KINO],
  ["🧛", "Дракула", "граф дракула", "book movie magic villain old", LIT],
  ["🌿", "Тарзан", "", "human book cartoon kids", LIT],
  ["👠", "Попелюшка", "", "human female fairy cartoon kids", TALE],
  ["🧹", "Баба Яга", "", "human? female fairy magic villain kids", TALE],
  ["💀", "Кощій Безсмертний", "кощій", "fairy magic villain kids", TALE],
  ["🫛", "Котигорошко", "", "human ua fairy magic kids", TALE],
  ["🍃", "Мавка", "", "female ua fairy magic book cartoon", TALE],
  ["🧜", "Русалонька", "аріель", "female fairy cartoon kids royal magic?", TALE],
  ["❄️", "Ельза", "ельза з холодного серця", "human female cartoon magic kids royal", TOON],
  ["🪔", "Аладдін", "аладін", "human fairy cartoon kids royal?", TALE],
  ["🤥", "Піноккіо", "буратіно", "fairy book cartoon kids magic?", TALE],
  ["🏹", "Робін Гуд", "", "human fairy old real?", TALE],
  ["🎅", "Святий Миколай", "миколай, святий миколай чудотворець", "human real? old fairy kids magic?", TALE],
  ["🟢", "Шрек", "", "cartoon kids", TOON],
  ["🐭", "Міккі Маус", "міккі, мікі маус", "animal cartoon kids", TOON],
  ["🍯", "Вінні-Пух", "вінні пух, вінні", "animal cartoon book kids", TOON],
  ["🧽", "Губка Боб", "спанч боб, губка боб квадратні штани", "animal? cartoon kids", TOON],
  ["⚡", "Пікачу", "покемон", "animal cartoon kids magic", TOON],
  ["👢", "Кіт у чоботях", "", "animal fairy cartoon kids", TALE],
  ["💗", "Барбі", "", "female cartoon movie kids", TOON],
];

const PETS = "🐾 Тварини";
const KITCHEN = "🍳 Кухня";
const TECH = "🔌 Техніка";
const TRANSPORT = "🚗 Транспорт";
const WEAR = "👕 Одяг";
const HOME = "🏠 Дім";
const NATURE = "🌿 Природа";
const FOOD = "🥟 Їжа";

const THINGS: Row[] = [
  ["🐈", "Кіт", "кіт, кішка, котик", "alive animal pet legs4 fur sound", PETS],
  ["🐕", "Собака", "пес, песик", "alive animal pet legs4 fur sound danger?", PETS],
  ["🐹", "Хом'як", "хомяк, хом'ячок", "alive animal pet legs4 fur pocket?", PETS],
  ["🦜", "Папуга", "", "alive animal pet flies sound", PETS],
  ["🐠", "Акваріумна рибка", "рибка, золота рибка", "alive animal pet water pocket?", PETS],
  ["🐄", "Корова", "", "alive animal legs4 big? sound edible? fur?", PETS],
  ["🐎", "Кінь", "", "alive animal legs4 big ride fur sound", PETS],
  ["🐘", "Слон", "", "alive animal wild legs4 big sound danger?", PETS],
  ["🦒", "Жираф", "", "alive animal wild legs4 big", PETS],
  ["🦁", "Лев", "", "alive animal wild legs4 fur danger sound big?", PETS],
  ["🐻", "Ведмідь", "", "alive animal wild legs4 fur danger big sound", PETS],
  ["🦈", "Акула", "", "alive animal wild water danger big?", PETS],
  ["🐋", "Кит", "", "alive animal wild water big sound", PETS],
  ["🐧", "Пінгвін", "", "alive animal wild water sound", PETS],
  ["🦔", "Їжак", "", "alive animal wild legs4", PETS],
  ["🦟", "Комар", "", "alive animal wild flies pocket danger? sound", PETS],
  ["🐝", "Бджола", "", "alive animal wild flies pocket danger sound", PETS],
  ["🐔", "Курка", "", "alive animal flies? edible sound", PETS],
  ["🐸", "Жаба", "", "alive animal wild water sound legs4 pocket?", PETS],
  ["🐍", "Змія", "", "alive animal wild danger", PETS],
  ["🐢", "Черепаха", "", "alive animal pet? wild? water? legs4", PETS],
  ["🦉", "Сова", "", "alive animal wild flies sound", PETS],
  ["🐌", "Равлик", "", "alive animal wild pocket", PETS],
  ["🦫", "Бобер", "", "alive animal wild water legs4 fur", PETS],
  ["🧺", "Праска", "", "electric metal? danger?", HOME],
  ["🧊", "Холодильник", "", "electric kitchen big? metal? sound?", TECH],
  ["🫖", "Чайник", "електрочайник", "electric? kitchen sound metal? danger?", KITCHEN],
  ["🍳", "Сковорідка", "сковорода", "kitchen metal danger?", KITCHEN],
  ["🍴", "Виделка", "", "kitchen metal pocket? danger?", KITCHEN],
  ["🔪", "Ніж", "кухонний ніж", "kitchen metal danger pocket?", KITCHEN],
  ["📱", "Смартфон", "телефон, мобільний", "electric pocket sound toy?", TECH],
  ["🧹", "Пилосос", "", "electric sound", TECH],
  ["🫧", "Пральна машина", "пралка", "electric water sound metal?", TECH],
  ["⏰", "Будильник", "", "electric? sound pocket?", TECH],
  ["🚲", "Велосипед", "ровер", "ride metal toy?", TRANSPORT],
  ["🚎", "Тролейбус", "", "ride electric big metal sound", TRANSPORT],
  ["✈️", "Літак", "", "ride flies big metal sound electric?", TRANSPORT],
  ["🛳️", "Підводний човен", "субмарина", "ride water big metal", TRANSPORT],
  ["🛴", "Самокат", "електросамокат", "ride metal electric? toy?", TRANSPORT],
  ["🧦", "Шкарпетка", "шкарпетки", "wear pocket", WEAR],
  ["🎩", "Капелюх", "", "wear", WEAR],
  ["🌂", "Парасолька", "парасоля", "wear? pocket? metal?", WEAR],
  ["👘", "Вишиванка", "", "wear", WEAR],
  ["🕶️", "Окуляри", "сонцезахисні окуляри", "wear pocket", WEAR],
  ["🎄", "Ялинка", "", "alive? big? toy?", NATURE],
  ["🌵", "Кактус", "", "alive danger? pet?", NATURE],
  ["🍉", "Кавун", "", "edible kitchen", FOOD],
  ["🥟", "Вареник", "вареники", "edible kitchen pocket?", FOOD],
  ["🍲", "Борщ", "", "edible kitchen", FOOD],
  ["🥓", "Сало", "", "edible kitchen pocket?", FOOD],
  ["🧄", "Часник", "", "edible kitchen pocket alive?", FOOD],
  ["⚽", "М'яч", "мяч, футбольний мяч", "toy", HOME],
  ["🧱", "Конструктор Лего", "лего, конструктор", "toy pocket?", HOME],
  ["🔑", "Ключ", "ключі", "metal pocket", HOME],
  ["🎸", "Гітара", "", "sound toy?", HOME],
  ["🚽", "Унітаз", "", "water", HOME],
  ["🪞", "Дзеркало", "", "danger?", HOME],
  ["🕯️", "Свічка", "", "danger? pocket?", HOME],
  ["🛂", "Паспорт", "", "pocket", HOME],
  ["🛋️", "Диван", "", "big? toy?", HOME],
];

export const WHO_PEOPLE: WhoCard[] = PEOPLE.map((r, i) => card("who-p", i, ...r));
export const WHO_THINGS: WhoCard[] = THINGS.map((r, i) => card("who-t", i, ...r));

/** Питання, на які для вигаданих персонажів без явної ознаки відповідь — «не знаємо» */
export const WHO_FICTION_UNKNOWN = new Set(["alive", "old"]);

/** Відповідь на питання з колоди за ознаками персонажа */
export function deckAnswer(c: WhoCard, tag: string): "yes" | "no" | "partly" | "unknown" {
  if (c.yes.includes(tag)) return "yes";
  if (c.partly.includes(tag)) return "partly";
  const fictional = !c.yes.includes("real") && !c.partly.includes("real") && c.id.startsWith("who-p");
  if (fictional && WHO_FICTION_UNKNOWN.has(tag)) return "unknown";
  return "no";
}
