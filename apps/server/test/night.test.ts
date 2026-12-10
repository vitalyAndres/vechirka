import { test } from "node:test";
import assert from "node:assert/strict";
import { NIGHT_ALIVE_START, NIGHT_POINTS, NIGHT_TRACK, nightBroomX, type NightPrivate, type NightPublic, type NightTrialKind } from "@vechirka/shared";
import { NightGame, NIGHT_TIMING } from "../src/games/night/NightGame.ts";
import { judge, makeTrial, TRIAL_KINDS, type TrialEnv } from "../src/games/night/trials.ts";
import { NIGHT_FINAL_CATEGORIES, NIGHT_QUESTIONS } from "../src/games/night/content.ts";
import { fakeContext } from "./fakeContext.ts";

function env(now = { t: 0 }, everyone = ["a", "b", "c"]): TrialEnv {
  let seed = 7;
  return {
    now: () => now.t,
    random: () => (seed = (seed * 16807) % 2147483647) / 2147483647,
    everyone,
    fortune: () => ({ text: "Скільки?", unit: "%", answer: 50 }),
  };
}

test("контент: 150+ унікальних питань, правильна відповідь не серед хибних; фінальні категорії по 8+8", () => {
  assert.ok(NIGHT_QUESTIONS.length >= 150, `${NIGHT_QUESTIONS.length}`);
  assert.equal(new Set(NIGHT_QUESTIONS.map((q) => q.id)).size, NIGHT_QUESTIONS.length);
  assert.equal(new Set(NIGHT_QUESTIONS.map((q) => q.text)).size, NIGHT_QUESTIONS.length);
  for (const q of NIGHT_QUESTIONS) {
    assert.equal(q.wrong.length, 3, q.id);
    assert.ok(!q.wrong.includes(q.answer), q.id);
    assert.equal(new Set(q.wrong).size, 3, q.id);
  }
  for (const c of NIGHT_FINAL_CATEGORIES) {
    assert.equal(c.yes.length, 8, c.id);
    assert.equal(c.no.length, 8, c.id);
    assert.ok(!c.yes.some((w) => c.no.includes(w)), c.id);
  }
});

test("суддя: хто не зіграв — програє; ідеальні в безпеці; найгірші (з нічиєю) програють; соло — поріг", () => {
  const opts = { lowerBetter: true, perfect: (v: number) => v === 0, solo: (v: number) => v <= 1 };
  assert.deepEqual(judge(["a", "b", "c"], new Map([["a", 1], ["b", 3]]), opts), ["c"]);
  assert.deepEqual(judge(["a", "b", "c"], new Map([["a", 0], ["b", 3], ["c", 3]]), opts), ["b", "c"]);
  assert.deepEqual(judge(["a", "b"], new Map([["a", 0], ["b", 0]]), opts), []);
  assert.deepEqual(judge(["a"], new Map([["a", 1]]), opts), []);
  assert.deepEqual(judge(["a"], new Map([["a", 2]]), opts), ["a"]);
});

test("кожне випробування: без ходів — усі програють; із вдалими ходами — хтось виживає", () => {
  for (const kind of TRIAL_KINDS) {
    const clock = { t: 1000 };
    const t = makeTrial(kind, ["a", "b"], env(clock, kind === "court" ? ["a", "b", "c"] : ["a", "b"]));
    t.begin();
    const r = t.resolve();
    if (kind === "court") assert.equal(r.losers.length, 1, kind);
    else assert.deepEqual(r.losers.sort(), ["a", "b"], kind);
    assert.ok(r.results.a && r.results.b, kind);
  }
});

test("випробування: свічка, дзеркало, слово навпаки, павутина, мітла, стежки", () => {
  const clock = { t: 1000 };
  const at = (kind: NightTrialKind, players = ["a", "b"]) => {
    const t = makeTrial(kind, players, env(clock));
    t.begin();
    clock.t = t.inputAt;
    return t as any;
  };
  // Свічка: ближче до 7 с — живий
  let t = at("candle");
  clock.t = t.inputAt + 5000;
  t.act("b", { t: clock.t });
  clock.t = t.inputAt + 7050;
  t.act("a", { t: clock.t });
  assert.deepEqual(t.resolve().losers, ["b"]);
  // Дзеркало: помилка — погибель
  t = at("mirror");
  t.act("a", { seq: t.seq });
  t.act("b", { seq: [...t.seq].reverse().map((x: number, i: number) => (i === 0 ? (x + 1) % 6 : x)) });
  assert.deepEqual(t.resolve().losers, ["b"]);
  assert.equal(t.tv("input").seq, undefined, "під час введення символів на екрані немає");
  // Слово навпаки
  t = at("backwards");
  t.act("a", { text: [...t.word].reverse().join("").toLowerCase() });
  t.act("b", { text: t.word });
  assert.deepEqual(t.resolve().losers, ["b"]);
  // Павутина: менше влучань — програш
  t = at("spiders");
  t.act("a", { cells: t.spiders });
  t.act("b", { cells: t.spiders.slice(0, 2) });
  assert.deepEqual(t.resolve().losers, ["b"]);
  // Мітла: натиск у мить над димарем
  t = at("broom");
  let best = t.inputAt;
  for (let dt = 0; dt < t.broom.period; dt += 5) if (Math.abs(nightBroomX(t.broom, t.inputAt + dt) - t.broom.chimney) < Math.abs(nightBroomX(t.broom, best) - t.broom.chimney)) best = t.inputAt + dt;
  clock.t = best;
  t.act("a", { t: best });
  clock.t = best + t.broom.period / 2;
  t.act("b", { t: clock.t });
  assert.deepEqual(t.resolve().losers, ["b"]);
  // Стежки: на найлюднішій (з урахуванням Гапки) — програш
  t = at("paths", ["a", "b", "c"]);
  const other = (t.gapka + 1) % 3;
  t.act("a", { n: t.gapka });
  t.act("b", { n: other });
  t.act("c", { n: (t.gapka + 2) % 3 });
  assert.deepEqual(t.resolve().losers, ["a"]);
});

test("ключі, прядка, скриня, суд", () => {
  const clock = { t: 1000 };
  const keys = makeTrial("keys", ["a", "b"], env(clock)) as any;
  keys.begin();
  for (let i = 0; i < keys.rounds; i++) {
    const start = keys.inputAt + i * keys.window;
    clock.t = start + 300;
    keys.act("a", { key: keys.lit[i], t: start + 300 });
    clock.t = start + 900;
    keys.act("b", { key: keys.lit[i], t: start + 900 });
  }
  assert.deepEqual(keys.resolve().losers, ["b"]);

  const spin = makeTrial("spin", ["a", "b"], env(clock)) as any;
  spin.begin();
  clock.t = spin.inputAt + 3000;
  spin.act("a", { n: 1000 });
  spin.act("b", { n: 20 });
  assert.ok(spin.counts.get("a") <= 3 * 16 + 4, "не швидше за людську руку");
  assert.deepEqual(spin.resolve().losers, ["b"]);

  const chest = makeTrial("chest", ["a", "b", "c"], env(clock)) as any;
  chest.begin();
  const free = [1, 2, 3, 4, 5].filter((n) => n !== chest.gapka);
  chest.act("a", { n: chest.gapka });
  chest.act("b", { n: free[0] });
  chest.act("c", { n: free[0] });
  assert.deepEqual(chest.resolve().losers, ["a", "b", "c"]);

  const court = makeTrial("court", ["a", "b"], env(clock, ["a", "b", "c", "d"])) as any;
  court.begin();
  assert.ok(!court.canAct("a") && court.canAct("c"), "голосують інші");
  court.act("c", { pick: "a" });
  court.act("d", { pick: "a" });
  assert.deepEqual(court.resolve().losers, ["a"]);
  const solo = makeTrial("court", ["a"], env(clock, ["a", "b", "c"])) as any;
  solo.begin();
  solo.act("b", { pick: "spare" });
  solo.act("c", { pick: "spare" });
  assert.deepEqual(solo.resolve().losers, []);
});

/** Повна гра: p0 завжди правий, p1 завжди хибить і провалює випробування, p2 мовчить */
test("гра: помилка веде на випробування, провал — дух; фінал до млина з перемогою", () => {
  const f = fakeContext<NightPublic, NightPrivate>(["Оля", "Тарас", "Іра"]);
  const g = new NightGame(f.ctx, ["mirror", "backwards"], 3);
  g.start();
  f.until("question");
  const q = () => f.pub.question!;
  // Правильну відповідь знаходимо з вбудованих питань
  const correct = () => {
    const src = NIGHT_QUESTIONS.find((x) => x.text === q().text)!;
    return q().options.indexOf(src.answer);
  };
  g.onAction("p0", { type: "answer", index: correct() });
  g.onAction("p1", { type: "answer", index: (correct() + 1) % 4 });
  f.until("reveal");
  assert.equal(f.scores.p0, NIGHT_POINTS.alive);
  assert.deepEqual(f.pub.victims.sort(), ["p1", "p2"]);
  f.until("trialIntro");
  assert.equal(f.pub.trial!.kind, "mirror");
  assert.equal(f.priv.p1.trial!.role, "player");
  assert.equal(f.priv.p0.trial!.role, "watch");
  f.until("trial");
  assert.ok(f.pub.trial!.seq?.length, "спершу показ");
  f.advance(f.pub.trial!.inputAt - f.ctx.now());
  assert.equal(f.pub.trial!.seq, undefined, "потім символи зникають");
  const seq = (g as any).trial.seq as number[];
  g.onAction("p1", { type: "trial", value: { seq: seq.map((x) => (x + 1) % 6) } });
  g.onAction("p2", { type: "trial", value: { seq } });
  f.until("trialResult");
  assert.deepEqual(f.pub.losers, ["p1"]);
  assert.deepEqual(f.pub.ghosts, ["p1"]);
  assert.equal(f.scores.p2, NIGHT_POINTS.survive);

  // Друге питання: дух відповідає правильно — половина очок, на випробування не йде
  f.until("question");
  g.onAction("p0", { type: "answer", index: correct() });
  g.onAction("p1", { type: "answer", index: correct() });
  g.onAction("p2", { type: "answer", index: correct() });
  f.until("reveal");
  assert.equal(f.pub.gained.p1, NIGHT_POINTS.ghost);
  f.until("calm");

  f.until("question");
  f.until("reveal");
  f.until("trialIntro");
  assert.equal(f.pub.trial!.kind, "backwards");
  assert.deepEqual(f.pub.victims.sort(), ["p0", "p2"], "духи на випробування не ходять");
  f.until("trial");
  const word = f.pub.trial!.word!;
  g.onAction("p0", { type: "trial", value: { text: [...word].reverse().join("") } });
  g.onAction("p2", { type: "trial", value: { text: [...word].reverse().join("") } });
  f.until("trialResult");
  assert.deepEqual(f.pub.losers, []);

  // Фінал: живі попереду, дух позаду
  f.until("finalIntro");
  assert.deepEqual(f.pub.final!.pos, { p0: NIGHT_ALIVE_START, p1: 0, p2: NIGHT_ALIVE_START });
  let rounds = 0;
  while (f.pub.phase !== "final") {
    f.until("finalRound");
    rounds++;
    const good = (g as any).finalCorrect as number[];
    const bad = [0, 1, 2, 3, 4, 5].filter((i) => !good.includes(i));
    g.onAction("p0", { type: "final", picks: good, done: true });
    g.onAction("p1", { type: "final", picks: good, done: true });
    g.onAction("p2", { type: "final", picks: [good[0], ...bad], done: true });
    f.until("finalReveal");
    const fin = f.pub.final!;
    assert.deepEqual(fin.correct, good);
    assert.ok(fin.moves.p2 < 0);
    if (fin.winner) break;
  }
  f.until("final");
  const fin = f.pub.final!;
  assert.equal(fin.winner, "p0");
  assert.ok(fin.pos.p0 >= NIGHT_TRACK);
  assert.ok(rounds >= 2 && rounds <= 8);
  assert.ok(f.pub.awards.length >= 1);
  assert.ok(f.scores.p0 >= NIGHT_POINTS.winner);
});

test("фінал: дух, що наздоганяє живого, краде крок", () => {
  const f = fakeContext<NightPublic, NightPrivate>(["А", "Б", "В"]);
  const g = new NightGame(f.ctx, [], 0) as any;
  g.start();
  g.ghosts.add("p1");
  f.until("finalIntro");
  // Хоч фінал почався без духів, підлаштуємо позиції вручну
  g.final.pos = { p0: 4, p1: 2, p2: 9 };
  f.until("finalRound");
  const good = g.finalCorrect as number[];
  g.onAction("p0", { type: "final", picks: [], done: true });
  g.onAction("p1", { type: "final", picks: good, done: true });
  g.onAction("p2", { type: "final", picks: [], done: true });
  f.until("finalReveal");
  const fin = f.pub.final!;
  assert.deepEqual(fin.grabs, [["p1", "p0"]]);
  assert.equal(fin.pos.p0, 3);
  assert.equal(fin.pos.p1, 2 + good.length + 1);
  assert.ok(NIGHT_TIMING.finalRound > 0);
});

test("Гапка милує одного, якщо інакше живих не лишиться", () => {
  const f = fakeContext<NightPublic, NightPrivate>(["А", "Б", "В"]);
  const g = new NightGame(f.ctx, ["mirror"], 2);
  g.start();
  f.until("trialIntro");
  assert.equal(f.pub.victims.length, 3, "ніхто не відповів — усі на випробування");
  f.until("trialResult");
  assert.equal(f.pub.losers.length, 2);
  assert.ok(f.pub.pardoned && !f.pub.losers.includes(f.pub.pardoned));
  assert.equal(f.pub.ghosts.length, 2);
  assert.equal(f.scores[f.pub.pardoned] ?? 0, 0, "помилуваному балів за виживання не дають");
  assert.match(f.pub.trial!.note!, /Гапка змилувалась/);
});
