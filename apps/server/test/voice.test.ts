import assert from "node:assert/strict";
import test from "node:test";
import { GAMES } from "@vechirka/shared";
import { act } from "../../client/src/lib/voice/acting.ts";
import { CAST, currentRole, setCastEnabled, setVoiceGame } from "../../client/src/lib/voice/cast.ts";
import { stretch, tidy } from "../../client/src/lib/voice/tidy.ts";

const RATE = 24000;
/** Тон із тишею: [секунди, гучність][] */
const wave = (parts: [number, number][], freq = 200) => {
  const out: number[] = [];
  for (const [sec, amp] of parts) for (let i = 0; i < sec * RATE; i++) out.push(amp * Math.sin((2 * Math.PI * freq * out.length) / RATE));
  return Float32Array.from(out);
};
const rms = (d: Float32Array) => Math.sqrt(d.reduce((s, v) => s + v * v, 0) / d.length);
const crossings = (d: Float32Array) => d.reduce((n, v, i) => n + (i && v >= 0 !== d[i - 1] >= 0 ? 1 : 0), 0) / 2 / (d.length / RATE);

test("кожна гра має свого персонажа з розумними числами", () => {
  for (const g of GAMES) assert.ok(CAST[g.id], `нема голосу для ${g.id}`);
  assert.equal(Object.keys(CAST).length, GAMES.length);
  for (const [id, r] of Object.entries(CAST)) {
    assert.ok(r.who.length > 3 && r.who.length < 30, id);
    assert.ok((r.size ?? 1) >= 0.75 && (r.size ?? 1) <= 1.3, id);
    assert.ok(r.rate >= 0.85 && r.rate <= 1.15, id);
  }
  setVoiceGame("bluff");
  assert.equal(currentRole()?.who, "Сом Степанович");
  setCastEnabled(false);
  assert.equal(currentRole(), null);
  setCastEnabled(true);
  setVoiceGame("constructor");
  assert.equal(currentRole(), null);
  setVoiceGame(null);
});

test("акторська гра: вигук бадьоріший, трикрапка повільніша, текст не губиться", () => {
  const b = act("Увага! Хто ж це був? Ніхто не знає… І не дізнається.");
  assert.deepEqual(b.map((x) => x.text), ["Увага!", "Хто ж це був?", "Ніхто не знає…", "І не дізнається."]);
  assert.ok(b[0].rate > b[2].rate && b[0].gain > b[2].gain);
  assert.ok(b[2].pause > b[3].pause);
  assert.deepEqual(act("Увага!"), act("Увага!"));
  // Дріб і скорочення з крапкою всередині — не кінець речення
  assert.equal(act("Рахунок 3.5 до 2.").length, 1);
  assert.deepEqual(act("Оля каже: «Ні!» І йде.").map((x) => x.text), ["Оля каже: «Ні!»", "І йде."]);
  const long = "Перше речення тягнеться дуже довго, бо в ньому є все на світі: і сам гравець, і його бабуся, і сусід, який прийшов позичити солі та лишився до ранку, і навіть кіт, що весь цей час мовчки дивився з шафи й засуджував.";
  const parts = act(long);
  assert.ok(parts.length > 1 && parts.every((x) => x.text.length <= 170));
  assert.equal(parts.map((x) => x.text).join(" "), long);
  assert.equal(act("Без крапки")[0].text, "Без крапки");
});

test("монтаж: тиша по краях зникає, довга пауза стискається, гучність рівна", () => {
  const quiet = tidy(wave([[0.2, 0], [1, 0.05], [1, 0], [1, 0.05], [0.9, 0]]), RATE)!;
  const loud = tidy(wave([[0.2, 0], [1, 0.8], [1, 0], [1, 0.8], [0.9, 0]]), RATE)!;
  const sec = quiet.length / RATE;
  assert.ok(sec > 2.2 && sec < 2.5, `${sec}`);
  assert.ok(Math.abs(rms(quiet) - rms(loud)) < 0.005);
  assert.ok(loud.every((v) => Math.abs(v) <= 0.96));
  assert.equal(tidy(new Float32Array(RATE), RATE), null);
});

test("темп міняється, а висота голосу лишається", () => {
  const src = wave([[2, 0.5]]);
  for (const tempo of [0.8, 1.3]) {
    const out = stretch(src, RATE, tempo);
    assert.ok(Math.abs(out.length / RATE - 2 / tempo) < 0.08, `${tempo}: ${out.length / RATE}`);
    assert.ok(Math.abs(crossings(out) - 200) < 8, `${tempo}: ${crossings(out)}`);
  }
});
