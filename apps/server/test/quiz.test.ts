import { test } from "node:test";
import assert from "node:assert/strict";
import { FLASH_THEMES, QUIZ_KITE_FRIED, QUIZ_TWISTS, quizKitePoints, quizSpec, type QuizPhase, type QuizPrivate, type QuizPublic, type QuizTwist } from "@vechirka/shared";
import { QuizGame, QUIZ_TIMING, pickTwists } from "../src/games/quiz/QuizGame.ts";
import { QUIZ_QUESTIONS } from "../src/games/quiz/content.ts";
import { CROWD_QUESTIONS, CROWD_QUESTIONS_ADULT } from "../src/games/quiz/crowd.ts";
import { fakeContext } from "./fakeContext.ts";

type Internals = { question: { correct: number } | null; trap: { window?: { from: number; to: number }; view: { kind: string; ink?: string; startAt: number }; strikeAt?: number } | null };

function setup(names: string[], twists: QuizTwist[] = [], content: { id: string; data: unknown }[] = []) {
  const f = fakeContext<QuizPublic, QuizPrivate>(names, content);
  const game = new QuizGame(f.ctx, twists);
  game.start();
  const inner = game as unknown as Internals;
  return Object.assign(f, { game, inner });
}

type F = ReturnType<typeof setup>;

/** Проходимо гру: на кожне питання відповідає callback; пастки — теж */
function play(f: F, onQuestion: (f: F) => void, onTrap?: (f: F) => void, onBet?: (f: F) => void) {
  const seen: QuizPhase[] = [];
  let lastKey = "";
  for (let i = 0; i < 20_000 && f.pub.phase !== "final"; i++) {
    const key = `${f.pub.phase}-${f.pub.question?.text}-${f.pub.trap?.startAt}`;
    if (key !== lastKey) {
      lastKey = key;
      seen.push(f.pub.phase);
      if (f.pub.phase === "question") onQuestion(f);
      if (f.pub.phase === "trap") onTrap?.(f);
      if (f.pub.phase === "bet") onBet?.(f);
    }
    f.advance(50);
  }
  return seen;
}

test("валідація питань квізу", () => {
  assert.equal(quizSpec.validate({ category: "Г", text: "?", answer: "А", wrong: "Б | В | Г" }).ok, true);
  const two = quizSpec.validate({ category: "Г", text: "?", answer: "А", wrong: "Б | В" });
  assert.equal(two.ok, false);
  const dup = quizSpec.validate({ category: "Г", text: "?", answer: "А", wrong: "а | В | Г" });
  assert.equal(dup.ok, false);
  // Усі вбудовані питання проходять ту саму перевірку, що й імпорт
  for (const q of QUIZ_QUESTIONS) assert.equal(quizSpec.validate({ ...q, note: "" }).ok, true, q.text);
  assert.equal(new Set(QUIZ_QUESTIONS.map((q) => q.text)).size, QUIZ_QUESTIONS.length, "без повторів");
});

test("повна гра: 11 питань, 2 пастки по 3, рахунок двічі, фінал з нагородами", () => {
  const f = setup(["Оля", "Петро"]);
  let questions = 0;
  let crowd = 0;
  const seen = play(f, (f) => {
    questions++;
    if (f.pub.question!.crowd) return void crowd++;
    f.game.onAction("p0", { t: "answer", option: f.inner.question!.correct });
    f.game.onAction("p1", { t: "answer", option: (f.inner.question!.correct + 1) % 4 });
  });
  assert.equal(questions, 11);
  assert.equal(crowd, 2);
  assert.equal(seen.filter((p) => p === "trap").length, 6);
  assert.equal(seen.filter((p) => p === "scores").length, 2);
  assert.equal(seen.filter((p) => p === "roundIntro").length, 5);
  assert.equal(f.pub.phase, "final");
  assert.ok(f.scores.p0 > 9_000, `${f.scores.p0}`);
  // У пастках ніхто нічого не тисне: із двох зміїв обидва згоріли
  assert.equal(f.scores.p1 ?? 0, QUIZ_KITE_FRIED * 2);
  assert.ok(f.pub.awards.some((a) => a.id === "erudite" && a.playerId === "p0"));
  assert.ok(f.pub.awards.some((a) => a.id === "lightning" && a.playerId === "p0"));
});

test("швидкість: миттєва відповідь — 1000, на половині часу — 750; усі відповіли — раніше", () => {
  const f = setup(["А", "Б"]);
  f.until("question");
  const c = f.inner.question!.correct;
  f.game.onAction("p0", { t: "answer", option: c });
  f.game.onAction("p0", { t: "answer", option: (c + 1) % 4 }); // друга відповідь ігнорується
  f.advance(QUIZ_TIMING.question / 2);
  f.game.onAction("p1", { t: "answer", option: c });
  assert.deepEqual(f.pub.done.sort(), ["p0", "p1"]);
  f.advance(QUIZ_TIMING.allDoneGrace + 10);
  assert.equal(f.pub.phase, "reveal");
  assert.equal(f.pub.reveal?.gained.p0, 1000);
  assert.equal(f.pub.reveal?.gained.p1, 750);
  assert.equal(f.pub.reveal?.fastest, "p0");
  assert.deepEqual(f.priv.p1.last, { points: 750, correct: true });
});

test("пастка «Лови»: зарано — штраф, вчасно — бали за порядком, запізно — нуль", () => {
  const f = setup(["А", "Б", "В", "Г"]);
  // Шукаємо пастку «Лови»
  for (let i = 0; i < 3000 && !(f.pub.phase === "trap" && f.pub.trap?.kind === "flash"); i++) {
    if (f.pub.phase === "question") f.game.onAction("p0", { t: "answer", option: 0 });
    f.advance(50);
  }
  const w = f.inner.trap!.window!;
  const now = () => f.ctx.now();
  f.game.onAction("p0", { t: "press" }); // ще до появи цілі
  assert.equal(f.priv.p0.pressed, "early");
  f.advance(w.from - now() + 10);
  f.game.onAction("p1", { t: "press" });
  f.advance(20);
  f.game.onAction("p2", { t: "press" });
  f.advance(w.to - now() + 50);
  f.game.onAction("p3", { t: "press" });
  assert.equal(f.priv.p3.pressed, "late");
  f.until("trapReveal");
  const r = f.pub.trapResult!;
  assert.deepEqual(r.order, ["p1", "p2"]);
  assert.deepEqual(r.failed, ["p0"]);
  assert.deepEqual(r.late, ["p3"]);
  assert.equal(r.gained.p0, -300);
  assert.equal(r.gained.p1, 500);
  assert.equal(r.gained.p2, 400);
});

test("пастка «Колір, а не слово»: правильний колір чорнила — бали, колір слова — штраф", () => {
  const f = setup(["А", "Б"]);
  for (let i = 0; i < 3000 && !(f.pub.phase === "trap" && f.pub.trap?.kind === "stroop"); i++) f.advance(50);
  const t = f.pub.trap!;
  assert.equal(t.kind, "stroop");
  if (t.kind !== "stroop") return;
  assert.notEqual(t.word, t.ink);
  f.advance(t.startAt - f.ctx.now() + 1);
  f.game.onAction("p0", { t: "color", color: t.ink });
  f.game.onAction("p1", { t: "color", color: t.word });
  f.advance(QUIZ_TIMING.allDoneGrace + 10);
  assert.equal(f.pub.phase, "trapReveal");
  assert.ok(f.pub.trapResult!.gained.p0 >= 490);
  assert.equal(f.pub.trapResult!.gained.p1, -200);
});

test("фішечка «Ва-банк»: ставка множить виграш і забирає бали при помилці", () => {
  const f = setup(["А", "Б", "В"], ["bet"]);
  let betSeen = false;
  play(
    f,
    (f) => {
      if (f.pub.round.kind !== "final") return;
      f.game.onAction("p0", { t: "answer", option: f.inner.question!.correct });
      f.game.onAction("p1", { t: "answer", option: (f.inner.question!.correct + 1) % 4 });
    },
    undefined,
    (f) => {
      betSeen = true;
      f.game.onAction("p0", { t: "bet", level: 3 });
      f.game.onAction("p1", { t: "bet", level: 3 });
      f.game.onAction("p2", { t: "bet", level: 2 }); // не відповість — теж програш
    },
  );
  assert.ok(betSeen);
  const kites = QUIZ_KITE_FRIED * 2;
  assert.equal(f.scores.p0, 6000 + kites, "миттєва відповідь ×2 (фінал) ×3 (ва-банк)");
  assert.equal(f.scores.p1, -2000 + kites);
  assert.equal(f.scores.p2, -1000 + kites);
  assert.ok(f.pub.awards.some((a) => a.id === "allin" && a.playerId === "p0"));
});

test("фішечки «Крадіжка», «Тягар лідера», «Перемішка», «Пам'ять», «Золоте»", () => {
  for (const twist of ["theft", "leader", "shuffle", "memory", "golden"] as QuizTwist[]) {
    const f = setup(["А", "Б", "В"], [twist]);
    let hit = false;
    play(f, (f) => {
      const q = f.pub.question!;
      const c = f.inner.question!.correct;
      if (q.twist === twist) {
        hit = true;
        if (twist === "leader") {
          assert.ok(q.handicapped.length > 0);
          assert.equal(f.priv[q.handicapped[0]].handicap, true);
        }
        if (twist === "shuffle") assert.deepEqual([...f.priv.p0.order].sort(), [0, 1, 2, 3]);
        if (twist === "memory") assert.ok(q.hideAt && q.hideAt > f.ctx.now());
        if (twist === "golden") assert.equal(q.multiplier, 3 * f.pub.round.multiplier);
        if (twist === "theft") {
          // p2 найшвидший і правильний; лідер p0 втрачає 300
          f.game.onAction("p2", { t: "answer", option: c });
          f.advance(10);
          f.game.onAction("p0", { t: "answer", option: c });
          f.game.onAction("p1", { t: "answer", option: (c + 1) % 4 });
          f.advance(QUIZ_TIMING.allDoneGrace + 10);
          assert.equal(f.pub.phase, "reveal");
          assert.deepEqual(f.pub.reveal!.theft, { from: "p0", to: "p2", amount: 300 });
          return;
        }
      }
      // p0 завжди лідирує
      f.game.onAction("p0", { t: "answer", option: c });
    });
    assert.ok(hit, `фішечка ${twist} не трапилась`);
  }
});

test("розподіл фішечок: від 1 до 3 на гру, кожна трапляється, але не в кожній грі", () => {
  let seed = 3;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const counts = new Map<QuizTwist, number>();
  const sizes = new Set<number>();
  for (let i = 0; i < 400; i++) {
    const t = pickTwists(rnd);
    sizes.add(t.length);
    for (const x of t) counts.set(x, (counts.get(x) ?? 0) + 1);
  }
  assert.deepEqual([...sizes].sort(), [1, 2, 3]);
  for (const t of Object.keys(QUIZ_TWISTS) as QuizTwist[]) {
    const share = (counts.get(t) ?? 0) / 400;
    assert.ok(share > 0.15 && share < 0.4, `${t}: ${share}`);
  }
});

test("контент з бази має пріоритет над вбудованим", () => {
  const content = Array.from({ length: 12 }, (_, i) => ({
    id: `db${i}`,
    data: { category: "Тест", text: `Питання з бази ${i}?`, answer: "так", wrong: ["ні", "можливо", "не знаю"], note: "" },
  }));
  const f = setup(["А", "Б"], [], content);
  f.until("question");
  assert.match(f.pub.question!.text, /Питання з бази/);
  assert.ok(f.pub.question!.options.includes("так"));
});

test("питання про компанію: варіанти — гравці, бали тим, хто збігся з більшістю", () => {
  const f = setup(["Оля", "Петро", "Іван"]);
  let n = 0;
  for (let i = 0; i < 4000 && n < 2; i++) {
    f.advance(50);
    if (f.pub.phase !== "question" || !f.pub.question?.crowd) continue;
    n++;
    const q = f.pub.question;
    for (const name of ["Оля", "Петро", "Іван"]) assert.ok(q.options.includes(name));
    assert.equal(new Set(q.options).size, 4);
    assert.ok(!f.priv.p0.jokers.includes("half"), "половинити нічого");
    f.game.onAction("p0", { t: "answer", option: 1 });
    f.game.onAction("p1", { t: "answer", option: 1 });
    f.game.onAction("p2", { t: "answer", option: n === 1 ? 3 : 1 });
    f.advance(QUIZ_TIMING.allDoneGrace + 10);
    const r = f.pub.reveal!;
    assert.deepEqual(r.right, [1]);
    assert.deepEqual(r.gained, n === 1 ? { p0: 800, p1: 800 } : { p0: 1600, p1: 1600, p2: 1600 });
    assert.equal(r.fastest, null);
  }
  assert.equal(n, 2);
});

test("питання про компанію: ніхто не змовився — правильного немає", () => {
  const f = setup(["Оля", "Петро"]);
  for (let i = 0; i < 4000 && !(f.pub.phase === "question" && f.pub.question?.crowd); i++) f.advance(50);
  f.game.onAction("p0", { t: "answer", option: 0 });
  f.game.onAction("p1", { t: "answer", option: 1 });
  f.advance(QUIZ_TIMING.allDoneGrace + 10);
  assert.deepEqual(f.pub.reveal!.right, []);
  assert.equal(f.pub.reveal!.correct, -1);
  assert.deepEqual(f.pub.reveal!.gained, {});
});

const toKite = (f: F) => {
  for (let i = 0; i < 6000 && !(f.pub.phase === "trap" && f.pub.trap?.kind === "kite"); i++) f.advance(50);
  const t = f.pub.trap!;
  assert.equal(t.kind, "kite");
  return t as Extract<typeof t, { kind: "kite" }>;
};

test("пастка «Змій»: що вище змотано, то більше балів; хто не встиг — підсмажився", () => {
  const f = setup(["А", "Б", "В"]);
  const t = toKite(f);
  assert.equal(f.pub.timer, null, "таймер не видає, коли вдарить");
  assert.ok(!JSON.stringify([f.pub, f.priv]).includes(String(f.inner.trap!.strikeAt)), "мить удару не потрапляє на телефони");
  f.game.onAction("p0", { t: "press" }); // ще не злетів
  assert.equal(f.priv.p0.pressed, "none");
  f.advance(t.startAt - f.ctx.now() + 1000);
  f.game.onAction("p0", { t: "press" });
  f.advance(1000);
  f.game.onAction("p1", { t: "press" });
  assert.deepEqual(f.pub.pulled, { p0: 1000, p1: 2000 });
  f.until("trapReveal");
  const r = f.pub.trapResult!;
  assert.deepEqual(r.order, ["p1", "p0"], "вищий — перший");
  assert.deepEqual(r.failed, ["p2"]);
  assert.equal(r.gained.p1, quizKitePoints(2000 / t.fullMs));
  assert.ok(r.gained.p1 > r.gained.p0);
  assert.equal(r.gained.p2, QUIZ_KITE_FRIED);
  assert.ok(r.struckAt! >= QUIZ_TIMING.kiteMin && r.struckAt! <= QUIZ_TIMING.kiteMax);
});

test("пастка «Змій»: усі змотали — блискавка нікого не чекає", () => {
  const f = setup(["А", "Б"]);
  const t = toKite(f);
  f.advance(t.startAt - f.ctx.now() + 500);
  f.game.onAction("p0", { t: "press" });
  f.game.onAction("p1", { t: "press" });
  f.advance(QUIZ_TIMING.allDoneGrace + 10);
  assert.equal(f.pub.phase, "trapReveal");
  assert.equal(f.pub.trapResult!.struckAt, null);
  assert.deepEqual(f.pub.trapResult!.failed, []);
});

test("у цілі «Лови» є двійник, а питання про компанію не повторюються", () => {
  for (const t of FLASH_THEMES) {
    const [shape] = t.target.split(":");
    assert.ok(t.decoys.some((d) => d.startsWith(`${shape}:`)), t.id);
    assert.ok(!(t.decoys as readonly string[]).includes(t.target));
  }
  const all = [...CROWD_QUESTIONS, ...CROWD_QUESTIONS_ADULT];
  assert.equal(new Set(all).size, all.length);
  assert.ok(all.every((q) => q.endsWith("?") && q.length <= 80), all.filter((q) => q.length > 80).join("|"));
});
