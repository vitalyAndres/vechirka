import { test, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import express from "express";
import type { AddressInfo } from "node:net";
import { CONTENT_SPECS, PP_SLIDES, ppCredit, ppLicenseLabel, type PPImageData, type PPPrivate, type PPPublic } from "@vechirka/shared";
import { bundledImages, imageDir, resetImageCaches } from "../src/games/powerpointer/images.ts";
import { PowerpointerGame, PP_TIMING } from "../src/games/powerpointer/PowerpointerGame.ts";
import { ContentStore } from "../src/content/store.ts";
import { adminRouter } from "../src/content/adminApi.ts";
import { fakeContext } from "./fakeContext.ts";

const BUNDLE = path.resolve(import.meta.dirname, "../assets/pp-images");
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "vk-pp-"));

// ---------- Імітація Openverse ----------

const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(5000, 7)]);
const uuid = (n: number) => `${String(n).padStart(8, "0")}-0000-4000-8000-000000000000`;
let mode: "ok" | "busy" | "down" = "ok";
let lastQuery: URLSearchParams | null = null;
const fake = http.createServer((req, res) => {
  const url = new URL(req.url!, "http://x");
  if (mode === "busy") return void res.writeHead(429, { "retry-after": "42" }).end();
  if (mode === "down") return void res.writeHead(503).end();
  const thumb = url.pathname.match(/^\/v1\/images\/([0-9a-f-]{36})\/thumb\/$/);
  if (thumb) return void (thumb[1] === uuid(13) ? res.writeHead(424).end() : res.writeHead(200, { "content-type": "image/jpeg" }).end(JPEG));
  if (url.pathname === "/v1/images/") {
    lastQuery = url.searchParams;
    const page = Number(url.searchParams.get("page"));
    const results = Array.from({ length: 4 }, (_, i) => ({
      id: uuid(page * 10 + i),
      title: `${url.searchParams.get("q")} ${i}`,
      creator: `автор ${i}`,
      license: "by-sa",
      license_version: "2.0",
      source: "flickr",
      foreign_landing_url: `https://example.org/${i}`,
      mature: i === 3,
      width: 800,
      height: 600,
    }));
    return void res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ results, page_count: 5, result_count: 100 }));
  }
  res.writeHead(404).end();
});
await new Promise<void>((r) => fake.listen(0, "127.0.0.1", r));
process.env.PP_IMAGES_API = `http://127.0.0.1:${(fake.address() as AddressInfo).port}/v1`;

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

test("вбудований набір: фото в суспільному надбанні / CC0, у кожного є файл", () => {
  const imgs = bundledImages();
  assert.ok(imgs.length >= 30, `фото: ${imgs.length}`);
  assert.equal(new Set(imgs.map((p) => p.id)).size, imgs.length);
  for (const p of imgs) {
    assert.ok(fs.statSync(path.join(BUNDLE, `${p.id}.jpg`)).size > 3000, p.id);
    assert.ok(["pdm", "cc0"].includes(p.license), p.id);
    assert.ok(CONTENT_SPECS.powerpointer.validate({ ...p }).ok, p.id);
  }
  assert.equal(ppLicenseLabel("by-nc-sa", "2.0"), "CC BY-NC-SA 2.0");
  assert.equal(ppCredit({ creator: "", license: "pdm", licenseVersion: "", source: "wikimedia" }), "автор невідомий · суспільне надбання · wikimedia");
});

test("сховище: базовий набір картинок створюється один раз і йде в гру", () => {
  const packs = store.listPacks("powerpointer");
  assert.equal(packs.length, 1);
  assert.equal(packs[0].counts.approved, bundledImages().length);
  assert.equal(store.gameContent<PPImageData>("powerpointer", false).length, bundledImages().length);
  assert.equal(store.imageIds().size, bundledImages().length);
});

test("адмінка: пошук в Openverse, позначка «вже є», додавання вибраних з файлами, видалення прибирає файли", async () => {
  mode = "ok";
  resetImageCaches();
  assert.equal((await call("/pp/search?q=goat")).status, 401, "без входу не можна");
  await call("/login", { json: { password: "секрет" } });

  const found = await call("/pp/search?q=goat&page=2&free=1");
  assert.equal(found.status, 200);
  assert.equal(lastQuery?.get("license"), "cc0,pdm", "лише вільні ліцензії");
  assert.equal(lastQuery?.get("mature"), "false");
  const results = found.body.results as (PPImageData & { inLibrary: boolean })[];
  assert.equal(results.length, 3, "«дорослі» відкинуто");
  assert.deepEqual(
    { id: results[0].id, license: results[0].license, licenseVersion: results[0].licenseVersion, url: results[0].url, inLibrary: results[0].inLibrary },
    { id: uuid(20), license: "by-sa", licenseVersion: "2.0", url: "https://example.org/0", inLibrary: false },
  );

  const preview = await call(`/pp/preview/${uuid(21)}`);
  assert.equal(preview.status, 200);
  assert.equal((preview.body as Buffer).length, JPEG.length);

  const pack = (await call("/packs", { json: { game: "powerpointer", title: "Мої кози" } })).body;
  const failing = { ...results[0], id: uuid(13) };
  const report = await call(`/packs/${pack.id}/pp-images`, { json: { images: [...results, results[0], failing, { id: "../../etc" }] } });
  assert.deepEqual(report.body, { added: 3, duplicates: 1, failed: 2 });
  for (const r of results) assert.ok(fs.existsSync(path.join(imageDir(), `${r.id}.jpg`)), "файл на диску");

  const again = await call("/pp/search?q=goat&page=2");
  assert.ok((again.body.results as { inLibrary: boolean }[]).every((r) => r.inLibrary), "уже в бібліотеці");

  // CSV і ШІ для картинок — ні
  assert.equal((await call(`/packs/${pack.id}/import`, { json: { csv: "id\n" + uuid(1) } })).status, 400);

  // Видалили картинку — файл прибрано; видалили набір — теж
  const items = (await call(`/packs/${pack.id}/items`)).body as { id: string; data: PPImageData }[];
  await call("/items/bulk", { json: { ids: [items[0].id], action: "delete" } });
  assert.ok(!fs.existsSync(path.join(imageDir(), `${items[0].data.id}.jpg`)));
  assert.ok(fs.existsSync(path.join(imageDir(), `${items[1].data.id}.jpg`)));
  await call(`/packs/${pack.id}`, { method: "DELETE" });
  assert.equal(fs.readdirSync(imageDir()).length, 0);
  assert.equal(store.imageIds().size, bundledImages().length, "базовий набір не чіпали");
});

test("адмінка: Openverse зайнятий чи лежить — зрозуміла помилка", async () => {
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
      if (a.optionsFor !== null && PP_SLIDES[a.optionsFor] === "picture") seen.push(...a.options.map((o) => o.picture?.id ?? "текст"));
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
  assert.equal(seen.length, 4 * 3 * 3);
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
  assert.ok(kinds.filter((k) => k === "text").length >= 3 * 5);
});
