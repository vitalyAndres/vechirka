import assert from "node:assert/strict";
import { test } from "node:test";
import { KNIFE, KNIFE_POINTS, KNIFE_TWIST_LIST, knifeBody, knifeClip, knifeCube, knifePack, knifeUnpack, knifeVolume, type KnifeFrame, type KnifePlane, type KnifePrivate, type KnifePublic } from "@vechirka/shared";
import { KnifeBrain } from "../src/games/knife/bot.ts";
import { KNIFE_BOTS, KNIFE_ROUNDS, KNIFE_TIMING, KnifeGame } from "../src/games/knife/KnifeGame.ts";
import { KnifeWorld, type Happening } from "../src/games/knife/world.ts";
import { fakeContext } from "./fakeContext.ts";

const seeded = (s: number) => () => ((s = (s * 16807) % 2147483647), s / 2147483647);
/** Порожній стіл, шеф сам не махає */
function table(n = 1, seed = 5) {
  const w = new KnifeWorld(Array.from({ length: n }, (_, i) => `p${i}`), null, 0, seeded(seed));
  w.items = [];
  w.zones = [];
  Object.assign(w, { next: 1e9, nextPalm: 1e9 });
  return w;
}
const run = (w: KnifeWorld, s: number) => {
  const out: Happening[] = [];
  for (let i = 0; i < s * 60; i++) out.push(...w.step(1 / 60));
  return out;
};
const near = (a: number, b: number, e = 0.01) => assert.ok(Math.abs(a - b) < e, `${a} ≠ ${b}`);

test("тіло: об'єм ріжеться точно, половинки разом дають ціле", () => {
  near(knifeVolume(knifeCube()), 1);
  near(knifeVolume(knifeBody([[1, 0, 0, 0]])), 0.5);
  near(knifeVolume(knifeBody([[0, 1, 0, -0.2]])), 0.3);
  // Кут куба: тетраедр
  const k = 1 / Math.sqrt(3);
  near(knifeVolume(knifeClip(knifeCube(), [-k, -k, -k, -k])), 1 / 48 * (1.5 - 1) ** 3 * 8 * 1, 0.02);
  const rnd = seeded(11);
  for (let i = 0; i < 300; i++) {
    let body = knifeCube();
    for (let j = 0; j < 5; j++) {
      const v = [rnd() - 0.5, rnd() - 0.5, (rnd() - 0.5) * 0.4];
      const l = Math.hypot(...v);
      const p: KnifePlane = [v[0] / l, v[1] / l, v[2] / l, (rnd() - 0.5) * 0.5];
      const a = knifeClip(body, p);
      const b = knifeClip(body, [-p[0], -p[1], -p[2], -p[3]]);
      near(knifeVolume(a) + knifeVolume(b), knifeVolume(body), 1e-6);
      body = knifeVolume(a) > knifeVolume(b) ? a : b;
    }
  }
  const cuts: KnifePlane[] = [[0, 1, 0, 0.25], [0.6, 0.8, 0, 0.1]];
  assert.deepEqual(knifeUnpack(knifePack(cuts)), cuts);
});

test("тіло після зрізів замкнене: кожне ребро спільне для двох граней", () => {
  const key = (p: number[]) => p.map((v) => (Math.round(v * 1e4) / 1e4 + 0).toFixed(4)).join();
  const open = (cuts: KnifePlane[]) => {
    const edges = new Set<string>();
    for (const f of knifeBody(cuts)) f.pts.forEach((p, i) => edges.add(`${key(p)}|${key(f.pts[(i + 1) % f.pts.length])}`));
    return [...edges].filter((e) => {
      const [a, b] = e.split("|");
      return a !== b && !edges.has(`${b}|${a}`);
    }).length;
  };
  const k = Math.SQRT1_2;
  // Площини крізь ті самі вершини — найпідступніший випадок
  assert.equal(open([[k, k, 0, 0.66], [k, 0, k, 0.66], [0, k, k, 0.66]]), 0);
  assert.equal(open([[k, k, 0, 0], [k, -k, 0, 0], [0, 1, 0, 0]]), 0);
  assert.equal(knifeBody([[0, 1, 0, 0.5]]).length, 6);
});

test("рубай крізь тіло відрізає менший бік, повз — свистить поруч", () => {
  const w = table();
  const r = w.get("p0")!;
  w.swing("chop", 0, { x: r.x + 0.3, a: Math.PI / 2, tilt: 0, warn: 0.01, z: r.z + 5, v: 30 });
  const h = run(w, 0.6);
  assert.equal(h.filter((x) => x.t === "cut").length, 1);
  near(r.vol, 0.8, 0.02);
  assert.ok(r.box.x1 < 0.32);
  w.swing("chop", 0, { x: r.x + 0.6, a: Math.PI / 2, tilt: 0, warn: 0.01, z: r.z + 5, v: 30 });
  assert.deepEqual(run(w, 0.6).map((x) => x.t), ["near"]);
  near(r.vol, 0.8, 0.02);
});

test("низьку хвилю перестрибують, висока карає за стрибок", () => {
  for (const [kind, jump, hurt] of [["low", false, true], ["low", true, false], ["high", false, false], ["high", true, true]] as const) {
    const w = table();
    const r = w.get("p0")!;
    if (jump) w.press("p0");
    run(w, 0.3);
    const v = w.swing(kind, r.x, { a: 0, tilt: 0, hl: 6, warn: 0.01, z: r.z + 0.6, v: 30 });
    run(w, 0.15);
    assert.equal(r.vol < 0.99, hurt, `${kind}, стрибок ${jump}: ${r.vol}, y ${r.y}`);
    assert.ok(v.done.has("p0"));
    if (kind === "low" && hurt) assert.ok(r.box.y0 > -0.3, "підрізане тіло стало нижчим");
  }
});

test("замало лишилось — розсипався на муху; рис повертає останній зріз; кришка ловить хвилю", () => {
  const w = table();
  const r = w.get("p0")!;
  r.cuts = [[1, 0, 0, 0]];
  w.rebuild(r);
  w.items = [{ kind: "lid", x: r.x, z: r.z + 0.5, taken: false }, { kind: "rice", x: r.x, z: r.z + 3, taken: false }];
  run(w, 0.3);
  assert.ok(r.shield);
  w.swing("low", r.x, { a: 0, tilt: 0, hl: 6, warn: 0.01, z: r.z + 1, v: 30 });
  run(w, 0.3);
  assert.ok(!r.shield);
  near(r.vol, 0.5);
  run(w, 1.4);
  near(r.vol, 1);
  assert.ok(w.items.every((i) => i.taken));
  r.cuts = [[1, 0, 0, -0.3]];
  w.rebuild(r);
  w.swing("low", r.x, { y: 0.4, a: 0, tilt: 0, hl: 6, warn: 0.01, z: r.z + 1, v: 30 });
  assert.ok(run(w, 0.3).some((x) => x.t === "crumble"));
  assert.equal(r.alive, false);
});

test("сусіди заважають: штовхаються, важчий сильніший, стрибок на голову сплющує", () => {
  const w = table(2);
  const [a, b] = w.runners;
  b.z = a.z;
  a.joy = { x: 1, y: 0 };
  const x = b.x;
  run(w, 0.5);
  assert.ok(b.x > x + 0.3, "сусіда посунуло");
  assert.ok(b.x - a.x >= 0.97, "тіла не пролазять одне крізь одне");
  assert.equal(b.pushed?.by, "p0");
  const s = table(2);
  const [c, d] = s.runners;
  c.x = d.x;
  c.z = d.z;
  c.y = 1.4;
  c.air = true;
  assert.ok(run(s, 0.4).some((h) => h.t === "stomp"));
  assert.ok(c.vy > 0 || c.y > 1);
});

test("муха штовхає живих", () => {
  const w = table(2);
  const [a, b] = w.runners;
  a.alive = false;
  a.vol = 0;
  a.x = b.x - 0.5;
  a.z = b.z;
  w.press("p0");
  assert.equal(b.pushed?.by, "p0");
  assert.ok(b.vx > 5);
  const v = b.vx;
  w.press("p0");
  assert.equal(b.vx, v, "перезаряджається");
});

test("біля краю стрибок летить шефові в лоб, доки не впаде", () => {
  const w = table(2);
  for (const r of w.runners) r.z = KNIFE.len - KNIFE.ring + 0.5;
  const h: Happening[] = [];
  for (let i = 0; i < 60 * 40 && !w.ko; i++) {
    for (const r of w.runners) if (w.atEdge(r)) w.press(r.id);
    h.push(...w.step(1 / 60));
  }
  assert.ok(w.ko);
  assert.equal(h.filter((x) => x.t === "ring").length, 1);
  assert.ok(h.filter((x) => x.t === "butt").length >= 3);
  // Лежачого не б'ють: хто ще не вилетів, лише підстрибує на радощах
  run(w, 1.6);
  for (const r of w.runners) r.z = KNIFE.len - 1.5;
  w.press("p0");
  run(w, 0.1);
  assert.ok(!w.runners[0].butt && w.runners[0].air);
});

test("шеф ходить: стрибок не навпроти — повз, навпроти — в лоб", () => {
  for (const [cx, sort] of [[2.3, "miss"], [-2.3, "butt"]] as const) {
    const w = table();
    const r = w.get("p0")!;
    Object.assign(w, { ring: true, hp: 9, hp0: 9, cx, cgoal: cx, cwait: 99 });
    r.x = -2.2;
    r.z = KNIFE.len - 1.5;
    w.press("p0");
    const h = run(w, 2);
    assert.deepEqual(h.map((x) => x.t), [sort]);
    assert.equal(w.hp < 9, sort === "butt");
    assert.ok(!r.butt && r.z < KNIFE.len, "повертається на стіл");
  }
});

test("долоня: під нею — млинець, а рукою можна забігти до лоба", () => {
  const w = table(2);
  const [a, b] = w.runners;
  Object.assign(w, { ring: true, hp: 9, hp0: 9, cgoal: 0, cwait: 99 });
  a.x = 0;
  a.z = KNIFE.len - 6;
  b.x = 3;
  b.z = KNIFE.len - 12;
  w.palm = { x: 0, z: KNIFE.len - 5.4, warn: 0.1, down: 1.5 };
  const h = run(w, 0.2);
  assert.deepEqual(h.map((x) => `${x.t} ${x.who}`), ["slam p0"]);
  assert.ok(a.stun > 0.8 && a.kick > 5);
  a.z = KNIFE.len - 20;
  b.x = 0;
  b.z = KNIFE.len - 7;
  const hit = run(w, 0.9);
  assert.ok(hit.some((x) => x.t === "butt" && x.who === "p1"));
  assert.ok(w.hp < 9 - 1.9, "з руки б'ють сильніше");
});

test("відтятий шматок: своєму приростає, чужий латає останній зріз", () => {
  const slice = (w: KnifeWorld, i: number) => {
    const r = w.runners[i];
    w.swing("chop", 0, { x: r.x + 0.25, a: Math.PI / 2, tilt: 0, warn: 0.01, z: r.z + 3, v: 30 });
    run(w, 0.2);
    near(r.vol, 0.75, 0.03);
    return w.chunks.at(-1)!;
  };
  const w = table();
  const c = slice(w, 0);
  assert.ok(c.z > w.runners[0].z + 1, "падає попереду");
  w.runners[0].x = c.x;
  assert.ok(run(w, 2).some((h) => h.t === "regrow" && h.from === "p0"));
  near(w.runners[0].vol, 1);
  const d = table(2);
  const [a, b] = d.runners;
  a.x = -3;
  b.x = 2;
  const bit = slice(d, 0);
  // Цілому добавка не потрібна
  Object.assign(b, { x: bit.x, z: bit.z });
  bit.age = 1;
  assert.ok(!run(d, 0.05).length);
  b.cuts = [[0, 1, 0, 0]];
  d.rebuild(b);
  assert.deepEqual(run(d, 0.05), [{ t: "regrow", who: "p1", from: "p0" }]);
  near(b.vol, 1);
  assert.ok(a.vol < 0.8);
  assert.equal(d.chunks.length, 0);
});

test("стіл: конвеєр зносить, плита підкидає, у щілину падають, а перестрибнути її можна", () => {
  const on = (kind: "belt" | "grill" | "gap", len: number) => {
    const w = table();
    w.zones = [{ kind, z0: 4, z1: 4 + len, dir: 1 }];
    return w;
  };
  const belt = on("belt", 8);
  belt.runners[0].x = -2;
  run(belt, 2);
  assert.ok(belt.runners[0].x > -0.5);
  const grill = on("grill", 5);
  let top = 0;
  for (let i = 0; i < 120; i++) (grill.step(1 / 60), (top = Math.max(top, grill.runners[0].y)));
  assert.ok(top > 0.6);
  const gap = on("gap", 1.3);
  const h = run(gap, 4);
  assert.equal(h.filter((x) => x.t === "fall").length, 1);
  assert.ok(gap.runners[0].z > 5.3 && gap.runners[0].y >= 0);
  near(gap.runners[0].vol, 0.89, 0.02);
  const jump = on("gap", 1.3);
  for (let i = 0; i < 240; i++) {
    if (jump.runners[0].z > 3.6 && jump.runners[0].z < 4) jump.press("p0");
    jump.step(1 / 60);
  }
  near(jump.runners[0].vol, 1);
});

test("ніхто не застрягає: стоять стовпом і все одно добігають до шефа", () => {
  for (const twist of [null, ...KNIFE_TWIST_LIST])
    for (let s = 1; s <= 4; s++) {
      const w = new KnifeWorld(["p0", "p1", "p2"], twist, 3, seeded(s * 977));
      (w as unknown as { next: number }).next = 1e9;
      run(w, 75);
      for (const r of w.runners) assert.ok(r.z > KNIFE.len - KNIFE.ring - 1 || r.butt, `${twist} ${s}: ${r.id} застряг на ${r.z.toFixed(1)}`);
    }
});

test("баланс: боти середньої вправності здебільшого перемагають, але цілими не лишаються", () => {
  let win = 0;
  let body = 0;
  for (let s = 1; s <= 12; s++) {
    const rnd = seeded(s * 7919);
    const ids = ["a", "b", "c", "d", "e"];
    const w = new KnifeWorld(ids, KNIFE_TWIST_LIST[s % 5], 3, rnd);
    const bots = ids.map((i) => new KnifeBrain(i, rnd, 0.6));
    while (w.time < 95 && !w.ko && w.alive.length) {
      bots.forEach((b) => b.update(w));
      w.step(1 / 60);
    }
    if (w.ko) win++;
    body += w.runners.reduce((a, r) => a + r.vol, 0) / 5 / 12;
  }
  assert.ok(win >= 9, `перемог ${win}`);
  assert.ok(body > 0.15 && body < 0.75, `тіла ${body}`);
});

function setup(n: number, mode = "short", min = 0, bots = 0) {
  KNIFE_BOTS.min = min;
  const f = fakeContext<KnifePublic, KnifePrivate>(Array.from({ length: n }, (_, i) => `Гравець ${i}`));
  f.ctx.mode = mode;
  f.players.slice(n - bots).forEach((p) => (p.bot = true));
  const g = new KnifeGame(f.ctx);
  g.start();
  return { f, g };
}

test("бали: за вціліле тіло, удар і фінт; остання подача подвійна", () => {
  const { f, g } = setup(2);
  f.until("round");
  f.advance(KNIFE_TIMING.ready + 60);
  assert.ok(f.pub.live);
  const w = g.world;
  (w as unknown as { next: number }).next = 1e9;
  w.items = [];
  w.zones = [];
  w.runners[1].cuts = [[1, 0, 0, 0]];
  w.rebuild(w.runners[1]);
  w.ring = true;
  w.hp = w.hp0 = 1;
  w.runners[0].z = KNIFE.len - 1.5;
  w.runners[1].z = KNIFE.len - 8;
  g.onAction("p0", { t: "jump" });
  f.advance(700);
  assert.equal(w.ko, "p0");
  f.until("roundEnd");
  assert.ok(f.pub.result!.win);
  assert.equal(f.scores.p0, KNIFE_POINTS.body + KNIFE_POINTS.butt + KNIFE_POINTS.ko);
  assert.equal(f.scores.p1, KNIFE_POINTS.body / 2);
  assert.equal(f.pub.result!.body.p1, 50);
  assert.equal(f.priv.p1.body, 50);
  f.advance(KNIFE_TIMING.roundEnd + 100);
  assert.equal(f.pub.round, 2);
  assert.equal(f.pub.mult, 2);
  assert.ok(f.pub.twist);
  assert.equal(f.priv.p1.body, 100, "нова подача — нове тіло");
});

test("усі розсипались — шеф переміг, платять лише за шлях", () => {
  const { f, g } = setup(2);
  f.until("round");
  f.advance(KNIFE_TIMING.ready + 60);
  for (const r of g.world.runners) {
    r.alive = false;
    r.vol = 0;
    r.far = KNIFE.len / 2;
  }
  f.advance(2200);
  assert.equal(f.pub.phase, "roundEnd");
  assert.equal(f.pub.result!.win, false);
  assert.ok(f.scores.p0 > 20 && f.scores.p0 < 80, String(f.scores.p0));
});

for (const mode of ["full", "short", "wild"])
  test(`самі боти дограють «${mode}», кадри правильні`, () => {
    const { f } = setup(5, mode, 0, 5);
    const frames: KnifeFrame[] = [];
    f.ctx.stream = (x: unknown) => void frames.push(x as KnifeFrame);
    for (let i = 0; i < 700 && f.pub.phase !== "final"; i++) f.advance(1000);
    assert.equal(f.pub.phase, "final");
    assert.equal(f.pub.round, KNIFE_ROUNDS[mode]);
    assert.ok(f.pub.awards.length);
    assert.ok(frames.every((x) => x.k.length === 5 && x.k.flat().every(Number.isFinite) && x.w.flat().every(Number.isFinite)));
    assert.ok(frames.some((x) => x.b?.some((c) => c.length)));
  });

test("мало гравців — добігають кухонні боти; сміття й чужі не ламають", () => {
  const { f, g } = setup(2, "short", 4);
  assert.equal(f.pub.order.length, 4);
  assert.equal(new Set(f.pub.foods).size, 4);
  for (const a of [null, 5, {}, { t: "joy", x: "а", y: 1 }, { t: "joy", x: 99, y: 0 }, { t: "jump" }]) g.onAction("p0", a);
  g.onAction("bot:0", { t: "joy", x: 1, y: 0 });
  g.onAction("хтось", { t: "jump" });
  assert.equal(g.world.get("p0")!.joy.x, 1);
  assert.equal(g.world.get("bot:0")!.joy.x, 0);
  KNIFE_BOTS.min = 4;
});
