import { test } from "node:test";
import assert from "node:assert/strict";
import { PB_COOP_BALLS, PB_LIVES, PB_POINTS, PINBALL, type PbPrivate, type PbPublic } from "@vechirka/shared";
import { makeTable, Table } from "../src/games/pinball/table.ts";
import { PB_TIMING, PinballGame } from "../src/games/pinball/PinballGame.ts";
import { fakeContext } from "./fakeContext.ts";

function rng(seed: number) {
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
}

function table(n: number, seed = 1) {
  const g = makeTable(n);
  return new Table(g.walls, g.bumpers, g.targets, g.flippers, rng(seed));
}

function run(t: Table, seconds: number) {
  const hits = [];
  for (let i = 0; i < seconds * 60; i++) hits.push(...t.step(1 / 60));
  return hits;
}

function ball(t: Table, x: number, y: number, vx = 0, vy = 0) {
  const b = t.launch(false);
  Object.assign(b, { x, y, vx, vy });
  return b;
}

test("стіл: у кожного сектора пара фліперів, кулька проходить між опущеними фліперами", () => {
  for (const n of [2, 3, 4]) {
    const t = table(n);
    assert.equal(t.flippers.length, n * 2);
    assert.equal(t.sectors, n);
    for (let s = 0; s < n; s++) {
      const cx = ((s + 0.5) * PINBALL.w) / n;
      t.balls = [];
      ball(t, cx, 760);
      const hits = run(t, 3);
      const drain = hits.find((h) => h.kind === "drain");
      assert.ok(drain, `кулька впала в сектор ${s} з ${n}`);
      assert.equal(drain.kind === "drain" && drain.sector, s);
    }
  }
});

test("піднятий фліпер відбиває кульку вгору; бампер підкидає сильніше", () => {
  const t = table(2);
  const f = t.flippers[0];
  // Кулька лежить на лівому фліпері ближче до кінця
  const b = ball(t, f.x + 55, f.y + 6, 0, 0);
  run(t, 0.2);
  t.setFlipper(0, "l", true);
  run(t, 0.1);
  assert.ok(b.vy < -500, `кулька летить угору: vy=${b.vy.toFixed(0)}`);
  assert.equal(b.toucher, 0);

  const t2 = table(2);
  const [bx, by, br] = t2.bumpers[0];
  const c = ball(t2, bx, by - br - 40, 0, 200);
  const hits = run(t2, 0.3);
  assert.ok(hits.some((h) => h.kind === "bumper"));
  assert.ok(Math.hypot(c.vx, c.vy) > 300);
});

test("цілі засвічуються, повний ряд дає бонус і гасне; закритий сектор підкидає кульку", () => {
  const t = table(2);
  t.lit = t.lit.map((_, i) => i > 0);
  const [x, y, r] = t.targets[0];
  ball(t, x, y + r + 30, 0, -400);
  const hits = run(t, 0.3);
  const hit = hits.find((h) => h.kind === "target");
  assert.ok(hit && hit.kind === "target" && hit.bank, "ряд зібрано");
  assert.ok(t.lit.every((l) => !l), "вогники згасли");

  const g = table(2);
  g.gates[0] = true;
  ball(g, PINBALL.w / 4, 760);
  assert.ok(!run(g, 4).some((h) => h.kind === "drain"), "з закритого сектора кулька не падає");
});

test("«Разом»: голосування, спільний множник, три кульки й кінець гри", () => {
  const f = fakeContext<PbPublic, PbPrivate>(["Оля", "Петро", "Марта"]);
  const game = new PinballGame(f.ctx);
  game.start();
  assert.equal(f.priv.p0.sector, 0);
  f.until("vote");
  for (const p of f.players) game.onAction(p.id, { t: "vote", mode: "coop" });
  assert.equal(f.pub.phase, "play");
  assert.equal(f.pub.mode, "coop");
  f.advance(PB_TIMING.ready + 100);
  assert.equal(f.pub.live, true);
  const t = game.table!;
  assert.equal(t.balls.length, 1);
  // Влучаємо в ціль — множник росте, бали отримують усі
  const [x, y, r] = t.targets[2];
  Object.assign(t.balls[0], { x, y: y + r + 30, vx: 0, vy: -400 });
  f.advance(300);
  assert.equal(f.pub.mult, 2);
  assert.ok(f.pub.team >= PB_POINTS.target);
  assert.equal(f.scores.p0, f.scores.p2);
  // Три кульки падають (страховку вимикаємо)
  for (let k = 0; k < PB_COOP_BALLS; k++) {
    for (let i = 0; i < 40 && !t.balls.length; i++) f.advance(100);
    const b = t.balls[0];
    Object.assign(b, { saveUntil: 0, x: PINBALL.w / 6, y: PINBALL.h + 50, vy: 100 });
    f.advance(50);
    if (k < PB_COOP_BALLS - 1) {
      assert.equal(f.pub.balls, PB_COOP_BALLS - k - 1);
      assert.equal(f.pub.mult, 1);
    }
  }
  assert.equal(f.pub.phase, "over");
  assert.equal(f.pub.result?.winner, null);
  f.until("final");
  assert.ok(f.pub.awards.some((a) => a.id === "drains" && a.playerId === "p0"));
  game.dispose();
});

test("«Кожен за себе»: очки тому, хто відбив; кулька в секторі забирає життя; у вибулий сектор вселяється Злий дух", () => {
  const f = fakeContext<PbPublic, PbPrivate>(["Оля", "Петро"]);
  const game = new PinballGame(f.ctx);
  game.start();
  f.until("vote");
  game.onAction("p0", { t: "vote", mode: "versus" });
  game.onAction("p1", { t: "vote", mode: "versus" });
  assert.equal(f.pub.mode, "versus");
  f.advance(PB_TIMING.ready + 100);
  const t = game.table!;
  // Кульку останнім відбив сектор 0 — бали Олі
  const [bx, by, br] = t.bumpers[0];
  Object.assign(t.balls[0], { x: bx, y: by - br - 30, vx: 0, vy: 200, toucher: 0 });
  f.advance(200);
  assert.ok(f.pub.points.p0 >= PB_POINTS.bumper);
  assert.equal(f.pub.points.p1, 0);
  // Петро пропускає всі кульки
  for (let k = 0; k < PB_LIVES; k++) {
    for (let i = 0; i < 40 && !t.balls.length; i++) f.advance(100);
    Object.assign(t.balls[0], { saveUntil: 0, x: PINBALL.w * 0.75, y: PINBALL.h + 50, vy: 100 });
    f.advance(50);
    assert.equal(f.pub.lives.p1, PB_LIVES - k - 1);
  }
  assert.equal(f.priv.p1.out, true);
  assert.deepEqual(f.pub.gates, [false, false]);
  assert.deepEqual(f.pub.ghosts, [false, true]);
  assert.equal(f.pub.phase, "over");
  assert.equal(f.pub.result?.winner, "p0");
  assert.equal(f.scores.p0, f.pub.points.p0);
  assert.ok(f.pub.points.p0 >= PB_POINTS.survivor);
  game.dispose();
});

test("страховка: кулька, що впала одразу після запуску, повертається без втрат; офлайн-сектор закрито", () => {
  const f = fakeContext<PbPublic, PbPrivate>(["Оля", "Петро"]);
  const game = new PinballGame(f.ctx);
  game.start();
  f.until("vote");
  f.advance(PB_TIMING.vote + 100);
  assert.equal(f.pub.phase, "play");
  f.advance(PB_TIMING.ready + 100);
  const t = game.table!;
  Object.assign(t.balls[0], { x: PINBALL.w / 4, y: PINBALL.h + 50, vy: 100 });
  f.advance(50);
  assert.equal(t.balls.length, 1, "нова кулька одразу");
  assert.equal(f.pub.balls, PB_COOP_BALLS);
  assert.equal(f.pub.lives.p0, PB_LIVES);
  assert.ok(f.pub.notes.some((n) => n.kind === "save"));
  f.players[1].connected = false;
  game.onConnectionChange("p1");
  assert.deepEqual(f.pub.gates, [false, true]);
  game.dispose();
});

test("Злий дух грає за гравця, що вибув: сам відбиває кульки, а його бали й стоки нічиї", () => {
  const f = fakeContext<PbPublic, PbPrivate>(["Оля", "Петро", "Іра"]);
  const game = new PinballGame(f.ctx);
  game.start();
  f.until("vote");
  for (const id of ["p0", "p1", "p2"]) game.onAction(id, { t: "vote", mode: "versus" });
  f.advance(PB_TIMING.ready + 100);
  const t = game.table!;
  const geo = makeTable(3);
  const [fx, fy] = geo.flippers.find((x) => x[3] === 2 && x[2] === 1)!;
  // Іра пропускає всі кульки й вибуває, гра триває
  for (let k = 0; k < PB_LIVES; k++) {
    for (let i = 0; i < 40 && !t.balls.length; i++) f.advance(100);
    Object.assign(t.balls[0], { saveUntil: 0, x: fx + 40, y: PINBALL.h + 50, vy: 100 });
    f.advance(50);
  }
  assert.equal(f.pub.lives.p2, 0);
  assert.equal(f.pub.phase, "play");
  assert.deepEqual(f.pub.ghosts, [false, false, true]);
  assert.deepEqual(f.pub.gates, [false, false, false]);
  assert.ok(f.pub.notes.some((n) => n.kind === "out" && n.who === "p2"));
  // Кнопки гравця, що вибув, більше нічого не роблять
  game.onAction("p2", { t: "flip", side: "l", on: true });
  assert.equal(t.flippers.find((x) => x.sector === 2 && x.dir === 1)!.on, false);

  // Кулька падає на лівий фліпер Злого духа — він її відбиває
  for (let i = 0; i < 40 && !t.balls.length; i++) f.advance(100);
  let saved = 0;
  for (let k = 0; k < 10; k++) {
    for (let i = 0; i < 40 && t.balls.length !== 1; i++) f.advance(100);
    const b = t.balls[0];
    Object.assign(b, { saveUntil: 0, x: fx + 55, y: fy - 140, vx: 0, vy: 250, toucher: null });
    let up = false;
    for (let i = 0; i < 40 && t.balls.includes(b); i++) {
      f.advance(20);
      if (b.vy < -300) up = true;
    }
    if (up) saved++;
  }
  assert.ok(saved >= 6, `Злий дух відбив ${saved} з 10`);
  // Нікому не нараховано ні балів за відбивання, ні стоків у секторі Злого духа
  assert.equal(f.pub.points.p2, 0);
  assert.equal(f.pub.lives.p0, PB_LIVES);
  assert.equal(f.pub.lives.p1, PB_LIVES);
  game.dispose();
});

test("кулька в секторі Злого духа не забирає життів і не застрягає", () => {
  const f = fakeContext<PbPublic, PbPrivate>(["Оля", "Петро", "Іра"]);
  const game = new PinballGame(f.ctx);
  game.start();
  f.until("vote");
  for (const id of ["p0", "p1", "p2"]) game.onAction(id, { t: "vote", mode: "versus" });
  f.advance(PB_TIMING.ready + 100);
  const t = game.table!;
  for (let k = 0; k < PB_LIVES; k++) {
    for (let i = 0; i < 40 && !t.balls.length; i++) f.advance(100);
    Object.assign(t.balls[0], { saveUntil: 0, x: PINBALL.w - 300, y: PINBALL.h + 50, vy: 100 });
    f.advance(50);
  }
  assert.deepEqual(f.pub.ghosts, [false, false, true]);
  for (let i = 0; i < 40 && !t.balls.length; i++) f.advance(100);
  Object.assign(t.balls[0], { saveUntil: 0, x: PINBALL.w - 300, y: PINBALL.h + 50, vy: 100 });
  f.advance(50);
  assert.ok(f.pub.notes.some((n) => n.kind === "ghost" && n.who === "p2"));
  assert.equal(f.pub.lives.p2, 0);
  // Нова кулька з'являється після паузи
  f.advance(PB_TIMING.relaunch + 100);
  assert.equal(t.balls.length, 1);
  // Довга гра: кульки весь час рухаються, а не висять у полі
  let stuck = 0;
  for (let s = 0; s < 60; s++) {
    const before = t.balls.map((b) => [b.x, b.y]);
    f.advance(1000);
    t.balls.forEach((b, i) => before[i] && Math.hypot(b.x - before[i][0], b.y - before[i][1]) < 1 && stuck++);
    if (f.pub.phase !== "play") break;
  }
  assert.equal(stuck, 0);
  game.dispose();
});

test("кулька в «кишені» біля осі фліпера не застрягає: удар фліпером її викидає, а тремтіння на місці лікує поштовх", () => {
  const t = table(2);
  const f = t.flippers.find((x) => x.sector === 0 && x.dir === 1)!;
  // Фліпер піднято, кулька лежить на самій осі
  t.setFlipper(0, "l", true);
  run(t, 0.3);
  ball(t, f.x, f.y - PINBALL.ballR - PINBALL.flipperR);
  run(t, 0.5);
  // Відпустили й ударили знову — кулька має відлетіти вгору
  t.setFlipper(0, "l", false);
  run(t, 0.08);
  t.setFlipper(0, "l", true);
  let top = Infinity;
  for (let i = 0; i < 60; i++) {
    run(t, 1 / 60);
    if (t.balls[0]) top = Math.min(top, t.balls[0].y);
  }
  assert.ok(top < f.y - 60, `кулька злетіла: ${Math.round(top)}`);

  // Гравець безладно клацає, а кулька тремтить у кишені — за кілька секунд її виштовхує
  const t2 = table(2, 5);
  const f2 = t2.flippers.find((x) => x.sector === 0 && x.dir === 1)!;
  t2.setFlipper(0, "l", true);
  run(t2, 0.3);
  ball(t2, f2.x, f2.y - PINBALL.ballR - PINBALL.flipperR);
  let away = false;
  for (let i = 0; i < 60 * 4 && !away; i++) {
    if (i % 6 === 0) t2.setFlipper(0, "l", i % 12 === 0);
    run(t2, 1 / 60);
    const b = t2.balls[0];
    if (!b || Math.hypot(b.x - f2.x, b.y - f2.y) > 80) away = true;
  }
  assert.ok(away, "кулька покинула кишеню");
});

test("альбатрос тримає кульку, а потім підкидає вгору", () => {
  const t = table(3, 5);
  const b = t.launch();
  run(t, 0.5);
  t.hold(b, 1);
  const x = b.x;
  const y = b.y;
  run(t, 0.9);
  assert.equal(b.x, x);
  assert.equal(b.y, y, "у дзьобі не рухається");
  run(t, 0.2);
  assert.ok(b.vy < -500 || b.y < y - 20, "злетіла вгору");
});
