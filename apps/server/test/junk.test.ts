import { test } from "node:test";
import assert from "node:assert/strict";
import { JK_LEVELS, JK_POINTS, JK_REPAIR_HAND, JK_TIERS, JUNK, jkHandSize, jkLevel, jkPickLevels, jkPrepare, type JkFrame, type JkItem, type JkKind, type JkLevel, type JkPrivate, type JkPublic, type JkPt } from "@vechirka/shared";
import { JunkSim } from "../src/games/junk/sim.ts";
import { JK_TIMING, JunkGame } from "../src/games/junk/JunkGame.ts";
import { fakeContext } from "./fakeContext.ts";

function rng(seed: number) {
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
}

/** Предмети з чернеток, як їх ставили б гравці по черзі */
const lv = (id: string) => jkLevel(id)!;
/** Гра з наперед заданими рівнями */
function startGame(names: string[], levels = ["gap", "safe", "storm"]) {
  const f = fakeContext<JkPublic, JkPrivate>(names);
  const game = new JunkGame(f.ctx);
  game.levels = levels.map(lv);
  game.start();
  return { f, game };
}

function build(level: string, parts: [JkKind, JkPt, JkPt?][], owners = ["p0", "p1"]) {
  const L = lv(level);
  const items: JkItem[] = [];
  parts.forEach(([kind, a, b], i) => {
    const r = jkPrepare(L, items, { kind, a, b });
    assert.ok(!("error" in r), `${kind} ${a} ${b}: ${"error" in r ? r.error : ""}`);
    if ("item" in r) items.push({ ...r.item, id: i + 1, owner: owners[i % owners.length] });
  });
  return items;
}

function simulate(level: string, items: JkItem[], seconds = 30, seed = 7) {
  const sim = new JunkSim(lv(level), items, rng(seed));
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
  const L = lv("gap");
  const r = jkPrepare(L, [], { kind: "beam", a: [14.3, 8.4], b: [18, 8] });
  assert.ok("item" in r);
  if ("item" in r) {
    assert.deepEqual(r.item.a, [14, 8]);
    assert.deepEqual(r.snaps, [true, false]);
  }
  const long = jkPrepare(L, [], { kind: "beam", a: [14, 8], b: [24, 8] });
  assert.ok("item" in long && Math.abs(long.item.b![0] - (14 + JUNK.beamMax)) < 0.01);
  const items = build("gap", [["beam", [14, 8], [18, 8]]]);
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
  const none = simulate("gap", []);
  assert.equal(none.out?.ok, false);
  assert.equal(none.out?.reason, "fell");

  const flat = simulate("gap", build("gap", [["beam", [14, 8], [18, 8]], ["beam", [18, 8], [22, 8]]]));
  assert.equal(flat.out?.ok, false);
  assert.ok(flat.events.includes(1), "вузли тріщать");
  assert.ok(flat.out?.weak === "p0" || flat.out?.weak === "p1");

  const truss = simulate("gap", build("gap", TRUSS));
  assert.equal(truss.out?.ok, true);
  assert.equal(truss.out?.reason, "goal");
  assert.equal(truss.sim.intactBy("p0"), 2);
});

test("вежа: без опори сейф падає, вежа з балок тримає 10 секунд; кадри містять усі предмети", () => {
  const none = simulate("safe", []);
  assert.equal(none.out?.ok, false);
  assert.equal(none.out?.reason, "dropped");
  assert.equal(none.out?.progress, 0);

  const items = build("safe", [
    ["beam", [18, 2], [18, 6.6]],
    ["beam", [22, 2], [22, 6.6]],
    ["beam", [18, 6.6], [22, 6.6]],
    ["crate", [24, 3]],
    ["fan", [14, 4]],
  ]);
  const res = simulate("safe", items);
  assert.equal(res.out?.ok, true);
  assert.equal(res.out?.reason, "held");
  assert.ok(res.sim.time >= JUNK.hold);
  const snap = res.sim.snapshot();
  assert.equal(snap.o.length, items.length);
  assert.equal(snap.c.length, 1, "сейф");
});

test("гра: роздача, розміщення з помилками й «забрати», готовність, вдалий міст і бали", () => {
  const { f, game } = startGame(["Оля", "Петро"]);
  f.until("build");
  assert.equal(f.pub.level.id, "gap");
  assert.deepEqual(f.pub.plan, ["gap", "safe", "storm"]);
  assert.equal(f.pub.rounds, 3);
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
  const { f, game } = startGame(["Оля", "Петро", "Іра"]);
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
  for (let lvl = 1; lvl < 3; lvl++) {
    for (let k = 0; k < 2; k++) {
      f.until("build");
      for (const id of ["p0", "p1", "p2"]) game.onAction(id, { t: "ready", on: true });
      f.until("result");
      assert.equal(f.pub.outcome?.ok, false);
    }
  }
  f.until("over");
  assert.equal(f.pub.history.length, 3);
  assert.ok(f.pub.awards.some((a) => a.id === "engineer"));
  assert.ok(f.pub.awards.some((a) => a.id === "weak"));
  f.advance(JK_TIMING.over + 100);
  assert.equal(f.pub.phase, "final");
  game.dispose();
});

test("офлайн-гравець не тримає будівництво; таймер будівництва сам запускає перевірку", () => {
  const { f, game } = startGame(["Оля", "Петро"]);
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
    assert.notEqual(lv(c.id).tier, "easy", c.id);
    assert.equal(simulate(c.id, build(c.id, c.weak)).out?.ok, false, `${c.id}: слабка`);
    assert.equal(simulate(c.id, build(c.id, c.strong)).out?.ok, true, `${c.id}: укріплена`);
  }
});

test("рівні: по 7 на складність, усі типи завдань, коректна геометрія", () => {
  const ids = new Set<string>();
  for (const t of JK_TIERS) {
    const tier = JK_LEVELS.filter((l) => l.tier === t.id);
    assert.ok(tier.length >= 7, t.id);
    assert.deepEqual(new Set(tier.map((l) => l.kind)), new Set(["bridge", "tower", "shelter", "deliver"]), t.id);
  }
  for (const l of JK_LEVELS) {
    assert.ok(!ids.has(l.id), `дубль ${l.id}`);
    ids.add(l.id);
    const [x0, y0, x1, y1] = l.view;
    assert.ok(x0 >= 0 && y0 >= 0 && x1 <= JUNK.w && y1 <= JUNK.h - 0.5 && x1 > x0 && y1 > y0, `${l.id}: зона`);
    const ratio = (x1 - x0) / (y1 - y0);
    assert.ok(ratio > 1.2 && ratio < 1.6, `${l.id}: пропорції ${ratio}`);
    for (const [x, y] of l.bolts) assert.ok(x >= x0 && x <= x1 && y >= y0 && y <= y1, `${l.id}: болт ${x},${y} поза зоною`);
    if (l.kind === "bridge") assert.ok(l.start && l.goalX && l.start[0] < x0 && l.goalX > l.bolts[l.bolts.length - 1][0], l.id);
    if (l.kind === "tower") assert.ok(l.dropX !== undefined && l.goalY !== undefined, l.id);
    if (l.kind === "shelter") assert.ok(l.target && l.rocks && l.rocks.x0 < l.target[0] && l.rocks.x1 > l.target[0], l.id);
    if (l.kind === "deliver") assert.ok(l.start && l.basket && l.start[0] < x0 && l.basket[0] < l.basket[1], l.id);
  }
});

test("рівні на гру: простий, середній, складний — різних типів і випадкові", () => {
  const seen = new Set<string>();
  for (let seed = 1; seed < 400; seed++) {
    const r = rng(seed * 7919);
    r();
    const plan = jkPickLevels(r);
    assert.deepEqual(plan.map((l) => l.tier), ["easy", "medium", "hard"]);
    assert.equal(new Set(plan.map((l) => l.kind)).size, 3, plan.map((l) => l.id).join());
    for (const l of plan) seen.add(l.id);
  }
  // Кожна зона рано чи пізно трапляється
  assert.equal(seen.size, JK_LEVELS.length);
  // Гра без заданих рівнів сама їх вибирає
  const f = fakeContext<JkPublic, JkPrivate>(["Оля", "Петро"]);
  const game = new JunkGame(f.ctx);
  game.start();
  f.until("build");
  assert.equal(f.pub.plan.length, 3);
  assert.equal(f.pub.level.tier, "easy");
  game.dispose();
});

test("кожна зона без конструкції провалюється", () => {
  for (const l of JK_LEVELS) {
    const { out } = simulate(l.id, [], 40);
    assert.equal(out?.ok, false, l.id);
  }
});

const SOLVED: Record<string, [JkKind, JkPt, JkPt?][]> = {
  creek: [["beam", [15, 7], [18, 7]], ["beam", [18, 7], [21, 7]], ["beam", [15, 4.5], [18, 7]], ["beam", [21, 4.5], [18, 7]]],
  step: [["beam", [14, 9], [17.5, 8]], ["beam", [17.5, 8], [21, 7]], ["beam", [14, 6], [17.5, 8]], ["beam", [21, 4.5], [17.5, 8]]],
  stump: [["beam", [20, 3.5], [20, 7]], ["beam", [22, 2], [22, 7]], ["beam", [20, 7], [22.5, 7]], ["beam", [24, 2], [22, 7]]],
  rocks: [["beam", [18, 2], [18, 5]], ["beam", [22, 2], [22, 5]], ["beam", [17.5, 5], [22.5, 5]], ["beam", [17, 2], [18, 5]], ["beam", [23, 2], [22, 5]]],
  hole: [["beam", [13, 8], [16, 7]], ["beam", [16, 7], [19, 6]], ["beam", [13, 5.5], [16, 7]], ["beam", [19, 4], [16, 7]]],
  twin: [
    ["beam", [10, 8], [14, 8]], ["beam", [14, 8], [18, 8]], ["beam", [10, 5], [14, 8]], ["beam", [18, 5], [14, 8]], ["beam", [22, 8], [26, 8]],
    ["beam", [26, 8], [30, 8]], ["beam", [22, 5], [26, 8]], ["beam", [30, 5], [26, 8]], ["beam", [18, 8], [22, 8]],
  ],
  balcony: [["beam", [15, 12], [19.5, 12]], ["beam", [15, 9.5], [19.5, 12]], ["beam", [13, 12], [15, 12]], ["beam", [15, 7], [19.5, 12]]],
  hail: [
    ["beam", [16, 2], [17, 6]], ["beam", [24, 2], [23, 6]], ["beam", [17, 6], [23, 6]], ["beam", [18.5, 3], [17, 6]],
    ["beam", [21.5, 3], [23, 6]], ["beam", [17, 6], [20, 7.5]], ["beam", [23, 6], [20, 7.5]],
  ],
  hoop: [["beam", [12, 10], [17, 8.4]], ["beam", [17, 8.4], [19.2, 7.7]], ["beam", [12, 7], [17, 8.4]], ["beam", [19, 4], [17, 8.4]]],
  shaky: [
    ["beam", [13, 9], [17, 9]], ["beam", [17, 9], [21, 9]], ["beam", [21, 9], [25, 9]], ["beam", [13, 6], [17, 9]], ["beam", [25, 6], [21, 9]],
    ["beam", [13, 3], [17, 9]], ["beam", [25, 3], [21, 9]], ["beam", [17, 9], [19, 6.5]], ["beam", [21, 9], [19, 6.5]],
  ],
  cornice: [
    ["beam", [14, 10], [17, 10]], ["beam", [17, 10], [20, 10]], ["beam", [14, 7], [17, 10]], ["beam", [14, 7], [19, 7.5]],
    ["beam", [19, 7.5], [17, 10]], ["beam", [19, 7.5], [20, 10]], ["beam", [12, 10], [14, 10]], ["beam", [14, 4], [19, 7.5]],
  ],
  meteor: [
    ["beam", [15, 2], [17, 6]], ["beam", [25, 2], [23, 6]], ["beam", [17, 2], [17, 6]], ["beam", [23, 2], [23, 6]], ["beam", [17, 6], [23, 6]],
    ["beam", [17, 6], [20, 8]], ["beam", [23, 6], [20, 8]], ["beam", [17, 6], [14, 6.6]], ["beam", [23, 6], [26, 6.6]],
  ],
  longshot: [
    ["beam", [10, 11], [14, 10]], ["beam", [14, 10], [18, 9]], ["beam", [18, 9], [22, 8]], ["beam", [22, 8], [26, 7]], ["beam", [10, 8], [14, 10]],
    ["beam", [17, 4], [18, 9]], ["beam", [19, 4], [18, 9]], ["beam", [19, 4], [22, 8]], ["beam", [26, 4.5], [22, 8]], ["beam", [14, 10], [17, 4]],
  ],
};

test("нові зони проходяться розумною конструкцією (різні сіди каменепаду)", () => {
  for (const [id, parts] of Object.entries(SOLVED))
    for (const seed of [7, 11, 23]) {
      const { out } = simulate(id, build(id, parts), 40, seed);
      assert.equal(out?.ok, true, `${id} (сід ${seed}): ${out?.reason}`);
    }
});

test("укриття: камінь у кошик — провал, кошик не можна забудувати; доставка: м'яч у воді — провал", () => {
  const L: JkLevel = lv("rocks");
  assert.ok("error" in jkPrepare(L, [], { kind: "crate", a: [20, 2.8] }));
  assert.ok("error" in jkPrepare(L, [], { kind: "beam", a: [18, 2.5], b: [22, 2.5] }));
  assert.ok("item" in jkPrepare(L, [], { kind: "beam", a: [18, 2], b: [18, 5] }));
  const hit = simulate("rocks", []);
  assert.equal(hit.out?.reason, "hit");
  assert.ok(hit.sim.snapshot().c.length >= 2, "кошик і камені в кадрі");
  const lost = simulate("hole", []);
  assert.equal(lost.out?.reason, "lost");
  assert.ok(lost.events.includes(2), "плюх");
});
