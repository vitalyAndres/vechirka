import { test } from "node:test";
import assert from "node:assert/strict";
import { CONTENT_SPECS } from "@vechirka/shared";
import { ADULT_SEEDS } from "../src/content/adult.ts";
import { ADULT_HOT_SEEDS } from "../src/content/adultHot.ts";
import { ContentStore } from "../src/content/store.ts";

test("«Без гальм»: кожен елемент проходить перевірку, id не повторюються", () => {
  const ids = new Set([...ADULT_SEEDS, ...ADULT_HOT_SEEDS].flatMap((s) => s.items.map((i) => i.id)).filter((id) => !id.startsWith("h")));
  for (const seed of ADULT_HOT_SEEDS) {
    for (const { id, data } of seed.items) {
      const v = CONTENT_SPECS[seed.game].validate(data);
      assert.ok(v.ok, `${seed.game}/${id}: ${v.ok ? "" : v.error}`);
      assert.ok(!ids.has(id), `повтор id ${id}`);
      ids.add(id);
    }
  }
});

test("18+: {name} лише в називному відмінку — без прийменників, «бачить» і родових прикметників поруч", () => {
  for (const seed of [...ADULT_SEEDS, ...ADULT_HOT_SEEDS])
    for (const { data } of seed.items) {
      const text = String((data as { text?: string }).text ?? "");
      assert.ok(!/(?<!\p{L})(з|у|в|між|для|від|до|про|без|біля|бачить|п'яне|п'яний|п'яна)\s+\{name\}/iu.test(text), text);
      // «Чому {name} не пускають», «номері {name}» — ім'я в непрямому відмінку
      assert.ok(!/\{name\}\s+(не пускають|не можна|тепер не можна|вигнали|заборонили)|(номері|телефоні|вікні)\s+\{name\}/iu.test(text), text);
    }
});

test("«Без гальм»: окремий набір 18+ у кожній грі, з'являється лише в режимі 18+", () => {
  const s = new ContentStore(":memory:");
  for (const seed of ADULT_HOT_SEEDS) {
    const pack = s.listPacks(seed.game).find((p) => p.title.startsWith("Без гальм"));
    assert.ok(pack?.adult, seed.game);
    assert.equal(s.listItems(pack!.id).length, seed.items.length, seed.game);
    const plain = s.gameContent(seed.game, false).map((i) => i.id);
    assert.ok(!seed.items.some((i) => plain.includes(i.id)), `${seed.game}: 18+ без режиму 18+`);
  }
});
