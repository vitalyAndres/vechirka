import { test } from "node:test";
import assert from "node:assert/strict";
import { TALE_BEST_BONUS, TALE_LINE_POINTS, TALE_VOTE_POINTS, type TalePrivate, type TalePublic } from "@vechirka/shared";
import { TALE_TURNS, TaleGame, taleCount, taleWriter } from "../src/games/tale/TaleGame.ts";
import { TALE_STARTS, TALE_STARTS_ADULT } from "../src/games/tale/content.ts";
import { fakeContext } from "./fakeContext.ts";

function setup(names = ["Оля", "Петро", "Іван"], adult = false) {
  const t = fakeContext<TalePublic, TalePrivate>(names);
  t.ctx.adult = adult;
  const game = new TaleGame(t.ctx);
  game.start();
  return Object.assign(t, { game });
}

/** Усі, у кого є завдання, пишуть речення */
function writeAll(t: ReturnType<typeof setup>, skip: string[] = []) {
  for (const p of t.players) {
    const task = t.priv[p.id].task;
    if (task && !skip.includes(p.id)) t.game.onAction(p.id, { type: "line", text: `${p.name}: речення ${task.turn} у казці ${task.story}` });
  }
}

test("розклад авторів: за хід — одна казка на гравця, ніхто не пише одну казку двічі поспіль", () => {
  for (let n = 3; n <= 8; n++) {
    const s = taleCount(n);
    assert.ok(s >= 2 && s <= 4 && s <= n);
    for (let turn = 0; turn < TALE_TURNS; turn++) {
      const writers = Array.from({ length: s }, (_, story) => taleWriter(story, turn, s, n));
      assert.equal(new Set(writers).size, s, `n=${n}, хід ${turn}: автори різні`);
      if (turn > 0) for (let story = 0; story < s; story++) assert.notEqual(taleWriter(story, turn, s, n), taleWriter(story, turn - 1, s, n));
    }
    // Кожен пише хоч щось
    const all = new Set<number>();
    for (let turn = 0; turn < TALE_TURNS; turn++) for (let story = 0; story < s; story++) all.add(taleWriter(story, turn, s, n));
    assert.equal(all.size, n, `n=${n}: пишуть усі`);
  }
  const ids = [...TALE_STARTS, ...TALE_STARTS_ADULT].map((x) => x.id);
  assert.equal(new Set(ids).size, ids.length);
});

test("автор бачить лише попереднє речення; хто не встиг — дописує гра", () => {
  const t = setup();
  t.until("write");
  assert.equal(t.pub.stories.length, 3);
  assert.ok(t.pub.stories.every((s) => s.lines.length === 0), "поки пишуть — текстів на ТВ немає");
  const first = t.priv.p0.task!;
  assert.ok(first.prevIsOpener);
  assert.equal(first.prev, t.pub.stories[first.story].opener);
  writeAll(t);
  t.advance(2000);
  assert.equal(t.pub.turn, 0, "ще є час підкинути річ у наступне речення");
  for (const p of t.players) if (t.priv[p.id].toss) t.game.onAction(p.id, { type: "toss", word: t.priv[p.id].toss!.options[0] });
  t.advance(2000);
  assert.equal(t.pub.turn, 1, "усі написали й підкинули — наступний хід одразу");
  const second = t.priv.p0.task!;
  assert.notEqual(second.story, first.story);
  assert.ok(!second.prevIsOpener);
  assert.match(second.prev, /речення 0/, "бачить лише попереднє речення");
  // p2 мовчить на другому ході — його речення допише гра
  writeAll(t, ["p2"]);
  t.until("read");
  const lines = t.pub.stories.flatMap((s) => s.lines);
  assert.equal(lines.length, 3 * TALE_TURNS);
  assert.ok(lines.every((l) => l.text && l.author === null), "під час читання авторів не видно");
  assert.equal(lines.filter((l) => l.auto).length, 3 * TALE_TURNS - 3 - 2, "дописано грою все, що не написали (хід 1 без p2 і всі наступні)");
  assert.equal(t.pub.lineAt.length, TALE_TURNS + 1);
  assert.equal(t.pub.readIndex, 0);
  // Ведучий читає казки по черзі
  for (let i = 1; i < 3; i++) {
    for (let k = 0; k < 400 && t.pub.readIndex !== i; k++) t.advance(250);
    assert.equal(t.pub.phase, "read");
    assert.equal(t.pub.readIndex, i);
  }
  t.until("vote");
});

test("голосування за найкращий рядок: не за свій і не за рядки гри; очки за речення, голоси й корону", () => {
  const t = setup();
  t.until("write");
  for (let turn = 0; turn < TALE_TURNS; turn++) {
    writeAll(t, turn === 0 ? ["p2"] : []);
    t.until(turn + 1 < TALE_TURNS ? "write" : "read");
    if (turn + 1 < TALE_TURNS) for (let k = 0; k < 400 && t.pub.turn !== turn + 1; k++) t.advance(250);
  }
  t.until("vote");
  const lines = t.pub.stories.flatMap((s) => s.lines);
  const autoLine = lines.find((l) => l.auto)!;
  const p0line = t.priv.p0.mine.find((id) => !lines.find((l) => l.id === id)!.auto)!;
  t.game.onAction("p0", { type: "vote", id: p0line });
  assert.deepEqual(t.priv.p0.myVotes, [], "за себе не можна");
  t.game.onAction("p1", { type: "vote", id: autoLine.id });
  assert.deepEqual(t.priv.p1.myVotes, [], "за рядки гри не голосуємо");
  t.game.onAction("p1", { type: "vote", id: p0line });
  t.game.onAction("p2", { type: "vote", id: p0line });
  const p1line = t.priv.p1.mine[0];
  t.game.onAction("p0", { type: "vote", id: p1line });
  t.until("result");
  const r = t.pub.results.find((x) => x.id === p0line)!;
  assert.equal(r.author, "p0");
  assert.ok(r.best);
  assert.equal(r.points, TALE_LINE_POINTS + 2 * TALE_VOTE_POINTS + TALE_BEST_BONUS);
  assert.ok(t.pub.results.filter((x) => x.auto).every((x) => x.points === 0 && x.author === null));
  assert.ok(t.pub.stories.every((s) => s.lines.every((l) => l.auto || l.author)), "у результатах автори видно");
  t.until("scores");
  const p0written = t.pub.gained.p0;
  assert.ok(p0written >= r.points);
});

test("гра: два раунди, другий ×2, від 5 гравців — 2 голоси й половина казок, фінал з нагородами", () => {
  const t = setup(["А", "Б", "В", "Г", "Ґ", "Д"]);
  const titles = new Set<string>();
  for (let round = 1; round <= 2; round++) {
    t.until("write");
    assert.equal(t.pub.multiplier, round);
    assert.equal(t.pub.stories.length, 3, "6 гравців — 3 казки");
    for (const s of t.pub.stories) titles.add(s.title);
    for (let turn = 0; turn < TALE_TURNS; turn++) {
      assert.equal(t.players.filter((p) => t.priv[p.id].task).length, 3, "за хід пишуть троє");
      writeAll(t);
      for (let k = 0; k < 400 && t.pub.phase === "write" && t.pub.turn === turn; k++) t.advance(250);
    }
    t.until("vote");
    assert.equal(t.pub.votesEach, 2);
    for (const p of t.players) {
      const ok = t.pub.stories.flatMap((s) => s.lines).filter((l) => !t.priv[p.id].mine.includes(l.id));
      t.game.onAction(p.id, { type: "vote", id: ok[0].id });
      t.game.onAction(p.id, { type: "vote", id: ok[1].id });
      assert.equal(t.priv[p.id].myVotes.length, 2);
    }
    t.until("result");
  }
  assert.equal(titles.size, 6, "казки не повторюються");
  t.until("final");
  assert.ok(t.pub.awards.length >= 2);
  assert.ok(t.pub.awards.some((a) => a.id === "votes"));
});

test("18+: у пул потрапляють дорослі зачини", () => {
  const adultIds = new Set(TALE_STARTS_ADULT.map((x) => x.id));
  let seen = false;
  for (let i = 0; i < 4 && !seen; i++) {
    const t = setup(["А", "Б", "В", "Г"], true);
    for (let k = 0; k < 3 * i; k++) t.ctx.random();
    t.until("write");
    seen = t.pub.stories.some((s) => adultIds.has(TALE_STARTS_ADULT.find((x) => x.title === s.title)?.id ?? ""));
  }
  assert.ok(seen);
});
