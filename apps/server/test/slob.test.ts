import { test } from "node:test";
import assert from "node:assert/strict";
import { ALB_CONTACT_MS, SLOB, slobBeats, slobCard, slobDeck, slobFits, slobPoints, slobRank, slobSuit, type SlobPrivate, type SlobPublic } from "@vechirka/shared";
import { slobBotMove } from "../src/games/slob/bot.ts";
import { SLOB_TIMING, SlobGame } from "../src/games/slob/SlobGame.ts";
import { fakeContext } from "./fakeContext.ts";

function start(n: number, { mode = "d36", bots = false, seed = 0, adult = false } = {}) {
  const f = fakeContext<SlobPublic, SlobPrivate>(Array.from({ length: n }, (_, i) => `Г${i}`));
  f.ctx.mode = mode;
  f.ctx.adult = adult;
  if (bots) f.players.forEach((p) => (p.bot = true));
  for (let i = 0; i < seed; i++) f.ctx.random();
  const g = new SlobGame(f.ctx);
  g.start();
  return { f, g, raw: g as unknown as Record<string, any> };
}
/** Ставить партію одразу в другий етап із заданими руками */
function table(hands: number[][], trump: number | null, closed: number[][] = hands.map(() => [])) {
  const s = start(hands.length);
  s.f.until("draw");
  s.raw.stock = [];
  s.g.seats.forEach((p, i) => Object.assign(p, { stack: [], hand: hands[i], closed: closed[i] }));
  Object.assign(s.raw, { trump, at: 0, trumpCard: slobCard(trump ?? 0, 6) });
  s.raw.toMove();
  const id = (i: number) => s.g.seats[i].id;
  const act = (i: number, a: unknown) => {
    s.g.onAction(id(i), a);
    s.f.advance(SLOB_TIMING.sweep + 20);
  };
  return { ...s, id, act };
}
const S = (r: number) => slobCard(0, r);
const H = (r: number) => slobCard(1, r);
const D = (r: number) => slobCard(2, r);

test("колода: 36 від шістки, 52 від двійки, без повторів", () => {
  for (const [mode, n, low] of [
    ["d36", 36, 6],
    ["d52", 52, 2],
  ] as const) {
    const d = slobDeck(mode);
    assert.equal(new Set(d).size, n);
    assert.equal(Math.min(...d.map(slobRank)), low);
    assert.equal(Math.max(...d.map(slobRank)), 14);
  }
});

test("підкладати: рівно на один старша, масть байдужа; на туза йде наймолодша", () => {
  assert.ok(slobFits(H(8), S(7), "d36"));
  assert.ok(!slobFits(H(9), S(7), "d36"));
  assert.ok(!slobFits(H(7), S(8), "d36"));
  assert.ok(slobFits(H(6), S(14), "d36"));
  assert.ok(!slobFits(H(7), S(14), "d36"));
  assert.ok(!slobFits(H(14), S(6), "d36"));
  assert.ok(slobFits(H(2), S(14), "d52"));
  assert.ok(!slobFits(H(6), S(14), "d52"));
  assert.ok(!slobBeats(H(6), H(14), 2), "у розіграші шістка туза не б'є");
});

test("роздача: шістка лягає на туза, і стопка росте далі", () => {
  const t = stacks([[H(12)], [S(14)], [D(9)]], [D(8), S(7), D(6)]);
  t.act(0, { t: "pull" });
  assert.deepEqual(t.f.pub.offers, [{ card: D(6), to: [t.id(1)] }]);
  t.act(0, { t: "give", card: D(6), to: t.id(1) });
  assert.deepEqual(t.stack(1), [S(14), D(6)]);
  // Хід перейшов до власника стопки: сімку собі, а вісімка наступного лягає вже на неї
  t.act(1, { t: "pull" });
  t.f.advance(SLOB_TIMING.fly + SLOB_TIMING.gap + 20);
  assert.deepEqual(t.stack(1), [S(14), D(6), S(7)]);
  t.act(2, { t: "pull" });
  assert.deepEqual(t.f.pub.offers, [{ card: D(8), to: [t.id(1)] }]);
});

test("крити: старша тієї ж масті або козир, козир лише старшим козирем", () => {
  assert.ok(slobBeats(S(10), S(9), 1));
  assert.ok(!slobBeats(S(8), S(9), 1));
  assert.ok(!slobBeats(D(14), S(9), 1));
  assert.ok(slobBeats(H(6), D(14), 1));
  assert.ok(!slobBeats(H(6), H(7), 1));
  assert.ok(!slobBeats(S(14), D(6), null));
});

test("піку криє лише старша піка, козир її не бере", () => {
  for (const r of [6, 9, 14]) assert.ok(!slobBeats(H(14), S(r), 1));
  assert.ok(slobBeats(S(14), S(13), 1));
  assert.ok(!slobBeats(S(14), H(6), 1), "сама піка козирів теж не б'є");
  // На столі піка, у руці козирі й старша піка: телефон пропонує тільки піку, козир не проходить
  const { f, act, id } = table([[S(10), D(6), D(7)], [H(6), H(14), S(12), D(9)], [D(8), D(10)]], 1);
  act(0, { t: "play", card: S(10) });
  assert.deepEqual(f.priv[id(1)].can, [S(12)]);
  act(1, { t: "play", card: H(14) });
  assert.equal(f.pub.pile.length, 1);
  act(1, { t: "play", card: S(12) });
  assert.equal(f.pub.pile.at(-1)!.card, S(12));
});

test("роздача: по дві закриті й одній відкритій, решта в колоді; починає сусід здавача", () => {
  for (const mode of ["d36", "d52"])
    for (let n = 2; n <= 6; n++) {
      const { f } = start(n, { mode });
      const total = mode === "d36" ? 36 : 52;
      for (const s of f.pub.seats) {
        assert.deepEqual(s.closed, [null, null]);
        assert.equal(s.stack.length, 1);
      }
      assert.equal(f.pub.stock, total - n * 3);
      f.until("draw");
      assert.equal(f.pub.dealer, f.pub.seats[0].id);
      assert.equal(f.pub.turn, f.pub.seats[1 % n].id);
    }
});

test("закриті карти ніхто не бачить: ні ТВ, ні власник", () => {
  const { f, g } = start(3);
  f.until("draw");
  const secret = g.seats.flatMap((s) => s.closed);
  const seen = JSON.stringify([f.pub.seats.map((s) => s.stack), f.priv]);
  assert.ok(f.pub.seats.every((s) => s.closed.every((c) => c === null)));
  assert.ok(Object.values(f.priv).every((p) => !p.hand.some((c) => secret.includes(c))), seen);
});

/** Ставить перший етап: стопки, колода (остання в масиві — верхня), чий хід */
function stacks(piles: number[][], stock: number[], at = 0) {
  const s = start(piles.length);
  s.f.until("draw");
  s.g.seats.forEach((p, i) => Object.assign(p, { stack: [...piles[i]], closed: [slobCard(3, 2 + i), slobCard(3, 10 + i)] }));
  Object.assign(s.raw, { stock, at, skipped: [], trumpCard: null });
  s.raw.toPull();
  const id = (i: number) => s.g.seats[i].id;
  const act = (i: number, a: unknown) => {
    s.g.onAction(id(i), a);
    s.f.advance(SLOB_TIMING.gap + 20);
  };
  const stack = (i: number) => s.f.pub.seats[i].stack;
  return { ...s, id, act, stack };
}

test("роздача: кому віддати, вирішує гравець; одного місця замало, щоб карта пішла сама", () => {
  const t = stacks([[H(12)], [D(7)], [S(7)], [H(10)]], [D(6), S(9), H(8)]);
  t.g.onAction(t.id(1), { t: "pull" });
  assert.equal(t.f.pub.drawn, null, "чужим рукам колоди не торкнутись");
  t.act(0, { t: "pull" });
  assert.deepEqual(t.f.pub.offers, [{ card: H(8), to: [t.id(1), t.id(2)] }]);
  assert.equal(t.f.priv[t.id(0)].step, "put");
  t.act(0, { t: "give", card: H(8), to: t.id(3) });
  t.act(0, { t: "give", card: H(12), to: t.id(1) });
  assert.equal(t.f.pub.drawn, H(8), "куди не пасує, туди не йде");
  t.act(0, { t: "give", card: H(8), to: t.id(2) });
  assert.deepEqual(t.stack(2), [S(7), H(8)]);
  assert.equal(t.f.pub.turn, t.id(1));
  // Дев'ятка пасує лише одному — і все одно питаємо
  t.act(1, { t: "pull" });
  assert.deepEqual(t.f.pub.offers, [{ card: S(9), to: [t.id(2)] }]);
  t.f.advance(SLOB_TIMING.fly + 200);
  assert.equal(t.f.pub.drawn, S(9));
});

test("роздача на 52 карти: на туза йде двійка, а не шістка", () => {
  for (const [card, ok] of [[D(2), true], [D(6), false]] as const) {
    const { f, g, raw } = start(2, { mode: "d52" });
    f.until("draw");
    g.seats.forEach((p, i) => Object.assign(p, { stack: [[H(12)], [S(14)]][i] }));
    Object.assign(raw, { stock: [D(8), card], at: 0 });
    raw.toPull();
    g.onAction(g.seats[0].id, { t: "pull" });
    assert.deepEqual(f.pub.offers, ok ? [{ card, to: [g.seats[1].id] }] : []);
  }
});

test("роздача: «Залишити собі» кладе карту на свою стопку й кінчає хід", () => {
  const t = stacks([[H(12)], [D(7)], [S(9)]], [D(6), H(8)]);
  t.act(0, { t: "keep" });
  assert.equal(t.f.pub.turn, t.id(0), "лишати ще нема чого");
  t.act(0, { t: "pull" });
  t.act(0, { t: "keep" });
  assert.deepEqual(t.stack(0), [H(12), H(8)]);
  assert.equal(t.f.pub.turn, t.id(1));
});

test("роздача: не пасує нікому — карта лягає на свою стопку сама", () => {
  const t = stacks([[H(12)], [D(7)], [S(9)]], [D(6), H(14)]);
  t.act(0, { t: "pull" });
  assert.deepEqual(t.f.pub.offers, []);
  t.f.advance(SLOB_TIMING.fly + SLOB_TIMING.gap + 20);
  assert.deepEqual(t.stack(0), [H(12), H(14)]);
  assert.equal(t.f.pub.turn, t.id(1));
});

test("роздача: свою верхню карту теж можна віддати — до того, як тягнути, і після", () => {
  const t = stacks([[D(10), H(8)], [D(7)], [S(9)]], [D(6), S(9), H(14)]);
  // До: під вісімкою відкривається десятка, і вона теж комусь пасує
  assert.equal(t.f.priv[t.id(0)].step, "pull");
  assert.deepEqual(t.f.pub.offers, [{ card: H(8), to: [t.id(1)] }]);
  t.act(0, { t: "give", card: H(8), to: t.id(1) });
  assert.deepEqual(t.stack(1), [D(7), H(8)]);
  assert.equal(t.f.pub.turn, t.id(0));
  assert.deepEqual(t.f.pub.offers, [{ card: D(10), to: [t.id(2)] }]);
  t.act(0, { t: "pull" });
  // Після: туз нікому не пасує, а своя десятка — так
  assert.equal(t.f.pub.drawn, H(14));
  assert.deepEqual(t.f.pub.offers, [{ card: D(10), to: [t.id(2)] }]);
  t.act(0, { t: "give", card: D(10), to: t.id(2) });
  t.f.advance(SLOB_TIMING.fly + SLOB_TIMING.gap + 20);
  assert.deepEqual(t.stack(0), [H(14)]);
  assert.equal(t.f.pub.turn, t.id(1));
});

test("роздача: верхні віддаються ланцюжком, одна за одною, поки є кому", () => {
  for (const pullFirst of [false, true]) {
    const t = stacks([[H(13), D(10), S(9), H(8)], [D(7)], [S(12)]], [D(6), H(14)]);
    if (pullFirst) t.act(0, { t: "pull" });
    // 8 на 7, тоді 9 на ту вісімку, 10 на ту дев'ятку, а король — на даму
    for (const [card, to] of [[H(8), 1], [S(9), 1], [D(10), 1], [H(13), 2]]) {
      assert.equal(t.f.pub.turn, t.id(0));
      assert.ok(t.f.pub.offers.some((o) => o.card === card && o.to.includes(t.id(to))));
      t.act(0, { t: "give", card, to: t.id(to) });
    }
    assert.deepEqual(t.stack(1), [D(7), H(8), S(9), D(10)]);
    assert.deepEqual(t.stack(2), [S(12), H(13)]);
    if (!pullFirst) assert.equal(t.f.priv[t.id(0)].step, "pull", "карту з колоди ще тягнути");
  }
});

test("роздача: віддана витягнута карта відкриває місце для своєї, а відмовитись можна", () => {
  const t = stacks([[D(9)], [D(7)], [S(12)]], [D(6), H(8)]);
  t.act(0, { t: "pull" });
  t.act(0, { t: "give", card: H(8), to: t.id(1) });
  assert.deepEqual(t.f.pub.offers, [{ card: D(9), to: [t.id(1)] }]);
  assert.equal(t.f.pub.turn, t.id(0));
  t.act(0, { t: "keep" });
  assert.deepEqual(t.stack(0), [D(9)]);
  assert.equal(t.f.pub.turn, t.id(1));
});

test("роздача: хто роздав усю стопку, бере в розіграш дві закриті", () => {
  const t = stacks([[H(8)], [D(7)], [S(12)]], [D(9)]);
  t.act(0, { t: "give", card: H(8), to: t.id(1) });
  assert.deepEqual(t.stack(0), []);
  t.act(0, { t: "pull" });
  t.act(0, { t: "give", card: D(9), to: t.id(1) });
  assert.equal(t.f.pub.phase, "trump");
  assert.equal(t.g.seats[0].hand.length, 2);
  assert.deepEqual(t.f.pub.seats[0].closed, []);
  assert.equal(t.f.pub.seats[0].place, null);
});

test("козир — остання карта колоди, а коли це піка — попередня; заходить найменший козир", () => {
  let spades = 0;
  for (let seed = 0; seed < 60; seed++) {
    const { f, g, raw } = start(3, { seed, bots: true });
    f.until("draw");
    // Тягнуть з кінця масиву, тож остання карта колоди — перша
    const order = [...raw.stock] as number[];
    const at = order.findIndex((c) => slobSuit(c) !== 0);
    f.until("trump");
    assert.equal(f.pub.trumpCard, order[at]);
    assert.equal(f.pub.trump, slobSuit(order[at]));
    assert.notEqual(f.pub.trump, 0);
    assert.deepEqual([...f.pub.skipped].sort(), order.slice(0, at).sort());
    if (at) spades++;
    assert.ok(f.pub.seats.every((s) => !s.stack.length && s.hand > 0));
    const low = Math.min(...g.seats.flatMap((s) => s.hand.filter((c) => slobSuit(c) === f.pub.trump)));
    assert.ok(g.seats.find((s) => s.id === f.pub.turn)!.hand.includes(low));
  }
  assert.ok(spades > 5);
});

test("розіграш: крити лише тим, чим можна; забирають нижню, а верхню криє вже сусід", () => {
  const t = table([[D(6), D(9)], [D(7), S(8)], [S(6), S(7), D(8)], [H(7), S(9)]], 1);
  t.act(0, { t: "take" });
  assert.equal(t.f.pub.event, null, "забирати нема чого");
  t.act(0, { t: "play", card: D(6) });
  assert.deepEqual(t.f.priv[t.id(1)], { hand: [D(7), S(8)], can: [D(7)], step: "beat" });
  t.act(1, { t: "play", card: S(8) });
  assert.equal(t.f.pub.pile.length, 1);
  t.act(1, { t: "play", card: D(7) });
  t.act(2, { t: "take" });
  assert.ok(t.g.seats[2].hand.includes(D(6)));
  assert.equal(t.f.pub.event!.card, D(6));
  assert.deepEqual(t.f.pub.pile.map((x) => x.card), [D(7)]);
  assert.equal(t.f.pub.turn, t.id(3));
  t.act(3, { t: "play", card: H(7) });
  assert.equal(t.f.pub.turn, t.id(0));
});

test("стопку розібрали до дна — наступний заходить із чого хоче", () => {
  const t = table([[S(9), S(6)], [D(6), D(8)], [D(7), S(7)]], 1);
  t.act(0, { t: "play", card: S(9) });
  t.act(1, { t: "take" });
  assert.equal(t.f.pub.turn, t.id(2));
  assert.equal(t.f.priv[t.id(2)].step, "lead");
  assert.equal(t.f.priv[t.id(2)].can.length, 2);
});

test("бито: карт на столі стільки, скільки гравців; заходить той, хто побив останнім", () => {
  const t = table([[S(6), D(6)], [S(7), D(7)], [S(8), D(8)], [S(9), D(9)]], 1);
  assert.equal(t.f.pub.need, 4);
  t.act(0, { t: "play", card: S(6) });
  t.act(1, { t: "play", card: S(7) });
  t.act(2, { t: "play", card: S(8) });
  assert.equal(t.f.pub.pile.length, 3, "трьох на чотирьох замало");
  t.act(3, { t: "play", card: S(9) });
  assert.equal(t.f.pub.pile.length, 0);
  assert.equal(t.f.pub.discard, 4);
  assert.equal(t.f.pub.turn, t.id(3));
  // Удвох досить двох карт
  const two = table([[S(6), D(6)], [S(7), D(7)]], 1);
  two.act(0, { t: "play", card: S(6) });
  two.act(1, { t: "play", card: S(7) });
  assert.equal(two.f.pub.discard, 2);
  assert.equal(two.f.pub.turn, two.id(1));
});

test("бито: хто скинув усе, того вже не рахують", () => {
  const t = table([[S(6), D(6)], [S(7)], [S(8), D(8)]], 1);
  t.act(0, { t: "play", card: S(6) });
  t.act(1, { t: "play", card: S(7) });
  assert.equal(t.f.pub.seats[1].place, 1);
  assert.equal(t.f.pub.discard, 2);
  assert.equal(t.f.pub.need, 2);
  assert.equal(t.f.pub.turn, t.id(2), "той, хто побив, вільний, тож заходить наступний");
});

test("фінал: руки порожні — беруться дві закриті, потім — вільно; останній з картами програє", () => {
  const t = table([[S(6)], [S(7), D(7)], [D(9), D(10)]], null, [[H(6), H(7)], [], []]);
  t.act(0, { t: "play", card: S(6) });
  assert.equal(t.f.pub.event!.after, "closed");
  assert.deepEqual(t.g.seats[0].hand, [H(6), H(7)]);
  assert.deepEqual(t.f.pub.seats[0].closed, []);
  const u = table([[S(6)], [S(7)], [D(9), D(10)]], null);
  u.act(0, { t: "play", card: S(6) });
  assert.equal(u.f.pub.seats[0].place, 1);
  assert.equal(u.f.scores[u.id(0)], slobPoints(1, 3));
  u.act(1, { t: "play", card: S(7) });
  assert.equal(u.f.pub.phase, "loser");
  assert.equal(u.f.pub.loser, u.id(2));
  assert.ok(u.f.pub.leftover.length > 0, "видно, з чим лишився розгільдяй");
  assert.equal(u.f.scores[u.id(1)], slobPoints(2, 3));
  assert.equal(u.f.scores[u.id(2)] ?? 0, 0);
});

test("бали: рівні сходинки від першого до нуля", () => {
  assert.deepEqual([1, 2].map((p) => slobPoints(p, 2)), [300, 0]);
  assert.deepEqual([1, 2, 3, 4, 5, 6].map((p) => slobPoints(p, 6)), [300, 240, 180, 120, 60, 0]);
});

test("партія скінчиться, навіть якщо всі лише забирають: програє найповніша рука", () => {
  const { f, g } = start(4);
  const t0 = f.ctx.now();
  while (f.pub.phase !== "final") {
    f.advance(200);
    const me = f.pub.turn;
    if (f.pub.phase === "play" && me && f.priv[me].step) g.onAction(me, f.priv[me].step === "lead" ? { t: "play", card: f.priv[me].can[0] } : { t: "take" });
    assert.ok(f.ctx.now() - t0 < 60 * 60_000, "нескінченна партія");
  }
  assert.ok(f.pub.loser);
  assert.deepEqual(f.pub.seats.map((s) => s.place).sort(), [1, 2, 3, 4]);
});

test("усі карти на місці впродовж партії; рівно один програє; режими й склади", () => {
  for (const mode of ["d36", "d52"])
    for (const n of [2, 3, 5, 6]) {
      const { f, g, raw } = start(n, { mode, bots: true, seed: n });
      const total = mode === "d36" ? 36 : 52;
      while (f.pub.phase !== "final") {
        f.advance(500);
        const held = g.seats.reduce((a, s) => a + s.closed.length + s.stack.length + s.hand.length, 0);
        assert.equal(held + raw.stock.length + raw.pile.length + raw.discard + (raw.drawn === null ? 0 : 1), total);
      }
      assert.deepEqual(f.pub.seats.map((s) => s.place).sort(), Array.from({ length: n }, (_, i) => i + 1));
      assert.equal(f.pub.seats.find((s) => s.id === f.pub.loser)!.place, n);
    }
});

test("звання: у звичайній кімнаті «Розгільдяй», у режимі 18+ — «Розпиздяй»", () => {
  for (const adult of [false, true]) {
    const { f } = start(3, { bots: true, adult });
    f.until("final");
    assert.equal(f.pub.awards[0].title, adult ? "Розпиздяй" : "Розгільдяй");
    assert.equal(f.pub.awards[0].playerId, f.pub.loser);
  }
});

test("хто мовчить чи зник, той гру не зупиняє; сміття не ламає", () => {
  const { f, g } = start(3);
  f.until("draw");
  for (const junk of [null, 4, {}, { t: "give" }, { t: "keep" }, { t: "play", card: "x" }, { t: "take" }]) g.onAction(f.pub.turn!, junk);
  assert.equal(f.pub.drawn, null);
  const gone = f.players.find((p) => p.id === f.pub.turn)!;
  gone.connected = false;
  g.onConnectionChange(gone.id);
  assert.ok(f.pub.timer!.endsAt - f.ctx.now() <= SLOB_TIMING.away);
  for (let i = 0; i < 40 && f.pub.phase !== "final"; i++) f.advance(60_000);
  assert.equal(f.pub.phase, "final");
});

test("ставка вільних, альбатрос засвічує закриту карту", () => {
  const { f, g } = start(5, { bots: true });
  f.until("draw");
  f.advance(100);
  const plan = g.albatross()!;
  assert.match(plan.el!, /^slob-closed-/);
  f.advance(ALB_CONTACT_MS + 10);
  assert.equal(f.pub.seats.flatMap((s) => s.closed).filter((c) => c !== null).length, 1);
  assert.equal(g.wager(), null);
  while (f.pub.phase !== "loser") {
    f.advance(300);
    const w = g.wager();
    if (w) assert.deepEqual(w.bettors.sort(), f.pub.seats.filter((s) => s.place !== null).map((s) => s.id).sort());
    if (w && f.pub.phase === "play") assert.equal(w.open, f.pub.seats.filter((s) => s.place === null).length > 2);
  }
  assert.deepEqual(g.wager()!.result, [f.pub.loser]);
});

test("бот криє найдешевшим, козирі береже", () => {
  const hand = [S(9), S(12), H(6)];
  assert.equal(slobBotMove(hand, hand, S(7), 1, () => 1), S(9));
  assert.equal(slobBotMove(hand, [H(6)], D(14), 1, () => 1), H(6));
  assert.equal(slobBotMove(hand, [], D(14), 1, () => 1), null);
});
