import { test } from "node:test";
import assert from "node:assert/strict";
import { SEA_FLEET, SEA_POINTS, seaPattern, seaSize, type SeaPrivate, type SeaPublic } from "@vechirka/shared";
import { SeaGame } from "../src/games/sea/SeaGame.ts";
import { fakeContext } from "./fakeContext.ts";

function setup(names = ["Оля", "Тарас", "Іра"], rounds = 6, events?: (string | null)[]) {
  const f = fakeContext<SeaPublic, SeaPrivate>(names);
  const g = new SeaGame(f.ctx, rounds, events as never);
  g.start();
  return { f, g };
}

test("візерунки пострілів і розмір моря", () => {
  assert.deepEqual(seaPattern(10, 0, "bomb").sort((a, b) => a - b), [0, 1, 10]);
  assert.deepEqual(seaPattern(10, 55, "bomb").sort((a, b) => a - b), [45, 54, 55, 56, 65]);
  assert.deepEqual(seaPattern(10, 55, "salvo"), [54, 55, 56]);
  assert.deepEqual(seaPattern(10, 55, "salvo", { vertical: true }), [45, 55, 65]);
  assert.deepEqual(seaPattern(10, 5, "double", { cell2: 9 }), [5, 9]);
  assert.equal(seaPattern(10, 37, "torpedo").length, 10);
  assert.equal(seaSize(2), 9);
  assert.equal(seaSize(3), 10);
  assert.equal(seaSize(5), 12);
  assert.equal(seaSize(8), 14);
});

test("розстановка: флоти не перетинаються, свої кораблі не торкаються; перемішування", () => {
  const { f, g } = setup(["А", "Б", "В", "Г", "Ґ", "Д", "Е", "Є"]);
  const all = new Set<number>();
  for (const [, ships] of g.fleets) {
    assert.equal(ships.length, SEA_FLEET.length);
    for (const s of ships) for (const c of s.cells) {
      assert.ok(!all.has(c), "кораблі не перетинаються");
      all.add(c);
    }
  }
  f.until("place");
  const before = JSON.stringify(f.priv.p0.ships);
  g.onAction("p0", { type: "reroll" });
  assert.notEqual(JSON.stringify(f.priv.p0.ships), before);
  assert.equal(f.priv.p0.rerolls, 4);
});

/** Клітинки, де немає нічого (ні кораблів, ні скарбів, ні мін) */
const empty = (g: SeaGame) => g.cells.map((_, i) => i).filter((c) => !g.objects.has(c) && ![...g.fleets.values()].some((sh) => sh.some((s) => s.cells.includes(c))));

test("постріли: влучання, потоплення, міна, скарб, дружній вогонь, повтор", () => {
  const { f, g } = setup(["Оля", "Тарас"], 6, [null, null, null, null, null, null]);
  f.until("place");
  g.onAction("p0", { type: "ready" });
  g.onAction("p1", { type: "ready" });
  f.until("aim");
  const enemy = g.fleets.get("p1")!;
  const one = enemy.find((s) => s.cells.length === 1)!;
  const mine = [...g.objects].find(([, v]) => v === "mine")![0];
  g.onAction("p0", { type: "aim", cell: one.cells[0] });
  g.onAction("p1", { type: "aim", cell: mine });
  f.until("resolve");
  const s0 = f.pub.shots.find((s) => s.by === "p0")!;
  assert.deepEqual(s0.results, ["sunk"]);
  assert.equal(s0.points, SEA_POINTS.hit + SEA_POINTS.sinkPerDeck);
  assert.equal(f.pub.cells[one.cells[0]], "s");
  assert.equal(f.pub.owners[one.cells[0]], "p1");
  assert.equal(f.scores.p1, SEA_POINTS.mine);
  assert.equal(f.pub.cells[mine], "x");

  f.until("aim");
  g.hands.set("p0", []);
  const treasure = [...g.objects].find(([, v]) => v === "treasure")![0];
  const own = g.fleets.get("p1")![0].cells[0];
  g.onAction("p0", { type: "aim", cell: treasure });
  g.onAction("p1", { type: "aim", cell: own });
  f.until("resolve");
  const got = f.priv.p0.hand.length + (f.priv.p0.shield ? 1 : 0);
  assert.equal(got, 1, "скарб дає фішечку або щит");
  assert.deepEqual(f.pub.shots.find((s) => s.by === "p1")!.results, ["own"]);

  f.until("aim");
  g.onAction("p0", { type: "aim", cell: treasure });
  f.until("resolve");
  assert.deepEqual(f.pub.shots.find((s) => s.by === "p0")!.results, ["repeat"]);
});

test("фішечки: бомба, радар, торпеда; падлянки: чорнило, абордаж; щит", () => {
  const { f, g } = setup(["Оля", "Тарас", "Іра"], 8, [null, null, null, null, null, null, null, null]);
  f.until("place");
  for (const id of ["p0", "p1", "p2"]) g.onAction(id, { type: "ready" });
  f.until("aim");
  g.hands.set("p0", ["bomb", "ink"]);
  g.hands.set("p1", ["radar"]);
  g.hands.set("p2", ["hook"]);
  g.shields.add("p2");
  const free = empty(g).filter((c) => c > g.size && c < g.size * (g.size - 1) && c % g.size > 0 && c % g.size < g.size - 1);
  g.onAction("p0", { type: "aim", cell: free[0], card: "bomb" });
  g.onAction("p1", { type: "aim", cell: free[1], card: "radar" });
  g.onAction("p2", { type: "aim", cell: free[2], card: "hook", target: "p0" });
  f.until("resolve");
  const bomb = f.pub.shots.find((s) => s.by === "p0")!;
  assert.equal(bomb.cells.length, 5);
  assert.equal(f.priv.p1.radar.length, 1);
  const hook = f.pub.shots.find((s) => s.by === "p2")!;
  assert.equal(hook.stolen, "ink");
  assert.deepEqual(f.priv.p2.hand, ["ink"]);
  assert.deepEqual(f.priv.p0.hand, []);

  // Чорнило на Олю
  f.until("aim");
  g.onAction("p2", { type: "aim", cell: free[3], card: "ink", target: "p0" });
  f.until("resolve");
  f.until("aim");
  assert.ok(f.priv.p0.inked && f.pub.inked.includes("p0"));

  // Щит Іри відбиває влучання; торпеда пливе до першого корабля
  const target = g.fleets.get("p2")![0].cells[0];
  g.hands.set("p1", ["torpedo"]);
  g.onAction("p0", { type: "aim", cell: target });
  g.onAction("p1", { type: "aim", cell: g.fleets.get("p0")![0].cells[0], card: "torpedo" });
  f.until("resolve");
  assert.deepEqual(f.pub.shots.find((s) => s.by === "p0")!.results, ["shield"]);
  assert.equal(f.pub.cells[target], "b");
  const torpedo = f.pub.shots.find((s) => s.by === "p1")!;
  assert.equal(torpedo.cells.length, 1);
  assert.ok(torpedo.aimed.length >= 1);
});

test("кракен б'є флот лідера; гра закінчується, коли на плаву один флот", () => {
  const { f, g } = setup(["Оля", "Тарас"], 30, [null, "kraken", ...Array(28).fill(null)]);
  f.until("place");
  g.onAction("p0", { type: "ready" });
  g.onAction("p1", { type: "ready" });
  f.until("aim");
  const one = g.fleets.get("p1")!.find((s) => s.cells.length === 1)!;
  g.onAction("p0", { type: "aim", cell: one.cells[0] });
  f.until("event");
  assert.equal(f.pub.event, "kraken");
  assert.equal(f.pub.kraken.length, 1);
  assert.equal(f.pub.owners[f.pub.kraken[0]], "p0", "лідер — Оля");
  // Тарас топить усе, що лишилося в Олі
  for (let i = 0; i < 20 && f.pub.phase !== "final"; i++) {
    f.until("aim");
    const deck = g.fleets.get("p0")!.flatMap((s) => s.cells.filter((c) => !s.hits.includes(c)))[0];
    if (deck === undefined) break;
    g.hands.set("p1", []);
    g.onAction("p1", { type: "aim", cell: deck });
    g.onAction("p0", { type: "aim", cell: empty(g).find((c) => !f.pub.cells[c]) ?? 0 });
    f.advance(30_000);
  }
  f.until("final");
  assert.equal(f.pub.fleets.p0.alive, 0);
  assert.ok(f.pub.awards.some((a) => a.id === "kraken"));
  assert.ok(f.scores.p1 > SEA_POINTS.lastAfloat);
});

test("події: шторм змиває «мимо», течія переносить цілі кораблі, магніт притягує постріл", () => {
  const { f, g } = setup(["Оля", "Тарас"], 6, [null, "storm", "drift", "magnet", null, null]);
  f.until("place");
  g.onAction("p0", { type: "ready" });
  g.onAction("p1", { type: "ready" });
  f.until("aim");
  // Багато промахів через подвійні постріли
  const free = empty(g);
  for (const c of free.slice(0, 30)) g.cells[c] = "m";
  f.until("event");
  assert.equal(f.pub.event, "storm");
  const left = free.slice(0, 30).filter((c) => f.pub.cells[c] === "m").length;
  assert.ok(left > 0 && left < 30, `${left}`);
  f.until("resolve");
  const before = JSON.stringify([...g.fleets.values()].map((sh) => sh.map((s) => s.cells)));
  f.until("event");
  assert.equal(f.pub.event, "drift");
  assert.notEqual(JSON.stringify([...g.fleets.values()].map((sh) => sh.map((s) => s.cells))), before);
  f.until("resolve");
  f.until("aim");
  assert.equal(f.pub.event, "magnet");
  g.merchant = null;
  // Порожня клітинка поруч із кораблем Тараса — постріл Олі притягнеться
  const deck = g.fleets.get("p1")!.flatMap((s) => s.cells).find((c) => !f.pub.cells[c])!;
  const n = g.size;
  const near = [deck - 1, deck + 1, deck - n, deck + n].find((c) => c >= 0 && c < n * n && Math.abs((c % n) - (deck % n)) <= 1 && empty(g).includes(c) && !f.pub.cells[c]);
  if (near !== undefined) {
    g.onAction("p0", { type: "aim", cell: near });
    f.until("resolve");
    const shot = f.pub.shots.find((s) => s.by === "p0")!;
    assert.ok(["hit", "sunk"].includes(shot.results[0]), shot.results[0]);
  }
});

test("«До талого»: голоси за режим, раунди без ліміту, підвезення фішечок і кінець — коли лишився один флот", () => {
  const { f, g } = setup(["Оля", "Тарас", "Іра"], 2, [null, null, null, null, null, null, null, null, null, null]);
  g.onAction("p0", { type: "mode", mode: "last" });
  f.until("place");
  assert.deepEqual(f.pub.votes, { p0: "last" });
  g.onAction("p1", { type: "mode", mode: "last" });
  g.onAction("p2", { type: "mode", mode: "rounds" });
  g.onAction("p2", { type: "mode", mode: "bogus" });
  for (const id of ["p0", "p1", "p2"]) g.onAction(id, { type: "ready" });
  f.until("aim");
  assert.equal(f.pub.mode, "last");
  assert.equal(f.pub.totalRounds, 0, "без ліміту");

  // Стріляємо в порожнечу: звичайний ліміт (2 раунди) не закінчує гру
  const pass = () => {
    const free = empty(g).filter((c) => g.cells[c] === "");
    ["p0", "p1", "p2"].forEach((id, i) => g.onAction(id, { type: "aim", cell: free[i] }));
    f.until("resolve");
    f.until("aim");
  };
  for (const id of ["p0", "p1", "p2"]) g.hands.set(id, []);
  pass();
  pass();
  assert.equal(f.pub.round, 3);
  assert.equal(f.pub.supply, true, "після звичайних раундів підвезли фішечки");
  assert.ok(f.priv.p0.hand.length === 1 && f.priv.p2.hand.length === 1);
  pass();
  assert.equal(f.pub.supply, false);

  // Топимо флоти Тараса й Іри — гра закінчується, перемога за Олею
  for (const id of ["p1", "p2"]) for (const s of g.fleets.get(id)!) s.hits = [...s.cells];
  const free = empty(g).filter((c) => g.cells[c] === "");
  ["p0", "p1", "p2"].forEach((id, i) => g.onAction(id, { type: "aim", cell: free[i] }));
  f.until("final");
  assert.ok(f.scores.p0 >= SEA_POINTS.lastAfloat);
});

test("без голосів — звичайні раунди", () => {
  const { f, g } = setup(["Оля", "Тарас"], 6);
  f.until("place");
  g.onAction("p0", { type: "ready" });
  g.onAction("p1", { type: "ready" });
  f.until("aim");
  assert.equal(f.pub.mode, "rounds");
  assert.equal(f.pub.totalRounds, 6);
});

/** Порожнє море на трьох, кораблі ставимо самі */
function lab(names = ["Оля", "Тарас", "Іра"], events: (string | null)[] = Array(20).fill(null)) {
  const { f, g } = setup(names, 20, events);
  f.until("aim");
  g.objects.clear();
  g.shields.clear();
  for (const p of f.players) g.hands.set(p.id, []);
  return { f, g, n: g.size };
}
const ship = (...cells: number[]) => ({ cells, hits: [] as number[] });
const round = (f: ReturnType<typeof setup>["f"], g: SeaGame, shots: Record<string, object>) => {
  for (const [id, a] of Object.entries(shots)) g.onAction(id, { type: "aim", ...a });
  f.until("resolve");
};

test("гідрофон: промах показує, скільки палуб на плаву довкола; попливли — число змінилось", () => {
  const { f, g, n } = lab();
  g.fleets.set("p0", [ship(0)]);
  g.fleets.set("p1", [ship(n * 4 + 4, n * 4 + 5), ship(n * 9 + 9)]);
  g.fleets.set("p2", [ship(n * 6 + 5)]);
  round(f, g, { p0: { cell: n * 5 + 5 }, p1: { cell: n * 8 + 2 } });
  assert.equal(f.pub.near[n * 5 + 5], 3);
  assert.equal(f.pub.near[n * 8 + 2], 0);
  f.until("aim");
  round(f, g, { p0: { cell: n * 4 + 5 } });
  assert.equal(f.pub.near[n * 5 + 5], 2, "підбита палуба вже не чутна");
  f.until("aim");
  g.onAction("p2", { type: "move", cell: n * 6 + 5, dir: 2 });
  f.until("resolve");
  assert.equal(f.pub.near[n * 5 + 5], 1, "корабель відплив");
});

test("розстановка вручну: свої не торкаються, за край не можна; зайняте місце розсуває", () => {
  const { f, g } = setup();
  f.until("place");
  const n = g.size;
  g.fleets.set("p0", [ship(0, 1, 2), ship(n * 9)]);
  g.fleets.set("p1", [ship(n * 5 + 5, n * 5 + 6)]);
  g.fleets.set("p2", [ship(n * 9 + 9)]);
  g.onAction("p0", { type: "place", ship: 1, cell: n + 1, vertical: false });
  assert.deepEqual(f.priv.p0?.ships.length ? g.fleets.get("p0")![1].cells : null, [n * 9], "упритул до свого — ні");
  g.onAction("p0", { type: "place", ship: 0, cell: n * 5 + 8, vertical: false });
  assert.deepEqual(g.fleets.get("p0")![0].cells, [0, 1, 2], "за край — ні");
  // На чужий корабель стати можна: гра не видає, що там хтось є
  g.onAction("p0", { type: "place", ship: 0, cell: n * 4 + 5, vertical: true });
  assert.deepEqual(g.fleets.get("p0")![0].cells, [n * 4 + 5, n * 5 + 5, n * 6 + 5]);
  g.settle();
  const all = [...g.fleets.values()].flatMap((s) => s.flatMap((x) => x.cells));
  assert.equal(new Set(all).size, all.length, "після розсування ніхто не лежить на іншому");
  assert.equal(all.length, 7);
});

test("купець: видно всім, пливе на 1–3 клітинки, здобич ділять усі, хто влучив", () => {
  const { f, g, n } = lab();
  for (const [i, id] of ["p0", "p1", "p2"].entries()) g.fleets.set(id, [ship(n * 9 + i * 3)]);
  round(f, g, {});
  f.until("aim");
  round(f, g, {});
  f.until("aim");
  assert.equal(f.pub.round, 3);
  const m = g.merchant!;
  assert.equal(m.cells.length, 3);
  const from = [...m.cells];
  // Стріляємо туди, де середня палуба буде щонайменше раз за три раунди
  round(f, g, { p0: { cell: from[1] + m.dir * 2 }, p1: { cell: from[1] + m.dir * 2 } });
  const moved = (m.cells[0] - from[0]) * m.dir;
  assert.ok(moved >= 1 && moved <= 3);
  assert.deepEqual(f.pub.shots.map((s) => s.results[0]), ["merchant", "merchant"], "двоє в одну палубу — обом зараховано");
  assert.equal(f.pub.cells[from[1] + m.dir * 2], "", "що під купцем — таємниця");
  assert.equal(f.scores.p0, SEA_POINTS.merchant);
  m.hits = [0, 1, 2];
  f.until("aim");
  assert.ok(g.merchant);
  round(f, g, { p2: { cell: n * 9 + 1 } });
  assert.ok(g.merchant!.sunk);
  assert.deepEqual([f.priv.p0.hand.length, f.priv.p1.hand.length, f.priv.p2.hand.length], [1, 1, 0]);
  f.until("aim");
  assert.equal(f.pub.merchant, null);
});

test("нагорода за лідера, привид стріляє двічі, залп показано від бризок до потоплення", () => {
  const { f, g, n } = lab();
  g.fleets.set("p0", [ship(n * 2, n * 2 + 1, n * 2 + 2)]);
  g.fleets.set("p1", [ship(n * 4), ship(n * 4 + 5, n * 4 + 6)]);
  g.fleets.set("p2", [ship(n * 6)]);
  round(f, g, { p0: { cell: n * 6 } });
  assert.equal(f.pub.fleets.p2.alive, 0);
  for (let i = 0; i < 3; i++) {
    f.until("aim");
    if (i < 2) round(f, g, {});
  }
  assert.equal(f.pub.round, 4);
  assert.equal(f.pub.bounty, "p0");
  g.merchant = null;
  round(f, g, { p2: { cell: n * 2, cell2: n * 4 }, p0: { cell: n * 8 }, p1: { cell: n * 8 + 4 } });
  const ghost = f.pub.shots.at(-1)!;
  assert.equal(ghost.by, "p2", "потоплення — наостанок");
  assert.deepEqual(ghost.results, ["hit", "sunk"]);
  assert.equal(ghost.points, SEA_POINTS.hit * 2 + SEA_POINTS.bounty + SEA_POINTS.sinkPerDeck);
  assert.ok(f.pub.shots.every((s, i, a) => !i || s.at > a[i - 1].at));
  f.until("aim");
  round(f, g, { p1: { cell: n * 8 + 6, cell2: n * 8 + 8 } });
  assert.equal(f.pub.shots.find((s) => s.by === "p1")!.cells.length, 1, "живому флоту — один постріл");
});

test("сигнальна ракета освітлює квадрат на один раунд; втекти ще можна", () => {
  const { f, g } = setup(["Оля", "Тарас"], 6, [null, "flare", null]);
  f.until("event");
  const fl = f.pub.flare!;
  assert.equal(fl.area.length, 16);
  const real = [...g.fleets.values()].flatMap((s) => s.flatMap((x) => x.cells.filter((c) => !x.hits.includes(c)))).filter((c) => fl.area.includes(c));
  assert.deepEqual([...fl.decks].sort((a, b) => a - b), real.sort((a, b) => a - b));
  f.until("aim");
  assert.ok(f.pub.flare);
  f.until("resolve");
  assert.equal(f.pub.flare, null);
});

test("нагороду за потоплення ділять усі влучні", () => {
  const { f, g, n } = lab();
  g.fleets.set("p0", [ship(0)]);
  g.fleets.set("p1", [ship(n * 2)]);
  g.fleets.set("p2", [ship(n * 5, n * 5 + 1), ship(n * 8)]);
  g.fleets.get("p2")![0].hits.push(n * 5);
  round(f, g, { p0: { cell: n * 5 + 1 }, p1: { cell: n * 5 + 1 } });
  assert.deepEqual([f.scores.p0, f.scores.p1], Array(2).fill(SEA_POINTS.hit + SEA_POINTS.sinkPerDeck));
});
