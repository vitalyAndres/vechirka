import { test } from "node:test";
import assert from "node:assert/strict";
import { MANUAL_BEST_BONUS, MANUAL_VOTE_POINTS, MANUAL_WORD_BONUS, type ManualPrivate, type ManualPublic } from "@vechirka/shared";
import { ManualGame, usesWord } from "../src/games/manual/ManualGame.ts";
import { MANUAL_TOPICS, MANUAL_WORDS } from "../src/games/manual/content.ts";
import { fakeContext } from "./fakeContext.ts";

function setup(names = ["Оля", "Петро", "Іван"]) {
  const t = fakeContext<ManualPublic, ManualPrivate>(names);
  const game = new ManualGame(t.ctx);
  game.start();
  return Object.assign(t, { game });
}

test("секретне слово зараховується в різних відмінках", () => {
  assert.ok(usesWord("Візьміть бегемота за хвіст", "бегемот"));
  assert.ok(usesWord("Помішайте шкарпеткою", "шкарпетка"));
  assert.ok(usesWord("Додайте майонезу!", "майонез"));
  assert.ok(!usesWord("Додайте солі", "майонез"));
  assert.equal(new Set(MANUAL_TOPICS.map((t) => t.id)).size, MANUAL_TOPICS.length);
  assert.equal(new Set(MANUAL_WORDS).size, MANUAL_WORDS.length);
});

test("раунд: кожен пише свої кроки наосліп, не встиг — дописує гра, голосують не за себе", () => {
  const t = setup();
  t.until("write");
  // 3 гравці — по два кроки, разом 6
  assert.equal(t.pub.stepCount, 6);
  for (const p of t.players) assert.equal(t.priv[p.id].slots.length, 2);
  const s0 = t.priv.p0.slots[0];
  assert.ok(s0.word && s0.label);
  // Чужий крок писати не можна
  const foreign = t.priv.p1.slots[0].index;
  t.game.onAction("p0", { type: "step", index: foreign, text: "злом" });
  assert.equal(t.priv.p1.slots[0].text, null);
  // p0 пише обидва (одне — із секретним словом), p1 — один, p2 — нічого
  for (const s of t.priv.p0.slots) t.game.onAction("p0", { type: "step", index: s.index, text: `Візьміть ${s.word} і крок ${s.index}` });
  t.game.onAction("p1", { type: "step", index: t.priv.p1.slots[0].index, text: "Станцюйте з каструлею" });
  t.until("read");
  assert.equal(t.pub.steps.length, 6);
  assert.ok(t.pub.steps.every((s) => s.text && s.author === null), "під час читання авторів не видно");
  assert.equal(t.pub.stepAt.length, 6);
  t.until("vote");
  // p2 не голосує за свої (дописані грою) — їх і не можна обрати
  const p0step = t.priv.p0.mine[0];
  t.game.onAction("p0", { type: "vote", index: p0step });
  assert.deepEqual(t.priv.p0.myVotes, [], "за себе не можна");
  const p2auto = t.priv.p2.mine[0];
  t.game.onAction("p1", { type: "vote", index: p2auto });
  assert.deepEqual(t.priv.p1.myVotes, [], "за кроки гри не голосуємо");
  t.game.onAction("p1", { type: "vote", index: p0step });
  t.game.onAction("p2", { type: "vote", index: p0step });
  t.game.onAction("p0", { type: "vote", index: t.priv.p1.mine[0] });
  t.until("result");
  const r = t.pub.results.find((x) => x.index === p0step)!;
  assert.equal(r.author, "p0");
  assert.ok(r.best && r.used);
  assert.equal(r.points, 2 * MANUAL_VOTE_POINTS + MANUAL_BEST_BONUS + MANUAL_WORD_BONUS);
  assert.ok(t.pub.results.filter((x) => x.author === null).every((x) => x.points === 0));
  t.until("scores");
  assert.ok(t.scores.p0 >= r.points);
});

test("гра: три раунди з різними темами, останній — ×2, фінал з нагородами", () => {
  const t = setup(["А", "Б", "В", "Г", "Ґ"]);
  const topics = new Set<string>();
  for (let round = 1; round <= 3; round++) {
    t.until("write");
    assert.equal(t.pub.multiplier, round === 3 ? 2 : 1);
    assert.equal(t.pub.stepCount, 5, "5 гравців — по одному кроку");
    topics.add(t.pub.topic!.id);
    for (const p of t.players) for (const s of t.priv[p.id].slots) t.game.onAction(p.id, { type: "step", index: s.index, text: `${s.word}!` });
    t.until("vote");
    assert.equal(t.pub.votesEach, 2);
    for (const p of t.players) {
      const target = (t.priv[p.id].mine[0] + 1) % 5;
      t.game.onAction(p.id, { type: "vote", index: target });
      t.game.onAction(p.id, { type: "vote", index: (target + 1) % 5 === t.priv[p.id].mine[0] ? (target + 2) % 5 : (target + 1) % 5 });
    }
    t.until("result");
  }
  t.until("final");
  assert.equal(topics.size, 3);
  assert.ok(t.pub.awards.some((a) => a.id === "words"));
});
