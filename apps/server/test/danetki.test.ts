import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ALB_CONTACT_MS, DAN, DAN_POINTS, danValue, type DanMode, type DanPrivate, type DanPublic } from "@vechirka/shared";
import { DAN_GROWN, DAN_STORIES, danSearch, type DanStory } from "../src/games/danetki/stories.ts";
import { DAN_TIMING, danWaves, DanetkiGame } from "../src/games/danetki/DanetkiGame.ts";
import { fakeContext } from "./fakeContext.ts";

const ALL = [...DAN_STORIES, ...DAN_GROWN];

test("історії: повні, з розв'язними вузликами й без двозначностей", () => {
  assert.ok(DAN_STORIES.length >= 24 && DAN_GROWN.length >= 6);
  assert.equal(new Set(ALL.map((s) => s.id)).size, ALL.length);
  for (const s of ALL) {
    const where = `«${s.title}»`;
    assert.ok(s.title && s.text && s.hue >= 0 && s.hue <= 360 && s.scene && s.reveal, where);
    assert.ok(s.text.length <= 230, `${where}: умова задовга (${s.text.length})`);
    assert.ok(s.truth.length >= 3 && s.truth.length <= 4, `${where}: кроків ${s.truth.length}`);
    assert.ok(s.truth.every((t) => t.length <= 130), where);
    assert.equal(s.knots.length, DAN.knots, where);
    assert.equal(s.gaps.length, DAN.gaps, where);
    for (const g of s.gaps) {
      assert.equal(new Set(g.options).size, 4, `${where}: ${g.ask}`);
      assert.ok(g.options.every((o) => o.length <= 42), `${where}: ${g.options.find((o) => o.length > 42)}`);
    }
    assert.ok(s.questions.length >= 14, `${where}: запитань ${s.questions.length}`);
    assert.equal(new Set(s.questions.map((q) => q.text)).size, s.questions.length, where);
    for (const q of s.questions) assert.ok(q.text.endsWith("?") && q.text.length <= 70, `${where}: ${q.text}`);
    for (let k = 0; k < DAN.knots; k++) assert.ok(s.questions.some((q) => q.knot === k && q.level <= 2), `${where}: вузлик ${k + 1} не розв'язати картками перших хвиль`);
    for (const a of ["yes", "no", "skip"]) assert.ok(s.questions.some((q) => q.a === a), `${where}: нема відповіді ${a}`);
    assert.ok(s.questions.filter((q) => q.level === 1).length >= 6, where);
  }
});

test("сцени: усі тіні намальовано", () => {
  const src = readFileSync(new URL("../../client/src/games/danetki/shapes.tsx", import.meta.url), "utf8");
  const known = new Set([...src.matchAll(/^ {2}(\w+): \(\) =>/gm)].map((m) => m[1]));
  for (const s of ALL)
    for (const item of `${s.scene};${s.reveal}`.split(";").map((x) => x.trim()).filter(Boolean)) {
      assert.match(item, /^\w+ \d+ \d+ \d+( f)?$/, `«${s.title}»: ${item}`);
      assert.ok(known.has(item.split(" ")[0]), `«${s.title}»: нема тіні ${item}`);
    }
});

test("пошук: знаходить у будь-якій формі слова й чесно мовчить, коли такого нема", () => {
  const s = ALL.find((x) => x.id === "ghost")!;
  const ids = (t: string, asked = new Set<string>()) => danSearch(s, t, asked).map((q) => q.text);
  assert.ok(ids("пилососом").includes("Це був робот-пилосос?"));
  assert.ok(ids("чи це була тварина").includes("Це була тварина?"));
  assert.ok(ids("кішка")[0] === undefined || ids("кіт").length > 0);
  assert.deepEqual(ids("криптовалюта"), []);
  assert.deepEqual(ids("він був там"), []);
  const q = s.questions.find((x) => x.text === "Це був робот-пилосос?")!;
  assert.ok(!ids("пилосос", new Set([q.id])).includes(q.text), "поставленого вдруге не пропонує");
});

function game(names: string[], mode: DanMode = "main", only?: string[]) {
  const f = fakeContext<DanPublic, DanPrivate>(names);
  f.ctx.mode = mode;
  // Лишаємо «свіжими» тільки потрібні історії
  if (only) for (const s of DAN_STORIES) if (!only.includes(s.id)) f.ctx.usedContent.add(`dan-${s.id}`);
  const g = new DanetkiGame(f.ctx);
  g.start();
  return { f, g, story: (): DanStory => ALL.find((s) => s.id === f.pub.story!.id)! };
}
/** Мовчазна розмова з оповідачем триває довше, ніж чекає until */
function toEnd(f: ReturnType<typeof game>["f"]) {
  for (let i = 0; i < 6000 && f.pub.phase !== "final"; i++) f.advance(500);
  assert.equal(f.pub.phase, "final");
}
const answerOf = (s: DanStory, text: string) => s.questions.find((q) => q.text === text)!;

test("хвиля: усі обирають одразу, однакові запитання зливаються, вузлик дає бали, секрети не витікають", () => {
  const { f, g, story } = game(["А", "Б", "В"]);
  f.until("ask");
  const s = story();
  const raw = JSON.stringify(f.pub) + JSON.stringify(f.priv.p0);
  for (const t of [...s.truth, ...s.knots]) assert.ok(!raw.includes(t), `видно розгадку: ${t}`);
  assert.equal(f.priv.p0.hand.length, DAN.hand);
  const useful = s.questions.find((q) => q.knot === 0)!;
  const word = useful.text.replace(/[?]/g, "");
  for (const id of ["p0", "p1"]) {
    g.onAction(id, { t: "find", text: word });
    assert.ok(f.priv[id].found!.cards.some((c) => c.id === useful.id));
    g.onAction(id, { t: "ask", q: useful.id });
  }
  assert.deepEqual(f.pub.asked.sort(), ["p0", "p1"]);
  g.onAction("p2", { t: "ask", q: "q999" });
  assert.equal(f.pub.asked.length, 2, "чужої картки не поставити");
  g.onAction("p2", { t: "ask", q: f.priv.p2.hand.find((c) => c.id !== useful.id)!.id });
  f.advance(DAN_TIMING.grace + 10);
  assert.equal(f.pub.phase, "answer");
  while (f.pub.phase === "answer") f.advance(500);
  assert.equal(f.pub.phase, "ask");
  assert.equal(f.pub.wave, 2);
  assert.equal(f.pub.log.length, 2);
  for (const l of f.pub.log) assert.equal(l.a, answerOf(s, l.q!).a);
  assert.equal(f.pub.knots[0].text, s.knots[0]);
  assert.ok(f.scores.p0 >= DAN_POINTS.knot && f.scores.p1 >= DAN_POINTS.knot);
  g.dispose();
});

test("рання розгадка: дорожча, без вороття, а відповіді чекають, поки її складуть", () => {
  const { f, g, story } = game(["А", "Б", "В"]);
  f.until("ask");
  g.onAction("p0", { t: "solve" });
  const s = story();
  const v = f.priv.p0;
  assert.equal(v.value, danValue(1, danWaves(3)));
  assert.equal(v.gaps!.length, 3);
  g.onAction("p0", { t: "ask", q: v.hand[0].id });
  assert.deepEqual(f.pub.asked, [], "після відкриття розгадки не питають");
  for (const id of ["p1", "p2"]) g.onAction(id, { t: "ask", q: f.priv[id].hand[0].id });
  f.advance(5000);
  assert.equal(f.pub.phase, "ask", "чекаємо на того, хто складає");
  g.onAction("p0", { t: "lock" });
  assert.equal(f.priv.p0.locked, false, "не все обрано");
  s.gaps.forEach((gap, i) => g.onAction("p0", { t: "pick", gap: i, option: v.gaps![i].options.indexOf(gap.options[0]) }));
  g.onAction("p0", { t: "lock" });
  assert.ok(f.pub.locked.includes("p0"));
  f.advance(DAN_TIMING.grace + 10);
  assert.equal(f.pub.phase, "answer");
  f.until("solve");
  assert.equal(f.priv.p1.value, DAN_POINTS.gap);
  f.until("truth");
  assert.equal(f.pub.rows.find((r) => r.id === "p0")!.right, 3);
  assert.ok(f.scores.p0 >= 3 * danValue(1, danWaves(3)) + DAN_POINTS.whole);
  assert.ok(f.pub.truth!.gaps.every((x) => x.who.includes("p0")));
  g.dispose();
});

test("хто відкрив розгадку й мовчить, не тримає гру вічно", () => {
  const { f, g } = game(["А", "Б"]);
  f.until("ask");
  f.advance(DAN_TIMING.ask - 1000);
  g.onAction("p0", { t: "solve" });
  g.onAction("p1", { t: "ask", q: f.priv.p1.hand[0].id });
  f.advance(DAN_TIMING.solver + 1500);
  assert.notEqual(f.pub.phase, "ask");
  g.dispose();
});

test("шепіт: відповідь чує лише той, хто питав, і лише раз на гру", () => {
  const { f, g } = game(["А", "Б", "В"]);
  f.until("ask");
  g.onAction("p0", { t: "ask", q: f.priv.p0.hand[0].id, whisper: true });
  f.advance(DAN_TIMING.ask + 10);
  const l = f.pub.log[0];
  assert.equal(l.q, null);
  assert.equal(l.a, null);
  assert.equal(f.priv.p0.notes.length, 1);
  assert.equal(f.priv.p1.notes.length, 0);
  assert.equal(f.priv.p0.whisperLeft, false);
  f.until("truth");
  assert.ok(f.pub.log[0].q && f.pub.log[0].a, "наприкінці все відкрито");
  g.dispose();
});

/** Дійти до історії з умовою, щоразу питаючи першою карткою */
function playTo(f: ReturnType<typeof game>["f"], g: DanetkiGame, stop: () => boolean) {
  let guard = 0;
  while (!stop() && f.pub.phase !== "final" && guard++ < 6000) {
    if (f.pub.phase === "ask") for (const p of f.players) if (!f.pub.asked.includes(p.id)) g.onAction(p.id, { t: "ask", q: f.priv[p.id].hand[0]?.id });
    f.advance(500);
  }
  assert.ok(stop(), "не дочекались");
}

test("умови: рівно одна брехня, і в ній зізнаються; «на вушко» ховає відповіді", () => {
  let lies = 0;
  for (let i = 0; i < 6; i++) {
    const { f, g, story } = game(["А", "Б", "В", "Г"]);
    for (let k = 0; k < i; k++) f.ctx.random();
    playTo(f, g, () => f.pub.twist === "liar" && f.pub.phase === "solve");
    const lied = f.pub.log.filter((l) => l.lie);
    assert.ok(lied.length <= 1);
    lies += lied.length;
    const s = story();
    for (const l of f.pub.log) assert.equal(l.a, answerOf(s, l.q!).a, "після зізнання все правдиве");
    g.dispose();
  }
  assert.ok(lies >= 5);
  const { f, g } = game(["А", "Б", "В", "Г"]);
  playTo(f, g, () => f.pub.twist === "hush" && f.pub.phase === "solve");
  assert.ok(f.pub.log.length && f.pub.log.every((l) => l.q && l.a === null));
  assert.ok(f.pub.knots.every((k) => k.text === null));
  assert.ok(Object.values(f.priv).some((p) => p.notes.length));
  g.dispose();
});

test("оповідач: лише він бачить розгадку, відповідає, розв'язує вузлики, судить версії", () => {
  const { f, g, story } = game(["А", "Б", "В"], "keeper");
  f.until("story");
  const k = f.pub.keeper!;
  assert.equal(f.pub.rounds, 3);
  assert.ok(f.priv[k].secret);
  const others = f.pub.order.filter((id) => id !== k);
  for (const id of others) assert.equal(f.priv[id].secret, null);
  g.onAction(others[0], { t: "ready" });
  assert.equal(f.pub.phase, "story");
  g.onAction(k, { t: "ready" });
  assert.equal(f.pub.phase, "story", "історію ще читають");
  f.advance(DAN_TIMING.story + story().text.length * DAN_TIMING.letter + 50);
  assert.equal(f.pub.phase, "talk");
  const first = f.pub.asker!;
  assert.notEqual(first, k);
  g.onAction(first, { t: "say", a: "yes" });
  assert.equal(f.pub.log.length, 0, "сам собі не відповідаєш");
  g.onAction(k, { t: "say", a: "yes" });
  g.onAction(k, { t: "say", a: "no" });
  assert.equal(f.pub.log.length, 1);
  g.onAction(k, { t: "knot", i: 2 });
  assert.equal(f.pub.knots[2].text, story().knots[2]);
  assert.deepEqual(f.pub.knots[2].by, [first], "вузлик — тому, хто щойно питав");
  assert.equal(f.scores[first], DAN_POINTS.knot);
  assert.equal(f.scores[k], DAN_POINTS.keeperKnot);
  f.advance(DAN_TIMING.said + 50);
  const second = f.pub.asker!;
  assert.notEqual(second, first);
  // Картка: оповідач бачить підказку
  g.onAction(second, { t: "ask", q: f.priv[second].hand[0].id });
  assert.ok(f.pub.current && f.priv[k].secret!.hint);
  g.onAction(second, { t: "claim" });
  assert.equal(f.pub.phase, "claim");
  g.onAction(second, { t: "judge", ok: true });
  assert.equal(f.pub.phase, "claim", "сам себе не судиш");
  g.onAction(k, { t: "judge", ok: false });
  assert.equal(f.pub.phase, "talk");
  g.onAction(second, { t: "claim" });
  assert.equal(f.pub.phase, "talk", "після хибної версії треба зачекати");
  g.onAction(first, { t: "claim" });
  g.onAction(k, { t: "judge", ok: true });
  assert.equal(f.pub.phase, "truth");
  assert.equal(f.pub.truth!.solvedBy, first);
  assert.equal(f.scores[first], DAN_POINTS.knot + DAN_POINTS.claim);
  f.until("story");
  assert.notEqual(f.pub.keeper, k);
  g.dispose();
});

test("оповідач зник або мовчить: гра не застрягає", () => {
  const { f, g } = game(["А", "Б"], "keeper");
  f.until("talk");
  const k = f.pub.keeper!;
  const a = f.pub.asker!;
  f.advance(DAN_TIMING.turn + 100);
  assert.equal(f.pub.phase, "talk");
  assert.equal(f.pub.asker, a);
  f.players.find((p) => p.id === k)!.connected = false;
  g.onConnectionChange();
  assert.equal(f.pub.phase, "truth");
  f.players.find((p) => p.id === k)!.connected = true;
  toEnd(f);
  g.dispose();
});

test("усі компанії й режими доходять до фіналу навіть мовчки; сміття на вході не шкодить", () => {
  for (const mode of ["main", "keeper", "short"] as const)
    for (const n of [2, 5, 8]) {
      const { f, g } = game(Array.from({ length: n }, (_, i) => `Г${i}`), mode);
      for (const x of [null, 5, "ask", {}, { t: "ask" }, { t: "pick", gap: 9, option: 1 }, { t: "knot", i: -1 }, { t: "knot", i: "0" }, { t: "find", text: 7 }, { t: "judge" }]) g.onAction("p0", x);
      g.onAction("чужий", { t: "claim" });
      toEnd(f);
      g.dispose();
    }
});

test("альбатрос їсть відповідь, але не вузлик", () => {
  const { f, g } = game(["А", "Б", "В"]);
  f.until("ask");
  assert.equal(g.albatross(), null, "ще нема чого їсти");
  playTo(f, g, () => f.pub.phase === "ask" && f.pub.log.some((l) => l.knot === null));
  const plan = g.albatross();
  assert.ok(plan);
  f.advance(ALB_CONTACT_MS + 10);
  const l = f.pub.log.find((x) => `dan-log-${x.n}` === plan.el)!;
  assert.ok(l.eaten && l.knot === null && l.a === null && l.q === null, "з'їденого не підгледіти");
  f.until("truth");
  assert.ok(f.pub.log.every((x) => x.a && x.q && !x.eaten), "наприкінці все повертається");
  g.dispose();
});
