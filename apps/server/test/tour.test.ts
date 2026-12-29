import { test } from "node:test";
import assert from "node:assert/strict";
import { TR, TR_EXHIBITS, TR_POINTS, trGroups, trTeamGuides, type TrPrivate, type TrPublic } from "@vechirka/shared";
import { TourGame, TR_TIMING, tourGame } from "../src/games/tour/TourGame.ts";
import { TR_DODGES, TR_QUESTIONS, TR_QUESTIONS_ADULT, TR_WORD_LINES, TR_WORDS, TR_WORDS_ADULT } from "../src/games/tour/content.ts";
import { trFind, trKnown, trMatch } from "../src/games/tour/match.ts";
import { fakeContext } from "./fakeContext.ts";

function setup(n: number, mode = "full", bots = 0) {
  const c = fakeContext<TrPublic, TrPrivate>(Array.from({ length: n }, (_, i) => `Гравець ${i}`));
  c.ctx.mode = mode;
  c.players.slice(n - bots).forEach((p) => (p.bot = true));
  const g = new TourGame(c.ctx);
  g.start();
  const guide = () => c.pub.guides[0];
  const num = (w: string) => c.pub.words.indexOf(w);
  return { c, g, guide, num };
}
/** Чергова група, де веде жива людина: усі готові, простирадло злетіло */
function open(s: ReturnType<typeof setup>) {
  s.c.until("prep");
  for (const id of s.c.pub.guides) s.g.onAction(id, { t: "ready" });
  s.c.pub.visitors.forEach((id, i) => s.g.onAction(id, i ? { t: "ask", i: 1 } : { t: "ask", text: "  А   де  туалет? " }));
  s.c.advance(1300);
  assert.equal(s.c.pub.phase, "talk");
}

const write = (s: ReturnType<typeof setup>, id: string, words: string[]) => words.forEach((text, i) => s.g.onAction(id, { t: "write", i, text }));

test("тексти: без повторів, слова влазять у кнопки, у байках є місце для слова", () => {
  const all = [...TR_WORDS, ...TR_WORDS_ADULT];
  assert.equal(new Set(all).size, all.length);
  assert.ok(TR_WORDS.length >= 10 * 7 * 3, `слів ${TR_WORDS.length}`);
  assert.ok(all.every((w) => w.length <= 20), all.filter((w) => w.length > 20).join());
  assert.ok(TR_WORD_LINES.every((l) => l.split("{w}").length === 2));
  assert.ok([...TR_QUESTIONS, ...TR_QUESTIONS_ADULT].every((q) => q.length <= 70 && q.endsWith("?")), [...TR_QUESTIONS, ...TR_QUESTIONS_ADULT].filter((q) => q.length > 70 || !q.endsWith("?")).join());
  assert.ok(TR_EXHIBITS.length >= 20, "по два на кожного з десяти");
  assert.equal(new Set(TR_EXHIBITS.map((e) => e.id)).size, TR_EXHIBITS.length);
  for (const t of [...TR_EXHIBITS.flatMap((e) => e.facts), ...TR_DODGES]) assert.ok(t.length < 130, t);
});

test("введене слово впізнається в будь-якій формі, а чуже — ні", () => {
  const known = trKnown([...TR_WORDS, ...TR_WORDS_ADULT]);
  const yes = "кефіром кефір|КЕФІР кефір|шкарпеток шкарпетка|шкарпетці шкарпетка|хрону хрін|окропу окріп|якоря якір|бабусь бабуся|чоботи гумові_чоботи|гумових_чоботах гумові_чоботи|чай чай_з_лимоном|хомяка хом'як|борід борода|бджіл бджола|гною гній|цуценята цуценя|тещею теща|холодцем холодець|салом сало|трусах труси|паста зубна_паста|матрацк матрац|олівє олів'є";
  const no = "кішка качка|тачка качка|жаба жабо|дід дріль|сіль сало|миша мило|борщ бочка|коза касир|кефір_сметана кефір|з чай_з_лимоном|тесть тест_на_вагітність|від дірка_від_бублика|ок окріп";
  const read = (t: string) => t.split("|").map((x) => x.split(" ").map((y) => y.replace(/_/g, " ")));
  for (const [a, b] of read(yes)) assert.ok(trMatch(a, b, known), `${a} → ${b}`);
  for (const [a, b] of read(no)) assert.ok(!trMatch(a, b, known), `${a} ≠ ${b}`);
  assert.equal(trFind("сусідом", ["голий сусід", "сусід"], known), 1);
  assert.equal(trFind("бегемот", ["голий сусід", "сусід"], known), -1);
  assert.equal(trFind("  ", ["сусід"], known), -1);
});

test("командам порівну екскурсій, ведуть по черзі", () => {
  assert.deepEqual(trTeamGuides([["a", "c"], ["b", "d"]]), [["a"], ["b"], ["c"], ["d"]]);
  assert.deepEqual(trTeamGuides([["a", "c", "e"], ["b", "d"]]).flat(), ["a", "b", "c", "d", "e", "b"]);
  assert.equal(trTeamGuides([["a", "c", "e", "g", "i"], ["b", "d", "f", "h", "j"]]).length, 6);
});

test("напарники: пари, а непарний іде в першу трійку", () => {
  const ids = ["a", "b", "c", "d", "e", "f", "g"];
  assert.deepEqual(trGroups(ids, true).map((g) => g.length), [3, 2, 2]);
  assert.deepEqual(trGroups(ids.slice(0, 4), true).map((g) => g.length), [2, 2]);
  assert.deepEqual(trGroups(ids.slice(0, 3), true).map((g) => g.length), [1, 1, 1]);
  assert.deepEqual(trGroups(ids, false).flat(), ids);
});

test("до викриття таємні слова знає лише гід, експонат — під простирадлом", () => {
  const s = setup(4);
  s.c.until("prep");
  const me = s.c.priv[s.guide()].guide!;
  assert.equal(me.secret.length, 3);
  assert.equal(me.bait.length, 3);
  assert.equal(s.c.pub.exhibit, null);
  open(s);
  assert.equal(s.c.pub.exhibit, me.options[0]);
  s.g.onAction(s.guide(), { t: "said", w: me.secret[0] });
  const open_ = JSON.stringify([s.c.pub, ...s.c.pub.visitors.map((v) => s.c.priv[v])]);
  for (const w of [...me.secret, ...me.bait]) assert.ok(!open_.includes(`"${w}"`), w);
});

test("гід міняє одне слово й експонат, другий раз — зась", () => {
  const s = setup(3);
  s.c.until("prep");
  const id = s.guide();
  const [a, b] = s.c.priv[id].guide!.secret;
  s.g.onAction(id, { t: "swap", w: a });
  assert.ok(!s.c.priv[id].guide!.secret.includes(a));
  s.g.onAction(id, { t: "swap", w: b });
  assert.ok(s.c.priv[id].guide!.secret.includes(b));
  s.g.onAction(id, { t: "exhibit", i: 1 });
  s.g.onAction(s.c.pub.visitors[0], { t: "exhibit", i: 0 });
  const want = s.c.priv[id].guide!.options[1];
  open(s);
  assert.equal(s.c.pub.exhibit, want);
});

test("зала питає двічі, своє питання не губиться", () => {
  const s = setup(3);
  open(s);
  const asked: string[] = [];
  while (s.c.pub.phase === "talk") {
    s.c.advance(1000);
    if (s.c.pub.question && asked.at(-1) !== s.c.pub.question.text) asked.push(s.c.pub.question.text);
  }
  assert.equal(asked.length, 2);
  assert.ok(asked.includes("А де туалет?"), asked.join());
});

test("бали: непомічене слово, приманка, гаряча тривога, оплески", () => {
  const s = setup(3);
  open(s);
  const id = s.guide();
  const { secret, bait } = s.c.priv[id].guide!;
  const [a, b] = s.c.pub.visitors;
  s.g.onAction(id, { t: "said", w: secret[0] });
  s.c.advance(2000);
  s.g.onAction(a, { t: "alarm" });
  s.g.onAction(id, { t: "said", w: secret[1] });
  s.g.onAction(id, { t: "said", w: bait[0] });
  s.c.advance(TR_TIMING.least);
  s.g.onAction(id, { t: "end" });
  assert.equal(s.c.pub.phase, "guess");
  assert.deepEqual(s.c.pub.words, [], "жодних готових варіантів");
  assert.equal(s.c.priv[a].visitor!.sheet.length, 3, "спроб стільки ж, скільки підставних слів");
  write(s, a, [secret[0].toUpperCase() + " ", secret[2], bait[0], secret[1]]);
  assert.ok(!s.c.priv[b].visitor!.sheet.some(Boolean), "чужі здогадки не видно");
  write(s, b, [bait[0], "бегемотик", secret[2]]);
  for (const q of [a, b]) s.g.onAction(q, { t: "lock", on: true });
  s.g.onAction(b, { t: "write", i: 1, text: secret[0] });
  for (const q of [a, b]) s.g.onAction(q, { t: "clap", v: 2 });
  s.c.until("score");
  const r = s.c.pub.result!;
  // a: слово 40 + гаряче 20 + несказане 10; b: лише за несказане
  assert.equal(r.gained[a], TR_POINTS.catch + TR_POINTS.hot + TR_POINTS.refund);
  assert.equal(r.gained[b], TR_POINTS.refund);
  assert.deepEqual(s.c.pub.reveal!.misses, [{ text: "бегемотик", who: [b] }]);
  // Перше впізнав один із двох, друге ніхто, приманку взяли обоє
  assert.equal(r.gained[id], 20 + 40 + 20 + 80 + 40 + 30);
  assert.deepEqual([r.said, r.total, r.hidden], [2, 3, 1]);
  assert.deepEqual(s.c.scores, r.gained);
});

test("слово, якого не було: більшість зали заперечує, одного голосу мало", () => {
  const s = setup(4);
  open(s);
  const id = s.guide();
  const { secret } = s.c.priv[id].guide!;
  for (const w of secret) s.g.onAction(id, { t: "said", w });
  s.c.until("check");
  const v = s.c.pub.visitors;
  const i = s.num(secret[1]);
  s.g.onAction(v[0], { t: "deny", w: i });
  assert.deepEqual(s.c.pub.reveal!.denied, []);
  s.g.onAction(v[1], { t: "deny", w: i });
  assert.deepEqual(s.c.pub.reveal!.denied, [i]);
  assert.equal(s.c.pub.reveal!.said.length, 2);
  s.g.onAction(v[1], { t: "deny", w: i });
  assert.deepEqual(s.c.pub.reveal!.denied, []);
});

test("написане зараховується й без кнопки, однакові здогадки — раз", () => {
  const s = setup(3);
  open(s);
  const id = s.guide();
  const { secret } = s.c.priv[id].guide!;
  for (const w of secret) s.g.onAction(id, { t: "said", w });
  s.g.onAction(id, { t: "said", w: secret[2], on: false });
  s.c.until("guess");
  const [a, b] = s.c.pub.visitors;
  write(s, a, [secret[0], secret[0], ""]);
  s.g.onAction(b, { t: "write", i: 7, text: "кефір" });
  s.g.onAction(id, { t: "write", i: 0, text: "кефір" });
  s.c.until("check");
  assert.deepEqual(s.c.pub.reveal!.picks, { [a]: [0], [b]: [] });
  assert.deepEqual(s.c.pub.reveal!.said, [0, 1]);
});

test("команди: свої знають слова, суперники мають один аркуш, бали гуртом", () => {
  const s = setup(5, "teams");
  const t = s.c.pub.teams!.members;
  assert.deepEqual(t.map((x) => x.length), [3, 2]);
  open(s);
  const id = s.guide();
  const own = t.findIndex((x) => x.includes(id));
  const { mates, visitors } = s.c.pub;
  assert.deepEqual([id, ...mates].sort(), [...t[own]].sort());
  const [a, b] = visitors.filter((v) => !mates.includes(v));
  const { secret, bait } = s.c.priv[id].guide!;
  assert.deepEqual(s.c.priv[mates[0]].mate!.secret, secret);
  assert.equal(s.c.priv[a].mate, null);
  // Свої позначають за гіда, водночас із ним — теж не біда
  s.g.onAction(mates[0], { t: "said", w: secret[0], on: true });
  s.g.onAction(id, { t: "said", w: secret[0], on: true });
  s.g.onAction(a, { t: "said", w: secret[1], on: true });
  s.g.onAction(mates[1], { t: "said", w: secret[1], on: true });
  s.g.onAction(mates[0], { t: "alarm" });
  assert.equal(s.c.pub.alarms.length, 0);
  s.g.onAction(b, { t: "alarm" });
  assert.equal(s.c.priv[a].visitor!.alarms, 2, "тривоги спільні");
  s.c.until("guess");
  s.g.onAction(a, { t: "write", i: 0, text: secret[0] });
  s.g.onAction(b, { t: "write", i: 1, text: bait[0] });
  s.g.onAction(mates[0], { t: "write", i: 2, text: secret[1] });
  assert.deepEqual(s.c.priv[a].visitor!.sheet, [secret[0], bait[0], ""]);
  assert.deepEqual(s.c.priv[b].visitor!.by, [a, b, null]);
  s.g.onAction(a, { t: "lock", on: true });
  s.c.advance(2000);
  assert.equal(s.c.pub.phase, "guess", "чекаємо всю команду");
  s.g.onAction(b, { t: "lock", on: true });
  s.c.until("score");
  const r = s.c.pub.result!;
  // Суперники: слово 40, гаряче 20, несказане 10. Гід: двічі по 20 і 80 за непомічене
  const theirs = 40 + 20 + 10;
  const ours = 20 + 20 + 80;
  assert.equal(r.teams![own], ours);
  assert.equal(r.teams![1 - own], theirs);
  for (const q of t[own]) assert.equal(s.c.scores[q], ours);
  for (const q of t[1 - own]) assert.equal(s.c.scores[q], theirs);
  assert.deepEqual([s.c.pub.reveal!.picks[a], s.c.pub.reveal!.picks[b]], [[0], [3]], "видно, чиєю рукою");
});

test("команди: двоє не пишуть в один рядок, забутий рядок звільняється", () => {
  const s = setup(4, "teams");
  open(s);
  s.c.until("guess");
  const [a, b] = s.c.pub.visitors.filter((v) => !s.c.pub.mates.includes(v));
  s.g.onAction(a, { t: "hold", i: 0, on: true });
  s.g.onAction(a, { t: "write", i: 0, text: "кефір" });
  s.g.onAction(b, { t: "hold", i: 0, on: true });
  s.g.onAction(b, { t: "write", i: 0, text: "борода" });
  assert.deepEqual([s.c.priv[b].visitor!.sheet[0], s.c.priv[b].visitor!.hold[0]], ["кефір", a]);
  s.g.onAction(b, { t: "write", i: 1, text: "борода" });
  s.g.onAction(a, { t: "hold", i: 1, on: true });
  assert.deepEqual(s.c.priv[b].visitor!.hold, [null, a, null], "одночасно лише один рядок");
  s.c.advance(5000);
  s.g.onAction(a, { t: "write", i: 1, text: "бороди" });
  s.c.advance(5000);
  assert.equal(s.c.priv[b].visitor!.hold[1], a, "ще пише");
  s.c.advance(4000);
  assert.equal(s.c.priv[b].visitor!.hold[1], null);
  s.g.onAction(b, { t: "write", i: 1, text: "борід" });
  assert.equal(s.c.priv[a].visitor!.sheet[1], "борід");
});

test("команду можна змінити: у меншу одразу, інакше обмін", () => {
  const s = setup(5, "teams");
  const [big, small] = s.c.pub.teams!.members.map((x) => [...x]);
  s.g.onAction(big[0], { t: "team" });
  assert.ok(s.c.pub.teams!.members[1].includes(big[0]));
  assert.deepEqual(s.c.pub.teams!.members.map((x) => x.length), [2, 3]);
  const four = setup(4, "teams");
  const [x, y] = four.c.pub.teams!.members.map((m) => [...m]);
  four.g.onAction(x[0], { t: "team" });
  assert.ok(four.c.pub.teams!.members[0].includes(x[0]), "нема з ким мінятися");
  four.g.onAction(y[1], { t: "team" });
  assert.ok(four.c.pub.teams!.members[1].includes(x[0]) && four.c.pub.teams!.members[0].includes(y[1]));
  four.c.until("prep");
  assert.ok(four.c.pub.teams!.members[0].includes(four.guide()));
  four.g.onAction(x[0], { t: "team" });
  assert.ok(four.c.pub.teams!.members[1].includes(x[0]), "після початку вже ні");
  assert.ok(small.length === 2);
});

test("тривог лише три, гід гукати не може", () => {
  const s = setup(3);
  open(s);
  const a = s.c.pub.visitors[0];
  for (let i = 0; i < 6; i++) (s.g.onAction(a, { t: "alarm" }), s.c.advance(1600));
  s.g.onAction(s.guide(), { t: "alarm" });
  assert.equal(s.c.pub.alarms.length, TR.alarms);
  assert.equal(s.c.priv[a].visitor!.alarms, 0);
});

test("гід-бот розповідає вголос і встигає всі три слова", () => {
  const s = setup(3, "full", 3);
  s.c.until("talk");
  const id = s.guide();
  const lines: string[] = [];
  let asks = 0;
  let q = 0;
  while (s.c.pub.phase === "talk") {
    s.c.advance(500);
    if (s.c.pub.line && lines.at(-1) !== s.c.pub.line.text) lines.push(s.c.pub.line.text);
    if (s.c.pub.question && s.c.pub.question.n !== q) (asks++, (q = s.c.pub.question.n));
  }
  const g = s.c.priv[id].guide!;
  assert.equal(g.said.length, 5, "три підстави й дві приманки");
  for (const w of g.secret) assert.ok(lines.some((l) => l.includes(w)), w);
  assert.equal(asks, 2);
  assert.ok(lines.length >= 11, `${lines.length}`);
});

for (const [n, mode] of [[3, "full"], [10, "short"], [7, "duo"], [4, "duo"], [5, "teams"], [6, "teams"], [3, "teams"]] as const)
  test(`партія ботів до фіналу: ${n}, ${mode}`, () => {
    const s = setup(n, mode, n);
    const led = new Set<string>();
    const words = new Set<string>();
    for (let i = 0; i < 20000 && s.c.pub.phase !== "final"; i++) {
      s.c.advance(500);
      if (s.c.pub.phase === "talk") s.c.pub.guides.forEach((g) => led.add(g));
      if (s.c.pub.phase === "check") {
        const key = s.c.pub.words.join();
        if (!words.has(key)) words.add(key);
        assert.equal(s.c.pub.reveal!.secret.length, s.c.pub.k);
        assert.equal(s.c.pub.reveal!.said.length >= s.c.pub.k, true, "боти нічого не забувають");
      }
    }
    assert.equal(s.c.pub.phase, "final");
    assert.equal(led.size, n, "кожен побував гідом");
    const all = [...words].flatMap((w) => w.split(","));
    assert.equal(new Set(all).size, all.length, "слова за партію не повторюються");
    assert.ok(Object.values(s.c.scores).every((x) => Number.isInteger(x) && x > 0));
    s.g.dispose();
  });

test("бібліотека рахує те, що справді показано", () => {
  const s = setup(4, "full", 4);
  s.c.until("final");
  const keys = new Set(tourGame.library!({ mode: "full", adult: false, stored: () => [] }));
  const known = [...s.c.ctx.usedContent].filter((k) => !k.startsWith("tour:q:"));
  assert.ok(known.length === 4 * (6 + 1) && known.every((k) => keys.has(k)));
});

test("гід-людина зник: екскурсія не тягнеться до кінця", () => {
  const s = setup(3);
  open(s);
  const p = s.c.players.find((q) => q.id === s.guide())!;
  p.connected = false;
  s.g.onConnectionChange(p.id);
  s.c.advance(8200);
  assert.equal(s.c.pub.phase, "guess");
});
