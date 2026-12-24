import { test } from "node:test";
import assert from "node:assert/strict";
import { REVIEW_GOODS, REVIEW_MAX, REVIEW_POINTS, REVIEW_REPLY_MAX, reviewBanned, reviewProblem, type ReviewGoodsId, type ReviewPrivate, type ReviewPublic } from "@vechirka/shared";
import { REVIEW_NIGHTS, REVIEW_PHRASES, REVIEW_REPLIES } from "../src/games/review/content.ts";
import { REVIEW_TIMING, ReviewGame } from "../src/games/review/ReviewGame.ts";
import { fakeContext } from "./fakeContext.ts";

function setup(n = 4, mode = "full") {
  const f = fakeContext<ReviewPublic, ReviewPrivate>(["Оля", "Петро", "Марта", "Ярема", "Квітка", "Зорян", "Іра", "Леся"].slice(0, n));
  f.ctx.mode = mode;
  const game = new ReviewGame(f.ctx);
  game.start();
  const act = (id: string, a: object) => game.onAction(id, a);
  const write = (stars = 2) => {
    f.until("write");
    for (const p of f.players) act(p.id, { t: "write", plus: "Гуділо й підтікало", minus: "", stars });
  };
  return { f, game, act, write };
}

test("вміст: ночі, фрази й відповіді вміщаються, не видають себе й не повторюються", () => {
  assert.ok(REVIEW_NIGHTS.length >= 36);
  assert.equal(new Set(REVIEW_NIGHTS.map((n) => n.id)).size, REVIEW_NIGHTS.length);
  assert.equal(new Set(REVIEW_NIGHTS.map((n) => n.text)).size, REVIEW_NIGHTS.length);
  for (const n of REVIEW_NIGHTS) {
    assert.ok(n.text.length <= 52, `${n.text}: ${n.text.length}`);
    assert.ok(n.ban.length >= 3 && n.ban.every((b) => b.stem.length >= 3), n.id);
    assert.equal(reviewProblem(n.plus, n.minus, n.stars, n.ban), null, `${n.id}: ${reviewBanned(`${n.plus} ${n.minus}`, n.ban)}`);
    assert.ok(reviewBanned(n.text, n.ban), `${n.id}: назва сама має бути під забороною`);
    assert.ok(n.plus.length <= REVIEW_MAX && n.minus.length <= REVIEW_MAX, n.id);
  }
  for (const g of Object.keys(REVIEW_GOODS) as ReviewGoodsId[]) {
    assert.equal(new Set(REVIEW_PHRASES[g]).size, 8, g);
    assert.ok(REVIEW_PHRASES[g].every((p) => p.length <= 50), g);
  }
  assert.ok(REVIEW_REPLIES.every((r) => r.length <= REVIEW_REPLY_MAX), REVIEW_REPLIES.find((r) => r.length > REVIEW_REPLY_MAX));
});

test("заборонені слова ловимо в усіх формах, схожі не чіпаємо", () => {
  const ban = REVIEW_NIGHTS.find((n) => n.id === "lanos")!.ban;
  assert.equal(reviewBanned("Добра МАШИНКА", ban), "машина");
  assert.equal(reviewBanned("Авто, та й годі", ban), "авто");
  assert.equal(reviewBanned("Повний автомат", ban), null);
  assert.ok(reviewProblem("", "", 3, ban));
  assert.ok(reviewProblem("Гуділо", "", 0, ban));
});

test("відгук із забороненим словом не приймаємо, таємниця лишається в телефоні", () => {
  const { f, act } = setup(3);
  f.until("write");
  const v = f.priv.p0;
  assert.ok(v.night && v.goods && v.phrases.length === 8);
  act("p0", { t: "write", plus: v.night, minus: "", stars: 3 });
  assert.equal(f.priv.p0.sent, null);
  act("p0", { t: "write", plus: "Гуділо й підтікало", minus: "", stars: 3 });
  assert.ok(f.priv.p0.sent);
  assert.deepEqual(f.pub.done, ["p0"]);
  assert.ok(!JSON.stringify(f.pub).includes(v.night), "екран не видає ночі");
  act("p0", { t: "edit" });
  assert.equal(f.priv.p0.sent, null);
});

test("бали: ніч, зірки, тонкий натяк; свій відгук не вгадують", () => {
  const { f, act, write } = setup(4);
  write(2);
  f.until("read");
  assert.equal(f.pub.options.length, 0, "варіанти лише після читання");
  f.until("guess");
  const { author } = f.pub.card!;
  assert.ok(!JSON.stringify(f.pub).includes('"stars":2'), "зірки сховано");
  const right = f.pub.options.indexOf(f.priv[author].night!);
  assert.ok(right >= 0 && new Set(f.pub.options).size === 6);
  act(author, { t: "answer", i: right });
  assert.equal(f.priv[author].answer, null);
  const [a, b, c] = f.players.map((p) => p.id).filter((id) => id !== author);
  act(a, { t: "answer", i: right });
  act(a, { t: "stars", n: 2 });
  act(b, { t: "answer", i: (right + 1) % 6 });
  act(b, { t: "stars", n: 2 });
  assert.equal(f.pub.phase, "guess");
  act(c, { t: "answer", i: right });
  act(c, { t: "stars", n: 5 });
  f.advance(REVIEW_TIMING.grace + 10);
  assert.equal(f.pub.phase, "reveal");
  const r = f.pub.reveal!;
  assert.equal(r.stars, 2);
  assert.equal(r.gained[a], REVIEW_POINTS.fast + REVIEW_POINTS.stars);
  assert.equal(r.gained[b], REVIEW_POINTS.stars);
  assert.equal(r.gained[c], REVIEW_POINTS.fast);
  assert.equal(r.gained[author], 2 * REVIEW_POINTS.hit + REVIEW_POINTS.subtle);
  assert.equal(f.scores[author], r.gained[author]);
});

test("упізнали всі — натяк не тонкий; хто не встиг, той балів за відгук не має", () => {
  const { f, act } = setup(3, "quick");
  f.until("write");
  const lazy = f.pub.orders[0].id;
  for (const p of f.players) if (p.id !== lazy) act(p.id, { t: "write", plus: "Гуділо", minus: "", stars: 1 });
  f.until("reply");
  f.until("guess");
  assert.equal(f.pub.card!.author, lazy);
  assert.ok(f.pub.card!.auto && f.pub.card!.reply!.text);
  for (const id of f.pub.actors) act(id, { t: "answer", i: f.pub.options.indexOf(f.priv[lazy].night!) });
  f.until("reveal");
  assert.equal(f.pub.reveal!.subtle, false);
  assert.equal(f.pub.reveal!.gained[lazy], undefined);
});

test("магазин: кожен відповідає на чужий відгук і не бачить ночі; сміх обом", () => {
  const { f, game, act, write } = setup(5, "quick");
  write();
  f.until("reply");
  for (const p of f.players) {
    const t = f.priv[p.id].ticket!;
    assert.notEqual(t.author, p.id);
    assert.ok(!JSON.stringify(t).includes(f.priv[t.author].night!));
    act(p.id, { t: "reply", text: `Дякуємо, ваш ${p.name}` });
  }
  f.until("read");
  const c = f.pub.card!;
  assert.match(c.reply!.text, /^Дякуємо, ваш/);
  assert.notEqual(c.reply!.by, c.author);
  assert.deepEqual(game.laughable()!.authors.sort(), [c.author, c.reply!.by].sort());
  assert.equal(f.pub.lineAt.length, 2);
});

test("партія доходить до фіналу сама, хоч би хто вийшов", () => {
  for (const n of [3, 8]) {
    const { f, game, write } = setup(n);
    write();
    f.players[1].connected = false;
    game.onConnectionChange();
    f.advance(900_000);
    f.advance(900_000);
    assert.equal(f.pub.phase, "final");
  }
});
