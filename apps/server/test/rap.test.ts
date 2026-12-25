import { test } from "node:test";
import assert from "node:assert/strict";
import {
  RAP_BATTLE_POT,
  RAP_BATTLE_WIN,
  RAP_BEATS,
  RAP_BRAVE_BONUS,
  RAP_CROWD_BONUS,
  RAP_CYPHER_VOTE,
  RAP_CYPHER_WIN,
  RAP_FACT_MAX,
  RAP_GROOVE_POINTS,
  RAP_LINE_MAX,
  RAP_OHO_MAX,
  RAP_OHO_POINTS,
  RAP_PREFIXES,
  RAP_RHYME_BONUS,
  RAP_SUFFIXES,
  RAP_VOTE_POINTS,
  RAP_WIN_BONUS,
  rapLineText,
  rapRhymes,
  type RapPrivate,
  type RapPublic,
} from "@vechirka/shared";
import { RapGame } from "../src/games/rap/RapGame.ts";
import { RAP_ATTACKS, RAP_ATTACKS_ADULT, RAP_CYPHER, RAP_CYPHER_ADULT, RAP_FACTS, RAP_OPENERS, RAP_REPLIES } from "../src/games/rap/bars.ts";
import { RAP_TEMPLATES, RAP_TEMPLATES_ADULT } from "../src/games/rap/content.ts";
import { fakeContext } from "./fakeContext.ts";

const NAMES = ["Оля", "Петро", "Іван", "Марта", "Тарас", "Іра", "Богдан", "Софія"];

function setup(n = 3) {
  const t = fakeContext<RapPublic, RapPrivate>(NAMES.slice(0, n));
  const game = new RapGame(t.ctx);
  game.start();
  return Object.assign(t, { game });
}
type T = ReturnType<typeof setup>;

/** До фази phase у раунді round (і кроці step) */
function reach(t: T, phase: RapPublic["phase"], round: number, step?: number) {
  for (let i = 0; i < 8000 && !(t.pub.phase === phase && t.pub.round === round && (!step || t.pub.step === step)); i++) t.advance(100);
  assert.deepEqual([t.pub.phase, t.pub.round], [phase, round]);
}

const allBars = () => [...RAP_OPENERS.values()];

test("заготовки: кожне слово {n} є в рядках, 4–8 рядків, підказки і запасні слова на місці", () => {
  const ids = new Set<string>();
  for (const tpl of [...RAP_TEMPLATES, ...RAP_TEMPLATES_ADULT]) {
    assert.ok(!ids.has(tpl.id), tpl.id);
    ids.add(tpl.id);
    assert.ok(tpl.lines.length >= 4 && tpl.lines.length <= 8, tpl.id);
    const text = tpl.lines.join("\n");
    tpl.blanks.forEach((b, i) => {
      assert.ok(text.includes(`{${i + 1}}`), `${tpl.id}: {${i + 1}}`);
      assert.ok(b.q && b.hint && b.fallback.length >= 2, `${tpl.id}: ${i + 1}`);
    });
    assert.ok(!text.includes(`{${tpl.blanks.length + 1}}`), tpl.id);
    assert.ok(text.includes("{me}"), tpl.id);
    assert.equal(tpl.kind === "diss", text.includes("{rival}"), tpl.id);
  }
  assert.ok(RAP_TEMPLATES.length >= 8);
  assert.equal(new Set(RAP_SUFFIXES).size, RAP_SUFFIXES.length);
});

test("зачини: усі готові закінчення й підказки справді римуються і вміщаються в рядок", () => {
  const all = allBars();
  assert.equal(all.length, new Set(all.map((o) => o.id)).size);
  for (const o of all) {
    assert.ok(o.finish.length >= 4 && o.hints.length >= 4, o.id);
    for (const x of [...o.finish, ...o.hints]) assert.ok(rapRhymes(x, o.ends, o.line), `${o.id}: ${x}`);
    for (const x of o.finish) assert.ok(x.length <= RAP_LINE_MAX, `${o.id}: ${x}`);
    assert.equal(!!o.fact, o.line.includes("{f}"), o.id);
  }
  for (const o of [...RAP_CYPHER, ...RAP_CYPHER_ADULT]) assert.ok(!/\{/.test(o.line), o.id);
  for (const q of RAP_FACTS) {
    assert.ok(RAP_ATTACKS.some((o) => o.fact === q.id), `на «${q.q}» нема диса`);
    for (const b of q.bots) assert.ok(b.length <= RAP_FACT_MAX, b);
  }
  // Восьмеро беруть по три відповіді; загальних дисів вистачає на трьох
  assert.ok(RAP_REPLIES.length >= 8 && RAP_ATTACKS.filter((o) => !o.fact).length >= 6);
});

test("рима: закінчення зараховується, те саме слово — ні", () => {
  const ends = ["іх", "их"];
  assert.ok(rapRhymes("Її пиріжки — лише для своїх!", ends, "краще за всіх,"));
  assert.ok(!rapRhymes("і танцює краще за всіх", ends, "краще за всіх,"));
  assert.ok(!rapRhymes("а я їм борщ", ends, "краще за всіх,"));
  assert.ok(!rapRhymes("", ends, "краще за всіх,"));
});

test("псевдоніми й досьє: зайнятий не дають, хто не обрав — отримує випадковий", () => {
  const t = setup();
  t.until("nick");
  const o = t.priv.p0.nickOptions!;
  t.game.onAction("p0", { type: "nick", prefix: o.prefixes[0].id, suffix: o.suffixes[0] });
  const mine = `${RAP_PREFIXES.find((x) => x.id === o.prefixes[0].id)!.text} ${o.suffixes[0]}`;
  assert.equal(t.pub.nicks.p0, mine);
  t.game.onAction("p1", { type: "nick", prefix: o.prefixes[0].id, suffix: o.suffixes[0] });
  assert.ok(t.priv.p1.error && !t.pub.nicks.p1);
  // Псевдонім є, а досьє ще ні — гравець не готовий
  assert.ok(!t.pub.done.includes("p0"));
  assert.equal(t.priv.p0.facts!.length, 2);
  t.game.onAction("p0", { type: "facts", facts: ["  голубів... ", ""] });
  assert.ok(t.pub.done.includes("p0"));
  assert.equal(t.priv.p0.facts, null);
  assert.ok(!JSON.stringify(t.pub).includes("голубів"), "зізнання не видно до батлу");
  reach(t, "roundIntro", 1);
  assert.equal(new Set(Object.values(t.pub.nicks)).size, 3);
});

function blind(t: T, mode: (id: string) => "self" | "tts" = () => "tts") {
  reach(t, "write", 1);
  for (const p of t.players) {
    t.game.onAction(p.id, { type: "words", words: t.priv[p.id].blanks.map((_, i) => `${p.id}-w${i + 1}`) });
    t.game.onAction(p.id, { type: "beat", beat: "troisti" });
    t.game.onAction(p.id, { type: "mode", mode: mode(p.id) });
  }
}

test("наосліп: слова стають у вірш, рядки лягають на сильні долі; не встиг — гра дописує сама", () => {
  const t = setup();
  reach(t, "write", 1);
  t.game.onAction("p0", { type: "words", words: ["a"] });
  assert.ok(t.priv.p0.error);
  t.game.onAction("p0", { type: "words", words: t.priv.p0.blanks.map((_, i) => `слово${i + 1}`) });
  assert.ok(t.priv.p0.verse && !JSON.stringify(t.priv.p0.verse).includes("слово1"), "текст — сюрприз");
  t.game.onAction("p0", { type: "beat", beat: "chip" });
  t.game.onAction("p0", { type: "mode", mode: "self" });
  for (let i = 0; i < 3; i++) {
    t.until("stage");
    const p = t.pub.performance!;
    assert.equal(p.beatMs, 60_000 / RAP_BEATS.find((b) => b.id === p.beat)!.bpm);
    let end = 0;
    for (const b of p.bars) {
      const beat = b.at / p.beatMs;
      assert.ok(Math.abs(beat - Math.round(beat)) < 0.01 && Math.round(beat) % 2 === 0, `рядок з долі ${beat}`);
      assert.ok(b.at >= end - 1, "рядки не накладаються");
      end = b.at + b.ms;
      assert.ok(!/[{}]/.test(rapLineText(b.line)));
    }
    assert.ok(p.duration > end);
    if (p.performers[0] === "p0") {
      assert.equal(p.beat, "chip");
      assert.ok(p.bars.every((b) => b.mode === "self"));
      assert.ok(p.bars.some((b) => b.say.includes("слово1")));
    } else assert.ok(p.bars.every((b) => b.mode === "tts"));
    t.until("perform");
    while (t.pub.phase === "perform") t.advance(200);
  }
  assert.equal(t.pub.phase, "vote");
});

test("ритм: один плеск на долю, повний ритм дає бали глядачу й автору", () => {
  const t = setup();
  blind(t);
  t.until("perform");
  const p = t.pub.performance!;
  const author = p.performers[0];
  const [a, b] = t.players.map((x) => x.id).filter((x) => x !== author);
  for (let i = 0; i < 10; i++) t.game.onAction(a, { type: "groove" });
  t.game.onAction(author, { type: "groove" });
  t.advance(300);
  const one = t.pub.groove[a];
  assert.ok(one > 0 && one < 20, `серія дотиків — це один плеск: ${one}`);
  assert.equal(t.pub.groove[author], undefined);
  while (t.pub.phase === "perform") {
    for (const id of [a, b]) t.game.onAction(id, { type: "groove" });
    t.advance(p.beatMs);
  }
  reach(t, "vote", 1);
  t.game.onAction(a, { type: "vote", id: author });
  t.until("result");
  const r = t.pub.results.find((x) => x.author === author)!;
  assert.equal(r.crowd, RAP_CROWD_BONUS);
  assert.equal(r.points, RAP_VOTE_POINTS + RAP_WIN_BONUS + RAP_CROWD_BONUS);
  t.until("scores");
  assert.equal(t.pub.gained[a], RAP_GROOVE_POINTS);
  assert.equal(t.scores[a], RAP_GROOVE_POINTS);
});

test("голосування наосліп: не за себе, бонус переможцю й за живий звук; від 5 гравців — два голоси", () => {
  const t = setup(5);
  blind(t, (id) => (id === "p0" ? "self" : "tts"));
  reach(t, "vote", 1);
  assert.equal(t.pub.votesEach, 2);
  t.game.onAction("p0", { type: "vote", id: "p0" });
  assert.deepEqual(t.priv.p0.myVotes, []);
  for (const id of ["p1", "p2", "p3"]) t.game.onAction(id, { type: "vote", id: "p0" });
  t.game.onAction("p1", { type: "vote", id: "p2" });
  t.game.onAction("p1", { type: "vote", id: "p3" });
  assert.deepEqual(t.priv.p1.myVotes, ["p0", "p2"]);
  t.until("result");
  const win = t.pub.results[0];
  assert.deepEqual([win.author, win.winner, win.brave], ["p0", true, RAP_BRAVE_BONUS]);
  assert.equal(win.points, 3 * RAP_VOTE_POINTS + RAP_WIN_BONUS + RAP_BRAVE_BONUS);
});

test("сайфер: усі закінчують ті самі рядки, автори таємні до результату, рима дає бонус", () => {
  const t = setup(4);
  reach(t, "write", 2);
  assert.equal(t.pub.openers.length, 2);
  const o = RAP_OPENERS.get(t.priv.p0.tasks[0].options[0].id)!;
  const o2 = RAP_OPENERS.get(t.priv.p0.tasks[1].options[0].id)!;
  t.game.onAction("p0", { type: "lines", lines: [{ pick: 0, text: "" }] });
  assert.ok(t.priv.p0.error);
  t.game.onAction("p0", { type: "lines", lines: [{ pick: 0, text: `моє слово — ${o.hints[0]}` }, { pick: 0, text: "зовсім не в риму бульк" }] });
  t.game.onAction("p1", { type: "lines", lines: [{ pick: 0, text: "і тут без рими бульк" }, { pick: 0, text: o2.finish[0] }] });
  for (const k of [0, 1]) {
    t.until("perform");
    const p = t.pub.performance!;
    assert.deepEqual([p.kind, p.performers, p.bars.length], ["cypher", [], 5]);
    assert.ok(p.bars.every((b) => b.by === null));
    // Хто не дописав, за тих гра бере різні закінчення
    assert.equal(new Set(p.bars.map((b) => b.say)).size, 5);
    t.until("vote");
    assert.ok(t.pub.ballot.every((b) => b.author === null));
    assert.ok(!JSON.stringify(t.pub.ballot).includes("p0"));
    const mine = t.priv.p0.own[0];
    t.game.onAction("p0", { type: "vote", id: mine });
    assert.deepEqual(t.priv.p0.myVotes, []);
    for (const id of ["p1", "p2"]) t.game.onAction(id, { type: "vote", id: mine });
    t.until("result");
    const r = t.pub.results.find((x) => x.author === "p0")!;
    assert.equal(r.rhyme, k === 0 ? RAP_RHYME_BONUS : 0);
    assert.equal(r.points, 2 * RAP_CYPHER_VOTE + RAP_CYPHER_WIN + r.rhyme);
    assert.equal(t.pub.results.find((x) => x.author === "p2")!.rhyme, 0, "за рядок гри рими не дають");
    t.advance(500);
    if (k === 0) t.until("stage");
  }
  t.until("scores");
});

test("батл: зізнання суперника стає зброєю, відповідь — на почутий дис, банк ділиться за голосами", () => {
  const t = setup(4);
  t.until("nick");
  for (const p of t.players) t.game.onAction(p.id, { type: "facts", facts: [`таємниця-${p.id}`, `дивина-${p.id}`] });
  reach(t, "roundIntro", 3);
  const [pair, other] = t.pub.battles;
  assert.deepEqual([pair.length, other.length], [2, 2]);
  const [a, b] = pair;
  reach(t, "write", 3, 1);
  const task = t.priv[a].tasks[0];
  assert.equal(task.options.length, 3);
  assert.equal(task.options.filter((x) => x.text.includes(`-${b}`)).length, 2, "два диси — про зізнання суперника");
  assert.ok(task.options.every((x) => !/[{}]/.test(x.text)));
  assert.equal(t.priv[a].rivalNick, t.pub.nicks[b]);
  const hint = (x: { hints: string[] }) => `ось тобі ${x.hints[0]}`;
  t.game.onAction(a, { type: "lines", lines: [{ pick: 1, text: hint(task.options[1]) }], mode: "self" });
  for (const p of t.players.filter((x) => x.id !== a)) t.game.onAction(p.id, { type: "lines", lines: [{ pick: 0, text: "без рими бульк" }], mode: "tts" });
  reach(t, "write", 3, 2);
  // Суперник бачить, що про нього сказали, і відповідає саме на це
  assert.equal(t.priv[b].heard!.nick, t.pub.nicks[a]);
  assert.equal(rapLineText(t.priv[b].heard!.lines[1]), hint(task.options[1]));
  assert.equal(rapLineText(t.priv[b].heard!.lines[0]), task.options[1].text);
  for (const p of t.players) t.game.onAction(p.id, { type: "lines", lines: [{ pick: 0, text: "і знову без рими бульк" }] });
  t.until("perform");
  const p = t.pub.performance!;
  assert.deepEqual(p.performers, pair);
  assert.deepEqual(p.bars.map((x) => x.by), [a, a, b, b, a, a, b, b]);
  assert.deepEqual(p.bars.filter((x) => x.by === a).map((x) => x.mode), ["self", "self", "self", "self"]);
  // «Ого!» — лише за чужий панч, що вже пролунав, і не більше трьох
  const [x, y] = other;
  t.game.onAction(x, { type: "oho" });
  assert.equal(t.priv[x].ohoLeft, RAP_OHO_MAX, "панча ще не було");
  t.advance(p.bars[1].at + 100);
  for (let i = 0; i < 5; i++) t.game.onAction(x, { type: "oho" });
  t.game.onAction(a, { type: "oho" });
  assert.equal(t.pub.performance!.bars[1].oho, RAP_OHO_MAX);
  t.until("vote");
  assert.deepEqual([...t.pub.actors].sort(), [...other].sort(), "дуелянти не голосують");
  t.game.onAction(a, { type: "vote", id: b });
  t.game.onAction(x, { type: "vote", id: a });
  t.game.onAction(y, { type: "vote", id: a });
  t.until("result");
  const r = t.pub.results.find((q) => q.author === a)!;
  assert.equal(r.points, RAP_BATTLE_POT + RAP_BATTLE_WIN + RAP_BRAVE_BONUS + RAP_RHYME_BONUS + RAP_OHO_MAX * RAP_OHO_POINTS);
  assert.equal(t.pub.results.find((q) => q.author === b)!.points, 0);
});

test("батл утрьох: усі голосують, але не за себе; дис і відповідь ідуть по колу", () => {
  const t = setup(3);
  reach(t, "write", 3, 1);
  const [ring] = t.pub.battles;
  assert.equal(ring.length, 3);
  for (const [i, id] of ring.entries()) assert.equal(t.priv[id].rivalNick, t.pub.nicks[ring[(i + 1) % 3]]);
  reach(t, "write", 3, 2);
  for (const [i, id] of ring.entries()) assert.equal(t.priv[id].heard!.nick, t.pub.nicks[ring[(i + 2) % 3]]);
  t.until("vote");
  assert.equal(t.pub.actors.length, 3);
});

for (const n of [3, 4, 5, 6, 7, 8])
  test(`${n} гравців: гра доходить до фіналу без жодного натискання, усі в батлі по разу`, () => {
    const t = setup(n);
    t.ctx.adult = n % 2 === 0;
    reach(t, "roundIntro", 3);
    assert.deepEqual(t.pub.battles.flat().sort(), t.players.map((p) => p.id).sort());
    assert.ok(t.pub.battles.every((b) => b.length === 2 || b.length === 3));
    t.until("final");
    // Дорослі зачини — лише з увімкненим режимом
    const adult = new Set([...RAP_CYPHER_ADULT, ...RAP_ATTACKS_ADULT].map((o) => o.id));
    if (!t.ctx.adult) assert.ok(![...t.ctx.usedContent].some((id) => adult.has(id)));
    assert.ok(Object.values(t.scores).every((s) => s >= 0));
  });
