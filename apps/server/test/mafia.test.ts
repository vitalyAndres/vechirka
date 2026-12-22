import { test } from "node:test";
import assert from "node:assert/strict";
import { ALB_CONTACT_MS, isMafia, MAFIA_POINTS, mafiaClueText, mafiaWinner, type MafiaMode, type MafiaPrivate, type MafiaPublic, type MafiaRole } from "@vechirka/shared";
import { MafiaGame, MAFIA_TIMING } from "../src/games/mafia/MafiaGame.ts";
import { mafiaClue, mafiaFake, mafiaSetup } from "../src/games/mafia/setup.ts";
import { fakeContext } from "./fakeContext.ts";

/** Ролі за порядком гравців: p0, p1… */
function setup(roles: MafiaRole[], mode: MafiaMode = "main", events = "") {
  process.env.MAFIA_ROLES = roles.join(",");
  if (events) process.env.MAFIA_EVENTS = events;
  const f = fakeContext<MafiaPublic, MafiaPrivate>(roles.map((_, i) => `Гравець ${i}`));
  const game = new MafiaGame({ ...f.ctx, mode });
  game.start();
  delete process.env.MAFIA_ROLES;
  delete process.env.MAFIA_EVENTS;
  const act = (id: string, a: unknown) => game.onAction(id, a);
  const until = (phase: MafiaPublic["phase"]) => f.until(phase);
  /** Одна ніч з вибором кожного; хто не вказаний — не робить нічого */
  const night = (picks: Record<string, string>, arm: string[] = []) => {
    until("night");
    for (const id of arm) act(id, { type: "arm", on: true });
    for (const [id, target] of Object.entries(picks)) act(id, { type: "pick", target });
    until("dawn");
  };
  const vote = (votes: Record<string, string | null>) => {
    until("vote");
    for (const [id, target] of Object.entries(votes)) act(id, { type: "vote", target });
    until("count");
  };
  return { f, game, act, until, night, vote, notes: (id: string) => f.priv[id].notes };
}

const SIX: MafiaRole[] = ["don", "cop", "doctor", "citizen", "citizen", "citizen"];

test("склад: мафії мало, ролей рівно стільки, скільки гравців", () => {
  let s = 5;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (const mode of ["main", "classic", "wild"] as const)
    for (let n = 4; n <= 8; n++)
      for (let k = 0; k < 40; k++) {
        const r = mafiaSetup(n, mode, rnd);
        assert.equal(r.length, n);
        assert.equal(r.filter(isMafia).length, n >= 7 ? 2 : 1);
        assert.ok(r.includes("cop") || r.includes("watch"), `${mode} ${n}: нема кому шукати`);
        assert.equal(mafiaWinner(r), null);
        if (mode === "classic") assert.ok(r.every((x) => ["don", "goon", "cop", "doctor", "citizen"].includes(x)));
      }
  assert.equal(mafiaWinner(["don", "citizen"]), "mafia");
  assert.equal(mafiaWinner(["cop", "jester"]), "town");
});

test("ролі знає лише власник: у спільному стані їх нема до самого кінця", () => {
  const t = setup(["don", "editor", "cop", "doctor", "watch", "citizen", "citizen"]);
  t.until("roles");
  const hidden = () => {
    const { setup: _s, ...rest } = t.f.pub;
    return JSON.stringify(rest);
  };
  for (const w of ["don", "editor", "cop", "watch"]) assert.ok(!hidden().includes(`"${w}"`), w);
  assert.deepEqual(t.f.priv.p0.mates.map((m) => [m.id, m.role]), [["p1", "editor"]]);
  for (const id of ["p2", "p3", "p5"]) assert.equal(t.f.priv[id].mates.length, 0);
  for (const id of t.f.pub.order) t.act(id, { type: "seen" });
  t.until("night");
  // Уночі видно лише кількість тих, хто впорався
  t.act("p2", { type: "pick", target: "p0" });
  assert.equal(t.f.pub.asleep, 1);
  assert.deepEqual(t.f.pub.done, []);
  assert.ok(!hidden().includes('"cop"'));
  // Кожен мешканець має що натиснути: за тапанням роль не вгадати
  for (const id of t.f.pub.alive) assert.ok(t.f.priv[id].task, id);
  // Рахунок не зраджує успіхів
  t.until("talk");
  assert.deepEqual(t.f.scores, {});
});

test("перша ніч без жертв, Комісар отримує відповідь", () => {
  const t = setup(SIX);
  t.night({ p0: "p1", p1: "p0", p2: "p3" });
  assert.equal(t.f.pub.morning!.victim, null);
  assert.equal(t.f.pub.alive.length, 6);
  assert.deepEqual(t.notes("p1"), [{ night: 1, kind: "check", target: "p0", mafia: true }]);
  assert.deepEqual(t.notes("p0"), [{ night: 1, kind: "scout", target: "p1", active: true }]);
});

test("лікар рятує, а той самий дім двічі поспіль не можна", () => {
  const t = setup(SIX);
  t.night({});
  t.night({ p0: "p4", p2: "p4" });
  assert.equal(t.f.pub.morning!.victim, null);
  assert.equal(t.f.pub.morning!.saved, true);
  t.until("night");
  assert.ok(!t.f.priv.p2.task!.targets.includes("p4"));
  t.night({ p0: "p4", p2: "p4" });
  assert.equal(t.f.pub.morning!.victim, "p4");
  assert.equal(t.f.pub.gone.p4.role, "citizen");
});

test("засув рятує господаря, ліхтарик бачить, хто виходить", () => {
  const t = setup(["don", "cop", "citizen", "citizen", "citizen", "doctor"]);
  const by = (id: string) => ["p2", "p3", "p4"].find((x) => t.f.priv[x].pocket!.id === id)!;
  const [lock, lamp] = [by("lock"), by("lamp")];
  t.night({});
  t.night({ p0: lock, [lamp]: "p0" }, [lock, lamp]);
  assert.equal(t.f.pub.morning!.victim, null);
  assert.equal(t.f.pub.morning!.saved, true);
  assert.deepEqual(t.notes(lock).at(-1), { night: 2, kind: "lock", saved: true });
  assert.deepEqual(t.notes(lamp).at(-1), { night: 2, kind: "lamp", target: "p0", out: true });
  assert.equal(t.f.priv[lock].pocket!.used, true);
  t.until("night");
  t.act(lock, { type: "arm", on: true });
  assert.equal(t.f.priv[lock].pocket!.armed, false, "дрібничка спрацьовує лише раз");
});

test("бармен присипляє Дона, сторож бачить гостей", () => {
  const t = setup(["don", "barman", "watch", "citizen", "citizen", "citizen"]);
  t.night({});
  t.night({ p0: "p3", p1: "p0", p2: "p3" });
  assert.equal(t.f.pub.morning!.victim, null);
  assert.equal(t.f.pub.morning!.saved, false);
  assert.ok(t.notes("p0").some((n) => n.kind === "drunk"));
  assert.deepEqual(t.notes("p2").at(-1), { night: 2, kind: "watch", target: "p3", visitors: [] });
  t.night({ p0: "p3", p1: "p4", p2: "p3" });
  assert.equal(t.f.pub.morning!.victim, "p3");
  assert.deepEqual(t.notes("p2").at(-1), { night: 3, kind: "watch", target: "p3", visitors: ["p0"] });
});

test("мафія не чіпає своїх, вирішує Дон", () => {
  const t = setup(["don", "goon", "cop", "doctor", "citizen", "citizen", "citizen"], "classic");
  t.night({});
  t.until("night");
  assert.equal(t.f.pub.turn, "mafia");
  assert.equal(t.f.priv.p2.task, null, "Комісар ще спить");
  t.act("p0", { type: "pick", target: "p1" });
  assert.equal(t.f.priv.p0.task!.pick, null);
  t.act("p1", { type: "pick", target: "p4" });
  t.act("p0", { type: "pick", target: "p5" });
  assert.equal(t.f.priv.p0.mates[0].pick, "p4");
  t.until("dawn");
  assert.equal(t.f.pub.morning!.victim, "p5");
});

test("«Заплющені очі»: ролі прокидаються по черзі, навіть якщо Лікаря вже нема", () => {
  const t = setup(["don", "goon", "cop", "doctor", "citizen", "citizen", "citizen", "citizen"], "classic");
  const turns = () => {
    const seen: string[] = [];
    t.until("night");
    while (t.f.pub.phase === "night") {
      if (seen.at(-1) !== t.f.pub.turn) seen.push(t.f.pub.turn!);
      if (t.f.pub.turn === "mafia") t.act("p0", { type: "pick", target: "p3" });
      t.f.advance(200);
    }
    return seen;
  };
  assert.deepEqual(turns(), ["mafia", "cop", "doctor"]);
  assert.deepEqual(turns(), ["mafia", "cop", "doctor"]);
  assert.equal(t.f.pub.morning!.victim, "p3");
  assert.deepEqual(turns(), ["mafia", "cop", "doctor"]);
  assert.equal(t.f.pub.morning!.clues.length, 0, "у класиці доказів нема");
});

test("записка жертви з'являється в газеті, а не раніше", () => {
  const t = setup(SIX);
  t.night({});
  t.night({ p0: "p4" });
  assert.ok(t.f.priv.p4.dying);
  t.act("p4", { type: "note", target: "p0" });
  assert.equal(t.f.pub.morning!.note, null);
  t.act("p4", { type: "note", target: "p1" });
  t.until("paper");
  assert.equal(t.f.pub.morning!.note, "p0");
});

test("голосування: більшість виганяє, роль відкривається, бали лише в кінці", () => {
  const t = setup(SIX);
  t.night({ p1: "p0" });
  t.vote({ p0: "p1", p1: "p0", p2: "p0", p3: "p0", p4: null, p5: "p0" });
  assert.equal(t.f.pub.tally!.exiled, "p0");
  assert.deepEqual(t.f.scores, {});
  t.until("exile");
  assert.equal(t.f.pub.gone.p0.role, "don");
  t.until("truth");
  assert.equal(t.f.pub.truth!.winner, "town");
  assert.equal(t.f.scores.p1, MAFIA_POINTS.town + MAFIA_POINTS.check + MAFIA_POINTS.vote + MAFIA_POINTS.night);
  assert.equal(t.f.scores.p4, MAFIA_POINTS.town + MAFIA_POINTS.night);
  assert.equal(t.f.scores.p0, MAFIA_POINTS.night);
  t.until("final");
  assert.ok(t.f.pub.awards.some((a) => a.title === "Нюх" && a.playerId === "p1"));
});

test("рівність: останнє слово, обвинувачені не голосують; знову рівність — нікого", () => {
  const t = setup(SIX);
  t.night({});
  t.vote({ p0: "p1", p1: "p0", p2: "p1", p3: "p0", p4: null, p5: null });
  // 2:2:2 — голоси «Нікого» не переважують
  assert.equal(t.f.pub.tally!.tie, true);
  t.until("plea");
  assert.deepEqual([...t.f.pub.accused].sort(), ["p0", "p1"]);
  t.until("revote");
  t.act("p0", { type: "vote", target: "p1" });
  assert.ok(!t.f.pub.done.includes("p0"));
  t.act("p2", { type: "vote", target: "p3" });
  assert.ok(!t.f.pub.done.includes("p2"), "голосують лише за обвинувачених");
  t.act("p2", { type: "vote", target: "p1" });
  t.act("p3", { type: "vote", target: "p0" });
  t.until("count");
  assert.equal(t.f.pub.tally!.exiled, null);
  t.until("dusk");
  assert.equal(t.f.pub.alive.length, 6);
});

test("дзвоник рахує голос за два, «Нікого» береже місто", () => {
  const t = setup(SIX);
  const bell = ["p3", "p4", "p5"].find((x) => t.f.priv[x].pocket!.id === "bell")!;
  const rest = ["p1", "p2"];
  t.night({});
  t.until("vote");
  t.act(bell, { type: "arm", on: true });
  t.vote({ [bell]: "p0", [rest[0]]: "p2" });
  assert.equal(t.f.pub.tally!.exiled, "p0");
  const u = setup(SIX);
  u.night({});
  u.vote({ p0: "p1", p1: null, p2: null, p3: "p0" });
  assert.equal(u.f.pub.tally!.exiled, null);
  assert.equal(u.f.pub.tally!.tie, false);
});

test("Блазень мріє про вигнання, а гра йде далі", () => {
  const t = setup(["don", "cop", "jester", "doctor", "citizen", "citizen"]);
  t.night({});
  t.vote({ p0: "p2", p1: "p2", p3: "p2" });
  t.until("exile");
  t.until("night");
  t.night({ p0: "p1", p1: "p0" });
  assert.equal(t.f.pub.morning!.victim, "p1");
  t.vote({ p3: "p0", p4: "p0", p5: "p0" });
  t.until("truth");
  assert.equal(t.f.pub.truth!.jester, "p2");
  assert.equal(t.f.scores.p2, MAFIA_POINTS.jester + MAFIA_POINTS.night);
});

test("мафія перемагає, коли її не менше, ніж решти", () => {
  const t = setup(["don", "cop", "citizen", "citizen"]);
  t.night({});
  t.vote({ p0: "p1", p2: "p1" });
  t.night({ p0: "p2" });
  t.until("truth");
  assert.equal(t.f.pub.truth!.winner, "mafia");
  assert.equal(t.f.pub.truth!.log.filter((l) => l.kind === "kill").length, 1);
});

test("докази в газеті правдиві, а брехня Редактора — ні", () => {
  let s = 11;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const alive = ["a", "b", "c", "d", "e", "f", "g"];
  const list: MafiaRole[] = ["don", "editor", "cop", "doctor", "watch", "citizen", "jester"];
  const roles = new Map(alive.map((id, i) => [id, list[i]]));
  const bad = (id: string) => isMafia(roles.get(id));
  const out = new Set(["a", "c", "d"]);
  const kinds = new Set<string>();
  const holds = (c: { kind: string; ids: string[]; n?: number }) => {
    if (c.kind === "among") return c.ids.length === 3 && c.ids.some(bad);
    if (c.kind === "boots") return out.has(c.ids[0]);
    if (c.kind === "diff") return bad(c.ids[0]) !== bad(c.ids[1]);
    if (c.kind === "same") return bad(c.ids[0]) === bad(c.ids[1]);
    if (c.kind === "safe") return c.ids.some((id) => !bad(id));
    return c.n === out.size;
  };
  for (let i = 0; i < 400; i++) {
    const c = mafiaClue({ alive, roles, out, seen: new Set(), rnd })!;
    kinds.add(c.kind);
    assert.equal(new Set(c.ids).size, c.ids.length);
    assert.ok(holds(c), JSON.stringify(c));
    const t = mafiaClueText(c, (x) => x.toUpperCase());
    assert.ok(t.title && t.text);
    const fake = mafiaFake("f", { alive, roles, out, seen: new Set(), rnd });
    assert.ok(fake.ids.includes("f"));
    assert.ok(!holds(fake), JSON.stringify(fake));
  }
  assert.ok(kinds.size >= 5);
});

test("Редактор друкує брехню раз за гру", () => {
  const t = setup(["don", "editor", "cop", "doctor", "watch", "citizen", "citizen", "citizen"]);
  t.until("night");
  t.act("p1", { type: "smear", target: "p0" });
  assert.equal(t.f.priv.p1.smear!.target, null, "на своїх не пишемо");
  t.act("p1", { type: "smear", target: "p5" });
  t.until("paper");
  assert.ok(t.f.pub.morning!.clues.some((c) => c.ids.includes("p5")));
  assert.equal(t.f.priv.p1.smear!.left, false);
  assert.ok(!JSON.stringify(t.f.pub).includes("fake\":"), "про брехню дізнаються лише в кінці");
  t.until("night");
  t.act("p1", { type: "smear", target: "p6" });
  assert.equal(t.f.priv.p1.smear!.target, null);
});

test("привид стукає в шибку або дізнається правду, але не все разом", () => {
  const t = setup(SIX);
  t.night({});
  t.night({ p0: "p4" });
  t.until("night");
  assert.equal(t.f.priv.p4.ghost!.roles, null);
  t.act("p4", { type: "pick", target: "p0" });
  t.act("p4", { type: "haunt", target: "p0" });
  t.until("dawn");
  assert.equal(t.f.pub.morning!.knock, "p0");
  t.act("p4", { type: "peek" });
  assert.equal(t.f.priv.p4.ghost!.roles!.p0, "don");
  t.until("night");
  t.act("p4", { type: "haunt", target: "p0" });
  assert.equal(t.f.priv.p4.ghost!.haunt, null);
});

test("розмова: підозри, заяви й дострокове голосування", () => {
  const t = setup(SIX);
  t.night({});
  t.until("talk");
  t.act("p1", { type: "point", target: "p0", why: "proof" });
  t.act("p2", { type: "point", target: "p2" });
  t.act("p1", { type: "claim", role: "cop" });
  t.act("p2", { type: "claim", role: "barman" });
  assert.deepEqual(t.f.pub.points, [{ by: "p1", target: "p0", why: "proof" }]);
  assert.deepEqual(t.f.pub.claims, { p1: "cop" });
  for (const id of ["p0", "p1", "p2"]) t.act(id, { type: "ready" });
  t.f.advance(MAFIA_TIMING.after * 3);
  assert.equal(t.f.pub.phase, "talk", "половини замало");
  t.act("p3", { type: "ready" });
  t.f.advance(MAFIA_TIMING.after * 3);
  assert.equal(t.f.pub.phase, "vote");
});

test("події божевільного міста: маскарад ховає імена, відкрите голосування — ні", () => {
  const m = setup(SIX, "wild", "masks");
  m.night({});
  m.vote({ p1: "p0", p2: "p3" });
  assert.ok(m.f.pub.tally!.votes.every((v) => v.by === ""));
  const o = setup(SIX, "wild", "open");
  o.night({});
  o.until("vote");
  o.act("p1", { type: "vote", target: "p0" });
  assert.deepEqual(o.f.pub.tally!.votes, [{ by: "p1", target: "p0", weight: 1 }]);
  const x = setup(SIX, "wild", "extra");
  x.night({ p0: "p1", p1: "p2" });
  x.until("paper");
  assert.equal(x.f.pub.morning!.clues.length, 2);
});

test("хто вийшов з кімнати, той виїжджає з міста; Дон утік — місто перемогло", () => {
  const t = setup(SIX);
  t.until("night");
  t.f.players.splice(0, 1);
  t.game.onConnectionChange();
  assert.equal(t.f.pub.gone.p0.how, "left");
  t.until("truth");
  assert.equal(t.f.pub.truth!.winner, "town");
  assert.equal(t.f.scores.p0, undefined);
});

test("ставка привидів і Западліст, що краде час", () => {
  const t = setup(SIX);
  t.night({});
  t.until("talk");
  assert.equal(t.game.wager(), null);
  const before = t.f.pub.timer!.endsAt;
  const plan = t.game.albatross();
  assert.equal(plan!.el, "mafia-clock");
  t.f.advance(ALB_CONTACT_MS + 10);
  assert.ok(t.f.pub.timer!.endsAt < before);
  t.night({ p0: "p4" });
  t.until("talk");
  const w = t.game.wager()!;
  assert.deepEqual(w.bettors, ["p4"]);
  assert.equal(w.open, true);
  t.vote({ p1: "p0", p2: "p0", p3: "p0" });
  assert.equal(t.game.wager()!.result, null, "ще лічать");
  t.until("exile");
  assert.deepEqual(t.game.wager()!.result, ["p0"]);
});
