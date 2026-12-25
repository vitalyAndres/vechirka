import { test } from "node:test";
import assert from "node:assert/strict";
import { WG_FEET, WG_KINDS, WG_POINTS, WG_RUN_ITEMS, WG_SIGNS, WG_TEA, WG_TRAIN, WG_TRIALS, wgCart, type WgKind, type WgPrivate, type WgPublic } from "@vechirka/shared";
import { WagonGame, WG_TIMING, wgDark } from "../src/games/wagon/WagonGame.ts";
import { WG_QUESTIONS } from "../src/games/wagon/content.ts";
import { WG_SORTS } from "../src/games/wagon/sorts.ts";
import { judge, liar, markOf, someone } from "../src/games/wagon/trials.ts";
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
  t.run({ p0: 4, p1: 1, p2: 4 });
  assert.equal(t.f.pub.phase, "step");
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
  assert.deepEqual([t.f.pub.phase, t.f.pub.winner], ["exit", "p0"]);
  assert.ok(t.f.pub.gained.p0 >= 1900);
  t.f.until("final");
  assert.equal(t.f.pub.awards[0].playerId, "p0");
  t.game.dispose();
});

test("сім порожніх крісел: якщо всі зникли, гру доводить сервер", () => {
  const t = make(["Оля", "Петро", "Марта", "Ярема", "Галя", "Зорян", "Квітка", "Іван"]);
  for (const p of t.f.players) Object.assign(p, { connected: false });
  t.f.until("final");
  assert.ok(t.f.pub.winner);
  assert.equal(new Set(WG_KINDS.map((k) => WG_TRIALS[k].title)).size, 8);
  t.game.dispose();
});
