import { test } from "node:test";
import assert from "node:assert/strict";
import { ALB_CONTACT_MS, CLAW, CLAW_POINTS, CLAW_TWIST_LIST, clawScrews, clawSpots, type ClawFrame, type ClawPrivate, type ClawPublic } from "@vechirka/shared";
import { ClawWorld, type ClawHappening } from "../src/games/claw/world.ts";
import { CLAW_BOTS, CLAW_TIMING, ClawGame } from "../src/games/claw/ClawGame.ts";
import { fakeContext } from "./fakeContext.ts";

const seeded = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const DT = 1 / 60;

/** Порожня підлога: лише живі іграшки a, b, c посередині */
function bare(twist: ConstructorParameters<typeof ClawWorld>[1] = null) {
  const w = new ClawWorld(["a", "b", "c"], twist, 6, seeded(11));
  w.toys = w.toys.filter((t) => t.id);
  w.bears = [];
  w.screws = [];
  ["a", "b", "c"].forEach((id, i) => Object.assign(w.get(id)!, { x: 700 + i * 300, y: 320, left: false }));
  return w;
}
const run = (w: ClawWorld, seconds: number, each?: () => void) => {
  const out: ClawHappening[] = [];
  for (let t = 0; t < seconds; t += DT) {
    each?.();
    out.push(...w.step(DT));
  }
  return out;
};
const over = (w: ClawWorld, id: string) => Object.assign(w.claw, { x: w.get(id)!.x, y: w.get(id)!.y });

test("старт: у кожної живої іграшки є двійники, ніхто не стоїть у лотку чи в ведмеді", () => {
  for (const n of [1, 3, 5, 7])
    for (let s = 1; s <= 12; s++) {
      const w = new ClawWorld(Array.from({ length: n }, (_, i) => `p${i}`), CLAW_TWIST_LIST[s % 5], 9, seeded(s * 733));
      assert.equal(w.live.length, n);
      assert.equal(new Set(w.live.map((t) => t.look)).size, n, "подоби живих різні");
      for (const t of w.live) assert.ok(w.toys.filter((o) => !o.id && o.look === t.look).length >= 3, "замало двійників");
      for (const t of w.toys) {
        assert.ok(t.x >= 30 && t.x <= CLAW.w - 30 && t.y >= 36 && t.y <= CLAW.h, "за стінкою");
        assert.ok(!(t.x < CLAW.chute.w && t.y > CLAW.h - CLAW.chute.h), "у лотку");
      }
      assert.equal(w.screws.length, CLAW.screwsAtOnce);
    }
});

test("кадр не видає, котра іграшка жива", () => {
  const w = new ClawWorld(["a", "b", "c"], null, 6, seeded(3));
  const f = w.frame(0, 1);
  assert.ok(!JSON.stringify(f).includes('"a"'));
  assert.ok(f.k.every((k) => k.length === 6));
  const live = w.get("a")!;
  live.joy = { x: 1, y: 0 };
  const plain = w.toys.find((t) => !t.id)!;
  plain.joy = { x: 1, y: 0 };
  const g = w.frame(1, 1);
  const flag = (n: number) => g.k.find((k) => k[0] === n)![5] & 1;
  assert.equal(flag(live.n), flag(plain.n), "хода живої й заводної однакова");
});

test("клешня: хапає живу, везе до лотка, витрачає жетон; пальцю — підказка", () => {
  const w = bare();
  const coins = w.coins;
  over(w, "b");
  w.addFinger("a", 0, "caught");
  w.get("a")!.state = "caught";
  Object.assign(w.finger("a")!, { x: w.claw.x + 40, y: w.claw.y, cd: 0 });
  w.point(w.finger("a")!);
  w.drop();
  w.drop();
  assert.equal(w.coins, coins - 1, "поки клешня зайнята, жетон не з'їдає");
  const h = run(w, 4);
  const c = h.find((x) => x.kind === "catch");
  assert.ok(c && c.kind === "catch" && c.toy.id === "b" && c.by[0] === "a");
  assert.equal(w.get("b")!.state, "caught");
  assert.equal(w.claw.state, "free");
});

test("борсання: досить натисків — і випала, наступного разу важче", () => {
  const w = bare();
  over(w, "b");
  const b = w.get("b")!;
  const need = b.need;
  w.drop();
  const h = run(w, 2.6, () => b.state === "held" && w.press(b));
  assert.ok(h.some((x) => x.kind === "free"));
  assert.equal(b.state, "in");
  assert.ok(b.need > need);
  const weak = bare("weak");
  assert.ok(weak.get("b")!.need < need, "аферистка тримає слабше");
});

test("ривок рятує з-під клешні й виштовхує сусіда", () => {
  const w = bare();
  over(w, "b");
  w.drop();
  run(w, 0.3);
  w.get("b")!.joy = { x: 0, y: -1 };
  w.press(w.get("b")!);
  assert.ok(run(w, 1).some((x) => x.kind === "empty"));

  const v = bare();
  const [a, b] = [v.get("a")!, v.get("b")!];
  Object.assign(a, { x: 900, y: 320, joy: { x: 1, y: 0 } });
  Object.assign(b, { x: 975, y: 320 });
  v.press(a);
  assert.ok(run(v, 0.5).some((x) => x.kind === "shove"));
  assert.ok(b.x > 1015, `сусід лишився на місці: ${b.x}`);
});

test("ведмідь: затуляє, приймає клешню на себе, удруге їде в лоток", () => {
  const w = bare();
  w.bears = [{ n: 0, x: 900, y: 400, z: 0, vz: 0, seams: 2, state: "in" }];
  assert.ok(w.covered(900, 335));
  assert.ok(!w.covered(900, 440) && !w.covered(1100, 335));
  Object.assign(w.claw, { x: 900, y: 400 });
  w.drop();
  assert.ok(run(w, 2.5).some((x) => x.kind === "bear"));
  assert.equal(w.bears[0].state, "in");
  assert.equal(w.bears[0].z, 0);
  Object.assign(w.claw, { x: w.bears[0].x, y: w.bears[0].y });
  w.drop();
  assert.ok(run(w, 4).some((x) => x.kind === "bearGone"));
  assert.equal(w.bears[0].state, "caught");
});

test("гуп: пищить лише той, хто ворушиться", () => {
  const w = bare();
  w.get("a")!.joy = { x: 1, y: 0 };
  w.bang();
  const h = run(w, CLAW.bangDelay + 0.1).find((x) => x.kind === "bang");
  assert.ok(h?.kind === "bang" && h.n === 1);
  assert.ok(w.get("a")!.squeak > 0 && w.get("b")!.squeak === 0);
  assert.equal(w.bangs, CLAW.bangs - 1);
});

test("гвинтики відчиняють дверцята, пролізе половина, далі заклинило", () => {
  const w = bare();
  const a = w.get("a")!;
  for (let i = 0; i < 6; i++) {
    w.screws = [{ n: i, x: a.x, y: a.y }];
    run(w, DT);
  }
  assert.ok(w.door);
  assert.equal(w.spots, clawSpots(3));
  for (const id of ["a", "b", "c"]) Object.assign(w.get(id)!, { x: CLAW.w - 60 - 70 * "abc".indexOf(id), y: 315, joy: { x: 1, y: 0 } });
  const h = run(w, 3);
  assert.equal(h.filter((x) => x.kind === "escape").length, 2);
  assert.ok(h.some((x) => x.kind === "shut"));
  assert.equal(w.get("c")!.state, "in");
  assert.ok(w.get("c")!.x <= CLAW.w - 34, "застрягла в отворі");
  assert.ok(clawScrews(7) > clawScrews(3));
});

const play = (names: string[], mode = "full") => {
  const f = fakeContext<ClawPublic, ClawPrivate>(names);
  (f.ctx as { mode?: string }).mode = mode;
  const g = new ClawGame(f.ctx);
  g.start();
  return { f, g };
};

test("ролі: за клешнею побуває кожен, удвох — по двічі, живих щонайменше три", () => {
  for (const [n, rounds] of [[2, 4], [4, 4], [8, 8]]) {
    const { f, g } = play(Array.from({ length: n }, (_, i) => `Г${i}`));
    const ops: string[] = [];
    for (let r = 0; r < rounds; r++) {
      f.until("hide");
      ops.push(f.pub.op!);
      assert.ok(f.pub.toys.length >= CLAW_BOTS.min);
      f.until("roundEnd");
    }
    f.until("final");
    assert.equal(f.pub.rounds, rounds);
    for (const p of f.players) assert.equal(ops.filter((o) => o === p.id).length, rounds / n);
    g.dispose();
  }
});

test("за шторою клешня не працює, у раунді — так; бали крановому й тим, хто лишився", () => {
  const { f, g } = play(["А", "Б", "В", "Г"]);
  f.until("hide");
  const op = f.pub.op!;
  const coins = f.pub.coins;
  g.onAction(op, { t: "press" });
  assert.equal(f.pub.coins, coins);
  f.until("round");
  const w = g.world!;
  const victim = w.live[0];
  // Нічого не заважає: лишаємо тільки живих
  w.bears = [];
  w.toys = w.toys.filter((t) => t.id);
  Object.assign(w.claw, { x: victim.x, y: victim.y });
  g.onAction(op, { t: "press" });
  assert.equal(f.pub.coins, coins - 1);
  f.advance(5000);
  assert.equal(f.scores[op], CLAW_POINTS.catch);
  assert.equal(f.priv[victim.id!].role, "finger");
  assert.equal(f.priv[op].role, "op");
  f.until("roundEnd");
  assert.equal(f.pub.reveal.length, 2);
  for (const id of f.pub.result!.stayed) assert.ok(f.scores[id] >= CLAW_POINTS.stay);
  assert.ok((f.frames.at(-1) as ClawFrame).k.length);
  g.dispose();
});

test("зіпсовані дії нічого не ламають, без зв'язку грає бот", () => {
  const { f, g } = play(["А", "Б", "В"]);
  f.until("round");
  for (const a of [null, 5, "x", {}, { t: "joy", x: "?", y: 1 }, { t: "joy", x: 1e9, y: 0 }, { t: "bang", n: 1 }]) for (const id of ["p0", "p1", "p2", "нема"]) g.onAction(id, a);
  for (const t of g.world!.toys) assert.ok(Number.isFinite(t.x) && Math.hypot(t.joy.x, t.joy.y) <= 1.001);
  for (const p of f.players) p.connected = false;
  const from = g.world!.claw.x;
  let moved = false;
  for (let i = 0; i < 60; i++) (f.advance(250), (moved ||= Math.abs(g.world!.claw.x - from) > 40));
  assert.ok(moved, "клешня стоїть без господаря");
  f.until("final");
  g.dispose();
});

test("альбатрос розганяє іграшки поруч із собою", () => {
  const { f, g } = play(["А", "Б", "В", "Г"]);
  assert.equal(g.albatross(), null);
  f.until("round");
  const plan = g.albatross()!;
  assert.equal(plan.kind, "peck");
  const v0 = Math.max(...g.world!.toys.map((t) => Math.hypot(t.vx, t.vy)));
  f.advance(ALB_CONTACT_MS + 30);
  assert.ok(Math.max(...g.world!.toys.map((t) => Math.hypot(t.vx, t.vy))) > v0 + 100);
  g.dispose();
  assert.ok(CLAW_TIMING.round > 0);
});
