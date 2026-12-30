/**
 * Числа словами й у правильному відмінку. Рушії озвучки самі вгадують погано: «5 секунд» читають
 * як «п'ятьох секунд», «22 бали» — як «двадцять двох бали». Тому цифр у голос не віддаємо взагалі.
 */

export type Case = "nom" | "gen" | "dat" | "ins" | "loc";
export type Gender = "m" | "f" | "n";

const CASES: Case[] = ["nom", "gen", "dat", "ins", "loc"];
const at = (forms: string[], c: Case) => forms[CASES.indexOf(c)];

const ONE: Record<Gender, string[]> = {
  m: ["один", "одного", "одному", "одним", "одному"],
  f: ["одна", "однієї", "одній", "однією", "одній"],
  n: ["одне", "одного", "одному", "одним", "одному"],
};
const TWO = ["два", "двох", "двом", "двома", "двох"];
const THREE = ["три", "трьох", "трьом", "трьома", "трьох"];
const FOUR = ["чотири", "чотирьох", "чотирьом", "чотирма", "чотирьох"];

/** п'ять, шість … тридцять: у непрямих відмінках основа інколи змінюється */
const five = (nom: string, gen: string, ins: string) => [nom, gen, gen, ins, gen];
const SMALL: string[][] = [
  five("нуль", "нуля", "нулем"),
  [], [], [], [],
  five("п'ять", "п'яти", "п'ятьма"),
  five("шість", "шести", "шістьма"),
  five("сім", "семи", "сьома"),
  five("вісім", "восьми", "вісьмома"),
  five("дев'ять", "дев'яти", "дев'ятьма"),
  five("десять", "десяти", "десятьма"),
  ...["один", "два", "три", "чотири", "п'ят", "шіст", "сім", "вісім", "дев'ят"].map((s) => {
    const b = { чотири: "чотир" }[s] ?? s;
    const stem = s === "два" ? "дван" : s === "один" ? "один" : s === "три" ? "трин" : s === "чотири" ? "чотирн" : `${b}н`;
    return five(`${stem}адцять`, `${stem}адцяти`, `${stem}адцятьма`);
  }),
];
const TENS: string[][] = [
  [],
  [],
  five("двадцять", "двадцяти", "двадцятьма"),
  five("тридцять", "тридцяти", "тридцятьма"),
  five("сорок", "сорока", "сорока"),
  ...["п'ят", "шіст", "сім", "вісім"].map((s) => five(`${s}десят`, `${s}десяти`, `${s}десятьма`)),
  five("дев'яносто", "дев'яноста", "дев'яноста"),
];
const HUNDREDS: string[][] = [
  [],
  five("сто", "ста", "ста"),
  ["двісті", "двохсот", "двомстам", "двомастами", "двохстах"],
  ["триста", "трьохсот", "трьомстам", "трьомастами", "трьохстах"],
  ["чотириста", "чотирьохсот", "чотирьомстам", "чотирмастами", "чотирьохстах"],
  ["п'ятсот", "п'ятисот", "п'ятистам", "п'ятьмастами", "п'ятистах"],
  ["шістсот", "шестисот", "шестистам", "шістьмастами", "шестистах"],
  ["сімсот", "семисот", "семистам", "сьомастами", "семистах"],
  ["вісімсот", "восьмисот", "восьмистам", "вісьмомастами", "восьмистах"],
  ["дев'ятсот", "дев'ятисот", "дев'ятистам", "дев'ятьмастами", "дев'ятистах"],
];

/** Форма іменника після числа: 1 бал, 2 бали, 5 балів */
export function plural<T>(n: number, one: T, few: T, many: T): T {
  const a = Math.abs(Math.trunc(n));
  const d = a % 10;
  const dd = a % 100;
  if (d === 1 && dd !== 11) return one;
  if (d >= 2 && d <= 4 && (dd < 12 || dd > 14)) return few;
  return many;
}

function below1000(n: number, c: Case, g: Gender): string[] {
  const out: string[] = [];
  if (n >= 100) out.push(at(HUNDREDS[Math.floor(n / 100)], c));
  const r = n % 100;
  const unit = (d: number) => {
    if (d === 1) return at(ONE[g], c);
    if (d === 2) return c === "nom" && g === "f" ? "дві" : at(TWO, c);
    if (d === 3) return at(THREE, c);
    if (d === 4) return at(FOUR, c);
    return at(SMALL[d], c);
  };
  if (r >= 20) {
    out.push(at(TENS[Math.floor(r / 10)], c));
    if (r % 10) out.push(unit(r % 10));
  } else if (r > 0) out.push(unit(r));
  return out;
}

const SCALE: { size: number; g: Gender; one: string[]; few: string[]; many: string[] }[] = [
  {
    size: 1_000_000_000,
    g: "m",
    one: ["мільярд", "мільярда", "мільярду", "мільярдом", "мільярді"],
    few: ["мільярди", "мільярдів", "мільярдам", "мільярдами", "мільярдах"],
    many: ["мільярдів", "мільярдів", "мільярдам", "мільярдами", "мільярдах"],
  },
  {
    size: 1_000_000,
    g: "m",
    one: ["мільйон", "мільйона", "мільйону", "мільйоном", "мільйоні"],
    few: ["мільйони", "мільйонів", "мільйонам", "мільйонами", "мільйонах"],
    many: ["мільйонів", "мільйонів", "мільйонам", "мільйонами", "мільйонах"],
  },
  {
    size: 1000,
    g: "f",
    one: ["тисяча", "тисячі", "тисячі", "тисячею", "тисячі"],
    few: ["тисячі", "тисяч", "тисячам", "тисячами", "тисячах"],
    many: ["тисяч", "тисяч", "тисячам", "тисячами", "тисячах"],
  },
];

/** «Одну хвилину»: знахідний жіночого роду */
export const ONE_ACC_F = "одну";

/** 21 → «двадцять один» (nom, m), 5 → «п'яти» (gen) */
export function cardinal(n: number, c: Case = "nom", g: Gender = "m"): string {
  if (!Number.isSafeInteger(n) || n < 0 || n >= 1e12) return String(n).split("").map((d) => (/\d/.test(d) ? cardinal(Number(d)) : d)).join(" ");
  if (n === 0) return at(SMALL[0], c);
  const out: string[] = [];
  let rest = n;
  for (const s of SCALE) {
    const k = Math.floor(rest / s.size);
    rest %= s.size;
    if (!k) continue;
    // «Тисяча», а не «одна тисяча»
    if (k > 1) out.push(...below1000(k, c, s.g));
    out.push(at(plural(k, s.one, s.few, s.many), c));
  }
  out.push(...below1000(rest, c, g));
  return out.join(" ");
}

const ORD_SMALL = ["нульов", "перш", "друг", "трет", "четверт", "п'ят", "шост", "сьом", "восьм", "дев'ят", "десят"];
const ORD_TENS = ["", "", "двадцят", "тридцят", "сороков", "п'ятдесят", "шістдесят", "сімдесят", "вісімдесят", "дев'яност"];
const ORD_HUNDREDS = ["", "сот", "двохсот", "трьохсот", "чотирьохсот", "п'ятисот", "шестисот", "семисот", "восьмисот", "дев'ятисот"];

export type OrdForm = "m" | "f" | "n" | "pl" | "gen" | "genf" | "genpl" | "dat" | "accf" | "locm" | "datf" | "insm" | "insf";
const HARD: Record<OrdForm, string> = { m: "ий", f: "а", n: "е", pl: "і", gen: "ого", genf: "ої", genpl: "их", dat: "ому", accf: "у", locm: "ому", datf: "ій", insm: "им", insf: "ою" };
const SOFT: Record<OrdForm, string> = { m: "ій", f: "я", n: "є", pl: "і", gen: "ього", genf: "ьої", genpl: "іх", dat: "ьому", accf: "ю", locm: "ьому", datf: "ій", insm: "ім", insf: "ьою" };

/** 3 → «третій», 21 (gen) → «двадцять першого», 1991 → «тисяча дев'ятсот дев'яносто перший» */
export function ordinal(n: number, f: OrdForm = "m"): string {
  const end = (stem: string) => stem + (stem === "трет" ? SOFT : HARD)[f];
  if (n >= 1000 && n % 1000 === 0 && n < 1_000_000) {
    const k = n / 1000;
    return end(`${k === 1 ? "" : k === 2 ? "дво" : cardinal(k, "gen").replace(/ /g, "")}тисячн`);
  }
  const head = (rest: number) => (n - rest > 0 ? `${cardinal(n - rest)} ` : "");
  const dd = n % 100;
  if (dd === 0 && n) return head(n % 1000) + end(ORD_HUNDREDS[Math.floor((n % 1000) / 100)]);
  if (dd >= 20 && dd % 10 === 0) return head(dd) + end(ORD_TENS[dd / 10]);
  const last = dd >= 20 ? dd % 10 : dd;
  return head(last) + end(last <= 10 ? ORD_SMALL[last] : SMALL[last][0].slice(0, -1));
}
