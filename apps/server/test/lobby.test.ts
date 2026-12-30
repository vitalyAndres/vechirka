import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn, type ChildProcess } from "node:child_process";
import { Client } from "@colyseus/sdk";
import { MAX_PLAYERS, Msg } from "@vechirka/shared";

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

test("кімната не приймає більше 10 гравців", async () => {
  const host = await sdk().create("party", { role: "host" });
  await until(() => !!host.state?.code);
  const code = host.state.code as string;
  assert.equal(MAX_PLAYERS, 10);
  for (let i = 0; i < MAX_PLAYERS; i++) await sdk().joinById(code, { name: `Гравець ${i}`, playerId: `x${i}` });
  await assert.rejects(sdk().joinById(code, { name: "Зайвий", playerId: "x-more" }), /ROOM_FULL/);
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

test("боти: ведучий і VIP додають, звичайний гравець — ні; бот не стає VIP і грає сам", async () => {
  const host = await sdk().create("party", { role: "host", hostKey: "bots-host-key-1234567" });
  await until(() => !!host.state?.code);
  const code = host.state.code as string;
  const vip = await sdk().joinById(code, { name: "Оля", playerId: "b-a" });
  const other = await sdk().joinById(code, { name: "Петро", playerId: "b-b" });
  await until(() => host.state.players.size === 2);
  host.send("addBot");
  vip.send("addBot");
  other.send("addBot");
  await until(() => host.state.players.size === 4);
  await wait(200);
  const bots = [...host.state.players.values()].filter((p: any) => p.bot);
  assert.equal(bots.length, 2, "звичайний гравець бота не додає");
  assert.ok(bots.every((p: any) => !p.isVip && p.connected && p.name.startsWith("Бот")));
  // Режим гри: обрали «Крути-верти» — за замовчуванням перший режим, VIP перемикає
  vip.send("selectGame", "wheel");
  await until(() => host.state.selectedGame === "wheel");
  assert.equal(host.state.gameMode, "clue");
  vip.send("setMode", "blind");
  await until(() => host.state.gameMode === "blind");
  other.send("setMode", "clue");
  host.send("setMode", "no-such-mode");
  await wait(200);
  assert.equal(host.state.gameMode, "blind");
  // Гра стартує, і бот сам робить хід (крутить барабан або оцінює завдання)
  vip.send("startGame");
  await until(() => host.state.phase === "playing");
  const g = () => JSON.parse(host.state.game || "{}");
  assert.equal(g().round?.clue ?? null, null);
  // Бота можна прибрати в лобі
  host.send("backToLobby");
  await until(() => host.state.phase === "lobby");
  host.send("kick", bots[0].id);
  await until(() => host.state.players.size === 3);
  // VIP іде — VIP стає людина, а не бот
  await vip.leave();
  await until(() => host.state.players.size === 2);
  const left = [...host.state.players.values()] as any[];
  assert.ok(left.find((p) => p.isVip)?.name === "Петро");
  await other.leave();
  await host.leave();
});

test("пауза, «пропустити» й підсумки вечора", async () => {
  const host = await sdk().create("party", { role: "host", hostKey: "pause-host-key-1234567" });
  await until(() => !!host.state?.code);
  const code = host.state.code as string;
  const vip = await sdk().joinById(code, { name: "Оля", playerId: "p-vip" });
  const other = await sdk().joinById(code, { name: "Петро", playerId: "p-other" });
  await until(() => host.state.players.size === 2);
  host.send("addBot");
  await until(() => host.state.players.size === 3);
  // Підсумки до першої гри не відкриваються
  host.send("showEvening", true);
  await wait(150);
  assert.equal(host.state.showEvening, false);

  vip.send("selectGame", "quiz");
  await until(() => host.state.selectedGame === "quiz");
  vip.send("startGame");
  await until(() => host.state.phase === "playing" && !!host.state.game);

  // Звичайний гравець паузу не ставить, VIP — ставить
  other.send("pause", true);
  await wait(150);
  assert.equal(host.state.paused, false);
  vip.send("pause", true);
  await until(() => host.state.paused === true);
  const frozen = host.state.game;
  await wait(600);
  assert.equal(host.state.game, frozen, "на паузі гра стоїть");
  host.send("pause", false);
  await until(() => host.state.paused === false);

  // «Пропустити» доводить гру до фіналу
  const phase = () => JSON.parse(host.state.game || "{}").phase;
  const seen = new Set<string>();
  const start = Date.now();
  while (phase() !== "final") {
    seen.add(phase());
    assert.ok(Date.now() - start < 30_000, `гра не дійшла до фіналу: ${[...seen].join(",")}`);
    host.send("skip");
    await wait(60);
  }
  assert.ok(seen.size >= 3, "пропуск проходить кілька фаз");
  await until(() => JSON.parse(host.state.evening).length === 1);
  const evening = JSON.parse(host.state.evening);
  assert.equal(evening[0].gameId, "quiz");
  assert.equal(evening[0].ranking.length, 3);

  host.send("backToLobby");
  await until(() => host.state.phase === "lobby");
  other.send("showEvening", true);
  await wait(150);
  assert.equal(host.state.showEvening, false, "звичайний гравець підсумки не відкриває");
  vip.send("showEvening", true);
  await until(() => host.state.showEvening === true);
  host.send("showEvening", false);
  await until(() => host.state.showEvening === false);
  await vip.leave();
  await other.leave();
  await host.leave();
});

test("гри лише для 18+ не обрати без перемикача, а вимкнули його — вибір скидається", async () => {
  const host = await sdk().create("party", { role: "host", hostKey: "host-secret-key-adult1" });
  await until(() => !!host.state?.code);
  assert.equal(host.state.adultAvailable, true);
  host.send(Msg.SelectGame, "sms");
  await wait(150);
  assert.equal(host.state.selectedGame, "");
  host.send(Msg.SetAdult, true);
  await until(() => host.state.adult);
  host.send(Msg.SelectGame, "sms");
  await until(() => host.state.selectedGame === "sms");
  host.send(Msg.SetAdult, false);
  await until(() => !host.state.adult);
  assert.equal(host.state.selectedGame, "");
});

test("гравець каже, як вимовляти ім'я; нісенітницю сервер не приймає", async () => {
  const host = await sdk().create("party", { role: "host" });
  await until(() => !!host.state?.code);
  const p = await sdk().joinById(host.roomId, { role: "player", name: "Олег", playerId: "say-1" });
  const say = () => host.state.players.get("say-1")?.say;
  await until(() => say() === "");
  p.send(Msg.SetSay, "Оле́г");
  await until(() => say() === "Оле́г");
  p.send(Msg.SetSay, "<script>");
  p.send(Msg.SetSay, 7);
  await wait(150);
  assert.equal(say(), "Оле́г");
  p.send(Msg.SetSay, "");
  await until(() => say() === "");
});
