import { test } from "node:test";
import assert from "node:assert/strict";
import { BLUFF_LAUGH, BLUFF_LIE_MAX, CONTENT_SPECS, isNumberAnswer, type BluffPrivate, type BluffPublic } from "@vechirka/shared";
import { BluffGame, BLUFF_ROUNDS, BLUFF_TIMING, POINTS_FOOLED, POINTS_TRUTH } from "../src/games/bluff/BluffGame.ts";
import { BLUFF_QUESTIONS } from "../src/games/bluff/content.ts";
import { BLUFF_WORDS, BLUFF_WORDS_ADULT } from "../src/games/bluff/words.ts";
import { ADULT_SEEDS } from "../src/content/adult.ts";
import { ADULT_HOT_SEEDS } from "../src/content/adultHot.ts";
import { normalizeAnswer } from "../src/games/util.ts";
import type { GameContext, GamePlayer } from "../src/games/types.ts";

/** Тестовий контекст з керованим годинником */
function setup(names = ["Оля", "Петро", "Іван"]) {
  let now = 1_000_000;
  let timers: { at: number; fn: () => void; id: number }[] = [];
  let nextId = 0;
  const players: GamePlayer[] = names.map((n, i) => ({ id: `p${i}`, name: n, avatar: i, connected: true }));
  const scores: Record<string, number> = {};
  const priv: Record<string, BluffPrivate> = {};
  let pub!: BluffPublic;
  let seed = 42;
  const ctx: GameContext<BluffPublic, BluffPrivate> = {
    players: () => players,
    setPublic: (v) => (pub = structuredClone(v)),
    setPrivate: (id, v) => (priv[id] = structuredClone(v)),
    addScore: (id, pts) => (scores[id] = (scores[id] ?? 0) + pts),
    schedule: (ms, fn) => {
      const id = nextId++;
      timers.push({ at: now + ms, fn, id });
      return () => (timers = timers.filter((t) => t.id !== id));
    },
    now: () => now,
    random: () => ((seed = (seed * 16807) % 2147483647) / 2147483647),
    usedContent: new Set(),
    content: () => [],
    every: () => () => {},
    stream: () => {},
  };
  /** Прокрутити час уперед, виконуючи таймери */
  function advance(ms: number) {
    const target = now + ms;
    for (;;) {
      timers.sort((a, b) => a.at - b.at);
      const t = timers[0];
      if (!t || t.at > target) break;
      timers.shift();
      now = t.at;
      t.fn();
    }
    now = target;
  }
  /** Прокручувати, поки не настане фаза */
  function until(phase: BluffPublic["phase"]) {
    for (let i = 0; i < 1000 && pub.phase !== phase; i++) advance(500);
    assert.equal(pub.phase, phase);
  }
  const game = new BluffGame(ctx);
  return { game, ctx, players, scores, priv, get pub() { return pub; }, advance, until };
}

function answerOf(t: ReturnType<typeof setup>) {
  return [...BLUFF_QUESTIONS, ...BLUFF_WORDS, ...BLUFF_WORDS_ADULT].find((q) => q.text === t.pub.question!.text)!;
}

test("повний цикл питання: брехня, вибір, підрахунок очок", () => {
  const t = setup();
  t.game.start();
  assert.equal(t.pub.phase, "intro");
  t.until("write");
  assert.equal(t.pub.round, 1);
  assert.ok(t.pub.question!.text.includes("______"));
  const q = answerOf(t);

  // Брехня, що збігається з правдою, не приймається
  t.game.onAction("p0", { type: "lie", text: `  ${q.answer.toUpperCase()}! ` });
  assert.match(t.priv.p0.error!, /правда/);
  assert.deepEqual(t.pub.done, []);

  t.game.onAction("p0", { type: "lie", text: "Брехня Олі" });
  t.game.onAction("p1", { type: "lie", text: "брехня олі" }); // та сама брехня — об'єднується
  t.game.onAction("p2", { type: "lie", text: "Брехня Івана" });
  assert.equal(t.pub.phase, "write");
  t.advance(BLUFF_TIMING.allDoneGrace); // усі відповіли — фаза закінчується без очікування таймера
  assert.equal(t.pub.phase, "choose");

  // 2 унікальні брехні + правда + 1 брехня від гри = 4
  assert.equal(t.pub.options.length, 4);
  const olia = t.priv.p0.myOptionId!;
  assert.equal(t.priv.p1.myOptionId, olia);
  const truth = t.pub.options.find((o) => o.text === q.answer)!;
  const ivan = t.priv.p2.myOptionId!;

  // Свою брехню обрати не можна
  t.game.onAction("p0", { type: "choose", optionId: olia });
  assert.equal(t.priv.p0.myChoice, null);

  t.game.onAction("p0", { type: "choose", optionId: truth.id });
  t.game.onAction("p1", { type: "choose", optionId: ivan });
  t.game.onAction("p2", { type: "choose", optionId: olia });
  t.advance(BLUFF_TIMING.allDoneGrace);
  assert.equal(t.pub.phase, "choose", "лишається мить на «Регочу!»");
  t.advance(BLUFF_TIMING.laughGrace);
  assert.equal(t.pub.phase, "reveal");

  const steps = t.pub.reveal!.steps;
  assert.equal(steps.at(-1)!.isTruth, true, "правда показується останньою");
  assert.deepEqual(steps.at(-1)!.choosers, ["p0"]);
  const oliaStep = steps.find((s) => s.optionId === olia)!;
  assert.deepEqual(oliaStep.authors.sort(), ["p0", "p1"]);

  t.until("scores");
  // Оля: правда (1000) + обдурила Івана (500). Петро: співавтор брехні (500). Іван: обдурив Петра (500).
  assert.deepEqual(t.scores, { p0: POINTS_TRUTH + POINTS_FOOLED, p1: POINTS_FOOLED, p2: POINTS_FOOLED });
  assert.deepEqual(t.pub.gained, t.scores);
});

test("таймер: без відповідей гра йде далі, брехня від гри заповнює варіанти", () => {
  const t = setup();
  t.game.start();
  t.until("write");
  t.game.onAction("p0", { type: "lie", text: "щось" });
  t.advance(BLUFF_TIMING.write);
  assert.equal(t.pub.phase, "choose");
  assert.equal(t.pub.options.length, 4);
  t.advance(BLUFF_TIMING.choose);
  assert.equal(t.pub.phase, "reveal");
  // Ніхто нічого не обрав — показується лише правда
  assert.equal(t.pub.reveal!.steps.length, 1);
});

test("відключений гравець не затримує фазу", () => {
  const t = setup();
  t.game.start();
  t.until("write");
  t.players[2].connected = false;
  t.game.onConnectionChange();
  t.game.onAction("p0", { type: "lie", text: "а" });
  t.game.onAction("p1", { type: "lie", text: "б" });
  t.advance(BLUFF_TIMING.allDoneGrace);
  assert.equal(t.pub.phase, "choose");
});

test("три раунди з множниками і фінал; питання не повторюються", () => {
  const t = setup();
  t.game.start();
  const seen = new Set<string>();
  const total = BLUFF_ROUNDS.reduce((a, b) => a + b, 0);
  for (let i = 0; i < total; i++) {
    t.until("write");
    seen.add(t.pub.question!.text);
    const expectedRound = i < BLUFF_ROUNDS[0] ? 1 : i < BLUFF_ROUNDS[0] + BLUFF_ROUNDS[1] ? 2 : 3;
    assert.equal(t.pub.round, expectedRound);
    assert.equal(t.pub.multiplier, expectedRound);
    assert.equal(!!t.pub.question!.word, expectedRound === 2, "другий раунд — дивні слова");
    t.advance(BLUFF_TIMING.write);
    t.until("choose");
    t.game.onAction("p0", { type: "choose", optionId: t.pub.options.find((o) => o.text === answerOf(t).answer)!.id });
    t.advance(BLUFF_TIMING.choose);
    t.until("scores");
  }
  t.until("final");
  assert.equal(seen.size, total);
  // p0 щоразу вгадував правду: 3×1000 + 3×2000 + 1×3000
  assert.equal(t.scores.p0, 12_000);
  assert.equal(t.pub.timer, null);
  assert.equal(t.ctx.usedContent.size, total);
});

test("наступна гра в тій самій кімнаті бере нові питання", () => {
  const t = setup();
  t.game.start();
  const first = new Set(t.ctx.usedContent);
  const t2 = new BluffGame(t.ctx);
  t2.start();
  const second = [...t.ctx.usedContent].filter((id) => !first.has(id));
  assert.equal(second.length, first.size);
});

test("особистий результат і нагороди", () => {
  const t = setup();
  t.game.start();
  t.until("write");
  t.game.onAction("p0", { type: "lie", text: "Олина" });
  t.game.onAction("p1", { type: "lie", text: "Петрова" });
  t.game.onAction("p2", { type: "lie", text: "Іванова" });
  t.advance(BLUFF_TIMING.allDoneGrace);
  const truth = t.pub.options.find((o) => o.text === answerOf(t).answer)!;
  t.game.onAction("p0", { type: "choose", optionId: truth.id });
  t.game.onAction("p1", { type: "choose", optionId: t.priv.p0.myOptionId! });
  t.game.onAction("p2", { type: "choose", optionId: t.priv.p0.myOptionId! });
  t.advance(BLUFF_TIMING.allDoneGrace);
  assert.equal(t.pub.phase, "choose", "лишається мить на «Регочу!»");
  t.advance(BLUFF_TIMING.laughGrace);
  assert.equal(t.pub.phase, "reveal");
  assert.deepEqual(t.priv.p0.result, { gained: 1000 + 1000, foundTruth: true, pickedAuthors: [], pickedHouse: false, sure: false, fooledCount: 2, laughs: 0 });
  assert.deepEqual(t.priv.p1.result!.pickedAuthors, ["p0"]);
  t.until("scores");
  assert.ok(t.priv.p1.result);
  t.until("final");
  const ids = Object.fromEntries(t.pub.awards.map((a) => [a.id, a.playerId]));
  assert.equal(ids.liar, "p0");
  assert.equal(ids.detective, "p0");
  assert.ok(["p1", "p2"].includes(ids.gullible));
  assert.equal(t.priv.p0.result, null);
});

/** Доводить до вибору: кожен збрехав своє */
function toChoose(t: ReturnType<typeof setup>) {
  t.game.start();
  t.until("write");
  for (const p of t.players) t.game.onAction(p.id, { type: "lie", text: `Байка ${p.id}` });
  t.advance(BLUFF_TIMING.allDoneGrace);
  assert.equal(t.pub.phase, "choose");
}

test("«Регочу!»: бали авторові навіть без жодної жертви; своє не рахується, повторно — знімає", () => {
  const t = setup();
  toChoose(t);
  const truth = t.pub.options.find((o) => o.text === answerOf(t).answer)!.id;
  const own = t.priv.p0.myOptionId!;
  t.game.onAction("p0", { type: "laugh", optionId: own });
  assert.equal(t.priv.p0.myLaugh, null);
  t.game.onAction("p1", { type: "laugh", optionId: own });
  t.game.onAction("p1", { type: "laugh", optionId: own });
  assert.equal(t.priv.p1.myLaugh, null);
  t.game.onAction("p1", { type: "laugh", optionId: own });
  t.game.onAction("p2", { type: "laugh", optionId: own });
  t.game.onAction("p0", { type: "laugh", optionId: truth });
  for (const p of t.players) t.game.onAction(p.id, { type: "choose", optionId: truth });
  t.advance(BLUFF_TIMING.allDoneGrace);
  assert.equal(t.pub.phase, "reveal", "усі клюнули й посміялись — чекати нема чого");
  const step = t.pub.reveal!.steps[0];
  assert.equal(step.optionId, own);
  assert.deepEqual(step.choosers, []);
  assert.deepEqual(step.laughs.sort(), ["p1", "p2"]);
  assert.equal(step.points.p0, 2 * BLUFF_LAUGH);
  assert.deepEqual(t.pub.reveal!.steps.at(-1)!.laughs, ["p0"]);
  t.until("scores");
  assert.equal(t.scores.p0, POINTS_TRUTH + 2 * BLUFF_LAUGH);
});

test("позичена наживка: раз на гру, у двох гравців різна, правдою не буває", () => {
  const t = setup();
  t.game.start();
  t.until("write");
  const q = answerOf(t);
  t.game.onAction("p0", { type: "hint" });
  t.game.onAction("p1", { type: "hint" });
  const [a, b] = [t.priv.p0.hint!, t.priv.p1.hint!];
  assert.ok(q.decoys.includes(a) && q.decoys.includes(b) && a !== b);
  assert.equal(t.priv.p0.hintLeft, false);
  t.game.onAction("p0", { type: "hint" });
  assert.equal(t.priv.p0.hint, a);
  t.game.onAction("p0", { type: "lie", text: a });
  t.advance(BLUFF_TIMING.write);
  assert.equal(t.pub.options.filter((o) => o.text === a).length, 1, "позичене не дублюється брехнею від гри");
  assert.ok(t.priv.p0.myOptionId);
});

test("словник: тлумачення вміщаються, наживка не збігається з правдою", () => {
  const seen = new Set<string>();
  for (const w of [...BLUFF_WORDS, ...BLUFF_WORDS_ADULT, ...BLUFF_QUESTIONS]) {
    assert.ok(!seen.has(w.id) && seen.add(w.id), w.id);
    assert.equal(w.text.split("______").length, 2, w.text);
    assert.ok([w.answer, ...w.decoys].every((x) => x.length <= BLUFF_LIE_MAX), w.text);
    const truths = [w.answer, ...w.accept].map((x) => x.toLowerCase());
    assert.ok(w.decoys.length >= 3 && w.decoys.every((d) => !truths.includes(d.toLowerCase())), w.text);
  }
});

test("Вигадай: жодне питання не має відповіді-числа чи відсотка", () => {
  const adult = [...ADULT_SEEDS, ...ADULT_HOT_SEEDS].filter((s) => s.game === "bluff").flatMap((s) => s.items.map((i) => ({ id: i.id, ...(i.data as { answer: string; decoys: string[] }) })));
  assert.ok(adult.length > 20);
  for (const q of [...BLUFF_QUESTIONS, ...BLUFF_WORDS, ...BLUFF_WORDS_ADULT, ...adult]) for (const x of [q.answer, ...q.decoys]) assert.ok(!isNumberAnswer(x), `${q.id}: ${x}`);
  for (const x of ["3", "22", "2,7", "70%", "70 %", "1710-го року", "три", "Тридцять вісім", "близько 22 годин", "п’ятнадцять", "півгодини", "третину", "сорок відсотків", "2,7 мільйона доларів", "5–7", "двічі", "три рази", "сто років", "-40 °C", "чверть"]) assert.ok(isNumberAnswer(x), x);
  for (const x of ["LEGO", "Боїнг 747", "одне одного", "рік", "три поросята", "сім'я", "двоє футболістів", "стоматолог", "метро", "століття", "трикутник", "День бабака", "літак"]) assert.ok(!isNumberAnswer(x), x);
});

test("Вигадай: вбудовані факти проходять перевірку адмінки, без повторів, а брехня не збігається з правдою", () => {
  const adult = [...ADULT_SEEDS, ...ADULT_HOT_SEEDS].filter((s) => s.game === "bluff").flatMap((s) => s.items);
  const all = [...BLUFF_QUESTIONS.map(({ id, ...data }) => ({ id, data: { ...data, note: "" } as Record<string, unknown> })), ...adult];
  assert.ok(BLUFF_QUESTIONS.length >= 160 && adult.length >= 35 && BLUFF_WORDS.length >= 55);
  for (const { id, data } of all) {
    const v = CONTENT_SPECS.bluff.validate(data);
    assert.ok(v.ok, `${id}: ${v.ok ? "" : v.error}`);
    const d = data as unknown as { answer: string; accept: string[]; decoys: string[] };
    assert.ok(d.decoys.length >= 3, id);
    const truth = [d.answer, ...d.accept].map(normalizeAnswer);
    for (const x of d.decoys) assert.ok(!truth.includes(normalizeAnswer(x)), `${id}: ${x}`);
  }
  assert.equal(new Set(all.map((q) => q.id)).size, all.length);
  assert.equal(new Set(all.map((q) => normalizeAnswer(String(q.data.text)))).size, all.length);
});

test("Вигадай: числове питання з власного набору гра пропускає", () => {
  const h = setup();
  const own = BLUFF_QUESTIONS.slice(0, 20).map(({ id, ...data }, i) => ({ id: `own${id}`, data: { ...data, note: "", answer: i % 2 ? "42" : data.answer } }));
  (h.ctx as { content: unknown }).content = () => own;
  for (let n = 0; n < 20; n++) {
    const g = new BluffGame(h.ctx) as unknown as { pickQuestions(): { answer: string }[] };
    assert.ok(g.pickQuestions().every((q) => q.answer !== "42"));
  }
});
