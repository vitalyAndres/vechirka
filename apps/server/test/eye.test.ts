import { test } from "node:test";
import assert from "node:assert/strict";
import {
  ALB_CONTACT_MS,
  EYE,
  EYE_BETS,
  EYE_FOOD,
  EYE_VESSELS,
  eyeAlong,
  eyeArea,
  eyeClean,
  eyeJudge,
  eyeLeft,
  eyeLevel,
  eyeNearest,
  eyePea,
  eyeRope,
  eyeScrap,
  eyeSolve,
  eyeWedge,
  type EyePrivate,
  type EyePublic,
  type EyeTask,
} from "@vechirka/shared";
import { EYE_TIMING, EyeGame } from "../src/games/eye/EyeGame.ts";
import { fakeContext } from "./fakeContext.ts";

const SQUARE = [[0, 0, 1000, 0, 1000, 1000, 0, 1000]];

function setup(names: string[], kinds: string, twists = "none", mode = "mix") {
  process.env.EYE_KINDS = kinds;
  process.env.EYE_TWISTS = twists;
  const f = fakeContext<EyePublic, EyePrivate>(names);
  const game = new EyeGame({ ...f.ctx, mode });
  game.start();
  delete process.env.EYE_KINDS;
  delete process.env.EYE_TWISTS;
  return { f, game, act: (id: string, a: unknown) => game.onAction(id, a), target: () => (game as unknown as { target: number }).target };
}

test("площі: розріз, клин, рівень рідини", () => {
  assert.ok(Math.abs(eyeLeft(SQUARE, [300, 0, 300, 1000]) - 70) < 0.01 || Math.abs(eyeLeft(SQUARE, [300, 0, 300, 1000]) - 30) < 0.01);
  assert.ok(Math.abs(eyeLeft(SQUARE, [0, 0, 1000, 1000]) - 50) < 0.01);
  assert.ok(Math.abs(eyeLevel(SQUARE, 25) - 750) < 1, "25% води в квадраті — чверть висоти від дна");
  assert.ok(Math.abs(eyeWedge(SQUARE, [500, 500], 0, 90) - 25) < 0.01);
  assert.ok(Math.abs(eyeWedge(SQUARE, [500, 500], 0, 270) - 75) < 0.01);
  assert.ok(Math.abs(eyeWedge(SQUARE, [500, 500], 300, 30) - eyeWedge(SQUARE, [500, 500], 120, 210)) < 0.01);
  const d = EYE_FOOD.donut.rings;
  assert.ok(eyeArea(d) < eyeArea([d[0]]) * 0.93, "дірка не рахується");
});

test("кожну страву й посудину можна поділити на будь-який відсоток", () => {
  let seed = 7;
  const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const all = [...Object.values(EYE_FOOD).map((x) => x.rings), ...Array.from({ length: 30 }, () => [eyeScrap(r)])];
  for (const rings of all) {
    for (const ring of rings) for (const n of ring) assert.ok(n >= 0 && n <= 1000, String(n));
    for (const p of [13, 37, 64, 88]) {
      const line = eyeSolve(rings, r() * 360, p);
      assert.ok(Math.abs(eyeLeft(rings, line) - p) < 0.1, `${eyeLeft(rings, line)} замість ${p}`);
    }
  }
  for (const [id, v] of Object.entries(EYE_VESSELS)) {
    let last = 1000;
    for (const p of [5, 30, 65, 95]) {
      const y = eyeLevel(v.rings, p);
      assert.ok(y < last, `${id}: рідина піднімається`);
      assert.ok(Math.abs(eyeLeft(v.rings, [1000, y, 0, y]) - p) < 0.2, id);
      last = y;
    }
  }
});

test("ковбаса: частка довжини туди й назад, у межах стола", () => {
  let seed = 3;
  const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 30; i++) {
    const path = eyeRope(i % 3, r);
    for (const n of path) assert.ok(n >= 20 && n <= 980, `${i % 3}: ${n}`);
    for (const s of [0.1, 0.42, 0.9]) {
      const p = eyeAlong(path, s);
      assert.ok(Math.abs(eyeNearest(path, p.x, p.y) - s) < 0.02);
    }
  }
  for (let i = 0; i < 60; i++) for (const n of eyePea(i, 60)) assert.ok(n > 100 && n < 900);
});

test("суддя бере ближчий бік розрізу й найгірший шматок поділу", () => {
  const cut: EyeTask = { kind: "cut", item: "x", title: "", target: 30, rings: SQUARE };
  for (const l of [[290, 0, 290, 1000], [290, 1000, 290, 0]]) assert.deepEqual(eyeJudge(cut, 30, l), { got: [29], err: 1 });
  assert.ok(eyeJudge(cut, 30, [-500, 0, -500, 1000]).err >= 30, "повз стіл — нуль або все");
  const split: EyeTask = { kind: "split", item: "x", title: "", target: 25, rings: SQUARE, parts: 4, center: [500, 500] };
  assert.equal(eyeJudge(split, 25, [270, 0, 180, 90]).err, 0);
  assert.equal(eyeClean(cut, [1, 1, 5, 5]), null, "закоротка лінія");
  assert.equal(eyeClean(cut, [1, 2, 3]), null);
  assert.equal(eyeClean(cut, [1, 2, 3, Number.NaN]), null);
  assert.deepEqual(eyeClean({ ...cut, kind: "guess" }, [140]), [100]);
});

test("партія: найточніший бере найбільше, рахунок міняється разом із ТВ, вісім раундів", () => {
  const { f, act } = setup(["Оля", "Петро", "Марта"], "cut,rope");
  for (let r = 1; r <= EYE.rounds; r++) {
    f.until("work");
    assert.equal(f.pub.round, r);
    const t = f.pub.task!;
    const put = (id: string, off: number) => act(id, { t: "set", v: t.kind === "cut" ? eyeSolve(t.rings, 40, t.target! + off) : [(t.target! + off) / 100] });
    put("p0", 6);
    put("p1", 0);
    for (const id of ["p0", "p1", "p2"]) act(id, { t: "lock" });
    assert.deepEqual(f.pub.done, ["p0", "p1"], "без розрізу фіксувати нічого");
    const was = f.scores.p1 ?? 0;
    f.until("reveal");
    assert.equal(f.scores.p1 ?? 0, was, "до показу рахунок не міняється");
    const [a, b, c] = f.pub.reveal!.results;
    assert.deepEqual([a.id, a.points, b.id, c.id, c.points], ["p1", EYE.best + EYE.exact, "p0", "p2", 0]);
    f.until(r === EYE.rounds ? "final" : "work");
    assert.equal(f.scores.p1, was + EYE.best + EYE.exact);
  }
  assert.ok(f.pub.awards.some((a) => a.id === "eye" && a.playerId === "p1"));
  assert.ok(f.pub.awards.some((a) => a.id === "generous" && a.playerId === "p0"));
});

test("парі на похибку: плюс або мінус, після фіксації не передумати", () => {
  const { f, act } = setup(["Оля", "Петро"], "cut");
  f.until("work");
  const t = f.pub.task!;
  act("p0", { t: "bet", bet: 2 });
  act("p0", { t: "set", v: eyeSolve(t.rings, 10, t.target!) });
  act("p0", { t: "lock" });
  act("p0", { t: "bet", bet: 0 });
  act("p1", { t: "bet", bet: 9 });
  act("p1", { t: "bet", bet: 1 });
  act("p1", { t: "set", v: eyeSolve(t.rings, 10, t.target! + 5) });
  f.until("reveal");
  const [a, b] = f.pub.reveal!.results;
  assert.deepEqual([a.bet, a.betWon, a.points], [2, true, EYE.best + EYE.exact + EYE_BETS[2].win]);
  assert.deepEqual([b.bet, b.betWon], [1, false]);
  assert.equal(b.points, Math.round((EYE.rest * Math.exp(-b.err / EYE.fade)) / 10) * 10 - EYE_BETS[1].lose);
});

test("налив: назад не виллєш, через край — нуль; «скільки тут» не видає відповіді", () => {
  const { f, act, target } = setup(["Оля", "Петро"], "pour,guess");
  f.until("work");
  act("p0", { t: "set", v: [40] });
  act("p0", { t: "set", v: [20] });
  assert.deepEqual(f.priv.p0.v, [40]);
  act("p1", { t: "set", v: [108] });
  f.until("reveal");
  const by = Object.fromEntries(f.pub.reveal!.results.map((r) => [r.id, r]));
  assert.equal(by.p1.points, 0);
  f.until("work");
  assert.equal(f.pub.task!.kind, "guess");
  assert.equal(f.pub.task!.target, null);
  act("p0", { t: "set", v: [target()] });
  f.until("reveal");
  assert.equal(f.pub.reveal!.results[0].err, 0);
});

test("напасті: темрява з часом, гості — коротше й дорожче; у «Кухні в диму» щораунду", () => {
  const { f, act } = setup(["Оля", "Петро"], "cut", "dark,rush");
  f.until("work");
  f.until("reveal");
  f.until("twist");
  assert.equal(f.pub.task, null);
  f.until("work");
  assert.ok(f.pub.darkAt! > f.pub.serverNow);
  f.until("reveal");
  f.until("twist");
  f.until("work");
  assert.equal(f.pub.timer!.duration, EYE_TIMING.rush);
  act("p0", { t: "set", v: eyeSolve(f.pub.task!.rings, 10, f.pub.task!.target!) });
  f.until("reveal");
  assert.equal(f.pub.reveal!.results[0].points, (EYE.best + EYE.exact) * 1.5);

  delete process.env.EYE_TWISTS;
  const w = fakeContext<EyePublic, EyePrivate>(["Оля", "Петро"]);
  new EyeGame({ ...w.ctx, mode: "wild" }).start();
  w.until("work");
  for (let r = 2; r <= EYE.rounds; r++) {
    w.until("twist");
    assert.ok(w.pub.twist, `раунд ${r}`);
    w.until("work");
  }
});

test("Западліст зсуває лише незафіксований розріз", () => {
  const { f, act, game } = setup(["Оля", "Петро"], "cut");
  f.until("work");
  assert.equal(game.albatross(), null);
  const t = f.pub.task!;
  act("p0", { t: "set", v: eyeSolve(t.rings, 10, t.target!) });
  assert.equal(game.albatross()!.phone, "p0");
  f.advance(ALB_CONTACT_MS + 10);
  assert.ok(eyeJudge(t, t.target!, f.priv.p0.v!).err > 2);
  act("p0", { t: "lock" });
  assert.equal(game.albatross(), null);
});
