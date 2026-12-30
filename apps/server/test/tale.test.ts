import { test } from "node:test";
import assert from "node:assert/strict";
import { TALE_LINE_MAX, TALE_POINTS, type TalePrivate, type TalePublic } from "@vechirka/shared";
import { TALE_TURNS, TaleGame, taleCount, taleGame, taleWriter } from "../src/games/tale/TaleGame.ts";
import * as content from "../src/games/tale/content.ts";
import { fakeContext } from "./fakeContext.ts";

const { TALE_STARTS, TALE_STARTS_ADULT, TALE_CLIFFS, TALE_CLIFFS_ADULT, TALE_OPEN, TALE_OPEN_ADULT, TALE_GOALS, TALE_GOALS_ADULT, TALE_ENDINGS, TALE_ENDINGS_ADULT } = content;

function setup(names = ["Оля", "Петро", "Іван"], opt: { adult?: boolean; mode?: string } = {}) {
  const t = fakeContext<TalePublic, TalePrivate>(names);
  t.ctx.adult = opt.adult;
  t.ctx.mode = opt.mode;
  const game = new TaleGame(t.ctx);
  game.start();
  return Object.assign(t, { game });
}
type T = ReturnType<typeof setup>;

const act = (t: T, id: string, a: unknown) => t.game.onAction(id, a);

function writeAll(t: T, skip: string[] = []) {
  for (const p of t.players) if (t.priv[p.id].task && !skip.includes(p.id)) act(t, p.id, { type: "line", text: `${p.name} пише хід ${t.pub.turn}` });
}

/** Перемотати до іншого ходу чи фази */
function next(t: T) {
  const was = `${t.pub.phase}${t.pub.turn}${t.pub.bookIndex}${t.pub.round}`;
  for (let i = 0; i < 1000 && `${t.pub.phase}${t.pub.turn}${t.pub.bookIndex}${t.pub.round}` === was; i++) t.advance(250);
}

/** Дійти до розділу */
function round(t: T, n: number) {
  for (let i = 0; i < 300 && t.pub.round < n; i++) next(t);
  assert.equal(t.pub.round, n);
}

test("тексти: ідентифікатори унікальні, герої вписуються в кожну казку, бажання впізнаються", () => {
  const ids = [...TALE_STARTS, ...TALE_STARTS_ADULT, ...TALE_CLIFFS, ...TALE_CLIFFS_ADULT, ...TALE_OPEN, ...TALE_OPEN_ADULT].map((x) => x.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const c of [...TALE_CLIFFS, ...TALE_CLIFFS_ADULT, ...TALE_OPEN, ...TALE_OPEN_ADULT]) {
    const all = c.lines.join(" ");
    assert.equal(all.split("{a}").length, 2, c.id);
    assert.equal(all.split("{b}").length, 2, c.id);
  }
  for (const c of [...TALE_CLIFFS, ...TALE_CLIFFS_ADULT]) assert.match(c.lines.at(-1)!, /…$/u, `${c.id} обривається`);
  const goals = [...TALE_GOALS, ...TALE_GOALS_ADULT];
  assert.equal(new Set(goals.map((g) => g.text)).size, goals.length);
  for (const g of goals) {
    assert.match(g.line.toLocaleLowerCase("uk"), g.key, g.text);
    assert.ok(g.line.length <= TALE_LINE_MAX);
  }
  for (const e of [...TALE_ENDINGS, ...TALE_ENDINGS_ADULT]) assert.ok(e.length <= TALE_LINE_MAX);
});

test("розклад авторів: за хід — одна казка на гравця, ніхто не пише одну казку двічі поспіль", () => {
  for (let n = 3; n <= 8; n++) {
    const s = taleCount(n);
    assert.ok(s >= 2 && s <= 4 && s <= n);
    const all = new Set<number>();
    for (let turn = 0; turn < TALE_TURNS; turn++) {
      const writers = Array.from({ length: s }, (_, story) => taleWriter(story, turn, s, n));
      writers.forEach((w) => all.add(w));
      assert.equal(new Set(writers).size, s, `n=${n}, хід ${turn}: автори різні`);
      if (turn > 0) for (let story = 0; story < s; story++) assert.notEqual(taleWriter(story, turn, s, n), taleWriter(story, turn - 1, s, n));
    }
    assert.equal(all.size, n, `n=${n}: пишуть усі`);
  }
});

test("герої: вигадані гравцями виходять у казки; без імені чи таємниці не беруть", () => {
  const t = setup();
  t.until("cast");
  act(t, "p0", { type: "hero", name: "кума Галя.", secret: "" });
  assert.ok(t.priv.p0.error);
  act(t, "p0", { type: "hero", name: "кума Галя.", secret: "краде ложки." });
  assert.deepEqual(t.priv.p0.hero, { name: "кума Галя", secret: "краде ложки" });
  assert.deepEqual(t.pub.done, ["p0"]);
  t.until("write");
  assert.equal(t.pub.books.length, 3);
  const book = t.pub.books.find((b) => b.heroes.includes("кума Галя"))!;
  assert.match(book.opener, /кума Галя. Таємниця героя: краде ложки\.$/u);
});

test("наосліп: видно лише попереднє речення; після кожної казки — голосування й автори", () => {
  const t = setup();
  t.until("write");
  assert.ok(t.pub.books.every((s) => s.lines.length === 0), "поки пишуть — текстів на ТВ немає");
  assert.ok(t.priv.p0.task!.prevIsOpener);
  writeAll(t);
  t.advance(2000);
  assert.equal(t.pub.turn, 0, "ще є час підкинути річ у наступне речення");
  for (const p of t.players) if (t.priv[p.id].toss) act(t, p.id, { type: "toss", word: t.priv[p.id].toss!.options[0] });
  t.advance(2000);
  assert.equal(t.pub.turn, 1, "усі написали й підкинули — наступний хід одразу");
  assert.match(t.priv.p0.task!.prev, /пише хід 0/);
  writeAll(t, ["p2"]);
  t.until("read");
  assert.equal(t.pub.bookIndex, 0);
  assert.equal(t.pub.books[0].lines.length, TALE_TURNS);
  assert.ok(t.pub.books[0].lines.every((l) => l.text && l.author === null), "під час читання авторів не видно");
  assert.equal(t.pub.books[1].lines.length, 0, "наступна казка ще закрита");
  assert.equal(t.pub.lineAt.length, TALE_TURNS + 1);
  t.until("vote");
  assert.equal(t.pub.cards.length, TALE_TURNS);
  const auto = t.pub.cards.find((c) => c.auto)!;
  act(t, "p1", { type: "vote", id: auto.id });
  assert.deepEqual(t.priv.p1.myVotes, [], "за рядки гри не голосуємо");
  const card = t.pub.cards.find((c) => !c.auto)!;
  const author = t.players.map((p) => p.id).find((id) => t.priv[id].mine.includes(card.id))!;
  act(t, author, { type: "vote", id: card.id });
  assert.deepEqual(t.priv[author].myVotes, [], "за себе не можна");
  const fans = t.players.map((p) => p.id).filter((id) => id !== author);
  for (const f of fans) act(t, f, { type: "vote", id: card.id });
  t.until("result");
  const c = t.pub.cards.find((x) => x.id === card.id)!;
  assert.equal(c.author, author);
  assert.ok(c.best);
  assert.equal(c.points, TALE_POINTS.line + 2 * TALE_POINTS.vote.blind + TALE_POINTS.best.blind);
  assert.ok(t.pub.cards.filter((x) => x.auto).every((x) => x.points === 0 && x.author === null));
  t.until("read");
  assert.equal(t.pub.bookIndex, 1, "далі — друга казка");
});

test("кіт забув кінець: казку зачитано до обриву, розв'язки — всі водночас, найкраща стає в книжку", () => {
  const t = setup(["А", "Б", "В", "Г", "Ґ", "Д"]);
  round(t, 2);
  assert.equal(t.pub.kind, "ending");
  t.until("read");
  assert.equal(t.pub.books.length, 1);
  assert.equal(t.pub.books[0].heroes.length, 2);
  assert.match(t.pub.books[0].lines.at(-1)!.text, /…$/u);
  const told = t.pub.books[0].lines.length;
  t.until("write");
  assert.equal(t.players.filter((p) => t.priv[p.id].task?.last).length, 6, "пишуть усі");
  writeAll(t, ["p5"]);
  t.until("show");
  assert.equal(t.pub.cards.length, 5, "хто промовчав — без розв'язки");
  assert.equal(t.pub.lineAt.length, 5);
  assert.ok(t.pub.cards.every((c) => c.author === null));
  assert.equal(t.game.laughable(), null);
  t.advance(t.pub.lineAt[0] + 200);
  assert.ok(t.game.laughable()?.key.startsWith("tale-2-show-"));
  t.until("vote");
  assert.equal(t.pub.votesEach, 2);
  const id = t.priv.p0.mine[0];
  for (const p of ["p1", "p2", "p3"]) act(t, p, { type: "vote", id });
  t.until("result");
  const c = t.pub.cards.find((x) => x.id === id)!;
  assert.ok(c.best);
  assert.equal(c.points, TALE_POINTS.line + 3 * TALE_POINTS.vote.ending + TALE_POINTS.best.ending);
  assert.equal(t.pub.books[0].lines.length, told + 1);
  assert.equal(t.pub.books[0].lines.at(-1)!.author, "p0");
});

test("спільна казка: за кожне речення голосують, а бажання потім судить компанія", () => {
  const t = setup(["А", "Б", "В", "Г"], { mode: "short" });
  round(t, 2);
  assert.equal(t.pub.kind, "open");
  t.until("write");
  assert.equal(new Set(t.players.map((p) => t.priv[p.id].goal)).size, 4, "бажання різні");
  assert.equal(t.pub.goals.length, 0, "і таємні");
  const turns = t.pub.totalTurns;
  for (let turn = 0; turn < turns; turn++) {
    assert.equal(t.pub.turn, turn);
    writeAll(t);
    t.until("vote");
    assert.equal(t.pub.cards.length, 4);
    const id = t.priv.p1.mine[0];
    for (const p of ["p0", "p2", "p3"]) act(t, p, { type: "vote", id });
    t.until("result");
    assert.equal(t.pub.books[0].lines.length, turn + 1, "у книжку йде рівно одне речення");
    assert.equal(t.pub.books[0].lines.at(-1)!.author, "p1");
    next(t);
  }
  assert.equal(t.pub.phase, "read");
  t.until("judge");
  assert.equal(t.pub.goals.length, 4);
  act(t, "p0", { type: "judge", id: "p0", ok: true });
  assert.deepEqual(t.priv.p0.judged, {}, "своє бажання не судять");
  for (const p of t.players) for (const g of t.pub.goals) if (g.playerId !== p.id) act(t, p.id, { type: "judge", id: g.playerId, ok: g.playerId === "p0" });
  t.until("verdict");
  assert.deepEqual(t.pub.goals.filter((g) => g.ok).map((g) => g.playerId), ["p0"]);
  assert.equal(t.pub.goals.find((g) => g.playerId === "p0")!.yes.length, 3);
  t.until("scores");
  assert.equal(t.pub.gained.p0, turns * TALE_POINTS.line + TALE_POINTS.goal);
  t.until("final");
  assert.ok(t.pub.awards.some((a) => a.id === "goal" && a.playerId === "p0"));
  assert.ok(t.pub.awards.some((a) => a.id === "votes" && a.playerId === "p1"));
});

test("усі мовчать: гра дограє сама, без порожніх рядків", () => {
  for (const mode of ["main", "blind", "short"]) {
    const t = setup(["А", "Б", "В"], { mode });
    for (let i = 0; i < 400 && t.pub.phase !== "final"; i++) {
      for (const b of t.pub.books) for (const l of b.lines) assert.ok(l.text, `${mode}: ${t.pub.phase}`);
      next(t);
    }
    assert.equal(t.pub.phase, "final", mode);
    assert.deepEqual(t.scores, {});
  }
});

test("18+: дорослі казки лише в режимі 18+", () => {
  const grown = new Set([...TALE_STARTS_ADULT, ...TALE_CLIFFS_ADULT, ...TALE_OPEN_ADULT].map((x) => x.title));
  const seen = (adult: boolean) => {
    let n = 0;
    for (let i = 0; i < 4; i++) {
      const t = setup(["А", "Б", "В", "Г"], { adult });
      for (let k = 0; k < 3 * i; k++) t.ctx.random();
      t.until("write");
      n += t.pub.books.filter((s) => grown.has(s.title)).length;
    }
    return n;
  };
  assert.equal(seen(false), 0);
  assert.ok(seen(true) > 0);
  const lib = (adult: boolean, mode: string) => taleGame.library!({ adult, mode } as never).length;
  assert.ok(lib(true, "main") > lib(false, "main"));
  assert.ok(lib(false, "main") > lib(false, "blind"));
});
