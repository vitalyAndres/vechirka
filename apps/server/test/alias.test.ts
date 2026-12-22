import { test } from "node:test";
import assert from "node:assert/strict";
import { ALIAS_LEVELS, aliasPoints, aliasSpec, clueGivesAway, judgeGuess, wordPattern, type AliasPrivate, type AliasPublic } from "@vechirka/shared";
import { AliasGame, ALIAS_ROUNDS, ALIAS_TIMING, levelFor, tallyVotes } from "../src/games/alias/AliasGame.ts";
import { ALIAS_WORDS } from "../src/games/alias/content.ts";
import { fakeContext } from "./fakeContext.ts";

const byWord = new Map(ALIAS_WORDS.map((w) => [w.word, w]));

test("вбудовані слова: проходять перевірку адмінки, по 30 на рівень, без повторів", () => {
  for (const w of ALIAS_WORDS) {
    const r = aliasSpec.validate(w as never);
    assert.ok(r.ok, `${w.word}: ${r.ok ? "" : r.error}`);
  }
  for (const level of ["easy", "medium", "hard"] as const) assert.equal(ALIAS_WORDS.filter((w) => w.level === level).length, 30);
  assert.equal(new Set(ALIAS_WORDS.map((w) => w.word)).size, ALIAS_WORDS.length);
});

test("відгадка: регістр, апостроф, форми й описки зараховуються; корінь — «гаряче»", () => {
  const cases: [string, string, string][] = [
    ["КАВУН", "кавун", "right"],
    ["кавуни", "кавун", "right"],
    ["мяч", "м'яч", "right"],
    ["м’яч", "м'яч", "right"],
    ["парасоля", "парасолька", "right"],
    ["холодильнек", "холодильник", "right"],
    ["дежа-вю", "дежавю", "right"],
    ["щітку", "зубна щітка", "right"],
    ["xaoс", "хаос", "right"],
    ["ведмежа", "ведмідь", "close"],
    ["кит", "кавун", "wrong"],
    ["", "кавун", "wrong"],
  ];
  for (const [guess, word, verdict] of cases) assert.equal(judgeGuess(guess, byWord.get(word)!), verdict, `${guess} → ${word}`);
  // Короткі слова — без поблажок
  assert.equal(judgeGuess("кіт", { word: "кит", accept: [] }), "close");
});

test("підказка не має видавати слово; шаблон літер", () => {
  assert.equal(clueGivesAway("Його ліплять зі снігу", ["сніговик"]), null);
  assert.equal(clueGivesAway("Сніговики тануть навесні", ["сніговик"]), "сніговик");
  assert.equal(clueGivesAway("Синонім — зонтик", ["парасолька", "зонтик"]), "зонтик");
  const bad = aliasSpec.validate({ level: "easy", word: "годинник", clues: "Показує годину | Має стрілки" });
  assert.equal(bad.ok, true, "«годину» — інша форма, але не корінь слова «годинник»");
  const bad2 = aliasSpec.validate({ level: "easy", word: "кавун", clues: "Кавуни бувають херсонські | Зелений" });
  assert.equal(bad2.ok, false);
  assert.equal(aliasSpec.validate({ level: "легкий", word: "кавун", clues: "Тільки одна" }).ok, false);
  assert.equal(wordPattern("кавун", false), "_ _ _ _ _");
  assert.equal(wordPattern("кавун", true), "К _ _ _ _");
  assert.equal(wordPattern("м'яч", false), "_ ' _ _");
  assert.ok(wordPattern("зубна щітка", false).includes("   "), "пробіл між словами видно");
});

test("голосування за складність і рівні раундів", () => {
  assert.equal(tallyVotes([]), "ramp");
  assert.equal(tallyVotes(["hard", "hard", "easy"]), "hard");
  assert.equal(tallyVotes(["hard", "easy"]), "easy", "нічия — за порядком");
  assert.deepEqual([1, 2, 3].map((r) => levelFor("ramp", r)), ["easy", "medium", "hard"]);
  assert.deepEqual([1, 2, 3].map((r) => levelFor("hard", r)), ["hard", "hard", "hard"]);
});

function setup(names = ["Оля", "Петро", "Марта"]) {
  const f = fakeContext<AliasPublic, AliasPrivate>(names);
  const game = new AliasGame(f.ctx);
  game.start();
  return { f, game };
}

/** Яке зараз слово (тест знає, бо бачить вбудований список) */
function currentWord(pub: AliasPublic) {
  const clue = pub.word!.clues[0];
  return ALIAS_WORDS.find((w) => w.clues[0] === clue)!;
}

test("вступ: голоси, дострокове завершення, рівень першого раунду", () => {
  const { f, game } = setup();
  assert.equal(f.pub.phase, "intro");
  game.onAction("p0", { t: "vote", mode: "hard" });
  game.onAction("p1", { t: "vote", mode: "hard" });
  game.onAction("p2", { t: "vote", mode: "nonsense" });
  assert.equal(f.priv.p0.myVote, "hard");
  game.onAction("p2", { t: "vote", mode: "easy" });
  f.advance(1300);
  assert.equal(f.pub.phase, "roundIntro");
  assert.equal(f.pub.mode, "hard");
  assert.equal(f.pub.round!.level, "hard");
  game.dispose();
});

test("слово: підказки відкриваються з часом, вгадав — бали й слово, усі вгадали — далі", () => {
  const { f, game } = setup();
  f.until("roundIntro");
  assert.equal(f.pub.round!.level, "easy", "без голосів — наростання, перший раунд легкий");
  f.until("word");
  const lv = ALIAS_LEVELS.easy;
  assert.equal(f.pub.word!.clues.length, 1);
  assert.match(f.pub.word!.pattern!, /^_( _)*/, "легкий рівень: кількість літер видно одразу");
  f.advance(lv.clueAt[1] + 10);
  assert.equal(f.pub.word!.clues.length, 2);
  const w = currentWord(f.pub);
  game.onAction("p1", { t: "guess", text: "щось не те" });
  assert.equal(f.priv.p1.attempts[0].verdict, "wrong");
  assert.equal(f.priv.p1.guessed, false);
  f.advance(300);
  game.onAction("p1", { t: "guess", text: w.word.toUpperCase() });
  assert.equal(f.priv.p1.guessed, true);
  assert.deepEqual(f.pub.guessed, ["p1"]);
  // Відкрито дві підказки: за кожну ще приховану — надбавка
  const hidden = w.clues.length - 2;
  const won = aliasPoints({ hidden, first: true, streak: 1, golden: false });
  assert.equal(f.scores.p1, won);
  assert.deepEqual(f.pub.misses, [{ id: "p1", text: "щось не те" }], "промах летить на екран");
  // Повторна відгадка нічого не дає
  f.advance(300);
  game.onAction("p1", { t: "guess", text: w.word });
  assert.equal(f.scores.p1, won);
  game.onAction("p0", { t: "guess", text: w.word });
  assert.equal(f.scores.p0, aliasPoints({ hidden, first: false, streak: 1, golden: false }));
  game.onAction("p2", { t: "guess", text: w.word });
  assert.equal(f.pub.phase, "word");
  f.advance(ALIAS_TIMING.allGuessed + 10);
  assert.equal(f.pub.phase, "reveal");
  assert.equal(f.pub.reveal!.word, w.word);
  assert.deepEqual(f.pub.reveal!.guessed, ["p1", "p0", "p2"]);
  f.advance(ALIAS_TIMING.reveal + 10);
  assert.equal(f.pub.phase, "word");
  assert.equal(f.pub.word!.index, 2);
  assert.notEqual(currentWord(f.pub).word, w.word);
  assert.deepEqual(f.priv.p1.attempts, [], "нове слово — нові спроби");
  game.dispose();
});

test("ніхто не вгадав — слово відкривається після часу; перша літера на легкому рівні", () => {
  const { f, game } = setup(["А", "Б"]);
  f.until("word");
  f.advance(ALIAS_LEVELS.easy.firstLetterAt! + 10);
  const w = currentWord(f.pub);
  assert.equal(f.pub.word!.pattern![0], w.word[0].toUpperCase());
  assert.equal(f.pub.word!.clues.length, 3);
  f.until("reveal");
  assert.equal(f.pub.reveal!.guessed.length, 0);
  game.dispose();
});

test("складний рівень: без літер; гравці вгадують — раунд за часом; три раунди і фінал", () => {
  const { f, game } = setup();
  for (const p of ["p0", "p1", "p2"]) game.onAction(p, { t: "vote", mode: "hard" });
  f.until("word");
  assert.equal(f.pub.word!.pattern, null);
  f.advance(ALIAS_LEVELS.hard.clueAt[2] + 10);
  assert.equal(f.pub.word!.pattern, null);
  let rounds = 0;
  const seen = new Set<string>();
  for (let i = 0; i < 5000 && f.pub.phase !== "final"; i++) {
    if (f.pub.phase === "word" && f.pub.guessed.length === 0) {
      const w = currentWord(f.pub);
      assert.equal(w.level, "hard");
      assert.ok(!seen.has(w.word), "слова не повторюються");
      seen.add(w.word);
      // p0 вгадує все, p1 — через раз, p2 — ніколи
      game.onAction("p0", { t: "guess", text: w.word });
      if (seen.size % 2) game.onAction("p1", { t: "guess", text: w.word });
    }
    if (f.pub.phase === "scores" && f.pub.round!.number > rounds) rounds = f.pub.round!.number;
    f.advance(500);
  }
  assert.equal(f.pub.phase, "final");
  assert.equal(rounds, ALIAS_ROUNDS);
  assert.equal(f.pub.words.p0, seen.size);
  assert.equal(f.pub.words.p2, 0);
  assert.ok(seen.size > 15, `за три раунди має бути багато слів (${seen.size})`);
  assert.equal(f.pub.awards.find((a) => a.id === "words")?.playerId, "p0");
  game.dispose();
});

test("слова з адмінки мають перевагу над вбудованими", () => {
  const custom = { id: "db1", data: { level: "easy", word: "Тестоміс", accept: [], clues: ["Перша", "Друга", "Третя"], note: "" } };
  const f = fakeContext<AliasPublic, AliasPrivate>(["А", "Б"], [custom]);
  const game = new AliasGame(f.ctx);
  game.start();
  f.until("word");
  assert.deepEqual(f.pub.word!.clues, ["Перша"]);
  game.onAction("p0", { t: "guess", text: "тестоміс" });
  assert.equal(f.priv.p0.guessed, true);
  game.dispose();
});
