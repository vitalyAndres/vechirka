import { test } from "node:test";
import assert from "node:assert/strict";
import { TEL_MAX_POINTS, TEL_POINTS, sanitizeDrawing, telKindOf, telSteps, type TelPrivate, type TelPublic } from "@vechirka/shared";
import { TEL_TIMING, TelephoneGame, authorsOfChain } from "../src/games/telephone/TelephoneGame.ts";
import { TEL_PHRASES } from "../src/games/telephone/content.ts";
import { fakeContext } from "./fakeContext.ts";

const DOT = [{ c: 0, w: 1, p: [100, 100, 200, 200] }];

function setup(names = ["Оля", "Петро", "Марта", "Ярема"]) {
  const f = fakeContext<TelPublic, TelPrivate>(names);
  const game = new TelephoneGame(f.ctx);
  game.start();
  return { f, game };
}

test("ланцюжок: кожен крок робить інший гравець, фраза → малюнок → опис → малюнок", () => {
  for (let n = 4; n <= 8; n++)
    for (let c = 0; c < n; c++) assert.equal(new Set(authorsOfChain(c, n)).size, n, "без повторів");
  assert.equal(telSteps(3), 4);
  assert.deepEqual([0, 1, 2, 3].map(telKindOf), ["phrase", "drawing", "text", "drawing"]);
  assert.ok(TEL_PHRASES.length >= 60);
  assert.equal(new Set(TEL_PHRASES).size, TEL_PHRASES.length);
});

test("малюнок чиститься: кольори, товщини, межі полотна, ліміт точок", () => {
  const d = sanitizeDrawing([
    { c: 0, w: 0, p: [-5, 2000, 10.4, 20.6] },
    { c: 99, w: 0, p: [1, 1, 2, 2] },
    { c: 1, w: 9, p: [1, 1, 2, 2] },
    { c: 1, w: 1, p: [1] },
    "сміття",
  ]);
  assert.deepEqual(d, [{ c: 0, w: 0, p: [0, 750, 10, 21] }]);
  const huge = sanitizeDrawing(Array.from({ length: 100 }, () => ({ c: 0, w: 0, p: Array(2000).fill(5) })));
  assert.ok(huge.reduce((s, x) => s + x.p.length / 2, 0) <= TEL_MAX_POINTS);
  assert.deepEqual(sanitizeDrawing("ні"), []);
});

test("повна гра: кожен бачить лише попередній крок, показ ланцюжків, лайки, ідеальний телефон", () => {
  const { f, game } = setup();
  f.until("write");
  const ids = f.players.map((p) => p.id);
  // Кожен пише свою фразу
  ids.forEach((id, i) => {
    assert.equal(f.priv[id].task?.kind, "phrase");
    assert.equal(f.priv[id].task?.suggestions.length, 3);
    game.onAction(id, { t: "submit", text: i === 0 ? "Кіт на скейті" : `Фраза ${i}` });
  });
  f.advance(TEL_TIMING.allDone + 10);
  assert.equal(f.pub.phase, "draw");
  // Гравцеві 1 дістається фраза гравця 0
  assert.equal(f.priv[ids[1]].task?.prev?.text, "Кіт на скейті");
  for (const id of ids) game.onAction(id, { t: "submit", drawing: DOT });
  f.advance(TEL_TIMING.allDone + 10);
  assert.equal(f.pub.phase, "describe");
  const prev = f.priv[ids[2]].task?.prev;
  assert.equal(prev?.kind, "drawing");
  assert.equal(prev?.text, undefined, "описувач бачить лише малюнок");
  // Гравець 2 вгадує фразу ланцюжка 0 майже точно
  ids.forEach((id, i) => game.onAction(id, { t: "submit", text: i === 2 ? "кіт на скейті!" : `Щось ${i}` }));
  f.advance(TEL_TIMING.allDone + 10);
  assert.equal(f.pub.phase, "draw");
  // Останній крок: ніхто не здає, але чернетка одного з гравців потрапляє в ланцюжок
  game.onAction(ids[0], { t: "draft", drawing: DOT });
  f.until("reveal");
  const chains = game.allChains();
  assert.equal(chains.length, 4);
  for (const ch of chains) assert.deepEqual(ch.map((e) => e.kind), ["phrase", "drawing", "text", "drawing"]);
  assert.equal(chains.flat().filter((e) => e.kind === "drawing" && !e.auto).length, 5);
  // Показ першого ланцюжка: по одному запису
  assert.equal(f.pub.reveal?.entries.length, 1);
  assert.equal(f.pub.reveal?.entries[0].text, "Кіт на скейті");
  // Лайк: не свій, один раз
  const before = f.scores[ids[0]] ?? 0;
  game.onAction(ids[0], { t: "like" });
  game.onAction(ids[1], { t: "like" });
  game.onAction(ids[1], { t: "like" });
  assert.equal(f.pub.reveal?.likes[0], 1);
  assert.equal((f.scores[ids[0]] ?? 0) - before, TEL_POINTS.like);
  // До кінця ланцюжка — «ідеальний телефон»
  for (let i = 0; i < 60 && !f.pub.reveal?.complete; i++) f.advance(1000);
  assert.equal(f.pub.reveal?.perfect, true);
  assert.ok((f.scores[ids[3]] ?? 0) >= TEL_POINTS.perfect);
  f.until("final");
  assert.ok(f.pub.awards.some((a) => a.id === "perfect"));
  assert.ok(f.pub.awards.some((a) => a.id === "hit"));
});

test("утрьох — чотири кроки; хто не встиг — підставляємо фразу з підказок", () => {
  const { f, game } = setup(["Оля", "Петро", "Марта"]);
  f.until("reveal");
  const chains = game.allChains();
  assert.equal(chains[0].length, 4);
  assert.ok(chains.every((ch) => ch[0].auto && ch[0].text));
  assert.ok(chains.every((ch) => ch[2].auto && ch[2].text));
  f.until("final");
  assert.ok(f.pub.awards.some((a) => a.id === "slow"));
});
