import { test, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import type { AddressInfo } from "node:net";
import { PP_SLIDES, type PPPrivate, type PPPublic } from "@vechirka/shared";
import { ImageFeed, bundledPhotos, licenseLabel, ppImageRoute, resetImageCaches } from "../src/games/powerpointer/images.ts";
import { PowerpointerGame, PP_TIMING } from "../src/games/powerpointer/PowerpointerGame.ts";
import { fakeContext } from "./fakeContext.ts";

const BUNDLE = path.resolve(import.meta.dirname, "../assets/pp-images");
const seq = () => {
  let s = 7;
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
};
const until = async (fn: () => boolean, ms = 3000) => {
  const start = Date.now();
  while (!fn()) {
    if (Date.now() - start > ms) throw new Error("timeout");
    await new Promise((r) => setTimeout(r, 20));
  }
};

/** Мінімальний «Openverse»: пошук і прев'ю */
const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(5000, 7)]);
let mode: "ok" | "down" = "ok";
let requests = 0;
const fake = http.createServer((req, res) => {
  requests++;
  if (mode === "down") return void res.writeHead(503).end();
  const url = new URL(req.url!, "http://x");
  const thumb = url.pathname.match(/^\/v1\/images\/([0-9a-f-]{36})\/thumb\/$/);
  if (thumb) return void res.writeHead(200, { "content-type": "image/jpeg" }).end(JPEG);
  if (url.pathname === "/v1/images/") {
    const q = url.searchParams.get("q")!;
    const results = Array.from({ length: 6 }, (_, i) => {
      const hex = Buffer.from(`${q}|${url.searchParams.get("page")}|${i}`).toString("hex").padEnd(32, "0").slice(-32);
      return {
        id: `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`,
        title: `${q} ${i}`,
        creator: `автор ${i}`,
        license: "by-sa",
        license_version: "2.0",
        source: "flickr",
        mature: i === 5,
        width: 800,
        height: 600,
      };
    });
    return void res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ results }));
  }
  res.writeHead(404).end();
});
await new Promise<void>((r) => fake.listen(0, "127.0.0.1", r));
process.env.PP_IMAGES_API = `http://127.0.0.1:${(fake.address() as AddressInfo).port}/v1`;
after(() => fake.close());

function serve(id: string) {
  const out: { status: number; type?: string; body?: Buffer; file?: string } = { status: 200 };
  const res = {
    set: () => res,
    status: (s: number) => ((out.status = s), res),
    type: (t: string) => ((out.type = t), res),
    send: (b: Buffer) => ((out.body = b), res),
    sendFile: (f: string) => ((out.file = f), res),
    end: () => res,
  };
  ppImageRoute({ params: { id } } as never, res as never);
  return out;
}

test("вбудований набір: досить фото на гру з 8 гравців, у кожного є файл і підпис", () => {
  const photos = bundledPhotos();
  assert.ok(photos.length >= 30, `фото: ${photos.length}`);
  assert.equal(new Set(photos.map((p) => p.id)).size, photos.length);
  for (const p of photos) {
    assert.ok(fs.statSync(path.join(BUNDLE, `${p.id}.jpg`)).size > 3000, p.id);
    assert.match(p.credit, /суспільне надбання|CC0/, p.id);
  }
  assert.equal(licenseLabel("by-nc-sa", "2.0"), "CC BY-NC-SA 2.0");
  assert.equal(licenseLabel("pdm"), "суспільне надбання");
});

test("без мережі: стрічка видає фото з вбудованого набору без повторів, сервер їх віддає", () => {
  process.env.PP_IMAGES_ONLINE = "0";
  const before = requests;
  const used = new Set<string>();
  const feed = new ImageFeed(seq(), 30, used);
  const got = Array.from({ length: 30 }, () => feed.take()!);
  assert.equal(new Set(got.map((p) => p.id)).size, 30);
  assert.equal(requests, before, "у мережу не ходили");
  assert.ok(used.has(`img:${got[0].id}`), "кімната пам'ятає показані фото");
  assert.ok(serve(got[0].id).file?.endsWith(`${got[0].id}.jpg`));
  assert.equal(serve("../../etc/passwd").status, 404);
  assert.equal(serve("00000000-0000-0000-0000-000000000000").status, 404);
});

test("з мережею: шукає у фоні, бере по 2 фото з запиту від різних авторів, без «дорослих», кешує прев'ю", async () => {
  process.env.PP_IMAGES_ONLINE = "1";
  mode = "ok";
  resetImageCaches();
  const feed = new ImageFeed(seq(), 8, new Set());
  await until(() => feed.onlineReady >= 8);
  const got = Array.from({ length: 8 }, () => feed.take()!);
  assert.ok(got.every((p) => p.credit === `${p.credit.split(" · ")[0]} · CC BY-SA 2.0 · flickr`));
  assert.ok(got.every((p) => !p.title.endsWith(" 5")), "mature-фото відкинуто");
  const served = serve(got[0].id);
  assert.equal(served.type, "image/jpeg");
  assert.equal(served.body?.length, JPEG.length);
  feed.stop();
});

test("Openverse лежить: стрічка швидко здається й видає запасні фото", async () => {
  process.env.PP_IMAGES_ONLINE = "1";
  mode = "down";
  resetImageCaches();
  const feed = new ImageFeed(seq(), 9, new Set());
  const p = feed.take();
  assert.ok(p && bundledPhotos().some((b) => b.id === p.id));
  await feed.done;
  assert.equal(feed.onlineReady, 0);
  // Після збою Openverse якийсь час не смикаємо: наступна гра одразу бере запасні фото
  const before = requests;
  new ImageFeed(seq(), 9, new Set()).stop();
  await new Promise((r) => setTimeout(r, 100));
  assert.equal(requests, before);
  feed.stop();
});

test("у грі: варіанти асистента — різні фото, і за гру фото не повторюються", () => {
  process.env.PP_IMAGES_ONLINE = "0";
  const t = fakeContext<PPPublic, PPPrivate>(["Оля", "Петро", "Іра", "Тарас"]);
  const game = new PowerpointerGame(t.ctx);
  game.start();
  t.until("titles");
  t.advance(PP_TIMING.titles);
  const seen: string[] = [];
  for (let talk = 0; talk < 4; talk++) {
    t.until("pick");
    t.until("present");
    for (let guard = 0; t.pub.phase === "present" && guard < 20; guard++) {
      const a = t.priv[t.pub.assistant!];
      if (a.optionsFor !== null && PP_SLIDES[a.optionsFor] === "picture") seen.push(...a.options.map((o) => o.picture!.id));
      t.advance(PP_TIMING.slideMin);
      game.onAction(t.pub.speaker!, { type: "next" });
    }
  }
  assert.equal(seen.length, 4 * 3 * 3);
  assert.equal(new Set(seen).size, seen.length);
  game.dispose();
});
