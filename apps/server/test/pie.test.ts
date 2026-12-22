import { test } from "node:test";
import assert from "node:assert/strict";
import {
  PIE_BET_BOOM,
  PIE_CARDS,
  PIE_CHERRY_POINTS,
  PIE_DEFUSE_POINTS,
  PIE_PLACE_POINTS,
  PIE_PLAYABLE,
  PIE_SLICE_POINTS,
  type PieCardId,
  type PiePrivate,
  type PiePublic,
  type PieSlice,
} from "@vechirka/shared";
import { PIE_RECIPES, PIE_TIMING, PieGame } from "../src/games/pie/PieGame.ts";
import { BotDriver } from "../src/bots/driver.ts";
import { fakeContext } from "./fakeContext.ts";

interface Guts {
  pie: PieSlice[];
  hands: Map<string, PieCardId[]>;
}

function setup(n = 4, mode = "classic") {
  const t = fakeContext<PiePublic, PiePrivate>(["Оля", "Петро", "Іван", "Марта", "Леся", "Тарас", "Ніна", "Юрко"].slice(0, n));
  t.ctx.mode = mode;
  const game = new PieGame(t.ctx);
  game.start();
  const guts = game as unknown as Guts;
  const act = (id: string, a: object) => game.onAction(id, a);
  /** Їдок відкушує; чекаємо, поки шматок розкриється */
  const eat = () => {
    act(t.pub.current!, { type: "eat" });
    assert.equal(t.pub.phase, "eat");
    t.advance(PIE_TIMING.eat);
  };
  return Object.assign(t, { game, guts, act, eat });
}

/** Стіл з відомим пирогом і порожніми руками, крім заданих */
function rig(t: ReturnType<typeof setup>, pie: PieSlice[], hands: Record<number, PieCardId[]> = {}) {
  t.until("turn");
  t.guts.pie = [...pie];
  t.pub.order.forEach((id, i) => t.guts.hands.set(id, [...(hands[i] ?? [])]));
  t.game.onConnectionChange("ніхто"); // лише перемалювати стан
  return t.pub.order;
}

test("рецепт: петард вистачає рівно на вибування всіх, крім одного; у кожного вогнегасник", () => {
  for (const mode of ["classic", "hot", "quick"] as const)
    for (let n = 2; n <= 8; n++) {
      const t = setup(n, mode);
      t.until("deal");
      assert.equal(t.pub.crackers, PIE_RECIPES[mode].crackers(n));
      assert.ok(t.pub.crackers >= n - 1);
      assert.equal(t.pub.left, t.pub.total);
      for (const p of t.players) {
        const h = t.priv[p.id].hand;
        assert.equal(h.length, PIE_RECIPES[mode].hand + 1);
        assert.equal(h[0], "ext");
        assert.ok(h.every((c) => PIE_CARDS[c]));
      }
      t.game.dispose();
    }
});

test("таємниці: публічний стан не видає ні карт, ні шматка до розкриття", () => {
  const t = setup();
  const [a, b] = rig(t, ["cracker", "cherry", "peek"], { 0: ["ext"] });
  assert.equal(t.pub.crackers, 1);
  t.act(a, { type: "eat" });
  assert.equal(t.pub.bite!.what, null);
  assert.equal(t.pub.crackers, 1, "число петард не зменшується, поки шматок закритий");
  assert.ok(!("hand" in t.pub));
  assert.equal(t.pub.hands[a], 1);
  assert.deepEqual(t.priv[b].hand, []);
});

test("безпечні шматки: вишня й карта дають бали, хід переходить", () => {
  const t = setup();
  const [a, b, c] = rig(t, ["cherry", "steal", "cracker", "cracker", "cracker"]);
  t.eat();
  assert.equal(t.pub.phase, "slice");
  assert.equal(t.pub.bite!.what, "cherry");
  assert.equal(t.scores[a], PIE_CHERRY_POINTS);
  t.until("turn");
  assert.equal(t.pub.current, b);
  t.eat();
  assert.equal(t.pub.bite!.what, "card", "яка саме карта — знає лише телефон");
  assert.deepEqual(t.priv[b].hand, ["steal"]);
  assert.equal(t.priv[b].gotCard, "steal");
  assert.equal(t.priv[a].gotCard, null);
  assert.equal(t.scores[b], PIE_SLICE_POINTS);
  t.until("turn");
  assert.equal(t.pub.current, c);
});

test("петарда: вогнегасник рятує, її можна сховати назад, а без нього — вибування", () => {
  const t = setup();
  const [a, b] = rig(t, ["cracker", "peek", "peek", "peek", "peek"], { 0: ["ext"] });
  t.eat();
  assert.equal(t.pub.phase, "defuse");
  assert.deepEqual(t.priv[a].hand, []);
  assert.equal(t.priv[a].hideMax, 4);
  assert.equal(t.priv[b].hideMax, null);
  t.act(b, { type: "hide", pos: 0 });
  assert.equal(t.pub.phase, "defuse", "ховає лише той, хто загасив");
  t.act(a, { type: "hide", pos: 0 });
  assert.equal(t.scores[a], PIE_DEFUSE_POINTS);
  assert.equal(t.pub.phase, "turn");
  assert.equal(t.pub.current, b);
  assert.equal(t.guts.pie[0], "cracker");
  t.eat();
  assert.equal(t.pub.phase, "boom");
  assert.deepEqual(t.pub.out, [b]);
  assert.ok(t.priv[b].ghost);
});

test("Відмовка: скасовує карту, а друга Відмовка повертає її", () => {
  const t = setup();
  const [a, b, c] = rig(t, ["cracker", "peek", "peek", "peek"], { 0: ["pass", "pass", "nope"], 1: ["nope", "nope"], 2: [] });
  t.act(a, { type: "play", card: "pass" });
  assert.equal(t.pub.phase, "react");
  assert.equal(t.priv[a].canNope, false, "власну карту не скасувати");
  assert.equal(t.priv[b].canNope, true);
  t.act(c, { type: "nope" });
  assert.equal(t.pub.play!.nopes.length, 0, "без карти — не можна");
  t.act(b, { type: "nope" });
  t.advance(PIE_TIMING.react);
  assert.equal(t.pub.phase, "act");
  t.until("turn");
  assert.equal(t.pub.current, a, "передати не вийшло");
  t.act(a, { type: "play", card: "pass" });
  t.act(b, { type: "nope" });
  t.act(a, { type: "nope" });
  t.advance(PIE_TIMING.react + PIE_TIMING.act);
  assert.equal(t.pub.phase, "turn");
  assert.equal(t.pub.current, b);
  assert.equal(t.pub.eatsLeft, 2);
});

test("тарілка накопичується, підглянуте зсувається, ложка їсть з кінця", () => {
  const t = setup();
  const [a, b, c] = rig(t, ["cherry", "steal", "cracker", "spoon", "pepper"], { 0: ["pass"], 1: ["pass"], 2: ["peek", "spoon"] });
  const go = (id: string, card: PieCardId) => {
    t.act(id, { type: "play", card });
    t.advance(PIE_TIMING.react + PIE_TIMING.act);
  };
  go(a, "pass");
  go(b, "pass");
  assert.equal(t.pub.current, c);
  assert.equal(t.pub.eatsLeft, 3);
  go(c, "peek");
  assert.deepEqual(t.priv[c].known, ["cherry", "steal", "cracker"]);
  assert.deepEqual(t.priv[a].known, []);
  t.eat();
  assert.deepEqual(t.priv[c].known, ["steal", "cracker"]);
  t.until("turn");
  assert.equal(t.pub.current, c, "ще два шматки");
  go(c, "spoon");
  assert.equal(t.pub.phase, "eat");
  assert.equal(t.pub.bite!.spoon, true);
  t.advance(PIE_TIMING.eat);
  assert.deepEqual(t.priv[c].hand, ["pepper"]);
  assert.deepEqual(t.guts.pie, ["steal", "cracker", "spoon"]);
});

test("поцупити, перчинка й перемішування", () => {
  const t = setup();
  const [a, b, c] = rig(t, ["cherry", "cherry", "cherry", "cracker", "cracker", "cracker"], { 0: ["steal", "pepper", "peek", "shuffle"], 1: ["ext", "pass"] });
  const go = (id: string, card: PieCardId, target?: string) => {
    t.act(id, { type: "play", card, target });
    t.advance(PIE_TIMING.react + PIE_TIMING.act);
  };
  t.act(a, { type: "play", card: "steal", target: c });
  assert.equal(t.pub.phase, "turn", "у порожніх кишенях красти нічого");
  t.act(a, { type: "play", card: "steal", target: a });
  assert.equal(t.pub.phase, "turn");
  t.act(b, { type: "play", card: "pass" });
  assert.equal(t.pub.phase, "turn", "не свій хід");
  go(a, "steal", b);
  assert.equal(t.priv[a].hand.length, 4);
  assert.equal(t.priv[b].hand.length, 1);
  go(a, "peek");
  assert.equal(t.priv[a].known.length, 3);
  go(a, "shuffle");
  assert.equal(t.priv[a].known.length, 0);
  go(a, "pepper");
  assert.equal(t.pub.pepper, b);
  t.guts.pie = ["cherry", "cherry", "cherry", "cracker", "cracker", "cracker"];
  t.guts.hands.set(b, ["pass"]);
  t.eat();
  t.until("turn");
  assert.equal(t.pub.current, b);
  assert.deepEqual(t.priv[b].playable, [], "рот горить");
  t.eat();
  t.until("turn");
  assert.equal(t.pub.current, c);
  assert.equal(t.pub.pepper, null);
});

test("привиди: ставки й «Бу!» раз на пиріг", () => {
  const t = setup();
  const [a, b] = rig(t, ["cracker", "cracker", "cherry", "cherry", "cracker"]);
  t.act(a, { type: "bet", bet: "boom" });
  assert.deepEqual(t.pub.bets, [], "живі не ставлять");
  t.eat();
  t.until("turn");
  t.act(a, { type: "bet", bet: "boom" });
  t.act(a, { type: "boo" });
  assert.equal(t.pub.timer!.duration, PIE_TIMING.boo);
  assert.equal(t.priv[a].canBoo, false);
  t.advance(PIE_TIMING.boo + PIE_TIMING.eat);
  assert.equal(t.pub.phase, "boom");
  assert.deepEqual(t.pub.out, [a, b]);
  assert.deepEqual(t.pub.betWinners, [a]);
  assert.equal(t.scores[a], PIE_BET_BOOM);
});

test("кінець раунду: бали за місця, другий пиріг починає той, хто вибув першим", () => {
  const t = setup(3);
  const [a, b, c] = rig(t, ["cracker", "cracker", "cherry"]);
  t.eat();
  t.until("turn");
  t.eat();
  t.until("roundEnd");
  assert.equal(t.pub.winner, c);
  assert.equal(t.scores[c], PIE_PLACE_POINTS[0]);
  assert.equal(t.scores[b], PIE_PLACE_POINTS[1]);
  assert.equal(t.scores[a], PIE_PLACE_POINTS[2]);
  t.until("turn");
  assert.equal(t.pub.round, 2);
  assert.equal(t.pub.current, a);
  assert.deepEqual(t.pub.out, []);
});

test("гравець пішов: відсутній їсть швидко, а хто вийшов з кімнати — звільняє місце", () => {
  const t = setup(3);
  const [a, b] = rig(t, ["cherry", "cherry", "cherry", "cracker", "cracker"]);
  t.players.find((p) => p.id === a)!.connected = false;
  t.game.onConnectionChange(a);
  assert.equal(t.pub.timer!.duration, PIE_TIMING.turnAway);
  t.players.splice(t.players.findIndex((p) => p.id === a), 1);
  t.advance(PIE_TIMING.turnAway + PIE_TIMING.eat + PIE_TIMING.slice);
  assert.equal(t.pub.current, b);
  assert.deepEqual(t.pub.out, [a]);
});

test("баланс: боти грають сотні пирогів — без зависань і за розумний час", () => {
  for (const mode of ["classic", "hot", "quick"])
    for (const n of [2, 4, 6, 8]) {
      let minutes = 0;
      let defuses = 0;
      const played: Record<string, number> = {};
      const RUNS = 12;
      for (let run = 0; run < RUNS; run++) {
        const t = fakeContext<PiePublic, PiePrivate>(Array.from({ length: n }, (_, i) => `Бот ${i}`));
        let x = 1000 + run * 77 + n;
        t.ctx.random = () => (x = (x * 16807) % 2147483647) / 2147483647;
        t.ctx.mode = mode;
        for (const p of t.players) p.bot = true;
        const game = new PieGame(t.ctx);
        const d = new BotDriver("pie", {
          players: () => t.players.map((p) => ({ id: p.id, name: p.name, bot: true })),
          pub: () => JSON.stringify(t.pub),
          priv: (id) => JSON.stringify(t.priv[id]),
          act: (id, a) => {
            const act = a as { type: string; card?: string };
            const key = act.card ?? act.type;
            played[key] = (played[key] ?? 0) + 1;
            if (act.type === "hide") defuses++;
            game.onAction(id, a);
          },
          now: () => t.ctx.now(),
          random: t.ctx.random,
          adult: false,
        });
        game.start();
        const t0 = t.ctx.now();
        for (let i = 0; i < 36_000 && t.pub.phase !== "final"; i++) {
          t.advance(100);
          d.tick();
        }
        assert.equal(t.pub.phase, "final", `${mode}/${n}`);
        minutes += (t.ctx.now() - t0) / 60_000;
      }
      if (process.env.PIE_SIM) console.log(mode, n, (minutes / RUNS).toFixed(1), "хв, вогнегасників:", (defuses / RUNS).toFixed(1), JSON.stringify(played));
      assert.ok(minutes / RUNS < 14, `${mode}/${n}: ${minutes / RUNS} хв`);
    }
  assert.equal(PIE_PLAYABLE.length, 6);
});
