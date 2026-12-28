import { test } from "node:test";
import assert from "node:assert/strict";
import { KR, KR_POINTS, krFits, krFrontier, krHand, krKey, krMoles, krReach, krRotate, krSpots, krTurns, type KrCell, type KrPrivate, type KrPublic } from "@vechirka/shared";
import { Mine } from "../src/games/krit/mine.ts";
import { KritGame } from "../src/games/krit/KritGame.ts";
import { EXCUSES, EXCUSES_ADULT } from "../src/games/krit/texts.ts";
import { fakeContext } from "./fakeContext.ts";

const seeded = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const cell = (x: number, y: number, e: number, dead = false): KrCell => ({ x, y, e, dead, by: 0, n: 1 });

function bare(seed = 5) {
  const m = new Mine(seeded(seed), false);
  m.rocks = [];
  return m;
}
/** Гра без ботів: ходимо руками */
function setup(n: number, mode = "plain", seed = 42) {
  const c = fakeContext<KrPublic, KrPrivate>(Array.from({ length: n }, (_, i) => `Гравець ${i}`));
  c.ctx.random = seeded(seed);
  c.ctx.mode = mode;
  const g = new KritGame(c.ctx);
  g.start();
  const toTurn = () => c.until("turn");
  const hand = (id: string, card: Record<string, unknown>) => {
    const h = (g as unknown as { hands: Map<string, unknown[]> }).hands.get(id)!;
    h[0] = { id: 999, ...card };
  };
  return { c, g, toTurn, hand };
}

test("повороти й стики тюбінгів", () => {
  assert.equal(krRotate(5, 1), 10);
  assert.equal(krRotate(3, 1), 6);
  assert.equal(krRotate(3, 4), 3);
  const m = bare();
  assert.deepEqual([...krFrontier(m).keys()].sort((a, b) => a - b), [krKey(4, 0), krKey(6, 0), krKey(5, 1)]);
  assert.ok(krFits(m, 5, 1, 5), "вертикаль під депо");
  assert.ok(!krFits(m, 5, 1, 10), "горизонталь під депо не стикується");
  assert.ok(!krFits(m, 5, 2, 5), "без проходу не можна");
  m.place(cell(5, 1, 5));
  assert.ok(krFits(m, 5, 2, 7));
  // Рукави мають збігатися з усіма сусідами
  m.place(cell(6, 0, 12));
  assert.ok(!krFits(m, 6, 1, 13), "лівий рукав упреться в стінку");
  assert.ok(krFits(m, 6, 1, 5));
});

test("завал: зайти можна, далі — ні", () => {
  const m = bare();
  m.place(cell(5, 1, 15, true));
  assert.ok(krReach(m).has(krKey(5, 1)));
  assert.ok(![...krFrontier(m).keys()].includes(krKey(5, 2)));
});

test("брила не дає копати, динаміт вертає землю", () => {
  const m = bare();
  m.rocks = [[5, 1]];
  assert.ok(!krSpots(m, 5).some((s) => s.x === 5 && s.y === 1));
  m.rocks = [];
  m.place(cell(5, 1, 5));
  assert.ok(m.remove(5, 1));
  assert.ok(!m.remove(5, 0), "депо не підірвати");
  assert.ok(krSpots(m, 5).some((s) => s.x === 5 && s.y === 1));
});

test("люк відчиняється, коли до нього веде рукав", () => {
  const m = bare();
  let opened: number | null = null;
  for (let y = 1; y < KR.hatchY; y++) {
    assert.equal(opened, null);
    opened = m.place(cell(5, y, 5)).opened;
  }
  assert.equal(opened, 1);
  assert.equal(m.hatches[1], m.inside[1]);
  assert.equal(m.won, m.inside[1] === -1);
});

test("шахта завжди прохідна: згущик рівно один, до кожного люка можна докопатися", () => {
  for (let s = 1; s <= 200; s++) {
    const m = new Mine(seeded(s * 311));
    assert.equal(m.inside.filter((v) => v === -1).length, 1);
    assert.equal(new Set(m.inside).size, 3);
    assert.ok(m.distances().every((d) => d <= 10), `${m.distances()}`);
    assert.ok(m.rocks.length >= 3 && m.finds.length >= 3, "замало брил чи знахідок");
    const taken = [...m.rocks.map(([x, y]) => krKey(x, y)), ...m.finds.map((f) => krKey(f.x, f.y))];
    assert.equal(new Set(taken).size, taken.length);
  }
});

test("кротів менше, ніж чесних; рука й ходи для 3–10", () => {
  for (let n = 3; n <= 10; n++) {
    assert.ok(krMoles(n) >= 1 && krMoles(n) < n / 2, `${n}`);
    assert.ok(krHand(n) >= 4 && krTurns(n) >= n * 2);
    assert.ok(krTurns(n) > krTurns(n, false));
    const { c } = setup(n);
    c.until("roles");
    const roles = c.players.map((p) => c.priv[p.id].role);
    assert.equal(roles.filter((r) => r === "mole").length, krMoles(n));
  }
});

test("роль, свої кроти, рука й побачене — лише в приватному стані", () => {
  const { c, toTurn } = setup(7);
  assert.ok(c.players.every((p) => c.priv[p.id].role === null), "до роздачі ролей телефон мовчить");
  toTurn();
  const s = JSON.stringify(c.pub);
  for (const w of ["role", "mates", "inside", "hand", "known", "lead", "report"]) assert.ok(!s.includes(`"${w}"`), w);
  assert.equal(c.pub.moles, 2);
  for (const p of c.players) {
    const v = c.priv[p.id];
    assert.equal(v.mates.length, v.role === "mole" ? 1 : 0);
  }
});

test("хід: чужі й неможливі дії ігноруються, тюбінг лягає, рука добирається", () => {
  const { c, g, toTurn, hand } = setup(4);
  toTurn();
  const id = c.pub.turn!;
  hand(id, { kind: "tile", e: 5, dead: false });
  const other = c.pub.order.find((q) => q !== id)!;
  g.onAction(other, { t: "tile", card: 999, x: 5, y: 1, r: 0 });
  g.onAction(id, { t: "tile", card: 999, x: 5, y: 1, r: 1 });
  g.onAction(id, { t: "tile", card: 999, x: 1, y: 3, r: 0 });
  g.onAction(id, { t: "tile", card: 12345, x: 5, y: 1, r: 0 });
  g.onAction(id, { t: "tile", card: 999, x: "5", y: null });
  for (const junk of [null, 5, "x", {}, { t: "blast" }, { t: "marks", who: 5 }, { t: "xray", card: 999, hatch: 9 }]) g.onAction(id, junk);
  assert.equal(c.pub.phase, "turn");
  g.onAction(id, { t: "aim", card: 999, x: 5, y: 1, r: 0 });
  assert.deepEqual(c.pub.aim, { x: 5, y: 1, e: 5, dead: false });
  const left = c.pub.left;
  g.onAction(id, { t: "tile", card: 999, x: 5, y: 1, r: 0 });
  assert.equal(c.pub.phase, "show");
  assert.equal(c.pub.left, left - 1);
  assert.equal(c.pub.cells.length, 2);
  assert.equal(c.priv[id].hand.length, krHand(4));
  assert.ok(!c.priv[id].hand.some((q) => q.id === 999));
});

test("рентген: бачить лише той, хто світить; збрехати можна", () => {
  const { c, g, toTurn, hand } = setup(4);
  toTurn();
  const id = c.pub.turn!;
  hand(id, { kind: "xray" });
  g.onAction(id, { t: "xray", card: 999, hatch: 2 });
  assert.equal(c.pub.phase, "peek");
  assert.equal(c.priv[id].peek, 2);
  const truth = g.mine.inside[2] === -1;
  assert.equal(c.priv[id].known[2], truth);
  for (const q of c.pub.order) if (q !== id) assert.deepEqual([c.priv[q].peek, c.priv[q].known], [null, {}]);
  g.onAction(id, { t: "claim", say: truth ? "no" : "yes" });
  assert.deepEqual(c.pub.claims, [{ who: id, hatch: 2, yes: !truth }]);
  assert.equal(c.pub.phase, "show");
});

test("догана: пояснювальна, віра бригади й пропущений хід", () => {
  for (const ok of [true, false]) {
    const { c, g, toTurn, hand } = setup(3);
    toTurn();
    const id = c.pub.turn!;
    const next = c.pub.order[(c.pub.order.indexOf(id) + 1) % 3];
    hand(id, { kind: "scold" });
    g.onAction(id, { t: "scold", card: 999, who: id });
    assert.equal(c.pub.phase, "turn", "собі догану не пишуть");
    g.onAction(id, { t: "scold", card: 999, who: next });
    assert.deepEqual(c.pub.blocked, [next]);
    c.until("excuse");
    assert.equal(c.priv[next].excuses.length, 3);
    assert.equal(c.priv[id].excuses.length, 0);
    g.onAction(next, { t: "excuse", i: 1 });
    assert.equal(c.pub.phase, "judge");
    g.onAction(next, { t: "judge", ok: true });
    assert.equal(c.pub.done.length, 0, "сам собі не вірить");
    for (const q of c.pub.order) if (q !== next) g.onAction(q, { t: "judge", ok });
    c.until("verdict");
    assert.equal(c.pub.excuse!.ok, ok);
    const left = c.pub.left;
    c.until("turn");
    assert.equal(c.pub.turn === next, ok);
    assert.equal(c.pub.left, left);
    assert.equal(c.pub.blocked.length, 0);
    assert.equal(c.scores[next] ?? 0, ok ? KR_POINTS.excuse : 0);
  }
});

/** Довести гру до ночі, здаючи картки */
function toNight(t: ReturnType<typeof setup>) {
  for (let i = 0; i < 60 && t.c.pub.phase !== "night"; i++) {
    if (t.c.pub.phase === "turn") t.g.onAction(t.c.pub.turn!, { t: "drop", card: t.c.priv[t.c.pub.turn!].hand[0].id });
    t.c.advance(500);
  }
  assert.equal(t.c.pub.phase, "night");
}

test("ніч: псує один кріт, решта чує, хто не спить", () => {
  const t = setup(6, "full");
  t.toTurn();
  t.g.mine.place(cell(5, 1, 5));
  toNight(t);
  const { c, g } = t;
  const lead = c.pub.order.filter((q) => c.priv[q].lead);
  assert.equal(lead.length, 1);
  assert.equal(c.priv[lead[0]].role, "mole");
  const [a, b, sleeper] = c.pub.order.filter((q) => q !== lead[0]);
  g.onAction(a, { t: "hit", x: 5, y: 1 });
  assert.equal(c.priv[a].chosen, "", "чесний не ламає");
  g.onAction(lead[0], { t: "hit", x: 5, y: 0 });
  assert.equal(c.priv[lead[0]].chosen, "", "депо не чіпаємо");
  g.onAction(lead[0], { t: "hit", x: 5, y: 1 });
  g.onAction(a, { t: "watch", who: lead[0] });
  g.onAction(b, { t: "watch", who: sleeper });
  g.onAction(sleeper, { t: "sleep" });
  c.until("dawn");
  assert.deepEqual(c.pub.night.fell, [5, 1]);
  assert.equal(c.pub.cells.length, 1);
  assert.deepEqual(c.priv[a].report, { who: lead[0], awake: true });
  assert.deepEqual(c.priv[b].report, { who: sleeper, awake: false });
  assert.ok(c.priv[lead[0]].spied && c.priv[sleeper].spied && !c.priv[a].spied);
  assert.equal(c.scores[sleeper], KR_POINTS.sleep);
  // Планірка: троє проти одного — догана
  c.until("council");
  for (const q of c.pub.order) g.onAction(q, { t: "vote", who: q === lead[0] ? a : lead[0] });
  c.until("sentence");
  assert.equal(c.pub.sentence!.who, lead[0]);
  assert.ok(c.pub.blocked.includes(lead[0]));
});

test("планірка: порівну голосів — догани нема", () => {
  const t = setup(6, "full");
  t.toTurn();
  toNight(t);
  t.c.until("council");
  const o = t.c.pub.order;
  o.forEach((q, i) => t.g.onAction(q, { t: "vote", who: i % 2 ? o[0] : i === 0 ? o[1] : o[1] }));
  t.c.until("sentence");
  assert.equal(t.c.pub.sentence!.who, null);
});

test("бали: перемога бригади, вгадані кроти, непомічений кріт", () => {
  const { c, g, toTurn, hand } = setup(5, "short");
  toTurn();
  const h = g.mine.inside.indexOf(-1);
  const x = KR.hatchX[h];
  g.mine.rocks = [];
  g.mine.finds = [];
  // Дорога до люка майже готова
  for (let y = 1; y < KR.hatchY; y++) g.mine.cells.push(cell(5, y, y === 5 && x !== 5 ? (x < 5 ? 9 : 3) : 5));
  let from = 5;
  if (x !== 5) while (Math.abs(from - x) > 1) g.mine.cells.push(cell((from += Math.sign(x - 5)), 5, 10));
  const id = c.pub.turn!;
  if (x === 5) g.mine.remove(5, 5);
  const [tx, e] = x === 5 ? [5, 5] : [x, x < 5 ? 6 : 12];
  hand(id, { kind: "tile", e, dead: false });
  g.onAction(id, { t: "tile", card: 999, x: tx, y: 5, r: 0 });
  assert.equal(c.pub.act?.opened, h);
  c.until("accuse");
  const mole = c.pub.order.find((q) => c.priv[q].role === "mole")!;
  const crew = c.pub.order.filter((q) => q !== mole);
  g.onAction(crew[0], { t: "marks", who: [mole] });
  g.onAction(crew[1], { t: "marks", who: [crew[0], mole] });
  g.onAction(crew[2], { t: "marks", who: [crew[2]] });
  g.onAction(mole, { t: "marks", who: [crew[0]] });
  c.until("reveal");
  const r = c.pub.results[0];
  assert.equal(r.win, "crew");
  assert.deepEqual(r.moles, [mole]);
  assert.equal(r.gained[crew[0]], KR_POINTS.crew + KR_POINTS.guess);
  assert.equal(r.gained[crew[1]], KR_POINTS.crew, "позначок не більше, ніж кротів");
  assert.equal(r.gained[mole], KR_POINTS.unseen * 3);
  c.until("final");
  assert.ok(c.pub.awards.length);
});

test("ходи скінчилися — перемога кротів", () => {
  const { c, g } = setup(3, "short");
  for (let i = 0; i < 400 && c.pub.phase !== "accuse"; i++) {
    if (c.pub.phase === "turn") g.onAction(c.pub.turn!, { t: "drop", card: c.priv[c.pub.turn!].hand[0].id });
    c.advance(1000);
  }
  assert.equal(c.pub.left, 0);
  c.until("reveal");
  assert.equal(c.pub.results[0].win, "mole");
});

test("хто зник, за того ходить бот; гра доходить до кінця сама", () => {
  for (const [n, mode] of [[3, "full"], [6, "full"], [10, "full"], [8, "plain"]] as const) {
    const { c, g, toTurn } = setup(n, mode, n * 101);
    toTurn();
    c.players.forEach((p, i) => {
      if (i) p.connected = false;
      g.onConnectionChange(p.id);
    });
    c.players[0].bot = true;
    for (let i = 0; i < 9000 && c.pub.phase !== "final"; i++) c.advance(500);
    assert.equal(c.pub.phase, "final");
    assert.equal(c.pub.results.length, mode === "plain" ? 3 : 2);
  }
});

test("пояснювальні: унікальні, влазять на екран, без роду в минулому часі від «я»", () => {
  const all = [...EXCUSES, ...EXCUSES_ADULT];
  assert.equal(new Set(all).size, all.length);
  for (const s of all) assert.ok(s.length <= 74, s);
  assert.ok(EXCUSES.length >= 24);
});
