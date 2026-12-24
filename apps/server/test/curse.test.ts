import { test } from "node:test";
import assert from "node:assert/strict";
import { CURSE_FX, CURSE_NPC, CURSE_POINTS, curseAdj, curseHexed, curseProblem, curseText, type CurseCard, type CurseFx, type CursePrivate, type CursePublic } from "@vechirka/shared";
import { CURSE_MODES, CurseGame } from "../src/games/curse/CurseGame.ts";
import { CURSE_CARDS, CURSE_MAGIC, CURSE_SPELLS, autoCurse } from "../src/games/curse/content.ts";
import { fakeContext } from "./fakeContext.ts";

const adj = (text: string): CurseCard => ({ id: text, kind: "adj", text, theme: null });
const noun = (text: string, g: "m" | "f" | "n"): CurseCard => ({ id: text, kind: "noun", text, g, theme: null });
const tail = (text: string): CurseCard => ({ id: text, kind: "tail", text, theme: null });
const wish = (text: string): CurseCard => ({ id: text, kind: "wish", text, theme: null });

function setup(n = 4, mode = "three") {
  const f = fakeContext<CursePublic, CursePrivate>(["Оля", "Петро", "Марта", "Ярема", "Квітка", "Зорян", "Іра", "Леся"].slice(0, n));
  f.ctx.mode = mode;
  const game = new CurseGame(f.ctx);
  game.start();
  const act = (id: string, a: object) => game.onAction(id, a);
  const write = () => {
    for (const p of f.players) {
      const v = f.priv[p.id];
      act(p.id, { t: "ready", ids: autoCurse(v.hand, f.ctx.random, v.weak).map((c) => c.id), manner: "news" });
    }
  };
  return { f, game, act, write };
}

test("граматика: рід, коми, побажання в кінці", () => {
  assert.equal(curseAdj("курячий", "n"), "куряче");
  assert.equal(curseAdj("позавчорашній", "f"), "позавчорашня");
  assert.equal(curseText([adj("цвілий"), noun("відро", "n"), tail("з балкона")]), "Ти, цвіле відро з балкона!");
  assert.equal(curseText([adj("цвілий"), noun("відро", "n"), adj("курячий"), noun("срака", "f")]), "Ти, цвіле відро, куряча срака!");
  assert.equal(curseText([noun("жаба", "f"), adj("облізлий")]), "Ти, жаба облізла!");
  assert.equal(curseText([wish("тобі свербіло"), noun("йолоп", "m"), wish("тебе гепнуло")]), "Ти, йолоп! Щоб тобі свербіло, і щоб тебе гепнуло!");
  assert.ok(curseProblem([adj("цвілий"), wish("тобі свербіло")]));
  assert.ok(curseProblem([wish("тобі свербіло")]));
  assert.equal(curseProblem([noun("йолоп", "m"), wish("тобі свербіло")]), null);
});

test("слова: без повторів і зайвих знаків, кожна тема має з чого бити", () => {
  for (const [kind, list] of [...Object.entries(CURSE_CARDS), ...Object.entries(CURSE_MAGIC)]) {
    assert.equal(new Set(list.map((c) => c.id)).size, list.length, kind);
    for (const c of list) {
      assert.match(c.text, /^[а-щьюяґєії'’«» ,-]+$/iu, c.text);
      assert.ok(c.text.length <= 60 && c.text === c.text.trim(), c.text);
      if (kind === "adj") assert.match(c.text, /(ий|ій)$/, c.text);
    }
    for (const t of ["food", "beast", "body", "home", "office"]) assert.ok(list.filter((c) => c.theme === t).length >= (list.length > 25 ? 2 : 1), `${kind}: ${t}`);
  }
});

test("роздача: у руці є чим ударити по слабкому, чужу картку не зіграти, перероздача одна", () => {
  const { f, act } = setup(4);
  f.until("write");
  assert.equal(f.pub.duels.length, 2);
  const v = f.priv.p0;
  assert.equal(v.hand.length, 13);
  assert.ok(v.hand.filter((c) => c.theme === v.weak).length >= 2);
  act("p0", { t: "ready", ids: [v.hand[0].id, "чуже"], manner: "news" });
  assert.ok(!f.priv.p0.ready);
  act("p0", { t: "redeal" });
  assert.ok(!f.priv.p0.redeal);
  const after = f.priv.p0.hand.map((c) => c.id);
  assert.ok(after.every((id) => !v.hand.some((c) => c.id === id)));
  act("p0", { t: "redeal" });
  assert.deepEqual(f.priv.p0.hand.map((c) => c.id), after);
  assert.ok(f.pub.duels.every((d) => d.a.text === null), "прокляття не видно, доки не прозвучало");
});

test("отруєне слово лягає в руку суперника, без нього не випускають", () => {
  const { f, act } = setup(4, "quick");
  f.until("poison");
  const { rival, poison } = f.priv.p0;
  for (const p of f.players) act(p.id, { t: "poison", id: f.priv[p.id].poison[0].id });
  f.until("write");
  const his = f.priv[rival!].hand;
  assert.equal(his.filter((c) => c.poison).length, 1);
  assert.equal(his[0].text, poison[0].text);
  const clean = his.filter((c) => !c.poison && (c.kind === "noun" || c.kind === "wish")).slice(0, 2);
  act(rival!, { t: "ready", ids: clean.map((c) => c.id), manner: "news" });
  assert.ok(!f.priv[rival!].ready);
  act(rival!, { t: "ready", ids: [his[0].id, ...clean.map((c) => c.id)], manner: "love" });
  assert.ok(f.priv[rival!].ready);
});

test("дуелянти не голосують, переможений лежить, нічию вирішують болючі місця", () => {
  const { f, act, write } = setup(4, "quick");
  f.until("write");
  write();
  f.until("fight");
  const d = f.pub.duels[0];
  assert.ok(d.a.text && d.b.text && !f.pub.duels[1].a.text);
  assert.ok(f.pub.lineAt[1] > f.pub.lineAt[0]);
  f.until("vote");
  assert.equal(f.pub.actors.length, 2);
  act(d.a.id, { t: "vote", on: d.a.id });
  assert.equal(f.priv[d.a.id].vote, null);
  for (const id of f.pub.actors) act(id, { t: "vote", on: d.b.id });
  f.until("fall");
  assert.deepEqual(f.pub.fall!.down, [d.a.id]);
  assert.equal(f.scores[d.b.id], CURSE_POINTS.win + 2 * CURSE_POINTS.vote + Math.min(3, d.b.hits) * CURSE_POINTS.weak);
  f.until("vote");
  const e = f.pub.duels[1];
  const [x, y] = f.pub.actors;
  act(x, { t: "vote", on: e.a.id });
  act(y, { t: "vote", on: e.b.id });
  f.until("fall");
  const want = e.a.hits > e.b.hits ? [e.b.id] : e.a.hits < e.b.hits ? [e.a.id] : [e.a.id, e.b.id];
  assert.deepEqual(f.pub.fall!.down, want);
  assert.equal(f.pub.fall!.byWeak, want.length === 1);
});

test("3–8 гравців до фіналу: усі б'ються щораунду, Тітка Зоя нікому не дістається двічі поспіль, пари нові", () => {
  for (const n of [3, 4, 5, 6, 7, 8]) {
    const { f, act, write } = setup(n);
    const zoya: string[] = [];
    const pairs: string[] = [];
    for (let r = 1; r <= CURSE_MODES.three.length; r++) {
      f.until("write");
      assert.equal(f.pub.round, r);
      assert.equal(f.pub.multiplier, r === 3 ? 2 : 1);
      const all = f.pub.duels.flatMap((d) => [d.a.id, d.b.id]);
      assert.deepEqual(all.filter((x) => x !== CURSE_NPC).sort(), f.players.map((p) => p.id).sort());
      for (const d of f.pub.duels) d.b.id === CURSE_NPC ? zoya.push(d.a.id) : pairs.push([d.a.id, d.b.id].sort().join());
      if (r !== 2) write();
      for (let k = 0; k < f.pub.duels.length; k++) {
        f.until("vote");
        assert.ok(f.pub.actors.length >= 1);
        for (const id of f.pub.actors) act(id, { t: "vote", on: f.pub.duels[k].a.id });
        f.until("fall");
      }
    }
    f.until("final");
    assert.equal(new Set(zoya).size, zoya.length, `Зоя, ${n}`);
    if (n >= 5) assert.ok(new Set(pairs).size >= pairs.length - 1, `пари, ${n}`);
    assert.ok(f.pub.awards.length > 0);
  }
});

test("заклинання: на кожен наслідок є вибір, слова не повторюються", () => {
  assert.equal(new Set(CURSE_SPELLS.map((c) => c.text)).size, CURSE_SPELLS.length);
  for (const fx of Object.keys(CURSE_FX)) assert.ok(CURSE_SPELLS.filter((c) => c.fx === fx).length >= 4, fx);
  for (const c of CURSE_SPELLS) assert.ok(/^[а-щьюяґєії' -]+$/iu.test(c.text) && c.text.length <= 24, c.text);
  const all = [...Object.values(CURSE_CARDS), ...Object.values(CURSE_MAGIC)].flat();
  assert.equal(new Set(all.map((c) => c.id)).size, all.length, "чарівні слова не дублюють звичайних");
});

test("наслідок змінює прокляття, а заклинання лишає цілим", () => {
  const cards: CurseCard[] = [{ id: "s", kind: "spell", text: "Абракадабра", theme: null, fx: "toad" }, adj("цвілий"), noun("відро", "n"), wish("тобі свербіло там, де не дістати")];
  assert.equal(curseText(cards), "Абракадабра! Ти, цвіле відро! Щоб тобі свербіло там, де не дістати!");
  assert.equal(curseText(cards, "toad"), "Абракадабра! Ти, цвіле, ква, відро! Щоб тобі, ква, свербіло там, де, ква, не дістати!");
  assert.equal(curseText(cards, "float"), curseText(cards));
  assert.match(curseText(cards, "ice"), /^Абракадабра! Ти, ц-ц-цвіле відро!/);
  assert.equal(curseHexed("Ти, йолоп! Щоб тебе гепнуло!", "fire"), "Ти, йолоп! Ай, пече! Щоб тебе гепнуло!");
  assert.ok(curseProblem(cards.slice(1), true));
  assert.ok(curseProblem([cards[0], ...cards], true));
  assert.equal(curseProblem(cards, true), null);
});

test("магічна дуель: без заклинання не випускають, програш тягнеться рівно одну ніч", () => {
  const { f, act, write } = setup(4, "magic");
  f.until("write");
  assert.ok(f.pub.magic);
  const v = f.priv.p0;
  assert.equal(v.hand.filter((c) => c.kind === "spell").length, 3);
  assert.equal(new Set(v.hand.filter((c) => c.fx).map((c) => c.fx)).size, 3);
  const magic = new Set(Object.values(CURSE_MAGIC).flat().map((c) => c.id));
  assert.ok(v.hand.filter((c) => magic.has(c.id)).length >= 4);
  act("p0", { t: "ready", ids: autoCurse(v.hand.filter((c) => c.kind !== "spell"), f.ctx.random).map((c) => c.id), manner: "news" });
  assert.ok(!f.priv.p0.ready);
  write();
  assert.ok(f.pub.duels.every((d) => !d.a.spell && !d.a.hex));
  const want = new Map<string, CurseFx>();
  for (let k = 0; k < 2; k++) {
    f.until("vote");
    const d = f.pub.duels[k];
    assert.ok(d.a.text!.startsWith(`${d.a.spell!.word}! `));
    for (const id of f.pub.actors) act(id, { t: "vote", on: d.a.id });
    want.set(d.b.id, d.a.spell!.fx);
    f.until("fall");
  }
  f.until("write");
  assert.equal(f.pub.round, 2);
  for (const p of f.players) assert.equal(f.priv[p.id].hex, want.get(p.id) ?? null);
  const hexed = f.pub.duels.flatMap((d) => [d.a, d.b]).filter((x) => x.hex);
  assert.equal(hexed.length, 2);
  f.advance(900_000);
  assert.equal(f.pub.phase, "final");
});
