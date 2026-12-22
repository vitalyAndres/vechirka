import { test } from "node:test";
import assert from "node:assert/strict";
import { GOLEM, TEL_H, golemAuthor, golemEnds, golemSeam, golemStrip, sanitizeDrawing, type GolemPrivate, type GolemPublic, type TelDrawing } from "@vechirka/shared";
import { GOLEM_ORDERS, GOLEM_ORDERS_ADULT, GOLEM_OWNERS } from "../src/games/golem/content.ts";
import { doodlePart } from "../src/games/golem/doodle.ts";
import { GolemGame } from "../src/games/golem/GolemGame.ts";
import { sheetCount } from "../src/games/golem/sheets.ts";
import { fakeContext } from "./fakeContext.ts";

const NECK: TelDrawing = [
  { c: 0, w: 1, p: [500, 300, 440, 600, 440, TEL_H] },
  { c: 0, w: 1, p: [500, 300, 560, 600, 560, TEL_H] },
];
/** Частина, що починається від x-ів at і закінчується шиєю */
const from = (...at: number[]): TelDrawing => [...at.map((x) => ({ c: 0, w: 1, p: [x, 0, x, 200] })), ...NECK];

function setup(n: number, mode = "order", cycles?: number) {
  if (cycles) process.env.GOLEM_CYCLES = String(cycles);
  const f = fakeContext<GolemPublic, GolemPrivate>(["Оля", "Петро", "Марта", "Іван", "Зоряна", "Юля", "Тарас", "Леся"].slice(0, n));
  const game = new GolemGame({ ...f.ctx, mode });
  game.start();
  delete process.env.GOLEM_CYCLES;
  const ids = f.players.map((p) => p.id);
  const authors = () => (game as unknown as { beasts: { authors: string[] }[] }).beasts.map((b) => b.authors);
  const drawAll = (d: (id: string, part: number) => TelDrawing | null) => {
    for (let k = 0; k < 3; k++) {
      f.until("draw");
      assert.equal(f.pub.step, k);
      const got = ids.map((id) => d(id, k));
      ids.forEach((id, i) => got[i] && game.onAction(id, { t: "submit", drawing: got[i] }));
      if (got.every(Boolean)) f.advance(1300);
      else while (f.pub.phase === "draw" && f.pub.step === k) f.advance(1000);
    }
  };
  return { f, game, ids, authors, drawAll };
}

test("шов: збіг, промах, зайве, порожнеча", () => {
  assert.equal(golemSeam(NECK, from(440, 560)), 100);
  assert.equal(golemSeam(NECK, from(450, 552)), 100, "трохи повз — ще зійшлося");
  assert.equal(golemSeam(NECK, from(200, 800)), 0);
  const half = golemSeam(NECK, from(440));
  assert.ok(half > 55 && half < 75, String(half));
  const extra = golemSeam(NECK, [...from(440, 560), { c: 0, w: 1, p: [0, 10, 1000, 10] }]);
  assert.ok(extra < 45, `риска через увесь аркуш — не шов: ${extra}`);
  assert.equal(golemSeam(NECK, []), 0);
  // Витерте гумкою не рахується
  assert.equal(golemSeam(NECK, [...from(440, 560), { c: 9, w: 3, p: [400, 10, 600, 10] }]), 0);
});

test("смужка показує лише край аркуша", () => {
  const d: TelDrawing = [{ c: 3, w: 2, p: [100, 100, 300, 200] }, ...NECK, { c: 1, w: 1, p: [200, 740] }];
  const s = golemStrip(d);
  assert.equal(s.length, 3, "верхньої лінії там немає");
  for (const k of s) for (let i = 1; i < k.p.length; i += 2) assert.ok(k.p[i] >= -30 && k.p[i] <= GOLEM.band, String(k.p[i]));
  assert.deepEqual(golemStrip([{ c: 0, w: 1, p: [0, 0, 500, 300] }]), []);
  assert.deepEqual(golemEnds([{ c: 0, w: 1, p: [0, 0, 500, 300] }]), null);
});

test("асистент малює в межах аркуша й тримається смужки", () => {
  let seed = 11;
  const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 60; i++) {
    const head = doodlePart(0, null, r);
    const torso = doodlePart(1, head, r);
    const legs = doodlePart(2, torso, r);
    for (const d of [head, torso, legs]) {
      assert.deepEqual(sanitizeDrawing(d), d, "сервер нічого не обрізає");
      for (const s of d) for (const n of s.p) assert.ok(n >= 0 && n <= 1000);
    }
    assert.ok(golemEnds(head) && golemEnds(torso));
    assert.ok(golemSeam(head, torso) > 70, `шия ${golemSeam(head, torso)}`);
    assert.ok(golemSeam(torso, legs) > 60, `пояс ${golemSeam(torso, legs)}`);
  }
});

test("замовлення не повторюються, без латиниці всередині кирилиці", () => {
  for (const list of [GOLEM_ORDERS, GOLEM_ORDERS_ADULT, GOLEM_OWNERS]) {
    assert.equal(new Set(list).size, list.length);
    for (const s of list) assert.ok(!/[а-яіїєґ][a-z]|[a-z][а-яіїєґ]/i.test(s), s);
  }
  assert.ok(GOLEM_OWNERS.length >= 24, "вистачить на вісьмох");
});

for (const n of [3, 5, 8])
  test(`${n} гравців: кожен малює по одній голові, тулубу й ногах різних потвор`, () => {
    const { f, authors, drawAll } = setup(n, "order", 1);
    f.until("draw");
    const a = authors();
    assert.equal(a.length, n);
    for (const b of a) assert.equal(new Set(b).size, 3, "троє різних авторів");
    for (const k of [0, 1, 2]) assert.equal(new Set(a.map((b) => b[k])).size, n);
    assert.equal(golemAuthor(n - 1, 1, n), 0);
    const seen = new Set<string>();
    drawAll((id, k) => {
      const t = f.priv[id].task!;
      assert.equal(t.part, k);
      assert.equal(t.strip.length > 0, k > 0);
      seen.add(`${id}:${t.order}`);
      return from(440, 560);
    });
    assert.equal(seen.size, n * 3, "щоразу інша потвора");
    for (let i = 1; i <= n; i++) {
      f.until("vote");
      assert.equal(f.pub.beast!.n, i);
      assert.deepEqual(f.pub.beast!.seams, [100, 100]);
      assert.equal(f.pub.verdict, null);
      f.until("verdict");
    }
    f.until("parade");
    assert.equal(f.pub.parade.length, n);
    f.until("crown");
    f.until("final");
  });

test("голосування: за своє не можна, відпадає найпопулярніше, порівну — гірше пришите", () => {
  const { f, game, ids, authors, drawAll } = setup(3, "order", 1);
  // Тулуб повз шию, пояс рівний
  drawAll((_, k) => (k === 1 ? from(200, 800) : from(440, 560)));
  f.until("vote");
  const [h, t, l] = authors()[0];
  assert.equal(f.priv[h].mine, 0);
  game.onAction(h, { t: "vote", i: 0 });
  assert.deepEqual(f.pub.done, []);
  game.onAction(h, { t: "vote", i: 2 });
  game.onAction(h, { t: "vote", i: 1 });
  game.onAction(t, { t: "vote", i: 2 });
  assert.equal(f.priv[h].vote, 1, "передумати можна");
  assert.equal(f.pub.verdict, null, "до вироку голосів не видно");
  game.onAction(l, { t: "vote", i: 0 });
  f.until("verdict");
  const v = f.pub.verdict!;
  assert.deepEqual(v.votes, [1, 1, 1]);
  assert.equal(v.fallen, 0, "голова й тулуб на поганому шві, голова — на найгіршому");
  assert.deepEqual(v.points, { [h]: -GOLEM.lost, [t]: GOLEM.kept, [l]: GOLEM.seam + GOLEM.kept + GOLEM.judge });
  assert.equal(f.scores[l] ?? 0, 0);
  f.advance(3500);
  assert.equal(f.scores[l], GOLEM.seam + GOLEM.kept + GOLEM.judge);
  assert.equal(ids.length, 3);
});

test("парад: корону отримують троє авторів, за власну голову не голосують", () => {
  const { f, game, authors, drawAll } = setup(5, "mix", 1);
  drawAll(() => from(440, 560));
  f.until("parade");
  assert.match(f.pub.parade[0].title, /^Голова .+, тулуб .+, ноги .+$/);
  const a = authors();
  game.onAction(a[2][0], { t: "vote", i: 2 });
  assert.deepEqual(f.pub.done, []);
  for (const i of [0, 1, 3, 4]) game.onAction(a[i][0], { t: "vote", i: 2 });
  const was = { ...f.scores };
  f.until("crown");
  assert.deepEqual(f.pub.crown!.votes, [0, 0, 4, 0, 0]);
  f.until("final");
  for (const [i, b] of a.entries()) assert.equal((f.scores[b[0]] ?? 0) - (was[b[0]] ?? 0), a[2].includes(a[i][0]) ? GOLEM.crown : 0);
});

test("хто не малює — за того домальовує асистент, і балів за це немає", () => {
  const { f, authors, drawAll } = setup(4, "crooked", 1);
  drawAll((id) => (id === "p0" ? null : from(440, 560)));
  f.until("verdict");
  const v = f.pub.verdict!;
  const i = authors()[0].indexOf("p0");
  if (i >= 0) assert.ok(v.auto[i]);
  f.until("final");
  assert.equal(f.scores.p0 ?? 0, 0);
});

test("троє грають два кола; після гри малюнків у пам'яті не лишається", () => {
  const { f, game, drawAll } = setup(3);
  assert.equal(f.pub.cycles, 2);
  const before = sheetCount();
  drawAll(() => from(440, 560));
  f.until("crown");
  drawAll(() => from(440, 560));
  assert.equal(f.pub.cycle, 2);
  f.until("final");
  assert.ok(f.pub.awards.some((a) => a.id === "seam"));
  assert.ok(sheetCount() > before);
  game.dispose();
  assert.equal(sheetCount(), before);
});
