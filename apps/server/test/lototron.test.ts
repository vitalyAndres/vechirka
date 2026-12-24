import assert from "node:assert/strict";
import { test } from "node:test";
import { LT, LT_PARTS, LT_PEGS, LT_SPOTS, ltBalls, ltWorth, type LtMode, type LtPart, type LtPartKind, type LtPrivate, type LtPublic } from "@vechirka/shared";
import { Board, type BoardHit } from "../src/games/lototron/board.ts";
import { LT_TIMING, LototronGame } from "../src/games/lototron/LototronGame.ts";
import { BRAINS } from "../src/bots/brains.ts";
import { fakeContext } from "./fakeContext.ts";

const seeded = (seed = 7) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const part = (spot: number, kind: LtPartKind, seat: number | null = 1, dir: 1 | -1 = 1): LtPart => ({ spot, kind, seat, dir });

function setup(n: number, mode: LtMode = "five", skip = 0) {
  const f = fakeContext<LtPublic, LtPrivate>(Array.from({ length: n }, (_, i) => `Г${i}`));
  (f.ctx as { mode?: string }).mode = mode;
  for (let i = 0; i < skip; i++) f.ctx.random();
  const g = new LototronGame(f.ctx);
  g.start();
  return { f, g };
}
/** Одна кулька над деталлю: що сталося */
function dropOn(kind: LtPartKind, seat: number | null, over = {}, seed = 7) {
  const b = new Board(seeded(seed));
  b.setParts([part(7, kind, seat)]);
  const [x, y] = LT_SPOTS[7];
  const ball = b.spawn(0, x, { x, y: y - 60, vx: 0, vy: 200, ...over });
  const hits: BoardHit[] = [];
  for (let i = 0; i < 600 && !hits.some((h) => h.kind === "part"); i++) hits.push(...b.step(1 / 60));
  return { b, ball, hits, part: hits.find((h) => h.kind === "part") };
}

test("на кожному місці під деталь стоїть кілочок, а місця не тісняться", () => {
  assert.equal(LT_SPOTS.length, 16);
  for (const s of LT_SPOTS) assert.ok(LT_PEGS.some((p) => p[0] === s[0] && p[1] === s[1]), `${s}`);
  for (const [i, a] of LT_SPOTS.entries()) for (const b of LT_SPOTS.slice(i + 1)) assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1]) > LT.partR * 2 + LT.ballR * 2);
});

test("кульки завжди доходять до лунок, хоч би чим заставили поле", () => {
  for (const kind of Object.keys(LT_PARTS) as LtPartKind[])
    for (const gravity of [640, 270]) {
      const b = new Board(seeded(kind.length * 31 + gravity));
      b.gravity = gravity;
      b.setParts(LT_SPOTS.map((_, i) => part(i, kind, i % 3, i % 2 ? 1 : -1)));
      for (let i = 0; i < 14; i++) b.spawn(i % 3, 150 + (i % 7) * 150);
      let landed = 0;
      let sec = 0;
      for (; sec < 90 && b.balls.length; sec += 1 / 60) {
        if (sec > 17) b.tired = true;
        for (const h of b.step(1 / 60)) if (h.kind === "pocket") landed++;
        for (const q of b.balls) assert.ok(Number.isFinite(q.x) && q.x >= 0 && q.x <= LT.w && q.y >= 0 && q.y < LT.h, `${kind}: кулька за полем`);
      }
      assert.equal(b.balls.length, 0, `${kind}, тяга ${gravity}: зависли ${b.balls.length}`);
      assert.ok(landed >= 14);
      assert.ok(sec < 45, `${kind}: ${sec.toFixed(0)} с`);
    }
});

test("деталі роблять те, що обіцяють", () => {
  assert.equal(dropOn("paint", 1).ball.seat, 1);
  const split = dropOn("split", 1);
  assert.equal(split.b.balls.length, 2);
  assert.ok(split.b.balls.every((b) => b.seat === 0));
  assert.ok(Math.hypot(dropOn("spring", 1).ball.vx, dropOn("spring", 1).ball.vy) > 500);
  assert.notEqual(dropOn("glue", 1).ball.held, null);
  const seen = new Set(Array.from({ length: 60 }, (_, i) => dropOn("dice", 1, {}, i * 977 + 3).ball.mult));
  assert.deepEqual([...seen].sort((a, b) => a - b), [-1, 0, 2, 3]);
  const hole = dropOn("portal", 1);
  assert.equal(hole.ball.dives, 1);
  assert.ok(hole.ball.y < LT.top + 5);
});

test("фарба й шлагбаум хазяїна не чіпають, а фарба закінчується", () => {
  assert.equal(dropOn("paint", 0).part, undefined);
  assert.equal(dropOn("toll", 0).part, undefined);
  assert.ok(dropOn("toll", 1).part);
  const b = new Board(seeded());
  b.setParts([part(7, "paint", 1)]);
  const [x, y] = LT_SPOTS[7];
  let painted = 0;
  for (let i = 0; i < 6; i++) {
    b.balls = [];
    const q = b.spawn(0, x, { x, y: y - 50, vx: 0, vy: 200 });
    for (let k = 0; k < 60; k++) b.step(1 / 60);
    if (q.seat === 1) painted++;
  }
  assert.equal(painted, LT.paint);
  b.refill();
  const q = b.spawn(0, x, { x, y: y - 50, vx: 0, vy: 200 });
  for (let k = 0; k < 30; k++) b.step(1 / 60);
  assert.equal(q.seat, 1);
});

test("ціна кульки: множник, навиворіт і золото", () => {
  assert.equal(ltWorth(80, 2, false), 160);
  assert.equal(ltWorth(-80, -1, false), 80);
  assert.equal(ltWorth(40, 1, true), 120);
  assert.equal(ltWorth(150, 0, true) + 0, 0);
});

test("чужа деталь і жолоб таємні, доки всі не готові; потім їх видно", () => {
  const { f, g } = setup(3);
  f.until("build");
  const [a, b, c] = f.pub.seats;
  g.onAction(a, { t: "put", card: f.priv[a].hand[0].id, spot: 4 });
  g.onAction(a, { t: "slot", slot: 6 });
  g.onAction(a, { t: "ready" });
  assert.deepEqual(f.pub.ready, [a]);
  assert.equal(f.pub.parts.length, 0);
  assert.deepEqual(f.pub.slots, {});
  assert.deepEqual(f.priv[b].placed, []);
  // Чужою деталлю не поставиш, готового не переграєш без «Переставити»
  g.onAction(b, { t: "put", card: f.priv[a].hand[1].id, spot: 2 });
  assert.equal(f.priv[b].placed.length, 0);
  g.onAction(a, { t: "slot", slot: 0 });
  assert.equal(f.priv[a].slot, 6);
  g.onAction(b, { t: "ready" });
  assert.equal(f.priv[b].ready, false);
  for (const [id, spot] of [[b, 9], [c, 12]] as const) {
    g.onAction(id, { t: "put", card: f.priv[id].hand[0].id, spot });
    g.onAction(id, { t: "ready" });
  }
  f.until("reveal");
  assert.deepEqual(f.pub.parts.map((p) => p.spot).sort((x, y) => x - y), [4, 9, 12]);
  assert.equal(f.pub.slots[a], 6);
});

test("одне місце на трьох: одна деталь лишається, решта відлітає на вільні", () => {
  const { f, g } = setup(3);
  f.until("build");
  for (const id of f.pub.seats) {
    g.onAction(id, { t: "put", card: f.priv[id].hand[0].id, spot: 7 });
    g.onAction(id, { t: "ready" });
  }
  f.until("reveal");
  assert.equal(f.pub.parts.length, 3);
  assert.equal(new Set(f.pub.parts.map((p) => p.spot)).size, 3);
  assert.equal(f.pub.bumped.length, 2);
  assert.ok(f.pub.bumped.every((b) => b.from === 7 && b.to !== 7));
});

test("хто заснув, за того ставить автомат, і гра йде далі", () => {
  const { f } = setup(2, "mess");
  f.until("build");
  assert.equal(f.pub.parts.length, 6);
  assert.ok(f.pub.parts.every((p) => p.seat === null && p.kind !== "paint" && p.kind !== "toll"));
  f.until("reveal");
  assert.equal(f.pub.fresh.length, 4);
  f.until("roundEnd");
  assert.equal(f.pub.result?.length, 2);
});

test("гупнути можна раз за залп, і свої кульки летять дужче", () => {
  const { f, g } = setup(2);
  f.until("drop");
  f.advance(1500);
  const [a, b] = f.pub.seats;
  g.board.balls = [];
  const mine = g.board.spawn(0, 600, { x: 500, y: 100, vx: 0 });
  const other = g.board.spawn(1, 600, { x: 700, y: 100, vx: 0 });
  g.onAction(a, { t: "nudge", dir: 1 });
  assert.ok(mine.vx > other.vx && other.vx > 100, `${mine.vx} ${other.vx}`);
  const v = mine.vx;
  g.onAction(a, { t: "nudge", dir: 1 });
  assert.equal(mine.vx, v);
  assert.equal(f.priv[a].canNudge, false);
  assert.equal(f.priv[b].canNudge, true);
});

test("усі режими й кількості гравців доходять до фіналу, у загальний рахунок ідуть лише плюси, останній залп подвійний", () => {
  for (const [n, mode] of [[2, "five"], [5, "five"], [8, "five"], [3, "quick"], [8, "mess"]] as const) {
    const { f } = setup(n, mode, n * 5);
    const total: Record<string, number> = {};
    for (let r = 1; r <= f.pub.totalRounds; r++) {
      f.until("drop");
      assert.equal(f.pub.round, r);
      assert.equal(f.pub.left, ltBalls(n) * n + (f.pub.event === "rain" ? 2 * n : 0));
      const t0 = f.ctx.now();
      f.until("roundEnd");
      assert.ok(f.ctx.now() - t0 <= LT_TIMING.drop + 500);
      for (const x of f.pub.result!) {
        assert.equal(x.points, Math.max(0, x.score) * (r === f.pub.totalRounds ? 2 : 1));
        total[x.id] = (total[x.id] ?? 0) + x.points;
      }
      if (r < f.pub.totalRounds) f.until("roundIntro");
    }
    f.until("final");
    for (const id of f.pub.seats) assert.equal(f.scores[id] ?? 0, total[id]);
  }
});

test("боти ставлять деталі, готові вчасно і гупають", () => {
  const { f, g } = setup(4, "mess");
  const mem = f.pub.seats.map(() => ({}));
  let nudged = 0;
  let early = 0;
  while (f.pub.phase !== "final") {
    f.advance(300);
    f.pub.seats.forEach((id, i) => {
      const a = BRAINS.lototron({ pub: f.pub, priv: f.priv[id], me: id, now: f.ctx.now(), since: 8000, rnd: f.ctx.random, players: f.players, mem: mem[i] } as never) as { t: string } | null;
      if (!a) return;
      if (a.t === "nudge") nudged++;
      if (a.t === "ready") early++;
      g.onAction(id, a);
    });
  }
  assert.ok(nudged > 8, `${nudged}`);
  assert.equal(early, 16);
});

test("альбатрос хапає кульку лише в польоті й віддає", () => {
  const { f, g } = setup(3);
  assert.equal(g.albatross(), null);
  f.until("drop");
  f.advance(1200);
  const plan = g.albatross();
  assert.equal(plan?.kind, "grab");
  assert.equal(g.board.balls.filter((b) => b.held !== null).length, 1);
  f.until("roundEnd");
});
