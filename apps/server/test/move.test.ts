import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { MOVE, MV_GAIN, MV_ITEMS, MV_POINTS, MV_SERVANT, MV_TURN, mvAngle, mvItem, mvRoll, mvSpan, type MvPublic } from "@vechirka/shared";
import { MoveGame } from "../src/games/move/MoveGame.ts";
import { TruckWorld } from "../src/games/move/world.ts";
import { fakeContext } from "./fakeContext.ts";

const rng = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const run = (w: TruckWorld, s: number) => {
  for (let i = 0; i < s * 60; i++) {
    w.step(1 / 60);
    w.sweep();
  }
};

function setup(n: number, mode = "main", bots = false, seed = 11) {
  const f = fakeContext<MvPublic, never>(["Оля", "Петро", "Марта", "Тарас", "Іра", "Богдан", "Софія", "Макс"].slice(0, n));
  if (bots) f.players.forEach((p) => (p.bot = true));
  Object.assign(f.ctx, { mode, random: rng(seed) });
  const g = new MoveGame(f.ctx);
  g.start();
  const until = (ok: () => boolean, max = 200_000) => {
    for (let t = 0; t < max && !ok(); t += 17) f.advance(17);
    assert.ok(ok(), `не дочекались, фаза ${f.pub.phase}`);
  };
  return { ...f, g, until, get pub() { return f.pub; } };
}

describe("Переїзд: нахил", () => {
  it("телефон як кермо: рівно — нуль, за годинниковою — плюс, плазом — невідомо", () => {
    assert.ok(Math.abs(mvRoll(90, 0)!) < 1e-6);
    assert.ok(mvRoll(60, 30)! > 0.2);
    assert.ok(mvRoll(60, -30)! < -0.2);
    assert.equal(mvRoll(2, 3), null);
  });
  it("річ крутиться вдвічі дужче, у той самий бік, і клацає на чверті", () => {
    const a = mvAngle(0.5, 0);
    assert.ok(a < -0.5, "за годинниковою у світі — мінус");
    assert.equal(mvAngle(Math.PI / 4 / (MV_GAIN / 2) + 0.05, 0), -Math.PI / 2);
    assert.equal(mvAngle(0.05, 0), -0);
    assert.ok(Math.abs(mvAngle(9, 0)) <= MV_TURN + 0.5);
  });
  it("з будь-якого початкового кута можна поставити річ рівно, не перевертаючи телефон", () => {
    for (const d of [-90, -60, -35, 35, 60, 90]) {
      const home = (d * Math.PI) / 180;
      const ok = Array.from({ length: 121 }, (_, i) => ((i - 60) * Math.PI) / 180).some((r) => Math.abs(mvAngle(r, home)) < 1e-9);
      assert.ok(ok, `${d}°`);
    }
  });
});

describe("Переїзд: фізика й провина", () => {
  it("обрис речі збігається з розмірами", () => {
    const [l, r, d, u] = mvSpan(mvItem("fridge"), Math.PI / 2);
    assert.ok(Math.abs(l + r - 3.7) < 0.01 && Math.abs(d + u - 1.9) < 0.01);
    for (const i of MV_ITEMS) assert.ok(i.price > 0 && i.shapes.length);
  });
  it("річ на скатертині слухається, торкнулась дна — падає сама й лежить у кузові", () => {
    const w = new TruckWorld(rng(3));
    const t = w.spawn("washer", ["a"], 12, Math.PI / 2);
    t.tx = 16;
    t.ta = 0;
    run(w, 3);
    assert.equal(t.state, "fly");
    assert.ok(Math.abs(t.body.getPosition().x - 16) < 0.3 && Math.abs(t.body.getAngle()) < 0.05);
    run(w, 8);
    assert.equal(t.state, "in");
    assert.ok(w.inside(t));
    assert.equal(w.losses.length, 0);
  });
  it("хто збив чужу річ з борту, той і винен", () => {
    const w = new TruckWorld(rng(5));
    const a = w.spawn("tv", ["owner"], MOVE.bedL, 0);
    a.body.setTransform({ x: MOVE.bedL - 0.1, y: MOVE.floor + MOVE.wall + 0.95 }, 0);
    a.body.setLinearVelocity({ x: 0, y: 0 });
    w.release(a);
    // Лежить на борту й тримається, поки його не зачеплять
    a.body.setAngularVelocity(0);
    run(w, 0.5);
    assert.equal(a.state, "in", "телевізор мав устояти на борту");
    const b = w.spawn("fridge", ["guilty"], 12, 0);
    w.release(b);
    b.body.setTransform({ x: MOVE.bedL + 3.2, y: MOVE.floor + MOVE.wall + 2 }, 0);
    b.body.setLinearVelocity({ x: -14, y: 2 });
    run(w, 4);
    const l = w.losses.find((x) => x.thing === a);
    assert.ok(l, "телевізор мав випасти");
    assert.deepEqual(l.cause, ["guilty"]);
  });
  it("бите тріскає від удару, а від м'якої посадки — ні", () => {
    const w = new TruckWorld(rng(7));
    const soft = w.spawn("aquarium", ["a"], 12, 0);
    run(w, 14);
    assert.equal(soft.cracks, 0);
    const hard = w.spawn("servant", ["b"], 18, 0);
    run(w, 1);
    w.release(hard, true);
    run(w, 3);
    assert.ok(hard.cracks > 0);
  });
  it("стрибок гусака ні на кого з людей не вішають", () => {
    const w = new TruckWorld(rng(9));
    const g = w.spawn("goose", ["a"], 15, 0);
    run(w, 25);
    assert.deepEqual(g.cause, []);
  });
});

describe("Переїзд: гра", () => {
  it("чужою річчю не покеруєш, своєю — так", () => {
    const s = setup(3);
    s.until(() => s.pub.phase === "load" && s.pub.things.length > 0);
    const t = s.pub.things[0];
    const other = s.players.find((p) => !t.by.includes(p.id))!.id;
    const th = () => s.g.world!.things.find((x) => x.id === t.id)!;
    s.g.onAction(other, { t: "c", id: t.id, x: 10, a: 0 });
    s.g.onAction(other, { t: "cut", id: t.id });
    assert.equal(th().tx, t.x0);
    assert.equal(th().state, "fly");
    s.g.onAction(t.by[0], { t: "c", id: t.id, x: 99, a: 99 });
    assert.ok(th().tx < MOVE.bedR && Math.abs(th().ta - t.a0) <= MV_TURN + 1e-9);
    for (const bad of [null, 5, {}, { t: "c" }, { t: "c", id: t.id, x: "зліва" }, { t: "pick", n: 1, i: 7 }, { t: "lean", v: NaN }]) s.g.onAction(t.by[0], bad);
    s.g.onAction(t.by[0], { t: "cut", id: t.id });
    assert.equal(th().state, "in");
    s.g.dispose();
  });
  it("з двох речей летить обрана", () => {
    const s = setup(2);
    s.until(() => s.pub.phase === "brief");
    const turn = s.pub.turns.find((t) => t.offers.length > 1)!;
    s.g.onAction("чужий", { t: "pick", n: turn.n, i: 1 });
    assert.equal(s.pub.turns.find((t) => t.n === turn.n)!.pick, 0);
    s.g.onAction(turn.by[0], { t: "pick", n: turn.n, i: 1 });
    assert.equal(s.pub.turns.find((t) => t.n === turn.n)!.pick, 1);
    s.until(() => !s.pub.turns.some((t) => t.n === turn.n));
    assert.equal(s.pub.things.at(-1)!.kind, turn.offers[1]);
    s.g.dispose();
  });
  for (const n of [2, 3, 5, 8])
    it(`${n} ботів доводять переїзд до фіналу, рахунок не від'ємний`, () => {
      const s = setup(n, "main", true, 31 * n);
      let rounds = 0;
      let was = "";
      while (s.pub.phase !== "final") {
        s.advance(17);
        if (s.pub.phase === "bill" && was !== "bill") {
          rounds++;
          const kinds = s.pub.things.map((t) => t.kind);
          assert.ok(kinds.includes("servant") && kinds.includes("goose"), "сервант і гусак — у кожній ходці");
          const twice = s.pub.bills.filter((b) => b.why === "collapse");
          for (const b of twice) assert.equal(b.sum, MV_SERVANT * s.pub.mult);
          assert.ok(Object.values(s.pub.delivered).flat().length > 0);
        }
        was = s.pub.phase;
      }
      assert.equal(rounds, 4);
      for (const v of Object.values(s.scores)) assert.ok(v >= 0);
      s.g.dispose();
    });
  it("хто вийшов, того черга минає, і гра не стоїть", () => {
    const s = setup(3, "quick");
    s.until(() => s.pub.phase === "load");
    s.players[1].connected = false;
    s.g.onConnectionChange();
    s.until(() => s.pub.phase === "drive");
    s.until(() => s.pub.phase === "bill");
    assert.ok(s.pub.things.filter((t) => t.by.includes("p1")).length <= 1);
    s.g.dispose();
  });
  it("«Пропустити» посеред навантаження одразу веде в дорогу", () => {
    const s = setup(4);
    s.until(() => s.pub.phase === "load" && s.pub.things.length > 1);
    assert.ok(s.g.hostSkip());
    s.until(() => s.pub.phase === "drive", 6000);
    assert.equal(s.g.hostSkip(), false);
    s.g.dispose();
  });
  it("удвох на одну річ: перше веде, друге крутить", () => {
    const s = setup(4);
    s.until(() => s.pub.phase === "load");
    const w = s.g.world!;
    const t = w.spawn("sofa", ["p0", "p1"], 15, 0);
    s.g.onAction("p0", { t: "c", id: t.id, x: 12, a: 1 });
    s.g.onAction("p1", { t: "c", id: t.id, x: 20, a: 0.5 });
    s.g.onAction("p1", { t: "cut", id: t.id });
    assert.deepEqual([t.tx, t.ta, t.state], [12, 0.5, "fly"]);
    s.g.dispose();
  });
  it("правильний нахил у дорозі — надбавка, неправильний — ні", () => {
    const s = setup(2, "quick");
    s.until(() => s.pub.phase === "drive");
    const from = s.ctx.now();
    while (s.pub.phase === "drive") {
      const ms = s.ctx.now() - from;
      const c = s.pub.ride.find((r) => (r.cue === "gas" || r.cue === "brake") && ms >= r.at - 200 && ms < r.at + r.len);
      const v = !c ? 0 : c.cue === "gas" ? 1 : -1;
      s.g.onAction("p0", { t: "lean", v });
      s.g.onAction("p1", { t: "lean", v: -v });
      s.advance(17);
    }
    assert.deepEqual(s.pub.leaned, ["p0"]);
    assert.ok(MV_POINTS.lean > 0);
    s.g.dispose();
  });
});
