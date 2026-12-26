import { test } from "node:test";
import assert from "node:assert/strict";
import { JAR, JARS, jarFits, jarName, jarPoints, jarSame, jarStacks, type JarKind, type JarPrivate, type JarPublic, type JarTaste } from "@vechirka/shared";
import { JAR_TIMING, JarsGame } from "../src/games/jars/JarsGame.ts";
import { fakeContext } from "./fakeContext.ts";

/** Номер банки за смаком і етикеткою; k — котра з однакових */
const jar = (taste: number | null, n: number | JarKind, k = 0) => JARS.map((j, i) => ({ j, i })).filter(({ j }) => j.taste === taste && j.n === n)[k].i;

function start(n: number, { mode = "main", bots = false, seed = 0 } = {}) {
  const f = fakeContext<JarPublic, JarPrivate>(Array.from({ length: n }, (_, i) => `Г${i}`));
  f.ctx.mode = mode;
  if (bots) f.players.forEach((p) => (p.bot = true));
  for (let i = 0; i < seed; i++) f.ctx.random();
  const g = new JarsGame(f.ctx);
  g.start();
  return { f, g, raw: g as unknown as Record<string, any> };
}
/** Партія посеред раунду із заданими полицями; ходить перший */
function table(hands: number[][], top: number, { mode = "main", taste = JARS[top].taste as JarTaste } = {}) {
  const s = start(hands.length, { mode });
  s.f.until("play");
  s.g.seats.forEach((p, i) => Object.assign(p, { hand: hands[i], last: false }));
  const used = new Set([...hands.flat(), top]);
  Object.assign(s.raw, { at: 0, dir: 1, pile: [top], taste, owed: 0, calm: 0, moves: 0, stock: JARS.map((_, i) => i).filter((i) => !used.has(i)) });
  s.raw.toMove();
  const id = (i: number) => s.g.seats[i].id;
  const act = (i: number, a: unknown, ms = JAR_TIMING.big + 20) => {
    s.g.onAction(id(i), a);
    s.f.advance(ms);
  };
  const hand = (i: number) => s.g.seats[i].hand;
  return { ...s, id, act, hand };
}
const filler = (t: number) => [jar(t, 1), jar(t, 2), jar(t, 3), jar(t, 4)];

test("комора: 110 банок, по дві кожного числа й дії", () => {
  assert.equal(JARS.length, 110);
  for (let t = 0; t < 4; t++) assert.equal(JARS.filter((j) => j.taste === t).length, 25);
  assert.equal(JARS.filter((j) => j.taste === null).length, 10);
  assert.equal(jarName(jar(0, 7)), "7, вишня");
});

test("що пасує: смак, етикетка або банка без смаку", () => {
  const top = jar(0, 5);
  assert.ok(jarFits(jar(0, 9), top, 0));
  assert.ok(jarFits(jar(2, 5), top, 0));
  assert.ok(!jarFits(jar(2, 6), top, 0));
  assert.ok(jarFits(jar(null, "mix"), top, 0));
  assert.ok(jarFits(jar(3, "skip"), jar(1, "skip"), 1));
  // Після асорті рахується замовлений смак
  assert.ok(jarFits(jar(3, 1), jar(null, "mix"), 3));
  assert.ok(!jarFits(jar(0, 1), jar(null, "mix"), 3));
  assert.ok(jarSame(jar(0, 5), jar(0, 5, 1)));
  assert.ok(jarStacks(jar(1, "two"), jar(0, "two")) && jarStacks(jar(null, "gran"), jar(0, "two")));
  assert.ok(!jarStacks(jar(1, "two"), jar(null, "gran")));
});

test("бали: рівними сходинками, порівну банок — порівну балів", () => {
  assert.deepEqual(jarPoints([0, 3, 5, 9], 1), [150, 100, 50, 0]);
  assert.deepEqual(jarPoints([0, 9], 2), [300, 0]);
  assert.deepEqual(jarPoints([4, 0, 4], 1), [80, 150, 80]);
});

test("роздача: порівну, на столі число", () => {
  for (let n = 2; n <= 8; n++) {
    const { f } = start(n, { seed: n });
    f.until("deal");
    assert.ok(f.pub.seats.every((s) => s.hand === JAR.hand(n)));
    assert.equal(typeof JARS[f.pub.top!].n, "number");
    assert.equal(f.pub.stock, 110 - n * JAR.hand(n) - 1);
  }
});

test("хід: чужу банку не приймає, далі ходить сусід", () => {
  const { f, act, id, hand } = table([[jar(0, 9), ...filler(2).slice(1)], filler(1), filler(3)], jar(0, 8));
  act(1, { t: "play", jar: jar(1, 1) });
  act(0, { t: "play", jar: jar(2, 2) });
  assert.equal(f.pub.turn, id(0));
  act(0, { t: "play", jar: jar(0, 9) });
  assert.equal(f.pub.top, jar(0, 9));
  assert.equal(f.pub.turn, id(1));
  assert.equal(hand(0).length, 3);
});

test("кришка: сусід пропускає; перекрут: хід назад, а вдвох — ще раз той самий", () => {
  const a = table([[jar(0, "skip"), ...filler(2)], filler(1), filler(3)], jar(0, 8));
  a.act(0, { t: "play", jar: jar(0, "skip") });
  assert.equal(a.f.pub.turn, a.id(2));
  const b = table([[jar(0, "turn"), ...filler(2)], filler(1), filler(3)], jar(0, 8));
  b.act(0, { t: "play", jar: jar(0, "turn") });
  assert.equal(b.f.pub.turn, b.id(2));
  assert.equal(b.f.pub.dir, -1);
  for (const k of ["turn", "skip"] as const) {
    const c = table([[jar(0, k), ...filler(2)], filler(1)], jar(0, 8));
    c.act(0, { t: "play", jar: jar(0, k) });
    assert.equal(c.f.pub.turn, c.id(0), k);
  }
});

test("добавка: перекидається далі й росте, у «Тихій» — ні", () => {
  const hands = () => [[jar(0, "two"), ...filler(2)], [jar(1, "two"), ...filler(1)], filler(3)];
  const a = table(hands(), jar(0, 8));
  a.act(0, { t: "play", jar: jar(0, "two") });
  assert.equal(a.f.pub.owed, 2);
  assert.equal(a.f.priv[a.id(1)].step, "answer");
  assert.deepEqual(a.f.priv[a.id(1)].can, [jar(1, "two")]);
  a.act(1, { t: "play", jar: jar(1, "two") });
  assert.equal(a.f.pub.owed, 4);
  a.act(2, { t: "take" });
  assert.equal(a.hand(2).length, 8);
  assert.equal(a.f.pub.turn, a.id(0));
  const b = table(hands(), jar(0, 8), { mode: "calm" });
  b.act(0, { t: "play", jar: jar(0, "two") });
  assert.deepEqual(b.f.priv[b.id(1)].can, []);
  b.act(1, { t: "take" });
  assert.equal(b.hand(1).length, 7);
});

test("бабуся +4: смак обирає хто кладе; без смаку хід не приймається", () => {
  const { f, act, id, hand } = table([[jar(null, "gran"), ...filler(2)], filler(1), filler(3)], jar(0, 8));
  act(0, { t: "play", jar: jar(null, "gran") });
  assert.equal(f.pub.top, jar(0, 8));
  act(0, { t: "play", jar: jar(null, "gran"), taste: 3 });
  assert.equal(f.pub.taste, 3);
  act(1, { t: "take" });
  assert.equal(hand(1).length, 8);
  assert.equal(f.pub.turn, id(2));
  assert.equal(f.priv[id(2)].can.length, 4);
});

test("частування: решта бере по одній; протяг: полиці їдуть за напрямком", () => {
  const a = table([[jar(0, "treat"), ...filler(2)], filler(1), filler(3)], jar(0, 8));
  a.act(0, { t: "play", jar: jar(0, "treat") });
  assert.deepEqual([0, 1, 2].map((i) => a.hand(i).length), [4, 5, 5]);
  const b = table([[jar(null, "draft"), jar(0, 1)], filler(1), filler(3).slice(1)], jar(0, 8));
  b.act(0, { t: "play", jar: jar(null, "draft"), taste: 1 });
  assert.deepEqual([0, 1, 2].map((i) => b.hand(i).length), [3, 1, 4]);
  assert.deepEqual(b.hand(1), [jar(0, 1)]);
  assert.ok(b.f.pub.seats[1].last, "за чужу останню банку не карають");
});

test("узята банка: пасує — можна поставити одразу або лишити", () => {
  for (const keep of [true, false]) {
    const { f, act, id, raw, hand } = table([filler(2), filler(1), filler(3)], jar(0, 8));
    raw.stock.push(jar(0, 9));
    act(0, { t: "take" });
    assert.equal(f.priv[id(0)].step, "drawn");
    act(0, keep ? { t: "keep" } : { t: "play", jar: jar(0, 9) });
    assert.equal(hand(0).length, keep ? 5 : 4);
    assert.equal(f.pub.turn, id(1));
  }
  const x = table([filler(2), filler(1), filler(3)], jar(0, 8));
  x.raw.stock.push(jar(3, 9));
  x.act(0, { t: "take" });
  assert.equal(x.f.pub.turn, x.id(1), "не пасує — хід далі");
});

test("«Остання!»: хто встиг, тому нічого; спіймали — дві банки; ловити можна не одразу", () => {
  const hands = () => [[jar(0, 9), jar(2, 2)], filler(1), filler(3)];
  const a = table(hands(), jar(0, 8));
  a.act(0, { t: "play", jar: jar(0, 9) }, JAR_TIMING.fly + 20);
  assert.equal(a.f.pub.phase, "shout");
  a.act(1, { t: "catch" }, 10);
  assert.equal(a.f.pub.phase, "shout", "ще зарано");
  a.act(0, { t: "shout" }, JAR_TIMING.fly + 20);
  assert.equal(a.hand(0).length, 1);
  assert.ok(a.f.pub.seats[0].last);
  assert.equal(a.f.pub.turn, a.id(1));
  const b = table(hands(), jar(0, 8));
  b.act(0, { t: "play", jar: jar(0, 9) }, JAR_TIMING.fly + JAR_TIMING.lag + 40);
  assert.equal(b.f.priv[b.id(2)].step, "catch");
  b.act(2, { t: "catch" });
  assert.equal(b.hand(0).length, 1 + JAR.fine);
  assert.equal(b.f.pub.event!.kind, "caught");
  const c = table(hands(), jar(0, 8));
  c.act(0, { t: "play", jar: jar(0, 9) }, JAR_TIMING.fly + JAR_TIMING.shout + 40);
  assert.equal(c.hand(0).length, 1, "ніхто не помітив — пронесло");
});

test("остання банка на столі: раунд скінчено, бали роздано, другий удвічі дорожчий", () => {
  const { f, act, id } = table([[jar(0, "two")], filler(1), filler(3).slice(2)], jar(0, 8));
  act(0, { t: "play", jar: jar(0, "two") });
  assert.equal(f.pub.phase, "round");
  assert.deepEqual(f.pub.board.map((b) => b.points), [150, 80, 0]);
  assert.equal(f.scores[id(0)], 150);
  f.until("deal");
  assert.equal(f.pub.round, 2);
  assert.equal(f.pub.turn, id(1), "починає найповніша полиця");
});

test("влізти без черги: лише в «Бабуся лютує» й лише з такою самою банкою", () => {
  for (const mode of ["wild", "main"]) {
    const { f, act, id } = table([filler(2), filler(1), [jar(0, 8, 1), jar(0, 9), ...filler(3)]], jar(0, 8), { mode });
    assert.deepEqual(f.priv[id(2)].jump, mode === "wild" ? [jar(0, 8, 1)] : []);
    act(2, { t: "play", jar: jar(0, 9) });
    assert.equal(f.pub.top, jar(0, 8));
    act(2, { t: "play", jar: jar(0, 8, 1) });
    assert.equal(f.pub.turn, id(0));
    assert.equal(f.pub.event?.jump ?? false, mode === "wild");
  }
});

test("комора порожня: банки зі столу вертаються, верхня лишається", () => {
  const { g, raw, act, hand } = table([filler(2), filler(1)], jar(0, 8));
  raw.pile = [jar(3, 5), jar(3, 6), jar(0, 8)];
  raw.stock = [];
  act(0, { t: "take" });
  assert.equal(hand(0).length, 5);
  assert.equal(raw.pile.at(-1), jar(0, 8));
  assert.ok(g.seats.length);
});

test("хто відключився, того довго не чекаємо", () => {
  const { f, g, id } = table([[jar(0, 9), ...filler(2)], filler(1), filler(3)], jar(0, 8));
  f.players.find((p) => p.id === id(0))!.connected = false;
  g.onConnectionChange(id(0));
  f.advance(JAR_TIMING.away + JAR_TIMING.fly + JAR_TIMING.drawn + 100);
  assert.notEqual(f.pub.turn, id(0));
});

test("бабусині примхи: жодної порожньої полиці, банок завжди 110", () => {
  const moods = new Set<string>();
  for (const mode of ["main", "wild"])
    for (let seed = 1; seed < 25; seed++) {
      const { f, g, raw } = start(4, { mode, bots: true, seed });
      for (let i = 0; i < 6000 && f.pub.phase !== "final"; i++) {
        f.advance(400);
        if (f.pub.phase === "gran") {
          moods.add(f.pub.gran!.mood);
          assert.ok(f.pub.seats.every((s) => s.hand > 0));
        }
        if (f.pub.round) {
          const all = [...raw.stock, ...raw.pile, ...g.seats.flatMap((s) => s.hand)];
          assert.equal(all.length, 110);
          assert.equal(new Set(all).size, 110);
        }
      }
      assert.equal(f.pub.phase, "final");
    }
  assert.deepEqual([...moods].sort(), ["eat", "gift", "hurry", "season", "share"]);
});

test("самі боти: партія завжди скінчиться, і не вічністю", () => {
  for (const mode of ["main", "calm", "wild"])
    for (let n = 2; n <= 8; n++) {
      let ms = 0;
      const wins = Array(n).fill(0);
      let clean = 0;
      const N = 25;
      for (let seed = 1; seed <= N; seed++) {
        const { f, g } = start(n, { mode, bots: true, seed: seed * 7 });
        const t0 = f.ctx.now();
        for (let i = 0; i < 6000 && f.pub.phase !== "final"; i++) f.advance(500);
        assert.equal(f.pub.phase, "final");
        assert.ok(f.pub.awards.length);
        ms += f.ctx.now() - t0;
        g.seats.forEach((s, i) => ((wins[i] += s.stats.wins), (clean += s.stats.wins)));
      }
      const min = ms / N / 60000;
      if (process.env.STATS) console.log(mode, n, `${min.toFixed(1)} хв`, wins.join(" "), `чистих раундів ${clean} з ${N * 2}`);
      assert.ok(clean >= N * 1.6, `${mode}, ${n}: надто часто впираємось у межу`);
      assert.ok(min < 14, `${mode}, ${n}: ${min.toFixed(1)} хв`);
    }
});
