import { Router } from "express";
import path from "node:path";
import { ClipCache } from "./cache.ts";
import { EDGE_ENGLISH, EDGE_VOICES, edgeSpeak } from "./edge.ts";
import { GOOGLE_VOICES, googleSpeak } from "./google.ts";
import { piperDir, piperSpeak, piperVoices } from "./piper.ts";

/**
 * Серверна озвучка ведучого. ТВ просить /tts?engine=…&voice=…&text=… і грає mp3/wav.
 * Усі рушії безкоштовні: Edge (нейронні Остап і Поліна, інтернет), Google Перекладач (інтернет),
 * Piper (офлайн на цьому комп'ютері, після `pnpm tts:piper`). Готове аудіо кешується в пам'яті й на диску (cache.ts).
 */

export type TtsEngineId = "edge" | "google" | "piper";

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
const inflight = new Map<string, Promise<{ body: Buffer; type: string }>>();

export function ttsRouter({ dataDir }: { dataDir: string }) {
  const router = Router();
  const dir = piperDir(dataDir);
  const disk = new ClipCache(path.join(dataDir, "tts-cache"));

  router.get("/engines", (_req, res) => {
    res.json({
      engines: [
        { id: "edge", name: "Microsoft Edge", online: true, voices: EDGE_VOICES },
        { id: "google", name: "Google Перекладач", online: true, voices: GOOGLE_VOICES },
        { id: "piper", name: "Piper (офлайн)", online: false, voices: piperVoices(dir).map(({ id, name }) => ({ id, name })) },
      ],
    });
  });

  router.get("/", async (req, res) => {
    const engine = String(req.query.engine ?? "") as TtsEngineId;
    const voice = String(req.query.voice ?? "");
    const text = String(req.query.text ?? "").trim().slice(0, MAX_TEXT);
    const rate = Math.min(2, Math.max(0.5, Number(req.query.rate) || 1));
    const pitch = Math.min(1.5, Math.max(0.5, Number(req.query.pitch) || 1));
    if (!text) return void res.status(400).json({ error: "Порожній текст" });
    const key = `${engine}|${voice}|${rate.toFixed(2)}|${pitch.toFixed(2)}|${text}`;
    try {
      let hit = cache.get(key);
      if (!hit) {
        let job = inflight.get(key);
        if (!job) {
          job = disk.get(key).then(async (saved) => {
            if (saved) return saved;
            const fresh = await synth(engine, voice, text, rate, pitch, dir);
            void disk.put(key, fresh);
            return fresh;
          });
          inflight.set(key, job);
          job.finally(() => inflight.delete(key)).catch(() => {});
        }
        hit = await job;
        remember(key, hit);
      }
      res.set("Content-Type", hit.type).set("Cache-Control", "public, max-age=86400").send(hit.body);
    } catch (e) {
      console.warn(`🔇 Озвучка ${engine}: ${(e as Error).message}`);
      res.status(502).json({ error: (e as Error).message });
    }
  });
  return router;
}

async function synth(engine: TtsEngineId, voice: string, text: string, rate: number, pitch: number, dir: string) {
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
  throw new Error("Невідомий рушій озвучки");
}
