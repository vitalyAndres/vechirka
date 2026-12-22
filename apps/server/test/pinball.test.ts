import { test } from "node:test";
import assert from "node:assert/strict";
import {
  GAMES,
  PB_ARENAS,
  PB_BOSS_ARENAS,
  PB_BRICKS,
  PB_ITEM_LIST,
  PB_NUDGE,
  PB_PLACE,
  PB_ROUNDS,
  PB_RULES,
  PINBALL,
  pbArena,
  pbBricks,
  pbButtons,
  pbCells,
  pbFace,
  pbLocal,
  pbTable,
  pbWhere,
  pbWorld,
  type PbArenaId,
  type PbFrame,
  type PbItem,
  type PbPrivate,
  type PbPublic,
  type PbRule,
} from "@vechirka/shared";
import { Field, type Ball, type FieldHit } from "../src/games/pinball/field.ts";
import { PB_TIMING, PinballGame } from "../src/games/pinball/PinballGame.ts";
import { fakeContext } from "./fakeContext.ts";

const COUNTS = [2, 3, 4, 5, 6, 7, 8];
const ARENAS = Object.keys(PB_ARENAS) as PbArenaId[];

function rng(seed: number) {
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
}

/** Порожній стіл: без бамперів, лише лузи */
function bare(n: number, seed = 5) {
  const f = new Field(n, "ring", rng(seed));
  f.arena.bumpers.length = 0;
  return f;
}

function run(f: Field, seconds: number) {
  const hits: FieldHit[] = [];
  for (let i = 0; i < seconds * 60; i++) hits.push(...f.step(1 / 60));
  return hits;
}

/** Кулька в координатах місця: x — уздовж краю, y — назовні */
function put(f: Field, seat: number, lx: number, ly: number, vx = 0, vy = 0, owner: number | null = null): Ball {
  const s = f.side(seat);
  const b = f.spawn(seat, { owner });
  [b.x, b.y] = pbWorld(s, lx, ly);
  b.vx = s.u[0] * vx + s.d[0] * vy;
  b.vy = s.u[1] * vx + s.d[1] * vy;
  return b;
}

function open(names = 3, rule: PbRule = "goals", mode = "mix", arena: PbArenaId = "ring") {
  process.env.PINBALL_RULE = rule;
  process.env.PINBALL_ARENA = arena;
  process.env.PINBALL_TWIST = "none";
  const t = fakeContext<PbPublic, PbPrivate>(Array.from({ length: names }, (_, i) => `Г${i}`));
  t.ctx.mode = mode;
  const g = new PinballGame(t.ctx);
  g.start();
  delete process.env.PINBALL_RULE;
  delete process.env.PINBALL_ARENA;
  delete process.env.PINBALL_TWIST;
  t.until("play");
  g.field!.balls = [];
  g.field!.arena.bumpers.length = 0;
  return { t, g, f: g.field! };
}

/** Кулька гравця by падає просто в лузу місця seat */
const score = (f: Field, seat: number, by: number | null) => put(f, seat, 0, -30, 0, 300, by);

test("стіл: лузи однакові, на екрані вміщаються, кожна грань котить кульку у свою лузу", () => {
  for (const n of COUNTS) {
    const t = pbTable(n);
    assert.equal(t.seats.length, n);
    for (const s of t.sides) {
      assert.ok(s.m[0] >= 0 && s.m[0] <= PINBALL.w && s.m[1] >= 0 && s.m[1] <= PINBALL.h);
      assert.ok(Math.abs(Math.hypot(...s.d) - 1) < 1e-9);
    }
    t.seats.forEach((k, seat) => {
      assert.equal(t.sides[k].seat, seat);
      assert.ok(t.sides[k].half > t.gap + 40, `${n} гравців: є місце для напрямних`);
      // Опущені фліпери лишають щілину, у яку кулька пролазить, але не вдвічі ширшу за потрібну
      const slot = 2 * (t.gap - t.flipLen * Math.cos(PINBALL.rest)) - 2 * PINBALL.flipperR;
      assert.ok(slot > PINBALL.ballR * 2 && slot < PINBALL.ballR * 5, `щілина ${slot}`);
      const f = bare(n);
      put(f, seat, 0, -t.sides[k].depth * 0.5);
      const goal = run(f, 4).find((h) => h.kind === "goal");
      assert.ok(goal && goal.kind === "goal" && goal.seat === seat, `${n}: місце ${seat}`);
    });
  }
});

test("кнопки на телефоні стоять так, як фліпери на ТВ", () => {
  for (const n of COUNTS) {
    const t = pbTable(n);
    const f = bare(n);
    t.seats.forEach((k, seat) => {
      const { axis, first } = pbButtons(t.sides[k]);
      const [l, r] = [1, -1].map((dir) => f.flippers.find((q) => q.seat === seat && q.dir === dir)!);
      const [a, b] = first === "l" ? [l, r] : [r, l];
      assert.ok(axis === "x" ? a.x < b.x : a.y < b.y, `${n} гравців, місце ${seat}: перша кнопка — ${axis === "x" ? "лівіша" : "вища"}`);
      assert.ok(pbWhere(t.sides[k]).length > 0);
    });
  }
  assert.equal(pbWhere(pbTable(2).sides[0]), "внизу");
});

test("фліпер відбиває кульку вгору пагорбом, і вона стає кольору гравця; просто прокотитись фліпером — не дотик", () => {
  for (const n of [2, 5, 8])
    for (const dir of [1, -1] as const) {
      const f = bare(n);
      const x = -dir * (f.table.gap - f.table.flipLen * 0.7);
      const b = put(f, 1, x, -PINBALL.inset - 60, 0, 250, 0);
      let hits = run(f, 0.12);
      assert.equal(b.owner, 0, "ще чужа");
      f.press(1, dir, true);
      hits = run(f, 0.2);
      assert.ok(hits.some((h) => h.kind === "touch" && h.seat === 1), `${n}/${dir}: удар`);
      assert.equal(b.owner, 1);
      const out = b.vx * f.side(1).d[0] + b.vy * f.side(1).d[1];
      assert.ok(out < -400, `летить від лузи: ${out.toFixed(0)}`);
    }
  // Без удару кулька суперника падає в лузу його голом
  const f = bare(4);
  put(f, 0, 30, -PINBALL.inset - 40, 0, 100, 2);
  const goal = run(f, 3).find((h) => h.kind === "goal");
  assert.ok(goal && goal.kind === "goal" && goal.seat === 0 && goal.ball.owner === 2);
});

test("арени: усе в межах столу, однакове для кожного, біля фліперів вільно; для боса вершина чиста", () => {
  for (const n of COUNTS)
    for (const id of ARENAS)
      for (const boss of PB_BOSS_ARENAS.includes(id) ? [false, true] : [false]) {
        const t = pbTable(n);
        const a = pbArena(n, id, boss ? "boss" : "goals");
        const all: [number, number, number][] = [...a.bumpers, ...a.pegs, ...a.portals.flatMap(([x1, y1, x2, y2]): [number, number, number][] => [[x1, y1, 28], [x2, y2, 28]])];
        assert.ok(all.length + a.movers.length > 0);
        for (const [x, y, r] of all) {
          const [k, q] = pbFace(t, x, y);
          assert.ok(q < 0.8, `${id}/${n}: ${x},${y} на ${q.toFixed(2)}`);
          assert.ok(-pbLocal(t.sides[k], x, y)[1] > PINBALL.inset + r + PINBALL.ballR * 2, `${id}/${n}: проїзд до фліперів`);
          if (boss) assert.ok(Math.hypot(x - t.c[0], y - t.c[1]) > PINBALL.bossR + r + 60, `${id}/${n}: місце для боса`);
        }
      }
});

test("кулька ніде не застрягає: без жодного удару кожна доходить до лузи", { timeout: 60_000 }, () => {
  for (const n of [2, 4, 6, 7, 8])
    for (const id of ARENAS) {
      const f = new Field(n, id, rng(n * 31 + 1));
      let goals = 0;
      for (let i = 0; i < 60 * 40; i++) {
        while (f.balls.length < 4) f.spawn(goals % n);
        goals += f.step(1 / 60).filter((h) => h.kind === "goal").length;
        for (const b of f.balls) assert.ok(Number.isFinite(b.x) && pbFace(f.table, b.x, b.y)[1] < 1.2, `${id}/${n}: кулька за столом`);
      }
      assert.ok(goals >= 6, `${id}/${n}: за 40 с голів ${goals}`);
    }
});

test("щит і зачинена луза відбивають, велика кулька пролазить між фліперами", () => {
  const f = bare(4);
  f.shut[2] = true;
  put(f, 2, 0, -200, 0, 200);
  assert.ok(!run(f, 1).some((h) => h.kind === "goal"), "крізь щит не пройшла");
  const g = bare(8);
  g.scale = 1.65;
  put(g, 0, 0, -200, 0, 100);
  assert.ok(run(g, 4).some((h) => h.kind === "goal"));
});

test("мури: чужа кулька ламає, своя й нічия пролітають", () => {
  for (const [owner, broken] of [[1, 1], [0, 0], [null, 0]] as const) {
    const f = bare(4);
    f.raiseBricks();
    assert.equal(f.bricks.length, 4 * PB_BRICKS);
    const s = f.side(0);
    const [x1, y1, x2, y2] = pbBricks(4)[2];
    const [lx, ly] = pbLocal(s, (x1 + x2) / 2, (y1 + y2) / 2);
    put(f, 0, lx, ly - 60, 0, 300, owner);
    const hits = run(f, 0.3).filter((h) => h.kind === "brick");
    assert.equal(hits.length, broken, `власник ${owner}`);
    assert.equal(f.bricksLeft(0), PB_BRICKS - broken);
  }
});

test("нора перекидає кульку на інший бік, вир ковтає й випльовує", () => {
  const f = new Field(4, "tunnels", rng(3));
  const [x1, y1, x2, y2] = f.arena.portals[0];
  const b = f.spawn(0);
  Object.assign(b, { x: x1, y: y1 - 5, vx: 0, vy: 0, cool: 0 });
  run(f, 0.05);
  assert.ok(Math.hypot(b.x - x2, b.y - y2) < 80);
  const v = new Field(4, "vortex", rng(3));
  const c = v.spawn(0);
  Object.assign(c, { x: v.arena.hole![0] + 60, y: v.arena.hole![1], vx: 0, vy: 0, cool: 0 });
  run(v, 0.8);
  assert.ok(c.held !== null, "вир тримає кульку");
  run(v, 1);
  assert.equal(c.held, null);
});

test("голи: +2 тому, хто забив, −1 тому, хто пропустив; автогол лише знімає", () => {
  const { t, g, f } = open(4);
  const [a, b, c] = g.seats;
  score(f, 1, 0);
  t.advance(600);
  assert.equal(t.pub.scores[a], 2);
  assert.equal(t.pub.scores[b], -1);
  score(f, 2, 2);
  t.advance(600);
  assert.equal(t.pub.scores[c], -1);
  assert.equal(t.priv[b].missed, 1);
  assert.equal(t.priv[a].scored, 1);
  assert.ok(t.pub.notes.some((n) => n.kind === "goal" && n.who === a && n.whom === b));
  assert.ok(t.pub.notes.some((n) => n.kind === "own" && n.who === c));
  g.dispose();
});

test("монети: кулька збирає для власника, гол краде дві", () => {
  const { t, g, f } = open(3, "coins");
  const [a, b] = g.seats;
  f.coins = [];
  const ball = put(f, 0, 0, -250, 0, 0, 0);
  f.coins = [{ x: Math.round(ball.x), y: Math.round(ball.y), v: 3 }];
  t.advance(200);
  assert.equal(t.pub.scores[a], 3);
  f.balls = [];
  f.coins = [];
  score(f, 0, 1);
  t.advance(400);
  assert.equal(t.pub.scores[a], 1);
  assert.equal(t.pub.scores[b], 2);
  g.dispose();
});

test("фарба: слід кульки й ляпка за гол, рахунок — у відсотках столу", () => {
  const { t, g, f } = open(4, "paint");
  const [a, b, c] = g.seats;
  put(f, 1, 0, -260, 0, 0, 0);
  t.advance(1500);
  const trail = t.pub.scores[a];
  assert.ok(trail > 0.5, `слід ${trail}%`);
  f.balls = [];
  score(f, 1, 2);
  t.advance(400);
  assert.ok(t.pub.scores[c] > 3, `ляпка ${t.pub.scores[c]}%`);
  assert.equal(t.pub.scores[b], 0);
  const p = (t.frames as PbFrame[]).filter((x) => x.p).at(-1)?.p;
  assert.equal(p?.length, pbCells(4).length);
  g.dispose();
});

test("бомба: вибух у лузі чи на чужій частині столу — мінус два господарю і плюс два тому, хто підкинув", () => {
  const { t, g, f } = open(4, "bomb");
  const [a, b] = g.seats;
  const bomb = f.spawn(1, { fuse: 0.2, owner: 0 });
  [bomb.x, bomb.y] = pbWorld(f.side(1), 0, -200);
  t.advance(500);
  assert.equal(t.pub.scores[a], 2);
  assert.equal(t.pub.scores[b], -2);
  assert.ok(t.pub.notes.some((n) => n.kind === "boom" && n.whom === b));
  g.dispose();
});

test("облога: цеглина +1, гол +2, уцілілий мур додається в кінці", () => {
  const { t, g, f } = open(4, "siege");
  const [a] = g.seats;
  score(f, 1, 0);
  t.advance(400);
  assert.equal(t.pub.scores[a], 2);
  f.balls = [];
  (g as unknown as { pending: unknown[] }).pending = [];
  f.up.fill(false, PB_BRICKS, PB_BRICKS * 2);
  const [, b] = g.seats;
  const before = t.pub.scores[b];
  (g as unknown as { endRound(): void }).endRound();
  const row = (id: string) => t.pub.result!.rows.find((r) => r.id === id)!;
  assert.equal(row(b).score, before, "мур зруйновано — нічого не додалось");
  assert.equal(row(a).score, 2 + PB_BRICKS);
  assert.equal(row(a).place, 1);
  assert.equal(t.scores[a], PB_PLACE[0]);
  g.dispose();
});

test("бос: б'є лише кулька з власником, останній удар +5 і кінець раунду", () => {
  const { t, g, f } = open(3, "boss");
  const [a] = g.seats;
  f.boss!.hp = 1;
  const b = f.spawn(0, { owner: 0 });
  Object.assign(b, { x: f.boss!.x + PINBALL.bossR + 20, y: f.boss!.y, vx: -400, vy: 0, cool: 0 });
  t.advance(200);
  assert.equal(t.pub.phase, "roundEnd");
  assert.equal(t.pub.result!.won, true);
  assert.equal(t.pub.result!.rows.find((r) => r.id === a)!.score, 6);
  g.dispose();
});

test("«Разом»: пропущена кулька забирає спільне серце (свіжа — ні), без сердець гра закінчується", () => {
  const { t, g, f } = open(2, "boss", "coop");
  const max = t.pub.hearts!.max;
  score(f, 0, null);
  t.advance(300);
  assert.equal(t.pub.hearts!.left, max, "щойно викинута кулька — без втрат");
  f.balls = [];
  score(f, 0, 1);
  t.advance(300);
  assert.equal(t.pub.hearts!.left, max - 1);
  (g as unknown as { hearts: { left: number } }).hearts.left = 1;
  f.balls = [];
  score(f, 1, 1);
  t.advance(300);
  assert.equal(t.pub.phase, "roundEnd");
  t.until("final");
  g.dispose();
});

test("фішки: кожна спрацьовує й витрачається", () => {
  for (const kind of PB_ITEM_LIST) {
    const { t, g, f } = open(3);
    const [a, b, c] = g.seats;
    const inner = g as unknown as { items: Map<string, PbItem | null>; add(id: string, n: number): void };
    inner.items.set(a, kind);
    inner.add(b, 3);
    const ball = put(f, 0, 0, -220, 0, 0, 1);
    g.onAction(a, { t: "use" });
    t.advance(60);
    assert.equal(inner.items.get(a), null, kind);
    if (kind === "shield") assert.ok(f.shut[0]);
    if (kind === "big") assert.ok(f.flipLen(0) > f.flipLen(1));
    if (kind === "fire") assert.ok(f.fire[0]);
    if (kind === "freeze") assert.ok(f.stuck[1] && !f.stuck[2], "лід дістається лідерові");
    if (kind === "sniper") assert.equal(f.sniper[0], 1, "ціль — лідер");
    if (kind === "triple") assert.equal(f.balls.filter((x) => x.owner === 0).length, 3);
    if (kind === "blast") assert.ok(ball.vx * f.side(0).d[0] + ball.vy * f.side(0).d[1] < -500);
    if (kind === "swap") {
      g.onAction(c, { t: "flip", side: "l", on: true });
      assert.ok(f.flippers.find((q) => q.seat === 2 && q.dir === -1)!.on, "ліва кнопка рухає правий фліпер");
      g.onAction(c, { t: "flip", side: "l", on: false });
      assert.ok(f.flippers.every((q) => !q.on));
    }
    g.dispose();
  }
});

test("снайпер: кулька з-під фліпера летить у лузу лідера крізь перешкоди", () => {
  const f = new Field(4, "pegs", rng(9));
  f.sniper[0] = 2;
  put(f, 0, -(f.table.gap - f.table.flipLen * 0.6), -PINBALL.inset - 45, 0, 150);
  run(f, 0.12);
  f.press(0, 1, true);
  const goal = run(f, 1.6).find((h) => h.kind === "goal");
  assert.ok(goal && goal.kind === "goal" && goal.seat === 2 && goal.ball.owner === 0);
});

test("штовхнути стіл: кулька відлітає від лузи; удруге до перезарядки — TILT", () => {
  const { t, g, f } = open(3);
  const [a] = g.seats;
  const b = put(f, 0, 0, -80, 0, 50);
  g.onAction(a, { t: "nudge" });
  assert.ok(b.vx * f.side(0).d[0] + b.vy * f.side(0).d[1] < -400);
  g.onAction(a, { t: "nudge" });
  t.advance(50);
  assert.ok(f.stuck[0]);
  assert.ok(t.priv[a].tiltUntil > t.ctx.now());
  t.advance(PB_NUDGE.tilt + 100);
  assert.ok(!f.stuck[0]);
  g.dispose();
});

test("телефон не на зв'язку: луза зачинена; повернувся — відчиняється", () => {
  const { t, g, f } = open(3);
  const [a] = g.seats;
  const p = t.players.find((q) => q.id === a)!;
  p.connected = false;
  g.onConnectionChange(a);
  t.advance(50);
  assert.ok(f.shut[0]);
  assert.equal(t.pub.closed[0], true);
  p.connected = true;
  g.onConnectionChange(a);
  t.advance(50);
  assert.ok(!f.shut[0]);
  g.dispose();
});

test("альбатрос тримає кульку й відпускає", () => {
  const { t, g, f } = open(3);
  put(f, 0, 0, -250);
  const plan = g.albatross();
  assert.ok(plan && plan.kind === "grab" && plan.at![0] > 0 && plan.at![0] < 1);
  const b = f.balls[0];
  const at = [b.x, b.y];
  t.advance(1500);
  assert.deepEqual([b.x, b.y], at);
  t.advance(1500);
  assert.ok(!f.balls.includes(b) || b.x !== at[0]);
  g.dispose();
});

test("режими з лобі: кількість раундів, правила й бали; боти дограють до фіналу", () => {
  const info = GAMES.find((x) => x.id === "pinball")!;
  assert.equal(info.maxPlayers, 8);
  for (const { id } of info.modes!) {
    const mode = id as keyof typeof PB_ROUNDS;
    const n = mode === "mix" ? 8 : 3;
    const t = fakeContext<PbPublic, PbPrivate>(Array.from({ length: n }, (_, i) => `Бот${i}`));
    t.players.forEach((p) => (p.bot = true));
    t.ctx.mode = mode;
    const g = new PinballGame(t.ctx);
    g.start();
    const rules: string[] = [];
    for (let i = 0; i < 3000 && t.pub.phase !== "final"; i++) {
      t.advance(250);
      if (t.pub.phase === "roundEnd" && rules.length < t.pub.round!.number) {
        rules.push(t.pub.round!.rule);
        const rows = t.pub.result!.rows;
        assert.equal(rows.length, n);
        if (mode !== "coop") assert.equal(rows[0].points, PB_PLACE[0] * (t.pub.round!.final ? 2 : 1));
      }
    }
    assert.equal(t.pub.phase, "final", mode);
    if (mode !== "coop") assert.equal(rules.length, PB_ROUNDS[mode]);
    if (mode === "mix") assert.equal(new Set(rules).size, PB_ROUNDS.mix, "правила не повторюються");
    if (mode === "battle") assert.ok(rules.every((r) => ["goals", "bomb", "siege"].includes(r)));
    if (mode === "coop") assert.equal(new Set(Object.values(t.scores)).size, 1, "рахунок спільний");
    assert.ok(t.pub.awards.length > 0);
    g.dispose();
  }
  assert.equal(Object.keys(PB_RULES).length, 6);
  assert.ok(PB_TIMING.play > 30_000);
});
