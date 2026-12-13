import { test } from "node:test";
import assert from "node:assert/strict";
import { BOARD, CHAPAEV_COMEBACK_GAP, CHAPAEV_POINTS, CHAPAEV_TWIST_FX, type ChapaevPublic, type ChapaevTrack } from "@vechirka/shared";
import { simulateShot } from "../src/games/chapaev/physics.ts";
import { ChapaevGame, chapaevPlan, planChapaevTwists, CHAPAEV_TIMING } from "../src/games/chapaev/ChapaevGame.ts";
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

test("фізика: на льоду шашка їде далі, вітер зносить убік, бомба розкидає сусідів", () => {
  const base = simulateShot([{ x: 500, y: 900, alive: true }], 0, 0, -BOARD.maxSpeed * 0.3);
  const ice = simulateShot([{ x: 500, y: 900, alive: true }], 0, 0, -BOARD.maxSpeed * 0.3, { friction: CHAPAEV_TWIST_FX.ice });
  assert.ok(900 - ice.bodies[0].y > (900 - base.bodies[0].y) * 1.8, "на льоду вдвічі далі");
  const wind = simulateShot([{ x: 500, y: 900, alive: true }], 0, 0, -BOARD.maxSpeed * 0.3, { wind: { x: CHAPAEV_TWIST_FX.wind, y: 0 } });
  assert.ok(wind.bodies[0].x > 540, `вітер зніс вправо: ${wind.bodies[0].x}`);
  const discs = [
    { x: 500, y: 800, alive: true },
    { x: 500, y: 500, alive: true },
    { x: 380, y: 450, alive: true },
    { x: 620, y: 450, alive: true },
  ];
  const plain = simulateShot(discs, 0, 0, -BOARD.maxSpeed * 0.5);
  const bomb = simulateShot(discs, 0, 0, -BOARD.maxSpeed * 0.5, { bomb: true });
  assert.equal(plain.boom, undefined);
  assert.ok(bomb.boom && bomb.boom[0] > 0);
  assert.ok(bomb.bodies[2].x < 300 || !bomb.bodies[2].live, "ліву шашку відкинуло");
  assert.ok(bomb.bodies[3].x > 700 || !bomb.bodies[3].live, "праву шашку відкинуло");
});

test("план: шашок більше, компанією — усі проти всіх", () => {
  assert.deepEqual([2, 3, 4, 5, 6, 7, 8].map((n) => chapaevPlan(n).discs), [8, 5, 5, 4, 4, 3, 3]);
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

test("фішечки: не на початку раунду, не частіше ніж кожен круг; примусові — через удар", () => {
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (const n of [2, 3, 4, 6, 8]) {
    const plan = chapaevPlan(n);
    for (let k = 0; k < 30; k++) {
      const at = planChapaevTwists(plan.shots, n, rnd, "");
      assert.ok(at.length >= 2 && at.length <= 3, `n=${n}: ${at}`);
      assert.ok(at.every((x) => x >= n && x < plan.shots - 1));
      const sorted = [...at].sort((a, b) => a - b);
      for (let i = 1; i < sorted.length; i++) assert.ok(sorted[i] - sorted[i - 1] >= n, `n=${n}: ${at}`);
    }
  }
  assert.deepEqual(planChapaevTwists(10, 3, rnd, "bomb").slice(0, 3), [1, 3, 5]);
});

test("розстановка: дуель — ряди один навпроти одного; компанія — по колу, нікого не перетинає", () => {
  for (const n of [2, 3, 4, 5, 6, 7, 8]) {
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

test("дуель: б'ють по черзі (окрім «Другого дихання»), очки за шашки, гра до двох перемог", () => {
  const f = fakeContext<ChapaevPublic, never>(["Оля", "Петро"]);
  const game = new ChapaevGame(f.ctx);
  game.start();
  f.until("aim");
  let rounds = 0;
  let shotPoints = 0;
  for (let i = 0; i < 2000 && f.pub.phase !== "final"; i++) {
    if (f.pub.phase === "aim") {
      const before = f.pub.turn;
      game.onAction(before!, aimAtNearest(f.pub, 0.9));
      assert.equal(f.pub.phase, "rolling");
      const track = f.frames.at(-1) as ChapaevTrack;
      assert.equal(track.shot, f.pub.shot);
      f.advance(track.frames.length * track.step + 200);
      shotPoints += f.pub.last!.points;
      if (f.pub.phase === "result") {
        f.advance(CHAPAEV_TIMING.result + 10);
        if (f.pub.phase === "twist") f.advance(CHAPAEV_TIMING.twist + 10);
        if (f.pub.phase === "aim") {
          const me = f.pub.seats.find((s) => s.id === before)!;
          const foe = f.pub.seats.find((s) => s.id !== before)!;
          if (f.pub.bonus) {
            assert.equal(f.pub.turn, before, "друге дихання — той самий гравець");
            assert.ok(foe.discs - me.discs >= CHAPAEV_COMEBACK_GAP, "друге дихання лише тому, хто відстає");
          } else assert.notEqual(f.pub.turn, before, "хід перейшов");
        }
      }
    } else if (f.pub.phase === "roundEnd") {
      rounds++;
      f.advance(CHAPAEV_TIMING.roundEnd + 10);
    } else f.advance(100);
  }
  assert.equal(f.pub.phase, "final");
  assert.ok(rounds >= 2 && rounds <= 3);
  const champ = Object.entries(f.pub.wins).find(([, w]) => w === 2);
  assert.ok(champ, "хтось виграв два раунди");
  const knocked = Object.values(f.pub.stats).reduce((s, x) => s + x.knocked, 0);
  const total = Object.values(f.scores).reduce((s, x) => s + x, 0);
  const wins = Object.values(f.pub.wins).reduce((s, x) => s + x, 0);
  assert.ok(shotPoints >= knocked * CHAPAEV_POINTS.knock);
  assert.equal(total, shotPoints + wins * CHAPAEV_POINTS.roundWin);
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
  for (let i = 0; i < 3000 && f.pub.phase !== "roundEnd"; i++) f.advance(1000);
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
  for (let i = 0; i < 1500 && f.pub.phase !== "roundEnd"; i++) {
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
  for (let i = 0; i < 3000 && (f.pub.phase as string) !== "final"; i++) {
    if ((f.pub.phase as string) === "aim") game.onAction(f.pub.turn!, aimAtNearest(f.pub, 1));
    f.advance(200);
  }
  assert.equal(f.pub.phase, "final");
  assert.equal(f.pub.round!.number, 2);
  game.dispose();
});

/** Гра з примусовими фішечками: перша — на другому ударі */
function withTwists(kinds: string, names = ["А", "Б", "В"]) {
  process.env.CHAPAEV_TWISTS = kinds;
  const f = fakeContext<ChapaevPublic, never>(names);
  const game = new ChapaevGame(f.ctx);
  delete process.env.CHAPAEV_TWISTS;
  game.start();
  f.until("aim");
  // Перший удар — повз, щоб нічого не збити
  const t = f.pub.turn!;
  f.advance(CHAPAEV_TIMING.aim + 10);
  assert.notEqual(f.pub.turn, t);
  assert.equal(f.pub.phase, "twist");
  return { f, game };
}

test("підлянки «Задом наперед» і «Ватні руки»: напрям навпаки, сила не більше половини", () => {
  const { f, game } = withTwists("mirror,weak");
  assert.equal(f.pub.twist!.kind, "mirror");
  assert.equal(f.pub.twist!.player, f.pub.turn);
  f.advance(CHAPAEV_TIMING.twist + 10);
  assert.equal(f.pub.phase, "aim");
  assert.equal(f.pub.twist!.kind, "mirror", "діє під час прицілу");
  const mine = f.pub.discs.find((d) => d.owner === f.pub.turn && d.alive)!;
  game.onAction(f.pub.turn!, { t: "aim", disc: mine.id, dx: 0, dy: 1, power: 0.9 });
  assert.deepEqual(f.pub.aim, { disc: mine.id, dx: -0, dy: -1, power: 0.9 });
  f.advance(CHAPAEV_TIMING.aim + 10);
  // Пропуск удару — хід далі, наступна фішечка через удар
  f.advance(CHAPAEV_TIMING.aim + 10);
  assert.equal(f.pub.phase, "twist");
  assert.equal(f.pub.twist!.kind, "weak");
  f.advance(CHAPAEV_TIMING.twist + 10);
  const m2 = f.pub.discs.find((d) => d.owner === f.pub.turn && d.alive)!;
  game.onAction(f.pub.turn!, { t: "aim", disc: m2.id, dx: 1, dy: 0, power: 1 });
  assert.equal(f.pub.aim!.power, CHAPAEV_TWIST_FX.weak);
  game.dispose();
});

test("фішечки «Мішень», «Золотий удар» і «Бомба»", () => {
  const { f, game } = withTwists("target,golden,bomb");
  const tw = f.pub.twist!;
  assert.equal(tw.kind, "target");
  assert.ok(tw.victim && tw.victim !== tw.player);
  const center = f.pub.discs.find((d) => d.alive && d.owner === tw.victim && Math.hypot(d.x - S / 2, d.y - S / 2) < 200);
  assert.ok(center, "шашка жертви в центрі");
  f.advance(CHAPAEV_TIMING.twist + 10);
  // Наступний удар без фішечки, далі — золотий: б'ємо в упор, щоб точно збити
  f.advance(CHAPAEV_TIMING.aim + 10);
  f.advance(CHAPAEV_TIMING.aim + 10);
  assert.equal(f.pub.twist?.kind, "golden");
  f.advance(CHAPAEV_TIMING.twist + 10);
  const shooter = f.pub.turn!;
  const before = f.scores[shooter] ?? 0;
  game.onAction(shooter, aimAtNearest(f.pub, 1));
  const track = f.frames.at(-1) as ChapaevTrack;
  f.advance(track.frames.length * track.step + 200);
  const l = f.pub.last!;
  assert.equal(l.twist, "golden");
  assert.equal(l.points, l.knocked * CHAPAEV_POINTS.knock * CHAPAEV_TWIST_FX.golden);
  assert.equal((f.scores[shooter] ?? 0) - before, l.points);
  // Бомба
  f.advance(CHAPAEV_TIMING.result + 10);
  f.advance(CHAPAEV_TIMING.aim + 10);
  assert.equal(f.pub.twist?.kind, "bomb");
  f.advance(CHAPAEV_TIMING.twist + 10);
  game.onAction(f.pub.turn!, aimAtNearest(f.pub, 1));
  const t2 = f.frames.at(-1) as ChapaevTrack;
  assert.ok(t2.boom, "вибух у траєкторії");
  game.dispose();
});

/** Ставить шашки вручну: у кожного гравця — скільки сказано, решта поза дошкою */
function setDiscs(game: ChapaevGame, counts: Record<string, number>) {
  const g = game as unknown as { discs: { owner: string; alive: boolean }[]; seats: { id: string; discs: number }[] };
  for (const s of g.seats) {
    let left = counts[s.id] ?? s.discs;
    for (const d of g.discs.filter((x) => x.owner === s.id)) {
      d.alive = left > 0;
      if (left > 0) left--;
    }
    s.discs = counts[s.id] ?? s.discs;
  }
}

test("проти «хто перший, той і виграв»: друге дихання для того, хто відстає, і реванш — починає той, хто програв", () => {
  const f = fakeContext<ChapaevPublic, never>(["Оля", "Петро"]);
  const game = new ChapaevGame(f.ctx);
  game.start();
  f.until("roundIntro");
  const first = f.pub.turn!;
  assert.ok(first, "на заставці видно, хто починає");
  f.until("aim");
  assert.equal(f.pub.turn, first);
  assert.equal(f.pub.bonus, false);
  const other = f.pub.seats.find((s) => s.id !== first)!.id;
  // Той, хто б'є, уже відстає на дві шашки — після удару б'є ще раз, але не втретє
  setDiscs(game, { [first]: 5, [other]: 8 });
  const shootAway = () => {
    const mine = f.pub.discs.find((d) => d.owner === f.pub.turn && d.alive)!;
    // Легенько вбік — нічого не зачепить
    game.onAction(f.pub.turn!, { t: "shoot", disc: mine.id, dx: 1, dy: 0, power: 0.07 });
    assert.equal(f.pub.phase, "rolling");
    f.until("aim");
  };
  shootAway();
  assert.equal(f.pub.turn, first, "друге дихання");
  assert.equal(f.pub.bonus, true);
  shootAway();
  assert.equal(f.pub.turn, other, "лише один зайвий удар поспіль");
  assert.equal(f.pub.bonus, false);
  // Лідер не отримує зайвого удару
  shootAway();
  assert.equal(f.pub.turn, first);
  // Раунд виграє той, хто починав, — наступний починає той, хто програв
  setDiscs(game, { [first]: 1, [other]: 0 });
  (game as unknown as { afterShot(): void }).afterShot();
  assert.equal(f.pub.phase, "roundEnd");
  assert.equal(f.pub.roundWinner, first);
  f.until("roundIntro");
  assert.equal(f.pub.turn, other, "раунд 2 починає той, хто програв раунд 1");
  game.dispose();
});

test("перший раунд починає жереб, а не завжди перший у списку", () => {
  const starters = new Set<string>();
  for (let seed = 1; seed <= 12; seed++) {
    const f = fakeContext<ChapaevPublic, never>(["А", "Б", "В"]);
    let x = seed * 7919;
    f.ctx.random = () => (x = (x * 16807) % 2147483647) / 2147483647;
    const game = new ChapaevGame(f.ctx);
    game.start();
    f.until("roundIntro");
    starters.add(f.players.find((p) => p.id === f.pub.turn)!.name);
    game.dispose();
  }
  assert.ok(starters.size >= 2, [...starters].join(","));
});
