import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { ClipCache } from "../src/tts/cache.ts";
import { audioFromFrame, hedge, longVoiceName, secMsGec, ssmlMessage } from "../src/tts/edge.ts";
import { googleChunks } from "../src/tts/google.ts";
import { piperSpeak, piperVoices, wav } from "../src/tts/piper.ts";

test("edge: токен Sec-MS-GEC v2 — CS64 і SHA-256, однаковий у межах 5 хвилин", () => {
  const t = 1_765_000_000 - (1_765_000_000 % 300);
  const a = secMsGec(t + 1);
  assert.match(a, /^[0-9A-F]{16}-[0-9A-F]{64}$/);
  assert.equal(secMsGec(t + 299), a);
  assert.notEqual(secMsGec(t + 301), a);
  // Еталони з edge-tts 7.4.2 (generate_sec_ms_gec_v2)
  assert.equal(secMsGec(1700000000), "2CD23A2CA0B2595A-F3C846C370E05F9CC83ACC5F995C5F5D87A4D0F14CE8936A0F902E64099E38A2");
  assert.equal(secMsGec(1798000123), "E34A083DE9C21528-206EE26E9122C0E7BCAC71A0308AF76C228639BE8FC3CF947FB2F5A7D6D73292");
});

test("edge: SSML екранує текст і задає швидкість і висоту", () => {
  assert.equal(longVoiceName("uk-UA-OstapNeural"), "Microsoft Server Speech Text to Speech Voice (uk-UA, OstapNeural)");
  const m = ssmlMessage(`Том & "Джері" <3`, "uk-UA-PolinaNeural", 1.2, 0.9, "abc");
  assert.match(m, /^X-RequestId:abc\r\n/);
  assert.match(m, /Path:ssml\r\n\r\n<speak/);
  assert.ok(m.includes("Том &amp; &quot;Джері&quot; &lt;3"));
  assert.ok(m.includes("rate='+20%'"));
  assert.ok(m.includes("pitch='-15Hz'"));
  assert.ok(m.includes("(uk-UA, PolinaNeural)"));
});

test("edge: аудіо з бінарного кадру", () => {
  const header = Buffer.from("X-RequestId:1\r\nContent-Type:audio/mpeg\r\nPath:audio\r\n");
  const len = Buffer.alloc(2);
  len.writeUInt16BE(header.length);
  const mp3 = Buffer.from([0xff, 0xf3, 1, 2, 3]);
  assert.deepEqual(audioFromFrame(Buffer.concat([len, header, mp3])), mp3);
  const other = Buffer.from("Path:turn.start\r\n");
  len.writeUInt16BE(other.length);
  assert.equal(audioFromFrame(Buffer.concat([len, other])), null);
  assert.equal(audioFromFrame(Buffer.alloc(1)), null);
});

test("google: шматки не довші за 190 символів і нічого не губиться", () => {
  const long =
    "Це дуже довге речення без жодної крапки, яке ведучий каже з притиском, " +
    "бо гравці знову не вгадали слово, і тепер йому треба це прокоментувати, " +
    "щоб усім було весело, а переможцям трохи соромно за таку легку перемогу. Коротко! Ще раз?";
  const chunks = googleChunks(long);
  assert.ok(chunks.length >= 2);
  for (const c of chunks) assert.ok(c.length <= 190, c);
  assert.equal(chunks.join(" ").replace(/\s+/g, " "), long.replace(/\s+/g, " "));
  assert.deepEqual(googleChunks("Привіт. Як справи?"), ["Привіт. Як справи?"]);
  const word = "а".repeat(500);
  assert.ok(googleChunks(word).every((c) => c.length <= 190));
});

test("piper: WAV-заголовок", () => {
  const w = wav(Buffer.alloc(100), 22050);
  assert.equal(w.length, 144);
  assert.equal(w.toString("ascii", 0, 4), "RIFF");
  assert.equal(w.toString("ascii", 8, 12), "WAVE");
  assert.equal(w.readUInt32LE(24), 22050);
  assert.equal(w.readUInt32LE(40), 100);
});

test("piper: голоси з папки і синтез через програму", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "piper-"));
  assert.deepEqual(piperVoices(dir), []);
  fs.mkdirSync(path.join(dir, "piper"));
  fs.mkdirSync(path.join(dir, "voices"));
  const bin = path.join(dir, "piper", process.platform === "win32" ? "piper.exe" : "piper");
  // Замість справжнього Piper — скрипт, що з'їдає текст і віддає 4 байти «звуку»
  fs.writeFileSync(bin, "#!/bin/sh\ncat > /dev/null\nprintf 'abcd'\n", { mode: 0o755 });
  fs.writeFileSync(path.join(dir, "voices", "uk_UA-multi-medium.onnx"), "");
  fs.writeFileSync(
    path.join(dir, "voices", "uk_UA-multi-medium.onnx.json"),
    JSON.stringify({ audio: { sample_rate: 16000 }, speaker_id_map: { lada: 0, mykyta: 1 } }),
  );
  fs.writeFileSync(path.join(dir, "voices", "broken.onnx"), "");
  const voices = piperVoices(dir);
  assert.deepEqual(
    voices.map((v) => [v.id, v.name, v.speaker]),
    [
      ["uk_UA-multi-medium:0", "Лада", 0],
      ["uk_UA-multi-medium:1", "Микита", 1],
    ],
  );
  if (process.platform !== "win32") {
    const out = await piperSpeak(dir, voices[1], "Привіт", 1.25);
    assert.equal(out.length, 48);
    assert.equal(out.readUInt32LE(24), 16000);
    assert.equal(out.toString("ascii", 44), "abcd");
  }
  fs.rmSync(dir, { recursive: true, force: true });
});

test("edge: друга спроба після помилки або затримки, перемагає перша вдала", async () => {
  let n = 0;
  assert.equal(await hedge(async () => { if (++n === 1) throw new Error("403"); return n; }, 1000), 2);
  n = 0;
  // Перша застрягла — відповідає друга
  assert.equal(await hedge(() => (++n === 1 ? new Promise<number>((r) => setTimeout(() => r(1), 500)) : Promise.resolve(2)), 20), 2);
  n = 0;
  await assert.rejects(hedge(async () => { n++; throw new Error("нема"); }, 1000), /нема/);
  assert.equal(n, 2);
});

test("кеш на диску: репліка переживає перезапуск, найдавніші видаляються", async () => {
  const dir = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "tts-")), "tts-cache");
  const a = new ClipCache(dir, 250);
  assert.equal(await a.get("x"), null);
  await a.put("x", { body: Buffer.alloc(100, 1), type: "audio/mpeg" });
  await a.put("y", { body: Buffer.alloc(100, 2), type: "audio/wav" });
  const b = new ClipCache(dir, 250);
  assert.deepEqual(await b.get("y"), { body: Buffer.alloc(100, 2), type: "audio/wav" });
  const old = new Date(Date.now() - 86_400_000);
  for (const f of fs.readdirSync(dir)) if (f.endsWith(".mp3")) fs.utimesSync(path.join(dir, f), old, old);
  await b.put("z", { body: Buffer.alloc(100, 3), type: "audio/mpeg" });
  await b.prune();
  assert.equal(await b.get("x"), null);
  assert.ok(await b.get("z"));
  assert.ok(fs.readdirSync(dir).every((f) => !f.endsWith(".tmp")));
  fs.rmSync(path.dirname(dir), { recursive: true, force: true });
});
