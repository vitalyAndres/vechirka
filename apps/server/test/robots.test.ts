import { test } from "node:test";
import assert from "node:assert/strict";
import { ALB_CONTACT_MS, ROBOTS, ROB_ARENA, ROB_KINDS, ROB_POINTS, ROB_TWIST_LIST, ROB_WALLS, type RobFrame, type RobKind, type RobPart, type RobPrivate, type RobPublic, type RobTwist } from "@vechirka/shared";
import { RobWorld } from "../src/games/robots/world.ts";
import { RobBrain } from "../src/games/robots/bot.ts";
import { ROB_BOTS, ROB_ROUNDS, ROB_TIMING, RobotsGame } from "../src/games/robots/RobotsGame.ts";
import { fakeContext } from "./fakeContext.ts";

const seeded = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const DT = 1 / 60;

function duel(a: RobKind, b: RobKind, o: { twist?: RobTwist; parts?: RobPart[]; gap?: number; teams?: boolean; seed?: number } = {}) {
  const w = new RobWorld([{ id: "a", kind: a, team: o.teams ? 0 : -1 }, { id: "b", kind: b, team: o.teams ? 0 : -1, parts: o.parts }], o.twist ?? null, seeded(o.seed ?? 7));
  const [x, y] = w.robots;
  Object.assign(x, { x: 0, y: 0, a: 0 });
  Object.assign(y, { x: o.gap ?? 2, y: 0, a: Math.PI });
  return { w, a: x, b: y };
}
const run = (w: RobWorld, s: number) => {
  const kos = [];
  for (let t = 0; t < s; t += DT) kos.push(...w.step(DT));
  return kos;
};

test("арена: борти замкнені по колу, нормалі дивляться всередину", () => {
  ROB_WALLS.forEach((w, i) => {
    const n = ROB_WALLS[(i + 1) % ROB_WALLS.length];
    assert.ok(Math.hypot(w.x2 - n.x1, w.y2 - n.y1) < 1e-6);
    assert.ok(-w.x1 * w.nx - w.y1 * w.ny > 0, `борт ${i}`);
  });
  for (let n = 2; n <= 8; n++) {
    const w = new RobWorld(Array.from({ length: n }, (_, i) => ({ id: `${i}`, kind: ROB_KINDS[i % 4], team: -1 })), null, seeded(n));
    for (const r of w.robots) {
      assert.ok(w.edge(r.x, r.y).d > ROB_ARENA.r, "старт на арені");
      for (const o of w.robots) if (o !== r) assert.ok(Math.hypot(o.x - r.x, o.y - r.y) > 2.2, "старт не впритул");
    }
  }
});

test("Перевертень: підкидає й шкодить ще раз, коли суперник падає", () => {
  const { w, b } = duel("flip", "saw");
  w.press("a");
  const hit = b.maxHp - b.hp;
  assert.ok(hit > 0 && b.state === "air");
  let top = 0;
  for (let t = 0; t < 1.5; t += DT) {
    w.step(DT);
    top = Math.max(top, b.z);
  }
  assert.ok(top > ROB_ARENA.wallH, `висота ${top} — вища за борт`);
  assert.ok(b.maxHp - b.hp > hit * 1.8, "падіння болить");
  assert.ok(w.damages.some((d) => d.how === "fall" && d.by === "a"));
});

test("Перевертень біля борта викидає через цілий борт, і це його заслуга", () => {
  const { w, a, b } = duel("flip", "saw");
  Object.assign(a, { x: 9.6 });
  Object.assign(b, { x: 11.6 });
  w.press("a");
  const kos = run(w, 2);
  assert.deepEqual(kos.map((k) => [k.victim, k.by, k.out]), [["b", "a", true]]);
  assert.ok(w.walls.every((h) => h > 0), "борти цілі");
});

test("Синтез: розкручена пила ріже дужче, а кожен удар її гальмує", () => {
  const cut = (spin: number) => {
    const { w, a, b } = duel("saw", "hammer", { gap: 4.5 });
    w.press("a");
    run(w, spin);
    const rpm = a.rpm;
    b.x = a.x + 2.2;
    w.step(DT);
    return { dmg: b.maxHp - b.hp, rpm, after: a.rpm };
  };
  const slow = cut(0.55);
  const fast = cut(1.3);
  assert.ok(fast.dmg > slow.dmg * 1.6, `${fast.dmg} проти ${slow.dmg}`);
  assert.ok(fast.rpm > 0.95 && fast.after < 0.5);
});

test("Вампір: смажить здалеку, підлікується й мусить перевести подих", () => {
  const { w, a, b } = duel("fire", "hammer", { gap: 3.4 });
  a.hp = 100;
  w.press("a");
  run(w, 1);
  assert.ok(b.hp < b.maxHp - 12, "дістає за три метри");
  assert.ok(a.hp > 101, "забирає частину");
  assert.ok(b.burn.left > 0);
  run(w, 2);
  assert.ok(a.empty && !a.firing, "пальне скінчилось");
  w.release("a");
  run(w, 2.5);
  assert.ok(!a.empty);
  const back = duel("fire", "hammer", { gap: 3.4 });
  back.a.a = Math.PI;
  back.w.press("a");
  run(back.w, 0.6);
  assert.equal(back.b.hp, back.b.maxHp, "за спиною не пече");
});

test("Хамер: б'є після замаху, глушить, але не може глушити безперервно", () => {
  const { w, a, b } = duel("hammer", "flip");
  w.press("a");
  w.step(DT);
  assert.equal(b.hp, b.maxHp);
  run(w, 0.35);
  const once = b.maxHp - b.hp;
  assert.ok(once > 15 && b.stun > 0);
  // Другий удар одразу після першого шкодить, але не глушить
  b.stun = 0;
  a.cool = 0;
  Object.assign(b, { x: a.x + 2, y: a.y, vx: 0, vy: 0 });
  w.press("a");
  run(w, 0.35);
  assert.ok(b.maxHp - b.hp > once * 1.5);
  assert.equal(b.stun, 0);
});

test("борти: молот ламає, крізь дірку випадають, цілий борт тримає", () => {
  const { w, a } = duel("hammer", "saw");
  Object.assign(a, { x: 11.6, y: 0, a: 0 });
  Object.assign(w.robots[1], { x: -5 });
  a.joy = { x: 1, y: 0 };
  run(w, 1.5);
  assert.equal(a.state, "on");
  a.joy = { x: 0, y: 0 };
  for (let i = 0; i < 2; i++) {
    a.cool = 0;
    w.press("a");
    run(w, 0.5);
  }
  assert.ok(w.walls.some((h) => h === 0), "два удари — і борта нема");
  a.joy = { x: 1, y: 0 };
  const kos = run(w, 2.5);
  assert.deepEqual(kos.map((k) => [k.victim, k.by, k.out, k.how]), [["a", null, true, "fall"]]);
});

test("під кінець борти опускаються самі", () => {
  const { w } = duel("saw", "saw", { gap: 8 });
  run(w, 33);
  assert.ok(w.walls.every((h) => h > 0) && w.dropping);
  run(w, 2 * ROB_WALLS.length + 3);
  assert.ok(w.walls.every((h) => h === 0));
});

test("на даху: сам перевертається, а натискання пришвидшують", () => {
  const time = (taps: boolean) => {
    const { w, a } = duel("saw", "saw", { gap: 9 });
    Object.assign(a, { state: "back", tum: Math.PI });
    let t = 0;
    for (; t < 6 && (a.state as string) === "back"; t += DT) {
      if (taps && Math.round(t / DT) % 12 === 0) w.press("a");
      w.step(DT);
    }
    run(w, 1);
    assert.equal(a.state, "on");
    return t;
  };
  assert.ok(time(true) < time(false) * 0.6);
});

test("своїх у команді зброя не ранить", () => {
  for (const kind of ROB_KINDS) {
    const { w, b } = duel(kind, "saw", { teams: true });
    w.press("a");
    run(w, 1.5);
    assert.equal(b.hp, b.maxHp, kind);
  }
});

test("запчастини працюють", () => {
  assert.equal(duel("saw", "saw", { parts: ["armor"] }).b.maxHp, ROBOTS.saw.hp + 35);
  const far = (parts: RobPart[]) => {
    const { w, b } = duel("flip", "saw", { parts });
    w.press("a");
    run(w, 0.7);
    return b.x;
  };
  assert.ok(far(["heavy", "heavy"]) < far([]) - 0.3, "важкий летить ближче");
});

test("усі умови: боти б'ються до кінця, без NaN і нескінченних боїв", () => {
  for (const twist of [null, ...ROB_TWIST_LIST]) {
    const rnd = seeded(twist ? twist.length * 77 : 5);
    const w = new RobWorld(Array.from({ length: 8 }, (_, i) => ({ id: `${i}`, kind: ROB_KINDS[i % 4], team: -1 })), twist, rnd);
    const brains = w.robots.map((r) => new RobBrain(r.id, rnd, 0.6));
    while (w.time < 75 && w.alive.length > 1) {
      for (const b of brains) b.update(w, DT);
      for (const k of w.step(DT)) w.addDrone(k.victim);
      for (const r of w.robots) assert.ok([r.x, r.y, r.z, r.hp, r.a].every(Number.isFinite), `${twist}`);
    }
    assert.ok(w.alive.length <= 1, `${twist}: лишилось ${w.alive.length}`);
    assert.equal(w.frame().k.length, 8);
  }
});

test("рівновага: у бійці на чотирьох жоден вид не панує й не безнадійний", () => {
  const rnd = seeded(99);
  const wins: Record<string, number> = { flip: 0, saw: 0, fire: 0, hammer: 0 };
  const N = 240;
  for (let i = 0; i < N; i++) {
    const kinds = ROB_KINDS.map((k) => ({ k, s: rnd() })).sort((a, b) => a.s - b.s).map((x) => x.k);
    const w = new RobWorld(kinds.map((kind, j) => ({ id: `${j}`, kind, team: -1 })), [null, ...ROB_TWIST_LIST][i % 7], rnd);
    const brains = w.robots.map((r) => new RobBrain(r.id, rnd, 0.6));
    let last = "0";
    while (w.time < 75 && w.alive.length > 1) {
      for (const b of brains) b.update(w, 1 / 40);
      for (const k of w.step(1 / 40)) last = k.victim;
    }
    wins[(w.alive[0] ?? w.get(last)!).kind]++;
  }
  for (const [k, n] of Object.entries(wins)) assert.ok(n / N > 0.11 && n / N < 0.44, `${k}: ${Math.round((n / N) * 100)}%`);
});

function game(names: string[], mode = "full") {
  const f = fakeContext<RobPublic, RobPrivate>(names);
  f.ctx.mode = mode;
  const g = new RobotsGame(f.ctx);
  g.start();
  return { f, g };
}

test("гараж: вибір машини, запчастини з другого раунду, усі готові — не чекаємо", () => {
  const { f, g } = game(["А", "Б"]);
  assert.equal(f.pub.order.length, 4);
  f.until("garage");
  g.onAction("p0", { t: "kind", kind: "hammer" });
  g.onAction("p0", { t: "kind", kind: "танк" });
  g.onAction("p1", { t: "kind", kind: "fire" });
  assert.deepEqual(f.pub.kinds.slice(0, 2), ["hammer", "fire"]);
  assert.deepEqual(f.priv.p0.offer, []);
  g.onAction("p0", { t: "ready" });
  g.onAction("p0", { t: "kind", kind: "saw" });
  assert.equal(f.pub.kinds[0], "hammer", "після «готово» вибір закрито");
  g.onAction("p1", { t: "ready" });
  f.advance(800);
  assert.equal(f.pub.phase, "round");
  assert.equal(f.pub.live, false);
  f.advance(ROB_TIMING.ready + 100);
  assert.equal(f.pub.live, true);
  f.until("roundEnd");
  f.until("garage");
  f.advance(100);
  const won = f.pub.wins;
  for (const id of ["p0", "p1"]) assert.equal(f.priv[id].offer.length, won[id] ? 2 : 3);
  const part = f.priv.p0.offer[1];
  g.onAction("p0", { t: "part", part });
  assert.equal(f.priv.p0.picked, part);
  f.until("round");
  assert.deepEqual(f.pub.parts[0], [part]);
  assert.equal(f.pub.parts[1].length, 1, "хто не обрав — отримує першу");
  g.dispose();
});

test("бали: шкода, вибивання й перемога; останній раунд подвійний; вибитий сідає на дрон", () => {
  ROB_BOTS.min = 0;
  const { f, g } = game(["А", "Б"], "short");
  try {
    f.until("round");
    f.advance(ROB_TIMING.ready + 100);
    const w = g.world!;
    const [a, b] = w.robots;
    w.hurt(b, 50, "p0", "saw");
    f.advance(50);
    w.hurt(b, 9999, "p0", "saw");
    f.advance(100);
    assert.equal(f.pub.kos.length, 1);
    assert.equal(f.priv.p1.state, "gone");
    assert.equal(w.drones.length, 1);
    f.until("roundEnd");
    const dmg = Math.round(b.maxHp * ROB_POINTS.damage);
    assert.equal(f.scores.p0, ROB_POINTS.ko + ROB_POINTS.win + dmg);
    assert.equal(f.scores.p1, ROB_POINTS.second);
    assert.deepEqual(f.pub.result?.winners, ["p0"]);
    void a;
    for (let i = 0; i < 2; i++) {
      f.until("round");
      f.advance(ROB_TIMING.ready + ROB_TIMING.twist + 100);
      g.world!.hurt(g.world!.robots[0], 9999, null, "trap");
      f.until("roundEnd");
    }
    assert.equal(f.pub.result!.gained.p1, ROB_POINTS.win * ROB_POINTS.finalMult);
    f.until("final");
  } finally {
    ROB_BOTS.min = 4;
    g.dispose();
  }
});

test("команди: порівну людей, парно машин, перемога спільна", () => {
  const { f, g } = game(["А", "Б", "В"], "teams");
  assert.equal(f.pub.order.length % 2, 0);
  const t = f.pub.teams!;
  assert.equal(t.filter((x) => x === 0).length, t.length / 2);
  f.until("round");
  f.advance(ROB_TIMING.ready + 100);
  for (const r of g.world!.robots) if (r.team === 0) g.world!.hurt(r, 9999, null, "trap");
  f.until("roundEnd");
  assert.equal(f.pub.result!.team, 1);
  assert.deepEqual(f.pub.result!.winners, f.pub.order.filter((_, i) => t[i] === 1));
  g.dispose();
});

test("ціла гра доходить до фіналу; сміття на вході нічого не ламає; кадри повні", () => {
  const { f, g } = game(["А", "Б", "В"]);
  for (const x of [null, 5, "joy", {}, { t: "joy" }, { t: "joy", x: "a", y: NaN }, { t: "part", part: "x" }]) g.onAction("p0", x);
  g.onAction("чужий", { t: "ready" });
  f.until("round");
  g.onAction("p0", { t: "joy", x: 50, y: 0 });
  assert.ok(Math.hypot(g.world!.robots[0].joy.x, g.world!.robots[0].joy.y) <= 1.0001);
  f.advance(200);
  const frame = f.frames.at(-1) as RobFrame;
  assert.equal(frame.k.length, 4);
  assert.equal(frame.w.length, ROB_WALLS.length);
  f.until("final");
  assert.equal(f.pub.round, ROB_ROUNDS.full);
  g.dispose();
});

test("альбатрос довбає цілий борт під час бою, не раніше", () => {
  const { f, g } = game(["А", "Б"]);
  assert.equal(g.albatross(), null);
  f.until("round");
  f.advance(ROB_TIMING.ready + 200);
  const plan = g.albatross()!;
  const i = Number(plan.el!.split("-").pop());
  assert.ok(g.world!.walls[i] > 0);
  f.advance(ALB_CONTACT_MS + 50);
  assert.equal(g.world!.walls[i], 0);
  g.dispose();
});
