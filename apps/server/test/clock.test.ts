import { test } from "node:test";
import assert from "node:assert/strict";
import { GameClock } from "../src/rooms/clock.ts";
import { eveningSummary, placesOf, type EveningGame } from "@vechirka/shared";

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

test("пауза зупиняє віртуальний час і таймери, після паузи вони продовжують", async () => {
  let real = 1000;
  const clock = new GameClock(() => real);
  const fired: string[] = [];
  clock.schedule(30, () => fired.push("a"));
  clock.pause();
  real += 5000;
  assert.equal(clock.now(), 1000, "на паузі час стоїть");
  await wait(60);
  assert.deepEqual(fired, [], "на паузі таймер не спрацьовує");
  clock.resume();
  assert.equal(clock.now(), 1000, "після паузи час продовжує з того самого місця");
  await wait(80);
  assert.deepEqual(fired, ["a"]);
  clock.reset();
});

test("wrapTick пропускає тики на паузі", () => {
  const clock = new GameClock();
  let n = 0;
  const tick = clock.wrapTick(() => n++);
  tick();
  clock.pause();
  tick();
  clock.resume();
  tick();
  assert.equal(n, 2);
});

test("skipTo перемотує час і по черзі запускає таймери, що настали", () => {
  const clock = new GameClock(() => 0);
  const log: string[] = [];
  clock.schedule(10_000, () => {
    log.push(`раунд@${clock.now()}`);
    clock.schedule(5_000, () => log.push("наступний"));
  });
  clock.schedule(2_000, () => log.push(`підказка@${clock.now()}`));
  clock.skipTo(10_001);
  assert.deepEqual(log, ["підказка@2000", "раунд@10000"]);
  assert.equal(clock.now(), 10_001);
  assert.equal(clock.nextDue(), 15_000, "новий таймер лишається чекати");
  clock.reset();
  assert.equal(clock.nextDue(), null);
});

test("скасований таймер не спрацьовує й при перемотуванні", () => {
  const clock = new GameClock(() => 0);
  let hit = false;
  const cancel = clock.schedule(100, () => (hit = true));
  cancel();
  clock.skipTo(1000);
  assert.equal(hit, false);
});

const entry = (id: string, score: number) => ({ playerId: id, name: id, avatar: 0, score });
function game(gameId: string, scores: Record<string, number>, awards: string[] = []): EveningGame {
  const ranking = placesOf(Object.entries(scores).map(([id, s]) => entry(id, s)));
  return { gameId, count: ranking.length, ranking, awards: awards.map((id) => ({ playerId: id, emoji: "🏅", title: "x" })) };
}

test("місця: однакові бали — однакове місце", () => {
  const p = placesOf([entry("a", 5), entry("b", 9), entry("c", 5)]);
  assert.deepEqual(p.map((x) => [x.playerId, x.place]), [["b", 1], ["a", 2], ["c", 2]]);
});

test("підсумки вечора: таблиця кубків і номінації", () => {
  const s = eveningSummary([
    game("quiz", { Оля: 900, Петро: 500, Марта: 100 }, ["Оля"]),
    game("bluff", { Оля: 0, Петро: 20, Марта: 10 }, ["Оля"]),
    game("hockey", { Оля: 3, Петро: 1, Марта: 7 }),
    game("closer", { Оля: 5, Петро: 4, Марта: 1 }),
  ]);
  assert.equal(s.games, 4);
  assert.deepEqual(s.table.map((r) => r.playerId), ["Оля", "Петро", "Марта"]);
  const olya = s.table[0];
  assert.equal(olya.wins, 2);
  assert.equal(olya.cups, 5 + 2 + 3 + 5);
  const by = Object.fromEntries(s.nominations.map((n) => [n.id, n.playerId]));
  assert.equal(by.star, "Оля");
  assert.equal(by.collector, "Оля");
  assert.equal(by.comeback, "Марта", "з останнього місця на перше");
  assert.equal(by.warmup, "Марта");
  assert.equal(by.silver, "Петро");
  assert.deepEqual(s.history.map((h) => h.winners), [["Оля"], ["Петро"], ["Марта"], ["Оля"]]);
  for (const n of s.nominations) assert.ok(n.title && n.text && n.emoji);
});

test("нічия (ніхто не набрав балів) — без перемог, лише очко за участь", () => {
  const s = eveningSummary([game("quiz", { Оля: 0, Петро: 0 }), game("bluff", { Оля: 3, Петро: 1 })]);
  const olya = s.table.find((r) => r.playerId === "Оля")!;
  const petro = s.table.find((r) => r.playerId === "Петро")!;
  assert.equal(olya.wins, 1);
  assert.equal(petro.wins, 0);
  assert.equal(petro.cups, 1 + 3);
  assert.deepEqual(s.history[0].winners, []);
});

test("підсумки порожнього вечора", () => {
  const s = eveningSummary([]);
  assert.equal(s.games, 0);
  assert.deepEqual(s.nominations, []);
});
