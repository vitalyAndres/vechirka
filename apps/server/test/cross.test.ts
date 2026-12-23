import { test } from "node:test";
import assert from "node:assert/strict";
import { ALB_CONTACT_MS, CW, CW_PLAN, cwBlots, cwCell, cwClean, cwSame, cwSquares, type CwMode, type CwPrivate, type CwPublic } from "@vechirka/shared";
import { CrossGame, CW_TIMING, cwCount } from "../src/games/cross/CrossGame.ts";
import { crossingsOf, dealWords, makeFakes, makeLayout } from "../src/games/cross/layout.ts";
import { CW_GROWN, CW_WORDS } from "../src/games/cross/words.ts";
import { fakeContext } from "./fakeContext.ts";

const rnd = (seed = 5) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

test("слова: лише українські літери, без повторів, підказка не виказує кореня", () => {
  assert.ok(CW_WORDS.length > 400 && CW_GROWN.length >= 40);
  const all = [...CW_WORDS, ...CW_GROWN];
  assert.equal(new Set(all.map((e) => e.word)).size, all.length);
  assert.equal(new Set(all.map((e) => e.clue)).size, all.length);
  for (const { word, clue } of all) {
    assert.match(word, /^[а-щьюяєіїґ]{3,9}$/, word);
    assert.ok(clue.length >= 8 && clue.length <= 80, `${word}: ${clue}`);
    assert.ok(!clue.toLowerCase().includes(word.slice(0, Math.max(3, Math.min(5, word.length - 1)))), `${word}: ${clue}`);
  }
});

test("сітка: влазить у шпальту, зв'язна, на перетинах літери ті самі, нічого не злипається", () => {
  const r = rnd();
  for (const n of [8, 10, 13, 16]) {
    const l = makeLayout(CW_WORDS, n, r);
    assert.ok(l.words.length >= n - 1 && l.cols <= CW.cols && l.rows <= CW.rows);
    const cells = new Map<string, string>();
    for (const w of l.words)
      [...w.e.word].forEach((ch, i) => {
        const key = cwCell(w, i).join();
        assert.equal(cells.get(key) ?? ch, ch);
        cells.set(key, ch);
      });
    // Кожен ланцюжок сусідніх клітинок — справжнє слово сітки
    const words = new Set(l.words.map((w) => `${w.x},${w.y},${w.dir},${w.e.word}`));
    for (const key of cells.keys()) {
      const [x, y] = key.split(",").map(Number);
      for (const [dir, dx, dy] of [["h", 1, 0], ["v", 0, 1]] as const) {
        if (cells.has(`${x - dx},${y - dy}`)) continue;
        let s = "";
        for (let i = 0; cells.has(`${x + dx * i},${y + dy * i}`); i++) s += cells.get(`${x + dx * i},${y + dy * i}`);
        if (s.length > 1) assert.ok(words.has(`${x},${y},${dir},${s}`), s);
      }
    }
    const near = crossingsOf(l.words);
    assert.ok(near.every((q) => q.length >= 1));
    const deal = dealWords(near, ["a", "b", "c", "d"], r);
    const each = ["a", "b", "c", "d"].map((id) => deal.filter((x) => x === id).length);
    assert.ok(Math.max(...each) - Math.min(...each) <= 1);
  }
});

test("підробки: та сама довжина, не відповідь; тиха сходиться з сусідами, гучна ні", () => {
  const r = rnd(9);
  for (const { word } of CW_WORDS.slice(0, 150)) {
    const cross = [0, 2];
    const list = makeFakes(word, cross, r);
    assert.ok(list.length >= 2 && list.length <= 3, word);
    for (const f of list) {
      assert.equal(f.text.length, word.length);
      assert.notEqual(f.text, word);
      assert.equal(cross.some((i) => f.text[i] !== word[i]), f.loud, `${word} ${f.text}`);
    }
  }
});

test("клітинки: ґ це г, апостроф і пробіли не заважають, різні літери — пляма", () => {
  assert.equal(cwClean(" Ка-Ва’! "), "кава");
  assert.ok(cwSame("ґудзик", "гудзик"));
  const w = (o: object) => ({ n: 1, dir: "h" as const, x: 0, y: 0, len: 3, owner: null, by: null, clue: null, lock: false, text: null as string | null, ...o });
  const list = [w({ text: "кіт" }), w({ dir: "v", text: "сон" })];
  assert.deepEqual(cwBlots(list).map((s) => [s.x, s.y, s.letters]), [[0, 0, ["к", "с"]]]);
  assert.equal(cwSquares(list).length, 5);
});

function game(names: string[], mode: CwMode = "main") {
  const f = fakeContext<CwPublic, CwPrivate>(names);
  f.ctx.mode = mode;
  const g = new CrossGame(f.ctx);
  g.start();
  const inner = g as unknown as { words: { entry: { word: string } }[] };
  return {
    f,
    g,
    answer: (i: number) => inner.words[i].entry.word,
    spies: () => f.players.filter((p) => f.priv[p.id].spy).map((p) => p.id),
    honest: () => f.players.filter((p) => !f.priv[p.id].spy).map((p) => p.id),
    act: (id: string, a: object) => g.onAction(id, a),
    /** Усі пишуть правильно */
    fill() {
      for (const p of f.players) for (const m of f.priv[p.id].mine) g.onAction(p.id, { t: "write", i: m.i, text: inner.words[m.i].entry.word });
    },
  };
}

test("секрети: відповіді бачить лише диверсант, у загальному стані їх нема", () => {
  const t = game(["А", "Б", "В", "Г"]);
  t.f.until("work");
  assert.equal(t.spies().length, 1);
  const pub = JSON.stringify(t.f.pub);
  t.f.pub.words.forEach((_, i) => assert.ok(!pub.includes(`"${t.answer(i)}"`)));
  assert.ok(!pub.includes("spy") && t.f.pub.words.every((w) => w.clue === null && w.owner));
  for (const id of t.honest()) assert.ok(t.f.priv[id].smudgeAt === null && t.f.priv[id].mine.every((m) => !m.answer && !m.fakes));
  const spy = t.f.priv[t.spies()[0]];
  assert.ok(spy.mine.every((m) => m.answer && m.fakes!.length >= 2));
  assert.equal(t.f.pub.words.length, cwCount(4, "main"));
});

test("запис: лише своє слово й лише потрібної довжини; підглянута літера коштує половину", () => {
  const t = game(["А", "Б", "В"]);
  t.f.until("work");
  const [me, other] = t.honest();
  const mine = t.f.priv[me].mine[0].i;
  t.act(other, { t: "write", i: mine, text: t.answer(mine) });
  assert.equal(t.f.pub.words[mine].text, null);
  t.act(me, { t: "write", i: mine, text: t.answer(mine) + "а" });
  assert.equal(t.f.pub.words[mine].text, null);
  t.act(me, { t: "hint", i: mine });
  const h = Object.entries(t.f.priv[me].mine[0].hints);
  assert.ok(h.length === 1 && t.answer(mine)[Number(h[0][0])] === h[0][1]);
  t.act(me, { t: "write", i: mine, text: t.answer(mine).toUpperCase() });
  assert.equal(t.f.pub.words[mine].text, t.answer(mine));
  for (const bad of [null, 5, {}, { t: "write" }, { t: "write", i: 99, text: "а" }, { t: "smudge", i: mine, at: 0 }, { t: "write", i: "x", text: {} }]) t.act(me, bad as object);
  assert.equal(t.f.pub.words[mine].text, t.answer(mine));
});

test("чисте коло: правильні слова, коректор, викритий диверсант, бали", () => {
  const t = game(["А", "Б", "В", "Г"]);
  t.f.until("work");
  t.fill();
  assert.equal(cwBlots(t.f.pub.words).length, 0);
  for (const p of t.f.players) t.act(p.id, { t: "ready", on: true });
  t.f.advance(CW_TIMING.grace + 50);
  assert.equal(t.f.pub.phase, "desk");
  for (const p of t.f.players) t.act(p.id, { t: "pick", i: 2 });
  t.f.advance(CW_TIMING.grace * 2 + 50);
  assert.equal(t.f.pub.phase, "proof");
  assert.deepEqual([t.f.pub.proofs[0].i, t.f.pub.proofs[0].ok, t.f.pub.words[2].lock], [2, true, true]);
  t.f.until("vote");
  const spy = t.spies()[0];
  t.act(spy, { t: "accuse", id: spy });
  t.act(t.honest()[0], { t: "accuse", id: null });
  assert.equal(t.f.pub.done.length, 0);
  for (const id of t.honest()) t.act(id, { t: "accuse", id: spy });
  t.f.until("print");
  assert.ok(t.f.pub.lines.every((l) => l.ok));
  assert.deepEqual(t.f.scores, {});
  t.f.until("unmask");
  const r = t.f.pub.result!;
  assert.ok(r.caught && r.accused === spy);
  assert.equal(r.points[spy], 0);
  const me = t.honest()[0];
  assert.equal(r.points[me], t.f.pub.words.filter((w) => w.owner === me).length * CW.word + CW.clean + CW.catch);
  assert.equal(t.f.scores[me], r.points[me]);
  t.f.until("role");
  assert.equal(t.f.pub.issue, 2);
  assert.notDeepEqual(t.spies(), [spy]);
  t.f.until("final");
  assert.ok(t.f.pub.awards.length > 0);
});

test("підміна літери: потай, з паузою, коректор помічає чужий почерк, слово йде на загал", () => {
  const t = game(["А", "Б", "В", "Г"]);
  t.f.until("work");
  t.fill();
  const spy = t.spies()[0];
  const me = t.honest()[0];
  const i = t.f.priv[me].mine[0].i;
  t.act(spy, { t: "smudge", i, at: 0 });
  assert.equal(t.f.pub.words[i].text, t.answer(i));
  t.f.advance(CW_TIMING.smudgeFirst + 10);
  t.act(me, { t: "smudge", i, at: 0 });
  assert.equal(t.f.pub.words[i].text, t.answer(i));
  t.act(spy, { t: "smudge", i, at: 0 });
  assert.notEqual(t.f.pub.words[i].text, t.answer(i));
  assert.equal(t.f.pub.words[i].by, me);
  const j = t.f.priv[t.honest()[1]].mine[0].i;
  t.act(spy, { t: "smudge", i: j, at: 0 });
  assert.equal(t.f.pub.words[j].text, t.answer(j));
  t.f.until("desk");
  t.act(t.honest()[1], { t: "pick", i });
  t.f.until("proof");
  const p = t.f.pub.proofs[0];
  assert.deepEqual([p.i, p.ok, p.smudged, p.by], [i, false, true, me]);
  assert.deepEqual(t.f.scores, {});
  assert.ok(t.f.pub.words[i].clue && t.f.pub.words[i].owner === null);
  t.f.until("work");
  // Рятує будь-хто, перший і вписує
  const hero = t.honest()[2];
  t.act(hero, { t: "write", i, text: t.answer(i) });
  t.act(me, { t: "write", i, text: "а".repeat(t.answer(i).length) });
  assert.deepEqual([t.f.pub.words[i].text, t.f.pub.words[i].by], [t.answer(i), hero]);
  assert.ok(!t.f.priv[me].mine.some((m) => m.i === i));
});

test("здали не всі: чекаємо одного недовго; хто вийшов, того слова дописують інші", () => {
  const t = game(["А", "Б", "В", "Г"]);
  t.f.until("work");
  for (const p of t.f.players.slice(0, 3)) t.act(p.id, { t: "ready", on: true });
  assert.ok(t.f.pub.timer!.endsAt - t.f.ctx.now() <= CW_TIMING.last);
  const u = game(["А", "Б", "В", "Г"]);
  u.f.until("work");
  const gone = u.f.players[1];
  const his = u.f.priv[gone.id].mine.map((m) => m.i);
  gone.connected = false;
  u.g.onConnectionChange();
  assert.ok(his.every((i) => u.f.pub.words[i].owner === null && u.f.pub.words[i].clue));
});

test("режими: у «Параної» диверсантів 0–2, терміновий — три номери без летючки", () => {
  const seen = new Set<number>();
  for (let k = 0; k < 14; k++) {
    const f = fakeContext<CwPublic, CwPrivate>(["А", "Б", "В", "Г", "Д", "Е"]);
    f.ctx.mode = "paranoia";
    for (let i = 0; i < k * 5; i++) f.ctx.random();
    new CrossGame(f.ctx).start();
    f.until("work");
    seen.add(f.players.filter((p) => f.priv[p.id].spy).length);
  }
  assert.deepEqual([...seen].sort(), [0, 1, 2]);
  const t = game(["А", "Б", "В"], "blitz");
  const phases = new Set<string>();
  let top = 0;
  for (let i = 0; i < 3000 && t.f.pub.phase !== "final"; i++) {
    t.f.advance(500);
    phases.add(t.f.pub.phase);
    top = Math.max(top, t.f.pub.issue);
  }
  assert.equal(top, CW_PLAN.blitz.issues);
  assert.ok(!phases.has("desk") && phases.has("unmask") && phases.has("final"));
});

test("боти дограють самі, а слова не повторюються між номерами", () => {
  const f = fakeContext<CwPublic, CwPrivate>(["А", "Б", "В", "Г", "Д", "Е", "Є", "Ж"]);
  for (const p of f.players) p.bot = true;
  new CrossGame(f.ctx).start();
  f.until("print");
  assert.ok(f.pub.lines.filter((l) => l.text).length >= f.pub.lines.length * 0.7);
  f.until("final");
  assert.ok(f.ctx.usedContent.size >= cwCount(8, "main") * 2 - 3);
  assert.ok(Object.values(f.scores).every((n) => n > 0));
});

test("альбатрос видзьобує слово, його треба вписати знову", () => {
  const t = game(["А", "Б", "В"]);
  t.f.until("work");
  assert.equal(t.g.albatross(), null);
  t.fill();
  const plan = t.g.albatross()!;
  const i = Number(plan.el!.split("-")[2]);
  t.f.advance(ALB_CONTACT_MS + 10);
  assert.deepEqual([t.f.pub.words[i].text, t.f.pub.bird], [null, i]);
});
