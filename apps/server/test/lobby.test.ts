import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn, type ChildProcess } from "node:child_process";
import { Client } from "@colyseus/sdk";

const PORT = 25670;
const url = `http://localhost:${PORT}`;
let proc: ChildProcess;
const opened: { leave: (c?: boolean) => Promise<unknown> }[] = [];
/** Клієнт SDK, кімнати якого закриваються після тестів. */
function sdk() {
  const c = new Client(url);
  const track = <T extends { leave: (c?: boolean) => Promise<unknown> }>(p: Promise<T>) => p.then((r) => (opened.push(r), r));
  return {
    create: (n: string, o: any) => track(c.create(n, o)),
    joinById: (id: string, o: any) => track(c.joinById(id, o)),
  };
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function until(fn: () => boolean, ms = 3000) {
  const start = Date.now();
  while (!fn()) {
    if (Date.now() - start > ms) throw new Error("timeout");
    await wait(20);
  }
}

before(async () => {
  // Один процес node (без обгорток npx/tsx), щоб kill гарантовано зупиняв сервер.
  proc = spawn(process.execPath, ["--import", "tsx", "src/index.ts"], { env: { ...process.env, PORT: String(PORT), CONTENT_DB: ":memory:" }, stdio: "pipe" });
  await new Promise<void>((resolve, reject) => {
    proc.stdout!.on("data", (d) => String(d).includes("слухає") && resolve());
    proc.stderr!.on("data", (d) => !/^Error: [A-Z_]+\n/.test(String(d)) && process.stderr.write(d));
    setTimeout(() => reject(new Error("server did not start")), 15000);
  });
});
after(async () => {
  await Promise.race([Promise.allSettled(opened.map((r) => r.leave())), wait(1000)]);
  const exited = new Promise((r) => (proc.exitCode !== null || proc.signalCode !== null ? r(null) : proc.once("exit", r)));
  proc.kill();
  await Promise.race([exited, wait(3000)]);
  if (proc.exitCode === null && proc.signalCode === null) proc.kill("SIGKILL");
  // SDK тримає таймери автоперепідключення — завершуємо процес тестів явно.
  setTimeout(() => process.exit(process.exitCode ?? 0), 200).unref();
});

test("хост створює кімнату, гравці заходять за кодом", async () => {
  const hostKey = "host-secret-key-123456";
  const host = await sdk().create("party", { role: "host", hostKey });
  await until(() => !!host.state?.code);
  const code = host.state.code as string;
  assert.match(code, /^\d{4}$/);
  assert.equal(host.roomId, code);

  const a = await sdk().joinById(code, { name: "Оля", playerId: "p-a" });
  const b = await sdk().joinById(code, { name: "  Петро  ", playerId: "p-b" });
  await until(() => host.state.players.size === 2);
  const players = [...host.state.players.values()] as any[];
  assert.deepEqual(players.map((p) => p.name).sort(), ["Оля", "Петро"]);
  assert.equal(host.state.players.get("p-a").isVip, true);
  assert.equal(host.state.players.get("p-b").isVip, false);
  assert.notEqual(host.state.players.get("p-a").avatar, host.state.players.get("p-b").avatar);

  // Ім'я зайняте (без урахування регістру)
  await assert.rejects(sdk().joinById(code, { name: "оля", playerId: "p-c" }), /NAME_TAKEN/);
  // Порожнє ім'я
  await assert.rejects(sdk().joinById(code, { name: "   ", playerId: "p-c" }), /NAME_INVALID/);
  // Чужий хост без ключа
  await assert.rejects(sdk().joinById(code, { role: "host" }), /HOST_TAKEN/);
  // Неіснуючий код
  await assert.rejects(sdk().joinById("0000", { name: "X" }));

  // Гравець перезавантажив сторінку: заходить знову з тим самим playerId
  const a2 = await sdk().joinById(code, { name: "Оля", playerId: "p-a" });
  await wait(200);
  assert.equal(host.state.players.size, 2);
  assert.equal(host.state.players.get("p-a").connected, true);
  assert.equal(host.state.players.get("p-a").isVip, true);

  // VIP обирає гру
  a2.send("selectGame", "duel");
  await until(() => host.state.selectedGame === "duel");
  // Не-VIP не може
  b.send("selectGame", "bluff");
  await wait(200);
  assert.equal(host.state.selectedGame, "duel");

  // Ведучий перезайшов з ключем
  const host2 = await sdk().joinById(code, { role: "host", hostKey });
  await until(() => host2.state?.hostConnected === true);

  // Вигнання гравця
  let kicked = false;
  b.onMessage("kicked", () => (kicked = true));
  host2.send("kick", "p-b");
  await until(() => host2.state.players.size === 1);
  await until(() => kicked);

  // Гравець виходить сам — VIP переходить далі
  const c = await sdk().joinById(code, { name: "Іван", playerId: "p-c" });
  await until(() => host2.state.players.size === 2);
  await a2.leave();
  await until(() => host2.state.players.size === 1);
  await until(() => host2.state.players.get("p-c").isVip === true);

  await c.leave();
  await host2.leave();
  void a;
});

test("кімната не приймає більше 8 гравців", async () => {
  const host = await sdk().create("party", { role: "host" });
  await until(() => !!host.state?.code);
  const code = host.state.code as string;
  for (let i = 0; i < 8; i++) await sdk().joinById(code, { name: `Гравець ${i}`, playerId: `x${i}` });
  await assert.rejects(sdk().joinById(code, { name: "Зайвий", playerId: "x9" }), /ROOM_FULL/);
});

test("тема оформлення: ведучий і VIP змінюють, звичайний гравець — ні, невідома тема ігнорується", async () => {
  const host = await sdk().create("party", { role: "host", hostKey: "theme-host-key-123456" });
  await until(() => !!host.state?.code);
  const code = host.state.code as string;
  assert.equal(host.state.theme, "party");
  const vip = await sdk().joinById(code, { name: "Оля", playerId: "t-a" });
  const other = await sdk().joinById(code, { name: "Петро", playerId: "t-b" });
  await until(() => host.state.players.size === 2);
  host.send("setTheme", "neon");
  await until(() => host.state.theme === "neon");
  vip.send("setTheme", "winter");
  await until(() => host.state.theme === "winter");
  other.send("setTheme", "spooky");
  host.send("setTheme", "no-such-theme");
  await wait(200);
  assert.equal(host.state.theme, "winter");
  await other.leave();
  await vip.leave();
  await host.leave();
});
