import { test, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import express from "express";
import type { AddressInfo } from "node:net";
import { CONTENT_SPECS, ppCredit, ppLicenseLabel, type PPImageData, type PPPrivate, type PPPublic } from "@vechirka/shared";
import { bundledImages, imageDir, resetImageCaches } from "../src/games/powerpointer/images.ts";
import { PowerpointerGame, PP_TIMING } from "../src/games/powerpointer/PowerpointerGame.ts";
import { ContentStore } from "../src/content/store.ts";
import { adminRouter } from "../src/content/adminApi.ts";
import { fakeContext } from "./fakeContext.ts";

const BUNDLE = path.resolve(import.meta.dirname, "../assets/pp-images");
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "vk-pp-"));

// ---------- Імітація Pixabay ----------

const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(5000, 7)]);
const KEY = "12345-goodkey0000000000";
let mode: "ok" | "busy" | "down" = "ok";
let lastQuery: URLSearchParams | null = null;
let apiCalls = 0;
let origin = "";
const hit = (n: number, q: string) => ({
  id: n,
  pageURL: `https://pixabay.com/photos/${n}/`,
  tags: `${q}, tag ${n}`,
  webformatURL: `${origin}/img/${n}.jpg`,
  imageWidth: 640,
  imageHeight: 480,
  user: `автор ${n}`,
});
const fake = http.createServer((req, res) => {
  const url = new URL(req.url!, "http://x");
  const img = url.pathname.match(/^\/img\/(\d+)\.jpg$/);
  if (img) return void (img[1] === "13" ? res.writeHead(404).end() : res.writeHead(200, { "content-type": "image/jpeg" }).end(JPEG));
  if (url.pathname !== "/api/") return void res.writeHead(404).end();
  apiCalls++;
  if (mode === "busy") return void res.writeHead(429, { "x-ratelimit-reset": "42" }).end("Too many");
  if (mode === "down") return void res.writeHead(503).end();
  if (url.searchParams.get("key") !== KEY) return void res.writeHead(400).end("[ERROR 400] Invalid or missing API key");
  const json = (o: unknown) => res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(o));
  const id = url.searchParams.get("id");
  if (id) return void json({ total: 1, totalHits: 1, hits: [hit(Number(id), "by id")] });
  lastQuery = url.searchParams;
  const page = Number(url.searchParams.get("page"));
  if (page > 5) return void res.writeHead(400).end('[ERROR 400] "page" is out of valid range.');
  const q = url.searchParams.get("q") ?? "";
  json({ total: 1000, totalHits: 100, hits: Array.from({ length: 4 }, (_, i) => hit(page * 10 + i, q)) });
});
await new Promise<void>((r) => fake.listen(0, "127.0.0.1", r));
origin = `http://127.0.0.1:${(fake.address() as AddressInfo).port}`;
process.env.PIXABAY_API = `${origin}/api`;
delete process.env.PIXABAY_API_KEY;

// ---------- Адмінка ----------

const store = new ContentStore(":memory:");
const app = express();
app.use("/api/admin", adminRouter({ store, password: "секрет" }));
const server = app.listen(0);
const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/admin`;
let cookie = "";
async function call(p: string, init: { method?: string; json?: unknown } = {}) {
  const res = await fetch(base + p, {
    method: init.method ?? (init.json ? "POST" : "GET"),
    headers: { cookie, ...(init.json ? { "content-type": "application/json" } : {}) },
    body: init.json ? JSON.stringify(init.json) : undefined,
  });
  const set = res.headers.get("set-cookie");
  if (set) cookie = set.split(";")[0];
  const type = res.headers.get("content-type") ?? "";
  return { status: res.status, body: type.includes("json") ? await res.json() : Buffer.from(await res.arrayBuffer()) };
}
after(() => {
  server.close();
  fake.close();
  fs.rmSync(process.env.DATA_DIR!, { recursive: true, force: true });
});

test("вбудований набір: фото з вільними ліцензіями, у кожного є файл", () => {
  const imgs = bundledImages();
  assert.ok(imgs.length >= 8 * 3 * 3 * 2, `фото: ${imgs.length}`);
  assert.equal(new Set(imgs.map((p) => p.id)).size, imgs.length);
  for (const p of imgs) {
    assert.ok(fs.statSync(path.join(BUNDLE, `${p.id}.jpg`)).size > 3000, p.id);
    assert.ok(["pdm", "cc0", "by"].includes(p.license), p.id);
    if (p.license === "by") assert.ok(p.creator && p.url.startsWith("https://") && p.licenseVersion, `${p.id}: автор і джерело обов'язкові`);
    assert.ok(CONTENT_SPECS.powerpointer.validate({ ...p }).ok, p.id);
  }
  assert.equal(ppLicenseLabel("by-nc-sa", "2.0"), "CC BY-NC-SA 2.0");
  assert.equal(ppCredit({ creator: "", license: "pdm", licenseVersion: "", source: "wikimedia" }), "автор невідомий · суспільне надбання · wikimedia");
  assert.equal(ppLicenseLabel("pixabay"), "ліцензія Pixabay");
  assert.ok(CONTENT_SPECS.powerpointer.validate({ id: "px-12345", license: "pixabay" }).ok);
  assert.ok(!CONTENT_SPECS.powerpointer.validate({ id: "px-1a", license: "pixabay" }).ok);
});

test("сховище: базовий набір картинок створюється один раз і йде в гру", () => {
  const packs = store.listPacks("powerpointer");
  assert.equal(packs.length, 1);
  assert.equal(packs[0].counts.approved, bundledImages().length);
  assert.equal(store.gameContent<PPImageData>("powerpointer", false).length, bundledImages().length);
  assert.equal(store.imageIds().size, bundledImages().length);
});

test("адмінка: без ключа Pixabay пошуку немає; хибний ключ не зберігається, правильний — так", async () => {
  mode = "ok";
  resetImageCaches();
  assert.equal((await call("/pp/search?q=goat")).status, 401, "без входу не можна");
  await call("/login", { json: { password: "секрет" } });
  assert.deepEqual((await call("/pp/key")).body, { configured: false, fromEnv: false });
  const none = await call("/pp/search?q=goat");
  assert.equal(none.status, 400);
  assert.match(none.body.error, /ключ Pixabay/);
  const bad = await call("/pp/key", { json: { key: "99999-wrongkey00000000" } });
  assert.equal(bad.status, 400);
  assert.match(bad.body.error, /недійсний/);
  assert.equal((await call("/pp/key", { json: { key: "не ключ" } })).status, 400);
  assert.deepEqual((await call("/pp/key")).body, { configured: false, fromEnv: false });
  assert.deepEqual((await call("/pp/key", { json: { key: KEY } })).body, { configured: true, fromEnv: false });
  assert.equal(store.getSetting("pixabay_key"), KEY);
  assert.ok(!JSON.stringify((await call("/pp/key")).body).includes(KEY), "ключ на клієнт не віддаємо");
  // Ключ зі змінної середовища важливіший і в адмінці не змінюється
  process.env.PIXABAY_API_KEY = "env-key-000000000000";
  assert.deepEqual((await call("/pp/key")).body, { configured: true, fromEnv: true });
  assert.equal((await call("/pp/key", { json: { key: KEY } })).status, 400);
  delete process.env.PIXABAY_API_KEY;
});

test("адмінка: пошук у Pixabay, кеш, позначка «вже є», додавання з файлами, видалення прибирає файли", async () => {
  mode = "ok";
  resetImageCaches();
  const found = await call("/pp/search?q=goat&page=2");
  assert.equal(found.status, 200);
  assert.equal(lastQuery?.get("safesearch"), "true");
  assert.equal(lastQuery?.get("image_type"), "photo");
  assert.equal(lastQuery?.get("lang"), "en");
  assert.equal(found.body.pageCount, 5);
  const results = found.body.results as (PPImageData & { inLibrary: boolean })[];
  assert.equal(results.length, 4);
  assert.deepEqual(
    { id: results[0].id, license: results[0].license, source: results[0].source, url: results[0].url, creator: results[0].creator, inLibrary: results[0].inLibrary },
    { id: "px-20", license: "pixabay", source: "pixabay", url: "https://pixabay.com/photos/20/", creator: "автор 20", inLibrary: false },
  );
  assert.equal(ppCredit(results[0]), "автор 20 · ліцензія Pixabay · pixabay");

  // Однаковий запит — з кешу (Pixabay просить кешувати добу)
  const calls = apiCalls;
  await call("/pp/search?q=goat&page=2");
  assert.equal(apiCalls, calls);
  // Кирилиця — мовою з підтримкою; сторінка за межами — порожньо
  await call("/pp/search?q=клоун");
  assert.equal(lastQuery?.get("lang"), "ru");
  const far = await call("/pp/search?q=goat&page=9");
  assert.deepEqual(far.body.results, []);

  const preview = await call(`/pp/preview/${results[1].id}`);
  assert.equal(preview.status, 200);
  assert.equal((preview.body as Buffer).length, JPEG.length);
  assert.equal((await call("/pp/preview/px-abc")).status, 404);

  const pack = (await call("/packs", { json: { game: "powerpointer", title: "Мої кози" } })).body;
  const failing = { ...results[0], id: "px-13" };
  const report = await call(`/packs/${pack.id}/pp-images`, { json: { images: [...results, results[0], failing, { id: "../../etc" }] } });
  assert.deepEqual(report.body, { added: 4, duplicates: 1, failed: 2 });
  for (const r of results) assert.ok(fs.existsSync(path.join(imageDir(), `${r.id}.jpg`)), "файл на диску");

  // Після перезапуску (кеш порожній) адресу картинки знаходимо за id
  resetImageCaches();
  const late = await call(`/packs/${pack.id}/pp-images`, { json: { images: [{ ...results[0], id: "px-777" }] } });
  assert.deepEqual(late.body, { added: 1, duplicates: 0, failed: 0 });

  const again = await call("/pp/search?q=goat&page=2");
  assert.ok((again.body.results as { inLibrary: boolean }[]).every((r) => r.inLibrary), "уже в бібліотеці");

  // CSV і ШІ для картинок — ні
  assert.equal((await call(`/packs/${pack.id}/import`, { json: { csv: "id\npx-1" } })).status, 400);

  // Видалили картинку — файл прибрано; видалили набір — теж
  const items = (await call(`/packs/${pack.id}/items`)).body as { id: string; data: PPImageData }[];
  await call("/items/bulk", { json: { ids: [items[0].id], action: "delete" } });
  assert.ok(!fs.existsSync(path.join(imageDir(), `${items[0].data.id}.jpg`)));
  assert.ok(fs.existsSync(path.join(imageDir(), `${items[1].data.id}.jpg`)));
  await call(`/packs/${pack.id}`, { method: "DELETE" });
  assert.equal(fs.readdirSync(imageDir()).length, 0);
  assert.equal(store.imageIds().size, bundledImages().length, "базовий набір не чіпали");
});

test("адмінка: Pixabay зайнятий чи лежить — зрозуміла помилка", async () => {
  resetImageCaches();
  mode = "busy";
  const busy = await call("/pp/search?q=cat");
  assert.equal(busy.status, 502);
  assert.match(busy.body.error, /42 с/);
  mode = "down";
  assert.match((await call("/pp/search?q=cat")).body.error, /503/);
  mode = "ok";
});

function play(content: { id: string; data: unknown }[], names = ["Оля", "Петро", "Іра", "Тарас"]) {
  const t = fakeContext<PPPublic, PPPrivate>(names, content);
  const game = new PowerpointerGame(t.ctx);
  game.start();
  t.until("titles");
  t.advance(PP_TIMING.titles);
  const seen: string[] = [];
  const kinds: string[] = [];
  for (let talk = 0; talk < names.length; talk++) {
    t.until("present");
    for (let guard = 0; t.pub.phase === "present" && guard < 20; guard++) {
      const a = t.priv[t.pub.assistant!];
      if (a.optionsFor !== null && t.pub.kinds[a.optionsFor] === "picture") seen.push(...a.options.map((o) => o.picture?.id ?? "текст"));
      t.advance(PP_TIMING.slideMin);
      game.onAction(t.pub.speaker!, { type: "next" });
      if (t.pub.slide) kinds.push(t.pub.slide.kind);
    }
  }
  game.dispose();
  return { seen, kinds };
}

test("у грі: варіанти лише з відібраних картинок, без повторів, поки вистачає", () => {
  const content = store.gameContent<PPImageData>("powerpointer", false);
  const { seen } = play(content);
  assert.ok(seen.length >= 4 * 3, "щонайменше одна картинка на доповідь");
  assert.equal(new Set(seen).size, seen.length);
  const allowed = new Set(content.map((c) => c.data.id));
  assert.ok(seen.every((id) => allowed.has(id)));
});

test("у грі: мало картинок — повторюються; немає зовсім — замість картинки текст", () => {
  const few = store.gameContent<PPImageData>("powerpointer", false).slice(0, 4);
  const { seen } = play(few, ["А", "Б", "В"]);
  assert.ok(seen.length > 0 && seen.every((id) => few.some((c) => c.data.id === id)));
  const { kinds } = play([], ["А", "Б", "В"]);
  assert.ok(!kinds.includes("picture"));
  assert.ok(kinds.filter((k) => k === "text").length >= 3 * 2);
});
