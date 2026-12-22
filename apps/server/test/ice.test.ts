import { test } from "node:test";
import assert from "node:assert/strict";
import { ALB_CONTACT_MS, ICE, ICE_POINTS, ICE_TWIST_LIST, type IceFrame, type IcePrivate, type IcePublic } from "@vechirka/shared";
import { makeFloe } from "../src/games/ice/floe.ts";
import { IceWorld } from "../src/games/ice/world.ts";
import { ICE_BOTS, ICE_ROUNDS, ICE_TIMING, IceGame } from "../src/games/ice/IceGame.ts";
import { fakeContext } from "./fakeContext.ts";

const seeded = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const DT = 1 / 60;

function duel(twist: ConstructorParameters<typeof IceWorld>[1] = null) {
  const w = new IceWorld(["a", "b"], twist, 48, seeded(7));
  const [a, b] = w.skaters;
  Object.assign(a, { x: 850, y: 405, a: 0 });
  Object.assign(b, { x: 950, y: 405, a: Math.PI });
  return { w, a, b };
}
const run = (w: IceWorld, seconds: number) => {
  const falls = [];
  for (let t = 0; t < seconds; t += DT) falls.push(...w.step(DT));
  return falls;
};

test("крижина: уламки вкривають усе поле без дірок, старт — на льоду", () => {
  for (let s = 1; s <= 30; s++) {
    const f = makeFloe(ICE.cx, ICE.cy, 540, 300, seeded(s * 991));
    assert.ok(f.plates.length > 25 && f.plates.length < 90, `уламків ${f.plates.length}`);
  }
  for (const twist of [null, ...ICE_TWIST_LIST])
    for (let s = 1; s <= 12; s++) {
      const w = new IceWorld(Array.from({ length: 8 }, (_, i) => `p${i}`), twist, 48, seeded(s * 313));
      for (const p of w.skaters) assert.ok(w.plateAt(p.x, p.y), `старт над водою: ${twist} ${s}`);
      if (twist !== "holes") for (let a = 0; a < 6.28; a += 0.3) assert.ok(w.plateAt(ICE.cx + Math.cos(a) * w.floe.rx * 0.6, ICE.cy + Math.sin(a) * w.floe.ry * 0.6), "дірка в новій кризі");
      // Останній уламок зникає до кінця раунду — нічиїх не буває
      assert.ok(Math.max(...w.floe.plates.map((p) => p.goneAt)) < 48);
    }
});

test("розгін: повний заряд штовхає далі за короткий, без ґудзиків летиш ще далі", () => {
  const fling = (hold: number, buttons: number) => {
    const { w, a, b } = duel();
    b.buttons = buttons;
    a.joy = { x: 0.3, y: 0 };
    w.press("a");
    run(w, hold);
    w.release("a");
    a.joy = { x: 0, y: 0 };
    let top = 0;
    for (let i = 0; i < 40; i++) {
      w.step(DT);
      top = Math.max(top, b.vx);
    }
    return { top, buttons: b.buttons, hits: b.hits, by: b.lastHit?.by };
  };
  const tap = fling(0.02, 3);
  const full = fling(1, 3);
  const bare = fling(1, 0);
  assert.ok(full.top > tap.top * 1.5, `${full.top} проти ${tap.top}`);
  assert.ok(bare.top > full.top * 1.8, `${bare.top} проти ${full.top}`);
  assert.equal(full.buttons, 2, "сильний удар відриває ґудзик");
  assert.equal(tap.buttons, 3, "легкий — ні");
  assert.equal(full.by, "a");
});

test("пиріг тримає на місці, валянки гальмують", () => {
  const { w, b } = duel();
  b.power = "pie";
  b.powerLeft = 9;
  w.press("a");
  run(w, 1);
  w.release("a");
  run(w, 0.3);
  assert.ok(b.vx < 170, `з пирогом ${b.vx}`);
  const slide = (power: "boots" | null) => {
    const { w, a } = duel();
    Object.assign(a, { x: 700, y: 330, vx: 200, power, powerLeft: 9 });
    run(w, 1);
    return a.x - 700;
  };
  assert.ok(slide("boots") < slide(null) * 0.6);
});

test("на початку раунду з води витягують, потім — лише за влучну сніжку", () => {
  const { w, a, b } = duel();
  Object.assign(b, { x: 60, y: 440 });
  assert.equal(run(w, 0.3)[0]?.victim, "b");
  assert.ok(!b.dry && b.rescue > 0);
  run(w, ICE.rescueTime + 0.2);
  assert.ok(b.dry && b.canReturn, "витягли, і право на повернення лишилося");

  w.time = 48 * ICE.graceShare + 0.1;
  Object.assign(b, { x: 60, y: 440, fresh: 0 });
  run(w, 0.3);
  assert.ok(!b.dry && b.rescue === 0, "тепер не витягують");
  run(w, 1);
  // a стоїть на краю, b кидає сніжку
  const edge = w.floe.plates.filter((p) => p.state === 0).sort((p, q) => p.x - q.x)[0];
  Object.assign(a, { x: edge.x, y: edge.y, vx: 0, vy: 0, buttons: 0 });
  Object.assign(b, { x: edge.x + 300, y: edge.y, dry: false, cooldown: 0 });
  w.press("b");
  const falls = run(w, 1.6);
  assert.deepEqual(falls.map((f) => [f.victim, f.by, f.how, f.back]), [["a", "b", "ball", "b"]]);
  assert.ok(b.dry && !b.canReturn, "місце на льоду — раз за раунд");
});

test("самовар топить кригу, риба підкидає, вітер і нахил зносять", () => {
  const { w, a } = duel();
  a.power = "samovar";
  w.press("a");
  Object.assign(a, { x: 500 });
  run(w, ICE.samovarFuse + 0.7);
  assert.equal(w.plateAt(850, 405), null, "на місці самовара вода");

  const f = duel("fish");
  f.w.skaters[1].x = 1000;
  let struck = false;
  for (let t = 0; t < 12 && !struck; t += DT) {
    f.w.step(DT);
    struck = f.w.readEvents().some((e) => e[0] === 10);
  }
  assert.ok(struck);
  assert.ok(f.a.hits + f.b.hits > 0, "риба влучає в того, хто стоїть");

  for (const twist of ["wind", "tilt"] as const) {
    const d = duel(twist);
    Object.assign(d.a, { x: 900, y: 400 });
    Object.assign(d.b, { x: 1000, y: 480 });
    run(d.w, 3.5);
    assert.ok(Math.hypot(d.a.x - 900, d.a.y - 400) > 25, `${twist} не рухає`);
  }
});

function start(names: string[], mode = "full", min = 0) {
  ICE_BOTS.min = min;
  const f = fakeContext<IcePublic, IcePrivate>(names);
  f.ctx.mode = mode;
  const game = new IceGame(f.ctx);
  game.start();
  return { f, game };
}

test("раунд: бали за скинутих, перемогу й друге місце; останній раунд подвійний", () => {
  const { f, game } = start(["Оля", "Петро", "Марта"], "short");
  f.until("round");
  assert.equal(f.pub.twist, null);
  game.onAction("p0", { t: "hold" });
  assert.equal(game.world!.get("p0")!.charging, false, "до старту не розженешся");
  f.advance(ICE_TIMING.ready + 50);
  assert.equal(f.pub.live, true);
  assert.equal(f.pub.grace, true);
  const w = game.world!;
  w.time = 48 * ICE.graceShare + 0.1;
  Object.assign(w.get("p1")!, { x: 40, y: 440, lastHit: { by: "p0", how: "push", at: w.time } });
  f.advance(300);
  assert.equal(f.pub.falls[0].by, "p0");
  assert.equal(f.scores.p0, ICE_POINTS.push + ICE_POINTS.outlast);
  assert.equal(f.scores.p2, ICE_POINTS.outlast);
  Object.assign(w.get("p2")!, { x: 40, y: 300 });
  f.advance(300);
  f.until("roundEnd");
  assert.deepEqual([f.pub.result!.winner, f.pub.result!.second], ["p0", "p2"]);
  assert.equal(f.scores.p0, ICE_POINTS.push + ICE_POINTS.outlast * 2 + ICE_POINTS.win);
  assert.equal(f.scores.p2, ICE_POINTS.outlast + ICE_POINTS.second);
  f.until("final");
  assert.equal(f.pub.round, ICE_ROUNDS.short);
  assert.equal(Object.values(f.pub.wins).reduce((a, b) => a + b, 0), ICE_ROUNDS.short, "переможець є в кожному раунді");
  game.dispose();
});

test("умови не повторюються, самотню двійку доповнюють боти, гравець без зв'язку не блокує гру", () => {
  const { f, game } = start(["Оля", "Петро"], "full", 4);
  assert.equal(f.pub.order.length, 4);
  assert.equal(f.pub.bots.length, 2);
  f.players[1].connected = false;
  game.onConnectionChange("p1");
  const seen: (string | null)[] = [];
  for (let r = 1; r <= ICE_ROUNDS.full; r++) {
    f.until("round");
    seen.push(f.pub.twist);
    f.until(r < ICE_ROUNDS.full ? "roundEnd" : "final");
  }
  assert.equal(seen[0], null);
  assert.equal(new Set(seen).size, ICE_ROUNDS.full);
  game.dispose();
});

test("кадр для ТВ компактний, сміття від клієнта не ламає гру, Западліст пробиває лід", () => {
  const { f, game } = start(["Оля", "Петро", "Марта", "Ярема"]);
  f.until("round");
  assert.equal(game.albatross(), null);
  f.advance(ICE_TIMING.ready + 100);
  for (const a of [null, 5, "x", { t: "joy", x: "a" }, { t: "joy", x: 1e9, y: -1e9 }, { t: "hold", q: 1 }, { t: "release" }, { t: "release" }]) game.onAction("p0", a);
  game.onAction("ghost", { t: "hold" });
  const p = game.world!.get("p0")!;
  assert.ok(Math.hypot(p.joy.x, p.joy.y) <= 1.0001);
  f.advance(200);
  const frame = f.frames.at(-1) as IceFrame;
  assert.equal(frame.p.length, f.pub.plates.length);
  assert.equal(frame.k.length, 4);
  assert.ok(JSON.stringify(frame).length < 700);
  const plan = game.albatross()!;
  assert.equal(plan.el, "ice-arena");
  const at = [plan.at![0] * ICE.w, plan.at![1] * ICE.h] as const;
  assert.ok(game.world!.plateAt(...at));
  f.advance(ALB_CONTACT_MS + 900);
  assert.equal(game.world!.plateAt(...at), null);
  game.dispose();
});
