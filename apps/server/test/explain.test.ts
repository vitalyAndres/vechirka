import { mock, test } from "node:test";
import assert from "node:assert/strict";
import { explainKind, type ExplainView } from "@vechirka/shared";
import { GameClock } from "../src/rooms/clock.ts";
import { Explain } from "../src/rooms/explain.ts";

/** Гра з одним поясненням на 10 с: потім фаза "play" */
function setup(phase = "intro", people = ["a", "b", "c"]) {
  mock.timers.reset();
  mock.timers.enable({ apis: ["setTimeout", "Date"], now: 1000 });
  const clock = new GameClock();
  const log: { view: ExplainView | null; phase: string } = { view: null, phase };
  const explain: Explain = new Explain({
    clock,
    people: () => people,
    publish: (v) => (log.view = v),
    skip: () => {
      explain.skipped();
      clock.skipTo(ends + 1);
    },
  });
  const ends = clock.now() + 10_000;
  clock.schedule(10_000, () => {
    log.phase = "play";
    explain.onPublic("quiz", { phase: "play", timer: { endsAt: clock.now() + 5000 } });
  });
  explain.onPublic("quiz", { phase, timer: { endsAt: ends } });
  const tick = (ms: number) => {
    for (let t = 0; t < ms; t += 100) mock.timers.tick(100);
  };
  return { clock, explain, log, tick, people };
}

test("екрани з поясненнями", () => {
  assert.equal(explainKind("quiz", "intro"), "intro");
  assert.equal(explainKind("golf", "holeIntro"), "round");
  assert.equal(explainKind("sea", "event"), "round");
  assert.equal(explainKind("wheel", "event"), null);
  assert.equal(explainKind("quiz", "question"), null);
  assert.equal(explainKind("quiz", undefined), null);
});

test("ведучий мовчить — гра йде за своїм таймером", () => {
  const { log, tick } = setup();
  assert.deepEqual(log.view, { kind: "intro", held: false, votes: [], need: 2 });
  tick(9900);
  assert.equal(log.phase, "intro");
  tick(200);
  assert.equal(log.phase, "play");
  assert.equal(log.view, null);
});

test("ведучий говорить довше за таймер — чекаємо, а тоді йдемо далі", () => {
  const { log, tick, explain } = setup();
  explain.setVoice(2);
  tick(15_000);
  assert.equal(log.phase, "intro");
  assert.equal(log.view?.held, true);
  // Жарт наостанок на вступі теж дослуховуємо
  explain.setVoice(1);
  tick(1000);
  assert.equal(log.phase, "intro");
  explain.setVoice(0);
  tick(500);
  assert.equal(log.phase, "play");
});

test("перед раундом чекаємо лише пояснення, кнопка — тільки коли гра справді стоїть", () => {
  const { log, tick, explain } = setup("roundIntro");
  assert.equal(JSON.stringify(log.view), "null");
  explain.setVoice(2);
  tick(12_000);
  assert.equal(log.view?.held, true);
  explain.setVoice(1);
  tick(500);
  assert.equal(log.phase, "play");
});

test("половина людей пропускає: і до кінця таймера, і поки ведучий говорить", () => {
  for (const wait of [3000, 14_000]) {
    const { log, tick, explain, clock } = setup();
    explain.setVoice(2);
    tick(wait);
    explain.vote("чужий");
    explain.vote("a");
    explain.vote("a");
    assert.deepEqual(log.view?.votes, ["a"]);
    assert.equal(log.phase, "intro");
    explain.vote("c");
    assert.equal(log.phase, "play");
    assert.equal(clock.paused, false);
    assert.equal(log.view, null);
  }
});

test("хтось вийшов — голосів, що вже є, може вистачити", () => {
  const { log, explain, people } = setup();
  explain.vote("a");
  people.splice(1, 1);
  explain.refresh();
  assert.equal(log.phase, "play");
});

test("пауза й очікування не заважають одне одному; довше хвилини не чекаємо", () => {
  const { log, tick, explain, clock } = setup();
  explain.setVoice(2);
  tick(12_000);
  explain.setPaused(true);
  explain.setVoice(0);
  tick(5000);
  assert.equal(log.phase, "intro");
  explain.setPaused(false);
  tick(500);
  assert.equal(log.phase, "play");
  const s = setup();
  s.explain.setVoice(2);
  s.tick(71_000);
  assert.equal(s.log.phase, "play");
  assert.equal(clock.paused, false);
  mock.timers.reset();
});
