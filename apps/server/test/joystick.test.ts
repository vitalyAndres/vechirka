/** Нові рішення stage-64 для ігор, де телефон — пульт: бонуси, залпи, прийоми, дрони, маневри, місії, скотч */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  BOARD,
  CHAPAEV_POINTS,
  GOLF,
  GOLF_COURSES,
  GOLF_TRICK_LIST,
  HOCKEY_BET_POINTS,
  HOCKEY_BONUS_POINTS,
  HOCKEY_EVENT,
  JUNK,
  PB_COOP_BALLS,
  PB_POINTS,
  RINK,
  SEA_DIRS,
  SEA_MOVES,
  SEA_POINTS,
  TANKS,
  TANKS_BLAST,
  TANKS_MODE_LIST,
  jkLevel,
  jkPrepare,
  type ChapaevPublic,
  type GolfPublic,
  type HockeyPrivate,
  type HockeyPublic,
  type JkItem,
  type JkPrivate,
  type JkPublic,
  type PbPrivate,
  type PbPublic,
  type SeaPrivate,
  type SeaPublic,
  type TanksPrivate,
  type TanksPublic,
} from "@vechirka/shared";
import { ChapaevGame, CHAPAEV_TIMING } from "../src/games/chapaev/ChapaevGame.ts";
import { simulateShot } from "../src/games/chapaev/physics.ts";
import { GolfGame } from "../src/games/golf/GolfGame.ts";
import { simulateStroke } from "../src/games/golf/physics.ts";
import { HockeyGame } from "../src/games/hockey/HockeyGame.ts";
import { Rink } from "../src/games/hockey/physics.ts";
import { JunkGame } from "../src/games/junk/JunkGame.ts";
import { JunkSim } from "../src/games/junk/sim.ts";
import { PinballGame } from "../src/games/pinball/PinballGame.ts";
import { SeaGame } from "../src/games/sea/SeaGame.ts";
import { Arena } from "../src/games/tanks/arena.ts";
import { TanksGame, TANKS_TIMING } from "../src/games/tanks/TanksGame.ts";
import { fakeContext } from "./fakeContext.ts";

/** Крутимо час, доки не настане одна з фаз */
function untilAny<P extends { phase: string }>(f: { pub: P; advance(ms: number): void }, ...phases: P["phase"][]) {
  for (let i = 0; i < 2000 && !phases.includes(f.pub.phase); i++) f.advance(250);
  assert.ok(phases.includes(f.pub.phase), `не настала жодна з фаз ${phases.join()}, зараз ${f.pub.phase}`);
}

// ---------- Хокей ----------

test("хокей: бонус дістається тому, хто останнім торкався шайби", () => {
  const r = new Rink();
  r.item = { kind: "wall", x: 800, y: RINK.h / 2 };
  Object.assign(r.puck, { x: 700, y: RINK.h / 2, vx: 900, vy: 0 });
  r.lastTouch = "left";
  for (let i = 0; i < 20 && !r.taken; i++) r.step(1 / 60, i * 16, true);
  assert.deepEqual(r.taken, { kind: "wall", side: "left" });
  assert.equal(r.item, null);
  assert.ok(r.readEvents() & HOCKEY_EVENT.bonus);
});

test("хокей: «Мур» не пускає шайбу у ворота, «Велетень» ширший, «Мороз» гальмує", () => {
  const shoot = (wall: boolean) => {
    const r = new Rink();
    r.fx.right.wall = wall;
    // Бити — подалі від траєкторії
    Object.assign(r.paddles.left, { x: 200, y: 100 });
    Object.assign(r.paddles.right, { x: RINK.w - 300, y: 80 });
    Object.assign(r.puck, { x: RINK.w - 400, y: RINK.h / 2, vx: 1500, vy: 0 });
    let goal = null;
    for (let i = 0; i < 60 && !goal; i++) goal = r.step(1 / 60, i * 16, true);
    return goal;
  };
  assert.ok(shoot(false), "без муру — гол");
  assert.equal(shoot(true), null, "мур тримає");
  const r = new Rink();
  assert.ok((r.fx.left.big = true) && r.radius("left") > r.radius("right"));
});

test("хокей: ставка черги на матч і бали за бонус", () => {
  const f = fakeContext<HockeyPublic, HockeyPrivate>(["Оля", "Петро", "Марта"]);
  const game = new HockeyGame(f.ctx);
  game.start();
  assert.equal(game.wager(), null, "ще немає матчу");
  f.until("matchIntro");
  const w = game.wager()!;
  assert.ok(w.open);
  assert.equal(w.points, HOCKEY_BET_POINTS);
  assert.deepEqual(w.options.map((o) => o.id), [f.pub.match!.left, f.pub.match!.right]);
  assert.equal(w.bettors.length, 1);
  f.until("play");
  assert.equal(game.wager()!.open, false, "під час гри ставки закрито");
  const rink = (game as unknown as { rink: Rink }).rink;
  rink.taken = { kind: "ice", side: "left" };
  f.advance(40);
  assert.equal(f.scores[f.pub.match!.left], HOCKEY_BONUS_POINTS);
  assert.equal(f.pub.bonus?.kind, "ice");
  assert.ok(rink.fx.right.ice && !rink.fx.left.ice, "мороз діє на суперника");
  assert.deepEqual(f.priv[f.pub.match!.right].effects, ["ice"]);
  game.dispose();
});

// ---------- Чапаєв ----------

test("чапаєв: у залпі збита шашка зараховується тому, чия її штовхнула", () => {
  const S = BOARD.size;
  const discs = [
    { x: S * 0.5, y: S * 0.3, alive: true },
    { x: S * 0.5, y: S * 0.7, alive: true },
    { x: S * 0.9, y: S * 0.3, alive: true },
    { x: S * 0.9, y: S * 0.7, alive: true },
  ];
  const res = simulateShot(discs, 0, BOARD.maxSpeed, 0, { also: [{ disc: 1, vx: BOARD.maxSpeed, vy: 0 }] });
  assert.ok(res.fell.includes(2) && res.fell.includes(3));
  assert.equal(res.mover[2], 0);
  assert.equal(res.mover[3], 1);
});

test("чапаєв: після двох кіл — «Залп», усі б'ють одночасно, далі звичайні ходи", () => {
  const f = fakeContext<ChapaevPublic, never>(["Оля", "Петро", "Марта"]);
  const game = new ChapaevGame(f.ctx);
  game.start();
  const phase = () => f.pub.phase as string;
  for (let guard = 0; guard < 12; guard++) {
    untilAny(f, "aim", "volley");
    if (phase() === "volley") break;
    // Ледь торкаємо шашку, щоб усі лишились на дошці
    const d = f.pub.discs.find((x) => x.alive && x.owner === f.pub.turn)!;
    const c = BOARD.size / 2;
    game.onAction(f.pub.turn!, { t: "shoot", disc: d.id, dx: c - d.x, dy: c - d.y, power: 0.12 });
    f.until("result");
    f.advance(CHAPAEV_TIMING.result + 50);
  }
  assert.equal(phase(), "volley");
  assert.equal(game.wager(), null, "у залпі ставок немає");
  const ids = f.pub.seats.filter((s) => s.discs).map((s) => s.id);
  for (const id of ids) {
    const d = f.pub.discs.find((x) => x.alive && x.owner === id)!;
    const c = BOARD.size / 2;
    game.onAction(id, { t: "shoot", disc: d.id, dx: c - d.x, dy: c - d.y, power: 1 });
    game.onAction(id, { t: "shoot", disc: d.id, dx: 1, dy: 0, power: 0.1 });
  }
  assert.equal(f.pub.aim, null, "прицілів інших не видно");
  untilAny(f, "result", "roundEnd");
  if (phase() === "result") {
    assert.equal(f.pub.last!.volley!.length, ids.length);
    for (const r of f.pub.last!.volley!) assert.equal(r.points, r.knocked * CHAPAEV_POINTS.knock);
    untilAny(f, "aim", "twist", "roundEnd");
  }
  assert.notEqual(phase(), "volley");
  game.dispose();
});

test("чапаєв: ставка на кожен удар — мимо, одна чи дві й більше", () => {
  const f = fakeContext<ChapaevPublic, never>(["Оля", "Петро", "Марта"]);
  const game = new ChapaevGame(f.ctx);
  game.start();
  f.until("aim");
  const w = game.wager()!;
  assert.ok(w.open && !w.bettors.includes(f.pub.turn!));
  const d = f.pub.discs.find((x) => x.owner === f.pub.turn)!;
  game.onAction(f.pub.turn!, { t: "shoot", disc: d.id, dx: 1, dy: 0, power: 0.12 });
  const rolling = game.wager()!;
  assert.equal(rolling.key, w.key);
  assert.equal(rolling.open, false);
  f.until("result");
  assert.deepEqual(game.wager()!.result, [String(Math.min(2, f.pub.last!.knocked))]);
  game.dispose();
});

// ---------- Гольф ----------

test("гольф: «Привид» пролітає крізь стінки, «Чавун» важчий за чужий м'яч", () => {
  const c = GOLF_COURSES.find((x) => (x.walls ?? []).some(([x1, , x2]) => x1 === x2))!;
  const [wx, y1, , y2] = c.walls!.find(([x1, , x2]) => x1 === x2)!;
  const ball = { x: wx - 60, y: (y1 + y2) / 2, vx: 500, vy: 0, active: true };
  const plain = simulateStroke({ ...c, water: [], sand: [], slopes: [], spinners: [], bumpers: [], portals: [] }, [ball]);
  const ghost = simulateStroke({ ...c, water: [], sand: [], slopes: [], spinners: [], bumpers: [], portals: [] }, [{ ...ball, trick: "ghost" }]);
  assert.ok(Math.max(...plain.frames.map((r) => r[0])) < wx, "звичайний відскакує");
  assert.ok(Math.max(...ghost.frames.map((r) => r[0])) > wx, "привид проходить");

  const open = { ...c, shape: [[0, 0], [1600, 0], [1600, 1000], [0, 1000]] as [number, number][], walls: [], water: [], sand: [], slopes: [], spinners: [], bumpers: [], portals: [], hole: [1500, 900] as [number, number] };
  const pair = (trick?: "heavy") => simulateStroke(open, [{ x: 300, y: 500, vx: 600, vy: 0, active: true, trick }, { x: 400, y: 500, vx: 0, vy: 0, active: true }]);
  assert.ok(pair("heavy").pos[0].x > pair().pos[0].x + 50, "чавунний котиться далі після зіткнення");
  assert.ok(pair("heavy").pos[1].x > pair().pos[1].x, "а чужий відлітає сильніше");
});

test("гольф: прийом — один раз на гру, видно його лише в польоті", () => {
  const f = fakeContext<GolfPublic, never>(["Оля", "Петро"]);
  const game = new GolfGame(f.ctx);
  game.start();
  f.until("aim");
  const [a, b] = f.pub.balls.map((x) => x.id);
  assert.deepEqual(f.pub.tricksLeft[a], GOLF_TRICK_LIST);
  game.onAction(a, { t: "shoot", dx: 1, dy: 0, power: 0.1, trick: "turbo" });
  assert.deepEqual(f.pub.tricks, {}, "до польоту прийом таємний");
  assert.ok(!f.pub.tricksLeft[a].includes("turbo"));
  game.onAction(b, { t: "shoot", dx: 1, dy: 0, power: 0.1 });
  f.until("rolling");
  assert.deepEqual(f.pub.tricks, { [a]: "turbo" });
  untilAny(f, "aim", "holeEnd");
  if (f.pub.phase === "aim" && !f.pub.balls.find((x) => x.id === a)!.done) {
    game.onAction(a, { t: "shoot", dx: 1, dy: 0, power: 0.1, trick: "turbo" });
    game.onAction(b, { t: "shoot", dx: 1, dy: 0, power: 0.1 });
    f.until("rolling");
    assert.deepEqual(f.pub.tricks, {}, "вдруге не діє");
  }
  assert.ok(GOLF.maxStrokes > 1);
  game.dispose();
});

// ---------- Танчики ----------

const room = () => {
  const T = TANKS.wall;
  const a = new Arena([[-T, -T, 600 + T * 2, T], [-T, 400, 600 + T * 2, T], [-T, 0, T, 400], [600, 0, T, 400]], 600, 400);
  a.addTank("me", 0, 100, 200, 0);
  a.addTank("foe", 1, 400, 200, 0);
  return a;
};

test("танчики: міна чекає, поки зведеться, і підриває того, хто наїхав", () => {
  const a = room();
  a.tanks.get("me")!.power = "mine";
  assert.ok(a.fire("me"));
  assert.equal(a.mines.length, 1);
  assert.equal(a.step(0.1).length, 0, "ще не зведена — встигаєш від'їхати");
  Object.assign(a.tanks.get("me")!, { x: 250 });
  for (let t = 0; t < TANKS_BLAST.mineArm; t += 0.1) assert.equal(a.step(0.1).length, 0);
  Object.assign(a.tanks.get("foe")!, { x: 100 });
  const [hit] = a.step(0.05);
  assert.deepEqual([hit.how, hit.victim, hit.bullet.owner], ["mine", "foe", "me"]);
  assert.equal(a.mines.length, 0);
});

test("танчики: ракета повертає до суперника, крихка стінка падає від снаряда", () => {
  const a = room();
  Object.assign(a.tanks.get("foe")!, { x: 350, y: 330 });
  a.tanks.get("me")!.power = "rocket";
  a.fire("me");
  let hits: ReturnType<Arena["step"]> = [];
  for (let i = 0; i < 300 && !hits.length; i++) hits = a.step(1 / 60);
  assert.equal(hits[0]?.how, "rocket");
  assert.equal(hits[0]?.victim, "foe");

  const b = room();
  b.mode = "fragile";
  b.walls.push([250, 150, 8, 100]);
  b.fire("me");
  for (let i = 0; i < 120 && !b.cracked; i++) b.step(1 / 60);
  assert.equal(b.walls.length, 4, "внутрішню стінку проламано, рамка ціла");
  assert.equal(b.bullets.length, 0, "снаряд зникає разом зі стінкою");
});

test("танчики: підбитий гравець скидає одну бомбу з дрона й отримує за влучання бали", () => {
  const f = fakeContext<TanksPublic, TanksPrivate>(["Оля", "Петро", "Марта", "Ярема"]);
  const game = new TanksGame(f.ctx);
  game.start();
  f.until("round");
  f.advance(TANKS_TIMING.ready + 100);
  assert.equal(f.pub.live, true);
  assert.equal(f.pub.mode, null, "перший раунд — без сюрпризів");
  const [a, b] = Object.keys(f.pub.colors);
  const arena = game.arena!;
  const ta = arena.tanks.get(a)!;
  ta.alive = false;
  (game as unknown as { onHit(o: string, v: string, n: number, s: boolean): void }).onHit("", a, 0, false);
  f.advance(100);
  assert.equal(f.priv[a].drone, true);
  game.onAction(a, { t: "fire" });
  assert.equal(arena.bombs.length, 0, "дрон ще злітає");
  f.advance(TANKS_BLAST.droneDelay * 1000 + 100);
  const tb = arena.tanks.get(b)!;
  Object.assign(ta.drone!, { x: tb.x, y: tb.y });
  game.onAction(a, { t: "fire" });
  assert.equal(arena.bombs.length, 1);
  f.advance(TANKS_BLAST.bombFuse * 1000 + 100);
  assert.equal(tb.alive, false);
  assert.ok(f.scores[a] >= 100);
  assert.ok(f.pub.kills.some((k) => k.how === "bomb" && k.killer === a && k.victim === b));
  assert.equal(f.priv[a].drone, false, "бомба одна на раунд");
  f.until("roundEnd");
  f.until("round");
  assert.ok(TANKS_MODE_LIST.includes(f.pub.mode!), "далі раунди мають умови");
  game.dispose();
});

// ---------- Морський бій ----------

test("морський бій: маневр виводить корабель з-під вогню, двічі за гру; серія влучань дає бонус", () => {
  const f = fakeContext<SeaPublic, SeaPrivate>(["Оля", "Петро"]);
  const game = new SeaGame(f.ctx, 12, []);
  game.start();
  f.until("aim");
  const [a, b] = Object.keys(f.pub.colors);
  const n = f.pub.size;
  game.objects.clear();
  game.shields.clear();
  // Розставляємо вручну: у Петра довгий корабель, у Олі — один посеред моря
  game.fleets.set(b, [{ cells: [0, 1, 2], hits: [] }, { cells: [n * 9], hits: [] }]);
  game.fleets.set(a, [{ cells: [n * 5 + 5], hits: [] }]);
  game.onAction(a, { type: "move", cell: n * 5 + 5, dir: 1 });
  assert.ok(f.pub.done.includes(a), "маневр — теж хід");
  game.onAction(b, { type: "aim", cell: n * 5 + 5 });
  f.until("resolve");
  assert.deepEqual(game.fleets.get(a)![0].cells, [n * 5 + 7]);
  assert.equal(SEA_DIRS[1].dc, 1);
  assert.equal(f.priv[a].moves, SEA_MOVES - 1);
  assert.equal(f.priv[a].moved?.steps, 2);
  assert.ok(f.pub.shots.find((s) => s.by === a)!.move);
  assert.deepEqual(f.pub.shots.find((s) => s.by === b)!.results, ["miss"]);
  // Скільки пройшов корабель — знає лише власник
  assert.ok(!JSON.stringify(f.pub.shots.find((s) => s.by === a)).includes(String(n * 5 + 7)));

  for (const [cell, streak] of [[0, undefined], [1, 2]] as const) {
    f.until("aim");
    game.onAction(a, { type: "aim", cell });
    game.onAction(b, { type: "aim", cell: n * 7 + cell });
    f.until("resolve");
    const s = f.pub.shots.find((x) => x.by === a)!;
    assert.equal(s.streak, streak);
    assert.equal(s.points, SEA_POINTS.hit + (streak ? SEA_POINTS.streak : 0));
  }
  game.dispose();
});

// ---------- Пінбол ----------

test("пінбол: виконана місія дає бали й повертає втрачену кульку", () => {
  const f = fakeContext<PbPublic, PbPrivate>(["Оля", "Петро"]);
  const game = new PinballGame(f.ctx);
  game.start();
  for (const id of ["p0", "p1", ...Object.keys(f.priv)]) game.onAction(id, { t: "vote", mode: "coop" });
  f.until("play");
  const g = game as unknown as {
    balls: number;
    mission: PbPublic["mission"];
    nextMission: number;
    driveMissions(now: number): void;
    advance(kind: string, toucher: number | null): void;
    frenzy: boolean;
    team: number;
  };
  f.advance(3500);
  g.nextMission = 0;
  if (!g.mission) g.driveMissions(f.ctx.now());
  assert.ok(g.mission, "місію оголошено");
  g.balls = PB_COOP_BALLS - 1;
  const { kind, goal } = g.mission!;
  const before = g.team;
  for (let i = 0; i < goal; i++) g.advance(kind, 0);
  assert.equal(g.mission, null);
  assert.equal(g.balls, PB_COOP_BALLS);
  assert.ok(g.team >= before + PB_POINTS.mission);
  game.dispose();
});

// ---------- Мотлох ----------

test("мотлох: кулька тримається лише за кінець балки й тягне її вгору", () => {
  const level = jkLevel("gap")!;
  const beam: JkItem = { id: 1, owner: "a", kind: "beam", a: [14, 8], b: [19, 8] };
  const nope = jkPrepare(level, [beam], { kind: "balloon", a: [16.5, 12] });
  assert.ok("error" in nope);
  const ok = jkPrepare(level, [beam], { kind: "balloon", a: [19.2, 8.3] });
  assert.ok("item" in ok);
  assert.deepEqual(ok.item.a, [19, 8]);
  const tip = (items: JkItem[]) => {
    const sim = new JunkSim(level, items, () => 0.5);
    for (let i = 0; i < 60; i++) sim.step(1 / 60);
    return sim.parts[0].body!.getPosition().y;
  };
  assert.ok(tip([beam, { ...ok.item, id: 2, owner: "a" }]) > tip([beam]), "з кулькою балка менше провисає");
});

test("мотлох: «Скотч» — один на перевірку, обмотує найслабший вузол", () => {
  const f = fakeContext<JkPublic, JkPrivate>(["Оля", "Петро"]);
  const game = new JunkGame(f.ctx);
  game.levels = [jkLevel("gap")!];
  game.start();
  f.until("build");
  const [a, b] = f.pub.order;
  game.onAction(a, { t: "tape" });
  assert.equal(f.priv[a].tape, false, "під час будівництва скотч не потрібен");
  game.onAction(a, { t: "place", kind: "beam", a: [14, 8], b: [18, 8] });
  game.onAction(a, { t: "ready", on: true });
  game.onAction(b, { t: "ready", on: true });
  f.until("sim");
  assert.equal(f.priv[a].tape, true);
  f.advance(300);
  game.onAction(a, { t: "tape" });
  assert.equal(f.priv[a].tape, false);
  assert.equal(game.sim!.bonds.filter((x) => x.taped).length, 1);
  game.onAction(a, { t: "tape" });
  assert.equal(game.sim!.bonds.filter((x) => x.taped).length, 1);
  assert.equal(f.pub.hands[b].tape, true);
  assert.ok(JUNK.tape > 1);
  game.dispose();
});
