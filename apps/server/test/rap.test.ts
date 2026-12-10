import { test } from "node:test";
import assert from "node:assert/strict";
import {
  RAP_BRAVE_BONUS,
  RAP_HYPE_MAX,
  RAP_PREFIXES,
  RAP_SUFFIXES,
  RAP_VOTE_POINTS,
  RAP_WIN_BONUS,
  rapLineText,
  type RapPrivate,
  type RapPublic,
} from "@vechirka/shared";
import { RapGame } from "../src/games/rap/RapGame.ts";
import { RAP_TEMPLATES, RAP_TEMPLATES_ADULT } from "../src/games/rap/content.ts";
import { fakeContext } from "./fakeContext.ts";

function setup(names = ["Оля", "Петро", "Іван"]) {
  const t = fakeContext<RapPublic, RapPrivate>(names);
  const game = new RapGame(t.ctx);
  game.start();
  return Object.assign(t, { game });
}
type T = ReturnType<typeof setup>;

function pickNicks(t: T) {
  t.until("nick");
  for (const p of t.players) {
    const o = t.priv[p.id].nickOptions!;
    // Шукаємо вільну комбінацію серед своїх варіантів
    for (const s of o.suffixes) {
      const text = `${RAP_PREFIXES.find((x) => x.id === o.prefixes[0].id)!.text} ${s}`;
      if (!Object.values(t.pub.nicks).includes(text)) {
        t.game.onAction(p.id, { type: "nick", prefix: o.prefixes[0].id, suffix: s });
        break;
      }
    }
  }
}

function writeAll(t: T, mode: (pid: string) => "self" | "tts" = () => "tts") {
  t.until("write");
  for (const p of t.players) {
    const words = t.priv[p.id].blanks.map((_, i) => `${p.id}-w${i + 1}`);
    t.game.onAction(p.id, { type: "words", words });
    t.game.onAction(p.id, { type: "mode", mode: mode(p.id) });
  }
}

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
    if (tpl.kind === "diss") assert.ok(text.includes("{rival}"), tpl.id);
    else assert.ok(!text.includes("{rival}"), tpl.id);
  }
  // Вистачає на 8 гравців без повторів
  assert.ok(RAP_TEMPLATES.filter((t) => t.kind === "intro").length >= 8);
  assert.ok(RAP_TEMPLATES.filter((t) => t.kind === "diss").length >= 8);
  assert.equal(new Set(RAP_SUFFIXES).size, RAP_SUFFIXES.length);
});

test("псевдоніми: вибір з половинок, зайнятий не дають, хто не обрав — отримує випадковий", () => {
  const t = setup();
  t.until("nick");
  const o0 = t.priv.p0.nickOptions!;
  assert.equal(o0.prefixes.length, 6);
  assert.equal(o0.suffixes.length, 8);
  t.game.onAction("p0", { type: "nick", prefix: "mc", suffix: "Пінопласт" });
  assert.equal(t.pub.nicks.p0, "MC Пінопласт");
  assert.equal(t.pub.nickSay.p0, "Ем-Сі Пінопласт");
  t.game.onAction("p1", { type: "nick", prefix: "mc", suffix: "Пінопласт" });
  assert.equal(t.pub.nicks.p1, undefined);
  assert.match(t.priv.p1.error!, /зайнято/);
  // Невідома половинка — ігноруємо
  t.game.onAction("p1", { type: "nick", prefix: "mc", suffix: "Хакер" });
  assert.equal(t.pub.nicks.p1, undefined);
  t.game.onAction("p1", { type: "nick", prefix: "lil", suffix: "Вафля" });
  assert.equal(t.pub.nicks.p1, "Ліл Вафля");
  t.until("roundIntro");
  assert.ok(t.pub.nicks.p2, "p2 отримав псевдонім автоматично");
  assert.equal(new Set(Object.values(t.pub.nicks)).size, 3);
});

test("слова підставляються у вірш; не встиг — гра дописує і читає сама", () => {
  const t = setup();
  pickNicks(t);
  t.until("write");
  assert.equal(t.pub.roundInfo!.kind, "intro");
  const blanks = t.priv.p0.blanks;
  assert.ok(blanks.length >= 4 && blanks.every((b) => b.q && b.value === null));
  // Порожнє слово — помилка
  t.game.onAction("p0", { type: "words", words: blanks.map(() => "") });
  assert.match(t.priv.p0.error!, /Заповни/);
  t.game.onAction("p0", { type: "words", words: blanks.map((_, i) => `слово${i + 1}`) });
  const verse = t.priv.p0.verse!;
  const text = verse.lines.map(rapLineText).join("\n");
  for (let i = 1; i <= blanks.length; i++) assert.ok(text.includes(`слово${i}`), text);
  assert.ok(text.includes(t.pub.nicks.p0), "псевдонім у тексті");
  assert.ok(verse.lines.flat().some((s) => s.w && s.t === "слово1"));
  assert.ok(!t.pub.done.includes("p0"), "ще не обрано, хто читає");
  t.game.onAction("p0", { type: "mode", mode: "self" });
  assert.ok(t.pub.done.includes("p0"));
  // Решта не встигли
  t.until("stage");
  const seen = new Map<string, string>();
  for (let i = 0; i < 3; i++) {
    t.until("perform");
    const p = t.pub.performance!;
    seen.set(p.author, p.mode);
    assert.equal(p.lines.length, p.lineAt.length);
    assert.ok(p.say.every((s) => !s.includes("{")), "у вимові немає дужок");
    if (p.author === "p0") assert.ok(rapLineText(p.lines.flat()).includes("слово1"));
    else assert.ok(!rapLineText(p.lines.flat()).includes("…"), "дописано запасними словами");
    if (i < 2) t.until("stage");
  }
  assert.deepEqual(Object.fromEntries([...seen].sort()), { p0: "self", p1: "tts", p2: "tts" });
});

test("вогники від залу: не від автора, з обмеженням", () => {
  const t = setup();
  pickNicks(t);
  writeAll(t);
  t.until("perform");
  const author = t.pub.performance!.author;
  const fan = t.players.find((p) => p.id !== author)!.id;
  t.game.onAction(author, { type: "hype" });
  for (let i = 0; i < RAP_HYPE_MAX + 10; i++) {
    t.game.onAction(fan, { type: "hype" });
    t.advance(160);
  }
  assert.equal(t.pub.performance!.hype, RAP_HYPE_MAX);
});

test("голосування і бали: голоси × раунд, бонус переможцю, бонус за власний голос", () => {
  const t = setup(["Оля", "Петро", "Іван", "Марта"]);
  pickNicks(t);
  writeAll(t, (pid) => (pid === "p1" ? "self" : "tts"));
  t.until("vote");
  assert.equal(t.pub.ballot.length, 4);
  assert.equal(t.pub.votesEach, 1);
  // За себе — не можна
  t.game.onAction("p0", { type: "vote", author: "p0" });
  assert.deepEqual(t.priv.p0.myVotes, []);
  t.game.onAction("p0", { type: "vote", author: "p1" });
  t.game.onAction("p2", { type: "vote", author: "p1" });
  t.game.onAction("p3", { type: "vote", author: "p2" });
  // Передумав — один голос переходить
  t.game.onAction("p3", { type: "vote", author: "p1" });
  assert.deepEqual(t.priv.p3.myVotes, ["p1"]);
  t.game.onAction("p1", { type: "vote", author: "p0" });
  t.advance(1000);
  assert.equal(t.pub.phase, "result", "усі проголосували — не чекаємо таймера");
  const r1 = t.pub.results.find((r) => r.author === "p1")!;
  assert.equal(r1.voters.length, 3);
  assert.ok(r1.winner);
  assert.equal(r1.brave, RAP_BRAVE_BONUS);
  assert.equal(r1.points, 3 * RAP_VOTE_POINTS + RAP_WIN_BONUS + RAP_BRAVE_BONUS);
  assert.equal(t.pub.results[0].author, "p1");
  t.until("scores");
  assert.equal(t.scores.p1, r1.points);

  // Раунд 2 — батл: у кожного суперник, по колу, очки ×2
  t.until("write");
  assert.equal(t.pub.roundInfo!.kind, "diss");
  assert.equal(t.pub.multiplier, 2);
  const rivals = t.pub.rivals;
  assert.deepEqual(Object.keys(rivals).sort(), ["p0", "p1", "p2", "p3"]);
  assert.equal(new Set(Object.values(rivals)).size, 4);
  for (const [a, r] of Object.entries(rivals)) assert.notEqual(a, r);
  assert.equal(t.priv.p0.rivalNick, t.pub.nicks[rivals.p0]);
  for (const p of t.players) {
    t.game.onAction(p.id, { type: "words", words: t.priv[p.id].blanks.map(() => "бум") });
    t.game.onAction(p.id, { type: "mode", mode: "tts" });
  }
  t.until("perform");
  assert.ok(rapLineText(t.pub.performance!.lines.flat()).includes(t.pub.nicks[t.pub.rivals[t.pub.performance!.author]]), "суперник у тексті");
  t.until("vote");
  t.game.onAction("p0", { type: "vote", author: "p2" });
  t.until("result");
  const r2 = t.pub.results.find((r) => r.author === "p2")!;
  assert.equal(r2.points, 2 * (RAP_VOTE_POINTS + RAP_WIN_BONUS));
  t.until("final");
  assert.ok(t.pub.awards.some((a) => a.id === "hitmaker" && a.playerId === "p1"));
  assert.ok(t.pub.awards.some((a) => a.id === "brave" && a.playerId === "p1"));
});

test("5+ гравців — по два голоси", () => {
  const t = setup(["А", "Б", "В", "Г", "Ґ"]);
  pickNicks(t);
  writeAll(t);
  t.until("vote");
  assert.equal(t.pub.votesEach, 2);
  t.game.onAction("p0", { type: "vote", author: "p1" });
  t.game.onAction("p0", { type: "vote", author: "p2" });
  t.game.onAction("p0", { type: "vote", author: "p3" });
  assert.deepEqual(t.priv.p0.myVotes, ["p1", "p2"], "третій голос не додається");
  t.game.onAction("p0", { type: "vote", author: "p1" });
  assert.deepEqual(t.priv.p0.myVotes, ["p2"], "повторний дотик знімає голос");
});
