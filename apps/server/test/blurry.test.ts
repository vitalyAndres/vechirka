import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { ALB_CONTACT_MS, BLURRY, BLURRY_EFFECTS, blurryPoints, type BlurryPrivate, type BlurryPublic } from "@vechirka/shared";
import { blurryFile, blurryItems } from "../src/games/blurry/content.ts";
import { blurryRight } from "../src/games/blurry/judge.ts";
import { BLURRY_TIMING, BlurryGame } from "../src/games/blurry/BlurryGame.ts";
import { normalizeAnswer } from "../src/games/util.ts";
import { fakeContext } from "./fakeContext.ts";

type Inner = { shot: { answer: string; kind: string; author: string | null }; shots: { kind: string; id: string }[]; effects: string[]; twists: Map<number, string> };

function setup(names: string[], mode = "mix", twists = "none") {
  process.env.BLURRY_TWISTS = twists;
  const f = fakeContext<BlurryPublic, BlurryPrivate>(names);
  const game = new BlurryGame({ ...f.ctx, mode });
  game.start();
  delete process.env.BLURRY_TWISTS;
  const inner = game as unknown as Inner;
  /** До кадру, де відповідь пишуть (або обирають — choose) */
  const toShow = (choose = false) => {
    for (let i = 0; i < 40; i++) {
      f.until("show");
      if ((inner.shot.kind === "scene" || mode === "easy") === choose) return;
      f.until("reveal");
      while (f.pub.phase === "reveal") f.advance(250);
    }
    throw new Error("потрібного кадру не було");
  };
  return { f, game, inner, toShow, act: (id: string, a: unknown) => game.onAction(id, a) };
}

const jpeg = () => {
  const seg = (m: number, body: Buffer) => Buffer.concat([Buffer.from([0xff, m, (body.length + 2) >> 8, (body.length + 2) & 255]), body]);
  return Buffer.concat([Buffer.from([0xff, 0xd8]), seg(0xe0, Buffer.from("JFIF\0")), seg(0xe1, Buffer.from("Exif\0\0GPS")), seg(0xdb, Buffer.alloc(64, 7)), Buffer.from([0xff, 0xda]), Buffer.alloc(200, 9), Buffer.from([0xff, 0xd9])]);
};

test("кадри: файли, автори, сцени з трьома хибними варіантами, відповіді без повторів", () => {
  const items = blurryItems();
  assert.ok(items.length > 250);
  assert.equal(new Set(items.map((x) => x.id)).size, items.length);
  const credits = JSON.parse(fs.readFileSync(path.resolve(import.meta.dirname, "../assets/blurry/credits.json"), "utf8")) as Record<string, unknown[]>;
  const seen = new Set<string>();
  for (const x of items) {
    assert.ok(fs.existsSync(blurryFile(x)), x.id);
    assert.ok(x.w > 100 && x.h > 100 && x.credit, x.id);
    if (!x.file && x.kind !== "logo") assert.ok(credits[x.id]?.length, `${x.id}: немає автора`);
    if (x.kind === "scene") assert.equal(new Set([x.answer, ...(x.wrong ?? [])]).size, 4, x.id);
    else assert.ok(blurryRight(x.answer, x.answer, x.accept), x.id);
    const key = normalizeAnswer(x.answer);
    assert.ok(!seen.has(`${x.kind}:${key}`), `${x.answer} двічі`);
    seen.add(`${x.kind}:${key}`);
  }
});

test("суддя: описки й зайві слова пробачаємо, перелік навмання — ні", () => {
  const ok = (g: string, a: string, more: string[] = []) => blurryRight(g, a, more);
  assert.ok(ok("велосипет", "Велосипед"));
  assert.ok(ok("це якийсь кіт", "Кіт"));
  assert.ok(ok("старий велосипед", "Велосипед"));
  assert.ok(ok("джоконда", "«Мона Ліза»", ["джоконда"]));
  assert.ok(ok("мона ліза", "«Мона Ліза»"));
  assert.ok(ok("їжак", "Їжак"));
  assert.ok(!ok("кит", "Кіт"));
  assert.ok(!ok("слон", "Лев"));
  assert.ok(!ok("слон, бегемот, жираф", "Бегемот"));
  assert.ok(!ok("слон чи бегемот", "Бегемот"));
  assert.ok(!ok("слон бегемот жираф носоріг", "Бегемот"));
  assert.ok(!ok("", "Кіт"));
});

test("добір: десять кадрів різних родів, сусідні ховаються по-різному, у спринті шість", () => {
  for (const [mode, n] of [["mix", 10], ["easy", 10], ["sprint", 6]] as const) {
    const { inner } = setup(["А", "Б"], mode);
    assert.equal(inner.shots.length, n);
    assert.equal(new Set(inner.shots.map((s) => s.id)).size, n);
    assert.ok(new Set(inner.shots.map((s) => s.kind)).size >= 5);
    assert.ok(["thing", "animal", "food"].includes(inner.shots[0].kind));
    for (const [i, e] of inner.effects.entries()) {
      assert.ok(e in BLURRY_EFFECTS);
      if (i) assert.notEqual(e, inner.effects[i - 1]);
    }
  }
});

test("раніше натиснуто — більше балів, перший отримує надбавку, відповідь до розкриття не видно", () => {
  const { f, inner, toShow, act } = setup(["А", "Б", "В"]);
  toShow();
  assert.ok(!JSON.stringify(f.pub).includes(inner.shot.answer));
  f.advance(BLURRY_TIMING.show * 0.2);
  act("p0", { t: "know" });
  f.advance(BLURRY_TIMING.show * 0.4);
  act("p1", { t: "know" });
  assert.equal(f.priv.p0.stake, blurryPoints(0.2));
  const before = { ...f.scores };
  // p1 відповідає швидше: надбавка за першість — йому, а за час натискання — більше p0
  act("p1", { t: "answer", text: inner.shot.answer });
  act("p0", { t: "answer", text: inner.shot.answer });
  assert.equal(f.scores.p1 - (before.p1 ?? 0), blurryPoints(0.6) + BLURRY.first);
  assert.equal(f.scores.p0 - (before.p0 ?? 0), blurryPoints(0.2));
  assert.deepEqual(f.pub.answers.map((a) => a.state), ["right", "right"]);
  assert.ok(!JSON.stringify(f.pub).includes(inner.shot.answer));
});

test("помилка й мовчанка блокують до наступного кадру; коли відповіли всі — не чекаємо", () => {
  const { f, inner, toShow, act } = setup(["А", "Б"]);
  toShow();
  act("p0", { t: "know" });
  act("p0", { t: "answer", text: "зовсім не те" });
  assert.equal(f.priv.p0.state, "wrong");
  act("p0", { t: "know" });
  act("p0", { t: "answer", text: inner.shot.answer });
  assert.equal(f.priv.p0.state, "wrong");
  act("p1", { t: "know" });
  f.advance(BLURRY_TIMING.type + 10);
  assert.equal(f.priv.p1.state, "wrong");
  f.advance(BLURRY_TIMING.allDone + 10);
  assert.equal(f.pub.phase, "reveal");
  assert.equal(f.pub.reveal?.answer, inner.shot.answer);
});

test("час вийшов: нових «Знаю!» не беремо, а хто вже пише — дописує", () => {
  const { f, inner, toShow, act } = setup(["А", "Б", "В"]);
  toShow();
  f.advance(BLURRY_TIMING.show + BLURRY_TIMING.clear - 500);
  act("p0", { t: "know" });
  f.advance(1000);
  assert.equal(f.pub.phase, "show");
  act("p1", { t: "know" });
  assert.equal(f.priv.p1.state, null);
  act("p0", { t: "answer", text: inner.shot.answer });
  assert.equal(f.priv.p0.state, "right");
  assert.equal(f.priv.p0.gained, BLURRY.least + BLURRY.first);
  f.advance(BLURRY_TIMING.type);
  assert.equal(f.pub.phase, "reveal");
});

test("варіанти: приходять лише після «Знаю!», чужий текст не приймається", () => {
  for (const mode of ["mix", "easy"]) {
    const { f, inner, toShow, act } = setup(["А", "Б"], mode);
    toShow(true);
    assert.equal(f.priv.p0.options, null);
    act("p0", { t: "know" });
    const o = f.priv.p0.options!;
    assert.ok(o.includes(inner.shot.answer));
    assert.equal(o.length, inner.shot.kind === "scene" ? 4 : 6);
    act("p0", { t: "answer", text: "щось своє" });
    assert.equal(f.priv.p0.state, "typing");
    act("p0", { t: "answer", text: inner.shot.answer });
    assert.equal(f.priv.p0.state, "right");
  }
});

test("спірна відповідь: більшість решти зараховує її без надбавки за першість", () => {
  const { f, toShow, act } = setup(["А", "Б", "В", "Г"]);
  toShow();
  act("p0", { t: "know" });
  act("p0", { t: "answer", text: "штукенція" });
  f.until("reveal");
  const row = () => f.pub.reveal!.rows.find((r) => r.id === "p0")!;
  assert.deepEqual(row().appeal, { yes: 0, need: 2, done: false });
  act("p0", { t: "count", id: "p0" });
  assert.equal(row().appeal!.yes, 0);
  act("p1", { t: "count", id: "p0" });
  act("p1", { t: "count", id: "p0" });
  assert.equal(row().appeal!.yes, 0);
  const was = f.scores.p0 ?? 0;
  act("p1", { t: "count", id: "p0" });
  act("p2", { t: "count", id: "p0" });
  assert.ok(row().right && row().appeal!.done);
  assert.equal(f.scores.p0 - was, blurryPoints(0));
  act("p3", { t: "count", id: "p0" });
  assert.equal(f.scores.p0 - was, blurryPoints(0));
});

test("туман — раз за гру й лише після власної відповіді; підглядання — двічі", () => {
  const { f, toShow, act } = setup(["А", "Б", "В"]);
  toShow();
  f.advance(BLURRY_TIMING.show * 0.5);
  act("p0", { t: "fog" });
  assert.equal(f.pub.fog, null);
  act("p0", { t: "know" });
  act("p0", { t: "answer", text: "не те" });
  const end = f.pub.timer!.endsAt;
  const t0 = f.pub.t0;
  act("p0", { t: "fog" });
  assert.equal(f.pub.fog, "p0");
  assert.ok(f.pub.t0 > t0 && f.pub.timer!.endsAt > end);
  assert.equal(f.priv.p0.fog, false);
  act("p1", { t: "peek" });
  act("p1", { t: "peek" });
  assert.equal(f.priv.p1.peeks, 1);
  f.advance(BLURRY_TIMING.peek + 10);
  act("p1", { t: "peek" });
  assert.equal(f.priv.p1.peeks, 0);
  f.until("reveal");
  assert.equal(f.pub.phase, "reveal");
});

test("останній і «подвійний» кадри дають удвічі більше; підказка — з правдою або без", () => {
  const d = setup(["А", "Б"], "mix", "double");
  d.f.until("show");
  d.act("p0", { t: "know" });
  assert.equal(d.f.priv.p0.stake, BLURRY.best * 2);
  let lies = 0;
  for (let i = 0; i < 12; i++) {
    const { f, inner } = setup(["А", "Б"], "mix", "liar");
    for (let k = 0; k <= i; k++) f.ctx.random();
    f.until("show");
    f.advance(BLURRY_TIMING.show * 0.31);
    if (!f.pub.hint) continue;
    f.until("reveal");
    const letter = normalizeAnswer(inner.shot.answer)[0].toLocaleUpperCase("uk");
    if (f.pub.reveal!.lied) lies++;
    assert.equal(typeof f.pub.reveal!.lied, "boolean", letter);
  }
  assert.ok(lies > 0);
});

test("свої кадри: метадані викинуто, автор не вгадує, але заробляє; решту добираємо з набору", () => {
  const { f, inner, act } = setup(["А", "Б", "В"], "photos");
  f.until("collect");
  const img = jpeg().toString("base64");
  act("p0", { t: "photo", img, text: "капець, тапок", w: 800, h: 600 });
  act("p0", { t: "photo", img, text: "", w: 800, h: 600 });
  act("p0", { t: "photo", img: "сміття", text: "ох", w: 800, h: 600 });
  assert.equal(f.pub.photos.p0, 1);
  for (const id of ["p0", "p1", "p2"]) act(id, { t: "ready" });
  f.advance(BLURRY_TIMING.allDone + 10);
  assert.equal(f.pub.phase, "card");
  assert.equal(f.pub.total, BLURRY.framesPhotos);
  assert.equal(inner.shot.author, "p0");
  assert.equal(f.priv.p0.role, "author");
  assert.ok(!JSON.stringify(f.pub).includes("капець"));
  f.until("show");
  act("p0", { t: "know" });
  assert.equal(f.pub.answers.length, 0);
  f.advance(BLURRY_TIMING.show / 2);
  act("p1", { t: "know" });
  act("p1", { t: "answer", text: "тапок" });
  assert.equal(f.priv.p1.state, "right");
  f.until("reveal");
  assert.ok(f.pub.reveal!.author!.points > 0);
  assert.equal(f.scores.p0, f.pub.reveal!.author!.points);
});

test("Западліст псує кадр лише посеред показу, а партія доходить до фіналу й без гравців", () => {
  const { f, game } = setup(["А", "Б"]);
  assert.equal(game.albatross(), null);
  f.until("show");
  f.advance(BLURRY_TIMING.show * 0.5);
  const t0 = f.pub.t0;
  assert.equal(game.albatross()?.el, "blurry-frame");
  f.advance(ALB_CONTACT_MS + 10);
  assert.ok(f.pub.t0 > t0);
  f.players.forEach((p) => (p.connected = false));
  f.until("final");
  game.dispose();
});
