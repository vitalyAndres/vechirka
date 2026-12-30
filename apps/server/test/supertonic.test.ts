import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, test } from "node:test";
import { CAST } from "../../client/src/lib/voice/cast.ts";
import { Supertonic, SUPERTONIC_VOICES, supertonicInstalled } from "../src/tts/supertonic.ts";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "supertonic-"));
after(() => fs.rmSync(dir, { recursive: true, force: true }));

/** Підставний процес синтезу: повертає довжину тексту в пікселях тиші; «впади» — зупиняється */
const worker = (name: string, body: string) => {
  const f = path.join(dir, `${name}.mjs`);
  fs.writeFileSync(f, body);
  return f;
};
const good = worker(
  "good",
  `process.on("message", (j) => {
    if (j.text === "впади") process.exit(1);
    if (j.text === "помилка") return process.send({ id: j.id, error: "не вийшло" });
    setTimeout(() => process.send({ id: j.id, pcm: Buffer.alloc(j.text.length * 2), sampleRate: 44100 }), 40);
  });
  process.on("disconnect", () => process.exit(0));
  process.send({ ready: true, load: 0.2 });`,
);
const job = (text: string) => ({ text, voice: "M1", rate: 1, lang: "uk" as const });

test("supertonic: по одній репліці, скасовані не рахуються, після падіння процес піднімається сам", async () => {
  const s = new Supertonic(dir, good);
  await assert.rejects(s.speak(job("рано")), /не встановлено/);
  s.start();
  const first = s.speak(job("перша"));
  await s.settled(5000);
  assert.equal(s.state, "ready");
  assert.equal(s.slow, false);
  const stop = new AbortController();
  const junk = [1, 2, 3].map(() => assert.rejects(s.speak(job("зайва"), stop.signal), /скасовано/));
  const last = s.speak(job("остання"));
  stop.abort();
  await Promise.all(junk);
  assert.equal((await first).length, 44 + 10);
  assert.equal((await last).length, 44 + 14);
  assert.equal((await last).toString("latin1", 0, 4), "RIFF");
  await assert.rejects(s.speak(job("помилка")), /не вийшло/);
  const crash = assert.rejects(s.speak(job("впади")), /зупинився/);
  const next = s.speak(job("жива"));
  await crash;
  assert.equal((await next).length, 44 + 8);
  s.stop();
});

test("supertonic: не запускається двічі — вимикається, а не пробує вічно; повільний комп'ютер помічаємо", async () => {
  const bad = new Supertonic(dir, worker("bad", `console.error("нема бібліотеки"); process.exit(1);`));
  bad.start();
  const waiting = assert.rejects(bad.speak(job("чекаю")), /не запустився/);
  await bad.settled(5000);
  await waiting;
  assert.equal(bad.state, "failed");
  await assert.rejects(bad.speak(job("ще раз")), /не встановлено/);
  const slow = new Supertonic(dir, worker("slow", `process.on("disconnect", () => process.exit(0)); process.send({ ready: true, load: 0.9 });`));
  slow.start();
  await slow.settled(5000);
  assert.equal(slow.slow, true);
  slow.stop();
  assert.equal(supertonicInstalled(dir), false);
});

test("supertonic: у кожного персонажа голос своєї статі, і всі десять голосів при ділі", () => {
  const used = new Set<string>();
  for (const [id, r] of Object.entries(CAST)) {
    const v = SUPERTONIC_VOICES.find((x) => x.id === r.st);
    assert.ok(v, id);
    assert.equal(v.gender, r.gender, id);
    used.add(v.id);
  }
  assert.equal(used.size, SUPERTONIC_VOICES.length);
});
