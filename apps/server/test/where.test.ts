import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  ALB_CONTACT_MS,
  CONTENT_SPECS,
  WHERE,
  WHERE_BOX,
  WHERE_CITIES,
  WHERE_SCALE,
  mercY,
  unmercLat,
  whereDistance,
  whereKm,
  whereMove,
  type LatLon,
  type WherePhotoData,
  type WherePrivate,
  type WherePublic,
} from "@vechirka/shared";
import { UKRAINE_NOTES, UKRAINE_PHOTOS, WORLD_NOTES, WORLD_PHOTOS, WORLD_SHAPES } from "../src/games/where/content.ts";
import { WHERE_DIR, areaAt, areaHeart, areaKm, areaShape, areas } from "../src/games/where/geo.ts";
import { adminPhoto, bundledPhoto, photoCredit, pruneAdminPhotos, saveAdminPhoto, stripJpeg } from "../src/games/where/photos.ts";
import { WHERE_TIMING, WhereGame } from "../src/games/where/WhereGame.ts";
import { fakeContext } from "./fakeContext.ts";

/** Мінімальний JPEG з «координатами зйомки» в метаданих */
function jpeg(tag = "GPS 50.45 30.52") {
  const seg = (m: number, body: Buffer) => Buffer.concat([Buffer.from([0xff, m, (body.length + 2) >> 8, (body.length + 2) & 255]), body]);
  return Buffer.concat([Buffer.from([0xff, 0xd8]), seg(0xe0, Buffer.from("JFIF\0")), seg(0xe1, Buffer.from(`Exif\0\0${tag}`)), seg(0xfe, Buffer.from("коментар")), seg(0xdb, Buffer.alloc(64, 7)), Buffer.from([0xff, 0xda]), Buffer.alloc(200, 9), Buffer.from([0xff, 0xd9])]);
}

function setup(names: string[], mode = "world", content: { id: string; data: unknown }[] = [], twists = "none") {
  process.env.WHERE_TWISTS = twists;
  const f = fakeContext<WherePublic, WherePrivate>(names, content);
  const game = new WhereGame({ ...f.ctx, mode });
  game.start();
  delete process.env.WHERE_TWISTS;
  return { f, game, act: (id: string, a: unknown) => game.onAction(id, a), spot: () => (game as unknown as { spot: { at: LatLon; name: string } }).spot };
}

test("мапа: Крим — Україна, а відомі міста стоять там, де треба", () => {
  for (const p of [[44.95, 34.1], [44.6, 33.53], [45.36, 36.47]] as LatLon[]) {
    assert.equal(areaAt("world", p, 15)?.id, "UA");
    assert.equal(areaAt("ukraine", p, 15)?.name, "Автономна Республіка Крим");
  }
  assert.equal(areas("ukraine").filter((a) => a.group !== "сусід").length, 25);
  for (const [name, la, lo] of WHERE_CITIES) assert.ok(areaAt("ukraine", [la, lo], 5)?.group === "", name);
  assert.equal(areaAt("ukraine", [49.84, 24.03])?.name, "Львівська область");
  assert.equal(areaAt("world", [48.85, 2.35])?.name, "Франція");
  assert.equal(areaAt("world", [0, -30]), null);
});

test("місця: координати на суходолі потрібної країни, фото й автори на місці, назв у листівках немає", () => {
  for (const p of WORLD_PHOTOS) assert.ok(areaAt("world", p.at, 40), p.id);
  for (const p of [...UKRAINE_PHOTOS, ...UKRAINE_NOTES]) assert.equal(areaAt("ukraine", p.at, 6)?.group, "", p.id);
  for (const n of WORLD_NOTES) if (n.id !== "nemo") assert.ok(areaAt("world", n.at, 40), n.id);
  for (const p of [...WORLD_PHOTOS, ...UKRAINE_PHOTOS]) {
    assert.ok(fs.existsSync(bundledPhoto(p.id)), p.id);
    assert.match(photoCredit(p.id), /^Фото: \S.* · (CC|суспільне)/, p.id);
    assert.ok(p.fact.length < 130, `${p.id}: ${p.fact.length}`);
  }
  assert.equal(fs.readdirSync(path.join(WHERE_DIR, "img")).length, WORLD_PHOTOS.length + UKRAINE_PHOTOS.length);
  const ids = [...WORLD_PHOTOS, ...WORLD_NOTES, ...UKRAINE_PHOTOS, ...UKRAINE_NOTES].map((x) => x.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const n of [...WORLD_NOTES, ...UKRAINE_NOTES]) {
    assert.ok(n.text.length < 170, n.id);
    for (const w of n.name.toLowerCase().split(/[^а-яіїєґ']+/u)) if (w.length > 5 && w !== "печера") assert.ok(!n.text.toLowerCase().includes(w.slice(0, 5)), `${n.id}: «${w}» у тексті`);
  }
});

test("країна з кожної назви справді та, що на мапі", () => {
  const inside: Record<string, string> = { Аляска: "US", США: "US", Техас: "US", Норвегія: "NO", Греція: "GR", Іспанія: "ES", Японія: "JP", Чилі: "CL", Австралія: "AU", Канада: "CA", Італія: "IT", Туреччина: "TR", Йорданія: "JO", Таїланд: "TH", Бразилія: "BR", Фінляндія: "FI", Нідерланди: "NL", Ісландія: "IS", Перу: "PE", Румунія: "RO", Литва: "LT", Грузія: "GE", Бутан: "BT", Непал: "NP", Швеція: "SE", Марокко: "MA" };
  let n = 0;
  for (const p of [...WORLD_PHOTOS, ...WORLD_NOTES])
    for (const [w, id] of Object.entries(inside))
      if (p.name.includes(w)) {
        assert.equal(areaAt("world", p.at, 40)?.id, id, p.name);
        n++;
      }
  assert.ok(n > 40, String(n));
});

test("геометрія: відстань, зсув, проєкція, обриси", () => {
  assert.ok(Math.abs(whereKm([50.45, 30.52], [49.84, 24.03]) - 468) < 5);
  assert.ok(Math.abs(whereKm([0, 179.5], [0, -179.5]) - 111) < 1, "через лінію зміни дат");
  for (const deg of [0, 45, 200, 315]) assert.ok(Math.abs(whereKm([48, 30], whereMove([48, 30], deg, 900)) - 900) < 1);
  assert.ok(Math.abs(unmercLat(mercY(48.3)) - 48.3) < 1e-9);
  assert.equal(whereDistance(0.742), "740\u00a0м");
  assert.equal(whereDistance(12.44), "12,4\u00a0км");
  for (const id of WORLD_SHAPES) {
    const a = areas("world").find((x) => x.id === id)!;
    assert.ok(a, id);
    assert.equal(areaKm(areaHeart(a), a), 0, `${id}: відповідь поза країною`);
    const s = areaShape(a);
    assert.ok(s.rings.length && s.aspect > 0.1 && s.aspect < 6, `${id} ${s.aspect}`);
    assert.ok(JSON.stringify(s).length < 16_000, `${id}: ${JSON.stringify(s).length}`);
  }
  const it = areas("world").find((x) => x.id === "IT")!;
  assert.ok(Math.abs(areaKm([48.85, 2.35], it) - 480) < 60, String(areaKm([48.85, 2.35], it)));
});

test("партія: найближча мітка бере найбільше, відповідь не видно до розкриття, вісім раундів до фіналу", () => {
  const { f, act, spot } = setup(["Оля", "Петро", "Марта"]);
  f.until("guess");
  for (let r = 1; r <= WHERE.rounds; r++) {
    f.until("guess");
    assert.equal(f.pub.round, r);
    assert.ok(!JSON.stringify(f.pub).includes(spot().name), "назва місця просочилась");
    assert.ok(!JSON.stringify(Object.values(f.priv)).includes(spot().name));
    assert.equal(f.pub.reveal, null);
    const at = spot().at;
    act("p0", { t: "pin", at: whereMove(at, 90, 3000) });
    act("p1", { t: "pin", at: whereMove(at, 200, 400) });
    act("p2", { t: "pin", at: whereMove(at, 200, 9000) });
    assert.deepEqual(f.pub.done, []);
    for (const id of ["p0", "p1", "p2"]) act(id, { t: "lock" });
    f.until("reveal");
    const m = f.pub.reveal!.marks;
    assert.equal(m[0].id, "p1");
    assert.ok(m[0].points >= WHERE.best && m[0].points > m[1].points && m[1].points >= m[2].points);
    assert.equal(f.priv.p1.last!.place, 1);
    f.until(r === WHERE.rounds ? "final" : "guess");
  }
  assert.ok(f.scores.p1 > f.scores.p0 && f.scores.p0 > f.scores.p2);
  assert.ok(f.pub.awards.some((a) => a.id === "worst" && a.playerId === "p2"));
});

test("підказка на половині часу; бонус за сміливість лише до неї; незафіксована мітка теж рахується", () => {
  const { f, act, spot } = setup(["Оля", "Петро"]);
  f.until("guess");
  const at = spot().at;
  act("p0", { t: "pin", at });
  act("p0", { t: "lock" });
  act("p0", { t: "pin", at: [0, 0] });
  assert.deepEqual(f.priv.p0.pin, at, "зафіксовану мітку вже не зрушити");
  act("p1", { t: "pin", at });
  f.advance(WHERE_TIMING.guess / 2 + 100);
  assert.match(f.pub.hint!, /півкуля/i);
  f.until("reveal");
  const by = Object.fromEntries(f.pub.reveal!.marks.map((m) => [m.id, m]));
  assert.equal(by.p0.points, WHERE.best + WHERE.bullseye + WHERE.early);
  assert.equal(by.p1.points, WHERE.best + WHERE.bullseye);
});

test("обрис: будь-де всередині країни — нуль кілометрів", () => {
  const { f, act, game } = setup(["Оля", "Петро"]);
  const spots = (game as unknown as { spots: { area: { id: string } | null; at: LatLon }[] }).spots;
  const i = spots.findIndex((s) => s.area);
  assert.ok(i > 0);
  while (f.pub.round !== i + 1 || f.pub.phase !== "guess") f.advance(500);
  assert.equal(f.pub.task!.kind, "shape");
  act("p0", { t: "pin", at: spots[i].at });
  f.until("reveal");
  assert.equal(f.pub.reveal!.marks[0].km, 0);
  assert.equal(f.pub.reveal!.area, spots[i].area!.id);
  assert.deepEqual(f.pub.reveal!.absent, ["p1"]);
});

test("ва-банк: один на гру, передумати можна, програш коштує", () => {
  const { f, act, spot } = setup(["Оля", "Петро"]);
  f.until("guess");
  act("p1", { t: "dare" });
  assert.equal(f.priv.p1.dare, "on");
  act("p1", { t: "dare" });
  assert.equal(f.priv.p1.dare, "have");
  act("p1", { t: "dare" });
  act("p0", { t: "dare" });
  act("p0", { t: "pin", at: spot().at });
  act("p1", { t: "pin", at: whereMove(spot().at, 10, 5000) });
  f.until("reveal");
  const [a, b] = f.pub.reveal!.marks;
  assert.deepEqual([a.dare, b.dare], ["win", "lose"]);
  assert.equal(a.points, 2 * (WHERE.best + WHERE.bullseye));
  assert.ok(b.points < 0);
  f.until("guess");
  act("p0", { t: "dare" });
  assert.equal(f.priv.p0.dare, "used");
});

test("буревій зносить мітки, гід дурить, бліц коротший", () => {
  const { f, act, spot } = setup(["Оля", "Петро", "Марта", "Іван"], "world", [], "wind,guide,blitz");
  f.until("guess");
  f.until("reveal");
  f.until("twist");
  f.until("guess");
  const w = f.pub.wind!;
  act("p0", { t: "pin", at: whereMove(spot().at, w.deg + 180, w.km) });
  act("p1", { t: "pin", at: spot().at });
  f.until("reveal");
  const m = f.pub.reveal!.marks;
  if (Math.abs(f.pub.reveal!.at[0]) < 55) assert.equal(m[0].id, "p0");
  assert.ok(Math.abs(m.find((x) => x.id === "p1")!.km - w.km) < 5 || f.pub.reveal!.area);
  assert.ok(m[0].from);

  f.until("twist");
  f.until("guess");
  const guide = f.players.find((p) => f.priv[p.id].role === "guide")!.id;
  assert.equal(f.priv[guide].secret!.name, spot().name);
  assert.ok(!JSON.stringify({ ...f.pub, gained: {} }).includes(guide), "гід лишається таємним");
  const lie = whereMove(spot().at, 90, 4000);
  act(guide, { t: "pin", at: lie });
  act(guide, { t: "flag", at: lie });
  assert.deepEqual(f.pub.flag, lie);
  const rest = f.players.map((p) => p.id).filter((id) => id !== guide);
  act(rest[0], { t: "pin", at: lie });
  act(rest[1], { t: "pin", at: spot().at });
  f.until("reveal");
  assert.deepEqual(f.pub.reveal!.guide!.fooled, [rest[0]]);
  assert.equal(f.pub.reveal!.guide!.points, WHERE.fooled);
  assert.ok(!f.pub.reveal!.marks.some((x) => x.id === guide));

  f.until("twist");
  f.until("guess");
  assert.equal(f.pub.timer!.duration, WHERE_TIMING.blitz);
});

test("«Своє місто»: фото з телефонів, автор не вгадує, метадані стерто; замало фото — Україна", () => {
  const { f, act, spot } = setup(["Оля", "Петро", "Марта"], "city");
  f.until("collect");
  const img = jpeg().toString("base64");
  act("p0", { t: "photo", img, at: [49.841, 24.031], text: "  Кавʼярня   під  левом " });
  act("p1", { t: "photo", img, at: [49.85, 24.02], text: "" });
  act("p1", { t: "photo", img: Buffer.from("<svg onload=alert(1)>").toString("base64"), at: [49.8, 24], text: "" });
  act("p2", { t: "photo", img, at: [999, 24], text: "" });
  act("p2", { t: "photo", img, at: [49.835, 24.01], text: "Двір" });
  assert.deepEqual(f.pub.photos, { p0: 1, p1: 1, p2: 1 });
  for (const id of ["p0", "p1", "p2"]) act(id, { t: "ready" });
  f.advance(WHERE_TIMING.allDone + 100);
  f.until("guess");
  assert.equal(f.pub.total, 3);
  assert.equal(f.pub.map, "city");
  const [w, s, e, n] = f.pub.box;
  assert.ok(w < 24.01 && e > 24.031 && s < 49.835 && n > 49.85);
  const author = f.pub.author!;
  assert.equal(f.priv[author].role, "author");
  act(author, { t: "pin", at: spot().at });
  const [a, b] = f.players.map((p) => p.id).filter((id) => id !== author);
  act(a, { t: "pin", at: spot().at });
  act(b, { t: "pin", at: whereMove(spot().at, 0, 30) });
  act(a, { t: "lock" });
  act(b, { t: "lock" });
  f.until("reveal");
  assert.equal(f.pub.reveal!.marks.length, 2);
  assert.equal(f.pub.reveal!.author!.points, WHERE.author + WHERE.authorMiss);
  assert.ok(!stripJpeg(jpeg())!.includes("GPS"));

  const g = setup(["Оля", "Петро"], "city");
  g.f.until("collect");
  g.f.until("guess");
  assert.equal(g.f.pub.fallback, true);
  assert.equal(g.f.pub.map, "ukraine");
});

test("«Своє місто» з адмінки: фото лежать на диску, зайві прибираються", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "where-"));
  const before = process.env.DATA_DIR;
  process.env.DATA_DIR = dir;
  try {
    assert.equal(saveAdminPhoto(Buffer.from("не фото")), null);
    const ids = ["а", "б", "в"].map((t) => saveAdminPhoto(Buffer.concat([jpeg(t), Buffer.from(t)]))!);
    assert.equal(new Set(ids).size, 3);
    assert.ok(!fs.readFileSync(adminPhoto(ids[0])).includes("Exif"));
    const spec = CONTENT_SPECS.where;
    const content = ids.map((img, i) => {
      const v = spec.validate({ img, name: `Місце ${i}`, note: "", lat: String(50.4 + i / 100), lon: "30,5" });
      assert.ok(v.ok);
      return { id: `c${i}`, data: (v as { data: WherePhotoData }).data };
    });
    assert.ok(!spec.validate({ img: "../../etc/passwd", name: "x", lat: 1, lon: 1 }).ok);
    assert.ok(!spec.validate({ img: ids[0], name: "x", lat: "", lon: "" }).ok);
    const { f } = setup(["Оля", "Петро"], "city", content);
    f.until("collect");
    assert.equal(f.pub.stock, 3);
    f.until("guess");
    assert.equal(f.pub.total, 3);
    assert.ok(!JSON.stringify(f.pub.task).includes(ids[0]) && !JSON.stringify(f.pub.task).includes("Місце"));
    pruneAdminPhotos(new Set(ids.slice(0, 2)));
    assert.equal(fs.readdirSync(path.join(dir, "where")).length, 3, "свіжі файли не чіпаємо");
    pruneAdminPhotos(new Set(ids.slice(0, 2)), Date.now() + 2 * 3600_000);
    assert.equal(fs.readdirSync(path.join(dir, "where")).length, 2);
  } finally {
    if (before === undefined) delete process.env.DATA_DIR;
    else process.env.DATA_DIR = before;
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("Западліст зсуває лише незафіксовану мітку", () => {
  const { f, act, game } = setup(["Оля", "Петро"]);
  f.until("guess");
  assert.equal(game.albatross(), null);
  act("p0", { t: "pin", at: [50, 30] });
  const plan = game.albatross()!;
  assert.equal(plan.phone, "p0");
  f.advance(ALB_CONTACT_MS + 10);
  const km = whereKm(f.priv.p0.pin!, [50, 30]);
  assert.ok(km > WHERE_SCALE.world.fade * 0.4, String(km));
  act("p0", { t: "lock" });
  assert.equal(game.albatross(), null);
});

test("мапи дивляться туди, де всі відповіді", () => {
  const [w, s, e, n] = WHERE_BOX.ukraine;
  for (const p of [...UKRAINE_PHOTOS, ...UKRAINE_NOTES]) assert.ok(p.at[1] > w && p.at[1] < e && p.at[0] > s && p.at[0] < n, p.id);
});

test("гід у великій компанії не бере більше за стелю", () => {
  const names = ["Оля", "Петро", "Марта", "Іван", "Юля", "Тарас", "Зоя", "Лев"];
  const { f, act, spot } = setup(names, "world", [], "guide");
  f.until("reveal");
  f.until("twist");
  f.until("guess");
  const guide = f.players.find((p) => f.priv[p.id].role === "guide")!.id;
  const lie = whereMove(spot().at, 90, 6000);
  act(guide, { t: "flag", at: lie });
  for (const p of f.players) if (p.id !== guide) act(p.id, { t: "pin", at: lie });
  f.until("reveal");
  assert.equal(f.pub.reveal!.guide!.fooled.length, 7);
  assert.equal(f.pub.reveal!.guide!.points, WHERE.fooledMax);
});
