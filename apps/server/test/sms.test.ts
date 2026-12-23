import { test } from "node:test";
import assert from "node:assert/strict";
import { GAMES, SMS_MAX, SMS_POINTS, gamesFor, getGame, type SmsPrivate, type SmsPublic } from "@vechirka/shared";
import { SMS_MODES, SmsGame, autocorrect } from "../src/games/sms/SmsGame.ts";
import { SMS_BOT, SMS_EVENTS, SMS_FILLERS, SMS_STORIES } from "../src/games/sms/content.ts";
import { fakeContext } from "./fakeContext.ts";

function setup(n = 4, mode = "two") {
  const f = fakeContext<SmsPublic, SmsPrivate>(["Оля", "Петро", "Марта", "Ярема", "Квітка", "Зорян", "Іра", "Леся"].slice(0, n));
  f.ctx.mode = mode;
  const game = new SmsGame(f.ctx);
  game.start();
  const act = (id: string, a: object) => game.onAction(id, a);
  const write = (skip: string[] = []) => f.players.filter((p) => !skip.includes(p.id)).forEach((p) => act(p.id, { t: "text", text: `Пише невідома особа ${p.id} хід ${f.pub.chat}${f.pub.turn}` }));
  /** Усі голосують за чернетку цього автора (сам автор — за першу чужу) */
  const elect = (id: string) => {
    const own = f.priv[id].own!;
    for (const p of f.players) act(p.id, { t: "vote", id: p.id === id ? f.pub.drafts.find((d) => d.id !== own)!.id : own });
  };
  return { f, game, act, write, elect };
}

test("гру видно лише в кімнаті 18+", () => {
  assert.ok(getGame("sms")!.adultOnly);
  assert.ok(!gamesFor(false).some((g) => g.adultOnly));
  assert.equal(gamesFor(true).length, GAMES.length);
});

test("тексти: без повторів, влазять у бульбашку", () => {
  assert.equal(new Set(SMS_STORIES.map((s) => s.id)).size, SMS_STORIES.length);
  assert.equal(new Set(SMS_EVENTS.map((e) => e.text)).size, SMS_EVENTS.length);
  for (const t of [...SMS_STORIES.map((s) => s.open), ...SMS_EVENTS.map((e) => e.text), ...Object.values(SMS_BOT).flat(), ...Object.values(SMS_FILLERS).flat()]) assert.ok(t.length <= SMS_MAX, t);
});

test("автор прихований, поки зал вгадує, а підставлений рахується", () => {
  const { f, act, write, elect } = setup(4);
  f.until("write");
  assert.equal(f.pub.side, "them", "першим відповідає той, кому прилетіло");
  write();
  act("p0", { t: "frame", on: "p1" });
  act("p0", { t: "frame", on: "p0" });
  assert.equal(f.priv.p0.frame, "p1", "себе не підставиш");
  f.until("pick");
  assert.equal(f.pub.drafts.length, 4);
  assert.ok(f.pub.drafts.every((d) => d.author === null && d.votes === 0));
  const own = f.priv.p0.own!;
  act("p0", { t: "vote", id: own });
  assert.equal(f.priv.p0.vote, null, "за себе не голосують");
  elect("p0");
  f.until("guess");
  assert.ok(f.pub.messages.every((m) => m.author === null));
  assert.ok(!JSON.stringify(f.pub).includes('"author":"p0"'));
  assert.ok(f.priv.p0.mine && !f.priv.p1.mine);
  assert.ok(f.pub.actors.includes("p0"), "на автора теж чекають, інакше його видно");
  act("p0", { t: "guess", on: "p2" });
  act("p1", { t: "guess", on: "p0" });
  act("p2", { t: "guess", on: "p1" });
  act("p3", { t: "guess", on: "p1" });
  f.until("reveal");
  assert.equal(f.pub.reveal!.author, "p0");
  assert.deepEqual(f.pub.reveal!.frame, { on: "p1", fooled: 2 });
  assert.equal(f.pub.reveal!.guesses.length, 3, "автор вгадував для годиться");
  assert.equal(f.scores.p0, 3 * SMS_POINTS.vote + 2 * SMS_POINTS.fooled + 2 * SMS_POINTS.frame);
  assert.ok(f.scores.p1 >= SMS_POINTS.guess);
  assert.equal(f.pub.messages.at(-1)!.author, "p0");
});

test("обидва режими доходять до фіналу, переписка росте й читається цілою", () => {
  for (const mode of ["two", "one"])
    for (const n of [3, 8]) {
      const { f, act, write } = setup(n, mode);
      const { chats, turns } = SMS_MODES[mode];
      const ids = new Set<string>();
      let typos = 0;
      for (let c = 1; c <= chats; c++) {
        for (let t = 1; t <= turns; t++) {
          f.until("write");
          assert.deepEqual([f.pub.chat, f.pub.turn], [c, t]);
          ids.add(f.pub.story!.id);
          write();
          f.until("pick");
          f.until("guess");
          for (const p of f.players) act(p.id, { t: "guess", on: p.id === "p0" ? "p1" : "p0" });
          f.until("reveal");
        }
        f.until("read");
        assert.equal(f.pub.messages.length, 1 + turns + 2, "перше, дописані й два підкинуті");
        assert.equal(f.pub.lineAt.length, f.pub.messages.length);
        assert.ok(f.pub.lineAt.every((x, i, a) => !i || x > a[i - 1]));
        typos += f.pub.messages.filter((m) => m.typo).length;
        const at = f.pub.messages.map((m) => m.at);
        assert.deepEqual([...at].sort(), at, "час на бульбашках іде вперед");
        assert.equal(f.pub.multiplier, c);
      }
      f.until("final");
      assert.equal(ids.size, chats);
      assert.equal(typos, chats, "автозаміна втручається раз за переписку");
      assert.ok(f.pub.awards.length > 0);
    }
});

test("ніхто не пише — дописує гра; одна чернетка летить без голосування", () => {
  const { f, act } = setup(3, "one");
  f.until("write");
  f.until("reveal");
  assert.equal(f.pub.reveal!.author, null);
  assert.equal(f.pub.messages.length, 2);
  f.until("write");
  act("p2", { t: "text", text: "   " });
  assert.ok(f.priv.p2.error);
  act("p2", { t: "text", text: "Це все кіт" });
  act("p1", { t: "text", text: "це ВСЕ кіт!" });
  assert.ok(f.priv.p1.error && !f.priv.p1.text, "двох однакових не буває");
  f.until("guess");
  assert.ok(f.priv.p2.mine);
  f.until("final");
});

test("сміх під час читання йде автору повідомлення", () => {
  const { f, game, write, elect } = setup(4, "one");
  for (let t = 0; t < 5; t++) {
    f.until("write");
    write();
    f.until("pick");
    elect("p3");
    f.until("reveal");
  }
  assert.equal(game.laughable(), null);
  f.until("read");
  f.advance(f.pub.lineAt.at(-1)! + 50);
  assert.deepEqual(game.laughable()!.authors, ["p3"]);
});

test("автозаміна міняє одне слово й береже велику літеру", () => {
  const r = () => 0;
  const x = autocorrect("Начальник усе бачив", r)!;
  assert.equal(x.typo.was, "Начальник");
  assert.match(x.text, /^\p{Lu}\p{Ll}+ усе бачив$/u);
  assert.equal(autocorrect("ну і що", r), null);
});
