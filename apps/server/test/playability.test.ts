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
  PP_QUESTION_POINTS,
  PP_SLIDES,
  RAP_FEAT_POINTS,
  rapLineText,
  TEL_POINTS,
  telChallengeKept,
  type PPPrivate,
  type PPPublic,
  type RapPrivate,
  type RapPublic,
  type TalePrivate,
  type TalePublic,
  type TelPrivate,
  type TelPublic,
} from "@vechirka/shared";
import {
  NIGHT_POINTS,
  PIE_CHERRY_POINTS,
  PIE_MORE_POINTS,
  WHEEL_POINTS,
  WORDS_HUNT_POINTS,
  wordPoints,
  wordsAdjacent,
  wordsComboBonus,
  type NightPrivate,
  type NightPublic,
  type PiePrivate,
  type PiePublic,
  type QuizPrivate,
  type QuizPublic,
  type WheelPrivate,
  type WheelPublic,
  type WhoamiPrivate,
  type WhoamiPublic,
  type WordsPrivate,
  type WordsPublic,
} from "@vechirka/shared";
import type { GameInstance } from "../src/games/types.ts";
import { QuizGame } from "../src/games/quiz/QuizGame.ts";
import { WordsGame, WORDS_TIMING } from "../src/games/words/WordsGame.ts";
import { commonWords, solveGrid } from "../src/games/words/dictionary.ts";
import { WheelGame } from "../src/games/wheel/WheelGame.ts";
import { NightGame, NIGHT_TIMING } from "../src/games/night/NightGame.ts";
import { WhoamiGame } from "../src/games/whoami/WhoamiGame.ts";
import { PieGame } from "../src/games/pie/PieGame.ts";
import { BluffGame, POINTS_FOOLED, POINTS_TRUTH } from "../src/games/bluff/BluffGame.ts";
import { DuelGame } from "../src/games/duel/DuelGame.ts";
import { AdGame } from "../src/games/ad/AdGame.ts";
import { ManualGame } from "../src/games/manual/ManualGame.ts";
import { TaleGame } from "../src/games/tale/TaleGame.ts";
import { RapGame } from "../src/games/rap/RapGame.ts";
import { PowerpointerGame, PP_TIMING } from "../src/games/powerpointer/PowerpointerGame.ts";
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

test("енімем: фіт підміняє слово в чужому треку, гість заробляє на голосах", () => {
  const f = fakeContext<RapPublic, RapPrivate>(["А", "Б", "В"]);
  const g = new RapGame(f.ctx);
  g.start();
  f.until("write");
  for (const p of f.players) {
    g.onAction(p.id, { type: "words", words: f.priv[p.id].blanks.map(() => "бум") });
    assert.ok(f.priv[p.id].feat, "кожен — чийсь гість");
  }
  g.onAction("p0", { type: "feat", word: "троянда" });
  assert.equal(f.priv.p0.feat!.word, "троянда");
  for (const p of f.players) g.onAction(p.id, { type: "mode", mode: "tts" });
  let host = "";
  for (let i = 0; i < 3; i++) {
    f.until("perform");
    const perf = f.pub.performance!;
    const has = rapLineText(perf.lines.flat()).includes("троянда");
    assert.equal(has, perf.feat === "p0");
    if (has) {
      host = perf.author;
      assert.equal(perf.lines.flat().filter((s) => s.f).length > 0, true);
      assert.ok(perf.say.join(" ").includes("троянда"), "голос теж читає підміну");
    }
    if (i < 2) f.until("stage");
  }
  assert.ok(host && host !== "p0");
  f.until("vote");
  const third = f.players.find((p) => p.id !== "p0" && p.id !== host)!.id;
  g.onAction("p0", { type: "vote", author: host });
  g.onAction(third, { type: "vote", author: host });
  f.until("result");
  assert.deepEqual(f.pub.results.find((r) => r.author === host)!.feat, { by: "p0", points: RAP_FEAT_POINTS }, "власний голос гостя не рахується");
  f.until("scores");
  assert.equal(f.scores.p0, RAP_FEAT_POINTS);
});

test("паверпоінтер: питання із залу стає слайдом, автор питання отримує бали", () => {
  const f = fakeContext<PPPublic, PPPrivate>(["А", "Б", "В", "Г"]);
  const g = new PowerpointerGame(f.ctx);
  g.start();
  f.until("present");
  const { speaker, assistant } = f.pub;
  const [x, y] = f.players.map((p) => p.id).filter((id) => id !== speaker && id !== assistant);
  assert.ok(f.priv[x].canAsk && !f.priv[speaker!].canAsk && !f.priv[assistant!].canAsk);
  g.onAction(speaker!, { type: "ask", text: "самому собі" });
  g.onAction(x, { type: "ask", text: "А де туалет?" });
  g.onAction(x, { type: "ask", text: "друге" });
  assert.equal(f.priv[x].question, "А де туалет?");
  const qi = PP_SLIDES.indexOf("question");
  const next = () => {
    f.advance(PP_TIMING.slideMin);
    g.onAction(speaker!, { type: "next" });
  };
  while (f.pub.slideIndex < qi - 1) next();
  const opts = f.priv[assistant!].options;
  assert.equal(opts.filter((o) => o.by === x).length, 1);
  // Запізніле питання заміняє запасне від гри
  g.onAction(y, { type: "ask", text: "Хто це все прибиратиме?" });
  const i = f.priv[assistant!].options.findIndex((o) => o.by === y);
  assert.ok(i >= 0);
  g.onAction(assistant!, { type: "choose", index: i });
  next();
  assert.deepEqual(f.pub.slide, { kind: "question", text: "Хто це все прибиратиме?", by: y });
  assert.equal(f.scores[y], PP_QUESTION_POINTS);
  assert.equal(f.scores[x], undefined);
});

// ---------- Вікторини, слова, «Півні», «Хто я?», пиріг ----------

function make<Pub extends { phase: string }, Priv>(Game: new (ctx: any) => GameInstance, names: string[]) {
  const f = fakeContext<Pub, Priv>(names);
  const game = new Game(f.ctx);
  game.start();
  return { f, game };
}

/** Шлях слова по сітці */
function wordPath(grid: string[], word: string): number[] | null {
  const go = (path: number[]): number[] | null => {
    if (path.length === word.length) return path;
    for (let j = 0; j < grid.length; j++) {
      if (path.includes(j) || grid[j] !== word[path.length] || (path.length && !wordsAdjacent(path.at(-1)!, j))) continue;
      const r = go([...path, j]);
      if (r) return r;
    }
    return null;
  };
  return go([]);
}

test("Бліц-квіз: підказки ✂️ і 👀 — по одній на гру, серія правильних дає бонус", () => {
  const { f, game } = make<QuizPublic, QuizPrivate>(QuizGame, ["Оля", "Петро", "Марта"]);
  const correct = () => (game as unknown as { question: { correct: number } }).question.correct;
  f.until("question");
  game.onAction("p0", { t: "joker", joker: "half" });
  assert.equal(f.priv.p0.cut.length, 2);
  assert.ok(!f.priv.p0.cut.includes(correct()), "правильний варіант не прибираємо");
  assert.ok(!f.priv.p0.jokers.includes("half"));
  game.onAction("p0", { t: "joker", joker: "half" });
  assert.equal(f.priv.p0.cut.length, 2, "вдруге не спрацьовує");
  game.onAction("p1", { t: "joker", joker: "peek" });
  assert.ok(f.priv.p1.peek);
  game.dispose();
});

test("Перегони слів: серія дорожчає, полювання дає бонус першому", () => {
  const { f, game } = make<WordsPublic, WordsPrivate>(WordsGame, ["Оля", "Петро"]);
  f.until("play");
  assert.equal(f.pub.hunt, null);
  f.advance(WORDS_TIMING.huntFirst + 10);
  const prey = f.pub.hunt!.word;
  const path = wordPath(f.pub.grid, prey)!;
  game.onAction("p1", { type: "word", cells: path });
  const caught = f.pub.found.at(-1)!;
  assert.equal(caught.hunt, true);
  assert.equal(caught.points, wordPoints(prey.length) * (caught.gold ? 2 : 1) + WORDS_HUNT_POINTS);
  assert.equal(f.pub.hunt!.by, "p1");
  const next = [...solveGrid(f.pub.grid, commonWords())].find((w) => w.toUpperCase() !== prey)!;
  game.onAction("p1", { type: "word", cells: wordPath(f.pub.grid, next.toUpperCase())! });
  const second = f.pub.found.at(-1)!;
  assert.equal(second.combo, 2);
  assert.equal(second.points, wordPoints(next.length) * (second.gold ? 2 : 1) + wordsComboBonus(2));
  f.advance(WORDS_TIMING.hunt);
  assert.equal(f.pub.hunt, null, "полювання минає");
  game.dispose();
});

test("Крути-верти: відгадка в кишені — таємна, одна на раунд, що раніше, то дорожча", () => {
  const { f, game } = make<WheelPublic, WheelPrivate>(WheelGame, ["Оля", "Петро", "Марта"]);
  f.until("spin");
  const word = (game as unknown as { word: string[] }).word.join("");
  const turn = f.pub.turn!;
  const [a, b] = ["p0", "p1", "p2"].filter((id) => id !== turn);
  game.onAction(turn, { t: "pocket", text: word });
  assert.deepEqual(f.pub.pockets, [], "у свій хід слово називають уголос");
  const closed = f.pub.board.filter((c) => c === null).length;
  game.onAction(a, { t: "pocket", text: word });
  game.onAction(a, { t: "pocket", text: "інше" });
  game.onAction(b, { t: "pocket", text: "маячня" });
  assert.equal(f.priv[a].pocket!.points, closed * WHEEL_POINTS.pocket);
  assert.equal(f.pub.pocketResults.length, 0, "до кінця раунду не видно");
  game.onAction(turn, { t: "solve" });
  game.onAction(turn, { t: "word", text: word });
  f.until("roundEnd");
  assert.deepEqual(f.pub.pocketResults.map((p) => [p.id, p.ok]), [[a, true], [b, false]]);
  assert.equal(f.scores[a], closed * WHEEL_POINTS.pocket);
  game.dispose();
});

test("До перших півнів: дух лякає живого — варіанти зникають, помилка жертви дає духу бали", () => {
  const { f, game } = make<NightPublic, NightPrivate>(NightGame, ["Оля", "Петро", "Марта"]);
  f.until("question");
  (game as unknown as { ghosts: Set<string> }).ghosts.add("p0");
  game.onAction("p1", { type: "haunt", target: "p2" });
  assert.deepEqual(f.pub.haunts, [], "живі не лякають");
  game.onAction("p0", { type: "haunt", target: "p1" });
  assert.equal(f.priv.p1.haunted!.by, "p0");
  game.onAction("p1", { type: "answer", index: 0 });
  assert.equal(f.priv.p1.answer, null, "поки страшно — не відповісти");
  f.advance(NIGHT_TIMING.haunt + 10);
  const q = (game as unknown as { question: { correct: number } }).question;
  game.onAction("p1", { type: "answer", index: (q.correct + 1) % 4 });
  game.onAction("p2", { type: "answer", index: q.correct });
  f.until("reveal");
  assert.equal(f.scores.p0, NIGHT_POINTS.haunt);
  f.until("trialIntro");
  const w = game.wager!();
  if (w) assert.ok(!w.bettors.includes("p1") && w.open);
  game.dispose();
});

test("Хто я?: зал ставить, чи вгадають; своє питання може насмішити", () => {
  const { f, game } = make<WhoamiPublic, WhoamiPrivate>(WhoamiGame, ["Оля", "Петро", "Марта"]);
  f.until("turnIntro");
  const g = f.pub.guesser!;
  const w = game.wager!()!;
  assert.ok(w.open && !w.bettors.includes(g));
  f.until("ask");
  game.onAction(g, { type: "ask", text: "Мене можна їсти ложкою?" });
  assert.deepEqual(game.laughable!()!.authors, [g]);
  assert.equal(game.wager!()!.open, false, "перше питання пролунало — ставки зроблено");
  f.until("ask");
  assert.equal(game.wager!()!.open, false);
  game.onAction(g, { type: "giveup" });
  assert.deepEqual(game.wager!()!.result, ["no"]);
  game.dispose();
});

test("Пиріг: «ще шматочок» — за зростаючі бали, до трьох поспіль", () => {
  const { f, game } = make<PiePublic, PiePrivate>(PieGame, ["Оля", "Петро", "Марта"]);
  f.until("turn");
  const inner = game as unknown as { pie: string[] };
  inner.pie = ["cherry", "cherry", "cherry", "cherry", "cherry", "cracker", "cherry"];
  const by = f.pub.current!;
  game.onAction(by, { type: "eat" });
  f.until("slice");
  assert.equal(f.pub.offer, PIE_MORE_POINTS[0]);
  let want = PIE_CHERRY_POINTS;
  for (const pts of PIE_MORE_POINTS) {
    game.onAction(by, { type: "more" });
    f.until("slice");
    want += PIE_CHERRY_POINTS + pts;
    assert.equal(f.scores[by], want);
  }
  assert.equal(f.pub.offer, null, "більше трьох не можна");
  f.until("turn");
  assert.notEqual(f.pub.current, by);
  const next = f.pub.current!;
  game.onAction(next, { type: "eat" });
  f.until("slice");
  game.onAction(next, { type: "enough" });
  f.until("turn");
  assert.notEqual(f.pub.current, next);
  game.dispose();
});
