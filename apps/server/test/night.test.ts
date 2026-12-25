import { test } from "node:test";
import assert from "node:assert/strict";
import {
  ALB_CONTACT_MS,
  NIGHT,
  NIGHT_FLAG,
  NIGHT_HOURS,
  NIGHT_POINTS,
  NIGHT_ROOM_CENTERS,
  NIGHT_SETS,
  NIGHT_WALLS,
  nightClock,
  nightFurniture,
  nightRoom,
  nightSees,
  nightSolids,
  type NightFrame,
  type NightHour,
  type NightPrivate,
  type NightPublic,
  type NightSpirit,
} from "@vechirka/shared";
import { NightGame, NIGHT_TIMING, nightPlan } from "../src/games/night/NightGame.ts";
import { NightWorld, type NightHappening, type Spirit } from "../src/games/night/world.ts";
import { NIGHT_QUESTIONS } from "../src/games/night/content.ts";
import { fakeContext } from "./fakeContext.ts";

const seeded = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const DT = 1 / 60;
const FLAT = [0, 0, 0, 0, 0];

/** Година без речей і випадковостей: a, b, c у світлиці, їх можна чіпати */
function bare(kinds: NightSpirit[] = [], ids = ["a", "b", "c"]) {
  const w = new NightWorld(ids, seeded(11), FLAT);
  w.prepare(true, false);
  w.begin(kinds);
  w.items = [];
  (w as any).respawn = [];
  (w as any).garlicAt = Infinity;
  ids.forEach((id, i) => Object.assign(w.get(id)!, { x: 640 + i * 170, y: 400, safe: 0 }));
  return w;
}
const run = (w: NightWorld, seconds: number, each?: () => void) => {
  const out: NightHappening[] = [];
  for (let t = 0; t < seconds; t += DT) {
    each?.();
    out.push(...w.step(DT));
  }
  return out;
};
const put = (w: NightWorld, id: string, x: number, y: number) => Object.assign(w.get(id)!, { x, y });
const only = (w: NightWorld, s: Partial<Spirit>) => Object.assign(w.spirits[0], { t: 0, to: null }, s);

test("питання: без повторів, по чотири різні варіанти", () => {
  assert.ok(NIGHT_QUESTIONS.length >= 150);
  assert.equal(new Set(NIGHT_QUESTIONS.map((q) => q.id)).size, NIGHT_QUESTIONS.length);
  for (const q of NIGHT_QUESTIONS) assert.equal(new Set([q.answer, ...q.wrong]).size, 4, q.id);
});

test("ніч: сім годин до 04:00, коротка — чотири; наприкінці завжди півень, без повторів нечисті", () => {
  for (let s = 1; s < 40; s++) {
    const full = nightPlan("full", seeded(s * 71), "");
    assert.equal(full.length, 7);
    assert.deepEqual([full[0], full[2], full[6]], [["wind"], ["riddle"], ["rooster"]]);
    assert.deepEqual(nightPlan("short", seeded(s), "").map((k) => k[0]).filter((k) => k === "riddle" || k === "rooster"), ["riddle", "rooster"]);
    const wild = nightPlan("wild", seeded(s), "");
    assert.ok(!wild.flat().includes("riddle"));
    const solo = wild.slice(0, 5).flat();
    assert.equal(new Set(solo).size, solo.length);
  }
  assert.deepEqual([nightClock(1), nightClock(3), nightClock(7), nightClock(1, 25), nightClock(4, 25)], ["22:00", "00:00", "04:00", "01:00", "04:00"]);
  for (const h of Object.values(NIGHT_HOURS)) assert.ok(h.title && h.rule && h.tip);
});

test("хата: у кожній розстановці меблі не налазять одне на одного, а всі кімнати з'єднано", () => {
  const most = Math.max(...NIGHT_SETS.map((s) => s.length));
  for (let v = 0; v < most; v++)
    for (let mix = 0; mix < 5; mix++) {
      const sets = NIGHT_SETS.map((s, i) => (v + (i === mix ? 1 : 0)) % s.length);
      const all = [...nightFurniture(sets).map((f) => f.at), ...NIGHT_WALLS];
      all.forEach(([x, y, w, h], i) => {
        assert.ok(x >= 0 && y >= 0 && x + w <= NIGHT.w && y + h <= NIGHT.h);
        for (const [x2, y2, w2, h2] of all.slice(i + 1)) assert.ok(x >= x2 + w2 || x2 >= x + w || y >= y2 + h2 || y2 >= y + h, `${sets}: ${x},${y} на ${x2},${y2}`);
      });
      const w = new NightWorld(["a", "b"], seeded(3), sets);
      for (const p of w.people) assert.ok(w.clear(p.x, p.y, NIGHT.r - 0.5), "на старті хтось у стіні");
      for (const [x, y] of NIGHT_ROOM_CENTERS) {
        assert.ok(w.clear(x, y, NIGHT.r), `${sets}: середина кімнати зайнята ${x},${y}`);
        // Від будь-якого вільного місця є дорога
        for (let k = 0; k < 12; k++) assert.ok(w.far(w.spot(), { x, y }) < 4000, `${sets}: не дійти`);
      }
    }
});

test("дорога: крізь двері й повз меблі доходить куди треба, у стінах не застрягає", () => {
  const rnd = seeded(5);
  for (let k = 0; k < 40; k++) {
    const w = new NightWorld(["a"], rnd);
    w.prepare(false, false);
    const p = w.get("a")!;
    Object.assign(p, w.spot());
    const to = w.spot([p], 500);
    let t = 0;
    for (; t < 16 && Math.hypot(p.x - to.x, p.y - to.y) > 20; t += DT) {
      p.joy = w.toward(p, to);
      w.step(DT);
      assert.ok(w.clear(p.x, p.y, NIGHT.r - 1), `у стіні ${p.x},${p.y}`);
    }
    assert.ok(t < 16, `не дійшло: ${w.sets} ${Math.round(p.x)},${Math.round(p.y)} → ${Math.round(to.x)},${Math.round(to.y)}`);
  }
});

test("котел: три речі разом дорожчі, бажане — з надбавкою, торба вміщає три", () => {
  const w = bare();
  put(w, "a", 640, 300);
  w.wish = 2;
  w.items = [0, 1, 2, 3].map((kind, i) => ({ x: 640 + i * 8, y: 300, kind }));
  run(w, 0.2);
  assert.deepEqual(w.get("a")!.bag, [0, 1, 2]);
  put(w, "a", NIGHT.pot.x, NIGHT.pot.y + 90);
  const [h] = run(w, DT);
  assert.deepEqual(h, { kind: "brew", who: "a", n: 3, wish: 1 });
  assert.notEqual(w.wish, 2, "бажання змінилось");
  assert.ok(NIGHT_POINTS.brew[2] > NIGHT_POINTS.brew[0] * 3);
});

test("долоня: затулена свічка сповільнює, пече й розтуляється сама", () => {
  const w = bare();
  const a = w.get("a")!;
  a.hold = true;
  run(w, NIGHT.coverFor - 0.2);
  assert.ok(a.covered);
  run(w, 0.4);
  assert.ok(!a.covered && a.burnt);
  run(w, 0.5);
  assert.ok(!a.covered, "одразу знову не затулиш");
  let again = false;
  run(w, NIGHT.coverRest, () => (again ||= a.covered));
  assert.ok(again, "охолола");
});

test("протяг: попереджає, гасить лише незатулених у тих кімнатах", () => {
  const w = bare(["wind"]);
  put(w, "a", 420, 330);
  put(w, "b", 430, 280);
  put(w, "c", 1380, 330);
  w.gust = { mask: 1, t: 1, phase: "warn" };
  assert.equal(w.warn(w.get("a")!), "cover");
  assert.equal(w.warn(w.get("c")!), null);
  run(w, 0.9);
  assert.equal(w.living.length, 3);
  w.get("a")!.hold = true;
  const h = run(w, 1.2);
  assert.deepEqual(h.filter((x) => x.kind === "out"), [{ kind: "out", who: "b", by: "wind" }]);
});

test("Мара: іде на світло, затулену свічку губить; живий із вогником від неї ледь утікає", () => {
  const w = bare(["mara"]);
  for (const id of ["b", "c"]) put(w, id, 1700, 700);
  put(w, "a", 700, 420);
  only(w, { x: 640, y: 180 });
  assert.ok(run(w, 3).some((h) => h.kind === "out" && h.who === "a" && h.by === "mara"));
  const v = bare(["mara"]);
  for (const id of ["b", "c"]) put(v, id, 1700, 700);
  put(v, "a", 700, 420);
  only(v, { x: 640, y: 180 });
  v.get("a")!.hold = true;
  run(v, 2.6);
  assert.ok(v.get("a")!.alive);
  assert.ok(NIGHT.maraRun < NIGHT.speed);
});

test("злидні: крадуть із торби, наздоженеш — віддадуть; з порожньою торбою видмухують вогник", () => {
  const w = bare(["zlydni"]);
  w.spirits.length = 1;
  put(w, "a", 700, 420);
  w.get("a")!.bag = [3];
  only(w, { x: 730, y: 420 });
  assert.ok(run(w, 0.3).some((h) => h.kind === "steal"));
  assert.equal(w.get("a")!.bag.length, 0);
  run(w, 0.4);
  put(w, "a", w.spirits[0].x, w.spirits[0].y);
  assert.ok(run(w, 0.3).some((h) => h.kind === "back" && h.who === "a"));
  assert.deepEqual(w.get("a")!.bag, [3]);
  const v = bare(["zlydni"]);
  v.spirits.length = 1;
  only(v, { x: 660, y: 400 });
  assert.ok(run(v, 3).some((h) => h.kind === "out" && h.by === "zlydni"));
});

test("Вій: гасить усіх на видноті, за меблями й стіною — безпечно, долоня не рятує", () => {
  const w = bare(["viy"]);
  only(w, { x: 640, y: 560, state: 1, t: NIGHT.viy.lift - 0.1 });
  put(w, "a", 700, 420);
  put(w, "b", 420, 330);
  put(w, "c", 760, 800);
  w.get("a")!.hold = true;
  const solids = nightSolids(FLAT);
  assert.ok(nightSees(640, 560, 700, 420, solids) && !nightSees(640, 560, 420, 330, solids) && !nightSees(640, 560, 760, 800, solids));
  assert.deepEqual([w.warn(w.get("a")!), w.warn(w.get("b")!)], ["hide", null]);
  const h = run(w, 1.2);
  assert.deepEqual(h.filter((x) => x.kind === "out").map((x) => x.who), ["a"]);
});

test("Упир: чує кроки, а нерухомого й навшпиньки — ні", () => {
  for (const [joy, dies] of [[1, true], [0.35, false], [0, false]] as const) {
    const w = bare(["upyr"]);
    for (const id of ["b", "c"]) put(w, id, 1700, 700);
    put(w, "a", 640, 420);
    only(w, { x: 640, y: 640, state: 1 });
    let k = 0;
    // Походжає туди-сюди, поки той слухає, а тоді завмирає
    const h = run(w, NIGHT.upyr.listen + 1, () => (w.get("a")!.joy = w.spirits[0].state === 1 ? { x: Math.sin(k++ / 14) > 0 ? joy : -joy, y: 0 } : { x: 0, y: 0 }));
    assert.equal(h.some((x) => x.kind === "out"), dies, `хода ${joy}`);
  }
});

test("Перелесник: у кадрі — подоба гравця; торкнувся — свічка гасне й подоба змінюється", () => {
  const w = bare(["double"]);
  w.spirits.length = 1;
  only(w, { x: 700, y: 420, who: "b" });
  const f = w.frame(0);
  assert.equal(f.s[0][6], 1);
  put(w, "a", 730, 420);
  assert.ok(run(w, 0.5).some((h) => h.kind === "out" && h.who === "a" && h.by === "double"));
});

test("Блуд: поруч — навпаки, дотик закидає далеко, свічка не гасне", () => {
  const w = bare(["blud"]);
  only(w, { x: 640, y: 600 });
  put(w, "a", 640, 420);
  assert.equal(w.warn(w.get("a")!), "spun");
  w.get("a")!.joy = { x: 1, y: 0 };
  run(w, 0.15);
  assert.ok(w.get("a")!.x < 640);
  Object.assign(w.spirits[0], { x: w.get("a")!.x, y: w.get("a")!.y });
  assert.ok(run(w, DT * 2).some((h) => h.kind === "spin"));
  assert.ok(w.get("a")!.alive);
});

test("дух: крізь стіни, дмухає на незатулену свічку й міняється місцями; часник рятує один раз", () => {
  const w = bare();
  const [a, b] = w.people;
  Object.assign(a, { alive: false, cd: 0, x: 500, y: 60 });
  a.joy = { x: 1, y: 0 };
  run(w, 0.6);
  assert.ok(a.x > 600, "стіна не тримає");
  a.joy = { x: 0, y: 0 };
  Object.assign(b, { x: a.x + 50, y: a.y, hold: true });
  run(w, DT);
  w.blow(a);
  assert.ok(b.alive && !a.alive, "затулену не задути");
  Object.assign(b, { hold: false, garlic: true });
  Object.assign(a, { cd: 0 });
  run(w, DT);
  w.blow(a);
  assert.ok(b.alive && !b.garlic);
  Object.assign(b, { safe: 0 });
  Object.assign(a, { cd: 0 });
  w.blow(a);
  assert.ok(a.alive && !b.alive);
  assert.ok(run(w, DT).some((h) => h.kind === "swap" && h.who === "a" && h.from === "b"), "подія між кроками не губиться");
  assert.ok(b.cd > 0, "щойно згаслий одразу не дме");
});

test("нічия свічка: з'являється, коли є духи, і оживляє першого", () => {
  const w = bare();
  w.get("a")!.alive = false;
  run(w, 7);
  assert.ok(w.spare);
  put(w, "a", w.spare!.x, w.spare!.y);
  assert.ok(run(w, DT * 2).some((h) => h.kind === "spare"));
  assert.ok(w.get("a")!.alive && !w.spare);
});

test("півень: ловиться, переходить із рук у руки, випадає з погаслої свічки", () => {
  const w = new NightWorld(["a", "b", "c"], seeded(4), FLAT);
  w.prepare(false, true);
  w.begin([]);
  for (const p of w.people) p.safe = 0;
  put(w, "a", w.rooster!.x, w.rooster!.y);
  assert.ok(run(w, DT * 2).some((h) => h.kind === "rooster" && h.who === "a" && h.from === null));
  run(w, NIGHT.roosterSafe + 0.1);
  put(w, "b", w.get("a")!.x + 30, w.get("a")!.y);
  assert.ok(run(w, 0.2).some((h) => h.kind === "rooster" && h.who === "b" && h.from === "a"));
  assert.ok(w.frame(0).p[1][3] & NIGHT_FLAG.rooster);
  w.extinguish(w.get("b")!, "mara");
  assert.equal(w.rooster!.by, null);
});

function game(names: string[], plan: NightHour[][], content: { id: string; data: unknown }[] = []) {
  const f = fakeContext<NightPublic, NightPrivate>(names, content);
  const g = new NightGame(f.ctx);
  g.start();
  g.plan = plan;
  return { f, g };
}

test("загадка: кімната — відповідь, хибним темно, дух за правильну оживає; питання з адмінки — перші", () => {
  const { f, g } = game(["Оля", "Петро", "Марта"], [["riddle"], ["rooster"]], [{ id: "x1", data: { category: "Т", text: "Скільки?", answer: "Два", wrong: ["Три", "Сім", "Нуль"], note: "" } }]);
  f.until("hour");
  const r = f.pub.riddle!;
  assert.equal(r.text, "Скільки?");
  assert.equal(r.correct, null);
  assert.deepEqual(r.picks, {});
  const right = r.options.indexOf("Два");
  const at = (id: string, room: number) => Object.assign(g.world.get(id)!, { x: NIGHT_ROOM_CENTERS[room][0], y: NIGHT_ROOM_CENTERS[room][1] });
  g.world.get("p1")!.alive = false;
  at("p0", right);
  at("p1", right);
  at("p2", 4);
  f.advance(NIGHT_TIMING.ask + 60);
  assert.equal(f.pub.riddle!.correct, right);
  assert.deepEqual([f.scores.p0, f.scores.p1, f.scores.p2], [NIGHT_POINTS.right, NIGHT_POINTS.rightGhost, undefined]);
  assert.deepEqual(f.pub.alive, { p0: true, p1: true, p2: false });
  assert.equal(nightRoom(g.world.get("p0")!.x, g.world.get("p0")!.y), right);
  assert.equal((f.frames.at(-1) as NightFrame).d, 1, "двері грюкнули");
  f.advance(NIGHT_TIMING.tell);
  assert.equal(f.pub.riddle!.n, 2);
  assert.notEqual(f.pub.riddle!.text, "Скільки?");
  g.dispose();
});

test("щогодини Гапка запалює свічки найбіднішим", () => {
  const { f, g } = game(["А", "Б", "В", "Г", "Ґ", "Д"], [["mara"], ["wind"]]);
  f.until("hour");
  g.world.spirits = [];
  (g as any).give("p0", 500);
  for (const p of g.world.people) p.alive = false;
  f.until("after");
  f.until("enter");
  assert.equal(g.world.living.length, 4);
  assert.ok(!f.pub.alive.p0, "багатий почекає");
  g.dispose();
});

test("альбатрос: вибиває шибку — і в кімнаті тягне протягом", () => {
  const { f, g } = game(["Оля", "Петро", "Марта"], [["mara"], ["rooster"]]);
  assert.equal(g.albatross(), null);
  f.until("hour");
  const plan = g.albatross()!;
  assert.equal(plan.kind, "peck");
  assert.ok(!g.world.gust);
  f.advance(ALB_CONTACT_MS + 20);
  assert.equal((g.world as NightWorld).gust!.phase, "warn");
  g.dispose();
});

test("ціла ніч самих ботів: доходить до півня, у всіх є бали, відзнаки різні, приватне не порожнє", () => {
  for (const n of [3, 8]) {
    const f = fakeContext<NightPublic, NightPrivate>(Array.from({ length: n }, (_, i) => `Г${i}`));
    f.players.forEach((p) => (p.bot = true));
    const g = new NightGame(f.ctx);
    g.start();
    const seen = new Set<string>();
    const warned = new Set<string>();
    for (let i = 0; i < 4000 && f.pub.phase !== "final"; i++) {
      f.advance(200);
      f.pub.kinds.forEach((k) => seen.add(k));
      for (const v of Object.values(f.priv)) if (v.alive && v.warn) warned.add(v.warn);
    }
    assert.equal(f.pub.phase, "final");
    assert.ok(seen.size >= 7 && warned.size >= 3, `${[...seen]} / ${[...warned]}`);
    assert.equal(Object.keys(f.scores).length, n);
    assert.ok(f.pub.awards.length >= 3 && f.pub.awards.length <= 5);
    assert.equal(new Set(f.pub.awards.map((a) => a.id)).size, f.pub.awards.length);
    assert.equal(Object.keys(f.priv).length, n);
    g.dispose();
  }
});

test("хибні дії не ламають годину", () => {
  const { f, g } = game(["Оля", "Петро", "Марта"], [["wind"], ["rooster"]]);
  f.until("hour");
  for (const a of [null, 5, "x", {}, { t: "joy", x: "a", y: 1 }, { t: "joy", x: Infinity, y: 0 }, { t: "cover", on: "так" }, { t: "blow" }, { t: "нема" }]) g.onAction("p0", a);
  g.onAction("чужий", { t: "blow" });
  g.onAction("p0", { t: "joy", x: 30, y: 40 });
  const { joy } = g.world.get("p0")!;
  assert.ok(Math.abs(Math.hypot(joy.x, joy.y) - 1) < 1e-9);
  f.advance(500);
  g.dispose();
});
