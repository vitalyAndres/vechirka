/** Репліки Сома Степановича: ті самі на екрані й уголос */
import type { BluffPublic, BluffRevealStep } from "@vechirka/shared";
import { roster } from "../../lib/roast";
import type { PlayerView } from "../../lib/types";

type Names = Map<string, PlayerView>;

function choose(list: string[], seed: string) {
  let h = 11;
  for (const c of seed) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return list[h % list.length];
}

const L = {
  write: [
    "Брешіть переконливо. Я все одно чую, як ви сопите.",
    "Найкраща брехня пахне нудною правдою.",
    "Я тут сорок років. Мені казали, що короп був «отакий».",
    "Чий гачок порожній, того їдять комарі.",
    "Правду писати не можна. Правда тут моя.",
  ],
  writeWord: [
    "Не знаєте слова? Чудово. Брешіть, ніби виросли з ним.",
    "Моя бабуся-сомиха знала це слово. Ваша теж, але мовчала.",
    "Головне — впевнене обличчя словника.",
  ],
  choose: ["Одна наживка без гачка. Решта — чиясь фантазія.", "Нюхайте уважно. Брехня трохи тхне тіною.", "Клюйте вже, риби не думають так довго.", "Котра найсмачніша, та й найпідозріліша.", "Я знаю, де правда. Але мене ніхто не питає.", "Дивіться не на наживку, а на того, хто надто мовчить.", "Хто клюне першим, того й на юшку."],
  one: ["{a} та одна довірлива рибка. Романтика.", "Клюнуло! Невелике, зате наївне.", "Дрібниця, але на юшку піде. Автор: {a}."],
  many: ["Ще закид — і ставок порожній. Дякуйте, автор: {a}.", "Косяками пливуть! Автор наживки: {a}.", "Оце вилов. {a}, поділись черв'яками.", "Вас тут не ловлять, ви самі лізете."],
  all: ["Усіх! Одним гачком! {a}, з тобою небезпечно їхати на риболовлю.", "Порожній ставок. {a}, виходь, рибнагляд."],
  duo: ["Двоє з одним черв'яком на двох: {a}.", "{a}: та сама брехня. Це змова чи діагноз?", "Однакова наживка, однаковий сором. Автори: {a}."],
  laughOnly: ["Не клюнув ніхто, зате з реготу піднявся мул. Автор: {a}.", "Сміх не засолиш, але бали дають. Автор: {a}."],
  house: ["А це моя наживка. Сорок років працює.", "На бабусин черв'як клюнули. Соромно?", "Це я закинув. Із нудьги."],
  truthMany: ["Чиста їжа, без гачка. Смачного, розумники.", "Правда. Хоч плавниками махайте.", "Світ дивніший за вашу фантазію."],
  truthOne: ["Одна розумна риба на весь ставок: {t}.", "{t} єсть, решта плаває голодна."],
  truthNone: ["Правда лежала перед носом. Ніхто навіть не понюхав.", "Усі повз. Доїм сам."],
};
const X: Partial<Record<keyof typeof L, string[]>> = {
  write: ["Брешіть так, ніби пояснюєте дружині, де були до ранку.", "Пишіть, блядь, пишіть. Черв'як сам себе не насадить."],
  choose: ["Нюхайте, нюхайте. Одна — правда, решта — повна херня.", "Хтось тут напиздів. Точніше, майже всі."],
  one: ["Одна дурна риба знайшлась. {a}, з почином, блядь."],
  many: ["{a} пиздить як дихає — і всі дихають разом.", "На таку херню й стільки народу. Автор: {a}."],
  all: ["Наїбали всіх. Одним гачком. {a}, моя повага."],
  laughOnly: ["Ніхто не повірив у цю хуйню, але обісміялись. Автор: {a}."],
  duo: ["{a} пиздять в унісон. Хором, блядь."],
  house: ["Це моя наживка. І ви її зжерли, як миленькі, блядь."],
  truthNone: ["Правда лежала перед носом, а ви жерли всяку херню."],
  truthOne: ["{t} не ведеться на пиздьож. Решта — на сковорідку."],
};

const line = (k: keyof typeof L, seed: string, v: Record<string, string> = {}) =>
  choose(roster.adult && X[k] ? [...X[k]!, ...X[k]!, ...L[k]] : L[k], seed).replace(/\{(\w)\}/g, (_, x) => v[x] ?? "");

export const names = (byId: Names, ids: string[]) => {
  const n = ids.map((id) => byId.get(id)?.name).filter(Boolean) as string[];
  return n.length > 1 ? `${n.slice(0, -1).join(", ")} і ${n[n.length - 1]}` : (n[0] ?? "");
};

export function stepQuip(step: BluffRevealStep, byId: Names, connected: number): string {
  const a = names(byId, step.authors);
  if (step.isTruth) {
    if (step.authors.length > 1) return line("duo", step.text, { a });
  if (!step.choosers.length) return line("truthNone", step.text);
    return step.choosers.length === 1 && connected > 2 ? line("truthOne", step.text, { t: names(byId, step.choosers) }) : line("truthMany", step.text);
  }
  if (!step.authors.length) return line("house", step.text);
  if (step.authors.length > 1) return line("duo", step.text, { a });
  if (!step.choosers.length) return line("laughOnly", step.text, { a });
  if (step.choosers.length >= 2 && step.choosers.length >= connected - step.authors.length) return line("all", step.text, { a });
  return line(step.choosers.length > 1 ? "many" : "one", step.text, { a });
}

/** Що Сом бурчить, поки ви пишете чи обираєте */
export function idleQuip(g: BluffPublic): string {
  const seed = g.question?.text ?? "";
  return g.phase === "choose" ? line("choose", seed) : line(g.question?.word ? "writeWord" : "write", seed);
}

export const ROUND_TITLES = ["", "Байки біля вогнища", "Дивні слова", "Остання наживка"];
export const ROUND_TEXTS = [
  "",
  "Факт із пропуском. Закиньте таку брехню, щоб повірили",
  "Старі українські слова. Вигадайте, що вони означають",
  "Одне питання, потрійні бали. Брешіть як востаннє",
];
