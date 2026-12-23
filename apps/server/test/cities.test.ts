import { test } from "node:test";
import assert from "node:assert/strict";
import { ALB_CONTACT_MS, CIT, citBoard, citDist, citFirst, citKm, citLetter, whereKm, type CitMode, type CitPrivate, type CitPublic } from "@vechirka/shared";
import { CITIES, cityNamed, cityPool, findCity, spotOf, type City } from "../src/games/cities/atlas.ts";
import { CIT_TIMING, CitiesGame, citTurns } from "../src/games/cities/CitiesGame.ts";
import { areaAt } from "../src/games/where/geo.ts";
import { fakeContext } from "./fakeContext.ts";

test("база: назви українською, координати на місці, відомі міста не рідкісні", () => {
  assert.ok(CITIES.length > 9000);
  assert.ok(cityPool("ukraine").length > 780);
  assert.equal(new Set(CITIES.map((c) => c.name)).size, CITIES.length);
  for (const c of CITIES) {
    assert.match(c.name, /^[А-ЩЬЮЯҐЄІЇ][А-ЩЬЮЯҐЄІЇа-щьюяґєії' -]+$/, c.name);
    assert.ok(Math.abs(c.at[0]) < 80 && Math.abs(c.at[1]) <= 180 && c.rare >= 1 && c.rare <= 4, c.name);
  }
  for (const n of ["Київ", "Париж", "Прага", "Рим", "Токіо", "Лондон", "Варшава", "Нью-Йорк", "Верона", "Закопане"]) assert.equal(cityNamed(n)?.rare, 1, n);
  for (const n of ["Донецьк", "Луцьк", "Хмельницький", "Умань", "Шептицький", "Самар", "Прип'ять", "Кривий Ріг", "Бар", "Чоп", "Яремче"]) assert.equal(cityNamed(n)?.cc, "UA", n);
  // Українські точки лежать у своїх областях (межі на мапі спрощено, тож звіряємо з запасом)
  const lost = cityPool("ukraine").filter((c) => !areaAt("ukraine", c.at, 12));
  assert.deepEqual(lost.map((c) => c.name), []);
  const kyiv = cityNamed("Київ")!;
  assert.ok(Math.abs(whereKm(kyiv.at, cityNamed("Львів")!.at) - 468) < 15);
});

test("база: з кожної назви є куди летіти далі", () => {
  for (const area of ["world", "ukraine"] as const) {
    const pool = cityPool(area);
    const n = new Map<string, number>();
    for (const c of pool) n.set(c.first, (n.get(c.first) ?? 0) + 1);
    const stuck = pool.filter((c) => !citLetter(c.name, null, (ch) => n.get(ch) ?? 0));
    assert.deepEqual(stuck.map((c) => c.name), []);
  }
});

test("літера: м'який знак, «и» та «й» мовчать, рідкісна чи щойно зіграна поступається попередній", () => {
  const many = () => 100;
  assert.deepEqual(citLetter("Київ", null, many), { letter: "в", at: 3, skipped: [] });
  assert.equal(citLetter("Тернопіль", null, many)!.letter, "л");
  assert.equal(citLetter("Черкаси", null, many)!.letter, "с");
  assert.equal(citLetter("Хмельницький", null, many)!.letter, "к");
  assert.equal(citLetter("Єлець", null, many)!.letter, "ц");
  const a = citLetter("Одеса", "а", many)!;
  assert.deepEqual([a.letter, a.at, a.skipped], ["с", 3, [{ ch: "а", why: "again" }]]);
  assert.equal(citLetter("Полтава", null, (ch) => (ch === "а" ? 1 : 50))!.skipped[0].why, "few");
  assert.equal(citLetter("Люблінґ", null, many)!.letter, "г");
  assert.equal(citLetter("Нью-Йорк", null, many)!.letter, "к");
});

test("пошук: регістр, апостроф, дефіс, ґ, описки, старі назви й країни", () => {
  const f = (t: string, l: string, area: "world" | "ukraine" = "world") => findCity(t, area, l, () => true);
  const city = (t: string) => {
    const r = f(t, "я");
    return r.kind === "city" ? r.city.name : r.kind;
  };
  assert.equal(city("нью йорк"), "Нью-Йорк");
  assert.equal(city("КАМ’ЯНСЬКЕ"), "Кам'янське");
  assert.equal(city("камянське"), "Кам'янське");
  assert.equal(city("Грац"), "Ґрац");
  assert.equal(city("Хьюстон"), "Х'юстон");
  assert.deepEqual(f("Г'юстон", "г").kind === "city" && (f("Г'юстон", "г") as { firsts: string[] }).firsts, ["х", "г"]);
  const typo = f("Барселана", "б");
  assert.ok(typo.kind === "maybe" && typo.city.name === "Барселона");
  assert.equal(f("Дніпропетровськ", "д").kind, "old");
  assert.equal(f("Франція", "ф").kind, "country");
  assert.equal(f("Абракадабрівка", "а").kind, "unknown");
  assert.equal(f("ы", "а").kind, "unknown");
});

function game(names: string[], mode: CitMode = "main") {
  const f = fakeContext<CitPublic, CitPrivate>(names);
  f.ctx.mode = mode;
  const g = new CitiesGame(f.ctx);
  g.start();
  /** Вільні міста на поточну літеру */
  const free = () => {
    const was = new Set(f.pub.trail.map((s) => s.name));
    return cityPool(f.pub.area).filter((c) => c.first === f.pub.letter && !was.has(c.name));
  };
  const far = (c: City) => whereKm(f.pub.from!.at, c.at);
  const name = (id: string, text: string) => g.onAction(id, { t: "name", text });
  return { f, g, free, far, name };
}

test("усі летять: рейс видно одразу, назви — на табло, найдорожчий веде далі, однакові ділять бали", () => {
  const { f, g, free, far, name } = game(["А", "Б", "В"]);
  f.until("answer");
  assert.equal(f.pub.round, 1);
  assert.equal(f.pub.twist, null);
  const from = f.pub.from!.name;
  const list = free().sort((a, b) => far(b) - far(a));
  const top = list.find((c) => c.rare === 4)!;
  const near = list.filter((c) => c.rare === 1).pop() ?? list[list.length - 1];
  name("p0", near.name.toUpperCase());
  assert.equal(f.priv.p0.mine!.name, near.name);
  assert.equal(f.pub.ways.length, 1);
  assert.ok(!JSON.stringify(f.pub).includes(`"${near.name}"`), "назва рейсу витекла до табло");
  name("p0", top.name);
  assert.equal(f.priv.p0.mine!.name, near.name, "рейс один");
  name("p1", near.name);
  name("p2", top.name);
  f.advance(CIT_TIMING.grace + 10);
  assert.equal(f.pub.phase, "board");
  const rows = f.pub.rows;
  assert.equal(rows[rows.length - 1].by, "p2");
  assert.ok(rows[rows.length - 1].win && !rows[0].win);
  assert.equal(rows[0].twins, 2);
  for (const r of rows) assert.equal(r.points, r.parts.reduce((a, p) => a + p[1], 0), r.name);
  assert.equal(rows[2].points, citDist(far(top), "world") + CIT.rare[3] + CIT.stamp);
  assert.equal(f.scores.p2, rows[2].points);
  assert.equal(f.pub.from!.name, from, "доки табло рахує, ми ще на старому місці");
  f.advance(citBoard(3).fly + 50);
  assert.equal(f.pub.from!.name, top.name);
  assert.equal(f.pub.trail.length, 2);
  assert.ok(f.pub.visited.includes(spotOf(top, "world")));
  f.until("answer");
  name("p0", near.name);
  assert.ok(["used", "letter"].includes(f.priv.p0.note!.kind));
  g.dispose();
});

test("підказки: чужа літера, описка з підтвердженням, готовий квиток за півціни", () => {
  const { f, g, free, name } = game(["А", "Б"]);
  f.until("answer");
  const L = f.pub.letter;
  name("p0", CITIES.find((c) => c.first !== L && c.rare === 1 && c.name !== f.pub.from!.name)!.name);
  assert.equal(f.priv.p0.note!.kind, "letter");
  name("p0", "Щщщщщщщ");
  assert.equal(f.priv.p0.note!.kind, "unknown");
  g.onAction("p0", { t: "maybe" });
  assert.equal(f.priv.p0.mine, null);
  const c = free().find((x) => x.rare === 1 && x.name.length > 6) ?? free().find((x) => x.name.length > 7)!;
  name("p0", c.name.slice(0, -1) + "ф");
  assert.equal(f.priv.p0.note!.kind, "maybe");
  g.onAction("p0", { t: "maybe" });
  assert.equal(f.priv.p0.mine!.name, f.pub.ways.length ? f.priv.p0.mine!.name : "");
  g.onAction("p1", { t: "help" });
  assert.equal(f.priv.p1.help, null, "зарано");
  f.advance(CIT_TIMING.help + 10);
  g.onAction("p1", { t: "help" });
  assert.equal(f.priv.p1.help!.length, CIT.helpCount);
  for (const t of f.priv.p1.help!) assert.equal(citFirst(t.name), L);
  g.onAction("p1", { t: "ticket", i: 1 });
  assert.ok(f.priv.p1.mine!.half);
  f.until("board");
  const r = f.pub.rows.find((x) => x.by === "p1")!;
  assert.ok(r.parts.some(([l, n]) => l === "готовий квиток" && n < 0));
  g.dispose();
});

test("ніхто не назвав — летить автопілот без балів", () => {
  const { f, g } = game(["А", "Б"]);
  f.until("board");
  assert.equal(f.pub.rows.length, 1);
  assert.equal(f.pub.rows[0].by, null);
  f.until("answer");
  assert.equal(f.pub.trail.length, 2);
  assert.deepEqual(f.scores, {});
  g.dispose();
});

test("птах у двигуні знімає бали й не заводить у мінус", () => {
  const { f, g, free, name } = game(["А", "Б"]);
  f.until("answer");
  assert.equal(g.albatross(), null, "ще ніхто не злетів");
  name("p0", free()[0].name);
  assert.equal(g.albatross()!.el, "cit-seat-p0");
  f.advance(ALB_CONTACT_MS + 10);
  assert.equal(f.pub.bird, "p0");
  f.until("board");
  assert.ok(f.pub.rows[0].parts.some(([l]) => l === "птах у двигуні"));
  assert.ok(f.pub.rows[0].points >= 0);
  g.dispose();
});

test("ланцюжок: пише лише той, чия черга, решта перехоплює, наприкінці бали подвійні", () => {
  const { f, g, free, name } = game(["А", "Б", "В"], "chain");
  f.until("turn");
  const me = f.pub.turn!;
  const [x, y] = f.pub.order.filter((id) => id !== me);
  assert.equal(f.pub.next, f.pub.order[1]);
  name(x, free()[0].name);
  assert.equal(f.pub.phase, "turn", "не твоя черга");
  assert.equal(g.wager()!.open, true);
  assert.ok(!g.wager()!.bettors.includes(me));
  const c = free()[0];
  name(me, c.name);
  assert.equal(f.pub.phase, "landed");
  assert.equal(f.pub.from!.name, c.name);
  assert.ok(f.pub.rows[0].parts.some(([l]) => l === "швидкість"));
  assert.equal(g.wager()!.result!.length, 1);
  f.until("steal");
  const missed = f.pub.missed!;
  assert.equal(missed, f.pub.order[1]);
  name(missed, free()[0].name);
  assert.equal(f.pub.phase, "steal");
  const thief = missed === x ? y : x;
  const before = f.scores[thief] ?? 0;
  name(thief, free()[1].name);
  assert.equal(f.pub.phase, "landed");
  assert.ok(f.scores[thief] > before);
  assert.deepEqual(g.wager()!.result, [], "ставки на перехоплений рейс згоріли");
  for (let i = 0; i < 400 && !f.pub.double; i++) f.advance(1000);
  assert.ok(f.pub.round > citTurns(3) - 3);
  f.until("trip");
  assert.equal(f.pub.trail.length, citTurns(3) + 1);
  f.until("final");
  g.dispose();
});

test("Україна: чужі міста не годяться, маршрут не виходить з країни", () => {
  const { f, g, name } = game(["А", "Б"], "ukraine");
  f.until("answer");
  const alien = CITIES.find((c) => c.cc !== "UA" && c.first === f.pub.letter)!;
  name("p0", alien.name);
  assert.equal(f.priv.p0.note!.kind, "area");
  f.until("final");
  assert.equal(f.pub.trail.length, CIT.rounds + 1);
  for (const s of f.pub.trail) assert.equal(cityNamed(s.name)!.cc, "UA");
  g.dispose();
});

test("баланс: саме лише «якнайдалі» не перемагає завжди, рідкісне близьке місто теж бере раунд", () => {
  let near = 0;
  let total = 0;
  for (const start of ["Київ", "Рим", "Токіо", "Ліма"]) {
    const at = cityNamed(start)!.at;
    const worth = (c: City) => citDist(whereKm(at, c.at), "world") + CIT.rare[c.rare - 1];
    const famousFar = CITIES.filter((c) => c.rare === 1 && whereKm(at, c.at) > 7000).map(worth);
    const pearlsNear = CITIES.filter((c) => c.rare === 4 && whereKm(at, c.at) < 3000 && whereKm(at, c.at) > 1000).map(worth);
    const avg = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
    total++;
    if (avg(pearlsNear) > avg(famousFar)) near++;
  }
  assert.equal(near, total);
  assert.equal(citKm(12345.6), "12\u00a0346\u00a0км");
});
