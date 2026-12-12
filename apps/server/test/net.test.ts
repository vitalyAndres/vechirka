import { test } from "node:test";
import assert from "node:assert/strict";
import { TEL_H, TEL_MAX_POINTS, TEL_MAX_STROKES, TEL_W } from "@vechirka/shared";
import { MAX_MESSAGE_BYTES } from "../src/net.ts";

test("найбільший можливий малюнок вміщується в одне повідомлення (навіть у JSON, а msgpack ще компактніший)", () => {
  const per = Math.floor(TEL_MAX_POINTS / TEL_MAX_STROKES);
  const drawing = Array.from({ length: TEL_MAX_STROKES }, (_, i) => ({
    c: i % 8,
    w: 3,
    p: Array.from({ length: per * 2 }, (_, j) => (j % 2 ? TEL_H - (j % 700) : TEL_W - (j % 900))),
  }));
  const bytes = Buffer.byteLength(JSON.stringify({ t: "submit", drawing }));
  assert.ok(bytes > 4 * 1024, "раніше межа була 4 КБ");
  assert.ok(bytes < MAX_MESSAGE_BYTES * 0.8, `${bytes} байт`);
});
