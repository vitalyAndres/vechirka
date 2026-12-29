import { test } from "node:test";
import assert from "node:assert/strict";
import { MEM, MEM_LEN, MEM_PHOTO, MEM_POINTS, MEM_TEMPLATES, type MemPrivate, type MemPublic } from "@vechirka/shared";
import { MEM_TIMING, MemGame, memGame, memHas, memWord } from "../src/games/mem/MemGame.ts";
import { MEM_BOT, MEM_BOT_ADULT, MEM_BOT_ING, MEM_INGREDIENTS, MEM_INGREDIENTS_ADULT } from "../src/games/mem/content.ts";
import { fakeContext } from "./fakeContext.ts";

function setup(n: number, mode = "full", bots = 0, adult = false) {
  const c = fakeContext<MemPublic, MemPrivate>(Array.from({ length: n }, (_, i) => `Гравець ${i}`));
  c.ctx.mode = mode;
  c.ctx.adult = adult;
  c.players.slice(n - bots).forEach((p) => (p.bot = true));
  const g = new MemGame(c.ctx);
  g.start();
  const ids = c.players.map((p) => p.id);
  const act = (id: string, a: object) => g.onAction(id, a);
  /** Усі вписали по рядку й закоркували */
  const brew = (text = (id: string) => `мем від ${id}`) => {
    c.until("brew");
    for (const id of ids) {
      act(id, { t: "text", n: c.pub.round, i: 0, v: text(id) });
      act(id, { t: "ready", on: true });
    }
    c.until("taste");
  };
  const author = () => ids.find((id) => c.priv[id].mine)!;
  const rate = (v: (id: string) => number) => ids.filter((id) => !c.priv[id].mine).forEach((id) => act(id, { t: "grade", n: c.pub.meme!.n, v: v(id) }));
  return { c, g, ids, act, brew, author, rate };
}
const jpeg = () => Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xda]), Buffer.alloc(400, 7)]).toString("base64");

test("шаблони: місця на полотні, у кожного є жарти ботів потрібної довжини", () => {
  assert.equal(new Set(MEM_TEMPLATES.map((t) => t.id)).size, MEM_TEMPLATES.length);
  // Перша й третя варка на вісьмох, усі поміняли шаблон, і ще спільний: нічого не повторюється
  assert.ok(MEM_TEMPLATES.length >= MEM.maxPlayers * 4 + 1, `шаблонів ${MEM_TEMPLATES.length}`);
  for (const t of [...MEM_TEMPLATES, MEM_PHOTO]) {
    assert.ok(t.slots.length >= 1 && t.slots.length <= 3, t.id);
    for (const s of t.slots) assert.ok(s.x >= 0 && s.y >= 0 && s.x + s.w <= MEM.w && s.y + s.h <= MEM.h, `${t.id}: ${s.hint}`);
    for (const pool of [MEM_BOT, MEM_BOT_ADULT])
      for (const lines of pool[t.id] ?? []) {
        assert.equal(lines.length, t.slots.length, `${t.id}: ${lines.join(" / ")}`);
        lines.forEach((l, i) => assert.ok(l.length <= MEM_LEN[t.slots[i].kind], `${t.id}: «${l}» — ${l.length}`));
      }
    assert.ok(MEM_BOT[t.id].length >= 3, t.id);
  }
});

test("інгредієнти впізнаються у відмінках, а жарти ботів їх справді містять", () => {
  const all = [...MEM_INGREDIENTS, ...MEM_INGREDIENTS_ADULT];
  assert.equal(new Set(all.map(memWord)).size, all.length);
  for (const w of all) {
    assert.ok(memHas(`Ось ${memWord(w)}!`, w), w);
    for (const [kind, forms] of Object.entries(MEM_BOT_ING))
      for (const f of forms) {
        const s = f.replace("{w}", memWord(w));
        assert.ok(memHas(s, w) && s.length <= MEM_LEN[kind as keyof typeof MEM_LEN], s);
      }
  }
  const has = (text: string, w: string) => memHas(text, all.find((x) => memWord(x) === w)!);
  for (const [t, w] of [["тарілка борщу", "борщ"], ["без холодцю", "холодець"], ["у вівторку винні", "вівторок"], ["кинула тапком", "тапок"], ["два огірки", "огірок"], ["по кредитах", "кредит"], ["у черзі", "черга"], ["моя теща-космонавт", "теща"]]) assert.ok(has(t, w), `${t} ~ ${w}`);
  for (const [t, w] of [["стара борода", "борщ"], ["холодильник", "холодець"], ["диво", "диван"]]) assert.ok(!has(t, w), `${t} !~ ${w}`);
});

test("у першій варці в кожного свій шаблон, поміняти можна раз", () => {
  const { c, act, ids } = setup(8);
  c.until("brew");
  assert.equal(new Set(ids.map((id) => c.priv[id].tpl)).size, 8);
  const was = c.priv[ids[0]].tpl;
  act(ids[0], { t: "text", n: 1, i: 0, v: "чернетка" });
  act(ids[0], { t: "swap" });
  const now = c.priv[ids[0]];
  assert.notEqual(now.tpl, was);
  assert.ok(now.texts.every((t) => t === "") && now.swaps === 0);
  act(ids[0], { t: "swap" });
  assert.equal(c.priv[ids[0]].tpl, now.tpl);
});

test("порожній мем не закоркувати; без підпису він не йде до зали", () => {
  const { c, act, ids } = setup(3);
  c.until("brew");
  act(ids[0], { t: "ready", on: true });
  assert.deepEqual(c.pub.done, []);
  act(ids[0], { t: "text", n: 1, i: 0, v: "   " });
  assert.equal(c.pub.brewed[ids[0]], 0);
  act(ids[1], { t: "text", n: 1, i: 0, v: "  один   мем  " });
  act(ids[1], { t: "text", n: 1, i: 9, v: "нема такого місця" });
  act(ids[1], { t: "text", n: 2, i: 0, v: "запізніле з іншої варки" });
  c.until("taste");
  assert.equal(c.pub.total, 1);
  assert.equal(c.pub.meme!.texts[0], "один мем");
});

test("ніхто нічого не написав — варка порожня, але гра йде далі", () => {
  const { c } = setup(3);
  for (let i = 1; i <= 3; i++) {
    c.until("brew");
    assert.equal(c.pub.round, i);
    c.until("round");
    assert.deepEqual(c.pub.results, []);
  }
  c.until("final");
});

test("автора й оцінки не видно, доки не відкрили; за свій мем не голосують", () => {
  const { c, brew, act, ids, author, rate } = setup(4);
  brew();
  const a = author();
  assert.equal(c.pub.meme!.author, null);
  assert.equal(c.pub.meme!.grades, null);
  act(a, { t: "grade", n: c.pub.meme!.n, v: 3 });
  assert.deepEqual(c.pub.done, []);
  const first = ids.find((id) => id !== a)!;
  act(first, { t: "grade", n: c.pub.meme!.n, v: 9 });
  act(first, { t: "grade", n: c.pub.meme!.n - 1, v: 2 });
  assert.deepEqual(c.pub.done, []);
  act(first, { t: "grade", n: c.pub.meme!.n, v: 2 });
  // Автор позначений разом з першим голосом — за галочками його не вирахувати
  assert.deepEqual(new Set(c.pub.done), new Set([a, first]));
  rate(() => 2);
  c.until("pour");
  assert.equal(c.pub.meme!.author, a);
  assert.equal(c.pub.meme!.grades![first], 2);
});

test("бали: середня міцність, найкращий мем, смак більшості", () => {
  const { c, brew, ids, author, rate } = setup(4);
  brew();
  const first = author();
  const others = ids.filter((id) => id !== first);
  rate((id) => (id === others[0] ? 0 : 3));
  c.until("pour");
  assert.equal(c.pub.meme!.avg, 2);
  assert.equal(c.pub.meme!.points, 200);
  for (let i = 1; i < 4; i++) {
    c.until("taste");
    rate(() => 0);
    c.until("pour");
  }
  c.until("round");
  assert.equal(c.pub.results[0].author, first);
  assert.ok(c.pub.results[0].best && !c.pub.results[1].best);
  const taste = MEM_POINTS.taste;
  // Автор першого мему ще тричі влучив у смак більшості
  assert.equal(c.scores[first], 200 + MEM_POINTS.best + 3 * taste);
  assert.equal(c.scores[others[0]], 2 * taste);
  assert.equal(c.scores[others[1]], 3 * taste);
});

test("самі нулі — найкращого немає, балів теж", () => {
  const { c, brew, rate } = setup(3);
  brew();
  for (let i = 0; i < 3; i++) {
    c.until("taste");
    rate(() => 0);
    c.until("pour");
  }
  c.until("round");
  assert.ok(c.pub.results.every((m) => !m.best && m.points === 0));
});

test("друга варка — один шаблон на всіх без обміну, третя — подвійна з інгредієнтом", () => {
  const { c, brew, act, ids, rate, author } = setup(3);
  const pass = () => {
    while (c.pub.phase !== "round") {
      if (c.pub.phase === "taste" && !c.pub.done.length) rate(() => 3);
      c.advance(500);
    }
  };
  brew();
  pass();
  c.until("brew");
  assert.equal(c.pub.kind, "same");
  assert.ok(ids.every((id) => c.priv[id].tpl === c.pub.common!.tpl));
  act(ids[0], { t: "swap" });
  assert.equal(c.priv[ids[0]].tpl, c.pub.common!.tpl);
  brew();
  pass();
  c.until("brew");
  assert.equal(c.pub.kind, "strong");
  const word = c.pub.ingredient!;
  assert.ok(!word.includes("="));
  brew((id) => (id === ids[0] ? `це ${word}` : "нічого зайвого"));
  while (c.pub.phase === "taste") {
    const a = author();
    rate(() => 3);
    c.until("pour");
    assert.equal(c.pub.meme!.used, a === ids[0]);
    assert.equal(c.pub.meme!.points, (300 + (a === ids[0] ? MEM_POINTS.ingredient : 0)) * 2);
    c.advance(MEM_TIMING.pour + 10);
  }
  c.until("cellar");
  assert.equal(c.pub.album.length, 9);
  assert.ok(c.pub.album.every((m, i, l) => !i || l[i - 1].avg >= m.avg));
  assert.ok(c.pub.awards.length >= 1 && c.pub.awards[0].id === "star");
  c.until("final");
});

test("усі закоркували чи всі оцінили — таймер не чекаємо, але прочитати даємо", () => {
  const { c, brew, rate } = setup(3);
  c.until("brew");
  const from = c.ctx.now();
  brew();
  assert.ok(c.ctx.now() - from < MEM_TIMING.corked + 1500);
  const at = c.ctx.now();
  rate(() => 1);
  c.until("pour");
  const took = c.ctx.now() - at;
  assert.ok(took >= MEM_TIMING.least && took < MEM_TIMING.taste, `${took}`);
});

test("хто зник, того не чекають", () => {
  const { c, act, g, ids } = setup(3);
  c.until("brew");
  c.players[2].connected = false;
  g.onConnectionChange(ids[2]);
  for (const id of ids.slice(0, 2)) {
    act(id, { t: "text", n: 1, i: 0, v: "жарт" });
    act(id, { t: "ready", on: true });
  }
  c.advance(MEM_TIMING.corked + 50);
  assert.equal(c.pub.phase, "taste");
});

test("«Власний розлив»: фото дістаються іншим, зайві й биті не беруться, після гри зникають", () => {
  const { c, act, ids, g } = setup(4, "photos");
  c.until("snap");
  act(ids[0], { t: "photo", img: "це не картинка" });
  assert.ok(c.priv[ids[0]].error);
  for (const id of ids) for (let i = 0; i < 3; i++) act(id, { t: "photo", img: jpeg() });
  assert.deepEqual(Object.values(c.pub.photos), [2, 2, 2, 2]);
  assert.equal(c.priv[ids[0]].error, null);
  const seen = new Set<string>();
  for (let r = 1; r <= 3; r++) {
    c.until("brew");
    const urls = ids.map((id) => c.priv[id].url).filter((u): u is string => !!u);
    if (r === 1) assert.equal(new Set(urls).size, 4);
    if (r === 2) assert.equal(new Set(urls).size, 1);
    urls.forEach((u) => seen.add(u));
    c.until("round");
  }
  // 4 + 1 + що лишилось: своє фото в «міцній» не дістанеться
  assert.ok(seen.size >= 7, `використано ${seen.size}`);
  c.until("final");
  g.dispose();
});

test("свого фото не отримуєш", () => {
  for (let k = 0; k < 6; k++) {
    const { c, act, ids } = setup(3, "photos");
    c.until("snap");
    const own = new Map<string, Set<string>>();
    // Свої адреси видно лише з пулу: здає фото одна людина — решта грає з ними, а вона з малюнком
    const giver = ids[k % 3];
    act(giver, { t: "photo", img: jpeg() });
    act(giver, { t: "photo", img: jpeg() });
    ids.filter((id) => id !== giver).forEach((id) => act(id, { t: "enough" }));
    own.set(giver, new Set());
    c.until("brew");
    assert.equal(c.priv[giver].url, null);
    assert.ok(ids.filter((id) => id !== giver).every((id) => c.priv[id].tpl === "photo"));
  }
});

for (const [mode, adult] of [["full", false], ["short", true], ["photos", false]] as const)
  test(`самі боти дограють «${mode}»${adult ? " 18+" : ""}`, () => {
    const { c } = setup(6, mode, 6, adult);
    let used = 0;
    let memes = 0;
    while (c.pub.phase !== "round" || c.pub.round < c.pub.rounds) {
      c.advance(500);
      if (c.pub.phase === "round") memes = Math.max(memes, c.pub.results.length);
    }
    used = c.pub.results.filter((m) => m.used).length;
    assert.equal(memes, 6);
    assert.ok(used <= 6);
    c.until("final");
    assert.equal(c.pub.album.length, mode === "short" ? 12 : 18);
    const scores = Object.values(c.scores);
    assert.ok(scores.length === 6 && scores.every((s) => s > 0 && s < 4000), scores.join());
  });

test("на спільній картинці боти не повторюють одне одного", () => {
  const { c } = setup(8, "full", 8);
  while (!(c.pub.phase === "round" && c.pub.kind === "same")) c.advance(500);
  const texts = c.pub.results.map((m) => m.texts.join("|"));
  assert.equal(texts.length, 8);
  assert.equal(new Set(texts).size, 8);
});

test("що лічиться новим у лобі", () => {
  const { c, brew } = setup(3);
  brew();
  const lib = memGame.library!({ mode: "full", adult: false, stored: () => [] });
  assert.equal(lib.length, MEM_TEMPLATES.length + MEM_INGREDIENTS.length);
  assert.ok([...c.ctx.usedContent].every((k) => lib.includes(k)));
});
