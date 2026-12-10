import { test } from "node:test";
import assert from "node:assert/strict";
import { GOLF, GOLF_COURSES, GOLF_TWIST_FX, golfHolePoints, teeSpots, type GolfCourse, type GolfPublic, type GolfTrack } from "@vechirka/shared";
import { freeSpot, simulateStroke } from "../src/games/golf/physics.ts";
import { GolfGame, GOLF_TIMING, planGolfTwists } from "../src/games/golf/GolfGame.ts";
import { fakeContext } from "./fakeContext.ts";

const box: GolfCourse = {
  id: "t",
  name: "т",
  par: 2,
  tee: [200, 500],
  hole: [1000, 500],
  shape: [
    [100, 100],
    [1500, 100],
    [1500, 900],
    [100, 900],
  ],
};

const one = (c: GolfCourse, x: number, y: number, dx: number, dy: number, power: number, opts = {}) => {
  const v = power * GOLF.maxSpeed;
  const len = Math.hypot(dx, dy);
  return simulateStroke(c, [{ x, y, active: true, vx: (dx / len) * v, vy: (dy / len) * v }], opts);
};

/** Сила, з якою м'яч зупиниться через d одиниць на траві */
const powerFor = (d: number) => Math.min(1, Math.sqrt(2 * GOLF.friction * d) / GOLF.maxSpeed);

test("фізика: лагідний удар у лунку — влучив; занадто сильний — перелітає", () => {
  const ok = one(box, 200, 500, 1, 0, powerFor(820));
  assert.ok(ok.holed[0] > 0, "влучив");
  const fast = one(box, 200, 500, 1, 0, 1);
  const passed = fast.frames.findIndex((f) => f[0] > 1300);
  assert.ok(passed > 0 && (fast.holed[0] === -1 || fast.holed[0] > passed), "спершу проскочив лунку");
  assert.ok(fast.frames.every((f) => f[0] >= 100 && f[0] <= 1500), "не вилітає за борт");
});

test("фізика: стіни відбивають, пісок гальмує, вода топить, портал переносить", () => {
  const wall = one(box, 1300, 500, 1, 0, 0.5);
  assert.ok(wall.pos[0].x < 1450, "відскочив від правого борту");
  const sandy = { ...box, sand: [[[300, 100], [1500, 100], [1500, 900], [300, 900]] as [number, number][]] };
  const s1 = one(box, 200, 300, 1, 0, 0.5);
  const s2 = one(sandy, 200, 300, 1, 0, 0.5);
  assert.ok(s2.pos[0].x < s1.pos[0].x - 200, "у піску їде коротше");
  const wet = { ...box, water: [[[600, 200], [800, 200], [800, 400], [600, 400]] as [number, number][]] };
  const w = one(wet, 200, 300, 1, 0, 0.6);
  assert.ok(w.water[0] > 0);
  const port = { ...box, portals: [{ a: [500, 300] as [number, number], b: [500, 700] as [number, number] }] };
  const p = one(port, 200, 300, 1, 0, powerFor(500));
  assert.ok(p.pos[0].y > 600, `перенесло вниз: ${JSON.stringify(p.pos[0])}`);
});

test("фізика: велика лунка ловить те, що звичайна пропускає; магніт притягує", () => {
  const miss = one(box, 200, 545, 1, 0, powerFor(820));
  assert.equal(miss.holed[0], -1);
  const big = one(box, 200, 545, 1, 0, powerFor(820), { holeScale: GOLF_TWIST_FX.bigHole });
  assert.ok(big.holed[0] > 0);
  const magnet = one(box, 200, 580, 1, 0, powerFor(820), { magnet: true });
  assert.ok(magnet.holed[0] > 0 || Math.hypot(magnet.pos[0].x - 1000, magnet.pos[0].y - 500) < 80);
});

test("фізика: м'ячі штовхають один одного", () => {
  const r = simulateStroke(box, [
    { x: 300, y: 500, active: true, vx: 900, vy: 0 },
    { x: 600, y: 500, active: true, vx: 0, vy: 0 },
  ]);
  assert.ok(r.pos[1].x > 700, "другий м'яч поїхав");
  assert.equal(r.rams[0], 1);
  assert.ok(r.hits.some((h) => h[2] === 1));
});

/** Найкращий удар перебором: влучити або підійти якомога ближче */
function bestShot(c: GolfCourse, x: number, y: number) {
  let best: { dx: number; dy: number; power: number; score: number } | null = null;
  for (let a = 0; a < 360; a += 4)
    for (let p = 0.08; p <= 1.001; p += 0.08) {
      const dx = Math.cos((a * Math.PI) / 180);
      const dy = Math.sin((a * Math.PI) / 180);
      const r = one(c, x, y, dx, dy, p);
      const score = r.holed[0] >= 0 ? -1 : r.water[0] >= 0 ? 1e9 : pathCost(c, r.pos[0].x, r.pos[0].y);
      if (!best || score < best.score) best = { dx, dy, power: p, score };
    }
  return best!;
}

/** Відстань до лунки з урахуванням порталів (для лунки, розділеної стіною) */
function pathCost(c: GolfCourse, x: number, y: number) {
  const direct = Math.hypot(c.hole[0] - x, c.hole[1] - y);
  if (!c.portals || x > 800) return direct;
  return Math.min(...c.portals.flatMap((p) => [p.a, p.b].filter((e) => e[0] < 800).map((e) => Math.hypot(e[0] - x, e[1] - y) + 600)));
}

test("кожна лунка: ті й лунка на вільному місці, пройти можна за пар + 2", () => {
  for (const c of GOLF_COURSES) {
    for (const [x, y] of teeSpots(c, 8)) assert.ok(freeSpot(c, x, y), `${c.id}: ті ${x},${y}`);
    assert.ok(freeSpot(c, c.hole[0], c.hole[1]), `${c.id}: лунка`);
    let [x, y] = c.tee;
    let strokes = 0;
    for (; strokes < GOLF.maxStrokes; ) {
      strokes++;
      const s = bestShot(c, x, y);
      const r = one(c, x, y, s.dx, s.dy, s.power);
      if (r.holed[0] >= 0) break;
      ({ x, y } = r.pos[0]);
      assert.ok(strokes < GOLF.maxStrokes, `${c.id}: не влучили`);
    }
    assert.ok(strokes <= c.par + 2, `${c.id}: ${strokes} ударів`);
  }
});

test("бали: менше ударів — більше; фінал ×2; не влучив — нуль", () => {
  assert.equal(golfHolePoints(1, true, false), 800);
  assert.equal(golfHolePoints(3, true, false), 400);
  assert.equal(golfHolePoints(3, true, true), 800);
  assert.equal(golfHolePoints(7, false, false), 0);
  let seed = 5;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const plan = planGolfTwists(600, rnd);
  const share = plan.filter((x) => x !== null).length / plan.length;
  assert.ok(share > 0.6 && share < 0.9, `${share}`);
  assert.ok(plan.every((x) => x === null || x === 2 || x === 3));
});

/** Гравці б'ють найкращим ударом (не зважаючи на інших) */
function shootAll(game: GolfGame, pub: GolfPublic, course: GolfCourse, skip: string[] = []) {
  for (const b of pub.balls) {
    if (b.done || b.shot || skip.includes(b.id)) continue;
    const s = bestShot(course, b.x, b.y);
    game.onAction(b.id, { t: "shoot", dx: s.dx, dy: s.dy, power: s.power });
  }
}

test("гра: усі б'ють одночасно, м'ячі летять разом, повна гра до фіналу", () => {
  const f = fakeContext<GolfPublic, never>(["Оля", "Петро", "Марта"]);
  const game = new GolfGame(f.ctx);
  game.start();
  f.until("aim");
  assert.equal(f.pub.hole!.number, 1);
  assert.equal(f.pub.stroke, 1);
  let strokes = 0;
  for (let i = 0; i < 4000 && f.pub.phase !== "final"; i++) {
    if (f.pub.phase === "aim" && f.pub.balls.some((b) => !b.done && !b.shot)) {
      const course = GOLF_COURSES[f.pub.hole!.index];
      shootAll(game, f.pub, course);
      assert.ok(f.pub.balls.every((b) => b.done || b.shot));
      strokes++;
      f.advance(GOLF_TIMING.allShot + 10);
      assert.equal(f.pub.phase, "rolling", "полетіли, не чекаючи таймера");
      const track = f.frames.at(-1) as GolfTrack;
      assert.equal(track.shot, f.pub.shotNo);
      assert.equal(track.frames[0].length, 6, "усі три м'ячі в одній траєкторії");
    } else f.advance(250);
  }
  assert.equal(f.pub.phase, "final");
  for (const id of ["p0", "p1", "p2"]) assert.equal(f.pub.card[id].length, GOLF_COURSES.length);
  const expected = Object.fromEntries(
    Object.entries(f.pub.card).map(([id, holes]) => [id, holes.reduce((s, n, h) => s + golfHolePoints(n, n <= GOLF.maxStrokes, h === holes.length - 1), 0)]),
  );
  for (const id of Object.keys(expected)) assert.equal(f.scores[id] ?? 0, expected[id], id);
  assert.ok(strokes >= GOLF_COURSES.length);
  game.dispose();
});

test("гра: не вдарив — удар згорає; хто без зв'язку — на нього не чекаємо; вичерпав удари — 7", () => {
  const f = fakeContext<GolfPublic, never>(["А", "Б", "В"]);
  const game = new GolfGame(f.ctx);
  game.start();
  f.until("aim");
  f.players[2].connected = false;
  game.onConnectionChange();
  game.onAction("p0", { t: "shoot", dx: 0, dy: -1, power: 0.05 });
  // p1 не б'є — чекаємо таймера
  f.advance(GOLF_TIMING.allShot + 10);
  assert.equal(f.pub.phase, "aim");
  f.advance(GOLF_TIMING.aim);
  assert.ok(["rolling", "result"].includes(f.pub.phase));
  const b = Object.fromEntries(f.pub.balls.map((x) => [x.id, x]));
  assert.equal(b.p0.strokes, 1);
  assert.equal(b.p1.strokes, 1);
  assert.equal(b.p2.strokes, 0, "без зв'язку — удар не рахується");
  assert.deepEqual(f.pub.last!.skipped, ["p1"]);
  // Далі ніхто не б'є: лунка закінчується, коли вичерпано удари
  for (let i = 0; i < 400 && (f.pub.phase as string) !== "holeEnd"; i++) f.advance(1000);
  assert.equal(f.pub.phase as string, "holeEnd");
  assert.deepEqual(f.pub.card.p0, [GOLF.maxStrokes + 1]);
  assert.equal(f.pub.holePoints!.p0, 0);
  game.dispose();
});

test("підлянки: «Задом наперед» і «Ватні руки» — лише для лідера, «Рокіровка» міняє м'ячі місцями", () => {
  process.env.GOLF_TWISTS = "mirror,weak,swap";
  const f = fakeContext<GolfPublic, never>(["А", "Б", "В"]);
  const game = new GolfGame(f.ctx);
  delete process.env.GOLF_TWISTS;
  game.start();
  f.until("aim");
  // Перший удар: А б'є до лунки, решта — ледь-ледь
  const c = GOLF_COURSES[0];
  game.onAction("p0", { t: "shoot", dx: 1, dy: 0, power: 0.45 });
  game.onAction("p1", { t: "shoot", dx: 0, dy: 1, power: 0.05 });
  game.onAction("p2", { t: "shoot", dx: 0, dy: -1, power: 0.05 });
  f.until("twist");
  const tw = f.pub.twist!;
  assert.equal(tw.kind, "mirror");
  const dist = (id: string) => {
    const b = f.pub.balls.find((x) => x.id === id)!;
    return Math.hypot(b.x - c.hole[0], b.y - c.hole[1]);
  };
  const leader = tw.player!;
  assert.ok(f.pub.balls.filter((b) => !b.done).every((b) => dist(leader) <= dist(b.id)), "лідер — найближчий до лунки");
  f.until("aim");
  const other = f.pub.balls.find((b) => b.id !== leader && !b.done)!.id;
  game.onAction(leader, { t: "aim", dx: 1, dy: 0, power: 0.4 });
  game.onAction(other, { t: "aim", dx: 1, dy: 0, power: 0.4 });
  assert.deepEqual(f.pub.aims[leader] ?? null, null, "приціли публікуються пачкою");
  f.advance(150);
  assert.equal(f.pub.aims[leader].dx, -1, "лідер б'є навпаки");
  assert.equal(f.pub.aims[other].dx, 1);
  shootAll(game, f.pub, c);
  f.until("twist");
  assert.equal(f.pub.twist!.kind, "weak");
  f.until("aim");
  const w = f.pub.twist!.player!;
  game.onAction(w, { t: "aim", dx: 0, dy: 1, power: 1 });
  f.advance(150);
  assert.equal(f.pub.aims[w].power, GOLF_TWIST_FX.weak);
  shootAll(game, f.pub, c);
  // Рокіровка — якщо в грі ще двоє
  for (let i = 0; i < 200 && f.pub.phase !== "twist" && f.pub.phase !== "holeEnd"; i++) f.advance(250);
  if (f.pub.phase === "twist") {
    assert.equal(f.pub.twist!.kind, "swap");
    assert.ok(f.pub.twist!.other && f.pub.twist!.other !== f.pub.twist!.player);
  }
  game.dispose();
});
