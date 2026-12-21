import { test } from "node:test";
import assert from "node:assert/strict";
import {
  WHO_BASE_POINTS,
  WHO_DECK_PEOPLE,
  WHO_DECK_THINGS,
  WHO_HINT_COST,
  WHO_QUESTION_COST,
  WHO_TEAM_POINTS,
  WHO_TELEPATH_BONUS,
  type WhoamiPrivate,
  type WhoamiPublic,
} from "@vechirka/shared";
import { WHO_BLITZ_QUESTIONS, WHO_MAX_QUESTIONS, WhoamiGame, whoMatches, whoVerdict } from "../src/games/whoami/WhoamiGame.ts";
import { WHO_PEOPLE, WHO_THINGS, deckAnswer } from "../src/games/whoami/content.ts";
import { fakeContext } from "./fakeContext.ts";

function setup(names = ["Оля", "Петро", "Іван", "Марта"], mode = "stars", seed = 0) {
  const t = fakeContext<WhoamiPublic, WhoamiPrivate>(names);
  t.ctx.mode = mode;
  if (seed) {
    let x = seed;
    t.ctx.random = () => (x = (x * 16807) % 2147483647) / 2147483647;
  }
  const game = new WhoamiGame(t.ctx);
  game.start();
  return Object.assign(t, { game });
}

const card = (t: ReturnType<typeof setup>) => {
  const someone = t.players.find((p) => p.id !== t.pub.guesser)!;
  return t.priv[someone.id].secret!;
};

/** Усі в залі відповідають однаково */
function answerAll(t: ReturnType<typeof setup>, vote: "yes" | "no" | "partly" | "unknown") {
  for (const id of t.pub.answerers) t.game.onAction(id, { type: "answer", vote });
}

test("бібліотека: унікальні id, ознаки лише з колоди, аліаси не порожні", () => {
  const check = (cards: typeof WHO_PEOPLE, deck: typeof WHO_DECK_PEOPLE) => {
    const tags = new Set(deck.map((q) => q.id));
    assert.equal(new Set(cards.map((c) => c.id)).size, cards.length);
    for (const c of cards) {
      for (const tag of [...c.yes, ...c.partly]) assert.ok(tags.has(tag), `${c.name}: невідома ознака ${tag}`);
      assert.ok(c.aliases.every((a) => a.length > 0), c.name);
    }
  };
  check(WHO_PEOPLE, WHO_DECK_PEOPLE);
  check(WHO_THINGS, WHO_DECK_THINGS);
  assert.ok(WHO_PEOPLE.length >= 60 && WHO_THINGS.length >= 50);
  const potter = WHO_PEOPLE.find((c) => c.name === "Гаррі Поттер")!;
  assert.equal(deckAnswer(potter, "magic"), "yes");
  assert.equal(deckAnswer(potter, "real"), "no");
  assert.equal(deckAnswer(potter, "alive"), "unknown", "вигаданий персонаж: живий чи ні — не знаємо");
  const sikorsky = WHO_PEOPLE.find((c) => c.name === "Ігор Сікорський")!;
  assert.equal(deckAnswer(sikorsky, "old"), "partly");
  assert.equal(deckAnswer(sikorsky, "alive"), "no");
});

test("вгадування: аліаси, описки, «я …», назва всередині", () => {
  const names = ["Тарас Шевченко", "кобзар"];
  assert.ok(whoMatches(names, "Тарас Шевченко"));
  assert.ok(whoMatches(names, "я тарас шевченко!"));
  assert.ok(whoMatches(names, "Тарас Шевченк"));
  assert.ok(whoMatches(names, "Кобзар"));
  assert.ok(whoMatches(names, "Може, я той самий тарас шевченко"));
  assert.ok(!whoMatches(names, "Іван Франко"));
  assert.ok(!whoMatches(names, "я"));
  assert.ok(whoMatches(["Хом'як", "хомяк"], "хомʼяк"));
});

test("підсумок залу: більшість, «розділились», «не знаю» не рахується", () => {
  assert.equal(whoVerdict(["yes", "yes", "no"]), "yes");
  assert.equal(whoVerdict(["yes", "no"]), "split");
  assert.equal(whoVerdict(["yes", "partly"]), "partly");
  assert.equal(whoVerdict(["unknown", "unknown"]), "unknown");
  assert.equal(whoVerdict(["unknown", "no"]), "no");
});

test("хід: той, хто вгадує, не бачить себе; зал бачить; питання → відповідь → досьє", () => {
  const t = setup();
  t.until("turnIntro");
  const g = t.pub.guesser!;
  assert.equal(t.priv[g].role, "guesser");
  assert.equal(t.priv[g].secret, null, "себе не видно");
  for (const id of t.pub.answerers) assert.ok(t.priv[id].secret?.name);
  assert.equal(JSON.stringify(t.pub).includes(card(t).name), false, "на ТВ імені немає");
  t.until("ask");
  t.game.onAction(g, { type: "ask", deck: "human" });
  assert.equal(t.pub.phase, "answer");
  assert.equal(t.pub.current?.text, "Я людина?");
  answerAll(t, "yes");
  t.advance(1000);
  assert.equal(t.pub.phase, "answered");
  const q = t.pub.log[0];
  assert.ok(q.type === "q" && q.verdict === "yes" && Object.keys(q.votes).length === 3);
  assert.equal(t.pub.questionsLeft, WHO_MAX_QUESTIONS - 1);
  t.until("ask");
  // Своє питання: знак питання додається сам, повтор позначається
  t.game.onAction(g, { type: "ask", text: "я людина" });
  answerAll(t, "yes");
  t.advance(1000);
  const q2 = t.pub.log[1];
  assert.ok(q2.type === "q" && q2.text === "Я людина?" && q2.repeat);
});

test("вгадав за 2 питання з підказкою: бали гравцю й залу, телепат", () => {
  const t = setup();
  t.until("ask");
  const g = t.pub.guesser!;
  const name = card(t).name;
  for (let i = 0; i < 2; i++) {
    t.game.onAction(g, { type: "ask", text: `Питання номер ${i}` });
    answerAll(t, "no");
    t.until("ask");
  }
  t.game.onAction(g, { type: "hint" });
  assert.equal(t.pub.hints.length, 1);
  t.game.onAction(g, { type: "guess", text: "Хтось зовсім інший" });
  assert.equal(t.pub.phase, "ask", "хибна здогадка — гра триває");
  assert.equal(t.pub.questionsLeft, WHO_MAX_QUESTIONS - 3, "хибна здогадка коштує питання");
  t.game.onAction(g, { type: "guess", text: name });
  assert.equal(t.pub.phase, "reveal");
  const r = t.pub.reveal!;
  assert.ok(r.ok && r.name === name && r.questions === 3);
  const expected = (WHO_BASE_POINTS - 3 * WHO_QUESTION_COST - WHO_HINT_COST + WHO_TELEPATH_BONUS) * t.pub.multiplier;
  assert.equal(r.points, expected);
  assert.equal(t.scores[g], expected);
  for (const id of t.pub.answerers) assert.equal(t.scores[id], WHO_TEAM_POINTS);
});

test("здача, мовчання й кінець питань завершують хід; гра доходить до фіналу", () => {
  const t = setup(["Оля", "Петро", "Іван"]);
  assert.equal(t.pub.totalTurns, 6, "троє — по два заходи");
  t.until("ask");
  const first = t.pub.guesser!;
  t.game.onAction(first, { type: "giveup" });
  assert.ok(t.pub.reveal?.gaveUp && !t.pub.reveal.ok);
  assert.equal(t.scores[first] ?? 0, 0);
  // Далі всі мовчать: питання згоряють, ходи закінчуються самі
  t.until("ask");
  t.until("reveal");
  assert.ok(!t.pub.reveal!.ok);
  assert.equal(t.pub.reveal!.questions, 2, "двічі промовчав — хід закінчено");
  t.until("final");
  assert.equal(t.pub.history.length, 6);
});

test("брехун у залі: його можна викрити, викритий не впливає на відповідь", () => {
  for (let seed = 0; seed < 40; seed++) {
    const t = setup(["Оля", "Петро", "Іван", "Марта", "Тарас"], "stars", 1000 + seed * 7919);
    // Шукаємо хід з брехуном
    let found = false;
    for (let k = 0; k < 5 && !found; k++) {
      t.until("ask");
      if (t.pub.twist?.id === "liar") found = true;
      else t.game.onAction(t.pub.guesser!, { type: "giveup" });
      if (!found && t.pub.phase === "reveal") t.until("turnIntro");
    }
    if (!found) continue;
    const g = t.pub.guesser!;
    const liar = t.pub.answerers.find((id) => t.priv[id].liar)!;
    assert.ok(liar, "брехун знає про себе");
    assert.equal(t.pub.answerers.filter((id) => t.priv[id].liar).length, 1);
    const honest = t.pub.answerers.find((id) => id !== liar)!;
    t.game.onAction(g, { type: "accuse", target: honest });
    assert.ok(t.pub.accused);
    t.game.onAction(g, { type: "accuse", target: liar });
    assert.ok(t.pub.log.filter((l) => l.type === "accuse").length === 1, "виклик лише один");
    return;
  }
  assert.fail("за 40 спроб не трапився брехун");
});

test("«Від друзів»: кожен загадує сусіду, свого персонажа не бачиш; вигаданого вирішує зал", () => {
  const t = setup(["Оля", "Петро", "Іван"], "friends");
  t.until("write");
  const targets = t.players.map((p) => t.priv[p.id].write!.target);
  assert.equal(new Set(targets).size, 3);
  assert.ok(t.players.every((p) => t.priv[p.id].write!.target !== p.id), "собі не загадують");
  for (const p of t.players) t.game.onAction(p.id, { type: "write", text: p.name === "Оля" ? "Гаррі Поттер" : `Сусід ${p.name} з п'ятого поверху` });
  t.until("ask");
  const g = t.pub.guesser!;
  const secret = card(t);
  if (secret.id) {
    assert.equal(secret.name, "Гаррі Поттер", "відомого персонажа впізнали в бібліотеці");
    t.game.onAction(g, { type: "guess", text: "Гаррі Поттер" });
    assert.ok(t.pub.reveal?.ok);
  } else {
    t.game.onAction(g, { type: "guess", text: "якийсь сусід" });
    assert.equal(t.pub.phase, "judge");
    assert.equal(t.pub.judge?.guess, "якийсь сусід");
    for (const id of t.pub.answerers) t.game.onAction(id, { type: "judge", ok: true });
    t.advance(1000);
    assert.ok(t.pub.reveal?.ok, "зал зарахував");
    assert.ok(t.pub.reveal?.author, "видно, хто загадав");
  }
});
