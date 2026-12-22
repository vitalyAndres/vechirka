import { test } from "node:test";
import assert from "node:assert/strict";
import {
  AD_CASHBACK,
  AD_GENRES,
  AD_HIT_BILLS,
  AD_PER_AD,
  AD_RATE,
  AD_WALLET,
  adReplaceWord,
  adScript,
  adShowPlan,
  adSyllables,
  type AdPrivate,
  type AdPublic,
} from "@vechirka/shared";
import { AdGame } from "../src/games/ad/AdGame.ts";
import * as content from "../src/games/ad/content.ts";
import { fakeContext } from "./fakeContext.ts";

function setup(names = ["Оля", "Петро", "Іван", "Марта"], adult = false) {
  const t = fakeContext<AdPublic, AdPrivate>(names);
  t.ctx.adult = adult;
  const game = new AdGame(t.ctx);
  game.start();
  return Object.assign(t, { game });
}
type T = ReturnType<typeof setup>;
const cast = { voice: "shop", music: "metal", actor: "cat" };
const all = (t: T, act: (id: string) => object) => t.players.forEach((p) => t.game.onAction(p.id, act(p.id)));
/** Крок естафети: усі пишуть текст зі своїм ім'ям */
const relay = (t: T, skip: string[] = []) => {
  for (let step = 0; step < 3; step++) {
    for (let i = 0; i < 400 && !(t.pub.phase === "relay" && t.pub.step === step); i++) t.advance(250);
    assert.equal(t.pub.step, step);
    for (const p of t.players) if (!skip.includes(p.id)) t.game.onAction(p.id, { type: "submit", problem: `біда ${p.id}`, slogan: `слоган ${p.id}`, fine: `шрифт ${p.id}`, ...cast });
  }
  t.until("show");
};
const toRound = (t: T, round: number) => {
  for (let i = 0; i < 20_000 && t.pub.round !== round; i++) t.advance(250);
  assert.equal(t.pub.round, round);
};
/** Дочекатися ролика index в ефірі */
const onAir = (t: T, index: number) => {
  for (let i = 0; i < 2000 && !(t.pub.phase === "show" && t.pub.showIndex === index); i++) t.advance(100);
  assert.equal(t.pub.showIndex, index);
};

test("сценарій ролика, розклад кадрів і склади джингла", () => {
  assert.deepEqual(adSyllables("Бетонні вафлі"), ["Бе", "тон", "ні", "ваф", "лі"]);
  const ad = { product: "Бетонні вафлі", audience: "для кротів", problem: "Зуби стирчать", slogan: "Зуби не потрібні", fine: "", voice: "trailer" as const, genre: null };
  const s = adScript(ad);
  assert.equal(s.problem, "Зуби стирчать.");
  assert.match(s.product, /Бетонні вафлі для кротів!$/);
  assert.match(s.slogan, /^Зуби не потрібні\. /);
  const p = adShowPlan(ad);
  assert.ok(p.speechAt < p.productAt && p.productAt < p.sloganAt && p.sloganAt < p.outroAt && p.outroAt < p.end);
  assert.ok(adShowPlan({ ...ad, fine: "Не їсти. Взагалі." }).end > p.end, "дрібний шрифт подовжує ролик");
  assert.ok(adShowPlan({ ...ad, short: true }).end < p.end, "для великої компанії ролик коротший");
  // Жанр підміняє початок і кінець
  const horror = adScript({ ...ad, audience: "", genre: "horror" });
  assert.equal(horror.problem, AD_GENRES[0].before);
  assert.ok(horror.slogan.endsWith(AD_GENRES[0].after));
  for (const list of Object.values(content)) assert.equal(new Set(list).size, list.length);
});

test("правка слова зберігає велику літеру й розділові знаки", () => {
  assert.deepEqual(adReplaceWord("Купуй, поки теплий!", 0, "кусай"), { slogan: "Кусай, поки теплий!", from: "Купуй" });
  assert.deepEqual(adReplaceWord("Купуй, поки теплий!", 2, "мокрий"), { slogan: "Купуй, поки мокрий!", from: "теплий" });
  assert.equal(adReplaceWord("Купуй", 5, "x"), null);
  assert.equal(adReplaceWord("Купуй", 0, "  "), null);
});

test("естафета: кожен ролик пишуть троє, кожен бачить лише попереднє", () => {
  const t = setup();
  t.until("relay");
  assert.equal(new Set(t.players.map((p) => t.priv[p.id].brief!.product)).size, 4);
  assert.deepEqual(t.priv.p0.before, {});
  const was = t.priv.p0.brief!.product;
  t.game.onAction("p0", { type: "reroll" });
  assert.notEqual(t.priv.p0.brief!.product, was);
  t.game.onAction("p0", { type: "reroll" });
  assert.equal(t.priv.p0.brief!.rerolls, 0);
  t.game.onAction("p1", { type: "submit", problem: "   " });
  assert.ok(t.priv.p1.error);
  const first = Object.fromEntries(t.players.map((p) => [t.priv[p.id].brief!.product, p.id]));
  all(t, (id) => ({ type: "submit", problem: `біда ${id}` }));
  t.advance(1500);
  assert.equal(t.pub.step, 1);
  for (const p of t.players) {
    const author = first[t.priv[p.id].brief!.product];
    assert.notEqual(author, p.id, "ролик пішов до іншого");
    assert.equal(t.priv[p.id].before.problem, `Біда ${author}`);
    assert.equal(t.priv[p.id].before.slogan, undefined);
  }
  all(t, (id) => ({ type: "submit", slogan: `слоган ${id}` }));
  t.advance(1500);
  assert.match(t.priv.p0.before.slogan!, /^Слоган p/);
  all(t, (id) => ({ type: "submit", fine: `шрифт ${id}`, ...cast }));
  t.until("show");
  assert.equal(t.pub.ads.length, 4);
  for (const a of t.pub.ads) {
    assert.deepEqual(a.credits, [], "в ефірі авторів не видно");
    assert.equal(new Set([a.problem, a.slogan, a.fine].map((x) => x.split(" ")[1])).size, 3, "троє різних");
    assert.equal(a.actor, "cat");
  }
});

test("купюри: лише за ролик в ефірі, не більш як три, собі не капає; решта — на розпродажі", () => {
  const t = setup();
  relay(t);
  const pay = (id: string, index: number, n = 1) => {
    for (let i = 0; i < n; i++) t.game.onAction(id, { type: "pay", index });
  };
  pay("p0", 1);
  assert.equal(t.priv.p0.wallet, AD_WALLET, "цей ролик ще не в ефірі");
  pay("p0", 0, 5);
  assert.equal(t.priv.p0.wallet, AD_WALLET - AD_PER_AD);
  assert.equal(t.pub.ads[0].cash, AD_PER_AD);
  assert.equal(t.pub.pays.length, AD_PER_AD);
  t.until("sale");
  pay("p0", 2, 2);
  assert.ok(t.pub.done.includes("p0"), "гаманець порожній");
  t.game.onAction("p1", { type: "leave" });
  pay("p1", 0);
  assert.equal(t.priv.p1.wallet, AD_WALLET, "гаманець закрито");
  t.until("result");
  const hit = t.pub.results[0];
  assert.ok(hit.hit && !t.pub.results[2].hit);
  assert.deepEqual(hit.buyers, { p0: 3 });
  t.until("scores");
  const crew = hit.credits.map((c) => c.id);
  const other = t.players.map((p) => p.id).find((id) => id !== "p0" && crew.includes(id))!;
  assert.ok(t.pub.gained[other] >= (AD_PER_AD + AD_HIT_BILLS) * AD_RATE.relay);
  const own = t.pub.gained.p0 ?? 0;
  assert.ok(own >= AD_PER_AD * AD_CASHBACK, "кешбек за хіт");
  assert.equal(own, AD_PER_AD * AD_CASHBACK, "за власні гроші собі не платять");
});

test("замовник: вигадує продукт сусідові й міняє одне слово; автор за свій ролик не платить", () => {
  const t = setup();
  toRound(t, 2);
  t.until("invent");
  all(t, (id) => ({ type: "invent", product: `товар ${id}` }));
  t.until("write");
  const brief = t.priv.p0.brief!;
  const client = brief.client!;
  assert.notEqual(client, "p0");
  assert.equal(brief.product, `Товар ${client}`);
  assert.equal(t.priv.p0.ideas.length, 3);
  t.game.onAction("p0", { type: "submit", problem: "", slogan: "Купуй цю чудову річ!", fine: "", voice: "hacker", music: "<script>", actor: "x" });
  assert.deepEqual([t.priv.p0.draft!.voice, t.priv.p0.draft!.music, t.priv.p0.draft!.actor], ["trailer", "pop", "granny"]);
  t.until("edit");
  assert.deepEqual(t.priv[client].edit!.words, ["Купуй", "цю", "чудову", "річ!"]);
  t.game.onAction(client, { type: "edit", word: 9, to: "жах" });
  assert.ok(t.priv[client].error);
  t.game.onAction(client, { type: "edit", word: 2, to: "мокру" });
  assert.ok(t.priv[client].edit!.sent);
  t.until("show");
  const ad = t.pub.ads.find((a) => a.edit)!;
  assert.equal(ad.slogan, "Купуй цю мокру річ!");
  assert.equal(ad.edit!.from, "чудову");
  assert.ok(ad.problem, "порожню біду дописала гра");
  onAir(t, ad.index);
  t.game.onAction("p0", { type: "pay", index: ad.index });
  assert.equal(t.priv.p0.wallet, AD_WALLET);
  const guest = t.players.map((p) => p.id).find((id) => id !== "p0" && id !== client)!;
  t.game.onAction(guest, { type: "pay", index: ad.index });
  t.until("scores");
  assert.equal(t.pub.gained.p0, (1 + AD_HIT_BILLS) * AD_RATE.author);
  assert.equal(t.pub.gained[client], (1 + AD_HIT_BILLS) * AD_RATE.client);
});

test("фінал: хіт вечора повертається, у кожного свій жанр, бали ×2; хто нічого не зробив — без ролика", () => {
  const t = setup(["А", "Б", "В", "Г", "Ґ"], true);
  relay(t);
  const star = t.pub.ads[0].product;
  const fan = t.players.map((p) => p.id)[0];
  t.game.onAction(fan, { type: "pay", index: 0 });
  toRound(t, 3);
  assert.equal(t.pub.format, "finale");
  assert.deepEqual(t.pub.products, [star]);
  t.until("write");
  assert.equal(t.pub.multiplier, 2);
  const offers = t.players.map((p) => t.priv[p.id].genres);
  assert.ok(offers.every((o) => o.length === 2 && o[0] !== o[1]));
  assert.equal(new Set(offers.map((o) => o[0])).size, 5);
  for (const p of t.players.slice(0, 3)) t.game.onAction(p.id, { type: "submit", slogan: "Бери!", genre: t.priv[p.id].genres[1], ...cast });
  t.until("show");
  assert.equal(t.pub.ads.length, 3);
  for (const a of t.pub.ads) {
    const g = AD_GENRES.find((x) => x.id === a.genre)!;
    assert.equal(a.product, star);
    assert.deepEqual([a.voice, a.music, a.actor], [g.voice, g.music, "cat"]);
  }
  t.until("final");
  assert.ok(t.pub.awards.length > 0);
});

test("ніхто нічого не пише — гра доходить до фіналу", () => {
  const t = setup(["А", "Б", "В"]);
  t.until("final");
  assert.deepEqual(t.scores, {});
});
