import { test } from "node:test";
import assert from "node:assert/strict";
import { MANUAL_POINTS, MANUAL_SECRET_MAX, type ManualPrivate, type ManualPublic } from "@vechirka/shared";
import { ManualGame, bannedWord, guessesThing, manualGame, usesWord } from "../src/games/manual/ManualGame.ts";
import { MANUAL_SECRETS, MANUAL_SECRETS_ADULT, MANUAL_TOPICS, MANUAL_WORDS } from "../src/games/manual/content.ts";
import { fakeContext } from "./fakeContext.ts";

function setup(names = ["Оля", "Петро", "Іван"], mode?: string) {
  const t = fakeContext<ManualPublic, ManualPrivate>(names);
  t.ctx.mode = mode;
  const game = new ManualGame(t.ctx);
  game.start();
  return Object.assign(t, { game });
}

test("секретне слово зараховується в різних відмінках", () => {
  assert.ok(usesWord("Візьміть бегемота за хвіст", "бегемот"));
  assert.ok(usesWord("Помішайте шкарпеткою", "шкарпетка"));
  assert.ok(usesWord("Додайте майонезу!", "майонез"));
  assert.ok(!usesWord("Додайте солі", "майонез"));
  assert.equal(new Set(MANUAL_TOPICS.map((t) => t.id)).size, MANUAL_TOPICS.length);
  assert.equal(new Set(MANUAL_WORDS).size, MANUAL_WORDS.length);
});

test("прилади: описи не містять заборонених слів і вміщаються, відповіді не плутаються між собою", () => {
  const all = [...MANUAL_SECRETS, ...MANUAL_SECRETS_ADULT];
  assert.equal(new Set(all.map((x) => x.id)).size, all.length);
  for (const x of all) {
    for (const s of x.steps) {
      assert.equal(bannedWord(s, x), null, `${x.title}: ${s}`);
      assert.ok(s.length <= MANUAL_SECRET_MAX, `${x.title}: ${s.length} — ${s}`);
    }
    assert.ok(guessesThing(x.title, x));
    assert.ok(guessesThing(`це ${x.title}`, x), x.title);
    for (const a of x.alt ?? []) assert.ok(guessesThing(a, x), a);
  }
  const umbrella = all.find((x) => x.title === "парасоля")!;
  assert.ok(guessesThing("мабуть, парасолька?", umbrella));
  assert.ok(!guessesThing("ліхтар", umbrella));
  assert.equal(bannedWord("Сховайтесь від дощу", umbrella), "дощу");
});

test("кроки: слово підкидає сусід, вплетено — бонус авторові, ні — тому, хто підкинув; голосують не за себе", () => {
  const t = setup();
  t.until("gift");
  assert.equal(t.pub.round, 1);
  t.game.onAction("p0", { type: "gift", word: "два слова" });
  assert.ok(t.priv.p0.error);
  t.game.onAction("p0", { type: "gift", word: "Синхрофазотрон" });
  const to = t.priv.p0.gift!.to;
  t.until("write");
  assert.equal(t.pub.stepCount, 6, "3 гравці — по два кроки");
  assert.equal(t.priv[to].slots[0].word, "синхрофазотрон");
  assert.ok(t.priv[to].slots[0].gifted);
  const third = t.players.map((p) => p.id).find((id) => id !== "p0" && id !== to)!;
  t.game.onAction("p0", { type: "step", index: t.priv[to].slots[0].index, text: "злом" });
  assert.equal(t.priv[to].slots[0].text, null, "чужий крок писати не можна");
  for (const s of t.priv[to].slots) t.game.onAction(to, { type: "step", index: s.index, text: `Візьміть ${s.word}` });
  t.game.onAction("p0", { type: "step", index: t.priv.p0.slots[0].index, text: "Просто поспіть" });
  t.until("read");
  assert.equal(t.game.laughable(), null, "до першого кроку сміятися нема з чого");
  assert.ok(t.pub.steps.every((s) => s.text && s.author === null && s.giver === null), "під час читання авторів не видно");
  assert.equal(t.pub.stepAt.length, 6);
  t.until("vote");
  const best = t.priv[to].mine[0];
  t.game.onAction(to, { type: "vote", index: best });
  assert.deepEqual(t.priv[to].myVotes, [], "за себе не можна");
  t.game.onAction("p0", { type: "vote", index: t.priv[third].mine[0] });
  assert.deepEqual(t.priv.p0.myVotes, [], "за кроки гри не голосуємо");
  t.game.onAction("p0", { type: "vote", index: best });
  t.game.onAction(third, { type: "vote", index: best });
  t.until("result");
  const r = t.pub.steps[best];
  assert.equal(r.author, to);
  assert.equal(r.giver, "p0");
  assert.ok(r.best && r.used);
  assert.equal(r.points, 2 * MANUAL_POINTS.vote + MANUAL_POINTS.best + MANUAL_POINTS.gift);
  assert.ok(t.pub.steps.filter((x) => x.author === null).every((x) => x.points === 0));
  t.until("scores");
  assert.equal(t.pub.gained[to], r.points + MANUAL_POINTS.word);
});

test("несправності: біду вигадує один, ремонтує інший, очки за пару — обом", () => {
  const t = setup(["А", "Б", "В", "Г"]);
  t.until("write");
  const topic = t.pub.topic!.id;
  t.until("problem");
  assert.equal(t.pub.kind, "faults");
  assert.equal(t.pub.topic!.id, topic, "ламається те, що щойно зібрали");
  assert.equal(t.pub.stepCount, 8);
  for (const p of t.players) for (const f of t.priv[p.id].faults) t.game.onAction(p.id, { type: "fault", index: f.index, text: `Біда від ${p.id}` });
  t.until("solution");
  for (const p of t.players) {
    assert.equal(t.priv[p.id].faults.length, 2);
    for (const f of t.priv[p.id].faults) {
      assert.ok(f.problem && !f.problem.endsWith(p.id), "свою біду не ремонтують");
      t.game.onAction(p.id, { type: "fault", index: f.index, text: `Ремонт від ${p.id}` });
    }
  }
  t.until("read");
  assert.equal(t.pub.stepAt.length, 16);
  assert.ok(t.pub.faults.every((f) => f.problemBy === null && f.solutionBy === null));
  t.advance(t.pub.stepAt[1] + 100);
  assert.equal(t.game.laughable()!.authors.length, 2);
  t.until("vote");
  const target = t.pub.faults[0];
  const fans = t.players.map((p) => p.id).filter((id) => !t.priv[id].mine.includes(0));
  assert.equal(fans.length, 2);
  for (const p of t.players) t.game.onAction(p.id, { type: "vote", index: 0 });
  t.until("result");
  const f = t.pub.faults[0];
  assert.deepEqual([...f.voters].sort(), fans.sort());
  assert.equal(target.problem, `Біда від ${f.problemBy}`);
  assert.equal(target.solution, `Ремонт від ${f.solutionBy}`);
  t.until("scores");
  const points = 2 * MANUAL_POINTS.faultVote + MANUAL_POINTS.faultBest;
  assert.equal(t.pub.gained[f.problemBy!], points);
  assert.equal(t.pub.gained[f.solutionBy!], points);
});

test("прилад без назви: заборонені слова, підказки по одній, очки за швидкість і авторові", () => {
  const t = setup(["А", "Б", "В"], "secret");
  t.until("describe");
  assert.equal(t.pub.topic, null);
  const s = t.priv.p0.secret!;
  t.game.onAction("p0", { type: "describe", steps: ["Раз", "", "Три"] });
  assert.ok(t.priv.p0.error);
  t.game.onAction("p0", { type: "describe", steps: ["Раз", `Це ${s.banned[0]}`, "Три"] });
  assert.match(t.priv.p0.error!, /заборонене/);
  t.game.onAction("p0", { type: "describe", steps: ["Раз раз", "Два два", "Три три"] });
  assert.equal(t.priv.p0.error, null);
  const title = s.title;
  t.until("guess");
  for (let i = 0; i < 400 && t.pub.secret?.author !== "p0"; i++) t.advance(500);
  const v = t.pub.secret!;
  assert.deepEqual(v.steps, ["Раз раз"]);
  assert.equal(v.answer, null);
  t.game.onAction("p0", { type: "guess", text: title });
  assert.equal(t.pub.secret!.guessed.length, 0, "автор не вгадує");
  t.game.onAction("p1", { type: "guess", text: "щось не те" });
  assert.equal(t.pub.secret!.misses.length, 1);
  t.advance(1000);
  t.game.onAction("p1", { type: "guess", text: title });
  assert.deepEqual(t.pub.secret!.guessed, [{ playerId: "p1", points: MANUAL_POINTS.guess[0] }]);
  for (let i = 0; i < 100 && t.pub.secret!.steps.length < 3; i++) t.advance(500);
  t.game.onAction("p2", { type: "guess", text: title });
  t.until("reveal");
  assert.equal(t.pub.secret!.answer, title);
  assert.equal(t.pub.secret!.guessed[1].points, MANUAL_POINTS.guess[2]);
  assert.equal(t.pub.secret!.authorPoints, 2 * MANUAL_POINTS.secretAuthor);
  t.until("scores");
  assert.equal(t.pub.gained.p0, 2 * MANUAL_POINTS.secretAuthor);
  t.until("final");
  assert.ok(t.pub.awards.some((a) => a.id === "guess"));
});

test("усі мовчать: кожен режим догравається, теми не повторюються", () => {
  for (const mode of ["main", "steps", "secret"]) {
    const t = setup(["А", "Б", "В", "Г", "Ґ"], mode);
    const topics = new Set<string>();
    for (let i = 0; i < 6000 && t.pub.phase !== "final"; i++) {
      if (t.pub.phase === "write") topics.add(t.pub.topic!.id);
      t.advance(500);
    }
    assert.equal(t.pub.phase, "final", mode);
    assert.equal(topics.size, { main: 1, steps: 3, secret: 0 }[mode]);
  }
  const lib = (adult: boolean, mode: string) => manualGame.library!({ adult, mode } as never).length;
  assert.equal(lib(false, "secret"), MANUAL_SECRETS.length);
  assert.ok(lib(true, "main") > lib(false, "main"));
});
