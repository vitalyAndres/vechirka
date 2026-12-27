import { test } from "node:test";
import assert from "node:assert/strict";
import {
  BOARD,
  CHAPAEV_ARENAS,
  CHAPAEV_COMEBACK_GAP,
  CHAPAEV_FX,
  CHAPAEV_MAX_RING,
  CHAPAEV_POINTS,
  CHAPAEV_ROW_GAP,
  boardBounds,
  chapaevCannon,
  chapaevRowDist,
  discRadius,
  getChapaevArena,
  type ChapaevDisc,
  type ChapaevPickup,
  type ChapaevPublic,
  type ChapaevSeat,
  type ChapaevTrack,
} from "@vechirka/shared";
import { simulateVolley, type Body } from "../src/games/chapaev/physics.ts";
import { chapaevBotShot } from "../src/games/chapaev/bot.ts";
import { ChapaevGame, CHAPAEV_TIMING, chapaevPlan, pickArenas } from "../src/games/chapaev/ChapaevGame.ts";
import { fakeContext } from "./fakeContext.ts";

const V = BOARD.maxSpeed;
const disc = (x: number, y: number, more: Partial<Body> = {}): Body => ({ x, y, r: BOARD.discR, m: 1, alive: true, ...more });
const up = (power: number, body = 0) => [{ body, vx: 0, vy: -V * power }];
const seeded = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

// ---------- Фізика ----------

test("фізика: удар в лоб передає швидкість, збита шашка падає, той, хто бив, лишається", () => {
  const res = simulateVolley([disc(500, 900), disc(500, 300)], up(0.85));
  assert.deepEqual(res.fell, [1]);
  assert.ok(res.bodies[0].y > 0 && res.bodies[0].y < 400);
  assert.ok(res.hits.length >= 1 && res.hits[0].length === 4);
  assert.ok(res.out[1] > 0 && res.out[0] === -1);
  assert.equal(res.mover[1], 0);
});

test("фізика: шашки не перетинаються, а вже збиті не беруть участі", () => {
  const rnd = seeded(3);
  for (let n = 0; n < 30; n++) {
    const start = Array.from({ length: 10 }, (_, i) => disc(120 + (i % 5) * 180, 200 + Math.floor(i / 5) * 500 + rnd() * 50, { alive: i !== 7, m: i % 3 ? 1 : 2.3 }));
    const a = rnd() * Math.PI * 2;
    const res = simulateVolley(start, [
      { body: 0, vx: Math.cos(a) * V, vy: Math.sin(a) * V },
      { body: 6, vx: Math.sin(a) * V, vy: Math.cos(a) * V },
    ]);
    assert.ok(!res.fell.includes(7));
    assert.deepEqual(res.frames.at(-1)!.slice(14, 16), [Math.round(start[7].x), Math.round(start[7].y)]);
    const live = res.bodies.filter((b) => b.live);
    for (let i = 0; i < live.length; i++)
      for (let j = i + 1; j < live.length; j++) assert.ok(Math.hypot(live[i].x - live[j].x, live[i].y - live[j].y) >= BOARD.discR * 2 - 1.5, "перетин");
  }
});

test("фізика: у спільному залпі збита шашка зараховується тому, чия її штовхнула", () => {
  const res = simulateVolley(
    [disc(500, 300), disc(500, 700), disc(900, 300), disc(900, 700)],
    [
      { body: 0, vx: V, vy: 0 },
      { body: 1, vx: V, vy: 0 },
    ],
  );
  assert.ok(res.fell.includes(2) && res.fell.includes(3));
  assert.equal(res.mover[2], 0);
  assert.equal(res.mover[3], 1);
});

test("фізика: броньовану шашку зрушити важче, бомба розкидає сусідів", () => {
  const plain = simulateVolley([disc(500, 900), disc(500, 600)], up(0.5));
  const armored = simulateVolley([disc(500, 900), disc(500, 600, { m: 2.3, r: 44 })], up(0.5));
  assert.ok(600 - armored.bodies[1].y < (600 - plain.bodies[1].y) * 0.6);
  // Бомба вибухає від дотику, навіть коли б'ють по ній
  const bomb = simulateVolley([disc(500, 800), disc(500, 500, { bomb: true }), disc(380, 450), disc(620, 450)], up(0.5));
  assert.deepEqual(bomb.exploded, [1]);
  assert.equal(bomb.booms.length, 1);
  assert.ok(bomb.bodies[2].x < 320 && bomb.bodies[3].x > 680);
  assert.equal(bomb.mover[2], 0, "збите вибухом — теж тому, хто бив");
});

test("дошки: провалля, пеньки, мури, лід, вітер, знахідки", () => {
  const well = simulateVolley([disc(500, 900)], up(0.6), { arena: getChapaevArena("well") });
  assert.deepEqual(well.fell, [0], "впала в колодязь");
  const peg = simulateVolley([disc(500, 800)], up(0.7), { arena: getChapaevArena("stumps") });
  assert.ok(peg.bodies[0].y > 700, `відскочила від пенька: ${peg.bodies[0].y}`);
  const corner = [disc(150, 300)];
  assert.deepEqual(simulateVolley(corner, up(0.7), { arena: getChapaevArena("fort") }).fell, [], "мур не випустив");
  assert.deepEqual(simulateVolley(corner, up(0.7), { arena: getChapaevArena("fort"), ring: 1 }).fell, [0], "мури впали разом з крайнім рядом");
  const yard = simulateVolley([disc(900, 900)], up(0.4));
  const rink = simulateVolley([disc(900, 900)], up(0.4), { arena: getChapaevArena("rink") });
  assert.ok(900 - rink.bodies[0].y > (900 - yard.bodies[0].y) * 1.8);
  const windy = simulateVolley([disc(500, 900)], up(0.4), { wind: { x: 1, y: 0 } });
  assert.ok(windy.bodies[0].x > 540);
  const found = simulateVolley([disc(500, 900)], up(0.6), { pickups: [{ id: 5, x: 500, y: 700 }] });
  assert.equal(found.taken.length, 1);
  assert.deepEqual([found.taken[0].id, found.taken[0].body], [5, 0]);
});

// ---------- Гра ----------

type Pub = ChapaevPublic;
interface Guts {
  discs: ChapaevDisc[];
  seats: ChapaevSeat[];
  pickups: ChapaevPickup[];
  arenas: { id: string }[];
}

function begin(names: string[], mode = "all", arena = "yard", seed = 42) {
  process.env.CHAPAEV_ARENAS = arena;
  const f = fakeContext<Pub, never>(names);
  f.ctx.mode = mode;
  f.ctx.random = seeded(seed);
  const game = new ChapaevGame(f.ctx);
  game.start();
  delete process.env.CHAPAEV_ARENAS;
  f.until("aim");
  const guts = game as unknown as Guts;
  /** Розставляє шашки гравця: решта — поза дошкою */
  const place = (id: string, ...at: [number, number][]) => {
    const own = guts.discs.filter((d) => d.owner === id);
    own.forEach((d, i) => {
      d.alive = i < at.length;
      if (at[i]) [d.x, d.y] = at[i];
    });
    guts.seats.find((s) => s.id === id)!.discs = at.length;
    return own;
  };
  return { f, game, guts, place };
}
const roll = (f: ReturnType<typeof begin>["f"]) => {
  assert.equal(f.pub.phase, "rolling");
  const t = f.frames.at(-1) as ChapaevTrack;
  f.advance(t.frames.length * t.step + 260);
  return t;
};
const shoot = (id: number, dx: number, dy: number, power = 1) => ({ t: "shoot", disc: id, dx, dy, power });
/** Легенький удар до центру — нікого не зачепить сильно */
const tap = (p: Pub, id: string) => {
  const d = p.discs.find((x) => x.alive && x.owner === id)!;
  return shoot(d.id, 500 - d.x, 500 - d.y, 0.07);
};

test("дошки на гру: перша проста, без повторів; примусові — з CHAPAEV_ARENAS", () => {
  for (let s = 1; s < 30; s++) {
    const a = pickArenas(5, seeded(s * 7919), "");
    assert.equal(new Set(a.map((x) => x.id)).size, 5);
    assert.ok(["yard", "stumps", "fort"].includes(a[0].id));
  }
  assert.deepEqual(pickArenas(3, seeded(1), "well,rink").map((a) => a.id), ["well", "rink", "well"]);
});

test("розстановка: на кожній дошці всі шашки вміщуються, не торкаються одна одної й перешкод; у кожного — командир", () => {
  for (const arena of CHAPAEV_ARENAS)
    for (const n of [2, 3, 4, 5, 6, 7, 8]) {
      const { f, game } = begin(Array.from({ length: n }, (_, i) => `Г${i}`), "all", arena.id);
      const { discs } = f.pub;
      assert.equal(discs.length, n * chapaevPlan(n).discs);
      for (const s of f.pub.seats) assert.equal(discs.filter((d) => d.owner === s.id && d.kind === "captain").length, 1);
      const { min, max } = boardBounds(1);
      for (const [i, a] of discs.entries()) {
        assert.ok(a.x > min && a.x < max && a.y > min && a.y < max, `${arena.id}, ${n}: перший обвал нікого не зачепить`);
        for (const h of [...arena.holes, ...arena.pegs]) assert.ok(Math.hypot(a.x - h.x, a.y - h.y) > h.r + 4, `${arena.id}, ${n}`);
        for (const b of discs.slice(i + 1)) assert.ok(Math.hypot(a.x - b.x, a.y - b.y) >= discRadius(a) + discRadius(b), `${n}: ${a.x},${a.y} — ${b.x},${b.y}`);
      }
      game.dispose();
    }
});

test("усі водночас: приціли видно, залп — щойно всі готові; змінити постріл після «Готово» не можна", () => {
  const { f, game } = begin(["Оля", "Петро", "Марта"]);
  const [a, b, c] = f.pub.seats.map((s) => s.id);
  assert.equal(f.pub.turn, null);
  const mine = f.pub.discs.find((d) => d.owner === a)!;
  const alien = f.pub.discs.find((d) => d.owner === b)!;
  game.onAction(a, { t: "aim", disc: alien.id, dx: 1, dy: 0, power: 1 });
  game.onAction(a, { t: "aim", disc: mine.id, dx: 0, dy: 0, power: 1 });
  game.onAction(a, { t: "aim", disc: -1, dx: 1, dy: 0, power: 1 });
  assert.deepEqual(f.pub.aims, {}, "чужою шашкою, без напряму й з гармати — не можна");
  game.onAction(a, { t: "aim", disc: mine.id, dx: 3, dy: 4, power: 0.5 });
  assert.deepEqual(f.pub.aims[a], { disc: mine.id, dx: 0.6, dy: 0.8, power: 0.5 });
  game.onAction(a, { ...shoot(mine.id, 1, 0, 0.01) });
  assert.deepEqual(f.pub.ready, [], "нульовий удар не рахується");
  game.onAction(a, shoot(mine.id, 0, 1, 0.1));
  game.onAction(a, { t: "aim", disc: mine.id, dx: 1, dy: 0, power: 1 });
  assert.equal(f.pub.aims[a].power, 0.1);
  game.onAction(b, tap(f.pub, b));
  assert.equal(f.pub.phase, "aim");
  game.onAction(c, tap(f.pub, c));
  f.advance(CHAPAEV_TIMING.allReady + 10);
  roll(f);
  assert.equal(f.pub.phase, "result");
  assert.equal(f.pub.last!.rows.length, 3);
  assert.equal(game.wager(), null, "у спільному залпі ставок немає");
  game.dispose();
});

test("час вийшов: б'ють ті, хто прицілився, навіть без «Готово»; без зв'язку не чекаємо", () => {
  const { f, game } = begin(["Оля", "Петро", "Марта"]);
  const [a, b, c] = f.pub.seats.map((s) => s.id);
  const aim = { ...tap(f.pub, a), t: "aim" };
  game.onAction(a, aim);
  f.advance(CHAPAEV_TIMING.firstAim + 10);
  assert.equal(f.pub.phase, "rolling");
  assert.deepEqual(f.pub.last!.rows.map((r) => r.id), [a]);
  roll(f);
  f.until("aim");
  f.players.find((p) => p.id === c)!.connected = false;
  game.onAction(a, tap(f.pub, a));
  game.onAction(b, tap(f.pub, b));
  f.advance(CHAPAEV_TIMING.allReady + 10);
  assert.equal(f.pub.phase, "rolling");
  game.dispose();
});

test("бали: командир утричі дорожчий, за кілька одним ударом — надбавка; табло не видає результат, поки шашки котяться", () => {
  const { f, game, place } = begin(["Оля", "Петро"]);
  const [a, b] = f.pub.seats.map((s) => s.id);
  const own = place(a, [500, 500], [500, 600]);
  const foe = place(b, [900, 500], [300, 300], [300, 200]);
  foe[0].kind = "captain";
  own[0].kind = "plain";
  game.onAction(a, shoot(own[0].id, 1, 0));
  game.onAction(b, shoot(foe[1].id, -1, 0, 0.07));
  f.advance(CHAPAEV_TIMING.allReady + 10);
  assert.equal(f.pub.seats.find((s) => s.id === b)!.discs, 3, "на табло ще три");
  assert.equal(f.scores[a] ?? 0, 0);
  roll(f);
  assert.equal(f.pub.seats.find((s) => s.id === b)!.discs, 2);
  const row = f.pub.last!.rows.find((r) => r.id === a)!;
  assert.deepEqual([row.knocked, row.captains, row.points], [1, 1, CHAPAEV_POINTS.captain]);
  assert.equal(f.scores[a], CHAPAEV_POINTS.captain);
  // Дуплет: дві шашки в ряд біля краю
  f.until("aim");
  place(a, [500, 700], [500, 900]);
  const pair = place(b, [930, 662], [930, 738], [200, 200]);
  pair.forEach((d) => (d.kind = "plain"));
  game.onAction(a, shoot(own[0].id, 1, 0));
  game.onAction(b, shoot(pair[2].id, 0, -1, 0.07));
  f.advance(CHAPAEV_TIMING.allReady + 10);
  roll(f);
  const two = f.pub.last!.rows.find((r) => r.id === a)!;
  assert.equal(two.knocked, 2);
  assert.equal(two.points, 2 * CHAPAEV_POINTS.knock + CHAPAEV_POINTS.combo);
  game.dispose();
});

test("вибулі стріляють з гармати з-за борту, і їхні влучання дорожчі", () => {
  const { f, game, place } = begin(["Оля", "Петро", "Марта"]);
  const [a, b, c] = f.pub.seats.map((s) => s.id);
  place(a);
  const gun = chapaevCannon(f.pub.seats.find((s) => s.id === a)!.home, 0);
  const target = place(b, [gun.x, gun.y > 500 ? 60 : 940], [100, 500])[0];
  target.kind = "plain";
  place(c, [900, 500], [800, 500]);
  game.onAction(a, shoot(target.id, 0, 1));
  assert.deepEqual(f.pub.aims, {}, "шашкою вже не можна");
  game.onAction(b, tap(f.pub, b));
  game.onAction(c, tap(f.pub, c));
  assert.equal(f.pub.phase, "aim");
  assert.ok(f.pub.timer!.endsAt - f.ctx.now() <= CHAPAEV_TIMING.gunners, "решта готова — каноніру лишається мить");
  const { discs } = f.pub;
  const t = discs[target.id];
  game.onAction(a, shoot(-1, t.x - gun.x, t.y - gun.y));
  f.advance(CHAPAEV_TIMING.allReady + 10);
  const track = f.frames.at(-1) as ChapaevTrack;
  assert.deepEqual(track.balls, [a]);
  assert.equal(track.frames[0].length, (discs.length + 1) * 2);
  roll(f);
  const row = f.pub.last!.rows.find((r) => r.id === a)!;
  assert.ok(row.cannon);
  if (row.knocked) assert.equal(row.points, CHAPAEV_POINTS.knock + CHAPAEV_POINTS.cannon);
  assert.ok(f.pub.seats.find((s) => s.id === a)!.discs === 0, "ядро не стає шашкою");
  game.dispose();
});

test("дошка обсипається: тріщина попереджає, крайній ряд забирає тих, хто на ньому, а далі раунд — за кількістю шашок", () => {
  const { f, game, place } = begin(["Оля", "Петро"]);
  const [a, b] = f.pub.seats.map((s) => s.id);
  place(a, [440, 560], [560, 560], [500, 560]);
  place(b, [450, 430], [40, 500]);
  const rings: number[] = [];
  let cracks = 0;
  for (let i = 0; i < 4000 && f.pub.phase !== "roundEnd"; i++) {
    if (f.pub.phase === "aim" && f.pub.cracked) cracks++;
    if (f.pub.phase === "crumble" && rings.at(-1) !== f.pub.ring) {
      rings.push(f.pub.ring);
      if (f.pub.ring === 1) assert.deepEqual(f.pub.crumbled, [b]);
    }
    f.advance(200);
  }
  assert.deepEqual(rings, [1, 2, 3]);
  assert.equal(f.pub.ring, CHAPAEV_MAX_RING);
  assert.ok(cracks > 0);
  assert.equal(f.pub.roundWinner, a);
  assert.equal(f.pub.seats.find((s) => s.id === b)!.place, 2);
  assert.ok(f.scores[a] >= CHAPAEV_POINTS.roundWin);
  game.dispose();
});

test("знахідки: підкріплення повертає шашку, бомба й броня чіпляються, золото — бали", () => {
  const { f, game, guts, place } = begin(["Оля", "Петро"]);
  const [a, b] = f.pub.seats.map((s) => s.id);
  const own = place(a, [200, 700], [300, 800], [400, 800], [800, 800]);
  const foe = place(b, [500, 150], [560, 300]);
  const kinds = ["medkit", "bomb", "armor", "gold"] as const;
  for (const kind of kinds) {
    [own[0].x, own[0].y] = [200, 700];
    guts.pickups = [{ id: 900, kind, x: 200, y: 560 }];
    const before = guts.seats.find((s) => s.id === a)!.discs;
    const score = f.scores[a] ?? 0;
    game.onAction(a, shoot(own[0].id, 0, -1, 0.35));
    game.onAction(b, shoot(foe[0].id, 0, 1, 0.07));
    f.advance(CHAPAEV_TIMING.allReady + 10);
    roll(f);
    assert.deepEqual(f.pub.last!.taken, [{ id: a, kind }]);
    if (kind === "medkit") assert.equal(f.pub.seats.find((s) => s.id === a)!.discs, before + 1);
    if (kind === "bomb") assert.ok(f.pub.discs[own[0].id].bomb);
    if (kind === "armor") assert.ok(f.pub.discs[own[0].id].armor);
    if (kind === "gold") assert.equal(f.scores[a] - score, CHAPAEV_POINTS.gold);
    f.until("aim");
  }
  game.dispose();
});

test("карусель: після удару круг повертає шашки, вони не злипаються", () => {
  const { f, game } = begin(["Оля", "Петро", "Марта", "Іван"], "all", "carousel");
  for (const s of f.pub.seats) game.onAction(s.id, tap(f.pub, s.id));
  f.advance(CHAPAEV_TIMING.allReady + 10);
  const t = roll(f);
  assert.ok(t.spinFrom! > 0 && t.spinFrom! < t.frames.length - 1);
  assert.ok(Math.abs(f.pub.spin - CHAPAEV_FX.spin) < 0.01);
  const live = f.pub.discs.filter((d) => d.alive);
  for (const d of live) assert.deepEqual(t.frames.at(-1)!.slice(d.id * 2, d.id * 2 + 2).map((v, i) => Math.abs(v - [d.x, d.y][i]) <= 1), [true, true]);
  for (const [i, x] of live.entries()) for (const y of live.slice(i + 1)) assert.ok(Math.hypot(x.x - y.x, x.y - y.y) > discRadius(x) + discRadius(y) - 3);
  game.dispose();
});

test("по черзі: хід переходить, хто відстає — б'є ще раз, на удар можна ставити", () => {
  const { f, game, place } = begin(["Оля", "Петро"], "turns");
  const first = f.pub.turn!;
  const other = f.pub.seats.find((s) => s.id !== first)!.id;
  game.onAction(other, tap(f.pub, other));
  assert.equal(f.pub.phase, "aim", "чужий хід ігнорується");
  const w = game.wager()!;
  assert.ok(w.open && w.bettors.length === 1 && w.bettors[0] === other);
  game.onAction(first, tap(f.pub, first));
  roll(f);
  assert.deepEqual(game.wager()!.result, ["0"]);
  f.until("aim");
  assert.equal(f.pub.turn, other);
  // Відстає на дві шашки — після удару б'є ще раз, але не втретє
  place(other, [500, 300], [400, 300]);
  place(first, [500, 700], [400, 700], [600, 700], [300, 700]);
  assert.equal(4 - 2, CHAPAEV_COMEBACK_GAP);
  game.onAction(other, tap(f.pub, other));
  roll(f);
  f.until("aim");
  assert.equal(f.pub.turn, other);
  assert.equal(f.pub.bonus, true);
  game.onAction(other, tap(f.pub, other));
  roll(f);
  f.until("aim");
  assert.equal(f.pub.turn, first);
  assert.equal(f.pub.bonus, false);
  // Гравець зник — його хід швидко минає
  f.players.find((p) => p.id === first)!.connected = false;
  game.onConnectionChange(first);
  f.advance(CHAPAEV_TIMING.skipOffline + 10);
  assert.equal(f.pub.turn, other);
  game.dispose();
});

test("боти догравають до фіналу в усіх режимах; бали й перемоги сходяться", () => {
  for (const [n, mode] of [[2, "all"], [5, "all"], [8, "all"], [3, "turns"], [4, "short"], [2, "classic"], [3, "classic"], [4, "classic"], [5, "classic"], [8, "classic"]] as const) {
    const f = fakeContext<Pub, never>(Array.from({ length: n }, (_, i) => `Г${i}`));
    f.ctx.mode = mode;
    const game = new ChapaevGame(f.ctx);
    game.start();
    for (let i = 0; i < 20000 && f.pub.phase !== "final"; i++) {
      if (f.pub.phase === "aim")
        for (const s of f.pub.seats) {
          const me = s.id;
          if (f.pub.phase !== "aim" || f.pub.ready.includes(me) || (f.pub.turn && f.pub.turn !== me)) continue;
          const a = chapaevBotShot(f.pub, me, f.ctx.random);
          if (a) game.onAction(me, { t: "shoot", ...a });
        }
      const { discs, seats, phase } = f.pub;
      if (phase === "aim") for (const s of seats) assert.equal(s.discs, discs.filter((d) => d.alive && d.owner === s.id).length);
      f.advance(400);
    }
    assert.equal(f.pub.phase, "final", `${n} ${mode}`);
    const wins = Object.values(f.pub.wins);
    if (mode === "classic") {
      // Перемога у війні — це перше місце, хоч би як влучав суперник
      const { id, bonus } = f.pub.champion!;
      const plan = chapaevPlan(n, "classic");
      assert.equal(f.pub.wins[id], Math.max(...wins));
      assert.ok(f.pub.wins[id] === plan.winsNeeded || f.pub.round!.number === plan.rounds);
      assert.ok(bonus >= CHAPAEV_POINTS.war);
      const rest = f.players.filter((p) => p.id !== id).map((p) => f.scores[p.id] ?? 0);
      assert.ok(f.scores[id] > Math.max(...rest));
    } else if (n === 2) assert.ok(Math.max(...wins) === 3 || f.pub.round!.number === f.pub.round!.total);
    else assert.equal(f.pub.round!.number, chapaevPlan(n, mode === "turns" ? "turns" : "all", mode === "short").rounds);
    assert.ok(Object.values(f.pub.stats).some((s) => s.knocked > 0));
    assert.ok(f.pub.awards.length > 0);
    game.dispose();
  }
});

test("класика: рівні ряди однакових шашок на простій дошці, без знахідок і обвалу", () => {
  for (const n of [2, 3, 4, 5, 6, 7, 8]) {
    const { f, game } = begin(Array.from({ length: n }, (_, i) => `Г${i}`), "classic", "well");
    const { discs, seats, round } = f.pub;
    assert.equal(round!.arena, "yard", "дошка завжди звичайна");
    assert.deepEqual(seats.map((s) => s.id).sort(), f.players.map((p) => p.id).sort(), "кожен сам за себе");
    assert.equal(new Set(seats.map((s) => s.color)).size, n);
    for (const s of seats) assert.equal(discs.filter((d) => d.owner === s.id).length, chapaevPlan(n, "classic").discs);
    assert.ok(discs.every((d) => d.kind === "plain" && d.x > 40 && d.x < 960 && d.y > 40 && d.y < 960));
    for (const [i, x] of discs.entries()) for (const y of discs.slice(i + 1)) assert.ok(Math.hypot(x.x - y.x, x.y - y.y) > 2 * BOARD.discR);
    assert.equal(game.wager() === null, n === 2, "у двобої ставок немає");
    assert.equal(f.pub.cracked, false);
    game.dispose();
  }
});

test("класика: один удар за хід — влучив, схибив чи втратив свою, далі б'є суперник", () => {
  const { f, game, place } = begin(["Оля", "Петро"], "classic");
  const first = f.pub.turn!;
  const other = f.pub.seats.find((s) => s.id !== first)!.id;
  const passes = (to: string, knocked: number, lost: number) => {
    roll(f);
    const [r] = f.pub.last!.rows;
    assert.deepEqual([r.knocked, r.lost], [knocked, lost]);
    f.until("aim");
    assert.equal(f.pub.turn, to);
    assert.equal(f.pub.bonus, false);
  };
  // Влучання: чужа шашка біля самого краю
  const own = place(first, [500, 500], [500, 700]);
  place(other, [900, 500], [200, 200], [200, 300]);
  game.onAction(first, shoot(own[0].id, 1, 0));
  passes(other, 1, 0);
  // Мимо
  game.onAction(other, tap(f.pub, other));
  passes(first, 0, 0);
  // Своя шашка летить у яму
  place(first, [900, 500], [500, 700]);
  game.onAction(first, shoot(own[0].id, 1, 0));
  passes(other, 0, 1);
  game.dispose();
});

test("класика: ряди не налазять один на одного, хоч би хто наступав", () => {
  for (let n = 2; n <= 8; n++) {
    const { discs } = chapaevPlan(n, "classic");
    const gap = n === 2 ? BOARD.size / BOARD.cells : CHAPAEV_ROW_GAP;
    for (let mask = 0; mask < 1 << n; mask++) {
      const all: [number, number][] = [];
      for (let i = 0; i < n; i++) {
        const home = Math.PI / 2 + (2 * Math.PI * i) / n;
        const r = chapaevRowDist(n, discs, home, (mask >> i) & 1);
        for (let k = 0; k < discs; k++) {
          const off = (k - (discs - 1) / 2) * gap;
          all.push([500 + Math.cos(home) * r + Math.sin(home) * off, 500 + Math.sin(home) * r - Math.cos(home) * off]);
        }
      }
      for (const [i, a] of all.entries()) {
        assert.ok(Math.min(...a) > BOARD.discR && Math.max(...a) < BOARD.size - BOARD.discR);
        for (const b of all.slice(i + 1)) assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1]) > 2 * BOARD.discR, `${n} гравців, маска ${mask}`);
      }
    }
  }
});

test("класика компанією: б'ють по колу, вибулих минають, переможець наступає, а починає переможений", () => {
  const { f, game, place } = begin(["Оля", "Петро", "Марта", "Іван", "Леся"], "classic");
  const ids = f.pub.seats.map((s) => s.id);
  const from = ids.indexOf(f.pub.turn!);
  const [a, b, c, d, e] = ids.map((_, k) => ids[(from + k) % 5]);
  for (const me of [a, b, c, d, e]) {
    assert.equal(f.pub.turn, me);
    game.onAction(me === a ? b : a, tap(f.pub, me === a ? b : a));
    if (me !== a) assert.equal(f.pub.phase, "aim", "б'є лише той, чия черга");
    game.onAction(me, tap(f.pub, me));
    roll(f);
    f.until("aim");
  }
  // Перший збиває останню шашку другого — хід одразу в третього
  const own = place(a, [500, 500], [500, 700], [500, 800]);
  place(b, [900, 500]);
  place(c, [200, 200], [300, 200]);
  place(d, [200, 800]);
  place(e, [800, 800]);
  game.onAction(a, shoot(own[0].id, 1, 0));
  roll(f);
  assert.deepEqual(f.pub.last!.eliminated, [b]);
  f.until("aim");
  assert.equal(f.pub.turn, c);
  // Лишаємо двох і добиваємо
  place(d);
  place(e);
  const last = place(c, [900, 500]);
  game.onAction(c, tap(f.pub, c));
  roll(f);
  if (f.pub.phase !== "roundEnd") f.until("aim");
  place(a, [500, 500], [500, 700]);
  Object.assign(last[0], { alive: true });
  place(c, [900, 500]);
  game.onAction(a, shoot(own[0].id, 1, 0));
  roll(f);
  f.until("roundEnd");
  assert.equal(f.pub.roundWinner, a);
  assert.ok(f.scores[a] >= CHAPAEV_POINTS.roundWin);
  f.until("aim");
  assert.notEqual(f.pub.turn, a, "починає не переможець");
  assert.deepEqual(f.pub.seats.map((s) => s.rank), ids.map((id) => (id === a ? 1 : 0)));
  game.dispose();
});

test("класика: хто тягне час, того зупиняє ліміт ударів", () => {
  const { f, game, place } = begin(["Оля", "Петро"], "classic");
  const [a, b] = f.pub.seats.map((s) => s.id);
  place(a, [300, 700], [400, 700]);
  place(b, [300, 300]);
  let warned = 0;
  for (let i = 0; i < 6000 && f.pub.phase !== "roundEnd"; i++) {
    if (f.pub.phase === "aim" && f.pub.left !== null) warned = Math.max(warned, f.pub.left);
    f.advance(250);
  }
  assert.equal(f.pub.phase, "roundEnd");
  assert.equal(warned, 6);
  assert.equal(f.pub.roundWinner, a);
  game.dispose();
});
