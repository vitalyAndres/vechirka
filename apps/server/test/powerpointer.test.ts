import { test } from "node:test";
import assert from "node:assert/strict";
import { PP_BOOST_MAX, PP_HUNCHES, PP_METER_MAX, PP_POINTS, PP_PHOTOS, type PPPrivate, type PPPublic, type PPStream } from "@vechirka/shared";
import { PowerpointerGame, PP_BRISK_FROM, PP_FACTS_EACH, PP_HUNCH_CHOICES, PP_TIMING, PP_TITLES_EACH } from "../src/games/powerpointer/PowerpointerGame.ts";
import * as C from "../src/games/powerpointer/content.ts";
import { fakeContext } from "./fakeContext.ts";
import { bundledImages } from "../src/games/powerpointer/images.ts";

/** Картинки «з адмінки»: вбудований набір */
const IMAGES = bundledImages().map((data) => ({ id: `img-${data.id}`, data }));

function setup(names = ["Оля", "Петро", "Іра", "Тарас"], o: { adult?: boolean; mode?: string; bots?: number; skip?: number } = {}) {
  const t = fakeContext<PPPublic, PPPrivate>(names, IMAGES);
  t.ctx.adult = !!o.adult;
  t.ctx.mode = o.mode ?? "main";
  for (let i = 0; i < (o.skip ?? 0); i++) t.ctx.random();
  if (o.bots) t.players.slice(-o.bots).forEach((p) => (p.bot = true));
  const game = new PowerpointerGame(t.ctx);
  game.start();
  return Object.assign(t, { game });
}
type T = ReturnType<typeof setup>;

function fillAll(t: T) {
  t.until("titles");
  for (const p of t.players) for (const s of t.priv[p.id].slots) t.game.onAction(p.id, { type: "fill", index: s.index, text: `${p.name} ${s.index}` });
}
const crowdOf = (t: T) => t.players.map((p) => p.id).filter((id) => id !== t.pub.speaker && id !== t.pub.assistant);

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

test("вміст: заголовки й факти з одним пропуском, діаграми й речівки без повторів, влазять на слайд", () => {
  const ids = new Set<string>();
  const all = [C.PP_TEMPLATES, C.PP_TEMPLATES_ADULT, C.PP_FACTS, C.PP_FACTS_ADULT].flat();
  for (const tpl of all) {
    assert.ok(!ids.has(tpl.id), tpl.id);
    ids.add(tpl.id);
    assert.equal(tpl.text.split("____").length, 2, tpl.id);
    assert.ok(tpl.fallback.length >= 2 && tpl.fallback.every((f) => f.length <= 40), tpl.id);
  }
  assert.ok(C.PP_TEMPLATES.length >= 8 * PP_TITLES_EACH * 3 && C.PP_FACTS.length >= 8 * PP_FACTS_EACH * 2);
  for (const list of [
    [...C.PP_TEXTS, ...C.PP_TEXTS_ADULT],
    [...C.PP_CHANTS, ...C.PP_CHANTS_ADULT],
    [...C.PP_QUESTIONS, ...C.PP_QUESTIONS_ADULT],
    [...C.PP_HUNCH_LIST, ...C.PP_HUNCH_ADULT],
  ]) {
    assert.equal(new Set(list).size, list.length);
    for (const x of list) assert.ok(x.length <= 80, x);
  }
  const charts = [...C.PP_CHARTS, ...C.PP_CHARTS_ADULT];
  assert.equal(new Set(charts.map((c) => c.title)).size, charts.length);
  for (const c of charts) {
    assert.ok(c.parts.length >= 3 && c.parts.length <= 5, c.title);
    if (c.type === "venn") assert.equal(c.parts.length, 3, c.title);
    if (c.type === "pie") assert.equal(c.parts.reduce((s, p) => s + p.v, 0), 100, c.title);
    for (const p of c.parts) assert.ok(p.v >= 1 && p.v <= 100 && p.t.length <= 26, `${c.title}: ${p.t}`);
  }
  assert.ok(C.PP_GENRES.filter((g) => !g.adult).length >= 8 + 2, "на вісьмох вистачає різних жанрів");
  for (const g of C.PP_GENRES) {
    assert.ok(g.slides.length === 6 && g.brisk.length === 4, g.id);
    assert.ok(g.slides.includes("picture") && g.brisk.includes("picture"), g.id);
    assert.equal(g.brisk.at(-1), g.slides.at(-1));
  }
});

test("черга: кожен один раз спікер і один раз асистент, асистент — не сам спікер", () => {
  const t = setup(["А", "Б", "В", "Г", "Ґ"]);
  const { order } = t.pub;
  assert.equal(new Set(order.map((o) => o.speaker)).size, 5);
  assert.equal(new Set(order.map((o) => o.assistant)).size, 5);
  for (const o of order) assert.notEqual(o.speaker, o.assistant);
});

test("теми: по два заголовки й факту, спікер обирає з чужих, у кожної теми свій жанр", () => {
  const t = setup();
  t.until("titles");
  for (const p of t.players) assert.deepEqual(t.priv[p.id].slots.map((s) => s.kind), ["title", "title", "fact"]);
  t.game.onAction("p0", { type: "fill", index: 0, text: "   " });
  assert.ok(t.priv.p0.error);
  fillAll(t);
  t.until("pick");
  const speaker = t.pub.speaker!;
  const name = t.players.find((p) => p.id === speaker)!.name;
  const opts = t.priv[speaker].titleOptions;
  assert.equal(opts.length, 3);
  assert.equal(new Set(opts.map((o) => o.genre.id)).size, 3);
  for (const o of opts) assert.ok(!o.text.includes(name), "свої заголовки спікеру не пропонуються");
  for (const p of t.players) if (p.id !== speaker) assert.equal(t.priv[p.id].titleOptions.length, 0);
  t.game.onAction(speaker, { type: "pickTitle", id: opts[2].id });
  assert.equal(t.pub.phase, "ready");
  assert.equal(t.pub.title, opts[2].text);
  assert.equal(t.pub.genre!.id, opts[2].genre.id);
});

test("троє гравців: чужих тем бракує — дописує гра, свої не потрапляють", () => {
  const t = setup(["Аня", "Богдан", "Віра"], { mode: "short" });
  fillAll(t);
  const genres = new Set<string>();
  for (let i = 0; i < 3; i++) {
    t.until("pick");
    const s = t.pub.speaker!;
    const o = t.priv[s].titleOptions;
    assert.equal(o.length, 3);
    for (const x of o) assert.ok(!x.text.includes(t.players.find((p) => p.id === s)!.name));
    t.game.onAction(s, { type: "pickTitle", id: o[0].id });
    genres.add(t.pub.genre!.id);
    present(t);
    t.until("review");
  }
  assert.equal(genres.size, 3, "жанри не повторюються");
});

test("презентація: порядок слайдів, асистент обирає, спікер гортає не раніше мінімуму", () => {
  const t = setup();
  fillAll(t);
  t.until("present");
  const { speaker, assistant } = t.pub as { speaker: string; assistant: string };
  assert.equal(t.priv[speaker].role, "speaker");
  assert.equal(t.priv[assistant].role, "assistant");
  assert.equal(t.pub.slide?.kind, "title");
  t.game.onAction(speaker, { type: "next" });
  assert.equal(t.pub.slideIndex, 0, "зарано");
  t.advance(PP_TIMING.slideMin);
  t.game.onAction(crowdOf(t)[0], { type: "next" });
  assert.equal(t.pub.slideIndex, 0, "чужий не гортає");
  const seen: string[] = [t.pub.slide!.kind];
  const plan = t.pub.kinds;
  assert.equal(plan.length, 8);
  while (t.pub.phase === "present") {
    const opts = t.priv[assistant].options;
    if (opts.length) {
      assert.equal(opts.length, 3);
      assert.ok(opts.every((o) => o.kind === plan[t.pub.slideIndex + 1]));
      if (opts[0].kind === "picture") assert.equal(new Set(opts.map((o) => o.picture!.id)).size, 3);
      if (opts[0].kind === "chart") assert.ok(opts.every((o) => !/[*@]/.test(JSON.stringify(o.chart))), "у діаграмах не лишається заготовок");
      t.game.onAction(assistant, { type: "choose", index: 2 });
      assert.equal(t.pub.nextReady, true);
    }
    t.advance(PP_TIMING.slideMin);
    t.game.onAction(speaker, { type: "next" });
    if (t.pub.phase !== "present") break;
    seen.push(t.pub.slide!.kind);
    if (opts.length) assert.deepEqual(t.pub.slide, opts[2]);
  }
  assert.deepEqual(seen, plan);
  assert.equal(t.pub.phase, "comments");
});

test("факти гравців стають текстовими слайдами, автор отримує бали; своє асистенту не пропонують", () => {
  let paid = 0;
  for (let skip = 0; skip < 6; skip++) {
    const t = setup(undefined, { skip });
    fillAll(t);
    t.until("present");
    const { speaker, assistant } = t.pub as { speaker: string; assistant: string };
    while (t.pub.phase === "present") {
      const opts = t.priv[assistant].options;
      const i = opts.findIndex((o) => o.kind === "text" && o.by);
      if (i >= 0) {
        const by = opts[i].by!;
        assert.ok(by !== speaker && by !== assistant);
        const before = t.scores[by] ?? 0;
        t.game.onAction(assistant, { type: "choose", index: i });
        t.advance(PP_TIMING.slideMin);
        t.game.onAction(speaker, { type: "next" });
        assert.equal(t.scores[by] - before, PP_POINTS.fact);
        paid++;
        continue;
      }
      t.advance(PP_TIMING.slideMin);
      t.game.onAction(speaker, { type: "next" });
    }
  }
  assert.ok(paid > 0);
});

test("великій компанії й режиму «До кави» — коротші доповіді", () => {
  const big = setup(Array.from({ length: PP_BRISK_FROM }, (_, i) => `Г${i}`));
  big.until("present");
  assert.equal(big.pub.kinds.length, 6);
  const t = setup(undefined, { mode: "short" });
  t.until("present");
  assert.equal(t.pub.kinds.length, 6);
  assert.equal(t.pub.slideEndsAt! - t.pub.serverNow, PP_TIMING.slideShort);
  const seen = new Set<string>();
  for (let i = 0; i < 4000 && t.pub.phase !== "final"; i++) {
    t.advance(250);
    seen.add(t.pub.phase);
  }
  assert.ok(!seen.has("relay") && seen.has("awardsShow") && seen.has("final"));
});

test("мовчазний спікер — слайди гортаються самі; ведучий може підганяти", () => {
  const t = setup();
  fillAll(t);
  t.until("present");
  t.advance(PP_TIMING.slideMax + 10);
  assert.equal(t.pub.slideIndex, 1);
  assert.equal(t.game.hostSkip(), true);
  assert.equal(t.pub.slideIndex, 2);
  // Спікер зник — довго не чекаємо
  t.players.find((p) => p.id === t.pub.speaker)!.connected = false;
  t.game.onConnectionChange(t.pub.speaker!);
  t.advance(PP_TIMING.slideAuto + 10);
  assert.equal(t.pub.slideIndex, 3);
  t.until("comments");
  assert.equal(t.game.hostSkip(), false);
});

test("зала: важить настрій кожного, а не кількість натискань; усі в захваті — ажіотаж", () => {
  const t = setup(["А", "Б", "В", "Г", "Ґ"]);
  fillAll(t);
  t.until("present");
  const crowd = crowdOf(t);
  t.game.onAction(t.pub.speaker!, { type: "react", up: true });
  t.game.onAction(t.pub.assistant!, { type: "react", up: true });
  assert.equal(t.pub.ups, 0, "спікер і асистент не голосують");
  // Один фанат тисне скільки сили — решта байдужа
  for (let i = 0; i < 20; i++) {
    t.game.onAction(crowd[0], { type: "react", up: true });
    t.advance(PP_TIMING.pressGap);
  }
  assert.ok(t.pub.meter > 60 && t.pub.meter < 72, `один із трьох: ${t.pub.meter}`);
  assert.equal(t.pub.boost, false);
  const all = (ms: number) => {
    for (let k = 0; k < ms; k += PP_TIMING.pressGap) {
      t.advance(PP_TIMING.pressGap);
      for (const id of crowd) t.game.onAction(id, { type: "react", up: true });
    }
  };
  all(4000);
  assert.equal(t.pub.boost, true);
  all(5000);
  assert.ok(t.pub.meter > PP_METER_MAX && t.pub.meter <= PP_BOOST_MAX, String(t.pub.meter));
  t.advance(PP_TIMING.pressGap);
  t.game.onAction(crowd[0], { type: "react", up: false });
  t.advance(PP_TIMING.tick);
  assert.equal(t.pub.boost, false);
  // Двічі за мить — одне натискання
  const ups = t.pub.ups;
  t.advance(PP_TIMING.pressGap);
  t.game.onAction(crowd[1], { type: "react", up: true });
  t.game.onAction(crowd[1], { type: "react", up: true });
  assert.equal(t.pub.ups, ups + 1);
  // Тиша — зала вистигає до байдужості
  t.advance(12_000);
  assert.ok(Math.abs(t.pub.meter - 50) <= 2, String(t.pub.meter));
});

test("очки: спікеру — середній рівень і хто встав, асистенту — половина; улюблений відгук", () => {
  const t = setup();
  fillAll(t);
  t.until("present");
  const { speaker, assistant } = t.pub as { speaker: string; assistant: string };
  const crowd = crowdOf(t);
  t.game.onAction(crowd[0], { type: "stand" });
  t.game.onAction(crowd[0], { type: "stand" });
  t.game.onAction(speaker, { type: "stand" });
  assert.deepEqual(t.pub.standing, [crowd[0]]);
  present(t, () => crowd.forEach((id) => t.game.onAction(id, { type: "react", up: true })));
  assert.deepEqual([...t.pub.actors].sort(), [...crowd, assistant].sort(), "асистент теж пише відгук");
  t.game.onAction(speaker, { type: "comment", text: "Все супер" });
  for (const id of t.pub.actors) t.game.onAction(id, { type: "comment", text: `Відгук від ${id}` });
  const mid = { ...t.scores };
  t.until("review");
  const r = t.pub.result!;
  assert.equal(r.comments.length, 3);
  assert.equal(r.ovationScore, PP_POINTS.ovation);
  assert.ok(r.avg > 50);
  assert.equal(r.total, r.graphScore + r.ovationScore);
  assert.equal(t.scores[speaker] - (mid[speaker] ?? 0), r.total);
  assert.equal(t.scores[assistant] - (mid[assistant] ?? 0), r.assistantPoints);
  assert.ok(r.best && r.best.kind !== "title");
  const was = t.scores[crowd[1]] ?? 0;
  t.game.onAction(crowd[0], { type: "favourite", by: crowd[0] });
  assert.equal(t.pub.result!.favourite, null, "обирає лише спікер");
  t.game.onAction(speaker, { type: "favourite", by: crowd[1] });
  t.game.onAction(speaker, { type: "favourite", by: crowd[0] });
  assert.equal(t.pub.result!.favourite, crowd[1]);
  assert.equal(t.scores[crowd[1]] - was, PP_POINTS.favourite);
});

test("чуйка: три припущення з шести, почуте дає бали, спікер може зняти одне", () => {
  const t = setup();
  fillAll(t);
  t.until("pick");
  const crowd = crowdOf(t);
  const [a, b] = crowd;
  assert.equal(t.priv[a].hunches.length, PP_HUNCH_CHOICES);
  assert.equal(t.priv[t.pub.assistant!].hunches.length, 0);
  for (const i of [5, 4, 3, 2]) t.game.onAction(a, { type: "hunch", id: `h${i}` });
  assert.deepEqual(t.priv[a].hunches.filter((h) => h.mine).map((h) => h.id), ["h3", "h4", "h5"], "четверте зайве");
  t.until("present");
  assert.deepEqual(t.priv[a].hunches.map((h) => h.id), ["h3", "h4", "h5"]);
  assert.equal(t.priv[b].hunches.length, PP_HUNCHES, "мовчунам обирає гра");
  t.game.onAction(a, { type: "heard", id: "h0" });
  assert.equal(t.pub.heard.length, 0, "на це ставки не було");
  for (const id of ["h3", "h3", "h4", "h5"]) {
    t.game.onAction(a, { type: "heard", id });
    t.advance(PP_TIMING.heardGap);
  }
  t.game.onAction(b, { type: "heard", id: t.priv[b].hunches[0].id });
  assert.equal(t.pub.heard.length, 4);
  const speaker = t.pub.speaker!;
  present(t);
  const before = { ...t.scores };
  t.game.onAction(a, { type: "protest", index: 3 });
  t.game.onAction(speaker, { type: "protest", index: 3 });
  t.game.onAction(speaker, { type: "protest", index: 0 });
  assert.deepEqual(t.pub.heard.map((h) => !!h.struck), [false, false, false, true], "протест один");
  t.until("review");
  assert.equal(t.scores[a] - (before[a] ?? 0), 3 * PP_POINTS.hunch + PP_POINTS.bingo);
  assert.equal((t.scores[b] ?? 0) - (before[b] ?? 0), 0);
});

test("спікер: питання в зал і технічні неполадки по разу, слайд стає довшим; суфлер підказує", () => {
  const t = setup();
  fillAll(t);
  t.until("present");
  const s = t.pub.speaker!;
  assert.ok(t.priv[s].cue && !t.priv[t.pub.assistant!].cue);
  const was = t.priv[s].cue;
  t.game.onAction(s, { type: "cue" });
  assert.notEqual(t.priv[s].cue, was);
  const end = t.pub.slideEndsAt!;
  t.game.onAction(s, { type: "toss" });
  assert.ok(crowdOf(t).includes(t.pub.spot!.id));
  assert.equal(t.pub.slideEndsAt, end + PP_TIMING.spot);
  t.game.onAction(s, { type: "glitch" });
  assert.equal(t.pub.glitch, null, "два одразу не можна");
  t.advance(PP_TIMING.spot + PP_TIMING.tick);
  assert.equal(t.pub.spot, null);
  t.game.onAction(s, { type: "glitch" });
  assert.ok(t.pub.glitch);
  t.game.onAction(s, { type: "next" });
  assert.equal(t.pub.slideIndex, 0, "поки все зламано, не гортається");
  t.advance(PP_TIMING.glitch + PP_TIMING.tick);
  assert.equal(t.pub.glitch, null);
  t.game.onAction(s, { type: "toss" });
  t.game.onAction(s, { type: "glitch" });
  assert.ok(!t.pub.spot && !t.pub.glitch, "кожне — один раз на виступ");
});

test("пульт асистента: звуки з паузою, маркер у межах аркуша; іншим зась", () => {
  const t = setup();
  fillAll(t);
  t.until("present");
  const a = t.pub.assistant!;
  const sent = () => (t.frames as PPStream[]).map((f) => f.t);
  t.game.onAction(t.pub.speaker!, { type: "sound", id: "drum" });
  assert.deepEqual(sent(), []);
  t.game.onAction(a, { type: "sound", id: "drum" });
  t.game.onAction(a, { type: "sound", id: "claps" });
  t.game.onAction(a, { type: "sound", id: "щось" });
  assert.deepEqual(sent(), ["sound"]);
  t.game.onAction(a, { type: "ink", c: 9, p: [-5, 20, 5000, NaN, 7] });
  const ink = t.frames.at(-1) as Extract<PPStream, { t: "ink" }>;
  assert.deepEqual({ c: ink.c, p: ink.p, s: ink.s }, { c: 0, p: [0, 20, 1000, 0], s: "1-0" });
  t.game.onAction(a, { type: "wipe" });
  assert.equal(sent().at(-1), "wipe");
});

test("уся гра: доповіді, спільна доповідь чужими слайдами, слайд вечора, нагороди не собі, фінал", () => {
  const t = setup(["А", "Б", "В"]);
  fillAll(t);
  const speakers: string[] = [];
  for (let i = 0; i < 3; i++) {
    t.until("pick");
    speakers.push(t.pub.speaker!);
    present(t, () => crowdOf(t).forEach((id) => t.game.onAction(id, { type: "react", up: true })));
    t.until("review");
  }
  assert.equal(new Set(speakers).size, 3);
  t.until("relay");
  const seen: string[] = [];
  while (t.pub.phase === "relay") {
    const id = t.pub.speaker!;
    seen.push(id);
    assert.equal(t.priv[id].role, "speaker");
    assert.ok(t.pub.slide);
    for (const p of t.players) t.game.onAction(p.id, { type: "react", up: true });
    assert.equal(t.pub.crowd[id], undefined, "самому собі не плескають");
    t.advance(PP_TIMING.relayMin);
    t.game.onAction(id, { type: "next" });
  }
  assert.equal(new Set(seen).size, 3);
  assert.equal(t.pub.phase, "relayEnd");
  assert.deepEqual(t.pub.relay!.turns.map((x) => x.id), seen);
  assert.ok(t.pub.relay!.turns.every((x) => x.points > 0));
  t.until("awardsWrite");
  const before = { ...t.scores };
  t.game.onAction("p0", { type: "award", name: "Самому собі", to: "p0" });
  assert.equal(t.priv.p0.award, null, "собі не можна");
  t.game.onAction("p0", { type: "award", name: "Найкращий голос", to: "p1" });
  t.game.onAction("p1", { type: "award", name: "Король графіків", to: "p2" });
  t.game.onAction("p2", { type: "award", name: "Сміливість року", to: "p1" });
  t.until("awardsShow");
  assert.equal(t.pub.awards.length, 3);
  const best = t.pub.best!;
  const bonus = (id: string) => (best.speaker === id || best.assistant === id ? PP_POINTS.best : 0);
  assert.equal(t.scores.p1 - (before.p1 ?? 0), PP_POINTS.award * 2 + bonus("p1"));
  t.until("final");
  assert.equal(t.pub.results.length, 3);
  assert.ok(t.pub.awards.some((a) => a.id === "best"));
});

test("боти: доповідач має що сказати, людина — ні; питання в зал боту має відповідь", () => {
  const t = setup(["А", "Б", "В"], { bots: 2 });
  fillAll(t);
  for (let i = 0; i < 3; i++) {
    t.until("present");
    const bot = !!t.players.find((p) => p.id === t.pub.speaker)!.bot;
    assert.equal(!!t.pub.say, bot);
    if (t.pub.say) assert.ok(!/[{}]/.test(t.pub.say), t.pub.say);
    t.game.onAction(t.pub.speaker!, { type: "toss" });
    assert.equal(!!t.pub.spot!.say, !!t.players.find((p) => p.id === t.pub.spot!.id)!.bot);
    present(t);
    t.until("review");
  }
});

test("свої фото: по три від кожного, ботів не чекаємо; на слайдах — чужі, свої спікеру не дають", () => {
  const jpeg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xda, 0, 2]), Buffer.alloc(300, 7)]).toString("base64");
  const t = setup(["А", "Б", "В", "Бот"], { mode: "photos", bots: 1 });
  t.until("snap");
  assert.equal(t.pub.actors.length, 3);
  t.game.onAction("p0", { type: "photo", img: "щось не те" });
  assert.ok(t.priv.p0.error);
  for (const id of ["p0", "p1"]) for (let i = 0; i < PP_PHOTOS + 1; i++) t.game.onAction(id, { type: "photo", img: jpeg });
  assert.equal(t.pub.photos.p0, PP_PHOTOS);
  t.game.onAction("p2", { type: "noPhoto" });
  t.advance(PP_TIMING.allDoneGrace);
  assert.equal(t.pub.phase as string, "titles");
  fillAll(t);
  let own = 0;
  const shown: string[] = [];
  for (let i = 0; i < 4; i++) {
    t.until("present");
    while ((t.pub.phase as string) === "present") {
      for (const o of t.priv[t.pub.assistant!].options) {
        if (o.kind !== "picture" || !o.by) continue;
        assert.notEqual(o.by, t.pub.speaker);
        assert.match(o.picture!.url!, /^\/where\/img\//);
        own++;
      }
      if (t.pub.slide!.kind === "picture" && t.pub.slide!.by) shown.push(t.pub.slide!.picture!.id);
      t.advance(PP_TIMING.slideMin);
      t.game.onAction(t.pub.speaker!, { type: "next" });
    }
  }
  assert.ok(own >= 4);
  assert.equal(new Set(shown).size, shown.length, "те саме фото двічі не показують");
  t.game.dispose();
});

test("18+: дорослі заголовки, жанри й тексти трапляються лише в режимі 18+", () => {
  const grown = new Set([...C.PP_TEMPLATES_ADULT, ...C.PP_FACTS_ADULT].map((x) => x.text));
  const count = (adult: boolean) => {
    const t = setup(["А", "Б", "В", "Г", "Ґ", "Д", "Е", "Є"], { adult });
    t.until("titles");
    const n = t.players.flatMap((p) => t.priv[p.id].slots).filter((s) => grown.has(s.template)).length;
    let g = 0;
    for (let i = 0; i < 8; i++) {
      t.until("pick");
      g += t.priv[t.pub.speaker!].titleOptions.filter((o) => o.genre.id.startsWith("x-")).length;
      t.until("present");
      t.until("comments");
    }
    return { n, g };
  };
  assert.deepEqual(count(false), { n: 0, g: 0 });
  const x = count(true);
  assert.ok(x.n > 0 && x.g > 0);
});
