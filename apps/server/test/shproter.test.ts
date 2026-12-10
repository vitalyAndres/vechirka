import { test } from "node:test";
import assert from "node:assert/strict";
import {
  SH_NORMAL,
  SH_POINTS,
  SH_WANDS,
  SH_WAND_BY_ID,
  applyWand,
  curseCount,
  describeChange,
  getGame,
  totalCurses,
  wandTargets,
  type ShForm,
  type ShPublic,
} from "@vechirka/shared";
import { SH_LESSONS, SH_SPARE_ROUNDS, SH_TIMING, ShproterGame, dealWands, scramble, scrambleRounds } from "../src/games/shproter/ShproterGame.ts";
import { fakeContext } from "./fakeContext.ts";

function rng(seed: number) {
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
}

const BODIES = ["human", "frog", "sprat", "cat"] as const;
const HATS = ["none", "pumpkin", "cake", "teapot"] as const;
const COLORS = ["none", "green", "gold"] as const;
const SIZES = ["normal", "tiny", "giant"] as const;

function randomForms(ids: string[], random: () => number): Record<string, ShForm> {
  const p = <T,>(a: readonly T[]) => a[Math.floor(random() * a.length)];
  return Object.fromEntries(ids.map((id) => [id, { body: p(BODIES), hat: p(HATS), color: p(COLORS), size: p(SIZES), flip: random() < 0.5 }]));
}

test("паличок багато, назви й ідентифікатори унікальні, гра в каталозі", () => {
  assert.ok(SH_WANDS.length >= 30);
  assert.equal(new Set(SH_WANDS.map((w) => w.id)).size, SH_WANDS.length);
  assert.equal(new Set(SH_WANDS.map((w) => w.name)).size, SH_WANDS.length);
  assert.ok(SH_WANDS.filter((w) => w.involutive).length >= 25);
  const info = getGame("shproter");
  assert.ok(info?.available);
  assert.match(info!.description, new RegExp(String(SH_WANDS.length)));
});

test("«заплутувальні» палички справді скасовують самі себе з будь-якого стану", () => {
  const ids = ["a", "b", "c", "d"];
  const random = rng(7);
  for (let i = 0; i < 400; i++) {
    const forms = randomForms(ids, random);
    for (const w of SH_WANDS.filter((x) => x.involutive)) {
      const caster = ids[i % ids.length];
      for (const target of wandTargets(w, caster, ids).concat(w.target === "none" ? [null as never] : [])) {
        const twice = applyWand(applyWand(forms, w, caster, target, "a"), w, caster, target, "a");
        assert.deepEqual(twice, forms, `${w.id} ${caster}→${target}`);
      }
    }
  }
});

test("помічники: копія, «як перший», дзеркало, антизакляття", () => {
  const frog: ShForm = { ...SH_NORMAL, body: "frog", hat: "cake" };
  const forms = { a: { ...SH_NORMAL }, b: frog, c: { ...SH_NORMAL, flip: true } };
  assert.deepEqual(applyWand(forms, SH_WAND_BY_ID.copy, "a", "b", "a").b, SH_NORMAL);
  assert.deepEqual(applyWand(forms, SH_WAND_BY_ID.likeFirst, "c", "b", "a").b, SH_NORMAL);
  assert.deepEqual(applyWand(forms, SH_WAND_BY_ID.mirror, "a", "b", "a").a, frog);
  const anti = applyWand(forms, SH_WAND_BY_ID.anti, "a", "b", "a").b;
  assert.equal(curseCount(anti), 1);
  assert.equal(anti.body, "human");
  // Перемикач не діє на інше закляття тієї ж риси
  assert.deepEqual(applyWand(forms, SH_WAND_BY_ID.sprat, "a", "b", "a"), forms);
  assert.deepEqual(describeChange(SH_NORMAL, frog), ["стає жабою", "отримує на голову торт"]);
  assert.deepEqual(describeChange(frog, SH_NORMAL), ["знову людина", "скидає торт"]);
});

test("заплутування завжди розв'язне: зворотний порядок чар повертає всіх до норми", () => {
  for (let n = 3; n <= 8; n++) {
    for (let s = 1; s <= 60; s++) {
      const random = rng(s * 31 + n);
      const ids = Array.from({ length: n }, (_, i) => `p${i}`);
      const wands = dealWands(ids, random);
      assert.equal(new Set(Object.values(wands)).size, n, "палички різні");
      const helpers = Object.values(wands).filter((w) => !SH_WAND_BY_ID[w].involutive).length;
      assert.ok(helpers <= Math.floor(n / 3));
      for (const lesson of [1, 2, 3]) {
        const rounds = scrambleRounds(lesson, n);
        const { forms, steps } = scramble(ids, wands, rounds, random);
        assert.ok(totalCurses(forms) >= 2, "є що розчакловувати");
        let f = forms;
        for (const st of [...steps].reverse()) f = applyWand(f, SH_WAND_BY_ID[st.wand], st.caster, st.target, ids[0]);
        assert.equal(totalCurses(f), 0);
        // Кожен «заплутувач» чаклує рівно раз за раунд — отже, зворотний порядок вкладається в rounds раундів
        const casters = ids.filter((id) => SH_WAND_BY_ID[wands[id]].involutive);
        assert.equal(steps.length, casters.length * rounds);
      }
    }
  }
});

function setup(names = ["Оля", "Петро", "Марта", "Ярема"]) {
  const f = fakeContext<ShPublic, unknown>(names);
  const game = new ShproterGame(f.ctx);
  game.start();
  return { f, game };
}

test("урок проходиться гарантованим розв'язком; бонус за запасні раунди; бали за зняті закляття", () => {
  const { f, game } = setup();
  assert.equal(f.pub.phase as string, "intro");
  f.until("lesson");
  assert.equal(f.pub.lesson, 1);
  assert.ok(totalCurses(f.pub.forms) > 0);
  assert.equal(f.pub.rounds, f.pub.par + SH_SPARE_ROUNDS);
  f.until("cast");
  const plan = game.solution();
  const before = { ...f.scores };
  for (const round of plan) {
    if (f.pub.phase !== "cast") break;
    for (const st of round) game.onAction(st.caster, { t: "cast", target: st.target });
    for (const p of f.players) if (!f.pub.acted.includes(p.id) && f.pub.phase === "cast") game.onAction(p.id, { t: "pass" });
    f.advance(SH_TIMING.allDone + 10);
  }
  f.until("cleared");
  assert.equal(totalCurses(f.pub.forms), 0);
  assert.ok(f.pub.result?.cleared);
  const spare = f.pub.rounds - f.pub.result!.roundsUsed;
  assert.equal(f.pub.result!.bonus, SH_POINTS.clear + spare * SH_POINTS.spareRound);
  const earned = f.players.reduce((s, p) => s + (f.scores[p.id] ?? 0) - (before[p.id] ?? 0), 0);
  assert.ok(earned >= f.pub.result!.bonus * f.players.length + SH_POINTS.perCurse, "чарівники отримали бали за зняті закляття");
  assert.ok(f.pub.events.length > 0);
  assert.equal(f.pub.cleared, 1);
});

test("нерозв'язаний урок — «failed», далі наступний урок і фінал з нагородами", () => {
  const { f } = setup(["Оля", "Петро", "Марта"]);
  for (let l = 1; l <= SH_LESSONS.length; l++) {
    f.until("cast");
    assert.equal(f.pub.lesson, l);
    f.until("failed");
    assert.equal(f.pub.result?.cleared, false);
    assert.equal(f.pub.result?.bonus, 0);
  }
  f.until("final");
  assert.ok(Object.values(f.pub.forms).every((x) => curseCount(x) === 0), "на фіналі всіх розчакловано");
});

test("підказка кришталевої кулі, «Ой, не те!», відскок і захист від чужих дій", () => {
  const { f, game } = setup();
  f.until("cast");
  // Чари не своєю ціллю чи двічі за раунд — ігноруються
  const [a, b] = f.players;
  const wandA = SH_WAND_BY_ID[f.pub.wands[a.id]];
  game.onAction("чужий", { t: "pass" });
  game.onAction(a.id, { t: "cast", target: "нема-такого" });
  assert.equal(f.pub.acted.length, 0);
  assert.equal(f.pub.hint as unknown, null);
  f.advance(SH_TIMING.hint + 10);
  if (f.pub.hint) {
    assert.ok(f.pub.hint.gain > 0);
    const curses = totalCurses(f.pub.forms);
    game.onAction(f.pub.hint.caster, { t: "cast", target: f.pub.hint.target });
    assert.equal(totalCurses(f.pub.forms), curses - (f.pub.events.at(-1)!.delta));
  }
  // «Ой, не те!» повертає стан перед останніми чарами
  const snapshot = structuredClone(f.pub.forms);
  const caster = f.players.find((p) => !f.pub.acted.includes(p.id) && p.id !== b.id)!;
  const w = SH_WAND_BY_ID[f.pub.wands[caster.id]];
  const targets = wandTargets(w, caster.id, f.players.map((p) => p.id));
  game.onAction(caster.id, { t: "cast", target: targets[0] ?? null });
  const changed = JSON.stringify(f.pub.forms) !== JSON.stringify(snapshot);
  (game as unknown as { wands: Record<string, string> }).wands[b.id] = "undo";
  if (!f.pub.acted.includes(b.id) && f.pub.phase === "cast") {
    game.onAction(b.id, { t: "cast", target: null });
    if (changed) assert.deepEqual(f.pub.forms, snapshot);
    assert.equal(f.pub.events.at(-1)!.wand, "undo");
  }
  void wandA;
});
