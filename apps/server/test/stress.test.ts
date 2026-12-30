import assert from "node:assert/strict";
import { test } from "node:test";
import { normalizeSay } from "@vechirka/shared";
import { sayNames, setSaidNames } from "../../client/src/lib/voice/names.ts";
import { spoken } from "../../client/src/lib/voice/spoken.ts";
import { ACUTE, lookup, stressed, unstressed } from "../src/tts/stress.ts";
import { AFTER_PREPOSITION, FIXES, GENITIVE, LOCATIVE } from "../src/tts/stressFixes.ts";

test("наголоси: словник, регістр, апострофи, дефіси; незнайоме й односкладове лишаються як є", () => {
  assert.equal(lookup("холодильник"), 2);
  assert.equal(lookup("абракадабрище"), null);
  assert.equal(lookup("замок"), null);
  const cases = [
    "Ува́га! Холоди́льник ди́виться на Марі́ю.",
    "П’я́тниця, М'яки́й знак і Івано-Франкі́вськ",
    "ШВИ́ДКО",
    "Замок і dog, кіт та абракадабрище",
    "Го-о-ол! Тс-с-с…",
    // Двозначні — за попереднім словом
    "Мої́ ру́ки тут, а в не́ї нема́є руки́.",
    "Вели́кі міста́ — центр вели́кого мі́ста",
    "Дві руки́, у ньо́го ру́ки",
    "Пі́сля то́го я не ба́чу того́",
    "Та са́ма вона́ впа́ла сама́",
    "Назви́ мі́сто. Краси́ві на́зви",
    // Очки, а не танці
    "Ба́ли! П'ять ба́лів, два ба́ли, з ба́лами, пів ба́ла",
    "Ма́буть, ді́вчина ма́є два ро́ки на та́нець",
    "На льоду́, без льо́ду, госпо́дар до сто́лу",
    "Одне́ о́дного — одного́ ра́зу",
  ];
  for (const c of cases) assert.equal(stressed(unstressed(c)), c);
  // Знак, поставлений людиною, головніший за словник
  assert.equal(stressed("Ма́рія"), "Ма́рія");
});

test("наголоси: у власному списку знак завжди стоїть після голосної", () => {
  for (const w of [...FIXES, ...[...GENITIVE, ...AFTER_PREPOSITION, ...LOCATIVE].flatMap((p) => p.split("/"))]) assert.match(w, /^[^\u0301]*[аеєиіїоуюя]\u0301[^\u0301]*$/, w);
  assert.equal(new Set(FIXES.map(unstressed)).size, FIXES.length);
});

test("вимова: знак наголосу переживає всі правила й лишається в тому самому слові", () => {
  assert.equal(spoken("Старий за́мок і ржавий замо́к"), "Старий за́мок і ржавий замо́к");
  assert.equal(spoken("Замок, замок і замо́к: 21 бал"), "Замок, замок і замо́к: двадцять один бал");
  assert.equal(spoken("«Оле́г» отримує 5 балів…"), "Оле́г отримує п'ять балів…");
  assert.equal(spoken("УВА́ГА, Оля"), "Ува́га, Оля");
  assert.equal(unstressed(spoken("За́мок")).includes(ACUTE), false);
});

test("ім'я: вимова міняє лише ціле ім'я, довше ім'я головніше за коротше", () => {
  setSaidNames([
    { name: "Оля", say: "О́ля" },
    { name: "Оля Б", say: "О́ля Бе" },
    { name: "xXx", say: "три ікси́" },
    { name: "Петро", say: "" },
  ]);
  assert.equal(sayNames("Оля Б, Оля і Петро. Поляна! xXx?"), "О́ля Бе, О́ля і Петро. Поляна! три ікси́?");
  setSaidNames([]);
  assert.equal(sayNames("Оля"), "Оля");
});

test("ім'я: сервер приймає лише те, що голос прочитає", () => {
  assert.equal(normalizeSay("  Оле́г  "), "Оле́г");
  assert.equal(normalizeSay("О́ле́г"), "О́лег");
  assert.equal(normalizeSay("Ол́ег"), "Олег");
  assert.equal(normalizeSay("А́нна-Марі́я"), "А́нна-Марі́я");
  assert.equal(normalizeSay(""), "");
  for (const bad of ["Oleh", "<b>", "Олег 5", "брр", "а".repeat(25), 5, null]) assert.equal(normalizeSay(bad), null, String(bad));
});
