import { test } from "node:test";
import assert from "node:assert/strict";
import { ALB_CONTACT_MS, SQ, SQ_KINDS, SQ_POINTS, SQ_SECTORS, SQ_TWIST_LIST, sqCenter, sqSectorAt, type SqFrame, type SqPrivate, type SqPublic } from "@vechirka/shared";
import { SQ_TIMING, SquareGame } from "../src/games/square/SquareGame.ts";
import { SquareWorld, inside, type Fault } from "../src/games/square/world.ts";
import { fakeContext } from "./fakeContext.ts";

const DT = 1 / 60;
const seeded = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const world = (twist: ConstructorParameters<typeof SquareWorld>[1] = null, seed = 7, double = false) => new SquareWorld(["a", "b", "c", "d"], twist, seeded(seed), double);
/** Крутить світ, поки не станеться помилка або не вийде час */
function run(w: SquareWorld, seconds: number, each?: () => boolean | void): Fault | null {
  for (let t = 0; t < seconds; t += DT) {
    const f = w.step(DT);
    if (f) return f;
    if (each?.()) return null;
  }
  return null;
}
/** Король б'є подачу в указаний бік, а далі м'яч іде з потрібною вагою */
function shot(w: SquareWorld, from: number, to: number, kind: "feather" | "lead" | "spring", power: number) {
  const b = w.balls[0];
  const k = w.kickers[from];
  const c = sqCenter(to);
  const d = Math.hypot(c.x - k.x, c.y - k.y);
  k.joy = { x: (c.x - k.x) / d, y: (c.y - k.y) / d };
  Object.assign(b, { held: false, seat: from, x: k.x + 1, y: k.y, z: 1 });
  w.strike(k, b, kind, power);
  k.joy = { x: 0, y: 0 };
  assert.equal(b.seat, to);
  return b;
}

test("поле: сектори по колу, точка завжди лишається у своєму", () => {
  for (let s = 0; s < 4; s++) {
    const c = sqCenter(s);
    assert.equal(sqSectorAt(c.x, c.y), s);
    const p = inside(s, -c.x * 9, c.y * 9);
    assert.equal(sqSectorAt(p.x, p.y), s);
  }
});

test("ваги: перо летить довго, свинець зависає й майже не скаче, пружина скаче двічі", () => {
  const air: Record<string, number> = {};
  const top: Record<string, number> = {};
  const bounces: Record<string, number> = {};
  for (const kind of ["feather", "lead", "spring"] as const) {
    const w = world();
    const b = shot(w, 0, 1, kind, 0.4);
    let t = 0;
    top[kind] = 0;
    const f = run(w, 12, () => {
      if (!b.bounced) t += DT;
      else top[kind] = Math.max(top[kind], b.z);
    });
    assert.equal(f?.seat, 1);
    assert.equal(f?.by, 0);
    assert.equal(f?.kind, kind);
    air[kind] = t;
    bounces[kind] = b.bounced;
  }
  assert.ok(air.feather > air.lead * 1.5, JSON.stringify(air));
  assert.ok(top.lead < 0.4 && top.feather < 0.5 && top.spring > 2, JSON.stringify(top));
  assert.deepEqual(bounces, { feather: 2, lead: 2, spring: 3 });
});

test("свинець падає вертикально: останню чверть польоту вбік не рухається", () => {
  const w = world();
  const b = shot(w, 0, 2, "lead", 1);
  let at: { x: number; y: number } | null = null;
  run(w, 5, () => {
    if (!b.bounced && b.t > b.f.T * 0.74) {
      at ??= { x: b.x, y: b.y };
      assert.ok(Math.hypot(b.x - at.x, b.y - at.y) < 0.01);
    }
    return b.bounced > 0;
  });
  assert.ok(at);
});

test("заряджена пружина перестрибує до сусіда, і відповідає вже він, але не той, хто бив", () => {
  for (let seed = 1; seed < 40; seed++)
    for (const [from, to] of [
      [0, 1],
      [0, 2],
      [2, 3],
      [3, 1],
    ]) {
      const w = world(null, seed);
      const b = shot(w, from, to, "spring", 1);
      const f = run(w, 12);
      assert.ok(b.leap && f && f.leap);
      assert.ok(f.seat !== from && f.seat !== to, `${from}→${to}: ${f.seat}`);
      assert.equal(sqSectorAt(b.x, b.y), f.seat);
    }
});

test("м'яч падає в сектор, на який цілились, за будь-якої погоди", () => {
  for (const twist of [null, ...SQ_TWIST_LIST])
    for (let seed = 1; seed < 25; seed++)
      for (const kind of ["feather", "lead", "spring"] as const) {
        const w = world(twist, seed * 31);
        const b = shot(w, seed % 4, (seed + 1 + (seed % 3)) % 4, kind, (seed % 5) / 4);
        const seat = b.seat;
        run(w, 6, () => b.bounced > 0);
        assert.equal(sqSectorAt(b.x, b.y), seat);
        assert.ok(Math.abs(b.x) <= SQ.half && Math.abs(b.y) <= SQ.half);
      }
});

test("заряд: улюблена вага набирається вдвічі швидше, перетриманий пшикає", () => {
  const w = world();
  const [shit, soldier] = w.kickers;
  w.press(shit, "lead");
  w.press(soldier, "lead");
  run(w, 0.3);
  assert.ok(soldier.charge > shit.charge * 1.7);
  run(w, SQ.charge + SQ.hold);
  assert.equal(soldier.kind, null);
  assert.equal(soldier.misses, 1);
  w.release(soldier);
  assert.equal(soldier.swing, null);
});

test("удар: рука ловить м'яч ще мить після відпускання, чужий м'яч не взяти", () => {
  const w = world();
  const b = shot(w, 0, 1, "lead", 0.3);
  const k = w.kickers[1];
  Object.assign(k, { x: b.f.x1, y: b.f.y1 });
  Object.assign(w.kickers[2], { x: b.f.x1, y: -0.4 });
  w.press(w.kickers[2], "feather");
  w.press(k, "feather");
  run(w, 5, () => b.f.T - b.t < 0.25);
  w.release(k);
  w.release(w.kickers[2]);
  k.joy = { x: -1, y: 0 };
  run(w, 0.4);
  assert.equal(k.hits, 1);
  assert.equal(b.kind, "feather");
  assert.equal(b.seat, 0);
  assert.equal(w.kickers[2].hits, 0);
});

test("вічних розіграшів не буває: на п'ятдесятому ударі жодна вага не летить і півсекунди", () => {
  for (const kind of ["feather", "lead", "spring"] as const)
    for (const [hits, slow] of [
      [0, true],
      [50, false],
    ] as const) {
      const w = world();
      w.hits = hits;
      const b = shot(w, 0, 1, kind, 0.4);
      assert.equal(b.f.T > 0.5, slow, `${kind} ${hits}: ${b.f.T}`);
    }
});

test("навіть четверо безпомилкових гравців колись не встигають", () => {
  const long: number[] = [];
  for (const twist of [null, ...SQ_TWIST_LIST])
    for (let seed = 1; seed <= 12; seed++) {
      const rnd = seeded(seed * 977);
      const w = world(twist, seed * 31);
      const f = run(w, 240, () => {
        for (const k of w.kickers) {
          const b = w.balls.find((x) => x.seat === k.seat);
          if (!b) {
            const c = sqCenter(k.seat);
            const d = Math.hypot(c.x - k.x, c.y - k.y);
            k.joy = d > 0.2 ? { x: (c.x - k.x) / d, y: (c.y - k.y) / d } : { x: 0, y: 0 };
            continue;
          }
          if (!k.kind && !k.swing) w.press(k, (["feather", "lead", "spring"] as const)[Math.floor(rnd() * 3)]);
          if (k.kind && w.canHit(k, b)) {
            const a = rnd() * Math.PI * 2;
            k.joy = { x: Math.cos(a), y: Math.sin(a) };
            w.release(k);
            continue;
          }
          const d = Math.hypot(b.f.x1 - k.x, b.f.y1 - k.y);
          k.joy = d > 0.1 ? { x: (b.f.x1 - k.x) / d, y: (b.f.y1 - k.y) / d } : { x: 0, y: 0 };
        }
      });
      assert.ok(f, `${twist} ${seed}: розіграш не скінчився, ударів ${w.hits}`);
      long.push(w.hits);
    }
  assert.ok(Math.max(...long) < 110, `найдовший ${Math.max(...long)}`);
  console.log("ударів у розіграші безпомилкових:", long.sort((a, b) => a - b).filter((_, i) => i % 9 === 0).join(" "), Math.max(...long));
});

test("подача: не дочекались Короля — м'яч летить сам, з подачі до сусіда не перестрибнути", () => {
  const w = world();
  run(w, SQ.serve + 0.1);
  assert.equal(w.balls[0].held, false);
  assert.equal(w.balls[0].by, 3);
  const w2 = world();
  w2.press(w2.kickers[3], "spring");
  run(w2, 1);
  w2.release(w2.kickers[3]);
  run(w2, 0.1);
  assert.equal(w2.hits, 1);
  assert.ok(w2.balls[0].power < SQ.leap);
});

test("Гімно лишає липку пляму, і в ній грузнеш", () => {
  const w = world();
  const b = shot(w, 0, 1, "lead", 0.3);
  run(w, 5, () => b.bounced > 0);
  assert.equal(w.puddles.length, 1);
  const dist = (stuck: boolean) => {
    const v = world();
    if (stuck) v.puddles.push({ x: 2.5, y: 2.5, left: 8 });
    Object.assign(v.kickers[1], { x: 2.5, y: 2.5, joy: { x: 1, y: 0 } });
    run(v, 0.35);
    return v.kickers[1].x - 2.5;
  };
  assert.ok(dist(false) > dist(true) * 1.4);
});

test("свист із лавки міняє вагу м'яча один раз за політ", () => {
  const w = world();
  const b = shot(w, 0, 1, "lead", 0.3);
  assert.equal(w.boo(), true);
  assert.notEqual(b.kind, "lead");
  assert.equal(w.boo(), false);
});

test("два м'ячі: другий вилітає після третього удару й нікому не зараховується", () => {
  const w = world(null, 5, true);
  shot(w, 0, 1, "feather", 0.5);
  w.hits = 3;
  run(w, 0.05);
  assert.equal(w.balls.length, 2);
  assert.equal(w.balls[1].by, null);
  assert.notEqual(w.balls[1].seat, w.balls[0].seat);
});

function start(n: number, mode = "main", bots = true) {
  const f = fakeContext<SqPublic, SqPrivate>(Array.from({ length: n }, (_, i) => `Г${i}`));
  f.ctx.mode = mode;
  if (bots) f.players.forEach((p) => (p.bot = true));
  const g = new SquareGame(f.ctx);
  g.start();
  return { f, g };
}

test("місця: дітвора з двору добирає четвірку й не отримує балів, корона спершу в гостя", () => {
  const { f } = start(2);
  assert.equal(f.pub.kids.length, 2);
  assert.equal(f.pub.seats.length, 4);
  assert.ok(f.pub.seats[3].startsWith("p"));
  f.until("final");
  assert.ok(Object.keys(f.scores).every((id) => id.startsWith("p")));
});

test("хто не відбив, падає вниз, нижчі піднімаються; з лавкою — вилітає в чергу", () => {
  for (const n of [4, 7]) {
    const { f } = start(n);
    for (let i = 0; i < 5; i++) {
      f.until("point");
      const { seats, bench, point } = f.pub;
      const before = { ...f.scores };
      f.until("ready");
      const s = point!.sector;
      assert.equal(seats[s], point!.loser);
      const rest = seats.filter((id) => id !== point!.loser);
      if (n === 4) assert.deepEqual(f.pub.seats, [point!.loser, ...rest]);
      else {
        assert.deepEqual(f.pub.seats, [bench[0], ...rest]);
        assert.deepEqual(f.pub.bench, [...bench.slice(1), point!.loser]);
      }
      assert.deepEqual(f.scores, before);
      assert.ok(point!.loser === null || (point!.gained[point!.loser] ?? 0) <= 5 * SQ_POINTS.sharp * 2);
      if (seats[3] !== point!.loser) assert.ok(point!.gained[seats[3]] >= SQ_SECTORS[3].pay);
      assert.ok(new Set([...f.pub.seats, ...f.pub.bench]).size === n);
    }
  }
});

test("усі режими доходять до фіналу за розумний час, кадри без NaN", () => {
  for (const [mode, n] of [
    ["main", 3],
    ["double", 5],
    ["secret", 8],
  ] as const) {
    const { f, g } = start(n, mode);
    const t0 = f.ctx.now();
    while (f.pub.phase !== "final") {
      f.advance(700);
      const fr = f.frames.at(-1) as SqFrame;
      assert.ok([...fr.p.flat(), ...fr.b.flat(), ...fr.q.flat(), ...fr.e.flat()].every(Number.isFinite));
      assert.ok(f.ctx.now() - t0 < 14 * 60_000, "надто довго");
    }
    g.dispose();
  }
});

test("«Кіт у мішку»: у кадрі вага прихована, поки м'яч не почав падати", () => {
  const w = world();
  const b = shot(w, 0, 1, "spring", 0.4);
  run(w, 0.1);
  assert.equal(w.frameBalls(true)[0][3], -1);
  assert.equal(w.frameBalls(false)[0][3], SQ_KINDS.indexOf("spring"));
  run(w, 5, () => b.bounced > 0);
  assert.equal(w.frameBalls(true)[0][3], SQ_KINDS.indexOf("spring"));
});

test("телефон: кнопки діють лише у своєму розіграші, лавка свистить раз, сміття не ламає", () => {
  const { f, g } = start(6, "main", false);
  f.until("rally");
  const king = f.pub.seats[3];
  assert.equal(f.priv[king].serve, true);
  for (const junk of [null, 5, {}, { t: "joy", x: "a" }, { t: "hold", k: "plain" }, { t: "hold" }]) g.onAction(king, junk);
  assert.equal(g.world.kicker(king)!.kind, null);
  g.onAction(king, { t: "hold", k: "feather" });
  f.advance(400);
  g.onAction(king, { t: "release" });
  f.advance(60);
  assert.equal(g.world.hits, 1);
  const fan = f.pub.bench[0];
  assert.equal(f.priv[fan].queue, 1);
  g.onAction(fan, { t: "boo" });
  f.advance(40);
  assert.equal(g.world.balls[0].booed, true);
  assert.equal(f.priv[fan].boo, false);
  assert.ok(f.pub.seats.some((id) => f.priv[id].hot));
  // Ніхто не біжить — м'яч падає, і гра йде далі
  f.until("point");
  assert.equal(f.pub.point!.smudge, true);
});

test("ставка лавки, пропуск ведучим, альбатрос", () => {
  const { f, g } = start(6);
  f.until("ready");
  const bet = g.wager()!;
  assert.equal(bet.open, true);
  assert.deepEqual(bet.bettors, f.pub.bench);
  assert.equal(bet.options.length, 4);
  f.until("rally");
  f.advance(3500);
  const plan = g.albatross();
  if (plan) {
    const n = g.world.puddles.length;
    f.advance(ALB_CONTACT_MS);
    if (f.pub.phase === "rally") assert.ok(g.world.puddles.length >= Math.min(4, n));
  }
  if (f.pub.phase === "rally") {
    const seats = f.pub.seats;
    assert.equal(g.hostSkip(), true);
    assert.equal(f.pub.point!.loser, null);
    f.advance(SQ_TIMING.point + 50);
    assert.deepEqual(f.pub.seats, seats);
  }
});
