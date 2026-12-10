import { test } from "node:test";
import assert from "node:assert/strict";
import { PP_AWARD_POINTS, PP_BOOST_MAX, PP_DOWN_POINTS, PP_METER_MAX, PP_UP_POINTS, PP_SLIDES, type PPPrivate, type PPPublic } from "@vechirka/shared";
import { PowerpointerGame, PP_TIMING } from "../src/games/powerpointer/PowerpointerGame.ts";
import { PP_TEMPLATES, PP_TEMPLATES_ADULT, PP_TEXTS } from "../src/games/powerpointer/content.ts";
import { fakeContext } from "./fakeContext.ts";
import { bundledImages } from "../src/games/powerpointer/images.ts";

/** Картинки «з адмінки»: вбудований набір */
const IMAGES = bundledImages().map((data) => ({ id: `img-${data.id}`, data }));

function setup(names = ["Оля", "Петро", "Іра", "Тарас"], adult = false) {
  const t = fakeContext<PPPublic, PPPrivate>(names, IMAGES);
  t.ctx.adult = adult;
  const game = new PowerpointerGame(t.ctx);
  game.start();
  return Object.assign(t, { game });
}

type T = ReturnType<typeof setup>;

function fillAll(t: T) {
  t.until("titles");
  for (const p of t.players) for (const s of t.priv[p.id].slots) t.game.onAction(p.id, { type: "fill", index: s.index, text: `${p.name} ${s.index}` });
}

/** Прогортати презентацію до кінця: асистент обирає другий варіант */
function present(t: T, react?: () => void) {
  t.until("present");
  for (let guard = 0; t.pub.phase === "present" && guard < 40; guard++) {
    const a = t.pub.assistant!;
    if (t.priv[a].options.length) t.game.onAction(a, { type: "choose", index: 1 });
    react?.();
    t.advance(PP_TIMING.slideMin);
    t.game.onAction(t.pub.speaker!, { type: "next" });
  }
}

test("вміст: унікальні заголовки з одним пропуском і запасними словами", () => {
  const ids = new Set<string>();
  for (const tpl of [...PP_TEMPLATES, ...PP_TEMPLATES_ADULT]) {
    assert.ok(!ids.has(tpl.id), tpl.id);
    ids.add(tpl.id);
    assert.equal(tpl.text.split("____").length, 2, tpl.id);
    assert.ok(tpl.fallback.length >= 2, tpl.id);
  }
  assert.ok(PP_TEMPLATES.length >= 8 * 3, "вистачає на 8 гравців");
  assert.equal(new Set(PP_TEXTS).size, PP_TEXTS.length);
});

test("черга: кожен один раз спікер і один раз асистент, асистент — не сам спікер", () => {
  const t = setup(["А", "Б", "В", "Г", "Ґ"]);
  const { order } = t.pub;
  assert.equal(order.length, 5);
  assert.deepEqual(new Set(order.map((o) => o.speaker)).size, 5);
  assert.deepEqual(new Set(order.map((o) => o.assistant)).size, 5);
  for (const o of order) assert.notEqual(o.speaker, o.assistant);
});

test("заголовки: по три на гравця, спікер обирає з чужих, не встиг — гра обирає сама", () => {
  const t = setup();
  t.until("titles");
  for (const p of t.players) assert.equal(t.priv[p.id].slots.length, 3);
  // Порожнє заповнення не приймається
  t.game.onAction("p0", { type: "fill", index: 0, text: "   " });
  assert.ok(t.priv.p0.error);
  fillAll(t);
  t.until("pick");
  const speaker = t.pub.speaker!;
  const name = t.players.find((p) => p.id === speaker)!.name;
  const opts = t.priv[speaker].titleOptions;
  assert.equal(opts.length, 3);
  for (const o of opts) assert.ok(!o.text.includes(name), "свої заголовки спікеру не пропонуються");
  for (const p of t.players) if (p.id !== speaker) assert.equal(t.priv[p.id].titleOptions.length, 0);
  t.game.onAction(speaker, { type: "pickTitle", id: opts[2].id });
  assert.equal(t.pub.phase, "ready");
  assert.equal(t.pub.title, opts[2].text);
});

test("презентація: порядок слайдів, асистент обирає, спікер гортає не раніше мінімуму", () => {
  const t = setup();
  fillAll(t);
  t.until("present");
  const speaker = t.pub.speaker!;
  const assistant = t.pub.assistant!;
  assert.equal(t.priv[speaker].role, "speaker");
  assert.equal(t.priv[assistant].role, "assistant");
  assert.equal(t.pub.slide?.kind, "greet");
  // Зарано — не гортається
  t.game.onAction(speaker, { type: "next" });
  assert.equal(t.pub.slideIndex, 0);
  // Чужий не може гортати й обирати
  const other = t.players.find((p) => p.id !== speaker && p.id !== assistant)!.id;
  t.advance(PP_TIMING.slideMin);
  t.game.onAction(other, { type: "next" });
  assert.equal(t.pub.slideIndex, 0);
  t.game.onAction(speaker, { type: "next" });
  assert.equal(t.pub.slide?.kind, "title");
  // Тепер асистент бачить три картинки для слайда 3
  const opts = t.priv[assistant].options;
  assert.equal(opts.length, 3);
  assert.ok(opts.every((o) => o.kind === "picture" && o.picture?.type === "photo" && o.picture.credit));
  assert.equal(new Set(opts.map((o) => o.picture!.id)).size, opts.length, "три різні фото");
  t.game.onAction(assistant, { type: "choose", index: 2 });
  assert.equal(t.pub.nextReady, true);
  t.advance(PP_TIMING.slideMin);
  t.game.onAction(speaker, { type: "next" });
  assert.deepEqual(t.pub.slide, opts[2]);
  const kinds = [t.pub.slide!.kind];
  while (t.pub.phase === "present") {
    t.advance(PP_TIMING.slideMin);
    t.game.onAction(speaker, { type: "next" });
    if (t.pub.phase === "present") kinds.push(t.pub.slide!.kind);
  }
  assert.deepEqual(kinds, PP_SLIDES.slice(2));
  assert.equal(t.pub.phase, "comments");
});

test("презентація: мовчазний спікер — слайди гортаються самі", () => {
  const t = setup();
  fillAll(t);
  t.until("present");
  t.advance(PP_TIMING.slideMax + 10);
  assert.equal(t.pub.slideIndex, 1);
  t.until("comments");
});

test("зал: реагують лише глядачі; всі «вгору» на повній шкалі — ажіотаж, хтось «вниз» — кінець", () => {
  const t = setup(["А", "Б", "В", "Г", "Ґ"]);
  fillAll(t);
  t.until("present");
  const { speaker, assistant } = t.pub;
  const crowd = t.players.filter((p) => p.id !== speaker && p.id !== assistant).map((p) => p.id);
  t.game.onAction(speaker!, { type: "react", up: true });
  t.game.onAction(assistant!, { type: "react", up: true });
  assert.equal(t.pub.ups, 0, "спікер і асистент не голосують");
  for (let i = 0; i < 12 && !t.pub.boost; i++) {
    for (const id of crowd) t.game.onAction(id, { type: "react", up: true });
    t.advance(PP_TIMING.pressGap);
  }
  assert.equal(t.pub.boost, true);
  assert.equal(t.pub.meterMax, PP_BOOST_MAX);
  for (let i = 0; i < 8; i++) {
    for (const id of crowd) t.game.onAction(id, { type: "react", up: true });
    t.advance(PP_TIMING.pressGap);
  }
  assert.ok(t.pub.meter > PP_METER_MAX, "у режимі ажіотажу шкала росте понад норму");
  t.game.onAction(crowd[0], { type: "react", up: false });
  assert.equal(t.pub.boost, false);
  assert.ok(t.pub.meter <= PP_METER_MAX);
  // Захист від флуду: двічі поспіль за мить — одне натискання
  const ups = t.pub.ups;
  t.advance(PP_TIMING.pressGap);
  t.game.onAction(crowd[1], { type: "react", up: true });
  t.game.onAction(crowd[1], { type: "react", up: true });
  assert.equal(t.pub.ups, ups + 1);
});

test("очки: спікеру — натискання плюс графік, асистенту — половина; відгуки глядачів на екрані", () => {
  const t = setup();
  fillAll(t);
  t.until("present");
  const { speaker, assistant } = t.pub;
  const crowd = t.players.filter((p) => p.id !== speaker && p.id !== assistant).map((p) => p.id);
  present(t, () => {
    for (const id of crowd) t.game.onAction(id, { type: "react", up: true });
  });
  assert.equal(t.pub.phase, "comments");
  assert.deepEqual([...t.pub.actors].sort(), [...crowd].sort());
  t.game.onAction(speaker!, { type: "comment", text: "Я молодець" });
  for (const id of crowd) t.game.onAction(id, { type: "comment", text: `Відгук від ${id}` });
  t.until("review");
  const r = t.pub.result!;
  assert.equal(r.comments.length, crowd.length, "спікер відгуків не пише");
  assert.ok(r.ups > 0 && r.pressScore === Math.max(0, r.ups * PP_UP_POINTS - r.downs * PP_DOWN_POINTS));
  assert.equal(r.total, r.pressScore + r.graphScore);
  assert.equal(r.assistantPoints, Math.round(r.total / 2));
  assert.equal(t.scores[speaker!], r.total);
  assert.equal(t.scores[assistant!], r.assistantPoints);
});

test("уся гра: кожен виступає, потім нагороди (не собі) дають очки, фінал", () => {
  const t = setup(["А", "Б", "В"]);
  fillAll(t);
  const speakers: string[] = [];
  for (let i = 0; i < 3; i++) {
    t.until("pick");
    speakers.push(t.pub.speaker!);
    t.game.onAction(t.pub.speaker!, { type: "pickTitle", id: t.priv[t.pub.speaker!].titleOptions[0].id });
    present(t);
    t.until("review");
  }
  assert.equal(new Set(speakers).size, 3);
  t.until("awardsWrite");
  const before = { ...t.scores };
  t.game.onAction("p0", { type: "award", name: "Самому собі", to: "p0" });
  assert.equal(t.priv.p0.award, null, "собі не можна");
  t.game.onAction("p0", { type: "award", name: "Найкращий голос", to: "p1" });
  t.game.onAction("p1", { type: "award", name: "Король графіків", to: "p2" });
  t.game.onAction("p2", { type: "award", name: "Сміливість року", to: "p1" });
  t.until("awardsShow");
  assert.equal(t.pub.awards.length, 3);
  assert.equal((t.scores.p1 ?? 0) - (before.p1 ?? 0), PP_AWARD_POINTS * 2);
  t.until("final");
  assert.equal(t.pub.results.length, 3);
});

test("18+: дорослі заголовки трапляються лише в режимі 18+", () => {
  const adultTexts = new Set(PP_TEMPLATES_ADULT.map((x) => x.text));
  const count = (adult: boolean) => {
    const t = setup(["А", "Б", "В", "Г", "Ґ", "Д", "Е", "Є"], adult);
    t.until("titles");
    return t.players.flatMap((p) => t.priv[p.id].slots).filter((s) => adultTexts.has(s.template)).length;
  };
  assert.equal(count(false), 0);
  assert.ok(count(true) > 0);
});
