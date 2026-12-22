/** Нові рішення stage-64: те, що робить ігри цікавішими й заповнює паузи */
process.env.DUEL_RULES = "two";
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  AD_CLIENT_POINTS,
  BLUFF_SURE_FINE,
  DUEL_RULES,
  duelRule,
  MANUAL_GIFT_BONUS,
  TALE_ITEM_POINTS,
  type AdPrivate,
  type AdPublic,
  type BluffPrivate,
  type BluffPublic,
  type DuelPrivate,
  type DuelPublic,
  type ManualPrivate,
  type ManualPublic,
  TEL_POINTS,
  telChallengeKept,
  type TalePrivate,
  type TalePublic,
  type TelPrivate,
  type TelPublic,
} from "@vechirka/shared";
import { BluffGame, POINTS_FOOLED, POINTS_TRUTH } from "../src/games/bluff/BluffGame.ts";
import { DuelGame } from "../src/games/duel/DuelGame.ts";
import { AdGame } from "../src/games/ad/AdGame.ts";
import { ManualGame } from "../src/games/manual/ManualGame.ts";
import { TaleGame } from "../src/games/tale/TaleGame.ts";
import { TelephoneGame } from "../src/games/telephone/TelephoneGame.ts";
import { fakeContext } from "./fakeContext.ts";

test("інструкція: з другого раунду слова підкладають гравці; бонус — авторові або «свині»", () => {
  const f = fakeContext<ManualPublic, ManualPrivate>(["А", "Б", "В"]);
  const g = new ManualGame(f.ctx);
  g.start();
  f.until("write");
  assert.ok(f.priv.p0.slots.every((s) => !s.gifted), "перший раунд — слова від гри");
  f.until("gift");
  assert.equal(f.pub.round, 2);
  g.onAction("p0", { type: "gift", word: "два слова" });
  assert.ok(f.priv.p0.error);
  g.onAction("p0", { type: "gift", word: "Синхрофазотрон" });
  const to0 = f.priv.p0.gift!.to;
  const to1 = f.priv.p1.gift!.to;
  g.onAction("p1", { type: "gift", word: f.priv.p1.gift!.options[1] });
  f.until("write");
  const slot0 = f.priv[to0].slots[0];
  assert.equal(slot0.word, "синхрофазотрон");
  assert.ok(slot0.gifted);
  // Адресат p0 вплітає слово, адресат p1 — ні
  for (const p of f.players) for (const s of f.priv[p.id].slots) g.onAction(p.id, { type: "step", index: s.index, text: p.id === to0 ? `Увімкніть ${s.word}` : "Просто поспіть" });
  f.until("read");
  assert.equal(g.laughable(), null, "до першого кроку сміятися нема з чого");
  f.advance(4000);
  assert.ok(g.laughable()?.key.startsWith("manual-2-"));
  f.until("result");
  const woven = f.pub.results.find((r) => r.giver === "p0")!;
  const missed = f.pub.results.find((r) => r.giver === "p1")!;
  assert.equal(woven.author, to0);
  assert.ok(woven.used && woven.points >= MANUAL_GIFT_BONUS);
  assert.equal(missed.author, to1);
  assert.ok(!missed.used);
  const before = f.scores.p1 ?? 0;
  f.until("scores");
  assert.ok((f.scores.p1 ?? 0) - before >= MANUAL_GIFT_BONUS, "слово не вплетено — бонус тому, хто підклав");
});

test("казка: хто не пише, підкидає річ; вплели — бонус обом", () => {
  const f = fakeContext<TalePublic, TalePrivate>(["А", "Б", "В", "Г", "Ґ"]);
  const g = new TaleGame(f.ctx);
  g.start();
  f.until("write");
  const givers = f.players.map((p) => p.id).filter((id) => f.priv[id].toss);
  assert.equal(givers.length, f.pub.stories.length, "на кожне наступне речення — одна річ");
  const idle = f.players.map((p) => p.id).filter((id) => !f.priv[id].task);
  assert.ok(idle.every((id) => f.priv[id].toss), "спершу ті, хто цього ходу не пише");
  const giver = idle[0];
  g.onAction(giver, { type: "toss", word: "кавун" });
  assert.equal(f.priv[giver].toss!.picked, "кавун");
  const turn = f.pub.turn;
  for (let i = 0; i < 400 && f.pub.turn === turn; i++) f.advance(250);
  const author = f.players.map((p) => p.id).find((id) => f.priv[id].task?.item === "кавун")!;
  assert.ok(author && author !== giver);
  g.onAction(author, { type: "line", text: "А дід і каже: з'їжте кавуна!" });
  f.until("result");
  const line = f.pub.results.find((r) => r.item?.word === "кавун")!;
  assert.deepEqual(line.item, { word: "кавун", giver, used: true });
  assert.ok(line.points >= TALE_ITEM_POINTS);
  f.until("scores");
  assert.ok(f.scores[giver] >= TALE_ITEM_POINTS);
});

test("реклама: у другому раунді продукти вигадують гравці й заробляють на голосах", () => {
  const f = fakeContext<AdPublic, AdPrivate>(["А", "Б", "В"]);
  const g = new AdGame(f.ctx);
  g.start();
  f.until("invent");
  assert.equal(f.pub.round, 2);
  g.onAction("p0", { type: "invent", product: "парасолька для риб" });
  f.until("write");
  const author = f.players.map((p) => p.id).find((id) => f.priv[id].brief!.client === "p0")!;
  assert.equal(f.priv[author].brief!.product, "Парасолька для риб");
  assert.notEqual(author, "p0");
  for (const p of f.players) g.onAction(p.id, { type: "submit", slogan: "Бери!", fine: "", voice: "shop", music: "pop", mascot: "🦄" });
  f.until("vote");
  assert.ok(f.pub.ads.every((a) => a.client === null), "до результатів замовника не видно");
  const voter = f.players.map((p) => p.id).find((id) => id !== author && id !== "p0")!;
  g.onAction(voter, { type: "vote", index: f.priv[author].mine! });
  f.until("result");
  assert.equal(f.pub.results.find((r) => r.author === author)!.client, "p0");
  const before = f.scores.p0 ?? 0;
  f.until("scores");
  assert.ok((f.scores.p0 ?? 0) - before >= AD_CLIENT_POINTS * 2);
});

test("вигадай: печатка «Певність» подвоює правду, а помилку віддає авторові брехні; лише дві на гру", () => {
  const f = fakeContext<BluffPublic, BluffPrivate>(["А", "Б", "В"]);
  const g = new BluffGame(f.ctx);
  g.start();
  const play = () => {
    f.until("write");
    g.onAction("p0", { type: "lie", text: `брехня ${f.pub.questionNumber}` });
    g.onAction("p1", { type: "lie", text: `вигадка ${f.pub.questionNumber}` });
    g.onAction("p2", { type: "lie", text: `байка ${f.pub.questionNumber}` });
    f.until("choose");
    const lie = f.priv.p0.myOptionId!;
    g.onAction("p1", { type: "choose", optionId: "truth", sure: true });
    g.onAction("p2", { type: "choose", optionId: lie, sure: true });
    f.until("reveal");
  };
  play();
  const [lie, truth] = f.pub.reveal!.steps;
  assert.deepEqual(lie.sure, ["p2"]);
  assert.equal(lie.points.p0, POINTS_FOOLED + BLUFF_SURE_FINE);
  assert.equal(lie.points.p2, -BLUFF_SURE_FINE);
  assert.equal(truth.points.p1, 2 * POINTS_TRUTH);
  assert.deepEqual(g.laughable()?.authors, ["p0"]);
  assert.equal(f.priv.p1.sureLeft, 1);
  play();
  play();
  assert.equal(f.priv.p1.sureLeft, 0);
  assert.equal(f.pub.reveal!.steps.at(-1)!.points.p1, POINTS_TRUTH, "третьої печатки немає — звичайні бали");
});

test("дуель: умови другого раунду й суперголос за двох", () => {
  const ok = (id: string, t: string) => duelRule(id)!.ok(t);
  assert.ok(ok("two", "борщ — і") && !ok("two", "борщ і сало"));
  assert.ok(ok("noO", "лише кіт") && !ok("noO", "Борщ"));
  assert.ok(ok("caps", "ТИХО!") && !ok("caps", "Тихо"));
  assert.ok(ok("question", "хто це?") && !ok("question", "це він"));
  assert.ok(ok("digit", "5 котів") && !ok("digit", "п'ять"));
  assert.ok(!ok("long", "два слова"));
  assert.equal(new Set(DUEL_RULES.map((r) => r.id)).size, DUEL_RULES.length);

  const f = fakeContext<DuelPublic, DuelPrivate>(["А", "Б", "В", "Г", "Ґ"]);
  const g = new DuelGame(f.ctx);
  g.start();
  f.until("write");
  const answerAll = (text: string) => {
    for (const p of f.players) for (const q of f.priv[p.id].prompts) g.onAction(p.id, { type: "answer", promptId: q.id, text });
  };
  assert.ok(f.priv.p0.prompts.every((q) => q.rule === null), "перший раунд — без умов");
  answerAll("звичайна відповідь");
  f.until("vote");
  const voters = f.pub.matchup!.voters;
  g.onAction(voters[0], { type: "vote", choice: "0", super: true });
  g.onAction(voters[1], { type: "vote", choice: "1" });
  g.onAction(voters[2], { type: "vote", choice: "1" });
  f.until("result");
  assert.deepEqual(f.pub.matchup!.result!.points, [500, 500], "два звичайні голоси = один супер");
  assert.equal(f.pub.matchup!.result!.winner, null);
  assert.equal(f.priv[voters[0]].superLeft, false);
  for (let i = 0; i < 2000 && !(f.pub.phase === "write" && f.pub.round === 2); i++) f.advance(250);
  const q = f.priv.p0.prompts[0];
  assert.equal(q.rule, "two");
  g.onAction("p0", { type: "answer", promptId: q.id, text: "аж цілих чотири слова" });
  assert.ok(f.priv.p0.error);
  assert.equal(f.priv.p0.prompts[0].answer, null);
  g.onAction("p0", { type: "answer", promptId: q.id, text: "Лише борщ" });
  assert.equal(f.priv.p0.prompts[0].answer, "Лише борщ");
});

test("телефон: виклик на малюнок — прийняти до першого штриха, витримати й отримати бонус", () => {
  const line = (c = 0, w = 1) => ({ c, w, p: [10, 10, 500, 500] });
  assert.ok(telChallengeKept("one", [line()]) && !telChallengeKept("one", [line(), line()]));
  assert.ok(telChallengeKept("mono", [line(2), line(2)]) && !telChallengeKept("mono", [line(2), line(3)]));
  assert.ok(telChallengeKept("fat", [line(1, 3)]) && !telChallengeKept("fat", [line(1, 1)]));
  assert.ok(!telChallengeKept("blind", []), "порожнє полотно — не подвиг");

  const f = fakeContext<TelPublic, TelPrivate>(["А", "Б", "В"]);
  const g = new TelephoneGame(f.ctx);
  g.start();
  f.until("draw");
  const ch = f.priv.p0.task!.challenge!;
  assert.equal(new Set(f.players.map((p) => f.priv[p.id].task!.challenge!.id)).size, 3, "виклики різні");
  g.onAction("p1", { t: "draft", drawing: [line()] });
  g.onAction("p1", { t: "accept" });
  assert.equal(f.priv.p1.task!.challenge!.accepted, false, "малюнок уже почато — пізно");
  g.onAction("p0", { t: "accept" });
  assert.equal(f.priv.p0.task!.challenge!.accepted, true);
  g.onAction("p0", { t: "submit", drawing: [line(ch.color, 3)] });
  g.onAction("p1", { t: "submit", drawing: [line()] });
  g.onAction("p2", { t: "submit", drawing: [line()] });
  f.until("describe");
  assert.equal(f.scores.p0, TEL_POINTS.challenge);
  assert.equal(f.scores.p1, undefined);
  assert.equal(g.allChains().flat().filter((e) => e.challenge).length, 1);
});
