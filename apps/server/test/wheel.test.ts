import { test } from "node:test";
import assert from "node:assert/strict";
import { WHEEL_POINTS, WHEEL_SECTORS, isWheelLetter, normalizeWheel, type WheelPrivate, type WheelPublic } from "@vechirka/shared";
import { WheelGame, WHEEL_TIMING, WHEEL_ROUNDS, WHEEL_TASKS } from "../src/games/wheel/WheelGame.ts";
import { WHEEL_WORDS } from "../src/games/wheel/content.ts";
import { fakeContext } from "./fakeContext.ts";

const FREQ = [..."ОАНІИЕТРВСКЛДМПУЯЗЬГБЧЙХЖШЮЦЩЄФЇҐ"];

function setup(names = ["Оля", "Петро", "Марта"], sectors?: string) {
  if (sectors) process.env.WHEEL_SECTORS = sectors;
  const f = fakeContext<WheelPublic, WheelPrivate>(names);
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
      if (f.pub.phase === "super") break;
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
  let supers = 0;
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
    } else if (g.phase === "super") {
      // Найшвидша відповідь — перший гравець, решта мовчить
      if (!g.super!.solved.length) {
        game.onAction("p0", { t: "word", text: "дурниця" });
        assert.equal(f.pub.super!.misses.p0, 1);
        game.onAction("p0", { t: "word", text: word() });
        assert.equal(f.pub.super!.solved.length, 0, "після помилки — пауза");
        f.advance(WHEEL_TIMING.superLock + 10);
        const closed = f.pub.board.filter((c) => c === null).length;
        game.onAction("p0", { t: "word", text: word() });
        assert.deepEqual(f.pub.super!.solved, [{ id: "p0", points: closed * WHEEL_POINTS.superLetter + WHEEL_POINTS.superFirst }]);
        assert.equal(f.priv.p0.superPoints, f.pub.super!.solved[0].points);
        assert.equal(f.pub.answer, null, "слово ще таємниця для решти");
        total += f.pub.super!.solved[0].points;
        supers++;
      }
      f.advance(1000);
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
  assert.equal(supers, 1);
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
  assert.deepEqual(f.pub.last, { kind: "letter", by: first, letter: hit, count, gained: 300 * count, double: false, jackpot: false, unison: [] });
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

type Inner = { roundPts: Map<string, number>; safe: Map<string, number>; word: string[]; open: boolean[] };
const inner = (g: WheelGame) => g as unknown as Inner;
const absent = (w: string, skip: string[] = []) => [..."ҐФЩЇЄЮЦЖХШ"].find((l) => !w.includes(l) && !skip.includes(l))!;

test("банкрут: усе з рук летить у джекпот, сейф цілий; джекпот забирає одна правильна літера", () => {
  const { f, game, word } = setup(["А", "Б"], "bankrupt,jackpot");
  f.until("spin");
  const a = f.pub.turn!;
  inner(game).roundPts.set(a, 700);
  inner(game).safe.set(a, 400);
  game.onAction(a, { t: "spin" });
  f.until("event");
  assert.deepEqual([f.pub.roundPts[a], f.pub.safe[a], f.pub.jackpot], [0, 400, WHEEL_POINTS.jackpot + 700]);
  f.until("spin");
  const b = f.pub.turn!;
  assert.notEqual(b, a);
  game.onAction(b, { t: "spin" });
  f.until("letter");
  game.onAction(b, { t: "letter", letter: [...word()].find(isWheelLetter)! });
  assert.equal(f.pub.roundPts[b], WHEEL_POINTS.jackpot + 700);
  assert.equal(f.pub.jackpot, WHEEL_POINTS.jackpot, "джекпот починається спочатку");
  game.dispose();
});

test("сейф: очки сховано, хід переходить; порожніми руками ховати нічого", () => {
  const { f, game } = setup(["А", "Б"]);
  f.until("spin");
  const a = f.pub.turn!;
  game.onAction(a, { t: "safe" });
  assert.equal(f.pub.phase, "spin");
  inner(game).roundPts.set(a, 900);
  game.onAction(a, { t: "safe" });
  assert.deepEqual(f.pub.last, { kind: "safe", by: a, amount: 900 });
  assert.deepEqual([f.pub.roundPts[a], f.pub.safe[a]], [0, 900]);
  f.until("spin");
  assert.notEqual(f.pub.turn, a);
  game.dispose();
});

test("кінець раунду: переможець забирає все, решта — сейф і половину того, що на руках", () => {
  const { f, game, word } = setup(["А", "Б"]);
  f.until("spin");
  const a = f.pub.turn!;
  const b = f.players.find((p) => p.id !== a)!.id;
  inner(game).roundPts.set(b, 500);
  inner(game).safe.set(b, 300);
  const closed = f.pub.board.filter((c) => c === null).length;
  game.onAction(a, { t: "solve" });
  game.onAction(a, { t: "word", text: word() });
  f.until("roundEnd");
  assert.deepEqual([f.scores[a], f.scores[b]], [closed * WHEEL_POINTS.solveLetter + WHEEL_POINTS.roundWin, 300 + 250]);
  game.dispose();
});

test("перехоплення: чужа літера повз — хід забирає той, хто раніше приготував правильну; черга не збивається", () => {
  const { f, game, word } = setup(["А", "Б", "В"], "600,300");
  f.until("spin");
  const order = (game as unknown as { order: string[] }).order;
  const [a, b, c] = order;
  assert.equal(f.pub.turn, a);
  const letters = [...new Set([...word()].filter(isWheelLetter))];
  game.onAction(a, { t: "spin" });
  game.onAction(a, { t: "own", letter: letters[0] });
  assert.deepEqual(f.pub.ready, [], "у свій хід літеру називають, а не готують");
  game.onAction(c, { t: "own", letter: letters[0] });
  f.advance(100);
  game.onAction(b, { t: "own", letter: letters[1] });
  assert.deepEqual([f.pub.ready.length, f.priv[c].own, f.priv[a].own], [2, letters[0], null]);
  assert.ok(!JSON.stringify(f.pub.ready).includes(letters[0]), "яка саме літера — таємниця");
  f.until("letter");
  game.onAction(a, { t: "letter", letter: absent(word()) });
  assert.equal(f.pub.jackpot, WHEEL_POINTS.jackpot + WHEEL_POINTS.jackpotMiss);
  f.advance(WHEEL_TIMING.miss + 10);
  const n = [...word()].filter((x) => x === letters[0]).length;
  assert.deepEqual(f.pub.last, { kind: "steal", by: c, from: a, letter: letters[0], count: n, gained: 300 * n });
  f.until("spin");
  assert.equal(f.pub.turn, c, "хід перехоплено");
  assert.equal(f.priv[b].own, letters[1], "літера Б ще в грі");
  // В промахується — і хід повертається до Б (він наступний за списком після А)
  game.onAction(b, { t: "own", letter: absent(word()) });
  game.onAction(c, { t: "spin" });
  f.until("letter");
  game.onAction(c, { t: "letter", letter: absent(word(), f.pub.used) });
  f.until("spin");
  assert.equal(f.pub.turn, b);
  game.dispose();
});

test("в унісон: однакова влучна літера дає трохи очок і тим, хто її приготував", () => {
  const { f, game, word } = setup(["А", "Б"], "300");
  f.until("spin");
  const a = f.pub.turn!;
  const b = f.players.find((p) => p.id !== a)!.id;
  const hit = [...word()].find(isWheelLetter)!;
  game.onAction(a, { t: "spin" });
  game.onAction(b, { t: "own", letter: hit });
  f.until("letter");
  game.onAction(a, { t: "letter", letter: hit });
  assert.equal(f.pub.roundPts[b], WHEEL_POINTS.unison);
  assert.deepEqual(f.pub.ready, []);
  game.dispose();
});

test("приціл: барабан спиняється не далі ніж за два сектори від вогника, найчастіше — точно", () => {
  const { game } = setup(["А", "Б"]);
  const pick = (aim: number) => (game as unknown as { pickSector(a: number | null): number }).pickSector(aim);
  const n = WHEEL_SECTORS.length;
  const off = new Map<number, number>();
  for (let i = 0; i < 4000; i++) {
    const d = ((pick(0) + n / 2) % n) - n / 2;
    off.set(d, (off.get(d) ?? 0) + 1);
  }
  assert.deepEqual([...off.keys()].sort((a, b) => a - b), [-2, -1, 0, 1, 2]);
  assert.ok(off.get(0)! > 1400 && off.get(0)! < 1800, `${off.get(0)}`);
  assert.equal(WHEEL_SECTORS.filter((s) => s.kind === "jackpot").length, 1);
  const j = WHEEL_SECTORS.findIndex((s) => s.kind === "jackpot");
  assert.deepEqual([WHEEL_SECTORS[j - 1].kind, WHEEL_SECTORS[j + 1].kind], ["bankrupt", "bankrupt"]);
});

test("гуртом: усі називають по літері, влучні відкриваються, крутить той самий гравець", () => {
  const { f, game, word } = setup(["А", "Б", "В"], "rush");
  f.until("spin");
  const a = f.pub.turn!;
  const [b, c] = f.players.map((p) => p.id).filter((id) => id !== a);
  const letters = [...new Set([...word()].filter(isWheelLetter))];
  game.onAction(a, { t: "spin" });
  f.until("rush");
  game.onAction(a, { t: "own", letter: letters[0] });
  game.onAction(b, { t: "own", letter: letters[0] });
  game.onAction(c, { t: "own", letter: absent(word()) });
  f.until("result");
  const n = [...word()].filter((x) => x === letters[0]).length;
  assert.deepEqual([a, b, c].map((id) => f.pub.roundPts[id]), [WHEEL_POINTS.rush * n, WHEEL_POINTS.rush * n, 0]);
  f.until("spin");
  assert.equal(f.pub.turn, a);
  game.dispose();
});

test("скринька: взяти — гарантовано, відкрити — як пощастить; зал радить", () => {
  for (const prize of ["money", "double", "letter", "all", "junk"] as const) {
    process.env.WHEEL_BOX = prize;
    const { f, game } = setup(["А", "Б", "В"], "box,box");
    f.until("spin");
    const a = f.pub.turn!;
    const b = f.players.find((p) => p.id !== a)!.id;
    game.onAction(a, { t: "spin" });
    f.until("box");
    game.onAction(b, { t: "box", open: true });
    game.onAction(b, { t: "box", open: false });
    assert.deepEqual([f.pub.box!.take, f.pub.box!.open, f.pub.phase], [[b], [], "box"]);
    game.onAction(a, { t: "box", open: true });
    delete process.env.WHEEL_BOX;
    const l = f.pub.last!;
    assert.ok(l.kind === "box" && l.opened && l.prize === prize);
    if (prize === "money") assert.equal(f.pub.roundPts[a], WHEEL_POINTS.boxMoney);
    if (prize === "all") assert.ok(f.players.every((p) => f.pub.roundPts[p.id] === WHEEL_POINTS.boxAll));
    if (prize === "letter") assert.ok(f.pub.used.length === 1 && f.pub.roundPts[a] >= WHEEL_POINTS.steal);
    f.until("spin");
    assert.equal(f.pub.turn === a, prize !== "junk", "мотлох — хід далі");
    if (prize === "money") {
      game.onAction(a, { t: "spin" });
      f.until("box");
      f.advance(WHEEL_TIMING.box + 10);
      assert.equal(f.pub.roundPts[a], WHEEL_POINTS.boxMoney + WHEEL_POINTS.boxOffer, "не встиг — забирає відступне");
    }
    game.dispose();
  }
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
  assert.equal(f.pub.jackpot, WHEEL_POINTS.jackpot + 700);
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
  const f = fakeContext<WheelPublic, WheelPrivate>(["Оля", "Петро"]);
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
  const g = fakeContext<WheelPublic, WheelPrivate>(["Оля", "Петро"]);
  new WheelGame(g.ctx).start();
  g.until("roundIntro");
  assert.ok(g.pub.round!.clue);
  assert.equal(g.pub.round!.gift, null);
});
