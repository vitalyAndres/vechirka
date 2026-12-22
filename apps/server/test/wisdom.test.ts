process.env.WISDOM_MOODS ??= "none";
import { test } from "node:test";
import assert from "node:assert/strict";
import { WISDOM_POINTS, trimSayingStart, wisdomSpec, type WisdomPrivate, type WisdomPublic } from "@vechirka/shared";
import { WisdomGame, WISDOM_ROUNDS, WISDOM_SCORES_AFTER, WISDOM_TIMING, tallyWisdom } from "../src/games/wisdom/WisdomGame.ts";
import { WISDOM_SAYINGS } from "../src/games/wisdom/content.ts";
import { fakeContext } from "./fakeContext.ts";

function setup(names = ["Оля", "Петро", "Марта"]) {
  const f = fakeContext<WisdomPublic, WisdomPrivate>(names);
  const game = new WisdomGame(f.ctx);
  game.start();
  return { f, game };
}

test("вбудовані приказки проходять перевірку адмінки й не повторюються", () => {
  for (const s of WISDOM_SAYINGS) {
    const r = wisdomSpec.validate(s as never);
    assert.ok(r.ok, `${s.start}: ${r.ok ? "" : r.error}`);
  }
  assert.ok(WISDOM_SAYINGS.length >= 60);
  assert.equal(new Set(WISDOM_SAYINGS.map((s) => s.start)).size, WISDOM_SAYINGS.length);
  assert.equal(trimSayingStart("Не плюй у криницю — "), "Не плюй у криницю");
  assert.equal(trimSayingStart("Краще синиця в руці, ніж..."), "Краще синиця в руці, ніж");
  assert.equal(trimSayingStart("Як аукнеться,"), "Як аукнеться");
  const v = wisdomSpec.validate({ start: "Тихіше їдеш…", ending: "— далі будеш" });
  assert.ok(v.ok && v.data.start === "Тихіше їдеш" && v.data.ending === "далі будеш");
  assert.equal(wisdomSpec.validate({ start: "Тихіше їдеш", ending: "" }).ok, false);
});

test("підрахунок: голоси, бонус найсмішнішому, одностайність, множник", () => {
  const answers = new Map([
    ["a", { key: "A", text: "раз" }],
    ["b", { key: "B", text: "два" }],
    ["c", { key: "C", text: "три" }],
  ]);
  const r = tallyWisdom(answers, new Map([["a", "B"], ["c", "B"], ["b", "A"]]), 1);
  const pts = Object.fromEntries(r.cards.map((c) => [c.author, c.points]));
  assert.deepEqual(r.best, ["b"]);
  assert.equal(r.unanimous, true, "усі, хто міг (a і c), голосували за B");
  assert.equal(pts.b, 2 * WISDOM_POINTS.vote + WISDOM_POINTS.best + WISDOM_POINTS.unanimous);
  assert.equal(pts.a, WISDOM_POINTS.vote);
  assert.equal(pts.c, 0);
  assert.equal(r.cards[r.cards.length - 1].author, "b", "найкраща — остання (для драматичного розкриття)");
  // Нічия й подвоєння
  const tie = tallyWisdom(answers, new Map([["a", "B"], ["b", "C"]]), 2);
  assert.deepEqual(tie.best.sort(), ["b", "c"]);
  assert.equal(tie.unanimous, false);
  assert.ok(tie.cards.every((c) => c.author === "a" || c.points === 2 * (WISDOM_POINTS.vote + WISDOM_POINTS.best)));
  // Без голосів — без переможця
  assert.deepEqual(tallyWisdom(answers, new Map(), 1).best, []);
});

test("повна гра: письмо, анонімні картки, голосування не за себе, рахунок, фінал ×2", () => {
  const { f, game } = setup();
  assert.equal(f.pub.phase, "intro");
  let scoresScreens = 0;
  const starts = new Set<string>();
  for (let round = 1; round <= WISDOM_ROUNDS; round++) {
    f.until("write");
    assert.equal(f.pub.round!.number, round);
    assert.ok(f.pub.start && !starts.has(f.pub.start), "приказки не повторюються");
    starts.add(f.pub.start!);
    game.onAction("p0", { t: "answer", text: "  а   пиво — завжди  " });
    assert.equal(f.priv.p0.myAnswer, "а пиво — завжди");
    game.onAction("p0", { t: "answer", text: "а кава — завжди" });
    game.onAction("p1", { t: "answer", text: "x".repeat(200) });
    assert.equal(f.priv.p1.myAnswer!.length, 70);
    game.onAction("p2", { t: "answer", text: "   " });
    assert.deepEqual(f.pub.done.sort(), ["p0", "p1"]);
    game.onAction("p2", { t: "answer", text: "і жаба погодилась" });
    f.advance(WISDOM_TIMING.allDone + 10);
    assert.equal(f.pub.phase, "vote", "усі написали — одразу голосування");
    const cards = f.pub.cards!;
    assert.equal(cards.length, 3);
    assert.ok(!JSON.stringify(cards).includes("p0"), "картки анонімні");
    const keyOf = (id: string) => f.priv[id].myKey!;
    game.onAction("p0", { t: "vote", key: keyOf("p0") });
    assert.equal(f.priv.p0.myVote, null, "за себе не можна");
    game.onAction("p0", { t: "vote", key: keyOf("p1") });
    game.onAction("p0", { t: "vote", key: keyOf("p2") });
    assert.equal(f.priv.p0.myVote, keyOf("p2"), "голос можна змінити");
    game.onAction("p1", { t: "vote", key: keyOf("p2") });
    game.onAction("p2", { t: "vote", key: keyOf("p0") });
    f.advance(WISDOM_TIMING.allDone + 10);
    assert.equal(f.pub.phase, "reveal");
    assert.deepEqual(f.pub.reveal!.best, ["p2"]);
    assert.equal(f.pub.reveal!.unanimous, true);
    f.advance(f.pub.timer!.duration + 10);
    if (f.pub.phase === "scores") {
      assert.ok(WISDOM_SCORES_AFTER.includes(round));
      scoresScreens++;
    }
  }
  assert.equal(f.pub.phase, "final");
  assert.equal(scoresScreens, WISDOM_SCORES_AFTER.length);
  const perRound = 2 * WISDOM_POINTS.vote + WISDOM_POINTS.best + WISDOM_POINTS.unanimous;
  assert.equal(f.scores.p2, perRound * (WISDOM_ROUNDS - 1) + perRound * 2, "фінальний раунд ×2");
  assert.equal(f.scores.p0, WISDOM_POINTS.vote * (WISDOM_ROUNDS + 1));
  assert.ok(f.pub.awards.some((a) => a.id === "votes" && a.playerId === "p2"));
  assert.ok(f.pub.awards.some((a) => a.id === "top" && a.text.includes("жаба")));
  game.dispose();
});

test("хто не написав — може голосувати; одна відповідь — голосування пропускається", () => {
  const { f, game } = setup();
  f.until("write");
  game.onAction("p0", { t: "answer", text: "одна-єдина" });
  f.until("reveal");
  assert.equal(f.pub.reveal!.cards.length, 1);
  assert.deepEqual(f.pub.reveal!.best, []);
  f.until("write");
  game.onAction("p0", { t: "answer", text: "раз" });
  game.onAction("p1", { t: "answer", text: "два" });
  f.until("vote");
  // Марта не писала, але голосує; Оля й Петро — один за одного
  game.onAction("p2", { t: "vote", key: f.priv.p0.myKey });
  game.onAction("p0", { t: "vote", key: f.priv.p1.myKey });
  assert.equal(f.pub.phase, "vote");
  game.onAction("p1", { t: "vote", key: f.priv.p0.myKey });
  f.advance(WISDOM_TIMING.allDone + 10);
  assert.equal(f.pub.phase, "reveal");
  assert.deepEqual(f.pub.reveal!.best, ["p0"]);
  game.dispose();
});

test("відключені гравці не затримують гру", () => {
  const { f, game } = setup();
  f.until("write");
  f.players[2].connected = false;
  game.onAction("p0", { t: "answer", text: "раз" });
  game.onAction("p1", { t: "answer", text: "два" });
  f.advance(WISDOM_TIMING.allDone + 10);
  assert.equal(f.pub.phase, "vote");
  game.dispose();
});
