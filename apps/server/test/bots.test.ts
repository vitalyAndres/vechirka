import { test } from "node:test";
import assert from "node:assert/strict";
import { GAMES, resolveMode } from "@vechirka/shared";
import { GAME_DEFINITIONS } from "../src/games/registry.ts";
import { BotDriver, botName } from "../src/bots/driver.ts";
import { BRAINS } from "../src/bots/brains.ts";
import { fakeContext } from "./fakeContext.ts";

/** Ігри, де боти керуються вбудованим ШІ гри (без окремих мізків) */
const BUILT_IN = new Set(["hockey", "tanks", "hooks", "ice", "claw", "tsyt", "krit", "tour", "mem", "sing", "knife", "where", "eye", "golem", "pinball", "blurry", "reverse", "robots", "danetki", "cities", "cross", "slob", "jars", "plut", "move", "wagon"]);

/**
 * Кожну гру від початку до фіналу грають самі боти: водій ботів читає той самий стан, що й телефони,
 * і ходить через onAction. Перевіряємо, що гра не застрягає й боти справді щось роблять.
 */
for (const info of GAMES.filter((g) => g.available)) {
  test(`боти догравають «${info.title}» до фіналу`, { timeout: 120_000 }, () => {
    const count = Math.min(info.maxPlayers, Math.max(info.minPlayers, 4));
    const names = Array.from({ length: count }, (_, i) => `Бот ${i + 1}`);
    const f = fakeContext<{ phase: string }, unknown>(names);
    for (const p of f.players) p.bot = true;
    const game = GAME_DEFINITIONS[info.id].create({ ...f.ctx, mode: resolveMode(info, "") });
    const acted = new Map<string, number>();
    const driver = new BotDriver(info.id, {
      players: () => f.players.map((p) => ({ id: p.id, name: p.name, bot: true })),
      pub: () => (f.pub ? JSON.stringify(f.pub) : ""),
      priv: (id) => (f.priv[id] === undefined ? undefined : JSON.stringify(f.priv[id])),
      act: (id, a) => {
        acted.set(id, (acted.get(id) ?? 0) + 1);
        game.onAction(id, a);
      },
      now: () => f.ctx.now(),
      random: f.ctx.random,
      adult: false,
    });
    game.start();
    // До 60 хвилин ігрового часу кроками по 100 мс
    for (let i = 0; i < 36_000 && f.pub.phase !== "final"; i++) {
      f.advance(100);
      driver.tick();
    }
    game.dispose();
    assert.equal(f.pub.phase, "final", `гра застрягла у фазі ${f.pub.phase}`);
    if (!BUILT_IN.has(info.id)) {
      assert.ok(BRAINS[info.id], "у гри немає мізків для ботів");
      assert.ok([...acted.values()].reduce((a, b) => a + b, 0) > 0, "боти нічого не зробили");
    }
  });
}

test("імена ботів не повторюються", () => {
  const taken = new Set<string>();
  for (let i = 0; i < 20; i++) taken.add(botName(taken, Math.random).toLocaleLowerCase("uk"));
  assert.equal(taken.size, 20);
});
