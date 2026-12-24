import assert from "node:assert/strict";
import { test } from "node:test";
import { TT, TT_ARENA_LIST, TT_BOTS, TT_BOT_LIST, TT_COOLDOWN, TT_ITEMS_EACH, TT_ITEM_LIST, TT_ROUNDS, ttPayout, type TtBotId, type TtItem, type TtMode, type TtPrivate, type TtPublic } from "@vechirka/shared";
import { FIGHT_LIMIT, Fight, oddsFor, winShares, type FightNews } from "../src/games/tote/fight.ts";
import { ToteGame } from "../src/games/tote/ToteGame.ts";
import { BRAINS } from "../src/bots/brains.ts";
import { fakeContext } from "./fakeContext.ts";

const seeded = (seed = 7) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const four = (...b: TtBotId[]) => b.map((bot) => ({ bot, health: 1 }));
const QUIET = four("pan", "saw", "ram", "plug");

function setup(n: number, mode: TtMode = "evening", skip = 0) {
  const f = fakeContext<TtPublic, TtPrivate>(Array.from({ length: n }, (_, i) => `Г${i}`));
  (f.ctx as { mode?: string }).mode = mode;
  for (let i = 0; i < skip; i++) f.ctx.random();
  const g = new ToteGame(f.ctx);
  g.start();
  return { f, g };
}
/** Річ падає просто на першого бійця */
function drop(kind: TtItem, before: (f: Fight) => void = () => {}, sec = 1.5) {
  const f = new Fight(QUIET, "garage", seeded(3));
  before(f);
  f.toss(kind, f.fighters[0].x, f.fighters[0].y, 0);
  const news: FightNews[] = [];
  for (let t = 0; t < sec * 30; t++) {
    // Тримаємо бійця на місці, щоб річ точно впала на нього
    if (f.time < TT.fall) Object.assign(f.fighters[0], { x: 190, y: 150, vx: 0, vy: 0 });
    f.step();
    news.push(...f.readNews());
  }
  return { f, news, item: news.find((n) => n.kind === "item") };
}

test("кожен бій закінчується вчасно, і місця в усіх різні", () => {
  for (const arena of TT_ARENA_LIST)
    for (let k = 0; k < 40; k++) {
      const rnd = seeded(k * 97 + 11);
      const f = new Fight([...TT_BOT_LIST].sort(() => rnd() - 0.5).slice(0, 4).map((bot) => ({ bot, health: 1 })), arena, rnd);
      while (!f.done) {
        f.step();
        for (const b of f.fighters) assert.ok(b.x > 0 && b.x < TT.w && b.y > 0 && b.y < TT.h && Number.isFinite(b.hp), `${arena} ${b.bot} ${b.x},${b.y}`);
        assert.ok(f.time < FIGHT_LIMIT + 1, `${arena}: бій завис`);
      }
      assert.deepEqual([...f.places()].sort(), [1, 2, 3, 4]);
    }
});

test("бій витримує навалу речей: ніхто не вилітає за межі й усе одно хтось перемагає", () => {
  for (let k = 0; k < 20; k++) {
    const rnd = seeded(k + 5);
    const f = new Fight(QUIET, TT_ARENA_LIST[k % 5], rnd);
    while (!f.done) {
      if (rnd() < 0.05) f.toss(TT_ITEM_LIST[Math.floor(rnd() * TT_ITEM_LIST.length)], rnd() * TT.w, rnd() * TT.h, 0);
      f.step();
      const fr = f.frame(0);
      assert.ok(fr.b.every((b) => b.every(Number.isFinite)));
    }
    assert.equal(f.places().filter((p) => p === 1).length, 1);
  }
});

test("безнадійних немає: кожен боєць перемагає, але по-різному часто", () => {
  const wins: Record<string, number> = {};
  const played: Record<string, number> = {};
  const rnd = seeded(77);
  for (let k = 0; k < 1500; k++) {
    const bots = [...TT_BOT_LIST].map((b) => [rnd(), b] as const).sort((a, b) => a[0] - b[0]).slice(0, 4).map((x) => x[1]);
    const f = new Fight(four(...bots), TT_ARENA_LIST[k % 5], rnd, true);
    while (!f.done) f.step();
    const w = bots[f.places().indexOf(1)];
    wins[w] = (wins[w] ?? 0) + 1;
    for (const b of bots) played[b] = (played[b] ?? 0) + 1;
  }
  for (const b of TT_BOT_LIST) {
    const p = wins[b] / played[b];
    assert.ok(p > 0.06 && p < 0.5, `${TT_BOTS[b].name}: ${(p * 100).toFixed(0)}%`);
  }
});

test("речі роблять те, що на них написано", () => {
  const boom = drop("can");
  assert.ok(boom.item && boom.item.kind === "item" && boom.item.damage > 20);
  const heal = drop("wrench", (f) => (f.fighters[0].hp = 30));
  assert.ok(heal.f.fighters[0].hp > 60, `${heal.f.fighters[0].hp}`);
  assert.ok(drop("energy").f.fighters[0].rage > 2);
  assert.ok(drop("bribe").f.fighters[0].bribed > 2);
  assert.ok(drop("oil").f.fighters[0].slip > 1);
  // Магніт збирає всіх ближче, ніж вони були б самі
  const spread = (f: Fight) => f.fighters.reduce((s, b) => s + Math.hypot(b.x - 600, b.y - 320), 0);
  const run = (magnet: boolean) => {
    const f = new Fight(QUIET, "garage", seeded(3));
    if (magnet) f.toss("magnet", 600, 320, 0);
    for (let i = 0; i < 75; i++) f.step();
    return spread(f);
  };
  assert.ok(run(true) < run(false));
  // Опудало б'ють, аж поки не доб'ють
  const f = new Fight(QUIET, "garage", seeded(3));
  f.toss("dummy", 600, 320, 0);
  for (let i = 0; i < 150; i++) f.step();
  assert.ok(f.items.length === 0 || f.items[0].hp < 45);
});

test("коефіцієнти: рідкісна перемога дорожча, і ставка навмання не золота жила", () => {
  assert.ok(oddsFor(0.6) < oddsFor(0.3) && oddsFor(0.3) < oddsFor(0.15) && oddsFor(0.15) <= oddsFor(0.02));
  assert.ok(oddsFor(0) <= 8 && oddsFor(1) >= 1.3);
  const shares = winShares(QUIET, "garage", seeded(9), 200);
  assert.ok(Math.abs(shares.reduce((a, b) => a + b, 0) - 1) < 1e-9);
  for (const p of shares) if (p > 0.13) assert.ok(p * oddsFor(p) < 1.12, `${p} × ${oddsFor(p)}`);
});

test("виплата: переможець множить, друге місце повертає, решта згорає", () => {
  const fs = [{ odds: 4, place: 1 }, { odds: 2, place: 2 }, { odds: 3, place: 3 }, { odds: 1.5, place: 4 }];
  assert.equal(ttPayout([1, 1, 1, 0], fs), 500);
  assert.equal(ttPayout([3, 0, 0, 0], fs, 2), 2400);
  assert.equal(ttPayout([0, 0, 2, 1], fs), 0);
});

test("до закриття каси не видно ні ставок, ні грошей, а хто що кинув — аж після бою", () => {
  const { f, g } = setup(3);
  f.until("bet");
  assert.ok(f.pub.fighters.every((x) => x.odds >= 1.3 && x.tickets === null));
  g.onAction("p0", { t: "bet", bets: [3, 0, 0, 0] });
  assert.ok(f.pub.fighters.every((x) => x.tickets === null));
  assert.ok(!JSON.stringify(f.pub).includes('"bets"'));
  g.onAction("p0", { t: "ready" });
  assert.deepEqual(f.pub.ready, ["p0"]);
  f.until("fight");
  assert.equal(f.pub.fighters.reduce((s, x) => s + x.tickets!, 0), 9);
  const c = f.priv.p0.hand[0];
  g.onAction("p0", { t: "toss", card: c.id, x: 600, y: 300 });
  assert.equal(f.pub.tossed, 1);
  assert.equal(f.pub.result, null);
  assert.ok(!JSON.stringify(f.pub).includes("threw"));
  f.until("roundEnd");
  assert.deepEqual(f.pub.result!.find((r) => r.id === "p0")!.threw, [c.kind]);
});

test("каса не бере зайвого й не дає здати неповний розклад; передумати можна", () => {
  const { f, g } = setup(2);
  f.until("bet");
  for (const bad of [[4, 0, 0, 0], [1, 1], [-1, 2, 2, 0], [0.5, 0.5, 1, 1], "все", null]) g.onAction("p0", { t: "bet", bets: bad });
  assert.deepEqual(f.priv.p0.bets, [0, 0, 0, 0]);
  g.onAction("p0", { t: "bet", bets: [1, 1, 0, 0] });
  g.onAction("p0", { t: "ready" });
  assert.equal(f.priv.p0.ready, false);
  g.onAction("p0", { t: "bet", bets: [1, 1, 0, 1] });
  g.onAction("p0", { t: "ready" });
  g.onAction("p0", { t: "bet", bets: [3, 0, 0, 0] });
  assert.deepEqual(f.priv.p0.bets, [1, 1, 0, 1]);
  g.onAction("p0", { t: "edit" });
  g.onAction("p0", { t: "bet", bets: [3, 0, 0, 0] });
  assert.deepEqual(f.priv.p0.bets, [3, 0, 0, 0]);
  for (const x of [null, 5, {}, { t: "toss" }, { t: "щось" }]) g.onAction("p0", x);
});

test("незроблену ставку каса ставить сама; відключених не чекає", () => {
  const { f, g } = setup(3);
  f.until("bet");
  f.players[2].connected = false;
  g.onConnectionChange();
  for (const p of ["p0", "p1"]) {
    g.onAction(p, { t: "bet", bets: [0, 0, 3, 0] });
    g.onAction(p, { t: "ready" });
  }
  assert.equal(f.pub.phase, "ready");
  assert.equal(f.priv.p2.bets.reduce((a, b) => a + b, 0), TT.tickets);
});

test("кидати можна лише своє, лише в бою й не частіше за паузу", () => {
  const { f, g } = setup(2);
  f.until("bet");
  const [a, b] = f.priv.p0.hand;
  g.onAction("p0", { t: "toss", card: a.id, x: 100, y: 100 });
  assert.equal(f.pub.tossed, 0);
  f.until("fight");
  g.onAction("p1", { t: "toss", card: a.id, x: 100, y: 100 });
  g.onAction("p0", { t: "toss", card: a.id, x: NaN, y: 100 });
  assert.equal(f.pub.tossed, 0);
  g.onAction("p0", { t: "toss", card: a.id, x: -900, y: 9000 });
  g.onAction("p0", { t: "toss", card: b.id, x: 100, y: 100 });
  assert.equal(f.pub.tossed, 1);
  const it = g.fight!.items[0];
  assert.ok(it.x >= 40 && it.y <= TT.h - 40);
  f.advance(TT_COOLDOWN.evening + 50);
  g.onAction("p0", { t: "toss", card: b.id, x: 100, y: 100 });
  assert.equal(f.pub.tossed, 2);
});

test("чемпіон повертається пом'ятим, а в останньому бою виграш подвійний", () => {
  const { f } = setup(2, "evening", 5);
  let champ = "";
  const champs = new Set<string>();
  for (let r = 1; r <= TT_ROUNDS.evening; r++) {
    f.until("bet");
    assert.equal(f.pub.round, r);
    assert.equal(new Set(f.pub.fighters.map((x) => x.bot)).size, 4);
    if (champ) {
      const c = f.pub.fighters.find((x) => x.bot === champ)!;
      assert.ok(c.champ && c.hp < 100);
    }
    if (r === TT_ROUNDS.evening) for (const c of champs) assert.ok(f.pub.fighters.some((x) => x.bot === c && x.champ), "у фіналі всі чемпіони вечора");
    assert.equal(f.pub.multiplier, r === TT_ROUNDS.evening ? 2 : 1);
    f.until("roundEnd");
    champ = f.pub.fighters.find((x) => x.place === 1)!.bot;
    champs.add(champ);
    for (const row of f.pub.result!) assert.equal(row.points, ttPayout(row.bets, f.pub.fighters, f.pub.multiplier));
  }
  f.until("final");
});

test("альбатрос переносить живого бійця", () => {
  const { f, g } = setup(2);
  assert.equal(g.albatross(), null);
  f.until("fight");
  f.advance(1500);
  const plan = g.albatross();
  assert.ok(plan && plan.kind === "grab" && plan.at![0] > 0 && plan.at![0] < 1 && plan.at![1] > 0 && plan.at![1] < 1);
  f.until("roundEnd");
});

test("будь-яка компанія ботів дограє кожен режим до фіналу", () => {
  for (const mode of ["evening", "quick", "rigged"] as TtMode[])
    for (const n of [2, 5, 8]) {
      const { f, g } = setup(n, mode, n);
      const mem = f.pub.seats.map(() => ({}));
      let tossed = 0;
      for (let i = 0; i < 1600 && f.pub.phase !== "final"; i++) {
        f.advance(400);
        f.pub.seats.forEach((id, k) => {
          const a = BRAINS.tote({ pub: f.pub, priv: f.priv[id], me: id, now: f.ctx.now(), rnd: f.ctx.random, players: [], mem: mem[k], adult: false } as never);
          if (a) g.onAction(id, a);
        });
        tossed = Math.max(tossed, f.pub.tossed);
      }
      assert.equal(f.pub.phase, "final", `${mode} ${n}`);
      assert.ok(tossed > 0 && tossed <= n * TT_ITEMS_EACH[mode]);
      assert.ok(f.pub.awards.length >= 1);
    }
});
