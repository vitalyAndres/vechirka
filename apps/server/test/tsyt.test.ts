import { test } from "node:test";
import assert from "node:assert/strict";
import { TSYT, TSYT_MAPS, TSYT_POINTS, TSYT_TWIST_LIST, tsytBelly, tsytQuota, type TsytPrivate, type TsytPublic, type TsytTwist } from "@vechirka/shared";
import { TsytWorld, type Cheese, type CheeseKind, type TsytHappening } from "../src/games/tsyt/world.ts";
import { route } from "../src/games/tsyt/route.ts";
import { MouseBrain } from "../src/games/tsyt/bot.ts";
import { TsytGame, TSYT_TIMING } from "../src/games/tsyt/TsytGame.ts";
import { TALK, TALK_ADULT } from "../src/games/tsyt/texts.ts";
import { fakeContext } from "./fakeContext.ts";

const seeded = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const DT = 1 / 60;

/** Порожня кімната: миші a, b, c без сиру й перепон. quiet — велетень не хропе й чує все */
function bare(twist: TsytTwist | null = null, map = 0) {
  const w = new TsytWorld(["a", "b", "c"], twist, seeded(7), { light: false, map, night: 1 });
  w.cheese = [];
  w.pans = [];
  w.traps = [];
  w.things = { creaks: [], jam: [], bells: [] };
  (w as unknown as { spawnCd: number }).spawnCd = 1e9;
  hush(w, false);
  ["a", "b", "c"].forEach((id, i) => Object.assign(w.get(id)!.b, { x: 1300 + i * 140, y: TSYT.floor }));
  return w;
}
const hush = (w: TsytWorld, snoring: boolean) => {
  w.snoring = snoring;
  (w as unknown as { snoreFor: number }).snoreFor = 1e9;
};
const run = (w: TsytWorld, seconds: number, each?: (t: number) => void) => {
  const out: TsytHappening[] = [];
  for (let t = 0; t < seconds; t += DT) {
    each?.(t);
    out.push(...w.step(DT));
  }
  return out;
};
const cheese = (w: TsytWorld, kind: CheeseKind, on: number, x: number, y: number = TSYT.floor): Cheese => {
  const c: Cheese = { n: 900 + w.cheese.length, kind, x, y: on >= 0 ? w.level(on, x) : y, vx: 0, vy: 0, on, spot: -1, held: null, by: [], thrown: null, pushers: 0, pushedAt: new Map(), rollIn: 0 };
  w.cheese.push(c);
  return c;
};
const kinds = (h: TsytHappening[], kind: TsytHappening["kind"]) => h.filter((x) => x.kind === kind);

test("кімнати: до кожної поверхні є дорога без люстри, і з сиром звідусіль можна повернутись", () => {
  TSYT_MAPS.forEach((m, i) => {
    m.plats.forEach((p, k) => {
      if (p.swing) return;
      assert.ok(route(i, false, 0, k, 100), `${m.name}: не дістатись ${k} (${p.look})`);
      assert.ok(route(i, true, k, 0, (p.x0 + p.x1) / 2), `${m.name}: не спуститись з ${k}`);
    });
    for (const [on, x] of [...m.spots, m.wheel, ...m.nests.map(([a, b]) => [a, b] as [number, number])]) assert.ok(x > m.plats[on].x0 && x < m.plats[on].x1, `${m.name}: ${on} ${x} повз поверхню`);
    // Щоб пхати голову сиру, за нею має стати миша
    assert.ok(m.plats[m.wheel[0]].x1 - m.wheel[1] > TSYT.wheelR + 24, m.name);
    assert.ok(m.wheel[1] - m.plats[m.wheel[0]].x0 > 40, m.name);
  });
});

test("перепони лягають на меблі, не біля нори й не купою", () => {
  for (const twist of [null, ...TSYT_TWIST_LIST])
    for (let s = 1; s <= 9; s++) {
      const w = new TsytWorld(["a", "b"], twist, seeded(s * 911), { light: false, map: s % 3, night: 1 + (s % 3) });
      const at = [...w.traps.map((t) => [t.on, t.x]), ...w.pans.map((t) => [t.on, t.x]), ...w.things.bells];
      for (const [on, x] of at) {
        const p = w.map.plats[on];
        assert.ok(x > p.x0 && x < p.x1 && (on > 0 || x > 170), `${on} ${x}`);
      }
      at.forEach(([on, x], i) => at.slice(i + 1).forEach(([o, y]) => assert.ok(o !== on || Math.abs(x - y) > 60)));
      assert.ok(w.traps.length >= (twist === "traps" ? 5 : 1));
    }
});

test("стрибок: потримав — вище й тихо спустився, відпустив — низько", () => {
  const leap = (hold: number) => {
    const w = bare();
    const a = w.get("a")!;
    let top = 0;
    const h = run(w, 2.5, (t) => {
      if (!t) w.jump(a, true);
      if (t > hold && a.hold) w.jump(a, false);
      top = Math.max(top, TSYT.floor - a.b.y);
    });
    return { top, noise: kinds(h, "noise").length };
  };
  const [low, high, soft] = [leap(0.03), leap(0.45), leap(9)];
  assert.ok(low.top < 90 && high.top > 150, `${low.top} ${high.top}`);
  assert.ok(high.noise > 0, "гупнуло");
  assert.equal(soft.noise, 0, "на хустці — тихо");
});

test("з сиром стрибає нижче", () => {
  const w = bare();
  const a = w.get("a")!;
  cheese(w, 0, 0, a.b.x);
  run(w, 0.1);
  assert.notEqual(a.carry, null);
  let top = 0;
  w.jump(a, true);
  run(w, 1, () => (top = Math.max(top, TSYT.floor - a.b.y)));
  assert.ok(top > 90 && top < 135, `${top}`);
});

test("слух: у тиші біг будить, навшпиньки ні; під хропіння можна бігти", () => {
  const walk = (k: number, snoring: boolean) => {
    const w = bare();
    hush(w, snoring);
    const mice = w.mice;
    let dir = 1;
    run(w, 9, (t) => {
      dir = Math.floor(t / 2) % 2 ? -1 : 1;
      for (const m of mice) m.joy = { x: k * dir, y: 0 };
    });
    return w;
  };
  assert.ok(walk(1, false).wakes > 0);
  assert.equal(walk(0.5, false).alarm, 0);
  assert.equal(walk(1, true).wakes, 0);
});

test("гусак чи годинник шумить — мишей не чути зовсім", () => {
  const w = bare();
  w.coverTill = 1e9;
  for (let i = 0; i < 20; i++) w.sound(20, 1000, 800, "a");
  assert.equal(w.alarm, 0);
});

test("погляд: хто йде чи стрибає — дістає щигля, хто завмер чи в схованці — ні", () => {
  const w = bare();
  w.alarm = 100;
  const [a, b, c] = ["a", "b", "c"].map((id) => w.get(id)!);
  const [on, x] = w.map.nests[0];
  Object.assign(c.b, { x, on });
  cheese(w, 0, 0, a.b.x);
  const h = run(w, TSYT.wakeTime + 1, () => (a.joy = { x: 1, y: 0 }));
  assert.deepEqual(kinds(h, "caught").map((q) => "who" in q && q.who), ["a"]);
  assert.ok(a.stun > 0 && a.b.x < 200 && a.carry === null);
  w.jump(b, true);
  w.jump(c, true);
  assert.ok(b.stun > 0);
  assert.equal(c.stun, 0, "у капці не видно");
  assert.ok(kinds(run(w, TSYT.lookTime + 1, () => (a.joy = { x: 0, y: 0 })), "sleep").length);
  assert.equal(w.wakes, 1);
});

test("утретє велетень устає", () => {
  const w = bare();
  const h = run(w, 40, () => w.sound(30, 1000, 800, "a"));
  assert.equal(kinds(h, "wake").length, TSYT.wakes - 1);
  assert.equal(kinds(h, "up").length, 1);
});

test("мишоловка й нитка: пішки зачепить, перестрибне — ні", () => {
  const go = (jump: boolean) => {
    const w = bare();
    const a = w.get("a")!;
    Object.assign(a.b, { x: 1000 });
    Object.assign(w.get("b")!.b, { x: 300 });
    w.traps = [{ on: 0, x: 1100, sprung: false }];
    w.things.bells = [[0, 1140]];
    const events: number[] = [];
    run(w, 2, () => {
      a.joy = { x: a.stun ? 0 : 0.95, y: 0 };
      if (jump && a.b.on === 0 && a.b.x > 1040 && a.b.x < 1060) w.jump(a, true);
      events.push(...w.frame(0, 1).e.map((e) => e[0]));
    });
    return { x: a.b.x, sprung: w.traps[0].sprung, bell: events.includes(17) };
  };
  const [walk, leap] = [go(false), go(true)];
  assert.ok(walk.sprung && walk.x < 1110);
  assert.ok(!leap.sprung && !leap.bell && leap.x > 1200);
});

test("посуд: навшпиньки сунеться тихо, з розгону летить і падає з полиці з дзвоном", () => {
  const go = (k: number) => {
    const w = bare();
    const a = w.get("a")!;
    Object.assign(a.b, { x: 540, y: 420, on: 6 });
    w.pans = [{ n: 0, on: 6, x: 640, y: 420, vx: 0, vy: 0, look: 0, cd: 0, by: null }];
    const h = run(w, 1, () => (a.joy = { x: k, y: 0 }));
    return { w, clang: kinds(h, "clang").length };
  };
  assert.equal(go(0.5).clang, 0);
  const loud = go(1);
  assert.equal(loud.clang, 1);
  assert.ok(loud.w.alarm > 10);
});

test("на голову: стає, стрибає вище, і товариш підкидає", () => {
  const w = bare();
  const [a, b] = ["a", "b"].map((id) => w.get(id)!);
  Object.assign(a.b, { x: 1000 });
  Object.assign(b.b, { x: 1000, y: TSYT.floor - 120, on: -1 });
  run(w, 0.8);
  assert.equal(b.rides, a);
  assert.ok(b.b.y < TSYT.floor - 50);
  w.jump(a, true);
  let top = 0;
  run(w, 1.2, () => (top = Math.max(top, TSYT.floor - b.b.y)));
  assert.ok(top > 215, `${top}`);
});

test("сир: кинув — товариш упіймав, доніс — обоє з балами", () => {
  const w = bare();
  const [a, b] = ["a", "b"].map((id) => w.get(id)!);
  Object.assign(a.b, { x: 1100 });
  Object.assign(b.b, { x: 865 });
  cheese(w, 0, 0, 1100);
  run(w, 0.1);
  a.joy = { x: -1, y: 0 };
  w.toss(a);
  a.joy = { x: 0, y: 0 };
  const h = run(w, 1.5);
  assert.equal(kinds(h, "pass").length, 1);
  assert.notEqual(b.carry, null);
  const home = run(w, 6, () => (b.joy = { x: -1, y: 0 })).find((x) => x.kind === "home");
  assert.deepEqual(home && home.kind === "home" && home.by, ["a", "b"]);
});

test("голова сиру: гуртом швидше, на килим падає тихо, на дошки — ні", () => {
  const roll = (n: number) => {
    const w = bare();
    const c = cheese(w, 1, 0, 1200);
    const team = w.mice.slice(0, n);
    w.mice.forEach((m, i) => (m.b.x = i < n ? 1262 + i * 4 : 300));
    run(w, 1.5, () => team.forEach((m) => (m.joy = { x: -1, y: 0 })));
    assert.equal(c.pushers, n);
    return 1200 - c.x;
  };
  const [one, two, three] = [roll(1), roll(2), roll(3)];
  assert.ok(two > one * 1.5 && three > two, `${one} ${two} ${three}`);
  const fall = (x: number) => {
    const w = bare();
    cheese(w, 1, -1, x, 730);
    run(w, 0.6);
    return w.alarm;
  };
  assert.ok(fall(480) < 6 && fall(800) > 15, `${fall(480)} ${fall(800)}`);
});

test("кіт бачить лише рух по підлозі", () => {
  const w = bare("cat");
  const a = w.get("a")!;
  Object.assign(w.get("b")!.b, { x: 60 });
  Object.assign(w.get("c")!.b, { x: 100 });
  Object.assign(w.cat!, { x: 1000 });
  a.b.x = 1150;
  assert.equal(kinds(run(w, 1), "cat").length, 0);
  Object.assign(w.cat!, { x: 1000, rest: 0 });
  assert.equal(kinds(run(w, 2, () => (a.joy = { x: a.stun ? 0 : -0.8, y: 0 })), "cat").length, 1);
});

test("застуда: чхання здуває й вибиває сир, на мотузці — тримаєшся", () => {
  const w = bare("cold");
  const [a, b] = ["a", "b"].map((id) => w.get(id)!);
  Object.assign(a.b, { x: 1040, y: 430, on: 8 });
  cheese(w, 0, 8, 1040);
  Object.assign(b.b, { x: 1884, y: 700, on: -2, rope: 0 });
  run(w, 8.5);
  assert.ok(a.carry !== null && w.sneezing > 0, "спершу «а-а…»");
  run(w, 0.8);
  assert.equal(a.carry, null);
  assert.ok(Math.abs(a.b.x - 1040) > 60);
  assert.equal(b.b.on, -2);
});

test("лихо: муху зганяють, будильник вимикають, гикавку лякають", () => {
  const w = bare();
  assert.equal(w.begin("fly"), true);
  assert.equal(w.begin("alarm"), false, "по одному");
  run(w, 5);
  assert.ok(w.alarm > 3);
  Object.assign(w.get("a")!.b, { x: 960, y: 636, on: 2 });
  assert.equal(kinds(run(w, 0.1), "saved").length, 1);

  const q = bare();
  q.begin("alarm");
  Object.assign(q.get("a")!.b, { x: q.trouble!.x, y: q.trouble!.y, on: q.trouble!.on });
  assert.equal(kinds(run(q, 0.1), "saved").length, 1);
  q.begin("alarm");
  q.mice.forEach((m) => Object.assign(m.b, { x: 60, y: TSYT.floor, on: 0 }));
  const late = run(q, TSYT.alarmClock + 0.2);
  assert.equal(kinds(late, "failed").length, 1);
  assert.ok(q.alarm > 40 || q.wakes);

  const z = bare();
  assert.equal(z.begin("hiccup"), false, "у гурті не гикається");
  Object.assign(z.get("a")!.b, { x: 400 });
  Object.assign(z.get("c")!.b, { x: 900 });
  const who = z.get(z.begin("hiccup") as string)!;
  run(z, 1.2);
  const friend = z.mice.find((m) => m !== who)!;
  Object.assign(friend.b, { x: who.b.x + 10, y: who.b.y, on: who.b.on });
  assert.deepEqual(kinds(run(z, 0.1), "saved"), [{ kind: "saved", trouble: "hiccup", who: friend.id }]);
  assert.equal(who.hiccup, 0);
});

test("пузо: здіймається з подихом і лоскоче", () => {
  assert.ok(tsytBelly(1410, 1) < tsytBelly(1410, -1) - 40);
  const w = bare();
  Object.assign(w.get("a")!.b, { x: 1410, y: 600, on: 1 });
  run(w, 3);
  assert.equal(w.get("a")!.b.on, 1);
  assert.ok(w.alarm > 4);
});

test("боти в кожній кімнаті носять сир і не провалюються", () => {
  for (const map of [0, 1, 2]) {
    let home = 0;
    for (let s = 1; s <= 3; s++) {
      const rnd = seeded(500 * s + map);
      const ids = ["a", "b", "c", "d"];
      const w = new TsytWorld(ids, TSYT_TWIST_LIST[(s + map) % 6], rnd, { light: false, map, night: s });
      const bots = ids.map((id) => new MouseBrain(id, rnd, 0.6));
      const h = run(w, 60, () => {
        const plans = { cheese: new Set<number>(), wheel: 0, helper: null };
        for (const b of bots) b.update(w, plans);
      });
      home += kinds(h, "home").length;
      for (const m of w.mice) assert.ok(Number.isFinite(m.b.x + m.b.y) && m.b.y <= TSYT.floor && m.b.x > 0 && m.b.x < TSYT.w);
    }
    assert.ok(home >= 6, `кімната ${map}: ${home}`);
  }
});

test("натерта підлога: боти гальмують заздалегідь і теж носять сир", () => {
  for (const map of [0, 1, 2]) {
    const rnd = seeded(900 + map);
    const ids = ["a", "b", "c", "d"];
    const w = new TsytWorld(ids, "soap", rnd, { light: false, map, night: 2 });
    const bots = ids.map((id) => new MouseBrain(id, rnd, 0.6));
    const h = run(w, 60, () => {
      const plans = { cheese: new Set<number>(), wheel: 0, helper: null };
      for (const b of bots) b.update(w, plans);
    });
    assert.ok(kinds(h, "home").length >= 2, `кімната ${map}: ${kinds(h, "home").length}`);
  }
});

// ---------- Гра ----------

function start(names: string[], mode = "short") {
  const f = fakeContext<TsytPublic, TsytPrivate>(names);
  const game = new TsytGame({ ...f.ctx, mode });
  game.start();
  return { f, game };
}

test("без мікрофона: пояснення, підготовка, ніч", () => {
  const { f, game } = start(["А", "Б"]);
  assert.equal(f.pub.phase, "intro");
  f.until("prep");
  assert.equal(f.pub.quota, tsytQuota(2, 1));
  f.until("night");
  assert.equal(f.pub.map, 0);
  assert.equal(f.pub.twist, null);
  game.dispose();
});

test("телефон: джойстик, стрибок, кидок; сміття не ламає", () => {
  const { f, game } = start(["А", "Б"]);
  f.until("night");
  const m = game.world.get("p0")!;
  for (const a of [null, 5, { t: "joy", x: "а" }, { t: "press" }, { t: "mic", ok: true }, { t: "throw" }]) game.onAction("p0", a);
  game.onAction("чужий", { t: "jump", on: true });
  game.onAction("p0", { t: "joy", x: 9, y: 0 });
  assert.equal(m.joy.x, 1);
  game.onAction("p0", { t: "jump", on: true });
  f.advance(200);
  assert.ok(m.b.y < TSYT.floor - 60 && m.b.x > 60);
  game.onAction("p0", { t: "jump", on: false });
  assert.equal(m.hold, false);
  game.dispose();
});

test("рятівник отримує бали, лихо зникає зі стану", () => {
  const { f, game } = start(["А", "Б"]);
  f.until("night");
  for (let i = 0; i < 300 && !f.pub.trouble; i++) f.advance(100);
  assert.ok(f.pub.trouble);
  const w = game.world;
  const t = w.trouble!;
  const m = w.mice.find((q) => q.id !== t.who)!;
  const before = f.scores[m.id] ?? 0;
  for (let i = 0; i < 80 && f.pub.trouble; i++) {
    const to = t.kind === "alarm" ? { x: t.x, y: t.y, on: t.on } : t.kind === "fly" ? { x: 960, y: 636, on: 2 } : { x: w.get(t.who!)!.b.x + 8, y: w.get(t.who!)!.b.y, on: w.get(t.who!)!.b.on };
    Object.assign(m.b, to);
    f.advance(100);
  }
  assert.equal(f.pub.trouble, null);
  assert.ok((f.scores[m.id] ?? 0) >= before + TSYT_POINTS.save);
  game.dispose();
});

test("усі режими боти догравають до фіналу, сир приносять, є підсумки ночей", () => {
  for (const [mode, nights] of [["full", 3], ["short", 2], ["light", 3]] as const) {
    const { f, game } = start(["А", "Б", "В", "Г"], mode);
    for (const p of f.players) p.bot = true;
    f.until("final");
    assert.equal(f.pub.results.length, nights);
    assert.ok(f.pub.results.reduce((s, r) => s + r.cheese, 0) > 3);
    assert.ok(f.pub.awards.length > 0);
    game.dispose();
  }
});

test("велетень устав — ніч скінчено раніше, бонусу за тишу нема", () => {
  const { f, game } = start(["А", "Б"]);
  f.until("night");
  let t = 0;
  while (f.pub.phase === "night" && t < 60_000) {
    game.world.sound(60, 1000, 800, "p1");
    f.advance(100);
    t += 100;
  }
  assert.equal(f.pub.phase, "morning");
  assert.ok(t < TSYT_TIMING.night / 2);
  assert.equal(f.pub.results[0].how, "up");
  assert.equal(f.pub.results[0].loud, "p1");
  assert.deepEqual(f.pub.results[0].gained, {});
  game.dispose();
});

test("тексти: короткі, без повторів", () => {
  const all = [...TALK, ...TALK_ADULT];
  assert.equal(new Set(all).size, all.length);
  for (const s of all) assert.ok(s.length <= 78, `${s.length}: ${s}`);
});
