/** Репліки гусака-конферансьє Гервасія: ті самі на екрані й уголос */
import { duelRule, type DuelPublic, type DuelShowdownStep } from "@vechirka/shared";
import { roster } from "../../lib/roast";
import type { PlayerView } from "../../lib/types";

type Names = Map<string, PlayerView>;

function choose(list: string[], seed: string) {
  let h = 7;
  for (const c of seed) h = (h * 33 + c.charCodeAt(0)) >>> 0;
  return list[h % list.length];
}

export const ROUND_TITLES: Record<number, string> = { 1: "Перше відділення", 2: "Друге відділення", 3: "Останній вихід" };
export const ROUND_TEXTS: Record<number, string> = {
  1: "Двоє жартують, решта голосує квітами",
  2: "Німе кіно без реплік і питання з дурними умовами",
  3: "Одне питання для всіх. Приз — банка огірків",
};

const L = {
  write: [
    "За завісою хтось сопе. Це муки творчості.",
    "Перша думка — найсмішніша. Друга вже соромна.",
    "Тут колись виступав баяніст. Більше не виступає.",
    "Жартуйте. Квіти вже зірвані, помідори теж.",
    "Якщо не смішно, то хоч коротко.",
    "Чую, як скриплять мізки. Або підлога.",
  ],
  writeRules: ["Умову порушиш — телефон не прийме. Телефон у нас принциповий.", "Кіно є, реплік немає. Сценариста забрали на картоплю."],
  final: ["Одне питання на всіх. Соромитися будемо разом.", "Банка огірків сама себе не виграє."],
  vote: ["Хто в мішку — таємниця. Хто сопе — теж.", "Голосуємо за жарт, а не за родичів.", "Оплески за рахунок закладу.", "Мовчимо. Мистецтво лякливе."],
  win: ["{w} кланяється. Обережно, люстра.", "{w} забирає квіти. Клумбу біля сільради шкода.", "Зал сказав своє слово: {w}!", "{w}! Гастролі до сусіднього села забезпечено."],
  rout: ["Розгром! {l} іде вивчати підлогу.", "Усі квіти — {w}. Усі помідори — {l}.", "{l}, люк — це теж вихід на публіку.", "Під сценою вже накрито. {l}, там компот."],
  tie: ["Нічия. Квіти порвали навпіл.", "Однаково смішно. Або однаково сумно.", "Зал розколовся. Далі — розлучення."],
  none: ["Тиша. Чути, як цвіркун пакує валізу.", "Жодного голосу. Зал удає, що вийшов покурити."],
  forfeit: ["Суперник забув слова. І жарт. І сором. {w} перемагає.", "{w} перемагає мовчки. Точніше, мовчав якраз суперник."],
  zero: ["{a}. Жарт для вузького кола. Дуже вузького.", "{a}. Нічого, мама б посміялась.", "{a}. Зал дивиться на стелю."],
  some: ["{a}. Хтось гигикнув — уже концерт.", "{a}. Квіти є, вази немає.", "{a}. Клуб схвалює."],
  champ: ["{a}! Банка огірків знайшла свій дім!", "{a}! Зал лежить, прибиральниця свариться.", "{a}! Це буде на афіші до весни."],
};
const X: Partial<Record<keyof typeof L, string[]>> = {
  write: ["Пишіть як є. Дітей ми вивели, батюшка вийшов сам.", "Не соромтеся, блядь, тут усі свої."],
  final: ["Одне питання на всіх. Обісремося разом."],
  vote: ["Голосуйте серцем. Або чим ви там зазвичай думаєте.", "Хто в мішку — таємниця. Але перегар видає."],
  win: ["Курва, {w}! Квіти сюди, усі!", "Охуїти, {w}! Навіть корова посміхнулась."],
  rout: ["{l}, це був піздєц. Люк відчинено.", "Розйоб! {w} танцює, {l} летить у підвал."],
  tie: ["Нічия. Однакова херня, вид збоку."],
  none: ["Нуль. Зал охрінів і мовчить."],
  zero: ["{a}. Навіть гусаку стало незручно, а я гусак, блядь.", "{a}. Смішно, як квитанція за газ."],
  champ: ["{a}! Охуєнно! Огірки твої, закусюй!"],
};

const line = (k: keyof typeof L, seed: string, v: Record<string, string> = {}) =>
  choose(roster.adult && X[k] ? [...X[k]!, ...X[k]!, ...L[k]] : L[k], seed).replace(/\{(\w)\}/g, (_, x) => v[x] ?? "");

const nameOf = (byId: Names, id: string) => byId.get(id)?.name ?? "хтось";

export function idleQuip(g: DuelPublic) {
  if (g.phase === "showdownWrite") return line("final", g.showdown?.prompt ?? "");
  if (g.phase === "vote") return line("vote", `${g.round}-${g.matchup?.index}-${g.matchup?.prompt}`);
  return line(g.round === 2 ? "writeRules" : "write", `${g.round}-${g.timer?.endsAt ?? 0}`);
}

export function resultQuip(g: DuelPublic, byId: Names) {
  const m = g.matchup!;
  const r = m.result!;
  const seed = `${m.prompt}${m.answers.join()}`;
  if (r.winner === null) return line(r.votes[0].length + r.votes[1].length ? "tie" : "none", seed);
  const v = { w: nameOf(byId, r.authors[r.winner]), l: nameOf(byId, r.authors[1 - r.winner]) };
  return line(r.forfeit ? "forfeit" : r.knockout ? "rout" : "win", seed, v);
}

export const stepQuip = (s: DuelShowdownStep, byId: Names) => line(s.winner ? "champ" : s.voters.length ? "some" : "zero", s.text, { a: nameOf(byId, s.author) });

export const ruleText = (id: string | null) => duelRule(id)?.title ?? null;

/** «Гусаче слово»: коли не пишеться, гусак підкидає слово, яке треба вплести */
const WORDS = "кабачок, трактор, теща, гній, самогон, лисина, компот, прокурор, гумова качка, баян, курник, податкова, шпроти, бригадир, каналізація, дідова щелепа, ОСББ, холодець, ректор, калоша, протяг, мотоблок, хрін, нотаріус, труси, голуб, маршрутка, дуршлаг, кум, батарея".split(", ");
const WORDS_X = "дупа, презерватив, пиздець, похмілля, коханка, хуйня, наручники, стриптизер, віагра, сраний понеділок".split(", ");
export const gooseWord = () => {
  const list = roster.adult ? [...WORDS, ...WORDS_X, ...WORDS_X] : WORDS;
  return list[Math.floor(Math.random() * list.length)];
};
