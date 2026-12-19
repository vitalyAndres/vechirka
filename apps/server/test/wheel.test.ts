import { test } from "node:test";
import assert from "node:assert/strict";
import { WHEEL_POINTS, WHEEL_SECTORS, isWheelLetter, normalizeWheel, type WheelPublic } from "@vechirka/shared";
import { WheelGame, WHEEL_TIMING, WHEEL_ROUNDS, WHEEL_TASKS } from "../src/games/wheel/WheelGame.ts";
import { WHEEL_WORDS } from "../src/games/wheel/content.ts";
import { fakeContext } from "./fakeContext.ts";

const FREQ = [..."ОАНІИЕТРВСКЛДМПУЯЗЬГБЧЙХЖШЮЦЩЄФЇҐ"];

function setup(names = ["Оля", "Петро", "Марта"], sectors?: string) {
  if (sectors) process.env.WHEEL_SECTORS = sectors;
  const f = fakeContext<WheelPublic, never>(names);
  const game = new WheelGame(f.ctx);
  delete process.env.WHEEL_SECTORS;
  game.start();
  return { f, game, word: () => (game as unknown as { word: string[] }).word.join("") };
}

/** Під стрілкою вгорі — той сектор, що оголошено */
function sectorUnderPointer(angle: number) {
  const step = 360 / WHEEL_SECTORS.length;
  const at = (((-angle) % 360) + 360) % 360;
  return Math.floor(at / step);
}

test("слова: складні, лише українські літери, загадка не видає слова, без повторів", () => {
  assert.ok(WHEEL_WORDS.length >= 60);
  assert.equal(new Set(WHEEL_WORDS.map((w) => w.id)).size, WHEEL_WORDS.length);
  assert.equal(new Set(WHEEL_WORDS.map((w) => normalizeWheel(w.word))).size, WHEEL_WORDS.length, "слова не повторюються");
  for (const w of WHEEL_WORDS) {
    for (const ch of w.word) assert.ok(isWheelLetter(ch) || /[' -]/.test(ch), `${w.word}: «${ch}»`);
    const n = normalizeWheel(w.word);
    assert.ok(n.length >= 6, `${w.word} закоротке`);
    const stem = n.slice(0, Math.max(4, n.length - 3));
    assert.ok(!normalizeWheel(w.clue).includes(stem), `загадка видає слово: ${w.word}`);
    assert.ok(w.clue.length >= 15 && w.category.length > 1);
  }
  const avg = WHEEL_WORDS.reduce((s, w) => s + normalizeWheel(w.word).length, 0) / WHEEL_WORDS.length;
  assert.ok(avg >= 9, `середня довжина ${avg}`);
  assert.ok(WHEEL_WORDS.filter((w) => normalizeWheel(w.word).length >= 10).length >= 20, "на фінали вистачить довгих слів");
});

test("барабан: під стрілкою саме той сектор, що випав; кут лише росте", () => {
  const { f, game } = setup(["А", "Б"]);
  f.until("spin");
  let prev = 0;
  const seen = new Set<number>();
  for (let i = 0; i < 60; i++) {
    if (f.pub.phase !== "spin") {
      f.advance(200);
      i--;
      continue;
    }
    game.onAction(f.pub.turn!, { t: "spin" });
    assert.equal(f.pub.phase, "spinning");
    const w = f.pub.wheel;
    assert.ok(w.angle > prev + 360 * 3, "кілька обертів");
    prev = w.angle;
    assert.equal(sectorUnderPointer(w.angle), w.sector);
    seen.add(w.sector!);
    // Далі — що завгодно, головне повернутися до обертання
    for (let k = 0; k < 400 && f.pub.phase !== "spin"; k++) {
      if (f.pub.phase === "letter") game.onAction(f.pub.turn!, { t: "letter", letter: FREQ.find((l) => !f.pub.used.includes(l)) });
      else if (f.pub.phase === "task") {
        game.onAction(f.pub.task!.by, { t: "done" });
        f.advance(WHEEL_TIMING.taskGrace + 10);
      } else f.advance(500);
    }
    if (f.pub.phase !== "spin") break;
  }
  assert.ok(seen.size >= 8, `різні сектори: ${seen.size}`);
  game.dispose();
});

test("повна гра: літери, слово цілком, три раунди, очки раунду йдуть у загальний рахунок", () => {
  const { f, game, word } = setup();
  let rounds = 0;
  let solves = 0;
  let total = 0;
  for (let i = 0; i < 20000 && f.pub.phase !== "final"; i++) {
    const g = f.pub;
    if (g.phase === "spin") {
      // Коли відкрито більше половини — пробуємо назвати слово
      const open = g.board.filter(Boolean).length;
      if (open > g.board.length * 0.6) {
        game.onAction(g.turn!, { t: "solve" });
        assert.equal(f.pub.phase, "solve");
        game.onAction(g.turn!, { t: "word", text: word().toLowerCase() });
        solves++;
        continue;
      }
      game.onAction(g.turn!, { t: "spin" });
    } else if (g.phase === "letter") {
      game.onAction(g.turn!, { t: "letter", letter: FREQ.find((l) => !g.used.includes(l)) });
    } else if (g.phase === "lantern") {
      game.onAction(g.turn!, { t: "lantern", index: g.board.findIndex((c) => c === null) });
    } else if (g.phase === "task") {
      for (const p of f.players) if (p.id !== g.task!.by) game.onAction(p.id, { t: "vote", ok: true });
      game.onAction(g.task!.by, { t: "done" });
      f.advance(700);
    } else if (g.phase === "roundEnd") {
      rounds++;
      assert.ok(g.answer && g.board.every(Boolean));
      assert.ok(g.winner);
      assert.ok((g.gained[g.winner!] ?? 0) >= WHEEL_POINTS.roundWin);
      total += Object.values(g.gained).reduce((s, x) => s + x, 0);
      f.advance(WHEEL_TIMING.roundEnd + 10);
    } else f.advance(300);
  }
  assert.equal(f.pub.phase, "final");
  assert.equal(rounds, WHEEL_ROUNDS);
  assert.ok(solves >= 1);
  assert.equal(Object.values(f.scores).reduce((s, x) => s + x, 0), total);
  game.dispose();
});

test("літера: влучна — очки за кожну й ще обертання; повз — хід далі; повторна й чужа ігноруються", () => {
  const { f, game, word } = setup(["А", "Б"], "300,300,300");
  f.until("spin");
  const first = f.pub.turn!;
  const other = f.players.find((p) => p.id !== first)!.id;
  game.onAction(other, { t: "spin" });
  assert.equal(f.pub.phase, "spin", "чужий хід");
  game.onAction(first, { t: "spin" });
  f.until("letter");
  const w = word();
  const hit = [...w].find(isWheelLetter)!;
  const count = [...w].filter((c) => c === hit).length;
  game.onAction(other, { t: "letter", letter: hit });
  assert.equal(f.pub.phase, "letter");
  game.onAction(first, { t: "letter", letter: hit.toLowerCase() });
  assert.equal(f.pub.phase, "result");
  assert.deepEqual(f.pub.last, { kind: "letter", by: first, letter: hit, count, gained: 300 * count, double: false });
  assert.equal(f.pub.roundPts[first], 300 * count);
  assert.equal(f.pub.board.filter((c) => c === hit).length, count);
  f.until("spin");
  assert.equal(f.pub.turn, first, "влучив — крутить ще");
  game.onAction(first, { t: "spin" });
  f.until("letter");
  game.onAction(first, { t: "letter", letter: hit });
  assert.equal(f.pub.phase, "letter", "повторна літера ігнорується");
  const miss = [..."ҐФЩЇЄЮЦЖ"].find((l) => !w.includes(l))!;
  game.onAction(first, { t: "letter", letter: miss });
  assert.equal(f.pub.last!.kind === "letter" && f.pub.last!.count, 0);
  f.until("spin");
  assert.equal(f.pub.turn, other, "повз — хід далі");
  game.dispose();
});

test("банкрут, злодюжка, бомба, щедрість і пусто", () => {
  const { f, game, word } = setup(["А", "Б", "В"], "500,thief,bomb,gift,bankrupt,zero");
  f.until("spin");
  const a = f.pub.turn!;
  const pts = f.pub.roundPts;
  // Розгін: А заробляє очки
  game.onAction(a, { t: "spin" });
  f.until("letter");
  const hit = [...word()].find(isWheelLetter)!;
  game.onAction(a, { t: "letter", letter: hit });
  f.until("spin");
  const rich = f.pub.roundPts[a];
  assert.ok(rich >= 500);
  // Злодюжка: красти нема в кого (у суперників по нулю) — просто ще обертання
  game.onAction(a, { t: "spin" });
  f.until("event");
  assert.equal(f.pub.last!.kind, "sector");
  f.until("spin");
  assert.equal(f.pub.turn, a);
  assert.equal(f.pub.roundPts[a], rich);
  // Бомба: у суперників нуль — нічого не віднімається, але й не в мінус
  game.onAction(a, { t: "spin" });
  f.until("event");
  assert.ok(Object.values(f.pub.roundPts).every((x) => x >= 0));
  f.until("spin");
  // Щедрість: А віддає 300 найбіднішому
  game.onAction(a, { t: "spin" });
  f.until("event");
  assert.equal(f.pub.roundPts[a], rich - WHEEL_POINTS.gift);
  assert.equal(Object.values(f.pub.roundPts).reduce((s, x) => s + x, 0), rich, "очки лише переходять");
  f.until("spin");
  assert.equal(f.pub.turn, a);
  // Банкрут: усе згоряє, хід далі
  game.onAction(a, { t: "spin" });
  f.until("event");
  assert.equal(f.pub.roundPts[a], 0);
  f.until("spin");
  assert.notEqual(f.pub.turn, a);
  // Пусто — хід далі
  const b = f.pub.turn!;
  game.onAction(b, { t: "spin" });
  f.until("event");
  f.until("spin");
  assert.notEqual(f.pub.turn, b);
  void pts;
  game.dispose();
});

test("злодюжка цупить у лідера раунду, бомба б'є по всіх суперниках", () => {
  const { f, game } = setup(["А", "Б", "В"], "thief,bomb");
  f.until("spin");
  const a = f.pub.turn!;
  const [b, c] = f.players.map((p) => p.id).filter((id) => id !== a);
  const pts = (game as unknown as { roundPts: Map<string, number> }).roundPts;
  pts.set(b, 1000);
  pts.set(c, 300);
  game.onAction(a, { t: "spin" });
  f.until("event");
  assert.deepEqual([f.pub.roundPts[a], f.pub.roundPts[b], f.pub.roundPts[c]], [WHEEL_POINTS.thief, 1000 - WHEEL_POINTS.thief, 300]);
  f.until("spin");
  game.onAction(a, { t: "spin" });
  f.until("event");
  assert.deepEqual([f.pub.roundPts[b], f.pub.roundPts[c]], [600 - WHEEL_POINTS.bomb, 300 - WHEEL_POINTS.bomb]);
  assert.equal(f.pub.roundPts[a], WHEEL_POINTS.thief, "собі бомба не шкодить");
  game.dispose();
});

test("покарання: присідання й інші завдання — зараховано (+200, ще обертання) чи халтура (−200, хід далі)", () => {
  const { f, game } = setup(["А", "Б", "В"], "sport,art");
  f.until("spin");
  const a = f.pub.turn!;
  const [b, c] = f.players.map((p) => p.id).filter((id) => id !== a);
  game.onAction(a, { t: "spin" });
  f.until("task");
  const t = f.pub.task!;
  assert.equal(t.by, a);
  assert.equal(t.kind, "sport");
  assert.ok((WHEEL_TASKS.sport as readonly string[]).includes(t.text));
  game.onAction(a, { t: "vote", ok: true });
  assert.equal(f.pub.task!.up.length, 0, "сам собі не голосує");
  game.onAction(b, { t: "vote", ok: false });
  game.onAction(b, { t: "vote", ok: true });
  game.onAction(c, { t: "vote", ok: true });
  assert.deepEqual(f.pub.task!.up.sort(), [b, c].sort());
  assert.equal(f.pub.phase, "task", "без «Готово» — ще виконує");
  game.onAction(a, { t: "done" });
  f.until("result");
  assert.deepEqual(f.pub.last, { kind: "task", by: a, ok: true, up: 2, down: 0, delta: WHEEL_POINTS.taskOk });
  f.until("spin");
  assert.equal(f.pub.turn, a);
  // Друге завдання — халтура
  game.onAction(a, { t: "spin" });
  f.until("task");
  assert.equal(f.pub.task!.kind, "art");
  game.onAction(b, { t: "vote", ok: false });
  game.onAction(c, { t: "vote", ok: false });
  f.advance(WHEEL_TIMING.task + 10);
  assert.equal(f.pub.phase, "result");
  assert.equal(f.pub.last!.kind === "task" && f.pub.last!.ok, false);
  assert.equal(f.pub.roundPts[a], 0);
  f.until("spin");
  assert.notEqual(f.pub.turn, a);
  game.dispose();
});

test("слово цілком: правильно — раунд виграно з бонусом за закриті літери; неправильно — очки згоряють", () => {
  const { f, game, word } = setup(["А", "Б"], "500");
  f.until("spin");
  const a = f.pub.turn!;
  const b = f.players.find((p) => p.id !== a)!.id;
  (game as unknown as { roundPts: Map<string, number> }).roundPts.set(a, 700);
  game.onAction(a, { t: "solve" });
  assert.equal(f.pub.phase, "solve");
  game.onAction(a, { t: "word", text: "якась нісенітниця" });
  assert.equal(f.pub.phase, "result");
  assert.deepEqual(f.pub.last, { kind: "solve", by: a, text: "якась нісенітниця", ok: false, gained: -700 });
  f.until("spin");
  assert.equal(f.pub.turn, b);
  const closed = f.pub.board.filter((c) => c === null).length;
  game.onAction(b, { t: "solve" });
  game.onAction(b, { t: "word", text: ` ${word().toLowerCase()} ` });
  assert.deepEqual(f.pub.last, { kind: "solve", by: b, text: word().toLowerCase(), ok: true, gained: WHEEL_POINTS.solveLetter * closed });
  f.until("roundEnd");
  assert.equal(f.pub.winner, b);
  assert.equal(f.pub.answer, word());
  assert.equal(f.scores[b], WHEEL_POINTS.solveLetter * closed + WHEEL_POINTS.roundWin);
  game.dispose();
});

test("ліхтарик відкриває обрану клітинку; не встиг — відкриває сам", () => {
  const { f, game, word } = setup(["А", "Б"], "lantern,lantern");
  f.until("spin");
  const a = f.pub.turn!;
  game.onAction(a, { t: "spin" });
  f.until("lantern");
  const i = f.pub.board.findIndex((c) => c === null);
  game.onAction(a, { t: "lantern", index: i });
  assert.equal(f.pub.board[i], word()[i]);
  assert.equal(f.pub.last!.kind, "lantern");
  f.until("spin");
  assert.equal(f.pub.turn, a);
  const closed = f.pub.board.filter((c) => c === null).length;
  game.onAction(a, { t: "spin" });
  f.until("lantern");
  f.advance(WHEEL_TIMING.lantern + 10);
  assert.ok(f.pub.board.filter((c) => c === null).length < closed);
  game.dispose();
});

test("хід гравця без зв'язку пропускається", () => {
  const { f, game } = setup(["А", "Б", "В"]);
  f.until("spin");
  const a = f.pub.turn!;
  f.players.find((p) => p.id === a)!.connected = false;
  game.onConnectionChange(a);
  f.advance(WHEEL_TIMING.skipOffline + 10);
  assert.notEqual(f.pub.turn, a);
  assert.equal(f.pub.round!.mult, 1);
  game.dispose();
});

test("фінальний раунд: ставки вдвічі", () => {
  const { f, game, word } = setup(["А", "Б"], "300");
  f.until("spin");
  (game as unknown as { roundNo: number }).roundNo = WHEEL_ROUNDS;
  const a = f.pub.turn!;
  game.onAction(a, { t: "spin" });
  f.until("letter");
  assert.equal(f.pub.round!.mult, 2);
  const hit = [...word()].find(isWheelLetter)!;
  const n = [...word()].filter((c) => c === hit).length;
  game.onAction(a, { t: "letter", letter: hit });
  assert.equal(f.pub.roundPts[a], 600 * n);
  game.dispose();
});

test("режим «Без загадки»: загадку не показуємо, зате ведучий дарує одну літеру", () => {
  const f = fakeContext<WheelPublic, never>(["Оля", "Петро"]);
  const game = new WheelGame({ ...f.ctx, mode: "blind" });
  game.start();
  f.until("roundIntro");
  const r = f.pub.round!;
  assert.equal(r.clue, null);
  const word = (game as unknown as { word: string[] }).word;
  assert.ok(r.gift && word.includes(r.gift), "подарована літера є в слові");
  assert.ok(f.pub.used.includes(r.gift!));
  word.forEach((ch, i) => assert.equal(f.pub.board[i] !== null, !isWheelLetter(ch) || ch === r.gift));
  // Звичайний режим — загадка є, подарунка немає
  const g = fakeContext<WheelPublic, never>(["Оля", "Петро"]);
  new WheelGame(g.ctx).start();
  g.until("roundIntro");
  assert.ok(g.pub.round!.clue);
  assert.equal(g.pub.round!.gift, null);
});
