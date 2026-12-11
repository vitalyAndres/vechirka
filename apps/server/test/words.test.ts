import { test } from "node:test";
import assert from "node:assert/strict";
import { WORDS_CELL_POINTS, WORDS_ROUNDS, WORDS_SIZE, wordPoints, wordsAdjacent, type WordsPrivate, type WordsPublic } from "@vechirka/shared";
import { WordsGame, WORDS_TIMING } from "../src/games/words/WordsGame.ts";
import { commonWords, fromWords, makeGrid, solveGrid, ukWords } from "../src/games/words/dictionary.ts";
import { fakeContext } from "./fakeContext.ts";

/** Шлях слова по сітці (перший знайдений) */
function pathOf(grid: string[], word: string): number[] | null {
  const W = word.toUpperCase();
  const go = (path: number[]): number[] | null => {
    if (path.length === W.length) return path;
    for (let j = 0; j < grid.length; j++) {
      if (path.includes(j) || grid[j] !== W[path.length]) continue;
      if (path.length && !wordsAdjacent(path.at(-1)!, j)) continue;
      const r = go([...path, j]);
      if (r) return r;
    }
    return null;
  };
  return go([]);
}

test("словник: звичайні слова є, власних назв і скорочень немає; сусідство клітинок", () => {
  const w = ukWords();
  assert.ok(w.size > 50_000, `${w.size}`);
  for (const ok of ["кіт", "картопля", "сонце", "читати", "зелений"]) assert.ok(w.has(ok), ok);
  for (const no of ["київ", "аарон", "грн", "кіт-рибалка"]) assert.ok(!w.has(no), no);
  assert.ok(w.hasPrefix("карт") && !w.hasPrefix("ъ"));
  assert.ok(wordsAdjacent(0, 6) && wordsAdjacent(6, 0) && wordsAdjacent(12, 18));
  assert.ok(!wordsAdjacent(4, 5), "кінець рядка й початок наступного — не сусіди");
  assert.ok(!wordsAdjacent(0, 2) && !wordsAdjacent(7, 7));
});

test("сітка: розв'язувач знаходить слова по сусідніх клітинках; генератор дає багато слів", () => {
  const grid = [..."КІТАБОРНЕСЛОВОМЯЧИКРУЧКАЖ"];
  const small = fromWords(["кіт", "тік", "бас", "рука"]);
  const all = solveGrid(grid, small);
  assert.equal(grid.length, 25);
  assert.ok(all.has("кіт") && all.has("тік") && all.has("бас"), [...all].join());
  assert.ok(!all.has("рука"), "У не поруч з К");
  let seed = 11;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 5; i++) {
    const g = makeGrid(rnd, ukWords());
    assert.equal(g.grid.length, WORDS_SIZE * WORDS_SIZE);
    assert.ok(g.all.size >= 40, `слів: ${g.all.size} у ${g.grid.join("")}`);
    for (const w of g.all) assert.ok(pathOf(g.grid, w), w);
  }
});

test("раунд: хто перший — того слово; клітинки фарбуються й перефарбовуються; золота ×2", () => {
  const t = fakeContext<WordsPublic, WordsPrivate>(["Оля", "Петро"]);
  const game = new WordsGame(t.ctx);
  game.start();
  t.until("play");
  const g = t.pub;
  assert.equal(g.round, 1);
  const words = [...solveGrid(g.grid, ukWords())].sort((a, b) => a.length - b.length);
  assert.ok(words.length > 10);
  const w1 = words[0];
  const p1 = pathOf(g.grid, w1)!;
  // Не сусідні клітинки — відмова
  game.onAction("p0", { type: "word", cells: [0, 2, 4] });
  assert.equal(t.priv.p0.last?.verdict, "path");
  game.onAction("p0", { type: "word", cells: p1.slice(0, 2) });
  assert.equal(t.priv.p0.last?.verdict, "short");
  game.onAction("p0", { type: "word", cells: p1 });
  assert.equal(t.priv.p0.last?.verdict, "ok");
  const gold = p1.includes(g.gold);
  assert.equal(t.priv.p0.last?.points, wordPoints(w1.length) * (gold ? 2 : 1));
  assert.equal(t.scores.p0, t.priv.p0.last?.points);
  assert.ok(p1.every((c) => t.pub.owners[c] === "p0"));
  // Те саме слово вдруге — вже моє; суперникові — зайняте
  game.onAction("p0", { type: "word", cells: p1 });
  assert.equal(t.priv.p0.last?.verdict, "mine");
  game.onAction("p1", { type: "word", cells: p1 });
  assert.equal(t.priv.p1.last?.verdict, "taken");
  assert.equal(t.priv.p1.last?.by, "p0");
  // Слово, якого немає в словнику
  const bad = Array.from({ length: 4 }, (_, i) => [0, 1, 2, 3][i]);
  const badWord = bad.map((c) => g.grid[c]).join("").toLowerCase();
  if (!ukWords().has(badWord)) {
    game.onAction("p1", { type: "word", cells: bad });
    assert.equal(t.priv.p1.last?.verdict, "unknown");
  }
  // Суперник бере слово, що перетинає клітинки p0, — перефарбовує
  const cross = words.find((w) => w !== w1 && pathOf(g.grid, w)!.some((c) => p1.includes(c)));
  if (cross) {
    const pc = pathOf(g.grid, cross)!;
    game.onAction("p1", { type: "word", cells: pc });
    assert.equal(t.priv.p1.last?.verdict, "ok");
    const f = t.pub.found.at(-1)!;
    assert.equal(f.steals, pc.filter((c) => p1.includes(c)).length);
    assert.ok(pc.every((c) => t.pub.owners[c] === "p1"));
  }
  // Кінець раунду: бали за клітинки
  const before = { ...t.scores };
  const owned = (id: string) => t.pub.owners.filter((o) => o === id).length;
  const o0 = owned("p0");
  const o1 = owned("p1");
  t.until("roundEnd");
  assert.equal(t.pub.cellPts.p0 ?? 0, o0 * WORDS_CELL_POINTS);
  assert.equal(t.pub.cellPts.p1 ?? 0, o1 * WORDS_CELL_POINTS);
  assert.equal(t.scores.p0, before.p0 + o0 * WORDS_CELL_POINTS);
  assert.ok(t.pub.missed.length >= 3);
  assert.ok(t.pub.missed.every((m) => !t.pub.found.some((f) => f.word === m)));
  // Після раунду слова не приймаються
  game.onAction("p1", { type: "word", cells: pathOf(t.pub.grid, words.at(-1)!)! });
  assert.notEqual(t.pub.found.at(-1)?.word, words.at(-1)!.toUpperCase());
  game.dispose();
});

test("повна гра: три раунди, фінальний ×2, нагороди", () => {
  const t = fakeContext<WordsPublic, WordsPrivate>(["Оля", "Петро", "Марта"]);
  const game = new WordsGame(t.ctx);
  game.start();
  for (let r = 1; r <= WORDS_ROUNDS; r++) {
    t.until("play");
    assert.equal(t.pub.round, r);
    assert.equal(t.pub.multiplier, r === 3 ? 2 : 1);
    const words = [...solveGrid(t.pub.grid, ukWords())].sort((a, b) => b.length - a.length);
    words.slice(0, 6).forEach((w, i) => game.onAction(`p${i % 3}`, { type: "word", cells: pathOf(t.pub.grid, w)! }));
    assert.equal(t.pub.found.length, 6);
    // Знайдено найдовші — у «можна було ще» їх бути не повинно
    const found = t.pub.found.map((f) => f.word);
    if (r === 3) assert.equal(t.pub.found[0].points, wordPoints(words[0].length) * (t.pub.found[0].gold ? 2 : 1) * 2);
    t.advance(WORDS_TIMING.play);
    assert.equal(t.pub.phase, "roundEnd");
    assert.ok(t.pub.missed.length > 0);
    for (const m of t.pub.missed) assert.ok(!found.includes(m), `${m} уже знайдено`);
  }
  t.until("final");
  assert.ok(t.pub.awards.some((a) => a.id === "long"));
  assert.ok(t.pub.awards.some((a) => a.id === "fast"));
  game.dispose();
});

test("вживані слова: тисячі звичних слів без лайки; сітка й підказки — лише з них", () => {
  const common = commonWords();
  assert.ok(common.size > 4000, `слів: ${common.size}`);
  for (const w of ["мама", "вода", "родина", "дерево", "балкон", "ходити", "добрий"]) assert.ok(common.has(w), w);
  for (const w of ["шлюха", "дупа", "конечно", "суддів"]) assert.ok(!common.has(w), w);
  let seed = 9;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const { all } = makeGrid(random, common);
  assert.ok(all.size >= 15, `слів у сітці: ${all.size}`);
  for (const w of all) assert.ok(common.has(w), w);
});
