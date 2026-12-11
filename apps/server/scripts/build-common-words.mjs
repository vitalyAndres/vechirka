// Будує apps/server/assets/uk-common-words.txt — вживані українські слова для «Перегонів слів».
// Джерела (не зберігаються в репозиторії, лише результат):
//   1) частотний список слів із субтитрів (hermitdave/FrequencyWords, uk_50k.txt, CC BY-SA 4.0);
//   2) словник ВЕСУМ (brown-uk/dict_uk, data/dict/base.lst) — лише як фільтр: беремо слово, якщо це
//      початкова форма іменника, прикметника, дієслова чи прислівника без позначок «рідк.», «застар.», «жарг.» тощо.
// Запуск: node scripts/build-common-words.mjs <uk_50k.txt> <base.lst>
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const [freqPath, basePath] = process.argv.slice(2);
if (!freqPath || !basePath) {
  console.error("node scripts/build-common-words.mjs <uk_50k.txt> <base.lst>");
  process.exit(1);
}
const WORD = /^[а-щьюяєіїґ]{3,9}$/;
const BAD_TAGS = /:(rare|arch|slang|bad|subst|obsc|alt|coll|vulg|abbr|short|long|xp\d|up\d\d|nv)\b/;
const POS = /^(\/n\d|\/n2adj|\/adj|\/v|\/vr|adv\b)/;

/** Лайка, грубощі, образи й суржик, що потрапили із субтитрів: у сімейній грі їм не місце */
const BLOCK = new Set(
  (
    "лайно секс сука сучка шлюха шлюшка повія покидьок виродок дупа дебіл кретин ідіот ідіотка ідіотизм жид жидів негр пеніс " +
    "оргазм пісяти попісяти сутенер мінет вагіна урода сеча блювати анус кінчити кінчати конечно юда бляха трахати срака гівно"
  ).split(" "),
);

const lemmas = new Set();
for (const raw of readFileSync(basePath, "utf8").split("\n")) {
  const line = raw.split("#")[0].trim();
  if (!line) continue;
  const sp = line.indexOf(" ");
  if (sp < 0) continue;
  const word = line.slice(0, sp);
  const rest = line.slice(sp + 1).trim();
  if (!WORD.test(word) || !POS.test(rest) || BAD_TAGS.test(rest) || BLOCK.has(word)) continue;
  // Присвійні прикметники (суддів, мамин) — не початкова форма в звичному сенсі
  if (/^\/adj/.test(rest) && !/(ий|ій|їй)$/.test(word)) continue;
  lemmas.add(word);
}

const out = [];
for (const raw of readFileSync(freqPath, "utf8").split("\n")) {
  const w = raw.trim().split(" ")[0];
  if (w && lemmas.has(w) && !out.includes(w)) out.push(w);
}
const target = join(dirname(fileURLToPath(import.meta.url)), "../assets/uk-common-words.txt");
writeFileSync(
  target,
  `# Вживані українські слова (3–9 літер), від частіших до рідших. Див. scripts/build-common-words.mjs.\n` +
    `# Частоти: FrequencyWords © Hermit Dave, CC BY-SA 4.0 (https://github.com/hermitdave/FrequencyWords).\n` +
    out.join("\n") +
    "\n",
);
console.log(`${out.length} слів → ${target}`);
