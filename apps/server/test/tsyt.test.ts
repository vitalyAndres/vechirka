import { test } from "node:test";
import assert from "node:assert/strict";
import { TSYT, TSYT_HEAR, TSYT_POINTS, TSYT_TWIST_LIST, tsytQuota, type TsytPrivate, type TsytPublic } from "@vechirka/shared";
import { TsytWorld, far, type TsytHappening } from "../src/games/tsyt/world.ts";
import { TsytGame, TSYT_TIMING } from "../src/games/tsyt/TsytGame.ts";
import { SHOW, SHOW_ADULT, TALK, TALK_ADULT, WHISPER, WHISPER_ADULT } from "../src/games/tsyt/texts.ts";
import { fakeContext } from "./fakeContext.ts";

const seeded = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const DT = 1 / 60;
const opts = () => ({ hear: TSYT_HEAR[1] as number, deaf: false, light: false });

/** Порожня хата: миші a, b, c без сиру й посуду */
function bare(twist: ConstructorParameters<typeof TsytWorld>[1] = null) {
  const w = new TsytWorld(["a", "b", "c"], twist, seeded(7), opts());
  w.cheese = [];
  w.pans = [];
  (w as unknown as { spawnCd: number }).spawnCd = 1e9;
  ["a", "b", "c"].forEach((id, i) => Object.assign(w.get(id)!, { x: 500 + i * 120, y: 330 }));
  return w;
}
const run = (w: TsytWorld, seconds: number, each?: () => void) => {
  const out: TsytHappening[] = [];
  for (let t = 0; t < seconds; t += DT) {
    each?.();
    out.push(...w.step(DT));
  }
  return out;
};
const cheese = (w: TsytWorld, kind: 0 | 1 | 2, x: number, y: number) => {
  const c = { n: 900 + w.cheese.length, kind, x, y, by: [] as string[] };
  w.cheese.push(c);
  return c;
};

test("старт: сир і посуд на підлозі, не в ліжку й не в норі", () => {
  for (const n of [2, 5, 8])
    for (let s = 1; s <= 10; s++) {
      const w = new TsytWorld(Array.from({ length: n }, (_, i) => `p${i}`), TSYT_TWIST_LIST[s % 4], seeded(s * 311), opts());
      for (const q of [...w.cheese, ...w.pans]) {
        assert.ok(q.x > 200 && q.x < TSYT.w && q.y > 30 && q.y < TSYT.h, "за межами");
        assert.ok(!(q.x > TSYT.bed.x0 && q.y < TSYT.bed.y1), "у ліжку");
      }
      assert.equal(w.cheese.filter((c) => c.kind === 2).length, 1);
    }
});

test("шматок: миша хапає сама й доносить до нори", () => {
  const w = bare();
  cheese(w, 0, 560, 330);
  const a = w.get("a")!;
  const h = run(w, 5, () => (a.joy = a.carry === null ? { x: 1, y: 0 } : { x: -1, y: -0.2 }));
  const home = h.find((x) => x.kind === "home");
  assert.ok(home && home.kind === "home" && home.by[0] === "a");
  assert.equal(a.carry, null);
});

test("голова сиру: гуртом котиться швидше, бали кожному носію", () => {
  const roll = (n: number) => {
    const w = bare();
    const c = cheese(w, 1, 1200, 330);
    const team = ["a", "b", "c"].slice(0, n).map((id) => w.get(id)!);
    for (const m of w.mice) Object.assign(m, { x: 300, y: 500 });
    for (const m of team) Object.assign(m, { x: 1200, y: 330 });
    run(w, 1.5, () => team.forEach((m) => (m.joy = { x: -1, y: 0 })));
    assert.equal(c.by.length, n);
    return 1200 - c.x;
  };
  const [one, two, three] = [roll(1), roll(2), roll(3)];
  assert.ok(two > one * 1.7 && three > two, `${one} ${two} ${three}`);
});

test("шум: тиша не будить, регіт будить, дрібний шепіт — ні", () => {
  const w = bare();
  w.noise = TSYT_HEAR[1] - 0.05;
  run(w, 20);
  assert.equal(w.mood, "sleep");
  assert.equal(w.alarm, 0);
  w.noise = 0.9;
  const h = run(w, 3);
  assert.ok(h.some((x) => x.kind === "wake"));
  // Один короткий смішок ще пробачається
  const q = bare();
  q.noise = 0.8;
  run(q, 0.9);
  q.noise = 0;
  run(q, 12);
  assert.equal(q.wakes, 0);
  assert.equal(q.alarm, 0);
});

test("погляд: хто йде — дістає щигля, хто завмер чи в капці — ні", () => {
  const w = bare();
  w.alarm = 100;
  const [a, b, c] = ["a", "b", "c"].map((id) => w.get(id)!);
  cheese(w, 0, a.x, a.y);
  Object.assign(c, TSYT.nests[0]);
  const h = run(w, TSYT.wakeTime + 1, () => {
    a.joy = { x: 1, y: 0 };
    b.joy = { x: 0, y: 0 };
    c.joy = { x: 0, y: 0 };
  });
  assert.deepEqual(h.filter((x) => x.kind === "caught").map((x) => x.kind === "caught" && x.who), ["a"]);
  assert.ok(a.stun > 0 && a.x < 300 && a.carry === null);
  assert.equal(b.stun, 0);
  const later = run(w, TSYT.lookTime + 1, () => (a.joy = { x: 0, y: 0 }));
  assert.ok(later.some((x) => x.kind === "sleep"));
  assert.equal(w.wakes, 1);
});

test("погляд: регіт хапає найближчу мишу, навіть нерухому", () => {
  const w = bare();
  w.alarm = 100;
  run(w, TSYT.wakeTime + 0.1);
  w.noise = 1;
  const h = run(w, 1.2);
  assert.deepEqual(h.map((x) => x.kind), ["caught"]);
  assert.ok(w.get("c")!.stun > 0, "c стоїть найближче до ліжка");
});

test("утретє велетень устає", () => {
  const w = bare();
  w.noise = 1;
  const h = run(w, 60);
  assert.equal(h.filter((x) => x.kind === "wake").length, TSYT.wakes - 1);
  assert.equal(h.filter((x) => x.kind === "up").length, 1);
});

test("посуд дзвенить лише з розгону", () => {
  const go = (k: number) => {
    const w = bare();
    w.pans = [{ n: 0, x: 700, y: 330, look: 0, cd: 0 }];
    for (const id of ["b", "c"]) w.get(id)!.y = 520;
    const a = w.get("a")!;
    return run(w, 3, () => (a.joy = { x: k, y: 0 })).filter((x) => x.kind === "clang").length;
  };
  assert.equal(go(0.5), 0);
  assert.ok(go(1) > 0);
});

test("кіт бачить лише рух", () => {
  const w = bare("cat");
  Object.assign(w.cat!, { x: 760, y: 330 });
  const a = w.get("a")!;
  Object.assign(a, { x: 900, y: 330 });
  Object.assign(w.get("b")!, { x: 100, y: 500 });
  Object.assign(w.get("c")!, { x: 100, y: 200 });
  assert.equal(run(w, 2).filter((x) => x.kind === "cat").length, 0);
  Object.assign(w.cat!, { x: 760, y: 330, rest: 0 });
  assert.equal(run(w, 1.5, () => (a.joy = { x: -0.6, y: 0 })).filter((x) => x.kind === "cat").length, 1);
});

test("застуда: чхання здуває й вибиває сир", () => {
  const w = bare("cold");
  const c = w.get("c")!;
  cheese(w, 0, c.x, c.y);
  Object.assign(c, { x: 900, y: 200 });
  w.cheese[0].x = 900;
  w.cheese[0].y = 200;
  run(w, 8.5);
  assert.notEqual(c.carry, null);
  assert.ok(w.sneezing > 0, "спершу «а-а…»");
  const y = c.y;
  run(w, 1);
  assert.equal(c.carry, null);
  assert.ok(far(0, c.y, 0, y) > 60);
});

// ---------- Гра ----------

function start(names: string[], mode = "short") {
  const f = fakeContext<TsytPublic, TsytPrivate>(names);
  const game = new TsytGame({ ...f.ctx, mode });
  game.start();
  return { f, game };
}

test("вуха: мікрофон екрана є — слухаємо тишу, «СИР!», і ніч", () => {
  const { f, game } = start(["А", "Б"]);
  game.onHost({ t: "mic", ok: true });
  assert.equal(f.pub.phase, "intro");
  f.until("hush");
  f.until("shout");
  f.until("prep");
  f.until("night");
  assert.equal(f.pub.deaf, false);
  assert.equal(f.pub.quota, tsytQuota(2, 1));
  game.dispose();
});

test("вух нема: чекаємо, телефон вмикає мікрофон — і граємо; або без вуха", () => {
  const a = start(["А", "Б"]);
  a.game.onHost({ t: "mic", ok: false });
  a.f.until("ears");
  a.f.advance(5000);
  assert.equal(a.f.pub.phase, "ears");
  a.game.onAction("p1", { t: "mic", ok: true });
  a.f.until("hush");
  assert.deepEqual(a.f.pub.phones, ["p1"]);
  a.game.dispose();
  const b = start(["А", "Б"]);
  b.f.until("ears");
  b.game.onAction("p0", { t: "noears" });
  assert.equal(b.f.pub.phase, "prep");
  assert.equal(b.f.pub.deaf, true);
  b.game.dispose();
});

test("шум з екрана будить; під час слів велетня й застарілий рівень — ні", () => {
  const { f, game } = start(["А", "Б"]);
  game.onHost({ t: "mic", ok: true });
  f.until("night");
  const hold = (ms: number, data: object) => {
    for (let i = 0; i < ms; i += 100) {
      game.onHost({ t: "ear", ...data });
      f.advance(100);
    }
  };
  hold(3000, { v: 1.2, talk: true });
  assert.equal(f.pub.wakes, 0);
  hold(100, { v: 1.2 });
  f.advance(3000);
  assert.equal(f.pub.wakes, 0, "вухо замовкло — шум не висить вічно");
  hold(4000, { v: 1.2 });
  assert.ok(f.pub.wakes >= 1);
  game.onHost({ t: "ear", v: "сміття" });
  game.onHost(null);
  game.dispose();
});

test("телефон без увімкненого вуха шум не надсилає", () => {
  const { f, game } = start(["А", "Б"]);
  game.onHost({ t: "mic", ok: true });
  f.until("night");
  for (let i = 0; i < 40; i++) {
    game.onAction("p0", { t: "ear", v: 1.5 });
    f.advance(100);
  }
  assert.equal(f.pub.wakes, 0);
  game.dispose();
});

test("завдання пошепки: втримав — бали й швидкі лапи, загаласував — спочатку", () => {
  const { f, game } = start(["А", "Б"]);
  game.onHost({ t: "mic", ok: true });
  f.until("night");
  for (let i = 0; i < 400 && !f.pub.whisper; i++) f.advance(100);
  const who = f.pub.whisper!;
  assert.ok(who);
  assert.ok(f.priv[who].task!.text.length > 5);
  const before = f.scores[who] ?? 0;
  game.onAction(who, { t: "hold", on: true });
  f.advance(1500);
  assert.ok(f.priv[who].task!.done > 0.3);
  game.onHost({ t: "ear", v: 1 });
  f.advance(200);
  assert.equal(f.priv[who].task!.done, 0);
  assert.ok(f.priv[who].task!.loud);
  f.advance(4000);
  assert.equal(f.priv[who].task, null);
  assert.ok((f.scores[who] ?? 0) >= before + TSYT_POINTS.whisper);
  assert.ok(f.priv[who].turbo);
  game.dispose();
});

test("усі режими боти догравають до фіналу, сир приносять, є підсумки ночей", () => {
  for (const [mode, nights] of [["full", 3], ["short", 2], ["light", 3]] as const) {
    const { f, game } = start(["А", "Б", "В", "Г"], mode);
    for (const p of f.players) p.bot = true;
    f.until("final");
    assert.equal(f.pub.results.length, nights);
    assert.ok(f.pub.results.every((r) => r.cheese > 0));
    assert.ok(f.pub.awards.length > 0);
    game.dispose();
  }
});

test("велетень устав — ніч скінчено раніше, бонусу за тишу нема", () => {
  const { f, game } = start(["А", "Б"]);
  game.onHost({ t: "mic", ok: true });
  f.until("night");
  let t = 0;
  while (f.pub.phase === "night" && t < 60_000) {
    game.onHost({ t: "ear", v: 1.4 });
    f.advance(100);
    t += 100;
  }
  assert.equal(f.pub.phase, "morning");
  assert.ok(t < TSYT_TIMING.night / 2);
  assert.equal(f.pub.results[0].how, "up");
  assert.deepEqual(f.pub.results[0].gained, {});
  game.dispose();
});

test("тексти: короткі, без повторів, досить на багато вечорів", () => {
  const all = [...WHISPER, ...WHISPER_ADULT, ...SHOW, ...SHOW_ADULT, ...TALK, ...TALK_ADULT];
  assert.equal(new Set(all).size, all.length);
  for (const s of all) assert.ok(s.length <= 78, `${s.length}: ${s}`);
});
