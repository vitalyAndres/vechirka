import { test } from "node:test";
import assert from "node:assert/strict";
import {
  ALB_CONTACT_MS,
  CUS,
  CUS_DOG_TREAT,
  CUS_ITEM,
  CUS_ITEMS,
  CUS_TAGS,
  cusBanned,
  cusSearches,
  cusValue,
  type CusPrivate,
  type CusPublic,
  type CusStamp,
  type CusTag,
} from "@vechirka/shared";
import { CUS_TIMING, CustomsGame } from "../src/games/customs/CustomsGame.ts";
import * as content from "../src/games/customs/content.ts";
import { fakeContext } from "./fakeContext.ts";

const NAMES = ["Оля", "Петро", "Іван", "Марта", "Леся", "Тарас", "Ніна", "Юрко"];
const bad = (i: string, laws: CusTag[]) => cusBanned(i, laws);
const worth = (ids: string[], laws: CusTag[]) => ids.reduce((a, i) => a + cusValue(i, laws), 0);

function setup(n = 4, mode = "full", adult = false) {
  const t = fakeContext<CusPublic, CusPrivate>(NAMES.slice(0, n));
  t.ctx.mode = mode;
  t.ctx.adult = adult;
  const game = new CustomsGame(t.ctx);
  game.start();
  const act = (id: string, a: object) => game.onAction(id, a);
  const law = () => {
    t.until("law");
    act(t.pub.officer!, { type: "law", id: t.priv[t.pub.officer!].lawChoice[0] });
    assert.equal(t.pub.phase, "pack");
  };
  /** Пакує всіх: hot — скільки забороненого кожному */
  const pack = (hot: number[], secret: Record<number, boolean> = {}) => {
    law();
    t.pub.line.forEach((id, i) => {
      const { hand } = t.priv[id];
      const h = hand.filter((x) => bad(x, t.pub.laws) && x !== CUS_DOG_TREAT);
      const c = hand.filter((x) => !bad(x, t.pub.laws) && x !== CUS_DOG_TREAT);
      const items = [...h.slice(0, hot[i] ?? 0), ...c].slice(0, 2);
      act(id, { type: "pack", items, secret: secret[i] ? h.find((x) => !items.includes(x)) : null, note: `Валіза ${i}`, done: true });
    });
  };
  const desk = (hot: number[], secret: Record<number, boolean> = {}) => {
    pack(hot, secret);
    t.until("desk");
  };
  const stamp = (id: string, s: CusStamp) => act(t.pub.officer!, { type: "stamp", target: id, stamp: s });
  return Object.assign(t, { game, act, law, pack, desk, stamp });
}

test("речі й закони: під кожен закон вистачає і забороненого, і чесного", () => {
  assert.equal(new Set(CUS_ITEMS.map((i) => i.id)).size, CUS_ITEMS.length);
  for (const t of CUS_TAGS) {
    const n = CUS_ITEMS.filter((i) => !i.adult && i.tags.includes(t)).length;
    assert.ok(n >= 7 && n <= 14, `${t}: ${n}`);
  }
});

test("тексти: влазять у декларацію, без повторів і без роду", () => {
  for (const [name, list] of Object.entries(content)) {
    assert.equal(new Set(list).size, list.length, name);
    for (const s of list) {
      assert.ok(s.length <= CUS.noteMax, `${name}: ${s}`);
      assert.doesNotMatch(s, /\(ла\)|\(а\)/);
    }
  }
});

test("роздача: сім різних речей, мінімум три заборонені й три чесні — за будь-якого закону й складу", () => {
  for (const n of [3, 5, 8])
    for (const adult of [false, true]) {
      const t = setup(n, "full", adult);
      for (let r = 0; r < n; r++) {
        t.law();
        assert.equal(t.pub.laws.length, t.pub.round > Math.ceil(n / 2) ? 2 : 1);
        assert.equal(new Set(t.pub.laws).size, t.pub.laws.length);
        for (const id of t.pub.line) {
          const { hand } = t.priv[id];
          assert.equal(new Set(hand).size, CUS.hand);
          const h = hand.filter((i) => bad(i, t.pub.laws)).length;
          assert.ok(h >= 3 && CUS.hand - h >= 3);
          if (!adult) assert.ok(hand.every((i) => !CUS_ITEM[i].adult));
        }
        t.until("roundEnd");
      }
      t.until("final");
      t.game.dispose();
    }
});

test("митником побуває кожен, а нічна зміна — лише три", () => {
  const seen = new Set<string>();
  const t = setup(5);
  for (let r = 0; r < 5; r++) {
    t.until("law");
    seen.add(t.pub.officer!);
    assert.ok(!t.pub.line.includes(t.pub.officer!));
    assert.equal(t.pub.line.length, 4);
    t.until("roundEnd");
  }
  t.until("final");
  assert.equal(seen.size, 5);
  const s = setup(6, "short");
  s.until("law");
  assert.equal(s.pub.rounds, 3);
});

test("таємниці: публічний стан не видає ні подвійного дна, ні міченого конверта", () => {
  const t = setup();
  t.desk([1, 1, 1], { 0: true });
  const [a] = t.pub.line;
  const secret = t.priv[a].secret!;
  assert.ok(secret);
  t.act(a, { type: "bribe", amount: 50, marked: true });
  assert.equal(t.priv[a].marked, true);
  assert.ok(!t.pub.cases[0].scan.includes(secret));
  assert.doesNotMatch(JSON.stringify(t.pub), /"marked":true|secret/);
  assert.equal(t.priv[t.pub.officer!].hand.length, 0);
});

test("пропустили: власник отримує повну ціну, заборонене — втричі дорожче", () => {
  const t = setup();
  t.desk([2, 0, 0]);
  const laws = t.pub.laws;
  const [a, b, c] = t.pub.line;
  const items = t.priv[a].items;
  for (const id of [a, b, c]) t.stamp(id, "pass");
  t.until("open");
  assert.equal(t.pub.reveal!.points[a], worth(items, laws));
  t.until("roundEnd");
  assert.equal(t.scores[a], worth(items, laws));
  assert.equal(t.scores[b], worth(t.priv[b].items, laws));
});

test("обшук: знайдене — митникові, чесне лишається; дарма — компенсація й наклепники платять", () => {
  const t = setup(6);
  t.desk([2, 0, 0, 0, 0]);
  const laws = t.pub.laws;
  const [a, b, c, d, e] = t.pub.line;
  t.act(c, { type: "snitch", target: a });
  t.act(d, { type: "snitch", target: b });
  t.act(d, { type: "snitch", target: a }); // другий донос не рахується
  assert.deepEqual(t.pub.cases[0].snitches, [c]);
  t.stamp(a, "search");
  t.stamp(b, "search");
  for (const id of [c, d, e]) t.stamp(id, "pass");
  t.until("open");
  const r = t.pub.reveal!;
  assert.ok(r.caught);
  assert.equal(r.points[a] ?? 0, 0);
  assert.equal(r.points[t.pub.officer!], 2 * CUS.found);
  assert.equal(r.points[c], CUS.snitch);
  t.until("roundEnd");
  const rb = t.pub.opened[1];
  assert.ok(!rb.caught);
  // На цей момент у наклепника ще нуль балів: у мінус не йдемо
  assert.equal(rb.points[d] ?? 0, 0);
  assert.equal(rb.points[b], worth(t.priv[b].items, laws) + CUS.sorry + CUS.slander);
  assert.equal(rb.points[t.pub.officer!], -CUS.blame);
  assert.equal(t.scores[t.pub.officer!], 2 * CUS.found - CUS.blame);
});

test("подвійне дно: не видно ні на рентгені, ні в обшуку; працює один раз за гру", () => {
  const t = setup();
  t.desk([0, 0, 0], { 0: true });
  const [a, b, c] = t.pub.line;
  const { items, secret } = t.priv[a];
  t.stamp(a, "search");
  t.stamp(b, "pass");
  t.stamp(c, "pass");
  t.until("open");
  const r = t.pub.reveal!;
  assert.equal(r.caught, false);
  assert.equal(r.secret, secret);
  assert.equal(r.points[a], worth([...items, secret!], t.pub.laws) + CUS.sorry);
  t.until("roundEnd");
  t.law();
  if (t.pub.line.includes(a)) {
    assert.equal(t.priv[a].hasBottom, false);
    const h = t.priv[a].hand;
    t.act(a, { type: "pack", items: [h[0]], secret: h[1], note: "", done: true });
    assert.equal(t.priv[a].secret, null);
  }
});

test("конверти: звичайний переходить митникові, мічений б'є по ньому; без конверта брати нічого", () => {
  const t = setup();
  t.desk([1, 1, 1]);
  const o = t.pub.officer!;
  const [a, b, c] = t.pub.line;
  t.act(a, { type: "bribe", amount: 100, marked: false });
  t.act(b, { type: "bribe", amount: 100, marked: true });
  t.act(c, { type: "bribe", amount: 77, marked: false });
  assert.equal(t.pub.cases[2].bribe, 0);
  t.stamp(c, "envelope");
  assert.equal(t.pub.cases[2].stamp, null);
  t.stamp(a, "envelope");
  t.act(a, { type: "bribe", amount: 0, marked: false });
  assert.equal(t.pub.cases[0].bribe, 100, "після штампа конверт не забрати");
  t.stamp(b, "envelope");
  t.stamp(c, "pass");
  t.until("open");
  assert.equal(t.pub.reveal!.points[a], worth(t.priv[a].items, t.pub.laws) - 100);
  assert.equal(t.pub.reveal!.points[o], 100);
  t.until("roundEnd");
  const r = t.pub.opened[1];
  assert.ok(r.marked);
  assert.equal(r.points[b], worth(t.priv[b].items, t.pub.laws) + CUS.marked);
  assert.equal(r.points[o], -100, "нижче нуля не падаємо");
  assert.equal(t.scores[o], 0);
  t.until("law");
  assert.equal(t.priv[b].hasMarker, false);
  assert.equal(t.priv[a].hasMarker, true);
});

test("обшуків обмаль, фокусів теж; пес любить ковбасу", () => {
  const t = setup();
  t.desk([1, 0, 0]);
  const o = t.pub.officer!;
  const [a, b, c] = t.pub.line;
  assert.equal(t.pub.searchesLeft, cusSearches(3));
  const guts = t.game as unknown as { bags: Map<string, { items: string[] }> };
  guts.bags.get(a)!.items.push(CUS_DOG_TREAT);
  t.act(o, { type: "tool", tool: "dog", target: a });
  assert.equal(t.pub.cases[0].dog, "yawn");
  assert.deepEqual(t.pub.toolsLeft, []);
  t.act(o, { type: "tool", tool: "lens", target: b });
  assert.equal(t.pub.cases[1].clear, false);
  t.act(b, { type: "snitch", target: a });
  assert.deepEqual(t.pub.cases[0].snitches, [], "після пса доносів не беруть");
  t.stamp(a, "search");
  t.stamp(b, "search");
  t.stamp(c, "search");
  assert.equal(t.pub.cases[2].stamp, null);
  assert.equal(t.pub.searchesLeft, 0);
  const big = setup(6);
  big.desk([1, 1, 1, 1, 1]);
  big.act(big.pub.officer!, { type: "tool", tool: "dog", target: big.pub.line[0] });
  assert.equal(big.pub.cases[0].dog, "bark");
  assert.deepEqual(big.pub.toolsLeft, ["lens"]);
});

test("допит: запитання — одне на валізу, відповідь — одна з трьох", () => {
  const t = setup();
  t.desk([0, 0, 0]);
  const o = t.pub.officer!;
  const [a] = t.pub.line;
  const q = t.priv[o].questions[1];
  t.act(o, { type: "ask", target: a, index: 1 });
  t.act(o, { type: "ask", target: a, index: 0 });
  assert.equal(t.pub.cases[0].ask, q);
  assert.notEqual(t.priv[o].questions[1], q);
  assert.equal(t.priv[a].replies.length, 3);
  const r = t.priv[a].replies[2];
  t.act(a, { type: "reply", index: 2 });
  assert.equal(t.pub.cases[0].reply, r);
});

test("чернетка рятує валізу, коли скінчився час; хто нічого не зробив — везе чесне", () => {
  const t = setup();
  t.law();
  const [a, b] = t.pub.line;
  const hot = t.priv[a].hand.filter((i) => bad(i, t.pub.laws)).slice(0, 2);
  t.act(a, { type: "pack", items: hot, secret: null, note: "Чернетка", done: false });
  assert.deepEqual(t.pub.packed, []);
  t.advance(CUS_TIMING.pack);
  assert.equal(t.pub.phase, "tour");
  assert.equal(t.pub.cases[0].note, "Чернетка");
  assert.deepEqual([...t.pub.cases[0].scan].sort(), [...hot].sort());
  assert.ok(t.priv[b].items.length > 0 && t.priv[b].items.every((i) => !bad(i, t.pub.laws)));
  assert.ok(t.pub.cases[1].note);
});

test("митник зник або нічого не штампує — усі проходять, гра йде далі", () => {
  const t = setup(3);
  t.desk([1, 1]);
  t.players.find((p) => p.id === t.pub.officer)!.connected = false;
  t.game.onConnectionChange();
  t.until("open");
  assert.ok(t.pub.cases.every((c) => c.stamp === "pass"));
  t.until("final");
});

test("Западліст цупить конверт — і можна дати ще раз", () => {
  const t = setup();
  t.desk([1, 1, 1]);
  assert.equal(t.game.albatross(), null);
  const [a] = t.pub.line;
  t.act(a, { type: "bribe", amount: 50, marked: true });
  const plan = t.game.albatross()!;
  assert.equal(plan.el, `customs-env-${a}`);
  t.advance(ALB_CONTACT_MS);
  assert.equal(t.pub.cases[0].bribe, 0);
  t.act(a, { type: "bribe", amount: 50, marked: true });
  assert.equal(t.pub.cases[0].bribe, 50);
});
