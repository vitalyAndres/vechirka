import { test } from "node:test";
import assert from "node:assert/strict";
import {
  CURSE_FX,
  CURSE_LETTERS,
  CURSE_MAX,
  CURSE_NPC,
  CURSE_POINTS,
  CURSE_RUNES,
  curseAdj,
  curseBombProblem,
  curseHas,
  curseHexed,
  curseHurts,
  curseProblem,
  curseRuneScore,
  curseText,
  type CurseDraft,
  type CurseFx,
  type CursePrivate,
  type CursePublic,
  type CurseRuneId,
} from "@vechirka/shared";
import { CURSE_MODES, CurseGame } from "../src/games/curse/CurseGame.ts";
import { BARKS, CURSE_SPELLS, CURSE_WISHES, DIRT, POISON, SNAPS, ZOYA_DIRT, addWord, autoCurse, sparkWho } from "../src/games/curse/content.ts";
import { fakeContext } from "./fakeContext.ts";

const draft = (who: string, wish = "", spell = ""): CurseDraft => ({ who, wish, spell });

function setup(n = 4, mode = "three") {
  const f = fakeContext<CursePublic, CursePrivate>(["Оля", "Петро", "Марта", "Ярема", "Квітка", "Зорян", "Іра", "Леся"].slice(0, n));
  f.ctx.mode = mode;
  const game = new CurseGame(f.ctx);
  game.start();
  const act = (id: string, a: object) => game.onAction(id, a);
  const write = () => {
    for (const p of f.players) act(p.id, { t: "ready", ...autoCurse(f.ctx.random, f.priv[p.id]), manner: "news" });
  };
  const pair = () => [f.pub.duels[f.pub.duel].a.id, f.pub.duels[f.pub.duel].b.id];
  const human = () => pair().filter((id) => id !== CURSE_NPC);
  return { f, game, act, write, pair, human };
}

test("текст: «ти» і «щоб» ставить гра, велику літеру з клавіатури прибирає", () => {
  assert.equal(curseAdj("курячий", "n"), "куряче");
  assert.equal(curseAdj("позавчорашній", "f"), "позавчорашня");
  assert.equal(curseText(draft("Цвіле відро.", "щоб тобі свербіло!")), "Ти, цвіле відро! Щоб тобі свербіло!");
  assert.equal(curseText(draft("ти, рило", "")), "Ти, рило!");
  assert.equal(curseText(draft("", "Тебе гуси переслідували")), "Щоб тебе гуси переслідували!");
  assert.equal(curseText(draft("рило", "тобі гикалось", "сракус пожарус!")), "Сракус Пожарус! Ти, рило! Щоб тобі гикалось!");
  assert.ok(curseProblem(draft("  ", "")));
  assert.ok(curseProblem(draft("ой")));
  assert.equal(curseProblem(draft("старе корито")), null);
  assert.ok(curseProblem(draft("старе корито"), { magic: true }));
  assert.match(curseProblem(draft("старе корито"), { mustHave: "кабачок" })!, /кабачок/);
  assert.equal(curseProblem(draft("старе корито", "тебе кабачком лупили"), { mustHave: "кабачок" }), null);
  assert.equal(addWord("рило,", "теща"), "рило, ще й теща");
});

test("болюче місце впізнаємо в будь-якій формі, а службові слова не рахуємо", () => {
  assert.ok(curseHas("з вантузом у руці", "вантуз"));
  assert.ok(curseHas("на рудого кота", "кіт"));
  assert.ok(!curseHas("вантажівка", "вантуз"));
  assert.ok(curseHurts("Щоб твоє караоке чули лише кури", "караоке о третій ночі"));
  assert.ok(curseHurts("Ти, риба смажена", "смажена риба в неділю"));
  assert.ok(!curseHurts("Щоб тобі завжди було дуже гірко", "завжди дуже голосно хропе"));
});

test("слова: без повторів, влазять у поля, на кожну літеру є чим гавкнути", () => {
  for (const [name, list] of Object.entries({ POISON, SNAPS, CURSE_WISHES, q: DIRT.map((d) => d.q) })) assert.equal(new Set(list).size, list.length, name);
  for (const w of POISON) assert.ok(/^[а-щьюяґєії'-]{3,}$/u.test(w) && w.length <= CURSE_MAX.poison, w);
  for (const s of SNAPS) assert.ok(s.length <= CURSE_MAX.snap, s);
  for (const d of DIRT) for (const b of d.bots) assert.ok(b.length <= CURSE_MAX.dirt && /[а-щьюяґєії]{4}/u.test(b), b);
  for (const d of ZOYA_DIRT) assert.ok(d.text.length <= 70);
  for (const l of CURSE_LETTERS) {
    assert.ok(BARKS[l]?.length >= 5, l);
    for (const b of BARKS[l]) assert.equal(curseBombProblem(b, l, []), null, b);
  }
  for (const fx of Object.keys(CURSE_FX) as CurseFx[]) {
    assert.ok(CURSE_SPELLS[fx].length >= 4, fx);
    for (const s of CURSE_SPELLS[fx]) assert.ok(s.length <= CURSE_MAX.spell, s);
  }
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 400; i++) assert.ok(sparkWho(rnd, i % 2 > 0).length <= CURSE_MAX.who);
});

test("динаміт: потрібна літера, повтори не рахуються", () => {
  assert.equal(curseBombProblem("Ти старий пердун", "п", []), null);
  assert.match(curseBombProblem("старе рило", "п", [])!, /«П»/);
  assert.ok(curseBombProblem("пердуняка", "п", ["пердун старий"]));
  assert.ok(curseBombProblem("п", "п", []));
});

test("руни: точний обвід — високо, каракуля — низько, пів руни не рахується за цілу", () => {
  for (const id of Object.keys(CURSE_RUNES) as CurseRuneId[]) {
    const path = CURSE_RUNES[id];
    for (const [x, y] of path) assert.ok(x >= 4 && x <= 96 && y >= 4 && y <= 96, `${id} ${x},${y}`);
    assert.ok(curseRuneScore(id, path) > 0.95, id);
    assert.ok(curseRuneScore(id, [...path].reverse()) > 0.95, `${id} навпаки`);
    const shaky = path.map(([x, y], i): [number, number] => [x + (i % 2 ? 4 : -4), y + (i % 3 ? 4 : -4)]);
    assert.ok(curseRuneScore(id, shaky) > 0.6, `${id} тремтить: ${curseRuneScore(id, shaky)}`);
    assert.ok(curseRuneScore(id, [[48, 48], [50, 50], [52, 52]]) < 0.35, `${id} крапка`);
    assert.ok(curseRuneScore(id, path.slice(0, Math.floor(path.length / 3) + 1)) < 0.6, `${id} третина`);
  }
});

test("компромат: кожен пише про двох інших, текст доходить до суперника, порожнє дописує гра", () => {
  const { f, act } = setup(4);
  f.until("dirt");
  for (const p of f.players) {
    assert.equal(f.priv[p.id].dirt.length, 2);
    assert.ok(f.priv[p.id].dirt.every((d) => d.about !== p.id));
  }
  const all = f.players.flatMap((p) => f.priv[p.id].dirt);
  assert.equal(new Set(all.map((d) => d.q)).size, all.length);
  const d = f.priv.p0.dirt[0];
  act("p1", { t: "dirt", id: d.id, text: "чуже" });
  act("p0", { t: "dirt", id: d.id, text: "грає на баяні в душі" });
  assert.equal(f.priv.p0.dirt[0].text, "грає на баяні в душі");
  for (const p of f.players) act(p.id, { t: "dirtDone" });
  f.until("write");
  const rival = f.players.find((p) => f.priv[p.id].rival === d.about)!;
  assert.equal(f.priv[rival.id].weak!.text, "грає на баяні в душі");
  for (const p of f.players) assert.ok(f.priv[p.id].weak!.text.length > 3);
});

test("прокляття: чернетка не пропадає, своє й болюче дають бали, іскра забирає бонус", () => {
  const { f, act, pair } = setup(4);
  f.until("write");
  const [a, b, c, d] = f.pub.duels.flatMap((x) => [x.a.id, x.b.id]);
  const pain = f.priv[a].weak!.text;
  act(a, { t: "ready", ...draft(`старе корито, ${pain}`, "тобі тричі гикнулось"), manner: "love" });
  assert.ok(f.priv[a].ready);
  act(b, { t: "ready", ...draft(f.priv[b].sparks.who[0], ""), manner: "news" });
  act(c, { t: "draft", ...draft("недописане чудовисько з балкона"), manner: "news" });
  assert.ok(f.pub.duels.every((x) => x.a.text === null), "прокляття не видно, доки не прозвучало");
  f.until("fight");
  assert.deepEqual(pair(), [a, b]);
  const [x, y] = [f.pub.duels[0].a, f.pub.duels[0].b];
  assert.ok(x.own && x.painful && !x.auto && !y.own);
  f.until("vote");
  assert.equal(f.pub.actors.length, 2);
  for (const id of f.pub.actors) act(id, { t: "vote", on: a });
  f.until("fall");
  const P = CURSE_POINTS;
  assert.equal(f.pub.gained[a], P.win + 2 * P.vote + P.weak + P.own + P.hat);
  f.until("fight");
  assert.equal(f.pub.duels[1].a.text, "Ти, недописане чудовисько з балкона!");
  assert.ok(!f.pub.duels[1].a.auto && f.pub.duels[1].b.auto);
  assert.equal(f.pub.duels[1].b.id, d);
});

test("підкинуте слово пишуть самі, без нього не пускають, а забуте чіпляє гра", () => {
  const { f, act } = setup(4, "quick");
  f.until("poison");
  act("p0", { t: "poison", text: "два слова" });
  assert.equal(f.priv.p0.poisoned, null);
  act("p0", { t: "poison", text: "Кабачок" });
  const rival = f.priv.p0.rival!;
  f.until("write");
  assert.equal(f.priv[rival].mustHave, "кабачок");
  act(rival, { t: "ready", ...draft("старе корито"), manner: "news" });
  assert.ok(!f.priv[rival].ready);
  act(rival, { t: "ready", ...draft("старе корито з кабачком"), manner: "news" });
  assert.ok(f.priv[rival].ready);
  act("p0", { t: "draft", ...draft("недописане рило"), manner: "news" });
  const word = f.priv.p0.mustHave!;
  f.until("fight");
  while (!f.pub.duels.some((d) => [d.a, d.b].some((x) => x.id === "p0" && x.text))) f.advance(500);
  const me = f.pub.duels.flatMap((d) => [d.a, d.b]).find((x) => x.id === "p0")!;
  assert.equal(me.text, `Ти, недописане рило, ще й ${word}!`);
});

test("відгавкування: шепіт бачить лише свій дуелянт, нічию вирішує швидший язик, капелюх падає раз", () => {
  const { f, act, write, pair } = setup(4);
  f.until("write");
  write();
  f.until("fight");
  const [a, b] = pair();
  const [x, y] = f.players.map((p) => p.id).filter((id) => ![a, b].includes(id));
  act(b, { t: "hat" });
  act(x, { t: "hat" });
  assert.deepEqual([f.pub.duels[0].a.hat, f.pub.duels[0].b.hat], [true, false]);
  act(a, { t: "gust" });
  act(a, { t: "gust" });
  act(x, { t: "gust" });
  assert.equal(f.pub.gusts, 1);
  f.until("snap");
  act(x, { t: "whisper", on: a, text: "твоя мати в капцях" });
  act(x, { t: "whisper", on: a, text: "ще одне" });
  assert.equal(f.priv[a].whispers.length, 1);
  assert.equal(f.priv[b].whispers.length, 0);
  act(b, { t: "type", text: "ого слово" });
  assert.deepEqual(f.pub.duels[0].b.typing, [3, 5]);
  assert.equal(f.pub.duels[0].b.snap, null);
  act(a, { t: "snap", text: "А твоя мати в капцях!" });
  act(a, { t: "snap", text: "передумано" });
  f.advance(1000);
  act(b, { t: "snap", text: "сам дурень" });
  f.until("echo");
  assert.equal(f.pub.duels[0].a.snap, "А твоя мати в капцях!");
  f.until("vote");
  act(x, { t: "vote", on: a });
  act(y, { t: "vote", on: b });
  f.until("fall");
  assert.deepEqual(f.pub.fall!.down, [b]);
  assert.equal(f.pub.fall!.by, "snap");
  assert.equal(f.pub.gained[x], CURSE_POINTS.whisper);
});

test("обоє мовчать: відповідей не читаємо, порівну — лягають обоє", () => {
  const { f, write } = setup(4);
  f.until("write");
  write();
  f.until("snap");
  const seen = new Set<string>();
  while (f.pub.phase !== "fall") {
    f.advance(200);
    seen.add(f.pub.phase);
  }
  assert.ok(!seen.has("echo"));
  assert.equal(f.pub.fall!.down.length, 2);
});

test("динаміт ходить по руках, халтура вертається, гас коротить гніт, вибухає в того, хто тримає", () => {
  const { f, act, pair } = setup(4, "bomb");
  f.until("bomb");
  assert.equal(f.pub.timer, null, "час вибуху нікому не видно");
  const h1 = f.pub.bomb!.holder;
  const other = pair().find((id) => id !== h1)!;
  const [x, y] = f.players.map((p) => p.id).filter((id) => !pair().includes(id));
  const L = f.pub.bomb!.letter;
  act(other, { t: "bomb", text: BARKS[L][0] });
  assert.equal(f.pub.bomb!.lines.length, 0);
  act(h1, { t: "bomb", text: "яй" });
  assert.ok(f.priv[h1].bombError);
  act(h1, { t: "bomb", text: BARKS[L][0] });
  assert.equal(f.pub.bomb!.holder, other);
  assert.notEqual(f.pub.bomb!.letter, L);
  act(x, { t: "react", n: 0, good: true });
  act(x, { t: "react", n: 0, good: true });
  act(h1, { t: "react", n: 0, good: true });
  assert.deepEqual(f.pub.bomb!.lines[0].hits, [x]);
  act(y, { t: "react", n: 0, good: false });
  assert.ok(!f.pub.bomb!.lines[0].bad, "один із двох — ще не більшість");
  act(other, { t: "bomb", text: BARKS[f.pub.bomb!.letter][0] });
  act(x, { t: "react", n: 1, good: false });
  act(y, { t: "react", n: 1, good: false });
  assert.ok(f.pub.bomb!.lines[1].bad);
  assert.equal(f.pub.bomb!.holder, other);
  act(x, { t: "gas" });
  act(x, { t: "gas" });
  assert.deepEqual(f.pub.bomb!.gas, [x]);
  f.until("fall");
  assert.deepEqual(f.pub.fall!.down, [other]);
  assert.equal(f.scores[h1], CURSE_POINTS.win + CURSE_POINTS.hit);
  assert.equal(f.scores[other] ?? 0, 0);
});

test("3–8 гравців до фіналу в усіх режимах: усі б'ються щораунду, Тітка Зоя нікому не дістається двічі", () => {
  for (const mode of Object.keys(CURSE_MODES))
    for (const n of [3, 4, 5, 6, 7, 8]) {
      const { f, act, write, human } = setup(n, mode);
      const zoya: string[] = [];
      for (let r = 1; r <= CURSE_MODES[mode].length; r++) {
        while (f.pub.round < r || ["roundIntro", "poison"].includes(f.pub.phase)) f.advance(200);
        assert.equal(f.pub.kind, CURSE_MODES[mode][r - 1]);
        const all = f.pub.duels.flatMap((d) => [d.a.id, d.b.id]);
        assert.deepEqual(all.filter((x) => x !== CURSE_NPC).sort(), f.players.map((p) => p.id).sort());
        for (const d of f.pub.duels) for (const [x, y] of [[d.a.id, d.b.id], [d.b.id, d.a.id]]) if (y === CURSE_NPC) zoya.push(x);
        if (f.pub.phase === "write") write();
        for (let k = 0; k < all.length / 2; k++) {
          if (f.pub.kind !== "bomb") {
            f.until("vote");
            for (const id of f.pub.actors) act(id, { t: "vote", on: human()[0] });
          } else {
            f.until("bomb");
            for (let i = 0; i < 4 && f.pub.phase === "bomb"; i++) {
              f.advance(3000);
              if (f.pub.phase === "bomb") act(f.pub.bomb!.holder, { t: "bomb", text: BARKS[f.pub.bomb!.letter][0] });
            }
          }
          f.until("fall");
          assert.ok(f.pub.fall!.down.length >= 1);
          while (f.pub.phase === "fall") f.advance(200);
        }
      }
      f.until("final");
      assert.equal(new Set(zoya).size, zoya.length, `Зоя, ${mode} ${n}`);
      assert.ok(f.pub.awards.length > 0);
      f.advance(200_000);
    }
});

test("наслідок змінює прокляття, а заклинання лишає цілим", () => {
  const d = draft("цвіле відро", "тобі свербіло там, де не дістати", "Абракадабра");
  assert.equal(curseText(d), "Абракадабра! Ти, цвіле відро! Щоб тобі свербіло там, де не дістати!");
  assert.equal(curseText(d, "toad"), "Абракадабра! Ти, цвіле, ква, відро! Щоб тобі, ква, свербіло там, де, ква, не дістати!");
  assert.equal(curseText(d, "float"), curseText(d));
  assert.match(curseText(d, "ice"), /^Абракадабра! Ти, ц-ц-цвіле відро!/);
  assert.equal(curseHexed("Ти, йолоп! Щоб тебе гепнуло!", "fire"), "Ти, йолоп! Ай, пече! Щоб тебе гепнуло!");
});

test("магічна дуель: руни посувають промінь, зала підштовхує, дужчий промінь вирішує нічию, наслідок на ніч", () => {
  const { f, act, write, pair } = setup(4, "magic");
  f.until("write");
  const v = f.priv.p0;
  assert.ok(v.fx && v.sparks.spell.length === 3);
  act("p0", { t: "ready", ...draft("старе корито"), manner: "news" });
  assert.ok(!f.priv.p0.ready, "без назви закляття не пускають");
  write();
  f.until("clash");
  const [a, b] = pair();
  const [x, y] = f.players.map((p) => p.id).filter((id) => ![a, b].includes(id));
  assert.ok(f.priv[a].runes.length >= 40 && !f.priv[x].runes.length);
  act(b, { t: "rune", n: 1, acc: 1 });
  assert.deepEqual(f.pub.clash!.runes, [0, 0], "руни лише по порядку");
  act(x, { t: "cheer", on: b });
  assert.ok(f.pub.clash!.beam < 0);
  for (let i = 0; i < 100; i++) act(x, { t: "cheer", on: b });
  assert.ok(f.pub.clash!.beam > -0.15, "зала не переважить дуелянтів");
  for (let n = 0; n < 8; n++) act(a, { t: "rune", n, acc: 1 });
  assert.equal(f.pub.clash!.winner, a);
  const fx = f.pub.duels[0].a.spell!.fx;
  f.until("vote");
  act(x, { t: "vote", on: a });
  act(y, { t: "vote", on: b });
  f.until("fall");
  assert.equal(f.pub.fall!.by, "clash");
  assert.deepEqual(f.pub.fall!.down, [b]);
  while (f.pub.round < 2) f.advance(500);
  assert.equal(f.priv[b].hex, fx);
  assert.equal(f.priv[a].hex, null);
});
