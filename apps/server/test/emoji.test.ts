import { test } from "node:test";
import assert from "node:assert/strict";
import { EMOJI_ALL, EMOJI_AUTHOR_POINTS, EMOJI_FIRST_BONUS, EMOJI_GUESS_MAX_POINTS, type EmojiPrivate, type EmojiPublic } from "@vechirka/shared";
import { EmojiGame, EMOJI_TIMING, maskTitle } from "../src/games/emoji/EmojiGame.ts";
import { EMOJI_TITLES } from "../src/games/emoji/content.ts";
import { closeEnough } from "../src/games/util.ts";
import { fakeContext } from "./fakeContext.ts";

function setup(names = ["Оля", "Петро", "Іван"]) {
  const t = fakeContext<EmojiPublic, EmojiPrivate>(names);
  const game = new EmojiGame(t.ctx);
  game.start();
  return Object.assign(t, { game });
}

test("назви унікальні; вгадування прощає описки й регістр, але не зовсім інше", () => {
  assert.equal(new Set(EMOJI_TITLES.map((t) => t.id)).size, EMOJI_TITLES.length);
  assert.ok(closeEnough("титанік", "Титанік"));
  assert.ok(closeEnough("Тітанік", "Титанік"));
  assert.ok(closeEnough("король лев!", "Король Лев"));
  assert.ok(closeEnough("куй залізо поки гарячее", "Куй залізо, поки гаряче"));
  assert.ok(!closeEnough("Шрек", "Шерлок"));
  assert.ok(!closeEnough("Титан", "Титанік"));
});

test("маска: спершу лише довжина, потім перші літери, потім більше", () => {
  assert.equal(maskTitle("Король Лев", 0), "______ ___");
  assert.equal(maskTitle("Король Лев", 1), "К_____ Л__");
  assert.equal(maskTitle("Король Лев", 2), "К__о__ Л__");
  assert.equal(maskTitle("Кінг-Конг", 1), "К___-К___");
});

test("хід: автор складає з палітри, решта вгадує на швидкість, автор отримує за кожного", () => {
  const t = setup();
  t.until("compose");
  const author = t.pub.author!;
  const [g1, g2] = t.players.filter((p) => p.id !== author).map((p) => p.id);
  assert.ok(t.priv[author].title);
  assert.equal(t.priv[g1].title, null, "інші назви не бачать");
  // Лише емодзі з палітри, не більше 6
  t.game.onAction(author, { type: "compose", emojis: ["🚢", "🧊", "hack", "💔", "🌊", "🎻", "🥶", "😭"] });
  assert.deepEqual(t.priv[author].draft, ["🚢", "🧊", "💔", "🌊", "🎻", "🥶"]);
  assert.ok(t.priv[author].draft.every((e) => EMOJI_ALL.has(e)));
  t.game.onAction(author, { type: "compose", emojis: ["🚢", "🧊"], done: true });
  t.until("guess");
  assert.deepEqual(t.pub.emojis, ["🚢", "🧊"]);
  assert.ok(/^[_ \-,.!'’—]+$/.test(t.pub.mask), t.pub.mask);
  const answer = t.priv[author].title!;
  t.game.onAction(g1, { type: "guess", text: "якась маячня" });
  assert.equal(t.pub.misses.length, 1);
  t.game.onAction(g1, { type: "guess", text: answer.toLowerCase() });
  assert.equal(t.pub.solvers.length, 1);
  assert.equal(t.pub.solvers[0].points, EMOJI_GUESS_MAX_POINTS + EMOJI_FIRST_BONUS);
  t.advance(EMOJI_TIMING.guess / 2);
  t.game.onAction(author, { type: "guess", text: answer });
  assert.equal(t.pub.solvers.length, 1, "автор не вгадує");
  t.game.onAction(g2, { type: "guess", text: answer });
  assert.ok(t.pub.solvers[1].points < EMOJI_GUESS_MAX_POINTS && !t.pub.solvers[1].first);
  t.advance(EMOJI_TIMING.allDoneGrace + 10);
  assert.equal(t.pub.phase, "reveal", "усі вгадали — не чекаємо");
  assert.equal(t.pub.answer, answer);
  assert.equal(t.pub.authorPoints, 2 * EMOJI_AUTHOR_POINTS);
  assert.equal(t.scores[author], 2 * EMOJI_AUTHOR_POINTS);
  assert.equal(t.scores[g1], EMOJI_GUESS_MAX_POINTS + EMOJI_FIRST_BONUS);
});

test("підказки відкриваються з часом; заміна назви — одна; без ребуса хід пропускається", () => {
  const t = setup();
  t.until("compose");
  const author = t.pub.author!;
  const first = t.priv[author].title;
  t.game.onAction(author, { type: "skip" });
  const second = t.priv[author].title;
  assert.notEqual(first, second);
  t.game.onAction(author, { type: "skip" });
  assert.equal(t.priv[author].title, second, "друга заміна не працює");
  // Нічого не склав — одразу розкриття, наступний автор
  t.until("reveal");
  assert.deepEqual(t.pub.emojis, []);
  t.until("compose");
  assert.equal(t.pub.turn, 2);
  const a2 = t.pub.author!;
  t.game.onAction(a2, { type: "compose", emojis: ["🦁", "👑"], done: true });
  t.until("guess");
  const m0 = t.pub.mask;
  t.advance(EMOJI_TIMING.guess * 0.45);
  assert.notEqual(t.pub.mask, m0, "з'явилися перші літери");
  assert.ok(t.pub.mask.replace(/[_ ]/g, "").length > 0);
});

test("гра: 3 гравці — кожен автор двічі, потім фінал з нагородами", () => {
  const t = setup();
  const authors: string[] = [];
  for (let turn = 1; turn <= 6; turn++) {
    t.until("compose");
    assert.equal(t.pub.turn, turn);
    const a = t.pub.author!;
    authors.push(a);
    t.game.onAction(a, { type: "compose", emojis: ["🔥"], done: true });
    t.until("guess");
    const ans = t.priv[a].title!;
    for (const p of t.players) if (p.id !== a) t.game.onAction(p.id, { type: "guess", text: ans });
  }
  t.until("final");
  for (const p of t.players) assert.equal(authors.filter((a) => a === p.id).length, 2);
  assert.ok(t.pub.awards.some((a) => a.id === "sniper"));
  assert.ok(t.pub.awards.some((a) => a.id === "artist"));
});
