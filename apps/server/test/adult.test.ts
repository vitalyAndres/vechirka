import { test } from "node:test";
import assert from "node:assert/strict";
import type { EmojiPrivate, EmojiPublic, ManualPrivate, ManualPublic } from "@vechirka/shared";
import { withAdult } from "../src/games/util.ts";
import { ManualGame } from "../src/games/manual/ManualGame.ts";
import { EmojiGame } from "../src/games/emoji/EmojiGame.ts";
import { EMOJI_TITLES, EMOJI_TITLES_ADULT } from "../src/games/emoji/content.ts";
import { MANUAL_TOPICS, MANUAL_TOPICS_ADULT, MANUAL_WORDS, MANUAL_WORDS_ADULT } from "../src/games/manual/content.ts";
import { fakeContext } from "./fakeContext.ts";

test("18+: без режиму — лише звичайне, з режимом — дорослого близько двох третин", () => {
  const regular = Array.from({ length: 20 }, (_, i) => `r${i}`);
  const grown = ["a", "b", "c"];
  const r = () => 0.5;
  assert.deepEqual(withAdult(regular, grown, false, r), regular);
  assert.deepEqual(withAdult(regular, grown, undefined, r), regular);
  const mixed = withAdult(regular, grown, true, r);
  assert.equal(mixed.length, 5);
  assert.deepEqual(mixed.slice(0, 3), grown);
  assert.deepEqual(withAdult(regular, [], true, r), regular);
});

test("18+: ідентифікатори вбудованого дорослого контенту унікальні й не перетинаються зі звичайним", () => {
  const emoji = [...EMOJI_TITLES, ...EMOJI_TITLES_ADULT].map((t) => t.id);
  assert.equal(new Set(emoji).size, emoji.length);
  const topics = [...MANUAL_TOPICS, ...MANUAL_TOPICS_ADULT].map((t) => t.id);
  assert.equal(new Set(topics).size, topics.length);
  const words = [...MANUAL_WORDS, ...MANUAL_WORDS_ADULT];
  assert.equal(new Set(words).size, words.length);
});

test("18+: «Абсурдна інструкція» бере дорослі теми лише в режимі 18+", () => {
  const adultIds = new Set(MANUAL_TOPICS_ADULT.map((t) => t.id));
  const seen = (adult: boolean) => {
    const found = new Set<string>();
    for (let i = 0; i < 12; i++) {
      const t = fakeContext<ManualPublic, ManualPrivate>(["А", "Б", "В"]);
      t.ctx.adult = adult;
      for (let k = 0; k < i; k++) t.ctx.random();
      new ManualGame(t.ctx).start();
      t.until("write");
      found.add(t.pub.topic!.id);
    }
    return [...found].filter((id) => adultIds.has(id)).length;
  };
  assert.equal(seen(false), 0);
  assert.ok(seen(true) > 0);
});

test("18+: «Емодзі-кіно» без режиму не показує дорослих назв", () => {
  const adultIds = new Set(EMOJI_TITLES_ADULT.map((t) => t.id));
  for (const adult of [false, true]) {
    const t = fakeContext<EmojiPublic, EmojiPrivate>(["А", "Б", "В"]);
    t.ctx.adult = adult;
    const game = new EmojiGame(t.ctx);
    game.start();
    const titles = new Set<string>();
    for (let i = 0; i < 40; i++) titles.add((game as unknown as { takeTitle(): { id: string } }).takeTitle().id);
    const grown = [...titles].filter((id) => adultIds.has(id)).length;
    if (adult) assert.ok(grown >= titles.size / 2 - 1, `дорослих ${grown} з ${titles.size}`);
    else assert.equal(grown, 0);
  }
});
