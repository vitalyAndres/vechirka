import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { GAMES, getGame, resolveMode } from "@vechirka/shared";
import { ContentStore } from "../src/content/store.ts";
import { GAME_DEFINITIONS } from "../src/games/registry.ts";
import { Seen, staleness, unseen } from "../src/games/seen.ts";
import { withAdult } from "../src/games/util.ts";
import { fakeContext } from "./fakeContext.ts";

const rng = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const letters = [..."abcdefghi"];

test("спершу нове, а коли його забракло — найдавніше", () => {
  const r = rng(7);
  const seen = new Seen([..."abcdef"]);
  assert.deepEqual(unseen(seen, letters, 3, r).sort(), ["g", "h", "i"]);
  // Треба пʼять: три нові й дві з найдавніших
  const five = unseen(seen, letters, 5, r);
  assert.equal(five.length, 5);
  assert.deepEqual(five.filter((x) => "abcdef".includes(x)).sort(), ["a", "b"]);
  // Усе бачили — лише найдавніша третина, і те, що трапилось знову, стає найсвіжішим
  for (const x of "ghi") seen.add(x);
  seen.add("a");
  assert.deepEqual(unseen(seen, letters, 1, r), ["b", "c", "d"]);
  const old = staleness(seen, letters);
  assert.ok(old("b") < old("f") && old("f") < old("a") && old("z") === 0);
});

test("18+: зіграні дорослі заміняються новими звичайними", () => {
  const grown = ["A", "B", "C", "D"];
  const seen = new Set(["A", "B", "C", "a", "b"]);
  const pool = withAdult(letters, grown, true, rng(3), (x) => !seen.has(x));
  assert.equal(pool.filter((x) => !seen.has(x)).length, 1 + 2 + 3);
});

test("пам'ять переживає перезапуск, забувається для однієї гри або всіх", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "seen-"));
  const file = path.join(dir, "v.db");
  let s = new ContentStore(file);
  for (const k of ["x", "y", "z", "x"]) s.seen("danetki").add(k);
  s.seen("quiz").add("q");
  s.close();
  s = new ContentStore(file);
  assert.deepEqual([...s.seen("danetki")], ["y", "z", "x"], "порядок від найдавнішого");
  s.forget("danetki");
  assert.equal(s.seen("danetki").size, 0);
  assert.equal(s.seen("quiz").size, 1);
  s.forget();
  s.close();
  s = new ContentStore(file);
  assert.equal(s.seen("quiz").size + s.seen("danetki").size, 0);
  s.close();
  fs.rmSync(dir, { recursive: true });
});

test("диск не пише — гра йде далі, пам'ять тримається до вимкнення", () => {
  const s = new ContentStore(":memory:");
  const seen = s.seen("quiz");
  s.db.exec("DROP TABLE seen");
  const warn = console.warn;
  console.warn = () => {};
  seen.add("q1");
  console.warn = warn;
  assert.ok(seen.has("q1"));
});

/** Партія від початку до кінця без жодного натискання */
function play(id: string, seen: Set<string>, store: ContentStore, seed: number, mode = "", stopAt?: string) {
  const f = fakeContext<any, any>(["Оля", "Петро", "Марта", "Іван"]);
  const content = () => store.gameContent(id, false, Math.random, (k) => !seen.has(k));
  Object.assign(f.ctx, { usedContent: seen, mode: resolveMode(getGame(id), mode), adult: false, content, random: rng(seed) });
  // У «Кроті» виправдання звучать, лише коли хтось пише догани, — ходять боти
  if (id === "krit") f.players.forEach((p) => (p.bot = true));
  const g = GAME_DEFINITIONS[id].create(f.ctx);
  g.start();
  // «Реверс» чекає, доки оберуть мікрофон
  if (id === "reverse") (f.until("mic"), ["p0", "p1", "p2", "p3"].forEach((p) => g.onAction(p, { type: "mic", ok: true })));
  for (let i = 0; i < 4000 && f.pub?.phase !== "final" && f.pub?.phase !== stopAt; i++) f.advance(1000);
  const phase = f.pub?.phase;
  g.dispose();
  return phase;
}

test("кожна гра з бібліотекою запам'ятовує саме ті ключі, які рахує лобі", () => {
  const store = new ContentStore(":memory:");
  const skipped: string[] = [];
  for (const { id } of GAMES) {
    const lib = GAME_DEFINITIONS[id].library;
    if (!lib) continue;
    const mode = resolveMode(getGame(id), "");
    const keys = lib({ mode, adult: false, stored: () => store.approvedContent(id, false).map((c) => c.id) });
    assert.ok(keys.length > 5 && new Set(keys).size === keys.length, `${id}: ${keys.length} ключів`);
    const seen = new Seen();
    // У «Півнях» кімната з питаннями випадає не щоразу
    for (let i = 0; i < 8 && !keys.some((k) => seen.has(k)); i++) play(id, seen, store, 11 + i * 100);
    const known = keys.filter((k) => seen.has(k)).length;
    if (!known) skipped.push(id);
    const first = new Set(keys.filter((k) => seen.has(k)));
    // Друга партія, поки вистачає нового, першої не повторює
    if (known && keys.length >= known * 3) {
      const second = new Seen(seen);
      const before = new Set(second);
      const added: string[] = [];
      const add = second.add.bind(second);
      second.add = (k) => (added.push(k), add(k));
      play(id, second, store, 12);
      assert.ok(added.length > 0, id);
      if (!["golf", "wheel", "alias", "blurry", "where", "rap"].includes(id)) assert.deepEqual(added.filter((k) => first.has(k) && before.has(k)), [], `${id}: повтор`);
    }
  }
  assert.deepEqual(skipped, [], "ці ігри нічого не запам'ятали");
});

test("«Данетки»: зіграною стає лише розказана історія, і сім вечорів поспіль без повторів", () => {
  const store = new ContentStore(":memory:");
  const seen = store.seen("danetki");
  assert.equal(play("danetki", seen, store, 5, "main", "ask"), "ask");
  assert.equal(seen.size, 1, "гру зупинено на першій історії");
  const total = GAME_DEFINITIONS.danetki.library!({ mode: "main", adult: false, stored: () => [] }).length;
  for (let i = 0; i < 6; i++) play("danetki", seen, store, 20 + i);
  assert.equal(seen.size, 1 + 24, `нових ${total - 25}`);
  const recent = new Set([...seen].slice(-12));
  const before = new Set(seen);
  play("danetki", seen, store, 40);
  assert.equal(seen.size, total);
  // Дві нові скінчились — дві найдавніші, а не минулого вечора
  const back = [...seen].slice(-4).filter((k) => before.has(k));
  assert.equal(back.length, 2);
  assert.ok(back.every((k) => !recent.has(k)));
});
