import { test } from "node:test";
import assert from "node:assert/strict";
import { HK_COLORS, HK_EVENT, HK_ORDERS, HK_POINTS, HK_SHIFTS, HK_TWIST_LIST, HOOKS, hkOrder, hkPlan, hkStars, type HkFrame, type HkOrderId, type HkPrivate, type HkPublic, type HkTwist } from "@vechirka/shared";
import { HooksWorld } from "../src/games/hooks/world.ts";
import { HK_LEVELS } from "../src/games/hooks/levels.ts";
import { HK_SIGNS, bankSafe, cakeMove, cutCase, ferryNext, pipePath, pourPlan } from "../src/games/hooks/puzzles.ts";
import { HookBot } from "../src/games/hooks/bot.ts";
import { HK_TICK, HK_TIMING, HooksGame } from "../src/games/hooks/HooksGame.ts";
import { fakeContext } from "./fakeContext.ts";

function rng(seed: number) {
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
}

/** Замовлення без гри: світ, рівень і руки */
function bench(id: HkOrderId, n: number, { seed = 11, twist = null as HkTwist | null, bots = false, hard = 0 } = {}) {
  const random = rng(seed);
  const w = new HooksWorld(twist, random);
  w.hard = hard;
  const level = HK_LEVELS[id](w, n);
  const hands = Array.from({ length: n }, (_, i) => w.addHand(`p${i}`, i, n));
  const crew = bots ? hands.map((h) => new HookBot(h.id, random, 0.88)) : [];
  w.open = true;
  const run = (seconds: number, each?: (t: number) => void) => {
    let p = 0;
    for (let i = 0; i < seconds * 60 && p < 1; i++) {
      for (const b of crew) b.update(w, level, crew);
      each?.(i / 60);
      w.step(1 / 60, (dt) => void (p = level.step(dt)));
    }
    return p;
  };
  return { w, level, hands, run };
}

/** Вести руку в точку */
function steer(h: { x: number; y: number; jx: number; jy: number }, x: number, y: number) {
  const [dx, dy] = [x - h.x, y - h.y];
  const d = Math.hypot(dx, dy);
  const k = Math.min(1, d / 1.5) / Math.max(0.01, d);
  h.jx = dx * k;
  h.jy = dy * k;
  return d;
}

function startGame(names: string[], levels: HkOrderId[], twists: (HkTwist | null)[] = []) {
  const f = fakeContext<HkPublic, HkPrivate>(names);
  const game = new HooksGame(f.ctx);
  game.plan = levels.map((id) => hkOrder(id)!);
  game.start();
  (game as unknown as { twists: (HkTwist | null)[] }).twists = levels.map((_, i) => twists[i] ?? null);
  return { f, game };
}
const toWork = (f: ReturnType<typeof startGame>["f"]) => {
  f.advance(HK_TIMING.intro + HK_TIMING.brief + HK_TIMING.twist + 50);
  assert.equal(f.pub?.phase, "work");
};

test("план зміни: спершу розминка, наприкінці виклик, без повторів", () => {
  for (const [mode, n] of Object.entries(HK_SHIFTS))
    for (let s = 1; s < 40; s++) {
      const plan = hkPlan(n, rng(s * 997));
      assert.equal(plan.length, n, mode);
      assert.equal(new Set(plan.map((o) => o.id)).size, n, "повтори");
      assert.equal(plan[0].tier, 0);
      assert.equal(plan[n - 1].tier, 2);
    }
  // Те, що вже було цього вечора, іде в кінець черги
  const old = hkPlan(4, rng(5)).map((o) => o.id);
  const next = hkPlan(4, rng(5), (id) => Number((old as string[]).includes(id))).map((o) => o.id);
  assert.equal(next.filter((id) => old.includes(id)).length, 0);
});

test("жодне замовлення не виконується саме: руки мають працювати", () => {
  for (const o of HK_ORDERS) {
    // Зокрема й з кожною дозволеною умовою: протяг сам сараю не знесе
    for (const twist of [null, ...HK_TWIST_LIST.filter((t) => !o.no?.includes(t) && t !== "mirror" && t !== "tied")]) {
      const p = bench(o.id, 4, { twist }).run(22);
      assert.ok(p < 0.2, `${o.id} / ${twist}: ${p}`);
    }
  }
});

for (const n of [2, 5])
  test(`вдвох і вп'ятьох: рук — ${n}, і кожне замовлення встигають`, () => {
    for (const o of HK_ORDERS) {
      const p = bench(o.id, n, { bots: true }).run(o.time);
      assert.ok(p >= 1, `${o.id}: ${p.toFixed(2)}`);
    }
  });

test("найскладніші версії замовлень теж мають розв'язок", () => {
  for (const o of HK_ORDERS) {
    // Штовханина буває всяка: досить, щоб вийшло бодай в одній із трьох спроб
    const best = Math.max(...[11, 23, 47].map((seed) => bench(o.id, 4, { bots: true, hard: 2, seed }).run(o.time)));
    assert.ok(best >= 1, `${o.id}: ${best.toFixed(2)}`);
  }
});

test("руки не липнуть до стелі й підлоги на жодному замовленні", () => {
  for (const o of HK_ORDERS)
    for (const n of [2, 8]) {
      const { hands, run } = bench(o.id, n);
      // Водимо вліво-вправо й заразом униз — рука мусить відійти від стелі, а тоді й від підлоги
      const wag = (dy: number) => (t: number) =>
        hands.forEach((h) => {
          h.jx = Math.sin(t * 6) * 0.7;
          h.jy = dy;
        });
      run(2, wag(-0.7));
      hands.forEach((h, i) => assert.ok(h.y < 14, `${o.id}: рука ${i} лишилась угорі, y=${h.y}`));
      run(2.5, wag(0.7));
      hands.forEach((h, i) => assert.ok(h.y > 3, `${o.id}: рука ${i} лишилась унизу, y=${h.y}`));
    }
});

test("зміна з самих головоломок — і звичайна, де їх половина", () => {
  for (let s = 1; s < 40; s++) {
    assert.ok(hkPlan(HK_SHIFTS.brain, rng(s * 31), undefined, true).every((o) => o.brain));
    const mixed = hkPlan(HK_SHIFTS.shift, rng(s * 31)).filter((o) => o.brain).length;
    assert.ok(mixed >= 2 && mixed <= 4, `головоломок: ${mixed}`);
  }
});

test("глечики, торт і човен: план доводить до кінця", () => {
  assert.equal(pourPlan([3, 5], [0, 0], 4)!.length, 6);
  assert.equal(pourPlan([2, 4], [0, 0], 3), null);

  // Торт із чотирьох ярусів: п'ятнадцять ходів, більший на менший — ніколи
  const at = [0, 0, 0, 0];
  let moves = 0;
  for (let m = cakeMove(at); m; m = cakeMove(at)) {
    assert.ok(at.every((x, i) => i >= m[0] || (x !== at[m[0]] && x !== m[1])));
    at[m[0]] = m[1];
    moves++;
  }
  assert.equal(moves, 15);

  let [right, side, trips] = [0, 0 as 0 | 1, 0];
  while (right !== 7) {
    const c = ferryNext(right, side)!;
    if (c >= 0) right ^= 1 << c;
    assert.ok(bankSafe(side ? right : 7 & ~right), "на березі без нагляду хтось когось їсть");
    side = side ? 0 : 1;
    trips++;
  }
  assert.equal(trips, 7);
});

test("труби доходять до ванни, валіза розрізана без дірок, підказка не містить слова", () => {
  for (let s = 1; s < 30; s++) {
    const { path, mask } = pipePath(5, 3, 7, rng(s * 71));
    assert.ok(path.length >= 7 && path[0] % 5 === 0 && path.at(-1)! % 5 === 4);
    assert.equal(mask.length, path.length);
    const parts = cutCase(6, 4, rng(s * 71));
    assert.deepEqual(parts.flat().sort((a, b) => a - b), Array.from({ length: 24 }, (_, i) => i));
  }
  for (const [word, clue] of HK_SIGNS) assert.ok(!clue.toUpperCase().includes(word), word);
});

test("важіль: рука тримає його, поки натиснуто «Хапай», і телефон про це знає", () => {
  const { f, game } = startGame(["Оля", "Петро"], ["doors"]);
  toWork(f);
  const h = game.world!.hands[0];
  const lever = game.world!.things.find((t) => t.look === "lever")!;
  const p = lever.body.getPosition();
  Object.assign(h, { x: p.x, y: p.y });
  game.onAction("p0", { t: "grab", on: true });
  f.advance(300);
  assert.equal(f.priv.p0?.hold?.look, "lever");
  assert.ok(game.world!.pressed(lever));
  game.onAction("p0", { t: "grab", on: false });
  f.advance(300);
  assert.equal(f.priv.p0?.hold, null);
  assert.ok(!game.world!.pressed(lever));
});

test("піаніно: одна рука не підніме, гуртом — іде вгору", () => {
  const lift = (hands: number) => {
    const { w, hands: hs, run } = bench("piano", 4);
    const piano = w.things.find((t) => t.look === "piano")!;
    const y0 = piano.body.getPosition().y;
    run(8, (t) => {
      hs.slice(0, hands).forEach((h, i) => {
        const p = piano.body.getPosition();
        const d = steer(h, p.x + (i - (hands - 1) / 2) * 1.2, t < 3 ? p.y + 0.6 : y0 + 6);
        if (d < 0.9 && t < 3) h.want = true;
      });
    });
    return piano.body.getPosition().y - y0;
  };
  assert.ok(lift(1) < 0.8, `одна рука: ${lift(1)}`);
  assert.ok(lift(4) > 2.5, `чотири руки: ${lift(4)}`);
});

test("рука не виходить за поле, порожня рука ходить, стиснута — хапає лише поруч", () => {
  const { w, hands, run } = bench("sort", 2);
  run(4, () => steer(hands[0], 99, 99));
  assert.ok(hands[0].x <= HOOKS.w && hands[0].y <= HOOKS.h);
  hands[0].jx = hands[0].jy = 0;
  hands[0].want = true;
  run(0.5);
  assert.equal(hands[0].thing, null, "у повітрі хапати нема чого");
  const t = w.things.find((x) => x.grab)!;
  hands[1].want = false;
  run(4, () => {
    const p = t.body.getPosition();
    if (steer(hands[1], p.x, p.y) < 0.4) hands[1].want = true;
  });
  assert.ok(hands[1].thing, "поруч із річчю — хапає");
  hands[1].want = false;
  run(0.1);
  assert.equal(hands[1].thing, null, "відпущено кнопку — відпущено річ");
});

test("масляні рукавиці: річ вислизає сама, місяць — річ падає повільніше", () => {
  const { w, hands, run } = bench("tower", 2, { twist: "butter" });
  const t = w.things.find((x) => x.look === "crate")!;
  run(3, () => {
    const p = t.body.getPosition();
    if (steer(hands[0], p.x, p.y) < 0.4) hands[0].want = true;
  });
  hands[0].want = true;
  run(4);
  assert.ok(hands[0].slips >= 1);

  const fall = (twist: HkTwist | null) => {
    const b = bench("tower", 2, { twist });
    const crate = b.w.things.find((x) => x.look === "crate")!;
    crate.body.setTransform({ x: 2, y: 14 }, 0);
    crate.body.setAwake(true);
    b.run(0.6);
    return 14 - crate.body.getPosition().y;
  };
  assert.ok(fall("moon") < fall(null) * 0.6);
});

test("гра: фази, кадри для ТВ, бали гуртом і «Золотий гак»", () => {
  const { f, game } = startGame(["Оля", "Петро", "Марта"], ["well", "piano"]);
  assert.equal(f.pub?.phase, "intro");
  assert.equal(f.pub?.rounds, 2);
  assert.equal(new Set(f.pub?.hands.map((h) => h.color)).size, 3);
  toWork(f);
  assert.equal(f.pub?.order, "well");
  assert.ok(f.pub!.scene!.things.some((t) => t.look === "duck"));
  const frame = f.frames.at(-1) as HkFrame;
  assert.equal(frame.h.length, 3);
  assert.equal(frame.o.length % 4, 0);

  // Джойстик веде руку: на телефоні вгору — це мінус
  const y = game.world!.hands[0].y;
  game.onAction("p0", { t: "joy", x: 0, y: 1 });
  f.advance(500);
  assert.ok(game.world!.hands[0].y < y, "джойстик униз — рука вниз");
  game.onAction("p0", { t: "joy", x: NaN, y: 1 });
  game.onAction("p0", { t: "нема такого" });
  game.onAction("чужий", { t: "grab", on: true });

  // Виконали: усім порівну, найкориснішій руці — більше
  game.world!.hands[1].work = 50;
  game.level!.step = () => 1;
  f.advance(HK_TICK * 4);
  assert.equal(f.pub?.phase, "result");
  const r = f.pub!.result!;
  assert.ok(r.ok);
  assert.equal(r.best, "p1");
  assert.equal(r.points, HK_POINTS.done + HK_POINTS.star * r.stars);
  assert.equal(f.scores.p0, r.points);
  assert.equal(f.scores.p1, r.points + HK_POINTS.hook);

  // Друге — останнє: подвійні бали; не встигли — частка
  f.advance(HK_TIMING.result + HK_TIMING.brief + HK_TIMING.twist + 100);
  assert.equal(f.pub?.phase, "work");
  game.level!.step = () => 0.5;
  f.advance(hkOrder("piano")!.time * 1000 + 100);
  assert.equal(f.pub?.phase, "result");
  assert.equal(f.pub!.result!.ok, false);
  assert.equal(f.pub!.result!.points, HK_POINTS.partial * 0.5 * HK_POINTS.finalMult);
  assert.equal(f.pub!.result!.best, null);
  f.advance(HK_TIMING.result + 100);
  assert.equal(f.pub?.phase, "over");
  f.advance(HK_TIMING.over + 100);
  assert.equal(f.pub?.phase, "final");
  assert.equal(f.pub?.history.length, 2);
});

test("телефон знає, що тримає рука і скількох бракує", () => {
  const { f, game } = startGame(["Оля", "Петро", "Марта", "Ярема"], ["piano"]);
  toWork(f);
  const piano = game.world!.things.find((t) => t.look === "piano")!;
  const h = game.world!.hands[0];
  for (let i = 0; i < 60 && !h.thing; i++) {
    const p = piano.body.getPosition();
    const d = Math.hypot(p.x - h.x, p.y + 0.6 - h.y) || 1;
    game.onAction("p0", { t: "joy", x: (p.x - h.x) / Math.max(1, d), y: -(p.y + 0.6 - h.y) / Math.max(1, d) });
    if (d < 0.8) game.onAction("p0", { t: "grab", on: true });
    f.advance(100);
  }
  f.advance(200);
  const hold = f.priv.p0?.hold;
  assert.ok(hold, "рука тримає піаніно");
  assert.equal(hold.look, "piano");
  assert.equal(hold.hands, 1);
  assert.ok(hold.need >= 2);
  const frame = f.frames.at(-1) as HkFrame;
  assert.deepEqual(frame.g?.[0], [piano.id, 1, hold.need], "на ТВ — «бракує рук»");
  assert.ok(f.frames.some((x) => (x as HkFrame).e.some((e) => e[0] === HK_EVENT.grab)));
});

test("гравець зник посеред роботи: рука відпускає, решта дужчає і може закінчити", () => {
  const { f, game } = startGame(["Оля", "Петро", "Марта", "Ярема"], ["piano"]);
  toWork(f);
  const before = game.world!.power;
  for (const id of ["p2", "p3"]) {
    f.players.find((p) => p.id === id)!.connected = false;
    game.onConnectionChange(id);
  }
  f.advance(100);
  assert.ok(game.world!.hands[2].away && game.world!.hands[3].away);
  assert.ok(game.world!.power > before);
  assert.equal((f.frames.at(-1) as HkFrame).h[2][2], 3);
});

test("зірки — за запас часу, кольори — на вісьмох", () => {
  assert.deepEqual([0.9, 0.45, 0.3, 0.18, 0.05, 0].map(hkStars), [3, 3, 2, 2, 1, 1]);
  assert.equal(new Set(HK_COLORS).size, 8);
});
