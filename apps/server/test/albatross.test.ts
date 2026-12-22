import { test } from "node:test";
import assert from "node:assert/strict";
import { ALB_CONTACT_MS, ALB_STEAL_SECONDS, type AlbAct, type AlbPlan, type QuizPrivate, type QuizPublic, type SeaPrivate, type SeaPublic, type WordsPrivate, type WordsPublic, type HkPrivate, type HkPublic, hkOrder } from "@vechirka/shared";
import { Albatross, ALB_RARE } from "../src/rooms/albatross.ts";
import type { GameInstance } from "../src/games/types.ts";
import { QuizGame } from "../src/games/quiz/QuizGame.ts";
import { SeaGame } from "../src/games/sea/SeaGame.ts";
import { WordsGame } from "../src/games/words/WordsGame.ts";
import { HooksGame } from "../src/games/hooks/HooksGame.ts";
import { fakeContext } from "./fakeContext.ts";

/** Керований годинник для розкладу альбатроса */
function clock() {
  let now = 0;
  let timers: { at: number; fn: () => void; id: number }[] = [];
  let id = 0;
  return {
    now: () => now,
    schedule(ms: number, fn: () => void) {
      const t = { at: now + ms, fn, id: id++ };
      timers.push(t);
      return () => (timers = timers.filter((x) => x !== t));
    },
    advance(ms: number) {
      const end = now + ms;
      for (;;) {
        timers.sort((a, b) => a.at - b.at);
        const t = timers[0];
        if (!t || t.at > end) break;
        timers.shift();
        now = t.at;
        t.fn();
      }
      now = end;
    },
    get pending() {
      return timers.length;
    },
  };
}

function rig(mode: string, game: Partial<GameInstance> | null, rnd: () => number = () => 0) {
  const c = clock();
  const sent: AlbAct[] = [];
  const alb = new Albatross({ game: () => game as GameInstance, schedule: c.schedule, now: c.now, random: rnd, send: (a) => sent.push(a) }, mode);
  return { c, sent, alb };
}

test("альбатрос: often — за 8 с, далі кожні 25 с; без методу гри — визирає", () => {
  const { c, sent, alb } = rig("often", {});
  alb.onGameStart();
  c.advance(7900);
  assert.equal(sent.length, 0);
  c.advance(200);
  assert.deepEqual(sent[0], { kind: "peek", phone: null, id: 1 });
  c.advance(25_000);
  assert.equal(sent.length, 2);
  alb.stop();
  c.advance(100_000);
  assert.equal(sent.length, 2, "після stop не літає");
});

test("альбатрос: off — ніколи", () => {
  const { c, sent, alb } = rig("off", {});
  alb.onGameStart();
  c.advance(3_600_000);
  assert.equal(sent.length, 0);
  assert.equal(c.pending, 0);
});

test("альбатрос: rare — шанс, перерва 6 хвилин, повтори, коли гра каже «не зараз»", () => {
  let ok = false;
  const plan: AlbPlan = { kind: "peck", phone: null, el: "x" };
  const game = { albatross: () => (ok ? plan : null) };
  // random() = 0.9 ≥ шанс — не прилітає
  const miss = rig("rare", game, () => 0.9);
  miss.alb.onGameStart();
  miss.c.advance(ALB_RARE.firstMaxMs + 60_000);
  assert.equal(miss.sent.length, 0);

  const { c, sent, alb } = rig("rare", game, () => 0);
  alb.onGameStart();
  c.advance(ALB_RARE.firstMinMs + ALB_RARE.retryMs * 2 + 10);
  assert.equal(sent.length, 0, "гра двічі сказала «не зараз»");
  ok = true;
  c.advance(ALB_RARE.retryMs);
  assert.equal(sent.length, 1);
  assert.equal(sent[0].kind, "peck");
  // Нова гра одразу — ще перерва
  alb.onGameStart();
  c.advance(ALB_RARE.firstMaxMs + 60_000);
  assert.equal(sent.length, 1, "не частіше ніж раз на 6 хвилин");
  // Згодом знову може
  c.advance(ALB_RARE.cooldownMs);
  alb.onGameStart();
  c.advance(ALB_RARE.firstMinMs + 10);
  assert.equal(sent.length, 2);
});

test("альбатрос: коли гра так і не дозволила — хоч визирає", () => {
  const { c, sent, alb } = rig("often", { albatross: () => null });
  alb.onGameStart();
  c.advance(8000 + 3000 * ALB_RARE.retries);
  assert.equal(sent.length, 1);
  assert.equal(sent[0].kind, "peek");
});

test("квіз: альбатрос цупить варіант з телефона й повертає", () => {
  const f = fakeContext<QuizPublic, QuizPrivate>(["Оля", "Петро"]);
  const game = new QuizGame(f.ctx, []);
  game.start();
  f.until("question");
  f.advance(300);
  const plan = game.albatross()!;
  assert.ok(plan, "на початку питання є час");
  assert.equal(plan.kind, "grab");
  const victim = plan.phone!;
  const opt = Number(plan.el!.replace("quiz-opt-", ""));
  assert.equal(f.priv[victim].stolen, null, "до дотику ще все на місці");
  f.advance(ALB_CONTACT_MS);
  assert.equal(f.priv[victim].stolen, opt);
  // Відповісти вкраденим не можна
  game.onAction(victim, { t: "answer", option: opt });
  assert.equal(f.priv[victim].pick, null);
  f.advance(ALB_STEAL_SECONDS * 1000);
  assert.equal(f.priv[victim].stolen, null, "повернув");
  game.onAction(victim, { t: "answer", option: opt });
  assert.equal(f.priv[victim].pick, opt);
});

test("морський бій: альбатрос клює клітинку поля", () => {
  const f = fakeContext<SeaPublic, SeaPrivate>(["Оля", "Тарас"]);
  const g = new SeaGame(f.ctx, 6, [null, null, null, null, null, null] as never);
  g.start();
  assert.equal(g.albatross(), null, "поки розставляють — не чіпає");
  f.until("place");
  g.onAction("p0", { type: "ready" });
  g.onAction("p1", { type: "ready" });
  f.until("aim");
  const plan = g.albatross()!;
  const cell = Number(plan.el!.replace("sea-", ""));
  assert.equal(f.pub.cells[cell], "");
  f.advance(ALB_CONTACT_MS);
  assert.notEqual(f.pub.cells[cell], "", "клітинку відкрито");
});

test("перегони слів: альбатрос міняє літеру, список слів перераховано", () => {
  const f = fakeContext<WordsPublic, WordsPrivate>(["Оля", "Петро"]);
  const game = new WordsGame(f.ctx);
  game.start();
  f.until("play");
  const plan = game.albatross()!;
  assert.equal(plan.kind, "peck");
  const i = Number(plan.el!.replace("words-", ""));
  const before = f.pub.grid[i];
  assert.equal(plan.loot, before);
  f.advance(ALB_CONTACT_MS);
  assert.notEqual(f.pub.grid[i], before);
  assert.notEqual(f.pub.grid[i], "Ь");
});

test("руки-гаки: альбатрос збиває всі гаки з речі, яку тягнуть", () => {
  const f = fakeContext<HkPublic, HkPrivate>(["Оля", "Петро"]);
  const game = new HooksGame(f.ctx);
  game.plan = [hkOrder("piano")!];
  game.start();
  f.until("work");
  assert.equal(game.albatross(), null, "ніхто нічого не тримає — нема що псувати");
  const w = game.world!;
  const piano = w.things.find((t) => t.look === "piano")!;
  const p = piano.body.getPosition();
  for (const h of w.hands) [h.x, h.y] = [p.x, p.y];
  for (const id of ["p0", "p1"]) game.onAction(id, { t: "grab", on: true });
  f.advance(200);
  assert.equal(w.holders(piano).length, 2);
  const plan = game.albatross()!;
  assert.equal(plan.kind, "peck");
  assert.equal(plan.el, "hooks-arena");
  f.advance(ALB_CONTACT_MS + 50);
  assert.equal(w.holders(piano).length, 0);
  assert.equal(f.priv.p0.slips, 1);
  game.dispose();
});
