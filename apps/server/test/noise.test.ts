import { test } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import type net from "node:net";
import express from "express";
import { NOISE_FX, NOISE_POINTS, NOISE_THAT, type NoiseFx, type NoisePrivate, type NoisePublic } from "@vechirka/shared";
import { NOISE_DUET, NOISE_SOLO, type NoiseGroup } from "../src/games/noise/content.ts";
import { applyFx, grunt, mix } from "../src/games/noise/fx.ts";
import { NoiseGame, noisePlan } from "../src/games/noise/NoiseGame.ts";
import { RATE, type Pcm } from "../src/games/reverse/dsp.ts";
import { clipCount, reverseRouter } from "../src/games/reverse/tapes.ts";
import { fakeContext } from "./fakeContext.ts";

const rms = (x: Pcm) => Math.sqrt(x.reduce((s, v) => s + v * v, 0) / x.length);
const sine = (ms: number, f = 220) => Float32Array.from({ length: (RATE * ms) / 1000 }, (_, i) => 0.4 * Math.sin((2 * Math.PI * f * i) / RATE));

async function party(n: number, mode = "quick", tv = true) {
  const f = fakeContext<NoisePublic, NoisePrivate>(["Оля", "Петро", "Марта", "Ярема", "Квітка", "Зорян", "Іра", "Леся"].slice(0, n));
  f.ctx.mode = mode;
  const game = new NoiseGame(f.ctx);
  const server = http.createServer(express().use("/reverse", reverseRouter()));
  await new Promise<void>((r) => server.listen(0, r));
  const base = `http://127.0.0.1:${(server.address() as net.AddressInfo).port}/reverse`;
  game.start();
  await fetch(`${base}/mic/${f.pub.studio}?ok=${tv ? 1 : 0}`, { method: "POST" });
  const act = (id: string, a: object) => game.onAction(id, a);
  const send = (x: Pcm) => {
    const b = Buffer.alloc(x.length * 2);
    x.forEach((v, i) => b.writeInt16LE(Math.round(v * 32767), i * 2));
    return fetch(`${base}/take/${f.pub.rec!.key}`, { method: "POST", headers: { "Content-Type": "application/octet-stream" }, body: b });
  };
  /** Обрати картку й озвучити її */
  const perform = async (x = sine(1200)) => {
    f.until("pick");
    const [by] = f.pub.cast;
    act(by, { type: "card", i: 0 });
    assert.equal(f.pub.phase, "rec");
    act(by, { type: "rec", on: true });
    f.advance(1200);
    act(by, { type: "rec", on: false });
    if (f.pub.rec) await send(x);
    return by;
  };
  return { f, game, act, send, perform, close: () => (game.dispose(), server.close()) };
}

test("картки: без повторів, у кожній групі вистачає схожих, поради є скрізь", () => {
  const all = [...NOISE_SOLO, ...NOISE_DUET];
  assert.equal(new Set(all.map((c) => c.id)).size, all.length);
  for (const c of all) {
    assert.ok(c.text && c.tip, c.text);
    assert.ok(c.text.length <= 52, `${c.text}: ${c.text.length}`);
    assert.ok(c.tip.length <= 60, c.tip);
  }
  for (const g of ["push", "pant", "yum", "ahh", "ouch", "buzz"] as NoiseGroup[]) {
    assert.ok(NOISE_SOLO.filter((c) => c.group === g).length >= 8, g);
    assert.ok(NOISE_DUET.filter((c) => c.group === g).length >= 3, g);
  }
  assert.ok(NOISE_DUET.every((c) => c.roles?.length === 2 && c.roles[0] && c.roles[1]));
});

test("звук: ефекти змінюють запис, не глушать і не перевантажують; бот чутний", () => {
  const x = grunt(Math.random, 2);
  assert.ok(rms(x) > 0.08);
  for (const fx of Object.keys(NOISE_FX) as NoiseFx[]) {
    const y = applyFx(x, fx);
    assert.ok(rms(y) > 0.08 && rms(y) < 0.5, `${fx}: ${rms(y)}`);
    assert.ok(y.every((v) => Math.abs(v) <= 1), fx);
    assert.equal(y === x, fx === "none");
  }
  assert.equal(mix(sine(300), sine(500)).length, sine(500).length);
});

test("хід: таємниця лише у виконавця, бали тим, хто вгадав, і за брудні думки", async () => {
  const g = await party(4);
  const { f, act } = g;
  const by = await g.perform();
  assert.equal(f.pub.rec?.state, "done");
  const secret = f.priv[by].secret!.text;
  const rest = f.players.map((p) => p.id).filter((id) => id !== by);
  assert.ok(rest.every((id) => !f.priv[id].secret && !f.priv[id].cards.length));
  assert.ok(!JSON.stringify(f.pub).includes(secret) || secret === NOISE_THAT, "екран не видає таємниці");
  act(by, { type: "fx", fx: "wall" });
  act(by, { type: "send" });
  assert.equal(f.pub.phase, "guess");
  assert.equal(f.pub.options.length, 6);
  assert.equal(new Set(f.pub.options).size, 6);
  assert.equal(f.pub.options[5], NOISE_THAT);
  const right = f.pub.options.indexOf(secret);
  f.advance(1000);
  assert.ok(f.pub.play, "запис звучить");
  act(by, { type: "answer", i: right });
  assert.equal(f.pub.done.length, 0, "сам собі не вгадує");
  act(rest[0], { type: "answer", i: right });
  act(rest[1], { type: "answer", i: 5 });
  act(rest[1], { type: "answer", i: right });
  f.advance(8000);
  act(rest[2], { type: "answer", i: (right + 1) % 5 });
  f.until("reveal");
  const r = f.pub.reveal!;
  assert.equal(r.right, right);
  assert.equal(r.guesses[rest[1]], 5, "друга відповідь не рахується");
  if (secret !== NOISE_THAT) {
    assert.ok(f.scores[rest[0]] >= 280 && f.scores[rest[0]] <= NOISE_POINTS.fast);
    assert.equal(f.scores[by], NOISE_POINTS.hit + NOISE_POINTS.that);
    assert.equal(f.scores[rest[1]], undefined);
  }
  assert.equal(f.pub.filth, 33);
  g.close();
  assert.equal(clipCount(), 0, "записи не лишаються");
});

test("тиша: просимо ще раз; переписати можна один раз; пропуск віддає чергу", async () => {
  const g = await party(3);
  const { f, act } = g;
  const by = await g.perform(new Float32Array(RATE));
  assert.equal(f.pub.rec?.state, "ready");
  assert.equal(f.pub.rec?.error, "quiet");
  const again = async () => {
    act(by, { type: "rec", on: true });
    act(by, { type: "rec", on: false });
    await g.send(sine(900));
  };
  await again();
  assert.equal(f.pub.rec?.state, "done");
  act(by, { type: "redo" });
  assert.equal(f.pub.rec?.state, "ready");
  await again();
  act(by, { type: "redo" });
  assert.equal(f.pub.rec?.state, "done", "вдруге не можна");
  act(by, { type: "send" });
  f.until("reveal");
  f.until("pick");
  assert.notEqual(f.pub.cast[0], by);
  act(f.pub.cast[0], { type: "card", i: 1 });
  const turn = f.pub.turn;
  act(f.pub.cast[0], { type: "pass" });
  assert.equal(f.pub.turn, turn + 1);
  g.close();
});

test("без мікрофона граємо наживо, а телефон із мікрофоном пише сам", async () => {
  const g = await party(3, "quick", false);
  const { f, act } = g;
  f.until("pick");
  const [by] = f.pub.cast;
  act(by, { type: "card", i: 0 });
  assert.equal(f.pub.rec?.device, "live");
  act(by, { type: "rec", on: true });
  f.advance(6500);
  assert.equal(f.pub.phase, "guess", "шість секунд, і вгадуємо");
  assert.equal(f.pub.play, null);
  f.until("reveal");
  f.until("pick");
  const next = f.pub.cast[0];
  act(next, { type: "mic", ok: true });
  act(next, { type: "card", i: 0 });
  assert.equal(f.pub.rec?.device, "phone");
  g.close();
});

test("дуети: ролі в обох, пари не повторюються, бали порівну", async () => {
  const g = await party(4, "duets");
  const { f, act } = g;
  const seen = new Set<string>();
  for (let k = 0; k < 4; k++) {
    await g.perform();
    const cast = f.pub.cast;
    seen.add([...cast].sort().join());
    assert.equal(cast.length, 2);
    const [a, b] = cast.map((id) => f.priv[id]);
    assert.equal(a.secret?.text, b.secret?.text);
    assert.ok(a.role && b.role && a.role !== b.role);
    act(cast[0], { type: "send" });
    for (const id of f.pub.actors) act(id, { type: "answer", i: f.pub.options.indexOf(a.secret!.text) });
    f.until("reveal");
    assert.equal(f.pub.reveal!.gained[cast[0]], 200 * f.pub.multiplier);
    assert.equal(f.pub.reveal!.gained[cast[1]], 200 * f.pub.multiplier);
    f.advance(9600);
  }
  assert.equal(seen.size, 4);
  g.close();
});

test("хтось вийшов посеред виступу — гра йде далі й доходить до фіналу", async () => {
  assert.deepEqual(noisePlan("full", 5), ["solo", "duet", "solo"]);
  assert.deepEqual(noisePlan("full", 8), ["solo", "duet"]);
  for (const n of [3, 5, 8]) {
    const g = await party(n, "full");
    const { f, game } = g;
    f.until("rec");
    const by = f.pub.cast[0];
    f.players.find((p) => p.id === by)!.connected = false;
    game.onConnectionChange();
    assert.notEqual(f.pub.cast[0], by);
    f.advance(400_000);
    f.until("final");
    g.close();
  }
});
