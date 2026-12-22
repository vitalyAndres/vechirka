process.env.WISDOM_MOODS = "three,question";
import { test } from "node:test";
import assert from "node:assert/strict";
import { HALL_LAUGH_POINTS, WISDOM_MOODS, wisdomMoodError, type HallPrivate, type HallPublic, type WisdomPrivate, type WisdomPublic } from "@vechirka/shared";
import { Hall } from "../src/games/hall.ts";
import type { GameInstance, HallWager } from "../src/games/types.ts";
import { ChapaevGame } from "../src/games/chapaev/ChapaevGame.ts";
import { GolfGame } from "../src/games/golf/GolfGame.ts";
import { WisdomGame } from "../src/games/wisdom/WisdomGame.ts";
import { fakeContext } from "./fakeContext.ts";

type Pub = { phase: string; hall: HallPublic; awards?: { id: string; playerId: string }[] };
type Priv = { x: number; hall: HallPrivate };

/** Гра-порожняк: ставку й сміх задає тест */
function dummy() {
  const f = fakeContext<Pub, Priv>(["Оля", "Петро", "Марта", "Іван"]);
  const hall = new Hall(f.ctx as never);
  const got: unknown[] = [];
  const game: GameInstance & { wagerNow: HallWager | null; laughNow: { key: string; authors: string[] } | null } = {
    wagerNow: null,
    laughNow: null,
    start: () => {},
    onAction: (id, a) => void got.push([id, a]),
    dispose: () => {},
    wager: () => game.wagerNow,
    laughable: () => game.laughNow,
  };
  hall.wrap(game);
  const publish = (phase = "play") => {
    hall.ctx.setPublic({ phase, awards: [] });
    for (const p of f.players) hall.ctx.setPrivate(p.id, { x: 1 });
  };
  return { f, game, got, publish };
}

const bet = (over: Partial<HallWager> = {}): HallWager => ({
  key: "k1",
  title: "Хто?",
  options: [{ id: "a", label: "А" }, { id: "b", label: "Б" }],
  bettors: ["p1", "p2", "p3"],
  points: 100,
  open: true,
  ...over,
});

test("ставки: лише для тих, кому можна, вибір — секрет, виграш росте від чужих помилок", () => {
  const { f, game, got, publish } = dummy();
  game.wagerNow = bet();
  publish();
  assert.equal(f.priv.p1.hall.canBet, true);
  assert.equal(f.priv.p0.hall.canBet, false);
  game.onAction("p0", { type: "hallBet", key: "k1", option: "a" });
  game.onAction("p1", { type: "hallBet", key: "k1", option: "a" });
  game.onAction("p1", { type: "hallBet", key: "k1", option: "b" }); // передумати можна
  game.onAction("p2", { type: "hallBet", key: "k1", option: "a" });
  game.onAction("p3", { type: "hallBet", key: "k1", option: "нема" });
  assert.deepEqual(f.pub.hall.bet!.done.sort(), ["p1", "p2"]);
  assert.deepEqual(f.pub.hall.bet!.picks, {}, "поки відкрито — на що поставили, не видно");
  assert.equal(got.length, 0, "дії залу до гри не доходять");
  game.wagerNow = bet({ open: false });
  publish();
  assert.deepEqual(f.pub.hall.bet!.picks, { p1: "b", p2: "a" });
  game.onAction("p3", { type: "hallBet", key: "k1", option: "b" });
  assert.equal(f.pub.hall.bet!.done.length, 2, "після закриття ставити пізно");
  game.wagerNow = bet({ open: false, result: ["b"] });
  publish();
  publish(); // повторна публікація не платить удруге
  assert.deepEqual(f.pub.hall.bet!.won, { p1: 130 });
  assert.equal(f.scores.p1, 130);
  assert.equal(f.scores.p2, undefined);
  f.advance(6000);
  publish();
  assert.equal(f.pub.hall.bet, null, "картка зникає й не повертається");
});

test("сміх: не за себе, раз на жарт, бали — коли читання скінчилось; нагороди залу у фіналі", () => {
  const { f, game, publish } = dummy();
  publish();
  game.laughNow = { key: "l1", authors: ["p0"] };
  f.advance(600); // гра мовчить, але зал сам помічає зміну
  assert.equal(f.pub.hall.laugh!.key, "l1");
  assert.equal(f.priv.p0.hall.canLaugh, false);
  for (const id of ["p0", "p1", "p1", "p2"]) game.onAction(id, { type: "hallLaugh", key: "l1" });
  assert.deepEqual(f.pub.hall.laugh!.by, ["p1", "p2"]);
  assert.equal(f.scores.p0, undefined, "рахунок не має видати автора посеред читання");
  game.laughNow = null;
  publish("final");
  assert.equal(f.scores.p0, 2 * HALL_LAUGH_POINTS);
  assert.deepEqual(f.pub.awards!.map((a) => [a.id, a.playerId]), [["hallJoker", "p0"]]);
});

test("мудреці: настрій перевіряється, ставка на переможця після голосу", () => {
  assert.equal(wisdomMoodError("three", "кіт, пес — миша"), null);
  assert.ok(wisdomMoodError("three", "лише два"));
  assert.ok(wisdomMoodError("question", "ні"));
  assert.equal(wisdomMoodError("question", "а борщ де?"), null);
  assert.equal(wisdomMoodError("bench", "будь-що"), null);
  assert.equal(new Set(WISDOM_MOODS.map((m) => m.id)).size, WISDOM_MOODS.length);

  const f = fakeContext<WisdomPublic & { hall: HallPublic }, WisdomPrivate & { hall: HallPrivate }>(["Оля", "Петро", "Марта"]);
  const hall = new Hall(f.ctx as never);
  const game = hall.wrap(new WisdomGame(hall.ctx as never));
  game.start();
  f.until("write");
  for (const id of ["p0", "p1", "p2"]) game.onAction(id, { t: "answer", text: `мудрість ${id}` });
  f.until("vote");
  assert.equal(f.priv.p0.hall.canBet, false, "спершу голос — тоді ставка");
  const key = (id: string) => f.priv[id].myKey!;
  game.onAction("p0", { t: "vote", key: key("p1") });
  assert.equal(f.priv.p0.hall.canBet, true);
  game.onAction("p0", { type: "hallBet", key: f.pub.hall.bet!.key, option: "p1" });
  game.onAction("p2", { t: "vote", key: key("p1") });
  f.until("reveal");
  assert.equal(f.pub.hall.bet!.result, null, "поки картки відкриваються — інтрига");
  for (let i = 0; i < 60 && !f.pub.hall.bet?.result; i++) f.advance(250);
  assert.deepEqual(f.pub.hall.bet!.result, ["p1"]);
  assert.ok(f.scores.p0 >= 100);
  f.until("write");
  assert.equal(f.pub.round!.mood, "three");
  game.onAction("p0", { t: "answer", text: "два слова" });
  assert.equal(f.priv.p0.myAnswer, null);
  assert.ok(f.priv.p0.error);
  game.onAction("p0", { t: "answer", text: "тепер рівно три" });
  assert.equal(f.priv.p0.error, null);
  assert.equal(f.priv.p0.myAnswer, "тепер рівно три");
});

test("ігри без приватного стану: кнопки ставок усе одно доходять до телефонів", () => {
  for (const Game of [ChapaevGame, GolfGame]) {
    const f = fakeContext<Pub, Priv>(["Оля", "Петро", "Марта"]);
    if (Game === ChapaevGame) f.ctx.mode = "turns";
    const hall = new Hall(f.ctx as never);
    const game = hall.wrap(new Game(hall.ctx as never));
    game.start();
    f.until("aim");
    for (const p of f.players) assert.equal(typeof f.priv[p.id]?.hall.canBet, "boolean", Game.name);
    if (Game === ChapaevGame) assert.equal(f.players.filter((p) => f.priv[p.id].hall.canBet).length, 2, "ставлять усі, крім того, хто б'є");
    game.dispose();
  }
});
