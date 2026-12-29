import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { SING, SING_POINTS, singSpec, type SingPrivate, type SingPublic, type SingSongData } from "@vechirka/shared";
import { ContentStore } from "../src/content/store.ts";
import { singArtists, singBones, singMatch, singTitles } from "../src/games/sing/match.ts";
import { SING_TIMING, SingGame, singGame } from "../src/games/sing/SingGame.ts";
import { SING_CLASSIC, SING_HITS, SING_SONGS, singSeed, singSongs, type SingSong } from "../src/games/sing/songs.ts";
import { fakeContext } from "./fakeContext.ts";

const song = (id: string) => SING_SONGS.find((s) => s.id === id)!;

function setup(n: number, mode = "full", bots = 0) {
  const c = fakeContext<SingPublic, SingPrivate>(Array.from({ length: n }, (_, i) => `Гравець ${i}`));
  c.ctx.mode = mode;
  c.players.slice(n - bots).forEach((p) => (p.bot = true));
  const g = new SingGame(c.ctx);
  g.start();
  const act = (id: string, a: object) => g.onAction(id, a);
  /** Яка пісня зараз: за рядком на екрані */
  const now = () => SING_SONGS.find((s) => (c.pub.act === "paper" ? s.doc?.lines : s.say)?.[0] === c.pub.lines[0])!;
  const guess = (id: string, v: string) => act(id, { t: "guess", n: c.pub.song, v });
  return { c, g, act, now, guess };
}

test("пісні: рядки є, короткі, без назви в перших двох і без подвійних id", () => {
  assert.equal(new Set(SING_SONGS.map((s) => s.id)).size, SING_SONGS.length);
  for (const s of SING_SONGS) {
    assert.ok(s.say || s.doc, s.id);
    for (const l of [...(s.say ?? []), ...(s.doc?.lines ?? [])]) assert.ok(l.length >= 8 && l.length <= 118, `${s.id}: ${l.length} «${l}»`);
    // Рядок мовою перекладу, а не оригіналу
    if (s.say) assert.ok(s.say.every((l) => (s.lang === "en" ? /[а-яіїєґ]/i.test(l) && !/[a-z]{3}/i.test(l) : !/[а-яіїєґ]/i.test(l))), s.id);
    for (const l of [...(s.say ?? []), ...(s.doc?.lines ?? []).slice(0, 2)]) assert.notEqual(singMatch(l, s), "title", `${s.id}: «${l}» видає назву`);
  }
  // Те, що грає за замовчуванням, сучасне, і його вистачає на багато вечорів
  assert.ok(SING_HITS.every((s) => !s.year || s.year >= 2010));
  assert.ok(SING_CLASSIC.every((s) => !s.year || s.year < 2010));
  assert.ok(SING_HITS.filter((s) => s.lang === "en" && s.say).length >= 80);
  assert.ok(SING_HITS.filter((s) => s.lang === "uk" && s.say).length >= 24);
  assert.ok(SING_HITS.filter((s) => s.lang === "uk" && s.doc).length >= 45);
});

test("без адмінки грають самі хіти, класика не трапляється", () => {
  const old = new Set(SING_CLASSIC);
  for (const mode of ["full", "en", "uk", "short"])
    for (let k = 0; k < 6; k++) {
      const { c, now } = setup(2, mode);
      for (let i = 0; i < 20_000 && c.pub.phase !== "final"; i++) {
        if (c.pub.phase === "song") assert.ok(!old.has(now()), now().title);
        c.advance(1000);
      }
      assert.equal(c.pub.phase, "final");
    }
});

test("жодна назва не зараховується за іншу пісню, а виконавець — за назву", () => {
  for (const a of SING_SONGS) {
    for (const t of singTitles(a)) assert.equal(singMatch(t, a), "title", `${a.id}: ${t}`);
    for (const b of SING_SONGS) {
      if (a === b) continue;
      for (const t of singTitles(b)) assert.notEqual(singMatch(t, a), "title", `«${t}» (${b.id}) сходить за ${a.id}`);
    }
    for (const w of singArtists(a)) assert.equal(singMatch(w, a), "by", `${a.id}: ${w}`);
  }
});

test("пишуть як чують", () => {
  for (const [id, v] of [
    ["bohemian", "bohemian rapsody"], ["bohemian", "богемська рапсодія"], ["bohemian", "queen bohemian rhapsody"], ["hotelcal", "Готель Каліфорнія"], ["hotelcal", "hotel kalifornia"], ["smooth", "смуз кримінал"],
    ["wannabe", "ванна бі"], ["nevergonna", "never gonna give you up"], ["poker", "покерфейс"], ["ymca", "ymca"], ["blue", "блу"], ["chervonaruta", "chervona ruta"], ["pidmanula", "ти ж мене підманула"], ["stefania", "стефания"],
    ["shchedryk", "Carol of the bells"], ["rozpriahaite", "розпрягайте хлопці коні"], ["dogs", "who let the dogs out"], ["gimme", "gimme gimme gimme"], ["zukraiiny", "Доброго вечора ми з України!"],
  ] as const)
    assert.equal(singMatch(v, song(id)), "title", `${v} ~ ${id}`);
  assert.equal(singMatch("квін", song("bohemian")), "by");
  assert.equal(singMatch("океан ельзи", song("obiymy")), "by");
  assert.equal(singMatch("Парасолька", song("umbrella")), "translated");
  assert.equal(singMatch("imagine dragons", song("imagine")), "miss");
  assert.equal(singMatch("Рука й серце", song("umbrella")), "miss");
  assert.equal(singMatch("червона калина", song("chervonaruta")) === "title", false);
  assert.equal(singMatch("", song("hello")), "miss");
  assert.equal(singBones("Livin' on a Prayer"), "L____' o_ a P_____");
  assert.equal(singBones("Ти ж мене підманула"), "Т_ ж м___ п________");
});

test("рядки відкриваються по одному, назви до відповіді ніде нема, бали тануть", () => {
  const { c, now, guess } = setup(4);
  c.until("song");
  assert.equal(c.pub.lines.length, 1);
  assert.equal(c.pub.answer, null);
  const s = now();
  assert.ok(!JSON.stringify(c.pub).includes(s.title));
  guess("p0", s.title);
  assert.equal(c.priv.p0.got, SING_POINTS.steps[0] + SING_POINTS.first);
  while (c.pub.step < 1) c.advance(500);
  assert.equal(c.pub.lines.length, 2);
  guess("p1", s.title);
  assert.equal(c.scores.p1, SING_POINTS.steps[1]);
  while (c.pub.step < SING.lines) c.advance(500);
  assert.equal(c.pub.lines.length, SING.lines);
  assert.equal(c.pub.bones, singBones(s.title));
  guess("p2", s.title);
  assert.equal(c.scores.p2, SING_POINTS.steps[3]);
  c.until("reveal");
  assert.equal(c.pub.answer!.title, s.title);
  assert.equal(c.scores.p3 ?? 0, 0);
});

test("хиба коштує паузи, показується наприкінці, а виконавець дає додаткові бали раз", () => {
  const { c, g, act, now, guess } = setup(3, "en");
  c.until("song");
  const s = now();
  guess("p0", "Пісня про мого кота");
  assert.equal(c.priv.p0.note!.kind, "miss");
  guess("p0", s.title);
  assert.equal(c.priv.p0.got, null);
  c.advance(SING_TIMING.cool + 10);
  guess("p0", s.title);
  assert.ok(c.priv.p0.got);
  assert.equal(c.pub.wrong.length, 0);
  if (s.by) {
    const before = c.scores.p0;
    guess("p0", s.by);
    guess("p0", s.by);
    assert.equal(c.scores.p0, before + SING_POINTS.by);
    assert.ok(c.pub.hits[0].by);
  }
  // Стара пісня й сміття нічого не роблять
  const was = JSON.stringify(c.scores);
  for (const a of [{ t: "guess", n: 0, v: s.title }, { t: "guess", n: c.pub.song, v: 5 }, { t: "guess" }, { t: "sing", n: c.pub.song }, { t: "grade", v: 3 }]) act("p1", a);
  g.onAction("p1", null);
  g.onAction("хтось", { t: "guess", n: c.pub.song, v: s.title });
  assert.equal(JSON.stringify(c.scores), was);
  c.until("reveal");
  assert.deepEqual(c.pub.wrong.map((w) => w.text), ["Пісня про мого кота"]);
});

test("усі просять далі — підказка раніше; усі вгадали — одразу відповідь", () => {
  const { c, act, now, guess } = setup(3);
  c.until("song");
  act("p0", { t: "next", n: 1 });
  act("p1", { t: "next", n: 1 });
  c.advance(SING_TIMING.soon + 50);
  assert.equal(c.pub.step, 0);
  act("p2", { t: "next", n: 1 });
  c.advance(SING_TIMING.soon + 50);
  assert.equal(c.pub.step, 1);
  assert.deepEqual(c.pub.next, []);
  const s = now();
  for (const id of ["p0", "p1", "p2"]) guess(id, s.title);
  // Виконавця ще можна дописати, але якщо всі відмовились, не чекаємо
  for (const id of ["p0", "p1", "p2"]) act(id, { t: "next", n: 1 });
  c.advance(SING_TIMING.soon + 50);
  assert.equal(c.pub.phase, "reveal");
});

test("спів: лише хто вгадав, оцінюють решта, не більше двох разів", () => {
  const { c, act, now, guess } = setup(3);
  let sung = 0;
  for (let n = 1; n <= 3; n++) {
    while (!(c.pub.phase === "song" && c.pub.song === n)) c.advance(250);
    guess("p0", now().title);
    c.until("reveal");
    act("p1", { t: "sing", n });
    assert.equal(c.pub.phase, "reveal");
    const may = c.priv.p0.canSing;
    assert.equal(may, n <= SING.sings);
    act("p0", { t: "sing", n });
    if (!may) continue;
    sung++;
    assert.equal(c.pub.phase, "reveal");
    assert.deepEqual(c.pub.volunteers, []);
    c.advance(SING_TIMING.walk + 10);
    assert.equal(c.pub.phase, "sing");
    assert.equal(c.pub.singer, "p0");
    act("p1", { t: "grade", v: 3 });
    assert.deepEqual(c.pub.graded, []);
    c.advance(SING_TIMING.ear + 10);
    const was = c.scores.p0;
    act("p0", { t: "grade", v: 3 });
    act("p1", { t: "grade", v: 3 });
    act("p2", { t: "grade", v: 9 });
    act("p2", { t: "grade", v: 1 });
    c.advance(SING_TIMING.soon + 20);
    assert.equal(c.pub.phase, "clap");
    assert.equal(c.pub.clap!.points, 100);
    assert.equal(c.scores.p0, was + 100);
  }
  assert.equal(sung, 2);
});

test("остання дія подвійна, мови в ній чергуються, пісні за гру не повторюються", () => {
  const { c, now, guess } = setup(2);
  const seen: string[] = [];
  const langs: string[] = [];
  for (let n = 1; n <= 12; n++) {
    while (!(c.pub.phase === "song" && c.pub.song === n)) c.advance(250);
    const s = now();
    seen.push(s.id);
    if (c.pub.act === "paper") {
      langs.push(s.lang);
      assert.ok(c.pub.kind);
      guess("p0", s.title);
      assert.equal(c.priv.p0.got, (SING_POINTS.steps[0] + SING_POINTS.first) * 2);
    } else assert.equal(s.lang, c.pub.act === "literal" ? "en" : "uk");
  }
  assert.equal(new Set(seen).size, 12);
  assert.ok(langs.every((l, i) => !i || l !== langs[i - 1]));
  c.until("final");
  assert.ok(c.pub.awards.length);
});

for (const mode of ["full", "short", "en", "uk"])
  test(`самі боти дограють «${mode}»`, () => {
    const { c } = setup(5, mode, 5);
    for (let i = 0; i < 8000 && c.pub.phase !== "final"; i++) c.advance(250);
    assert.equal(c.pub.song, c.pub.songs);
    const lib = singGame.library!({ mode, adult: false, stored: () => [] });
    for (const k of c.ctx.usedContent) assert.ok(lib.includes(k), k);
  });

const data = (o: Partial<SingSongData>): SingSongData => ({ ...singSeed(song("bohemian")).data, ok: [], who: [], tr: "", ...o });
const lone = (id: string, o: Partial<SingSongData>) => ({ id, data: data({ title: `Пісня ${id}`, by: "", ...o }) });

test("набори адмінки: вбудовані пісні проходять перевірку й повертаються без втрат", () => {
  const items = SING_SONGS.map((s) => {
    const { id, data } = singSeed(s);
    const v = singSpec.validate(data as unknown as Record<string, unknown>);
    assert.ok(v.ok, `${s.id}: ${v.ok ? "" : v.error}`);
    return { id, data: v.data };
  });
  const back = singSongs(items);
  const flat = (s: SingSong) => JSON.stringify(singSeed(s).data);
  back.forEach((s, i) => {
    assert.equal(s.id, SING_SONGS[i].id);
    for (const t of singTitles(SING_SONGS[i])) assert.equal(singMatch(t, s), "title", s.id);
    assert.equal(flat(s).slice(0, 60), flat(SING_SONGS[i]).slice(0, 60));
    assert.deepEqual([s.say, s.doc], [SING_SONGS[i].say, SING_SONGS[i].doc]);
  });
  assert.equal(singSongs([]), SING_HITS);
});

test("перевірка пісні: чого бракує, те й названо", () => {
  const bad = (o: object) => {
    const v = singSpec.validate({ ...data({}), ...o } as Record<string, unknown>);
    return v.ok ? "" : v.error;
  };
  assert.equal(bad({}), "");
  assert.match(bad({ lang: "fr" }), /Мова/);
  assert.match(bad({ title: " " }), /назву/);
  assert.match(bad({ year: "75" }), /Рік/);
  assert.match(bad({ say2: "" }), /три/);
  assert.match(bad({ doc3: "" }), /папірця/);
  assert.match(bad({ say1: "", say2: "", say3: "", kind: "", doc1: "", doc2: "", doc3: "" }), /нема чого/);
  assert.match(bad({ say3: "І тут bohemian rhapsody лунає на все горло" }), /містить назву/);
  assert.equal(bad({ kind: "", doc1: "", doc2: "", doc3: "" }), "");
});

test("гра бере лише пісні з адмінки; мало пісень — коротша програма без порожніх дій", () => {
  const run = (items: { id: string; data: SingSongData }[], mode: string) => {
    const c = fakeContext<SingPublic, SingPrivate>(["А", "Б"], items);
    c.ctx.mode = mode;
    c.players.forEach((p) => (p.bot = true));
    new SingGame(c.ctx).start();
    const titles = new Set<string>();
    const acts = new Set<string>();
    for (let i = 0; i < 9000 && c.pub.phase !== "final"; i++) {
      c.advance(250);
      if (c.pub.answer) titles.add(c.pub.answer.title);
      if (c.pub.phase === "song") acts.add(c.pub.act);
    }
    assert.equal(c.pub.phase, "final");
    assert.equal(c.pub.song, c.pub.songs);
    assert.equal(titles.size, c.pub.songs);
    return { titles, acts: [...acts], songs: c.pub.songs, c };
  };
  const own = Array.from({ length: 5 }, (_, i) => lone(`own${i}`, {}));
  // П'ять світових: на дві дії, українська зникає
  const few = run(own, "full");
  assert.deepEqual(few.acts, ["literal", "paper"]);
  assert.equal(few.songs, 5);
  assert.ok([...few.titles].every((t) => own.some((o) => o.data.title === t)));
  // Режим «українські», а ввімкнено лише світові: граємо те, що є
  assert.equal(run(own, "uk").songs, 5);
  assert.equal(run([lone("one", { kind: "", doc1: "", doc2: "", doc3: "" })], "short").songs, 1);
  const lib = singGame.library!({ mode: "uk", adult: false, stored: () => [], items: <T,>() => own as { id: string; data: T }[] });
  assert.deepEqual(lib, own.map((o) => `sing:${o.id}`));
});

test("власна пісня відомого гурту: виконавця впізнають і кирилицею", () => {
  const c = fakeContext<SingPublic, SingPrivate>(["А", "Б"], [lone("rgg", { title: "Radio Ga Ga", by: "Queen" })]);
  const g = new SingGame(c.ctx);
  g.start();
  c.until("song");
  g.onAction("p0", { t: "guess", n: 1, v: "квін" });
  assert.equal(c.priv.p0.by, true);
  g.onAction("p1", { t: "guess", n: 1, v: "bohemian rhapsody" });
  assert.equal(c.priv.p1.note!.kind, "miss");
  g.onAction("p0", { t: "guess", n: 1, v: "радіо ґа ґа" });
  assert.ok(c.priv.p0.got);
});

test("сховище: хіти ввімкнено, класику вимкнено, чернетка в гру не йде", () => {
  const s = new ContentStore(":memory:");
  const packs = s.listPacks("sing");
  assert.deepEqual(packs.map((p) => [p.title, p.enabled]), [["Світові хіти", true], ["Українські хіти", true], ["Світова класика", false], ["Українська класика й народні", false]]);
  const [world, ours, old] = packs;
  assert.equal(world.counts.approved + ours.counts.approved, SING_HITS.length);
  const play = () => singSongs(s.gameContent<SingSongData>("sing", false));
  assert.equal(play().length, SING_HITS.length);
  s.updatePack(ours.id, { enabled: false });
  s.setStatus(["sg-flowers"], "draft");
  const live = play();
  assert.equal(live.length, world.counts.approved - 1);
  assert.ok(live.every((x) => x.lang === "en" && x.id !== "flowers"));
  const dup = s.createItem(world.id, data({ title: "shape  of you!", by: "ED SHEERAN" }) as unknown as Record<string, unknown>, "approved", "manual");
  assert.deepEqual(dup, { ok: false, error: "Така пісня вже є" });
  // Маленький набір 18+ не витісняє решти
  const night = s.createPack({ game: "sing", title: "18+", adult: true });
  assert.ok(s.createItem(night.id, data({ title: "Своя", by: "Ми" }) as unknown as Record<string, unknown>, "approved", "manual").ok);
  assert.equal(s.gameContent("sing", true).length, live.length + 1);
  assert.equal(s.gameContent("sing", false).length, live.length);
  // Класика — одним перемикачем
  s.updatePack(old.id, { enabled: true });
  assert.ok(play().some((x) => x.id === "bohemian"));
  s.close();
});

test("база зі старим списком: класика переїздить, хіти стають на її місце, правки редактора лишаються", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "sing-"));
  const file = path.join(dir, "content.db");
  new ContentStore(file).close();
  // Вертаємо базу до того, якою її заповнила попередня версія: два набори, усе разом, нових хітів нема
  const was = new Set(["obiymy", "strilyai", "plakala", "stefania", "shum", "zukraiiny", "shapeyou", "someonelike", "rollingdeep", "hello", "happy", "uptown", "believer", "blinding", "badguy", "letitgo", "callme", "shallow", "flowers"]);
  const db = new DatabaseSync(file);
  const id = (t: string) => (db.prepare("SELECT id FROM packs WHERE title = ?").get(t) as { id: string }).id;
  for (const s of SING_HITS) if (!was.has(s.id)) db.prepare("DELETE FROM items WHERE id = ?").run(`sg-${s.id}`);
  for (const [from, to] of [["Світова класика", "Світові хіти"], ["Українська класика й народні", "Українські хіти"]]) {
    db.prepare("UPDATE items SET pack_id = ? WHERE pack_id = ?").run(id(to), id(from));
    db.prepare("DELETE FROM packs WHERE id = ?").run(id(from));
  }
  db.prepare("UPDATE packs SET title = 'Українські пісні' WHERE title = 'Українські хіти'").run();
  db.prepare("DELETE FROM meta WHERE key = 'seedrev:sing'").run();
  // Редактор: одну стару пісню змінив, одну прибрав у чернетки, одну видалив, додав свою
  db.prepare("UPDATE items SET updated_at = created_at + 5 WHERE id = 'sg-yesterday'").run();
  db.prepare("UPDATE items SET status = 'draft', updated_at = created_at + 5 WHERE id = 'sg-happy'").run();
  db.prepare("DELETE FROM items WHERE id = 'sg-numb'").run();
  db.close();
  for (let run = 0; run < 2; run++) {
    const s = new ContentStore(file);
    const packs = s.listPacks("sing");
    assert.deepEqual(packs.map((p) => [p.title, p.enabled]).sort(), [["Світова класика", false], ["Світові хіти", true], ["Українська класика й народні", false], ["Українські хіти", true]].sort());
    const live = new Set(singSongs(s.gameContent<SingSongData>("sing", false)).map((x) => x.id));
    assert.deepEqual([...live].sort(), [...SING_HITS.map((x) => x.id).filter((x) => x !== "happy"), "yesterday"].sort());
    assert.equal(s.getItem("sg-numb"), null);
    assert.equal(packs.reduce((n, p) => n + p.counts.total, 0), SING_SONGS.length - 1);
    s.close();
  }
  fs.rmSync(dir, { recursive: true });
});

test("хто вийшов, того не чекаємо", () => {
  const { c, g, now, guess, act } = setup(3);
  c.until("song");
  c.players[2].connected = false;
  g.onConnectionChange("p2");
  guess("p0", now().title);
  guess("p1", now().title);
  act("p0", { t: "next", n: 1 });
  act("p1", { t: "next", n: 1 });
  c.advance(SING_TIMING.soon + 50);
  assert.equal(c.pub.phase, "reveal");
});

test("ботів не чекаємо: люди вгадали або здались — їдемо далі", () => {
  const { c, act, now, guess } = setup(5, "full", 3);
  c.until("song");
  act("p0", { t: "next", n: 1 });
  act("p1", { t: "next", n: 1 });
  c.advance(SING_TIMING.soon + 50);
  assert.equal(c.pub.step, 1);
  guess("p0", now().title);
  act("p0", { t: "next", n: 1 });
  act("p1", { t: "next", n: 1 });
  c.advance(SING_TIMING.soon + 50);
  assert.equal(c.pub.step, 2);
  // Хто вгадав і не знає виконавця, того вдруге не питаємо
  assert.ok(c.priv.p0.next && !c.priv.p1.next);
  guess("p1", now().title);
  act("p1", { t: "next", n: 1 });
  c.advance(SING_TIMING.soon + 50);
  assert.equal(c.pub.phase, "reveal");
});
