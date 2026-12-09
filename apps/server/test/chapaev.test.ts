import { test } from "node:test";
import assert from "node:assert/strict";
import { BOARD, CHAPAEV_POINTS, type ChapaevPublic, type ChapaevTrack } from "@vechirka/shared";
import { simulateShot } from "../src/games/chapaev/physics.ts";
import { ChapaevGame, chapaevPlan, CHAPAEV_TIMING } from "../src/games/chapaev/ChapaevGame.ts";
import { fakeContext } from "./fakeContext.ts";

const S = BOARD.size;
const R = BOARD.discR;

test("фізика: удар в лоб передає швидкість, збита шашка падає, той, хто бив, лишається", () => {
  const res = simulateShot(
    [
      { x: 500, y: 900, alive: true },
      { x: 500, y: 300, alive: true },
    ],
    0,
    0,
    -BOARD.maxSpeed * 0.85,
  );
  assert.deepEqual(res.fell, [1], "верхня шашка злетіла");
  assert.ok(res.bodies[0].y > 0 && res.bodies[0].y < 400, "та, що била, майже спинилась після удару");
  assert.ok(res.hits.length >= 1);
  assert.ok(res.out[1] > 0 && res.out[0] === -1);
  assert.ok(res.frames.length > 5 && res.frames.every((f) => f.length === 4));
});

test("фізика: слабкий удар не дістає, повний — проїжджає ~1,5 дошки", () => {
  const weak = simulateShot([{ x: 500, y: 900, alive: true }], 0, 0, -BOARD.maxSpeed * 0.3);
  assert.equal(weak.fell.length, 0);
  const travel = 900 - weak.bodies[0].y;
  assert.ok(travel > 100 && travel < 200, `слабкий удар: ${travel}`);
  const full = simulateShot([{ x: 500, y: 999, alive: true }], 0, 0, -BOARD.maxSpeed);
  assert.deepEqual(full.fell, [0], "повний удар вилітає за край");
});

test("фізика: шашки не перетинаються, а вже збиті не беруть участі", () => {
  let seed = 3;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let n = 0; n < 40; n++) {
    const start = Array.from({ length: 10 }, (_, i) => ({ x: 120 + (i % 5) * 180, y: 200 + Math.floor(i / 5) * 500 + rnd() * 50, alive: i !== 7 }));
    const a = rnd() * Math.PI * 2;
    const res = simulateShot(start, 0, Math.cos(a) * BOARD.maxSpeed, Math.sin(a) * BOARD.maxSpeed);
    assert.ok(!res.fell.includes(7));
    assert.deepEqual(res.frames.at(-1)!.slice(14, 16), [Math.round(start[7].x), Math.round(start[7].y)], "мертва шашка не рухалась");
    const live = res.bodies.filter((b, i) => b.live && start[i].alive);
    for (let i = 0; i < live.length; i++)
      for (let j = i + 1; j < live.length; j++) assert.ok(Math.hypot(live[i].x - live[j].x, live[i].y - live[j].y) >= R * 2 - 1, "перетин");
  }
});

test("план: шашок мало, компанією — усі проти всіх", () => {
  assert.deepEqual([2, 3, 4, 5, 8].map((n) => chapaevPlan(n).discs), [4, 3, 3, 2, 2]);
  assert.equal(chapaevPlan(2).mode, "duo");
  assert.equal(chapaevPlan(6).mode, "ffa");
  assert.equal(chapaevPlan(6).rounds, 2);
});

/** Б'є шашкою по найближчій чужій */
function aimAtNearest(pub: ChapaevPublic, power = 1) {
  const mine = pub.discs.filter((d) => d.alive && d.owner === pub.turn);
  const theirs = pub.discs.filter((d) => d.alive && d.owner !== pub.turn);
  let best: [number, number, number, number] | null = null;
  for (const m of mine)
    for (const t of theirs) {
      const dist = Math.hypot(t.x - m.x, t.y - m.y);
      if (!best || dist < best[0]) best = [dist, m.id, t.x - m.x, t.y - m.y];
    }
  const [, disc, dx, dy] = best!;
  return { t: "shoot" as const, disc, dx, dy, power };
}

test("розстановка: дуель — ряди один навпроти одного; компанія — по колу, нікого не перетинає", () => {
  for (const n of [2, 3, 5, 8]) {
    const f = fakeContext<ChapaevPublic, never>(Array.from({ length: n }, (_, i) => `Гравець ${i}`));
    const game = new ChapaevGame(f.ctx);
    game.start();
    f.until("roundIntro");
    const { discs } = f.pub;
    assert.equal(discs.length, n * chapaevPlan(n).discs);
    for (const d of discs) assert.ok(d.x > R && d.x < S - R && d.y > R && d.y < S - R);
    for (let i = 0; i < discs.length; i++)
      for (let j = i + 1; j < discs.length; j++) assert.ok(Math.hypot(discs[i].x - discs[j].x, discs[i].y - discs[j].y) > R * 2.2, `n=${n}`);
    game.dispose();
  }
});

test("дуель: збив — б'єш знову, очки за шашки, раунд до останньої шашки, гра до двох перемог", () => {
  const f = fakeContext<ChapaevPublic, never>(["Оля", "Петро"]);
  const game = new ChapaevGame(f.ctx);
  game.start();
  f.until("aim");
  let sawAgain = false;
  let rounds = 0;
  for (let i = 0; i < 400 && f.pub.phase !== "final"; i++) {
    if (f.pub.phase === "aim") {
      const before = f.pub.turn;
      game.onAction(before!, aimAtNearest(f.pub, 0.9));
      assert.equal(f.pub.phase, "rolling");
      const track = f.frames.at(-1) as ChapaevTrack;
      assert.equal(track.shot, f.pub.shot);
      f.advance(track.frames.length * track.step + 200);
      if (f.pub.last?.again) {
        sawAgain = true;
        if (f.pub.phase === "result") {
          f.advance(CHAPAEV_TIMING.result + 10);
          assert.equal(f.pub.turn, before, "той самий гравець б'є ще раз");
        }
      }
    } else if (f.pub.phase === "roundEnd") {
      rounds++;
      f.advance(CHAPAEV_TIMING.roundEnd + 10);
    } else f.advance(100);
  }
  assert.equal(f.pub.phase, "final");
  assert.ok(sawAgain, "хоч раз був повторний удар");
  assert.ok(rounds >= 2 && rounds <= 3);
  const champ = Object.entries(f.pub.wins).find(([, w]) => w === 2);
  assert.ok(champ, "хтось виграв два раунди");
  const knocked = Object.values(f.pub.stats).reduce((s, x) => s + x.knocked, 0);
  const total = Object.values(f.scores).reduce((s, x) => s + x, 0);
  const wins = Object.values(f.pub.wins).reduce((s, x) => s + x, 0);
  assert.equal(total, knocked * CHAPAEV_POINTS.knock + wins * CHAPAEV_POINTS.roundWin);
  game.dispose();
});

test("чужий хід, чужа шашка й нульовий удар ігноруються; приціл видно на ТВ", () => {
  const f = fakeContext<ChapaevPublic, never>(["А", "Б", "В"]);
  const game = new ChapaevGame(f.ctx);
  game.start();
  f.until("aim");
  const turn = f.pub.turn!;
  const other = f.pub.seats.find((s) => s.id !== turn)!.id;
  const mine = f.pub.discs.find((d) => d.owner === turn)!;
  const foreign = f.pub.discs.find((d) => d.owner !== turn)!;
  game.onAction(other, { t: "shoot", disc: foreign.id, dx: 0, dy: 1, power: 1 });
  game.onAction(turn, { t: "shoot", disc: foreign.id, dx: 0, dy: 1, power: 1 });
  game.onAction(turn, { t: "shoot", disc: mine.id, dx: 0, dy: 1, power: 0.01 });
  game.onAction(turn, { t: "shoot", disc: mine.id, dx: 0, dy: 0, power: 1 });
  assert.equal(f.pub.phase, "aim");
  game.onAction(turn, { t: "aim", disc: mine.id, dx: 3, dy: 4, power: 0.5 });
  assert.deepEqual(f.pub.aim, { disc: mine.id, dx: 0.6, dy: 0.8, power: 0.5 });
  game.dispose();
});

test("час на удар вийшов або гравця нема — хід переходить; удари скінчились — раунд за кількістю шашок", () => {
  const f = fakeContext<ChapaevPublic, never>(["А", "Б", "В", "Г"]);
  const game = new ChapaevGame(f.ctx);
  game.start();
  f.until("aim");
  const first = f.pub.turn!;
  f.advance(CHAPAEV_TIMING.aim + 10);
  assert.notEqual(f.pub.turn, first);
  assert.equal(f.pub.round!.shotsLeft, chapaevPlan(4).shots - 1);
  // Наступний гравець відключився — його хід пропускається швидко
  const second = f.pub.turn!;
  f.players.find((p) => p.id === second)!.connected = false;
  game.onConnectionChange(second);
  f.advance(CHAPAEV_TIMING.skipOffline + 10);
  assert.notEqual(f.pub.turn, second);
  f.players.find((p) => p.id === second)!.connected = true;
  // Ніхто не б'є — раунд закінчується без переможця (у всіх порівну)
  for (let i = 0; i < 100 && f.pub.phase !== "roundEnd"; i++) f.advance(CHAPAEV_TIMING.aim);
  assert.equal(f.pub.phase, "roundEnd");
  assert.equal(f.pub.roundByShots, true);
  assert.equal(f.pub.roundWinner, null);
  assert.ok(f.pub.seats.every((s) => s.place === 1));
  game.dispose();
});

test("усі проти всіх: вибуття, місця і бали за друге місце", () => {
  const f = fakeContext<ChapaevPublic, never>(["А", "Б", "В", "Г", "Ґ", "Д"]);
  const game = new ChapaevGame(f.ctx);
  game.start();
  f.until("aim");
  for (let i = 0; i < 300 && f.pub.phase !== "roundEnd"; i++) {
    if (f.pub.phase === "aim") game.onAction(f.pub.turn!, aimAtNearest(f.pub, 1));
    f.advance(200);
  }
  assert.equal(f.pub.phase, "roundEnd");
  const places = f.pub.seats.map((s) => s.place!).sort((a, b) => a - b);
  assert.equal(places[0], 1);
  assert.ok(places.every((p) => p >= 1 && p <= 6), JSON.stringify(f.pub.seats));
  if (f.pub.roundWinner) {
    const second = f.pub.seats.filter((s) => s.place === 2);
    for (const s of second) assert.ok((f.scores[s.id] ?? 0) >= CHAPAEV_POINTS.second);
  }
  for (let i = 0; i < 600 && (f.pub.phase as string) !== "final"; i++) {
    if ((f.pub.phase as string) === "aim") game.onAction(f.pub.turn!, aimAtNearest(f.pub, 1));
    f.advance(200);
  }
  assert.equal(f.pub.phase, "final");
  assert.equal(f.pub.round!.number, 2);
  game.dispose();
});
