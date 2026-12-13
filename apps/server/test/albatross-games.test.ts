import { test } from "node:test";
import assert from "node:assert/strict";
import {
  ALB_CONTACT_MS,
  type BluffPrivate,
  type BluffPublic,
  type ChapaevPublic,
  type CloserPrivate,
  type CloserPublic,
  type GolfPublic,
  type HockeyPrivate,
  type HockeyPublic,
  type TanksPrivate,
  type TanksPublic,
  type TelPrivate,
  type TelPublic,
} from "@vechirka/shared";
import { BluffGame } from "../src/games/bluff/BluffGame.ts";
import { CloserGame } from "../src/games/closer/CloserGame.ts";
import { HockeyGame } from "../src/games/hockey/HockeyGame.ts";
import { TANKS_BOTS, TANKS_TIMING, TanksGame } from "../src/games/tanks/TanksGame.ts";
import { GolfGame } from "../src/games/golf/GolfGame.ts";
import { ChapaevGame } from "../src/games/chapaev/ChapaevGame.ts";
import { TelephoneGame } from "../src/games/telephone/TelephoneGame.ts";
import { fakeContext } from "./fakeContext.ts";

test("Вигадай!: під час письма — «кря» замість слова, під час вибору — краде чужий варіант", () => {
  const f = fakeContext<BluffPublic, BluffPrivate>(["Оля", "Петро", "Марта"]);
  const game = new BluffGame(f.ctx);
  game.start();
  f.until("write");
  const w = game.albatross()!;
  assert.equal(w.fx, "word");
  assert.equal(w.el, "text");
  // Хто вже написав — того не чіпає
  game.onAction("p0", { type: "lie", text: "Зелений слон" });
  game.onAction("p1", { type: "lie", text: "Синій кит" });
  for (let i = 0; i < 20; i++) assert.equal(game.albatross()?.phone, "p2");
  f.until("choose");
  const c = game.albatross()!;
  assert.equal(c.fx, "hide");
  const i = Number(c.el!.replace("opt-", ""));
  assert.equal(c.loot, f.pub.options[i].text);
  assert.notEqual(f.pub.options[i].id, f.priv[c.phone!].myOptionId, "свою брехню не краде");
});

test("Ближче до правди: дописує нуль до надісланої відповіді", () => {
  process.env.CLOSER_TWISTS = "none";
  process.env.CLOSER_MODE = "wunder";
  const f = fakeContext<CloserPublic, CloserPrivate>(["Оля", "Петро"]);
  const game = new CloserGame(f.ctx);
  game.start();
  delete process.env.CLOSER_TWISTS;
  delete process.env.CLOSER_MODE;
  f.until("question");
  assert.equal(game.albatross(), null, "ніхто ще не відповів");
  game.onAction("p0", { t: "guess", value: 42 });
  const plan = game.albatross()!;
  assert.equal(plan.phone, "p0");
  assert.equal(plan.fx, "digit");
  f.advance(ALB_CONTACT_MS);
  assert.equal(f.priv.p0.myGuess, 420);
});

test("Аерохокей: накриває шайбу, забирає з поля й кидає в центр", () => {
  const f = fakeContext<HockeyPublic, HockeyPrivate>(["Оля", "Петро"]);
  const game = new HockeyGame(f.ctx);
  game.start();
  f.until("play");
  const rink = (game as unknown as { rink: { puck: { x: number; y: number; vx: number; vy: number } } }).rink;
  rink.puck = { x: 600, y: 300, vx: 400, vy: 0 };
  const plan = game.albatross()!;
  assert.equal(plan.kind, "grab");
  assert.equal(game.albatross(), null, "двічі одну шайбу не хапає");
  f.advance(ALB_CONTACT_MS - 100);
  assert.deepEqual([Math.round(rink.puck.x), rink.puck.vx], [600, 0], "шайба завмерла");
  f.advance(300);
  assert.ok(rink.puck.x < 0, "шайба в дзьобі");
  f.advance(1700);
  // Упала в центр і вже покотилася
  assert.ok(Math.abs(rink.puck.x - 800) < 150 && Math.abs(rink.puck.y - 450) < 5, `шайба впала в центр: ${rink.puck.x}, ${rink.puck.y}`);
  assert.ok(Math.abs(rink.puck.vx) > 50, "і котиться");
  assert.equal(f.pub.phase, "play");
  game.dispose();
});

test("Танчики: виклює внутрішню стінку", () => {
  TANKS_BOTS.minTanks = 0;
  const f = fakeContext<TanksPublic, TanksPrivate>(["Оля", "Петро"]);
  const game = new TanksGame(f.ctx);
  game.start();
  f.until("round");
  assert.equal(game.albatross(), null, "до старту раунду не чіпає");
  f.advance(TANKS_TIMING.ready + 50);
  const before = f.pub.walls.length;
  const plan = game.albatross();
  if (before > 4) {
    assert.ok(plan);
    f.advance(ALB_CONTACT_MS + 50);
    assert.equal(f.pub.walls.length, before - 1);
  }
  game.dispose();
});

test("Міні-гольф: штурхає м'ячик на вільне місце", () => {
  const f = fakeContext<GolfPublic, never>(["Оля", "Петро"]);
  const game = new GolfGame(f.ctx);
  game.start();
  f.until("aim");
  const plan = game.albatross()!;
  const id = plan.el!.replace("golf-ball-", "");
  const b0 = f.pub.balls.find((b) => b.id === id)!;
  const [x, y] = [b0.x, b0.y];
  f.advance(ALB_CONTACT_MS + 10);
  const b1 = f.pub.balls.find((b) => b.id === id)!;
  assert.ok(Math.hypot(b1.x - x, b1.y - y) > 50, "м'яч відкотився");
  game.dispose?.();
});

test("Чапаєв: штовхає шашку", () => {
  const f = fakeContext<ChapaevPublic, never>(["Оля", "Петро"]);
  const game = new ChapaevGame(f.ctx);
  game.start();
  f.until("aim");
  const before = f.pub.discs.map((d) => `${d.x},${d.y}`);
  assert.ok(game.albatross());
  f.advance(ALB_CONTACT_MS + 10);
  const moved = f.pub.discs.filter((d, i) => `${d.x},${d.y}` !== before[i]);
  assert.equal(moved.length, 1);
  game.dispose?.();
});

test("Зіпсований телефон: «кря» в описі й сліди лап на малюнку", () => {
  const f = fakeContext<TelPublic, TelPrivate>(["Оля", "Петро", "Марта"]);
  const game = new TelephoneGame(f.ctx);
  game.start();
  f.until("write");
  assert.equal(game.albatross()?.fx, "word");
  f.until("draw");
  const d = game.albatross()!;
  assert.equal(d.fx, "scribble");
  assert.equal(d.el, "draw");
});
