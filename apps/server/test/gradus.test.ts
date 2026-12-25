import { test } from "node:test";
import assert from "node:assert/strict";
import { GM_BANDS, GM_CHIPS, GM_TEXT_MAX, gmBase, gmColor, gmHasNumber, gmLabel, gmSnap, gmSure, type GmPrivate, type GmPublic, type TelDrawing } from "@vechirka/shared";
import { GradusGame, gradusGame, GM_TIMING } from "../src/games/gradus/GradusGame.ts";
import { GM_BOT_TEXT, GM_DRAW, GM_DRAW_ADULT, GM_MIX, GM_MIX_ADULT, GM_TEXT, GM_TEXT_ADULT } from "../src/games/gradus/content.ts";
import { fakeContext } from "./fakeContext.ts";

const INK: TelDrawing = [{ c: 0, w: 1, p: [10, 10, 300, 300] }];
const NAMES = ["Оля", "Петро", "Марта", "Іван", "Іра", "Богдан", "Софія", "Макс"];

function setup(n = 4, mode = "main", over: object = {}) {
  const f = fakeContext<GmPublic, GmPrivate>(NAMES.slice(0, n));
  Object.assign(f.ctx, { mode, ...over });
  const g = new GradusGame(f.ctx);
  g.start();
  return { f, g, ids: f.players.map((p) => p.id) };
}
type Kit = ReturnType<typeof setup>;

/** Усі здають роботи; повертає таємні градуси */
function makeAll({ f, g, ids }: Kit, who = ids) {
  f.until("make");
  const targets = Object.fromEntries(ids.map((id) => [id, f.priv[id].task!.target]));
  for (const id of who) g.onAction(id, f.pub.info!.medium === "draw" ? { type: "submit", drawing: INK } : { type: "submit", text: "Щось дивне" });
  return targets;
}

test("бали: сходинки влучності й ставка на чуйку", () => {
  assert.deepEqual([0, 5, -5, 10, 20, -30, 40].map(gmBase), [1000, 1000, 1000, 600, 300, 100, 0]);
  assert.deepEqual([0, 5, 10, 20, 25, -60].map(gmSure), [1000, 1000, 0, 0, -500, -500]);
  assert.deepEqual([gmSnap(3, "ten"), gmSnap(74, "ten"), gmSnap(74, "pct"), gmSnap(-9, "pct"), gmSnap(400, "pct")], [10, 70, 75, 0, 100]);
  assert.deepEqual([gmLabel(70, "ten"), gmLabel(70, "pct")], ["7", "70%"]);
  assert.deepEqual([gmColor(0), gmColor(10), gmColor(11), gmColor(100)], [GM_BANDS[0], GM_BANDS[0], GM_BANDS[1], GM_BANDS[9]]);
  assert.ok(gmHasNumber("на 80") && gmHasNumber("сто відсотків") && !gmHasNumber("Жах на вулиці Садовій"));
});

test("градус знає лише автор, доки не вилилась рідина; у раунді всі градуси різні", () => {
  const kit = setup(8);
  const { f, g, ids } = kit;
  const targets = makeAll(kit);
  assert.equal(new Set(Object.values(targets)).size, 8);
  assert.equal(new Set(ids.map((id) => f.priv[id].task?.id)).size, 8, "завдання теж різні");
  f.until("guess");
  const a = f.pub.work!.author;
  assert.equal(f.pub.target, null);
  assert.ok(!JSON.stringify(f.pub).includes('"target":' + targets[a]));
  assert.equal(f.priv[a].task!.target, targets[a]);
  for (const id of ids.filter((x) => x !== a)) assert.ok(f.priv[id].task === null && f.priv[id].lean === null && f.priv[id].hunch === undefined);
  // Автор бачить, хто куди схиляється, але сам не вгадує
  const b = ids.find((x) => x !== a)!;
  g.onAction(b, { type: "lean", at: 44 });
  assert.deepEqual(f.priv[a].lean, [{ id: b, at: 40, locked: false }]);
  g.onAction(a, { type: "guess", at: targets[a], sure: true });
  assert.equal(f.pub.done.length, 0);
  f.until("pour");
  assert.equal(f.pub.target, targets[a]);
  assert.deepEqual(f.pub.guesses.map((x) => x.id), [b], "хто рухав повзунок, той і вгадував");
});

test("влучання зі ставкою, промах зі ставкою, середнє авторові; бали аж після рідини", () => {
  const kit = setup(4);
  const { f, g, ids } = kit;
  const targets = makeAll(kit);
  f.until("guess");
  const a = f.pub.work!.author;
  const t = targets[a];
  const [x, y, z] = ids.filter((id) => id !== a);
  const far = t > 50 ? t - 30 : t + 30;
  const near = t > 50 ? t - 10 : t + 10;
  g.onAction(x, { type: "guess", at: t, sure: true });
  g.onAction(y, { type: "guess", at: far, sure: true });
  g.onAction(y, { type: "guess", at: t, sure: false });
  g.onAction(z, { type: "guess", at: near, sure: false });
  f.until("pour");
  assert.deepEqual(f.scores, {}, "рахунок не видає відповіді");
  f.until("result");
  assert.equal(f.scores[x], 2000);
  assert.equal(f.scores[y], -500, "зафіксоване вже не змінити");
  assert.equal(f.scores[z], 600);
  assert.equal(f.scores[a], 570, "авторові рахуємо влучність залу без ставок");
  assert.deepEqual([x, y, z].map((id) => f.priv[id].chips), [GM_CHIPS - 1, GM_CHIPS - 1, GM_CHIPS]);
  assert.deepEqual(g.laughable()?.authors, [a]);
});

test("ставок на чуйку рівно три, фінал множить усе на два", () => {
  const kit = setup(3);
  const { f, g, ids } = kit;
  let bets = 0;
  let finalSeen = false;
  let targets: Record<string, number> = {};
  for (let i = 0; i < 4000 && f.pub.phase !== "final"; i++) {
    if (f.pub.phase === "make" && !f.pub.done.length) targets = makeAll(kit);
    if (f.pub.phase === "guess" && !f.pub.done.length) {
      const a = f.pub.work!.author;
      const before = { ...f.scores };
      for (const id of ids.filter((x) => x !== a)) g.onAction(id, { type: "guess", at: targets[a], sure: f.pub.round !== 2 || id !== "p0" });
      f.until("result");
      bets += f.pub.guesses.filter((x) => x.sure).length;
      for (const q of f.pub.guesses) assert.equal(f.scores[q.id] - (before[q.id] ?? 0), (q.sure ? 2000 : 1000) * f.pub.info!.mult);
      finalSeen ||= f.pub.info!.mult === 2 && !!f.pub.work!.task.other;
    }
    f.advance(500);
  }
  assert.equal(bets, 3 * GM_CHIPS, "понад три ставки гра не приймає");
  assert.ok(finalSeen);
  assert.ok(f.pub.awards.some((x) => x.id === "eye") && f.pub.awards.some((x) => x.id === "sure"));
});

test("текст: цифри й порожнє не приймаємо, чернетка рятує, порожній аркуш не показуємо", () => {
  const kit = setup(4, "words");
  const { f, g } = kit;
  f.until("make");
  g.onAction("p0", { type: "submit", text: "жах на 80%" });
  assert.match(f.priv.p0.error!, /Без цифр/);
  g.onAction("p0", { type: "submit", text: "  " });
  assert.ok(f.priv.p0.error);
  g.onAction("p0", { type: "submit", text: "а".repeat(300) });
  assert.ok(f.priv.p0.submitted && !f.priv.p0.error);
  g.onAction("p1", { type: "draft", text: "Не встигаю, але" });
  g.onAction("p2", { type: "draft", text: "рівно 40" });
  f.until("guess");
  assert.equal(f.pub.work!.total, 2);
  const texts = [f.pub.work!.text!];
  f.until("result");
  f.until("guess");
  texts.push(f.pub.work!.text!);
  assert.ok(texts.includes("Не встигаю, але") && texts.some((t) => t.length === GM_TEXT_MAX));
  f.until("scores");
  assert.deepEqual(f.pub.missing, ["p2", "p3"]);
});

test("малюнок: порожній не здати; заміна завдання одна, градус лишається", () => {
  const { f, g } = setup(3, "art");
  f.until("make");
  g.onAction("p0", { type: "submit", drawing: [] });
  assert.match(f.priv.p0.error!, /порожній/);
  const { id, target } = f.priv.p0.task!;
  g.onAction("p0", { type: "swap" });
  const next = f.priv.p0.task!;
  assert.ok(next.id !== id && next.target === target && !f.priv.p0.canSwap && !f.priv.p0.error);
  g.onAction("p0", { type: "swap" });
  assert.equal(f.priv.p0.task!.id, next.id);
});

test("ніхто нічого не робить — гра доходить до фіналу; хто зник, того не чекаємо", () => {
  for (const mode of ["main", "quick", "art", "words"]) {
    const { f } = setup(3, mode);
    f.until("final");
    assert.deepEqual(f.scores, {});
  }
  const kit = setup(4);
  kit.f.until("make");
  kit.f.players[3].connected = false;
  kit.g.onConnectionChange();
  makeAll(kit, ["p0", "p1", "p2"]);
  kit.f.advance(GM_TIMING.allDone + 10);
  assert.equal(kit.f.pub.phase, "guess");
});

test("ботам шепочуть приблизний градус, людям ніколи", () => {
  const f = fakeContext<GmPublic, GmPrivate>(NAMES.slice(0, 4));
  f.players[3].bot = true;
  const g = new GradusGame(f.ctx);
  g.start();
  makeAll({ f, g, ids: f.players.map((p) => p.id) });
  f.until("guess");
  if (f.pub.work!.author === "p3") f.until("result"), f.until("guess");
  assert.equal(typeof f.priv.p3.hunch, "number");
  for (const id of ["p0", "p1", "p2"]) assert.equal(f.priv[id].hunch, undefined);
});

test("альбатрос: слово в тексті, лапи по малюнку, під час вгадування спить", () => {
  const { f, g } = setup(3);
  f.until("make");
  assert.equal(g.albatross()!.fx, "scribble");
  f.until("scores");
  f.until("make");
  assert.equal(g.albatross()!.fx, "word");
  makeAll({ f, g, ids: ["p0", "p1", "p2"] });
  f.until("guess");
  assert.equal(g.albatross(), null);
});

test("контент: id унікальні, нічого завеликого, без цифр і матюків поза 18+", () => {
  const clean = [...GM_DRAW, ...GM_TEXT, ...GM_MIX];
  const all = [...clean, ...GM_DRAW_ADULT, ...GM_TEXT_ADULT, ...GM_MIX_ADULT];
  assert.equal(new Set(all.map((t) => t.id)).size, all.length);
  assert.equal(new Set(all.map((t) => t.what + (t.other ?? ""))).size, all.length);
  for (const t of all) assert.ok(t.what.length <= 36 && t.trait.length <= 26 && t.lo.length <= 42 && t.hi.length <= 42, `${t.id}: задовге`);
  for (const t of clean) assert.ok(!/(ху[йїє]|пизд|їба|єба|секс|горіл)/iu.test(`${t.what} ${t.trait} ${t.lo} ${t.hi}`), t.id);
  for (const t of Object.values(GM_BOT_TEXT).flat()) assert.ok(!gmHasNumber(t) && t.length <= GM_TEXT_MAX);
  assert.ok(gradusGame.library!({ mode: "words", adult: false, stored: () => [] }).every((k) => /^g[tx]/.test(k)));
});
