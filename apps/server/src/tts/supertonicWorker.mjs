/**
 * Синтез Supertonic 3 в окремому процесі. onnxruntime рахує синхронно, тож у процесі гри кожна репліка
 * зупиняла б фізику й таймери на пів секунди. Батько (supertonic.ts) надсилає по одному завданню.
 *
 * Кроки моделі — за прикладом Supertone для Node.js (MIT): тривалість → текст → кілька кроків шумозаглушення → хвиля.
 * Запуск: fork(цей файл, [тека, потоки]).
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";

const [dir, threads] = process.argv.slice(2);
const STEPS = 8;

// Озвучка — фонова робота: гра й екран важливіші
try {
  os.setPriority(os.constants.priority.PRIORITY_BELOW_NORMAL);
} catch {
  /* не дозволено — то й не дозволено */
}

const ort = createRequire(path.join(dir, "package.json"))("onnxruntime-node");
const json = (f) => JSON.parse(fs.readFileSync(path.join(dir, f), "utf8"));
const cfg = json("onnx/tts.json");
const indexer = json("onnx/unicode_indexer.json");
const sampleRate = cfg.ae.sample_rate;
const chunk = cfg.ae.base_chunk_size * cfg.ttl.chunk_compress_factor;
const latentDim = cfg.ttl.latent_dim * cfg.ttl.chunk_compress_factor;

const load = (name) =>
  ort.InferenceSession.create(path.join(dir, "onnx", `${name}.onnx`), {
    executionProviders: ["cpu"],
    intraOpNumThreads: Number(threads) || 2,
    interOpNumThreads: 1,
    logSeverityLevel: 3,
  });
const [duration, encoder, estimator, vocoder] = await Promise.all(["duration_predictor", "text_encoder", "vector_estimator", "vocoder"].map(load));

const f32 = (data, dims) => new ort.Tensor("float32", data instanceof Float32Array ? data : Float32Array.from(data), dims);
const styles = new Map();
function style(voice) {
  let s = styles.get(voice);
  if (!s) {
    const j = json(`voice_styles/${voice}.json`);
    const t = (x) => f32(x.data.flat(Infinity), x.dims);
    styles.set(voice, (s = { ttl: t(j.style_ttl), dp: t(j.style_dp) }));
  }
  return s;
}

/** Номери символів. Невідомі моделі символи пропускаємо: вони ламають вимову всього речення */
function ids(text, lang) {
  let t = text.normalize("NFKD").replace(/[–—‑]/g, "-").replace(/[“”«»„]/g, '"').replace(/[‘’ʼ´`]/g, "'").replace(/\s+/g, " ").trim();
  if (!/[.!?;:,'")…]$/.test(t)) t += ".";
  const out = [];
  for (const c of `<${lang}>${t}</${lang}>`) {
    const id = indexer[c.codePointAt(0)];
    if (id !== undefined && id >= 0) out.push(BigInt(id));
  }
  return out;
}

function noise(n) {
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) out[i] = Math.sqrt(-2 * Math.log(Math.max(1e-10, Math.random()))) * Math.cos(2 * Math.PI * Math.random());
  return out;
}

async function speak({ text, voice, rate, lang }) {
  const st = style(voice);
  const list = ids(text, lang);
  const text_ids = new ort.Tensor("int64", BigInt64Array.from(list), [1, list.length]);
  const text_mask = f32(new Float32Array(list.length).fill(1), [1, 1, list.length]);
  const sec = (await duration.run({ text_ids, style_dp: st.dp, text_mask })).duration.data[0] / rate;
  const { text_emb } = await encoder.run({ text_ids, style_ttl: st.ttl, text_mask });
  const samples = Math.floor(sec * sampleRate);
  const len = Math.max(1, Math.ceil(samples / chunk));
  const latent_mask = f32(new Float32Array(len).fill(1), [1, 1, len]);
  let latent = f32(noise(latentDim * len), [1, latentDim, len]);
  for (let i = 0; i < STEPS; i++) {
    const r = await estimator.run({
      noisy_latent: latent,
      text_emb,
      style_ttl: st.ttl,
      text_mask,
      latent_mask,
      total_step: f32([STEPS], [1]),
      current_step: f32([i], [1]),
    });
    latent = f32(r.denoised_latent.data, [1, latentDim, len]);
  }
  const wave = (await vocoder.run({ latent })).wav_tts.data;
  const n = Math.min(samples, wave.length);
  const pcm = Buffer.alloc(n * 2);
  for (let i = 0; i < n; i++) pcm.writeInt16LE(Math.round(Math.max(-1, Math.min(1, wave[i])) * 32767), i * 2);
  return pcm;
}

process.on("message", async (job) => {
  try {
    process.send({ id: job.id, pcm: await speak(job), sampleRate });
  } catch (e) {
    process.send({ id: job.id, error: e.message });
  }
});
// Сервер гри зупинився — нам теж час
process.on("disconnect", () => process.exit(0));

// Розігрів і заразом вимір: скільки секунд роботи на секунду мовлення
await speak({ text: "Раз.", voice: "M1", rate: 1, lang: "uk" });
const t0 = performance.now();
const probe = await speak({ text: "Хто сховав ключі від холодильника?", voice: "M1", rate: 1, lang: "uk" });
process.send({ ready: true, load: (performance.now() - t0) / 1000 / (probe.length / 2 / sampleRate) });
