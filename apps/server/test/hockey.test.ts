import { test } from "node:test";
import assert from "node:assert/strict";
import { RINK, type HockeyPrivate, type HockeyPublic, type HockeySide } from "@vechirka/shared";
import { Rink, HOME } from "../src/games/hockey/physics.ts";
import { HockeyGame, HOCKEY_TIMING, hockeyPlan } from "../src/games/hockey/HockeyGame.ts";
import { fakeContext } from "./fakeContext.ts";

const { w: W, h: H, puckR: PR, paddleR: R } = RINK;

function run(rink: Rink, seconds: number, now = 0, active = true) {
  let scored: HockeySide | null = null;
  for (let i = 0; i < seconds * 60 && !scored; i++) scored = rink.step(1 / 60, now + i * 16.7, active);
  return scored;
}

test("фізика: удар у ворота — гол", () => {
  const r = new Rink();
  r.puck = { x: W / 2, y: H / 2, vx: -2000, vy: 0 };
  r.paddles.left = { x: R, y: R, vx: 0, vy: 0 }; // воротар відійшов
  assert.equal(run(r, 3), "right");
  const r2 = new Rink();
  r2.puck = { x: W / 2, y: H / 2, vx: 2000, vy: 0 };
  r2.paddles.right = { x: W - R, y: H - R, vx: 0, vy: 0 };
  assert.equal(run(r2, 3), "left");
});

test("фізика: бита відбиває шайбу і рахує удари", () => {
  const r = new Rink();
  r.puck = { x: 600, y: H / 2, vx: -1500, vy: 0 };
  r.inputs.left = { mode: "pos", x: HOME.left.x + 100, y: H / 2, at: 0 };
  for (let i = 0; i < 30; i++) r.step(1 / 60, i * 16.7, true);
  assert.ok(r.puck.vx > 0, "шайба полетіла назад");
  assert.equal(r.hits.left, 1);
  assert.equal(r.lastTouch, "left");
});

test("фізика: шайба не з'являється поза полем за випадкових рухів, біти — на своїх половинах", () => {
  const r = new Rink();
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  let goals = 0;
  for (let i = 0; i < 60 * 120; i++) {
    const now = i * 16.7;
    if (i % 3 === 0) {
      r.inputs.left = { mode: "pos", x: rnd() * W, y: rnd() * H, at: now };
      r.inputs.right = { mode: "joy", x: rnd() * 2 - 1, y: rnd() * 2 - 1, at: now };
    }
    if (r.step(1 / 60, now, true)) {
      goals++;
      r.faceoff(null, rnd);
    }
    const b = r.puck;
    assert.ok(Number.isFinite(b.x) && Number.isFinite(b.vx), "NaN");
    assert.ok(b.y >= PR - 0.01 && b.y <= H - PR + 0.01, `y=${b.y}`);
    assert.ok(b.x >= -PR - 60 && b.x <= W + PR + 60, `x=${b.x}`);
    assert.ok(r.paddles.left.x <= W / 2 - R + 0.01 && r.paddles.right.x >= W / 2 + R - 0.01);
  }
  assert.ok(goals > 0, "за 2 хвилини хаосу хоч один гол");
});

test("фізика: нахил рухає биту, а без оновлень вона зупиняється", () => {
  const r = new Rink();
  r.inputs.right = { mode: "joy", x: -1, y: 0, at: 0 };
  r.step(1 / 60, 10, false);
  assert.ok(r.paddles.right.x < HOME.right.x);
  const x = r.paddles.right.x;
  r.step(1 / 60, 1000, false);
  assert.equal(r.paddles.right.x, x);
});

// ---------- Гра ----------

type Game = Pick<HockeyGame, "start" | "onAction" | "dispose"> & { rink: Rink; onConnectionChange(id: string): void };

function setup(names: string[]) {
  const f = fakeContext<HockeyPublic, HockeyPrivate>(names);
  const game = new HockeyGame(f.ctx) as unknown as Game;
  game.start();
  return Object.assign(f, { game });
}

/** Наступний кадр шайба летить у ворота суперника */
function shoot(game: Game, side: HockeySide) {
  game.rink.paddles[side === "left" ? "right" : "left"].y = R; // захисник відійшов
  game.rink.puck = { x: side === "left" ? W - 100 : 100, y: H / 2, vx: side === "left" ? 2500 : -2500, vy: 0 };
}

function score(f: ReturnType<typeof setup>, side: HockeySide) {
  f.until("play");
  shoot(f.game, side);
  for (let i = 0; i < 40 && f.pub.phase === "play"; i++) f.advance(17);
  assert.ok(f.pub.phase === "goal" || f.pub.phase === "matchEnd", `після удару фаза ${f.pub.phase}`);
}

test("двоє: 3 матчі до 5 голів, очки за голи і перемогу, кадри йдуть на ТВ", () => {
  const f = setup(["Оля", "Петро"]);
  assert.deepEqual(hockeyPlan(2).target, 5);
  f.until("matchIntro");
  assert.equal(f.pub.match?.left, "p0");
  assert.equal(f.priv.p0.side, "left");
  assert.equal(f.priv.p1.side, "right");
  for (let i = 0; i < 5; i++) score(f, "left");
  assert.equal(f.pub.phase, "matchEnd");
  assert.equal(f.pub.winner, "p0");
  assert.deepEqual(f.pub.match?.score, [5, 0]);
  assert.equal(f.scores.p0, 5 * 100 + 400);
  assert.ok(f.frames.length > 10);
  assert.equal((f.frames.at(-1) as number[]).length, 14);
  // Матч 2: переможець лишається зліва
  f.until("matchIntro");
  assert.equal(f.pub.match?.number, 2);
  assert.equal(f.pub.match?.left, "p0");
  assert.equal(f.pub.match?.champion, "p0");
  for (let i = 0; i < 5; i++) score(f, "left");
  assert.equal(f.scores.p0, 2 * 900 + 200, "бонус за серію");
  f.until("matchIntro");
  for (let i = 0; i < 5; i++) score(f, "right");
  f.until("final");
  assert.equal(f.pub.stats.p0.bestStreak, 2);
  assert.ok(f.pub.awards.some((a) => a.id === "king" && a.playerId === "p0"));
});

test("Цар гори: переможець лишається, програвший — у кінець черги", () => {
  const f = setup(["А", "Б", "В", "Г"]);
  f.until("matchIntro");
  assert.deepEqual([f.pub.match?.left, f.pub.match?.right, ...f.pub.queue], ["p0", "p1", "p2", "p3"]);
  assert.equal(f.priv.p2.queuePos, 1);
  for (let i = 0; i < 3; i++) score(f, "right"); // p1 перемагає
  f.until("matchIntro");
  assert.equal(f.pub.match?.right, "p1", "чемпіон на своєму боці");
  assert.equal(f.pub.match?.left, "p2");
  assert.deepEqual(f.pub.queue, ["p3", "p0"]);
  assert.equal(f.priv.p1.side, "right");
  assert.equal(f.priv.p0.queuePos, 2);
});

test("автогол: очки не нараховуються, у статистиці — автогол", () => {
  const f = setup(["А", "Б"]);
  f.until("play");
  f.game.rink.puck = { x: 300, y: H / 2, vx: -2500, vy: 0 };
  f.game.rink.paddles.left = { x: R, y: R, vx: 0, vy: 0 };
  f.game.rink.lastTouch = "left";
  for (let i = 0; i < 40 && f.pub.phase === "play"; i++) f.advance(17);
  assert.equal(f.pub.lastGoal?.own, true);
  assert.equal(f.pub.lastGoal?.scorer, null);
  assert.deepEqual(f.pub.match?.score, [0, 1]);
  assert.equal(f.scores.p1 ?? 0, 0);
  assert.equal(f.pub.stats.p0.own, 1);
});

test("час вийшов при нічиїй — золотий гол", () => {
  const f = setup(["А", "Б", "В"]);
  f.until("play");
  f.advance(HOCKEY_TIMING.matchParty + 100);
  assert.equal(f.pub.phase, "play");
  assert.equal(f.pub.match?.goldenGoal, true);
  shoot(f.game, "left");
  for (let i = 0; i < 40 && f.pub.phase === "play"; i++) f.advance(17);
  assert.equal(f.pub.phase, "matchEnd");
  assert.equal(f.pub.winner, "p0");
});

test("гравець відключився — пауза; не повернувся — технічна поразка; повернувся — гра триває", () => {
  const f = setup(["А", "Б", "В"]);
  f.until("play");
  f.players[1].connected = false;
  f.game.onConnectionChange("p1");
  assert.equal(f.pub.phase, "paused");
  assert.equal(f.pub.waitingFor, "p1");
  f.players[1].connected = true;
  f.game.onConnectionChange("p1");
  assert.equal(f.pub.phase, "matchIntro");
  f.until("play");
  f.players[1].connected = false;
  f.game.onConnectionChange("p1");
  f.advance(HOCKEY_TIMING.pauseMax + 10);
  assert.equal(f.pub.phase, "matchEnd");
  assert.equal(f.pub.winner, "p0");
  assert.equal(f.pub.forfeit, true);
  // Наступний претендент — підключений
  f.until("matchIntro");
  assert.equal(f.pub.match?.right, "p2");
});

test("дії: керують лише ті, хто грає; дані перевіряються", () => {
  const f = setup(["А", "Б", "В"]);
  f.until("matchIntro");
  f.game.onAction("p2", { t: "pos", x: 100, y: 100 });
  f.game.onAction("p0", { t: "pos", x: "NaN", y: 1 });
  assert.equal(f.game.rink.inputs.left, null);
  f.game.onAction("p0", { t: "pos", x: 99999, y: -5 });
  const inp = f.game.rink.inputs as Rink["inputs"];
  assert.deepEqual([inp.left?.x, inp.left?.y], [W, 0]);
  f.game.onAction("p1", { t: "joy", x: 3, y: 4 });
  assert.ok(Math.abs(Math.hypot(f.game.rink.inputs.right!.x, f.game.rink.inputs.right!.y) - 1) < 1e-9);
});
