import { test } from "node:test";
import assert from "node:assert/strict";
import { ROASTS, ROASTS_ADULT, namesIn, roast, standings } from "../../client/src/lib/roast.ts";
import { PERSONAS, flavor, flavorParts, albatrossLine } from "../../client/src/lib/persona.ts";

const players = [
  { name: "Оля", score: 0 },
  { name: "Петро", score: 120 },
  { name: "Марта", score: 40 },
];
const all = [...Object.values(ROASTS), ...Object.values(ROASTS_ADULT)].flat();

test("підколи: імена — лише цілими словами, у порядку появи", () => {
  assert.deepEqual(namesIn("Марта і Оля промахуються", players), ["Марта", "Оля"]);
  assert.deepEqual(namesIn("Ольга виграє", [{ name: "Оля", score: 0 }]), []);
  assert.deepEqual(namesIn("Ніхто не вгадав", players), []);
});

test("підколи: лідер, останнє місце й нуль балів", () => {
  assert.deepEqual(standings(players), { leader: "Петро", last: "Оля", zero: "Оля" });
  // Нічия на початку — нікого не чіпаємо
  assert.deepEqual(standings(players.map((p) => ({ ...p, score: 0 }))), { leader: null, last: null, zero: null });
});

test("підколи: адресно, без порожніх місць замість імен", () => {
  let seq = 0;
  const rnd = () => ((seq = (seq * 9301 + 49297) % 233280) / 233280);
  for (let i = 0; i < 300; i++) {
    const fail = roast("fail", "Марта промахується!", 1, rnd, players, i % 2 === 0);
    assert.ok(fail, "на промах — завжди підкол");
    assert.ok(!/[{}]/.test(fail!), fail!);
    assert.ok(fail!.includes("Марта"), fail!);
    for (const mood of ["win", "intro", "final", null] as const) {
      const r = roast(mood, "Петро вгадує правильно", 1, rnd, players, false);
      if (r) assert.ok(!/[{}]|^, |\s,/.test(r), r);
    }
  }
  assert.equal(roast("fail", "Марта промахується!", 0, Math.random, players, false), null);
});

test("підколи: без роду — ні дієслів минулого часу однини, ні родових прикметників про гравця", () => {
  // «-в/-ла/-ло» у минулому часі однини видають рід; «ви …-ли» — нейтральне
  const gendered = /(?<!\p{L})(був|була|зробив|зробила|програв|програла|виграв|виграла|вгадав|вгадала|сказав|сказала|бачив|бачила|перевіряв|підказав|сам|сама|готовий|готова|розумний|розумна|дурний|дурна|останній|остання|перший|перша)(?!\p{L})/iu;
  for (const l of all) assert.ok(!gendered.test(l), l);
});

test("Перчик: підколює майже завжди, Класика — ніколи", () => {
  const spicy = PERSONAS.find((p) => p.id === "spicy")!;
  const classic = PERSONAS.find((p) => p.id === "classic")!;
  const text = "Марта промахується!";
  assert.equal(flavor(classic, "x", text), text);
  let hits = 0;
  for (let i = 0; i < 100; i++) if (flavor(spicy, `k${i}`, text).length > text.length) hits++;
  assert.ok(hits > 80, `підколів ${hits}`);
  assert.ok(albatrossLine(spicy, "Марта, Западліст краде слово!").includes("Западліст"));
});

test("коментар ведучого не затримує питання: перед ним — лише короткий, довгий — після", () => {
  for (const p of PERSONAS) {
    for (let i = 0; i < 200; i++) {
      const f = flavorParts(p, `q-${i}`, "Скільки ніг у павука?");
      assert.ok(f.main.startsWith("Скільки ніг у павука"));
      if (f.before) assert.ok(f.before.length <= 70, f.before);
      assert.ok(!(f.before && f.after), "коментар лише з одного боку");
    }
    // Результати: коментар завжди після
    for (let i = 0; i < 100; i++) assert.equal(flavorParts(p, `r-${i}`, "Ніхто не вгадав!").before, null);
  }
});
