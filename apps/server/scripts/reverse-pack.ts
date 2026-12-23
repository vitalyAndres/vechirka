/**
 * Озвучує фрази «Реверсу» голосом Piper (uk_UA-ukrainian_tts, набір даних CC0) і складає в один файл.
 * npx tsx scripts/reverse-pack.ts <тека piper: там piper/ і voices/>
 * Запускати, коли змінилися фрази у src/games/reverse/phrases.ts.
 */
import fs from "node:fs";
import path from "node:path";
import { piperSpeak, piperVoices } from "../src/tts/piper.ts";
import { adpcmEncode, clean, fromPcm16, RATE, stretch } from "../src/games/reverse/dsp.ts";
import { REV_PHRASES } from "../src/games/reverse/phrases.ts";

const dir = process.argv[2];
const voices = piperVoices(dir).filter((v) => v.model.includes("ukrainian_tts"));
if (!voices.length) throw new Error("Немає голосу uk_UA-ukrainian_tts-medium у теці voices");
const out = path.resolve(import.meta.dirname, "../assets/reverse");
const parts: Buffer[] = [];
const index: Record<string, { text: string; at: number; len: number }> = {};
let at = 0;
for (const [i, p] of REV_PHRASES.entries()) {
  const v = voices[i % voices.length];
  const wav = await piperSpeak(dir, v, `${p.text}.`, 0.92);
  const x = clean(stretch(fromPcm16(wav.subarray(44)), v.sampleRate / RATE));
  if (!x) throw new Error(`Тиша замість «${p.text}»`);
  const b = adpcmEncode(x);
  index[p.id] = { text: p.text, at, len: b.length };
  parts.push(b);
  at += b.length;
}
fs.mkdirSync(out, { recursive: true });
fs.writeFileSync(path.join(out, "phrases.bin"), Buffer.concat(parts));
fs.writeFileSync(path.join(out, "phrases.json"), JSON.stringify(index));
console.log(`${parts.length} фраз, ${(at / 1e6).toFixed(2)} МБ`);
