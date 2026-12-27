import { test } from "node:test";
import assert from "node:assert/strict";
import { WG_CANDLE, WG_FEET, WG_KINDS, WG_POINTS, WG_RUN_ITEMS, WG_PUSH, WG_SIGNS, WG_STILL, WG_TEA, WG_THINGS, WG_TRAIN, WG_TRIALS, wgCart, type WgKind, type WgPrivate, type WgPublic } from "@vechirka/shared";
import { WagonGame, WG_TIMING, wgDark } from "../src/games/wagon/WagonGame.ts";
import { WG_QUESTIONS } from "../src/games/wagon/content.ts";
import { WG_SORTS } from "../src/games/wagon/sorts.ts";
import { WG_WORDS, judge, liar, markOf, pushForce, someone } from "../src/games/wagon/trials.ts";
import { commonWords, ukWords } from "../src/games/words/dictionary.ts";
import { fakeContext } from "./fakeContext.ts";

const seeded = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

function make(names: string[], plan: WgKind[] = [], mode = "full") {
  const f = fakeContext<WgPublic, WgPrivate>(names);
  (f.ctx as { mode?: string }).mode = mode;
  const game = new WagonGame(f.ctx);
  game.start();
  const inner = game as unknown as { plan: WgKind[]; question: { correct: number }; sort: { sides: (0 | 1)[] }; dark: number; runners: Map<string, { at: number }>; dead: Set<string> };
  inner.plan = [...plan];
  const ids = names.map((_, i) => `p${i}`);
  /** Усі відповідають: wrong помиляються */
  const ask = (wrong: string[]) => {
    f.until("ask");
    const c = inner.question.correct;
    for (const id of ids) game.onAction(id, { t: "answer", i: wrong.includes(id) ? (c + 1) % 4 : c });
    assert.equal(f.pub.phase, "reveal", "усі відповіли — не чекаємо");
  };
  const trial = <K extends WgKind>(k: K) => {
    assert.equal(f.pub.trial?.kind, k);
    return f.pub.trial as Extract<WgPublic["trial"], { kind: K }>;
  };
  /** Утеча: скільки правильних у кожного */
  const run = (right: Record<string, number>) => {
    f.until("run");
    const s = inner.sort.sides;
    for (const id of ids) for (let n = 0; n < WG_RUN_ITEMS; n++) game.onAction(id, { t: "side", n, side: n < (right[id] ?? 0) ? s[n] : 1 - s[n] });
  };
  return { f, game, inner, ids, ask, trial, run };
}

test("вагон: питання й речі для втечі — без повторів, по чотири різні варіанти", () => {
  assert.ok(WG_QUESTIONS.length >= 150);
  assert.equal(new Set(WG_QUESTIONS.map((q) => q.id)).size, WG_QUESTIONS.length);
  for (const q of WG_QUESTIONS) assert.equal(new Set([q.answer, ...q.wrong]).size, 4, q.id);
  assert.equal(new Set(WG_SORTS.map((s) => s.id)).size, WG_SORTS.length);
  for (const s of WG_SORTS) {
    assert.ok(s.left.length >= WG_RUN_ITEMS - 1 && s.right.length >= WG_RUN_ITEMS - 1, s.id);
    assert.equal(new Set([...s.left, ...s.right]).size, s.left.length + s.right.length, s.id);
    for (const x of [...s.left, ...s.right]) assert.ok(x.length <= 26, `${s.id}: ${x}`);
  }
});

test("вагон: правда не виходить на ТВ до розкриття, на випробування йдуть лише ті, хто помилився", () => {
  const t = make(["Оля", "Петро", "Марта"], ["doors"]);
  t.f.until("ask");
  assert.equal(t.f.pub.question!.correct, null);
  t.ask(["p1"]);
  assert.deepEqual(t.f.pub.who, ["p1"]);
  assert.equal(t.f.scores.p0, WG_POINTS.right);
  assert.equal(t.f.scores.p1 ?? 0, 0);
  t.f.until("brief");
  assert.equal(t.f.pub.trial!.kind, "doors");
  t.game.dispose();
});

test("вагон: двічі поспіль без помилок — контрольна перевірка для всіх", () => {
  const t = make(["Оля", "Петро"], ["doors"]);
  t.ask([]);
  assert.deepEqual(t.f.pub.who, []);
  t.ask([]);
  assert.equal(t.f.pub.why, "check");
  assert.deepEqual(t.f.pub.who, ["p0", "p1"]);
  t.game.dispose();
});

test("вагон: у шаленому режимі йде й той, хто думав найдовше", () => {
  const t = make(["Оля", "Петро", "Марта"], ["doors"], "wild");
  t.f.until("ask");
  const c = t.inner.question.correct;
  for (const id of ["p2", "p0", "p1"]) {
    t.f.advance(500);
    t.game.onAction(id, { t: "answer", i: c });
  }
  assert.deepEqual([t.f.pub.why, t.f.pub.who], ["slow", ["p1"]]);
  t.game.dispose();
});

test("тамбур: порожні двері обирають глядачі, вухо чує правду, вітер там, де пастка", () => {
  const t = make(["Оля", "Петро", "Марта"], ["doors"]);
  t.ask(["p0"]);
  t.f.until("trial");
  t.game.onAction("p1", { t: "trap", i: 2 });
  t.game.onAction("p2", { t: "trap", i: 3 });
  t.game.onAction("p0", { t: "trap", i: 0 });
  t.game.onAction("p0", { t: "ear", i: 2 });
  assert.deepEqual([(t.f.priv.p0.me as { wind: boolean }).wind, (t.f.priv.p0.me as { ear: number }).ear], [true, 2]);
  t.game.onAction("p0", { t: "ear", i: 0 });
  assert.equal((t.f.priv.p0.me as { ear: number }).ear, 2, "вухо одне");
  assert.equal(t.trial("doors").voids, null, "ТВ не видає порожніх дверей");
  t.game.onAction("p0", { t: "pick", i: 3 });
  t.f.until("verdict");
  assert.deepEqual(t.trial("doors").voids, [2, 3]);
  assert.deepEqual(t.f.pub.dead, ["p0"]);
  t.game.dispose();
});

test("плацкарт: судома відпускає ноги сама, візок чіпляє того, хто не сховався", () => {
  const t = make(["Оля", "Петро"], ["feet"]);
  t.ask(["p0", "p1"]);
  t.f.until("trial");
  t.game.onAction("p0", { t: "legs", up: true });
  t.f.advance(100);
  assert.equal(t.trial("feet").up.p0, true);
  for (let i = 0; i < WG_FEET.hold * 10 + 3; i++) t.f.advance(100);
  assert.equal(t.trial("feet").up.p0, false, "довго не втримаєш");
  const v = t.trial("feet");
  t.f.until("verdict");
  const end = t.trial("feet");
  for (const [id, ms] of Object.entries(end.caught)) assert.ok(Math.abs(wgCart(v.path, ms) - v.at[id]) < WG_FEET.reach + 0.1, "візок справді був поруч");
  assert.ok(t.f.pub.dead.length > 0);
  t.game.dispose();
});

test("темна шибка: брехун завжди відрізняється; хто знайшов усе, той живий", () => {
  const r = seeded(5);
  for (let i = 0; i < 400; i++) {
    const a = someone(r);
    assert.notDeepEqual(liar(a, r), a);
  }
  const t = make(["Оля", "Петро"], ["mirror"]);
  t.ask(["p0", "p1"]);
  t.f.until("trial");
  for (let round = 1; round <= 3; round++) {
    const v = t.trial("mirror");
    assert.equal(v.round, round);
    assert.equal(v.picks, null);
    t.game.onAction("p0", { t: "pick", i: v.wrong });
    t.game.onAction("p1", { t: "pick", i: (v.wrong + 1) % 8 });
    assert.ok(t.trial("mirror").found, "усі обрали — одразу відповідь");
    t.f.advance(2700);
  }
  assert.deepEqual([t.f.pub.phase, t.f.pub.dead], ["verdict", ["p1"]]);
  t.game.dispose();
});

test("зустрічний: число збігається з вікнами; хто ближче, той живий", () => {
  const t = make(["Оля", "Петро"], ["oncoming"]);
  t.ask(["p0", "p1"]);
  t.f.until("trial");
  const v = t.trial("oncoming");
  t.game.onAction("p0", { t: "pick", i: 5 });
  assert.deepEqual(t.f.pub.done, [], "поки їде, не відповідаємо");
  const n = v.windows.flat().filter(markOf(v.mark).is).length;
  for (let i = 0; i < 80 && t.trial("oncoming").step === "watch"; i++) t.f.advance(250);
  t.game.onAction("p0", { t: "pick", i: n });
  t.game.onAction("p1", { t: "pick", i: n + 2 });
  assert.deepEqual([t.f.pub.phase, t.f.pub.dead], ["verdict", ["p1"]]);
  t.game.dispose();
});

test("тунель: до гори кран мовчить, гине той, хто схибив найбільше", () => {
  const t = make(["Оля", "Петро"], ["tunnel"]);
  t.ask(["p0", "p1"]);
  t.f.until("trial");
  const v = t.trial("tunnel");
  t.game.onAction("p0", { t: "pull" });
  assert.deepEqual(t.f.pub.done, [], "ще не в горі");
  t.f.advance(v.enter + 500);
  t.game.onAction("p0", { t: "pull" });
  t.f.advance(v.inside - 500);
  t.game.onAction("p1", { t: "pull" });
  t.f.until("verdict");
  assert.deepEqual(t.f.pub.dead, ["p0"]);
  t.game.dispose();
});

test("запітніле вікно: точна копія переможе каракулю, чернетка теж рахується", () => {
  const t = make(["Оля", "Петро"], ["glass"]);
  t.ask(["p0", "p1"]);
  t.f.until("trial");
  const sign = WG_SIGNS[t.trial("glass").sign].strokes;
  for (let i = 0; i < 60 && t.trial("glass").step === "show"; i++) t.f.advance(250);
  t.game.onAction("p0", { t: "draw", strokes: sign, draft: true });
  t.game.onAction("p1", { t: "draw", strokes: [[[0.1, 0.1], [0.15, 0.12]]] });
  t.game.onAction("p1", { t: "draw", strokes: "сміття" });
  t.f.until("verdict");
  assert.deepEqual(t.f.pub.dead, ["p1"]);
  t.game.dispose();
});

test("чай: спинитись можна лише після першої склянки, отрута в кожного одна", () => {
  const t = make(["Оля", "Петро"], ["tea"]);
  t.ask(["p0", "p1"]);
  t.f.until("trial");
  t.game.onAction("p0", { t: "pick", i: -1 });
  assert.equal((t.f.priv.p0.me as { pick: number | null }).pick, null);
  for (let i = 0; i < 400 && t.f.pub.phase === "trial"; i++) {
    const v = t.trial("tea");
    for (const id of t.ids) {
      const c = v.cups[id];
      t.game.onAction(id, { t: "pick", i: c.drunk && id === "p0" ? -1 : c.left.indexOf(true) });
    }
    t.f.advance(250);
  }
  assert.equal(t.f.pub.phase, "verdict");
  const c = t.trial("tea").cups;
  assert.ok(c.p0.drunk <= 1 && c.p1.drunk <= WG_TEA);
  if (c.p1.dead) assert.ok(t.f.pub.dead.includes("p1"));
  else assert.deepEqual(t.f.pub.dead, ["p0"]);
  t.game.dispose();
});

test("семафор: послідовність росте, хто збився — вибуває", () => {
  const t = make(["Оля", "Петро"], ["signals"]);
  t.ask(["p0", "p1"]);
  t.f.until("trial");
  const first = t.trial("signals").seq.length;
  for (let i = 0; i < 100 && t.trial("signals").step !== "input"; i++) t.f.advance(250);
  const { seq } = t.trial("signals");
  for (const c of seq) t.game.onAction("p0", { t: "lamp", i: c });
  t.game.onAction("p1", { t: "lamp", i: (seq[0] + 1) % 4 });
  t.f.until("verdict");
  assert.ok(first >= 2);
  assert.deepEqual(t.f.pub.dead, ["p1"]);
  t.game.dispose();
});

/** Двоє йдуть на випробування k */
function pair(k: WgKind) {
  const t = make(["Оля", "Петро"], [k]);
  t.ask(["p0", "p1"]);
  t.f.until("trial");
  return t;
}

test("коридор: рух під поглядом — кінець, хто завмирає вчасно, той іде далі", () => {
  const t = pair("still");
  t.game.onAction("p0", { t: "go", on: true });
  t.game.onAction("p1", { t: "go", on: true });
  t.f.advance(1000);
  assert.ok(Math.abs(t.trial("still").at.p0 - 0) < 0.12);
  for (let i = 0; i < 400 && t.trial("still").look !== "face"; i++) {
    t.f.advance(50);
    if (t.trial("still").look === "turn") t.game.onAction("p0", { t: "go", on: false });
    else if (t.trial("still").look === "back") t.game.onAction("p0", { t: "go", on: true });
  }
  const v = t.trial("still");
  assert.deepEqual(v.caught, {}, "на мить вона прощає");
  t.f.advance(WG_STILL.grace + 80);
  const w = t.trial("still");
  assert.deepEqual(Object.keys(w.caught), ["p1"]);
  assert.ok(w.at.p0 > 0.1 && !w.go.p0);
  t.game.onAction("p1", { t: "go", on: true });
  assert.equal(t.trial("still").go.p1, false, "спійманий далі не йде");
  t.f.until("verdict");
  assert.deepEqual(t.f.pub.dead, ["p1"]);
  t.game.dispose();
});

test("коридор: нікого не побачено — гине найдальший від дверей", () => {
  const t = pair("still");
  t.game.onAction("p0", { t: "go", on: true });
  t.f.advance(800);
  t.game.onAction("p0", { t: "go", on: false });
  t.f.until("verdict");
  assert.deepEqual(t.f.pub.dead, ["p1"]);
  t.game.dispose();
});

test("свічка: ТВ не видає, хто відпустив; гине перший, а коли згасла — той, хто тримав", () => {
  const t = pair("candle");
  t.game.onAction("p0", { t: "touch", on: true });
  t.game.onAction("p1", { t: "touch", on: true });
  t.f.advance(WG_CANDLE.ready + 1000);
  assert.equal(t.trial("candle").lit, true);
  const before = JSON.stringify(t.trial("candle"));
  t.game.onAction("p0", { t: "touch", on: false });
  assert.equal(JSON.stringify(t.trial("candle")), before);
  t.game.onAction("p0", { t: "touch", on: true });
  assert.equal((t.f.priv.p0.me as { out: boolean }).out, true, "назад не можна");
  t.f.advance(500);
  t.game.onAction("p1", { t: "touch", on: false });
  assert.deepEqual([t.f.pub.phase, t.f.pub.dead, t.f.pub.marks.p0], ["verdict", ["p0"], "1,0 с"]);
  t.game.dispose();

  const u = pair("candle");
  u.game.onAction("p0", { t: "touch", on: true });
  u.game.onAction("p1", { t: "touch", on: true });
  u.f.advance(WG_CANDLE.ready + 300);
  u.game.onAction("p1", { t: "touch", on: false });
  u.f.until("verdict");
  assert.deepEqual([u.f.pub.dead, u.trial("candle").grabbed], [["p0"], ["p0"]]);
  assert.ok(u.trial("candle").out! >= 6000 && u.trial("candle").out! < WG_CANDLE.max);
  u.game.dispose();
});

test("валіза: зникла річ одна, решти варіантів у валізі не було; мовчанка не краща за помилку", () => {
  const t = make(["Оля", "Петро", "Марта"], ["case"]);
  t.ask(["p0", "p1", "p2"]);
  t.f.until("trial");
  for (let round = 1; round <= 3; round++) {
    const was = t.trial("case");
    assert.deepEqual([was.round, was.step, was.options], [round, "show", []]);
    const had = was.items.filter((x) => x >= 0);
    assert.equal(had.length, 5 + round * 2);
    assert.equal(new Set(had).size, had.length);
    for (let i = 0; i < 60 && t.trial("case").step === "show"; i++) t.f.advance(250);
    const v = t.trial("case");
    const lost = had.filter((x) => !v.items.includes(x));
    assert.equal(lost.length, 1);
    assert.equal(v.gone, null, "ТВ не підказує");
    assert.ok(v.options.length === 6 && v.options.every((x) => x < WG_THINGS.length));
    assert.deepEqual(v.options.filter((x) => had.includes(x)), lost);
    t.game.onAction("p0", { t: "pick", i: v.options.indexOf(lost[0]) });
    t.game.onAction("p1", { t: "pick", i: (v.options.indexOf(lost[0]) + 1) % 6 });
    if (round > 1) t.game.onAction("p2", { t: "pick", i: v.options.indexOf(lost[0]) });
    for (let i = 0; i < 80 && t.f.pub.phase === "trial" && t.trial("case").step !== "show"; i++) t.f.advance(250);
  }
  assert.deepEqual([t.f.pub.phase, t.f.pub.dead], ["verdict", ["p1"]]);
  t.game.dispose();
});

test("гості: рахуються лише долоні по черзі; двері відчиняються в того, хто стукає повільніше", () => {
  const t = pair("push");
  for (let i = 0; i < 400 && t.f.pub.phase === "trial"; i++) {
    t.game.onAction("p0", { t: "push", side: (i % 2) as 0 | 1 });
    t.game.onAction("p1", { t: "push", side: 0 });
    t.f.advance(110);
  }
  assert.deepEqual([t.f.pub.phase, t.f.pub.dead, t.trial("push").broken], ["verdict", ["p1"], "p1"]);
  t.game.dispose();
  // Шість ударів на секунду тримають двері бодай 10 с, а вічно не втримає ніхто
  const lasts = (rate: number) => {
    let [gap, s] = [0.12, 0];
    for (; gap < 1 && s < 60; s += 0.05) gap = Math.max(0, gap + (pushForce(s, s % 3.3 > 2.6) - rate * WG_PUSH.tap) * 0.05);
    return s;
  };
  assert.ok(lasts(6) > 10 && lasts(6) < 18, `${lasts(6)}`);
  assert.ok(lasts(9) > 17 && lasts(12) > WG_PUSH.len / 1000, `${lasts(9)} ${lasts(12)}`);
});

test("табло: у кожного слова одна відповідь, хибний порядок не рахується", () => {
  const key = (w: string) => [...w].sort().join("");
  const known = new Map<string, Set<string>>();
  for (const w of [...ukWords().list, ...commonWords().list]) known.set(key(w), (known.get(key(w)) ?? new Set()).add(w));
  WG_WORDS.forEach((list, i) => {
    assert.ok(list.length >= 9);
    for (const w of list) {
      assert.equal(w.length, 5 + i, w);
      assert.deepEqual([...(known.get(key(w)) ?? [w])], [w], "інших слів із цих літер нема");
    }
  });
  const t = pair("board");
  for (let round = 0; round < 3; round++) {
    const v = t.trial("board");
    assert.equal(v.word, null);
    const word = WG_WORDS[round].find((w) => key(w) === key(v.letters.join("")))!;
    assert.notEqual(v.letters.join(""), word);
    const left = [...v.letters.keys()];
    const order = [...word].map((c) => left.splice(left.findIndex((i) => v.letters[i] === c), 1)[0]);
    t.game.onAction("p1", { t: "spell", order: [...order].reverse() });
    t.game.onAction("p1", { t: "spell", order: [0, 0, 0, 0, 0] });
    t.game.onAction("p0", { t: "spell", order });
    assert.deepEqual(t.trial("board").got, ["p0"]);
    for (let i = 0; i < 120 && t.f.pub.phase === "trial" && t.trial("board").round === round + 1; i++) t.f.advance(250);
  }
  assert.deepEqual([t.f.pub.phase, t.f.pub.dead], ["verdict", ["p1"]]);
  t.game.dispose();
});

test("портрети: закрити можна раз на погляд; за підморгування й чужу раму — мінус", () => {
  const t = pair("faces");
  let last = -1;
  let winks = 0;
  for (let i = 0; i < 1500 && t.f.pub.phase === "trial"; i++) {
    const o = t.trial("faces").open;
    if (o && o.n !== last) {
      last = o.n;
      if (o.wink) winks++;
      else for (let k = 0; k < 3; k++) t.game.onAction("p0", { t: "shut", i: o.i });
      t.game.onAction("p1", { t: "shut", i: o.wink ? o.i : (o.i + 1) % 6 });
    }
    t.f.advance(50);
  }
  const v = t.trial("faces");
  assert.equal(winks, 3);
  assert.deepEqual(v.score, { p0: v.of, p1: -14 });
  assert.deepEqual([t.f.pub.dead, t.f.pub.marks.p0], [["p1"], `${v.of} з ${v.of}`]);
  t.game.dispose();
});

test("усі випробування: на самоті й на вісьмох сервер дограє сам", () => {
  for (const k of WG_KINDS)
    for (const n of [1, 8]) {
      const t = make(["Оля", "Петро", "Марта", "Ярема", "Галя", "Зорян", "Квітка", "Іван"], [k]);
      for (const p of t.f.players) Object.assign(p, { connected: false });
      t.ask(t.ids.slice(0, n));
      t.f.until("trial");
      assert.equal(t.f.pub.trial!.kind, k);
      t.f.until("verdict");
      assert.equal(Object.keys(t.f.pub.marks).length, n, k);
      t.game.dispose();
    }
});

test("вирок: згублені гинуть, інакше найгірший; порівну — живуть усі; одинак проти планки", () => {
  const s = (m: Record<string, number>) => (id: string) => m[id];
  assert.deepEqual(judge(["a", "b"], s({ a: 5, b: 1 }), 0, ["a"]), ["a"]);
  assert.deepEqual(judge(["a", "b", "c"], s({ a: 5, b: 1, c: 1 }), 0), ["b", "c"]);
  assert.deepEqual(judge(["a", "b"], s({ a: 2, b: 2 }), 9), []);
  assert.deepEqual([judge(["a"], s({ a: 2 }), 3), judge(["a"], s({ a: 3 }), 3)], [["a"], []]);
});

test("ставки й удари: купе ставить, поки приймають; гупає лише дух і лише раз", () => {
  const t = make(["Оля", "Петро", "Марта"], ["tea", "doors"]);
  t.ask(["p2"]);
  t.f.until("verdict");
  assert.deepEqual(t.f.pub.dead, ["p2"]);
  t.ask(["p0"]);
  assert.equal(t.f.scores.p2, WG_POINTS.right, "безбілетник теж відповідає");
  t.f.until("brief");
  t.game.onAction("p1", { t: "bet", id: "none" });
  t.game.onAction("p0", { t: "bet", id: "p0" });
  assert.equal(t.f.pub.bets, 1, "за себе не ставлять");
  t.f.until("trial");
  t.game.onAction("p1", { t: "knock" });
  t.game.onAction("p2", { t: "knock" });
  t.game.onAction("p2", { t: "knock" });
  assert.deepEqual(t.f.pub.knocks.map((k) => k.by), ["p2"]);
  assert.ok(t.f.pub.betting);
  t.f.advance(7500);
  assert.ok(!t.f.pub.betting, "телефони знають, що пізно");
  t.game.onAction("p2", { t: "bet", id: "p0" });
  assert.equal(t.f.pub.bets, 1, "ставки зроблено");
  t.game.dispose();
});

test("усі загинули зарано — квитки повертаються найкращим", () => {
  const t = make(["Оля", "Петро"], ["tea"]);
  t.ask(["p1"]);
  t.f.until("verdict");
  t.inner.dead.add("p0");
  t.f.until("ask");
  assert.deepEqual(t.f.pub.back, ["p0"]);
  assert.deepEqual(t.f.pub.alive, { p0: true, p1: false });
  t.game.dispose();
});

function toRun(names: string[]) {
  const t = make(names);
  (t.game as unknown as { station: number; stations: number }).stations = 1;
  t.ask([]);
  t.f.until("brief");
  assert.equal(t.f.pub.trial, null);
  assert.ok(t.f.pub.run);
  return t;
}

test("утеча: дух наздоганяє й забирає квиток, живий із трьома правильними біжить далі", () => {
  const t = toRun(["Оля", "Петро", "Марта"]);
  t.inner.dead.add("p2");
  Object.assign(t.inner.runners.get("p2")!, { at: 3 });
  Object.assign(t.inner.runners.get("p1")!, { at: 4 });
  t.f.until("run");
  assert.equal(t.f.pub.run!.sides, null, "поки сортують, правди немає");
  t.run({ p0: 4, p1: 1, p2: 4 });
  assert.equal(t.f.pub.phase, "step");
  const truth = t.f.pub.run!.sides!;
  assert.deepEqual(t.f.priv.p1.run!.sides.map((s, i) => s === truth[i]), [true, false, false, false], "на телефоні видно, де саме помилка");
  assert.deepEqual(t.f.pub.run!.swaps, [{ ghost: "p2", victim: "p1" }]);
  assert.deepEqual([t.f.pub.alive.p1, t.f.pub.alive.p2], [false, true]);
  assert.equal(t.f.pub.run!.at.p0.step, 3, "чотири правильні — три кроки живому");
  t.game.dispose();
});

test("утеча: темрява їсть відсталих, та хтось один завжди має квиток", () => {
  const t = toRun(["Оля", "Петро"]);
  let waves = 0;
  while (t.f.pub.phase !== "exit" && waves < 12) {
    t.run({});
    waves++;
    if (t.f.pub.phase === "step") {
      assert.ok(t.ids.some((id) => t.f.pub.alive[id]), "без живих потяг не їде");
      const r = t.f.pub.run!;
      if (r.ticket && r.eaten.length < t.ids.length) assert.ok(!r.eaten.includes(r.ticket), "з'їдений квитка не ловить");
      assert.equal(t.f.pub.run!.dark, Array.from({ length: waves }, (_, i) => wgDark(i + 1)).reduce((a, b) => a + b));
      t.f.advance(WG_TIMING.step + 100);
    }
  }
  assert.equal(t.f.pub.phase, "exit");
  t.game.dispose();
});

test("утеча: хто дійшов до локомотива, той перший за балами", () => {
  const t = toRun(["Оля", "Петро"]);
  t.f.ctx.addScore("p1", 0);
  (t.game as unknown as { scored: Map<string, number> }).scored.set("p1", 2000);
  Object.assign(t.inner.runners.get("p0")!, { at: WG_TRAIN - 2 });
  t.run({ p0: 4, p1: 0 });
  assert.deepEqual([t.f.pub.phase, t.f.pub.run!.at.p0.at, t.f.pub.run!.sides?.length], ["step", WG_TRAIN, WG_RUN_ITEMS], "останнє сортування теж показуємо");
  assert.equal(t.f.pub.winner, null);
  t.f.until("exit");
  assert.equal(t.f.pub.winner, "p0");
  assert.ok(t.f.pub.gained.p0 >= 1900);
  t.f.until("final");
  assert.equal(t.f.pub.awards[0].playerId, "p0");
  t.game.dispose();
});

test("сім порожніх крісел: якщо всі зникли, гру доводить сервер", () => {
  const t = make(["Оля", "Петро", "Марта", "Ярема", "Галя", "Зорян", "Квітка", "Іван"]);
  for (const p of t.f.players) Object.assign(p, { connected: false });
  t.f.until("run");
  t.f.until("final");
  assert.ok(t.f.pub.winner);
  assert.equal(new Set(WG_KINDS.map((k) => WG_TRIALS[k].title)).size, WG_KINDS.length);
  assert.equal(WG_KINDS.length, 14);
  t.game.dispose();
});
