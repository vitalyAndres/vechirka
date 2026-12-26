/** Що каже хмара-ведуча: ті самі слова на екрані й уголос */
import type { QuizPublic } from "@vechirka/shared";
import type { PlayerView } from "../../lib/types";
import { roster } from "../../lib/roast";

type Names = Map<string, PlayerView>;

/** Стала для цієї миті «випадковість»: екран і голос мають вибрати те саме */
function choose(list: string[], seed: string) {
  let h = 7;
  for (const c of seed) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return list[h % list.length];
}

const L = {
  allRight: [
    "Усі сухі? І кому мені тепер псувати настрій?",
    "Жодної смаженої шкарпетки. Нудно живете.",
    "Списуєте. Мені згори все видно.",
    "Гаразд, розумники. Наступне питання буде з градом.",
  ],
  allWrong: [
    "Оце я розумію: шашлик на кожному даху!",
    "Усі повз. Навіть цілитися не довелося.",
    "Колективний розум узяв вихідний.",
    "Стільки громовідводів — і жодного підручника.",
  ],
  oneRight: ["Усі димлять, а {n} лише руки гріє.", "{n}: єдині сухі шкарпетки на всю вулицю.", "Тільки {n} сьогодні без зачіски «кульбаба»."],
  oneWrong: ["{n}, пахне смаженим. Це від тебе.", "Один удар — і {n} світиться, як гірлянда.", "{n}, тепер від тебе можна заряджати телефони."],
  mixed: ["Кому сухо, а кому — хрустка скоринка.", "Пів вулиці розуму, пів вулиці диму.", "Удар прийнято. Зачіски зіпсовано.", "Хто горить — той думав. Але не туди.", "Одні помилились, інші вгадали й корчать розумників.", "Не хвилюйтесь, брови відростуть.", "Блискавка двічі в одне місце не б'є. Але я постараюсь.", "Половину довелося просмажити, решта сама впорається.", "Дах гарний. Відповідь — ні."],
  nobody: ["Мовчите? Тоді просто мокніть.", "Тиша. Чути, як іржавіють ринви."],
  crowdAll: ["Одноголосно: {o}. Аж грім притих.", "{o}! Жодного сумніву, жодного адвоката."],
  crowdMost: ["Народ вирішив: {o}. Оскарження — в небесну канцелярію.", "{o}. Усі знали, просто чекали, хто скаже вголос."],
  crowdTie: ["Голоси навпіл: {o}. Варті одне одного."],
  crowdNone: ["Жодної згоди. От через таке й дощить.", "Кожен показує пальцем на іншого. Класична родина."],
  kiteStruck: ["Жадібність смажиться швидко.", "Хто високо літав, той добре підрум'янився.", "Мені не шкода. Мені смачно."],
  kiteSafe: ["Усі змотали? Боягузи. Живі, але боягузи.", "Я ще й не розім'ялась, а ви вже по хатах."],
  trapFail: ["Поспіх — найкраща приправа.", "Палець випередив голову. Буває щовечора.", "Не те схопили, зате як упевнено!"],
  trapClean: ["Ніхто не попався. Підозріло тверезі.", "Реакція є. Шкода, що не на питання."],
  trapNone: ["Ніхто й пальцем не ворухнув. Жива картина."],
};
const X: Partial<Record<keyof typeof L, string[]>> = {
  allRight: ["Усі праві, курва. Аж гриміти не хочеться.", "Ні одної підсмаженої сраки. Вечір зіпсовано."],
  allWrong: ["Повний пиздець, зате який рівномірний!", "Підсмажені дупи подано. Гарнір — ваша самовпевненість.", "Жодної правильної. Ви це спеціально, блядь?"],
  oneRight: ["Єдина суха дупа на всю вулицю: {n}.", "Усі обісралися, а {n} п'є чай."],
  oneWrong: ["{n}, у тебе з дупи дим.", "{n}, як воно — світитися сракою, коли всі сухі?"],
  mixed: ["Половина розумна, половина хрустить. Нормальна п'янка.", "Комусь сухо, комусь пизда.", "Хто димить, той щойно всім довів, що не хер було прогулювати школу.", "Брови згоріли, самовпевненість, блядь, ціла."],
  crowdAll: ["{o}, без варіантів. І не роби здивоване їбало."],
  crowdMost: ["{o}. Вибачайте, але тут усі все про всіх знають, блядь."],
  kiteStruck: ["Жадібна срака грому не чує.", "Тримали до останнього — і довтримувались, блядь."],
  trapFail: ["Палець швидкий, голова в жопі."],
};

const pickLine = (k: keyof typeof L, seed: string, v: Record<string, string> = {}) => {
  const list = roster.adult && X[k] ? [...X[k]!, ...X[k]!, ...L[k]] : L[k];
  return choose(list, seed).replace(/\{(\w)\}/g, (_, x) => v[x] ?? "");
};

/** Репліка на розкритті питання чи пастки */
export function cloudQuip(g: QuizPublic, byId: Names): string | null {
  const name = (id: string) => byId.get(id)?.name ?? "?";
  if (g.phase === "reveal" && g.reveal && g.question) {
    const r = g.reveal;
    const seed = g.question.text + Object.keys(r.gained).join();
    const picks = Object.entries(r.picks);
    if (!picks.length) return pickLine("nobody", seed);
    const win = picks.filter(([, i]) => r.right.includes(i)).map(([id]) => id);
    const fail = picks.filter(([, i]) => !r.right.includes(i)).map(([id]) => id);
    if (g.question.crowd) {
      const o = r.right.map((i) => g.question!.options[i]).join(" і ");
      if (!r.right.length) return pickLine("crowdNone", seed);
      return pickLine(r.right.length > 1 ? "crowdTie" : fail.length ? "crowdMost" : "crowdAll", seed, { o });
    }
    if (!fail.length) return pickLine("allRight", seed);
    if (!win.length) return pickLine("allWrong", seed);
    if (win.length === 1 && fail.length > 1) return pickLine("oneRight", seed, { n: name(win[0]) });
    if (fail.length === 1 && win.length > 1) return pickLine("oneWrong", seed, { n: name(fail[0]) });
    return pickLine("mixed", seed);
  }
  if (g.phase === "trapReveal" && g.trap && g.trapResult) {
    const t = g.trapResult;
    const seed = String(g.trap.startAt);
    if (g.trap.kind === "kite") return pickLine(t.struckAt === null ? "kiteSafe" : t.failed.length ? "kiteStruck" : "kiteSafe", seed);
    if (!t.order.length && !t.failed.length) return pickLine("trapNone", seed);
    return pickLine(t.failed.length ? "trapFail" : "trapClean", seed);
  }
  return null;
}

export const TRAP_TITLES = { flash: "Лови!", stroop: "Колір, а не слово", kite: "Повітряний змій" } as const;
export const TRAP_RULES = {
  flash: "Тисни, лише коли вітер принесе потрібне",
  stroop: "Тисни те, що бачиш, а не те, що читаєш",
  kite: "Змотай раніше, ніж ударить блискавка",
} as const;
