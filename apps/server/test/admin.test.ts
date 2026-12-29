import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import express from "express";
import { ContentStore } from "../src/content/store.ts";
import { parseCsv, rowsToRecords } from "../src/content/csv.ts";
import { adminRouter } from "../src/content/adminApi.ts";
import type { DraftGenerator } from "../src/content/ai.ts";
import { BLUFF_QUESTIONS } from "../src/games/bluff/content.ts";
import { DUEL_PROMPTS, SHOWDOWN_PROMPTS } from "../src/games/duel/content.ts";
import { QUIZ_QUESTIONS } from "../src/games/quiz/content.ts";
import { ALIAS_WORDS } from "../src/games/alias/content.ts";
import { CLOSER_QUESTIONS } from "../src/games/closer/content.ts";
import { WISDOM_SAYINGS } from "../src/games/wisdom/content.ts";
import { ADULT_SEEDS } from "../src/content/adult.ts";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const bluffItem = (n: number) => ({
  category: "Тест",
  text: `Тестовий факт номер ${n}: ______ буває.`,
  answer: `відповідь ${n}`,
  accept: "",
  decoys: "а | б | в",
});

test("сховище: нова гра отримує стартові питання й у старій базі — рівно один раз", () => {
  const file = path.join(os.tmpdir(), `vk-seed-${process.pid}-${Date.now()}.db`);
  const old = new ContentStore(file);
  // Імітуємо базу з попереднього етапу: квізу ще не було, був лише загальний прапорець
  const db = (old as unknown as { db: { exec(sql: string): void } }).db;
  db.exec("DELETE FROM packs WHERE game IN ('quiz', 'alias', 'closer', 'wisdom', 'wagon'); DELETE FROM meta; INSERT INTO meta (key, value) VALUES ('seeded', '1');");
  const upgraded = new ContentStore(file);
  const base = (s: ContentStore, game: string) => s.listPacks(game).filter((p) => !p.adult);
  assert.equal(base(upgraded, "quiz").length, 1);
  assert.equal(base(upgraded, "quiz")[0].counts.approved, QUIZ_QUESTIONS.length);
  assert.equal(base(upgraded, "alias")[0].counts.approved, ALIAS_WORDS.length);
  assert.equal(base(upgraded, "closer")[0].counts.approved, CLOSER_QUESTIONS.length);
  assert.equal(base(upgraded, "wisdom")[0].counts.approved, WISDOM_SAYINGS.length);
  assert.equal(upgraded.listPacks("bluff").length, 3, "старі ігри не дублюються: базовий і два набори 18+");
  assert.equal(upgraded.listPacks("duel").filter((p) => p.adult).length, 2, "набори 18+ не дублюються");
  // Видалений редактором базовий набір не повертається
  upgraded.deletePack(base(upgraded, "quiz")[0].id);
  assert.equal(base(new ContentStore(file), "quiz").length, 0);
  for (const f of [file, file + "-wal", file + "-shm"]) fs.rmSync(f, { force: true });
});

test("сховище: набори гри, яку замінила інша, переходять до неї разом із прапорцями", () => {
  const file = path.join(os.tmpdir(), `vk-inherit-${process.pid}-${Date.now()}.db`);
  const old = new ContentStore(file);
  const db = (old as unknown as { db: { exec(sql: string): void } }).db;
  // Так виглядала база, коли грою була «night»
  const mine = old.createPack({ game: "wagon", title: "Мої питання" });
  db.exec("UPDATE packs SET game = 'night' WHERE game = 'wagon'; UPDATE meta SET key = replace(key, ':wagon', ':night') WHERE key LIKE '%:wagon';");
  const before = old.listPacks("night").map((p) => p.id).sort();
  old.close();
  const now = new ContentStore(file);
  assert.equal(now.listPacks("night").length, 0);
  assert.deepEqual(now.listPacks("wagon").map((p) => p.id).sort(), before, "нічого не загубилось і не здублювалось");
  assert.ok(before.includes(mine.id));
  now.close();
});

test("сховище: оновлені вбудовані питання замінюють неторкані, а правки редактора лишаються", () => {
  const file = path.join(os.tmpdir(), `vk-reseed-${process.pid}-${Date.now()}.db`);
  const first = new ContentStore(file);
  const db = (first as unknown as { db: { exec(sql: string): void } }).db;
  // Імітуємо стару базу: два питання зі старим текстом, одне з них редактор змінив пізніше
  db.exec(`UPDATE items SET data = json_set(data, '$.text', 'Старе питання 1') WHERE id = 'z001';
    UPDATE items SET data = json_set(data, '$.text', 'Правка редактора'), updated_at = created_at + 1 WHERE id = 'z002';
    DELETE FROM meta WHERE key LIKE 'seedrev:%';`);
  const upgraded = new ContentStore(file);
  const text = (id: string, store = upgraded) => store.listItems(store.listPacks("quiz").find((p) => !p.adult)!.id).find((i) => i.id === id)?.data.text;
  assert.equal(text("z001"), QUIZ_QUESTIONS[0].text);
  assert.equal(text("z002"), "Правка редактора");
  // Повторне відкриття нічого не чіпає
  db.exec(`UPDATE items SET data = json_set(data, '$.text', 'Ще раз') WHERE id = 'z003';`);
  assert.equal(text("z003", new ContentStore(file)), "Ще раз");
  for (const f of [file, file + "-wal", file + "-shm"]) fs.rmSync(f, { force: true });
});

test("«Вигадай!»: числа й відсотки не приймаємо, а в старій базі вбудовані числові факти замінюємо", () => {
  const file = path.join(os.tmpdir(), `vk-bluffnum-${process.pid}-${Date.now()}.db`);
  const first = new ContentStore(file);
  const db = (first as unknown as { db: { exec(sql: string): void } }).db;
  const changed = ["b004", "b025", "b034", "b054", "xb008", "xb010", "hb001"];
  db.exec(`UPDATE items SET data = json_set(data, '$.answer', '22') WHERE id IN (${changed.map((id) => `'${id}'`).join()});
    UPDATE meta SET value = '2' WHERE key = 'seedrev:bluff';`);
  const s = new ContentStore(file);
  const all = s.approvedContent("bluff", true);
  for (const id of changed) assert.notEqual((all.find((i) => i.id === id)!.data as { answer: string }).answer, "22", id);
  const pack = s.listPacks("bluff").find((p) => !p.adult)!;
  const bad = s.createItem(pack.id, { ...bluffItem(1), answer: "70%" }, "approved", "manual");
  assert.ok(!bad.ok && /числом/.test(bad.error));
  for (const f of [file, file + "-wal", file + "-shm"]) fs.rmSync(f, { force: true });
});

test("«Вигадай!»: нові факти дописуються в стару базу, 18+ — лише у свої набори", () => {
  const file = path.join(os.tmpdir(), `vk-bluffnew-${process.pid}-${Date.now()}.db`);
  const first = new ContentStore(file);
  const full = first.approvedContent("bluff", true).length;
  const db = (first as unknown as { db: { exec(sql: string): void } }).db;
  db.exec(`DELETE FROM items WHERE (id GLOB 'b[0-9]*' AND id >= 'b072') OR (id GLOB 'xb*' AND id >= 'xb017') OR (id GLOB 'hb*' AND id >= 'hb011');
    UPDATE meta SET value = '3' WHERE key = 'seedrev:bluff';`);
  const old = first.approvedContent("bluff", true).length;
  assert.ok(full - old >= 130);
  const s = new ContentStore(file);
  assert.equal(s.approvedContent("bluff", true).length, full);
  assert.equal(s.approvedContent("bluff", false).length, BLUFF_QUESTIONS.length, "дорослі факти не потрапляють у базовий набір");
  // Набір 18+ видалено — його факти не повертаються
  for (const p of s.listPacks("bluff")) if (p.adult) s.deletePack(p.id);
  db.exec("UPDATE meta SET value = '3' WHERE key = 'seedrev:bluff';");
  assert.equal(new ContentStore(file).approvedContent("bluff", true).length, BLUFF_QUESTIONS.length);
  for (const f of [file, file + "-wal", file + "-shm"]) fs.rmSync(f, { force: true });
});

test("«Вигадай!»: прибрані легкі питання зникають і зі старої бази, а змінені редактором і власні лишаються", () => {
  const file = path.join(os.tmpdir(), `vk-blufeasy-${process.pid}-${Date.now()}.db`);
  const first = new ContentStore(file);
  const db = (first as unknown as { db: { exec(sql: string): void } }).db;
  const pack = first.listPacks("bluff").find((p) => !p.adult)!;
  const own = first.createItem(pack.id, bluffItem(7), "approved", "manual");
  assert.ok(own.ok);
  // Так виглядала база до ревізії 5: b001 і xb001 — неторкані, b002 змінено в адмінці
  db.exec(`UPDATE items SET id = 'b001' WHERE id = 'b186'; UPDATE items SET id = 'xb001' WHERE id = 'xb026';
    UPDATE items SET id = 'b002', updated_at = created_at + 1 WHERE id = 'b187';
    UPDATE meta SET value = '4' WHERE key = 'seedrev:bluff';`);
  const s = new ContentStore(file);
  const ids = new Set(s.approvedContent("bluff", true).map((i) => i.id));
  assert.ok(!ids.has("b001") && !ids.has("xb001"), "легкі прибрано");
  assert.ok(ids.has("b002"), "правку редактора не чіпаємо");
  assert.ok(ids.has(own.item.id), "власне питання лишилось");
  assert.ok(ids.has("b004") && ids.has("b188"));
  for (const f of [file, file + "-wal", file + "-shm"]) fs.rmSync(f, { force: true });
});

test("сховище: стартове наповнення і фільтри для гри", () => {
  const s = new ContentStore(":memory:");
  assert.equal(s.hasAdultContent(), true, "вбудовані набори 18+");
  for (const p of s.listPacks()) if (p.adult) s.deletePack(p.id);
  const [bluff] = s.listPacks("bluff");
  const [duel] = s.listPacks("duel");
  assert.equal(bluff.counts.approved, BLUFF_QUESTIONS.length);
  assert.equal(duel.counts.approved, DUEL_PROMPTS.length + SHOWDOWN_PROMPTS.length);
  assert.equal(s.approvedContent("bluff", false).length, BLUFF_QUESTIONS.length);
  assert.equal(s.hasAdultContent(), false);

  const adult = s.createPack({ game: "bluff", title: "Після опівночі", adult: true });
  assert.ok(s.createItem(adult.id, bluffItem(1), "approved", "manual").ok);
  assert.ok(s.createItem(adult.id, bluffItem(2), "draft", "manual").ok);
  assert.equal(s.approvedContent("bluff", false).length, BLUFF_QUESTIONS.length, "18+ без дозволу не потрапляє");
  assert.equal(s.approvedContent("bluff", true).length, BLUFF_QUESTIONS.length + 1, "чернетка не потрапляє");
  assert.equal(s.hasAdultContent(), true);

  s.updatePack(bluff.id, { enabled: false });
  assert.equal(s.approvedContent("bluff", true).length, 1, "вимкнений набір не потрапляє");
  s.deletePack(adult.id);
  assert.equal(s.approvedContent("bluff", true).length, 0);
  assert.equal(s.listItems(adult.id).length, 0, "елементи видаляються разом із набором");
});

test("сховище: вбудовані набори 18+ валідні й помітні в режимі 18+", () => {
  const s = new ContentStore(":memory:");
  for (const seed of ADULT_SEEDS) {
    const pack = s.listPacks(seed.game).find((p) => p.adult && p.title.startsWith("Після опівночі"));
    assert.ok(pack, seed.game);
    assert.equal(pack.counts.approved, seed.items.length, `${seed.game}: усі елементи проходять перевірку`);
    assert.equal(s.gameContent(seed.game, false).some((c) => c.id.startsWith("x")), false, "без 18+ їх не видно");
    const mixed = s.gameContent(seed.game, true);
    assert.equal(mixed.filter((c) => seed.items.some((i) => i.id === c.id)).length, seed.items.length);
    const adultIds = new Set(s.listPacks(seed.game).filter((p) => p.adult).flatMap((p) => s.listItems(p.id).map((i) => i.id)));
    const grown = mixed.filter((c) => adultIds.has(c.id)).length;
    assert.ok(mixed.length - grown <= Math.ceil(grown / 2), `${seed.game}: звичайних щонайбільше половина від дорослих`);
  }
});

test("сховище: перевірка і дублікати", () => {
  const s = new ContentStore(":memory:");
  const pack = s.listPacks("bluff").find((p) => !p.adult)!;
  const noBlank = s.createItem(pack.id, { ...bluffItem(1), text: "Без пропуску" }, "draft", "manual");
  assert.equal(noBlank.ok, false);
  const decoyIsTruth = s.createItem(pack.id, { ...bluffItem(1), decoys: "Відповідь 1 | б" }, "draft", "manual");
  assert.equal(decoyIsTruth.ok, false);
  const ok = s.createItem(pack.id, { ...bluffItem(1), text: "Тестовий факт номер 1: ___ буває." }, "draft", "manual");
  assert.ok(ok.ok);
  if (ok.ok) {
    assert.equal(ok.item.data.text, "Тестовий факт номер 1: ______ буває.", "підкреслення нормалізуються");
    assert.deepEqual(ok.item.data.decoys, ["а", "б", "в"]);
  }
  const dup = s.createItem(pack.id, { ...bluffItem(1), text: "тестовий факт НОМЕР 1 ______ буває!" }, "draft", "manual");
  assert.deepEqual(dup, { ok: false, error: "Таке питання вже є" });

  const report = s.addMany(pack.id, [bluffItem(5), bluffItem(5), { text: "погано" }, bluffItem(1)], "draft", "import", true);
  assert.deepEqual(report, { added: 1, duplicates: 2, errors: [{ line: 3, error: "Вкажіть категорію" }] });
  assert.equal(s.listItems(pack.id).filter((i) => i.source === "import").length, 0, "dryRun нічого не додає");

  const duel = s.listPacks("duel").find((p) => !p.adult)!;
  assert.equal(s.createItem(duel.id, { text: "Що {name} їсть на сніданок", kind: "showdown" }, "draft", "manual").ok, false);
  const named = s.createItem(duel.id, { text: "Що {Ім'я} їсть на сніданок", kind: "дуель" }, "draft", "manual");
  assert.ok(named.ok && named.item.data.text === "Що {name} їсть на сніданок" && named.item.data.kind === "duel");
});

test("CSV: лапки, переноси, крапка з комою, заголовок", () => {
  const rows = parseCsv('﻿text;kind\n"Перший; з ""лапками""";duel\r\n"Багато\nрядків";showdown\n\n');
  assert.deepEqual(rows, [["text", "kind"], ['Перший; з "лапками"', "duel"], ["Багато\nрядків", "showdown"]]);
  const { records, headerLine } = rowsToRecords(rows, ["text", "kind"]);
  assert.equal(headerLine, true);
  assert.deepEqual(records[0], { text: 'Перший; з "лапками"', kind: "duel" });
  // Без заголовка — колонки за порядком
  assert.deepEqual(rowsToRecords([["А", "showdown"]], ["text", "kind"]).records, [{ text: "А", kind: "showdown" }]);
  // Кома без лапок — зрозуміла помилка
  assert.match(String(rowsToRecords([["Тост", " після якого", "duel"]], ["text", "kind"]).records[0].__error), /Забагато колонок/);
});

// ---------- API ----------

let server: http.Server;
let base = "";
let cookie = "";
const store = new ContentStore(":memory:");
let generated: Parameters<DraftGenerator>[0] | null = null;
const fakeGenerator: DraftGenerator = async (input) => {
  generated = input;
  return [
    { text: "Згенероване питання про котів", kind: "duel" },
    { text: "Фінал для всіх: девіз", kind: "showdown" },
    { text: "", kind: "duel" },
  ];
};

before(async () => {
  const app = express();
  app.use("/api/admin", adminRouter({ store, password: "секрет-123", generate: fakeGenerator }));
  server = app.listen(0);
  await new Promise((r) => server.once("listening", r));
  base = `http://localhost:${(server.address() as { port: number }).port}/api/admin`;
});
after(() => server.close());

async function api(path: string, init: RequestInit & { json?: unknown } = {}) {
  const headers: Record<string, string> = { ...(init.headers as Record<string, string>) };
  if (cookie) headers.cookie = cookie;
  if (init.json !== undefined) headers["content-type"] = "application/json";
  const res = await fetch(base + path, { ...init, headers, body: init.json !== undefined ? JSON.stringify(init.json) : init.body });
  const type = res.headers.get("content-type") ?? "";
  if (type.includes("json")) return { res, body: await res.json() };
  const bytes = new Uint8Array(await res.arrayBuffer());
  return { res, body: new TextDecoder("utf-8", { ignoreBOM: true }).decode(bytes) };
}

test("API: вхід, захист маршрутів, CSRF", async () => {
  assert.equal((await api("/packs")).res.status, 401);
  assert.equal((await api("/login", { method: "POST", json: { password: "ні" } })).res.status, 401);
  const ok = await api("/login", { method: "POST", json: { password: "секрет-123" } });
  assert.equal(ok.res.status, 200);
  const set = ok.res.headers.get("set-cookie")!;
  assert.match(set, /HttpOnly/i);
  assert.match(set, /SameSite=Strict/i);
  cookie = set.split(";")[0];
  assert.deepEqual((await api("/me")).body, { authed: true });
  // Форма з іншого сайту (не JSON) не пройде
  const form = await api("/packs", { method: "POST", body: "game=bluff&title=x", headers: { "content-type": "application/x-www-form-urlencoded" } });
  assert.equal(form.res.status, 415);
  // Підроблена кука
  const saved = cookie;
  cookie = saved.replace(/.$/, (c) => (c === "A" ? "B" : "A"));
  assert.equal((await api("/packs")).res.status, 401);
  cookie = saved;
});

test("API: набори, елементи, масові дії", async () => {
  const meta = await api("/meta");
  assert.deepEqual(meta.body.games.map((g: { id: string }) => g.id), ["bluff", "duel", "quiz", "alias", "closer", "wisdom", "wagon", "powerpointer", "sing", "where"]);
  const { body: pack } = await api("/packs", { method: "POST", json: { game: "duel", title: "Офіс", adult: true } });
  assert.equal(pack.adult, true);
  const bad = await api(`/packs/${pack.id}/items`, { method: "POST", json: { data: { text: "", kind: "duel" } } });
  assert.equal(bad.res.status, 400);
  const { body: item } = await api(`/packs/${pack.id}/items`, { method: "POST", json: { data: { text: "Що каже бос у п'ятницю", kind: "duel" }, status: "draft" } });
  assert.equal(item.status, "draft");
  const { body: edited } = await api(`/items/${item.id}`, { method: "PATCH", json: { data: { text: "Що каже бос у понеділок", kind: "duel" } } });
  assert.equal(edited.data.text, "Що каже бос у понеділок");
  await api("/items/bulk", { method: "POST", json: { ids: [item.id], action: "approved" } });
  const { body: packs } = await api("/packs?game=duel");
  assert.deepEqual(packs.find((p: { id: string }) => p.id === pack.id).counts, { total: 1, approved: 1, draft: 0 });
  const { body: off } = await api(`/packs/${pack.id}`, { method: "PATCH", json: { enabled: false, title: "Офіс 2" } });
  assert.equal(off.enabled, false);
  assert.equal(off.title, "Офіс 2");
  await api("/items/bulk", { method: "POST", json: { ids: [item.id], action: "delete" } });
  assert.equal((await api(`/packs/${pack.id}/items`)).body.length, 0);
  assert.equal((await api(`/packs/${pack.id}`, { method: "DELETE" })).res.status, 200);
  assert.equal((await api(`/packs/${pack.id}/items`)).res.status, 404);
});

test("API: імпорт і експорт CSV", async () => {
  const { body: pack } = await api("/packs", { method: "POST", json: { game: "bluff", title: "Імпорт" } });
  const csv = [
    "category;text;answer;accept;decoys",
    "Тварини;Слон боїться ______.;бджіл;бджоли|бджілок;мишей|равликів",
    "Тварини;Без пропуску;так;;",
    "Тварини;Слон боїться ______.;бджіл;;",
  ].join("\n");
  const dry = await api(`/packs/${pack.id}/import`, { method: "POST", json: { csv, dryRun: true } });
  assert.deepEqual(dry.body, { added: 1, duplicates: 1, errors: [{ line: 3, error: "У факті має бути рівно один пропуск ______" }] });
  const real = await api(`/packs/${pack.id}/import`, { method: "POST", json: { csv, status: "approved" } });
  assert.equal(real.body.added, 1);
  const items = (await api(`/packs/${pack.id}/items`)).body;
  assert.deepEqual(items[0].data.accept, ["бджоли", "бджілок"]);
  assert.equal(items[0].status, "approved");

  const exp = await api(`/packs/${pack.id}/export.csv`);
  assert.match(exp.res.headers.get("content-type")!, /text\/csv/);
  assert.equal((exp.body as string).charCodeAt(0), 0xfeff, "BOM для Excel");
  assert.match(exp.body as string, /Слон боїться ______\.,бджіл,бджоли \| бджілок/);
  // Експорт → імпорт в інший набір: дублікати впізнаються
  const { body: other } = await api("/packs", { method: "POST", json: { game: "bluff", title: "Копія" } });
  const again = await api(`/packs/${other.id}/import`, { method: "POST", json: { csv: exp.body } });
  assert.equal(again.body.duplicates, 1);
});

test("API: генерація ШІ додає чернетки і звітує про відхилені", async () => {
  const { body: pack } = await api("/packs", { method: "POST", json: { game: "duel", title: "Коти" } });
  const { res, body } = await api(`/packs/${pack.id}/generate`, { method: "POST", json: { count: 3, topic: "коти", notes: "", kind: "mix" } });
  assert.equal(res.status, 200);
  assert.equal(body.added, 2);
  assert.equal(body.rejected.length, 1);
  assert.equal(generated!.topic, "коти");
  assert.equal(generated!.pack.id, pack.id);
  assert.ok(generated!.existing.length > 0, "моделі передаються наявні питання");
  const items = (await api(`/packs/${pack.id}/items`)).body;
  assert.ok(items.every((i: { status: string; source: string }) => i.status === "draft" && i.source === "ai"));
});

test("сховище: нові вбудовані питання «Ближче до правди» дописуються в стару базу, видалені не повертаються", () => {
  const file = path.join(os.tmpdir(), `vk-closer-add-${process.pid}-${Date.now()}.db`);
  const first = new ContentStore(file);
  const db = (first as unknown as { db: { exec(sql: string): void } }).db;
  // Стара база (версія 2): відсоткових питань cl057+ ще не було
  db.exec(`DELETE FROM items WHERE id GLOB 'cl0[5-9][0-9]' AND CAST(substr(id, 3) AS INTEGER) >= 57;
    UPDATE meta SET value = '2' WHERE key = 'seedrev:closer';`);
  const upgraded = new ContentStore(file);
  const ids = () => new Set(upgraded.listItems(upgraded.listPacks("closer").find((p) => !p.adult)!.id).map((i) => i.id));
  assert.ok(ids().has("cl057") && ids().has("cl093"), "нові питання з'явилися");
  // Редактор видалив одне з нових — після перезапуску воно не повертається
  db.exec(`DELETE FROM items WHERE id = 'cl060';`);
  const again = new ContentStore(file);
  assert.ok(!new Set(again.listItems(again.listPacks("closer").find((p) => !p.adult)!.id).map((i) => i.id)).has("cl060"));
  for (const f of [file, file + "-wal", file + "-shm"]) fs.rmSync(f, { force: true });
});

test("«Паверпоінтер»: нові вбудовані фото дописуються в стару базу", () => {
  const file = path.join(os.tmpdir(), `vk-ppnew-${process.pid}-${Date.now()}.db`);
  const first = new ContentStore(file);
  const full = first.approvedContent("powerpointer", false).length;
  const db = (first as unknown as { db: { exec(sql: string): void } }).db;
  db.exec(`DELETE FROM items WHERE id LIKE 'ppimg-%' AND json_extract(data, '$.license') = 'by';
    DELETE FROM meta WHERE key = 'seedrev:powerpointer';`);
  assert.ok(full - first.approvedContent("powerpointer", false).length >= 100);
  assert.equal(new ContentStore(file).approvedContent("powerpointer", false).length, full);
  for (const f of [file, file + "-wal", file + "-shm"]) fs.rmSync(f, { force: true });
});
