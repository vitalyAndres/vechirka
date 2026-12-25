import { test } from "node:test";
import assert from "node:assert/strict";
import net from "node:net";
import os from "node:os";
import fs from "node:fs";
import path from "node:path";
import https from "node:https";
import http from "node:http";
import { X509Certificate } from "node:crypto";
import type { RevPrivate, RevPublic } from "@vechirka/shared";
import { adpcmDecode, adpcmEncode, chew, clean, mimic, peaks, RATE, reversed, similarity, stretch, type Pcm } from "../src/games/reverse/dsp.ts";
import { REV_PHRASES, revDecoys, syllables } from "../src/games/reverse/phrases.ts";
import { reverseGame, REV_TIMING } from "../src/games/reverse/ReverseGame.ts";
import { clipCount, reverseRouter, voiced, voicedPhrases } from "../src/games/reverse/tapes.ts";
import { listenSecure, selfSigned } from "../src/secure.ts";
import { fakeContext } from "./fakeContext.ts";
import express from "express";

const sine = (ms: number, f = 220) => Float32Array.from({ length: (RATE * ms) / 1000 }, (_, i) => 0.4 * Math.sin((2 * Math.PI * f * i) / RATE));
const pad = (x: Pcm, ms: number) => Float32Array.from([...new Float32Array((RATE * ms) / 1000), ...x, ...new Float32Array((RATE * ms) / 1000)]);

test("усі фрази озвучено, тексти унікальні й короткі", () => {
  assert.equal(voicedPhrases().length, REV_PHRASES.length, "запустіть scripts/reverse-pack.ts");
  assert.equal(new Set(REV_PHRASES.map((p) => p.text)).size, REV_PHRASES.length);
  for (const p of REV_PHRASES) {
    assert.ok(p.size >= 3 && p.size <= 11, `${p.text}: ${p.size} складів`);
    const s = voiced(p).length / RATE;
    assert.ok(s > 0.5 && s < 4, `${p.text}: ${s} с`);
  }
  assert.equal(syllables("Мамо, я вдома"), 5);
});

test("стиснення звуку зберігає хвилю", () => {
  const x = sine(300);
  const y = adpcmDecode(adpcmEncode(x));
  let err = 0;
  for (let i = 200; i < x.length; i++) err += (x[i] - y[i]) ** 2;
  assert.ok(Math.sqrt(err / x.length) < 0.02);
});

test("перевернуте двічі — те саме", () => {
  const x = voiced(REV_PHRASES[0]);
  assert.deepEqual(reversed(reversed(x)), x);
});

test("clean: обрізає тишу, підіймає тихий голос, відкидає порожній запис", () => {
  const x = clean(pad(sine(600).map((v) => v * 0.1), 700))!;
  assert.ok(Math.abs(x.length / RATE - 0.7) < 0.08, `${x.length / RATE}`);
  assert.ok(Math.max(...x) > 0.2);
  assert.equal(clean(new Float32Array(RATE)), null);
  assert.equal(clean(new Float32Array(10)), null);
  assert.equal(clean(Float32Array.from({ length: RATE }, () => (Math.random() - 0.5) * 0.004)), null, "шипіння — не голос");
});

test("схожість: точний повтор високо, чужа фраза низько, каша посередині", () => {
  const list = voicedPhrases();
  let good = 0;
  let bad = 0;
  let mid = 0;
  const n = 12;
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < n; i++) {
    const at = (k: number) => reversed(voiced(list[(i * 7 + k) % list.length]));
    const others = [at(3), at(11), at(19), at(23)];
    good += similarity(at(0), stretch(at(0), 1.12), others);
    bad += similarity(at(0), at(29), others);
    mid += similarity(at(0), mimic(at(0), 0.9, at(31), rnd), others);
  }
  assert.ok(good / n > 85, `повтор ${good / n}`);
  assert.ok(bad / n < 25, `чужа ${bad / n}`);
  assert.ok(mid / n > bad / n && mid / n < good / n, `каша ${mid / n}`);
});

test("хвиля для малюнка й зажована плівка", () => {
  const p = peaks(sine(500), 40);
  assert.equal(p.length, 40);
  assert.ok(p.every((v) => v >= 0 && v <= 99));
  assert.ok(chew(sine(500)).length > 1000);
});

test("хибні варіанти не збігаються з правильним", () => {
  const pool = REV_PHRASES.map((p) => p.text);
  const d = revDecoys("Кіт на дивані", pool, 4, Math.random);
  assert.equal(new Set([...d, "Кіт на дивані"]).size, 5);
});

// ---------- Гра ----------

/** Компанія людей із мікрофоном екрана; запис надсилаємо, як це робить браузер, — через HTTP */
async function party(names: string[], mode: string, tv: boolean | null = true) {
  const f = fakeContext<RevPublic, RevPrivate>(names);
  const game = reverseGame.create({ ...f.ctx, mode });
  const app = express().use("/reverse", reverseRouter());
  const server = http.createServer(app);
  await new Promise<void>((r) => server.listen(0, r));
  const base = `http://127.0.0.1:${(server.address() as net.AddressInfo).port}/reverse`;
  game.start();
  if (tv !== null) await fetch(`${base}/mic/${f.pub.studio}?ok=${tv ? 1 : 0}`, { method: "POST" });
  const send = (x: Pcm) => {
    const b = Buffer.alloc(x.length * 2);
    x.forEach((v, i) => b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, v)) * 32767), i * 2));
    return fetch(`${base}/take/${f.pub.rec!.key}`, { method: "POST", headers: { "Content-Type": "application/octet-stream" }, body: b });
  };
  /** Послухати, що щойно звучало з ТВ */
  const hear = async (url: string) => {
    const b = Buffer.from(await (await fetch(base.replace("/reverse", "") + url)).arrayBuffer());
    return Float32Array.from({ length: (b.length - 44) / 2 }, (_, i) => b.readInt16LE(44 + i * 2) / 32768);
  };
  const act = (id: string, a: unknown) => game.onAction(id, a);
  const state = () => f.pub.rec?.state as string | undefined;
  /** Один запис чергового гравця */
  const speak = async (x: Pcm, keep = true) => {
    const id = f.pub.rec!.by;
    act(id, { type: "rec", on: true });
    assert.equal(state(), "on");
    f.advance(1200);
    act(id, { type: "rec", on: false });
    const res = await send(x);
    assert.equal(res.status, 204);
    if (keep && state() === "done") act(id, { type: "send" });
  };
  return { f, game, base, send, hear, act, speak, close: () => (game.dispose(), server.close()) };
}

test("таємна касета: слухаємо, повторюємо, вгадуємо, бали за схожість і відповідь", async () => {
  const g = await party(["Оля", "Петро", "Марта"], "guess");
  const { f } = g;
  f.until("listen");
  assert.equal(f.pub.text, null, "фраза ще таємна");
  f.advance(REV_TIMING.gap + 10);
  assert.equal(f.pub.play?.what, "back");
  const heard = await g.hear(f.pub.play!.clip.url);
  f.until("rec");
  assert.equal(f.pub.performers.length, 2);
  await g.speak(heard); // ідеальний повтор
  assert.equal(f.pub.turn, 1);
  await g.speak(sine(900, 300)); // мугикання
  assert.equal(f.pub.phase, "flip");
  assert.equal(f.pub.options.length, 5);
  assert.ok(f.pub.takes.every((x) => x.sim === null), "оцінка ще прихована");
  f.advance(REV_TIMING.gap * 2 + 10);
  assert.equal(f.pub.play?.what, "flip");
  assert.equal(f.pub.takes.filter((x) => x.flip).length, 1, "друга касета ще не звучала");
  const early = f.pub.worth;
  g.act("p0", { type: "answer", i: 0 });
  g.act("p0", { type: "answer", i: 1 });
  f.advance(4000);
  assert.ok(f.pub.worth < early, "пізніше — дешевше");
  g.act("p1", { type: "answer", i: 1 });
  g.act("p2", { type: "answer", i: 2 });
  f.until("reveal");
  const r = f.pub.reveal!;
  assert.deepEqual(r.guesses, { p0: 0, p1: 1, p2: 2 });
  assert.equal(f.pub.options[r.right!], f.pub.text);
  const [a, b] = f.pub.takes;
  assert.ok(a.sim! > 95 && b.sim! < 30, `${a.sim} ${b.sim}`);
  assert.ok(r.gained[a.by] >= a.sim! * 4);
  g.close();
  assert.equal(clipCount(), 0, "записи не лишаються після гри");
});

test("папуги: автор обирає й записує, решта повторює, голосування не за себе", async () => {
  const g = await party(["Оля", "Петро", "Марта", "Іван"], "parrot");
  const { f } = g;
  f.until("write");
  const author = f.pub.author!;
  assert.equal(f.priv[author].picks?.length, 4);
  assert.ok(Object.keys(f.priv).every((id) => id === author || !f.priv[id].picks));
  g.act("p9", { type: "pick", i: 0 });
  g.act(author, { type: "own", text: "  Моя   фраза " });
  assert.equal(f.pub.phase, "say");
  await g.speak(voiced(REV_PHRASES[4]));
  assert.equal(f.pub.phase, "listen");
  assert.equal(f.pub.text, "Моя фраза");
  assert.ok(!f.pub.performers.includes(author));
  f.until("rec");
  for (let k = 0; k < 3; k++) await g.speak(reversed(voiced(REV_PHRASES[4 + k])));
  f.until("vote");
  const [x, y] = f.pub.performers;
  g.act(x, { type: "vote", id: x });
  assert.equal(f.priv[x].vote, null);
  g.act(x, { type: "vote", id: y });
  g.act(author, { type: "vote", id: y });
  f.until("reveal");
  assert.ok(f.pub.reveal!.gained[y] >= 200);
  assert.ok(f.pub.reveal!.gained[author] > 0, "автор теж отримує бали");
  g.close();
});

test("ланцюжок: кожен чує попередній запис, перевертаємо з кінця", async () => {
  const g = await party(["Оля", "Петро", "Марта"], "chain");
  const { f } = g;
  f.until("rec");
  const [a, b, c] = f.pub.performers;
  await g.speak(sine(700, 200));
  f.advance(REV_TIMING.gap + 20);
  const heard = await g.hear(f.pub.play!.clip.url);
  assert.ok(Math.abs(heard.length / RATE - 0.7) < 0.1, "грає повтор першого, а не оригінал");
  await g.speak(sine(800, 260));
  await g.speak(sine(900, 320));
  f.advance(REV_TIMING.gap * 2 + 10);
  assert.equal(f.pub.play?.by, c);
  assert.deepEqual(f.pub.takes.map((x) => x.by), [a, b, c]);
  assert.deepEqual(f.pub.takes.map((x) => !!x.flip), [false, false, true]);
  g.close();
});

test("альбатрос жує плівку, коли людина готується до запису", async () => {
  const g = await party(["Оля", "Петро"], "guess");
  const { f } = g;
  f.until("rec");
  f.advance(2500);
  const plan = g.game.albatross!();
  assert.equal(plan?.el, "rev-reel");
  const before = f.pub.play?.id ?? 0;
  f.advance(3000);
  assert.ok(f.pub.play && f.pub.play.id > before, "зажований зразок зазвучав");
  assert.equal(f.pub.play.what, "back");
  g.act(f.pub.rec!.by, { type: "rec", on: true });
  assert.equal(g.game.albatross!(), null, "під час запису не заважає");
  g.close();
});

test("запис: тиша — ще раз, переписати можна раз, повтори скінченні", async () => {
  const g = await party(["Оля", "Петро"], "guess");
  const { f } = g;
  f.until("rec");
  const id = f.pub.rec!.by;
  await g.speak(new Float32Array(RATE), false);
  assert.equal(f.pub.rec!.state, "ready");
  assert.equal(f.pub.rec!.error, "quiet");
  await g.speak(sine(700), false);
  assert.equal(f.pub.rec!.state, "done");
  g.act(id, { type: "redo" });
  assert.equal(f.pub.rec!.state, "ready");
  await g.speak(sine(800), false);
  g.act(id, { type: "redo" });
  assert.equal(f.pub.rec!.state, "done", "друга спроба остання");
  f.advance(REV_TIMING.keep + 50);
  assert.equal(f.pub.turn, 1);
  const next = f.pub.rec!.by;
  let n = 0;
  for (let i = 0; i < 5; i++) {
    f.advance(i < 4 ? 3600 : 0);
    const was = f.pub.rec!.replays;
    g.act(next, { type: "replay", slow: true });
    n += was - f.pub.rec!.replays;
  }
  assert.equal(n, 4);
  // Кнопку не відпускають — плівка скінчується сама
  g.act(next, { type: "rec", on: true });
  f.advance(6100);
  assert.equal(f.pub.rec!.state, "busy");
  f.advance(REV_TIMING.upload + 50);
  assert.equal(f.pub.rec!.error, "lost");
  g.close();
});

test("ніхто не пише — гра однаково доходить до фіналу", async () => {
  for (const mode of ["main", "parrot", "chain"]) {
    const g = await party(["Оля", "Петро", "Марта"], mode);
    for (let i = 0; i < 4000 && g.f.pub.phase !== "final"; i++) g.f.advance(500);
    assert.equal(g.f.pub.phase, "final", mode);
    g.close();
  }
});

test("без мікрофона екрана чекаємо; телефон із мікрофоном запускає гру", async () => {
  const g = await party(["Оля", "Петро"], "guess", false);
  const { f } = g;
  f.advance(REV_TIMING.intro + 90_000);
  assert.equal(f.pub.phase, "mic");
  assert.equal(f.pub.timer, null);
  g.act("p0", { type: "mic", ok: true });
  assert.ok(f.pub.timer, "решті дали час");
  g.act("p1", { type: "mic", ok: true });
  f.until("rec");
  assert.equal(f.pub.rec!.device, "phone");
  g.close();
});

test("пропуск без жодного мікрофона не ламає гру", async () => {
  const g = await party(["Оля", "Петро"], "main", false);
  g.f.until("mic");
  assert.equal(g.game.hostSkip!(), true);
  assert.equal(g.f.pub.phase, "final");
  g.close();
});

test("черговий вийшов — хід далі; автор вийшов — читає диктор", async () => {
  const g = await party(["Оля", "Петро", "Марта", "Іван"], "parrot");
  const { f } = g;
  f.until("write");
  f.players.find((p) => p.id === f.pub.author)!.connected = false;
  g.game.onConnectionChange!(f.pub.author!);
  assert.equal(f.pub.phase, "listen");
  f.until("rec");
  const who = f.pub.rec!.by;
  f.players.find((p) => p.id === who)!.connected = false;
  g.game.onConnectionChange!(who);
  assert.notEqual(f.pub.rec!.by, who);
  g.close();
});

test("запис приймаємо один раз і лише за правильним ключем", async () => {
  const g = await party(["Оля", "Петро"], "guess");
  g.f.until("rec");
  const key = g.f.pub.rec!.key;
  await g.speak(sine(700));
  const post = (k: string) => fetch(`${g.base}/take/${k}`, { method: "POST", headers: { "Content-Type": "application/octet-stream" }, body: Buffer.alloc(100) });
  assert.equal((await post(key)).status, 410);
  assert.equal((await post("nope")).status, 410);
  assert.equal((await fetch(`${g.base}/a/nope`)).status, 404);
  g.close();
});

// ---------- https для телефонів ----------

test("самопідписаний сертифікат читається й підходить до адреси", () => {
  const { cert } = selfSigned(["localhost", "192.168.1.7"]);
  const x = new X509Certificate(cert);
  assert.equal(x.checkIP("192.168.1.7"), "192.168.1.7");
  assert.equal(x.checkHost("localhost"), "localhost");
  assert.ok(x.verify(x.publicKey));
});

test("https-порт передає запити на звичайний і зберігає сертифікат", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "vk-https-"));
  const plain = http.createServer((q, r) => r.end(`так: ${q.url}`));
  await new Promise<void>((r) => plain.listen(0, r));
  const target = (plain.address() as net.AddressInfo).port;
  const free = await new Promise<number>((r) => {
    const s = net.createServer().listen(0, () => {
      const p = (s.address() as net.AddressInfo).port;
      s.close(() => r(p));
    });
  });
  assert.equal(await listenSecure(free, target, dir, "127.0.0.1"), free);
  assert.equal(await listenSecure(free, target, dir, "127.0.0.1"), null, "зайнятий порт — не привід падати");
  const ca = (JSON.parse(fs.readFileSync(path.join(dir, "https.json"), "utf8")) as { cert: string }).cert;
  const text = await new Promise<string>((ok, no) =>
    https.get({ host: "127.0.0.1", port: free, path: "/x", ca, agent: false }, (r) => {
      let s = "";
      r.on("data", (d) => (s += d)).on("end", () => ok(s));
    }).on("error", no),
  );
  assert.equal(text, "так: /x");
  plain.close();
  fs.rmSync(dir, { recursive: true });
});
