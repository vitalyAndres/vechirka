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

type T = ReturnType<typeof setup>;
/** Усі здають свій ребус */
const composeAll = (t: T, emojis = ["🚢", "🧊"]) => {
  const titles: Record<string, string> = {};
  for (const p of t.players) {
    titles[p.id] = t.priv[p.id].title!;
    t.game.onAction(p.id, { type: "compose", emojis, done: true });
  }
  return titles;
};

test("усі складають ребуси разом; далі відгадують по черзі на швидкість, автор отримує за кожного", () => {
  const t = setup();
  t.until("compose");
  assert.equal(t.pub.author, null);
  assert.equal(new Set(t.players.map((p) => t.priv[p.id].title)).size, 3, "назви в усіх різні");
  // Лише емодзі з палітри, не більше 6
  t.game.onAction("p0", { type: "compose", emojis: ["🚢", "🧊", "hack", "💔", "🌊", "🎻", "🥶", "😭"] });
  assert.deepEqual(t.priv.p0.draft, ["🚢", "🧊", "💔", "🌊", "🎻", "🥶"]);
  assert.ok(t.priv.p0.draft.every((e) => EMOJI_ALL.has(e)));
  assert.equal(t.priv.p0.ready, false);
  const titles = composeAll(t);
  t.advance(EMOJI_TIMING.allDoneGrace + 10);
  assert.equal(t.pub.phase, "guess", "усі здали — не чекаємо");
  const author = t.pub.author!;
  const [g1, g2] = t.players.filter((p) => p.id !== author).map((p) => p.id);
  assert.equal(t.priv[g1].title, null, "інші назви не бачать");
  assert.deepEqual(t.pub.emojis, ["🚢", "🧊"]);
  assert.ok(/^[_ \-,.!'’—]+$/.test(t.pub.mask), t.pub.mask);
  const answer = titles[author];
  t.game.onAction(g1, { type: "guess", text: "якась маячня" });
  assert.equal(t.pub.misses.length, 1);
  t.game.onAction(g1, { type: "guess", text: answer.toLowerCase() });
  assert.equal(t.pub.solvers.length, 1);
  assert.equal(t.pub.solvers[0].points, EMOJI_GUESS_MAX_POINTS + EMOJI_FIRST_BONUS);
  // Автор рятує ребус однією підказкою — і лише однією
  t.game.onAction(g2, { type: "boost", emoji: "🌊" });
  assert.equal(t.pub.emojis.length, 2, "підкидає тільки автор");
  t.game.onAction(author, { type: "boost", emoji: "🌊" });
  t.game.onAction(author, { type: "boost", emoji: "💔" });
  assert.deepEqual(t.pub.emojis, ["🚢", "🧊", "🌊"]);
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
  const first = t.priv.p0.title;
  t.game.onAction("p0", { type: "skip" });
  const second = t.priv.p0.title;
  assert.notEqual(first, second);
  t.game.onAction("p0", { type: "skip" });
  assert.equal(t.priv.p0.title, second, "друга заміна не працює");
  // Двоє нічого не склали — їхні ребуси пропускаємо
  t.game.onAction("p0", { type: "compose", emojis: ["🦁", "👑"], done: true });
  let empty = 0;
  for (let i = 0; i < 2000 && t.pub.phase !== "guess"; i++) {
    const was = t.pub.turn;
    t.advance(100);
    if (t.pub.phase === "reveal" && t.pub.turn !== was) empty++;
  }
  assert.ok(empty <= 2);
  assert.equal(t.pub.author, "p0");
  const m0 = t.pub.mask;
  t.advance(EMOJI_TIMING.guess * 0.45);
  assert.notEqual(t.pub.mask, m0, "з'явилися перші літери");
  assert.ok(t.pub.mask.replace(/[_ ]/g, "").length > 0);
});

test("гра: 3 гравці — два кола, кожен автор двічі, потім фінал з нагородами", () => {
  const t = setup();
  const authors: string[] = [];
  for (let lap = 1; lap <= 2; lap++) {
    t.until("compose");
    assert.equal(t.pub.lap, lap);
    const titles = composeAll(t, ["🔥"]);
    for (let k = 0; k < 3; k++) {
      t.until("guess");
      const a = t.pub.author!;
      assert.equal(t.pub.totalTurns, 6);
      authors.push(a);
      for (const p of t.players) if (p.id !== a) t.game.onAction(p.id, { type: "guess", text: titles[a] });
      t.until("reveal");
    }
  }
  t.until("final");
  for (const p of t.players) assert.equal(authors.filter((a) => a === p.id).length, 2);
  assert.ok(t.pub.awards.some((a) => a.id === "sniper"));
  assert.ok(t.pub.awards.some((a) => a.id === "artist"));
});
