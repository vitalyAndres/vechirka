import { test } from "node:test";
import assert from "node:assert/strict";
import { TANKS, TANKS_BOT_NAMES, TANKS_MIN_TANKS, TANKS_POINTS, type TanksPrivate, type TanksPublic } from "@vechirka/shared";
import { Arena, makeMaze, mazeSize, reachable, reflect, spawnCells } from "../src/games/tanks/arena.ts";
import { TankBot } from "../src/games/tanks/bot.ts";
import { TANKS_BOTS, TANKS_ROUNDS, TANKS_TIMING, TanksGame } from "../src/games/tanks/TanksGame.ts";
import { fakeContext } from "./fakeContext.ts";

function rng(seed: number) {
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
}

/** Порожня коробка W×H лише із зовнішніми стінами */
function box(w = 600, h = 400) {
  const T = TANKS.wall;
  return new Arena(
    [
      [-T / 2, -T / 2, w + T, T],
      [-T / 2, h - T / 2, w + T, T],
      [-T / 2, -T / 2, T, h + T],
      [w - T / 2, -T / 2, T, h + T],
    ],
    w,
    h,
  );
}

function run(a: Arena, seconds: number) {
  const hits = [];
  for (let i = 0; i < seconds * 60; i++) hits.push(...a.step(1 / 60));
  return hits;
}

test("відбиття: кут падіння дорівнює куту відбиття", () => {
  assert.deepEqual(reflect(3, 4, -1, 0), [-3, 4]);
  assert.deepEqual(reflect(3, 4, 0, -1), [3, -4]);
  const [x, y] = reflect(1, 0, -Math.SQRT1_2, -Math.SQRT1_2);
  assert.ok(Math.abs(x) < 1e-9 && Math.abs(y + 1) < 1e-9);
});

test("снаряд відскакує від стіни і зберігає швидкість", () => {
  const a = box();
  a.addTank("x", 0, 100, 200, 0);
  a.addTank("far", 1, 550, 40, 0);
  // Стріляємо під 45° у праву стіну, без танків на шляху
  a.tanks.get("x")!.a = -Math.PI / 4;
  assert.ok(a.fire("x"));
  const b = a.bullets[0];
  const speed = Math.hypot(b.vx, b.vy);
  run(a, 1.2);
  const b2 = a.bullets[0];
  assert.ok(b2.bounces >= 1, "відбився");
  assert.ok(Math.abs(Math.hypot(b2.vx, b2.vy) - speed) < 1e-6, "швидкість та сама");
  assert.ok(b2.x > 0 && b2.x < 600 && b2.y > 0 && b2.y < 400, "не вилетів за межі");
});

test("власний рикошет убиває автора; щит рятує один раз", () => {
  const a = box(400, 200);
  a.addTank("me", 0, 100, 100, Math.PI);
  // Стріляємо в ліву стіну впритул — снаряд повернеться назад
  assert.ok(a.fire("me"));
  const hits = run(a, 2);
  assert.equal(hits.length, 1);
  assert.equal(hits[0].victim, "me");
  assert.equal(hits[0].bullet.owner, "me");
  assert.equal(a.tanks.get("me")!.alive, false);

  const b = box(400, 200);
  b.addTank("me", 0, 100, 100, Math.PI);
  b.tanks.get("me")!.shield = true;
  b.fire("me");
  const h2 = run(b, 2);
  assert.equal(h2[0].shielded, true);
  assert.equal(b.tanks.get("me")!.alive, true);
  assert.equal(b.tanks.get("me")!.shield, false);
});

test("постріл упритул у стіну пролітає крізь власний танк і небезпечний лише після виходу", () => {
  const a = box(400, 200);
  // Дуло в лівій стіні: снаряд з'являється в центрі танка
  a.addTank("me", 0, TANKS.tankR + 6, 100, Math.PI);
  assert.ok(a.fire("me"));
  assert.equal(a.bullets[0].bounces, 0);
  const hits = run(a, 0.5);
  assert.equal(hits.length, 0, "миттєвої смерті немає");
  assert.equal(a.tanks.get("me")!.alive, true);
  assert.equal(a.bullets[0].bounces, 1);
  assert.equal(a.bullets[0].armed, true, "після виходу з корпусу — бойовий");
});

test("танк їде за джойстиком і не проходить крізь стіни; набій обмежений", () => {
  const a = box();
  a.addTank("t", 0, 300, 200, 0);
  const t = a.tanks.get("t")!;
  t.joy = { x: 1, y: 0 };
  run(a, 5);
  assert.ok(t.x <= 600 - TANKS.wall / 2 - TANKS.tankR + 0.5, `уперся в стіну: ${t.x}`);
  assert.ok(t.x > 500);
  t.joy = { x: 0, y: -1 };
  run(a, 1);
  assert.ok(Math.abs(t.a + Math.PI / 2) < 0.01, "розвернувся вгору");
  // Не більше 5 звичайних снарядів одночасно
  let fired = 0;
  for (let i = 0; i < 20; i++) {
    if (a.fire("t")) fired++;
    a.step(TANKS.cooldown + 0.01);
  }
  assert.ok(fired <= TANKS.maxBullets + 2, `пострілів ${fired}`);
  assert.ok(a.ammo("t") >= 0);
  // Дріб: сім дробинок
  const c = box();
  c.addTank("s", 0, 300, 200, 0);
  const s = c.tanks.get("s")!;
  s.power = "shotgun";
  assert.ok(c.fire("s"));
  assert.equal(c.bullets.length, 7);
  assert.equal(s.power, null);
});

test("лабіринт зв'язний, танки з'являються в різних клітинках", () => {
  for (let s = 1; s < 80; s++) {
    for (const n of [2, 4, 8]) {
      const { cols, rows } = mazeSize(n);
      const walls = makeMaze(cols, rows, rng(s * 7 + n));
      assert.equal(reachable(walls, cols, rows), cols * rows);
      const cells = spawnCells(n, cols, rows, rng(s));
      assert.equal(new Set(cells.map((c) => c.join())).size, n);
    }
  }
});

test("раунди: відлік, влучання, переможець раунду, фінал з нагородами", () => {
  TANKS_BOTS.minTanks = 0;
  const f = fakeContext<TanksPublic, TanksPrivate>(["Оля", "Петро", "Марта"]);
  const game = new TanksGame(f.ctx);
  game.start();
  f.until("round");
  assert.equal(f.pub.live, false);
  f.advance(TANKS_TIMING.ready + 50);
  assert.equal(f.pub.live, true);
  assert.equal(f.pub.walls.length > 4, true);
  // Ставимо Петра й Марту перед дулом Олі в одній лінії
  const a = game.arena!;
  const [o, p, m] = f.players.map((x) => a.tanks.get(x.id)!);
  a.walls = a.walls.slice(0, 4);
  Object.assign(o, { x: 100, y: 250, a: 0 });
  Object.assign(p, { x: 200, y: 250 });
  Object.assign(m, { x: 100, y: 60 });
  game.onAction(o.id, { t: "fire" });
  f.advance(1000);
  assert.equal(p.alive, false);
  assert.equal(f.pub.kills[0].killer, o.id);
  assert.equal(f.scores[o.id], TANKS_POINTS.kill);
  // Марта стріляє вгору в стіну впритул — самострел
  Object.assign(m, { a: -Math.PI / 2 });
  game.onAction(m.id, { t: "fire" });
  f.advance(1500);
  assert.equal(m.alive, false);
  assert.equal(f.pub.kills[1].self, true);
  f.until("roundEnd");
  assert.equal(f.pub.result?.winner, o.id);
  assert.equal(f.scores[o.id], TANKS_POINTS.kill + TANKS_POINTS.win);
  assert.equal(f.pub.wins[o.id], 1);
  // Решта раундів — за таймером
  for (let r = 2; r <= TANKS_ROUNDS; r++) {
    f.until("round");
    assert.equal(f.pub.round, r);
    f.until("roundEnd");
  }
  f.until("final");
  assert.ok(f.pub.awards.some((x) => x.id === "sniper" && x.playerId === o.id));
  assert.ok(f.pub.awards.some((x) => x.id === "self" && x.playerId === m.id));
  game.dispose();
  TANKS_BOTS.minTanks = TANKS_MIN_TANKS;
});

test("уявний постріл: пряме влучання і рикошет навколо стіни", () => {
  const a = box(600, 400);
  a.addTank("me", 0, 100, 200, 0);
  a.addTank("foe", 1, 500, 200, 0);
  assert.equal(a.trace("me", 0), "foe");
  // Стіна посередині закриває пряму лінію — пряме не влучає, а знайдеться кут з рикошетом від стелі
  a.walls.push([296, 100, 8, 300]);
  assert.equal(a.trace("me", 0), "me", "прямо в стіну — повернеться в себе");
  let found = false;
  for (let i = 0; i < 360 && !found; i++) if (a.trace("me", (i / 180) * Math.PI) === "foe") found = true;
  assert.ok(found, "є кут з рикошетом");
});

test("бот знаходить і підбиває суперника в лабіринті", () => {
  let wins = 0;
  for (const seed of [3, 11, 29, 47, 58]) {
    const { cols, rows } = mazeSize(2);
    const random = rng(seed);
    const a = new Arena(makeMaze(cols, rows, random), cols * TANKS.cell, rows * TANKS.cell);
    const [s1, s2] = spawnCells(2, cols, rows, random);
    a.addTank("bot:0", 0, (s1[0] + 0.5) * TANKS.cell, (s1[1] + 0.5) * TANKS.cell, 0);
    a.addTank("dummy", 1, (s2[0] + 0.5) * TANKS.cell, (s2[1] + 0.5) * TANKS.cell, 0);
    const bot = new TankBot("bot:0", random, 0.9);
    let now = 0;
    for (let i = 0; i < 60 * 25 && a.tanks.get("dummy")!.alive && a.tanks.get("bot:0")!.alive; i++) {
      now += 1000 / 60;
      if (bot.update(a, now)) a.fire("bot:0");
      a.step(1 / 60);
    }
    if (!a.tanks.get("dummy")!.alive) wins++;
  }
  assert.ok(wins >= 4, `бот переміг ${wins} з 5`);
});

test("мало гравців — додаються боти; балів і нагород боти не отримують", () => {
  const f = fakeContext<TanksPublic, TanksPrivate>(["Оля", "Петро"]);
  const game = new TanksGame(f.ctx);
  game.start();
  f.until("round");
  assert.equal(f.pub.bots.length, TANKS_MIN_TANKS - 2);
  assert.equal(Object.keys(f.pub.colors).length, TANKS_MIN_TANKS);
  assert.equal(new Set(f.pub.bots.map((b) => b.name)).size, f.pub.bots.length);
  assert.ok(f.pub.bots.every((b) => TANKS_BOT_NAMES.some((n) => n.name === b.name)));
  assert.equal(game.arena!.tanks.size, TANKS_MIN_TANKS);
  let botKills = 0;
  let quips = 0;
  for (let r = 1; r <= TANKS_ROUNDS; r++) {
    f.until("roundEnd");
    botKills += f.pub.kills.filter((k) => k.killer?.startsWith("bot:") || (k.self && k.victim.startsWith("bot:"))).length;
    quips += f.pub.kills.filter((k) => k.quip).length;
    if (r < TANKS_ROUNDS) f.until("round");
  }
  f.until("final");
  assert.ok(botKills > 0, "боти воюють");
  assert.ok(quips > 0, "боти жартують");
  assert.ok(Object.keys(f.scores).every((id) => !id.startsWith("bot:")));
  assert.ok(f.pub.awards.every((x) => !x.playerId.startsWith("bot:")));
  assert.equal(Object.keys(f.priv).length, 2);
  game.dispose();
});

test("з чотирма гравцями ботів немає", () => {
  const f = fakeContext<TanksPublic, TanksPrivate>(["Оля", "Петро", "Марта", "Ярема"]);
  const game = new TanksGame(f.ctx);
  game.start();
  assert.equal(f.pub.bots.length, 0);
  game.dispose();
});
