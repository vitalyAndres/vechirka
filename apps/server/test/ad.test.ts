import { test } from "node:test";
import assert from "node:assert/strict";
import { AD_BEST_BONUS, AD_VOTE_POINTS, adShowPlan, adSpeech, adSyllables, type AdPrivate, type AdPublic } from "@vechirka/shared";
import { AdGame } from "../src/games/ad/AdGame.ts";
import { AD_AUDIENCES, AD_AUDIENCES_ADULT, AD_PRODUCTS, AD_PRODUCTS_ADULT } from "../src/games/ad/content.ts";
import { fakeContext } from "./fakeContext.ts";

function setup(names = ["Оля", "Петро", "Іван"], adult = false) {
  const t = fakeContext<AdPublic, AdPrivate>(names);
  t.ctx.adult = adult;
  const game = new AdGame(t.ctx);
  game.start();
  return Object.assign(t, { game });
}

const submit = (t: ReturnType<typeof setup>, id: string, slogan = "Купуй, бо смачно!", extra: object = {}) =>
  t.game.onAction(id, { type: "submit", slogan, fine: "Може містити бетон", voice: "shop", music: "metal", mascot: "🦖", ...extra });

test("склади для джингла і розклад показу", () => {
  assert.deepEqual(adSyllables("Бетонні вафлі"), ["Бе", "тон", "ні", "ваф", "лі"]);
  assert.deepEqual(adSyllables("Холодець енергетичний").slice(0, 3), ["Хо", "ло", "дець"]);
  const ad = { product: "Бетонні вафлі", audience: "для пенсіонерів-екстремалів", slogan: "Зуби не потрібні", fine: "", voice: "trailer" as const };
  const s = adSpeech(ad);
  assert.match(s.main, /^У світі, де/);
  assert.match(s.main, /Бетонні вафлі для пенсіонерів-екстремалів! Зуби не потрібні\./);
  assert.equal(s.fine, "");
  const plain = adShowPlan(ad);
  const withFine = adShowPlan({ ...ad, fine: "Не їсти. Взагалі." });
  assert.ok(plain.speechAt < plain.outroAt && plain.outroAt < plain.end);
  assert.ok(withFine.end > plain.end, "дрібний шрифт подовжує ролик");
  // Повільний диктор — довший ролик
  assert.ok(adShowPlan({ ...ad, voice: "sleepy" }).end > adShowPlan({ ...ad, voice: "shop" }).end);
  for (const list of [AD_PRODUCTS, AD_AUDIENCES, AD_PRODUCTS_ADULT, AD_AUDIENCES_ADULT]) assert.equal(new Set(list).size, list.length);
});

test("бриф: у кожного свій, один раз можна взяти інший; після відправки — не можна", () => {
  const t = setup();
  t.until("write");
  const briefs = t.players.map((p) => t.priv[p.id].brief!);
  assert.ok(briefs.every((b) => b.product && b.audience.startsWith("для ")));
  assert.equal(new Set(briefs.map((b) => b.product)).size, 3, "продукти різні");
  const before = t.priv.p0.brief!;
  t.game.onAction("p0", { type: "reroll" });
  const after = t.priv.p0.brief!;
  assert.notEqual(after.product, before.product);
  assert.equal(after.rerolls, 0);
  t.game.onAction("p0", { type: "reroll" });
  assert.equal(t.priv.p0.brief!.product, after.product, "більше не можна");
  t.game.onAction("p1", { type: "submit", slogan: "   " });
  assert.ok(t.priv.p1.error, "без слогана не приймаємо");
  submit(t, "p1");
  assert.equal(t.priv.p1.draft?.voice, "shop");
  t.game.onAction("p1", { type: "reroll" });
  assert.equal(t.priv.p1.brief!.rerolls, 1, "після відправки бриф не міняється");
  // Невідомі голос і музика — підставляємо перші
  submit(t, "p2", "Ура!", { voice: "hacker", music: "<script>", mascot: "x" });
  assert.equal(t.priv.p2.draft?.voice, "trailer");
  assert.equal(t.priv.p2.draft?.music, "pop");
  assert.equal(t.priv.p2.draft?.mascot, "🦄");
});

test("рекламна пауза: ролики по черзі, хто не встиг — ролик гри; голосування не за себе", () => {
  const t = setup();
  t.until("write");
  submit(t, "p0", "Бетон — це нова їжа");
  submit(t, "p1", "Купуй, поки теплий");
  t.until("show");
  assert.equal(t.pub.ads.length, 3);
  assert.ok(t.pub.ads.every((a) => a.author === null), "в ефірі авторів не видно");
  assert.equal(t.pub.ads.filter((a) => a.auto).length, 1);
  assert.ok(t.pub.plan && t.pub.plan.end > t.pub.plan.outroAt);
  const seen = new Set<number>();
  for (let k = 0; k < 2000 && t.pub.phase === "show"; k++) {
    seen.add(t.pub.showIndex);
    t.advance(250);
  }
  assert.equal(seen.size, 3, "показали всі ролики");
  assert.equal(t.pub.phase, "vote");
  const mine0 = t.priv.p0.mine!;
  const auto = t.pub.ads.find((a) => a.auto)!.index;
  t.game.onAction("p0", { type: "vote", index: mine0 });
  assert.deepEqual(t.priv.p0.myVotes, []);
  t.game.onAction("p0", { type: "vote", index: auto });
  assert.deepEqual(t.priv.p0.myVotes, [], "за ролик гри не голосуємо");
  const mine1 = t.priv.p1.mine!;
  t.game.onAction("p0", { type: "vote", index: mine1 });
  t.game.onAction("p2", { type: "vote", index: mine1 });
  t.game.onAction("p1", { type: "vote", index: mine0 });
  t.until("result");
  const r1 = t.pub.results.find((r) => r.index === mine1)!;
  assert.equal(r1.author, "p1");
  assert.ok(r1.best);
  assert.equal(r1.points, 2 * AD_VOTE_POINTS + AD_BEST_BONUS);
  assert.ok(t.pub.results.filter((r) => r.auto).every((r) => r.points === 0 && r.author === null));
  t.until("scores");
  assert.equal(t.pub.gained.p1, r1.points);
});

test("гра: два раунди, другий ×2, нові брифи, від 5 гравців — 2 голоси, фінал з нагородами", () => {
  const t = setup(["А", "Б", "В", "Г", "Ґ"], true);
  const products = new Set<string>();
  for (let round = 1; round <= 2; round++) {
    t.until("write");
    assert.equal(t.pub.multiplier, round);
    for (const p of t.players) {
      products.add(t.priv[p.id].brief!.product);
      submit(t, p.id, `Слоган ${p.name}`);
    }
    t.until("vote");
    assert.equal(t.pub.votesEach, 2);
    for (const p of t.players) {
      const others = t.pub.ads.filter((a) => a.index !== t.priv[p.id].mine).map((a) => a.index);
      t.game.onAction(p.id, { type: "vote", index: others[0] });
      t.game.onAction(p.id, { type: "vote", index: others[1] });
      assert.equal(t.priv[p.id].myVotes.length, 2);
    }
    t.until("result");
  }
  assert.equal(products.size, 10, "продукти не повторюються");
  t.until("final");
  assert.ok(t.pub.awards.some((a) => a.id === "votes"));
});
