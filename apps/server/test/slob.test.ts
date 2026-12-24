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

test("підкладати: рівно на один старша, масть байдужа; туз нікого не чекає", () => {
  assert.ok(slobFits(H(8), S(7)));
  assert.ok(!slobFits(H(9), S(7)));
  assert.ok(!slobFits(H(7), S(8)));
  assert.ok(!slobFits(H(6), S(14)));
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

test("перший етап: карта йде туди, куди пасує, а якщо нікуди — на свою стопку", () => {
  for (let seed = 0; seed < 12; seed++) {
    const { f, g } = start(4, { seed });
    f.until("draw");
    for (let k = 0; k < 24; k++) {
      const me = f.pub.turn!;
      const tops = Object.fromEntries(f.pub.seats.map((s) => [s.id, s.stack.at(-1)!]));
      const sizes = Object.fromEntries(f.pub.seats.map((s) => [s.id, s.stack.length]));
      // Чужим рукам колоди не торкнутись
      g.onAction(f.pub.seats.find((s) => s.id !== me)!.id, { t: "pull" });
      assert.equal(f.pub.drawn, null);
      g.onAction(me, { t: "pull" });
      const card = f.pub.drawn!;
      const fit = Object.keys(tops).filter((id) => slobFits(card, tops[id]));
      assert.deepEqual([...f.pub.targets].sort(), fit.length ? fit.sort() : [me]);
      const wrong = f.pub.seats.find((s) => !f.pub.targets.includes(s.id));
      if (wrong) g.onAction(me, { t: "put", to: wrong.id });
      assert.equal(f.pub.drawn, card);
      const to = f.pub.targets.at(-1)!;
      if (f.pub.targets.length > 1) g.onAction(me, { t: "put", to });
      else f.advance(SLOB_TIMING.fly + 10);
      const got = f.pub.seats.find((s) => s.id === to)!;
      assert.equal(got.stack.at(-1), card);
      assert.equal(got.stack.length, sizes[to] + 1);
      f.advance(SLOB_TIMING.gap + 10);
      if (f.pub.phase === "trump") break;
      const order = f.pub.seats.map((s) => s.id);
      assert.equal(f.pub.turn, order[(order.indexOf(me) + 1) % 4]);
    }
    assert.equal(f.pub.phase, "trump");
  }
});

test("козир — остання карта колоди; піка — без козирів; перший хід за правилами", () => {
  let spades = 0;
  for (let seed = 0; seed < 40; seed++) {
    const { f, g, raw } = start(3, { seed, bots: true });
    f.until("draw");
    const last = raw.stock[0] as number;
    f.until("trump");
    assert.equal(f.pub.trumpCard, last);
    assert.ok(f.pub.seats.every((s) => !s.stack.length && s.closed.length === 2 && s.hand > 0));
    if (slobSuit(last) === 0) {
      spades++;
      assert.equal(f.pub.trump, null);
      assert.equal(f.pub.turn, g.seats[raw.lastDrawer].id);
    } else {
      assert.equal(f.pub.trump, slobSuit(last));
      const low = Math.min(...g.seats.flatMap((s) => s.hand.filter((c) => slobSuit(c) === f.pub.trump)));
      assert.ok(g.seats.find((s) => s.id === f.pub.turn)!.hand.includes(low));
    }
  }
  assert.ok(spades > 3);
});

test("розіграш: крити лише тим, чим можна; забирають верхню, і хід іде далі", () => {
  const t = table([[D(6), D(9)], [D(7), S(8)], [S(6), S(7), D(8)], [H(7), S(9)]], 1);
  t.act(0, { t: "take" });
  assert.equal(t.f.pub.event, null, "забирати нема чого");
  t.act(0, { t: "play", card: D(6) });
  assert.deepEqual(t.f.priv[t.id(1)], { hand: [D(7), S(8)], can: [D(7)], step: "beat", forced: false });
  t.act(1, { t: "play", card: S(8) });
  assert.equal(t.f.pub.pile.length, 1);
  t.act(1, { t: "play", card: D(7) });
  t.act(2, { t: "take" });
  // Верхня пішла в руки, тож сусід криє нижню
  assert.ok(t.g.seats[2].hand.includes(D(7)));
  assert.deepEqual(t.f.pub.pile.map((x) => x.card), [D(6)]);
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

test("бито: стопка йде у відбій, заходить той, хто побив останнім", () => {
  const t = table([[S(6), D(6)], [S(7), D(7)], [S(8), D(8)], [S(9), D(9)]], null);
  assert.equal(t.f.pub.need, SLOB.sweep);
  t.act(0, { t: "play", card: S(6) });
  t.act(1, { t: "play", card: S(7) });
  t.act(2, { t: "play", card: S(8) });
  assert.equal(t.f.pub.pile.length, 0);
  assert.equal(t.f.pub.discard, 3);
  assert.equal(t.f.pub.turn, t.id(2));
  // Удвох досить двох карт
  const two = table([[S(6), D(6)], [S(7), D(7)]], null);
  two.act(0, { t: "play", card: S(6) });
  two.act(1, { t: "play", card: S(7) });
  assert.equal(two.f.pub.discard, 2);
  assert.equal(two.f.pub.turn, two.id(1));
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

test("партія скінчиться, навіть якщо всі лише забирають: крити стає обов'язково", () => {
  const { f, g } = start(4);
  let forced = false;
  const t0 = f.ctx.now();
  while (f.pub.phase !== "final") {
    f.advance(200);
    const me = f.pub.turn;
    if (f.pub.phase === "play" && me && f.priv[me].step) {
      forced ||= f.priv[me].forced;
      if (f.priv[me].step === "lead" || f.priv[me].forced) {
        if (f.priv[me].forced) {
          const n = f.priv[me].hand.length;
          g.onAction(me, { t: "take" });
          assert.equal(f.priv[me].hand.length, n);
        }
        g.onAction(me, { t: "play", card: f.priv[me].can[0] });
      } else g.onAction(me, { t: "take" });
    }
    assert.ok(f.ctx.now() - t0 < 60 * 60_000, "нескінченна партія");
  }
  assert.ok(forced);
  assert.ok(f.pub.loser);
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
  for (const junk of [null, 4, {}, { t: "put" }, { t: "play", card: "x" }, { t: "take" }]) g.onAction(f.pub.turn!, junk);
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
