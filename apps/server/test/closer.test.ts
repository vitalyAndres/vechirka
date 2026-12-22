import { test } from "node:test";
import assert from "node:assert/strict";
import { CLOSER_POINTS, closerSpec, isPercentQuestion, formatWithUnit, median, parseNumber, type CloserPrivate, type CloserPublic } from "@vechirka/shared";
import { CloserGame, CLOSER_TIMING, CLOSER_TOTAL, CLOSER_TWIST_COUNT, judge, planTwists } from "../src/games/closer/CloserGame.ts";
import { CLOSER_QUESTIONS } from "../src/games/closer/content.ts";
import { fakeContext } from "./fakeContext.ts";

function answerOf(pub: CloserPublic) {
  return CLOSER_QUESTIONS.find((q) => q.text === pub.question!.text)!.answer;
}

function setup(names = ["Оля", "Петро", "Марта"], twists = "", mode = "wunder") {
  process.env.CLOSER_TWISTS = twists;
  process.env.CLOSER_MODE = mode;
  const f = fakeContext<CloserPublic, CloserPrivate>(names);
  const game = new CloserGame(f.ctx);
  game.start();
  delete process.env.CLOSER_TWISTS;
  delete process.env.CLOSER_MODE;
  return { f, game };
}

test("вбудовані питання проходять перевірку адмінки й не повторюються", () => {
  for (const q of CLOSER_QUESTIONS) {
    const r = closerSpec.validate(q as never);
    assert.ok(r.ok, `${q.text}: ${r.ok ? "" : r.error}`);
  }
  assert.ok(CLOSER_QUESTIONS.length >= 50);
  assert.equal(new Set(CLOSER_QUESTIONS.map((q) => q.text)).size, CLOSER_QUESTIONS.length);
  assert.equal(new Set(CLOSER_QUESTIONS.map((q) => q.id)).size, CLOSER_QUESTIONS.length);
});

test("числа: розбір введеного, формат, медіана, перевірка CSV", () => {
  assert.equal(parseNumber("1 234,5"), 1234.5);
  assert.equal(parseNumber("−89,2"), -89.2);
  assert.equal(parseNumber("-3"), -3);
  assert.equal(parseNumber("12abc"), null);
  assert.equal(parseNumber(""), null);
  assert.equal(formatWithUnit(71, "%"), "71%");
  assert.equal(formatWithUnit(1991, "рік"), "1991");
  assert.equal(formatWithUnit(8849, "м"), "8849 м");
  assert.equal(formatWithUnit(40075, "км"), "40 075 км");
  assert.equal(formatWithUnit(603.6, "тис. км²"), "603,6 тис. км²");
  assert.equal(formatWithUnit(42.195, "км"), "42,195 км");
  assert.equal(formatWithUnit(-89.2, "°C"), "−89,2°C");
  assert.equal(median([5, 1, 3]), 3);
  assert.equal(median([1, 2, 3, 10]), 2.5);
  assert.equal(median([]), null);
  const ok = closerSpec.validate({ category: "Земля", text: "Скільки?", answer: "-89,2", unit: "°C", note: "" });
  assert.ok(ok.ok && ok.data.answer === -89.2);
  assert.equal(closerSpec.validate({ category: "Земля", text: "Скільки?", answer: "багато", unit: "" }).ok, false);
  assert.equal(closerSpec.validate({ category: "Земля", text: "Скільки?", answer: "120", unit: "%" }).ok, false);
});

test("суддя: найближчий — корона, нічия — корона обом, друге й третє місце — дрібні бали", () => {
  const r = judge(100, new Map([["a", 90], ["b", 110], ["c", 130], ["d", 200]]), { twist: null, playerCount: 4 });
  assert.deepEqual(r.winners.sort(), ["a", "b"]);
  assert.equal(r.points.get("a"), CLOSER_POINTS.crown);
  assert.equal(r.points.get("b"), CLOSER_POINTS.crown);
  assert.equal(r.points.get("c"), CLOSER_POINTS.second);
  assert.equal(r.points.get("d"), CLOSER_POINTS.third);
  // Удвох — лише корона
  const two = judge(10, new Map([["a", 9], ["b", 1]]), { twist: null, playerCount: 2 });
  assert.equal(two.points.get("b"), 0);
  // Точне влучання
  assert.deepEqual(judge(206, new Map([["a", 206], ["b", 200]]), { twist: null, playerCount: 2 }).exact, ["a"]);
  // Золоте — подвійна корона
  assert.equal(judge(5, new Map([["a", 5]]), { twist: "golden", playerCount: 1 }).points.get("a"), CLOSER_POINTS.crown * 2);
  // Пан або пропав: помилка понад 10% — корона згоряє
  const burned = judge(100, new Map([["a", 120], ["b", 150]]), { twist: "sniper", playerCount: 2 });
  assert.equal(burned.burned, true);
  assert.equal(burned.points.get("a"), 0);
  const kept = judge(100, new Map([["a", 95]]), { twist: "sniper", playerCount: 1 });
  assert.equal(kept.burned, false);
  assert.equal(kept.points.get("a"), CLOSER_POINTS.crown * 2);
});

test("розклад фішечок: не на першому питанні, не поспіль, крадіжка й підлянка — не на другому", () => {
  for (let s = 1; s < 200; s++) {
    let seed = s;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const plan = planTwists(random, "");
    assert.equal(plan.size, CLOSER_TWIST_COUNT);
    const slots = [...plan.keys()].sort((a, b) => a - b);
    assert.ok(slots[0] >= 2 && slots[slots.length - 1] <= CLOSER_TOTAL);
    slots.forEach((v, i) => i && assert.ok(v - slots[i - 1] > 1, `поспіль: ${slots}`));
    assert.equal(new Set(plan.values()).size, plan.size, "фішечки не повторюються");
    for (const [slot, t] of plan) if (t === "theft" || t === "sabotage") assert.ok(slot > 2);
  }
  assert.deepEqual([...planTwists(Math.random, "spy,theft,bogus")], [[2, "spy"], [3, "theft"]]);
});

test("повна гра: питання, дострокове розкриття, корони, рахунок кожні 3 питання, фінал", () => {
  const { f, game } = setup(["Оля", "Петро", "Марта"], "none");
  assert.equal(f.pub.phase, "intro");
  f.until("question");
  const seen = new Set<string>();
  let scoresScreens = 0;
  for (let i = 1; i <= CLOSER_TOTAL; i++) {
    assert.equal(f.pub.phase, "question");
    assert.equal(f.pub.question!.index, i);
    assert.ok(!seen.has(f.pub.question!.text), "питання не повторюються");
    seen.add(f.pub.question!.text);
    const a = answerOf(f.pub);
    // Оля завжди точно, Петро трохи мимо, Марта — далеко
    game.onAction("p0", { t: "guess", value: a });
    game.onAction("p1", { t: "guess", value: a + Math.max(1, Math.abs(a) * 0.1) });
    game.onAction("p1", { t: "guess", value: a + Math.max(1, Math.abs(a) * 0.05) });
    assert.equal(f.priv.p1.myGuess, a + Math.max(1, Math.abs(a) * 0.05), "відповідь можна змінити");
    assert.equal(f.pub.done.length, 2);
    game.onAction("p2", { t: "guess", value: a * 10 + 100 });
    f.advance(CLOSER_TIMING.allDone + 10);
    assert.equal(f.pub.phase, "bets", "усі відповіли — ставки на найближчу відповідь");
    assert.equal(Object.keys(f.pub.live!).length, 3);
    assert.equal(game.wager!()!.options.length, 3);
    f.advance(CLOSER_TIMING.bets + 10);
    assert.equal(f.pub.phase, "reveal");
    assert.deepEqual(f.pub.reveal!.winners, ["p0"]);
    assert.deepEqual(f.pub.reveal!.exact, ["p0"]);
    assert.equal(f.priv.p0.last!.crown, true);
    assert.equal(f.priv.p1.last!.place, 2);
    f.advance(CLOSER_TIMING.reveal + 10);
    if (f.pub.phase === "scores") {
      scoresScreens++;
      f.advance(CLOSER_TIMING.scores + 10);
    }
  }
  assert.equal(f.pub.phase, "final");
  assert.equal(scoresScreens, 2);
  assert.equal(f.pub.crowns.p0, CLOSER_TOTAL);
  assert.equal(f.scores.p0, CLOSER_TOTAL * CLOSER_POINTS.crown);
  assert.equal(f.scores.p1, CLOSER_TOTAL * CLOSER_POINTS.second);
  assert.equal(f.scores.p2, CLOSER_TOTAL * CLOSER_POINTS.third);
  const ids = f.pub.awards.map((a) => a.id);
  assert.ok(ids.includes("crowns") && ids.includes("exact") && ids.includes("miss"));
  game.dispose();
});

test("хто не відповів — без балів; дивні дії ігноруються", () => {
  const { f, game } = setup(["А", "Б"], "none");
  f.until("question");
  game.onAction("p0", { t: "guess", value: "сто" });
  game.onAction("p0", { t: "guess", value: Infinity });
  game.onAction("zzz", { t: "guess", value: 5 });
  assert.equal(f.pub.done.length, 0);
  game.onAction("p0", { t: "guess", value: 1 });
  f.until("reveal");
  assert.deepEqual(f.pub.reveal!.winners, ["p0"]);
  assert.equal(f.scores.p1 ?? 0, 0);
  game.dispose();
});

test("шпигуни: відповіді видно наживо й гра не обривається достроково", () => {
  const { f, game } = setup(["А", "Б"], "spy");
  f.until("question");
  f.advance(CLOSER_TIMING.question + 10); // перше питання — звичайне
  f.until("twist");
  assert.equal(f.pub.twist, "spy");
  f.until("question");
  game.onAction("p0", { t: "guess", value: 10 });
  game.onAction("p1", { t: "guess", value: 20 });
  assert.deepEqual(f.pub.live, { p0: 10, p1: 20 });
  f.advance(CLOSER_TIMING.allDone + 100);
  assert.equal(f.pub.phase, "question", "можна передумати до кінця");
  f.until("reveal");
  assert.equal(f.pub.live, null);
  game.dispose();
});

test("компас: на половині часу — вища чи нижча правда за медіану", () => {
  const { f, game } = setup(["А", "Б", "В"], "compass");
  f.until("question");
  f.advance(CLOSER_TIMING.question + 10);
  f.until("question");
  assert.equal(f.pub.question!.twist, "compass");
  const a = answerOf(f.pub);
  game.onAction("p0", { t: "guess", value: a - 100 });
  game.onAction("p1", { t: "guess", value: a - 50 });
  game.onAction("p2", { t: "guess", value: a - 10 });
  assert.equal(f.pub.question!.compass, null);
  f.advance(CLOSER_TIMING.question / 2 + 10);
  assert.deepEqual(f.pub.question!.compass, { direction: "higher", median: a - 50 });
  game.dispose();
});

test("крадіжка: найближчий забирає 500 у лідера", () => {
  const { f, game } = setup(["А", "Б", "В"], "none,theft");
  f.until("question");
  let a = answerOf(f.pub);
  game.onAction("p0", { t: "guess", value: a });
  game.onAction("p1", { t: "guess", value: a + 1000 });
  game.onAction("p2", { t: "guess", value: a + 2000 });
  f.until("twist");
  assert.equal(f.pub.twist, "theft");
  f.until("question");
  a = answerOf(f.pub);
  const before = { ...f.scores };
  game.onAction("p0", { t: "guess", value: a + 5000 });
  game.onAction("p1", { t: "guess", value: a });
  game.onAction("p2", { t: "guess", value: a + 6000 });
  f.until("reveal");
  assert.deepEqual(f.pub.reveal!.theft, { from: "p0", to: "p1", amount: CLOSER_POINTS.theft });
  assert.equal(f.scores.p0 - before.p0, CLOSER_POINTS.second - CLOSER_POINTS.theft);
  assert.equal(f.scores.p1 - before.p1, CLOSER_POINTS.crown + CLOSER_POINTS.theft);
  game.dispose();
});

test("підлянка: останній обирає жертву, жертві перемішують клавіатуру; не обрав — жертва лідер", () => {
  const { f, game } = setup(["А", "Б", "В"], "none,sabotage,none,sabotage");
  f.until("question");
  const a = answerOf(f.pub);
  game.onAction("p0", { t: "guess", value: a });
  game.onAction("p1", { t: "guess", value: a + 10 });
  game.onAction("p2", { t: "guess", value: a + 1e6 });
  f.until("sabotage");
  assert.equal(f.pub.saboteur, "p2", "останній за рахунком");
  assert.equal(f.priv.p2.saboteur, true);
  game.onAction("p1", { t: "sabotage", target: "p0" });
  assert.equal(f.pub.victim, null, "обирає лише аутсайдер");
  game.onAction("p2", { t: "sabotage", target: "p2" });
  assert.equal(f.pub.victim, null, "себе не можна");
  game.onAction("p2", { t: "sabotage", target: "p1" });
  assert.equal(f.pub.victim, "p1");
  f.until("question");
  const pad = f.priv.p1.keypad!;
  assert.deepEqual([...pad].sort(), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
  assert.notDeepEqual(pad, [1, 2, 3, 4, 5, 6, 7, 8, 9, 0]);
  assert.equal(f.priv.p0.keypad, null);
  f.until("reveal");
  assert.equal(f.priv.p1.keypad, null, "після питання клавіатура звичайна");
  // Друга підлянка: аутсайдер мовчить — жертвою стає лідер
  f.until("sabotage");
  const saboteur = f.pub.saboteur;
  f.advance(CLOSER_TIMING.sabotage + 10);
  assert.ok(f.pub.victim && f.pub.victim !== saboteur);
  game.dispose();
});

test("бліц: менше часу на відповідь", () => {
  const { f, game } = setup(["А", "Б"], "blitz");
  f.until("question");
  assert.equal(f.pub.timer!.duration, CLOSER_TIMING.question);
  f.until("twist");
  f.until("question");
  assert.equal(f.pub.timer!.duration, CLOSER_TIMING.blitz);
  game.dispose();
});

test("контент з адмінки має перевагу над вбудованим", () => {
  process.env.CLOSER_TWISTS = "none";
  process.env.CLOSER_MODE = "wunder";
  const f = fakeContext<CloserPublic, CloserPrivate>(["А", "Б"], [
    { id: "db1", data: { category: "Тест", text: "Скільки котиків у кімнаті?", answer: 3, unit: "", note: "" } },
  ]);
  const game = new CloserGame(f.ctx);
  game.start();
  delete process.env.CLOSER_TWISTS;
  delete process.env.CLOSER_MODE;
  f.until("question");
  assert.equal(f.pub.question!.text, "Скільки котиків у кімнаті?");
  f.until("reveal");
  f.until("question");
  assert.ok(CLOSER_QUESTIONS.some((q) => q.text === f.pub.question!.text), "далі — вбудовані");
  game.dispose();
});

test("режими: голосування більшістю; «Статист» — лише відсотки й відповіді 0–100", () => {
  // Голосування: двоє за «Статиста», один за «Вундеркінда»; усі проголосували — не чекаємо таймера
  const { f, game } = setup(["Оля", "Петро", "Марта"], "none", "");
  f.until("vote");
  game.onAction("p0", { t: "vote", mode: "stat" });
  game.onAction("p1", { t: "vote", mode: "stat" });
  game.onAction("p2", { t: "vote", mode: "wunder" });
  game.onAction("p2", { t: "vote", mode: "bogus" });
  assert.equal(f.priv.p2.vote, "wunder");
  assert.deepEqual(f.pub.votes, { p0: "stat", p1: "stat", p2: "wunder" });
  f.advance(1300);
  assert.equal(f.pub.mode, "stat");
  for (let i = 1; i <= CLOSER_TOTAL; i++) {
    f.until("question");
    const q = CLOSER_QUESTIONS.find((x) => x.text === f.pub.question!.text)!;
    assert.ok(q.unit === "%" && q.answer >= 0 && q.answer <= 100, q.text);
    // Понад 100 чи менше 0 — не приймаємо
    game.onAction("p0", { t: "guess", value: 150 });
    game.onAction("p0", { t: "guess", value: -5 });
    assert.equal(f.priv.p0.myGuess, null);
    game.onAction("p0", { t: "guess", value: 50 });
    assert.equal(f.priv.p0.myGuess, 50);
    f.until("reveal");
  }
  game.dispose();
  // Нічия чи жодного голосу — жереб, але режим обрано завжди
  const t = setup(["А", "Б"], "none", "");
  t.f.until("question");
  assert.ok(t.f.pub.mode === "stat" || t.f.pub.mode === "wunder");
  t.game.dispose();
  // Відсоткових питань вистачає на кілька ігор
  assert.ok(CLOSER_QUESTIONS.filter((q) => isPercentQuestion(q)).length >= 40);
});
