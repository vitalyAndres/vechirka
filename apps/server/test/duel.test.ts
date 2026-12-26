process.env.DUEL_RULES ??= "none";
process.env.DUEL_SCENES ??= "goat,ufo";
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  DUEL_FORFEIT_POINTS,
  DUEL_KNOCKOUT_BONUS,
  DUEL_POINTS,
  SHOWDOWN_VOTE_POINTS,
  SHOWDOWN_WIN_BONUS,
  type DuelPrivate,
  type DuelPublic,
} from "@vechirka/shared";
import { DuelGame, DUEL_TIMING, SHOWDOWN_ID } from "../src/games/duel/DuelGame.ts";
import { fakeContext } from "./fakeContext.ts";

function setup(names = ["Оля", "Петро", "Іван", "Марта"]) {
  const t = fakeContext<DuelPublic, DuelPrivate>(names);
  const game = new DuelGame(t.ctx);
  game.start();
  return Object.assign(t, { game });
}
type T = ReturnType<typeof setup>;

/** Усі відповідають на свої питання текстом «<id гравця>:<id питання>» */
function answerAll(t: T, skip: (pid: string, promptId: string) => boolean = () => false) {
  for (const p of t.players) {
    for (const q of t.priv[p.id].prompts) {
      if (!skip(p.id, q.id)) t.game.onAction(p.id, { type: "answer", promptId: q.id, text: `${p.id}:${q.id}` });
    }
  }
}

/** Автор відповіді за текстом «pX:...» */
const authorOf = (text: string | null) => text!.split(":")[0];

test("кожен отримує два питання, кожне питання — двом гравцям, {name} — не учасник дуелі", () => {
  const t = setup();
  t.until("write");
  const owners = new Map<string, string[]>();
  for (const p of t.players) {
    assert.equal(t.priv[p.id].prompts.length, 2);
    for (const q of t.priv[p.id].prompts) owners.set(q.id, [...(owners.get(q.id) ?? []), p.id]);
  }
  assert.equal(owners.size, 4);
  for (const [id, who] of owners) {
    assert.equal(who.length, 2, id);
    const text = t.priv[who[0]].prompts.find((q) => q.id === id)!.text;
    assert.ok(!text.includes("{name}"));
    for (const author of who) assert.ok(!text.includes(t.players.find((p) => p.id === author)!.name), text);
  }
  assert.deepEqual(t.pub.actors.sort(), ["p0", "p1", "p2", "p3"]);
  // Порожня відповідь — помилка
  const q = t.priv.p0.prompts[0];
  t.game.onAction("p0", { type: "answer", promptId: q.id, text: "   " });
  assert.ok(t.priv.p0.error);
  // Чуже питання відповісти не можна
  const foreign = [...owners].find(([, who]) => !who.includes("p0"))![0];
  t.game.onAction("p0", { type: "answer", promptId: foreign, text: "хак" });
  assert.equal(t.pub.done.length, 0);
});

test("дуель: голосують лише інші, розгром дає бонус, очки додаються в кінці раунду", () => {
  const t = setup();
  t.until("write");
  answerAll(t);
  t.advance(DUEL_TIMING.allDoneGrace);
  assert.equal(t.pub.phase, "vote");
  const m = t.pub.matchup!;
  assert.equal(m.index, 1);
  assert.equal(m.total, 4);
  const [a0, a1] = m.answers.map(authorOf);
  assert.deepEqual(m.voters.sort(), t.players.map((p) => p.id).filter((id) => id !== a0 && id !== a1).sort());

  t.game.onAction(a0, { type: "vote", choice: "0" }); // автор не голосує
  assert.equal(t.pub.done.length, 0);
  for (const v of m.voters) t.game.onAction(v, { type: "vote", choice: "1" });
  t.game.onAction(m.voters[0], { type: "vote", choice: "0" }); // переголосувати не можна
  t.advance(DUEL_TIMING.allDoneGrace);
  assert.equal(t.pub.phase, "result");
  const r = t.pub.matchup!.result!;
  assert.deepEqual(r.authors, [a0, a1]);
  assert.equal(r.winner, 1);
  assert.equal(r.knockout, true);
  assert.deepEqual(r.points, [0, DUEL_POINTS + DUEL_KNOCKOUT_BONUS]);
  assert.equal(t.priv[m.voters[0]].myVote, "1");
  assert.deepEqual(t.scores, {}, "до кінця раунду очки не нараховуються");

  t.until("scores");
  assert.equal(t.scores[a1] >= DUEL_POINTS + DUEL_KNOCKOUT_BONUS, true);
  assert.deepEqual(t.pub.gained, t.scores);
});

test("нічия ділить очки навпіл", () => {
  const t = setup();
  t.until("write");
  answerAll(t);
  t.advance(DUEL_TIMING.allDoneGrace);
  const m = t.pub.matchup!;
  t.game.onAction(m.voters[0], { type: "vote", choice: "0" });
  t.game.onAction(m.voters[1], { type: "vote", choice: "1" });
  t.advance(DUEL_TIMING.allDoneGrace);
  const r = t.pub.matchup!.result!;
  assert.equal(r.winner, null);
  assert.equal(r.knockout, false);
  assert.deepEqual(r.points, [DUEL_POINTS / 2, DUEL_POINTS / 2]);
});

test("без відповіді суперника — технічна перемога; без обох відповідей дуель пропускається", () => {
  const t = setup();
  t.until("write");
  // p0 не відповідає взагалі
  answerAll(t, (pid) => pid === "p0");
  t.advance(DUEL_TIMING.write);
  const seen: string[] = [];
  while (t.pub.phase !== "scores") {
    if (t.pub.phase === "vote" || t.pub.phase === "result") {
      const m = t.pub.matchup!;
      const key = `${m.index}`;
      if (!seen.includes(key)) {
        seen.push(key);
        if (m.answers.includes(null)) {
          assert.equal(t.pub.phase, "result", "без голосування");
          const r = m.result!;
          assert.equal(r.forfeit, true);
          assert.equal(r.authors[r.winner!] !== "p0", true);
          assert.equal(r.points[r.winner!], DUEL_FORFEIT_POINTS);
        }
      }
    }
    t.advance(250);
  }
  assert.equal(seen.length, 4);
  assert.equal(t.scores.p0, undefined);

  // Ніхто не відповідає — дуелей немає, одразу рахунок
  const t2 = setup();
  t2.until("write");
  t2.advance(DUEL_TIMING.write);
  assert.equal(t2.pub.phase, "scores");
});

test("повна гра: два раунди з множником, фінальна битва, нагороди", () => {
  const t = setup();
  // Раунди дуелей: p0 завжди перемагає розгромом
  for (const round of [1, 2]) {
    t.until("write");
    assert.equal(t.pub.round, round);
    assert.equal(t.pub.multiplier, round);
    answerAll(t);
    t.advance(DUEL_TIMING.allDoneGrace);
    while (t.pub.phase !== "scores") {
      if (t.pub.phase === "vote") {
        const m = t.pub.matchup!;
        const side = m.answers.findIndex((a) => authorOf(a) === "p0");
        for (const v of m.voters) t.game.onAction(v, { type: "vote", choice: String(side === -1 ? 0 : side) });
        t.advance(DUEL_TIMING.allDoneGrace);
      } else t.advance(250);
    }
  }
  // p0: 2 розгроми в раунді 1 (×1) і 2 в раунді 2 (×2)
  assert.equal(t.scores.p0, 2 * (DUEL_POINTS + DUEL_KNOCKOUT_BONUS) * 3);

  t.until("showdownWrite");
  assert.equal(t.pub.round, 3);
  assert.ok(t.pub.showdown!.prompt);
  for (const p of t.players) {
    assert.equal(t.priv[p.id].prompts[0].id, SHOWDOWN_ID);
    t.game.onAction(p.id, { type: "answer", promptId: SHOWDOWN_ID, text: `фінал ${p.name}` });
  }
  t.advance(DUEL_TIMING.allDoneGrace);
  assert.equal(t.pub.phase, "showdownVote");
  assert.equal(t.pub.showdown!.options.length, 4);
  const own = t.priv.p1.myOptionId!;
  t.game.onAction("p1", { type: "vote", choice: own }); // за себе не можна
  assert.equal(t.priv.p1.myVote, null);
  const marta = t.priv.p3.myOptionId!;
  for (const id of ["p0", "p1", "p2"]) t.game.onAction(id, { type: "vote", choice: marta });
  t.game.onAction("p3", { type: "vote", choice: own });
  t.advance(DUEL_TIMING.allDoneGrace);
  assert.equal(t.pub.phase, "showdownReveal");
  const steps = t.pub.showdown!.reveal!.steps;
  const last = steps.at(-1)!;
  assert.equal(last.author, "p3");
  assert.equal(last.winner, true);
  assert.equal(last.points, 3 * SHOWDOWN_VOTE_POINTS + SHOWDOWN_WIN_BONUS);

  const before = t.scores.p3 ?? 0;
  t.until("scores");
  assert.equal(t.scores.p3 - before, 3 * SHOWDOWN_VOTE_POINTS + SHOWDOWN_WIN_BONUS);
  t.until("final");
  const awards = Object.fromEntries(t.pub.awards.map((a) => [a.id, a.playerId]));
  assert.equal(awards.knockout, "p0");
  assert.ok(awards.favorite);
  assert.ok(awards.underrated && awards.underrated !== "p0");
  assert.equal(t.pub.timer, null);
});

test("відключений виборець не затримує голосування", () => {
  const t = setup();
  t.until("write");
  answerAll(t);
  t.advance(DUEL_TIMING.allDoneGrace);
  const m = t.pub.matchup!;
  const [v0, v1] = m.voters;
  t.players.find((p) => p.id === v1)!.connected = false;
  t.game.onConnectionChange();
  t.game.onAction(v0, { type: "vote", choice: "0" });
  t.advance(DUEL_TIMING.allDoneGrace);
  assert.equal(t.pub.phase, "result");
});

test("нова гра в тій самій кімнаті бере нові питання", () => {
  const t = setup();
  t.until("write");
  const first = new Set(t.priv.p0.prompts.map((q) => q.text));
  const used = t.ctx.usedContent.size;
  t.game.dispose();
  const g2 = new DuelGame(t.ctx);
  g2.start();
  t.until("write");
  assert.equal(t.ctx.usedContent.size, used * 2);
  assert.ok(t.priv.p0.prompts.every((q) => !first.has(q.text)));
});

test("питання беруться з бази (контент гри), а не з вбудованого набору", () => {
  const content = [
    ...["Офіс 1", "Офіс 2", "Офіс 3", "Офіс 4"].map((text, i) => ({ id: `x${i}`, data: { text, kind: "duel" } })),
    { id: "xs", data: { text: "Фінал з бази", kind: "showdown" } },
  ];
  const t = fakeContext<DuelPublic, DuelPrivate>(["Оля", "Петро", "Іван", "Марта"], content);
  const game = new DuelGame(t.ctx);
  game.start();
  t.until("write");
  const texts = t.players.flatMap((p) => t.priv[p.id].prompts.map((q) => q.text));
  assert.ok(texts.every((x) => x.startsWith("Офіс")), texts.join(", "));
  game.dispose();
});

test("другий раунд: половина дуелей — «німе кіно», кадр бачать обидва автори й зал", () => {
  const t = setup();
  t.until("write");
  assert.ok(t.players.every((p) => t.priv[p.id].prompts.every((q) => q.scene === null)));
  answerAll(t);
  t.until("scores");
  t.until("write");
  const all = t.players.flatMap((p) => t.priv[p.id].prompts);
  const films = all.filter((q) => q.scene);
  assert.equal(new Set(films.map((q) => q.id)).size, 2);
  assert.deepEqual([...new Set(films.map((q) => q.scene))].sort(), ["goat", "ufo"]);
  assert.ok(films.every((q) => q.rule === null));
  // У колі з парної кількості гравців кожному — один кадр і одне питання
  for (const p of t.players) assert.equal(t.priv[p.id].prompts.filter((q) => q.scene).length, 1);
  answerAll(t);
  const seen = new Set<string>();
  while (t.pub.phase !== "scores") {
    if (t.pub.matchup?.scene) seen.add(t.pub.matchup.scene);
    t.advance(500);
  }
  assert.deepEqual([...seen].sort(), ["goat", "ufo"]);
});

test("викрутаси в мішку: лише дуелянти, лише під час голосування, не частіше ніж раз на 0,45 с", () => {
  const t = setup();
  t.until("write");
  t.game.onAction("p0", { type: "antic", kind: "jump" });
  answerAll(t);
  t.advance(DUEL_TIMING.allDoneGrace);
  const m = t.pub.matchup!;
  const [a0, a1] = m.answers.map(authorOf);
  t.game.onAction(a1, { type: "antic", kind: "spin" });
  t.game.onAction(a1, { type: "antic", kind: "wave" });
  t.game.onAction(m.voters[0], { type: "antic", kind: "jump" });
  t.game.onAction(a0, { type: "antic", kind: "чорт" });
  assert.deepEqual(t.pub.matchup!.antics, [{ n: 0, kind: "jump" }, { n: 1, kind: "spin" }]);
  t.advance(500);
  t.game.onAction(a1, { type: "antic", kind: "wave" });
  assert.deepEqual(t.pub.matchup!.antics[1], { n: 2, kind: "wave" });
  t.until("result");
  t.game.onAction(a1, { type: "antic", kind: "wave" });
  assert.equal(t.pub.matchup!.antics[1].n, 2);
});
