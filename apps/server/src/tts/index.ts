import { Router } from "express";
import path from "node:path";
import { ClipCache } from "./cache.ts";
import { EDGE_ENGLISH, EDGE_VOICES, edgeSpeak } from "./edge.ts";
import { GOOGLE_VOICES, googleSpeak } from "./google.ts";
import { piperDir, piperSpeak, piperVoices } from "./piper.ts";
import { stressed, unstressed } from "./stress.ts";
import { Supertonic, SUPERTONIC_VOICES, supertonicDir, supertonicInstalled } from "./supertonic.ts";

/**
 * Серверна озвучка ведучого. ТВ просить /tts?engine=…&voice=…&text=… і грає mp3/wav.
 * Усі рушії безкоштовні: Edge (нейронні Остап і Поліна, інтернет), Google Перекладач (інтернет),
 * Supertonic (десять голосів, офлайн, після `pnpm tts:supertonic`), Piper (офлайн, після `pnpm tts:piper`). Готове аудіо кешується в пам'яті й на диску (cache.ts).
 */

export type TtsEngineId = "edge" | "google" | "piper" | "supertonic";

const MAX_TEXT = 600;
const CACHE_MAX_BYTES = 60 * 1024 * 1024;
const cache = new Map<string, { body: Buffer; type: string }>();
let cacheBytes = 0;

function remember(key: string, v: { body: Buffer; type: string }) {
  cache.set(key, v);
  cacheBytes += v.body.length;
  for (const [k, old] of cache) {
    if (cacheBytes <= CACHE_MAX_BYTES) break;
    cache.delete(k);
    cacheBytes -= old.body.length;
  }
}

/** Однакові запити, що прийшли одночасно (передзавантаження), — один синтез */
const inflight = new Map<string, { job: Promise<{ body: Buffer; type: string }>; waiting: number; stop: AbortController }>();

export function ttsRouter({ dataDir }: { dataDir: string }) {
  const router = Router();
  const dir = piperDir(dataDir);
  const disk = new ClipCache(path.join(dataDir, "tts-cache"));

  const supertonic = new Supertonic(supertonicDir(dataDir));
  // Модель вантажиться кілька секунд — починаємо одразу, щоб перша репліка не чекала
  if (supertonicInstalled(supertonicDir(dataDir))) supertonic.start();

  router.get("/engines", async (_req, res) => {
    await supertonic.settled(6000);
    const works = supertonic.state === "ready" || supertonic.state === "waiting";
    res.json({
      engines: [
        { id: "supertonic", name: "Supertonic (офлайн)", online: false, slow: supertonic.slow, voices: works ? SUPERTONIC_VOICES : [] },
        { id: "edge", name: "Microsoft Edge", online: true, voices: EDGE_VOICES },
        { id: "google", name: "Google Перекладач", online: true, voices: GOOGLE_VOICES },
        { id: "piper", name: "Piper (офлайн)", online: false, voices: piperVoices(dir).map(({ id, name }) => ({ id, name })) },
      ],
    });
  });

  router.get("/", async (req, res) => {
    const engine = String(req.query.engine ?? "") as TtsEngineId;
    const voice = String(req.query.voice ?? "");
    const raw = String(req.query.text ?? "").normalize("NFC").trim().slice(0, MAX_TEXT);
    const english = req.query.lang === "en";
    // Наголоси — частина ключа кешу: оновився словник — фразу скажемо наново
    const text = engine !== "supertonic" ? unstressed(raw) : english ? raw : stressed(raw);
    const rate = Math.min(2, Math.max(0.5, Number(req.query.rate) || 1));
    const pitch = Math.min(1.5, Math.max(0.5, Number(req.query.pitch) || 1));
    if (!text) return void res.status(400).json({ error: "Порожній текст" });
    const key = `${engine}|${voice}|${rate.toFixed(2)}|${pitch.toFixed(2)}|${text}${english ? "|en" : ""}`;
    try {
      let hit = cache.get(key);
      if (!hit) {
        let work = inflight.get(key);
        // Скасовану роботу не підхоплюємо: вона зараз упаде
        if (!work || work.stop.signal.aborted) {
          const stop = new AbortController();
          const job = disk.get(key).then(async (saved) => {
            if (saved) return saved;
            const fresh = await synth(engine, voice, text, rate, pitch, dir, supertonic, english ? "en" : "uk", stop.signal);
            void disk.put(key, fresh);
            return fresh;
          });
          const mine = { job, waiting: 0, stop };
          work = mine;
          inflight.set(key, mine);
          job.finally(() => inflight.get(key) === mine && inflight.delete(key)).catch(() => {});
        }
        // ТВ передумав (гра пішла далі) — якщо більше ніхто не чекає, синтез скасовуємо
        const w = work;
        w.waiting++;
        res.on("close", () => {
          if (--w.waiting === 0 && !res.writableFinished) w.stop.abort();
        });
        hit = await w.job;
        remember(key, hit);
      }
      res.set("Content-Type", hit.type).set("Cache-Control", "public, max-age=86400").send(hit.body);
    } catch (e) {
      if (res.destroyed) return;
      console.warn(`🔇 Озвучка ${engine}: ${(e as Error).message}`);
      res.status(502).json({ error: (e as Error).message });
    }
  });
  return router;
}

async function synth(engine: TtsEngineId, voice: string, text: string, rate: number, pitch: number, dir: string, supertonic: Supertonic, lang: "uk" | "en", signal: AbortSignal) {
  if (engine === "edge") {
    if (!EDGE_VOICES.some((v) => v.id === voice) && !EDGE_ENGLISH.includes(voice)) throw new Error("Невідомий голос Edge");
    return { body: await edgeSpeak(text, voice, rate, pitch), type: "audio/mpeg" };
  }
  if (engine === "google") return { body: await googleSpeak(text, voice === "en" ? "en" : "uk"), type: "audio/mpeg" };
  if (engine === "piper") {
    const v = piperVoices(dir).find((x) => x.id === voice);
    if (!v) throw new Error("Голос Piper не встановлено (pnpm tts:piper)");
    return { body: await piperSpeak(dir, v, text, rate), type: "audio/wav" };
  }
  if (engine === "supertonic") {
    if (!SUPERTONIC_VOICES.some((v) => v.id === voice)) throw new Error("Невідомий голос Supertonic");
    signal.throwIfAborted();
    return { body: await supertonic.speak({ text, voice, rate, lang }, signal), type: "audio/wav" };
  }
  throw new Error("Невідомий рушій озвучки");
}
