import { test } from "node:test";
import assert from "node:assert/strict";
import { GOLF, GOLF_COIN, GOLF_COURSES, GOLF_HAND, GOLF_HOLES_PER_GAME, GOLF_SUMO, GOLF_TWIST_FX, flipGolfCourse, golfArena, golfCourse, golfHolePoints, golfPinAt, golfRingPoints, pointInPoly, teeSpots, type GolfCourse, type GolfMode, type GolfPublic, type GolfTrack, type GolfTrick } from "@vechirka/shared";
import { freeSpot, simulateStroke, type StrokeOptions } from "../src/games/golf/physics.ts";
import { GolfGame, GOLF_TIMING, pickGolfCourses, planGolfTwists } from "../src/games/golf/GolfGame.ts";
import { golfBotShot, golfPath } from "../src/games/golf/bot.ts";
import { fakeContext } from "./fakeContext.ts";

const box: GolfCourse = {
  id: "t",
  name: "т",
  par: 2,
  tier: 1,
  tee: [200, 500],
  hole: [1000, 500],
  shape: [
    [100, 100],
    [1500, 100],
    [1500, 900],
    [100, 900],
  ],
};

const one = (c: GolfCourse, x: number, y: number, dx: number, dy: number, power: number, opts: StrokeOptions = {}, trick?: GolfTrick) => {
  const v = power * GOLF.maxSpeed;
  const len = Math.hypot(dx, dy);
  return simulateStroke(c, [{ x, y, active: true, vx: (dx / len) * v, vy: (dy / len) * v, trick }], opts);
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

/** Найкращий удар перебором: влучити, натиснути кнопку зачиненої брами або підійти якомога ближче (обхідним шляхом) */
const paths = new Map<string, (x: number, y: number) => number>();
function bestShot(c: GolfCourse, x: number, y: number, clock = 0, gone: ReadonlySet<string> = new Set()) {
  const gate = (c.gates ?? []).findIndex((_, k) => !gone.has(`g${k}`));
  const key = `${c.id}|${gate}`;
  if (!paths.has(key)) paths.set(key, golfPath(c, gate >= 0 ? c.gates![gate].button : c.hole));
  const dist = paths.get(key)!;
  let best: { dx: number; dy: number; power: number; score: number } | null = null;
  for (let a = 0; a < 360; a += 5)
    for (let p = 0.1; p <= 1.001; p += 0.1) {
      const dx = Math.cos((a * Math.PI) / 180);
      const dy = Math.sin((a * Math.PI) / 180);
      const r = one(c, x, y, dx, dy, p, { clock, gone });
      const pressed = gate >= 0 && r.fx.some((f) => f.id === `g${gate}`);
      const score = r.holed[0] >= 0 ? -1 : r.water[0] >= 0 ? 1e9 : pressed ? 0 : dist(r.pos[0].x, r.pos[0].y);
      if (!best || score < best.score) best = { dx, dy, power: p, score };
      if (score === -1) return best;
    }
  return best!;
}

/** Скільки ударів треба, щоб пройти лунку самотужки */
function solve(c: GolfCourse) {
  let [x, y] = c.tee;
  let clock = 0;
  const gone = new Set<string>();
  for (let strokes = 1; strokes <= GOLF.maxStrokes; strokes++) {
    const s = bestShot(c, x, y, clock, gone);
    const r = one(c, x, y, s.dx, s.dy, s.power, { clock, gone });
    clock += r.time;
    for (const f of r.fx) if (f.k === "gone") gone.add(f.id!);
    if (r.holed[0] >= 0) return strokes;
    ({ x, y } = r.pos[0]);
  }
  return Infinity;
}

const HOLES = GOLF_COURSES.filter((c) => !c.rule);
for (const part of [0, 1, 2])
  test(`кожна лунка: ті й лунка на вільному місці, пройти можна за пар + 2 (частина ${part + 1})`, () => {
    for (const c of HOLES.filter((_, i) => i % 3 === part)) {
      for (const [x, y] of teeSpots(c, 8)) assert.ok(freeSpot(c, x, y), `${c.id}: ті ${x},${y}`);
      for (const [x, y] of [c.hole, c.holeTo ?? c.hole]) assert.ok(freeSpot(c, x, y), `${c.id}: лунка`);
      const n = solve(c);
      assert.ok(n <= c.par + 2, `${c.id}: ${n} ударів`);
    }
  });

test("особливі поля: старт на вільному місці, монети — на полі, до всіх можна докотитись", () => {
  for (const c of GOLF_COURSES.filter((c) => c.rule)) {
    for (const [x, y] of teeSpots(c, 8)) assert.ok(freeSpot(c, x, y), `${c.id}: старт ${x},${y}`);
    for (const k of c.coins ?? []) {
      assert.ok(freeSpot(c, k.x, k.y), `${c.id}: монета ${k.x},${k.y}`);
      assert.ok(golfPath(c, [k.x, k.y])(...c.tee) < 1e6, `${c.id}: до монети не дійти`);
    }
    if (c.rule === "target") {
      const best = Math.max(...Array.from({ length: 21 }, (_, i) => one(c, ...c.tee, 1, 0, 0.3 + i * 0.03)).map((r) => (r.water[0] >= 0 ? 0 : golfRingPoints(Math.hypot(r.pos[0].x - c.hole[0], r.pos[0].y - c.hole[1])))));
      assert.ok(best >= 250, `${c.id}: прямим ударом ${best}`);
    }
  }
});

test("дзеркало: поле не змінює правил — той самий удар дає віддзеркалений шлях", () => {
  for (const c of GOLF_COURSES)
    for (const [fx, fy] of [[true, false], [false, true], [true, true]] as const) {
      const m = flipGolfCourse(c, fx, fy);
      assert.deepEqual(golfCourse(m.id), m, "знаходиться за id");
      const a = one(c, ...c.tee, 1, 0.3, 0.7, { clock: 1.3 });
      const b = one(m, ...m.tee, fx ? -1 : 1, fy ? -0.3 : 0.3, 0.7, { clock: 1.3 });
      const [x, y] = [fx ? GOLF.width - b.pos[0].x : b.pos[0].x, fy ? GOLF.height - b.pos[0].y : b.pos[0].y];
      assert.ok(Math.hypot(x - a.pos[0].x, y - a.pos[0].y) < 4, `${m.id}: ${JSON.stringify(a.pos[0])} ≠ ${x},${y}`);
    }
});

test("механізми: трамплін, гармата, ящики, бочки, брама, прискорювач, планета, нора, втікачка", () => {
  const river = { ...box, hole: [1400, 200] as [number, number], water: [[[700, 100], [860, 100], [860, 900], [700, 900]] as [number, number][]] };
  const ramp = { ...river, ramps: [{ poly: [[540, 400], [670, 400], [670, 600], [540, 600]] as [number, number][], dx: 1, dy: 0 }] };
  assert.ok(one(river, 200, 500, 1, 0, 0.9).water[0] > 0, "без трампліна — у воду");
  const jumped = one(ramp, 200, 500, 1, 0, 0.7);
  assert.equal(jumped.water[0], -1, "перелетів річку");
  assert.ok(jumped.fx.some((f) => f.k === "air") && jumped.frames.some((f) => f[0] > 870));
  assert.ok(one(ramp, 200, 500, 1, 0, 0.5).water[0] > 0, "повільно — не долетів");
  const gun = one({ ...river, cannons: [{ x: 560, y: 500, angle: 0, sweep: 0, period: 3, speed: 900, fly: 420 }] }, 200, 500, 1, 0, 0.45);
  assert.ok(gun.fx.some((f) => f.k === "fire") && gun.water[0] === -1 && gun.pos[0].x > 860, "гармата перекинула");

  const crates = { ...box, blocks: [{ x: 700, y: 500, w: 90, h: 800 }] };
  const strong = one(crates, 200, 500, 1, 0, 0.8);
  assert.deepEqual(strong.fx.map((f) => f.id), ["k0"]);
  assert.ok(strong.frames.some((f) => f[0] > 800), "пробив");
  const soft = one(crates, 200, 500, 1, 0, powerFor(500));
  assert.ok(soft.fx.length === 0 && soft.pos[0].x < 660, "легенько — відскочив");
  assert.ok(one(crates, 200, 500, 1, 0, powerFor(700), { gone: new Set(["k0"]) }).pos[0].x > 800, "розбитого ящика вже немає");

  const keg = { ...box, barrels: [[700, 500], [860, 500]] as [number, number][] };
  const bang = simulateStroke(keg, [
    { x: 300, y: 500, active: true, vx: 900, vy: 0 },
    { x: 700, y: 640, active: true, vx: 0, vy: 0 },
  ]);
  assert.equal(bang.fx.filter((f) => f.k === "boom").length, 2, "сусідня бочка теж");
  assert.equal(bang.booms[0], 2);
  assert.ok(bang.frames.some((f) => f[3] > 700), "вибух відкинув чужий м'яч");

  const lock = { ...box, gates: [{ button: [500, 500] as [number, number], wall: [700, 100, 700, 900] as [number, number, number, number] }] };
  assert.ok(one(lock, 200, 300, 1, 0, 0.8).pos[0].x < 700, "зачинено");
  assert.ok(one(lock, 200, 500, 1, 0, powerFor(700)).pos[0].x > 700, "кнопка відчинила");

  const plain = one(box, 200, 300, 1, 0, 0.35).pos[0].x;
  assert.ok(one({ ...box, boosts: [{ poly: [[300, 200], [400, 200], [400, 400], [300, 400]], dx: 1, dy: 0 }] }, 200, 300, 1, 0, 0.35).pos[0].x > plain + 300, "розігнало");
  assert.ok(one({ ...box, wells: [{ x: 700, y: 500, r: 60, R: 350, a: 700 }] }, 200, 300, 1, 0, 0.7).pos[0].y > 320, "планета притягла");
  assert.ok(one({ ...box, wells: [{ x: 700, y: 500, r: 80, R: 350, a: 700, pit: true }] }, 200, 480, 1, 0, 0.7).water[0] > 0, "чорна діра");
  const mole = one({ ...box, hole: [1400, 850], burrows: [[500, 500], [1000, 250]] }, 200, 500, 1, 0, 0.5);
  assert.ok(Math.abs(mole.pos[0].y - 250) < 5 && mole.pos[0].x > 1000, `виліз з іншої нори: ${JSON.stringify(mole.pos[0])}`);

  const run = { ...box, holeTo: [1000, 800] as [number, number], holePeriod: 4 };
  assert.deepEqual(golfPinAt(run, 0), [1000, 500]);
  assert.deepEqual(golfPinAt(run, 2).map(Math.round), [1000, 800]);
  assert.deepEqual(golfPinAt(run, 2, [300, 300]), [300, 300], "підлянка перенесла");
  const cow = { ...box, movers: [{ look: "sheep" as const, r: 40, a: [700, 300] as [number, number], b: [700, 700] as [number, number], period: 4 }] };
  assert.ok(one(cow, 560, 500, 1, 0, 0.6, { clock: 0.95 }).hits.length > 0, "вівця відбила");
});

test("нові прийоми: стрибок летить над водою, бомба розкидає чужих, рятівник котиться по воді", () => {
  const river = { ...box, hole: [1400, 200] as [number, number], water: [[[400, 100], [640, 100], [640, 900], [400, 900]] as [number, number][]] };
  assert.ok(one(river, 200, 500, 1, 0, 0.9).water[0] > 0);
  assert.equal(one(river, 200, 500, 1, 0, 0.7, {}, "jump").water[0], -1);
  assert.equal(one(river, 200, 500, 1, 0, 0.7, {}, "ring").water[0], -1);
  assert.ok(one(river, 200, 500, 1, 0, powerFor(320), {}, "ring").water[0] > 0, "зупинився на воді — потонув");
  const r = simulateStroke(box, [
    { x: 300, y: 500, active: true, vx: 700, vy: 0, trick: "bomb" },
    { x: 560, y: 500, active: true, vx: 0, vy: 0 },
    { x: 600, y: 620, active: true, vx: 0, vy: 0 },
  ]);
  assert.equal(r.fx.filter((f) => f.k === "boom").length, 1);
  assert.ok(r.pos[1].x > 900 && r.frames.some((f) => f[5] > 700), JSON.stringify(r.pos));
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

test("лунки на гру: розминка, середні, фінальна; спершу — ще не зіграні; GOLF_HOLES — примусово", () => {
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const ids = new Set(GOLF_COURSES.map((c) => c.id));
  assert.equal(ids.size, GOLF_COURSES.length, "id не повторюються");
  const used = new Set<string>();
  const seen = new Set<string>();
  for (let g = 0; g < 3; g++) {
    const list = pickGolfCourses(rnd, used, "");
    assert.equal(list.length, GOLF_HOLES_PER_GAME);
    assert.equal(list[0].tier, 1);
    assert.equal(list.at(-1)!.tier, 3);
    assert.ok(list.slice(1, -1).every((c) => c.tier === 2));
    assert.equal(new Set(list.map((c) => c.id)).size, list.length);
    if (g < 2) for (const c of list.slice(1, -1)) assert.ok(!seen.has(c.id), `повтор середньої лунки ${c.id} у грі ${g + 1}`);
    for (const c of list) {
      used.add(`golf:${c.id}`);
      seen.add(c.id);
    }
  }
  assert.deepEqual(pickGolfCourses(rnd, used, "maze, windmill").map((c) => c.id), ["maze", "windmill"]);
});

test("фізика: на льоду м'яч їде далі", () => {
  const icy = { ...box, ice: [[[300, 100], [1500, 100], [1500, 900], [300, 900]] as [number, number][]] };
  const a = one(box, 200, 300, 1, 0, 0.45);
  const b = one(icy, 200, 300, 1, 0, 0.45);
  assert.ok(b.pos[0].x > a.pos[0].x + 300, `${a.pos[0].x} → ${b.pos[0].x}`);
});

test("фізика: млин крутиться з годинником лунки, відбиває м'яч і штовхає той, що стоїть", () => {
  const mill = { ...box, spinners: [{ x: 700, y: 500, len: 150, arms: 2, speed: 1.5 }] };
  // Лопать вертикальна (кут π/2) — м'яч відскакує назад
  const blocked = one(mill, 620, 500, 1, 0, 0.5, { clock: Math.PI / 2 / 1.5 - 0.05 });
  assert.ok(blocked.pos[0].x < 700, `відскочив: ${blocked.pos[0].x}`);
  assert.ok(blocked.hits.length > 0);
  // Повз млин, поза досяжністю лопатей — їде без перешкод
  const open = one(mill, 300, 300, 1, 0, 0.5, { clock: 0 });
  assert.ok(open.pos[0].x > 700, `проїхав: ${open.pos[0].x}`);
  assert.ok(open.time > 0);
  // М'яч стоїть на шляху лопаті; інший м'яч котиться далеко, тож симуляція триває
  const r = simulateStroke(mill, [
    { x: 700, y: 400, active: true, vx: 0, vy: 0 },
    { x: 200, y: 800, active: true, vx: 900, vy: 0 },
  ], { clock: Math.PI / 2 / 1.5 + 0.3 });
  assert.ok(Math.hypot(r.pos[0].x - 700, r.pos[0].y - 400) > 5, `зрушило: ${JSON.stringify(r.pos[0])}`);
});

/** Гравці б'ють найкращим ударом (не зважаючи на інших) */
function shootAll(game: GolfGame, pub: GolfPublic, course: GolfCourse, skip: string[] = []) {
  for (const b of pub.balls) {
    if (b.done || b.shot || skip.includes(b.id)) continue;
    const s = bestShot(course, b.x, b.y, pub.clock, new Set(pub.gone));
    game.onAction(b.id, { t: "shoot", dx: s.dx, dy: s.dy, power: s.power });
  }
}

const classic = (names: string[], mode: GolfMode = "classic") => {
  const f = fakeContext<GolfPublic, never>(names);
  (f.ctx as { mode?: string }).mode = mode;
  return f;
};

test("гра: усі б'ють одночасно, м'ячі летять разом, повна гра до фіналу", () => {
  const f = classic(["Оля", "Петро", "Марта"]);
  const game = new GolfGame(f.ctx);
  game.start();
  f.until("aim");
  assert.equal(f.pub.hole!.number, 1);
  assert.equal(f.pub.stroke, 1);
  let strokes = 0;
  for (let i = 0; i < 4000 && f.pub.phase !== "final"; i++) {
    if (f.pub.phase === "aim" && f.pub.balls.some((b) => !b.done && !b.shot)) {
      const course = golfCourse(f.pub.hole!.course);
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
  for (const id of ["p0", "p1", "p2"]) assert.equal(f.pub.card[id].length, GOLF_HOLES_PER_GAME);
  const expected = Object.fromEntries(
    Object.entries(f.pub.card).map(([id, holes]) => [id, holes.reduce((s, n, h) => s + golfHolePoints(n, n <= GOLF.maxStrokes, h === holes.length - 1), 0)]),
  );
  for (const id of Object.keys(expected)) assert.equal(f.scores[id] ?? 0, expected[id], id);
  assert.ok(strokes >= GOLF_HOLES_PER_GAME);
  game.dispose();
});

test("гра: не вдарив — удар згорає; хто без зв'язку — на нього не чекаємо; вичерпав удари — 7", () => {
  const f = classic(["А", "Б", "В"]);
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
  const f = classic(["А", "Б", "В"]);
  const game = new GolfGame(f.ctx);
  delete process.env.GOLF_TWISTS;
  game.start();
  f.until("aim");
  // Перший удар: А б'є до лунки, решта — ледь-ледь
  const c = golfCourse(f.pub.hole!.course);
  game.onAction("p0", { t: "shoot", dx: c.hole[0] > c.tee[0] ? 1 : -1, dy: 0, power: 0.45 });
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

/** Гра на вказаних полях */
function play(names: string[], holes: string, mode: GolfMode = "mix", env: Record<string, string> = {}) {
  Object.assign(process.env, { GOLF_HOLES: holes, GOLF_TWISTS: "none,none,none,none,none,none,none,none", ...env });
  const f = classic(names, mode);
  const game = new GolfGame(f.ctx);
  game.start();
  for (const k of ["GOLF_HOLES", "GOLF_TWISTS", ...Object.keys(env)]) delete process.env[k];
  f.until("aim");
  return { f, game };
}

test("мішень: три удари всім, бали за кільце, рахунок ударів не псується", () => {
  const { f, game } = play(["А", "Б"], "bullseye", "mix", { GOLF_FLIP: "0" });
  assert.equal(f.pub.hole!.rule, "target");
  assert.equal(f.pub.hole!.limit, 3);
  const c = golfCourse("bullseye");
  for (let k = 0; k < 3; k++) {
    if (k) f.until("aim");
    const b = f.pub.balls[0];
    const d = Math.hypot(c.hole[0] - b.x, c.hole[1] - b.y);
    game.onAction("p0", { t: "shoot", dx: c.hole[0] - b.x, dy: c.hole[1] - b.y, power: Math.max(0.05, powerFor(d)) });
    game.onAction("p1", { t: "shoot", dx: -1, dy: 0, power: 0.05 });
    f.advance(GOLF_TIMING.allShot + 10);
  }
  f.until("holeEnd");
  assert.equal(f.pub.holePoints!.p0, 400);
  const at = f.pub.balls[1];
  assert.equal(f.pub.holePoints!.p1, golfRingPoints(Math.hypot(at.x - c.hole[0], at.y - c.hole[1])));
  assert.deepEqual(f.pub.card, { p0: [0], p1: [0] });
  game.dispose();
});

test("сумо: хто впав — вибув, майданчик меншає, останній забирає все", () => {
  const { f, game } = play(["А", "Б", "В"], "sumo");
  const out = (id: string) => {
    const b = f.pub.balls.find((x) => x.id === id)!;
    game.onAction(id, { t: "shoot", dx: b.x - 800, dy: b.y - 500, power: 1 });
  };
  out("p0");
  game.onAction("p1", { t: "shoot", dx: 800 - f.pub.balls[1].x, dy: 500 - f.pub.balls[1].y, power: 0.12 });
  game.onAction("p2", { t: "shoot", dx: 800 - f.pub.balls[2].x, dy: 500 - f.pub.balls[2].y, power: 0.12 });
  f.until("result");
  assert.deepEqual(f.pub.last!.fell, ["p0"]);
  assert.equal(f.pub.last!.water.length, 0, "без штрафу");
  f.until("aim");
  assert.equal(f.pub.shrink, 0.86);
  assert.ok(f.pub.balls[0].out && !f.pub.balls[1].out);
  game.onAction("p1", { t: "shoot", dx: 0, dy: 1, power: 0.05 });
  out("p2");
  f.until("holeEnd");
  assert.deepEqual(f.pub.holePoints, { p0: 0, p1: 4 * GOLF_SUMO.stay + GOLF_SUMO.last + GOLF_SUMO.alone, p2: GOLF_SUMO.stay });
  game.dispose();
});

test("сумо: за виштовхнутий чужий м'яч — бали", () => {
  const { f, game } = play(["А", "Б"], "sumo");
  // p0 зверху, p1 знизу: p1 підкочується до краю, p0 — до середини, а потім його збиває
  game.onAction("p0", { t: "shoot", dx: 0, dy: 1, power: 0.75 });
  game.onAction("p1", { t: "shoot", dx: 0, dy: 1, power: 0.45 });
  f.until("result");
  assert.ok(!f.pub.balls[1].out);
  f.until("aim");
  game.onAction("p0", { t: "shoot", dx: f.pub.balls[1].x - f.pub.balls[0].x, dy: f.pub.balls[1].y - f.pub.balls[0].y, power: 1 });
  game.onAction("p1", { t: "shoot", dx: 0, dy: -1, power: 0.01 });
  f.until("holeEnd");
  assert.deepEqual(f.pub.last!.fell, ["p1"]);
  assert.deepEqual(f.pub.last!.pushes, { p0: 1 });
  assert.equal(f.pub.holePoints!.p0, GOLF_SUMO.push + 4 * GOLF_SUMO.stay + GOLF_SUMO.last + GOLF_SUMO.alone);
  game.dispose();
});

test("сумо: стояти на краю небезпечно — край обсипається", () => {
  const { f, game } = play(["А", "Б"], "sumo");
  const b = f.pub.balls[0];
  // Докотитись до 400 од від центру (радіус 420) і зупинитись
  game.onAction("p0", { t: "shoot", dx: b.x - 800, dy: b.y - 500, power: Math.sqrt(2 * GOLF.friction * GOLF_SUMO.friction * 170) / (GOLF.maxSpeed * GOLF_SUMO.power) });
  game.onAction("p1", { t: "shoot", dx: 0, dy: 1, power: 0.05 });
  f.until("result");
  assert.ok(!f.pub.balls[0].out, "ще на майданчику");
  f.until("holeEnd");
  assert.ok(f.pub.balls[0].out, "край під ним упав");
  assert.ok(pointInPoly(800, 850, golfArena(golfCourse("sumo"), 1).shape) && !pointInPoly(800, 880, golfArena(golfCourse("sumo"), 0.86).shape));
  game.dispose();
});

test("монети: хто зачепив — того й бали; другому вже не дістанеться", () => {
  const { f, game } = play(["А", "Б"], "vault", "mix", { GOLF_FLIP: "0" });
  const total = f.pub.coins.length;
  // Б'є той, хто стоїть ближче до монет: інакше заважає чужий м'яч
  const [b0, b1] = [...f.pub.balls].sort((a, b) => b.x - a.x);
  game.onAction(b0.id, { t: "shoot", dx: 480 - b0.x, dy: 500 - b0.y, power: 0.6 });
  game.onAction(b1.id, { t: "shoot", dx: -1, dy: 0, power: 0.05 });
  f.until("result");
  const got = f.pub.last!.coins[b0.id];
  assert.ok(got >= 2, `монет: ${got}`);
  assert.equal(f.pub.gone.length, got);
  assert.ok(total > got);
  assert.equal(f.pub.purse[b0.id], got);
  // Далі ніхто не б'є
  f.until("holeEnd");
  assert.equal(f.scores[b0.id], got * GOLF_COIN);
  assert.equal(f.scores[b1.id] ?? 0, 0);
  game.dispose();
});

test("режими: склад полів, монети не в «Класиці», у «Божевільні» фішечка щоудару, чотири різні прийоми", () => {
  let seed = 11;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let k = 0; k < 20; k++) {
    const mix = pickGolfCourses(rnd, new Set(), "", "mix");
    assert.equal(mix.length, 6);
    const rules = mix.filter((c) => c.rule).map((c) => c.rule);
    assert.equal(rules.length, 2);
    assert.notEqual(rules[0], rules[1]);
    assert.equal(mix[5].tier, 3);
    assert.ok(!mix[5].rule);
    assert.equal(pickGolfCourses(rnd, new Set(), "", "sprint").length, 4);
    assert.ok(pickGolfCourses(rnd, new Set(), "", "classic").every((c) => !c.rule));
  }
  for (const [mode, coins] of [["classic", 0], ["mix", 3], ["crazy", 6]] as const) {
    process.env.GOLF_HOLES = "warmup";
    const f = classic(["А", "Б"], mode);
    const game = new GolfGame(f.ctx);
    game.start();
    delete process.env.GOLF_HOLES;
    f.until("holeIntro");
    assert.ok(coins ? f.pub.coins.length > coins / 2 && f.pub.coins.length <= coins : !f.pub.coins.length, `${mode}: ${f.pub.coins.length}`);
    f.until("aim");
    assert.equal(!!f.pub.twist, mode === "crazy");
    assert.equal(new Set(f.pub.tricksLeft.p0).size, GOLF_HAND);
    game.dispose();
  }
});

test("підлянки: лунка переїжджає на вільне місце, перетасовка міняє м'ячі", () => {
  const { f, game } = play(["А", "Б", "В"], "warmup", "mix", { GOLF_TWISTS: "moved,shuffle" });
  const shoot = () => f.pub.balls.forEach((b, i) => game.onAction(b.id, { t: "shoot", dx: 0, dy: i - 1 || 0.5, power: 0.06 + i * 0.05 }));
  shoot();
  f.until("twist");
  assert.equal(f.pub.twist!.kind, "moved");
  const c = golfCourse(f.pub.hole!.course);
  assert.ok(f.pub.pin && freeSpot(c, ...f.pub.pin) && Math.hypot(f.pub.pin[0] - c.hole[0], f.pub.pin[1] - c.hole[1]) > 150);
  f.until("aim");
  shoot();
  f.until("result");
  const before = f.pub.balls.map((b) => `${b.x},${b.y}`);
  f.until("twist");
  assert.equal(f.pub.twist!.kind, "shuffle");
  const after = f.pub.balls.map((b) => `${b.x},${b.y}`);
  assert.deepEqual([...after].sort(), [...before].sort());
  assert.ok(after.every((x, i) => x !== before[i]));
  assert.ok(f.pub.pin, "лунка лишається на новому місці");
  game.dispose();
});

test("боти: удар рахується швидко й має сенс на кожному полі", () => {
  let seed = 3;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  let slow = 0;
  for (const c of GOLF_COURSES) {
    const { f, game } = play(["А", "Б", "В"], c.id);
    const t0 = performance.now();
    const s = golfBotShot(f.pub, "p0", rnd)!;
    slow = Math.max(slow, performance.now() - t0);
    assert.ok(Math.abs(Math.hypot(s.dx, s.dy) - 1) < 1e-6 && s.power >= 0.1 && s.power <= 1, c.id);
    game.dispose();
  }
  console.log(`найдовший удар бота: ${Math.round(slow)} мс`);
});
