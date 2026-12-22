import { test } from "node:test";
import assert from "node:assert/strict";
import {
  NIGHT_FLAMES,
  NIGHT_HIDEOUTS,
  NIGHT_POINTS,
  NIGHT_ROOMS,
  NIGHT_YARD_H,
  NIGHT_YARD_W,
  nightBroomX,
  nightClock,
  nightDistances,
  type NightPrivate,
  type NightPublic,
  type NightRoomKind,
  type NightTrialKind,
} from "@vechirka/shared";
import { NightGame, NIGHT_TIMING } from "../src/games/night/NightGame.ts";
import { givesAway, judge, makeTrial, TRIAL_KINDS, type TrialEnv } from "../src/games/night/trials.ts";
import { makeYard, moveYard, type Yard } from "../src/games/night/yard.ts";
import { NIGHT_FINAL_CATEGORIES, NIGHT_QUESTIONS } from "../src/games/night/content.ts";
import { NIGHT_DOUBLE_WORDS } from "../src/games/night/scenes.ts";
import { fakeContext } from "./fakeContext.ts";

const rng = (seed = 7) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

function env(now = { t: 0 }, ghosts: string[] = [], seed = 7): TrialEnv {
  return { now: () => now.t, random: rng(seed), ghost: (id) => ghosts.includes(id), fortune: () => ({ text: "Скільки?", unit: "%", answer: 50 }) };
}

/** Випробування з керованим годинником: act — дії в момент початку введення */
function play(kind: NightTrialKind, ids: string[], ghosts: string[] = [], seed = 7) {
  const now = { t: 1000 };
  const t = makeTrial(kind, ids, env(now, ghosts, seed));
  t.begin();
  now.t = t.inputAt;
  return { t: t as any, now };
}

test("контент: питання, слова й пари для двійника", () => {
  assert.ok(NIGHT_QUESTIONS.length >= 150, `${NIGHT_QUESTIONS.length}`);
  assert.equal(new Set(NIGHT_QUESTIONS.map((q) => q.id)).size, NIGHT_QUESTIONS.length);
  for (const q of NIGHT_QUESTIONS) assert.ok(q.wrong.length === 3 && !q.wrong.includes(q.answer) && new Set(q.wrong).size === 3, q.id);
  for (const c of NIGHT_FINAL_CATEGORIES) assert.ok(c.yes.length === 8 && c.no.length === 8 && !c.yes.some((w) => c.no.includes(w)), c.id);
  for (const p of NIGHT_DOUBLE_WORDS) {
    for (const h of p.hintsA) assert.ok(!givesAway(h, p.a) && h.length <= 28, `${p.a}: ${h}`);
    for (const h of p.hintsB) assert.ok(!givesAway(h, p.b) && h.length <= 28, `${p.b}: ${h}`);
  }
  for (const k of TRIAL_KINDS) assert.ok(NIGHT_ROOMS[k].rule);
  assert.deepEqual([nightClock(1), nightClock(3), nightClock(7)], ["22:00", "00:00", "04:00"]);
});

test("суддя: хто не зіграв — схибив; ідеальні в безпеці; у великій компанії карають двох", () => {
  const o = { lowerBetter: true, perfect: (v: number) => v === 0, solo: (v: number) => v <= 1 };
  assert.deepEqual(judge(["a", "b", "c"], new Map([["a", 1], ["b", 3]]), o), ["c", "b"], "той, хто пішов, не рятує найгіршого");
  assert.deepEqual(judge(["a", "b", "c"], new Map([["a", 0], ["b", 3], ["c", 3]]), o), ["b", "c"]);
  assert.deepEqual(judge(["a", "b"], new Map([["a", 0], ["b", 0]]), o), []);
  assert.deepEqual(judge(["a"], new Map([["a", 1]]), o), []);
  assert.deepEqual(judge(["a"], new Map([["a", 2]]), o), ["a"]);
  const six = ["a", "b", "c", "d", "e", "f"];
  assert.deepEqual(judge(six, new Map(six.map((id, i) => [id, i])), o), ["e", "f"]);
});

test("випробування: пам'ять, лічба, вибір", () => {
  let { t } = play("mirror", ["a", "b"]);
  t.act("a", { seq: t.seq });
  t.act("b", { seq: [...t.seq].reverse().map((x: number) => (x + 1) % 6) });
  assert.deepEqual(t.resolve().losers, ["b"]);
  ({ t } = play("cats", ["a", "b", "c"]));
  t.act("a", { n: t.cats });
  t.act("b", { n: t.cats + 1 });
  t.act("c", { n: t.cats + 5 });
  assert.deepEqual([t.resolve().losers, t.resolve().best], [["c"], "a"]);
  assert.equal(t.tv("input").scene, undefined, "під час відповіді котів не видно");
  ({ t } = play("spiders", ["a", "b"]));
  t.act("a", { cells: t.spiders });
  t.act("b", { cells: [0] });
  assert.deepEqual(t.resolve().losers, ["b"]);
  ({ t } = play("chest", ["a", "b", "c"]));
  const free = [1, 2, 3].filter((n) => n !== t.gapka);
  t.act("a", { n: free[0] });
  t.act("b", { n: free[0] });
  t.act("c", { n: free[1] });
  assert.deepEqual(t.resolve().losers, ["a", "b"]);
  ({ t } = play("backwards", ["a", "b"]));
  t.act("a", { text: [...t.word].reverse().join("").toLowerCase() });
  t.act("b", { text: t.word });
  assert.deepEqual(t.resolve().losers, ["b"]);
  ({ t } = play("fortune", ["a", "b"]));
  t.act("a", { n: "50" });
  t.act("b", { n: "80" });
  assert.deepEqual(t.resolve().losers, ["b"]);
  ({ t } = play("paths", ["a", "b", "c"]));
  for (const id of ["a", "b"]) t.act(id, { n: (t.gapka + 1) % 3 });
  t.act("c", { n: (t.gapka + 2) % 3 });
  assert.deepEqual(t.resolve().losers, ["a", "b"]);
});

test("випробування: реакція й швидкість", () => {
  let { t, now } = play("candle", ["a", "b"]);
  now.t = t.inputAt + 7100;
  t.act("a", { t: now.t });
  now.t = t.inputAt + 9000;
  t.act("b", { t: now.t });
  assert.deepEqual(t.resolve().losers, ["b"]);
  ({ t, now } = play("broom", ["a", "b"]));
  let at = t.inputAt;
  while (Math.abs(nightBroomX(t.broom, at) - t.broom.chimney) > 0.01) at++;
  now.t = at;
  t.act("a", { t: at });
  now.t = at + 500;
  t.act("b", { t: now.t });
  assert.deepEqual(t.resolve().losers, ["b"]);
  ({ t, now } = play("keys", ["a", "b"]));
  for (let r = 0; r < 6; r++) {
    now.t = t.inputAt + r * t.window + 300;
    t.act("a", { key: t.lit[r], t: now.t });
    now.t += 500;
    t.act("b", { key: t.lit[r], t: now.t });
  }
  assert.deepEqual(t.resolve().losers, ["b"]);
  ({ t, now } = play("spin", ["a", "b"]));
  now.t = t.inputAt + 1000;
  t.act("a", { n: 999 });
  assert.ok(t.counts.get("a") <= 20, "не швидше за людину");
});

test("котячий суд: голосують усі, але віддають лише живих; ніхто не проголосував — кіт іде голодний", () => {
  const { t } = play("court", ["a", "b", "g"], ["g"]);
  t.act("g", { pick: "g" });
  assert.equal(t.submitted.size, 0);
  t.act("g", { pick: "a" });
  t.act("b", { pick: "a" });
  t.act("a", { pick: "b" });
  const o = t.resolve();
  assert.deepEqual([o.losers, o.passed], [["a"], ["b", "g"]]);
  assert.deepEqual(play("court", ["a", "b"]).t.resolve().losers, []);
});

test("завмри: ходити можна лише поки очі заплющені", () => {
  const { t, now } = play("hush", ["wise", "rash"]);
  let caught = false;
  t.act("rash", { hold: true });
  let holding = false;
  while (now.t < t.endsAt) {
    now.t += 100;
    const want = t.eyes(now.t) === "shut";
    if (want !== holding && t.canAct("wise")) t.act("wise", { hold: (holding = want) });
    t.tick();
    caught ||= t.tv().hush.caught.includes("rash");
    assert.ok(!t.tv().hush.caught.includes("wise"));
  }
  assert.ok(caught);
  const o = t.resolve();
  assert.ok(!o.losers.includes("wise"), JSON.stringify(o.results));
  assert.ok(o.losers.includes("rash"), JSON.stringify(o.results));
});

test("сховайся: підказки правдиві, у тісній схованці знаходять, духи ведуть шукача", () => {
  for (let seed = 1; seed < 40; seed++) {
    const { t, now } = play("hide", ["a", "b", "c", "d", "g"], ["g"], seed);
    const hints = ["a", "b", "c", "d"].map((id) => t.phone(id).hint);
    assert.equal(t.phone("g").role, "ghost");
    const safe = hints.find((h) => h.safe).place;
    const bad = hints.find((h) => !h.safe).place;
    t.act("a", { n: safe });
    t.act("b", { n: bad });
    assert.ok(t.next());
    assert.equal(t.next(), false);
    now.t = t.endsAt;
    const o = t.resolve();
    assert.ok(o.losers.includes("b") && o.losers.includes("c") && !o.losers.includes("a"), `зерно ${seed}`);
    // Те саме безпечне місце, але втрьох — або туди вказав дух
    for (const crowd of [true, false]) {
      const again = play("hide", ["a", "b", "c", "d", "g"], ["g"], seed).t;
      for (const id of crowd ? ["a", "b", "c"] : ["a"]) again.act(id, { n: safe });
      if (!crowd) again.act("g", { n: safe });
      again.next();
      assert.ok(again.resolve().losers.includes("a"));
      if (!crowd) assert.ok(again.resolve().passed.includes("g"));
    }
  }
  assert.equal(NIGHT_HIDEOUTS.length, 6);
});

test("сховайся: на екрані не видно знайдених, поки не відчинилися дверцята", () => {
  const { t, now } = play("hide", ["a", "b", "c"]);
  for (const id of ["a", "b", "c"]) for (let n = 0; n < 1; n++) t.act(id, { n: t.danger[1] });
  t.next();
  now.t = t.inputAt;
  assert.ok(t.tv("input").hide.checks.every((c: any) => !c.found.length));
  assert.equal(t.tv("input").hide.checks.length, 1, "наступне місце — таємниця");
  now.t = t.endsAt;
  assert.ok(t.tv("input").hide.checks.some((c: any) => c.found.length === 3));
});

test("двійник: своє слово писати не можна; викрили — гасне двійник, ні — невинний", () => {
  for (const caught of [true, false]) {
    const { t } = play("double", ["a", "b", "c", "d"]);
    const who = t.who as string;
    const rest = ["a", "b", "c", "d"].filter((x) => x !== who);
    assert.notEqual(t.phone(who).word, t.phone(rest[0]).word);
    assert.equal(t.phone(rest[1]).word, t.phone(rest[0]).word);
    t.act(rest[0], { text: t.phone(rest[0]).word });
    assert.equal(t.submitted.size, 0);
    t.act(rest[0], { text: "щось" });
    assert.equal(t.tv("input").double, undefined);
    t.next();
    assert.equal(t.tv("input").double.who, undefined, "до підсумку не видно, хто двійник");
    for (const id of rest) t.act(id, { pick: caught ? who : id === rest[0] ? rest[1] : rest[0] });
    t.act(who, { pick: rest[0] });
    const o = t.resolve();
    assert.deepEqual(o.losers, caught ? [who] : [rest[0]]);
    assert.equal(o.passed.includes(who), !caught);
  }
});

test("подвір'я: з кожного місця можна дійти; кроків до воріт — на кілька ходів", () => {
  for (let seed = 1; seed < 300; seed++) {
    const y = makeYard(["a", "b", "c", "d", "e", "f", "g", "h"], ["x", "z"], rng(seed));
    const d = nightDistances(y.cells, y.gate);
    for (const id of "abcdefgh") {
      const [px, py] = y.pos[id];
      assert.ok(d[py][px] >= NIGHT_YARD_W - 1 && d[py][px] <= NIGHT_YARD_W + 9, `зерно ${seed}: ${d[py][px]}`);
    }
    assert.equal(y.lanterns.length, 5);
    assert.equal(y.cells.length, NIGHT_YARD_H);
    assert.equal(y.cells[y.mara[1]][y.mara[0]], ".");
  }
});

const field = (pos: Yard["pos"], mara: [number, number] = [14, 0]): Yard => ({ cells: Array(7).fill(".".repeat(15)), gate: [14, 3], grave: [7, 0], mara, lanterns: [], pos, out: [] });

test("подвір'я: ворота, свічки, дух забирає життя, Мара гасить вогник, часник рятує", () => {
  let y = field({ a: [12, 3], b: [0, 0] });
  y.lanterns = [[1, 0]];
  let folk = { flames: { a: 1, b: 3 } as Record<string, number>, garlic: new Set<string>() };
  let ev = moveYard(y, new Map([["a", ["r", "r", "r"]], ["b", ["r"]]]), folk, 0).flatMap((f) => f.events);
  assert.deepEqual(ev, [{ t: "lantern", id: "b" }, { t: "gate", id: "a" }]);
  assert.deepEqual([y.out, y.pos.a, y.lanterns], [["a"], undefined, []]);

  // Дух і живий ідуть назустріч: мінються місцями — і все одно зустрілись
  y = field({ a: [4, 3], g: [5, 3] });
  folk = { flames: { a: 2, g: 0 }, garlic: new Set() };
  ev = moveYard(y, new Map([["a", ["r"]], ["g", ["l"]]]), folk, 0).flatMap((f) => f.events);
  assert.deepEqual(ev, [{ t: "swap", ghost: "g", id: "a" }]);
  assert.deepEqual([folk.flames, y.pos.a], [{ a: 0, g: 2 }, [7, 0]]);

  y = field({ a: [4, 3], g: [5, 3] });
  folk = { flames: { a: 2, g: 0 }, garlic: new Set(["a"]) };
  ev = moveYard(y, new Map([["g", ["l"]]]), folk, 0).flatMap((f) => f.events);
  assert.deepEqual([ev, folk.flames.a, folk.garlic.size], [[{ t: "garlic", id: "a" }], 2, 0]);

  y = field({ a: [4, 3] }, [6, 3]);
  folk = { flames: { a: 2 }, garlic: new Set() };
  ev = moveYard(y, new Map(), folk, 2).flatMap((f) => f.events);
  assert.deepEqual(ev, [{ t: "hit", id: "a", dead: false }], "двічі за хід не чіпає");
  assert.equal(folk.flames.a, 1);
  assert.ok(Math.abs(y.mara[0] - 4) + Math.abs(y.mara[1] - 3) >= 6, "після нападу відступає");
});

function game(names: string[], rooms: NightRoomKind[], hours = rooms.length, omens = false) {
  const f = fakeContext<NightPublic, NightPrivate>(names);
  const g = new NightGame(f.ctx, rooms, hours, omens);
  g.start();
  return { f, g, inner: g as any };
}

test("години: двері обирає більшість, духи чують правду, кімнати не повторюються", () => {
  const { f, g, inner } = game(["Оля", "Петро", "Марта"], [], 5);
  const seen: string[] = [];
  for (let h = 1; h <= 5; h++) {
    f.until("doors");
    assert.equal(f.pub.hour, h);
    assert.equal(f.pub.doors.length, 3);
    assert.equal(f.pub.room, null, "що за дверима — невідомо");
    assert.ok(f.priv.p0.whisper);
    const doors = [...inner.doors];
    g.onAction("p0", { type: "door", index: 2 });
    g.onAction("p1", { type: "door", index: 2 });
    f.until("enter");
    assert.equal(f.pub.room, doors[2]);
    assert.ok(!seen.includes(f.pub.room!));
    seen.push(f.pub.room!);
    inner.flames.p2 = 0;
  }
  f.until("yardIntro");
  g.dispose();
});

test("вогники: помилка гасить один, часник рятує раз, останнього живого милують", () => {
  const { f, g, inner } = game(["Оля", "Петро", "Марта"], ["stranger", "stranger", "stranger", "stranger", "stranger"]);
  const round = (right: string[]) => {
    for (let i = 0; i < 3; i++) {
      f.until("question");
      const c = inner.question.correct;
      for (const p of f.players) g.onAction(p.id, { type: "answer", index: right.includes(p.id) ? c : (c + 1) % 4 });
      f.until("reveal");
    }
    f.until("verdict");
  };
  round(["p0"]);
  assert.deepEqual(f.pub.flames, { p0: NIGHT_FLAMES, p1: NIGHT_FLAMES - 1, p2: NIGHT_FLAMES - 1 });
  assert.equal(f.pub.verdict!.garlic, "p0");
  assert.equal(f.scores.p0, 3 * NIGHT_POINTS.answer + NIGHT_POINTS.pass);
  f.until("doors");
  round([]);
  assert.deepEqual(f.pub.verdict!.saved, ["p0"]);
  assert.deepEqual(f.pub.flames, { p0: 3, p1: 1, p2: 1 });
  f.until("doors");
  round(["p0"]);
  assert.deepEqual(f.pub.verdict!.died, ["p1", "p2"]);
  inner.flames.p0 = 1;
  inner.garlic.clear();
  f.until("doors");
  round(["p1"]);
  assert.equal(f.pub.verdict!.pardoned, "p0");
  assert.equal(f.pub.flames.p0, 1);
  assert.equal(f.pub.sparks.p1, 1);
  f.until("doors");
  round(["p1"]);
  assert.deepEqual(f.pub.verdict!.revived, ["p1"], "дві іскри — і дух знову живий");
  assert.equal(f.pub.flames.p1, 1);
  g.dispose();
});

test("прикмети: сова подвоює бали, кіт і чужий погляд коштують двох вогників", () => {
  for (const omen of ["owl", "cat", "eye"] as const) {
    const { f, g, inner } = game(["Оля", "Петро", "Марта"], ["chest"]);
    f.until("enter");
    inner.omen = omen;
    if (omen === "eye") inner.marked = "p1";
    f.until("trial");
    const n = [1, 2].find((x) => x !== inner.trial.gapka)!;
    g.onAction("p0", { type: "trial", value: { n } });
    f.until("verdict");
    assert.equal(f.scores.p0, NIGHT_POINTS.pass * (omen === "owl" ? 2 : 1));
    assert.equal(f.pub.flames.p1, NIGHT_FLAMES - (omen === "owl" ? 1 : 2));
    assert.equal(f.pub.flames.p2, NIGHT_FLAMES - (omen === "cat" ? 2 : 1));
    g.dispose();
  }
});

test("жодна кімната не зависає, навіть якщо ніхто нічого не робить; фінал настає", () => {
  for (const kind of Object.keys(NIGHT_ROOMS) as NightRoomKind[]) {
    const { f, g } = game(["Оля", "Петро", "Марта"], [kind], 1);
    f.until("verdict");
    f.until("yardIntro");
    f.until("final");
    g.dispose();
  }
});

test("подвір'я: план можна міняти до «Іти», а дійшов — бали за місце", () => {
  const { f, g, inner } = game(["Оля", "Петро", "Марта"], ["paths"], 1);
  f.until("plan");
  inner.yard = field({ p0: [11, 3], p1: [0, 0], p2: [0, 6] }, [14, 0]);
  const base = f.scores.p0 ?? 0;
  g.onAction("p0", { type: "plan", steps: ["l"] });
  g.onAction("p0", { type: "plan", steps: ["r", "r", "r", "r", "x"], done: true });
  g.onAction("p0", { type: "plan", steps: ["l"] });
  f.advance(NIGHT_TIMING.plan + 10);
  assert.equal(f.pub.phase, "move");
  assert.deepEqual(f.pub.yard!.out, ["p0"]);
  assert.equal(f.scores.p0 - base, NIGHT_POINTS.gate[0]);
  f.until("final");
  assert.ok(f.pub.awards.some((a) => a.id === "gate" && a.playerId === "p0"));
  g.dispose();
});
