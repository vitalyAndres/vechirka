import { test } from "node:test";
import assert from "node:assert/strict";
import { JK_LEVELS, JK_POINTS, JK_REPAIR_HAND, JUNK, jkHandSize, jkPrepare, type JkFrame, type JkItem, type JkKind, type JkPrivate, type JkPublic, type JkPt } from "@vechirka/shared";
import { JunkSim } from "../src/games/junk/sim.ts";
import { JK_TIMING, JunkGame } from "../src/games/junk/JunkGame.ts";
import { fakeContext } from "./fakeContext.ts";

function rng(seed: number) {
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
}

/** Предмети з чернеток, як їх ставили б гравці по черзі */
function build(level: number, parts: [JkKind, JkPt, JkPt?][], owners = ["p0", "p1"]) {
  const L = JK_LEVELS[level];
  const items: JkItem[] = [];
  parts.forEach(([kind, a, b], i) => {
    const r = jkPrepare(L, items, { kind, a, b });
    assert.ok(!("error" in r), `${kind} ${a} ${b}: ${"error" in r ? r.error : ""}`);
    if ("item" in r) items.push({ ...r.item, id: i + 1, owner: owners[i % owners.length] });
  });
  return items;
}

function simulate(level: number, items: JkItem[], seconds = 30) {
  const sim = new JunkSim(JK_LEVELS[level], items, rng(7));
  const events: number[] = [];
  let out = null;
  for (let i = 0; i < seconds * 60 && !out; i++) {
    out = sim.step(1 / 60);
    for (const e of sim.readEvents()) events.push(e[0]);
  }
  return { sim, out, events };
}

const TRUSS: [JkKind, JkPt, JkPt?][] = [
  ["beam", [14, 8], [18, 8]],
  ["beam", [18, 8], [22, 8]],
  ["beam", [14, 5], [18, 8]],
  ["beam", [22, 5], [18, 8]],
];

test("розміщення: кінці прилипають до болтів, задовгу балку обрізано, пружина без опори й балка в землі — помилки", () => {
  const L = JK_LEVELS[0];
  const r = jkPrepare(L, [], { kind: "beam", a: [14.3, 8.4], b: [18, 8] });
  assert.ok("item" in r);
  if ("item" in r) {
    assert.deepEqual(r.item.a, [14, 8]);
    assert.deepEqual(r.snaps, [true, false]);
  }
  const long = jkPrepare(L, [], { kind: "beam", a: [14, 8], b: [24, 8] });
  assert.ok("item" in long && Math.abs(long.item.b![0] - (14 + JUNK.beamMax)) < 0.01);
  const items = build(0, [["beam", [14, 8], [18, 8]]]);
  // Кінець нової балки прилипає до кінця попередньої
  const next = jkPrepare(L, items, { kind: "beam", a: [18.4, 8.3], b: [22, 8] });
  assert.ok("item" in next && next.item.a[0] === 18 && next.item.a[1] === 8);
  const spring = jkPrepare(L, items, { kind: "spring", a: [14, 5], b: [17, 6] });
  assert.ok("error" in spring);
  assert.ok("error" in jkPrepare(L, [], { kind: "beam", a: [11, 3], b: [13, 6] }), "балка в землі");
  assert.ok("error" in jkPrepare(L, [], { kind: "crate", a: [30, 10] }), "за межами майданчика");
  assert.ok("error" in jkPrepare(L, [], { kind: "beam", a: [15, 8], b: [15.5, 8] }), "закоротка");
});

test("міст: без мосту візок падає, плоский настил тріщить, ферма з трикутників довозить", () => {
  const none = simulate(0, []);
  assert.equal(none.out?.ok, false);
  assert.equal(none.out?.reason, "fell");

  const flat = simulate(0, build(0, [["beam", [14, 8], [18, 8]], ["beam", [18, 8], [22, 8]]]));
  assert.equal(flat.out?.ok, false);
  assert.ok(flat.events.includes(1), "вузли тріщать");
  assert.ok(flat.out?.weak === "p0" || flat.out?.weak === "p1");

  const truss = simulate(0, build(0, TRUSS));
  assert.equal(truss.out?.ok, true);
  assert.equal(truss.out?.reason, "goal");
  assert.equal(truss.sim.intactBy("p0"), 2);
});

test("вежа: без опори сейф падає, вежа з балок тримає 10 секунд; кадри містять усі предмети", () => {
  const none = simulate(1, []);
  assert.equal(none.out?.ok, false);
  assert.equal(none.out?.reason, "dropped");
  assert.equal(none.out?.progress, 0);

  const items = build(1, [
    ["beam", [18, 2], [18, 6.6]],
    ["beam", [22, 2], [22, 6.6]],
    ["beam", [18, 6.6], [22, 6.6]],
    ["crate", [24, 3]],
    ["fan", [14, 4]],
  ]);
  const res = simulate(1, items);
  assert.equal(res.out?.ok, true);
  assert.equal(res.out?.reason, "held");
  assert.ok(res.sim.time >= JUNK.hold);
  const snap = res.sim.snapshot();
  assert.equal(snap.o.length, items.length);
  assert.equal(snap.c.length, 1, "сейф");
});

test("гра: роздача, розміщення з помилками й «забрати», готовність, вдалий міст і бали", () => {
  const f = fakeContext<JkPublic, JkPrivate>(["Оля", "Петро"]);
  const game = new JunkGame(f.ctx);
  game.start();
  f.until("build");
  assert.equal(f.pub.level.id, "gap");
  assert.equal(f.priv.p0.hand.length, jkHandSize(2));
  assert.ok(f.priv.p0.hand.filter((k) => k === "beam").length >= 4);

  // Помилка: балка в землі
  game.onAction("p0", { t: "place", kind: "beam", a: [11, 3], b: [13, 6] });
  assert.ok(f.priv.p0.error?.text);
  assert.equal(f.pub.items.length, 0);
  // Поставити й забрати
  game.onAction("p0", { t: "place", kind: "beam", a: [15, 9], b: [17, 9] });
  assert.equal(f.pub.items.length, 1);
  assert.equal(f.pub.hands.p0.left, jkHandSize(2) - 1);
  game.onAction("p0", { t: "undo" });
  assert.equal(f.pub.items.length, 0);
  assert.equal(f.priv.p0.hand.length, jkHandSize(2));
  // Чужу деталь забрати не можна
  game.onAction("p1", { t: "place", kind: "beam", a: [18, 8], b: [22, 8] });
  game.onAction("p0", { t: "undo" });
  assert.equal(f.pub.items.length, 1);

  game.onAction("p0", { t: "place", kind: "beam", a: [14, 8], b: [18, 8] });
  game.onAction("p0", { t: "place", kind: "beam", a: [14, 5], b: [18, 8] });
  game.onAction("p1", { t: "place", kind: "beam", a: [22, 5], b: [18, 8] });
  assert.equal(f.pub.items.length, 4);
  game.onAction("p0", { t: "ready", on: true });
  assert.equal(f.pub.phase, "build");
  game.onAction("p1", { t: "ready", on: true });
  assert.equal(f.pub.phase, "sim");

  f.until("result");
  assert.equal(f.pub.outcome?.ok, true);
  const frame = f.frames[f.frames.length - 1] as JkFrame;
  assert.equal(frame.r, 1);
  assert.equal(frame.o.length, 4);
  assert.equal(frame.c.length, 3, "корпус і два колеса");
  const spare = jkHandSize(2) - 2;
  assert.equal(f.scores.p0, JK_POINTS.success + 2 * JK_POINTS.part + spare * JK_POINTS.spare);
  assert.deepEqual(f.pub.history, [{ level: "gap", ok: true, progress: 1 }]);

  // Наступний рівень — вежа, з новими деталями
  f.until("build");
  assert.equal(f.pub.level.id, "safe");
  assert.equal(f.pub.attempt, 1);
  assert.equal(f.pub.items.length, 0);
  assert.equal(f.priv.p0.hand.length, jkHandSize(2));
  game.dispose();
});

test("невдача дає другу спробу з доданими деталями; після другої — наступний рівень і нагороди в кінці", () => {
  const f = fakeContext<JkPublic, JkPrivate>(["Оля", "Петро", "Іра"]);
  const game = new JunkGame(f.ctx);
  game.start();
  f.until("build");
  // Плоский настил — тріщить
  game.onAction("p0", { t: "place", kind: "beam", a: [14, 8], b: [18, 8] });
  game.onAction("p1", { t: "place", kind: "beam", a: [18, 8], b: [22, 8] });
  for (const id of ["p0", "p1", "p2"]) game.onAction(id, { t: "ready", on: true });
  f.until("result");
  assert.equal(f.pub.outcome?.ok, false);
  assert.equal(f.scores.p0 ?? 0, 0, "за першу невдалу спробу балів немає");
  f.until("level");
  assert.equal(f.pub.attempt, 2);
  f.until("build");
  assert.equal(f.pub.items.length, 2, "конструкція лишається");
  const size = jkHandSize(3);
  assert.equal(f.priv.p0.hand.length, size - 1 + JK_REPAIR_HAND);
  assert.equal(f.pub.hands.p2.total, size + JK_REPAIR_HAND);
  // Старі деталі не забрати
  game.onAction("p0", { t: "undo" });
  assert.equal(f.pub.items.length, 2);
  // Ремонт: підпори
  game.onAction("p0", { t: "place", kind: "beam", a: [14, 5], b: [18, 8] });
  game.onAction("p2", { t: "place", kind: "beam", a: [22, 5], b: [18, 8] });
  for (const id of ["p0", "p1", "p2"]) game.onAction(id, { t: "ready", on: true });
  f.until("result");
  assert.equal(f.pub.outcome?.ok, true);
  assert.ok(f.scores.p0 >= JK_POINTS.success / 2);

  // Решта рівнів — нічого не будуємо
  for (let lvl = 1; lvl < JK_LEVELS.length; lvl++) {
    for (let k = 0; k < 2; k++) {
      f.until("build");
      for (const id of ["p0", "p1", "p2"]) game.onAction(id, { t: "ready", on: true });
      f.until("result");
      assert.equal(f.pub.outcome?.ok, false);
    }
  }
  f.until("over");
  assert.equal(f.pub.history.length, JK_LEVELS.length);
  assert.ok(f.pub.awards.some((a) => a.id === "engineer"));
  assert.ok(f.pub.awards.some((a) => a.id === "weak"));
  f.advance(JK_TIMING.over + 100);
  assert.equal(f.pub.phase, "final");
  game.dispose();
});

test("офлайн-гравець не тримає будівництво; таймер будівництва сам запускає перевірку", () => {
  const f = fakeContext<JkPublic, JkPrivate>(["Оля", "Петро"]);
  const game = new JunkGame(f.ctx);
  game.start();
  f.until("build");
  f.players[1].connected = false;
  game.onConnectionChange();
  game.onAction("p0", { t: "ready", on: true });
  assert.equal(f.pub.phase, "sim");
  f.until("result");
  f.until("build");
  assert.equal(f.pub.attempt, 2);
  f.players[1].connected = true;
  game.onConnectionChange();
  f.advance(JK_TIMING.repair + 100);
  assert.equal(f.pub.phase, "sim");
  game.dispose();
});

test("складні рівні: слабкі конструкції падають, укріплені — проходять", () => {
  const at = (id: string) => JK_LEVELS.findIndex((l) => l.id === id);
  const cases: { id: string; weak: [JkKind, JkPt, JkPt?][]; strong: [JkKind, JkPt, JkPt?][] }[] = [
    {
      id: "climb",
      weak: [["beam", [13, 7], [17, 8]], ["beam", [17, 8], [21, 9]], ["beam", [21, 9], [25, 10]]],
      strong: [["beam", [13, 7], [17, 8]], ["beam", [17, 8], [21, 9]], ["beam", [21, 9], [25, 10]], ["beam", [13, 4], [17, 8]], ["beam", [25, 6.5], [21, 9]]],
    },
    {
      id: "gusty",
      weak: [["beam", [17, 2], [17, 7.5]], ["beam", [23, 2], [23, 7.5]], ["beam", [17, 7.5], [17, 9.6]], ["beam", [23, 7.5], [23, 9.6]], ["beam", [17, 9.6], [23, 9.6]]],
      strong: [
        ["beam", [17, 2], [17, 7.5]], ["beam", [23, 2], [23, 7.5]], ["beam", [17, 7.5], [23, 7.5]], ["beam", [20, 2], [17, 7.5]],
        ["beam", [20, 2], [23, 7.5]], ["beam", [17, 7.5], [17, 9.6]], ["beam", [23, 7.5], [23, 9.6]], ["beam", [17, 9.6], [23, 9.6]],
      ],
    },
    {
      id: "abyss",
      weak: [["beam", [11, 9], [15, 9]], ["beam", [15, 9], [20, 9]], ["beam", [20, 9], [25, 9]], ["beam", [25, 9], [29, 9]], ["beam", [11, 6], [15, 9]], ["beam", [29, 6], [25, 9]]],
      strong: [
        ["beam", [11, 9], [15, 9]], ["beam", [15, 9], [20, 9]], ["beam", [20, 9], [25, 9]], ["beam", [25, 9], [29, 9]], ["beam", [11, 6], [15, 9]], ["beam", [29, 6], [25, 9]],
        ["beam", [11, 3], [15, 9]], ["beam", [29, 3], [25, 9]], ["beam", [15, 9], [20, 6]], ["beam", [25, 9], [20, 6]], ["beam", [20, 6], [20, 9]],
      ],
    },
    {
      id: "storm",
      weak: [["beam", [18.5, 2], [18.5, 7]], ["beam", [21.5, 2], [21.5, 7]], ["beam", [18.5, 7], [21.5, 7]], ["beam", [18.5, 7], [18.5, 10]], ["beam", [21.5, 7], [21.5, 10]], ["beam", [18.5, 10], [21.5, 10]]],
      strong: [
        ["beam", [16, 2], [18.5, 7]], ["beam", [24, 2], [21.5, 7]], ["beam", [18.5, 2], [18.5, 7]], ["beam", [21.5, 2], [21.5, 7]],
        ["beam", [18.5, 7], [21.5, 7]], ["beam", [18.5, 7], [18.5, 10]], ["beam", [21.5, 7], [21.5, 10]], ["beam", [18.5, 10], [21.5, 10]],
      ],
    },
  ];
  for (const c of cases) {
    const i = at(c.id);
    assert.ok(i >= 4, c.id);
    assert.equal(simulate(i, build(i, c.weak)).out?.ok, false, `${c.id}: слабка`);
    assert.equal(simulate(i, build(i, c.strong)).out?.ok, true, `${c.id}: укріплена`);
  }
});
