import { test } from "node:test";
import assert from "node:assert/strict";
import { PL_CELLS, PL_COLORS, PL_LIVES, PL_MAX_CALLS, PL_POINTS, PL_RETURN_MS, PlGrip, plCallText, plCol, plFree, plRow, type GripEvent, type PlCall, type PlPublic, type PlSide } from "@vechirka/shared";
import { PlutGame, PL_TIMING } from "../src/games/plut/PlutGame.ts";
import { fakeContext } from "./fakeContext.ts";

const NAMES = ["Оля", "Петро", "Марта", "Іван", "Іра", "Богдан", "Софія", "Макс"];

function setup(n = 2, mode = "main", bots: number[] = []) {
  const f = fakeContext<PlPublic, never>(NAMES.slice(0, n));
  for (const b of bots) f.players[b].bot = true;
  Object.assign(f.ctx, { mode });
  const g = new PlutGame(f.ctx);
  g.start();
  return { f, g };
}
type Kit = ReturnType<typeof setup>;

const sitDown = ({ f, g }: Kit) => {
  f.until("seat");
  for (const t of f.pub.tables) if (t.device) g.onAction(t.device, { type: "ready" });
  f.until("play");
};
/** Чекає нової команди */
const nextCall = ({ f }: Kit, after = 0) => {
  for (let i = 0; i < 400 && (f.pub.call?.n ?? 0) <= after && f.pub.phase === "play"; i++) f.advance(50);
  return f.pub.call!;
};
/** Стіл виконує поточну команду (бік або всі) */
const obey = ({ f, g }: Kit, table = 0, only?: PlSide) => {
  for (const s of [0, 1] as const) {
    const t = f.pub.tables[table];
    if (!t.need[s] || (only !== undefined && only !== s)) continue;
    const cell = plFree(t, f.pub.board, f.pub.call!.asks[s]!.color)[0];
    g.onAction(t.device!, { type: "put", n: f.pub.call!.n, side: s, cell });
  }
};
const play = (k: Kit, calls: number) => {
  for (let i = 0; i < calls; i++) {
    const c = nextCall(k, i);
    assert.equal(c.n, i + 1);
    k.f.pub.tables.forEach((t, j) => !t.out && obey(k, j));
  }
};

test("команди звучать по-людськи", () => {
  const c: PlCall = { n: 1, twist: null, asks: [{ finger: 4, slot: null, color: 0 }, null], by: [], refill: false };
  assert.equal(plCallText(c), "Ложки, мізинець на червоне!");
  assert.equal(plCallText({ ...c, twist: "swap", asks: [null, { finger: 0, slot: 1, was: 4, color: 3 }] }), "Виделки, замість мізинця великий на синє!");
  assert.equal(plCallText({ ...c, twist: "both", asks: [{ finger: 1, slot: 0, color: 1 }, { finger: 2, slot: 1, color: 2 }] }), "Разом! Ложки, вказівний на жовте. Виделки, середній на зелене!");
});

test("розсадка: пари, телефони, хто командує", () => {
  const k = setup(5);
  k.f.until("seat");
  assert.equal(k.f.pub.tables.length, 2);
  assert.ok(k.f.pub.chef);
  const seen = [k.f.pub.chef!, ...k.f.pub.tables.flatMap((t) => t.ids)];
  assert.equal(new Set(seen).size, 5);
  for (const t of k.f.pub.tables) assert.ok(t.ids.includes(t.device!));
  // Телефон можна перекласти, поки не сіли
  const t = k.f.pub.tables[0];
  const mate = t.ids.find((id) => id !== t.device)!;
  k.g.onAction(mate, { type: "device" });
  assert.equal(k.f.pub.tables[0].device, mate);
  assert.equal(new Set(k.f.pub.board).size, 4);
  assert.equal(k.f.pub.board.filter((c) => c === 0).length, PL_CELLS / 4);
});

test("бот не може тримати телефон, але може сидіти навпроти", () => {
  const k = setup(2, "main", [1]);
  k.f.until("seat");
  assert.equal(k.f.pub.tables[0].device, "p0");
});

test("перші чотири команди ставлять пальці, далі їх переставляють, а тарілки порожніють", () => {
  const k = setup();
  sitDown(k);
  play(k, 4);
  let t = k.f.pub.tables[0];
  assert.deepEqual(t.spots.map((s) => s.length), [2, 2]);
  assert.equal(t.eaten.length, 0);
  for (const s of t.spots) assert.notEqual(s[0].finger, s[1].finger);
  const c = nextCall(k, 4);
  const s = (c.asks[0] ? 0 : 1) as PlSide;
  const from = k.f.pub.tables[0].spots[s][c.asks[s]!.slot!].cell;
  obey(k);
  t = k.f.pub.tables[0];
  assert.ok(t.eaten.includes(from));
  assert.equal(t.calls, 5);
});

test("чужий колір, зайнята тарілка й сторонній телефон не рахуються", () => {
  const k = setup();
  sitDown(k);
  const c = nextCall(k);
  const t = k.f.pub.tables[0];
  const wrong = k.f.pub.board.findIndex((x) => x !== c.asks[0]!.color);
  k.g.onAction(t.device!, { type: "put", n: 1, side: 0, cell: wrong });
  const right = plFree(t, k.f.pub.board, c.asks[0]!.color)[0];
  k.g.onAction(t.ids.find((id) => id !== t.device)!, { type: "put", n: 1, side: 0, cell: right });
  k.g.onAction(t.device!, { type: "put", n: 7, side: 0, cell: right });
  assert.equal(k.f.pub.tables[0].spots[0].length, 0);
  k.g.onAction(t.device!, { type: "put", n: 1, side: 0, cell: right });
  assert.equal(k.f.pub.tables[0].spots[0].length, 1);
});

test("хто не встиг, той програв", () => {
  const k = setup();
  sitDown(k);
  play(k, 1);
  nextCall(k, 1);
  k.f.advance(PL_TIMING.add + PL_TIMING.grace + 50);
  const t = k.f.pub.tables[0];
  assert.deepEqual([t.out!.side, t.out!.why], [1, "late"]);
  k.f.until("result");
  assert.equal(k.f.scores[t.ids[0]], PL_POINTS.win + PL_POINTS.call);
  assert.equal(k.f.scores[t.ids[1]], PL_POINTS.call);
});

test("палець можна повернути двічі, на третій раз — усе", () => {
  const k = setup();
  sitDown(k);
  play(k, 2);
  const d = k.f.pub.tables[0].device!;
  for (let i = 0; i < PL_LIVES; i++) {
    k.g.onAction(d, { type: "lift", side: 0, slot: 0 });
    assert.equal(k.f.pub.tables[0].spots[0][0].lost, true);
    k.g.onAction(d, { type: "back", side: 0, slot: 0 });
  }
  assert.equal(k.f.pub.tables[0].out, null);
  k.g.onAction(d, { type: "lift", side: 0, slot: 0 });
  assert.deepEqual([k.f.pub.tables[0].out!.side, k.f.pub.tables[0].out!.why], [0, "slip"]);
});

test("телефон збив дотики: ніхто не винен, команда чекає; надто часто — нічия", () => {
  const k = setup();
  sitDown(k);
  play(k, 2);
  nextCall(k, 2);
  const d = k.f.pub.tables[0].device!;
  k.g.onAction(d, { type: "break" });
  k.f.advance(PL_TIMING.add + 500);
  assert.equal(k.f.pub.tables[0].out, null);
  k.g.onAction(d, { type: "restored" });
  k.f.advance(1000);
  obey(k);
  assert.equal(k.f.pub.tables[0].calls, 3);
  for (let i = 0; i < 4; i++) {
    k.g.onAction(d, { type: "break" });
    k.g.onAction(d, { type: "restored" });
  }
  assert.deepEqual([k.f.pub.tables[0].out!.side, k.f.pub.tables[0].out!.why], [null, "void"]);
});

test("пальці не повернулися після збою — стіл розходиться нічиєю", () => {
  const k = setup();
  sitDown(k);
  play(k, 2);
  nextCall(k, 2);
  k.g.onAction(k.f.pub.tables[0].device!, { type: "break" });
  k.f.advance(PL_TIMING.broken + PL_TIMING.grace + 50);
  assert.equal(k.f.pub.tables[0].out!.why, "void");
});

test("витримали всі команди: кольорів завжди вистачає, нічия", () => {
  for (const mode of ["main", "wild"]) {
    const k = setup(4, mode);
    sitDown(k);
    play(k, PL_MAX_CALLS);
    for (const t of k.f.pub.tables) assert.deepEqual([t.out!.side, t.out!.why, t.calls], [null, "full", PL_MAX_CALLS]);
  }
});

test("обидва боки разом дістають різні кольори", () => {
  let both = 0;
  const k = setup(2, "wild");
  sitDown(k);
  for (let i = 0; i < PL_MAX_CALLS; i++) {
    const c = nextCall(k, i);
    if (c.asks[0] && c.asks[1]) {
      both++;
      assert.notEqual(c.asks[0].color, c.asks[1].color);
      assert.equal(c.twist, "both");
    }
    obey(k);
  }
  assert.ok(both > 0);
});

test("хто вилетів, замовляє кольори, а шеф отримує за столи, що посипались", () => {
  const k = setup(3);
  sitDown(k);
  const chef = k.f.pub.chef!;
  const t = k.f.pub.tables[0];
  k.g.onAction(t.ids[0], { type: "order", color: 1 });
  assert.deepEqual(k.f.pub.orders, {}, "за столом не замовляють");
  k.g.onAction(chef, { type: "order", color: 2 });
  const c = nextCall(k);
  assert.equal(c.asks[0]!.color, 2);
  assert.deepEqual(c.by, [chef]);
  assert.deepEqual(k.f.pub.orders, {});
  k.f.advance(PL_TIMING.add + PL_TIMING.grace + 50);
  assert.equal(k.f.scores[chef], PL_POINTS.chef);
});

test("дует: обоє отримують однаково, найдовший стіл — ще й приз", () => {
  const k = setup(4, "duet");
  sitDown(k);
  play(k, 3);
  nextCall(k, 3);
  obey(k, 0);
  k.f.until("result");
  const [a, b] = k.f.pub.tables;
  assert.equal(b.out!.why, "late");
  assert.equal(k.f.scores[a.ids[0]], k.f.scores[a.ids[1]]);
  assert.equal(k.f.scores[b.ids[0]], 3 * PL_POINTS.duetCall);
  assert.equal(k.f.scores[a.ids[0]], a.calls * PL_POINTS.duetCall + PL_POINTS.duetBest);
});

test("«Пропустити» розводить столи, Западліст краде лише вільну тарілку", () => {
  const k = setup(4);
  sitDown(k);
  play(k, 4);
  const plan = k.g.albatross()!;
  assert.equal(plan.el?.startsWith("plut-"), true);
  k.f.advance(1600);
  assert.equal(k.f.pub.tables.reduce((s, t) => s + t.eaten.length, 0) >= 1, true);
  assert.equal(k.g.hostSkip(), true);
  assert.equal(k.f.pub.phase, "result");
  assert.ok(k.f.pub.tables.every((t) => t.out!.why === "stop"));
});

// ---------- Хват ----------

const BOARD = Array.from({ length: PL_CELLS }, (_, i) => i % 4);
function grip() {
  const log: GripEvent[] = [];
  const g = new PlGrip(BOARD, (e) => log.push(e));
  let n = 0;
  const view = { spots: [[], []] as any, eaten: [] as number[], need: [true, true] as [boolean, boolean], out: null, broken: false };
  const call = (asks: PlCall["asks"], twist: PlCall["twist"] = null) => g.sync(view, { n: ++n, twist, asks, by: [], refill: false }, [true, true]);
  const at = (cell: number, dc = 0, dr = 0) => ({ col: plCol(cell) + dc, row: plRow(cell) + dr });
  const kinds = () => log.map((e) => e.type);
  return { g, log, call, at, kinds, view };
}

test("хват: команда, перестановка, забута стара рука", () => {
  const k = grip();
  k.call([{ finger: 4, slot: null, color: 0 }, null]);
  k.g.start(1, k.at(21));
  assert.deepEqual(k.log.at(-1), { type: "wrong", cell: 21, why: "color" });
  k.g.end(1, 0);
  k.g.start(2, k.at(20, 0.2, -0.2));
  assert.deepEqual(k.log.at(-1), { type: "put", n: 1, side: 0, cell: 20 });
  k.call([{ finger: 4, slot: 0, color: 1 }, null]);
  // Інший палець лізе, поки старий ще стоїть
  k.g.start(3, k.at(13));
  assert.equal((k.log.at(-1) as { why: string }).why, "lift");
  k.g.end(2, 100);
  assert.deepEqual(k.log.at(-1), { type: "put", n: 2, side: 0, cell: 13 });
  // На порожню тарілку вже не можна
  k.call([{ finger: 4, slot: 0, color: 0 }, null]);
  k.g.end(3, 200);
  k.g.start(4, k.at(20));
  assert.equal((k.log.at(-1) as { why: string }).why, "empty");
  // Дотягнути, не відриваючи, теж можна
  k.g.move(4, k.at(16), 300);
  assert.deepEqual(k.log.at(-1), { type: "put", n: 3, side: 0, cell: 16 });
  k.g.tick(9000);
  assert.ok(!k.kinds().includes("slip"));
});

test("хват: блимання пробачає, довгу відсутність — ні", () => {
  const k = grip();
  k.call([{ finger: 1, slot: null, color: 0 }, null]);
  k.g.start(1, k.at(8));
  k.g.end(1, 1000);
  k.g.tick(1100);
  k.g.start(2, k.at(8));
  assert.deepEqual(k.kinds(), ["put"]);
  k.g.end(2, 2000);
  k.g.tick(2300);
  k.g.start(3, k.at(8));
  assert.deepEqual(k.kinds(), ["put", "lift", "back"]);
  // Зіслизнув із тарілки, не відриваючись
  k.g.move(3, k.at(8, 0.9), 3000);
  k.g.tick(3000 + PL_RETURN_MS + 1);
  assert.deepEqual(k.kinds().slice(3), ["lift", "slip"]);
});

test("хват: обидва боки разом розрізняємо за кольором", () => {
  const k = grip();
  k.call([{ finger: 1, slot: null, color: 0 }, { finger: 2, slot: null, color: 3 }], "both");
  k.g.start(1, k.at(3));
  k.g.start(2, k.at(20));
  assert.deepEqual(k.log, [
    { type: "put", n: 1, side: 1, cell: 3 },
    { type: "put", n: 1, side: 0, cell: 20 },
  ]);
});

test("хват: збій телефона й пауза просять повернути пальці й нікого не карають", () => {
  const k = grip();
  k.call([{ finger: 1, slot: null, color: 0 }, { finger: 2, slot: null, color: 3 }], "both");
  k.g.start(1, k.at(3));
  k.g.start(2, k.at(20));
  k.log.length = 0;
  k.g.cancel();
  k.g.tick(99_999);
  k.g.start(3, k.at(3));
  assert.deepEqual(k.kinds(), ["break"]);
  k.g.start(4, k.at(20));
  assert.deepEqual(k.kinds(), ["break", "restored"]);
  k.g.freeze(true);
  k.g.end(4, 100_000);
  k.g.tick(200_000);
  assert.equal(k.log.length, 2);
  k.g.freeze(false);
  assert.equal(k.kinds().at(-1), "break");
});

test("кольори страв різні", () => assert.equal(new Set(PL_COLORS.map((c) => c.on)).size, 4));
